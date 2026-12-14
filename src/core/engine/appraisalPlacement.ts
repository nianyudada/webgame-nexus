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
import { guardCommanderRestrictions } from './royalPeerageSystem';
import { classifyMove, crossesGate, gradeOfOffice } from './promotionRules';
import { DIRECT_APPOINT_OFFICE_IDS } from './directAppointmentOffices';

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
    if (guardCommanderRestrictions(state, v.officeId, candidate)) continue;
    // 高级职位（三省/枢密）须 6 季高级履历，本模块不越级，交由廷推权署处理
    if (isCentral && CENTRAL_OFFICES[v.officeId as CentralOfficeId]?.requiresSeniorExperience) continue;
    const move = classifyMove(candidate, v.officeId, state);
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

/** 绩优无阙时的加俸：20%/次，至多两次；返回本次是否加上。 */
export function grantAppraisalSalaryBonus(off: Official): boolean {
  const times = off.salaryBonusTimes ?? 0;
  if (times >= 2) return false;
  off.salaryBonusTimes = times + 1;
  return true;
}
