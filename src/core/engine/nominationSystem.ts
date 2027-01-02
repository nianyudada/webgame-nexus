/**
 * 高层官职荐举与资历系统
 *
 * 规则（用户确认版·全国一盘棋）：
 * - 县级官吏仍走原有举荐折；高层与府州官职因死亡/致仕/丁忧/罢免/贬官出缺时出多候选荐举折。
 * - 全部荐举折分文武：文由吏部尚书、武由兵部尚书（尚书有阙时由本部侍郎代署）主荐署名，
 *   不新增实体官；正四品及以上加本系联名（文系尚书令→中书令→侍中、武系枢密使→同知→佥书、
 *   监察御史中丞→侍御史代署），从四品不纳入。
 * - 列全部合例候选按待铨品级降序→考等降序→稳定序号取前 4 名＋自择，取消异议另荐与附议抽样。
 *   侍中出缺时合例世家派系置顶排第一；世家任侍中纵资序未足亦实授不加「权」（唯一权署例外）。
 * - 三公（太尉/司徒/司空）为荣养虚衔，走三公荣养/起复专门通路，不出常规荐举折。
 * - 皇帝从荐举名单中任选，皆不降低任何派系忠诚；只有破格任命非官职倾向派系才降。
 * - 主荐、联名、候选排序均为确定性纯读取，零主随机数消费（旧档无感）。
 */
import {
  CareerRecord,
  CentralOfficeId,
  DaoId,
  FactionId,
  GameState,
  Memorial,
  MemorialChoice,
  OfficeNominee,
  Official,
  VacancyRecord,
} from '../types/game';
import { CENTRAL_OFFICES, FACTION_META } from '../data/staticData';
import { guardCommanderRestrictions, isClanKinOfficial, isForbiddenHeirAppointment } from './royalPeerageSystem';
import { isConsortClanMember } from './clanSystem';
import { isConsortBarredFromOffice, isFrontierCommandOffice } from './appointmentRedlines';
import { SeededRng } from './rng';
import { daizhiEffectiveGrade, daizhiPriorityBonus, isDaizhi, isDemotedDaizhi } from './daizhiSystem';
import { appraisalScoreBonus, appraisalFirstSort, appraisalRank, isCensorOffice } from './governanceAppraisal';
import { formatYear } from '../utils/chrono';
import { tuituiCandidates, tuituiOfficeLabel } from './courtNominationSystem';
import { namedOfficeSender } from './officeLabel';
import {
  classifyMove,
  exceedsDemotionFloor,
  gradeOfOffice,
  hasGradeCredential,
  isDeputyShumishiTransferForbidden,
  isNextCareerStepOffice,
  nextCareerStepOrder,
} from './promotionRules';
import { candidatePinGrade, isMeritOrigin, isShizhongShijiaActingExempt, magistrateModeFor, officialOrigin, originAppointmentCheck } from './officialOrigin';
import { progressivePromotionCheck, vacancyEligibility } from './vacancyEligibility';
import { requiresTwoAppraisalsForPromotion } from './careerRoutes';
import { hasPendingAppraisalMemorials } from './seasonChecklist';

/** 高级官员职位集合：六部尚书、御史中丞、翰林学士、各道文武主官 */
const SENIOR_OFFICE_IDS = new Set<string>([
  'libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu',
  'yushi_zhongcheng', 'dali_qing', 'hanlin_xueshi',
]);
/**
 * 高级职位判定。
 * defense/expedition 是武职高级经历，不应计入文官（如中书令权署复奏）的"合例"资序。
 * @param line 'civil' 文职轨（防御/经略不计）| 'military' 武职轨（防御/经略计入）| 'all' 全部（旧口径）
 */
function isSeniorOfficeId(officeId: string, line: 'civil' | 'military' | 'all' = 'all'): boolean {
  if (SENIOR_OFFICE_IDS.has(officeId)) return true;
  if (/^dao:[^:]+:civil$/.test(officeId)) return true;
  if (line === 'civil') return false;
  return /^dao:[^:]+:(defense|expedition)$/.test(officeId);
}

const SENIOR_EXPERIENCE_SEASONS = 6;

/** 初始化履历（首次任命或开局时在任） */
export function openCareer(
  off: Official,
  officeId: string,
  officeLabel: string,
  turn: number,
  acting = false,
  startSeason = 1,
): void {
  if (!off.careerHistory) off.careerHistory = [];
  off.careerHistory.push({ officeId, officeLabel, startTurn: turn, seasons: startSeason, acting });
}

/** 结束当前履历条目（去职/调任时调用） */
export function closeCareer(off: Official, turn: number): void {
  if (!off.careerHistory) return;
  const open = [...off.careerHistory].reverse().find((r) => r.endTurn === undefined);
  if (open) {
    open.endTurn = turn;
    open.seasons = Math.max(1, turn - open.startTurn + 1);
  }
}

/** 累计高级官员任职季数（含权署期）；line 缺省 all 保留旧口径 */
export function getSeniorExperienceSeasons(off: Official, line: 'civil' | 'military' | 'all' = 'all'): number {
  return (off.careerHistory ?? [])
    .filter((r) => isSeniorOfficeId(r.officeId, line))
    .reduce((sum, r) => sum + r.seasons, 0);
}

/** 是否满足6季高级官员任职经历；可限定文/武轨 */
export function hasSeniorExperience(off: Official, line: 'civil' | 'military' | 'all' = 'all'): boolean {
  return getSeniorExperienceSeasons(off, line) >= SENIOR_EXPERIENCE_SEASONS;
}

/** 每季累计当前在任官员的履历季数 */
export function tickCareerSeasons(state: GameState): void {
  Object.values(state.officials).forEach((off) => {
    if (off.status !== 'active' || !off.officeId || !off.careerHistory) return;
    const open = [...off.careerHistory].reverse().find((r) => r.endTurn === undefined);
    if (open && open.officeId === off.officeId) open.seasons += 1;
  });
}

/** 登记一个高层空缺（在清空 holderId 的同一处调用） */
export function registerVacancy(
  state: GameState,
  officeId: string,
  reason: VacancyRecord['reason'],
): void {
  // 县级官走独立的县缺举荐（generateCountyMemorials + vacantSeasons）
  // 不入高层/府州荐举队列；防御性挡回，避免队列污染。
  if (officeId.startsWith('county:')) return;
  // 统一写回槽位空缺原因，供缺额总览与全国官职一览据实显示（战死与病故分开）
  const slot = officeId in state.centralOffices
    ? (state.centralOffices as Record<string, { vacancyReason?: VacancyRecord['reason'] }>)[officeId]
    : state.localOffices[officeId];
  if (slot) slot.vacancyReason = reason;
  // 直授官／宦官／提举皇城司出阙：只上纯提醒折，不入待补队列、不生成待办（定稿第三批）。
  // 观风参议另有三年换届折，不在此列。
  if (VACANCY_NOTICE_OFFICE_IDS.has(officeId)) {
    generateVacancyNotice(state, officeId, reason);
    return;
  }
  if (!state.pendingVacancies) state.pendingVacancies = [];
  if (state.pendingVacancies.some((v) => v.officeId === officeId)) return;
  state.pendingVacancies.push({ officeId, reason, turn: state.turn });
  // 枢密院两使并缺军国急递、道/州府文武并缺急递均改为「考课／轮转折后」后置触发：
  // 先让考课折按上上补阙，批复落位后若仍并缺才生成急递（见 maybeGenerateDeferredEmergencies）。
  // 出阙当刻不再即时生成急递，避免与考课折争同一对阙。
}

/** 直授官/宦官/皇城司出阙纯提醒折覆盖的职位（观风参议另有三年换届折，不在此列） */
const VACANCY_NOTICE_OFFICE_IDS = new Set<string>([
  'zongzheng_qing', 'dianqiansi', 'chenghuangsi',
  'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi',
]);
/** 内廷序列：由入内内侍省都知（阙则顺延其余在任宦官择一）上奏提醒 */
const EUNUCH_NOTICE_OFFICE_IDS = new Set<string>([
  'chenghuangsi', 'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi',
]);
const EUNUCH_NOTICE_ORDER: string[] = [
  'bingbi_taijian', 'suwei_taijian', 'jianjun_dugong', 'xuncha_zhongshi', 'chenghuangsi',
];

/**
 * 直授官/宦官/皇城司出阙纯提醒折：只上奏提醒，不入 pendingVacancies、不生成待办。
 * - 直授官按文武由吏部尚书/兵部尚书（阙则侍郎代署）上奏提醒；
 * - 宦官与提举皇城司由入内内侍省都知上奏提醒，都知出阙则顺延其余在任宦官择一；
 * 纯读取与告知、零 rng、幂等（同季同阙不重复）。
 */
function generateVacancyNotice(
  state: GameState,
  officeId: string,
  reason: VacancyRecord['reason'],
): void {
  const noticeId = `mem_vacancy_notice_${state.turn}_${officeId.replace(/[:]/g, '_')}`;
  if ((state.memorials ?? []).some((m) => m.id === noticeId)) return;
  const title = officeName(officeId, state);
  const reasonText: Record<VacancyRecord['reason'], string> = {
    battle_death: '战死', death: '病故', retirement: '致仕', mourning: '丁忧去职', demotion: '贬谪', dismissal: '罢免', transfer: '调任', rotation: '秩满迁转',
  };
  let sender: { senderName: string; senderOffice: string; senderFaction: FactionId };
  if (EUNUCH_NOTICE_OFFICE_IDS.has(officeId)) {
    // 都知出阙时顺延其余在任宦官择一（按固定次序，确定性、零 rng）
    const proxyId = EUNUCH_NOTICE_ORDER.find((id) => id !== officeId && getOfficeHolder(state, id)?.status === 'active');
    const proxy = proxyId ? getOfficeHolder(state, proxyId) : undefined;
    sender = proxy
      ? { senderName: proxy.name, senderOffice: proxy.officeLabel ?? '入内内侍省', senderFaction: 'eunuch' }
      : { senderName: '入内内侍省都知', senderOffice: '入内内侍省', senderFaction: 'eunuch' };
  } else {
    const isMilitary = officeId === 'dianqiansi';
    sender = namedOfficeSender(state, isMilitary ? 'bingbu' : 'libu_personnel', isMilitary
      ? { senderName: '兵部侍郎（代署）', senderOffice: '兵部侍郎（代署）', senderFaction: 'xungui' }
      : { senderName: '吏部侍郎（代署）', senderOffice: '吏部侍郎（代署）', senderFaction: 'qingliu' });
  }
  const isEunuchLine = EUNUCH_NOTICE_OFFICE_IDS.has(officeId);
  state.memorials.unshift({
    id: noticeId,
    turn: state.turn,
    kind: 'vacancy_notice',
    title: `${title}出缺·知会`,
    senderName: sender.senderName,
    senderOffice: sender.senderOffice,
    senderFaction: sender.senderFaction,
    body: `臣${sender.senderName}谨奏：${title}一职，前任${reasonText[reason]}，印信暂悬。此职系${isEunuchLine ? '内廷差遣' : '皇帝直授'}，不预外朝铨选，补授惟凭圣裁，臣特禀明御览。`,
    resolved: true, // advisory，纯提醒不生成待办
    resolutionNote: '出阙知会：此职由陛下于卷宗中自行拣选补授。',
    choices: [],
    targetOfficeId: officeId,
  });
}

