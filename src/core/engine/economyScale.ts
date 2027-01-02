import { GameState } from '../types/game';

/**
 * 财政尺度：全部国库/仓粮/内帑金额按 20 倍计入。
 * 采用"边界倍率"而非逐处改常数：常规收支在结算出口统一放大
 * 事件扣费在统一扣银入口放大，旧档在载入时按标记迁移一次。
 */
export const ECONOMY_SCALE = 20;

export const scaledSilver = (amount: number): number => Math.round(amount * ECONOMY_SCALE);
export const scaledGrain = (amount: number): number => Math.round(amount * ECONOMY_SCALE);

/**
 * 司农寺工程/政令费用基数：引擎扣银与 UI 文案共用
 * 避免 UI 硬编码数值与引擎 `* ECONOMY_SCALE` 脱节。
 */
export const FINANCE_COST_BASE = {
  land_survey: 2500,      // 清丈田亩
  register_population: 1800, // 编审人丁
  water_works: 4000,      // 水利屯田
  fortify_border: 4500,   // 修城马场
  extra_levy: 16000,      // 加征杂税即得银（救急但伤民心）
  green_sprout: 2000,     // 青苗法放贷本金基数
  buy_grain: 3000,        // 平籴：银→粮
  sell_grain: 3000,       // 平粜：粮→银
} as const;
export const financeCost = (action: keyof typeof FINANCE_COST_BASE): number => FINANCE_COST_BASE[action] * ECONOMY_SCALE;

/** 适用于 ≥1 万时以"万"为单位显示，保留一位小数；谦辞金额仍见完整数值。 */
export function formatSilver(amount: number): string {
  const v = Math.round(amount);
  if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(1)} 万两`;
  return `${v.toLocaleString()} 两`;
}

export function formatGrain(amount: number): string {
  const v = Math.round(amount);
  if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(1)} 万石`;
  return `${v.toLocaleString()} 石`;
}

export function formatSignedSilver(amount: number): string {
  const v = Math.round(amount);
  return `${v >= 0 ? '+' : '-'}${formatSilver(Math.abs(v))}`;
}

export function formatSignedGrain(amount: number): string {
  const v = Math.round(amount);
  return `${v >= 0 ? '+' : '-'}${formatGrain(Math.abs(v))}`;
}

/** 是否处于国库亏空（现银穿底或仍有旧欠未清）。 */
export function isTreasuryDeficit(state: GameState): boolean {
  return state.treasury < 0 || (state.deficit ?? 0) > 0;
}

/** 当前亏空额，恒 >=0。 */
export function treasuryDeficitAmount(state: GameState): number {
  return Math.max(0, (state.deficit ?? 0) + Math.max(0, -state.treasury));
}

/**
 * 刚性支出保底扣银：足额则直扣，不足则国库归零、连同原有穿底一并转记亏空台账。
 * 与 warfare.ts、occupationSystem.ts 的既有样板同口径，杜绝事件/妥协/战备等裸扣使国库穿底而不到账。
 * 与「直接 state.treasury -= amount」在 isTreasuryDeficit / treasuryDeficitAmount 上严格等价，零平衡漂移、零 RNG。
 */
export function chargeTreasury(state: GameState, amount: number): void {
  if (amount <= 0) return;
  const before = state.treasury;
  if (before >= amount) {
    state.treasury = before - amount;
    return;
  }
  const totalShort = amount - before; // before 为负时自动含原有穿底额
  state.treasury = 0;
  state.deficit = (state.deficit ?? 0) + totalShort;
}

// ===== 以粮代银：转运脚价/赈济在银尽时折常平仓粮支付 =====
// 与 simulation.ts 的 paySilver 同口径：3 石 = 1 两，单季折粮上限 = 当季支出规模
// grainUsedForSilver 每季重置（simulation.ts 季末），天然防止单季重复折粮掏空常平仓。

/** 3 石粮折 1 两银 */
export const GRAIN_PER_SILVER_FREIGHT = 3;

/** 本季尚可折粮的银两额度 */
export function silverByGrainAvailable(state: GameState): number {
  const baseExpense = Math.max(160000, state.lastSeasonExpense || 320000);
  const usedGrain = state.grainUsedForSilver ?? 0;
  const capGrain = Math.max(0, baseExpense - usedGrain);
  return Math.floor(capGrain / GRAIN_PER_SILVER_FREIGHT);
}

/** 银 + 可折粮是否足以支付某笔银两 */
export function canPayWithGrainFallback(state: GameState, amount: number): boolean {
  if (amount <= 0) return true;
  if (state.treasury >= amount) return true;
  const short = amount - state.treasury;
  // 折粮既要额度够，也要常平仓实粮够
  return short <= silverByGrainAvailable(state)
    && short * GRAIN_PER_SILVER_FREIGHT <= state.grain;
}

/**
 * 以银优先、粮补足的方式支付一笔银两；返回实际折粮石数（0 表示纯银支付）。
 * 调用方保证 canPayWithGrainFallback 为真；不足时返回 -1 且不改状态。
 * 只改 treasury/grain/grainUsedForSilver，不写 chronicle，避免引擎循环依赖。
 */
export function payWithGrainFallback(state: GameState, amount: number): number {
  if (amount <= 0) return 0;
  if (state.treasury >= amount) {
    state.treasury -= amount;
    return 0;
  }
  const short = amount - state.treasury;
  const grainSpent = short * GRAIN_PER_SILVER_FREIGHT;
  const capGrain = Math.max(0,
    Math.max(160000, state.lastSeasonExpense || 320000) - (state.grainUsedForSilver ?? 0));
  if (grainSpent > capGrain || grainSpent > state.grain) return -1;
  state.grain -= grainSpent;
  state.grainUsedForSilver = (state.grainUsedForSilver ?? 0) + grainSpent;
  // 原有银 treasury 只够 (amount-short)，折粮补上 short，付讫后归零
  state.treasury = 0;
  return grainSpent;
}
