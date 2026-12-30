/**
 * 上上待擢全链补齐（用户定稿第二批，第三批第 2 点放宽层级上限）
 *
 * 凡某阙无现职池（待制／候补名录）合例实授、也无权署兜底人选，须抽调在岗官升补时，
 * 不再让原岗悬空、一路链式出阙，而是严格沿升迁路线逐级反查前驱：
 * - 升官（跨品级下一迁）：只认最近一次考课上上待擢者补入；
 * - 迁重（同秩路线下一节点）：按正常迁重考课要求，上中可补、上上优先；
 * - 抽走该在岗官后，其原岗继续反查，只要下一级有合适的待擢官员就一直联动补齐，
 *   不设中央／道级／州府／县级的层级上限；
 * - 末端由无现职候补（如翰林院翰林／待制）补入即终止，不再向下派生新阙。
 *
 * 全程纯读推导、确定性排序、零主 RNG 消费，旧档无感。
 */
import type { GameState, Official } from '../types/game';
import { eligibleCandidatesForOffice, nextLowerGradeCandidates } from './nominationSystem';
import { classifyMove } from './promotionRules';
import { appraisalRank } from './governanceAppraisal';
import { candidatePinGrade } from './officialOrigin';
import { isStationInWar } from './retirementRules';

export interface VacancyBackfillStep {
  /** 被补齐的阙 */
  officeId: string;
  /** 补入该阙的官员 */
  candidateId: string;
  candidateName: string;
  /** 升官（须上上）／同秩迁重（上中可补）／无现职候补补入终止 */
  kind: 'promotion' | 'lateral_heavier' | 'reserve_fill';
}

/**
 * 给定「顶端抽调候选」，规划其牵动的全链补齐落位序列（不含顶端本身，顶端由荐举折裁决先行落位）。
 * 序列从顶端候选腾出的原岗开始，逐级反查前驱，只要下一级有合适待擢官员就一直联动，
 * 末端由无现职候补补入即终止。
 */
export function planVacancyBackfillChain(
  state: GameState,
  topOfficeId: string,
  topCandidateId: string,
): VacancyBackfillStep[] {
  void topOfficeId; // 不设层级上限：中央、道级、州府、县级一律联动补齐
  const top = state.officials[topCandidateId];
  if (!top || !top.officeId) return [];
  const chain: VacancyBackfillStep[] = [];
  const visited = new Set<string>([topOfficeId]);
  let vacated: string | null = top.officeId;
  while (vacated && !visited.has(vacated)) {
    const target: string = vacated;
    visited.add(target);
    // 1) 严格沿升迁路线逐级反查前驱：升官须上上、迁重上中可补且上上优先
    const lower: Official[] = nextLowerGradeCandidates(state, target, false)
      .filter((o) => {
        if (isStationInWar(state, o)) return false; // 战地锁定官豁免本轮抽调
        const mv = classifyMove(o, target, state);
        const rank = appraisalRank(o);
        if (mv === 'promotion') return rank >= 4;       // 升官须最近一次考课上上
        if (mv === 'lateral_heavier') return rank >= 3; // 迁重按正常考课要求，上中可补
        return false;
      })
      .sort((a, b) => appraisalRank(b) - appraisalRank(a)
        || candidatePinGrade(a, state) - candidatePinGrade(b, state)
        || a.id.localeCompare(b.id));
    if (lower.length > 0) {
      const pick: Official = lower[0];
      chain.push({
        officeId: target,
        candidateId: pick.id,
        candidateName: pick.name,
        kind: classifyMove(pick, target, state) === 'lateral_heavier' ? 'lateral_heavier' : 'promotion',
      });
      vacated = pick.officeId; // 该在岗官被抽走，腾出其原岗继续反查
      continue;
    }
    // 2) 无上上待擢前驱：末端由无现职候补（翰林院翰林／待制等）补入即终止，不再派生新阙
    const reserve: Official[] = eligibleCandidatesForOffice(state, target, false, false)
      .filter((o) => o.status !== 'active' || !o.officeId)
      .sort((a, b) => candidatePinGrade(a, state) - candidatePinGrade(b, state)
        || appraisalRank(b) - appraisalRank(a)
        || a.id.localeCompare(b.id));
    if (reserve.length > 0) {
      chain.push({
        officeId: target,
        candidateId: reserve[0].id,
        candidateName: reserve[0].name,
        kind: 'reserve_fill',
      });
    }
    break;
  }
  return chain;
}
