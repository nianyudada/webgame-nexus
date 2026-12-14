/**
 * 禁军营伍风气（2026-12-05 军政外交线第②块）
 *
 * 三档：重军纪 disciplined / 尚游嬉 idle / 勋贵子弟充斥 nobleCrowded。
 * 由校阅、宿卫贪腐、恩荫流入缓慢漂移；内部漂移分不展示。
 *
 * 硬边界：
 * - 独立 P2 开关 P2_FLAGS.barrackMood；关闭时生成、漂移、修正、展示、校验全部短路；
 * - 全部修正走 clampP2Modifier 新通道，只改校阅士气收益、禁军实战倍率、宫城安全分；
 * - 不改兵额基数、不改原有安全判定阈值、不改派系好感/皇权；
 * - 随机漂移不用随机数（纯信号 + 慢变量），AB 可复现。
 */
import { GameState, ImperialGuardState } from '../types/game';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';
import { eunuchGuardSecuritySource } from './factionEntrenchment';

export type BarrackMood = 'disciplined' | 'idle' | 'nobleCrowded';

const DRIFT_MIN = -6;
const DRIFT_MAX = 6;
/** 校阅一次向"重军纪"推进的档数 */
const DRILL_STEP = 2;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 旧档/新档缺字段时补建：按初始士气派生中性偏严整，不消耗随机数。关闭开关时不写字段。 */
export function ensureBarrackMood(guard: ImperialGuardState): BarrackMood | undefined {
  if (!P2_FLAGS.barrackMood) return undefined;
  if (guard.barrackMood) return guard.barrackMood;
  const mood: BarrackMood = guard.morale >= 68 ? 'disciplined' : 'idle';
  guard.barrackMood = mood;
  return mood;
}

/** 校阅埋点：向"重军纪"缓慢漂移；关闭开关或刚补建时同样生效。 */
export function noteBarrackDrill(state: GameState): void {
  if (!P2_FLAGS.barrackMood || !state.imperialGuard) return;
  ensureBarrackMood(state.imperialGuard);
  state.imperialGuard.barrackDrift = clamp(
    (state.imperialGuard.barrackDrift ?? 0) - DRILL_STEP, DRIFT_MIN, DRIFT_MAX
  );
  reconcileMood(state.imperialGuard, state);
}

/** 停阅/武备懈怠埋点：向"尚游嬉"推进一格；关闭开关时短路。 */
export function noteBarrackIdleness(state: GameState): void {
  if (!P2_FLAGS.barrackMood || !state.imperialGuard) return;
  ensureBarrackMood(state.imperialGuard);
  state.imperialGuard.barrackDrift = clamp(
    (state.imperialGuard.barrackDrift ?? 0) + DRILL_STEP, DRIFT_MIN, DRIFT_MAX
  );
  reconcileMood(state.imperialGuard, state);
}

/** 勋贵信号：殿前司现任出自勋贵，或勋贵好感偏高。只读，不改好感。 */
function aristocratSignal(state: GameState): boolean {
  const holderId = state.centralOffices.dianqiansi?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  return holder?.faction === 'xungui' || (state.factions.xungui?.favor ?? 0) >= 65;
}

/** 由漂移分与当季信号落档；中间地带维持原档（滞回），避免频繁跳变。 */
function reconcileMood(guard: ImperialGuardState, state: GameState): void {
  const drift = guard.barrackDrift ?? 0;
  if (drift <= -3) guard.barrackMood = 'disciplined';
  else if (drift >= 3) guard.barrackMood = aristocratSignal(state) ? 'nobleCrowded' : 'idle';
  // 中间地带保持原档
}

/**
 * 季末推进：宿卫贪腐、久不校阅、勋贵恩荫各推一格；无 signal 时漂移分向 0 缓慢回落。
 * 纯信号驱动，不掷骰、不消耗 RNG。
 */
export function advanceBarrackMood(state: GameState): void {
  if (!P2_FLAGS.barrackMood || !state.imperialGuard) return;
  const guard = state.imperialGuard;
  const mood = ensureBarrackMood(guard);
  let drift = guard.barrackDrift ?? 0;

  const suweiId = state.centralOffices.suwei_taijian?.holderId;
  const suwei = suweiId ? state.officials[suweiId] : undefined;
  const corruptGate = Boolean(suwei && suwei.corruption >= 55);
  const idleGate = mood === 'idle';
  const nobleGate = aristocratSignal(state);

  if (corruptGate || idleGate || nobleGate) {
    drift += 1;
  } else if (drift > 0) {
    drift -= 1;
  } else if (drift < 0) {
    drift += 1;
  }
  guard.barrackDrift = clamp(drift, DRIFT_MIN, DRIFT_MAX);
  reconcileMood(guard, state);
}

/** 校阅士气收益修正（叠到原有 +8 上，不改兵额补员）。 */
export function barrackDrillModifier(state: GameState): number {
  if (!P2_FLAGS.barrackMood) return 0;
  const mood = state.imperialGuard?.barrackMood;
  if (mood === 'disciplined') return 1;
  if (mood === 'idle') return -1;
  if (mood === 'nobleCrowded') return -2;
  return 0;
}

/** 禁军实战倍率修正（只作用于禁军出征的战力总分）。 */
export function barrackCombatModifier(state: GameState): number {
  if (!P2_FLAGS.barrackMood) return 0;
  const mood = state.imperialGuard?.barrackMood;
  if (mood === 'disciplined') return 0.03;
  if (mood === 'idle') return -0.03;
  if (mood === 'nobleCrowded') return -0.05;
  return 0;
}

/** 宫城安全分修正（不动阈值常量，只在算分末端小幅加减）。 */
export function barrackSecurityModifier(state: GameState): number {
  if (!P2_FLAGS.barrackMood) return 0;
  const mood = state.imperialGuard?.barrackMood;
  if (mood === 'disciplined') return 2;
  if (mood === 'idle') return -2;
  if (mood === 'nobleCrowded') return -3;
  return 0;
}

/** 三个落点统一经 clampP2Modifier 收口。 */
export function clampedBarrackDrill(state: GameState): number {
  return Math.round(clampP2Modifier('guardDrill', barrackDrillModifier(state)));
}
export function clampedBarrackCombat(state: GameState): number {
  return clampP2Modifier('guardCombat', barrackCombatModifier(state));
}
export function clampedBarrackSecurity(state: GameState): number {
  // 宦官坐大压低宫城安全，与营伍风气一并经 guardSecurity 通道钳位。
  return Math.round(clampP2Modifier('guardSecurity', barrackSecurityModifier(state), eunuchGuardSecuritySource(state)));
}

/** 定性档位文案，不露内部漂移分。 */
export function barrackMoodLabel(mood: BarrackMood | undefined): string {
  if (!mood) return '军伍如常';
  if (mood === 'disciplined') return '军纪严整';
  if (mood === 'idle') return '习于游嬉';
  return '勋贵子弟充斥';
}
