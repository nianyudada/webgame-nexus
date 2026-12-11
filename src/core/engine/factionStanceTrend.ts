/**
 * P2-④ 派系倾向（stanceTrend，2026-12-04 用户定稿）。
 *
 * 硬约束：
 * - 只给五派（清流/勋贵/世家/豪强/宦官）生成与计算，皇权 imperial 不参与；
 * - 不挂 eventModifier、不劫持 adjustFavor，只在白名单业务点显式埋点；
 * - 值域 [-2,2]，一位小数；每季净变化硬限 ±0.5，季末固定向 0 回落 0.1；
 * - 三通道（vetoChance / impeachmentHeat / appeaseGain）经 clampP2Modifier 与其他来源整体钳位；
 * - 不改 power / favor / warningThreshold / rebellionPressure 等原有数值；
 * - 玩家侧只给定性文案，不暴露数值；开关关闭时全链路短路。
 *
 * 通道与派系对应（本模块内聚，调参只改映射表）：
 * - vetoChance：枢密使所属派系（非五派则回退勋贵）——封驳由枢密使执行；
 * - impeachmentHeat：清流——御史台风闻纠劾主导弹劾热度；
 * - appeaseGain：勋贵——主战派态度决定求和盟约回升空间。
 */
import { FactionId, FactionState, GameState } from '../types/game';
import { P2_FLAGS, P2ModifierChannel } from './p2Modifiers';

export const STANCE_TREND_FACTIONS: readonly FactionId[] = [
  'qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch',
];

export const STANCE_TREND_MIN = -2;
export const STANCE_TREND_MAX = 2;
/** 单派每季净变化硬上限 */
export const STANCE_TREND_QUARTER_CAP = 0.5;
/** 季末固定回落量 */
export const STANCE_TREND_DECAY = 0.1;

/** 单次埋点增量（用户定稿） */
export const STANCE_TREND_STEP = {
  /** 高争议廷议立场 */
  debateHigh: 0.5,
  /** 低争议廷议立场（折半，保守） */
  debateLow: 0.25,
  /** 派系危机安抚 / 打压 */
  crisis: 0.5,
  /** 拜相 / 贬谪坐罪等重臣得失势 */
  heavy: 0.75,
  /** 派系事件 shiftFavor 默认档 */
  factionEvent: 0.25,
  /** 派系事件小幅好感变动档 */
  factionEventSmall: 0.1,
} as const;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const round1 = (v: number): number => Math.round(v * 10) / 10;
// 季度配额允许 0.75 这类两位小数增量；只要求最终 stanceTrend 保留一位小数
const round2 = (v: number): number => Math.round(v * 100) / 100;
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 皇权不生成、不计算 stanceTrend */
export function isStanceTrendFaction(fid: FactionId): boolean {
  return (STANCE_TREND_FACTIONS as readonly string[]).includes(fid);
}

function quarterDeltaOf(f: FactionState, turn: number): number {
  // 换季而未被 settle 清理（旧档 / 调试注入）时，视为新一季从 0 起算
  if (!isFiniteNumber(f.stanceTrendQuarter) || f.stanceTrendQuarter !== turn) return 0;
  return isFiniteNumber(f.stanceTrendQuarterDelta) ? clamp(f.stanceTrendQuarterDelta, -2, 2) : 0;
}

/**
 * 白名单唯一写入口：把一次业务事件的倾向增量计入本季配额。
 * 只有五派、开关开启时生效；不触碰 power / favor / eventModifier。
 */
export function noteStanceTrend(
  state: GameState,
  fid: FactionId,
  delta: number,
): void {
  if (!P2_FLAGS.stanceTrend) return;
  if (!isStanceTrendFaction(fid)) return;
  const f = state.factions[fid];
  if (!f || !isFiniteNumber(delta) || delta === 0) return;
  const current = quarterDeltaOf(f, state.turn);
  f.stanceTrendQuarter = state.turn;
  f.stanceTrendQuarterDelta = round2(clamp(current + delta, -2, 2));
}

/** 派系危机：严加裁抑 → 士风持重；暂予安抚 → 多有躁进之论 */
export function noteCrisisStanceTrend(
  state: GameState,
  fid: FactionId,
  kind: 'suppress' | 'concede',
): void {
  noteStanceTrend(state, fid, kind === 'suppress' ? -STANCE_TREND_STEP.crisis : STANCE_TREND_STEP.crisis);
}

/** 派系事件 shiftFavor：好感上升视为得势躁进，下降视为受挫持重 */
export function noteFactionEventStanceTrend(
  state: GameState,
  fid: FactionId,
  favorDelta: number,
): void {
  if (!isFiniteNumber(favorDelta) || favorDelta === 0) return;
  const mag = Math.abs(favorDelta) >= 4 ? STANCE_TREND_STEP.factionEvent : STANCE_TREND_STEP.factionEventSmall;
  noteStanceTrend(state, fid, Math.sign(favorDelta) * mag);
}

/**
 * 廷议立场：按该派表态带来的好感方向记倾向。
 * 玩家采纳其主张（favor +）→ 该派躁进；否（favor -）→ 该派持重。
 */
export function noteDebateStanceTrend(
  state: GameState,
  entries: readonly { faction: FactionId; favorDelta: number }[],
  dispute: 'high' | 'low' = 'high',
): void {
  const mag = dispute === 'high' ? STANCE_TREND_STEP.debateHigh : STANCE_TREND_STEP.debateLow;
  entries.forEach((e) => {
    if (e.favorDelta) noteStanceTrend(state, e.faction, Math.sign(e.favorDelta) * mag);
  });
}

