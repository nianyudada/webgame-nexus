/**
 * 三载考绩与辖区实绩
 *
 * 设计基线（用户拍板 1-4 项一起改，后改三年一考）：
 * - 考课由"每 4 季抽 1 名在任官"改为"每 12 季（三年）对全部在任官内部评定"，只有上上/下下两极端上折呈报
 *   三年周期与知县秩满、科举正科对齐，三年实绩较一年更能反映真实治理。
 * - 评分接入辖区实绩（治安/民心/赋税积欠/流民/狱讼），使奏报文案"核赋税完欠、盗贼多寡、户口增减"与实现一致。
 * - 考等(lastAppraisal)从"几乎恒为 undefined"变为全员普及，并作为荐举折与廷推的评分权重。
 * - 中央官无辖区，回退到原本的 admin/corruption 口径；县级无实体时同样回退。
 *
 * 本模块只做纯计算与文案，不修改 state；写回 lastAppraisal 由 simulation 的三载考绩循环负责。
 */
import {
  AppraisalGrade,
  CountyData,
  DaoId,
  GameState,
  Official,
} from '../types/game';
import {
  getQualitativeMorale,
  getQualitativeSecurity,
  getQualitativeArmyMorale,
  getQualitativeFortification,
  getQualitativeFrontierPressure,
} from '../data/staticData';
import { isNewTerritoryInGrace } from './newTerritorySystem';
import { isStationInWar } from './retirementRules';
import { displayOfficeText, getPostLocationLabel } from './officeLabel';
import { resolveLevel } from './officialRelations';
import { isGuardBloodExemptFromDismissal } from './royalPeerageSystem';
import { COURTIER_OFFICE_IDS as COURTIER_OFFICES, GUANFENG_OFFICE_IDS as GUANFENG_OFFICES } from './directAppointmentOffices';
import {
  centralDutyEvidence, centralDutyEvidenceText, CentralDutyEvidence,
} from './dutyDeeds';
import { displayOfficialLabel } from './officeLabel';
import { findAppraisalVacancy } from './appraisalPlacement';

/**
 * 三载考课的在任季数门槛——本任未满一年（4 季）者不考。
 * 避免考课前一季才上任的官员背前任辖区存量锅（治安/积欠/流民等），使高才被误贬。
 * 未达门槛者本届不评分、不写回考等、不入任何决策折，其记名待擢与连考计数原样保留
 * 留待下一届满一年再评；轮转/秩满另按 tenureSeasons 自判，不受本门槛影响。
 */
export const APPRAISAL_MIN_TENURE_SEASONS = 4;

/** 该官本届是否达到考课任期门槛；旧档 tenureSeasons 缺省按 0（视作新任，不考）。 */
export function isAppraisalTenureEligible(off: Pick<Official, 'tenureSeasons'>): boolean {
  return (off.tenureSeasons ?? 0) >= APPRAISAL_MIN_TENURE_SEASONS;
}

/**
 * 考等对铨选评分的加减分：优等加分、下等减分，未考课者中性。
 * 考优无阙留任者的 appraisalPending 与本届考等同权取高档
 * 使「三年考课记名→日后有阙优先」在荐举折、廷推、候补排序中一致生效。
 */
export function appraisalScoreBonus(off: Official): number {
  switch (appraisalRank(off)) {
    case 4: return 12;
    case 3: return 6;
    case 2: return 0;
    case 1: return -3;
    case 0: return -12;
    default: return 0;
  }
}

/**
 * 考等档位：供「升迁优先按考课」统一作第一排序关键字。
 * 上上 > 上中 > 中/未考课（中性同档，不歧视新官与旧档）> 中下 > 下下。
 */
export function appraisalRank(off: Pick<Official, 'lastAppraisal' | 'appraisalPending'>): number {
  // 在任优等无阙留任者记名待擢（appraisalPending），日后入池仍享优先。
  // 取 lastAppraisal 与待擢等的较高档（max），保证「考课优等→有缺优先」跨时点成立。
  // 方案B：本届考为「中/中下/下下」时写回处即清待擢
  // 故 max 只会让「本届仍是优等」或「上届优等本届尚未重考」成立，不会旧优等压本届平庸。
  const of = (g?: AppraisalGrade) => {
    switch (g) {
      case '上上': return 4;
      case '上中': return 3;
      case '中下': return 1;
      case '下下': return 0;
      default: return 2; // '中' 与 undefined（未考课）同档，中性
    }
  };
  // 无待擢标记时只看本届考等；有待擢时取两者较高档。
  return off.appraisalPending ? Math.max(of(off.lastAppraisal), of(off.appraisalPending)) : of(off.lastAppraisal);
}

