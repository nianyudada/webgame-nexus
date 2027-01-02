/**
 * 殿前司直属禁军
 *
 * 禁军此前只作为京畿道兵种出现，殿前司无独立兵额。本模块给殿前司建立独立兵籍：
 * - 可校阅（士气/兵额增长）、可与京畿道互调兵额
 * - 出征时以 armySource='guard' 进入战力计算，不再借京畿道名义
 * - 旧存档缺 imperialGuard 字段时按初始额补建，不改变 schema 版本。
 */
import { GameState, ImperialGuardState } from '../types/game';
import {
  clampedBarrackSecurity, clampedBarrackDrill, ensureBarrackMood,
} from './barrackMood';

export const GUARD_INITIAL_TROOPS = 26000;
export const GUARD_MAX_TROOPS = 36000;
export const GUARD_MIN_TROOPS = 6000;
/** 京畿道守备下限：调兵入禁军时不得抽空京畿 */
export const JINGJI_MIN_TROOPS = 8000;
/** 每次调拨定额 */
export const GUARD_TRANSFER_BATCH = 2000;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 缺字段按初始额补建 */
export function ensureImperialGuard(state: GameState): ImperialGuardState {
  if (!state.imperialGuard) {
    state.imperialGuard = { troops: GUARD_INITIAL_TROOPS, morale: 74 };
  }
  // 第5项②：开关关闭时不补建、不漂移；开启时缺字段按士气派生档位
  ensureBarrackMood(state.imperialGuard);
  return state.imperialGuard;
}

/** 士气定性档位（不向玩家暴露精确数值以外的内部计算） */
export function guardMoraleLabel(morale: number): string {
  if (morale >= 85) return '锐盛';
  if (morale >= 70) return '整肃';
  if (morale >= 50) return '平平';
  if (morale >= 30) return '疲沓';
  return '涣散';
}

/** 宫城安全档位：供 UI 叙述，不出示精确数值 */
export function palaceSecurityLabel(score: number): string {
  if (score >= 80) return '磐石';
  if (score >= 62) return '谨严';
  if (score >= 45) return '疏虞';
  if (score >= 28) return '可危';
  return '累卵';
}

/**
 * 宫城安全（0-100）：由禁军兵额（40）、士气（30）、三职在任（30，宿卫太监操守加权）共同决定。
 * 宿卫轮值此前只是只读展示，本函数让它真实接入宫变风险与终局军政分。
 * - 管兵（殿前司）、管门（宿卫太监）、监军（监军督公）三职缺一则相应分归零
 * - 宿卫太监贪鄙则"管门"分打折扣，垄断宫门而操守不修即为宫变第一关失守。
 */
export function computePalaceSecurity(state: GameState): number {
  const guard = ensureImperialGuard(state);
  const troopsScore = clamp(((guard.troops - GUARD_MIN_TROOPS) / (GUARD_MAX_TROOPS - GUARD_MIN_TROOPS)) * 40, 0, 40);
  const moraleScore = clamp(guard.morale * 0.3, 0, 30);

  const holderIds = {
    dianqiansi: state.centralOffices.dianqiansi?.holderId,
    suwei_taijian: state.centralOffices.suwei_taijian?.holderId,
    jianjun_dugong: state.centralOffices.jianjun_dugong?.holderId,
  };
  const suwei = holderIds.suwei_taijian ? state.officials[holderIds.suwei_taijian] : undefined;
  // 操守越好，管门分越足（0.7~1.0）；无宿卫太监则管门分全失
  const doorIntegrity = suwei ? 1 - clamp(suwei.corruption / 100, 0, 0.3) : 0;
  let dutyScore = 0;
  if (holderIds.dianqiansi) dutyScore += 10;
  dutyScore += 10 * doorIntegrity;
  if (holderIds.jianjun_dugong) dutyScore += 10;

  // 第5项②：营伍风气只改算分末端，不触碰 40/30/30 的权重与任何安全阈值常量
  const moodScore = clampedBarrackSecurity(state);
  return clamp(Math.round(troopsScore + moraleScore + dutyScore) + moodScore, 0, 100);
}

