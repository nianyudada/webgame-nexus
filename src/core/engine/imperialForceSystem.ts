/**
 * 皇权—封驳—强推—结果闭环真相源（v2.5，2026-12-17）
 *
 * 设计口径（用户确认）：
 * - 皇权高 → 封驳概率低；皇权低 → 封驳概率增，并给枢密使额外加压。
 * - 被封驳后走中旨强推须消耗皇权（不再是免费的 +1）。
 * - 强推后按「执行效果」回补皇权：净改善多则增，恶化则损。
 * - 增长与消耗均设上限钳位，避免只增不减或只减不增。
 *
 * 铁律：纯函数、零主 RNG、零新增 GameState 字段；玩家侧只给定性文案，不露阈值/公式/内部 ID。
 */
import { GameState } from '../types/game';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 封驳概率的皇权修正：50 为基准，每偏离 10 点约 3 个百分点，钳 ±0.15。 */
export function vetoChanceAuthorityAdj(state: GameState): number {
  const authority = clamp(state.imperialAuthority ?? 50, 0, 100);
  return clamp((50 - authority) * 0.003, -0.15, 0.15);
}

/** 皇权低落时枢密使的额外加压（百分点 bias）：<30 时 +8，否则 0。 */
export function shumiLowAuthorityBias(state: GameState): number {
  return (state.imperialAuthority ?? 50) < 30 ? 8 : 0;
}

/** 中旨强推的皇权消耗（发令即时扣除，胜负奖惩在其后另计）。 */
export const EDICT_FORCE_AUTHORITY_COST = 4;

export interface AuthorityMetrics {
  treasury: number;
  nationalMorale: number;
  rebellionPressure: number;
  frontierPressure: number;
}

/** 取执行前四项国力快照，用于结果导向回补；只读，不改 state。 */
export function snapshotAuthorityMetrics(state: GameState): AuthorityMetrics {
  const frontierPressure = Object.values(state.frontiers ?? {}).reduce(
    (sum, f) => sum + (f?.pressure ?? 0),
    0,
  );
  return {
    treasury: state.treasury ?? 0,
    nationalMorale: state.nationalMorale ?? 50,
    rebellionPressure: state.rebellionPressure ?? 0,
    frontierPressure,
  };
}

export type AuthorityOutcome = 'great' | 'good' | 'flat' | 'bad';

/**
 * 结果分档：国库/民心/叛乱(反向)/边患(反向)四项净变化。
 * 净改善 ≥2 项 = great；1 项 = good；持平 = flat；恶化 ≥1 项 = bad。
 * 只做方向统计，不露数值；皇权自身不参与，避免「扣自己判自己」的循环依赖。
 */
export function judgeAuthorityOutcome(before: AuthorityMetrics, after: AuthorityMetrics): AuthorityOutcome {
  let net = 0;
  if (after.treasury > before.treasury) net += 1; else if (after.treasury < before.treasury) net -= 1;
  if (after.nationalMorale > before.nationalMorale) net += 1; else if (after.nationalMorale < before.nationalMorale) net -= 1;
  if (after.rebellionPressure < before.rebellionPressure) net += 1; else if (after.rebellionPressure > before.rebellionPressure) net -= 1;
  if (after.frontierPressure < before.frontierPressure) net += 1; else if (after.frontierPressure > before.frontierPressure) net -= 1;
  if (net >= 2) return 'great';
  if (net === 1) return 'good';
  if (net <= -1) return 'bad';
  return 'flat';
}

/** 结果回补幅度：great +5 / good +2 / flat 0 / bad −3，统一钳进 [0,100]。 */
export function applyAuthorityOutcome(state: GameState, outcome: AuthorityOutcome): number {
  const delta = outcome === 'great' ? 5 : outcome === 'good' ? 2 : outcome === 'bad' ? -3 : 0;
  state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + delta, 0, 100);
  return delta;
}

/** 结果定性文案（玩家可见，不含数值/阈值）。 */
export function authorityOutcomeNote(outcome: AuthorityOutcome): string {
  switch (outcome) {
    case 'great': return '所行有成，朝野称善，帝威益振。';
    case 'good': return '所行稍济，圣断渐孚。';
    case 'bad': return '所行失当，物议沸腾，威柄更损。';
    default: return '事属平妥，威柄如常。';
  }
}