/**
 * 铨选通用排序：先按考等档位降序，同档再按调用方给的 tiebreak（原评分）。
 * 纯函数；供荐举折、廷推、县席候选、UI 共用同一「考课优先」口径。
 */
export function appraisalFirstSort<T>(
  pool: readonly T[],
  tiebreak: (a: T, b: T) => number,
  gradeOf: (item: T) => Pick<Official, 'lastAppraisal'> = (item) => item as Pick<Official, 'lastAppraisal'>,
): T[] {
  return [...pool].sort((a, b) => appraisalRank(gradeOf(b)) - appraisalRank(gradeOf(a)) || tiebreak(a, b));
}

/** 归一化：把越大越差的存量值映射到 0-100 的"越好越高"分 */
function inverseScore(value: number, perUnit: number): number {
  return Math.max(0, 100 - Math.min(100, value * perUnit));
}

/** 取某官员辖下的县；中央官/无辖区返回空数组 */
function countiesOf(state: GameState, off: Official): CountyData[] {
  const oid = off.officeId;
  if (!oid) return [];
  // 休养期新附县不纳赋、不入考课，故不纳入辖区实绩证据，回退到官员本等口径。
  const assessable = (cs: CountyData[]): CountyData[] => cs.filter((c) => !isNewTerritoryInGrace(state, c));
  if (oid.startsWith('county:')) {
    const c = state.counties[oid.slice('county:'.length)];
    return c && !isNewTerritoryInGrace(state, c) ? [c] : [];
  }
  if (oid.startsWith('pf:')) {
    const pfId = oid.slice('pf:'.length).replace(/:(gov|mil)$/, '');
    return assessable(Object.values(state.counties).filter((c) => c.prefectureId === pfId));
  }
  if (oid.startsWith('dao:')) {
    const daoId = oid.slice('dao:'.length).split(':')[0];
    return assessable(Object.values(state.counties).filter((c) => c.daoId === daoId));
  }
  return [];
}

export interface GovernanceEvidence {
  score: number;
  security: number;
  morale: number;
  taxArrears: number;
  refugees: number;
  caseBacklog: number;
  counties: number;
  relief: 'none' | 'relieved' | 'concealed';
}

/**
 * 辖区实绩分（0-100）。无辖区时返回 null，调用方回退到 admin/corruption 口径。
 * 权重：治安 30%、民心 30%、赋税积欠 20%、流民 12%、狱讼 8%。赈济另作 ±修正。
 */
export function governanceEvidence(state: GameState, off: Official): GovernanceEvidence | null {
  const cs = countiesOf(state, off);
  if (cs.length === 0) return null;
  const avg = (f: (c: CountyData) => number) => cs.reduce((s, c) => s + f(c), 0) / cs.length;
  const security = avg((c) => c.security ?? 50);
  const morale = avg((c) => c.morale ?? 50);
  const taxArrears = avg((c) => c.taxArrears ?? 0);
  const refugees = avg((c) => c.refugees ?? 0);
  const caseBacklog = avg((c) => c.caseBacklog ?? 0);

  let relief: GovernanceEvidence['relief'] = 'none';
  const oid = off.officeId ?? '';
  if (oid.startsWith('dao:')) {
    const daoId = oid.slice('dao:'.length).split(':')[0];
    const dao = state.daos?.[daoId as keyof typeof state.daos];
    if (dao?.disasterConcealerId === off.id) relief = 'concealed';
    else if (dao?.disasterRelieved) relief = 'relieved';
  }

  // taxArrears 量级参考 taxSystem.ts 的 120/450/1200 两档位，每 12 两扣 1 分。
  const base = security * 0.30 + morale * 0.30
    + inverseScore(taxArrears, 1 / 12) * 0.20
    + inverseScore(refugees, 2) * 0.12
    + inverseScore(caseBacklog, 8) * 0.08;
  const adjusted = relief === 'relieved' ? base + 6 : relief === 'concealed' ? base - 18 : base;
  return {
    score: Math.round(Math.max(0, Math.min(100, adjusted))),
    security: Math.round(security),
    morale: Math.round(morale),
    taxArrears: Math.round(taxArrears),
    refugees: Math.round(refugees),
    caseBacklog: Math.round(caseBacklog),
    counties: cs.length,
    relief,
  };
}

