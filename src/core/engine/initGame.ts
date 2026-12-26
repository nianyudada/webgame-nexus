import {
  CENTRAL_OFFICES,
  FACTION_META,
  GIVEN_NAMES,
  getPulseDiagnosis,
  INITIAL_FRONTIER_ZONES,
  RAW_GEO_TABLE,
  SURNAMES,
} from '../data/staticData';
import { inferSeatPrefectureId } from '../data/prefectureAdjacency';
import { PREFECTURE_STATIONED_TROOPS } from '../data/prefectureTroops';
import { chooseGenerationChar } from './royalNaming';
import { CLAN_KIN_PORTRAITS, CONSORT_KIN_PORTRAITS, pickPortraitDistinct, ROYAL_PORTRAITS } from '../data/portraits';
import { initializePersonageArchives } from './personageArchive';
import { buildClans } from './clanSystem';
import { generatePersonality } from './personalitySystem';
import { buildInitialYinLedger } from './yinSystem';
import { kejuTierForRank } from './kejuRanking';
import { getDifficultyConfig } from './difficulty';
import { lockedFactionOfOffice } from './factionOfficeLock';
import { CONSCRIPTION_RATE } from './frontierPopulationSystem';
import { ECONOMY_SCALE } from './economyScale';
import { POP_SCALE_VERSION } from './populationScaleMigration';
import { installPredecessorElder } from './predecessorElder';
import { markDaizhi, markDemotedDaizhi } from './daizhiSystem';
import {
  CentralOfficeId,
  Consort,
  GameDifficulty,
  CorruptionChain,
  CountyData,
  DaoData,
  DaoId,
  DiplomacyState,
  EntryPath,
  FactionId,
  FactionState,
  FrontierFactionId,
  FrontierThreatState,
  FrontierZone,
  GameSettings,
  GameState,
  HaremEvent,
  ImpeachmentCase,
  Memorial,
  OfficeSlot,
  Official,
  PrefectureData,
  RecommendedCandidate,
  RoyalMember,
  RumorItem,
  BehaviorTags,
} from '../types/game';
import { SeededRng } from './rng';
import { CURRENT_SCHEMA_VERSION } from './saveSystem';
import { applyDynasticKinStats } from './royalPeerageSystem';
import { generateBranchRoyalName } from './royalNaming';
import { generateExternalName } from './namePool';
import { formatYear } from '../utils/chrono';
import { buildStandingDebates } from './courtCeremony';
import { generateHighOfficeRecommendation } from './nominationSystem';
import { deriveCounterIntelTrait, deriveHiddenTrait, deriveHiddenSecrets } from './evidenceIntegrity';
import { deriveExamCohort } from './mentorNetwork';
import { ensureCountyOfficial } from './countyOfficialEntity';
import { ensureCountyMarshal } from './countyMarshalEntity';
import { careerLadderFor, gradeOfOffice } from './promotionRules';
import { prepareMinistryAgenda } from './ministryAgendaSystem';
import { prepareSinongOutlineYear } from './sinongOutlineSystem';
import { pickUniqueFullname, tryPickFixedSurnameName } from './namePool';
import { sanlaoPowerContribution } from './gentryPattern';

export interface NewDynastyConfig {
  dynastyName: string;
  eraName: string;
  emperorName: string;
  surname: string;
  difficulty?: GameDifficulty; // 缺省常制
  enablePredecessorTutorial?: boolean;
  seed?: number;
}

/**
 * 全名唯一入口：名优先——先把不同名用完，名池耗尽后才允许同名不同姓。
 * 真源在 namePool.ts；此处保留薄封装，不改变旧调用点，也不改变主 RNG 抽取次数。
 */
function pickUniqueName(
  rng: SeededRng,
  surnames: readonly string[],
  givenNames: readonly string[],
  usedNames: Set<string>,
): string {
  return pickUniqueFullname(rng, surnames, givenNames, usedNames);
}

export function generateOfficialName(rng: SeededRng, faction: FactionId, usedNames: Set<string>, royalSurname: string): string {
  // v0.35：新档起皇权势力仅宗室血亲/远支/外戚，宗室用国姓、外戚从驸马姓，均由玉牒/另册定名。
  // 此处保留旧派系抽名链（含国姓分支）以维持主 RNG 零漂移；无玉牒身份者在造人阶段纯写字段重定。
  const rawSurnamePool =
    faction === 'eunuch'
      ? SURNAMES.eunuch
      : faction === 'xungui' || faction === 'imperial'
      ? SURNAMES.xungui
      : SURNAMES[faction];
  const surnamePool = faction === 'imperial'
    ? rawSurnamePool.filter((s) => s !== royalSurname)
    : rawSurnamePool;
  const givenPool =
    faction === 'eunuch'
      ? GIVEN_NAMES.eunuch
      : faction === 'xungui' || faction === 'imperial'
      ? GIVEN_NAMES.martial
      : GIVEN_NAMES.scholar;

  // 皇族宗亲（imperial）有 45% 概率用国姓，仍需先耗尽未用的名；
  // 固定国姓只掷名不掷姓，沿用旧 40 次抽取，保证主 RNG 零漂移。
  if (faction === 'imperial' && rng.chance(0.45)) {
    const royalName = tryPickFixedSurnameName(rng, royalSurname, GIVEN_NAMES.martial, usedNames, 40);
    if (royalName) return royalName;
  }
  return pickUniqueName(rng, surnamePool, givenPool, usedNames);
}

/**
 * 开局官员年龄梯度（2026-11-23 用户确认·不越致仕线）：
 * 按职级主区间逐级递减，中央二/三级留少量老臣交叉，整体压在致仕线（中央/道65、地方60）以下，
 * 使开局几乎不触发致仕/死亡，后续随年份自然增长才出现。
 * 二级50-62 / 三级45-58 / 四级38-52 / 五级(县级不走此表)28-45。
 */
function openingAgeRange(officeId?: string | null): [number, number] {
  if (!officeId) return [26, 48]; // 候补名录
  // v2.7 第16批：观风参议秩同正三品，为地方豪望宿老，非青壮可任。
  // 年龄下限抬到 57（>70−14），使其在建族认父时找不到年长 14 岁以上的同族，只可能为父辈、
  // 不会被认作子，从而不必在 syncHometown 里为它开跳过特例；上限 62 仍在中央致仕线 65 之下。
  if (officeId.startsWith('guanfeng_')) return [57, 62];
  if (officeId === 'shangshuling' || officeId === 'zhongshuling' || officeId === 'shizhong' ||
      officeId === 'shumishi' || officeId === 'shumi_fushi' || officeId === 'dianqiansi') return [50, 62];
  if (officeId in CENTRAL_OFFICES || /^dao:[^:]+:(civil|defense|expedition)$/.test(officeId)) return [45, 58];
  if (/^pf:[^:]+:(gov|mil)$/.test(officeId)) return [38, 52];
  return [28, 45];
}

/**
 * v2.7 第15批：升迁阶梯伪 ID 的实职品级。
 * careerLadderFor 用 ladder:county / pf:ladder:gov 等占位 ID 表达层级，主要由标签辨识；
 * 此处按标签归位，仅用于四级及以下截断前资（纯只读、零 RNG）。
 */
const LADDER_GRADE_BY_LABEL: Record<string, number> = {
  知县: 6, 县尉: 6, 寨主: 6, 堡监押: 6,
  知州: 5, 知府: 5, 兵马都监: 5, 兵马钤辖: 5, 知军: 5,
  转运使: 4.5,
  观察使: 4, 防御使: 4, 经略使: 4, 监察御史: 4,
  六部尚书: 3, 佥书枢密院事: 3,
};

function ladderStepGrade(step: { officeLabel: string }): number {
  return LADDER_GRADE_BY_LABEL[step.officeLabel] ?? 3;
}

/** 道内是否实际设有军/寨/堡区划——军寨堡前资的真相源。泰宁道虽为南蛮入口，但内部无军寨堡，故不在此列。 */
function daoHasFortDivisions(daoId: string): boolean {
  const dao = RAW_GEO_TABLE.find((d) => d.id === daoId);
  if (!dao) return false;
  return dao.prefectures.some(
    (pf) => pf.type === '军' || pf.counties.some((c) => c.type === '寨' || c.type === '堡'),
  );
}

/**
 * 开局本任是否具备「军寨堡前资」资格（用于武官前资改走寨主/堡监押、知军线）。
 * 严格条件：本任系道级/府州武职 + 所属道实际设有军/寨/堡区划 + 本官为勋贵。
 * 边境道武官限勋贵，非勋贵内地武官绝不会得到军寨堡履历；边境道武官改任内地者，
 * 其真实边地任职由引擎逐季 push 进 careerHistory 保留，不受本开局逆推影响。
 */
function fortLadderEligible(officeId: string | null, faction: FactionId): boolean {
  if (!officeId || faction !== 'xungui') return false;
  if (!/defense|expedition|shumi_qianshu|shumishi|dianqiansi|pf:.*:mil$/.test(officeId)) return false;
  const dm = /^dao:([^:]+):/.exec(officeId);
  if (dm) return daoHasFortDivisions(dm[1]);
  const pm = /^pf:([^:]+):/.exec(officeId);
  if (pm) {
    return RAW_GEO_TABLE.some((d) => daoHasFortDivisions(d.id) && d.prefectures.some((p) => p.id === pm[1]));
  }
  return false;
}

/**
 * v0.34：豪强出身确定性派生（不消耗主 RNG，零漂移）。
 * 豪强为地方乡绅大族，既可凭门第荫补，亦可科举入仕；按稳定散列约半数归科举、
 * 半数归荫补，与开局候补名录 haoqiang 的 2 科举 / 2 荫补口径一致。
 */
function deriveHaoqiangEntryPath(salt: string): EntryPath {
  let h = 2166136261;
  for (let i = 0; i < salt.length; i++) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2 === 0 ? '科举' : '荫补';
}

/**
 * v0.34：开局履历「三年一考、平缓递增」确定性派生（不消耗主 RNG，零漂移）。
 * 前资各级任期取 12 季（一考）整数倍，非降、相邻差≤一考、每级 1~4 考；
 * 以入仕年龄（18~24，贴近 20 浮动）吸收余数，使累计年资对齐现年。
 * 部分优秀者（id 确定性派生）可有一考上上拔擢的台阶，普通者尽量 2 考起、平缓迁转。
 */
