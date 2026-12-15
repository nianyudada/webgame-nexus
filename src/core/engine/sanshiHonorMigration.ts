// 旧档迁移（三公甲 · 2026-12-15）：把旧「三公优礼」假致仕误操作的人迁回三公册。
// 旧路径把官员 status 直接设 retired、虚衔写「加同平章事·太师虚衔」、label 写「三公优礼（位尊不预政）」，
// 但从未进 state.sanshi，导致人在三公页查不到、位置空了却不算在册。命中三特征者一次性回迁。
// 识别不了的正常致仕者不动，避免误伤；纯字段修补，不消费 RNG。
import { GameState, SanshiTitle } from '../types/game';

export function migrateSanshiHonor(state: GameState): GameState {
  const san = (state.sanshi ??= []);
  Object.values(state.officials).forEach((off) => {
    if (off.status !== 'retired') return;
    if (typeof off.honoraryTitle !== 'string' || !off.honoraryTitle.includes('加同平章事')) return;
    if (typeof off.officeLabel !== 'string' || !off.officeLabel.includes('三公优礼')) return;
    // 已在册者不重复迁入
    if (san.some((r) => r.officialId === off.id)) {
      off.status = 'active';
      off.officeLabel = `${san.find((r) => r.officialId === off.id)!.title}（荣养虚衔）`;
      off.honoraryTitle = san.find((r) => r.officialId === off.id)!.title;
      return;
    }
    // 按原职文武定衔：枢密使→太尉，其余（三省）→司徒/司空择空；满员则默授司空，避免丢人
    const formerId = (off.careerHistory ?? []).slice().reverse().find((r) => r.officeId)?.officeId;
    const isMartial = formerId === 'shumishi';
    const held = new Set(san.filter((r) => !r.restoredTurn).map((r) => r.title));
    const pool: SanshiTitle[] = isMartial ? ['太尉'] : ['司徒', '司空'];
    const title: SanshiTitle = pool.find((t) => !held.has(t)) ?? (isMartial ? '太尉' : '司空');
    san.push({
      officialId: off.id,
      name: off.name,
      title,
      promotedTurn: state.turn,
      formerOfficeLabel: off.officeLabel,
      formerOfficeId: formerId,
      faction: off.faction,
    });
    off.status = 'active';
    off.officeLabel = `${title}（荣养虚衔）`;
    off.honoraryTitle = title;
    off.tenureSeasons = 0;
  });
  return state;
}
