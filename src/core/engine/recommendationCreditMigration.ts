/**
 * P2-① 旧档兼容：为无信用字段的官员补 0。
 * 不升 schemaVersion：纯可选字段缺省，与既有迁移链同批静默补齐。
 */
import type { GameState } from '../types/game';

export function migrateRecommendationCredit(state: GameState): void {
  const officials = state.officials;
  if (!officials || typeof officials !== 'object') return;
  for (const o of Object.values(officials)) {
    if (typeof o.recommendationCredit !== 'number' || !Number.isFinite(o.recommendationCredit)) {
      o.recommendationCredit = 0;
    }
  }
}