function hashSalt32(salt: string): number {
  let h = 2166136261;
  for (let i = 0; i < salt.length; i++) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 把 K 考拆成 n 级平缓递增序列（非降、相邻差≤1、每级 1~4）；优秀者偏好更多 1 考拔擢台阶 */
function deriveCareerExamSteps(K: number, n: number, talented: boolean): number[] | null {
  const all: number[][] = [];
  const rec = (i: number, prev: number, left: number, cur: number[]) => {
    if (i === n) {
      if (left === 0) all.push(cur.slice());
      return;
    }
    const lo = i === 0 ? 1 : Math.max(1, prev);
    const hi = i === 0 ? 4 : Math.min(4, prev + 1);
    for (let v = lo; v <= hi; v++) {
      if (left - v < (n - i - 1) || left - v > (n - i - 1) * 4) continue;
      cur.push(v);
      rec(i + 1, v, left - v, cur);
      cur.pop();
    }
  };
  rec(0, 1, K, []);
  if (!all.length) return null;
  all.sort((a, b) => {
    const oa = a.filter((v) => v === 1).length;
    const ob = b.filter((v) => v === 1).length;
    if (oa !== ob) return talented ? ob - oa : oa - ob;
    return a.join(',').localeCompare(b.join(','));
  });
  return all[0];
}

/** 选取贴近 20 岁、在 18~24 浮动且能凑出平缓考数的入仕年龄，返回 { entryAge, steps } */
function deriveOpeningCareerPlan(age: number, n: number, tenure: number, id: string): { entryAge: number; steps: number[] } | null {
  const talented = hashSalt32(`${id}|exam_promote`) % 3 === 0;
  const entries = [20, 19, 21, 18, 22, 23, 24]; // 优先贴近 20 岁
  for (const entryAge of entries) {
    const target = (age - entryAge) * 4 - tenure;
    if (target < 0) continue;
    const steps = deriveCareerExamSteps(Math.floor(target / 12), n, talented);
    if (steps) return { entryAge, steps };
  }
  return null;
}

export function createOfficial(
  rng: SeededRng,
  id: string,
  faction: FactionId,
  usedNames: Set<string>,
  royalSurname: string,
  opts?: {
    age?: number;
    entryPath?: EntryPath;
    officeId?: string | null;
    officeLabel?: string;
    intelLevel?: 0 | 1 | 2;
    minAdmin?: number;
    minMilitary?: number;
    hometownDaoId?: DaoId;
    /** v2.3：限定籍贯候选池；仍只调用一次 rng.pick，主 RNG 次数不变 */
    forcedHometownDaoIds?: readonly DaoId[];
    /** v2.3：排除籍贯候选池；开局观风三席据此来自不同道 */
    forbiddenHometownDaoIds?: readonly DaoId[];
    /**
     * v2.6 第13批：开局确定性预设出身（科举/荫补/吏员/军功等）。
     * 仅覆盖掷骰结果、不跳过掷骰链，主 RNG 次数与顺序零漂移。
     * opts.entryPath 仍保持既有短路语义（传了就不掷骰）；此参数用于开局造人。
     */
    forcedEntryPath?: EntryPath;
    /** v2.6 第14批：吏员迁转分轨（文=县署、武=武英院）；仅吏员出身生效，零 RNG */
    forcedClerkTrack?: '文' | '武';
    overrideName?: string;
    royalMemberId?: string;
    /**
     * v0.35：新档起皇权势力只含宗室血亲/远支/外戚，开局无玉牒身份者改归此派系。
     * 掷骰链仍按原 faction 走完（零主 RNG 漂移），仅在物名/出身/派系/履历/志文上纯写字段重定。
     */
    openingImperialReassign?: FactionId;
  }
): Official {
  const name = opts?.overrideName ?? generateOfficialName(rng, faction, usedNames, royalSurname);
  let entryPath: EntryPath;
  if (opts?.entryPath !== undefined) {
    // 既有调用点（科举录取/三军战功/恩荫折等）：保持短路，不掷骰，序列不变。
    entryPath = opts.entryPath;
  } else {
    // 掷骰链次数与顺序完全保留；开局预设出身时以 forcedEntryPath 覆盖结果。
    const rolled: EntryPath = faction === 'eunuch'
      ? '内廷选入'
      : faction === 'imperial'
      ? name.startsWith(royalSurname)
        ? '宗室授爵'
        : rng.chance(0.6) ? '荫补' : '荫补' // 保留掷骰，v2.6 起两枝均归荫补
      : faction === 'qingliu'
      ? rng.chance(0.78)
        ? '科举'
        : '吏员迁转'
      : faction === 'shijia'
      ? rng.chance(0.68)
        ? '荫补'
        : '科举'
      : faction === 'xungui'
      ? rng.chance(0.75)
        ? '荫补'
        : '荫补' // 保留掷骰，v2.6 起两枝均归荫补
      : faction === 'haoqiang'
      ? deriveHaoqiangEntryPath(`haoqiang_entry:${id}`) // v0.34：豪强亦可科举入仕，确定性派生、主 RNG 零消耗
      : '荫补';
    entryPath = opts?.forcedEntryPath ?? rolled;
  }

  // 职级梯度：有实职者按职位定档（低于致仕线）；荫补略年轻、科举略长，但都收在区间内。
  let age: number;
  if (opts?.age !== undefined) {
    age = opts.age;
  } else if (opts?.officeId) {
    const [lo, hi] = openingAgeRange(opts.officeId);
    const shift = entryPath === '荫补' ? -3 : entryPath === '科举' ? 2 : 0;
    age = Math.max(lo, Math.min(hi, rng.int(lo, hi) + shift));
  } else {
    age = entryPath === '荫补' ? rng.int(24, 48) : rng.int(28, 50);
  }
  const isMartial = faction === 'xungui' || faction === 'imperial';
  // lifespan 必须显著高于 age，避免开局即触及寿限；最低保证 age+10。
  const lifespan = Math.max(age + 10, isMartial ? rng.int(60, 78) : rng.int(64, 82));

  const baseAdmin =
    faction === 'qingliu'
      ? rng.int(64, 90)
      : faction === 'shijia'
      ? rng.int(55, 82)
      : faction === 'eunuch'
      ? rng.int(48, 76)
      : faction === 'haoqiang'
      ? rng.int(45, 72)
      : rng.int(40, 68);

  const baseMil =
    faction === 'xungui'
      ? rng.int(66, 92)
      : faction === 'imperial'
      ? rng.int(58, 84)
      : rng.int(25, 58);

  const admin = Math.max(opts?.minAdmin ?? 25, Math.min(96, baseAdmin));
  const military = Math.max(opts?.minMilitary ?? 20, Math.min(96, baseMil));
  const prestige = rng.int(45, 84);
  const ambition = faction === 'eunuch' ? rng.int(42, 78) : rng.int(30, 76);
  const loyalty = faction === 'eunuch' || faction === 'imperial' ? rng.int(68, 92) : rng.int(52, 82);
  const corruption =
    faction === 'haoqiang' || faction === 'eunuch'
      ? rng.int(28, 72)
      : faction === 'shijia'
      ? rng.int(22, 62)
      : rng.int(10, 52);

  const daoIds: DaoId[] = ['jingji', 'shuofang', 'hanning', 'qinglan', 'xuanhe', 'taining', 'chengping'];
  // v2.3：开局观风三席分道、换届候选承主荐人本籍，都通过过滤候选池实现；
  // 无论是否过滤，仍只掷一次 rng.pick，避免主 RNG 次数漂移。
  const forcedHometown = opts?.forcedHometownDaoIds;
  const forbiddenHometown = opts?.forbiddenHometownDaoIds;
  const hometownPool = forcedHometown?.length
    ? forcedHometown
    : forbiddenHometown?.length
    ? daoIds.filter((id) => !forbiddenHometown.includes(id))
    : daoIds;
  const hometownDaoId = opts?.hometownDaoId ?? rng.pick(hometownPool.length ? hometownPool : daoIds);

  // v2.7 第15批：本任季数与履历季数共用同一次掷骰，消除开局「本任N季/履历M季」错位。
  // 三次掷骰（本任 / 性情 / 履历）次数与顺序保持原样，主 RNG 序列零漂移；旧档不追溯。
  const hasPost = Boolean(opts?.officeId);
  const tenureSeasons = hasPost ? rng.int(1, 7) : 0;
  const personality = generatePersonality(rng);
  if (hasPost) rng.int(1, 7); // 原履历季数掷骰保留次数、结果弃用（本任与履历共用 tenureSeasons）

  // v0.35：新档起皇权势力仅宗室血亲/远支/外戚；开局无玉牒身份者改归指定派系。
  // 以上掷骰链全部按原 faction 走完、分毫未动，以下只做纯写字段重定：去国姓、去宗室出身、改派系与志文。
  const reassignFaction =
    faction === 'imperial' && !opts?.royalMemberId && opts?.openingImperialReassign
      ? opts.openingImperialReassign
      : undefined;
  let finalName = name;
  let finalEntryPath = entryPath;
  if (reassignFaction) {
    if (finalName.startsWith(royalSurname)) {
      const pool = SURNAMES.xungui.filter((s) => s !== royalSurname);
      const hash = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
      for (let k = 0; k < pool.length; k++) {
        const candidate = pool[(hash + k) % pool.length] + finalName.slice(royalSurname.length);
        if (!usedNames.has(candidate)) {
          usedNames.delete(finalName);
          usedNames.add(candidate);
          finalName = candidate;
          break;
        }
      }
    }
    if (finalEntryPath === '宗室授爵') finalEntryPath = '荫补';
  }
  const finalFaction = reassignFaction ?? faction;
  const official: Official = {
    id,
    name: finalName,
    faction: finalFaction,
    entryPath: finalEntryPath,
    age,
    lifespan: Math.max(age + 6, lifespan),
    admin,
    military,
    prestige,
    ambition,
    loyalty,
    corruption,
    intelLevel: opts?.intelLevel ?? (opts?.officeId && !opts.officeId.includes(':') ? 1 : 0),
    royalMemberId: opts?.royalMemberId,
    status: opts?.officeId ? 'active' : 'reserve',
    officeId: opts?.officeId ?? null,
    officeLabel: opts?.officeLabel ?? '待缺候补',
    tenureSeasons,
    personality,
    conductLog: [],
    careerHistory: opts?.officeId ? [{
      officeId: opts.officeId,
      officeLabel: opts.officeLabel ?? '待缺候补',
      startTurn: 1,
      seasons: tenureSeasons,
    }] : [],
    hasHeir: faction !== 'eunuch' && rng.chance(0.84),
    hometownDaoId,
    bio: `${finalEntryPath}出身，籍贯${RAW_GEO_TABLE.find((d) => d.id === hometownDaoId)?.name ?? '京畿道'}，${FACTION_META[finalFaction].name}脉络人物。`,
    scandalFlag: corruption > 60 && rng.chance(0.45),
    cliqueTag: rng.pick(['同乡故旧', '座师门生', '世姻联宗', '旧部同袍']),
  };
  // v2.0（2026-12-12）：三品以上高官按升迁路线逆推完整履历，使开局卷宗与升迁设定自洽。
  // v2.7 第15批：四级及以下同样补齐前资，按升迁阶梯顺序截断，只留低于本任及同秩迁重前一阶的档位；
  //   六级知县/县尉本任即起授，截断后无前资，仅一条本任履历（出身栏已说明其来路）。
  // 用 id 派生每级任职季数（确定性、不消费 RNG，避免影响历史 AB 基线），末级年龄与季数相符。
  // 此处只需按 officeId 的前缀/正则判品级，不依赖具体 state，故传最小空壳。
  const gradeProbe = {} as import('../types/game').GameState;
  // 观风参议是地方豪强列席朝廷，不走文官铨选升迁，故不逆推任何履历。
  const isGuanfengSeat =
    official.officeId?.startsWith('guanfeng_') || official.officeLabel?.includes('观风参议');
  // v2.7 第17批：皇室宗亲非臣僚，除殿前司本任外不编造任职履历（皇子成年掌兵同理）。
  const isRoyalMember = Boolean(official.royalMemberId) || official.id === 'off_royal_brother';
  if (official.officeId && !isGuanfengSeat && !isRoyalMember) {
    const postGrade = gradeOfOffice(official.officeId, gradeProbe);
    const fullLadder = careerLadderFor(official.officeId, gradeProbe, fortLadderEligible(official.officeId, official.faction));
    // 三品以上维持原完整链；六级本任即起授、无前资；
    // 四五级截断到「本任在阶梯中的对应项」之前（剔除本任及同秩后续台阶），
    // 再只保留品级不低于本任的档位，使防御使→经略使、观察使→安抚使、知州→知府、
    // 都监/知军→钤辖等同秩迁重前一阶不断档，且不把知府误带进知州履历。
    let ladder: typeof fullLadder;
    if (postGrade <= 3) {
      ladder = fullLadder;
    } else if (postGrade >= 6) {
      ladder = [];
    } else {
      const selfIdx = fullLadder.findIndex((step) => official.officeLabel.endsWith(step.officeLabel));
      const prefix = selfIdx >= 0 ? fullLadder.slice(0, selfIdx) : fullLadder;
      ladder = prefix.filter((step) => ladderStepGrade(step) >= postGrade);
    }
    if (ladder.length) {
      // v0.34：统一「三年一考、平缓递增」开局履历——以入仕年龄（18~24 浮动贴近 20）吸收余数，
      // 使各级任期皆为 12 季整数倍、逐级不降、累计年资对齐现年；部分优秀者一考上上拔擢。
      // 替换旧版「均分 + 0~2 季扰动 + 中低层封顶 16 季」，纯 id 派生、零主 RNG 消耗。
      const tenure = Math.max(1, official.tenureSeasons);
      const plan = deriveOpeningCareerPlan(official.age, ladder.length, tenure, official.id);
      if (plan) {
        let cursor = 1;
        const full: typeof official.careerHistory = [];
        ladder.forEach((step, idx) => {
          const seasons = plan.steps[idx] * 12;
          full.push({
            officeId: step.officeId,
            officeLabel: step.officeLabel,
            startTurn: cursor,
            seasons,
            ...(postGrade <= 3 && idx === ladder.length - 1 ? { acting: true } : {}),
          });
          cursor += seasons;
        });
        // 末段接当前实职；季数直接复用本任 tenureSeasons，不再另行掷骰。
        full.push({ officeId: official.officeId, officeLabel: official.officeLabel, startTurn: cursor, seasons: tenure });
        official.careerHistory = full;
      }
    }
  }
  // 2026-12-05：内部反侦察特质由 id 确定性派生，不额外消耗 rng，旧档自然缺省。
  official.counterIntel = deriveCounterIntelTrait(official.id, official.personality, official.corruption, official.faction);
  // 2026-12-09：隐秘特质/隐秘记录由 id 确定性派生，不消耗 rng，旧档自然缺省（供澄闻殿逐问递进披露）。
  const hiddenTrait = deriveHiddenTrait(official.id, official.corruption, official.admin, official.military, official.personality);
  if (hiddenTrait) official.hiddenTrait = hiddenTrait;
  const hiddenSecrets = deriveHiddenSecrets(official.id, official.corruption, official.scandalFlag, official.ambition);
  if (hiddenSecrets) official.hiddenSecrets = hiddenSecrets;
  // 2026-12-05 第3项：科举同年批次同样从 id 派生，不额外消耗 rng，避免影响历史 AB 基线。
  const cohort = deriveExamCohort(official.id, official.entryPath);
  if (cohort !== undefined) official.examCohort = cohort;
  // v2.6 第14批：吏员迁转分轨写入；仅吏员出身落值，其余出身不写旧档兼容字段。
  if (official.entryPath === '吏员迁转') {
    official.clerkTrack = opts?.forcedClerkTrack ?? ((official.military ?? 0) >= 55 ? '武' : '文');
  }
  return official;
}

export function createCountyCandidate(
  rng: SeededRng,
  recommender: Official | undefined,
  usedNames: Set<string>,
  royalSurname: string,
  isFrontierFort: boolean
): RecommendedCandidate {
  const faction: FactionId = isFrontierFort
    ? 'xungui'
    : recommender && rng.chance(0.76)
    ? recommender.faction === 'imperial'
      ? 'qingliu'
      : recommender.faction
    : rng.pick<FactionId>(['qingliu', 'shijia', 'haoqiang']);

  const name = generateOfficialName(rng, faction, usedNames, royalSurname);
  const isNepotism = recommender ? rng.chance(0.42) : rng.chance(0.2);
  const corruption = isNepotism ? rng.int(35, 82) : rng.int(12, 65);
  const hasHiddenCrime = corruption >= 58 && rng.chance(0.65);

  const entryPath: EntryPath = isFrontierFort
    ? '荫补'
    : faction === 'qingliu'
    ? rng.chance(0.7)
      ? '科举'
      : '吏员迁转'
    : faction === 'shijia'
    ? '荫补'
    : faction === 'haoqiang'
    ? deriveHaoqiangEntryPath(`county_candidate:${name}`) // v0.34：豪强荐举候选亦可科举入仕，确定性派生、主 RNG 零消耗
    : '荫补'; // v2.6 第13批：举荐只是授官动作，不再是入仕来源。

  const admin = isNepotism ? rng.int(38, 72) : rng.int(52, 86);
  const military = isFrontierFort ? rng.int(58, 86) : rng.int(28, 60);

  return {
    id: `cand_${rng.int(100000, 999999)}`,
    name,
    faction,
    entryPath,
    age: rng.int(24, 46),
    admin,
    military,
    corruption,
    isNepotism,
    hasHiddenCrime,
    hometownNote: `${rng.pick(RAW_GEO_TABLE).name}人氏，${entryPath}出身`,
    reputationNote: isFrontierFort
      ? '久历边堡军伍，勋贵旧部所推举。'
      : rng.pick(['乡评称其干练明敏', '素有清名，文书娴熟', '地方望族所赞，擅理催科', '积年吏员升补，熟稔案牍']),
  };
}

/** 锁派职位不计官职权重：这类职位（内廷诸职/边境武职/观风参议/皇城司）无论任谁都只能是该派、
 *  罢免也只能补同派，计入势力只会让警戒线成为玩家无法通过人事改变的死数。
 *  改由「制度性固定基数 + 可竞争职位权重 + 行为修正(eventModifier)」驱动：
 *  固定基数代表该派不可撼动的基本盘（不随单个任命浮动），可竞争职位的增减仍能推动越线，
 *  玩家「断然削夺」罢免可竞争要职即可真正降低势力。 */
const BASE_POWER: Partial<Record<FactionId, number>> = {
  eunuch: 30,   // 内廷四职制度性常设岗
  xungui: 60,   // 边境武职（经略/防御/府州武官/县尉/边县）制度性基本盘
  // v0.33 豪强地方三老：原 50 拆为「固定底盘 31 + 三老动态贡献」，
  // 由 sanlaoPowerContribution 逐内地县按隐田率派生，开局总量近似平移（≈70），
  // 清丈降隐田则势力真实回落；三老不设实体、不新增字段、零主 RNG。
  haoqiang: 31, // 乡绅基层固定底盘（动态部分见第 4 步三老贡献）
};

export function calculateAllFactionPowers(state: GameState): void {
  const factionList: FactionId[] = ['imperial', 'qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'];
  const totals: Record<FactionId, number> = {
    imperial: 0,
    qingliu: 0,
    xungui: 0,
    shijia: 0,
    haoqiang: 0,
    eunuch: 0,
  };

  // 1. Central offices weight
  // v2.2：锁派职位（观风参议/四宦官/皇城司等）不计势力——任谁都只能是该派、罢免也只能补同派，
  // 计入只会让警戒线成为玩家无法通过人事改变的死数；宦官另走固定基数，口径一致。
  (Object.keys(state.centralOffices) as CentralOfficeId[]).forEach((oid) => {
    const slot = state.centralOffices[oid];
    if (slot.holderId) {
      const off = state.officials[slot.holderId];
      if (off && off.status === 'active') {
        // 皇权势力（血亲/远支/外戚）与皇帝心腹近臣不计入任何派系势力值，避免顶高警戒线；
        // 心腹转出原派系时原派系少一份职位权重、皇权不涨，五派配平守恒
        if (off.kinClass || off.confidant) return;
        if (lockedFactionOfOffice(oid, state)) return;
        const def = CENTRAL_OFFICES[oid];
        totals[off.faction] += def.weight;
        totals[off.faction] += Math.round(off.prestige * 0.1);
      }
    }
  });

  // 2. Dao & Prefecture offices weight（锁派职位同样不计）
  Object.entries(state.localOffices).forEach(([oid, slot]) => {
    if (!slot.holderId) return;
    const off = state.officials[slot.holderId];
    if (!off || off.status !== 'active') return;
    if (off.kinClass || off.confidant) return; // 皇权势力与心腹近臣不计任何派系势力
    if (lockedFactionOfOffice(oid, state)) return;
    const isDao = oid.startsWith('dao:');
    const weight = isDao ? 4.5 : 1.8;
    totals[off.faction] += weight;
    totals[off.faction] += off.prestige * (isDao ? 0.025 : 0.01);
  });

  // 3. County-level weight (架构书第二章第二节：县级权重低于道府，但数量堆积可暗中抬高势力越线)
  // 边境堡寨知县/县尉锁勋贵，不计势力；内地知县为可竞争职位照旧计入。
  Object.values(state.counties).forEach((c) => {
    if (c.magistrateFaction && c.magistrateName) {
      // 皇权势力与心腹近臣任知县亦不计任何派系势力
      if (c.magistrateOfficialId && (state.officials[c.magistrateOfficialId]?.kinClass || state.officials[c.magistrateOfficialId]?.confidant)) return;
      if (lockedFactionOfOffice(`county:${c.id}`, state)) return;
      totals[c.magistrateFaction] += c.isFrontierFort ? 0.95 : 0.75;
    }
  });

  // 4. Add event modifiers and update states
  factionList.forEach((fid) => {
    const f = state.factions[fid];
    // 锁派职位已在 1~3 步排除；totals 只剩可竞争职位权重。
    // eunuch 仍完全不看职位权重（内廷职全锁），只用固定基数；勋贵/豪强用固定基数 + 可竞争职位权重。
    const base = BASE_POWER[fid] ?? 0;
    // v0.33 豪强地方三老动态贡献：以隐田率派生、随清丈起伏，与底盘 31 守恒平移
    const sanlaoBonus = fid === 'haoqiang' ? sanlaoPowerContribution(state) : 0;
    const competitive = fid === 'eunuch' ? 0 : totals[fid];
    const computed = Math.max(0, Math.round(base + sanlaoBonus + competitive + f.eventModifier));
    f.power = computed;
    if (fid === 'imperial') {
      f.crisisStage = 0;
      return;
    }
    if (computed >= f.warningThreshold) {
      f.crisisStage = 2;
    } else if (computed >= Math.round(f.warningThreshold * 0.85)) {
      f.crisisStage = 1;
    } else {
      f.crisisStage = 0;
    }
  });
}

/**
 * 开局预置缺额（2026-11-23 用户确认）：让新君一开局即见各级荐举机制。
 * 分级总数：二级1 / 三级1 / 四级2 / 五级1（另有青澜、宣和两县教学缺额，县级合计3）。
 * v2.7 第18批：二级、三级中央官开局全部满员（高层只留大理寺卿一缺）；原腾缺掷骰照常消耗、
 * 结果弃用，主 RNG 零漂移。四级2 / 五级1 + 两县教学缺照旧。
 * 地点与人选每局随机，只固定数量；原任官按 death/retirement/mourning 转非在任状态。
 * 反馈：二/三级 vacancy.turn=1 当季即折；四级 turn=1 隔1季（出折条件 v.turn<state.turn）；
 *       五级靠县级举荐折既有 0.7 概率、延迟数季自然出现。
 */
function applyOpeningVacancies(state: GameState, rng: SeededRng): void {
  const reasonPool: Array<'death' | 'retirement' | 'mourning'> = ['death', 'retirement', 'mourning'];
  const vacateSlot = (officeId: string, isCentral: boolean) => {
    const slot = isCentral ? state.centralOffices[officeId as CentralOfficeId] : state.localOffices[officeId];
    if (!slot || !slot.holderId) return false;
    const holder = state.officials[slot.holderId];
    const reason = rng.pick(reasonPool);
    if (holder) {
      holder.status = reason === 'mourning' ? 'mourning' : reason === 'retirement' ? 'retired' : 'reserve';
      if (reason === 'mourning') holder.mourningRemaining = 9;
      holder.officeLabel = reason === 'death' ? '前任病故' : reason === 'retirement' ? '致仕荣休' : '丁忧守制';
      holder.officeId = null;
    }
    slot.holderId = null;
    slot.vacantSeasons = 1;
    slot.vacancyReason = reason;
    if (!state.pendingVacancies) state.pendingVacancies = [];
    if (!state.pendingVacancies.some((v) => v.officeId === officeId)) {
      state.pendingVacancies.push({ officeId, reason, turn: state.turn });
    }
    return true;
  };

  // v2.7 第18批：高层中央官开局满员，取消二级、三级腾缺。
  // 掷骰次数与顺序照旧消耗、结果弃用（二级 1 选职+1 原因；三级 2×(选职+原因)），主 RNG 序列零漂移。
  // 二级：三省长官与枢密院两使（不取殿前司=皇弟，不动观风/内廷）
  const rank2 = ['shangshuling', 'zhongshuling', 'shizhong', 'shumishi', 'shumi_fushi'];
  rng.pick(rank2);
  rng.pick(reasonPool); // 原 vacateSlot 内原因掷骰

  // 三级：六部尚书+御史中丞+翰林+宗正，以及道级文武
  const rank3Central = ['libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu', 'yushi_zhongcheng', 'hanlin_xueshi', 'zongzheng_qing'];
  const rank3Local = Object.keys(state.localOffices).filter((id) => /^dao:[^:]+:(civil|defense|expedition)$/.test(id));
  const rank3Pool = [...rank3Central.map((id) => ({ id, isCentral: true })), ...rank3Local.map((id) => ({ id, isCentral: false }))];
  for (let i = 0; i < 2 && rank3Pool.length > 0; i++) {
    rng.int(0, rank3Pool.length - 1); // 原选职掷骰
    rng.pick(reasonPool);            // 原原因掷骰
    rank3Pool.splice(0, 1);
  }

  // 四级：府州长官与府州武官随机取2
  const rank4Pool = Object.keys(state.localOffices).filter((id) => /^pf:[^:]+:(gov|mil)$/.test(id));
  for (let i = 0; i < 2 && rank4Pool.length > 0; i++) {
    const idx = rng.int(0, rank4Pool.length - 1);
    const officeId = rank4Pool.splice(idx, 1)[0];
    vacateSlot(officeId, false);
  }

  // 五级：普通县（非边地寨堡、排除已有教学缺额）随机取1
  const excluded = new Set(
    state.memorials.filter((m) => !m.resolved && m.kind === 'county_recommendation').map((m) => m.countyId)
  );
  const rank5Pool = Object.values(state.counties).filter(
    (c) => !c.isFrontierFort && c.magistrateName && !excluded.has(c.id) && c.vacantSeasons === 0
  );
  for (let i = 0; i < 1 && rank5Pool.length > 0; i++) {
    const idx = rng.int(0, rank5Pool.length - 1);
    const c = rank5Pool.splice(idx, 1)[0];
    const reason = rng.pick(reasonPool);
    c.magistrateName = null;
    c.magistrateFaction = null;
    c.magistrateId = null;
    c.magistrateOfficialId = undefined;
    c.vacantSeasons = 1;
    void reason; // 县级缺口原因不必单列，举荐折生成时以"出缺待补"叙述
  }
}

/**
 * v2.7 第18批：大理寺卿两名「崇文殿待制」接任者（演示合例实授与加权署理两途）。
 * - 清流：原御史中丞（正三品），无过被腾阙入录 → 秩同正三品，补大理寺卿（三品）合例实授、不加权。
 * - 世家：原翰林学士（正三品），考课下下、无合例下位阙，降一等入录 → 秩同正四品，
 *   补大理寺卿时资序未足，须加「权」字署理（hasGradeCredential 按降后品判，不新增字段）。
 * - 用独立派生 RNG 造人（不碰主 rng）、共享 usedNames 避免撞名；待制为 reserve，不计开局派系势力。
 */
function installDaliSuccessors(
  state: GameState,
  seed: number,
  usedNames: Set<string>,
  royalSurname: string,
): void {
  const specs: Array<{ id: string; faction: FactionId; fromOffice: string; fromLabel: string; demoted: boolean }> = [
    { id: 'off_daizhi_dali_qingliu', faction: 'qingliu', fromOffice: 'yushi_zhongcheng', fromLabel: CENTRAL_OFFICES.yushi_zhongcheng.name, demoted: false },
    { id: 'off_daizhi_dali_shijia', faction: 'shijia', fromOffice: 'hanlin_xueshi', fromLabel: CENTRAL_OFFICES.hanlin_xueshi.name, demoted: true },
  ];
  const derived = new SeededRng((seed ^ 0x44414c49) | 0); // 'DALI' 派生盐，独立序列
  specs.forEach((spec) => {
    if (state.officials[spec.id]) return;
    // 借 createOfficial 生成完整三品履历（用原职槽位定档），派生 RNG 不影响主序列。
    const off = createOfficial(derived, spec.id, spec.faction, usedNames, royalSurname, {
      officeId: spec.fromOffice,
      officeLabel: spec.fromLabel,
      intelLevel: 1,
      minAdmin: 70,
      minMilitary: 20,
      forcedEntryPath: '科举', // 科举文轨，避开「文荫补不得升中央官」
    });
    if (spec.demoted) {
      off.bio = `前朝${spec.fromLabel}，考课下下而无合例下位阙，降一等入崇文殿待制候缺；秩同正四品，补三品阙须权署。`;
      markDemotedDaizhi(off, spec.fromOffice, gradeOfOffice(spec.fromOffice, state), 1);
    } else {
      off.bio = `前朝${spec.fromLabel}，无过被腾阙，入崇文殿待制候缺；秩同原职，遇同级阙优先起补。`;
      markDaizhi(off, spec.fromOffice, 1);
    }
    state.officials[off.id] = off;
  });
}

/** 开局皇弟封号：官员职衔与玉牒 title 共用同一常量，避免「皇弟亲王」身份泛称泄露到可见文案 */
const INITIAL_BROTHER_TITLE = '靖安亲王';

export function createInitialGameState(config: NewDynastyConfig): GameState {
  const seed = config.seed ?? ((Date.now() & 0x7fffffff) || 20261119);
  const rng = new SeededRng(seed);
  const difficultyConfig = getDifficultyConfig({ difficulty: config.difficulty } as GameState);
  const usedNames = new Set<string>([`${config.surname}${config.emperorName}`]);

  const officials: Record<string, Official> = {};
  const centralOffices = {} as Record<CentralOfficeId, OfficeSlot>;
  const localOffices: Record<string, OfficeSlot> = {};
  const daos = {} as Record<DaoId, DaoData>;
  const prefectures: Record<string, PrefectureData> = {};
  const counties: Record<string, CountyData> = {};

  // 1. Imperial brother (开局即由皇弟领殿前司、掌皇城禁军，首皇子成年时触发交权)
  // 2026-12-04：皇弟名也须全局去重，避免与后续官员/宗室撞名。
  let brotherGiven = rng.pick(GIVEN_NAMES.royalMale);
  if (usedNames.has(`${config.surname}${brotherGiven}`)) {
    brotherGiven = GIVEN_NAMES.royalMale.find((g) => !usedNames.has(`${config.surname}${g}`)) ?? brotherGiven;
  }
  const brotherFullName = `${config.surname}${brotherGiven}`;
  usedNames.add(brotherFullName);

  const brotherOfficial = createOfficial(rng, 'off_royal_brother', 'imperial', usedNames, config.surname, {
    overrideName: brotherFullName,
    age: 18,
    entryPath: '宗室授爵',
    royalMemberId: 'royal_brother',
    officeId: 'dianqiansi',
    officeLabel: `殿前司都指挥使（${INITIAL_BROTHER_TITLE}）`,
    intelLevel: 2,
    minAdmin: 58,
    minMilitary: 76,
    hometownDaoId: 'jingji',
  });
  brotherOfficial.loyalty = 82;
  brotherOfficial.ambition = 54;
  // 皇室掌京城禁军：开局即由皇弟暂领殿前司都指挥使，登基首朝吏部奏请追认册封；
  // 待首皇子十六岁成年按制交还兵权。唯皇弟身故且无成年皇子时，方由宦官暂署。
  brotherOfficial.bio = `先帝次子、当今御弟，封靖安亲王，年十八。皇室世掌皇城禁军，登基之初由其暂领殿前司都指挥使，待首皇子十六岁成年，按制交还兵权。`;
  officials[brotherOfficial.id] = brotherOfficial;

  // 2. Populate Central Offices according to architecture book defaults
  const centralInitialFaction: Record<CentralOfficeId, FactionId> = {
    shangshuling: 'qingliu',
    zhongshuling: 'qingliu',
    shizhong: 'shijia',
    libu_personnel: 'qingliu',
    hubu: 'qingliu',
    libu_rites: 'qingliu',
    bingbu: 'qingliu',
    xingbu: 'qingliu',
    gongbu: 'qingliu',
    yushi_zhongcheng: 'qingliu',
    dali_qing: 'qingliu',
    hanlin_xueshi: 'shijia',
    zongzheng_qing: 'shijia',
    dasinong_qing: 'qingliu',
    shumishi: 'xungui',
    shumi_fushi: 'qingliu',
    shumi_qianshu: 'xungui',
    dianqiansi: 'imperial',
    guanfeng_1: 'haoqiang',
    guanfeng_2: 'haoqiang',
    guanfeng_3: 'haoqiang',
    bingbi_taijian: 'eunuch',
    jianjun_dugong: 'eunuch',
    suwei_taijian: 'eunuch',
    xuncha_zhongshi: 'eunuch',
  };

  // v2.6 第13批：开局中央官出身预设——文官多数科举，少数荫补（两考上上特旨拔擢的先例，≤5人），
  // 武官按军功/内廷，宦官内廷。未列者一律科举。仅覆盖掷骰结果、掷骰链照常消耗，主 RNG 零漂移。
  const centralEntryPath: Partial<Record<CentralOfficeId, EntryPath>> = {
    shizhong: '荫补',          // 世家文官：荫补两考上上特旨拔擢先例
    hanlin_xueshi: '荫补',     // 世家翰林学士：荫补特旨先例
    zongzheng_qing: '荫补',    // 世家宗正寺卿：荫补特旨先例（宗室事务由宗室荫补掌，合例）
    shumishi: '军功',          // 枢密使：武官军功入枢
    shumi_qianshu: '军功',     // 佥书：武官入枢正途台阶
    bingbi_taijian: '内廷选入',
    jianjun_dugong: '内廷选入',
    suwei_taijian: '内廷选入',
    xuncha_zhongshi: '内廷选入',
  };

  // v2.3：开局三名观风参议来自不同道，避免「三方同籍」破坏本籍互护的可玩性。
  const guanfengOpeningDaoIds: DaoId[] = [];
  (Object.keys(CENTRAL_OFFICES) as CentralOfficeId[]).forEach((oid) => {
    if (oid === 'dianqiansi') {
      // 皇室掌京城禁军：开局即由皇弟（靖安亲王）暂领殿前司都指挥使，不再由宦官占位。
      // 宦官署理仅作为兜底：登基首朝驳回册封、或皇弟身故且无成年皇子时。
      centralOffices[oid] = { officeId: oid, holderId: 'off_royal_brother', vacantSeasons: 0 };
      return;
    }
    if (oid === 'dali_qing') {
      // v2.6：大理寺卿开局留缺，由常规荐举补入——不为造人额外消耗主 RNG，保持开局序列零漂移。
      // 缺员期间三法司复核票暂缺，正好体现"此缺有人则复核、无人则缺位"的实体价值。
      centralOffices[oid] = { officeId: oid, holderId: null, vacantSeasons: 0 };
      return;
    }
    const def = CENTRAL_OFFICES[oid];
    const faction = centralInitialFaction[oid];
    const offId = `off_c_${oid}`;
    const isGuanfeng = oid.startsWith('guanfeng_');
    const off = createOfficial(rng, offId, faction, usedNames, config.surname, {
      officeId: oid,
      officeLabel: def.name,
      intelLevel: 1,
      minAdmin: def.isMilitary ? 45 : 64,
      minMilitary: def.isMilitary ? 68 : 25,
      forbiddenHometownDaoIds: isGuanfeng ? [...guanfengOpeningDaoIds] : undefined,
      // 未列者：武职（含同知系文臣佐枢、观风、三公）按科举记，保持「文官多数科举」；
      // 实际武职（枢密使/佥书）已在 centralEntryPath 覆盖为军功。
      forcedEntryPath: centralEntryPath[oid] ?? '科举',
    });
    if (isGuanfeng && off.hometownDaoId && !guanfengOpeningDaoIds.includes(off.hometownDaoId as DaoId)) {
      guanfengOpeningDaoIds.push(off.hometownDaoId as DaoId);
    }
    officials[offId] = off;
    centralOffices[oid] = { officeId: oid, holderId: offId, vacantSeasons: 0 };
  });

  // 提举皇城司：皇帝爪牙，不列入 centralOffices（故不上朝、不属内廷），
  // 仅由 intelligence.chiefId 指向，只有到皇城司才能见到其卷宗。副手勾当皇城司公事另在 intelligence.gouDangOfficers。
  const hcsChief = createOfficial(rng, 'off_c_chenghuangsi', 'imperial', usedNames, config.surname, {
    officeId: 'chenghuangsi',
    officeLabel: '提举皇城司',
    entryPath: '荫补', // v2.6：举荐只是授官动作，近臣出身按荫补记
    intelLevel: 1,
    minAdmin: 55,
    minMilitary: 45,
  });
  officials[hcsChief.id] = hcsChief;

  // 3. Populate 7 Daos, 25 Prefectures/Commanderies, 103 Counties/Forts (Table 7)
  RAW_GEO_TABLE.forEach((rawDao) => {
    const civilTitle = rawDao.isFrontier ? '安抚使' : '观察使';
    const civilOfficeId = `dao:${rawDao.id}:civil`;
    const milOfficeId = `dao:${rawDao.id}:defense`;
    const expOfficeId = rawDao.isFrontier ? `dao:${rawDao.id}:expedition` : undefined;
    // 转运使：户部差遣、驻道办事，品级四级半（rankOrder 4.5），低于观察/安抚使、高于州府。
    const transportOfficeId = `dao:${rawDao.id}:transport`;

    const civilFaction: FactionId = rng.chance(0.72) ? 'qingliu' : 'shijia';
    const civilOff = createOfficial(rng, `off_${civilOfficeId}`, civilFaction, usedNames, config.surname, {
      officeId: civilOfficeId,
      officeLabel: `${rawDao.name}${civilTitle}`,
      hometownDaoId: rawDao.id,
      minAdmin: 60,
    });
    officials[civilOff.id] = civilOff;
    localOffices[civilOfficeId] = { officeId: civilOfficeId, holderId: civilOff.id, vacantSeasons: 0 };

    const defenseFaction: FactionId = rawDao.isFrontier ? 'xungui' : rng.chance(0.55) ? 'imperial' : 'xungui';
    const defenseOff = createOfficial(rng, `off_${milOfficeId}`, defenseFaction, usedNames, config.surname, {
      officeId: milOfficeId,
      officeLabel: `${rawDao.name}防御使`,
      hometownDaoId: rawDao.id,
      minMilitary: 65,
      // v0.35：皇权势力仅宗室血亲/远支/外戚；无玉牒身份的内地防御使改归勋贵，掷骰链不变
      openingImperialReassign: 'xungui',
    });
    officials[defenseOff.id] = defenseOff;
    localOffices[milOfficeId] = { officeId: milOfficeId, holderId: defenseOff.id, vacantSeasons: 0 };

    if (expOfficeId) {
      const expOff = createOfficial(rng, `off_${expOfficeId}`, 'xungui', usedNames, config.surname, {
        officeId: expOfficeId,
        officeLabel: `${rawDao.name}经略使`,
        hometownDaoId: rawDao.id,
        minMilitary: 74,
      });
      officials[expOff.id] = expOff;
      localOffices[expOfficeId] = { officeId: expOfficeId, holderId: expOff.id, vacantSeasons: 0 };
    }

    // 转运使由户部差遣，多取清流/世家理财之臣；不计入道级文武同僚序列。
    const transportFaction: FactionId = rng.chance(0.6) ? 'qingliu' : 'shijia';
    const transportOff = createOfficial(rng, `off_${transportOfficeId}`, transportFaction, usedNames, config.surname, {
      officeId: transportOfficeId,
      officeLabel: `${rawDao.name}转运使`,
      hometownDaoId: rawDao.id,
      minAdmin: 58,
    });
    officials[transportOff.id] = transportOff;
    localOffices[transportOfficeId] = { officeId: transportOfficeId, holderId: transportOff.id, vacantSeasons: 0 };

    // v2.0 监察御史：每道一员，清流/世家清望之臣，行政直属御史中丞，监察本道从县至道所有文武官。
    const censorOfficeId = `dao:${rawDao.id}:censor`;
    const censorFaction: FactionId = rng.chance(0.7) ? 'qingliu' : 'shijia';
    const censorOff = createOfficial(rng, `off_${censorOfficeId}`, censorFaction, usedNames, config.surname, {
      officeId: censorOfficeId,
      officeLabel: `${rawDao.name}监察御史`,
      hometownDaoId: rawDao.id,
      minAdmin: 62,
    });
    officials[censorOff.id] = censorOff;
    localOffices[censorOfficeId] = { officeId: censorOfficeId, holderId: censorOff.id, vacantSeasons: 0 };

    daos[rawDao.id] = {
      id: rawDao.id,
      name: rawDao.name,
      regionLabel: rawDao.regionLabel,
      isFrontier: rawDao.isFrontier,
      civilOfficeId,
      militaryOfficeId: milOfficeId,
      expeditionOfficeId: expOfficeId,
      transportOfficeId,
      censorOfficeId,
      troops: rawDao.initialTroops,
      armyType: rawDao.armyType,
      armyMorale: rng.int(74, 86),
      grainStock: (rawDao.isFrontier ? 18000 : 24000) * ECONOMY_SCALE,
      // 2026-12-08 A档（杠杆三）：京兆为帝都坚城，初始城防 72→85，高于边道 80
      fortification: rawDao.id === 'jingji' ? 85 : rawDao.isFrontier ? 80 : 72,
      tuntianRatio: 0,
      tuntianProposed: undefined,
      disaster: null,
      stallSeasons: 0,
    };

    // Prefectures / Zhou / Jun
    rawDao.prefectures.forEach((rawPf) => {
      const isMilZone = rawPf.type === '军';
      const govOfficeId = isMilZone ? null : `pf:${rawPf.id}:gov`;
      const pfMilOfficeId = `pf:${rawPf.id}:mil`;

      let govFaction: FactionId = 'qingliu';
      if (govOfficeId) {
        govFaction = rng.chance(0.55) ? 'qingliu' : rng.chance(0.7) ? 'shijia' : 'haoqiang';
        const govTitle = rawPf.type === '府' ? '知府' : '知州';
        const govOff = createOfficial(rng, `off_${govOfficeId}`, govFaction, usedNames, config.surname, {
          officeId: govOfficeId,
          officeLabel: `${rawPf.name}${govTitle}`,
          hometownDaoId: rawDao.id,
        });
        officials[govOff.id] = govOff;
        localOffices[govOfficeId] = { officeId: govOfficeId, holderId: govOff.id, vacantSeasons: 0 };
      }

      const pfMilTitle = rawPf.type === '军' ? '知军' : rawPf.type === '府' ? '兵马钤辖' : '兵马都监';
      const pfMilFaction: FactionId = rawDao.isFrontier ? 'xungui' : rng.chance(0.55) ? 'imperial' : 'xungui';
      const pfMilOff = createOfficial(rng, `off_${pfMilOfficeId}`, pfMilFaction, usedNames, config.surname, {
        officeId: pfMilOfficeId,
        officeLabel: `${rawPf.name}${pfMilTitle}`,
        hometownDaoId: rawDao.id,
        minMilitary: 55,
        // v0.35：皇权势力仅宗室血亲/远支/外戚；无玉牒身份的内地府州武官改归勋贵，掷骰链不变
        openingImperialReassign: 'xungui',
      });
      officials[pfMilOff.id] = pfMilOff;
      localOffices[pfMilOfficeId] = { officeId: pfMilOfficeId, holderId: pfMilOff.id, vacantSeasons: 0 };

      prefectures[rawPf.id] = {
        id: rawPf.id,
        name: rawPf.name,
        type: rawPf.type,
        daoId: rawDao.id,
        isMilitaryZone: isMilZone,
        governorOfficeId: govOfficeId,
        militaryOfficeId: pfMilOfficeId,
        stationedTroops: PREFECTURE_STATIONED_TROOPS[rawPf.id],
      };

      // Counties / Zhai / Bao
      rawPf.counties.forEach((rawC, idx) => {
        const countyId = `ct_${rawPf.id}_${idx + 1}`;
        const isFort = rawC.type !== '县';
        const magFaction: FactionId = isFort
          ? 'xungui'
          : rng.chance(0.42)
          ? govFaction
          : rng.pick<FactionId>(['qingliu', 'shijia', 'haoqiang']);

        const magName = generateOfficialName(rng, magFaction, usedNames, config.surname);
        // 县尉：仅"县"设此武官（寨主/堡监押本身即武职，不另置）；多以勋贵或世家任之。
        const marshalFaction: FactionId | undefined = isFort ? undefined : rng.chance(0.55) ? 'xungui' : rng.pick<FactionId>(['shijia', 'qingliu']);
        const marshalName = marshalFaction ? generateOfficialName(rng, marshalFaction, usedNames, config.surname) : undefined;
        counties[countyId] = {
          id: countyId,
          name: rawC.name,
          type: rawC.type,
          prefectureId: rawPf.id,
          daoId: rawDao.id,
          isFrontierFort: isFort,
          taxBase: rawC.baseTax,
          hiddenLandRate: isFort ? 0 : magFaction === 'haoqiang' ? rng.int(16, 30) / 100 : magFaction === 'shijia' ? rng.int(12, 24) / 100 : rng.int(4, 14) / 100,
          // V1.2：人丁与商业发展度——清丈田亩、编审人丁、商埠发育皆动态影响税入
          // 2026-12-10 方案B：所有普通县（含边境军管道）人丁 ×8，与兵额相称；寨/堡为纯军事据点，人丁保持原值。
          // 边境道实行军管（不设文官）而非无人区：有平民、有田、有丁税，兵丁比偏高是战略重地驻军比例所致。
          // RNG 调用次数不变（仍是一次 rng.int），随机序列零漂移；丁税系数按人口尺度下调，见 simulation.ts。
          registeredPop: isFort ? rng.int(800, 2200) : Math.round(rawC.baseTax * rng.int(9, 15) * 8),
          hiddenPopRate: isFort ? 0.02 : magFaction === 'haoqiang' ? rng.int(12, 26) / 100 : rng.int(4, 16) / 100,
          commerce: isFort ? rng.int(8, 22) : rawDao.id === 'qinglan' || rawDao.id === 'xuanhe'
            ? rng.int(52, 74)
            : rawDao.id === 'jingji'
            ? rng.int(58, 80)
            : rng.int(22, 48),
          security: rng.int(68, 86),
          morale: rng.int(66, 84),
          // 2026-12-10：流民规模上调（原 10~65 太少，与放大后的人丁/兵额体系失衡）
          // 仍是单次 rng.int，RNG 调用次数不变、随机序列零漂移
          refugees: isFort ? 0 : rng.int(60, 220),
          magistrateId: `mag_${countyId}`,
          magistrateFaction: magFaction,
          magistrateAdmin: rng.int(50, 82),
          magistrateCorruption: magFaction === 'haoqiang' ? rng.int(26, 62) : rng.int(12, 48),
          magistrateName: magName,
          magistrateTenure: rng.int(1, 9),
          marshalId: marshalName ? `mar_marshal_${countyId}` : null,
          marshalName,
          marshalFaction,
          marshalMilitary: marshalName ? rng.int(58, 84) : 0,
          marshalCorruption: marshalName ? rng.int(10, 44) : 0,
          marshalTenure: marshalName ? rng.int(1, 7) : 0,
          vacantSeasons: 0,
          underInvestigation: false,
          taxArrears: 0,
          taxResistance: 0,
        };
        // 第4项：开局只给轻倾向，不额外掷骰，避免改变既有固定种子基线。
        const newCounty = counties[countyId];
        newCounty.magistrateAttachment = Math.min(72, 28 + Math.round(newCounty.magistrateTenure * 1.2) + (magFaction === 'shijia' || magFaction === 'haoqiang' ? 5 : 0));
        newCounty.attachmentHolderId = `mag_${countyId}`;
        newCounty.caseBacklog = magFaction === 'haoqiang' ? 3 : 1;
      });
    });
  });

  // 3b. V1.4：初始化各道治所（=该道第一个“府”），用于治所失守迁移与收复回归
  (Object.keys(daos) as DaoId[]).forEach((did) => {
    const seat = inferSeatPrefectureId(Object.values(prefectures), did);
    daos[did].originalSeatPfId = seat;
    daos[did].seatPfId = seat;
  });

  // 4. Reserve Talent Pool (~39 candidates across factions for appointments & replacements)
  const reserveCounts: Record<FactionId, number> = {
    qingliu: 11,
    xungui: 9,
    shijia: 7,
    haoqiang: 4,
    eunuch: 4,
    imperial: 4,
  };
  // v2.6 第14批：开局出身确定性配比——科举20 / 荫补11 / 文吏2 / 武吏2 / 内廷4（总数仍39，主 RNG 零漂移）。
  // 勋贵池原5荫补改为3荫补+2吏员迁转（武英院武吏）；荫补中仍留勋贵武荫补，开局武官候选不被清空。
  // 按派系+能力预设：清流多为科举、世家勋贵宗室科举荫补兼有、豪强纳入科举、宦官内廷。
  // 仅覆盖掷骰结果（forcedEntryPath），掷骰链照常消耗，主 RNG 零漂移。
  const openingReserveEntry: Record<FactionId, EntryPath[]> = {
    qingliu: [...Array<EntryPath>(9).fill('科举'), '吏员迁转', '吏员迁转'],
    xungui: [...Array<EntryPath>(4).fill('科举'), ...Array<EntryPath>(3).fill('荫补'), '吏员迁转', '吏员迁转'],
    shijia: [...Array<EntryPath>(3).fill('科举'), ...Array<EntryPath>(4).fill('荫补')],
    haoqiang: ['科举', '科举', '荫补', '荫补'],
    eunuch: [...Array<EntryPath>(4).fill('内廷选入')],
    imperial: ['科举', '科举', '荫补', '荫补'],
  };
  (Object.keys(reserveCounts) as FactionId[]).forEach((fid) => {
    for (let i = 0; i < reserveCounts[fid]; i++) {
      const id = `off_res_${fid}_${i + 1}`;
      const forced = openingReserveEntry[fid][i];
      officials[id] = createOfficial(rng, id, fid, usedNames, config.surname, {
        officeId: null,
        officeLabel: '待缺候补',
        age: rng.int(24, 48),
        forcedEntryPath: forced,
        // v2.6 第14批：开局吏员分轨——清流2名县署文吏、勋贵2名武英院武吏；确定性、零 RNG。
        forcedClerkTrack: forced === '吏员迁转' ? (fid === 'xungui' ? '武' : '文') : undefined,
        // v0.35：皇权势力仅宗室血亲/远支/外戚；原皇权候补改归勋贵/世家，名额与主掷骰链不变。
        openingImperialReassign: fid === 'imperial' ? (i < 2 ? 'xungui' : 'shijia') : undefined,
      });
    }
  });
  // v2.6 第13批：对开局科举出身候补按吏治确定性分甲第（一甲翰林、二三甲庶吉士）。
  // 复用科场当榜分档规则 kejuTierForRank，按 admin 降序；不掷骰、不改主 RNG。
  const openingKeju = (Object.values(officials) as Official[])
    .filter((o) => o.status === 'reserve' && o.entryPath === '科举')
    .sort((a, b) => b.admin - a.admin || a.id.localeCompare(b.id));
  // v0.31：开局分甲第时同步记当榜名次，透传进人才库，避免登科录显示「第undefined名」。
  const openingKejuRank = new Map<string, number>();
  openingKeju.forEach((o, idx) => {
    o.kejuTier = kejuTierForRank(idx + 1, openingKeju.length);
    openingKejuRank.set(o.id, idx + 1);
  });

  // 5. Frontier Threats & Zones（难制三族初始威胁阶 +1，上限5）
  const initialThreatLevel = Math.min(5, 2 + difficultyConfig.threatLevelBonus) as 1 | 2 | 3 | 4 | 5;
  const frontiers: Record<FrontierFactionId, FrontierThreatState> = {
    beidi: {
      factionId: 'beidi',
      name: '北狄',
      threatLevel: initialThreatLevel,
      threatLabels: ['安分', '小股掠边', '大举入塞', '围攻重镇', '举国南侵'],
      pressure: 32,
    },
    xirong: {
      factionId: 'xirong',
      name: '西戎',
      threatLevel: initialThreatLevel,
      threatLabels: ['安分', '小股掠边', '大举入塞', '围攻重镇', '举国南侵'],
      pressure: 28,
    },
    nanman: {
      factionId: 'nanman',
      name: '南蛮',
      threatLevel: initialThreatLevel,
      threatLabels: ['恭顺', '小寇', '单峒叛乱', '连峒大叛', '南方多道动荡'],
      pressure: 30,
    },
  };

  const frontierZones: Record<string, FrontierZone> = {};
  INITIAL_FRONTIER_ZONES.forEach((z) => {
    // 初始丁口由敌兵额按族征兵率反推：北狄20%、西戎18%、南蛮16%
    const rate = CONSCRIPTION_RATE[z.factionId];
    const initialPop = Math.round((z.enemyTroops ?? 5000 + z.difficulty * 1500) / rate);
    frontierZones[z.id] = {
      ...z,
      population: initialPop,
      initialPopulation: initialPop,
      conscriptionRate: rate,
    };
  });

  // ==== V1.2：异族外交三项状态（盟约值/内部派系/记仇值） ====
  // v2.3：开局战和分族——南蛮山峒久不编户，自开局即处征讨；北狄、西戎为异族，须外交/廷议决定是否开战。
  // 旧档无 warState 者由 isFactionAtWar 按"已在战争"兜底，不动老进度。
  const diplomacy: Record<FrontierFactionId, DiplomacyState> = {
    beidi: {
      factionId: 'beidi', covenant: 48, covenantCeiling: 100, grudge: 10,
      hawkPower: 55, dovePower: 45, rulingFaction: 'contested',
      yearlyTribute: false, noTributeYears: 0, breachCount: 0,
      warState: 'peace',
    },
    xirong: {
      factionId: 'xirong', covenant: 42, covenantCeiling: 100, grudge: 14,
      hawkPower: 52, dovePower: 48, rulingFaction: 'contested',
      yearlyTribute: false, noTributeYears: 0, breachCount: 0,
      warState: 'peace',
    },
    nanman: {
      factionId: 'nanman', covenant: 55, covenantCeiling: 100, grudge: 8,
      hawkPower: 50, dovePower: 50, rulingFaction: 'dove',
      yearlyTribute: false, noTributeYears: 0, breachCount: 0,
      warState: 'war', warStartTurn: 0,
    },
  };

  const behaviorTags: BehaviorTags = {
    重用宦官: 0, 偏爱世家: 0, 疏远清流: 0, 从不兴兵: 0,
    好遣使探查: 0, 屡兴大狱: 0, 长于理财: 0, 怠于临朝: 0,
  };
  const corruptionChains: CorruptionChain[] = [];
  const impeachments: ImpeachmentCase[] = [];
  const pendingHaremEvents: HaremEvent[] = [];

  // 孤臣标记：中低层官员约15%不属任何派系（中央高官不设孤臣）
  // 候补官员（officeId=null）与地方官（officeId 含 ':'）视为中低层
  Object.values(officials).forEach((off) => {
    const isCentralHigh = off.officeId !== null && !off.officeId.includes(':');
    if (!isCentralHigh && rng.next() < 0.15) {
      off.isLoneOfficial = true;
    }
  });

  // 6. Royal Family & Consorts
  // 2026-11-21 改版：开局无后妃，登基首朝由宗正寺卿奏请、玩家从候选名单中立后妃，维持三人。
  const consorts: Consort[] = [];

  const princessYoungNames = GIVEN_NAMES.royalFemale;
  const royalSurname = config.surname.trim() || '萧';
  /** 宗室女取名：纳入全局登记处，先耗尽未用的名，再允许同名；抽取次数沿用旧链 */
  const pickPrincessName = (): string => {
    const preferred = tryPickFixedSurnameName(rng, royalSurname, princessYoungNames, usedNames, 40);
    return preferred ?? pickUniqueName(rng, [royalSurname], princessYoungNames, usedNames);
  };
  const royals: RoyalMember[] = [
    {
      id: 'royal_brother',
      name: brotherFullName,
      relation: '皇弟',
      gender: '男',
      age: 18,
      health: 86,
      talent: 74,
      personality: 'strong', // 皇弟靖安亲王性情强硬，掌兵后异动风险更高
      title: INITIAL_BROTHER_TITLE,
      isCrownPrince: false,
      childrenCount: 0,
      alive: true,
      commandsGuards: true, // 皇室世掌禁军：开局即由皇弟暂领殿前司，登基首朝奏请追认册封
    },
    // 2026-11-21 新增：两名皇妹公主（14、16岁），供皇女未成年时和亲之用
    {
      id: 'royal_sister_1',
      name: pickPrincessName(),
      relation: '皇妹',
      gender: '女',
      age: 16,
      health: 90,
      talent: rng.int(60, 82),
      personality: generatePersonality(rng),
      title: '长公主',
      isCrownPrince: false,
      childrenCount: 0,
      alive: true,
      motherId: undefined,
    },
    {
      id: 'royal_sister_2',
      name: pickPrincessName(),
      relation: '皇妹',
      gender: '女',
      age: 14,
      health: 88,
      talent: rng.int(58, 80),
      personality: generatePersonality(rng),
      title: '公主',
      isCrownPrince: false,
      childrenCount: 0,
      alive: true,
      motherId: undefined,
    },
  ];
  // 开局宗室立绘：按身份随机取一帧，同身份不撞脸（两名皇妹必为不同立绘）；
  // 存档后固定，重开新局重新抽取。
  const usedRoyalPortraits: string[] = [];
  royals.forEach((r) => {
    const pool = ROYAL_PORTRAITS[r.relation] ?? ROYAL_PORTRAITS['皇子'];
    r.portrait = pickPortraitDistinct(pool, usedRoyalPortraits);
    if (r.portrait) usedRoyalPortraits.push(r.portrait);
    // 谱牒：开局皇弟/皇妹皆为先帝所出，挂到虚拟先帝根；国姓；无出生季者记为开国前
    if (!r.parentId) r.parentId = 'predecessor';
    if (!r.surname) r.surname = royalSurname;
    if (r.birthTurn === undefined) r.birthTurn = 0;
  });

  // 7. Factions initial states
  const factions = {} as Record<FactionId, FactionState>;
  (Object.keys(FACTION_META) as FactionId[]).forEach((fid) => {
    factions[fid] = {
      id: fid,
      name: FACTION_META[fid].name,
      power: 0,
      warningThreshold: FACTION_META[fid].warningThreshold,
      favor: fid === 'imperial' || fid === 'eunuch' ? 75 : 62,
      eventModifier: 0,
      crisisStage: 0,
      overLineSeasons: 0,
      atrophySeasons: 0,
    };
  });

  // 8. Initial Memorials (2 county recommendations + 1 frontier supply brief + 1 guanfeng petition)
  const countyList = Object.values(counties);
  const sampleCounty1 = countyList.find((c) => c.daoId === 'qinglan')!;
  const sampleCounty2 = countyList.find((c) => c.daoId === 'xuanhe')!;
  // 2026-12-08：教学缺额保留，但记下前任真名供卷宗显示，避免「未详」突兀
  sampleCounty1.formerMagistrateName = sampleCounty1.magistrateName ?? undefined;
  sampleCounty1.magistrateName = null;
  sampleCounty1.magistrateFaction = null;
  // 2026-12-09：同步清 id，避免空缺看板按 magistrateId 误判为在任（前任真名已存 formerMagistrateName）
  sampleCounty1.magistrateId = null;
  sampleCounty1.magistrateOfficialId = undefined;
  sampleCounty1.vacantSeasons = 1;
  sampleCounty2.formerMagistrateName = sampleCounty2.magistrateName ?? undefined;
  sampleCounty2.magistrateName = null;
  sampleCounty2.magistrateFaction = null;
  sampleCounty2.magistrateId = null;
  sampleCounty2.magistrateOfficialId = undefined;
  sampleCounty2.vacantSeasons = 1;
  // 2026-12-05：县令实体化放在教学清缺之后——空缺县无 name，自然不建实体、不留悬空 ID。
  // 由 county 既有字段确定性派生，不额外掷骰（固定种子 AB 零漂移）。
  Object.values(counties).forEach((c) => ensureCountyOfficial({ officials, turn: 1 }, c));
  // 2026-12-09 县尉实体化：教学清缺只清知县字段、县尉字段保留，故此处可补建。
  // 由 mar_* 平铺字段确定性派生，不掷骰。
  Object.values(counties).forEach((c) => ensureCountyMarshal({ officials, turn: 1 }, c));

  const qinglanGovId = localOffices[daos.qinglan.civilOfficeId].holderId!;
  const qinglanGov = officials[qinglanGovId];
  const cand1 = createCountyCandidate(rng, qinglanGov, usedNames, config.surname, false);

  const xuanheGovId = localOffices[daos.xuanhe.civilOfficeId].holderId!;
  const xuanheGov = officials[xuanheGovId];
  const cand2 = createCountyCandidate(rng, xuanheGov, usedNames, config.surname, false);

  const shangshu = officials[centralOffices.shangshuling.holderId!];
  const guanfeng1 = officials[centralOffices.guanfeng_1.holderId!];
  const guanfeng1DaoName = RAW_GEO_TABLE.find((d) => d.id === guanfeng1.hometownDaoId)?.name ?? '本道';

  const initialMemorials: Memorial[] = [
    {
      id: 'mem_init_1',
      turn: 1,
      kind: 'county_recommendation',
      title: `举荐${sampleCounty1.name}知县折`,
      senderName: qinglanGov.name,
      senderOffice: qinglanGov.officeLabel,
      senderFaction: qinglanGov.faction,
      senderId: qinglanGov.id,
      countyId: sampleCounty1.id,
      countyName: sampleCounty1.name,
      daoId: 'qinglan',
      recommenderId: qinglanGov.id,
      reviewerName: qinglanGov.name,
      candidate: cand1,
      body: `臣${qinglanGov.name}谨奏：青澜道属下${sampleCounty1.name}知县出缺，本府原荐人选经臣复核后，特举荐${cand1.name}（${cand1.hometownNote}）补授该县正印。${cand1.reputationNote} 伏乞圣裁。`,
      resolved: false,
      choices: [
        { id: 'approve', label: '准奏授官', costEnergy: 1, hint: '即刻生效，举荐人好感上升，然底细未明', style: 'primary' },
        { id: 'reject', label: '驳回另举', costEnergy: 1, hint: '保留空缺令上级另荐，连驳则降其忠诚', style: 'secondary' },
        { id: 'yushi_quick_check', label: '遣御史当季快访', costEnergy: 1, costSilver: 0, hint: '当季即得公开家世乡评，不耗银、不涉隐案实据', style: 'secondary' },
        { id: 'yushi_check', label: '遣巡按御史明察', costEnergy: 1, costSilver: 0, hint: '不耗银两，下季回报，可查实隐案', style: 'secondary' },
        { id: 'zhongshi_check', label: '遣巡察中使密查（动内帑）', costEnergy: 1, costSilver: 24000, payFrom: 'imperial', hint: '耗内帑，当季得隐案实据，地方短期停摆且宦官势力抬升', style: 'danger' },
      ],
    },
    {
      id: 'mem_init_2',
      turn: 1,
      kind: 'county_recommendation',
      title: `举荐${sampleCounty2.name}知县折`,
      senderName: xuanheGov.name,
      senderOffice: xuanheGov.officeLabel,
      senderFaction: xuanheGov.faction,
      senderId: xuanheGov.id,
      countyId: sampleCounty2.id,
      countyName: sampleCounty2.name,
      daoId: 'xuanhe',
      recommenderId: xuanheGov.id,
      reviewerName: xuanheGov.name,
      candidate: cand2,
      body: `臣${xuanheGov.name}谨奏：宣和道${sampleCounty2.name}县印暂由县丞署理，今经州府举荐、本道复核，拟推${cand2.name}（${cand2.hometownNote}）充任知县。${cand2.reputationNote} 恭候朱批。`,
      resolved: false,
      choices: [
        { id: 'approve', label: '准奏授官', costEnergy: 1, hint: '即刻生效，本季赋税治安无碍', style: 'primary' },
        { id: 'reject', label: '驳回另举', costEnergy: 1, hint: '交还宣和道另择贤能', style: 'secondary' },
        { id: 'yushi_quick_check', label: '遣御史当季快访', costEnergy: 1, costSilver: 0, hint: '当季即得公开家世乡评，不耗银、不涉隐案实据', style: 'secondary' },
        { id: 'yushi_check', label: '遣巡按御史明察', costEnergy: 1, costSilver: 0, hint: '明文巡查，下季回报可查实隐案', style: 'secondary' },
        { id: 'zhongshi_check', label: '遣巡察中使密查（动内帑）', costEnergy: 1, costSilver: 24000, payFrom: 'imperial', hint: '耗内帑，当季得隐案实据，地方短期停摆且宦官势力抬升', style: 'danger' },
      ],
    },
    {
      id: 'mem_init_3',
      turn: 1,
      kind: 'guanfeng_petition',
      title: '观风参议陈情：春耕缓征与慎言清丈',
      senderName: guanfeng1.name,
      senderOffice: guanfeng1.officeLabel,
      senderFaction: 'haoqiang',
      senderId: guanfeng1.id,
      body: `新君初立，四海望治。臣等忝列观风参议，代${guanfeng1DaoName}与四方乡里父老陈情：近岁民间田契纷繁，若户部急行清丈加赋，恐惊扰乡里、逼生流民。乞陛下暂缓清丈，以安地方。`,
      resolved: false,
      choices: [
        { id: 'soothe', label: '温旨抚慰，暂缓清丈', costEnergy: 1, hint: '豪强与世家好感上升，清流略显失望', style: 'secondary' },
        { id: 'firm', label: '申明国计，敕户部照章核田', costEnergy: 1, hint: '清流振奋，豪强怨望且隐田暗流加剧', style: 'primary' },
        { id: 'bypass', label: '绕过侍中发中旨严饬', costEnergy: 1, hint: '成效更著，世家清流怨望、宦官权重上升；事若受挫方留违制史笔', style: 'danger', requiresEdictBypass: true },
      ],
    },
    {
      id: 'mem_init_4',
      turn: 1,
      kind: 'routine_ministry',
      title: '新朝登基朝政总陈奏',
      senderName: shangshu.name,
      senderOffice: shangshu.officeLabel,
      senderFaction: shangshu.faction,
      senderId: shangshu.id,
      body: `陛下以二十之龄承继大统，${config.dynastyName}新元“${config.eraName}”初启。北狄窥伺朔方、西戎扼守高原、南蛮盘踞溪峒，四境之外从无宁日；内则三省六部、七道百县，皆仰圣断。朔方北界旧有长城之制，东段怀朔塞、中段安朔障、西段瀚宁垣，终以关城玄朔关锁其北门；岁久倾圮、四段未复，诚能次第兴筑，则铁骑不得接壤南犯，其工隶于枢密院，陛下可随时敕令兴筑。

朝堂五派并立：清流守礼法，世家持清议，勋贵领边兵，豪强扎根乡野，宦官为天子耳目。五方相制，而予夺裁决之权，一归于陛下。钱粮夏征银、秋征粮，量入为出；皇权止于县堂，知县例由州府按季举荐，可准可驳，疑则遣使覆核。

枢密院掌兵甲边防，边、禁、镇三军粮饷各有出处；司农寺总天下钱粮账册，崇文殿掌科举文教，宗正寺辨玉牒名分，皇城司司缉察耳目。诸司循祖制分职，而纲纪总系于一人。

先帝遗诏已奉于紫宸殿御案，于钱粮、用人、州县、兵事、宗室、灾异诸端逐条详论，陛下可随时取览。史家论君，凭民生、财用、吏治、朝局、宗室、军政、灾异七事，身后自有公论。伏望陛下平衡诸派、慎察举荐、节用爱民，以奠新朝长治之基。臣谨奏。`,
      resolved: false,
      choices: [
        { id: 'ack', label: '朱批“知道了”，敕百官各司其职', costEnergy: 0, hint: '阅毕归档，百官各司其职', style: 'primary' },
      ],
    },
  ];

  const rumors: RumorItem[] = [
    {
      id: 'rumor_1',
      turn: 1,
      source: '宦官密报',
      text: '入内内侍省密奏：新君初登大宝，朝中清流掌三省六部大宗，世家紧握门下侍中与翰林院，各派均在观望圣意。',
      relatedFaction: 'qingliu',
    },
    {
      id: 'rumor_2',
      turn: 1,
      source: '边塞急递',
      text: '朔方道急递：北狄近塞冬营地骑哨频出，经略使与安抚使正就今年边军半数粮饷拨付核算账目。',
      relatedFaction: 'xungui',
    },
    {
      id: 'rumor_3',
      turn: 1,
      source: '市井清议',
      text: '京师士林议论：靖安亲王以皇弟之尊掌皇城禁军，众臣皆拭目以待日后皇嗣成年交权之礼。',
      relatedFaction: 'imperial',
    },
  ];

  const settings: GameSettings = {
    enablePredecessorTutorial: false,
    muted: false,
    softEnergyMode: true,
  };

  const totalMorale = Math.round(
    Object.values(counties).reduce((acc, c) => acc + c.morale, 0) / Object.values(counties).length
  );
  const totalRefugees = Object.values(counties).reduce((acc, c) => acc + c.refugees, 0);

  // ==== 人才库：由开局候补官员映射而来，标注入仕来源；科举进士入翰林待诏层，须拔擢方入候选池 ====
  const talentPoolFromReserves = (Object.values(officials) as Official[])
    .filter((o) => o.status === 'reserve' && !o.officeId)
    .slice(0, 40)
    .map((o) => {
      let source: import('../types/game').TalentPoolEntry['source'];
      if (o.entryPath === '科举') source = '科举进士';
      else if (o.entryPath === '荫补' || o.entryPath === '宗室授爵') source = o.faction === 'xungui' ? '勋贵子弟' : '世家子弟';
      else if (o.entryPath === '吏员迁转') source = '吏员迁转';
      else if (o.entryPath === '军功') source = '三军战功';
      else source = '举荐';
      // v2.6 第13批：一甲=翰林院翰林免教习、直接入候选池；二三甲=庶吉士入待诏层，须教习散馆方授官。
      // 旧口径（admin>=70）作废，改按 kejuTier 定性；未分档科举者从严按庶吉士处理。
      const inHanlin = source === '科举进士' && o.kejuTier !== '一甲';
      // BUGFIX 2026-11-21：须同步写回官员本体，否则崇文殿拔擢时
      // performCultureAction 查 officials[id].hanlinWaiting 为 false，误报"并非翰林院待诏"。
      if (inHanlin) {
        o.hanlinWaiting = true;
        o.officeLabel = '翰林院庶吉士·待诏';
      } else if (source === '科举进士') {
        o.hanlinWaiting = false;
        o.officeLabel = '翰林院翰林·候选待缺';
      }
      return {
        id: o.id,
        name: o.name,
        faction: o.faction,
        source,
        inHanlinWaiting: inHanlin,
        personality: o.personality,
        entryYear: 1,
        kejuTier: o.kejuTier,
        kejuRank: openingKejuRank.get(o.id),
        // v2.6 第14批：吏员分轨透传到人才库——武英院武吏（clerkTrack='武'）据此入武备名录。
        clerkTrack: o.entryPath === '吏员迁转' ? (o.clerkTrack ?? ((o.military ?? 0) >= 55 ? '武' : '文')) : undefined,
      } as import('../types/game').TalentPoolEntry;
    });

  // ==== 恩荫名额台账：按在任中央高职与道主官建立（层级配平见 yinSystem） ====
  const yinLedgerInitial = buildInitialYinLedger(officials, centralOffices, localOffices);

  const state: GameState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    difficulty: config.difficulty ?? 'normal',
    rngSeed: rng.seed,
    phase: 'PLAYING',
    activeHall: 'home',
    turn: 1,
    year: 1,
    season: '春',
    emperor: {
      dynastyName: config.dynastyName.trim() || '大靖',
      eraName: config.eraName.trim() || '景衡',
      emperorName: config.emperorName.trim() || '承昭',
      surname: config.surname.trim() || '萧',
      age: 20,
      health: 92,
      energy: 7,
      maxEnergy: 7,
      toil: 0,
      nightReminderShown: false,
      overworkNights: 0,
      consecutiveOverwork: 0,
      pulseNote: getPulseDiagnosis(92, 20, 0),
      bypassedShizhongCount: 0,
      appraisalInterveneStreak: 0,
      frontierRuleViolations: 0,
      unjustExecutions: 0,
      excessiveTaxCount: 0,
      abandonedFrontierCount: 0,
    },
    treasury: difficultyConfig.initialTreasury,
    deficit: 0,
    lastDeficitChange: 0,
    stipendArrears: 0,
    stipendArrearsSeasons: 0,
    grain: difficultyConfig.initialGrain,
    economyScaleVersion: ECONOMY_SCALE,
    popScaleVersion: POP_SCALE_VERSION,
    nationalMorale: totalMorale,
    totalRefugees,
    refugeeCurrents: {},
    lastSeasonRevenue: 0,
    lastSeasonExpense: 0,
    lastSeasonGrainRevenue: 0,
    lastSeasonAdditionalTaxRevenue: 0,
    factions,
    officials,
    centralOffices,
    localOffices,
    daos,
    prefectures,
    counties,
    frontiers,
    frontierZones,
    campaigns: [],
    imperialGuard: { troops: 26000, morale: 74 },
    palaceSecurity: 74,
    memorials: initialMemorials,
    investigations: [],
    impeachments,
    consorts,
    royals,
    externalRelatives: [],
    rumors,
    chronicle: [
      {
        turn: 1,
        year: 1,
        season: '春',
        category: '政事',
        summary: `${config.dynastyName.trim() || '大靖'}${config.eraName.trim() || '景衡'}元年春，帝${config.surname.trim() || '萧'}${config.emperorName.trim() || '承昭'}年二十即位，百官待朝，诸事草创。`,
        notable: true,
      },
    ],
    legacy: {
      moraleSamples: [totalMorale],
      famineCount: 0,
      taxCollectionRates: [],
      deficitSeasons: 0,
      corruptionCasesHandled: 0,
      landSurveySuccesses: 0,
      impeachmentsHandled: 0,
      consecutiveNoCrisisSeasons: 0,
      maxNoCrisisStreak: 0,
      battlesWon: 0,
      battlesLost: 0,
      territoriesExpanded: 0,
      gaituguiliuSuccesses: 0,
      rebellionsQuelled: 0,
      disastersTotal: 0,
      disastersRelieved: 0,
      royalStrifeOccurred: false,
      guardsLostControl: false,
      eunuchIsolatedCourt: false,
      notableAchievements: [],
      notableFaults: [],
      additionalTaxTotal: 0,
      remissionCount: 0,
      arrearsCollected: 0,
      taxResistanceEvents: 0,
      juannaOfficesSold: 0,
      groupMetrics: {},
      groupFlags: {},
    },
    settings,
    brotherHandoverTriggered: false,
    predecessorTutorialDone: true,
    lastKejuTurn: 0,
    lastWukejuTurn: 0,
    lastAppraisalTurn: 0,
    rebellionPressure: 12,
    toastMessage: null,
    diplomacy,
    // V1.3 胡虏相制：北狄西戎世仇初值 60，冷却 0
    factionRelations: {
      beidi_xirong: { a: 'beidi', b: 'xirong', rivalry: 60, cooldown: 0 },
    },
    corruptionChains,
    behaviorTags,
    pendingHaremEvents,
    autoRecordAnnals: true,
    lastHaremEventTurn: 0,
    doomTurns: 0,
    lastPrefectureFallTurnByDao: {},
    grainUsedForSilver: 0,
    activeAdditionalTaxes: [],
    taxRemissions: [],
    austerityValue: 0,
    arbitraryTaxOrders: 0,
    tutorial: {
      stage: 'entry',
      eunuchName: officials[centralOffices.bingbi_taijian?.holderId ?? '']?.name ?? '王谨',
      letterReadIds: [],
      letterArchived: false,
      letterSkipped: false,
    },
    // ==== 2026-11-21 改版新增 ====
    accessionFirstCourtHandled: false,
    predecessorAnnals: null,
    templeSacrifice: { lastSacrificeYear: 0, lastSacrificeTurn: 0, totalSacrifices: 0 },
    summons: {},
    currentAudits: [],
    yuqinRulesSeen: false,
    councilResolvedThisTurn: 0,
    appointedOfficesThisTurn: [],
    intelligence: {
      level: 0, // 开局已置提举、察微局未置：满八季且内帑足六万两后由提举奏请置局募密探，玩家准奏方立
      chiefId: 'off_c_chenghuangsi',
      gouDangOfficers: [],
      factionReports: {},
      surveillanceLog: [],
      upkeepSeasons: 0,
    },
    imperialPurser: {
      balance: 2000 * ECONOMY_SCALE, // 登基内帑旧储，聊作启动之资
      lastIncome: [],
      lastUpkeep: 0,
      totalBribes: 0,
      bribeCount: 0,
    },
    // ==== 2026-11-21：三师 / 辅臣录·佞臣录 / 宗室赐名 ====
    sanshi: [],
    ministerDossiers: {},
    starchives: [],
    shameArchives: [],
    generationName: { heirGenerationChar: chooseGenerationChar(rng) },
    pendingRoyalNaming: [],
    // ==== 2026-11-21：权力运行层（命令—封驳—中旨 / 廷议 / 作战议事） ====
    shumishiVetoBias: 12,
    shumishiPrestige: 55,
    frontierEdictCaution: 0,
    shumishiResignTriggered: false,
    imperialAuthority: 50,
    eunuchPressureStreak: 0,
    eunuchSuppressionTurn: undefined,
    courtDebate: null,
    warCouncil: null,
    pendingVacancies: [],
    nominatedVacancies: [],
    // ==== 2026-11-21：人才库 / 翰林待诏 / 恩荫固定制度 ====
    talentPool: talentPoolFromReserves,
    yinLedger: yinLedgerInitial,
    lastYinSettlementYear: 1,
    coercionPressure: {},
    lastDisobedienceTurn: 0,
  };

  // 开局植入先帝顾命老臣（太尉荣养虚衔，约第三年末定事件薨逝，引出谥号玩法）
  installPredecessorElder(state, rng);
  // 开局预置各级缺额（年龄梯度已在 createOfficial 中按职级落地）
  applyOpeningVacancies(state, rng);
  // v2.7 第17批：给开局留缺的大理寺卿登记待补队列（否则高层荐举折不带此缺），并造两名崇文殿待制候补。
  // pendingVacancies 为旧档兼容 optional，新局这里首次写入前显式兜底。
  const openingPending = state.pendingVacancies ?? (state.pendingVacancies = []);
  if (!openingPending.some((v) => v.officeId === 'dali_qing')) {
    openingPending.push({ officeId: 'dali_qing', reason: 'retirement', turn: state.turn });
  }
  installDaliSuccessors(state, seed, usedNames, config.surname);
  // v2.9 内廷选补：开局把宦官候补补足到下限，派生 RNG 不碰主序列，开局便有充足替换人选
  ensureEunuchReserve(state, usedNames, config.surname);
  // 当季即生成一份高层荐举折，让新君开局便见三级以上出缺机制；其余缺额换季后逐季补折
  const openingHighNom = generateHighOfficeRecommendation(state, rng);
  if (openingHighNom) state.memorials.unshift(openingHighNom);

  calculateAllFactionPowers(state);
  initializePersonageArchives(state);
  state.marriageSearches = [];
  buildClans(state, rng);

  // v2.6 岁务钦定：开局春季先立六部一寺提案，玩家在宣政殿钦定两项；不造人、不掷骰。
  prepareMinistryAgenda(state);
  // v2.6 司农岁计：开局春留待立纲；不造人、不掷骰。
  prepareSinongOutlineYear(state);

  // 开局首季（春）即从 200 条事件池抽取 1~3 件廷议，避免第一季无廷议可议。
  // 与 advanceSeason 的常驻廷议逻辑一致：春夏秋抽，冬季/大朝会当季不抽；此处开局为春，直接抽。
  const firstSeasonDebates = buildStandingDebates(state, rng, rng.int(1, 3));
  if (firstSeasonDebates.length > 0) {
    state.courtDebate = firstSeasonDebates[0];
    state.pendingDebates = firstSeasonDebates.slice(1);
  }
  // 回写 rng：使首季廷议（及此前的 buildClans）消耗的随机推进反映到存档种子，保证读档后续可复现
  state.rngSeed = rng.seed;
  // 2026-12-23 皇权势力做实：开局远支长辈/先帝外戚/州府宗室官预置。
  // 放在全部主 RNG 消耗之后，全程派生 RNG，主序列零漂移；旧档不追溯。
  installOpeningDynasticKin(state, usedNames, seed);
  return state;
}

