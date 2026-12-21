import type { GameState } from '../types/game';

/**
 * 玩家动作的「每季一次」通用节流（2026-12-10）。
 * 编码格式 `${turn}:${action}[:${scope}]`，换季由 settleTurnScopedActions 清理，
 * 避免旧季台账无限增长。旧字段 warVetoLockedTargets / tuntianDeployVetoLockedKeys
 * 仍保留兼容，但新增动作统一写入 turnScopedActions。
 */
export type TurnScopedAction =
  | 'commercial_tax'
  | 'extra_levy'
  | 'green_sprout'
  | 'confiscate_corruption'
  | 'expand_keju'
  | 'expand_wuke'  // v2.9 武恩科：每季一次
  | 'designate_heir'
  | 'educate_child'
  | 'county_investigation'
  | 'war_veto'
  | 'tuntian_deploy_veto'
  | 'recruit';

export function turnActionKey(turn: number, action: TurnScopedAction, scope?: string): string {
  return scope ? `${turn}:${action}:${scope}` : `${turn}:${action}`;
}

/** 该动作本季是否已用过（旧档缺省为空即未用过） */
export function isTurnActionUsed(state: GameState, key: string): boolean {
  return (state.turnScopedActions ?? []).includes(key);
}

/** 组件层便捷判断：某动作（可选作用域）本季是否已用过 */
export function turnActionUsed(state: GameState, action: TurnScopedAction, scope?: string): boolean {
  return isTurnActionUsed(state, turnActionKey(state.turn, action, scope));
}

/** 成功执行后落账；重复写入不会扩张台账 */
export function markTurnAction(state: GameState, key: string): void {
  const list = state.turnScopedActions ?? [];
  if (!list.includes(key)) state.turnScopedActions = [...list, key];
}

/** 换季清理：只保留当前季条目 */
export function settleTurnScopedActions(state: GameState): void {
  const prefix = `${state.turn}:`;
  state.turnScopedActions = (state.turnScopedActions ?? []).filter((k) => k.startsWith(prefix));
}
