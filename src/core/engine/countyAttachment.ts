/**
 * 第4项：县令地方依附度（2026-12-05 用户定稿）。
 *
 * 硬边界：
 * - 依附度是趋势修正，不是锁死结果：不改写贪腐、不改写乡绅标签、不改派系 stanceTrend；
 * - 久任高依附可出现在清廉官员身上，只让民情上报自带回护偏差；
 * - 异地转任只给当季一次性 localUnrest 脉冲，下一季即清，不形成持续多季高额惩罚；
 * - 与 gentryPattern 只做轻微软倾斜，不强制覆盖乡绅立场；
 * - 所有对地方压力的影响统一经 clampP2Modifier('localUnrest', ...) 收口。
 */
import { CountyData, GameState, Official } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';

export const COUNTY_ATTACHMENT_MIN = 0;
export const COUNTY_ATTACHMENT_MAX = 100;
/** 异地转任当季的一次性扰动；只经 localUnrest 通道 +1，绝不跨季累积。 */
export const TRANSFER_SHOCK_UNREST = 1;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function patternTilt(c: CountyData): number {
  if (c.gentryPattern === 'single') return 6;
  if (c.gentryPattern === 'contested') return 2;
  if (c.gentryPattern === 'weak') return -3;
  return 0;
}

/** 开局/新任时的起始依附度：只给倾向，不预置“必贪”结论。 */
export function initialCountyAttachment(c: CountyData, official?: Official): number {
  if (!P2_FLAGS.countyAttachment) return 28;
  let v = 28;
  v += Math.min(16, (c.magistrateTenure ?? 0) * 1.2);
  v += patternTilt(c);
  if (c.magistrateFaction === 'shijia' || c.magistrateFaction === 'haoqiang') v += 5;
  if (official && official.loyalty >= 80) v -= 4;
  return clamp(Math.round(v), 12, 72);
}

function attachmentTarget(c: CountyData): number {
  let v = 32 + Math.min(28, (c.magistrateTenure ?? 0) * 1.5);
  v += patternTilt(c);
  if (c.magistrateFaction === 'shijia' || c.magistrateFaction === 'haoqiang') v += 5;
  // 清廉高才也可久任：只轻微压低目标，不制造“久任必贪”的硬映射。
  if (c.magistrateAdmin >= 70 && c.magistrateCorruption < 30) v -= 4;
  return clamp(Math.round(v), 15, 90);
}

function holderOf(c: CountyData): string | null {
  return c.magistrateOfficialId ?? c.magistrateId ?? null;
}

/** 季末推进：每季最多 ±2，形成慢变量；缺官时缓慢回落。 */
export function advanceCountyAttachment(state: GameState, county: CountyData): void {
  if (!P2_FLAGS.countyAttachment) return;
  const holder = holderOf(county);
  // 缺官口径以 vacantSeasons 为准（出缺的实体离任由 countySeatSync 统一清平铺字段）。
  if (!holder || county.vacantSeasons > 0) {
    county.magistrateAttachment = clamp((county.magistrateAttachment ?? 28) - 1, 10, COUNTY_ATTACHMENT_MAX);
    county.attachmentHolderId = null;
    return;
  }
  const current = county.magistrateAttachment ?? initialCountyAttachment(county, state.officials[holder]);
  // 旧档或绕过常规任免的换人：重新起算，但不伪造转任脉冲。
  if (county.attachmentHolderId && county.attachmentHolderId !== holder) {
    county.magistrateAttachment = initialCountyAttachment(county, state.officials[holder]);
    county.attachmentHolderId = holder;
    return;
  }
  const delta = clamp(attachmentTarget(county) - current, -2, 2);
  county.magistrateAttachment = clamp(current + delta, COUNTY_ATTACHMENT_MIN, COUNTY_ATTACHMENT_MAX);
  county.attachmentHolderId = holder;
}

/** 季末统一推进所有县的依附度。 */
export function advanceCountyAttachments(state: GameState): void {
  if (!P2_FLAGS.countyAttachment) return;
  Object.values(state.counties).forEach((c) => advanceCountyAttachment(state, c));
}

