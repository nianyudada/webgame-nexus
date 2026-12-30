/**
 * 考课与轮转整组重构——两批上折规划与落位。
 *
 * 定稿口径（用户逐条拍板）：
 * - 两批上奏：第一批为文官考课折（吏部尚书、尚书令联名）、武官考课折（兵部尚书、枢密使联名）、
 *   近臣考课折（入内内侍省都知署名），以及连续两考上上强制拔擢、各同分争阙钦定折；
 *   考课折属考课结果告知，单一「依议施行」，取消驳回／留中及连带留中惩罚。
 *   监察官算文官序列，同知枢密院事算文官考课。
 * - 第二批在第一批全部批复落位后，基于真实存档即时生成文／武轮转折，保留
 *   「全员轮转／只准含迁重对调／本届缓行」三选项；轮转入池与空阙池取自已落位考课与钦定争阙之实态，
 *   不预占、不冲突。玩家欲冻结人事迁徙，不批轮转折即可。
 * - 阶段时序（根治「低阶先跑、高阶还没腾阙」与「贬官抢占升官腾出之阙」）：
 *   阶段0 快照＋腾阙归集（待贬原职、中/中下及本任不足一年视同「中」者居最重阙强制腾阙提前入池，
 *   本人安置延后；战事锁定全跳过）
 *   → 阶段1 常规升官（目标升迁品级降序→分数降序→稳定序号）→ 阶段1a 同分争阙钦定
 *   → 阶段1b 连上强制拔擢 → 阶段2 同秩迁重（同秩权重优先级→分数降序→稳定序号，含「中」特例迁重）
 *   → 阶段3 贬黜安置（末位捡剩余阙，三档兜底＋分轨校验）
 *   → 阶段4 收尾（俸禄、卷宗、派系）。
 * - 配套裁决执行契约：阶段0腾空清单按轨随第一批考课折下发，裁决态执行本折时优先清槽入池，
 *   再按升官→迁重→贬黜安置顺序落位；文武分轨隔离，近臣直授走独立通路。
 * - 等第优先级：上上 > 上中 > 中 > 中下 > 下下；同阶＝同品级且同分轨，重阙＝同阶同轨权重更高者，
 *   最重阙＝本阶同轨权重并列最高者（京畿与边境并列、京畿县与边境县并列）。
 * - 俸禄增减：上上优叙加两成、上中优叙加一成、中下申斥降两成，效力仅至本次考课周期结束，下届重评。
 * - 全程纯读推导 + 派生落位，零主 RNG 消费；所有展示文案全中文、不含内部代号。
 */
import {
  AppraisalDecision,
  AppraisalGrade,
  CentralOfficeId,
  ContestedSlot,
  ForcedPromotion,
  GameState,
  Official,
  VacatedSlot,
} from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { AnnualAppraisal, appraisalRank, isAppraisalTenureEligible } from './governanceAppraisal';
import { classifyMove, gradeOfOffice, postWeight } from './promotionRules';
import { nextCareerStepGrade, isSameOfficeKindForTenure } from './careerRoutes';
import { vacancyEligibility } from './vacancyEligibility';
import { findAppraisalVacancy, setAppraisalSalaryDelta } from './appraisalPlacement';
import { applyAppraisalConsequence, clearCurrentSlot, dismissAppraisalOfficial } from './appraisalConsequence';
import { findDemotionVacancy } from './demotionPlacement';
import { displayOfficialLabel, tuituiOfficeLabel } from './officeLabel';
import { actingLabel, openCareer } from './nominationSystem';
import { isGuardBloodExemptFromDismissal } from './royalPeerageSystem';
import { isStationInWar } from './retirementRules';
import { rotationLine } from './rotationSystem';
import { markDaizhi, markDemotedDaizhi, daizhiLineOf, daizhiGradeEligible, enforceDaizhiCap } from './daizhiSystem';
import { adjustRecommendationCredit, findRecommender } from './recommendationCredit';
import { COURTIER_OFFICE_IDS } from './directAppointmentOffices';

/** 考课择阙排除的专门通路前缀（与 appraisalPlacement 保持一致） */
const DIRECT_APPOINT_SKIP = new Set(['chenghuangsi', 'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi', 'zongzheng_qing', 'dianqiansi']);