/** 二级三省长官：同级推荐（在任二级官员互推） */
const RANK2_SANSHENG_IDS = new Set(['shangshuling', 'zhongshuling', 'shizhong']);
/** 三级中央文官与其直属上级（用户规则） */
const RANK3_SUPERIOR: Record<string, CentralOfficeId> = {
  libu_personnel: 'shangshuling', hubu: 'shangshuling', libu_rites: 'shangshuling',
  bingbu: 'shangshuling', xingbu: 'shangshuling', gongbu: 'shangshuling',
  dali_qing: 'xingbu', // 大理寺卿出缺由刑部尚书主荐、尚书令总领（三法司刑名之属）
  hanlin_xueshi: 'shizhong', yushi_zhongcheng: 'zhongshuling',
  dasinong_qing: 'hubu', // 司农寺卿财赋由户部尚书主荐、尚书令总领
  // 宗正寺卿 起改皇帝直授（nominationRoute='none'），只参与近臣考课、不进荐举折
};

/** 判断某职位是否触发荐举折 */
export function getNominationRoute(officeId: string): string | undefined {
  if (RANK2_SANSHENG_IDS.has(officeId)) return 'san_sheng_peers';
  if (officeId in CENTRAL_OFFICES) {
    return CENTRAL_OFFICES[officeId as CentralOfficeId]?.nominationRoute;
  }
  // 道级：文官→上级尚书令主荐；武官（经略/防御）→枢密使主荐。均属三级军国大事。
  if (/^dao:[^:]+:civil$/.test(officeId)) return 'dao_civil';
  // 转运使为户部差遣，出缺由户部尚书主荐（官序低于观察/安抚使）
  if (/^dao:[^:]+:transport$/.test(officeId)) return 'dao_transport';
  // 监察御史属御史台监察序列，出缺由御史中丞主荐
  if (/^dao:[^:]+:censor$/.test(officeId)) return 'dao_censor';
  if (/^dao:[^:]+:(defense|expedition)$/.test(officeId)) return 'dao_military';
  // 按察御史：府州军级监察官，归府州荐举折专属处理（高层折不消费 pf: 席位）
  if (/^pf:[^:]+:censor$/.test(officeId)) return 'pf_censor';
  return undefined;
}

function isCentral(officeId: string): boolean {
  return officeId in CENTRAL_OFFICES;
}

function officeName(officeId: string, state: GameState): string {
  if (isCentral(officeId)) return CENTRAL_OFFICES[officeId as CentralOfficeId].name;
  const slot = state.localOffices[officeId];
  if (!slot) return '该职';
  if (slot.holderId) return state.officials[slot.holderId]?.officeLabel ?? '该职';
  // 空缺时从原任履历取官名，或从职位ID推断
  const label = Object.values(state.officials).find((o) =>
    (o.careerHistory ?? []).some((r) => r.officeId === officeId)
  )?.careerHistory?.find((r) => r.officeId === officeId)?.officeLabel;
  if (label) return label;
  const pfMatch = officeId.match(/^pf:([^:]+):(gov|mil|censor)$/);
  if (pfMatch) {
    const pf = state.prefectures?.[pfMatch[1]];
    const title = pfMatch[2] === 'gov'
      ? (pf?.type === '府' ? '知府' : '知州')
      : pfMatch[2] === 'censor'
      ? '按察御史'
      : (pf?.type === '军' ? '知军' : pf?.type === '府' ? '兵马钤辖' : '兵马都监');
    return `${pf?.name ?? '该州府'}${title}`;
  }
  const daoMatch = officeId.match(/^dao:([^:]+):(.+)$/);
  if (daoMatch) {
    const dao = state.daos[daoMatch[1] as keyof typeof state.daos];
    const name = dao?.name ?? '该道';
    const role = daoMatch[2];
    if (role === 'censor') return `${name}监察御史`;
    if (role === 'transport') return `${name}转运使`;
    if (role === 'defense') return `${name}防御使`;
    if (role === 'expedition') return `${name}经略使`;
    return `${name}${dao?.isFrontier ? '安抚使' : '观察使'}`;
  }
  return officeId.split(':').pop() === 'civil' ? '道主官' : '道武官';
}

/**
 * 可任候补名录：在野/致仕/贬谪等可起复者，且符合职位硬门槛。
 * 配平：严格起授口径无候选时，放宽品级资历（权署）以保证有人在岗。
 * 返回 pooled 与是否走了放宽口径，供折文标注「权署」。
 */
function eligiblePool(state: GameState, officeId: string): { pool: Official[]; relaxed: boolean } {
  const strict = eligibleCandidatesForOffice(state, officeId, false);
  if (strict.length > 0) return { pool: strict, relaxed: false };
  return { pool: eligibleCandidatesForOffice(state, officeId, true), relaxed: true };
}

/**
 * 候选池口径的公开入口，供铨政缺阙看板显示「合例候选数」。
 * 与荐举折的 eligiblePool 完全同一口径（祖制红线、派系门槛皆一致），避免看板与折子说法打架。
 */
/** 目标职位是否武职轨（文武分轨用） */
function isMilitaryOfficeId(officeId: string): boolean {
  const def = isCentral(officeId) ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  if (def?.isFrontierMilitary) return true;
  return /military|defense|expedition|shumishi|dianqiansi|^dao:[^:]+:defense$|:mil$/.test(officeId);
}

/**
 * 铨选候补状态口径。默认仍只看在野/致仕/贬谪
 * includeActiveMerit 供荐举折把「考优无阙、记名待擢」的在任官纳入调任候选
 * 不改变卷宗自择与缺阙看板的默认候选池。
 */
function isEligiblePoolStatus(off: Official, includeActiveMerit: boolean, state?: GameState): boolean {
  // 旧档：下下贬入县级候补者，四季后（turn 到达 degradedUntilTurn）方可入候选池。
  // 起普通贬官统一走 status='demoted' + dismissedCooldown=4（与弹劾贬官同口径），不再写 degradedUntilTurn。
  if (state && off.degradedUntilTurn !== undefined && state.turn < off.degradedUntilTurn) return false;
  if (['reserve', 'retired', 'demoted'].includes(off.status)) return true;
  return includeActiveMerit && off.status === 'active' &&
    (off.appraisalPending === '上上' || off.appraisalPending === '上中');
}

/**
 * @param relaxGrade 配平：严格起授口径导致候选为空时，荐举折可放宽资历（以「权署」上任）保证在岗。
 *                   仅放宽品级资历，祖制/派系/文武分轨等硬门槛仍然保留。
 */
export function eligibleCandidatesForOffice(
  state: GameState,
  officeId: string,
  relaxGrade = false,
  includeActiveMerit = false,
): Official[] {
  // 皇帝自择县官：县席候选与卷宗遴选、缺阙看板共用同一口径
  const countyMatch = /^county:([^:]+)(?::(marshal))?$/.exec(officeId);
  if (countyMatch) {
    const county = state.counties[countyMatch[1]];
    if (!county) return [];
    // 敌占府州属县：土地未复，不列县席候选（与授职主链拦截同口径）
    if (state.prefectures[county.prefectureId]?.occupiedBy) return [];
    const isMarshal = countyMatch[2] === 'marshal';
    if (isMarshal && county.type !== '县') return [];
    // 县席可能是知县（文）或县尉/寨主/堡监押（武），出身口径不能只看 :marshal 后缀。
    // 边境道武官锁勋贵；内地县尉等武官不限派系，但仍须武略达标、不入文县。
    const isMartialSeat = isMarshal || county.type !== '县';
    const countyDao = state.daos[county.daoId as DaoId];
    const needXungui = isMartialSeat && Boolean(countyDao?.isFrontier);
    const currentHolder = isMarshal ? county.marshalOfficialId : county.magistrateOfficialId;
    const pool = Object.values(state.officials).filter((off) => {
      if (!isEligiblePoolStatus(off, includeActiveMerit, state)) return false;
      if (includeActiveMerit && off.id === currentHolder) return false;
      if (off.hanlinWaiting || off.wukeWaiting || off.neverReuse) return false;
      // 皇权势力：旧档无 kinClass 的 imperial 亲信仍排除；远支/外戚按身份放行入县席门槛
      if (off.faction === 'eunuch' || (off.faction === 'imperial' && !off.kinClass)) return false;
      const candidateIsMilitary = (off.military ?? 0) >= 55;
      // 武略达标是武职席位前提；文县不取武人
      if (!candidateIsMilitary && isMartialSeat) return false;
      if (candidateIsMilitary && !isMartialSeat) return false;
      // 边境道武官须勋贵；远支宗室与三军战功出身视同勋贵放行
      if (needXungui && !isClanKinOfficial(off) && !isMeritOrigin(off) && off.faction !== 'xungui') return false;
      // 县席出身口径——文县只取翰林/散馆庶吉士/荫补正授，吏员权署
      // 待诏、教习未满、军功与内廷不补文县。县尉仍走武轨，由下方文武门槛另判。
      if (!isMartialSeat) {
        const mode = magistrateModeFor(off);
        if (mode === 'forbidden' || mode === 'waiting' || mode === 'teaching') return false;
      } else if (!originAppointmentCheck(off, officeId, state, { isCountySeat: true }).allowed) {
        return false;
      }
      // 削职为民者起复只能从六级起——县级岗恰好合例；贬官者须在降1~2级范围内
      // 高品降补下限（放宽档亦不放行）：原品过高的在任者不得借拟补降入低阶县职
      if (exceedsDemotionFloor(off, officeId, state)) return false;
      if (!relaxGrade && !hasGradeCredential(off, officeId, state)) return false;
      return true;
    });
    // 文县外放次序——翰林（一甲）＞二甲庶吉士＞三甲庶吉士＞荫补特例＞吏员权署
    // 同档仍按考课优先、声望次之，与高层荐举折、廷推口径一致。县尉不受此出身次序影响。
    const countyOriginPriority = (o: Official): number => {
      if (isMartialSeat) return 0;
      if (o.kejuTier === '一甲') return 4;
      if (o.kejuTier === '二甲') return 3;
      if (o.kejuTier === '三甲') return 2;
      if (o.entryPath === '荫补' || o.entryPath === '宗室授爵') return 1;
      return 0;
    };
    return appraisalFirstSort(pool, (a, b) =>
      countyOriginPriority(b) - countyOriginPriority(a)
      || (b.prestige ?? 0) - (a.prestige ?? 0)
      || a.id.localeCompare(b.id));
  }
  const def = isCentral(officeId) ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  const targetIsMilitary = isMilitaryOfficeId(officeId);
  const currentHolder = isCentral(officeId)
    ? state.centralOffices[officeId as CentralOfficeId]?.holderId
    : state.localOffices[officeId]?.holderId;
  return Object.values(state.officials).filter((off) => {
    if (!isEligiblePoolStatus(off, includeActiveMerit, state)) return false;
    if (includeActiveMerit && off.id === currentHolder) return false;
    // 祖制源头过滤：同知枢密院事不得转武职（含枢密使/兵部/边镇等）
    // 与 appointToOffice 的任命红线同口径，避免折子"准奏"却不落地。
    if (isDeputyShumishiTransferForbidden(off, officeId, state)) return false;
    // 文武分轨：文职职位不取武官（武略≥55），武职职位不取文官。
    // 阈值沿用 officialRelations 现行口径（off.military >= 55 判武官）。
    const candidateIsMilitary = (off.military ?? 0) >= 55;
    if (!targetIsMilitary && candidateIsMilitary) return false;
    if (targetIsMilitary && !candidateIsMilitary) return false;
    if (off.hanlinWaiting) return false; // 翰林待诏须先拔擢，不直接入候选池
    if (off.wukeWaiting) return false; // 武科待诏须先在武英院散馆，不直接入候选池
    if (off.neverReuse) return false;
    if (def?.lockedFaction && off.faction !== def.lockedFaction) return false;
    // 统一真相源：边镇兵权岗位（含道级经略使 dao:*:expedition）一律须勋贵专任。
    // 此前仅 def?.isFrontierMilitary 判定，对非中央的经略使无效，清流武官得以混入候选、
    // 选后又被任命链打回；现与任命链共用 isFrontierCommandOffice，折中所列必定授得成。
    // 远支宗室与三军战功出身视同勋贵，边镇兵权岗位放行（经略使另由 isDynasticKinAllowed 禁宗室）
    if (isFrontierCommandOffice(state, officeId) && off.faction !== 'xungui' && !isClanKinOfficial(off) && !isMeritOrigin(off)) return false;
    // 宦官只可任内廷官职（lockedFaction==='eunuch' 的职位）；外朝与外任官职一律不得推荐宦官。
    if (off.faction === 'eunuch' && def?.lockedFaction !== 'eunuch') return false;
    // 内廷职位也只能由宦官出任，避免清流/勋贵占据入内内侍省等内廷要职。
    if (def?.lockedFaction === 'eunuch' && off.faction !== 'eunuch') return false;
    // 祖制：在册皇太子不入实兵权职候选。
    if (isForbiddenHeirAppointment(state, officeId, off)) return false;
    // 皇城禁军唯血亲可掌；宗室血亲入仕亦只此一职，不通外朝荐举。
    if (guardCommanderRestrictions(state, officeId, off)) return false;
    // 外戚典兵祖制统一真相源——后妃之父同族不入任何军职/兵权岗位候选
    // （核心三军职 + 边镇经略使/防御使等），从源头避免准奏被任命链打回。
    if (isConsortBarredFromOffice(state, officeId, isConsortClanMember(state, off))) return false;
    // 出身铨选硬门槛（文荫补不得升中央官、武荫补不得越府州军、文武不得互串）。
    if (!originAppointmentCheck(off, officeId, state).allowed) return false;
    // 起授资格：科举/荫补/军功无履历者只能从六级起授；削职者从县起；贬官限原职降1~2级。
    if (!relaxGrade && !hasGradeCredential(off, officeId, state)) return false;
    // 无论严格档还是放宽档，统一经择阙四道关把关逐级擢升、武官入枢阶梯与祖制红线。
    if (vacancyEligibility(state, off, officeId)) return false;
    return true;
  });
}

