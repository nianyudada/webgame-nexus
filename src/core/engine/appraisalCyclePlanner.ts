/**
 * 考课与轮转整组重构——四道主体折规划与快照落位（方案甲：分段快照、各自独立落地）。
 *
 * 定稿口径（用户逐条拍板）：
 * - 同一季出四道主体折：文官考课折（吏部尚书、尚书令联名）、武官考课折（兵部尚书、枢密使联名）、
 *   文官轮转折、武官轮转折（联名同上）；近臣考课折保留，由入内内侍省都知署名。
 *   监察官算文官序列，同知枢密院事算文官考课。
 * - 生成时预分配好各自目标席位快照，裁决按快照落位，不依赖另一折是否已批、不重读对方改动；
 *   允许只批一道折的中间态。
 * - 考课折管个人奖惩（五等、俸禄增减、下下处置、中下减俸、升官／迁重／留任结论）；
 *   轮转折管链式轮转整组＋连续两考上上强制拔擢＋同分争阙钦定。
 * - 等第优先级：上上 > 上中 > 中 > 中下 > 下下；同阶＝同品级且同分轨，重阙＝同阶同轨权重更高者，
 *   最重阙＝本阶同轨权重并列最高者（京畿与边境并列、京畿县与边境县并列）。
 * - 先全员判定腾阙，再按等第顺序分配重阙；「先腾后分」的腾阙进入本轮可分配重阙池。
 * - 俸禄增减效力仅至本次考课周期结束，下届重评，废除累计封顶。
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
} from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { AnnualAppraisal, appraisalRank } from './governanceAppraisal';
import { classifyMove, gradeOfOffice, postWeight } from './promotionRules';
import { vacancyEligibility } from './vacancyEligibility';
import { findAppraisalVacancy, setAppraisalSalaryDelta } from './appraisalPlacement';
import { applyAppraisalConsequence, clearCurrentSlot, dismissAppraisalOfficial } from './appraisalConsequence';
import { findDemotionVacancy } from './demotionPlacement';
import { displayOfficialLabel, tuituiOfficeLabel } from './officeLabel';
import { gradeToPinLabel } from './officialRelations';
import { actingLabel, openCareer } from './nominationSystem';
import { isGuardBloodExemptFromDismissal } from './royalPeerageSystem';
import { isStationInWar } from './retirementRules';
import { rotationLine } from './rotationSystem';
import { markDemotedDaizhi, daizhiLineOf, daizhiGradeEligible, enforceDaizhiCap } from './daizhiSystem';
import { adjustRecommendationCredit, findRecommender } from './recommendationCredit';
import { COURTIER_OFFICE_IDS } from './directAppointmentOffices';

/** 规划态：深拷贝，所有推演在副本上完成，不污染真实 state */
function cloneForPlan(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

/** 是否县级正六品实职（知县／县令，不含县尉寨堡武职） */
function isCountyMagistrateSeat(officeId: string): boolean {
  return /^county:[^:]+$/.test(officeId);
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
  /** 连续两考上上强制拔擢（于轮转折内体现，选「本届缓行」时一并暂停） */
  forcedPromotions: ForcedPromotion[];
  /** 同分争阙钦定（于轮转折内体现） */
  contestedSlots: ContestedSlot[];
  /** 地方正六品县级下下／连续两考中下自动削职为民（不经朱批，生成即落位） */
  autoDismissals: AutoDismissal[];
  /** 考课折规划态（席位视图已按快照推进，供轮转折基于同一视图生成独立快照） */
  postPlanState: GameState;
  /** 考课折已作升迁／迁重／留任／贬黜／削职处置的官员，不入轮转链式池 */
  appraisalHandledIds: Set<string>;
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
    const originGrade = off.officeId ? gradeOfOffice(off.officeId, state) : 6;
    const oid = off.officeId ?? undefined;
    // 按快照目标阙精确落位，不重择阙（方案甲：不重读对方改动）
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
  if (d.action === 'promote' || d.action === 'lateral_heavier' || d.action === 'provisional_heavier') {
    const target = d.targetOfficeId;
    const holder = target ? seatHolder(state, target) : undefined;
    // 目标阙已被他途占据时不顶替外人，记名待擢、保留加俸
    if (!target || (holder && holder !== off.id)) {
      off.appraisalPending = d.grade === '上上' ? '上上' : '上中';
      setAppraisalSalaryDelta(off, 1);
      return;
    }
    const baseLabel = tuituiOfficeLabel(state, target);
    const label = d.provisional ? actingLabel(baseLabel) : baseLabel;
    clearCurrentSlot(state, off);
    off.officeId = target;
    off.status = 'active';
    off.appraisalPending = undefined;
    off.officeLabel = label;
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
 * 生成阶段一次算好整盘：先自动削职县级下下，再逐等第产出考课折处置快照、
 * 强制拔擢与同分争阙。全程在规划态副本推演，零主 RNG 消费。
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
  const reserved = new Set<string>();

  // 参与本届考课的官员（按分数降序、等第优先级、id 稳定排序）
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

  const pushDecision = (d: AppraisalDecision) => {
    const off = plan.officials[d.officialId];
    if (COURTIER_OFFICE_IDS.has(off?.officeId ?? '')) courtierDecisions.push(d);
    else if (memorialTrackOf(off, plan) === 'military') militaryDecisions.push(d);
    else civilDecisions.push(d);
  };

  const salaryDeltaOf = (grade: AppraisalGrade, off: Official): -1 | 0 | 1 => {
    const censure = isCensureGrade(grade, off);
    if (grade === '上上' || grade === '上中') return 1;
    if (grade === '中下' && !censure) return -1;
    if (censure && isStationInWar(plan, off)) return -1;
    return 0;
  };

  // === 阶段一：地方正六品县级下下／连续两考中下自动削职为民（不经朱批，生成即落位）===
  for (const { off, grade } of rated) {
    if (!isCensureGrade(grade, off)) continue;
    if (!isCountyMagistrateSeat(off.officeId ?? '')) continue;
    if (isStationInWar(plan, off) || isGuardBloodExemptFromDismissal(plan, off)) continue;
    const label = displayOfficialLabel(plan, off) || '某职';
    dismissAppraisalOfficial(plan, off.id);
    autoDismissals.push({
      officialId: off.id, name: off.name, officeLabel: label, grade,
      ...(grade === '中下' ? { consecutiveLowMiddle: true } : {}),
    });
  }

  // === 阶段二：先全员判定腾阙——下下／连续两考中下（非县级、非豁免）固定贬官一级 ===
  const censuredIds = new Set<string>();
  for (const { off, grade } of rated) {
    if (!isCensureGrade(grade, off)) continue;
    const oid = off.officeId;
    if (!oid) continue;
    if (isCountyMagistrateSeat(oid) && !isStationInWar(plan, off) && !isGuardBloodExemptFromDismissal(plan, off)) continue;
    const war = isStationInWar(plan, off);
    const guard = isGuardBloodExemptFromDismissal(plan, off);
    const label = displayOfficialLabel(plan, off) || '某职';
    const delta = salaryDeltaOf(grade, off);
    const lowMiddle = grade === '中下';
    if (guard || war) {
      const reason = guard
        ? `${off.name}以宗室血亲世掌禁军，按祖制免贬议、留任申饬`
        : `${off.name}现任战地，暂缓贬议、留任申饬`;
      const decision: AppraisalDecision = {
        officialId: off.id, name: off.name, officeLabel: label, grade,
        score: entryScore.get(off.id) ?? 0, salaryDelta: delta,
        action: 'exempt', warExempt: war, guardExempt: guard,
        consecutiveLowMiddle: lowMiddle ? true : undefined,
        note: `${lowMiddle ? '连续两考中下，依例视同下等' : '考课下下'}：${reason}。`,
      };
      pushDecision(decision);
      placeDecision(plan, decision);
      censuredIds.add(off.id);
      continue;
    }
    // 直授官下下走近臣专门折的分档处置
    if (COURTIER_OFFICE_IDS.has(oid)) {
      const outcome = applyAppraisalConsequence(plan, off.id, '下下');
      const decision: AppraisalDecision = {
        officialId: off.id, name: off.name, officeLabel: label, grade,
        score: entryScore.get(off.id) ?? 0, salaryDelta: delta,
        action: outcome.kind === 'dismissed' ? 'dismiss' : 'demote',
        consecutiveLowMiddle: lowMiddle ? true : undefined,
        note: `${lowMiddle ? '连续两考中下，依例视同下等' : '考课下下'}：${outcome.note}`,
      };
      pushDecision(decision);
      censuredIds.add(off.id);
      continue;
    }
    const originGrade = gradeOfOffice(oid, plan);
    const demoteTarget = findDemotionVacancy(plan, off, originGrade, 1);
    const decision: AppraisalDecision = {
      officialId: off.id, name: off.name, officeLabel: label, grade,
      score: entryScore.get(off.id) ?? 0, salaryDelta: delta,
      action: 'demote',
      targetOfficeId: demoteTarget ?? undefined,
      targetOfficeLabel: demoteTarget ? tuituiOfficeLabel(plan, demoteTarget) : undefined,
      consecutiveLowMiddle: lowMiddle ? true : undefined,
      note: `${lowMiddle ? '连续两考中下，依例视同下等贬官' : '考课下下'}：${off.name}固定贬官一级${demoteTarget ? `、降补${tuituiOfficeLabel(plan, demoteTarget)}` : '，无合例下位阙，入待制录候缺'}；归下一阶人事池，本轮不参与同阶轮转。`,
    };
    pushDecision(decision);
    placeDecision(plan, decision);
    censuredIds.add(off.id);
  }

  // === 阶段三：先腾后分——判定居同阶最重阙须腾阙者 ===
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
  const mustVacateIds = new Set<string>();
  for (const off of Object.values(plan.officials)) {
    if (off.status !== 'active' || !off.officeId || censuredIds.has(off.id)) continue;
    const grade = gradeById.get(off.id);
    if (!grade) continue; // 「中」未入 rated，仍须判定腾阙
    const key = tierKey(off.officeId, plan);
    if (!key || !heaviestByTier.get(key)?.has(off.officeId)) continue;
    if (grade === '中' || (grade === '上中' && hasTopInTier.get(key))) mustVacateIds.add(off.id);
  }

  // === 阶段四：按等第顺序分配重阙与升官（先腾后分）===
  // 同分争阙预检测：对每个上上／上中官员求其首选阙（与 findAppraisalVacancy 同一口径），
  // 按阙聚合；若同一阙被多名同考等、同分数者列为首选，则冻结该阙待君主钦定，
  // 相关候选本轮转入轮转＋加俸两成，落选者不另抢他阙。
  const firstChoice = new Map<string, { officeId: string; grade: AppraisalGrade; score: number; name: string }>();
  for (const { off, grade } of rated) {
    if (grade !== '上上' && grade !== '上中') continue;
    if (isStationInWar(plan, off)) continue;
    const pick = findAppraisalVacancy(plan, grade, off);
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
    // 考等内比较：上上优先于上中；仅对同考等且最高分并列者出折钦定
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
  // 冻结的争阙本轮不自动分配，预留给君主钦定
  contestedOfficeIds.forEach((oid) => reserved.add(oid));

  const decidedIds = new Set<string>(censuredIds);
  const planPlacement = (off: Official, grade: AppraisalGrade): AppraisalDecision => {
    const oid = off.officeId!;
    const label = displayOfficialLabel(plan, off) || '某职';
    const score = entryScore.get(off.id) ?? 0;
    const delta = salaryDeltaOf(grade, off);
    const war = isStationInWar(plan, off);
    const key = tierKey(oid, plan);
    const isHeavy = key ? heaviestByTier.get(key)?.has(oid) ?? false : false;

    // 战事豁免：上上／上中若有高一阶空缺也因豁免调动本轮不升，留任加俸；下下已豁免贬官但降俸。
    if (war) {
      const sd = grade === '上上' || grade === '上中' ? 1 : delta;
      return {
        officialId: off.id, name: off.name, officeLabel: label, grade, score,
        salaryDelta: sd, action: 'stay_bonus', warExempt: true,
        note: `${off.name}现任战地，豁免本轮升调，留任原职${sd === 1 ? '、俸禄加两成' : ''}。`,
      };
    }
    if (grade === '上上' || grade === '上中') {
      const pick = findAppraisalVacancy(plan, grade, off, reserved);
      if (pick) {
        const targetLabel = tuituiOfficeLabel(plan, pick.officeId);
        const isPromotion = pick.kind === 'promotion';
        return {
          officialId: off.id, name: off.name, officeLabel: label, grade, score,
          salaryDelta: 1,
          action: isPromotion ? 'promote' : 'lateral_heavier',
          targetOfficeId: pick.officeId, targetOfficeLabel: targetLabel,
          provisional: pick.acting,
          note: isPromotion
            ? `${off.name}考列${grade}，擢补${targetLabel}空阙，俸禄加两成。`
            : `${off.name}考列${grade}，同秩迁重${targetLabel}，俸禄加两成。`,
        };
      }
      if (isHeavy && !mustVacateIds.has(off.id)) {
        return {
          officialId: off.id, name: off.name, officeLabel: label, grade, score,
          salaryDelta: 1, action: 'stay_bonus',
          note: `${off.name}考列${grade}，已居本阶最重阙，留任、俸禄加两成。`,
        };
      }
      return {
        officialId: off.id, name: off.name, officeLabel: label, grade, score,
        salaryDelta: 1, action: 'rotate_bonus',
        note: `${off.name}考列${grade}，无高阶空缺及可迁重阙，随本轨链式轮转、俸禄加两成。`,
      };
    }
    if (grade === '中') {
      // 「中」特例加权迁重：目标重阙现任本次考课为中下、或因现任下下贬黜空置，
      // 且同阶无上上、上中，则可迁入该重阙；算迁重、不加俸、官职加「权」，受祖制红线与派系锁约束。
      return {
        officialId: off.id, name: off.name, officeLabel: label, grade, score,
        salaryDelta: 0, action: mustVacateIds.has(off.id) ? 'stay' : 'stay',
        note: mustVacateIds.has(off.id)
          ? `${off.name}居本阶最重阙，强制腾阙入本轨轮转队列。`
          : `${off.name}考列中，随本轨轮转平调，不迁重、不加俸。`,
      };
    }
    // 中下：申斥、俸禄减两成、参与轮转、禁止迁重、居最重阙强制腾阙
    return {
      officialId: off.id, name: off.name, officeLabel: label, grade, score,
      salaryDelta: -1, action: 'admonish',
      note: `${off.name}考列中下，申斥、俸禄减两成${mustVacateIds.has(off.id) ? '，并腾出最重阙随本轨轮转' : ''}。`,
    };
  };

  // 已在阶段四获升官／迁重者，不得在阶段六再被强制拔擢（避免连升两级）
  const placedIds = new Set<string>();
  // 按分数降序逐员产出决策；同分争阙候选转轮转＋加俸两成，待钦定
  for (const { off, grade } of rated) {
    if (decidedIds.has(off.id)) continue;
    let decision: AppraisalDecision;
    if (contestedCandidateIds.has(off.id)) {
      decision = {
        officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(plan, off) || '某职',
        grade, score: entryScore.get(off.id) ?? 0, salaryDelta: 1, action: 'rotate_bonus',
        note: `${off.name}考列${grade}，与同僚同分争阙，待圣裁钦定；本届随本轨轮转、俸禄加两成。`,
      };
    } else {
      decision = planPlacement(off, grade);
    }
    pushDecision(decision);
    // 规划态按同一落位函数推进席位视图，与裁决态严格一致
    if ((decision.action === 'promote' || decision.action === 'lateral_heavier' || decision.action === 'provisional_heavier')
      && decision.targetOfficeId) {
      reserved.add(decision.targetOfficeId);
      placedIds.add(off.id);
      placeDecision(plan, decision);
    } else {
      placeDecision(plan, decision);
    }
    decidedIds.add(off.id);
  }

  // === 阶段五：「中」特例加权迁重（目标重阙现任中下或下下贬黜空置、同阶无上上／上中）===
  // 同分争阙已冻结的阙不参与；加「权」字，不加俸，仍受祖制红线与派系锁约束（vacancyEligibility）。
  const midTierHasHigh = new Set<string>();
  for (const { off, grade } of rated) {
    if ((grade === '上上' || grade === '上中') && off.officeId) {
      const key = tierKey(off.officeId, plan);
      if (key) midTierHasHigh.add(key);
    }
  }
  for (const off of Object.values(plan.officials)) {
    if (off.status !== 'active' || !off.officeId) continue;
    if (gradeById.get(off.id) !== '中') continue;
    const key = tierKey(off.officeId, plan);
    if (!key || midTierHasHigh.has(key)) continue;
    const myWeight = postWeight(off.officeId, plan);
    // 候选重阙：同阶同轨、权重更高，现阙由本届中下者占据或已空置（下下贬黜腾出）
    const candidates = seatIds.filter((oid) => {
      if (tierKey(oid, plan) !== key) return false;
      if (postWeight(oid, plan) <= myWeight) return false;
      if (reserved.has(oid) || contestedOfficeIds.has(oid)) return false;
      if ((state.appointedOfficesThisTurn ?? []).includes(oid)) return false;
      if (!(oid in CENTRAL_OFFICES) && !plan.localOffices?.[oid]) return false;
      if (DIRECT_APPOINT_SKIP.has(oid)) return false;
      const holderId = seatHolder(plan, oid);
      const holder = holderId ? plan.officials[holderId] : undefined;
      if (holder && gradeById.get(holder.id) !== '中下') return false;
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
    pushDecision(decision);
    placeDecision(plan, decision);
  }

  // === 阶段六：连续两考上上强制拔擢（于轮转折内体现）===
  // 优先补下一迁实阙；阙位不足时替换全国该下一迁之职本届考课最劣者（即便其为上中）；
  // 若下一迁之职全员上上则本轮不替换；被替换者降一级实授，无阙入待制录。
  for (const off of Object.values(plan.officials)) {
    if (off.status !== 'active' || !off.officeId) continue;
    if (placedIds.has(off.id)) continue;
    if ((off.consecutiveTopAppraisals ?? 0) < 2) continue;
    if (gradeById.get(off.id) !== '上上') continue;
    const fromOfficeId = off.officeId;
    const fromLabel = displayOfficialLabel(plan, off) || '某职';
    const pick = findAppraisalVacancy(plan, '上上', off, reserved);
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
      // 下一迁之职全员上上则本轮不替换
      let worst: { oid: string; off: Official } | null = null;
      let worstRank = Infinity;
      for (const oid of nextTargets) {
        const holderId = seatHolder(plan, oid);
        const holder = holderId ? plan.officials[holderId] : undefined;
        if (!holder || holder.status !== 'active') continue;
        // 已由考课折升迁或同分争阙待钦定者不得再被替换
        if (placedIds.has(holder.id) || contestedCandidateIds.has(holder.id)) continue;
        const g = gradeById.get(holder.id) ?? '中';
        const r = appraisalRank({ lastAppraisal: g });
        if (r < worstRank) { worstRank = r; worst = { oid, off: holder }; }
      }
      if (worst && worstRank < appraisalRank({ lastAppraisal: '上上' })) {
        targetId = worst.oid;
        replaced = worst.off.id;
        replacedName = worst.off.name;
        replacedLabel = displayOfficialLabel(plan, worst.off) || '某职';
        // 被替换者先降一级实授，无阙入待制录
        const wOriginGrade = gradeOfOffice(worst.oid, plan);
        const wDemote = findDemotionVacancy(plan, worst.off, wOriginGrade, 1);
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
    clearCurrentSlot(plan, off);
    off.officeId = targetId;
    off.officeLabel = toLabel;
    off.consecutiveTopAppraisals = 0;
    if (targetId in CENTRAL_OFFICES) plan.centralOffices[targetId as CentralOfficeId].holderId = off.id;
    else if (plan.localOffices[targetId]) plan.localOffices[targetId].holderId = off.id;
    openCareer(off, targetId, toLabel, plan.turn);
    plan.pendingVacancies = (plan.pendingVacancies ?? []).filter((v) => v.officeId !== targetId);
  }

  // 考课折已作个人升降处置者不入轮转链式池（避免与轮转折快照争同一席位）。
  // 「留任加俸」stay_bonus 与「居最重阙留任」同理留任；rotate_bonus / stay / admonish
  // 者仍需随本轨轮转，故不列入排除集。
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

  return {
    civilDecisions, militaryDecisions, courtierDecisions,
    forcedPromotions, contestedSlots, autoDismissals,
    postPlanState: plan, appraisalHandledIds,
  };
}

/** 考课择阙排除的专门通路前缀（与 appraisalPlacement 保持一致） */
const DIRECT_APPOINT_SKIP = new Set(['chenghuangsi', 'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi', 'zongzheng_qing', 'dianqiansi']);

/** 裁决落位：按折上冻结的考课快照逐人落实，与规划态共用 placeDecision */
export function applyAppraisalDecisions(state: GameState, decisions: AppraisalDecision[]): string[] {
  const notes: string[] = [];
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

/** 落实连续两考上上强制拔擢（轮转折裁决时调用）；选「本届缓行」时不调用 */
export function applyForcedPromotions(state: GameState, forced: ForcedPromotion[]): string[] {
  const notes: string[] = [];
  for (const fp of forced) {
    const off = state.officials[fp.officialId];
    if (!off || off.status !== 'active' || !off.officeId) continue;
    const target = fp.toOfficeId;
    const holder = seatHolder(state, target);
    if (holder && holder !== off.id) continue;
    if (fp.replacedOfficialId) {
      // 替换路径的被替换者降一级实授已在规划态预演，裁决态按快照同步执行
      const victim = state.officials[fp.replacedOfficialId];
      if (victim && victim.status === 'active' && victim.officeId === target) {
        const originGrade = gradeOfOffice(target, state);
        const demoteTarget = findDemotionVacancy(state, victim, originGrade, 1);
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
    off.officeId = target;
    off.status = 'active';
    off.officeLabel = label;
    off.consecutiveTopAppraisals = 0;
    off.appraisalPending = undefined;
    if (target in CENTRAL_OFFICES) state.centralOffices[target as CentralOfficeId].holderId = off.id;
    else if (state.localOffices[target]) state.localOffices[target].holderId = off.id;
    openCareer(off, target, label, state.turn);
    state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
    notes.push(`${off.name}以连续两考上上，奉旨拔擢补${label}`);
  }
  return notes;
}

/** 同分争阙钦定：玩家于轮转折指定名次并列者之一补阙 */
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
  clearCurrentSlot(state, off);
  off.officeId = target;
  off.status = 'active';
  off.officeLabel = label;
  off.appraisalPending = undefined;
  if (target in CENTRAL_OFFICES) state.centralOffices[target as CentralOfficeId].holderId = off.id;
  else if (state.localOffices[target]) state.localOffices[target].holderId = off.id;
  openCareer(off, target, label, state.turn);
  state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
  return `奉旨钦定${off.name}补${label}`;
}

/** 供诊断与裁决复用：判断某折是否新制四道主体折 */
export function isFourTrackAppraisalMemorial(kind: string, track?: 'civil' | 'military'): boolean {
  return (kind === 'appraisal_report' || kind === 'rotation_report') && Boolean(track);
}