/** 规划态：深拷贝，所有推演在副本上完成，不污染真实 state */
function cloneForPlan(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

/** 是否县级最低职（知县／县令与县尉／寨主／堡监押，下下／连两考中下皆削职为民） */
function isCountyMagistrateSeat(officeId: string): boolean {
  return /^county:[^:]+(:marshal)?$/.test(officeId);
}

/** 席位当前实占人；县级读平铺字段，其余读 localOffices／centralOffices */
function seatHolder(state: GameState, officeId: string): string | null | undefined {
  if (officeId.startsWith('county:')) {
    const m = /^county:([^:]+?)(:marshal)?$/.exec(officeId);
    if (!m) return undefined;
    const county = state.counties[m[1]];
    if (!county) return undefined;
    return m[2]
      ? (county.marshalOfficialId ?? county.marshalId ?? null)
      : (county.magistrateOfficialId ?? county.magistrateId ?? null);
  }
  if (officeId in CENTRAL_OFFICES) return state.centralOffices[officeId as CentralOfficeId].holderId;
  return state.localOffices[officeId]?.holderId;
}

/** 席位分轨：监察归文官序列（censor 与 civil 同属文官考课折） */
type Track = 'civil' | 'military';
function memorialTrackOf(off: Official | undefined, state: GameState): Track {
  return rotationLine(off?.officeId ?? '', state) === 'military' ? 'military' : 'civil';
}
function seatTrackOf(officeId: string, state: GameState): Track {
  return rotationLine(officeId, state) === 'military' ? 'military' : 'civil';
}

/** 同阶同轨键：品级相同且分轨相同；文武监察分轨，不得互调 */
function tierKey(officeId: string, state: GameState): string | null {
  const line = rotationLine(officeId, state);
  if (!line) return null;
  return `${gradeOfOffice(officeId, state)}|${line}`;
}

/** 枚举全部在册席位 ID，用于最重阙同阶比对 */
function enumerateSeats(state: GameState): string[] {
  const out = new Set<string>(Object.keys(CENTRAL_OFFICES));
  Object.keys(state.localOffices ?? {}).forEach((id) => out.add(id));
  Object.keys(state.daos ?? {}).forEach((daoId) => {
    (['civil', 'defense', 'expedition', 'transport', 'censor'] as const).forEach((role) => {
      const oid = `dao:${daoId}:${role}`;
      if (oid in (state.localOffices ?? {})) out.add(oid);
    });
  });
  Object.keys(state.prefectures ?? {}).forEach((pfId) => {
    (['gov', 'mil', 'censor'] as const).forEach((role) => {
      const oid = `pf:${pfId}:${role}`;
      if (oid in (state.localOffices ?? {})) out.add(oid);
    });
  });
  Object.keys(state.counties ?? {}).forEach((cid) => {
    out.add(`county:${cid}`);
    out.add(`county:${cid}:marshal`);
  });
  return Array.from(out);
}

/** 某阶同轨的最重阙（权重并列最高者）集合 */
function heaviestSeatsOfTier(seatIds: string[], key: string, state: GameState): Set<string> {
  const same = seatIds.filter((oid) => tierKey(oid, state) === key);
  if (!same.length) return new Set();
  const maxW = Math.max(...same.map((oid) => postWeight(oid, state)));
  return new Set(same.filter((oid) => postWeight(oid, state) === maxW));
}

export interface AutoDismissal {
  officialId: string;
  name: string;
  officeLabel: string;
  grade: AppraisalGrade;
  consecutiveLowMiddle?: boolean;
}

export interface AppraisalCyclePlan {
  /** 文官考课折处置快照（含中央文官、监察官、同知枢密院事） */
  civilDecisions: AppraisalDecision[];
  /** 武官考课折处置快照 */
  militaryDecisions: AppraisalDecision[];
  /** 近臣专门折处置快照 */
  courtierDecisions: AppraisalDecision[];
  /** 连续两考上上强制拔擢（随第一批本轨考课折落位） */
  forcedPromotions: ForcedPromotion[];
  /** 同分争阙钦定（随第一批独立钦定折落位） */
  contestedSlots: ContestedSlot[];
  /** 地方正六品县级下下／连续两考中下自动削职为民（不经朱批，生成即落位） */
  autoDismissals: AutoDismissal[];
  /** 阶段0腾空清单（按轨随考课折下发，裁决态优先清槽入池） */
  vacatedByTrack: Record<Track, VacatedSlot[]>;
  /** 考课折规划态（席位视图已按快照推进） */
  postPlanState: GameState;
  /** 考课折已作升迁／迁重／留任／贬黜／削职处置的官员，不入轮转链式池 */
  appraisalHandledIds: Set<string>;
}

/** 落位到县级席位时回写 county 平铺字段（与 vacateCountySeat 成对） */
function fillCountySeat(state: GameState, off: Official, officeId: string): void {
  if (!officeId.startsWith('county:') || !state.counties) return;
  const m = /^county:([^:]+?)(:marshal)?$/.exec(officeId);
  if (!m) return;
  const c = state.counties[m[1]];
  if (!c) return;
  const isMarshal = Boolean(m[2]);
  off.countyRole = isMarshal ? 'marshal' : 'magistrate';
  off.hometownDaoId = c.daoId;
  if (isMarshal) {
    c.marshalId = off.id;
    c.marshalOfficialId = off.id;
    c.marshalName = off.name;
    c.marshalFaction = off.faction;
    c.marshalMilitary = off.military;
    c.marshalCorruption = off.corruption;
    c.marshalTenure = 0;
    c.marshalPersonality = off.personality;
  } else {
    c.magistrateId = off.id;
    c.magistrateOfficialId = off.id;
    c.magistrateName = off.name;
    c.magistrateFaction = off.faction;
    c.magistrateAdmin = off.admin;
    c.magistrateCorruption = off.corruption;
    c.magistrateTenure = 0;
    c.magistratePersonality = off.personality;
    c.vacantSeasons = 0;
    c.underInvestigation = false;
  }
}

/** 调任新职时清零本任任期季数／连续上上次数；本任考课次数按官职计，同官职换任地续算不清零 */
function resetTenureOnTransfer(
  off: Official,
  beforeOfficeId: string | null | undefined,
  targetOfficeId: string,
  state: GameState,
): void {
  if (beforeOfficeId && beforeOfficeId !== targetOfficeId) {
    off.tenureSeasons = 0;
    off.consecutiveTopAppraisals = 0;
    if (!isSameOfficeKindForTenure(beforeOfficeId, targetOfficeId, state)) {
      off.tenureAppraisalCount = 0;
    }
  }
}

/** 本轮判断某官员是否属「视同下等贬官」（下下，或连续两考中下） */
function isCensureGrade(grade: AppraisalGrade, off: Official): boolean {
  return grade === '下下' || (grade === '中下' && (off.consecutiveLowMiddleAppraisals ?? 0) >= 2);
}

/** 把一条决策按快照精确落位到 state；规划态与裁决态共用，杜绝两套口径漂移 */
function placeDecision(state: GameState, d: AppraisalDecision): void {
  const off = state.officials[d.officialId];
  if (!off || off.status === 'dead' || off.status === 'dismissed') return;

  if (d.action === 'dismiss') {
    dismissAppraisalOfficial(state, off.id);
    return;
  }
  if (d.action === 'demote') {
    if (COURTIER_OFFICE_IDS.has(off.officeId ?? '')) {
      applyAppraisalConsequence(state, off.id, '下下');
      setAppraisalSalaryDelta(off, d.salaryDelta);
      return;
    }
    // 阶段0已清槽的待贬官，原职品级与席位由决策快照冻结携带
    const originGrade = d.originGrade ?? (off.officeId ? gradeOfOffice(off.officeId, state) : 6);
    const oid = d.fromOfficeId ?? off.officeId ?? undefined;
    // 按快照目标阙精确落位，不重择阙
    const demoteTarget = d.targetOfficeId && seatHolder(state, d.targetOfficeId) == null
      ? d.targetOfficeId : null;
    clearCurrentSlot(state, off);
    off.demotedFromGrade = originGrade;
    off.dismissedCooldown = 4;
    setAppraisalSalaryDelta(off, d.salaryDelta);
    off.appraisalPending = undefined;
    off.loyalty = Math.max(0, off.loyalty - 6);
    off.prestige = Math.max(0, off.prestige - 4);
    if (demoteTarget) {
      const label = tuituiOfficeLabel(state, demoteTarget);
      off.officeId = demoteTarget;
      off.officeLabel = label;
      off.status = 'active';
      if (demoteTarget in CENTRAL_OFFICES) state.centralOffices[demoteTarget as CentralOfficeId].holderId = off.id;
      else if (state.localOffices[demoteTarget]) state.localOffices[demoteTarget].holderId = off.id;
      openCareer(off, demoteTarget, label, state.turn);
      state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== demoteTarget);
    } else if (daizhiGradeEligible(originGrade) && off.faction !== 'eunuch' && oid) {
      markDemotedDaizhi(off, oid, originGrade, state.turn);
      enforceDaizhiCap(state, daizhiLineOf(off));
    } else {
      off.status = 'demoted';
      off.officeLabel = '考课下下·贬谪待复';
    }
    return;
  }
  if (d.action === 'exempt') {
    if (COURTIER_OFFICE_IDS.has(off.officeId ?? '')) applyAppraisalConsequence(state, off.id, '下下');
    setAppraisalSalaryDelta(off, d.salaryDelta);
    return;
  }
  if (d.action === 'admonish') {
    applyAppraisalConsequence(state, off.id, '中下');
    return;
  }
  if (d.action === 'daizhi_wait') {
    // 强制腾阙者原岗已被本轮其他人事占用、又无同阶实阙可平调：转待制录候缺，防一岗两占
    const originGrade = d.originGrade ?? (d.fromOfficeId ? gradeOfOffice(d.fromOfficeId, state) : 6);
    clearCurrentSlot(state, off);
    if (daizhiGradeEligible(originGrade) && off.faction !== 'eunuch' && d.fromOfficeId) {
      markDaizhi(off, d.fromOfficeId, state.turn);
      enforceDaizhiCap(state, daizhiLineOf(off));
    } else {
      // 品级未及待制门槛或宦官：转普通候补待缺，仍不占岗、不丢弃
      off.status = 'reserve';
      off.officeId = null;
      off.displacedFromOfficeId = d.fromOfficeId;
      off.displacedTurn = state.turn;
      off.officeLabel = '待缺候补';
    }
    setAppraisalSalaryDelta(off, d.salaryDelta);
    return;
  }
  // 「中」特例权署迁重独立通道：目标须已空置（现任中下已依强制腾阙清退安置），
  // 撞占席即整条不作，不加俸、不记名待擢；成功亦加「权」字、不加俸。
  if (d.action === 'provisional_heavier') {
    const target = d.targetOfficeId;
    if (!target) return;
    const holder = seatHolder(state, target);
    if (holder && holder !== off.id) return;
    const label = actingLabel(tuituiOfficeLabel(state, target));
    const beforeOfficeId = off.officeId;
    clearCurrentSlot(state, off);
    resetTenureOnTransfer(off, beforeOfficeId, target, state);
    off.officeId = target;
    off.status = 'active';
    off.appraisalPending = undefined;
    off.officeLabel = label;
    fillCountySeat(state, off, target);
    if (target in CENTRAL_OFFICES) {
      state.centralOffices[target as CentralOfficeId].holderId = off.id;
      state.centralOffices[target as CentralOfficeId].acting = true;
    } else if (state.localOffices[target]) {
      state.localOffices[target].holderId = off.id;
      state.localOffices[target].acting = true;
    }
    openCareer(off, target, label, state.turn, true);
    state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
    if (!(state.appointedOfficesThisTurn ?? []).includes(target)) {
      state.appointedOfficesThisTurn = [...(state.appointedOfficesThisTurn ?? []), target];
    }
    setAppraisalSalaryDelta(off, 0);
    return;
  }
  if (d.action === 'promote' || d.action === 'lateral_heavier') {
    const target = d.targetOfficeId;
    const holder = target ? seatHolder(state, target) : undefined;
    // 目标阙已被他途占据时不顶替外人，记名待擢、保留加俸（按考等分档）
    if (!target || (holder && holder !== off.id)) {
      off.appraisalPending = d.grade === '上上' ? '上上' : '上中';
      setAppraisalSalaryDelta(off, d.grade === '上上' ? 1 : 0.5);
      return;
    }
    const baseLabel = tuituiOfficeLabel(state, target);
    const label = d.provisional ? actingLabel(baseLabel) : baseLabel;
    const beforeOfficeId = off.officeId;
    clearCurrentSlot(state, off);
    resetTenureOnTransfer(off, beforeOfficeId, target, state);
    off.officeId = target;
    off.status = 'active';
    off.appraisalPending = undefined;
    off.officeLabel = label;
    fillCountySeat(state, off, target);
    off.prestige = Math.min(100, off.prestige + 8);
    off.loyalty = Math.min(100, off.loyalty + 5);
    if (target in CENTRAL_OFFICES) {
      state.centralOffices[target as CentralOfficeId].holderId = off.id;
      state.centralOffices[target as CentralOfficeId].acting = d.provisional || undefined;
    } else if (state.localOffices[target]) {
      state.localOffices[target].holderId = off.id;
      state.localOffices[target].acting = d.provisional || undefined;
    }
    openCareer(off, target, label, state.turn, d.provisional);
    adjustRecommendationCredit(state, findRecommender(state, off)?.id, 1, '所荐考课优等获擢');
    state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
    if (!(state.appointedOfficesThisTurn ?? []).includes(target)) {
      state.appointedOfficesThisTurn = [...(state.appointedOfficesThisTurn ?? []), target];
    }
    setAppraisalSalaryDelta(off, d.salaryDelta);
    return;
  }
  // stay_bonus / stay / rotate_bonus：只写本届俸禄增减档，调动由轮转折负责
  setAppraisalSalaryDelta(off, d.salaryDelta);
  if (d.action === 'stay_bonus') off.appraisalPending = d.grade === '上上' ? '上上' : '上中';
}