/**
 * 遴选界面候选分档（纯只读、零字段）。
 * - 'regular' 合例可授：出身/祖制/品级全过，不加权字。
 * - 'acting' 可加权：硬门槛过，但出身资序或品级凭证不足，须加「权」字。
 * - 'special' 破格拔擢：平时被出身天花板挡住，特旨（specialPromotion）可放行
 *   非倾向派系任命亦归此档（现有「破格任用」文案口径）。
 * - null 完全不满足：加了特旨仍不可授，或祖制红线（太子/后族/同知/禁军/内廷外任），不进候选。
 * 全官职统一按出身资序与考课确认是否加「权」，不再另设三省高级资历门槛。
 */
export type CandidateTier = 'regular' | 'acting' | 'special';
export function classifyCandidateTier(
  off: Official,
  officeId: string,
  state: GameState,
  opts: {
    preferredFactions?: FactionId[];
    isCountySeat?: boolean;
  } = {},
): CandidateTier | null {
  const base = originAppointmentCheck(off, officeId, state, { isCountySeat: opts.isCountySeat });
  const special = originAppointmentCheck(off, officeId, state, { specialPromotion: true, isCountySeat: opts.isCountySeat });
  // 特旨仍不可授：硬门槛/祖制红线，直接排除
  if (!special.allowed) return null;
  // 非县级席位同样须守逐级升迁与武官入枢阶梯，避免卷宗自择列出越级候补
  if (!opts.isCountySeat && progressivePromotionCheck(state, off, officeId)) return null;
  // 非倾向派系任命：算破格拔擢（保留朝议反弹提示）
  const breakFaction = Boolean(opts.preferredFactions?.length && !opts.preferredFactions.includes(off.faction));
  // 文荫补升中央等：须特旨才放行 → 破格
  if (!base.allowed && special.allowed) return 'special';
  if (base.allowed && base.acting) return 'acting';
  if (breakFaction) return 'special';
  return 'regular';
}

/**
 * 有阙时优先推荐的「记名待擢」在任官。
 * 仅用于荐举折名单覆盖，不进入皇帝自择/缺阙看板的默认候补名录
 * 硬门槛、文武分轨、祖制红线与 grade credential 仍复用同一口径。
 */
export function pendingMeritCandidatesForOffice(state: GameState, officeId: string): Official[] {
  return eligibleCandidatesForOffice(state, officeId, false, true)
    .filter((off) => off.status === 'active' &&
      (off.appraisalPending === '上上' || off.appraisalPending === '上中'));
}

/**
 * 「所有升迁优先按考课」：目标空缺的「下一迁在任官」中考等上上/上中者。
 * 默认下一迁按品级窗口（target+0.5 ~ target+1.5，兼容转运使 4.5 过渡档）
 * 枢密使例外：武官升迁线不设三级职，正途为道级经略使、备位为防御使，同知按祖制禁升。
 * 只取在任、有实职、非目标现任者；硬门槛/文武分轨/祖制红线复用同轨口径。
 * 纯函数；按考等优先、升迁线次序与声望为同档次序。
 * @param meritOnly true 只取上等；false 取全部下一迁在任官（供「无上等则退取次等」兜底）。
 */
export function nextLowerGradeCandidates(state: GameState, officeId: string, meritOnly = true): Official[] {
  const holderId = isCentral(officeId)
    ? state.centralOffices[officeId as CentralOfficeId]?.holderId
    : state.localOffices[officeId]?.holderId;
  const def = isCentral(officeId) ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  const targetMil = Boolean(def?.isMilitary || def?.isFrontierMilitary
    || /military|defense|expedition|shumishi|dianqiansi|:mil$/.test(officeId));
  const pool = Object.values(state.officials).filter((off) => {
    if (off.status !== 'active' || !off.officeId || off.id === holderId) return false;
    if (off.hanlinWaiting || off.wukeWaiting || off.neverReuse) return false;
    // 下一迁职：查显式迁转路线图，严格循次第、不跳阶。
    if (!isNextCareerStepOffice(off.officeId, officeId, state)) return false;
    // 监察序列：按察御史晋升内地监察御史须本任满二考
    if (requiresTwoAppraisalsForPromotion(off.officeId, officeId, state)
        && (off.tenureAppraisalCount ?? 0) < 2) return false;
    // 祖制源头过滤：同知枢密院事禁转武职，不能以"品级恰好"混入枢密使/边镇候选。
    if (isDeputyShumishiTransferForbidden(off, officeId, state)) return false;
    // 出身天花板同样作用于下一迁链路，避免折上列出却任命被红线打回。
    if (!originAppointmentCheck(off, officeId, state).allowed) return false;
    // 与合例候选池同一套硬门槛：文武分轨、派系锁、祖制红线
    const candMil = (off.military ?? 0) >= 55;
    if (targetMil !== candMil) return false;
    if (def?.lockedFaction && off.faction !== def.lockedFaction) return false;
    // 统一真相源：边镇兵权须勋贵、后族不得典兵（含道级经略使）；远支与军功出身视同勋贵放行
    if (isFrontierCommandOffice(state, officeId) && off.faction !== 'xungui' && !isClanKinOfficial(off) && !isMeritOrigin(off)) return false;
    if (off.faction === 'eunuch' && def?.lockedFaction !== 'eunuch') return false;
    if (isForbiddenHeirAppointment(state, officeId, off)) return false;
    if (guardCommanderRestrictions(state, officeId, off)) return false;
    if (isConsortBarredFromOffice(state, officeId, isConsortClanMember(state, off))) return false;
    if (meritOnly) {
      // 只取考等上等（上上/上中，含记名待擢）
      const effective = off.appraisalPending ?? off.lastAppraisal;
      return effective === '上上' || effective === '上中';
    }
    return true;
  });
  return appraisalFirstSort(pool, (a, b) =>
    nextCareerStepOrder(a.officeId, officeId, state) - nextCareerStepOrder(b.officeId, officeId, state) ||
    (b.prestige ?? 0) - (a.prestige ?? 0) || a.id.localeCompare(b.id));
}

/**
 * 性格举荐偏好（用户确认联动）：世家更愿举荐持重官员；勋贵边防优先推举强硬武官。
 * 只是倾向加分，不硬排除其他性格。
 */
function personalityNominationBonus(nominatorFaction: FactionId | undefined, candidate: Official, isMilitary: boolean): number {
  if (!nominatorFaction) return 0;
  const p = candidate.personality;
  if (nominatorFaction === 'shijia') {
    return p === 'steady' ? 12 : p === 'upright' ? 5 : 0; // 世家喜持重
  }
  if (nominatorFaction === 'xungui' && isMilitary) {
    return p === 'strong' ? 14 : p === 'adaptable' ? 4 : 0; // 勋贵边防喜强硬武官
  }
  return 0;
}