/** 任免白名单埋点：仅在知县/寨主/堡监押换人时调用。 */
export function onCountyMagistrateAppointment(
  state: GameState,
  county: CountyData,
  previousHolderId: string | null | undefined,
  /** 全员轮转是常规制度性换任，不制造全国同季的「突兀异地转任」民变脉冲。 */
  suppressTransferShock = false,
): void {
  if (!P2_FLAGS.countyAttachment) return;
  const holder = holderOf(county);
  county.magistrateAttachment = initialCountyAttachment(county, state.officials[holder ?? '']);
  county.attachmentHolderId = holder;
  county.attachmentTransferShockTurn = previousHolderId && previousHolderId !== holder && !suppressTransferShock
    ? state.turn
    : undefined;
}

/** 离任出缺：保留已积累的地方关系，只清空持有人，避免回任时凭空重算。 */
export function onCountyMagistrateVacated(county: CountyData): void {
  if (!P2_FLAGS.countyAttachment) return;
  county.attachmentHolderId = null;
}

/** 当季脉冲供 localUnrest 统一出口读取；季末统一清除。 */
export function countyAttachmentUnrestSource(state: GameState, county: CountyData): number | undefined {
  if (!P2_FLAGS.countyAttachment) return undefined;
  return county.attachmentTransferShockTurn === state.turn ? TRANSFER_SHOCK_UNREST : undefined;
}

/** 季末清除一次性脉冲：必须在所有 localUnrest 结算点之后调用。 */
export function consumeCountyTransferShocks(state: GameState): void {
  if (!P2_FLAGS.countyAttachment) return;
  Object.values(state.counties).forEach((c) => {
    if (c.attachmentTransferShockTurn === state.turn) c.attachmentTransferShockTurn = undefined;
  });
}

/**
 * 上报偏差：高依附更倾向回护，低依附更容易夸大乱象。
 * 只用于简报/卷宗展示，不回写 county 的真实 morale / refugees。
 */
export function countyReportBias(county: CountyData): -1 | 0 | 1 {
  if (!P2_FLAGS.countyAttachment) return 0;
  const v = county.magistrateAttachment ?? 28;
  if (v >= 68) return -1;
  if (v <= 24) return 1;
  return 0;
}

export function countyReportedMorale(county: CountyData): number {
  const bias = countyReportBias(county);
  const v = county.morale ?? 60;
  return clamp(v + (bias < 0 ? 4 : bias > 0 ? -3 : 0), 5, 100);
}

export function countyReportedRefugees(county: CountyData): number {
  const bias = countyReportBias(county);
  const v = county.refugees ?? 0;
  if (bias < 0) return Math.max(0, v - Math.min(3, Math.floor(v * 0.08)));
  if (bias > 0) return v + 1;
  return v;
}

/** 乡绅士风定性：借“持重/躁进”口径，但只读、不写派系倾向与乡绅标签。 */
export function countyGentryInclination(county: CountyData): string {
  if (!P2_FLAGS.countyAttachment) return '';
  const v = county.magistrateAttachment ?? 28;
  const backlog = county.caseBacklog ?? 0;
  if (v >= 68 && backlog < 6) return '士风持重，民情上达多所回护';
  if (v >= 68 && backlog >= 6) return '多有躁进之论，案牍亦见壅积';
  if (v <= 24) return '与地方稍疏，民隐少有遮饰';
  return '';
}

export function countyAttachmentLine(county: CountyData): string {
  const v = county.magistrateAttachment;
  if (!P2_FLAGS.countyAttachment || v === undefined) return '';
  let label = '地方关系尚浅';
  if (v >= 68) label = '深结乡里';
  else if (v >= 45) label = '渐有根柢';
  else if (v <= 24) label = '与乡土疏阔';
  return `${label}；民情${countyReportBias(county) < 0 ? '上达时多所回护' : countyReportBias(county) > 0 ? '上达较为直切' : '上达尚无偏倚'}`;
}

/** 道域定性汇总：给司农寺简报用，不暴露任何数值。 */
export function daoCountyAttachmentSummary(state: GameState, daoId: string): string | undefined {
  if (!P2_FLAGS.countyAttachment) return undefined;
  const counties = Object.values(state.counties).filter((c) => c.daoId === daoId && !c.isFrontierFort);
  if (!counties.length) return undefined;
  const high = counties.filter((c) => (c.magistrateAttachment ?? 28) >= 68).length;
  const low = counties.filter((c) => (c.magistrateAttachment ?? 28) <= 24).length;
  if (high > low && high > 0) return '县令久任地方，民情奏报每多回护';
  if (low > high && low > 0) return '县令与乡土稍疏，民隐少有遮饰';
  return undefined;
}