/**
 * 生成阶段一次算好整盘：阶段0腾阙归集 → 阶段1目标品级降序升官 → 连上强制拔擢
 * → 阶段2同秩迁重 → 阶段3贬黜安置 → 阶段4收尾。全程在规划态副本推演，零主 RNG 消费。
 */
export function planAppraisalCycle(state: GameState, result: AnnualAppraisal): AppraisalCyclePlan {
  const plan = cloneForPlan(state);
  const seatIds = enumerateSeats(plan);
  const gradeById = new Map(result.allGrades.map((g) => [g.officialId, g.grade]));
  const autoDismissals: AutoDismissal[] = [];
  const civilDecisions: AppraisalDecision[] = [];
  const militaryDecisions: AppraisalDecision[] = [];
  const courtierDecisions: AppraisalDecision[] = [];
  const forcedPromotions: ForcedPromotion[] = [];
  const contestedSlots: ContestedSlot[] = [];
  const vacatedByTrack: Record<Track, VacatedSlot[]> = { civil: [], military: [] };
  const reserved = new Set<string>();
  const placedIds = new Set<string>();

  // 参与本届考课的官员（按分数降序、等第优先级、id 稳定排序；「中」不入 rated，另由 gradeById 取）
  const entryScore = new Map(result.entries.map((e) => [e.officialId, Math.round(e.score)]));
  const rated = Array.from(gradeById.entries())
    .map(([id, grade]) => {
      const off = plan.officials[id];
      return off && off.status === 'active' && off.officeId ? { off, grade } : null;
    })
    .filter((x): x is { off: Official; grade: AppraisalGrade } => Boolean(x) && x!.grade !== '中')
    .sort((a, b) => (entryScore.get(b.off.id) ?? 0) - (entryScore.get(a.off.id) ?? 0)
      || appraisalRank({ lastAppraisal: b.grade }) - appraisalRank({ lastAppraisal: a.grade })
      || a.off.id.localeCompare(b.off.id));

  const pushDecision = (d: AppraisalDecision, trackHint?: Track) => {
    const off = plan.officials[d.officialId];
    const track = trackHint ?? memorialTrackOf(off, plan);
    if (track === 'military') militaryDecisions.push(d);
    else civilDecisions.push(d);
  };

  // 上等优叙加俸按考等分档：上上 +两成、上中 +一成，体现不同考等待遇
  const highDelta = (grade: AppraisalGrade): 0.5 | 1 => grade === '上上' ? 1 : 0.5;
  const highBonusText = (grade: AppraisalGrade): string => grade === '上上' ? '两成' : '一成';
  const salaryDeltaOf = (grade: AppraisalGrade, off: Official): -1 | 0 | 0.5 | 1 => {
    const censure = isCensureGrade(grade, off);
    if (grade === '上上' || grade === '上中') return highDelta(grade);
    if (grade === '中下' && !censure) return -1;
    return 0;
  };

  // ======================== 阶段 0a：快照标记分类（只读原始状态） ========================
  // 战事锁定：本轮全部人事流程跳过、俸禄维持原样
  const warLockedIds = new Set<string>();
  for (const off of Object.values(plan.officials)) {
    if (off.status === 'active' && off.officeId && isStationInWar(plan, off)) warLockedIds.add(off.id);
  }

  const heaviestByTier = new Map<string, Set<string>>();
  for (const oid of seatIds) {
    const key = tierKey(oid, plan);
    if (key && !heaviestByTier.has(key)) heaviestByTier.set(key, heaviestSeatsOfTier(seatIds, key, plan));
  }
  const hasTopInTier = new Map<string, boolean>();
  for (const { off, grade } of rated) {
    if (grade !== '上上' || !off.officeId) continue;
    const key = tierKey(off.officeId, plan);
    if (key) hasTopInTier.set(key, true);
  }

  // 待贬名单（县级下下走自动削职、近臣下下走专门折、宗室血亲祖制豁免、战事锁定全跳过）
  interface PendingDemote {
    off: Official; grade: AppraisalGrade; originGrade: number; fromOfficeId: string;
    salaryDelta: -1 | 0 | 0.5 | 1; lowMiddle: boolean; track: Track;
  }
  const pendingDemote: PendingDemote[] = [];
  const censuredIds = new Set<string>();
  const guardExemptDecisions: Array<{ d: AppraisalDecision; track: Track }> = [];
  const courtierCensureDecisions: AppraisalDecision[] = [];
  for (const { off, grade } of rated) {
    if (!isCensureGrade(grade, off)) continue;
    const oid = off.officeId;
    if (!oid) continue;
    if (warLockedIds.has(off.id)) continue;
    if (isCountyMagistrateSeat(oid) && !isGuardBloodExemptFromDismissal(plan, off)) continue;
    const label = displayOfficialLabel(plan, off) || '某职';
    const delta = salaryDeltaOf(grade, off);
    const lowMiddle = grade === '中下';
    const track = memorialTrackOf(off, plan);
    if (isGuardBloodExemptFromDismissal(plan, off)) {
      guardExemptDecisions.push({
        track,
        d: {
          officialId: off.id, name: off.name, officeLabel: label, grade,
          score: entryScore.get(off.id) ?? 0, salaryDelta: delta,
          action: 'exempt', guardExempt: true,
          consecutiveLowMiddle: lowMiddle ? true : undefined,
          note: `${lowMiddle ? '连续两考中下，依例视同下等' : '考课下下'}：${off.name}以宗室血亲世掌禁军，按祖制免贬议、留任申饬。`,
        },
      });
      censuredIds.add(off.id);
      continue;
    }
    if (COURTIER_OFFICE_IDS.has(oid)) {
      const outcome = applyAppraisalConsequence(plan, off.id, '下下');
      courtierCensureDecisions.push({
        officialId: off.id, name: off.name, officeLabel: label, grade,
        score: entryScore.get(off.id) ?? 0, salaryDelta: delta,
        action: outcome.kind === 'dismissed' ? 'dismiss' : 'demote',
        consecutiveLowMiddle: lowMiddle ? true : undefined,
        note: `${lowMiddle ? '连续两考中下，依例视同下等' : '考课下下'}：${outcome.note}`,
      });
      censuredIds.add(off.id);
      continue;
    }
    pendingDemote.push({
      off, grade, originGrade: gradeOfOffice(oid, plan), fromOfficeId: oid,
      salaryDelta: delta, lowMiddle, track,
    });
    censuredIds.add(off.id);
  }

  // 强制腾阙名单（中／中下／同阶有上上时的上中，居同阶最重阙；非待贬、非战事锁定）
  // 本任不足一年者虽不入本届考课，其轮转安排视同「中」，居同阶最重阙时同样须腾阙给上上／上中
  const mustVacateIds = new Set<string>();
  for (const off of Object.values(plan.officials)) {
    if (off.status !== 'active' || !off.officeId || censuredIds.has(off.id) || warLockedIds.has(off.id)) continue;
    const grade = gradeById.get(off.id) ?? (isAppraisalTenureEligible(off) ? undefined : '中');
    if (!grade) continue;
    const key = tierKey(off.officeId, plan);
    if (!key || !heaviestByTier.get(key)?.has(off.officeId)) continue;
    if (grade === '中' || grade === '中下' || (grade === '上中' && hasTopInTier.get(key))) mustVacateIds.add(off.id);
  }

  // ======================== 阶段 0b：腾阙归集（清槽入池，只归集阙、不分配职务） ========================
  const vacate = (off: Official, reason: VacatedSlot['reason'], track: Track) => {
    const oid = off.officeId!;
    const originGrade = gradeOfOffice(oid, plan);
    clearCurrentSlot(plan, off);
    vacatedByTrack[track].push({ officialId: off.id, officeId: oid, originGrade, reason });
  };
  // 县级下下／连续两考中下自动削职为民（不经朱批，生成即落位，不入腾空清单）
  for (const { off, grade } of rated) {
    if (!isCensureGrade(grade, off)) continue;
    if (!isCountyMagistrateSeat(off.officeId ?? '')) continue;
    if (warLockedIds.has(off.id) || isGuardBloodExemptFromDismissal(plan, off)) continue;
    const label = displayOfficialLabel(plan, off) || '某职';
    dismissAppraisalOfficial(plan, off.id);
    autoDismissals.push({
      officialId: off.id, name: off.name, officeLabel: label, grade,
      ...(grade === '中下' ? { consecutiveLowMiddle: true } : {}),
    });
  }
  // 待贬原职提前入池，本人暂不降补
  for (const p of pendingDemote) vacate(p.off, 'demote', p.track);
  // 中／中下居最重阙强制腾阙入池
  interface ForcedVacate {
    off: Official; grade: AppraisalGrade; originGrade: number; fromOfficeId: string;
    salaryDelta: -1 | 0 | 0.5 | 1; track: Track;
  }
  const forcedVacateList: ForcedVacate[] = [];
  for (const id of mustVacateIds) {
    const off = plan.officials[id];
    if (!off || !off.officeId) continue;
    const grade = gradeById.get(id) ?? '中';
    const originGrade = gradeOfOffice(off.officeId, plan);
    const fromOfficeId = off.officeId;
    const track = memorialTrackOf(off, plan);
    vacate(off, 'forced_vacate', track);
    forcedVacateList.push({ off, grade, originGrade, fromOfficeId, salaryDelta: salaryDeltaOf(grade, off), track });
  }
  // 战事锁定者：全跳过、俸禄不变
  for (const id of warLockedIds) {
    const off = plan.officials[id];
    if (!off || off.status !== 'active') continue;
    const grade = gradeById.get(id) ?? '中';
    const d: AppraisalDecision = {
      officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(plan, off) || '某职',
      grade, score: entryScore.get(off.id) ?? 0, salaryDelta: 0, action: 'stay', warExempt: true,
      note: `${off.name}现任战地，本轮人事流程全跳过，俸禄维持原样。`,
    };
    pushDecision(d, memorialTrackOf(off, plan));
    placeDecision(plan, d);
  }
  for (const { d, track } of guardExemptDecisions) { pushDecision(d, track); placeDecision(plan, d); }
  // 近臣下下分档处置已在阶段0a对 plan 执行 applyAppraisalConsequence 得 outcome，此处仅入折，裁决态再 placeDecision
  for (const d of courtierCensureDecisions) courtierDecisions.push(d);

  // ======================== 阶段 1：常规升官分配（目标品级降序 → 分数降序 → 稳定序号） ========================
  const targetGradeOf = (off: Official): number | null => nextCareerStepGrade(off.officeId, plan);
  const promoteCandidates = rated.filter(({ off, grade }) =>
    grade === '上上' && !censuredIds.has(off.id) && !warLockedIds.has(off.id)
    && !COURTIER_OFFICE_IDS.has(off.officeId ?? '') && !isStationInWar(plan, off));
  promoteCandidates.sort((a, b) => {
    const ga = targetGradeOf(a.off), gb = targetGradeOf(b.off);
    const ta = ga === null ? 99 : ga, tb = gb === null ? 99 : gb;
    return ta - tb
      || (entryScore.get(b.off.id) ?? 0) - (entryScore.get(a.off.id) ?? 0)
      || appraisalRank({ lastAppraisal: b.grade }) - appraisalRank({ lastAppraisal: a.grade })
      || a.off.id.localeCompare(b.off.id);
  });
  for (const { off, grade } of promoteCandidates) {
    const pick = findAppraisalVacancy(plan, grade, off, reserved, undefined, 'promotion');
    if (!pick) continue;
    const label = tuituiOfficeLabel(plan, pick.officeId);
    const d: AppraisalDecision = {
      officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(plan, off) || '某职',
      grade, score: entryScore.get(off.id) ?? 0, salaryDelta: highDelta(grade), action: 'promote',
      targetOfficeId: pick.officeId, targetOfficeLabel: label, provisional: pick.acting,
      note: `${off.name}考列${grade}，擢补${label}空阙，俸禄加${highBonusText(grade)}。`,
    };
    pushDecision(d);
    reserved.add(pick.officeId);
    placedIds.add(off.id);
    placeDecision(plan, d);
  }

  // ======================== 阶段 1a：同分争阙预检测（针对迁重候选，冻结待钦定阙） ========================
  // 同分争阙预检测：对迁重候选求首选重阙（与 findAppraisalVacancy 同一口径），
  // 若同一阙被多名同考等、同分数者列为首选，则冻结该阙待君主钦定。
  const firstChoice = new Map<string, { officeId: string; grade: AppraisalGrade; score: number; name: string }>();
  for (const { off, grade } of rated) {
    if (grade !== '上上' && grade !== '上中') continue;
    if (isStationInWar(plan, off) || warLockedIds.has(off.id) || placedIds.has(off.id)) continue;
    const pick = findAppraisalVacancy(plan, grade, off, reserved, undefined, 'lateral_heavier');
    if (pick && pick.kind === 'lateral_heavier') {
      firstChoice.set(off.id, { officeId: pick.officeId, grade, score: entryScore.get(off.id) ?? 0, name: off.name });
    }
  }
  const byOffice = new Map<string, Array<{ officialId: string; name: string; grade: AppraisalGrade; score: number }>>();
  for (const [officialId, info] of firstChoice) {
    const bucket = byOffice.get(info.officeId) ?? [];
    bucket.push({ officialId, name: info.name, grade: info.grade, score: info.score });
    byOffice.set(info.officeId, bucket);
  }
  const contestedOfficeIds = new Set<string>();
  const contestedCandidateIds = new Set<string>();
  for (const [officeId, bucket] of byOffice) {
    for (const grade of ['上上', '上中'] as const) {
      const same = bucket.filter((b) => b.grade === grade);
      if (same.length < 2) continue;
      const top = Math.max(...same.map((b) => b.score));
      const tied = same.filter((b) => b.score === top);
      if (tied.length >= 2) {
        contestedOfficeIds.add(officeId);
        tied.forEach((b) => contestedCandidateIds.add(b.officialId));
        contestedSlots.push({
          officeId, officeLabel: tuituiOfficeLabel(plan, officeId), grade,
          candidates: tied.map((b) => ({ officialId: b.officialId, name: b.name, score: b.score })),
        });
      }
    }
  }
  contestedOfficeIds.forEach((oid) => reserved.add(oid));

  // ======================== 阶段 1b：连续两考上上强制拔擢（常规升官之后、迁重之前） ========================
  for (const off of Object.values(plan.officials)) {
    if (off.status !== 'active' || !off.officeId) continue;
    if (placedIds.has(off.id) || warLockedIds.has(off.id) || censuredIds.has(off.id)) continue;
    if ((off.consecutiveTopAppraisals ?? 0) < 2) continue;
    if (gradeById.get(off.id) !== '上上') continue;
    const fromOfficeId = off.officeId;
    const fromLabel = displayOfficialLabel(plan, off) || '某职';
    const pick = findAppraisalVacancy(plan, '上上', off, reserved, undefined, 'promotion');
    let targetId = pick?.officeId;
    let replaced: ForcedPromotion['replacedOfficialId'];
    let replacedName: ForcedPromotion['replacedName'];
    let replacedLabel: ForcedPromotion['replacedOfficeLabel'];
    if (!targetId) {
      // 阙位不足：在下一迁之职中寻本届考课最劣者（非上上）替换
      const nextTargets = seatIds.filter((oid) => {
        const move = classifyMove(off, oid, plan);
        if (move !== 'promotion') return false;
        if (reserved.has(oid) || contestedOfficeIds.has(oid)) return false;
        if (!(oid in CENTRAL_OFFICES) && !plan.localOffices?.[oid]) return false;
        if (DIRECT_APPOINT_SKIP.has(oid) || /^county:|^ct:|^sangong:|^palace:|^eunuch:/.test(oid)) return false;
        return !vacancyEligibility(plan, off, oid, { move });
      });
      let worst: { oid: string; off: Official } | null = null;
      let worstRank = Infinity;
      for (const oid of nextTargets) {
        const holderId = seatHolder(plan, oid);
        const holder = holderId ? plan.officials[holderId] : undefined;
        if (!holder || holder.status !== 'active') continue;
        if (placedIds.has(holder.id) || contestedCandidateIds.has(holder.id) || warLockedIds.has(holder.id)) continue;
        const g = gradeById.get(holder.id) ?? '中';
        const r = appraisalRank({ lastAppraisal: g });
        if (r < worstRank) { worstRank = r; worst = { oid, off: holder }; }
      }
      if (worst && worstRank < appraisalRank({ lastAppraisal: '上上' })) {
        targetId = worst.oid;
        replaced = worst.off.id;
        replacedName = worst.off.name;
        replacedLabel = displayOfficialLabel(plan, worst.off) || '某职';
        const wOriginGrade = gradeOfOffice(worst.oid, plan);
        const wDemote = findDemotionVacancy(plan, worst.off, wOriginGrade, 1, worst.oid);
        clearCurrentSlot(plan, worst.off);
        worst.off.demotedFromGrade = wOriginGrade;
        worst.off.dismissedCooldown = 4;
        if (wDemote) {
          const wLabel = tuituiOfficeLabel(plan, wDemote);
          worst.off.officeId = wDemote;
          worst.off.officeLabel = wLabel;
          worst.off.status = 'active';
          if (wDemote in CENTRAL_OFFICES) plan.centralOffices[wDemote as CentralOfficeId].holderId = worst.off.id;
          else if (plan.localOffices[wDemote]) plan.localOffices[wDemote].holderId = worst.off.id;
          openCareer(worst.off, wDemote, wLabel, plan.turn);
          plan.pendingVacancies = (plan.pendingVacancies ?? []).filter((v) => v.officeId !== wDemote);
        } else if (daizhiGradeEligible(wOriginGrade) && worst.off.faction !== 'eunuch') {
          markDemotedDaizhi(worst.off, worst.oid, wOriginGrade, plan.turn);
          enforceDaizhiCap(plan, daizhiLineOf(worst.off));
        } else {
          worst.off.status = 'demoted';
          worst.off.officeLabel = '优等拔擢让位·贬谪待复';
        }
      }
    }
    if (!targetId) continue;
    const toLabel = tuituiOfficeLabel(plan, targetId);
    forcedPromotions.push({
      officialId: off.id, name: off.name,
      fromOfficeId, fromOfficeLabel: fromLabel,
      toOfficeId: targetId, toOfficeLabel: toLabel,
      ...(replaced ? { replacedOfficialId: replaced, replacedName, replacedOfficeLabel: replacedLabel } : {}),
    });
    reserved.add(targetId);
    placedIds.add(off.id);
    clearCurrentSlot(plan, off);
    resetTenureOnTransfer(off, fromOfficeId, targetId, plan);
    off.officeId = targetId;
    off.status = 'active';
    off.officeLabel = toLabel;
    off.consecutiveTopAppraisals = 0;
    off.appraisalPending = undefined;
    fillCountySeat(plan, off, targetId);
    if (targetId in CENTRAL_OFFICES) plan.centralOffices[targetId as CentralOfficeId].holderId = off.id;
    else if (plan.localOffices[targetId]) plan.localOffices[targetId].holderId = off.id;
    openCareer(off, targetId, toLabel, plan.turn);
    plan.pendingVacancies = (plan.pendingVacancies ?? []).filter((v) => v.officeId !== targetId);
  }

  // ======================== 阶段 2：同秩迁重分配 ========================

  // 强制腾阙者已单独归集安置，提前并入已决名单，避免阶段2重复处置或「中下申斥」双决策
  const decidedIds = new Set<string>([
    ...censuredIds, ...warLockedIds, ...placedIds,
    ...forcedVacateList.map((fv) => fv.off.id),
  ]);
  const planPlacement = (off: Official, grade: AppraisalGrade): AppraisalDecision => {
    const oid = off.officeId!;
    const label = displayOfficialLabel(plan, off) || '某职';
    const score = entryScore.get(off.id) ?? 0;
    const key = tierKey(oid, plan);
    const isHeavy = key ? heaviestByTier.get(key)?.has(oid) ?? false : false;
    const pick = findAppraisalVacancy(plan, grade, off, reserved, undefined, 'lateral_heavier');
    if (pick) {
      const targetLabel = tuituiOfficeLabel(plan, pick.officeId);
      return {
        officialId: off.id, name: off.name, officeLabel: label, grade, score,
        salaryDelta: highDelta(grade), action: 'lateral_heavier',
        targetOfficeId: pick.officeId, targetOfficeLabel: targetLabel,
        provisional: pick.acting,
        note: `${off.name}考列${grade}，同秩迁重${targetLabel}，俸禄加${highBonusText(grade)}。`,
      };
    }
    // 中央官无地方辖区、不进地方链式轮转，无合例可迁阙时留任加俸
    const isCentral = oid in CENTRAL_OFFICES;
    if (isHeavy || isCentral) {
      return {
        officialId: off.id, name: off.name, officeLabel: label, grade, score,
        salaryDelta: highDelta(grade), action: 'stay_bonus',
        note: `${off.name}考列${grade}，已居本阶${isCentral ? '中央' : '最重'}阙、无合例可迁，留任、俸禄加${highBonusText(grade)}。`,
      };
    }
    return {
      officialId: off.id, name: off.name, officeLabel: label, grade, score,
      salaryDelta: highDelta(grade), action: 'rotate_bonus',
      note: `${off.name}考列${grade}，无高阶空缺及可迁重阙，随本轨链式更调、俸禄加${highBonusText(grade)}。`,
    };
  };

  // 迁重候选排序：同秩权重优先级 → 分数降序 → 稳定序号
  const lateralCandidates = rated.filter(({ off, grade }) =>
    (grade === '上上' || grade === '上中') && !decidedIds.has(off.id)
    && !COURTIER_OFFICE_IDS.has(off.officeId ?? ''));
  lateralCandidates.sort((a, b) =>
    postWeight(b.off.officeId!, plan) - postWeight(a.off.officeId!, plan)
    || (entryScore.get(b.off.id) ?? 0) - (entryScore.get(a.off.id) ?? 0)
    || a.off.id.localeCompare(b.off.id));
  for (const { off, grade } of lateralCandidates) {
    const decision: AppraisalDecision = contestedCandidateIds.has(off.id)
      ? {
        officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(plan, off) || '某职',
        grade, score: entryScore.get(off.id) ?? 0, salaryDelta: highDelta(grade), action: 'rotate_bonus',
        note: `${off.name}考列${grade}，与同僚同分争阙，待圣裁钦定；本届随本轨更调、俸禄加${highBonusText(grade)}。`,
      }
      : planPlacement(off, grade);
    pushDecision(decision);
    if ((decision.action === 'lateral_heavier' || decision.action === 'provisional_heavier') && decision.targetOfficeId) {
      reserved.add(decision.targetOfficeId);
      placedIds.add(off.id);
    }
    placeDecision(plan, decision);
    decidedIds.add(off.id);
  }

  // 中下（非待贬、非腾阙）：申斥、减俸、随本轨轮转
  for (const { off, grade } of rated) {
    if (grade !== '中下' || decidedIds.has(off.id)) continue;
    pushDecision({
      officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(plan, off) || '某职',
      grade, score: entryScore.get(off.id) ?? 0, salaryDelta: -1, action: 'admonish',
      note: `${off.name}考列中下，申斥、俸禄减两成。`,
    });
    decidedIds.add(off.id);
  }

  // 「中」特例加权迁重（目标重阙现任中下或下下贬黜空置、同阶无上上／上中）
  const midTierHasHigh = new Set<string>();
  for (const { off, grade } of rated) {
    if ((grade === '上上' || grade === '上中') && off.officeId) {
      const key = tierKey(off.officeId, plan);
      if (key) midTierHasHigh.add(key);
    }
  }
  for (const off of Object.values(plan.officials)) {
    if (off.status !== 'active' || !off.officeId) continue;
    if (warLockedIds.has(off.id) || COURTIER_OFFICE_IDS.has(off.officeId)) continue;
    if (gradeById.get(off.id) !== '中') continue;
    const key = tierKey(off.officeId, plan);
    if (!key || midTierHasHigh.has(key)) continue;
    const myWeight = postWeight(off.officeId, plan);
    const candidates = seatIds.filter((oid) => {
      if (tierKey(oid, plan) !== key) return false;
      if (postWeight(oid, plan) <= myWeight) return false;
      if (reserved.has(oid) || contestedOfficeIds.has(oid)) return false;
      if ((plan.appointedOfficesThisTurn ?? []).includes(oid)) return false;
      if (!(oid in CENTRAL_OFFICES) && !plan.localOffices?.[oid]) return false;
      if (DIRECT_APPOINT_SKIP.has(oid) || COURTIER_OFFICE_IDS.has(oid)) return false;
      // 目标须已空置：现任中下已依强制腾阙清退安置，绝不撞占席、不加俸
      if (seatHolder(plan, oid) != null) return false;
      const move = classifyMove(off, oid, plan);
      if (move !== 'lateral_heavier') return false;
      return !vacancyEligibility(plan, off, oid, { move });
    }).sort((a, b) => postWeight(b, plan) - postWeight(a, plan) || a.localeCompare(b));
    const target = candidates[0];
    if (!target) continue;
    const targetLabel = tuituiOfficeLabel(plan, target);
    const decision: AppraisalDecision = {
      officialId: off.id, name: off.name,
      officeLabel: displayOfficialLabel(plan, off) || '某职',
      grade: '中', score: entryScore.get(off.id) ?? 0,
      salaryDelta: 0, action: 'provisional_heavier',
      targetOfficeId: target, targetOfficeLabel: targetLabel, provisional: true,
      note: `${off.name}考列中，以特例权署迁重${targetLabel}（现任中下或下下贬黜腾阙，加「权」字、不加俸，已依祖制与派系红线核验）。`,
    };
    reserved.add(target);
    placedIds.add(off.id);
    pushDecision(decision);
    placeDecision(plan, decision);
    decidedIds.add(off.id);
  }

  // 强制腾阙者安置（契约3：清槽后进入本轨轮转／剩余阙安置，不丢弃）
  for (const fv of forcedVacateList) {
    const proxy = { ...fv.off, officeId: fv.fromOfficeId } as Official;
    const candidates = seatIds.filter((oid) => {
      if (reserved.has(oid) || contestedOfficeIds.has(oid)) return false;
      if ((plan.appointedOfficesThisTurn ?? []).includes(oid)) return false;
      if (seatTrackOf(oid, plan) !== fv.track) return false;
      if (gradeOfOffice(oid, plan) !== fv.originGrade) return false;
      if (!(oid in CENTRAL_OFFICES) && !plan.localOffices?.[oid]) return false;
      if (DIRECT_APPOINT_SKIP.has(oid) || isCountyMagistrateSeat(oid)) return false;
      // 目标席位须空置，避免撞已占席位导致落位失败、本人无职又被误标待擢
      if (seatHolder(plan, oid) != null) return false;
      const move = classifyMove(proxy, oid, plan);
      if (move !== 'lateral_heavier' && move !== 'lateral_other') return false;
      return !vacancyEligibility(plan, proxy, oid, { move });
    }).sort((a, b) => postWeight(b, plan) - postWeight(a, plan) || a.localeCompare(b));
    const target = candidates[0];
    if (target) {
      const targetLabel = tuituiOfficeLabel(plan, target);
      const d: AppraisalDecision = {
        officialId: fv.off.id, name: fv.off.name,
        officeLabel: displayOfficialLabel(plan, fv.off) || '某职',
        grade: fv.grade, score: entryScore.get(fv.off.id) ?? 0,
        salaryDelta: fv.salaryDelta, action: 'lateral_heavier',
        targetOfficeId: target, targetOfficeLabel: targetLabel,
        note: `${fv.off.name}考列${fv.grade}，腾出本阶最重阙，平调补${targetLabel}。`,
      };
      reserved.add(target);
      placedIds.add(fv.off.id);
      pushDecision(d, fv.track);
      placeDecision(plan, d);
    } else {
      // 无同阶实阙可腾：先查原岗是否已被本轮其他人事占用，防止一岗两占
      const occupant = seatHolder(plan, fv.fromOfficeId);
      if (!occupant || occupant === fv.off.id) {
        // 原岗空闲：撤销本次腾空、回任原职，保证不丢弃
        vacatedByTrack[fv.track] = vacatedByTrack[fv.track].filter((v) => v.officialId !== fv.off.id);
        plan.pendingVacancies = (plan.pendingVacancies ?? []).filter((v) => v.officeId !== fv.fromOfficeId);
        if (fv.fromOfficeId in CENTRAL_OFFICES) plan.centralOffices[fv.fromOfficeId as CentralOfficeId].holderId = fv.off.id;
        else if (plan.localOffices[fv.fromOfficeId]) plan.localOffices[fv.fromOfficeId].holderId = fv.off.id;
        fv.off.officeId = fv.fromOfficeId;
        fv.off.officeLabel = tuituiOfficeLabel(plan, fv.fromOfficeId);
        const d: AppraisalDecision = {
          officialId: fv.off.id, name: fv.off.name, officeLabel: fv.off.officeLabel,
          grade: fv.grade, score: entryScore.get(fv.off.id) ?? 0,
          salaryDelta: fv.salaryDelta, action: 'stay',
          note: `${fv.off.name}考列${fv.grade}，本轮无同阶实阙可腾，仍留任原职。`,
        };
        pushDecision(d, fv.track);
        placeDecision(plan, d);
      } else {
        // 原岗已被本轮其他人事占用：转待制录候缺，不回任、不覆盖他人
        const d: AppraisalDecision = {
          officialId: fv.off.id, name: fv.off.name,
          officeLabel: displayOfficialLabel(plan, fv.off) || '某职',
          grade: fv.grade, score: entryScore.get(fv.off.id) ?? 0,
          salaryDelta: fv.salaryDelta, action: 'daizhi_wait',
          originGrade: fv.originGrade, fromOfficeId: fv.fromOfficeId,
          note: `${fv.off.name}考列${fv.grade}，腾出本阶最重阙、原岗已由他人补任，无同阶实阙可平调，转入待制录候缺。`,
        };
        pushDecision(d, fv.track);
        placeDecision(plan, d);
        // 保留本员腾空清单条目：裁决态须先清出原岗，占用者方能落位，随后本员按 daizhi_wait 入待制
      }
    }
    decidedIds.add(fv.off.id);
  }

  // ======================== 阶段 3：贬黜安置（最低优先级，末位捡剩余阙） ========================
  for (const p of pendingDemote) {
    const demoteTarget = findDemotionVacancy(plan, p.off, p.originGrade, 1, p.fromOfficeId);
    const d: AppraisalDecision = {
      officialId: p.off.id, name: p.off.name,
      officeLabel: displayOfficialLabel(plan, p.off) || tuituiOfficeLabel(plan, p.fromOfficeId),
      grade: p.grade, score: entryScore.get(p.off.id) ?? 0,
      salaryDelta: p.salaryDelta, action: 'demote',
      fromOfficeId: p.fromOfficeId, originGrade: p.originGrade,
      targetOfficeId: demoteTarget ?? undefined,
      targetOfficeLabel: demoteTarget ? tuituiOfficeLabel(plan, demoteTarget) : undefined,
      consecutiveLowMiddle: p.lowMiddle ? true : undefined,
      note: `${p.lowMiddle ? '连续两考中下，依例视同下等贬官' : '考课下下'}：${p.off.name}固定贬官一级${demoteTarget ? `、降补${tuituiOfficeLabel(plan, demoteTarget)}` : '，无合例下位阙，入待制录候缺'}；归下一阶人事池，本轮不参与同阶更调。`,
    };
    pushDecision(d, p.track);
    placeDecision(plan, d);
  }

  // 已作个人升降处置者不入轮转链式池（避免与轮转折快照争同一席位）
  const appraisalHandledIds = new Set<string>();
  for (const d of [...civilDecisions, ...militaryDecisions, ...courtierDecisions]) {
    if (d.action === 'promote' || d.action === 'lateral_heavier' || d.action === 'provisional_heavier'
      || d.action === 'stay_bonus' || d.action === 'demote' || d.action === 'dismiss' || d.action === 'exempt') {
      appraisalHandledIds.add(d.officialId);
    }
  }
  for (const a of autoDismissals) appraisalHandledIds.add(a.officialId);
  for (const f of forcedPromotions) {
    appraisalHandledIds.add(f.officialId);
    if (f.replacedOfficialId) appraisalHandledIds.add(f.replacedOfficialId);
  }
  for (const fv of forcedVacateList) appraisalHandledIds.add(fv.off.id);
  for (const id of warLockedIds) appraisalHandledIds.add(id);

  return {
    civilDecisions, militaryDecisions, courtierDecisions,
    forcedPromotions, contestedSlots, autoDismissals,
    vacatedByTrack, postPlanState: plan, appraisalHandledIds,
  };
}

