/**
 * v2.2 考课择阙与加俸：从 appraisalConsequence 抽出，供考课生成阶段预判「有缺才上折」。
 *
 * 规则基线：
 * - 上上优先晋职擢官，无晋职阙则同秩迁重；上中只同秩迁重。
 * - 只认 pendingVacancies 里的真实空阙，不凭空造官位；县级/三师/皇城司/内廷走专门通路。
 * - 关口跨级加「权」字过渡，由调用方渲染 label。
 * - 本模块只读 state（除 grantAppraisalSalaryBonus 明确改官员加俸次数），不掷骰、不消费 RNG。
 */
import { AppraisalGrade, CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { classifyMove, crossesGate } from './promotionRules';
import { vacancyEligibility } from './vacancyEligibility';
import { DIRECT_APPOINT_OFFICE_IDS } from './directAppointmentOffices';
import { tuituiOfficeLabel } from './officeLabel';

/** 考课擢升不碰的空阙 prefix（县级/三师/皇城司/内廷等专门通路） */
const EXCLUDED_PREFIXES = ['county:', 'ct:', 'sanshi:', 'chenghuangsi', 'palace:', 'eunuch:'];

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
   * v2.2 同届即时递补：本届下下官照章贬官将腾出的原职，预判阶段视为「预期可用阙」。
   * 仅用于造折预判与裁决复核，不写入 state；真正授任仍须裁决时先落实贬官腾阙。
   */
  extraVacancies?: ReadonlyArray<string>,
): VacancyPick | null {
  if (grade !== '上上' && grade !== '上中') return null;
  const queue: ReadonlyArray<{ officeId: string }> = [
    ...(extraVacancies ?? []).map((officeId) => ({ officeId })),
    ...(state.pendingVacancies ?? []),
  ];
  const canPromote = grade === '上上';
  let lateralFallback: VacancyPick | null = null;
  for (const v of queue) {
    if (reserved?.has(v.officeId)) continue;
    if (EXCLUDED_PREFIXES.some((p) => v.officeId.startsWith(p))) continue;
    // v2.2 修偏差 B：内廷近臣与观风参议由皇帝直授，只参与考课、不进考课擢补；
    // 旧前缀表漏掉四宦官具体 ID（bingbi_taijian 等）、宗正寺卿与三名观风参议，
    // 导致其出缺被误判可擢升、进折后落地又被派系锁/祖制拒绝的假成功。
    if (DIRECT_APPOINT_OFFICE_IDS.has(v.officeId)) continue;
    if ((state.appointedOfficesThisTurn ?? []).includes(v.officeId)) continue;
    const isCentral = v.officeId in CENTRAL_OFFICES;
    const isLocal = Boolean(state.localOffices?.[v.officeId]);
    if (!isCentral && !isLocal) continue;
    // 高级职位（三省）须 6 季高级履历，本模块不越级，交由廷推权署处理
    if (isCentral && CENTRAL_OFFICES[v.officeId as CentralOfficeId]?.requiresSeniorExperience) continue;
    const move = classifyMove(candidate, v.officeId, state);
    if (vacancyEligibility(state, candidate, v.officeId, { move })) continue;
    const acting = candidate.officeId ? crossesGate(candidate.officeId, v.officeId, state) : false;
    if (move === 'promotion' && canPromote) {
      return { officeId: v.officeId, kind: 'promotion', acting };
    }
    if (move === 'lateral_heavier' && !lateralFallback) {
      lateralFallback = { officeId: v.officeId, kind: 'lateral_heavier', acting };
    }
  }
  return lateralFallback;
}

/**
 * 2026-12-16：为优叙折解释「明明有空阙却没补上」的原因。
 * 纯只读、不掷骰；与 findAppraisalVacancy 复用同一套过滤常量与判定函数，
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
      reason = '县级走县举荐折，不由考课补';
    } else if (EXCLUDED_PREFIXES.some((p) => oid.startsWith(p))) {
      reason = '祖制另有通路，不由考课补';
    } else if (DIRECT_APPOINT_OFFICE_IDS.has(oid)) {
      reason = '皇帝直授';
    } else if ((state.appointedOfficesThisTurn ?? []).includes(oid)) {
      reason = '本届已授他人';
    } else if (!(oid in CENTRAL_OFFICES) && !state.localOffices?.[oid]) {
      reason = '非在册职阙';
    } else if (oid in CENTRAL_OFFICES && CENTRAL_OFFICES[oid as CentralOfficeId]?.requiresSeniorExperience) {
      reason = '须六季高级履历，由廷推权署处理';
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

/** 绩优无阙时的加俸：20%/次，至多两次；返回本次是否加上。 */
export function grantAppraisalSalaryBonus(off: Official): boolean {
  const times = off.salaryBonusTimes ?? 0;
  if (times >= 2) return false;
  off.salaryBonusTimes = times + 1;
  return true;
}
