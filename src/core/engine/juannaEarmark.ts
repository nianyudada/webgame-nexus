/**
 * 第7项③ 鬻爵定向封顶例外（2026-12-05 用户定稿）。
 *
 * 边界（用户拍板）：
 * - 新增 juannaEarmarked，记录鬻爵收入确实流向赈灾/边备的有效笔数；
 * - 只有流程匹配 relieveDisaster / war_prep、且当季正在开捐、事由匹配才记账；
 * - 豁免门槛 A：每一笔鬻爵都有定向用途（earmark >= stain）才取消「>=1 压平谥」的封顶硬锁；
 * - 污点本身不取消：每次捐纳照旧扣吏治、保留史评讥刺、计入 juannaStain。
 *
 * 不掷骰、不改国库实收、不污染 rngSeed；开关关闭时记账与豁免全部短路。
 */
import type { GameState } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';

/** 捐纳事由中认定为「赈灾」的关键词（与 TAX_PRETEXTS 保持口径一致） */
const RELIEF_PRETEXTS = ['灾荒赈济'];
/** 捐纳事由中认定为「边备」的关键词 */
const WAR_PRETEXTS = ['边战军需'];

export type EarmarkPurpose = 'relief' | 'war';

/**
 * 记账入口：一次有效的定向支出记一笔。
 * 调用点必须同时满足：流程为 relieveDisaster / war_prep 成功分支。
 * 本函数再校验「当季正在开捐 + 事由匹配」，两条缺一不可。
 */
export function noteJuannaEarmark(state: GameState, purpose: EarmarkPurpose): boolean {
  if (!P2_FLAGS.juannaEarmark) return false;
  const keys = purpose === 'relief' ? RELIEF_PRETEXTS : WAR_PRETEXTS;
  const active = (state.activeAdditionalTaxes ?? []).some(
    (t) => t.taxId === 'juanna' && keys.some((k) => t.pretext.includes(k))
  );
  if (!active) return false;
  state.legacy.juannaEarmarked = (state.legacy.juannaEarmarked ?? 0) + 1;
  return true;
}

/** 当前鬻爵污点是否命中封顶硬锁：stain>=1 默认封顶，定向全部匹配才豁免 */
export function isJuannaCapped(state: GameState): boolean {
  if (!P2_FLAGS.juannaEarmark) {
    // 开关关闭回到旧行为：>=1 即封顶
    return (state.legacy.juannaOfficesSold ?? 0) >= 1;
  }
  const stain = state.legacy.juannaOfficesSold ?? 0;
  const earmarked = state.legacy.juannaEarmarked ?? 0;
  return stain >= 1 && earmarked < stain;
}
