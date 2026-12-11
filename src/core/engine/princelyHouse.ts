/**
 * P2-⑤ 皇子潜邸定性层（2026-12-04 用户定稿，轻量版）。
 *
 * 边界：
 * - 只纳入在世皇子且年龄 ≥16；皇女、皇弟、外戚、远支宗室不参与。
 * - 只给三档定性：安邸守礼 / 延揽躁进 / 怨望自危；不暴露数值。
 * - 白名单来源：就学、监国、立储、圈禁/解禁、长期欠禄、封王成功。
 * - 每季度强制三选一；候选连续 2 季一致才切换正式标签；同分优先级 resentful > active > quiet。
 * - 立储/易储、监国、圈禁/解禁、欠禄满 6 季、封王成功可直接破滞回。
 * - 唯一效果通道 palaceIntrigueChance：作用在最终宫变概率上，不替换任何原有判定条件。
 * - 不写派系 power/favor/eventModifier/stanceTrend，不改国策，不消耗全局 RNG。
 */
import { GameState, RoyalMember } from '../types/game';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';

export type PrincelyPattern = 'quiet' | 'active' | 'resentful';

/** 同分优先级：怨望 > 躁进 > 守礼 */
export const PRINCELY_PATTERN_PRIORITY: readonly PrincelyPattern[] = ['resentful', 'active', 'quiet'];
export const PRINCELY_HOUSE_STREAK_REQUIRED = 2;

/** 定性标签对宫变最终概率的微调（平均后交给 clampP2Modifier 收口） */
export const PRINCELY_HOUSE_EFFECT: Record<PrincelyPattern, number> = {
  quiet: -0.01,
  active: 0.015,
  resentful: 0.03,
};

export const PRINCELY_HOUSE_TEXT: Record<PrincelyPattern, string> = {
  quiet: '安邸守礼',
  active: '延揽躁进',
  resentful: '怨望自危',
};

/** 在世皇子且年满十六，才进入潜邸定性层。 */
export function isPrincelyHouseEligible(r: RoyalMember | undefined): r is RoyalMember {
  return Boolean(r && r.alive && r.relation === '皇子' && r.age >= 16);
}

export function isValidPrincelyPattern(value: unknown): value is PrincelyPattern {
  return value === 'quiet' || value === 'active' || value === 'resentful';
}

function patternRank(pattern: PrincelyPattern | undefined): number {
  if (pattern === 'resentful') return 3;
  if (pattern === 'active') return 2;
  if (pattern === 'quiet') return 1;
  return 0;
}

/**
 * 白名单唯一写入口。
 * - force=true：强冲击直接破滞回，立即刷新正式标签；
 * - force=false：本季候选按同分优先级抬升，等季末结算。
 */
export function notePrincelyHouse(
  state: GameState,
  royalId: string | undefined,
  pattern: PrincelyPattern,
  force = false,
): void {
  if (!P2_FLAGS.princelyHouse) return;
  if (!isValidPrincelyPattern(pattern)) return;
  const royal = royalId ? state.royals?.find((r) => r.id === royalId) : undefined;
  if (!isPrincelyHouseEligible(royal)) return;

  const house = royal.princelyHouse ?? (royal.princelyHouse = {});
  if (force) {
    house.pattern = pattern;
    house.candidate = pattern;
    house.streak = PRINCELY_HOUSE_STREAK_REQUIRED;
    house.sinceTurn = state.turn;
    return;
  }
  if (patternRank(pattern) > patternRank(house.candidate)) {
    house.candidate = pattern;
    house.streak = 0;
  }
}

/**
 * 季末推进：候选连续 2 季一致才把正式标签切过去；候选本身持续保留，
 * 直到更高优先级白名单事件或破滞回事件改写。旧档没有 princelyHouse 字段时不派生，保持“未显”。
 */
export function settlePrincelyHouse(state: GameState): void {
  if (!P2_FLAGS.princelyHouse) return;
  (state.royals ?? []).forEach((royal) => {
    if (!isPrincelyHouseEligible(royal)) return;
    const house = royal.princelyHouse;
    if (!house || typeof house !== 'object') return;

    const candidate: PrincelyPattern = isValidPrincelyPattern(house.candidate) ? house.candidate : 'quiet';
    house.candidate = candidate;
    if (house.pattern === candidate) {
      house.streak = PRINCELY_HOUSE_STREAK_REQUIRED;
      return;
    }

    const previous = Number.isInteger(house.streak) && (house.streak ?? 0) > 0 ? (house.streak as number) : 0;
    const streak = previous + 1;
    if (streak >= PRINCELY_HOUSE_STREAK_REQUIRED) {
      house.pattern = candidate;
      house.streak = PRINCELY_HOUSE_STREAK_REQUIRED;
      house.sinceTurn = state.turn;
    } else {
      house.streak = streak;
    }
  });
}

/** 所有已定性成年皇子的平均微调；无标签时返回 0。 */
export function princelyHouseModifierSource(state: GameState): number {
  if (!P2_FLAGS.princelyHouse) return 0;
  const tagged = (state.royals ?? []).filter(
    (r) => isPrincelyHouseEligible(r) && isValidPrincelyPattern(r.princelyHouse?.pattern),
  );
  if (tagged.length === 0) return 0;
  const raw = tagged.reduce((sum, r) => sum + PRINCELY_HOUSE_EFFECT[r.princelyHouse!.pattern!], 0) / tagged.length;
  return Math.round(raw * 10000) / 10000;
}

/**
 * 只对最终宫变概率做加性微调；原有 0.10~0.45 基准与太子贤能折半都在传入前完成。
 * 不改判定条件、不替换阈值常量。
 */
export function applyPrincelyHouseToCoupChance(
  state: GameState,
  finalBaseChance: number,
  extraSource = 0,
): number {
  // 第6项②：藩王居地与潜邸共用 palaceIntrigueChance 通道，多源相加后统一钳位，
  // 避免各自 clamp 导致叠加越界；潜邸关闭时 princelyHouseModifierSource 返回 0，居地仍可独立生效。
  const modifier = clampP2Modifier('palaceIntrigueChance', princelyHouseModifierSource(state), extraSource);
  return Math.min(0.9, Math.max(0.01, finalBaseChance + modifier));
}

/** 定性展示；关闭开关或不合对象时返回空串，旧档未定性显示“未显”。 */
export function princelyHouseDisplay(state: GameState, royal: RoyalMember | undefined): string {
  if (!P2_FLAGS.princelyHouse) return '';
  if (!isPrincelyHouseEligible(royal)) return '';
  const pattern = royal.princelyHouse?.pattern;
  return isValidPrincelyPattern(pattern) ? PRINCELY_HOUSE_TEXT[pattern] : '未显';
}