function pickNominees(
  state: GameState,
  rng: SeededRng,
  officeId: string,
  count: number,
  preferredFactions: FactionId[],
  nominatorFaction?: FactionId,
): Official[] {
  const { pool } = eligiblePool(state, officeId);
  if (pool.length === 0) {
    // 候补池收紧为逐级合例后，高品位缺阙可能无闲置同级候补；此时确定性退取记名待擢与下一迁在任官，零 RNG 消费。
    const fallback: Official[] = [];
    const seen = new Set<string>();
    const pushUnique = (list: Official[]) => {
      for (const o of list) {
        if (fallback.length >= count) break;
        if (seen.has(o.id)) continue;
        seen.add(o.id);
        fallback.push(o);
      }
    };
    pushUnique(pendingMeritCandidatesForOffice(state, officeId));
    if (!officeId.startsWith('county:')) {
      pushUnique(nextLowerGradeCandidates(state, officeId, true));
      if (fallback.length < count) pushUnique(nextLowerGradeCandidates(state, officeId, false));
    }
    return fallback;
  }
  const def = isCentral(officeId) ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  const isMilitary = Boolean(def?.isMilitary || def?.isFrontierMilitary);
  // 考等为铨选第一关键字（上上与下下分差 720）。
  const score = (o: Official) =>
    (preferredFactions.includes(o.faction) ? 20 : 0) + o.prestige * 0.4 + o.admin * 0.2 +
    personalityNominationBonus(nominatorFaction, o, isMilitary) +
    daizhiPriorityBonus(o, officeId) + appraisalScoreBonus(o) * 30 + rng.next() * 12;
  const sorted = pool.slice().sort((a, b) => score(b) - score(a));
  // 尽量取不同派系，形成“多派争荐”
  const out: Official[] = [];
  for (const o of sorted) {
    if (out.length >= count) break;
    if (out.some((x) => x.faction === o.faction)) continue;
    out.push(o);
  }
  for (const o of sorted) {
    if (out.length >= count) break;
    if (!out.includes(o)) out.push(o);
  }
  // 无过腾阙待制遇同级阙优先（贬后降品待制优先级低、不给高加权）：高加权者列名单在前，其余仍随机以免每季雷同
  const priorityIds = new Set(out.filter((o) => daizhiPriorityBonus(o, officeId) >= 16).map((o) => o.id));
  const rankedOut = out.sort((a, b) => {
    const pa = priorityIds.has(a.id) ? 1 : 0;
    const pb = priorityIds.has(b.id) ? 1 : 0;
    return pa === pb ? rng.next() - 0.5 : pb - pa;
  });
  // 考优者优先列荐：记名待擢 > 在任下一迁上等 > 在任下一迁次等（无上等时退取、加「权」）。
  const promoteToHead = (merit: Official) => {
    const existing = rankedOut.findIndex((o) => o.id === merit.id);
    if (existing > 0) {
      rankedOut.splice(existing, 1);
      rankedOut.unshift(merit);
    } else if (existing < 0) {
      const sameFaction = rankedOut.findIndex((o) => o.faction === merit.faction);
      rankedOut[sameFaction >= 0 ? sameFaction : 0] = merit;
      if (sameFaction > 0) {
        const [moved] = rankedOut.splice(sameFaction, 1);
        rankedOut.unshift(moved);
      }
    }
  };
  // 用于枢密使整段顶入下一迁武官：仍不新增 RNG 消费，只替换已有名单位。
  const overrideAt = (merit: Official, index: number) => {
    const existing = rankedOut.findIndex((o) => o.id === merit.id);
    if (existing >= 0) rankedOut.splice(existing, 1);
    if (index < rankedOut.length) rankedOut[index] = merit;
    else rankedOut.push(merit);
  };
  const pending = pendingMeritCandidatesForOffice(state, officeId);
  let lower: Official[] = [];
  if (!officeId.startsWith('county:')) {
    const lowerMerit = nextLowerGradeCandidates(state, officeId, true);
    lower = lowerMerit.length ? lowerMerit : nextLowerGradeCandidates(state, officeId, false);
  }
  if (pending.length > 0 && rankedOut.length > 0) {
    promoteToHead(pending[0]);
  } else if (officeId === 'shumishi') {
    // 枢密使来源仅限边境道经略使（正途）、京畿道防御使（次途），整段列入荐举名单。
    // 内地道/边境道防御使不得直升：nextLowerGradeCandidates 源头已收窄。
    // 同知枢密院事按祖制禁升，亦在同一源头排除，不会混入。
    if (rankedOut.length === 0) rankedOut.push(...lower.slice(0, count));
    else lower.slice(0, Math.min(rankedOut.length, count)).forEach((c, i) => overrideAt(c, i));
  } else if (rankedOut.length > 0 && lower.length > 0) {
    // 其余职位维持原口径：仅把考课最优的下一迁在任官顶到名单首位。
    promoteToHead(lower[0]);
  }
  return rankedOut;
}

/**
 * 荐举折「实授 / 权署」判定单一真相源（用户定稿第二批）：
 * - 升官（跨品级下一迁）：须最近一次考课上上（appraisalRank >= 4）方实授，
 *   上中补高阙一律加「权」字署理。
 * - 迁重（同秩升迁路线下一节点）：按正常迁重考课要求，上中可实授、上上优先。
 * - 待制特例：原任正三品待制补正三品阙实授，正四品待制补正三品阙权署。
 * - 出身资序与品级凭证不足者一律权署；世家出任侍中为唯一权署例外。
 * 纯读取、零主 RNG 消费；供折面标注与荐举折裁决共用，玩家手动自择不经此判定。
 */
export function nominationActingDecision(
  off: Official,
  officeId: string,
  state: GameState,
): boolean {
  if (isShizhongShijiaActingExempt(off, officeId)) return false;
  const originCheck = originAppointmentCheck(off, officeId, state);
  if (originCheck.acting) return true;
  if (!hasGradeCredential(off, officeId, state)) return true;
  const toGrade = gradeOfOffice(officeId, state);
  // 候选实质原任品级：在任官取现职，待制取原任品级，其余无现职候补名录取待铨品级
  const fromGrade = off.officeId
    ? gradeOfOffice(off.officeId, state)
    : (daizhiEffectiveGrade(off, state) ?? candidatePinGrade(off, state));
  const rank = appraisalRank(off);
  if (toGrade < fromGrade) {
    // 升官：须最近一次考课上上，否则权署（含正四品待制补正三品阙、正四品上中补正三品阙）
    return rank < 4;
  }
  if (toGrade === fromGrade) {
    // 同秩：迁重路线按正常迁重考课要求（上中可实授，上上优先），其余同品级起复不因考等加权
    const isLateral = Boolean(off.officeId)
      && isNextCareerStepOffice(off.officeId, officeId, state)
      && classifyMove(off, officeId, state) === 'lateral_heavier';
    if (isLateral && rank < 3) return true;
  }
  return false;
}

/**
 * 候选在该缺是否须加「权」字署理，与任命链荐举折裁决共用 nominationActingDecision 真相源。
 * 供荐举折正文、候选「阅详」与选项提示一致标注权署，避免「折上不预告、任上时却加权」。
 */
function nomineeNeedsActing(off: Official, officeId: string | undefined, state: GameState | undefined): boolean {
  if (!officeId || !state) return false;
  return nominationActingDecision(off, officeId, state);
}

/** 资序不足而权署的折文标注（史笔，不露内部字段与数值） */
const ACTING_NOMINEE_NOTE = '铨簿暂无合例之人，此员资序未足，若蒙俞允，暂加「权」字署理，俟有合例者改授。';

function nomineeNote(
  o: Official,
  route: string,
  officeId?: string,
  state?: GameState,
): string {
  const traits = [
    `${o.entryPath}出身`,
    `历任${o.officeLabel ?? '候补'}`,
    `治才${o.admin >= 78 ? '优' : o.admin >= 60 ? '稳' : '平'}`,
    o.military >= 75 ? '娴于军务' : '长于案牍',
    o.prestige >= 72 ? '声望素著' : '资历尚浅',
    o.lastAppraisal === '上上' ? '本年考课上上' : o.lastAppraisal === '上中' ? '本年考课上中'
      : o.lastAppraisal === '中' ? '本年考课中' : o.lastAppraisal === '中下' ? '考课中下'
        : o.lastAppraisal === '下下' ? '考课下下' : '',
  ];
  const pendingNote = o.appraisalPending === '上上' || o.appraisalPending === '上中'
    ? `前考课${o.appraisalPending}记名待擢` : '';
  const appraisalNote = traits[5] || pendingNote ? `，${[traits[5], pendingNote].filter(Boolean).join('，')}` : '';
  const actingSuffix = nomineeNeedsActing(o, officeId, state) ? ACTING_NOMINEE_NOTE : '';
  if (route === 'military' || route === 'dao_military') {
    return `${o.name}（${FACTION_META[o.faction].name}）${traits[0]}，${o.military >= 75 ? '久历行伍、堪任军务' : '虽少临阵，然军籍文书精熟'}${appraisalNote}。${actingSuffix}`;
  }
  return `${o.name}（${FACTION_META[o.faction].name}）${traits[0]}，${traits[2]}${appraisalNote}，${traits[4]}。${actingSuffix}`;
}

function getOfficeHolder(state: GameState, officeId: string): Official | undefined {
  const hid = isCentral(officeId)
    ? state.centralOffices[officeId as CentralOfficeId]?.holderId
    : state.localOffices[officeId]?.holderId;
  return hid ? state.officials[hid] : undefined;
}

/**
 * 全国一盘棋：全部多候选荐举折统一由吏部尚书（文）／兵部尚书（武）主荐署名，
 * 尚书有阙时由本部门侍郎代署，不新增实体官。纯读表、零 rng。
 */
function recommendationSender(state: GameState, isMilitary: boolean): {
  senderName: string; senderOffice: string; senderFaction: FactionId; senderId?: string;
} {
  const officeId: CentralOfficeId = isMilitary ? 'bingbu' : 'libu_personnel';
  return namedOfficeSender(state, officeId, isMilitary
    ? { senderName: '兵部侍郎（代署）', senderOffice: '兵部侍郎（代署）', senderFaction: 'xungui' }
    : { senderName: '吏部侍郎（代署）', senderOffice: '吏部侍郎（代署）', senderFaction: 'qingliu' });
}

/** 正四品及以上联名递补链：文系尚书令→中书令→侍中；武系枢密使→同知→佥书；监察御史中丞→侍御史（代署） */
const CO_SIGN_CHAINS: Record<'civil' | 'military' | 'censor', CentralOfficeId[]> = {
  civil: ['shangshuling', 'zhongshuling', 'shizhong'],
  military: ['shumishi', 'shumi_fushi', 'shumi_qianshu'],
  censor: ['yushi_zhongcheng'],
};
const CO_SIGN_ACTING: Record<'civil' | 'military' | 'censor', string> = {
  civil: '尚书左仆射（代署）',
  military: '枢密院（代署）',
  censor: '侍御史（代署）',
};

/**
 * 正四品及以上（含全部中央官与道级观察/安抚/经略/防御/监察御史，不含从四品转运使）加本系联名：
 * 文官只加文系、武官只加武系、监察官只加御史中丞（侍御史），缺员依次递补、全阙给代署衔。
 * 纯读表、零 rng，不新增实体官。
 */
