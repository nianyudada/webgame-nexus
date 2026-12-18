// v2.6 旧档迁移：为大理寺卿实装前的存档补建中央空槽。
// 不造人、不掷骰、不动既有官员与官缺；缺员期间三法司第三票自然缺位，待常规荐举补入。
import { GameState } from '../types/game';

export function migrateDaliOffice(state: GameState): GameState {
  if (!state.centralOffices.dali_qing) {
    state.centralOffices.dali_qing = { officeId: 'dali_qing', holderId: null, vacantSeasons: 0 };
  }
  return state;
}
