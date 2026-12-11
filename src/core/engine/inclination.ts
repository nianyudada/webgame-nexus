/**
 * 异族亲我倾向（2026-12-05 军政外交线第③块）
 *
 * 与原有 hawkPower / dovePower / rulingFaction（战和维度）正交：
 * - "鹰派但亲我"（愿交易、对外强硬）与"鸽派但厌我"（主和内厌、不乐互市朝贡）都可成立；
 * - 连续区间 0-100（50 中性），隐藏，不直接展示给玩家。
 *
 * 硬边界：
 * - 独立 P2 开关 P2_FLAGS.proOurInclination；关闭时不生成、不扰动、三处修正为 0、不校验；
 * - 只负责：朝贡成色、开市门槛、背盟基础概率；
 * - 不碰 threatLevel / pressure / 派系 favor / 皇权，不改原有战和变量与阈值常量；
 * - 扰动不掷骰（纯事件埋点），全部修正走 clampP2Modifier 新通道收口。
 */
import { DiplomacyState, FrontierFactionId, GameState } from '../types/game';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';

export const INCLINATION_NEUTRAL = 50;
const INCLINATION_MIN = 0;
const INCLINATION_MAX = 100;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 旧档/新档缺字段时补中性 50；关闭开关时不写字段。 */
export function ensureInclination(d: DiplomacyState): number | undefined {
  if (!P2_FLAGS.proOurInclination) return undefined;
  if (typeof d.proOurInclination === 'number') return d.proOurInclination;
  d.proOurInclination = INCLINATION_NEUTRAL;
  return INCLINATION_NEUTRAL;
}

/** 事件埋点：和亲/互市/离间/边将擅杀双向扰动；只写本字段，不碰旧外交变量。 */
export function nudgeInclination(state: GameState, fid: FrontierFactionId, delta: number): void {
  if (!P2_FLAGS.proOurInclination) return;
  const d = state.diplomacy[fid];
  if (!d) return;
  const cur = ensureInclination(d) ?? INCLINATION_NEUTRAL;
  d.proOurInclination = clamp(cur + delta, INCLINATION_MIN, INCLINATION_MAX);
}

/** 三个落点的原始修正（相对中性点的偏移）。 */
function inclinationOffset(state: GameState, fid: FrontierFactionId): number {
  if (!P2_FLAGS.proOurInclination) return 0;
  const v = state.diplomacy[fid]?.proOurInclination;
  if (typeof v !== 'number') return 0;
  return v - INCLINATION_NEUTRAL;
}

/** 朝贡成色倍率修正：亲我则回赐所得略丰，厌我则略薄。 */
export function tributeQualityModifier(state: GameState, fid: FrontierFactionId): number {
  return inclinationOffset(state, fid) / 100 * 0.3; // ±0.15 原始，交给 clamp 再收口
}

/** 开市门槛修正：亲我则门槛略降，厌我则升高。作用于盟约门槛（整数档）。 */
export function marketThresholdModifier(state: GameState, fid: FrontierFactionId): number {
  return -inclinationOffset(state, fid) / 10; // ±5 原始，交给 clamp 再收口
}

/** 背盟基础概率修正：亲我则概率略降，厌我则升高。 */
export function breachChanceModifier(state: GameState, fid: FrontierFactionId): number {
  return -inclinationOffset(state, fid) / 100 * 0.02; // ±0.01 原始
}

/** 三处统一经 clampP2Modifier 收口。 */
export function clampedTributeQuality(state: GameState, fid: FrontierFactionId): number {
  return clampP2Modifier('tributeQuality', tributeQualityModifier(state, fid));
}
export function clampedMarketThreshold(state: GameState, fid: FrontierFactionId): number {
  return Math.round(clampP2Modifier('marketThreshold', marketThresholdModifier(state, fid)));
}
export function clampedBreachChance(state: GameState, fid: FrontierFactionId): number {
  return clampP2Modifier('breachChance', breachChanceModifier(state, fid));
}

/** 只读定性提示，供编年/卷宗旁白，不露数值。 */
export function inclinationWhisper(state: GameState, fid: FrontierFactionId): string | undefined {
  if (!P2_FLAGS.proOurInclination) return undefined;
  const v = state.diplomacy[fid]?.proOurInclination;
  if (typeof v !== 'number') return undefined;
  if (v >= 70) return '其国中亲我之议颇盛';
  if (v >= 58) return '边上传言其部落渐有亲我之意';
  if (v <= 30) return '其国中厌我之声甚嚣';
  if (v <= 42) return '其部落对我颇有戒心';
  return undefined;
}
