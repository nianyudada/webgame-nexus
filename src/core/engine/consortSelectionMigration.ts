/**
 * 2026-12-04：旧档立后折修复。
 * 旧版把「册立后妃」折路由到宣政殿，而分组册立 UI 只在紫宸殿的 MemorialDesk，
 * 且旧折可能缺失 consortSelectionGroups，导致进殿后无任何可点按钮、后宫软锁。
 * 本迁移按 rngSeed 确定性重建候选组，不升 schemaVersion（纯可选字段补齐）。
 */
import type { GameState } from '../types/game';
import { SeededRng } from './rng';
import { generateConsortSelectionGroups } from './accessionEvents';
import { collectAllUsedNames } from './namePool';

export function migrateConsortSelection(state: GameState): void {
  if (!Array.isArray(state.memorials)) return;
  for (const m of state.memorials) {
    if (m.resolved || m.kind !== 'accession_consorts') continue;
    const groups = m.consortSelectionGroups;
    const valid = Array.isArray(groups) && groups.length > 0 &&
      groups.every((g) => Array.isArray(g.candidates) && g.candidates.length > 0);
    if (valid) continue;
    const rng = new SeededRng((state.rngSeed || 1) ^ 0x5f3a9c);
    m.consortSelectionGroups = generateConsortSelectionGroups(rng, collectAllUsedNames(state), state.emperor?.surname);
    // 分组走专用 UI，choices 必须为空，避免紫宸殿误渲染空按钮区。
    m.choices = [];
  }
}
