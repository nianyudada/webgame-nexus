/**
 * P2-⑤ 皇子潜邸旧档兼容：只清洗非法可选字段，不生成内容、不升 schemaVersion。
 * - 没有 princelyHouse 的旧档保持 undefined，展示口径为“未显”；
 * - pattern/candidate 非法值删除；streak 收束到 0~2；sinceTurn 收束到 [0, state.turn]；
 * - 清洗后若对象已无任何有效字段，则删除 princelyHouse；
 * - 开关关闭时整套迁移短路，读档行为与旧版本一致。
 */
import { GameState } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';
import { PRINCELY_HOUSE_STREAK_REQUIRED, isValidPrincelyPattern } from './princelyHouse';

export function migratePrincelyHouse(state: GameState): void {
  if (!P2_FLAGS.princelyHouse) return;
  if (!Array.isArray(state.royals)) return;

  state.royals.forEach((royal) => {
    const house = royal.princelyHouse;
    if (!house || typeof house !== 'object') {
      if (house !== undefined) delete royal.princelyHouse;
      return;
    }

    if (!isValidPrincelyPattern(house.pattern)) delete house.pattern;
    if (!isValidPrincelyPattern(house.candidate)) delete house.candidate;

    if (typeof house.streak !== 'number' || !Number.isFinite(house.streak)) {
      delete house.streak;
    } else {
      house.streak = Math.min(PRINCELY_HOUSE_STREAK_REQUIRED, Math.max(0, Math.floor(house.streak)));
    }

    if (typeof house.sinceTurn !== 'number' || !Number.isFinite(house.sinceTurn)) {
      delete house.sinceTurn;
    } else {
      house.sinceTurn = Math.min(state.turn, Math.max(0, Math.floor(house.sinceTurn)));
    }

    const empty = house.pattern === undefined
      && house.candidate === undefined
      && house.streak === undefined
      && house.sinceTurn === undefined;
    if (empty) delete royal.princelyHouse;
  });
}
