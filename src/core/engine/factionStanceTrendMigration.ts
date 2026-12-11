/**
 * P2-④ 派系倾向旧档兼容：只收束可选字段，不升 schemaVersion。
 * - 五派缺 stanceTrend 时补 0（持论平稳），非法值钳回 [-2,2] 并保留一位小数；
 * - 季度配额缺字段补 0，非法值清零；皇权 imperial 即使残留字段也删除，不参与计算；
 * - 开关关闭时整套迁移短路，读档行为与旧版本一致。
 */
import { FactionId, GameState } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';
import {
  isStanceTrendFaction, STANCE_TREND_MAX, STANCE_TREND_MIN,
} from './factionStanceTrend';

const round1 = (v: number): number => Math.round(v * 10) / 10;

export function migrateFactionStanceTrend(state: GameState): void {
  if (!P2_FLAGS.stanceTrend) return;
  if (!state.factions || typeof state.factions !== 'object') return;

  (Object.keys(state.factions) as FactionId[]).forEach((fid) => {
    const f = state.factions[fid];
    if (!f) return;
    if (!isStanceTrendFaction(fid)) {
      // 皇权不生成、不计算；旧档若手工写入则静默清掉
      delete f.stanceTrend;
      delete f.stanceTrendQuarterDelta;
      delete f.stanceTrendQuarter;
      return;
    }
    if (typeof f.stanceTrend !== 'number' || !Number.isFinite(f.stanceTrend)) {
      f.stanceTrend = 0;
    } else {
      f.stanceTrend = round1(Math.max(STANCE_TREND_MIN, Math.min(STANCE_TREND_MAX, f.stanceTrend)));
    }
    if (typeof f.stanceTrendQuarterDelta !== 'number' || !Number.isFinite(f.stanceTrendQuarterDelta)) {
      f.stanceTrendQuarterDelta = 0;
    } else {
      f.stanceTrendQuarterDelta = Math.round(f.stanceTrendQuarterDelta * 100) / 100;
    }
    if (typeof f.stanceTrendQuarter !== 'number' || !Number.isFinite(f.stanceTrendQuarter)) {
      f.stanceTrendQuarter = state.turn;
    }
  });
}