/** 武官实绩：城防耐久、军心、盗贼（治安反相）、边患压力反相；按任职道取数 */
export interface MilitaryEvidence {
  score: number;
  fortification: number;
  armyMorale: number;
  security: number;
  frontierPressure: number;
  daoName: string;
}

/**
 * 武官实绩分（0-100）。无任职道（如中央殿前司/枢密）返回 null，回退到武略+贪腐口径。
 * 权重：城防 35%、军心 25%、盗贼（治安）25%、边患压力反相 15%。
 * 与文官的赋税/狱讼口径彻底分开，武官不再因"辖区积欠"被误判。
 */
export function militaryEvidence(state: GameState, off: Official): MilitaryEvidence | null {
  const info = resolveLevel(off, state);
  const daoId = info.daoId as DaoId | undefined;
  if (!daoId || !state.daos?.[daoId]) return null;
  const dao = state.daos[daoId];
  const cs = Object.values(state.counties).filter((c) => c.daoId === daoId);
  const security = cs.length
    ? Math.round(cs.reduce((s, c) => s + (c.security ?? 50), 0) / cs.length)
    : 50;
  // 边患压力取与该道相连的异族中最高者（多族接壤按最吃紧一处核）
  const linkedFactions = Object.values(state.frontierZones)
    .filter((z) => z.linkedDaoId === daoId)
    .map((z) => z.factionId);
  const pressure = linkedFactions.length
    ? Math.max(...linkedFactions.map((f) => state.frontiers[f]?.pressure ?? 0))
    : 0;
  const score = clamp(dao.fortification * 0.35 + dao.armyMorale * 0.25
    + security * 0.25 + inverseScore(pressure, 1) * 0.15, 0, 100);
  return {
    score: Math.round(score),
    fortification: Math.round(dao.fortification),
    armyMorale: Math.round(dao.armyMorale),
    security,
    frontierPressure: Math.round(pressure),
    daoName: dao.name,
  };
}

/** 该官是否走武官考课轨（按官职文武线，不以属性高低猜测） */
export function isMilitaryLine(state: GameState, off: Official): boolean {
  return resolveLevel(off, state).line === 'military';
}

/**
 * 监察线官职判定：按察御史、监察御史、御史中丞、大理寺卿。
 * 此线不据辖县钱粮狱讼实绩计分，改以查实纠劾案核「纠劾实绩」（方案乙）。
 */
export function isCensorOffice(officeId: string | null | undefined): boolean {
  if (!officeId) return false;
  if (officeId === 'yushi_zhongcheng' || officeId === 'dali_qing') return true;
  if (/^pf:[^:]+:censor$/.test(officeId)) return true;
  if (/^dao:[^:]+:censor$/.test(officeId)) return true;
  return false;
}

/**
 * 监察官纠劾实绩：只取本任内由本官署名的查实纠劾案，每案 +3，封顶 +12（四案）。
 * 本任起始回合以当前回合减本任已历季数折算，跨任旧案不计；纯读取、不消费主随机数，
 * 亦不碰钱粮狱讼。查实为三法司会审结论，属客观史实台账，不作为概率或内部权重外露。
 */
export function censorImpeachmentBonus(
  state: GameState,
  off: Official,
): { substantiated: number; bonus: number } {
  if (!isCensorOffice(off.officeId)) return { substantiated: 0, bonus: 0 };
  const tenureStart = state.turn - (off.tenureSeasons ?? 0) * 4;
  const substantiated = (state.impeachments ?? []).filter((c) => {
    if (c.result !== 'substantiated') return false;
    if (c.accuserId !== off.id && c.censorId !== off.id && c.pfCensorId !== off.id) return false;
    const t = c.closedTurn ?? c.startTurn;
    return t >= tenureStart && t <= state.turn;
  }).length;
  return { substantiated, bonus: Math.min(12, substantiated * 3) };
}

/** 三载考绩总分：基础才守 + 实绩修正 + 问对加分；武官改用武略与边防实绩 */
export function appraisalScore(state: GameState, off: Official): number {
  const auditBonus = off.auditNote && /从优叙/.test(off.auditNote) ? 10 : 0;
  const military = isMilitaryLine(state, off);
  const base = (military ? off.military : off.admin) + (100 - off.corruption) * 0.4;
  // 无辖区/无任职道者维持原口径，不因"无实绩可查"被系统性压低。
  // 中央官无辖区时，改看近三年部务实绩（奏章/赈济/工程/战事）
  // 无台账者仍返回 0 修正，与旧档逐分一致。
  const delta = military
    ? (() => {
        const ev = militaryEvidence(state, off);
        if (ev) return (ev.score - 50) * 0.4;
        const duty = centralDutyEvidence(state, off);
        return duty ? (duty.score - 50) * 0.32 : 0;
      })()
    : (() => {
        const ev = governanceEvidence(state, off);
        if (ev) return (ev.score - 50) * 0.4;
        const duty = centralDutyEvidence(state, off);
        return duty ? (duty.score - 50) * 0.32 : 0;
      })();
  return base + delta + auditBonus + censorImpeachmentBonus(state, off).bonus;
}

