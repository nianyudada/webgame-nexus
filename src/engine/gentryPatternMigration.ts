/**
 * P2-② 旧档兼容：乡评分层三个字段全部可选，不升 schemaVersion。
 * 旧档首次读取时按当前县指标派生一次当前标签，候选/计数留空；
 * 开关关闭时完全短路，保证基线对照组行为与旧版本一致。
 */
import { GameState, GentryPattern } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';
import { decideGentryPattern } from './gentryPattern';

const VALID: ReadonlySet<string> = new Set<GentryPattern>(['single', 'contested', 'weak']);

/** 只补缺字段或纠正非法值，不改写玩家已积累的标签与滞回状态 */
export function migrateGentryPattern(state: GameState): void {
  if (!P2_FLAGS.gentryPattern) return;
  if (!state.counties) return;
  Object.values(state.counties).forEach((c) => {
    if (c.gentryPattern && VALID.has(c.gentryPattern)) return;
    c.gentryPattern = decideGentryPattern(c).winner;
    c.gentryPatternCandidate = undefined;
    c.gentryPatternStreak = 0;
  });
}
