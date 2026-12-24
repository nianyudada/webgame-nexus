/**
 * P2-② 乡评分层（2026-12-04 用户定稿）。
 *
 * 设计边界：
 * - 不新增乡绅对象，只复用 CountyData 现有指标：hiddenLandRate / magistrateCorruption /
 *   morale / refugees（weak 另看 security），给每个县打一个定性标签。
 * - 每季度强制三选一：先算加权分，再按硬条件做互斥校验；得分最高者胜出，
 *   同分固定 contested > single > weak，杜绝随机。
 * - 标签切换要连续两季候选一致（滞回）；清丈竣工、抗税触发、主官坐罪/抄家
 *   三类强冲击可跳过滞回直接重算。
 * - 所有效果只走 p2Modifiers 统一出口钳位；开关关闭时整套计算、风闻、修正全部短路。
 * - 玩家侧只有定性文案，不展示任何分值或概率。
 */
import { CountyData, GameState, GentryPattern } from '../types/game';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';
import { nextRand } from './rng';

export type { GentryPattern } from '../types/game';

export const GENTRY_PATTERN_TEXT: Record<GentryPattern, string> = {
  single: '单族独大',
  contested: '多族互竞',
  weak: '宗族衰弱',
};

export const GENTRY_PATTERN_HINT: Record<GentryPattern, string> = {
  single: '一族把持田册，清丈多受阻挠；邻里相检之风稀薄。',
  contested: '诸大族各持田契、互有嫌隙，风闻易泄；闾阎小有动摇。',
  weak: '宗族涣散、田册渐湮，流民与抗税之气易滋。',
};

/** 同分 / 冲突时的固定优先级（用户定稿：多族互竞 > 单族独大 > 宗族衰弱） */
const PRIORITY: GentryPattern[] = ['contested', 'single', 'weak'];

/** 阈值常量：抽出来方便后续调参，不散落在判定分支里 */
const THRESHOLDS = {
  single: { hidden: 0.28, corruption: 50, morale: 45, refugees: 30, security: 45 },
  contested: { hiddenMin: 0.15, hiddenMax: 0.32, corruption: 50, morale: 50, refugees: 35, security: 45 },
  weak: { morale: 40, refugees: 40, corruption: 65, security: 45 },
} as const;

type Factor = 'hidden' | 'corruption' | 'morale' | 'refugees' | 'security';

/** 权重常量：与用户给定参考表一致（宗族衰弱用 security 替代部分 corruption 权重并做 AND 口） */
const WEIGHTS: Record<GentryPattern, Partial<Record<Factor, number>>> = {
  single: { hidden: 0.45, corruption: 0.30, morale: 0.15, refugees: 0.10 },
  contested: { hidden: 0.35, morale: 0.30, corruption: 0.20, refugees: 0.15 },
  weak: { morale: 0.35, refugees: 0.35, corruption: 0.20, security: 0.10 },
};

/** 测试阶段保守幅度：通道上限是 [-0.08,0.12] / [-2,3]，这里只取中位附近 */
const MODIFIER_SCALE = {
  clearLandResistance: { single: 0.06, contested: 0, weak: -0.03 },
  gentryTipChance: { single: -0.03, contested: 0.06, weak: -0.03 },
  localUnrest: { single: 0, contested: 0, weak: 1 },
} as const;

const WEAK_HIDDEN_GROWTH_PER_YEAR = 0.006;
const GENTRY_TIP_BASE_CHANCE = 0.25;
const GENTRY_TIP_REPEAT_GAP = 2;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * 乡评分层的掷骰走独立派生种子，不消耗全局 rng。
 * 否则每季新增上百次 chance() 会把基线/实验组的后续事件序列整体错开，
 * 固定种子对照就测不出模块本身的真实影响。
 */
function stableHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function independentRoll(state: GameState, tag: string, countyId: string): number {
  const seed = (state.rngSeed || 1) ^ stableHash(countyId) ^ Math.imul(state.turn ^ stableHash(tag), 0x9e3779b1);
  return nextRand(seed).value;
}

function rampUp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return 0;
  if (hi <= lo) return v >= lo ? 1 : 0;
  return clamp((v - lo) / (hi - lo), 0, 1);
}

function band(v: number, loStart: number, loFull: number, hiFull: number, hiEnd: number): number {
  return Math.min(rampUp(v, loStart, loFull), 1 - rampUp(v, hiFull, hiEnd));
}

function weighted(weights: Partial<Record<Factor, number>>, features: Record<Factor, number>): number {
  return (Object.keys(weights) as Factor[]).reduce(
    (sum, k) => sum + (weights[k] ?? 0) * (features[k] ?? 0),
    0,
  );
}

