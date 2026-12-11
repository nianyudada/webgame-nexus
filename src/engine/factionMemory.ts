/**
 * 第3项上半：派系长期记忆（2026-12-05 用户定稿）。
 *
 * 硬约束：
 * - 积怨与 stanceTrend 严格分轨：前者是历史情绪，后者是士风倾向；互不读写；
 * - 只在派系危机「严加裁抑 / 暂予安抚」白名单点埋点，不产生独立事件、不自动生成弹劾；
 * - 只作用于安抚/裁抑的好感收益倍率，不改 power / eventModifier / stanceTrend / 危机阈值；
 * - 持续裁抑只增不减；搁置期（既不裁抑也不安抚）才按季小幅回落，下限 0；
 * - 连续安抚形成姑息惯性，只抬高下一次裁抑的反弹，不改其他通道；
 * - 玩家侧只给定性文案，不暴露内部数值；开关关闭时全链路短路。
 */
import type { FactionId, FactionState, GameState } from '../types/game';

export const GRUDGE_FACTIONS: readonly FactionId[] = [
  'qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch',
];

export const GRUDGE_MAX = 12;
/** 单次裁抑累积量：4 次即接近上限 */
export const GRUDGE_STEP_SUPPRESS = 3;
/** 安抚属主动消解，一次可减 4 点 */
export const GRUDGE_STEP_APPEASE = 4;
/** 搁置期每季自然回落 1 点 */
export const GRUDGE_IDLE_DECAY = 1;
/** 姑息惯性上限：3 次连续安抚封顶 */
export const APPEASE_STREAK_MAX = 3;
/** 搁置满 4 季才开始消解姑息惯性，避免短期轮询清零 */
export const APPEASE_STREAK_IDLE_SEASONS = 4;

export const FACTION_MEMORY_FLAGS = {
  factionGrudge: true,
  mentorNetwork: true,
} as const;

export type FactionMemoryModule = keyof typeof FACTION_MEMORY_FLAGS;

/** 诊断用：切换单个模块，便于固定种子 AB 对照。 */
export function setFactionMemoryFlag(module: FactionMemoryModule, enabled: boolean): void {
  (FACTION_MEMORY_FLAGS as Record<FactionMemoryModule, boolean>)[module] = enabled;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isGrudgeFaction(fid: FactionId): boolean {
  return (GRUDGE_FACTIONS as readonly string[]).includes(fid);
}

/** 读取积怨值；开关关闭、旧档缺省、非法值一律按 0 处理。 */
export function getFactionGrudge(state: GameState, fid: FactionId): number {
  if (!FACTION_MEMORY_FLAGS.factionGrudge || !isGrudgeFaction(fid)) return 0;
  const f = state.factions?.[fid];
  if (!f || !finite(f.factionGrudge)) return 0;
  return clamp(f.factionGrudge, 0, GRUDGE_MAX);
}

/** 读取姑息惯性；只影响裁抑反弹。 */
export function getAppeaseStreak(state: GameState, fid: FactionId): number {
  if (!FACTION_MEMORY_FLAGS.factionGrudge || !isGrudgeFaction(fid)) return 0;
  const f = state.factions?.[fid];
  if (!f || !finite(f.appeaseStreak)) return 0;
  return clamp(f.appeaseStreak, 0, APPEASE_STREAK_MAX);
}

/**
 * 白名单唯一埋点：派系危机裁决后调用。
 * 同一季先安抚后裁抑时，以最后一次动作作为「本季有处置」标记；积怨数值各自结算。
 */
export function noteFactionGrudge(state: GameState, fid: FactionId, kind: 'suppress' | 'appease'): void {
  if (!FACTION_MEMORY_FLAGS.factionGrudge || !isGrudgeFaction(fid)) return;
  const f: FactionState | undefined = state.factions?.[fid];
  if (!f) return;

  const cur = getFactionGrudge(state, fid);
  const streak = getAppeaseStreak(state, fid);
  if (kind === 'suppress') {
    f.factionGrudge = clamp(cur + GRUDGE_STEP_SUPPRESS, 0, GRUDGE_MAX);
    f.appeaseStreak = 0;
    f.factionMemoryAction = 'suppress';
  } else {
    f.factionGrudge = clamp(cur - GRUDGE_STEP_APPEASE, 0, GRUDGE_MAX);
    // 只有「上次处置也是安抚」才算连续安抚；中间出现裁抑即断链
    f.appeaseStreak = f.factionMemoryAction === 'appease'
      ? clamp(streak + 1, 0, APPEASE_STREAK_MAX)
      : 1;
    f.factionMemoryAction = 'appease';
  }
  f.factionMemoryTurn = state.turn;
  f.factionIdleSeasons = 0;
}

/**
 * 季末结算：必须在 state.turn += 1 之前调用。
 * 仅「本季无任何处置」的派系进入搁置期，才开始自然回落。
 */
export function settleFactionGrudge(state: GameState): void {
  if (!FACTION_MEMORY_FLAGS.factionGrudge) return;
  GRUDGE_FACTIONS.forEach((fid) => {
    const f = state.factions?.[fid];
    if (!f) return;
    if (f.factionMemoryTurn === state.turn) return; // 本季有处置，暂停自然回落

    const idle = finite(f.factionIdleSeasons) ? clamp(f.factionIdleSeasons, 0, 999) + 1 : 1;
    f.factionIdleSeasons = idle;
    const cur = getFactionGrudge(state, fid);
    if (cur > 0) f.factionGrudge = Math.max(0, cur - GRUDGE_IDLE_DECAY);
    if (idle >= APPEASE_STREAK_IDLE_SEASONS) {
      const streak = getAppeaseStreak(state, fid);
      if (streak > 0) f.appeaseStreak = Math.max(0, streak - 1);
    }
  });
}

/**
 * 安抚收益倍率：积怨满格时收益减半（0.5），无积怨时 1。
 * 只返回倍率，不直接改 favor。
 */
export function appeaseFavorMultiplier(state: GameState, fid: FactionId): number {
  const g = getFactionGrudge(state, fid);
  return clamp(1 - g / (GRUDGE_MAX * 2), 0.5, 1);
}

/**
 * 裁抑反弹倍率：连续安抚满 3 次时，裁抑的好感损失最多增加 50%。
 * 只返回倍率，不直接改 favor。
 */
export function suppressFavorMultiplier(state: GameState, fid: FactionId): number {
  const s = getAppeaseStreak(state, fid);
  return clamp(1 + (s / APPEASE_STREAK_MAX) * 0.5, 1, 1.5);
}

/** 定性标签：玩家只看得到「积怨未消 / 久被姑息」，看不到数值。 */
export function factionMemoryLabel(state: GameState, fid: FactionId): string {
  if (!FACTION_MEMORY_FLAGS.factionGrudge) return '';
  const g = getFactionGrudge(state, fid);
  const s = getAppeaseStreak(state, fid);
  if (g >= 6) return '积怨未消';
  if (g >= 3) return '余怨未平';
  if (s >= 2) return '久被姑息';
  return '';
}

/** 危机折正文用的一句定性提示；无积怨/姑息时返回空串。 */
export function factionMemorySentence(state: GameState, fid: FactionId): string {
  const label = factionMemoryLabel(state, fid);
  if (!label) return '';
  if (label === '久被姑息') return '此派久被姑息，一旦裁抑，反弹必烈。';
  return `此派${label}，温旨安抚未可即释前嫌。`;
}