/**
 * 理念标签：先把同一派的多标签好感合并，再按净方向记一次，避免多标签叠加成噪声。
 */
export function noteIdeologyTagStanceTrend(
  state: GameState,
  deltas: Partial<Record<FactionId, number>>,
  dispute: 'high' | 'low' = 'high',
): void {
  const mag = dispute === 'high' ? STANCE_TREND_STEP.debateHigh : STANCE_TREND_STEP.debateLow;
  STANCE_TREND_FACTIONS.forEach((fid) => {
    const v = deltas[fid];
    if (isFiniteNumber(v) && v !== 0) noteStanceTrend(state, fid, Math.sign(v) * mag);
  });
}

/** 重臣得失势：拜相 +0.75，贬谪坐罪 -0.75 */
export function noteHeavyMinisterStanceTrend(
  state: GameState,
  fid: FactionId,
  kind: 'gain' | 'loss',
): void {
  noteStanceTrend(state, fid, kind === 'gain' ? STANCE_TREND_STEP.heavy : -STANCE_TREND_STEP.heavy);
}

/**
 * 季末结算：本季配额先做 ±0.5 硬限，再固定向 0 回落 0.1。
 * 结果钳位到 [-2,2] 并保留一位小数；随后清空配额，下一季重新累计。
 */
export function settleFactionStanceTrend(state: GameState): void {
  if (!P2_FLAGS.stanceTrend) return;
  STANCE_TREND_FACTIONS.forEach((fid) => {
    const f = state.factions[fid];
    if (!f) return;
    const current = isFiniteNumber(f.stanceTrend) ? clamp(f.stanceTrend, STANCE_TREND_MIN, STANCE_TREND_MAX) : 0;
    const raw = quarterDeltaOf(f, state.turn);
    const applied = clamp(raw, -STANCE_TREND_QUARTER_CAP, STANCE_TREND_QUARTER_CAP);
    let next = round1(current + applied);
    if (next > 0) next = round1(Math.max(0, next - STANCE_TREND_DECAY));
    else if (next < 0) next = round1(Math.min(0, next + STANCE_TREND_DECAY));
    f.stanceTrend = round1(clamp(next, STANCE_TREND_MIN, STANCE_TREND_MAX));
    f.stanceTrendQuarterDelta = 0;
    f.stanceTrendQuarter = state.turn;
  });
}

/** 三通道对应的派系，单一来源，便于 AB 对照复现 */
const CHANNEL_FACTION: Partial<Record<P2ModifierChannel, FactionId>> = {
  vetoChance: 'xungui',
  impeachmentHeat: 'qingliu',
  appeaseGain: 'xungui',
};

/** 每单位 stanceTrend 的通道系数：+2 时分别 +0.015 / +1 / -0.06 */
const CHANNEL_PER_UNIT: Record<'vetoChance' | 'impeachmentHeat' | 'appeaseGain', number> = {
  vetoChance: 0.0075,
  impeachmentHeat: 0.5,
  appeaseGain: -0.03,
};

function channelFaction(state: GameState, channel: P2ModifierChannel): FactionId | undefined {
  if (channel !== 'vetoChance') return CHANNEL_FACTION[channel];
  // 封驳看实际枢密使所属派系；皇权/缺员/非五派时回退勋贵（沿用原有 xunguiFavor 口径）
  const holderId = state.centralOffices.shumishi?.holderId;
  const fid = holderId ? state.officials[holderId]?.faction : undefined;
  return fid && isStanceTrendFaction(fid) ? fid : 'xungui';
}

/**
 * 交给 clampP2Modifier 的单一修正源；开关关闭 / 无值 / 非三通道返回 undefined（等效 0）。
 */
export function stanceTrendModifierSource(
  state: GameState,
  channel: P2ModifierChannel,
): number | undefined {
  if (!P2_FLAGS.stanceTrend) return undefined;
  const perUnit = CHANNEL_PER_UNIT[channel as keyof typeof CHANNEL_PER_UNIT];
  if (typeof perUnit !== 'number') return undefined;
  const fid = channelFaction(state, channel);
  if (!fid) return undefined;
  const f = state.factions[fid];
  if (!f || !isFiniteNumber(f.stanceTrend)) return undefined;
  const trend = clamp(f.stanceTrend, STANCE_TREND_MIN, STANCE_TREND_MAX);
  return round1(trend * perUnit * 1000) / 1000;
}

/** 定性文案：不露数值 */
export function stanceTrendText(value: number | undefined): string {
  if (!P2_FLAGS.stanceTrend) return '';
  const v = isFiniteNumber(value) ? clamp(value, STANCE_TREND_MIN, STANCE_TREND_MAX) : 0;
  if (v <= -1) return '士风持重';
  if (v >= 1) return '多有躁进之论';
  return '持论平稳';
}

export function factionStanceTrendText(state: GameState, fid: FactionId): string {
  if (!P2_FLAGS.stanceTrend || !isStanceTrendFaction(fid)) return '';
  return stanceTrendText(state.factions[fid]?.stanceTrend);
}

/** 皇城司密折 / 季末风闻用整句，只追加定性描述 */
export function factionStanceTrendSentence(state: GameState, fid: FactionId): string {
  const label = factionStanceTrendText(state, fid);
  if (!label) return '';
  return `${label}`;
}