export interface GentryPatternDecision {
  winner: GentryPattern;
  scores: Record<GentryPattern, number>;
  /** 硬条件命中数；正常情况下应为 1，>1 说明阈值区间出现重叠（互斥校验告警） */
  hardMatches: GentryPattern[];
  conflict: boolean;
}

/** 读取判定因子，缺字段时给中性缺省值（旧档兼容） */
function countyFactors(c: CountyData): Record<Factor, number> {
  return {
    hidden: c.hiddenLandRate ?? 0.12,
    corruption: c.magistrateCorruption ?? 30,
    morale: c.morale ?? 60,
    refugees: c.refugees ?? 0,
    security: c.security ?? 60,
  };
}

/** 加权打分：各特征转成 0~1 的贴合度，再按参考表权重求和 */
export function scoreGentryPattern(c: CountyData): Record<GentryPattern, number> {
  const f = countyFactors(c);
  if (!P2_FLAGS.gentryPattern) return { single: 0, contested: 0, weak: 0 };

  const securityWeak = 1 - rampUp(f.security, 32, THRESHOLDS.weak.security);
  const corruptionWeak = rampUp(f.corruption, THRESHOLDS.weak.corruption, 75);

  const features: Record<GentryPattern, Record<Factor, number>> = {
    single: {
      hidden: rampUp(f.hidden, THRESHOLDS.single.hidden, 0.36),
      corruption: rampUp(f.corruption, THRESHOLDS.single.corruption, 65),
      morale: rampUp(f.morale, THRESHOLDS.single.morale, 55),
      refugees: 1 - rampUp(f.refugees, 25, THRESHOLDS.single.refugees + 5),
      security: 0,
    },
    contested: {
      hidden: band(
        f.hidden,
        THRESHOLDS.contested.hiddenMin,
        THRESHOLDS.contested.hiddenMin + 0.03,
        THRESHOLDS.contested.hiddenMax - 0.02,
        THRESHOLDS.contested.hiddenMax,
      ),
      corruption: 1 - rampUp(f.corruption, THRESHOLDS.contested.corruption, 65),
      morale: rampUp(f.morale, THRESHOLDS.contested.morale, 60),
      refugees: 1 - rampUp(f.refugees, THRESHOLDS.contested.refugees - 3, 40),
      security: 0,
    },
    weak: {
      morale: 1 - rampUp(f.morale, 30, THRESHOLDS.weak.morale),
      refugees: rampUp(f.refugees, THRESHOLDS.weak.refugees, 60),
      // 贪腐与治安为 AND 口：仅贪腐高但治安尚可，不算宗族秩序崩坏
      corruption: Math.min(corruptionWeak, securityWeak),
      security: securityWeak,
      hidden: 0,
    },
  };

  const base = {
    single: weighted(WEIGHTS.single, features.single),
    contested: weighted(WEIGHTS.contested, features.contested),
    weak: weighted(WEIGHTS.weak, features.weak),
  };
  // 第4项：县令依附度只给打分层轻微软倾斜，不改硬条件、不强制覆盖当前标签。
  // 高依附略偏「一族独大/多族互竞」这类有乡土网络的格局；低依附略偏宗族离散。
  const attachment = c.magistrateAttachment ?? 28;
  if (P2_FLAGS.countyAttachment && attachment >= 68) {
    base.single += 0.03;
    base.contested += 0.01;
    base.weak -= 0.02;
  } else if (P2_FLAGS.countyAttachment && attachment <= 24) {
    base.single -= 0.02;
    base.contested += 0.02;
    base.weak += 0.02;
  }
  return base;
}

/**
 * 硬条件命中判定。互斥校验：单族/互竞都要求治安未崩，宗族衰弱抓民心、流民
 * 或「贪腐高且治安崩」的缺口；三档硬条件不重叠，避免一县同时命中两类。
 */
export function gentryHardMatches(c: CountyData): GentryPattern[] {
  if (!P2_FLAGS.gentryPattern) return [];
  const f = countyFactors(c);
  const s = THRESHOLDS.single;
  const t = THRESHOLDS.contested;
  const w = THRESHOLDS.weak;
  const out: GentryPattern[] = [];
  if (f.hidden >= s.hidden && f.corruption >= s.corruption && f.morale >= s.morale && f.refugees < s.refugees && f.security >= s.security) {
    out.push('single');
  }
  if (
    f.hidden >= t.hiddenMin && f.hidden <= t.hiddenMax && f.corruption < t.corruption &&
    f.morale >= t.morale && f.refugees < t.refugees && f.security >= t.security
  ) {
    out.push('contested');
  }
  if (f.morale < w.morale || f.refugees >= w.refugees || (f.corruption >= w.corruption && f.security < w.security)) {
    out.push('weak');
  }
  return out;
}