export type AppraisalStrictness = 'strict' | 'lenient' | 'maintain';

/**
 * 大朝会殿最宽严裁决对考课阈值的温和修正：
 * - 严考课：上上门槛抬高、下下门槛抬高（好评更难、差评更易）
 * - 从宽殿最：上上门槛降低、下下门槛降低（差评更少）
 * - 仍旧贯/旧档缺省：阈值不变。
 * 偏移量 ±5 分，避免两极分布崩坏；只影响上下两端，中段不动。
 */
export function strictnessShift(strictness: AppraisalStrictness | undefined): number {
  if (strictness === 'strict') return 5;
  if (strictness === 'lenient') return -5;
  return 0;
}

/**
 * 殿最政策的"三年生效窗口"：大朝会在考课后紧接的春季裁决宽严
 * 写入 [appraisalStrictnessStartTurn, appraisalStrictnessUntilTurn]，仅覆盖下一次三载考课。
 * 窗口外一律按"仍旧贯"处理；旧档缺窗口字段时按旧行为永久生效，零回归。
 */
export function effectiveAppraisalStrictness(state: GameState): AppraisalStrictness | undefined {
  const start = state.appraisalStrictnessStartTurn;
  const until = state.appraisalStrictnessUntilTurn;
  if (start === undefined || until === undefined) return state.appraisalStrictness;
  return state.turn >= start && state.turn <= until ? state.appraisalStrictness : undefined;
}

