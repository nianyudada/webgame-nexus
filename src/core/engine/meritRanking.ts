/**
 * v2.5：三军战功候补功绩排序真相源。
 *
 * 设计要点：
 * - 武官不经科举，来源是"三军战功"（积功士卒）；功绩以武略为主、边患压力为辅；
 * - 与科举一样只作定性等第展示（首功/次功/积功），不暴露精确分值；
 * - 滚动榜：候补进出时用当前在册的候补重新排序分等，不固化名次；
 * - 纯计算：派生分值只用已生成的武略与边患压力，不消费 rng、不改存档数值。
 */

export type MeritTier = '首功' | '次功' | '积功';

export interface RankedMerit {
  id: string;
  name: string;
  rank: number;
  tier: MeritTier;
}

/** 功绩分 = 武略×0.7 + min(30, 边患压力×0.3)；输入均为已有值，零 rng。 */
export function deriveMeritScore(military: number, frontierPressure: number): number {
  const pressure = Math.max(0, Math.min(100, frontierPressure));
  return Math.round(military * 0.7 + Math.min(30, pressure * 0.3));
}

/**
 * 滚动榜内分等：前 ceil(total/3) 为首功，累计到 ceil(total×2/3) 为次功，其余积功。
 * 1人→首功；2人→首功/次功；3人→首功/次功/积功。
 */
export function meritTierForRank(rank: number, total: number): MeritTier {
  if (total <= 0) return '积功';
  const firstCut = Math.max(1, Math.ceil(total / 3));
  const secondCut = Math.max(firstCut + 1, Math.ceil((total * 2) / 3));
  if (rank <= firstCut) return '首功';
  if (rank <= secondCut) return '次功';
  return '积功';
}

/**
 * 对当前在册的三军战功候补按功绩分降序排名并赋予等第。
 * 同分按武略高者优先、再按入参原序，不引入随机。
 */
export function rankMeritCandidates<
  T extends { id: string; name: string; military: number; meritScore?: number }
>(candidates: T[]): RankedMerit[] {
  return candidates
    .map((c, index) => ({ c, index }))
    .sort((a, b) => {
      const sa = a.c.meritScore ?? deriveMeritScore(a.c.military, 0);
      const sb = b.c.meritScore ?? deriveMeritScore(b.c.military, 0);
      return sb - sa || b.c.military - a.c.military || a.index - b.index;
    })
    .map(({ c }, rankIndex) => {
      const rank = rankIndex + 1;
      return { id: c.id, name: c.name, rank, tier: meritTierForRank(rank, candidates.length) };
    });
}

/**
 * v2.6 第13批：入池固化档位——新候选与在册候选合榜，取新候选在榜中的档位写回存档。
 * 此后该员档位终身固定、不随候补进出重排；旧档无固化档位者才走滚动榜。
 * 纯计算、零 rng。
 */
export function tierForNewEntrant<T extends { id: string; military: number; meritScore?: number }>(
  entrant: T,
  incumbents: T[]
): MeritTier {
  const all = [...incumbents, entrant].map((c) => ({ ...c, name: (c as { name?: string }).name ?? '' }));
  const ranked = rankMeritCandidates(all);
  return ranked.find((r) => r.id === entrant.id)?.tier ?? '积功';
}

/**
 * 展示取档：优先读固化档位；旧档（无固化）按在册滚动榜派生。
 */
export function displayMeritTier<
  T extends { id: string; name: string; military: number; meritScore?: number; meritTier?: MeritTier }
>(candidates: T[]): RankedMerit[] {
  const ranked = rankMeritCandidates(candidates.map((c) => ({ ...c, name: (c as { name?: string }).name ?? '' })));
  return ranked.map((r) => {
    const fixed = candidates.find((c) => c.id === r.id)?.meritTier;
    return fixed ? { ...r, tier: fixed } : r;
  });
}
