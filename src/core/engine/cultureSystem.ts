/**
 * 崇文殿文教系统（2026-11-26）
 *
 * 把设定里"空壳"的礼乐典仪、刊经史、修国史、兴学落地为可操作功能：
 * - 士林风向（scholarMood）为统一数值，由科场公否、刊书兴学、礼制奢俭共同影响；
 * - 三项文教工程按距京兆府远近定期，京畿快、远道慢，竣工才见效；
 * - 礼乐典仪三档国策，影响宗室/藩属/清流好感与风化；
 * - 每笔文教事项按年入台账，供大朝会"去岁实绩"奏报引用。
 *
 * 所有字段在旧档中缺省，读取处一律给默认值，保证存档兼容。
 */
import { CultureDeed, CultureProjectType, DaoId, GameState, RitualPolicy } from '../types/game';
import { distanceFromCapital } from './supplyTransfer';
import { ProjectPlan } from './sinongSystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const DEFAULT_RITUAL_POLICY: RitualPolicy = { sacrifice: '中', courtRitual: '中', dressCode: '中' };
export const DEFAULT_SCHOLAR_MOOD = 50;

/** 取礼乐典仪国策；旧档缺省按"旧制"中档 */
export function getRitualPolicy(state: GameState): RitualPolicy {
  return { ...DEFAULT_RITUAL_POLICY, ...(state.ritualPolicy ?? {}) };
}

/** 士林风向定性档（不向玩家露裸数字） */
export function scholarMoodLabel(state: GameState): string {
  const m = state.scholarMood ?? DEFAULT_SCHOLAR_MOOD;
  if (m >= 78) return '归心向学';
  if (m >= 60) return '士气振奋';
  if (m >= 42) return '观望自守';
  if (m >= 25) return '啧有烦言';
  return '士林怨望';
}

/** 增减士林风向，自动夹在 0-100 */
export function adjustScholarMood(state: GameState, delta: number): void {
  state.scholarMood = clamp((state.scholarMood ?? DEFAULT_SCHOLAR_MOOD) + delta, 0, 100);
}

/**
 * 2026-12-03 士林风向真实结算出口：士林风向不再只是展示数值。
 * - 寒门加成：风向 >= 78 时科场寒门录取额外 +0.05；<= 25 时 -0.05（世家把持）。
 * - 忠诚保持：风向高则官员自然忠诚流失减缓，风向低则加速。
 * - 史评加减：终局吏治维度按风向偏移。
 */
export function scholarMoodCommonerBias(state: GameState): number {
  const m = state.scholarMood ?? DEFAULT_SCHOLAR_MOOD;
  if (m >= 78) return 0.05;
  if (m <= 25) return -0.05;
  return 0;
}

/** 士林风向对官员忠诚自然流失的修正：返回本季额外流失（负数=减慢流失） */
export function scholarMoodLoyaltyDrift(state: GameState): number {
  const m = state.scholarMood ?? DEFAULT_SCHOLAR_MOOD;
  if (m >= 78) return -1;   // 士气振奋，官员安其位
  if (m <= 25) return 1;    // 士林怨望，人心思去
  return 0;
}

/** 士林风向对终局吏治史评的加减 */
export function scholarMoodScoreDelta(state: GameState): number {
  const m = state.scholarMood ?? DEFAULT_SCHOLAR_MOOD;
  if (m >= 78) return 4;
  if (m >= 60) return 2;
  if (m <= 25) return -4;
  if (m <= 42) return -2;
  return 0;
}

/** 崇文殿办事系数：翰林学士与礼部尚书在位且清流，则刊书兴学成效更著；世家掌礼部常借古制挠改革 */
export function wenhuaOfficeFactor(state: GameState): number {
  const hanlinId = state.centralOffices.hanlin_xueshi?.holderId;
  const libuId = state.centralOffices.libu_rites?.holderId;
  const hanlin = hanlinId ? state.officials[hanlinId] : undefined;
  const libu = libuId ? state.officials[libuId] : undefined;
  let f = 0.9;
  if (hanlin) {
    f += 0.06;
    if (hanlin.faction === 'shijia') f -= 0.05;
    if (hanlin.faction === 'qingliu') f += 0.04;
    f -= clamp(hanlin.corruption ?? 0, 0, 100) * 0.001;
  }
  if (libu) {
    f += 0.04;
    if (libu.faction === 'shijia') f -= 0.06;
    if (libu.faction === 'haoqiang') f -= 0.04;
    if (libu.faction === 'qingliu') f += 0.03;
  }
  return clamp(f, 0.62, 1.12);
}

/** 办事能力定性档 */
export function wenhuaOfficeLabel(state: GameState): string {
  const f = wenhuaOfficeFactor(state);
  if (f < 0.75) return '废弛';
  if (f < 0.9) return '掣肘';
  if (f < 1.02) return '称职';
  return '得力';
}

/** 文教工程工期：按距京兆府远近四档；国史在京修撰，不因道远而延 */
export function cultureProjectPlan(daoId: DaoId, type: CultureProjectType): ProjectPlan {
  const distance = distanceFromCapital(daoId);
  const distanceTier = distance === 0 ? '京畿' : distance < 130 ? '近畿' : distance < 180 ? '中道' : '远道';
  if (type === 'compile_history') {
    return { seasons: 2, distanceTier: '京畿', distance: 0 }; // 史馆在京，固定两季成书
  }
  const base = distance === 0 ? 1 : distance < 130 ? 2 : distance < 180 ? 3 : 4;
  // 刊经史需刻板颁行，比兴学多一季；远道最长六季
  return { seasons: Math.min(6, base + (type === 'publish_classics' ? 1 : 0)), distanceTier, distance };
}

/** 把文教事项写入按年台账；上限 400 条，避免存档膨胀 */
export function recordCultureDeed(
  state: GameState,
  action: CultureDeed['action'],
  phase: CultureDeed['phase'],
  detail: string,
  daoId?: DaoId,
): void {
  const daoName = daoId ? state.daos[daoId]?.name : undefined;
  const deeds = state.cultureDeeds ?? [];
  deeds.push({ year: state.year, turn: state.turn, action, phase, detail, daoId, daoName });
  state.cultureDeeds = deeds.length > 400 ? deeds.slice(-400) : deeds;
}

/** 取某一年的文教实绩；可再按事项类型过滤 */
export function cultureDeedsOfYear(state: GameState, year: number, action?: CultureDeed['action']): CultureDeed[] {
  return (state.cultureDeeds ?? []).filter((d) => d.year === year && (!action || d.action === action));
}

/** 礼制奢俭对士林风气的影响：隆盛糜费、简素近俗，皆非中立 */
export function ritualMoodDelta(policy: RitualPolicy): number {
  const rank = { 简: 0, 中: 1, 隆: 2 } as const;
  return (rank[policy.sacrifice] - 1) + (rank[policy.courtRitual] - 1) + (rank[policy.dressCode] - 1);
}