/**
 * 开局预置皇权势力（2026-12-23 用户定版，主 RNG 零漂移）：
 * - 玉牒支册新增 1 位成年远支长辈（任宗正寺卿，先帝从兄弟之后）＋2~3 名成年远支（未任官，参加科举）；
 * - 外戚另册新增 2~3 名先帝皇妹所出之子（未任官，其中 1 位任提举皇城司），
 *   其母为先帝皇妹（国姓、女名、已故公主），其父为驸马（异姓、男名、已故），子辈从驸马姓、在世；
 * - 另择一内地府州，将该知府/知州改为远支宗室（开局州府级宗室地方官）；
 * - 仅改身份标签与玉牒挂载，全程派生 RNG，不新增主 RNG 消耗；改造后重算势力值，旧档无感。
 */
function installOpeningDynasticKin(state: GameState, usedNames: Set<string>, seed: number): void {
  const derive = new SeededRng((seed ^ 0x4b494e53) | 0); // 'KINS' 派生盐，独立序列
  const localUsed = new Set<string>(usedNames);
  const eraLabel = `${state.emperor.eraName}${formatYear(state.year)}`;
  const surnameOf = (name: string) => name.slice(0, 1);

  // 取名底层函数已把新名登记进 localUsed 并保证唯一，直接采用即可，不再套多余判断与带数字兜底。
  const distinctRoyalName = (): string => {
    const n = generateBranchRoyalName(state, derive, true, localUsed);
    localUsed.add(n);
    return n;
  };

  const consortSurnames = ['崔', '王', '裴', '谢', '卢', '郑', '柳'];

  const addArchive = (id: string, text: string) => {
    state.personageArchives = state.personageArchives ?? {};
    const list = state.personageArchives[id] ?? (state.personageArchives[id] = []);
    list.unshift({ season: 1, year: state.year, seasonName: '春', kind: '册封', text });
  };
  const retag = (
    off: Official,
    name: string,
    kinClass: 'clan' | 'consort',
    royalMemberId: string,
    opts?: { examEntry?: boolean },
  ) => {
    off.name = name;
    off.faction = 'imperial';
    off.kinClass = kinClass;
    off.royalMemberId = royalMemberId;
    off.clanId = `clan_${surnameOf(name)}`;
    if (opts?.examEntry) {
      // 州府宗室官：远支宗室须经科举入仕升迁，非直授。明确科举出身（原 createOfficial 按派系掷骰
      // 可能落荫补/吏员迁转），保留反推地方任职履历，清吏员分轨并补科举同年批次；纯写字段、零主 RNG。
      off.entryPath = '科举';
      off.clerkTrack = undefined;
      off.bio = `宗室远支，科举出身，籍贯${RAW_GEO_TABLE.find((d) => d.id === off.hometownDaoId)?.name ?? '京畿道'}，累迁${off.officeLabel}。`;
      if (off.examCohort === undefined) off.examCohort = deriveExamCohort(off.id, '科举');
    } else {
      // 宗正寺卿/提举皇城司：宗室远支/外戚直授近臣，非臣僚不编造地方任职履历，
      // 收敛 careerHistory 为仅本任一条（与主 RNG 零漂移：此处在主序列全消耗之后、纯写字段）
      off.entryPath = '宗室授爵';
      off.bio = kinClass === 'clan'
        ? `宗室远支，先帝从兄弟之后，直授${off.officeLabel}。`
        : `先帝皇妹所出，属外戚，直授${off.officeLabel}。`;
      off.careerHistory = off.officeId
        ? [{ officeId: off.officeId, officeLabel: off.officeLabel, startTurn: 1, seasons: off.tenureSeasons }]
        : [];
    }
    applyDynasticKinStats(off);
  };

  // 1. 远房长辈：任宗正寺卿，玩家远房长辈
  const elderName = distinctRoyalName();
  const elder: RoyalMember = {
    id: 'royal_clan_elder', name: elderName, relation: '远支宗室', gender: '男',
    age: derive.int(54, 62), health: derive.int(68, 86), talent: derive.int(58, 78),
    title: '宗室子', isCrownPrince: false, childrenCount: 0, alive: true,
    parentId: 'predecessor', surname: state.emperor.surname, birthTurn: 0,
  };
  state.royals = state.royals ?? [];
  state.royals.push(elder);
  addArchive(elder.id, `${eraLabel}玉牒支册：远支宗室·${elder.title}，先帝从兄弟之后，年${elder.age}岁，奉旨掌宗正寺。`);
  const zzqId = state.centralOffices.zongzheng_qing?.holderId;
  const zzqOff = zzqId ? state.officials[zzqId] : undefined;
  if (zzqOff) retag(zzqOff, elderName, 'clan', elder.id);

  // 2. 成年远支（未任官，参加科举）＋其中一位任开局州府级宗室地方官
  const clanAdults: RoyalMember[] = [];
  const clanCount = derive.int(2, 3);
  for (let i = 0; i < clanCount; i++) {
    const name = distinctRoyalName();
    const member: RoyalMember = {
      id: `royal_clan_open_${i + 1}`, name, relation: '远支宗室', gender: '男',
      age: derive.int(18, 36), health: derive.int(72, 92), talent: derive.int(48, 82),
      title: '宗室子', isCrownPrince: false, childrenCount: 0, alive: true,
      parentId: 'predecessor', surname: state.emperor.surname, birthTurn: 0,
    };
    state.royals.push(member);
    addArchive(member.id, `${eraLabel}玉牒支册：远支宗室·${member.title}，先帝从兄弟之后，年${member.age}岁。`);
    clanAdults.push(member);
  }

  // 3. 先帝皇妹所出之子（外戚，未任官，参加科举；其中一位任提举皇城司）
  //    母亲与今上同国姓、取女名、已故公主；父亲为异姓驸马、取男名、已故；子辈从驸马姓、在世。
  //    全程派生 RNG，主序列零漂移；旧档不追溯。
  state.externalRelatives = state.externalRelatives ?? [];
  const motherName = generateExternalName(derive, state.emperor.surname, false, localUsed);
  localUsed.add(motherName);
  const consortSurnameOptions = consortSurnames.filter((s) => s !== state.emperor.surname);
  const fuSurname = derive.pick(consortSurnameOptions);
  const fuName = generateExternalName(derive, fuSurname, true, localUsed);
  localUsed.add(fuName);
  const externalCount = derive.int(2, 3);
  for (let i = 0; i < externalCount; i++) {
    const name = generateExternalName(derive, fuSurname, true, localUsed);
    localUsed.add(name);
    const member: RoyalMember = {
      id: `external_pred_${i + 1}`, name, relation: '外戚', gender: '男',
      // v0.35：首位外戚即开局提举皇城司，年龄收年轻（22~28），避免大龄早卒致其他外戚未成年而空挡；
      // 仍为一次 derive.int 调用，派生种子、主 RNG 零漂移；其余外戚年龄区间不变。
      age: i === 0 ? derive.int(22, 28) : derive.int(20, 42),
      health: derive.int(70, 90), talent: derive.int(46, 80),
      title: '外戚', isCrownPrince: false, childrenCount: 0, alive: true,
      parentName: motherName, spouseName: fuName, surname: fuSurname, isExternal: true, birthTurn: 0,
    };
    state.externalRelatives.push(member);
    addArchive(member.id, `${eraLabel}外戚另册：${name}，先帝皇妹之子，年${member.age}岁；母${motherName}公主、父驸马${fuName}，皆已薨。`);
  }
  const hcsOff = state.officials['off_c_chenghuangsi'];
  if (hcsOff && state.externalRelatives[0]) {
    retag(hcsOff, state.externalRelatives[0].name, 'consort', state.externalRelatives[0].id);
    // v0.35：提举皇城司年龄与外戚册首位同步取年轻值，并延寿以免早卒留空挡；纯写字段、零主 RNG。
    hcsOff.age = state.externalRelatives[0].age;
    hcsOff.lifespan = Math.max(hcsOff.lifespan, hcsOff.age + 45);
  }

  // 4. 宗室远支／外戚男性立绘：按专属池分配，同组不撞脸；女性不设置立绘（无实际作用）。
  //    独立派生抽取，不影响主 RNG 序列；存档后固定。
  const usedClanPortraits: string[] = [];
  [elder, ...clanAdults].forEach((m) => {
    const p = pickPortraitDistinct(CLAN_KIN_PORTRAITS, usedClanPortraits);
    if (p) { m.portrait = p; usedClanPortraits.push(p); }
  });
  const usedConsortPortraits: string[] = [];
  state.externalRelatives.forEach((m) => {
    if (m.gender !== '男') return;
    const p = pickPortraitDistinct(CONSORT_KIN_PORTRAITS, usedConsortPortraits);
    if (p) { m.portrait = p; usedConsortPortraits.push(p); }
  });

  // 5. 开局州府级宗室地方官：择一内地府州知府/知州，改为远支宗室
  const pfSeat = Object.values(state.prefectures).find((p) => {
    if (p.isMilitaryZone || !p.governorOfficeId) return false;
    const dao = state.daos[p.daoId as DaoId];
    return dao && !dao.isFrontier;
  });
  const pfHolderId = pfSeat?.governorOfficeId ? state.localOffices[pfSeat.governorOfficeId]?.holderId : undefined;
  const pfOff = pfHolderId ? state.officials[pfHolderId] : undefined;
  if (pfOff && clanAdults[0]) {
    // 州府宗室官为远支宗室经科举入仕升迁，明确科举出身、保留反推履历，仅改皇权势力身份
    retag(pfOff, clanAdults[0].name, 'clan', clanAdults[0].id, { examEntry: true });
  }

  // 6. 宗正寺卿/皇城司/州府官改身份后重算势力（纯函数、零 RNG），带 kinClass 者不计派系势力
  calculateAllFactionPowers(state);
}

