/**
 * 钱粮承办朝官可靠度（2026-12-05 第二批，独立开关 clerkReliability）
 *
 * 与勾当皇城司公事可靠度（GouDangOfficer.reliability）是两套独立定性，互不读写。
 * 本模块面向司农、度支、仓场这类承办差遣朝官（Official.clerkReliability）。
 *
 * 来源白名单：考课结果、举荐信用、贪腐赃迹、监差履历。
 * 效果：只走已有 clampP2Modifier 通道（clearLandResistance / localUnrest），
 *       制造上报偏差与信息噪声，不直接篡改国库实收基数。
 * 旧档缺省 undefined，按 normal 处理，不自动回填。
 */
import { Official, GameState } from '../types/game';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';

export type ClerkReliability = 'unreliable' | 'normal' | 'reliable';

/** 承办差遣职位 ID（司农、度支、仓场） */
const CLERK_OFFICE_IDS: ReadonlySet<string> = new Set([
  'dasinong_qing', 'hubu_shangshu', 'hubu', 'duzhi', 'cangchang',
]);
const GOOD_APPRAISALS: ReadonlySet<string> = new Set(['上上', '上', '优', '卓异']);
const BAD_APPRAISALS: ReadonlySet<string> = new Set(['下下', '下', '劣', '贪墨']);

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 该官员是否属于钱粮承办序列 */
export function isClerkOfficial(off: Official | undefined): boolean {
  if (!off || off.status !== 'active' || !off.officeId) return false;
  return CLERK_OFFICE_IDS.has(off.officeId);
}

/**
 * 依据白名单来源推导承办官可靠度（只读，不写字段）。
 * 考课优 + 举荐信用高 + 无贪迹 → reliable；
 * 考课劣 / 贪腐高 / 有赃罪旧案 / 举荐信用低 → unreliable。
 */
export function deriveClerkReliability(state: GameState, off: Official): ClerkReliability {
  if (!P2_FLAGS.clerkReliability) return 'normal';
  let score = 0;
  const grade = off.lastAppraisal as string | undefined;
  if (grade && GOOD_APPRAISALS.has(grade)) score += 2;
  if (grade && BAD_APPRAISALS.has(grade)) score -= 2;
  if (isFiniteNumber(off.recommendationCredit)) {
    if (off.recommendationCredit! >= 4) score += 1;
    if (off.recommendationCredit! <= -4) score -= 1;
  }
  if (isFiniteNumber(off.corruption)) {
    if (off.corruption! >= 60) score -= 2;
    else if (off.corruption! <= 25) score += 1;
  }
  if (off.scandalFlag || off.hiddenSecrets?.some((s) => s.includes('赃') || s.includes('受贿'))) score -= 2;
  if (off.dossierNotes?.some((s) => s.includes('贪') || s.includes('赃'))) score -= 1;
  // 监差履历：夺俸/被弹劾过者更谨慎，久任且无劣迹者更稳
  if ((off.salaryDockSeasons ?? 0) > 0) score -= 1;
  if (isFiniteNumber(off.tenureSeasons) && off.tenureSeasons! >= 8 && score >= 0) score += 1;
  if (score >= 2) return 'reliable';
  if (score <= -2) return 'unreliable';
  return 'normal';
}

/** 读取承办官可靠度：有显式字段直接用，否则按来源推导（旧档兼容） */
export function clerkReliabilityOf(state: GameState, off: Official | undefined): ClerkReliability {
  if (!P2_FLAGS.clerkReliability || !off) return 'normal';
  if (off.clerkReliability === 'unreliable' || off.clerkReliability === 'normal' || off.clerkReliability === 'reliable') {
    return off.clerkReliability;
  }
  return deriveClerkReliability(state, off);
}

const RELIABILITY_MOD: Record<ClerkReliability, number> = {
  unreliable: 1, normal: 0, reliable: -1,
};

/** 清丈阻力修正源：不可靠承办官上报失真、阻力上升；可靠者反之 */
export function clerkClearLandSource(state: GameState, off: Official | undefined): number | undefined {
  if (!P2_FLAGS.clerkReliability || !isClerkOfficial(off)) return undefined;
  return RELIABILITY_MOD[clerkReliabilityOf(state, off)] * 0.02;
}

/** 地方流民/抗税修正源：不可靠承办官催科失度，压力上升 */
export function clerkLocalUnrestSource(state: GameState, off: Official | undefined): number | undefined {
  if (!P2_FLAGS.clerkReliability || !isClerkOfficial(off)) return undefined;
  return RELIABILITY_MOD[clerkReliabilityOf(state, off)];
}

/** 展示用定性文案（不露数值） */
export function clerkReliabilityLine(state: GameState, off: Official | undefined): string {
  if (!P2_FLAGS.clerkReliability || !isClerkOfficial(off)) return '';
  switch (clerkReliabilityOf(state, off)) {
    case 'unreliable': return '钱粮奏报素多出入，须复核';
    case 'reliable': return '钱粮账目清核可凭';
    default: return '';
  }
}

/** 供 clampP2Modifier 调用的聚合源（多源叠加后统一钳位） */
export function clampClerkModifier(
  channel: 'clearLandResistance' | 'localUnrest',
  state: GameState,
  ...officials: (Official | undefined)[]
): number {
  const sources = officials.map((o) =>
    channel === 'clearLandResistance' ? clerkClearLandSource(state, o) : clerkLocalUnrestSource(state, o)
  );
  return clampP2Modifier(channel, ...sources);
}
