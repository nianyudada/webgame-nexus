/**
 * v2.5：科举当榜排名真相源。
 *
 * 设计要点：
 * - 排名只看吏治（admin）——科举以才学取士，武略不入榜、贪腐建官时虽已定但科场不知；
 * - 只在本榜内部排序，每科都有本科的一甲/二甲/三甲，不跨科累积；
 * - 纯计算：对已生成的 admin 排序，不消费任何 rng，不改变任何存档数值，旧档无字段走兜底。
 */

export type KejuTier = '一甲' | '二甲' | '三甲';

export interface RankedAdmitted {
  id: string;
  name: string;
  faction: string;
  isCommoner: boolean;
  rank: number;
  tier: KejuTier;
}

/**
 * 按名额比例划分等第：
 * - 一甲 = ceil(名额/4)：3人→1、4人→1、6人→2
 * - 二甲 = 累计到 ceil(名额×2/3)：3人→累计2、4人→累计3、6人→累计4
 * - 其余为三甲：3人→1、4人→1、6人→2
 * 即 3→1/1/1，4→1/2/1，6→2/2/2。
 */
export function kejuTierForRank(rank: number, total: number): KejuTier {
  if (total <= 0) return '三甲';
  const firstCut = Math.max(1, Math.ceil(total / 4));
  const secondCut = Math.max(firstCut + 1, Math.ceil((total * 2) / 3));
  if (rank <= firstCut) return '一甲';
  if (rank <= secondCut) return '二甲';
  return '三甲';
}

/**
 * 对本榜进士按吏治降序排名并赋予等第。
 * 入参携带 admin 但输出不含 admin（避免向玩家暴露精确数值）。
 * 同分按入榜原序稳定排列，不引入额外随机。
 */
export function rankKejuAdmitted<T extends { id: string; name: string; faction: string; isCommoner: boolean; admin: number }>(
  candidates: T[]
): RankedAdmitted[] {
  return candidates
    .map((c, index) => ({ c, index }))
    .sort((a, b) => b.c.admin - a.c.admin || a.index - b.index)
    .map(({ c }, rankIndex) => {
      const rank = rankIndex + 1;
      return {
        id: c.id,
        name: c.name,
        faction: c.faction,
        isCommoner: c.isCommoner,
        rank,
        tier: kejuTierForRank(rank, candidates.length),
      };
    });
}
