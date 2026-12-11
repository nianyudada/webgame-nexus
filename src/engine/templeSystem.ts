/**
 * 崇元庙系统（2026-11-21 新增）
 * - 先帝本纪：单条，登基首朝拟谥后生成（虚拟先帝结局），新开局覆盖，不占玩家结局评价。
 * - 列祖本纪：玩家自己的历代结局，仍由 annals.ts 存于 localStorage（UI 迁入崇元庙殿）。
 * - 三年一祭：耗银粮，小幅加皇权；可祭祀之年由礼部尚书上奏提醒，不在崇元庙设待办。
 */
import { GameState, PredecessorAnnalsEntry, Memorial } from '../types/game';
import { ECONOMY_SCALE } from './economyScale';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 三年祭祀：判定本年是否可祭（距上次祭祀满3年，且从未祭过则第4年起可祭） */
export function canPerformSacrifice(state: GameState): boolean {
  const rec = state.templeSacrifice;
  if (!rec || rec.totalSacrifices === 0) return state.year >= 4;
  return state.year - rec.lastSacrificeYear >= 3;
}

/** 祭祀耗费与收益（2026-12-03 三档规格：小祭/中祭/大祭） */
export type SacrificeTier = '小祭' | '中祭' | '大祭';
export const SACRIFICE_TIERS: Record<SacrificeTier, { silver: number; grain: number; favor: number; morale: number; blessingMerit: number }> = {
  '小祭': { silver: 1500 * ECONOMY_SCALE, grain: 1000 * ECONOMY_SCALE, favor: 2, morale: 1, blessingMerit: 1 },
  '中祭': { silver: 3000 * ECONOMY_SCALE, grain: 2000 * ECONOMY_SCALE, favor: 3, morale: 1, blessingMerit: 2 },
  '大祭': { silver: 6000 * ECONOMY_SCALE, grain: 4000 * ECONOMY_SCALE, favor: 5, morale: 2, blessingMerit: 4 },
};
export const SACRIFICE_COST_SILVER = SACRIFICE_TIERS['中祭'].silver;
export const SACRIFICE_COST_GRAIN = SACRIFICE_TIERS['中祭'].grain;
export const SACRIFICE_IMPERIAL_POWER_GAIN = 3;

/** 执行祭祀：耗钱粮、加皇权（体现为所有派系对皇权敬畏 + 民心小涨） */
export function performSacrifice(prev: GameState, tier: SacrificeTier = '中祭'): GameState {
  const state: GameState = structuredClone(prev);
  if (!canPerformSacrifice(state)) return state;
  const spec = SACRIFICE_TIERS[tier] ?? SACRIFICE_TIERS['中祭'];
  if (state.treasury < spec.silver || state.grain < spec.grain) return state;

  state.treasury -= spec.silver;
  state.grain -= spec.grain;
  // 2026-12-03：列祖法度落地——祭祀得先帝遗范庇佑，规格越高庇佑越厚
  const pred = state.predecessorAnnals;
  const merit = Math.max(spec.blessingMerit, pred ? clamp(Math.round(pred.totalScore / 25), 1, 4) : 2);
  state.templeSacrifice = {
    lastSacrificeYear: state.year,
    lastSacrificeTurn: state.turn,
    totalSacrifices: (state.templeSacrifice?.totalSacrifices ?? 0) + 1,
    blessingUntilTurn: state.turn + 4,
    blessingMerit: merit,
  };
  // 皇权小涨：五派对皇帝好感略升（敬畏），民心小涨
  (['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'] as const).forEach((fid) => {
    state.factions[fid].favor = clamp(state.factions[fid].favor + spec.favor, 0, 100);
  });
  state.nationalMorale = clamp(state.nationalMorale + spec.morale, 0, 100);
  state.chronicle.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category: '政事',
    summary: `帝亲祀崇元庙（${tier}），谒历代先君。耗银${spec.silver.toLocaleString()}两、粮${spec.grain.toLocaleString()}石，五派敬畏、民心稍安。`,
    notable: true,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
  state.toastMessage = `崇元庙${tier}告成，五派敬畏、民心稍安，先帝遗范庇佑四季。`;
  return state;
}

/** 礼部祭祀提醒奏章（advisory，非待办：resolved=true，仅作禀报） */
export function buildSacrificeReminder(state: GameState): Memorial | null {
  if (!canPerformSacrifice(state)) return null;
  if (state.memorials.some((m) => m.kind === 'sacrifice_reminder' && m.turn >= state.year * 4 - 3)) return null;
  const libuId = state.centralOffices.libu_rites?.holderId;
  const libu = libuId ? state.officials[libuId] : undefined;
  return {
    id: `mem_sacrifice_${state.year}`,
    turn: state.turn,
    kind: 'sacrifice_reminder',
    title: '礼部奏请岁祭崇元庙',
    senderName: libu?.name ?? '礼部尚书',
    senderOffice: '礼部',
    senderFaction: libu?.faction ?? 'shijia',
    body: `臣${libu?.name ?? '礼部尚书'}谨奏：今岁时序已届，依祖制三年一祭之例，请陛下择吉亲祀崇元庙，谒历代先君，以安宗社、固皇权。祭仪需银${SACRIFICE_COST_SILVER}两、粮${SACRIFICE_COST_GRAIN}石。此乃礼制常典，臣先禀明，陛下可于崇元庙自行降旨举行。`,
    resolved: true, // advisory，不占待办
    resolutionNote: '礼制禀报：可于崇元庙殿择时举祭。',
    choices: [],
  };
}

/** 生成先帝本纪（单条）。由登基首朝拟谥后调用。 */
export function buildPredecessorAnnals(
  state: GameState,
  params: {
    endingTriggerLabel: string;
    totalScore: number;
    posthumousChar: string;
    posthumousTemple: string;
    posthumousMeaning: string;
    summary: string;
    notableDeeds: string[];
  }
): PredecessorAnnalsEntry {
  return {
    id: 'predecessor',
    recordedAt: new Date().toISOString(),
    dynastyName: state.emperor.dynastyName,
    emperorName: '先帝',
    eraName: `${state.emperor.eraName}前朝`,
    reignYears: 25,
    endingTriggerLabel: params.endingTriggerLabel,
    totalScore: params.totalScore,
    posthumousChar: params.posthumousChar,
    posthumousTemple: params.posthumousTemple,
    posthumousMeaning: params.posthumousMeaning,
    summary: params.summary,
    notableDeeds: params.notableDeeds,
  };
}