/** 得分最高者胜出；同分按 contested > single > weak 固定优先级 */
export function gentryBestByScore(scores: Record<GentryPattern, number>): GentryPattern {
  // 从最高优先级起手：严格大于才替换，故完全同分时保留 contested。
  let best: GentryPattern = PRIORITY[0];
  for (const p of PRIORITY.slice(1)) {
    if (scores[p] > scores[best] + 1e-9) best = p;
  }
  return best;
}

/** 每季度强制三选一：硬条件优先，未命中任何硬条件时按加权分兜底 */
export function decideGentryPattern(c: CountyData): GentryPatternDecision {
  const scores = scoreGentryPattern(c);
  const hardMatches = gentryHardMatches(c);
  const scoreWinner = gentryBestByScore(scores);
  const winner = hardMatches.length === 1 ? hardMatches[0] : scoreWinner;
  return {
    winner,
    scores,
    hardMatches,
    conflict: hardMatches.length > 1,
  };
}

/** 单县季末推进：候选连续两季一致才切换当前标签；未切换时对外完全无感 */
export function advanceGentryPattern(county: CountyData): void {
  if (!P2_FLAGS.gentryPattern) return;
  const winner = decideGentryPattern(county).winner;
  if (!county.gentryPattern) {
    county.gentryPattern = winner;
    county.gentryPatternCandidate = undefined;
    county.gentryPatternStreak = 0;
    return;
  }
  if (winner === county.gentryPattern) {
    county.gentryPatternCandidate = winner;
    county.gentryPatternStreak = 0;
    return;
  }
  const streak = (county.gentryPatternStreak ?? 0) + 1;
  if (county.gentryPatternCandidate === winner && streak >= 2) {
    county.gentryPattern = winner;
    county.gentryPatternCandidate = undefined;
    county.gentryPatternStreak = 0;
  } else {
    county.gentryPatternCandidate = winner;
    county.gentryPatternStreak = streak;
  }
}

/** 季末统一推进所有县的乡评分层 */
export function advanceGentryPatterns(state: GameState): void {
  if (!P2_FLAGS.gentryPattern) return;
  Object.values(state.counties).forEach((c) => advanceGentryPattern(c));
}

/** 三类强冲击跳过滞回，立即按当前指标重算标签 */
export function forceGentryPatternRefresh(state: GameState, countyId: string, _reason: string): boolean {
  if (!P2_FLAGS.gentryPattern) return false;
  const c = state.counties[countyId];
  if (!c) return false;
  c.gentryPattern = decideGentryPattern(c).winner;
  c.gentryPatternCandidate = undefined;
  c.gentryPatternStreak = 0;
  return true;
}

// ==================== 修正源：只输出给 p2Modifiers 统一钳位 ====================

export function gentryClearLandResistanceSource(c: CountyData | undefined): number | undefined {
  if (!P2_FLAGS.gentryPattern || !c?.gentryPattern) return undefined;
  return MODIFIER_SCALE.clearLandResistance[c.gentryPattern];
}

export function gentryTipChanceSource(c: CountyData | undefined): number | undefined {
  if (!P2_FLAGS.gentryPattern || !c?.gentryPattern) return undefined;
  return MODIFIER_SCALE.gentryTipChance[c.gentryPattern];
}

export function gentryLocalUnrestSource(c: CountyData | undefined): number | undefined {
  if (!P2_FLAGS.gentryPattern || !c?.gentryPattern) return undefined;
  return MODIFIER_SCALE.localUnrest[c.gentryPattern];
}

/** contested 的小幅治安摇摆：10% 概率 -1，不堆叠、不连锁触发其他事件 */
export function shouldGentrySecurityWobble(state: GameState, county: CountyData): boolean {
  if (!P2_FLAGS.gentryPattern || county.gentryPattern !== 'contested') return false;
  return independentRoll(state, 'gentry_wobble', county.id) < 0.1;
}

/** weak 的年度隐田滋生量；调用方仍需 clamp 到 [0.02, 0.55] */
export function gentryHiddenLandGrowth(county: CountyData): number {
  if (!P2_FLAGS.gentryPattern || county.gentryPattern !== 'weak') return 0;
  return WEAK_HIDDEN_GROWTH_PER_YEAR;
}