/** 文官阈值（已按文官 admin 分布校准） */
export function scoreToGrade(score: number): AppraisalGrade;
/** 文武分轨阈值：武官武略均值比文官治才低约 15 分，另立一档避免系统性吃亏 */
export function scoreToGrade(score: number, military: boolean): AppraisalGrade;
/** 带殿最宽严修正的阈值（第三参为 strictness，旧档/缺省传 undefined 即原口径） */
export function scoreToGrade(score: number, military: boolean, strictness: AppraisalStrictness | undefined): AppraisalGrade;
export function scoreToGrade(score: number, military = false, strictness?: AppraisalStrictness): AppraisalGrade {
  const shift = strictnessShift(strictness);
  if (military) {
    // 校准（种子 20261212，武官 126 人）：实测 p50=111.8、p75=120、p90=125.4。
    // 旧上中门槛 105 使武官 77% 列上等，「优先上等」形同虚设；抬到 120 后上等约 25%。
    // 上上仍 ≥125（约 12%）、下下 <70 不变；殿最宽严仍只移两极，中段阈值不动。
    // 修正：从宽殿最 shift=-5 时旧 upper=120 恰与上中门槛相等，武官上中档成空集
    // 此处保底 121，使宽严只压低端不吞掉上中档。
    const upper = Math.max(121, 125 + shift);
    const lower = 70 + shift;
    // 五等：上上≥125、上中120~124、中90~119、中下70~89、下下<70。
    return score >= upper ? '上上' : score >= 120 ? '上中'
      : score >= 90 ? '中' : score >= lower ? '中下' : '下下';
  }
  // 校准（文官 125 人）：实测 p50=100.6、p75=109.8、p90=118.2。
  // 旧上中门槛 105 使文官 44% 列上等；抬到 115 后上等约 16%，上上仍 ≥125（约 1%）。
  // 同口径保护：文官上中门槛 115，上上保底 116，避免宽严极端时两极阈值贴合。
  const upper = Math.max(116, 125 + shift);
  const lower = 75 + shift;
  // 五等：上上≥125、上中115~124、中90~114、中下75~89、下下<75。
  return score >= upper ? '上上' : score >= 115 ? '上中'
    : score >= 90 ? '中' : score >= lower ? '中下' : '下下';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** 分流：普通地方文武 / 皇帝直领近臣（观风参议不参与考课，不在名单内） */
export type AppraisalStream = 'local' | 'courtier';

/** 近臣名单收敛至 directAppointmentOffices，与考课择阙排除表共用单一真相源 */

/** 单官分流判定：三公荣养者无实职，天然不在在任名单内，无需特判豁免 */
export function appraisalStreamOf(off: Official): AppraisalStream {
  const oid = off.officeId ?? '';
  if (COURTIER_OFFICES.has(oid)) return 'courtier';
  return 'local';
}

/** 决策名单条目，供奏报正文逐人列述 */
export interface AppraisalEntry {
  officialId: string;
  name: string;
  officeLabel: string;
  grade: AppraisalGrade;
  score: number;
  evidence: GovernanceEvidence | null;
  /** 武官分轨条目，文官条目为空 */
  militaryEvidence?: MilitaryEvidence | null;
  line?: 'civil' | 'military';
  /** 下下官员任职地正有战事/被占领：削职议处暂缓（与致仕战争豁免同口径） */
  warExempt?: boolean;
  /** 宗室血亲掌殿前司，按祖制硬性免贬议 */
  guardExempt?: boolean;
  /** 中央官部务实绩，辖区证据为 null 时以此说明考分 */
  dutyEvidence?: CentralDutyEvidence | null;
  /** 分流类别 */
  stream?: AppraisalStream;
  /** 本届预判可补之阙（仅提报与诊断用，裁决时仍按实况择阙） */
  vacancyOfficeId?: string;
  /** 连续两考中下：依例视同下等贬官，考等仍如实记「中下」，折上点名 */
  consecutiveLowMiddle?: boolean;
  /** 本届考课俸禄增减档：-1 减两成、0 不变、+0.5 留任加一成、+1 留任加两成（仅本届有效） */
  appraisalSalaryDelta?: -1 | 0 | 0.5 | 1;
  /** 监察官纠劾实绩（不据辖县钱粮狱讼计分；仅查实纠劾案定性说明） */
  censorDeeds?: { substantiated: number; bonus: number };
}

export interface AnnualAppraisal {
  /** 全部五等非「中」条目（历史兼容字段） */
  entries: AppraisalEntry[];
  promoted: AppraisalEntry[];
  demoted: AppraisalEntry[];
  allGrades: Array<{ officialId: string; grade: AppraisalGrade }>;
  /** 优叙折：有缺可迁的地方上上/上中（开关打开时含无缺者） */
  merit: AppraisalEntry[];
  /** 后台静默：无缺可迁的地方上上/上中（默认加俸留任） */
  silent: AppraisalEntry[];
  /** 诫勉台账：地方中下，不占批折 */
  admonished: AppraisalEntry[];
  /** 劾处折：地方下下，需圣裁 */
  censured: AppraisalEntry[];
  /** 近臣考课小折：直领官有动作者，自行成折 */
  courtier: AppraisalEntry[];
  /** 连续两考上上、本届仍无空阙者：供「优等腾阙折」提请圣裁 */
  displacement: AppraisalEntry[];
}

/** 全员三载考绩：写回每个在任官的 lastAppraisal，并按决策动作分组 */
export function runAnnualAppraisal(state: GameState): AnnualAppraisal {
  // 本任未满一年（<4 季）者不参与本届考课。
  // 新官接手的是前任治理的存量辖区，用当期快照评分等于替前任背锅；此处整体排除
  // 不评分、不写回 lastAppraisal、不入 entries/allGrades，连考与记名计数亦不动。
  // 观风参议三年一换、无实权无兵财、既不能升亦不能贬，考课于铨选无意义，
  // 与「本任未满一年」同口径整体排除：不评分、不写回 lastAppraisal、不入 entries/allGrades，
  // 亦不累加连考与记名计数。
  const active = Object.values(state.officials).filter(
    (o) => o.status === 'active' && o.officeId && isAppraisalTenureEligible(o)
      && !GUANFENG_OFFICES.has(o.officeId)
  );
  const allGrades: AnnualAppraisal['allGrades'] = [];
  const detailed = state.detailAppraisalReview === true;
  // 先算分再按分数降序预留空阙：同一届内不让两人同时预判同一个阙。
  const rated = active.map((off) => {
    const military = isMilitaryLine(state, off);
    const score = appraisalScore(state, off);
    const grade = scoreToGrade(score, military, effectiveAppraisalStrictness(state));
    return { off, military, score, grade };
  }).sort((a, b) => b.score - a.score || a.off.id.localeCompare(b.off.id));

  // 同届即时递补：本届下下官（战地/宗室禁军免议者除外）照章贬官必腾出原职
  // 预判阶段把这些原职当作「预期可用阙」喂给优等择阙，使「上级下下、下级上上」同届即可配对成折。
  // 连续两考中下依例视同下等贬官，与下下同纳入预期腾阙。
  // 不写 state；真正授任仍由裁决时先落实贬官腾阙完成。
  const anticipatedVacancies = rated
    .filter(({ off, grade }) => (grade === '下下' || (grade === '中下' && (off.consecutiveLowMiddleAppraisals ?? 0) >= 1))
      && Boolean(off.officeId)
      && !isStationInWar(state, off) && !isGuardBloodExemptFromDismissal(state, off))
    .map(({ off }) => off.officeId as string);

  const entries: AppraisalEntry[] = [];
  const displacement: AppraisalEntry[] = [];
  const reserved = new Set<string>();
  for (const { off, military, score, grade } of rated) {
    off.lastAppraisal = grade;
    // 本任考课届数：按察御史晋升内地监察御史须本任满二考，故逐届累加、不限考等；
    // 按官职计，换任地仍任按察御史则不清零，离任该官职时由任命链清零。
    off.tenureAppraisalCount = (off.tenureAppraisalCount ?? 0) + 1;
    // 下下为终身劣迹，勿被后续考等覆盖，供辅臣录判定。
    if (grade === '下下') off.everLowestAppraisal = true;
    // 方案B：本届考等为中/中下/下下时，旧「记名待擢」立即失效。
    // 这样 appraisalRank 的 max(lastAppraisal, appraisalPending) 不再让上届优等压本届考等。
    if (grade !== '上上' && grade !== '上中') off.appraisalPending = undefined;
    // 连续两考上上计数：仅「上上」累加，其余一律清零（上中不算）。
    off.consecutiveTopAppraisals = grade === '上上' ? (off.consecutiveTopAppraisals ?? 0) + 1 : 0;
    // 连续两考上等计数：上上或上中累加，非上等清零；跨任不清零（任命链不动此字段），
    // 供荫叙与吏员四类出身「正四品任上连续两考上等」特旨入中央通路使用。
    off.consecutiveHighAppraisals = (grade === '上上' || grade === '上中')
      ? (off.consecutiveHighAppraisals ?? 0) + 1 : 0;
    // 连续两考中下计数：考列中下累加，非中下清零；跨任不清零（任命链不动此字段）。
    // 满 2 视为最近一次考课为下、依例等同下下贬官，但考等仍如实记「中下」，折上点名。
    const lowMiddleStreak = grade === '中下' ? (off.consecutiveLowMiddleAppraisals ?? 0) + 1 : 0;
    off.consecutiveLowMiddleAppraisals = lowMiddleStreak;
    allGrades.push({ officialId: off.id, grade });
    // 中等：原地留任，只写考等，不出条目、不占折。
    if (grade === '中') continue;

    let vacancyOfficeId: string | undefined;
    if (grade === '上上' || grade === '上中') {
      const pick = findAppraisalVacancy(state, grade, off, reserved, anticipatedVacancies);
      if (pick) {
        vacancyOfficeId = pick.officeId;
        reserved.add(pick.officeId);
      }
    }
    const stream = appraisalStreamOf(off);
    const entry: AppraisalEntry = {
      officialId: off.id,
      name: off.name,
      officeLabel: displayOfficialLabel(state, off) || '某职',
      grade,
      score: Math.round(score),
      evidence: military ? null : governanceEvidence(state, off),
      militaryEvidence: military ? militaryEvidence(state, off) : null,
      dutyEvidence: (military ? militaryEvidence(state, off) : governanceEvidence(state, off))
        ? null : centralDutyEvidence(state, off),
      line: military ? 'military' : 'civil',
      stream,
      ...(vacancyOfficeId ? { vacancyOfficeId } : {}),
      ...(grade === '下下' || (grade === '中下' && lowMiddleStreak >= 2)
        ? {
            warExempt: isStationInWar(state, off),
            guardExempt: isGuardBloodExemptFromDismissal(state, off),
          }
        : {}),
      ...(grade === '中下' && lowMiddleStreak >= 2 ? { consecutiveLowMiddle: true } : {}),
      ...(isCensorOffice(off.officeId) ? { censorDeeds: censorImpeachmentBonus(state, off) } : {}),
      // 本届拟定俸禄增减档：-1 减两成、0 不变、+0.5 优叙加一成、+1 优叙加两成；
      // 上上两成、上中一成，使不同考等有待遇区别；效力仅至本次考课周期结束，下届重算。
      // 正式写回 Official.appraisalSalaryDelta 由第一批本轨考课折裁决落位时执行。
      // 战地官已在规划态 warLockedIds 全跳过、俸禄维持原样（salaryDelta: 0），
      // 故下下不再重复拟定减俸，避免此处 -1 与战事豁免口径相抵。
      appraisalSalaryDelta: grade === '上上' ? 1
        : grade === '上中' ? 0.5
        : grade === '中下' && lowMiddleStreak < 2 ? -1
        : 0,
    };
    entries.push(entry);
    // 优等腾阙：连续两届上上、本届仍无合例空阙的地方官，另出折请圣裁腾位。
    // 近臣/观风参议不入（无地方升迁线路可让位），已有阙者不提（避免无谓挤兑）。
    if (grade === '上上' && !vacancyOfficeId && stream === 'local'
      && (off.consecutiveTopAppraisals ?? 0) >= 2) {
      displacement.push(entry);
    }
  }

  const isHigh = (e: AppraisalEntry) => e.grade === '上上' || e.grade === '上中';
  const merit = entries.filter((e) => e.stream === 'local' && isHigh(e) && (detailed || !!e.vacancyOfficeId));
  const meritSet = new Set(merit.map((e) => e.officialId));
  const silent = entries.filter((e) => e.stream !== 'courtier' && isHigh(e) && !meritSet.has(e.officialId));
  const courtier = entries.filter((e) => e.stream === 'courtier');
  return {
    entries,
    promoted: entries.filter((e) => e.grade === '上上'),
    demoted: entries.filter((e) => e.grade === '下下'),
    allGrades,
    merit,
    silent,
    // 连续两考中下依例视同下等贬官，不列诫勉台账；仅普通中下减俸两成、以观后效
    admonished: entries.filter((e) => e.stream === 'local' && e.grade === '中下' && !e.consecutiveLowMiddle),
    censured: entries.filter((e) => e.stream === 'local' && (e.grade === '下下' || e.consecutiveLowMiddle)),
    courtier,
    displacement,
  };
}

/** 逐人实绩依据：文官核钱粮狱讼，武官核城防军心盗贼边患 */
function entryEvidenceText(e: AppraisalEntry): string {
  if (e.line === 'military') {
    const m = e.militaryEvidence;
    return m
      ? `（${m.daoName}城防${getQualitativeFortification(m.fortification)}、军心${getQualitativeArmyMorale(m.armyMorale)}、治安${getQualitativeSecurity(m.security)}、边患${getQualitativeFrontierPressure(m.frontierPressure)}）`
      : centralDutyEvidenceText(e.dutyEvidence ?? null) ?? '（京营无辖区，核武略操守）';
  }
  if (e.censorDeeds) {
    return e.censorDeeds.substantiated > 0
      ? '（巡按纠劾，查实有据，风纪振肃）'
      : '（巡按纠劾，未及查实，核才守）';
  }
  return e.evidence
    ? `（治安${getQualitativeSecurity(e.evidence.security)}、民心${getQualitativeMorale(e.evidence.morale)}、积欠${e.evidence.taxArrears}两、流民${e.evidence.refugees}）`
    : centralDutyEvidenceText(e.dutyEvidence ?? null) ?? '（京朝无辖区，核才守）';
}

/** 奏报正文：逐人列述考等与实绩依据，文武分轨各核其职 */
export function appraisalReportBody(result: AnnualAppraisal): string {
  const lines: string[] = [];
  lines.push(`三载考绩已毕，任职满一年之在任诸臣${result.allGrades.length}员一体评定（新授未及一年者不考，留俟下届，以免骤以旧辖区之积弊课其新官）。文臣核赋税完欠、盗贼多寡、狱讼平冤、户口流亡与赈济；武臣另核城防、军心、盗贼与边患，各从其职，不相混淆。`);
  if (result.promoted.length) {
    lines.push('');
    lines.push('【上上·应擢】');
    for (const e of result.promoted) {
      lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}。`);
    }
  }
  if (result.demoted.length) {
    lines.push('');
    lines.push('【下下·听候圣裁】');
    for (const e of result.demoted) {
      lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}${e.guardExempt ? '；宗室世掌禁军，按祖制免贬议' : e.warExempt ? '；现任战地，暂缓贬议' : ''}。`);
    }
  }
  if (!result.promoted.length && !result.demoted.length) {
    lines.push('');
    lines.push('本届无上上、下下之等，余皆中平，吏部请循旧贯，毋庸更张。');
  }
  lines.push('');
  lines.push('优等遇阙则擢补，本届下下官照章腾出之阙亦即时递补；下下诸臣按例降一级或二级实职留用，无合例下位阙则入候选池待复（非削职不必自县职起复），更重的削职为民（十二季后复起、自县职始）仍候圣裁；战地任所与宗室世掌禁军者按祖制免议。');
  return lines.join('\n');
}