function recommendationCoSignatures(state: GameState, officeId: string, isMilitary: boolean): {
  name: string; office: string; faction: FactionId; note: string;
}[] {
  if (gradeOfOffice(officeId, state) > 4) return [];
  const line: 'civil' | 'military' | 'censor' = isCensorOffice(officeId) ? 'censor' : isMilitary ? 'military' : 'civil';
  for (const id of CO_SIGN_CHAINS[line]) {
    const off = getOfficeHolder(state, id);
    if (off && off.status === 'active') {
      const office = CENTRAL_OFFICES[id].name;
      return [{
        name: off.name, office, faction: off.faction,
        note: `${office}${off.name}（${FACTION_META[off.faction].name}）联名附署：此选关乎国体，臣与闻其议。`,
      }];
    }
  }
  const acting = CO_SIGN_ACTING[line];
  return [{
    name: acting, office: acting, faction: line === 'military' ? 'xungui' : 'qingliu',
    note: `${acting}：本系长官暂阙，循例代署联名。`,
  }];
}

/**
 * 全国一盘棋：直接列举全部合例候选，按「零新阙优先」分层后取前 limit 名。
 * 来源与 pickNominees 同源（合例候补名录＋记名待擢＋下一迁在任官），确定性排序、零 rng 消费。
 *
 * 第二批定稿「候选顺序调头 + 高级阙优先权署截断」：
 * - 中央全部岗位、道级主官：无现职池（待制优先，含其余候补名录中够格者）合例实授 →
 *   无现职池权署兜底（占任顶住）→ 在岗下一迁实授（抽调，会腾原岗）→ 在岗权署兜底。
 *   即优先零新阙补官，尽量不从在岗抽调；抽调时再启用上上待擢全链补齐。
 * - 府州、县级不强制走此兜底规则，沿用原「待铨品级降序→考等降序→稳定序号」。
 * - 侍中特例：合例候选中世家派系一律置顶排第一。
 */
function rankAllEligibleCandidates(state: GameState, officeId: string, limit: number): Official[] {
  const { pool } = eligiblePool(state, officeId);
  const seen = new Set<string>();
  const all: Official[] = [];
  const push = (list: Official[]) => {
    for (const o of list) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      all.push(o);
    }
  };
  push(pool);
  push(pendingMeritCandidatesForOffice(state, officeId));
  if (!officeId.startsWith('county:')) {
    push(nextLowerGradeCandidates(state, officeId, true));
    push(nextLowerGradeCandidates(state, officeId, false));
  }
  // 高级阙 = 中央全部岗位、道级主官（观察/安抚/转运/经略/防御）
  const isHighOffice = isCentral(officeId) || /^dao:[^:]+:(civil|transport|defense|expedition)$/.test(officeId);
  const noSeat = (o: Official) => o.status !== 'active' || !o.officeId;
  const daizhiFirst = (o: Official) => (noSeat(o) && isDaizhi(o) ? 0 : 1);
  // 零新阙优先分层：0 无现职实授 / 1 无现职权署 / 2 在岗实授 / 3 在岗权署
  const tierOf = (o: Official): number => {
    if (!isHighOffice) return 0;
    const acting = nominationActingDecision(o, officeId, state);
    return (noSeat(o) ? 0 : 2) + (acting ? 1 : 0);
  };
  const shizhongShijiaFirst = officeId === 'shizhong'
    ? (a: Official, b: Official) => (b.faction === 'shijia' ? 1 : 0) - (a.faction === 'shijia' ? 1 : 0)
    : () => 0;
  all.sort((a, b) =>
    shizhongShijiaFirst(a, b)
    || (isHighOffice ? tierOf(a) - tierOf(b) || daizhiFirst(a) - daizhiFirst(b) : 0)
    || candidatePinGrade(a, state) - candidatePinGrade(b, state)
    || appraisalRank(b) - appraisalRank(a)
    || a.id.localeCompare(b.id));
  return all.slice(0, limit);
}

/**
 * 平衡：判断某空缺是否为边境道的经略使/防御使（`dao:<id>:expedition|defense`）。
 * 这类职位空悬会触发每季城防衰减，是"缺官—失守"死亡螺旋的起点，需在铨选中优先补齐。
 */
function isBorderMilitaryVacancy(state: GameState, officeId: string): boolean {
  const m = /^dao:([^:]+):(expedition|defense)$/.exec(officeId);
  if (!m) return false;
  const dao = state.daos[m[1] as keyof typeof state.daos];
  return !!dao?.isFrontier;
}

/** 生成一个高层荐举折（消费队列中的一个空缺）；边境武职空缺优先。 */
export function generateHighOfficeRecommendation(state: GameState, rng: SeededRng): Memorial | null {
  // 两使并缺：枢密院停摆，常规荐举折不出（由三省联名军国急递统一荐补两职）
  if (!state.centralOffices.shumishi?.holderId && !state.centralOffices.shumi_fushi?.holderId) return null;
  const queue = state.pendingVacancies ?? [];
  const nominated = new Set(state.nominatedVacancies ?? []);
  // 州府（pf）空缺由府州荐举折专属处理；中枢五阙单缺由中枢奏请廷推折专属处理、两使并缺由后置军国急递处理，
  // 高层折均不得消费，否则同一阙会重复出折或被静默吞掉。
  const available = queue.filter((v) =>
    !nominated.has(v.officeId) && !v.officeId.startsWith('pf:') && !CENTRAL_TOP_OFFICE_IDS.includes(v.officeId as CentralOfficeId));
  // 配平：四级以上（含）空缺久悬 ≥4 季强制置顶，保证"缺人不超过4季即有折"。
  // 优先级：久缺(≥4季) > 边境武职 > 其余按登记先后。
  const stale = available.filter((v) => state.turn - v.turn >= 4);
  const vacancy =
    stale[0] ?? available.find((v) => isBorderMilitaryVacancy(state, v.officeId)) ?? available[0];
  if (!vacancy) return null;
  const route = getNominationRoute(vacancy.officeId);
  if (!route || route === 'none') {
    // 无荐举通路的职位（如三公荣养虚衔、直授官）：标记已处理以免阻塞队列。
    if (!state.nominatedVacancies) state.nominatedVacancies = [];
    state.nominatedVacancies.push(vacancy.officeId);
    state.pendingVacancies = queue.filter((v) => v.officeId !== vacancy.officeId);
    return null;
  }

  void rng; // 统一主荐/联名/候选排序均为确定性纯读取，零主随机数消费
  const isMilitary = isMilitaryOfficeId(vacancy.officeId);
  const sender = recommendationSender(state, isMilitary);
  const coSignatures = recommendationCoSignatures(state, vacancy.officeId, isMilitary);
  const candidates = rankAllEligibleCandidates(state, vacancy.officeId, 4);

  if (candidates.length === 0) {
    if (!state.nominatedVacancies) state.nominatedVacancies = [];
    state.nominatedVacancies.push(vacancy.officeId);
    state.pendingVacancies = queue.filter((v) => v.officeId !== vacancy.officeId);
    return null;
  }

  const title = officeName(vacancy.officeId, state);
  const reasonText: Record<VacancyRecord['reason'], string> = {
    battle_death: '战死', death: '病故', retirement: '致仕', mourning: '丁忧去职', demotion: '贬谪', dismissal: '罢免', transfer: '调任', rotation: '秩满迁转',
  };
  const nomineeRoute = isMilitary ? 'military' : 'other_civil';
  const nominees: OfficeNominee[] = candidates.map((c) => ({
    candidateId: c.id,
    candidateName: c.name,
    candidateFaction: c.faction,
    nominatorName: sender.senderName,
    nominatorOffice: sender.senderOffice,
    nominatorFaction: sender.senderFaction,
    note: nomineeNote(c, nomineeRoute, vacancy.officeId, state),
  }));

  const choices: MemorialChoice[] = nominees.map((n, idx) => {
    const acting = nomineeNeedsActing(state.officials[n.candidateId], vacancy.officeId, state);
    return {
      id: `nominate_${n.candidateId}`,
      label: `依荐授${n.candidateName}${acting ? '（权署）' : ''}`,
      hint: `${FACTION_META[n.candidateFaction].name} · ${sender.senderName}所荐${acting ? ' · 资序未足，暂加「权」字署理' : ''}`,
      costEnergy: 1,
      style: idx === 0 ? 'primary' : 'secondary',
    };
  });
  choices.push({
    id: 'self_appoint',
    label: '朕自择人选，不拘所荐',
    hint: '任免本系天子之权；可于宣政殿卷宗中自行拣选，不因此减损任何派系忠诚。',
    costEnergy: 0,
    style: 'secondary',
  });

  const bodyLines = [
    `臣${sender.senderName}谨奏：${title}一职，前任${reasonText[vacancy.reason]}，印信暂悬，朝政不可久旷。`,
    '今铨簿合例之人开列如左，伏乞陛下睿裁：',
    ...nominees.map((n, idx) => `${idx + 1}. ${n.note}`),
    '臣等不敢预设圣意，惟陛下垂察。',
  ].filter(Boolean);

  if (!state.nominatedVacancies) state.nominatedVacancies = [];
  state.nominatedVacancies.push(vacancy.officeId);
  state.pendingVacancies = queue.filter((v) => v.officeId !== vacancy.officeId);

  return {
    id: `mem_nom_${state.turn}_${vacancy.officeId.replace(/[:]/g, '_')}`,
    turn: state.turn,
    kind: 'high_office_recommendation',
    title: `${title}出缺·诸臣荐举疏`,
    senderName: sender.senderName,
    senderOffice: sender.senderOffice,
    senderFaction: sender.senderFaction,
    body: bodyLines.join('\n'),
    resolved: false,
    urgent: false,
    targetOfficeId: vacancy.officeId,
    vacancyReason: vacancy.reason,
    nominees,
    coSignatures: coSignatures.length ? coSignatures : undefined,
    defiedFaction: sender.senderFaction,
    acceptedCandidateIds: nominees.map((n) => n.candidateId),
    choices,
  };
}

/**
 * 用户设定：高层荐举折不再"每季至多一份"。
 * 逐一消费待补空缺出折，边境武职（经略使/防御使）排在最前、当季不限次数
 * 以尽快补齐边备、阻断城防衰减螺旋。每份折仍只针对一个空缺，其生成逻辑与单折完全一致。
 * @returns 当季生成的所有高层荐举折（可能为空）
 */
export function generateHighOfficeRecommendations(state: GameState, rng: SeededRng): Memorial[] {
  const out: Memorial[] = [];
  // 防御性上限：避免极端存档（队列异常膨胀）下的死循环；正常队列远小于此值。
  const maxPerTurn = Math.max(8, (state.pendingVacancies?.length ?? 0) + 1);
  for (let i = 0; i < maxPerTurn; i += 1) {
    // 某些空缺（三省长官/none 路由、无合格候选）会被单折函数消费但不产出折
    // 只要队列仍有可供出的空缺就继续，避免这类空缺卡住后面的边境缺。
    const before = (state.pendingVacancies ?? []).length;
    const mem = generateHighOfficeRecommendation(state, rng);
    if (mem) out.push(mem);
    const after = (state.pendingVacancies ?? []).length;
    if (after >= before && !mem) break; // 既没消费也没出折 → 无可继续处理的空缺
  }
  return out;
}

