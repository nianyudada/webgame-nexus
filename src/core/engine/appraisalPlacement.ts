/**
 * 考课择阙与加俸：从 appraisalConsequence 抽出，供考课生成阶段预判「有缺才上折」。
 *
 * 规则基线：
 * - 上上优先晋职擢官，无晋职阙则同秩迁重；上中只同秩迁重。
 * - 只认 pendingVacancies 里的真实空阙，不凭空造官位；县级/三公/皇城司/内廷走专门通路。
 * - 严格循显式迁转路线图逐级擢补（vacancyEligibility 统一把关），不越级、不以「权」字绕资序。
 * - 本模块只读 state（除 grantAppraisalSalaryBonus 明确改官员加俸次数），不掷骰。
 */
import { AppraisalGrade, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { classifyMove, crossesGate, postWeight } from './promotionRules';
import { vacancyEligibility } from './vacancyEligibility';
import { DIRECT_APPOINT_OFFICE_IDS } from './directAppointmentOffices';
import { tuituiOfficeLabel } from './officeLabel';

/** 席位所属道（与轮转系统同道推导口径：道→本级、府州/县→所属道；中央官无道返回 undefined） */
function officeDaoIdOf(officeId: string, state: GameState): string | undefined {
  const dm = /^dao:([^:]+):/.exec(officeId);
  if (dm) return dm[1];
  const pm = /^pf:([^:]+):/.exec(officeId);
  if (pm) return state.prefectures?.[pm[1]]?.daoId;
  const cm = /^county:([^:]+?)(?::marshal)?$/.exec(officeId);
  if (cm) return state.counties?.[cm[1]]?.daoId;
  return undefined;
}

/** 考课擢升不碰的空阙 prefix（三公/皇城司/内廷等专门通路；县级仅开放同秩迁重，见下） */
const EXCLUDED_PREFIXES = ['ct:', 'sangong:', 'chenghuangsi', 'palace:', 'eunuch:'];

export interface VacancyPick {
  officeId: string;
  kind: 'promotion' | 'lateral_heavier';
  acting: boolean; // 关口跨级，需加「权」字过渡
}

/**
 * 依考课等第择阙。reserved 用于同一届内给多名优等官预留互不冲突的空阙。
 */
export function findAppraisalVacancy(
  state: GameState,
  grade: AppraisalGrade,
  candidate: Official,
  reserved?: ReadonlySet<string>,
  /**
   * 同届即时递补：本届下下官照章贬官将腾出的原职，预判阶段视为「预期可用阙」。
   * 仅用于造折预判与裁决复核，不写入 state；真正授任仍须裁决时先落实贬官腾阙。
   */
  extraVacancies?: ReadonlyArray<string>,
  /**
   * 分趟模式：'promotion' 只取升官阙、'lateral_heavier' 只取同秩迁重阙；
   * 缺省不限（兼容其它调用点）。拆分两趟后升官先于迁重，杜绝迁重插队打乱目标品级降序。
   */
  onlyKind?: 'promotion' | 'lateral_heavier',
): VacancyPick | null {
  if (grade !== '上上' && grade !== '上中') return null;
  // 县级空阙不登记 pendingVacancies，而以 county.vacantSeasons／平铺字段空置体现；
  // 仅在允许同秩迁重时把「空缺知县席」补入择阙队列，供内地知县迁京畿／边境县。
  const countyVacancies: Array<{ officeId: string }> = onlyKind === 'promotion'
    ? []
    : Object.entries(state.counties ?? {})
        .filter(([, c]) => (c.vacantSeasons ?? 0) > 0 && !c.magistrateOfficialId && !c.magistrateId
          && !state.prefectures[c.prefectureId]?.occupiedBy)
        .map(([cid]) => ({ officeId: `county:${cid}` }));
  const queue: ReadonlyArray<{ officeId: string }> = [
    ...(extraVacancies ?? []).map((officeId) => ({ officeId })),
    ...(state.pendingVacancies ?? []),
    ...countyVacancies,
  ];
  const canPromote = grade === '上上';
  const myDao = candidate.officeId ? officeDaoIdOf(candidate.officeId, state) : undefined;
  // 择阙偏好：资格红线已在前置过滤完成，同道合格阙优先、本道无再取全国其余合格阙。
  // 本道优先只作选阙排序，不改变阶段 1 候选处理顺序；升官取组内首条合例，迁重取组内权重最高合例。
  interface ScoredPick extends VacancyPick {
    sameDao: boolean;
    weight: number;
    order: number;
  }
  const promotionPicks: ScoredPick[] = [];
  const lateralPicks: ScoredPick[] = [];
  let order = 0;
  for (const v of queue) {
    if (reserved?.has(v.officeId)) continue;
    // 县级空阙仅开放「同秩迁重」（内地→京畿/边境县），不走升官、也不由考课补知县缺
    // 县尉等武职县级席由县举荐/权署通路另补，此处仅放行与候选同轨同品级且权重更高的县阙。
    const isCountyVacancy = v.officeId.startsWith('county:');
    if (isCountyVacancy) {
      if (onlyKind === 'promotion') continue;
      if (!candidate.officeId?.startsWith('county:')) continue;
    }
    if (EXCLUDED_PREFIXES.some((p) => v.officeId.startsWith(p))) continue;
    // 修偏差 B：内廷近臣由皇帝直授、只随近臣考课折处置，观风参议不参与考课；二者皆不进考课擢补
    // 旧前缀表漏掉四宦官具体 ID（bingbi_taijian 等）、宗正寺卿与三名观风参议
    // 导致其出缺被误判可擢升、进折后落地又被派系锁/祖制拒绝的假成功。
    if (DIRECT_APPOINT_OFFICE_IDS.has(v.officeId)) continue;
    if ((state.appointedOfficesThisTurn ?? []).includes(v.officeId)) continue;
    const isCentral = v.officeId in CENTRAL_OFFICES;
    const isLocal = Boolean(state.localOffices?.[v.officeId]);
    if (!isCentral && !isLocal && !isCountyVacancy) continue;
    const move = classifyMove(candidate, v.officeId, state);
    // 县级只接受同秩迁重（lateral_heavier），不得升官或平调/降补
    if (isCountyVacancy && move !== 'lateral_heavier') continue;
    if (vacancyEligibility(state, candidate, v.officeId, { move })) continue;
    const acting = candidate.officeId ? crossesGate(candidate.officeId, v.officeId, state) : false;
    const targetDao = officeDaoIdOf(v.officeId, state);
    const sameDao = Boolean(myDao && targetDao && myDao === targetDao);
    const pick: ScoredPick = {
      officeId: v.officeId, kind: move === 'promotion' ? 'promotion' : 'lateral_heavier',
      acting, sameDao, weight: postWeight(v.officeId, state), order: order++,
    };
    if (move === 'promotion' && canPromote) promotionPicks.push(pick);
    else if (move === 'lateral_heavier') lateralPicks.push(pick);
  }
  // 同道优先 → 其余全国；升官取组内首条合例（序按空阙先后），迁重取组内权重最高合例
  if (onlyKind !== 'lateral_heavier' && promotionPicks.length) {
    promotionPicks.sort((a, b) => Number(b.sameDao) - Number(a.sameDao) || a.order - b.order);
    const best = promotionPicks[0];
    return { officeId: best.officeId, kind: 'promotion', acting: best.acting };
  }
  if (onlyKind !== 'promotion' && lateralPicks.length) {
    lateralPicks.sort((a, b) => Number(b.sameDao) - Number(a.sameDao) || b.weight - a.weight || a.order - b.order);
    const best = lateralPicks[0];
    return { officeId: best.officeId, kind: 'lateral_heavier', acting: best.acting };
  }
  return null;
}

/**
 * 为优叙折解释「明明有空阙却没补上」的原因。
 * 纯只读、不掷骰；与 findAppraisalVacancy 复用同一套过滤常量与判定函数
 * 避免诊断文案与实际择阙口径漂移。只输出玩家可见的中文官名，不泄漏槽位 ID。
 */
export function diagnoseVacancyRejection(
  state: GameState,
  candidate: Official,
  grade: AppraisalGrade,
): string[] {
  const reasons: string[] = [];
  for (const v of state.pendingVacancies ?? []) {
    const oid = v.officeId;
    let reason: string | undefined;
    if (oid.startsWith('county:')) {
      const move = classifyMove(candidate, oid, state);
      if (move === 'lateral_heavier' && candidate.officeId?.startsWith('county:')
        && !vacancyEligibility(state, candidate, oid, { move })) continue;
      reason = '县级仅优等同秩迁重可补，余由县举荐折';
    } else if (EXCLUDED_PREFIXES.some((p) => oid.startsWith(p))) {
      reason = '祖制另有通路，不由考课补';
    } else if (DIRECT_APPOINT_OFFICE_IDS.has(oid)) {
      reason = '皇帝直授';
    } else if ((state.appointedOfficesThisTurn ?? []).includes(oid)) {
      reason = '本届已授他人';
    } else if (!(oid in CENTRAL_OFFICES) && !state.localOffices?.[oid]) {
      reason = '非在册职阙';
    } else {
      // 与 findAppraisalVacancy 共用四道关，口径一致，避免诊断文案与实际择阙漂移
      const move = classifyMove(candidate, oid, state);
      const block = vacancyEligibility(state, candidate, oid, { move });
      if (block) {
        reason = block;
      } else if (move === 'promotion' && grade === '上上') continue;
      else if (move === 'lateral_heavier') continue;
      else reason = '品级路线不合（考课只补晋升或同秩迁重）';
    }
    if (reason) {
      const line = `${tuituiOfficeLabel(state, oid)}：${reason}`;
      if (!reasons.includes(line)) reasons.push(line);
    }
  }
  return reasons;
}

/**
 * 绩优无阙时的加俸：20%/次，至多两次；返回本次是否加上。
 * 旧档存量只读兼容；新档起由本届俸禄增减档（appraisalSalaryDelta）取代，不再累计封顶。
 */
export function grantAppraisalSalaryBonus(off: Official): boolean {
  const times = off.salaryBonusTimes ?? 0;
  if (times >= 2) return false;
  off.salaryBonusTimes = times + 1;
  return true;
}

/**
 * 本届考课俸禄增减档：-1 减两成、0 不变、+0.5 留任加一成、+1 留任加两成。
 * 效力仅维持至本次考课周期结束，下一考课重新评定；废除累计封顶。
 * 每届考课写回一次，季末按此计本届增减俸，旧档缺省按存量 salaryBonusTimes 只读兼容。
 */
export function setAppraisalSalaryDelta(off: Official, delta: -1 | 0 | 0.5 | 1): void {
  off.appraisalSalaryDelta = delta;
}
