/**
 * 考课后果（2026-12-05）
 *
 * 规则基线（用户拍板）：
 * - 考课折「依吏部考课照章施行」不再只是好感/忠诚文本，按 lastAppraisal 四等真正升降官。
 * - 升迁只走 pendingVacancies 里已登记的真实空阙（出缺驱动主线不变），不凭空造官位；
 *   三师虚衔、皇城司、县级官仍走各自专门通路，本模块不碰。
 * - 下下不再随「照章施行」自动贬官：2026-12-07 用户定版，削职与否必须由玩家在考课折上
 *   另择「削职腾阙」才执行；照章只对下下申饬留任。
 * - 削职复用「清槽 + status=dismissed + 12 季冷却 + 出缺登记」的既有语义，非永不叙用。
 * - 本模块全部对传入 state 原地修改（调用方 resolveMemorial 已 clone），不二次 clone。
 */
import {
  AppraisalGrade,
  CentralOfficeId,
  GameState,
  Official,
} from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { tuituiOfficeLabel } from './courtNominationSystem';
import { closeCareer, openCareer, registerVacancy } from './nominationSystem';
import { vacateCountySeat } from './countySeatSync';
import { guardCommanderRestrictions, isGuardBloodExemptFromDismissal } from './royalPeerageSystem';

/**  rhein：考课擢升不碰的空阙 prefix（县级/三师/皇城司/内廷等专门通路） */
const EXCLUDED_PREFIXES = ['county:', 'ct:', 'sanshi:', 'chenghuangsi', 'palace:', 'eunuch:'];

function eligibleVacancy(state: GameState, grade: AppraisalGrade, candidate: Official): string | null {
  // 下下不得擢升；中下须考等上中以上才考虑（中下留任申饬）
  if (grade !== '上上' && grade !== '上中') return null;
  const queue = state.pendingVacancies ?? [];
  // 依登记先后取第一个可用空阙；三师/县/皇城司等专门通路排除
  for (const v of queue) {
    if (EXCLUDED_PREFIXES.some((p) => v.officeId.startsWith(p))) continue;
    if (v.officeId === 'chenghuangsi') continue;
    if ((state.appointedOfficesThisTurn ?? []).includes(v.officeId)) continue;
    // 必须确有该槽位（中央或地方），否则是失效空阙
    const isCentral = v.officeId in CENTRAL_OFFICES;
    const isLocal = Boolean(state.localOffices?.[v.officeId]);
    if (!isCentral && !isLocal) continue;
    // 2026-12-07：禁军祖制——外臣不可考课补殿前司，宗室血亲不可考课补其他官职。
    if (guardCommanderRestrictions(state, v.officeId, candidate)) continue;
    // 高级职位（三省/枢密）须 6 季高级履历，否则按既有"权"字规则由廷推处理，本模块不越级
    if (isCentral && CENTRAL_OFFICES[v.officeId as CentralOfficeId]?.requiresSeniorExperience) continue;
    return v.officeId;
  }
  return null;
}

function clearCurrentSlot(state: GameState, off: Official): void {
  if (!off.officeId) return;
  const oid = off.officeId;
  if (oid in state.centralOffices) {
    state.centralOffices[oid as CentralOfficeId].holderId = null;
    registerVacancy(state, oid, 'transfer');
  } else if (state.localOffices[oid]) {
    state.localOffices[oid].holderId = null;
    registerVacancy(state, oid, 'transfer');
  }
  // 2026-12-09：县级官考课削职同步清平铺字段
  vacateCountySeat(state, off, 'dismissal');
  closeCareer(off, state.turn);
  off.officeId = null;
}

export interface AppraisalOutcome {
  kind: 'promoted' | 'demoted' | 'dismissed' | 'reprimanded' | 'unchanged';
  officeId?: string;
  note: string;
}

/**
 * 依考课四等落实升降。只改传入 state，不返回新对象。
 */