/**
 * v2.9 内廷选补：把 reserve 宦官补足到下限，开局与旧档读档共用。
 * 派生 RNG（种子 rngSeed + turn），主 RNG 序列与开局属性零漂移；不新增必填字段。
 * 新补宦官治才按选补口径 55–80，高于开局宦官 48–76、仍低于清流 64–90。
 */
export const EUNUCH_RESERVE_THRESHOLD = 6;

export function ensureEunuchReserve(
  state: GameState,
  usedNames: Set<string>,
  royalSurname: string,
): Official[] {
  const reserveCount = Object.values(state.officials).filter(
    (o) => o.faction === 'eunuch' && o.status === 'reserve',
  ).length;
  const need = EUNUCH_RESERVE_THRESHOLD - reserveCount;
  if (need <= 0) return [];

  const rng = new SeededRng(state.rngSeed + state.turn * 7919 + 13);
  const created: Official[] = [];
  for (let i = 0; i < need; i++) {
    let seq = 1;
    while (state.officials[`off_res_eunuch_supp_${state.turn}_${seq}`]) seq++;
    const id = `off_res_eunuch_supp_${state.turn}_${seq}`;
    const off = createOfficial(rng, id, 'eunuch', usedNames, royalSurname, {
      officeId: null,
      officeLabel: '内廷选补·候补',
      entryPath: '内廷选入',
    });
    off.admin = rng.int(55, 80);
    state.officials[id] = off;
    usedNames.add(off.name);
    created.push(off);
  }
  return created;
}