/**
 * 四级府州官荐举折：
 * - 触发 pf:*:gov（知府/知州）、pf:*:mil（钤辖/都监/知军）、pf:*:censor（按察御史）出缺，隔1季反馈。
 * - 全国一盘棋：文由吏部尚书、武由兵部尚书（阙则本部侍郎代署）主荐，正四品及以上加本系联名；
 *   列全部合例候选取前 4 名＋自择，取消异议另荐。
 * - 违议计数与惩罚沿用高层折（acceptedCandidateIds / defiedFaction）。
 */
export function generatePrefectureRecommendation(state: GameState, rng: SeededRng): Memorial | null {
  void rng; // 统一主荐/联名/候选排序均为确定性纯读取，零主随机数消费
  const queue = state.pendingVacancies ?? [];
  const nominated = new Set(state.nominatedVacancies ?? []);
  const vacancy = queue.find((v) =>
    !nominated.has(v.officeId) && /^pf:[^:]+:(gov|mil|censor)$/.test(v.officeId) && v.turn < state.turn
  );
  if (!vacancy) return null;

  const pfMatch = vacancy.officeId.match(/^pf:([^:]+):(gov|mil|censor)$/)!;
  const pf = state.prefectures?.[pfMatch[1]];
  const dao = pf ? state.daos[pf.daoId as keyof typeof state.daos] : undefined;
  const isMil = isMilitaryOfficeId(vacancy.officeId);
  const title = officeName(vacancy.officeId, state);
  const reasonText: Record<VacancyRecord['reason'], string> = {
    battle_death: '战死', death: '病故', retirement: '致仕', mourning: '丁忧去职', demotion: '贬谪', dismissal: '罢免', transfer: '调任', rotation: '秩满迁转',
  };

  const sender = recommendationSender(state, isMil);
  const coSignatures = recommendationCoSignatures(state, vacancy.officeId, isMil);
  const candidates = rankAllEligibleCandidates(state, vacancy.officeId, 4);
  if (candidates.length === 0) {
    if (!state.nominatedVacancies) state.nominatedVacancies = [];
    state.nominatedVacancies.push(vacancy.officeId);
    state.pendingVacancies = queue.filter((v) => v.officeId !== vacancy.officeId);
    return null;
  }

  const nomineeRoute = isMil ? 'dao_military' : 'dao_civil';
  const nominees: OfficeNominee[] = candidates.map((c) => ({
    candidateId: c.id,
    candidateName: c.name,
    candidateFaction: c.faction,
    nominatorName: sender.senderName,
    nominatorOffice: sender.senderOffice,
    nominatorFaction: sender.senderFaction,
    note: nomineeNote(c, nomineeRoute, vacancy.officeId, state),
  }));

  const bodyLines = [
    `臣${sender.senderName}谨奏：${dao?.name ?? ''}属下${title}${reasonText[vacancy.reason]}，员缺未补。`,
    '今铨簿合例之人开列如左，伏乞陛下睿裁：',
    ...nominees.map((n, idx) => `${idx + 1}. ${n.note}`),
    '臣等不敢预设圣意，惟陛下垂察。',
  ].filter(Boolean);

  const choices: MemorialChoice[] = [
    ...nominees.map((n, idx) => {
      const acting = nomineeNeedsActing(state.officials[n.candidateId], vacancy.officeId, state);
      return {
        id: `nominate_${n.candidateId}`,
        label: `依荐授${n.candidateName}${acting ? '（权署）' : ''}`,
        hint: `${FACTION_META[n.candidateFaction].name} · ${sender.senderName}所荐${acting ? ' · 资序未足，暂加「权」字署理' : ''}`,
        costEnergy: 1,
        style: idx === 0 ? 'primary' as const : 'secondary' as const,
      };
    }),
    { id: 'self_appoint', label: '留中，朕自择人选', hint: '于卷宗中另行拣选；连续不纳荐举将招朝议', style: 'secondary' },
  ];

  if (!state.nominatedVacancies) state.nominatedVacancies = [];
  state.nominatedVacancies.push(vacancy.officeId);
  state.pendingVacancies = queue.filter((v) => v.officeId !== vacancy.officeId);

  return {
    id: `mem_pf_nom_${state.turn}_${vacancy.officeId.replace(/[:]/g, '_')}`,
    turn: state.turn,
    kind: 'prefecture_recommendation',
    title: `${title}出缺·本道荐举疏`,
    senderName: sender.senderName,
    senderOffice: sender.senderOffice,
    senderFaction: sender.senderFaction,
    body: bodyLines.join('\n'),
    resolved: false,
    urgent: false,
    targetOfficeId: vacancy.officeId,
    vacancyReason: vacancy.reason,
    nominees,
    coSignatures: coSignatures.length ? coSignatures : undefined,
    defiedFaction: sender.senderFaction,
    acceptedCandidateIds: nominees.map((n) => n.candidateId),
    choices,
  };
}

/** 权署复奏：全官职统一按考课检视是否有合格人选可接替权署官员 */
export function generateActingReview(state: GameState, rng: SeededRng): Memorial | null {
  // 全官职统一：凡槽位标「权」且有人在任者，皆入复奏检视（中央、道、府州军一视同仁），
  // 不再按三省高级资历等旧门槛分档。中央优先，其次地方。
  const centralActing = (Object.entries(state.centralOffices) as [CentralOfficeId, { holderId: string | null; acting?: boolean }][])
    .filter(([oid, slot]) => slot.acting && slot.holderId);
  const localActing = (Object.entries(state.localOffices) as [string, { holderId: string | null; acting?: boolean }][])
    .filter(([oid, slot]) => slot.acting && slot.holderId && /^(dao|pf):/.test(oid));
  const isCentralReview = centralActing.length > 0;
  if (!isCentralReview && localActing.length === 0) return null;
  const [oid, slot] = isCentralReview ? centralActing[0] : localActing[0];
  const actingOff = state.officials[slot.holderId!];
  if (!actingOff) return null;

  // 合例口径（全官职统一）：取下一迁之职且考课上等者在任官，及候补名录中考等上等者；
  // 二者皆已经择阙四道关把关，不触碰祖制红线与派系锁定。
  const meritIds = new Set(nextLowerGradeCandidates(state, oid, true).map((o) => o.id));
  const qualified = eligiblePool(state, oid).pool.filter((o) => appraisalRank(o) >= 3)
    .concat(Array.from(meritIds).map((id) => state.officials[id]).filter((o): o is Official => !!o));
  // 权署者本人转正：须本人考课取得上中、上上，方去「权」字正式转正。
  const actingSelfQualified = appraisalRank(actingOff) >= 3;
  if (qualified.length === 0 && !actingSelfQualified) return null;
  const preferred = isCentralReview ? CENTRAL_OFFICES[oid as CentralOfficeId].preferredFactions : [];
  const cands = pickNominees(state, rng, oid, 2, preferred);
  const eligibleCands = cands.filter((c) => qualified.some((q) => q.id === c.id));
  const pool = eligibleCands.length ? eligibleCands : qualified.slice(0, 2);
  if (pool.length === 0 && !actingSelfQualified) return null;

  // #1591：本人考出上等（上上/上中）自动去权转正，免出复奏折；主 RNG（上方 pickNominees）消费不变、零漂移。
  // 未考上等而有合例者，仍出折由君主钦定改授或维持权署，保留裁量权。
  if (actingSelfQualified) {
    const slotKey = oid;
    const targetSlot = state.centralOffices[slotKey as CentralOfficeId] ?? state.localOffices[slotKey];
    if (targetSlot) targetSlot.acting = false;
    actingOff.officeLabel = dropActingLabel(actingOff.officeLabel);
    if (officialOrigin(actingOff) === '吏员') actingOff.convertedFromClerk = true;
    actingOff.appraisalPending = undefined;
    if (actingOff.careerHistory) {
      const open = [...actingOff.careerHistory].reverse().find((r) => r.endTurn === undefined);
      if (open) open.acting = false;
    }
    const title = officeName(oid, state);
    state.chronicle.unshift({
      turn: state.turn, year: state.year, season: state.season, category: '人事',
      summary: `${actingOff.name}权署${title}，考列上等，吏部奏准去权转正，自本届起按常格铨选。`,
    });
    if (state.chronicle.length > 180) state.chronicle.length = 180;
    return null;
  }

  // 补 #324：权署复奏此前既无正文附署，也无结构化字段，朱批恒显示"无同列附署"。
  // 取其他在任六部尚书（不含主奏的吏部尚书）为同列，确定性选取，不消费 rng。
  const clerks = getOfficeHolder(state, 'libu_personnel');
  const coSigners = Object.values(state.officials).filter((o) =>
    o.status === 'active' && o.id !== clerks?.id && o.officeId &&
    /^(hubu|libu_rites|bingbu|xingbu|gongbu)$/.test(o.officeId)
  ).slice(0, 2);
  const endorsementList = coSigners.map((s) => ({
    name: s.name,
    office: s.officeLabel,
    faction: s.faction,
    note: `${s.officeLabel ?? '同列'}${s.name}（${FACTION_META[s.faction].name}）同列附署：铨簿既明，此选合例。`,
  }));
  const nominees: OfficeNominee[] = pool.map((c) => {
    const meritNote = `考课${c.appraisalPending ?? c.lastAppraisal ?? '上等'}，合于铨选成例`;
    return {
      candidateId: c.id, candidateName: c.name, candidateFaction: c.faction,
      nominatorName: '吏部', nominatorOffice: '吏部尚书', nominatorFaction: 'qingliu',
      note: `${c.name}（${FACTION_META[c.faction].name}）${meritNote}。`,
      endorsements: endorsementList,
    };
  });
  const coText = coSigners.length
    ? `\n　　同列${coSigners.map((s) => `${s.officeLabel ?? '尚书'}${s.name}`).join('、')}附署。`
    : '';
  const title = officeName(oid, state);
  const choices: MemorialChoice[] = nominees.map((n) => ({
    id: `replace_${n.candidateId}`,
    label: `改授${n.candidateName}，去权署`,
    hint: `${FACTION_META[n.candidateFaction].name} · 资深合例`,
    costEnergy: 1,
    style: 'primary',
  }));
  choices.push({
    id: 'keep_provisional',
    label: '维持权署，暂不改授',
    hint: `本考未列上等，权字仍旧，俟后考再议。`,
    costEnergy: 0,
    style: 'secondary',
  });

  return {
    id: `mem_acting_${state.turn}_${oid}`,
    turn: state.turn,
    kind: 'acting_review',
    title: `${title}权署复奏·铨选合例折`,
    ...namedOfficeSender(state, 'libu_personnel', {
      senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu',
    }),
    body: `臣谨奏：今${title}由${actingOff.name}权署，本考未列上等、未得去权。今铨簿之中已有资深可任者，谨列名如左：\n${nominees.map((n, i) => `${i + 1}. ${n.note}`).join('\n')}${coText}\n伏乞陛下裁断：或改授新人以代权署，或维持${actingOff.name}权署以俟后考。`,
    resolved: false,
    targetOfficeId: oid,
    actingHolderId: actingOff.id,
    actingHolderName: actingOff.name,
    nominees,
    choices,
  };
}

