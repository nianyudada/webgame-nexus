/**
 * 官员实际办事能力
 *
 * 背景：retainedPastRetirement 原注释写「隐性降效」，但此前只在致仕请辞门控里读取
 * 挽留超龄的老臣除了不再请辞之外毫无代价。本模块把「挽留年数」折算成办事能力折损
 * 供六部效率、司农寺、县级快照统一取用，兑现「年高体衰、阻塞后进，衙门效能暗中衰减」的既定文案。
 *
 * 设计约束：
 * - 纯函数，不写 state、不掷骰（固定种子下 RNG 零漂移）
 * - 不改 Official.admin / military 本体，避免与考课评分重复计能力
 * - 旧档缺省 retainedPastRetirement 时折算为无衰减，无需升 schemaVersion
 */
import { Official } from '../types/game';

/**
 * 挽留超龄的才干衰减系数（用户定《官制总叙》）：
 * - 未挽留：原样（1）
 * - 挽留未满一年：属性降至原本九成（0.9）
 * - 挽留满一年以上：属性降至原本八成（0.8）
 * 挽留最多延缓两年，故 retainedPastRetirement 封顶 2，系数最低 0.8。
 */
export function retentionRatio(off: Official | null | undefined): number {
  const years = off?.retainedPastRetirement ?? 0;
  if (years <= 0) return 1;
  return years === 1 ? 0.9 : 0.8;
}

/** 兼容旧引用：按九成/八成折算对应的办事能力点数折损（非固定点数）。 */
export function retentionPenalty(off: Official | null | undefined): number {
  const ratio = retentionRatio(off);
  if (ratio === 1) return 0;
  return Math.round((off?.admin ?? 50) * (1 - ratio));
}

export interface EffectiveStats {
  admin: number;
  military: number;
  prestige: number;
  corruption: number;
}

/** 取官员用于「办事」的实效属性：挽留按比例压才干，不增操守。 */
export function effectiveStats(off: Official): EffectiveStats {
  const r = retentionRatio(off);
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return {
    admin: clamp(Math.round((off.admin ?? 50) * r)),
    military: clamp(Math.round((off.military ?? 50) * r)),
    prestige: clamp(Math.round((off.prestige ?? 50) * r)),
    corruption: off.corruption ?? 0,
  };
}
