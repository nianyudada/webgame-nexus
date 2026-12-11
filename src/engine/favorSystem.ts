/**
 * 派系好感调整（2026-11-21；2026-12-05 口径修订）
 *
 * 宦官天然为皇帝家奴、爪牙，其"忠诚"（对皇帝好感 favor）与其他派系不同：
 * - 未遭持续打压时，好感损失按 35% 衰减（向上取整至少 1）。
 * - 白名单打压累计达阈值（3 季）后，按全额扣减——体现"除非持续打压"。
 *
 * 2026-12-05：streak 不再由本函数隐式自增/自减，改由 eunuchSuppression.ts
 * 的白名单埋点显式维护（noteEunuchSuppression / noteEunuchAppeasement）。
 * 普通廷议非议、中旨直接写 favor/eventModifier 均不计入，玩家可预判。
 *
 * 其他派系不受影响，按原样增减。
 */
import { FactionId, GameState } from '../types/game';
import { eunuchLossFactor, EUNUCH_PRESSURE_THRESHOLD } from './eunuchSuppression';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const PRESSURE_THRESHOLD = EUNUCH_PRESSURE_THRESHOLD;

/**
 * 调整某派系对皇帝的好感。
 * @param state 游戏状态（原地修改）
 * @param fid 派系
 * @param delta 好感变动（正为恩赏，负为打压）
 */
export function adjustFavor(state: GameState, fid: FactionId, delta: number): void {
  const f = state.factions[fid];
  if (!f) return;
  if (fid !== 'eunuch') {
    f.favor = clamp(f.favor + delta, 0, 100);
    return;
  }
  // 宦官特殊忠诚逻辑：只读 streak 决定折扣，不再在此处隐式改写计数
  let applied = delta;
  if (delta < 0) {
    const factor = eunuchLossFactor(state);
    if (factor < 1) applied = -Math.max(1, Math.round(Math.abs(delta) * factor));
    // 达到阈值：全额生效（白名单打压已持续 3 季）
  }
  f.favor = clamp(f.favor + applied, 0, 100);
}

/** 供 UI/终局显示的宦官忠诚定性（不露精确数字时可只取档位） */
export function eunuchLoyaltyLabel(state: GameState): string {
  const favor = state.factions.eunuch?.favor ?? 75;
  if (favor >= 80) return '腹心股肱';
  if (favor >= 60) return '恭谨效命';
  if (favor >= 40) return '渐生怨望';
  if (favor >= 20) return '离心离德';
  return '羁縻难制';
}

/**
 * 宦官连续裁抑档位（2026-12-05：读取白名单埋点累计，不再由好感变动推导）：
 * - 白名单打压动作累计层数，满三层后跌幅不再折算。
 */
export function eunuchPressureLabel(state: GameState): string {
  const streak = state.eunuchPressureStreak ?? 0;
  if (streak <= 0) return '未遭裁抑';
  if (streak < PRESSURE_THRESHOLD) return '裁抑渐积';
  return '积怨已深';
}

/** 与档位配套的规则说明，供卷宗/岁计提示玩家预判代价。 */
export function eunuchPressureHint(state: GameState): string {
  const streak = state.eunuchPressureStreak ?? 0;
  if (streak <= 0) return '安抚或复用可消解裁抑记录';
  if (streak < PRESSURE_THRESHOLD) return '白名单裁抑再积则好感损失转为全额';
  return '此后裁抑皆全额生效，安抚、复用可清零';
}