/**
 * 中枢阙集合（甲方案）：三省长官、枢密使、同知枢密院事五职。
 * 单缺走「中枢阙奏请廷推折」；枢密院两使同时并缺仍走后置军国急递（与中枢折不重叠）。
 */
const CENTRAL_TOP_OFFICE_IDS: CentralOfficeId[] = [
  'shangshuling', 'zhongshuling', 'shizhong', 'shumishi', 'shumi_fushi',
];
const CENTRAL_TOP_LABEL: Record<string, string> = {
  shangshuling: '尚书令', zhongshuling: '中书令', shizhong: '侍中',
  shumishi: '枢密使', shumi_fushi: '同知枢密院事',
};

/** 中枢阙奏请人：三省长官与同知由吏部尚书（阙则侍郎代署），枢密使由兵部尚书（阙则侍郎代署） */
function centralTopSender(state: GameState, officeId: string) {
  return recommendationSender(state, officeId === 'shumishi');
}

/**
 * 中枢阙奏请廷推折（用户定稿第三批甲方案 1–4）：
 * - 中枢五职出单缺时不再出普通荐举折，改由吏部／兵部尚书（阙则侍郎代署）奏请廷推；
 * - 有合例廷推人选的阙：折上「开朝班廷推·某阙」按钮，点折即开朝班廷推辩论，豁免每季额度、
 *   不占玩家本季那一次额度、候选只取合例、去名单外钦点与暂缓；
 * - 无合例人选的阙：不开廷推，折内改列按权署规则判定的低一级权署人选供钦点占任；
 * - 当季未任命的中枢阙下季合并为一条催办折（固定 id，原地更新），不加留中冷却；
 * - 全程确定性纯读、零主随机数消费。
 */
export function generateCentralNominationRequest(state: GameState): Memorial | null {
  const bothShumiVacant = !state.centralOffices.shumishi?.holderId && !state.centralOffices.shumi_fushi?.holderId;
  const vacant = CENTRAL_TOP_OFFICE_IDS.filter((id) => {
    if (state.centralOffices[id]?.holderId) return false;
    // 两使并缺归枢密军国急递，中枢折只处理单缺
    if (bothShumiVacant && (id === 'shumishi' || id === 'shumi_fushi')) return false;
    return true;
  });
  const existing = (state.memorials ?? []).find((m) => !m.resolved && m.kind === 'central_nomination_request');
  if (vacant.length === 0) {
    // 中枢阙已全部补齐：既有催办折结案
    if (existing) {
      existing.resolved = true;
      existing.resolutionNote = '中枢诸阙俱已补授，奏请催办结案。';
    }
    return null;
  }

  const choices: MemorialChoice[] = [];
  const centralChoices: NonNullable<Memorial['centralChoices']> = {};
  const centralNoEligible: NonNullable<Memorial['centralNoEligible']> = {};
  const bodyLines: string[] = [];
  for (const officeId of vacant) {
    const label = CENTRAL_TOP_LABEL[officeId] ?? officeName(officeId, state);
    const sender = centralTopSender(state, officeId);
    const eligible = tuituiCandidates(state, officeId);
    if (eligible.length > 0) {
      centralNoEligible[officeId] = false;
      choices.push({
        id: `central_tuitui:${officeId}`,
        label: `开朝班廷推·${label}`,
        hint: `${sender.senderName}奏请 · 朝班公议合例人选，免占本季廷议额度`,
        costEnergy: 0,
        style: 'primary',
      });
      bodyLines.push(`${label}一阙，${sender.senderName}奏请下诏廷推，令朝班公举合例之人候圣择：`);
    } else {
      centralNoEligible[officeId] = true;
      const actingPool = nextLowerGradeCandidates(state, officeId, false)
        .filter((o) => nominationActingDecision(o, officeId, state))
        .slice(0, 2);
      if (actingPool.length === 0) {
        bodyLines.push(`${label}一阙，铨簿暂无合例、亦无堪权署之人，容臣续访以闻。`);
        continue;
      }
      bodyLines.push(`${label}一阙，铨簿暂无合例可廷推者，谨按权署之例开列低一级堪任人选：`);
      actingPool.forEach((c, idx) => {
        const cid = `central_acting:${officeId}:${c.id}`;
        choices.push({
          id: cid,
          label: `权署${label}·${c.name}`,
          hint: `${FACTION_META[c.faction].name} · 资序未足，暂加「权」字署理，俟合例者改授`,
          costEnergy: 1,
          style: idx === 0 ? 'primary' : 'secondary',
        });
        centralChoices[cid] = { officeId, candidateId: c.id, acting: true };
        bodyLines.push(`${idx + 1}. ${c.name}（${FACTION_META[c.faction].name}）现任${c.officeLabel ?? '候补'}，${nomineeNote(c, 'other_civil', officeId, state)}`);
      });
    }
  }
  choices.push({ id: 'central_defer', label: '暂缓，下季再奏', hint: '诸阙仍悬，无冷却，下季合并再奏', costEnergy: 0, style: 'secondary' });

  const first = vacant[0];
  const firstSender = centralTopSender(state, first);
  const body = [
    `臣${firstSender.senderName}谨奏：中枢要缺现有悬员，不可久旷，谨逐阙奏请如左：`,
    ...bodyLines,
    '惟陛下垂察睿裁。',
  ].join('\n');

  if (existing) {
    // 下季催办：合并进既有折，原地更新，不加留中冷却
    existing.turn = state.turn;
    existing.title = `中枢要缺奏请廷推·催办`;
    existing.body = body;
    existing.choices = choices;
    existing.coveredOfficeIds = vacant;
    existing.centralChoices = centralChoices;
    existing.centralNoEligible = centralNoEligible;
    existing.targetOfficeId = first;
    existing.senderName = firstSender.senderName;
    existing.senderOffice = firstSender.senderOffice;
    existing.senderFaction = firstSender.senderFaction;
    return existing;
  }
  return {
    id: 'mem_central_nomination',
    turn: state.turn,
    kind: 'central_nomination_request',
    title: '中枢要缺奏请廷推',
    senderName: firstSender.senderName,
    senderOffice: firstSender.senderOffice,
    senderFaction: firstSender.senderFaction,
    body,
    resolved: false,
    urgent: false,
    targetOfficeId: first,
    coveredOfficeIds: vacant,
    centralChoices,
    centralNoEligible,
    choices,
  };
}

/**
 * 两类急递后置统一门控（用户定稿第三批第 1 点）：
 * - 先让考课折／轮转折按上上补阙；仍有未决考课／轮转折时不生成急递；
 * - 考课季（本季已行考课，state.lastAppraisalTurn === state.turn）批复后仍并缺才触发者，
 *   一律只权署（考课未补上即无合例实授人选），裁决强制加「权」字；
 * - 非考课季出阙／开局既有并缺：按「合例实授 → 权署兜底」；
 * - 全程确定性纯读、零主随机数消费；急递本身不阻断换季。
 */
export function maybeGenerateDeferredEmergencies(state: GameState): Memorial[] {
  if (hasPendingAppraisalMemorials(state)) return [];
  const actingOnly = state.lastAppraisalTurn === state.turn;
  // 派生种子、零主 RNG 消费
  const derived = new SeededRng(state.rngSeed + state.turn * 131 + 977);
  const out: Memorial[] = [];
  if (!state.centralOffices.shumishi?.holderId && !state.centralOffices.shumi_fushi?.holderId
      && !state.memorials.some((m) => !m.resolved && m.kind === 'shumi_emergency')) {
    const m = generateShumiEmergency(state, derived, actingOnly);
    if (m) out.push(m);
  }
  if (!state.memorials.some((m) => !m.resolved && m.kind === 'paired_vacancy_emergency')) {
    const m = generatePairedVacancyEmergency(state, actingOnly);
    if (m) out.push(m);
  }
  return out;
}

/**
 * 枢密院两使并缺：军国大事急递（宣政殿可见、urgent）。
 * 由三省长官在任者联名，分荐枢密使与同知枢密院事人选；玩家可逐职授任
 * 一职补上后急递保留未决让用户继续补另一职，两职皆补或留中方结案。
 * actingOnly=true（考课季后置）：候选只取按权署规则判定的紧邻下一档人选，绝无实授。
 */
export function generateShumiEmergency(state: GameState, rng: SeededRng, actingOnly = false): Memorial | null {
  if (state.centralOffices.shumishi?.holderId || state.centralOffices.shumi_fushi?.holderId) return null;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'shumi_emergency')) return null;

  const shengIds: CentralOfficeId[] = ['shangshuling', 'zhongshuling', 'shizhong'];
  const sheng = shengIds.map((id) => getOfficeHolder(state, id)).filter((o): o is Official => !!o);
  const lead = sheng[0];
  const toNominee = (c: Official): OfficeNominee => ({
    candidateId: c.id,
    candidateName: c.name,
    candidateFaction: c.faction,
    nominatorName: lead?.name ?? '三省',
    nominatorOffice: lead?.officeLabel ?? '三省长官',
    nominatorFaction: lead?.faction ?? 'shijia',
    note: `${c.name}（${FACTION_META[c.faction].name}）${c.entryPath}出身，${c.military >= 75 ? '久历行伍、堪任军务' : '军籍文书精熟'}，${c.prestige >= 72 ? '声望素著' : '资历尚浅'}。`,
  });
  const actingPool = (officeId: string) => nextLowerGradeCandidates(state, officeId, false)
    .filter((o) => nominationActingDecision(o, officeId, state))
    .slice(0, 2);
  const shumishiList = (actingOnly ? actingPool('shumishi') : pickNominees(state, rng, 'shumishi', 2, ['xungui'], lead?.faction)).map(toNominee);
  const fushiList = (actingOnly ? actingPool('shumi_fushi') : pickNominees(state, rng, 'shumi_fushi', 2, ['qingliu'], lead?.faction)).map(toNominee);
  const proposers = sheng.map((s) => `${s.officeLabel ?? '三省长官'}${s.name}`);

  const bodyLines = [
    `臣${lead?.name ?? '等'}谨奏：枢密使、同知枢密院事两职同时出缺，枢密院印信俱悬，军令无人签发，边镇奏报堆积——此军国大事，不可须臾旷废。`,
    actingOnly
      ? '本届考课已毕，铨簿并无合例实授之人可补此二阙。今三省公议，仅就资序相近者暂加「权」字署理，以维军国，俟后考或有合例者改授：'
      : '今三省公议，各荐堪任之人如左，伏乞陛下即行补授，以安军心：',
    '【枢密使】',
    ...(shumishiList.length ? shumishiList.map((n, i) => `${i + 1}. ${n.note}`) : ['　　（三省暂无合例人选，请陛下于卷宗中自择）']),
    '【同知枢密院事】',
    ...(fushiList.length ? fushiList.map((n, i) => `${i + 1}. ${n.note}`) : ['　　（三省暂无合例人选，请陛下于卷宗中自择）']),
    `联名：${proposers.join('、') || '三省长官'}。臣等不敢预设圣意，惟陛下垂察。`,
  ];

  const choiceFor = (n: OfficeNominee, officeId: string, shortLabel: string, style: 'primary' | 'secondary') => {
    const acting = nomineeNeedsActing(state.officials[n.candidateId], officeId, state);
    return {
      id: `appoint_${shortLabel === '枢密使' ? 'shumi' : 'fushi'}_${n.candidateId}`,
      label: `${acting ? '权署' : '授'}${shortLabel}·${n.candidateName}${acting ? '（权）' : ''}`,
      hint: `${FACTION_META[n.candidateFaction].name} · ${n.nominatorName}荐${acting ? ' · 资序未足，暂加「权」字署理' : ''}`,
      costEnergy: 1,
      style,
    };
  };
  const choices: MemorialChoice[] = [
    ...shumishiList.map((n) => choiceFor(n, 'shumishi', '枢密使', 'primary')),
    ...fushiList.map((n) => choiceFor(n, 'shumi_fushi', '同知', 'secondary')),
    {
      id: 'self_appoint',
      label: '朕自择人选，两职暂悬',
      hint: '任免本系天子之权；可赴宣政殿卷宗自行拣选补授，不因此减损任何派系忠诚。',
      costEnergy: 0,
      style: 'secondary' as const,
    },
  ];

  return {
    id: `mem_shumi_emergency_${state.turn}_${state.rngSeed % 100000}`,
    turn: state.turn,
    kind: 'shumi_emergency',
    title: actingOnly ? '【军国急递】枢密院两使并缺·权署占任' : '【军国急递】枢密院两使并缺·三省联荐补授',
    senderName: lead?.name ?? '三省长官',
    senderOffice: '三省联名急递',
    senderFaction: lead?.faction ?? 'shijia',
    body: bodyLines.join('\n'),
    resolved: false,
    urgent: true,
    actingOnly: actingOnly || undefined,
    choices,
    shumiEmergency: { shumishi: shumishiList, fushi: fushiList, proposers },
  };
}

