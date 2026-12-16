// ===== 《御衡》v2.3：兵燹荒芜率（战乱田亩代价）=====
// 真相源（2026-12-16 用户确认三处幅度）：失守 +0.30、围城按档位累加、收复后逐年复垦。
// - 田册（taxBase）不在战乱中骤减，改以荒芜率表达"田还在、没人种、收不满额"；
// - 失守县的田赋在税赋层已按 occupiedBy 停收，荒芜率主要作用于收复后的复垦期；
// - 全程确定性、零主 RNG、纯函数；玩家侧只有定性文案，不露荒芜率数值。
import { CountyData } from '../types/game';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 荒芜率硬上限：兵祸再烈也保留六成可耕田，避免税基长期塌方。 */
export const WAR_FALLOW_CAP = 0.4;

/** 失守一次性抛荒幅度（州府所属各县）。 */
export const WAR_FALLOW_ON_FALL = 0.3;

/** 围城每季抛荒幅度，按攻防档位：猛攻 / 相持 / 挫退。 */
export const WAR_FALLOW_SIEGE: Record<'猛攻' | '相持' | '挫退', number> = {
  猛攻: 0.02,
  相持: 0.01,
  挫退: 0.005,
};

/** 复垦系数：民心≥60 且无灾复垦快，边境/有灾慢；荒芜率逐季乘此系数。 */
export const WAR_FALLOW_RECLAIM = { good: 0.75, normal: 0.85, harsh: 0.92 } as const;

/** 读取荒芜率，旧档缺省 0。 */
export function warFallowRateOf(county: CountyData): number {
  return clamp(county.warFallowRate ?? 0, 0, WAR_FALLOW_CAP);
}

/** 累加荒芜率并写回县，返回写入后的值。调用方无需再 clamp。 */
export function addWarFallow(county: CountyData, amount: number): number {
  const next = clamp(warFallowRateOf(county) + amount, 0, WAR_FALLOW_CAP);
  county.warFallowRate = next;
  return next;
}

/** 复垦：荒芜率乘系数递减，收敛到 0；返回写入后的值。 */
export function reclaimWarFallow(county: CountyData, factor: number): number {
  const cur = warFallowRateOf(county);
  if (cur <= 0) return 0;
  const next = clamp(cur * factor, 0, WAR_FALLOW_CAP);
  county.warFallowRate = next < 0.005 ? 0 : next;
  return county.warFallowRate;
}

/** 田赋折算系数：荒芜越重，实收田赋越低；最低六成。 */
export function warFallowTaxFactor(county: CountyData): number {
  return 1 - warFallowRateOf(county);
}

/** 复垦档位：民心≥60 且无灾为 good，边境道或有灾为 harsh，其余 normal。 */
export function warFallowReclaimFactor(
  county: CountyData,
  ctx: { isFrontier: boolean; hasDisaster: boolean },
): number {
  if (ctx.hasDisaster || ctx.isFrontier) return WAR_FALLOW_RECLAIM.harsh;
  if (county.morale >= 60) return WAR_FALLOW_RECLAIM.good;
  return WAR_FALLOW_RECLAIM.normal;
}

/** 玩家可见的定性文案：只描述田亩情形，不泄露荒芜率数值。 */
export function warFallowLabel(county: CountyData): string {
  const r = warFallowRateOf(county);
  if (r <= 0.02) return '田亩如常';
  if (r <= 0.12) return '间有抛荒，田功未复';
  if (r <= 0.26) return '兵燹之后，田多荒芜';
  return '田畴荒废，亟须招垦';
}