export function applyAppraisalConsequence(
  state: GameState,
  officialId: string,
  grade: AppraisalGrade,
): AppraisalOutcome {
  const off = state.officials[officialId];
  if (!off || off.status === 'dead') return { kind: 'unchanged', note: '考课对象已不在册，照章施行作罢。' };

  if (grade === '上上' || grade === '上中') {
    const target = eligibleVacancy(state, grade, off);
    if (target) {
      const isCentral = target in CENTRAL_OFFICES;
      // 2026-12-08：统一走官职显示名工具，避免把 pf:/dao: 内部 ID 泄漏进奏报文案、officeLabel 与履历。
      const label = tuituiOfficeLabel(state, target);
      clearCurrentSlot(state, off);
      off.officeId = target;
      off.status = 'active';
      off.officeLabel = label;
      off.prestige = Math.min(100, off.prestige + 8);
      off.loyalty = Math.min(100, off.loyalty + 5);
      if (isCentral) state.centralOffices[target as CentralOfficeId].holderId = off.id;
      else if (state.localOffices[target]) state.localOffices[target].holderId = off.id;
      openCareer(off, target, label, state.turn, false);
      state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
      if (!(state.appointedOfficesThisTurn ?? []).includes(target)) {
        state.appointedOfficesThisTurn = [...(state.appointedOfficesThisTurn ?? []), target];
      }
      return {
        kind: 'promoted',
        officeId: target,
        note: `吏部考课${grade}：${off.name}以绩擢补${label}空阙，履历续入新任。`,
      };
    }
    // 无空阙：保留原职，只记考等信誉，待阙而升（不凭空造官）
    off.prestige = Math.min(100, off.prestige + 4);
    off.loyalty = Math.min(100, off.loyalty + 3);
    return { kind: 'unchanged', note: `吏部考课${grade}：${off.name}绩优，朝无相应空阙，记名待擢、暂仍原任。` };
  }

  if (grade === '下下') {
    // 2026-12-07：下下不自动削职，仅申饬留任；削职须玩家在折上另择「削职腾阙」。
    off.loyalty = Math.max(0, off.loyalty - 6);
    off.prestige = Math.max(0, off.prestige - 4);
    return { kind: 'reprimanded', note: `吏部考课下下：${off.name}留任申饬、以观后效，削职与否恭候圣裁。` };
  }

  // 中下：留任申饬，不削官、不夺俸（避免与弹劾罚俸重复）
  off.loyalty = Math.max(0, off.loyalty - 4);
  off.prestige = Math.max(0, off.prestige - 2);
  return { kind: 'reprimanded', note: `吏部考课中下：${off.name}留任申饬，以观后效。` };
}

/**
 * 2026-12-07：玩家在考课折亲择「削职腾阙」时，对下下官员削职为民。
 * 与 punishOfficial 的 'dismiss' 同语义（12 季后转 reserve 可复起），但不 clone state、
 * 不掷骰；清出的实职登记入 pendingVacancies，供同折「先罢后擢」的优等补阙。
 */
export function dismissAppraisalOfficial(state: GameState, officialId: string): AppraisalOutcome {
  const off = state.officials[officialId];
  if (!off || off.status !== 'active') {
    return { kind: 'unchanged', note: `考课削职对象${off?.name ?? '（已除册）'}已不在任，削职作罢。` };
  }
  // 2026-12-07 方案 A：宗室血亲掌殿前司，祖制硬性免削议（与战地免议同口径）
  if (isGuardBloodExemptFromDismissal(state, off)) {
    return {
      kind: 'unchanged',
      note: `考课下下：${off.name}以宗室血亲世掌皇城禁军，按祖制免削议、留任申饬。`,
    };
  }
  const vacated = off.officeId ?? undefined;
  clearCurrentSlot(state, off);
  off.status = 'dismissed';
  off.dismissedCooldown = 12;
  off.officeLabel = '考课下下·削职为民';
  off.prestige = Math.max(0, off.prestige - 20);
  const fac = state.factions[off.faction];
  if (fac) {
    fac.favor = Math.max(0, fac.favor - 8);
    fac.eventModifier -= 5;
  }
  return {
    kind: 'dismissed',
    officeId: vacated,
    note: `考课下下：${off.name}削职为民、勒令回籍，十二季后候选复起。`,
  };
}
