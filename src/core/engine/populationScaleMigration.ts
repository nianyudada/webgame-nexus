/**
 * 人丁尺度迁移（2026-12-10 方案B）
 *
 * 旧档的普通县在册丁是"税基代理值"（约 3500/县），与兵额严重失衡（全国兵丁比≈1:1）。
 * 新档把所有普通县（含边境军管道）在册丁 ×8，寨/堡（纯军事据点）保持原值；
 * 丁税系数在 simulation.ts 由 0.56 降至 0.07，使逐县丁税精确不变。
 *
 * 旧档载入时须把普通县人丁同样 ×8，否则用新系数会令赋税暴跌。
 * 迁移标记 popScaleVersion 保证只换算一次；新档在 initGame 直接写入标记。
 */
import { GameState } from '../types/game';

export const POP_SCALE_VERSION = 1;

export function migratePopulationScale(state: GameState): GameState {
  const s = state as GameState & { popScaleVersion?: number };
  if (s.popScaleVersion === POP_SCALE_VERSION) return s;

  Object.values(s.counties ?? {}).forEach((c) => {
    // 仅"县"放大；寨/堡（isFrontierFort）为纯军事据点，保持原值
    if (!c.isFrontierFort && typeof c.registeredPop === 'number' && Number.isFinite(c.registeredPop)) {
      c.registeredPop = Math.round(c.registeredPop * 8);
    }
  });

  s.popScaleVersion = POP_SCALE_VERSION;
  return s;
}