/** 实时重算并写回宫城安全：任免、校阅、调兵后即刻生效，不必等到季末 */
export function refreshPalaceSecurity(state: GameState): number {
  state.palaceSecurity = computePalaceSecurity(state);
  return state.palaceSecurity;
}

/**
 * 宿卫三职口径：
 * 管兵＝殿前司都指挥使；管门＝宿卫太监；监军＝监军督公。
 * 另设缉察＝提举皇城司，与宿卫三职分权，不得合于一人（见下方 guardDutyConflict）。
 * 宫城安全按前三职在任与否计分，缉察职不重复计分。
 */
export const GUARD_DUTY_ROLES: { officeId: 'dianqiansi' | 'suwei_taijian' | 'jianjun_dugong' | 'chenghuangsi'; role: string }[] = [
  { officeId: 'dianqiansi', role: '管兵' },
  { officeId: 'suwei_taijian', role: '管门' },
  { officeId: 'jianjun_dugong', role: '监军' },
  { officeId: 'chenghuangsi', role: '缉察' },
];

/**
 * "一管门、一管兵、一缉察"任免分权校验：殿前司（兵）、宿卫太监（门）、提举皇城司（缉察）不得合于一人。
 * 返回冲突说明，无冲突返回 null。
 */
export function guardDutyConflict(state: GameState, officeId: string, candidateId: string): string | null {
  const conflicting: Record<string, string[]> = {
    dianqiansi: ['suwei_taijian', 'chenghuangsi'],
    suwei_taijian: ['dianqiansi', 'chenghuangsi'],
    chenghuangsi: ['dianqiansi', 'suwei_taijian'],
  };
  const others = conflicting[officeId];
  if (!others) return null;
  const candidate = state.officials[candidateId];
  const candidateCurrent = candidate?.officeId;
  for (const other of others) {
    const otherHolder = other === 'chenghuangsi'
      ? state.intelligence?.chiefId
      : state.centralOffices[other as 'dianqiansi' | 'suwei_taijian']?.holderId;
    if (otherHolder === candidateId || candidateCurrent === other) {
      return `祖制「一管门、一管兵、一缉察」分权：${candidate?.name ?? '该员'}已掌他职，不得再兼此任。`;
    }
  }
  return null;
}

/** 校阅：士气上升、少量补员；返回是否实际发生变化。第5项②：士气收益受营伍风气小幅修正，兵额补员不变。 */
export function drillImperialGuard(guard: ImperialGuardState, state?: GameState): boolean {
  const beforeMorale = guard.morale;
  const beforeTroops = guard.troops;
  const moodBonus = state ? clampedBarrackDrill(state) : 0;
  guard.morale = Math.min(100, guard.morale + Math.max(1, 8 + moodBonus));
  guard.troops = Math.min(GUARD_MAX_TROOPS, guard.troops + 400);
  return guard.morale !== beforeMorale || guard.troops !== beforeTroops;
}

/** 京畿道 → 殿前司调兵 */
export function transferToGuard(state: GameState, amount = GUARD_TRANSFER_BATCH): boolean {
  const guard = ensureImperialGuard(state);
  const jingji = state.daos.jingji;
  if (!jingji || jingji.troops - amount < JINGJI_MIN_TROOPS) return false;
  if (guard.troops + amount > GUARD_MAX_TROOPS) return false;
  jingji.troops -= amount;
  guard.troops += amount;
  return true;
}

/** 殿前司 → 京畿道归建 */
export function transferFromGuard(state: GameState, amount = GUARD_TRANSFER_BATCH): boolean {
  const guard = ensureImperialGuard(state);
  const jingji = state.daos.jingji;
  if (!jingji || guard.troops - amount < GUARD_MIN_TROOPS) return false;
  guard.troops -= amount;
  jingji.troops += amount;
  return true;
}