/** 优叙折正文：只列有阙可迁者，无缺高分者后台静默加俸不占折 */
export function meritAppraisalBody(state: GameState, result: AnnualAppraisal, silentCount: number): string {
  const lines: string[] = [];
  lines.push(`三载考绩已毕，任职满一年之在任诸臣${result.allGrades.length}员一体评定（新授未及一年者不考，留俟下届）。本届优叙${result.merit.length}员，皆朝有实阙可补（含本届下下官照章腾出之阙），故具名上达；其余循职留任者吏部自行记档，不复渎听。`);
  const ups = result.merit.filter((e) => e.grade === '上上');
  const mids = result.merit.filter((e) => e.grade === '上中');
  // 拟补/拟调之阙的槽位内部 ID 须经统一显示名口径译中文，避免拼音 ID 泄露。
  const vacancyName = (id: string) => displayOfficeText(state, id, '该职');
  if (ups.length) {
    lines.push('', '【上上·应擢】');
    for (const e of ups) lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}${e.vacancyOfficeId ? `，拟补${vacancyName(e.vacancyOfficeId)}之阙` : ''}。`);
  }
  if (mids.length) {
    lines.push('', '【上中·同秩迁重】同秩者品级照旧，惟任地由轻移重（内地→京畿或边境、州军→府），任地愈重、俸禄愈优。');
    for (const e of mids) {
      const fromLoc = getPostLocationLabel(state, state.officials[e.officialId]?.officeId);
      const toLoc = getPostLocationLabel(state, e.vacancyOfficeId);
      const locNote = fromLoc && toLoc && fromLoc !== toLoc ? `（${fromLoc}→${toLoc}）` : '';
      lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}${e.vacancyOfficeId ? `，拟调${vacancyName(e.vacancyOfficeId)}${locNote}` : ''}。`);
    }
  }
  if (silentCount > 0) lines.push('', `另有优等${silentCount}员，朝无相当空阙，已由吏部记名待擢、照章加俸留任，不烦圣虑。`);
  lines.push('', '优等只补真实空阙，不凭空授官；迁转仍须核资历、品秩与任地。');
  return lines.join('\n');
}