/** 裁决落位：先按本轨腾空清单清槽入池，再按折上冻结的考课快照逐人落位 */
export function applyAppraisalDecisions(
  state: GameState,
  decisions: AppraisalDecision[],
  vacatedSlots?: ReadonlyArray<VacatedSlot>,
): string[] {
  const notes: string[] = [];
  // 阶段0腾空清单前置清槽（并入本轨阙池），保证后续升官／迁重决策目标阙已空
  for (const v of vacatedSlots ?? []) {
    const off = state.officials[v.officialId];
    if (off && off.officeId === v.officeId) clearCurrentSlot(state, off);
  }
  for (const d of decisions) {
    const before = state.officials[d.officialId]?.officeId;
    placeDecision(state, d);
    const after = state.officials[d.officialId]?.officeId;
    if (after && after !== before && (d.action === 'promote' || d.action === 'lateral_heavier' || d.action === 'provisional_heavier')) {
      notes.push(`${d.name}补${d.targetOfficeLabel ?? tuituiOfficeLabel(state, after)}`);
    }
  }
  return notes;
}

/** 落实连续两考上上强制拔擢（随第一批本轨考课折落位） */
export function applyForcedPromotions(state: GameState, forced: ForcedPromotion[]): string[] {
  const notes: string[] = [];
  for (const fp of forced) {
    const off = state.officials[fp.officialId];
    if (!off || off.status !== 'active' || !off.officeId) continue;
    const target = fp.toOfficeId;
    const holder = seatHolder(state, target);
    // 替换路径：目标阙现任正是被替换者时，放行并先执行其降级清槽，
    // 不能被「占坑即跳过」挡在前面；仅当现任是第三方时才跳过。
    const replacingVictim = Boolean(fp.replacedOfficialId && holder === fp.replacedOfficialId);
    if (holder && holder !== off.id && !replacingVictim) continue;
    if (fp.replacedOfficialId) {
      // 替换路径的被替换者降一级实授已在规划态预演，裁决态按快照同步执行
      const victim = state.officials[fp.replacedOfficialId];
      if (victim && victim.status === 'active' && victim.officeId === target) {
        const originGrade = gradeOfOffice(target, state);
        const demoteTarget = findDemotionVacancy(state, victim, originGrade, 1, target);
        clearCurrentSlot(state, victim);
        victim.demotedFromGrade = originGrade;
        victim.dismissedCooldown = 4;
        if (demoteTarget) {
          const vLabel = tuituiOfficeLabel(state, demoteTarget);
          victim.officeId = demoteTarget;
          victim.officeLabel = vLabel;
          victim.status = 'active';
          if (demoteTarget in CENTRAL_OFFICES) state.centralOffices[demoteTarget as CentralOfficeId].holderId = victim.id;
          else if (state.localOffices[demoteTarget]) state.localOffices[demoteTarget].holderId = victim.id;
          openCareer(victim, demoteTarget, vLabel, state.turn);
          state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== demoteTarget);
        } else if (daizhiGradeEligible(originGrade) && victim.faction !== 'eunuch') {
          markDemotedDaizhi(victim, target, originGrade, state.turn);
          enforceDaizhiCap(state, daizhiLineOf(victim));
        } else {
          victim.status = 'demoted';
          victim.officeLabel = '优等拔擢让位·贬谪待复';
        }
      }
    }
    const label = tuituiOfficeLabel(state, target);
    clearCurrentSlot(state, off);
    resetTenureOnTransfer(off, fp.fromOfficeId, target, state);
    off.officeId = target;
    off.status = 'active';
    off.officeLabel = label;
    off.consecutiveTopAppraisals = 0;
    off.appraisalPending = undefined;
    fillCountySeat(state, off, target);
    if (target in CENTRAL_OFFICES) state.centralOffices[target as CentralOfficeId].holderId = off.id;
    else if (state.localOffices[target]) state.localOffices[target].holderId = off.id;
    openCareer(off, target, label, state.turn);
    state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
    notes.push(`${off.name}以连续两考上上，奉旨拔擢补${label}`);
  }
  return notes;
}

