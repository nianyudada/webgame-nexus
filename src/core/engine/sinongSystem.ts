/**
 * 司农寺卿实权与钱粮工程台账（2026-11-26）
 *
 * 司农寺此前只是场景名，钱粮成效全由户部/工部尚书决定。本模块让司农寺卿成为实官：
 * - 清丈、编审、招抚、水利拨款等由寺卿吏治/派系/贪腐决定成效；
 * - 工程工期按事项与距京兆府远近分档，京畿快、远道慢；
 * - 每笔钱粮事项按年入台账，供大朝会"去岁实绩"奏报引用。
 */
import { DaoId, FinanceDeed, GameState } from '../types/game';
import { distanceFromCapital } from './supplyTransfer';
import { effectiveStats } from './officialCapacity';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export type FinanceActionId =
  | 'land_survey' | 'water_works' | 'fortify_border'
  | 'relieve_disaster' | 'settle_refugees' | 'register_population'
  | 'commercial_tax' | 'confiscate_corruption' | 'extra_levy'
  | 'green_sprout' | 'buy_grain' | 'sell_grain' | 'recruit';

/** 司农寺卿办事系数：缺员按废弛；世家豪强庇护隐田，清流稽核较严；贪腐直接损公 */
export function sinongQingFactor(state: GameState): number {
  const holderId = state.centralOffices.dasinong_qing?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  if (!holder) return 0.78;
  // 2026-12-10：挽留超龄的老臣按实效吏治办事，兑现「隐性降效」文案
  const admin = clamp(effectiveStats(holder).admin, 0, 100);
  const corrupt = clamp(holder.corruption ?? 0, 0, 100);
  let factor = 0.88 + (admin - 50) / 250;
  if (holder.faction === 'shijia') factor -= 0.06;
  if (holder.faction === 'haoqiang') factor -= 0.1;
  if (holder.faction === 'qingliu') factor += 0.04;
  factor -= corrupt * 0.002;
  return clamp(factor, 0.55, 1.15);
}

/** 寺卿办事能力定性档，不向玩家暴露内部系数 */
export function sinongQingLabel(state: GameState): string {
  const f = sinongQingFactor(state);
  if (f < 0.75) return '废弛';
  if (f < 0.9) return '掣肘';
  if (f < 1.02) return '称职';
  return '得力';
}

export interface ProjectPlan {
  seasons: number;
  distanceTier: '京畿' | '近畿' | '中道' | '远道';
  distance: number;
}

/**
 * 工期：按道里远近分四档，水利比清丈/编审/城防多一季，远道最长五季。
 * v2.6 口径说明：此处 <130/<180 是「工程工期档」，与 supplyTransfer 的 <120/<160「转运损耗档」
 * 是两套独立用途的阈值，不必对齐；同一距离在两处落不同档属预期行为。
 */
export function projectPlan(
  daoId: DaoId,
  type: 'land_survey' | 'register_population' | 'water_works' | 'fortify_border',
): ProjectPlan {
  const distance = distanceFromCapital(daoId);
  const distanceTier = distance === 0 ? '京畿' : distance < 130 ? '近畿' : distance < 180 ? '中道' : '远道';
  const base = distance === 0 ? 1 : distance < 130 ? 2 : distance < 180 ? 3 : 4;
  return { seasons: Math.min(6, base + (type === 'water_works' ? 1 : 0)), distanceTier, distance };
}

/** 把钱粮事项写入按年台账；上限 600 条，避免存档膨胀 */
export function recordFinanceDeed(
  state: GameState,
  action: FinanceActionId,
  phase: FinanceDeed['phase'],
  detail: string,
  daoId?: DaoId,
): void {
  const daoName = daoId ? state.daos[daoId]?.name : undefined;
  const deeds = state.financeDeeds ?? [];
  deeds.push({ year: state.year, turn: state.turn, action, phase, detail, daoId, daoName });
  state.financeDeeds = deeds.length > 600 ? deeds.slice(-600) : deeds;
}

/** 取某一年的钱粮实绩；可再按事项类型过滤 */
export function financeDeedsOfYear(state: GameState, year: number, action?: FinanceActionId): FinanceDeed[] {
  return (state.financeDeeds ?? []).filter((d) => d.year === year && (!action || d.action === action));
}
