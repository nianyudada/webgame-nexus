/**
 * 官员实际办事能力（2026-12-10）
 *
 * 背景：retainedPastRetirement 原注释写「隐性降效」，但此前只在致仕请辞门控里读取，
 * 挽留超龄的老臣除了不再请辞之外毫无代价。本模块把「挽留年数」折算成办事能力折损，
 * 供六部效率、司农寺、县级快照统一取用，兑现「年高体衰、阻塞后进，衙门效能暗中衰减」的既定文案。
 *
 * 设计约束：
 * - 纯函数，不写 state、不掷骰（固定种子下 RNG 零漂移）
 * - 不改 Official.admin / military 本体，避免与考课评分重复计能力
 * - 旧档缺省 retainedPastRetirement 时折算为 0，无需升 schemaVersion
 */
import { Official } from '../types/game';

/** 挽留超龄的隐性降效：每多留一年折 3 点办事能力，封顶 12 点。 */
export function retentionPenalty(off: Official | null | undefined): number {
  const years = off?.retainedPastRetirement ?? 0;
  if (years <= 0) return 0;
  return Math.min(12, years * 3);
}

export interface EffectiveStats {
  admin: number;
  military: number;
  prestige: number;
  corruption: number;
}

/** 取官员用于「办事」的实效属性：挽留只压能力，不增操守。 */
export function effectiveStats(off: Official): EffectiveStats {
  const p = retentionPenalty(off);
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return {
    admin: clamp((off.admin ?? 50) - p),
    military: clamp((off.military ?? 50) - p),
    prestige: clamp((off.prestige ?? 50) - Math.round(p / 2)),
    corruption: off.corruption ?? 0,
  };
}