/** 同分争阙钦定：玩家于独立钦定折指定名次并列者之一补阙 */
export function applyContestedSlotChoice(
  state: GameState,
  slot: ContestedSlot,
  chosenOfficialId: string,
): string {
  const off = state.officials[chosenOfficialId];
  if (!off || off.status !== 'active' || !slot.candidates.some((c) => c.officialId === chosenOfficialId)) {
    return '';
  }
  const target = slot.officeId;
  const holder = seatHolder(state, target);
  if (holder && holder !== off.id) return '';
  const label = tuituiOfficeLabel(state, target);
  const beforeOfficeId = off.officeId;
  clearCurrentSlot(state, off);
  resetTenureOnTransfer(off, beforeOfficeId, target, state);
  off.officeId = target;
  off.status = 'active';
  off.officeLabel = label;
  off.appraisalPending = undefined;
  fillCountySeat(state, off, target);
  if (target in CENTRAL_OFFICES) state.centralOffices[target as CentralOfficeId].holderId = off.id;
  else if (state.localOffices[target]) state.localOffices[target].holderId = off.id;
  openCareer(off, target, label, state.turn);
  state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
  return `奉旨钦定${off.name}补${label}`;
}

/** 供诊断与裁决复用：判断某折是否新制考课／轮转折 */
export function isFourTrackAppraisalMemorial(kind: string, track?: 'civil' | 'military'): boolean {
  return (kind === 'appraisal_report' || kind === 'rotation_report') && Boolean(track);
}
