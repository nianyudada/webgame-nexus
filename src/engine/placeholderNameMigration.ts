/**
 * 2026-12-04：旧档占位名修补。
 * 旧档后妃"某氏"、外戚"X某/X氏"、宗室出生未钦名残留的占位名，统一改成真名，
 * 姓沿原占位名首字（后妃/外戚）或国姓（宗室），名取古风池，全局去重。
 * 不升 schemaVersion：纯字段值修补，读档时静默迁移。
 */
import type { GameState } from '../types/game';
import { SeededRng } from './rng';
import { collectAllUsedNames, generateExternalName, isPlaceholderName } from './namePool';

export function migratePlaceholderNames(state: GameState): void {
  const rng = new SeededRng((state.rngSeed || 1) ^ 0x2a7b31);
  const used = collectAllUsedNames(state);

  // 先把占位名从占用集合移除，允许重新分配（同名占位本身不算有效占用）
  const release = (name: string | undefined) => { if (name) used.delete(name); };

  // 后妃："X氏" → 保留姓，取妃嫔名池
  (state.consorts ?? []).forEach((c) => {
    if (!isPlaceholderName(c.name)) return;
    release(c.name);
    const surname = c.name!.slice(0, 1);
    c.name = generateExternalName(rng, surname, false, used);
  });

  // 外戚："X某/X氏" → 保留姓，按性别取名
  (state.externalRelatives ?? []).forEach((r) => {
    if (!isPlaceholderName(r.name)) return;
    release(r.name);
    const surname = r.surname || r.name!.slice(0, 1);
    r.name = generateExternalName(rng, surname, r.gender !== '女', used);
  });

  // 宗室：出生占位未钦名残留 → 国姓 + 古风名
  (state.royals ?? []).forEach((r) => {
    if (!isPlaceholderName(r.name)) return;
    release(r.name);
    const surname = r.surname || state.emperor?.surname || '李';
    r.name = generateExternalName(rng, surname, r.gender !== '女', used);
  });
}