/**
 * 文武主官并缺急折
 * 同一道/州府的文、武主官同时空缺时优先上折，逐职钦点补授。
 * 不消费 pendingVacancies：授任落地时由 appointToOffice 销账。
 * actingOnly=true（考课季后置）：候选只取按权署规则判定的紧邻下一档人选，绝无实授。
 */
export function generatePairedVacancyEmergency(state: GameState, actingOnly = false): Memorial | null {
  if ((state.memorials ?? []).some((m) => !m.resolved && m.kind === 'paired_vacancy_emergency')) return null;
  const groups = new Map<string, { civil?: VacancyRecord; military?: VacancyRecord }>();
  (state.pendingVacancies ?? []).forEach((v) => {
    const m = /^(pf|dao):([^:]+):(gov|civil|mil|defense|expedition)$/.exec(v.officeId);
    if (!m || state.localOffices[v.officeId]?.holderId) return;
    const key = `${m[1]}:${m[2]}`;
    const group = groups.get(key) ?? {};
    if (m[3] === 'gov' || m[3] === 'civil') group.civil = v;
    else group.military = v;
    groups.set(key, group);
  });
  const found = [...groups.entries()].find(([, g]) => g.civil && g.military);
  if (!found) return null;
  const [key, pair] = found;
  const placeName = key.startsWith('pf:')
    ? (state.prefectures[key.slice(3)]?.name ?? '该州府')
    : (state.daos[key.slice(4) as keyof typeof state.daos]?.name ?? '该道');
  const offices = [pair.civil!, pair.military!];
  const choices: MemorialChoice[] = [];
  const choiceMap: NonNullable<Memorial['pairedVacancyChoices']> = {};
  offices.forEach((v, oi) => {
    const label = tuituiOfficeLabel(state, v.officeId);
    const pool = actingOnly
      ? nextLowerGradeCandidates(state, v.officeId, false).filter((c) => nominationActingDecision(c, v.officeId, state))
      : tuituiCandidates(state, v.officeId);
    pool.slice(0, 2).forEach((c, ci) => {
      const cid = `pair_${oi}_${ci}_${c.id}`;
      const acting = nomineeNeedsActing(c, v.officeId, state);
      choices.push({
        id: cid,
        label: `${acting ? '权署' : '授'}${c.name}·${label}${acting ? '（权）' : ''}`,
        hint: `${FACTION_META[c.faction].name} · 年${c.age}岁 · ${c.entryPath}${acting ? ' · 资序未足，暂加「权」字署理' : ''}`,
        style: 'primary',
      });
      choiceMap[cid] = { officeId: v.officeId, candidateId: c.id };
    });
  });
  if (choices.length === 0) return null;
  choices.push({ id: 'self_appoint', label: '留中，朕自择人选', hint: '两职暂悬，赴卷宗自行拣选', style: 'secondary' });
  const reasonText: Record<VacancyRecord['reason'], string> = {
    battle_death: '战死', death: '病故', retirement: '致仕', mourning: '丁忧', demotion: '贬谪', dismissal: '罢免', transfer: '调任', rotation: '秩满迁转',
  };
  return {
    id: `mem_paired_vacancy_${state.turn}_${offices.map((v) => v.officeId.replace(/[^a-zA-Z0-9]/g, '')).join('_')}`,
    kind: 'paired_vacancy_emergency',
    turn: state.turn,
    title: actingOnly ? `${placeName}文武主官并缺·权署占任` : `${placeName}文武主官并缺急递`,
    ...namedOfficeSender(state, 'libu_personnel', {
      senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu',
    }),
    body: actingOnly
      ? `臣闻${placeName}文武主官同时悬缺：${offices.map((v) => `${officeName(v.officeId, state)}（${reasonText[v.reason]}）`).join('、')}。本届考课已毕，铨簿无合例实授之人，谨各具资序相近者暂加「权」字署理，以安地方，伏请陛下逐职钦点。`
      : `臣闻${placeName}文武主官同时悬缺：${offices.map((v) => `${officeName(v.officeId, state)}（${reasonText[v.reason]}）`).join('、')}。文无坐镇之臣，武无统兵之帅，恐生窥伺。谨各具二人，伏请陛下逐职钦点，以安地方。`,
    resolved: false,
    urgent: true,
    actingOnly: actingOnly || undefined,
    choices,
    targetOfficeId: pair.civil!.officeId,
    pairedVacancyOfficeIds: offices.map((v) => v.officeId),
    pairedVacancyChoices: choiceMap,
  };
}

/** 权署显示名 */
export function actingLabel(label: string): string {
  return label.startsWith('权') ? label : `权${label}`;
}

/** 去掉权字 */
export function dropActingLabel(label: string): string {
  return label.startsWith('权') ? label.slice(1) : label;
}

/**
 * 久缺兜底折：空缺积压逾季仍无荐举折时，吏部自动上折请钦点。
 * - 绝不自动任命：只列候选人，玩家钦点/留中，走与荐举折相同的裁决分支。
 * - 不消费 pendingVacancies、不写 nominatedVacancies：留中后阙仍悬，下季可再上折。
 * - 每季至多一份，且与未决同类折互斥；优先积压最久者。
 */
export const LONG_VACANCY_SEASONS = 6;

export function generateLongVacancyRecommendation(state: GameState, rng: SeededRng): Memorial | null {
  if ((state.memorials ?? []).some((m) => !m.resolved && m.kind === 'long_vacancy_recommendation')) return null;
  const queue = state.pendingVacancies ?? [];
  const nominated = new Set(state.nominatedVacancies ?? []);
  const overdue = queue
    .filter((v) => !nominated.has(v.officeId) && state.turn - v.turn >= LONG_VACANCY_SEASONS)
    .filter((v) => {
      if (state.centralOffices[v.officeId as CentralOfficeId]?.holderId) return false;
      if (state.localOffices[v.officeId]?.holderId) return false;
      // 已有未决荐举折指向该阙者不重复上折
      return !(state.memorials ?? []).some((m) => !m.resolved && m.targetOfficeId === v.officeId);
    })
    .sort((a, b) => a.turn - b.turn);
  if (overdue.length === 0) return null;
  const vacancy = overdue[0];

  const def = vacancy.officeId in CENTRAL_OFFICES
    ? CENTRAL_OFFICES[vacancy.officeId as CentralOfficeId] : undefined;
  const preferred: FactionId[] = def?.preferredFactions?.length
    ? def.preferredFactions
    : (vacancy.officeId.startsWith('pf:') || vacancy.officeId.startsWith('dao:'))
      ? ['qingliu', 'shijia', 'xungui']
      : ['qingliu', 'shijia'];
  const cands = pickNominees(state, rng, vacancy.officeId, 2, preferred);
  if (cands.length === 0) return null;

  const title = officeName(vacancy.officeId, state);
  const overdueSeasons = state.turn - vacancy.turn;
  const nominees: OfficeNominee[] = cands.map((c) => ({
    candidateId: c.id,
    candidateName: c.name,
    candidateFaction: c.faction,
    nominatorName: '吏部尚书',
    nominatorOffice: '尚书省吏部',
    nominatorFaction: 'qingliu',
    note: `${nomineeNote(c, def?.isMilitary || def?.isFrontierMilitary ? 'military' : 'other_civil', vacancy.officeId, state)}（考课${c.lastAppraisal ?? '未及'}）`,
  }));
  const choices: MemorialChoice[] = [
    ...nominees.map((n) => ({
      id: `nominate_${n.candidateId}`,
      label: `依荐授${n.candidateName}`,
      hint: `该阙已悬${overdueSeasons}季，吏部请早为定夺`,
      style: 'primary' as const,
    })),
    { id: 'self_appoint', label: '留中，朕自择人选', hint: '阙仍悬，吏部下季再奏；连续不纳荐举将招朝议', style: 'secondary' },
  ];

  return {
    id: `mem_long_vac_${state.turn}_${vacancy.officeId.replace(/[:]/g, '_')}`,
    turn: state.turn,
    kind: 'long_vacancy_recommendation',
    title: `${title}久缺·吏部催荐疏`,
    senderName: state.centralOffices.libu_personnel.holderId
      ? state.officials[state.centralOffices.libu_personnel.holderId]?.name ?? '吏部尚书'
      : '吏部尚书',
    senderOffice: '尚书省吏部',
    senderFaction: 'qingliu',
    body: [
      `臣谨奏：${title}一阙已悬${overdueSeasons}季，屡经铨选未蒙简授，政务积滞。`,
      '旧例久缺则风闻四起，臣等不敢坐视，谨就合例人选中择二以闻，伏乞圣裁定夺。',
      ...nominees.map((n, idx) => `${idx + 1}. ${n.note}`),
      '若皆不惬圣意，可留中，臣等下季再奏。',
    ].join('\n'),
    resolved: false,
    urgent: false,
    targetOfficeId: vacancy.officeId,
    vacancyReason: vacancy.reason,
    nominees,
    defiedFaction: 'qingliu',
    acceptedCandidateIds: nominees.map((n) => n.candidateId),
    choices,
  };
}
