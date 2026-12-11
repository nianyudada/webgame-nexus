/**
 * 宦官连续打压（2026-12-05 口径修订）
 *
 * 旧口径：`adjustFavor(state,'eunuch',负)` 隐式把 eunuchPressureStreak +1，
 * 导致普通廷议非议、好感自然波动都会累计，玩家无法预判。
 *
 * 新口径（用户确认版）：
 * - 计数只由【白名单打压动作】显式埋点：贬谪宦官 / 裁抑宦司 / 狱案坐罪宦官 / 取消宦官差遣。
 * - 每季最多累计 +1；狱案坐罪这类重动作一次 +2（重惩反馈更强）。
 * - 清零二选一：① 反向白名单（安抚 / 复用 / 授差遣）直接清零；
 *               ② 季末检查 turn - lastSuppressionTurn >= 2 自动断链。
 * - 阈值 3：未达阈值好感跌幅按 35% 生效，达到后全额；定性档位同步。
 * - 中旨（issueWarEdict）等直接写 favor/eventModifier 的路径不进入计数。
 *
 * 不新增独立 streak 字段，复用 GameState.eunuchPressureStreak。
 */
import { GameState } from '../types/game';

/** 达到该值后，宦官好感损失不再按 35% 折算 */
export const EUNUCH_PRESSURE_THRESHOLD = 3;
/** 未达阈值时的好感损失折算比例 */
export const EUNUCH_LOSS_FACTOR = 0.35;
/** 每季最多累计的打压层数（重动作例外见 HEAVY_DELTA） */
const PER_TURN_CAP = 1;
/** 狱案坐罪等重动作单次增量 */
const HEAVY_DELTA = 2;

export type SuppressionKind =
  | 'demote'        // 贬谪宦官
  | 'curb_bureau'   // 裁抑宦司
  | 'case'          // 狱案坐罪宦官（重动作 +2）
  | 'revoke_dispatch'; // 取消宦官差遣

export type AppeasementKind =
  | 'appease'       // 安抚
  | 'reuse'         // 复用
  | 'grant_dispatch'; // 授差遣

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 本季是否已记过打压（避免同季多动作刷满） */
function recordedThisTurn(state: GameState): boolean {
  return state.eunuchSuppressionTurn === state.turn;
}

/**
 * 白名单打压埋点。每季最多 +1，重动作一次 +2 且不受每季上限约束。
 * 直接写 favor / eventModifier 的路径（如中旨）不要调用本函数。
 */
export function noteEunuchSuppression(state: GameState, kind: SuppressionKind): void {
  const heavy = kind === 'case';
  if (!heavy && recordedThisTurn(state)) return;
  const current = isFiniteNumber(state.eunuchPressureStreak) ? state.eunuchPressureStreak! : 0;
  const add = heavy ? HEAVY_DELTA : PER_TURN_CAP;
  state.eunuchPressureStreak = Math.min(20, Math.max(0, current + add));
  state.eunuchSuppressionTurn = state.turn;
}

/**
 * 反向白名单：安抚 / 复用 / 授差遣，直接清零连续打压记录。
 */
export function noteEunuchAppeasement(state: GameState, _kind: AppeasementKind): void {
  state.eunuchPressureStreak = 0;
  state.eunuchSuppressionTurn = undefined;
}

/**
 * 季末断链：连续两个季度没有打压动作则清零。
 * 必须在 state.turn 推进【之前】调用（与 settleFactionStanceTrend 同口径）。
 */
export function settleEunuchSuppression(state: GameState): void {
  const last = state.eunuchSuppressionTurn;
  if (!isFiniteNumber(last)) return;
  if (state.turn - last >= 2) {
    state.eunuchPressureStreak = 0;
    state.eunuchSuppressionTurn = undefined;
  }
}

/** 读取当前档位对应的好感损失系数（供 adjustFavor 使用，只读不写 streak） */
export function eunuchLossFactor(state: GameState): number {
  const streak = isFiniteNumber(state.eunuchPressureStreak) ? state.eunuchPressureStreak! : 0;
  return streak >= EUNUCH_PRESSURE_THRESHOLD ? 1 : EUNUCH_LOSS_FACTOR;
}
