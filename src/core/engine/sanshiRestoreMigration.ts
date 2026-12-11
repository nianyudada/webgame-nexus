// 旧档迁移：三师起复新制字段（formerOfficeId / sanshiRestoredOnce / restoredFromSanshiTurn）
// 按编年史的「国难起复：X复出视事」识别已起复者，保守补记，避免把在册三师误判为已起复。
import { GameState } from '../types/game';

export function migrateSanshiRestore(state: GameState): GameState {
  const chronicles = (state.chronicle ?? []) as Array<{ text?: string }>;
  const isRestoredByChronicle = (name: string): boolean =>
    chronicles.some((c) => typeof c?.text === 'string' && c.text.includes('国难起复') && c.text.includes(name));

  // 1. sanshi 册记录补原实职 officeId
  (state.sanshi ?? []).forEach((rec) => {
    if (rec.formerOfficeId) return;
    const off = state.officials[rec.officialId];
    if (!off) return;
    const hit = (off.careerHistory ?? []).slice().reverse().find((r) => r.officeLabel === rec.formerOfficeLabel);
    if (hit?.officeId) rec.formerOfficeId = hit.officeId;
  });

  // 2. 已起复者补 once / 起复回合标记
  Object.values(state.officials).forEach((off) => {
    if (off.sanshiRestoredOnce || !isRestoredByChronicle(off.name)) return;
    // 仅对「已不在三师册（或册中记录带 restoredTurn）、且无在册虚衔」者补记
    const inSanshi = (state.sanshi ?? []).some((r) => r.officialId === off.id && !r.restoredTurn);
    if (inSanshi || off.honoraryTitle) return;
    off.sanshiRestoredOnce = true;
    if (off.restoredFromSanshiTurn === undefined) off.restoredFromSanshiTurn = state.turn;
  });
  return state;
}