// ==================== 风闻与定性文案 ====================

/** 同县连续两季不重复刷同一条乡绅互检风闻；掷骰不碰全局 rng，开关关闭时完全短路 */
export function rollGentryTip(state: GameState, county: CountyData): boolean {
  if (!P2_FLAGS.gentryPattern) return false;
  if (state.turn - (county.gentryTipLastTurn ?? -100) <= GENTRY_TIP_REPEAT_GAP) return false;
  const chance = clamp(
    GENTRY_TIP_BASE_CHANCE + clampP2Modifier('gentryTipChance', gentryTipChanceSource(county)),
    0,
    0.95,
  );
  if (independentRoll(state, 'gentry_tip', county.id) >= chance) return false;
  county.gentryTipLastTurn = state.turn;
  return true;
}

/** 玄虚留白的定性风闻，不给确定实锤 */
export function gentryTipText(county: CountyData): string {
  return `风闻：${county.name}县内大族互有嫌隙，传有隐匿田土情事，虚实未明。`;
}

/** 乡里三老定性句（v0.33 豪强地方三老）：只给定性中文，不露分值/权重/内部 ID */
export const SANLAO_PATTERN_LINE: Record<GentryPattern, string> = {
  single: '三老把持乡里，田册难过',
  contested: '诸老分持，风闻易泄',
  weak: '宗族离散，乡老式微',
};

export function gentryPatternLine(county: CountyData | undefined): string {
  if (!P2_FLAGS.gentryPattern || !county?.gentryPattern) return '';
  const p = county.gentryPattern;
  return `${GENTRY_PATTERN_TEXT[p]}：${SANLAO_PATTERN_LINE[p]}。`;
}

/** 道域汇总：给司农寺简报与召见地方官用，只取主导格局，不列数量 */
export function daoGentryPatternSummary(state: GameState, daoId: string): string | undefined {
  if (!P2_FLAGS.gentryPattern) return undefined;
  const counts: Record<GentryPattern, number> = { single: 0, contested: 0, weak: 0 };
  Object.values(state.counties).forEach((c) => {
    if (c.daoId !== daoId || c.isFrontierFort || !c.gentryPattern) return;
    counts[c.gentryPattern] += 1;
  });
  if (!counts.single && !counts.contested && !counts.weak) return undefined;
  // 同数按 contested > single > weak 取主导
  const winner = PRIORITY.reduce<GentryPattern>((best, p) => counts[p] > counts[best] ? p : best, PRIORITY[0]);
  if (winner === 'contested') return '乡里诸老分持，风闻易泄';
  if (winner === 'single') return '乡里三老把持，田册难过';
  return '宗族离散、乡老式微';
}

// ==================== v0.33 豪强「地方三老」势力动态项 ====================

/**
 * 三老把持度对豪强势力的动态贡献（守恒平移，非平加）。
 * - 以隐田率 hiddenLandRate 为核心（豪强根基，清丈直接作用其上）；
 *   gentryPattern 仅作定性外壳与分档微调，二者方向天然一致：清丈降隐田→豪强回落。
 * - 逐内地县（排除 isFrontierFort）汇总归一化并钳位；不设实体、不新增字段、
 *   纯函数、零主 RNG、旧档无感（旧档缺 gentryPattern 时按当前指标派生定性外壳，不写回）。
 * - 与 BASE_POWER.haoqiang 的底盘拆分配合，使开局总量近似不变（≈70，不清丈不误压 100/118 线）。
 */
const SANLAO_PATTERN_FACTOR: Record<GentryPattern, number> = {
  single: 1.08,
  contested: 1.00,
  weak: 0.94,
};
const SANLAO_POWER_SCALE = 0.6;
const SANLAO_POWER_CAP = 32;

export function sanlaoPowerContribution(state: GameState): number {
  if (!P2_FLAGS.gentryPattern) return 0;
  let raw = 0;
  Object.values(state.counties).forEach((c) => {
    if (c.isFrontierFort) return;
    const hidden = clamp(c.hiddenLandRate ?? 0.12, 0.02, 0.55);
    const hold = clamp((hidden - 0.02) / 0.28, 0, 1); // 隐田率核心：0.02 起把持渐生，0.30 封顶
    const pattern = c.gentryPattern ?? decideGentryPattern(c).winner;
    raw += hold * SANLAO_PATTERN_FACTOR[pattern];
  });
  return clamp(Math.round(raw * SANLAO_POWER_SCALE), 0, SANLAO_POWER_CAP);
}