/** 劾处折正文：只列下下等，申饬或削职由圣裁 */
export function censureAppraisalBody(entries: AppraisalEntry[]): string {
  const lines: string[] = [];
  lines.push(`三载考绩，得下下${entries.length}员。罪状据实列左，按例降一级或二级实职留用，无合例下位阙则入候选池待复（非削职不必自县职起复）；欲加削职为民（十二季后起复须自县职始）者，悉候圣裁。`);
  lines.push('', '【下下·听候圣裁】');
  for (const e of entries) {
    lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}${e.guardExempt ? '；宗室世掌禁军，按祖制免贬议' : e.warExempt ? '；现任战地，暂缓贬议' : ''}。`);
  }
  return lines.join('\n');
}

/** 近臣考课折正文：殿前司/皇城司/宗正/内侍自成一折，不与地方官同表 */
export function courtierAppraisalBody(entries: AppraisalEntry[]): string {
  const lines: string[] = [];
  lines.push(`殿前司、皇城司、宗正寺与内侍诸臣共${entries.length}员，系皇帝直领，本届考课另为一折，不与地方文武同列。`);
  const groups: Array<[AppraisalGrade, string]> = [
    ['上上', '【优叙·上上】'], ['上中', '【优叙·上中】'],
    ['中', '【中平·中】'],
    ['中下', '【诫勉·中下】'], ['下下', '【劾处·下下】'],
  ];
  for (const [grade, heading] of groups) {
    const list = entries.filter((e) => e.grade === grade);
    if (!list.length) continue;
    lines.push('', heading);
    for (const e of list) lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}。`);
  }
  lines.push('', '近臣升黜由朕亲裁：内廷诸职及提举皇城司下下罢官出缺，由朕另择补授；殿前司、宗正寺卿下下不自动罢黜，由朕视血亲、宗室储备定夺去留。');
  return lines.join('\n');
}

/** 诫勉清单文案：台账与编年各用一份，不生成批折 */
export function admonitionLines(entries: AppraisalEntry[]): string[] {
  return entries.map((e) => `${e.officeLabel}${e.name}${entryEvidenceText(e)}：中下，申斥、俸禄减两成（本届有效、下届重评）、以观后效。`);
}
