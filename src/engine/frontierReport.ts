/**
 * 边报三分类（2026-12-05 军政外交线第①块）
 *
 * 急报 / 探报 / 邀功报：与构陷密档同源的派生种子与证据定性，
 * 复用可靠度四档（确凿/可信/未确/风闻）与"互见抵牾"标签。
 *
 * 硬边界：
 * - 开关并入情报总 flag INTEL_INTEGRITY_FLAGS.corroboration；关闭时全部旁路，
 *   不写字段、不掷骰、不改可靠度，回到旧纯文本边报。
 * - 分类与注水只作用于情报自身的可靠度，不碰 threatLevel / pressure / 兵额，
 *   不改任何真实战场数值。
 * - 随机一律用独立派生种子（rngSeed + 用途盐 + 目标键 + 回合），不消费全局 rngSeed。
 * - 勘疑只产出定性提示，不揭开注水数值，不扩散到非边报密档。
 */
import { GameState, IntelLogEntry } from '../types/game';
import { SeededRng } from './rng';
import { INTEL_INTEGRITY_FLAGS } from './evidenceIntegrity';

/** 边报三分类：急报（边情吃紧）/ 探报（常规哨探）/ 邀功报（边将报捷邀赏） */
export type FrontierReportKind = 'urgent' | 'scout' | 'merit';

/** 边报注水档：0 无 / 1 微 / 2 中 / 3 重；只内部存储，不展示数值 */
export type FrontierReportInflation = 0 | 1 | 2 | 3;

const CONTRADICTION_TURNS = 8;
const REPORT_STALE_LIMIT = 8;

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function localRng(state: GameState, salt: string, key: string): SeededRng {
  return new SeededRng((state.rngSeed ^ hashString(salt) ^ hashString(key) ^ state.turn) | 0);
}

const entryKey = (e: Pick<IntelLogEntry, 'turn' | 'text'>): string => `${e.turn}|${e.text}`;

function isBorderEntry(entry: IntelLogEntry): boolean {
  return entry.category === 'border' || entry.category === 'foreign';
}

/** 分类结果：给定目标键与当季局势，返回分类 + 内部注水档。 */
export interface FrontierReportRoll {
  kind: FrontierReportKind;
  inflation: FrontierReportInflation;
}

/**
 * 判定一条边报的三分类与注水档。
 * - 战事/高威胁时"邀功报"概率略升（借边功邀赏者众）；
 * - 真急报注水最轻，邀功报注水最重；
 * - 同一目标键全季同结果（派生种子不含调用序），便于 AB 复现。
 */
export function rollFrontierReport(state: GameState, key: string, urgent: boolean): FrontierReportRoll | undefined {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return undefined;
  const rng = localRng(state, 'frontierReportKind', key);
  const atWar = state.campaigns.length > 0;
  const hotFrontier = Object.values(state.frontiers).some((f) => f.threatLevel >= 4);
  const meritChance = atWar ? 0.42 : hotFrontier ? 0.3 : 0.16;
  if (rng.chance(meritChance)) {
    return { kind: 'merit', inflation: rng.chance(0.5) ? 3 : 2 };
  }
  if (urgent) {
    return { kind: 'urgent', inflation: rng.chance(0.4) ? 1 : 0 };
  }
  return { kind: 'scout', inflation: 0 };
}

/** 注水只压低情报自身可靠度，不影响任何真实战场数值。 */
export function applyFrontierReportInflation(reliability: number, inflation: FrontierReportInflation | undefined): number {
  if (!INTEL_INTEGRITY_FLAGS.corroboration || !inflation) return reliability;
  return Math.max(20, Math.min(95, reliability - inflation * 2));
}

/** 把分类写入边报条目；关闭开关时什么都不做。 */
export function writeFrontierReport(
  state: GameState,
  entry: IntelLogEntry,
  key: string,
): void {
  if (!INTEL_INTEGRITY_FLAGS.corroboration || !isBorderEntry(entry)) return;
  const roll = rollFrontierReport(state, key, Boolean(entry.urgent));
  if (!roll) return;
  entry.reportKind = roll.kind;
  entry.reportInflation = roll.inflation;
  if (typeof entry.reliability === 'number') {
    entry.reliability = applyFrontierReportInflation(entry.reliability, roll.inflation);
  }
}

/** UI 定性标签（不露注水数值/概率）。 */
export function frontierReportKindLabel(kind: FrontierReportKind | undefined): string | undefined {
  if (!kind) return undefined;
  if (kind === 'urgent') return '急报';
  if (kind === 'merit') return '邀功报';
  return '探报';
}

/** 反间勘疑：对注水边报打"互见抵牾"标记，只产出定性，不揭注水档。 */
export function markFrontierReportContradictions(state: GameState): number {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return 0;
  const intel = state.intelligence;
  if (!intel || intel.level < 2) return 0;
  const flags = intel.contradictionFlags ?? {};
  const candidates = (intel.surveillanceLog ?? []).filter((l) =>
    isBorderEntry(l)
    && typeof l.reportInflation === 'number'
    && l.reportInflation >= 2
    && state.turn - l.turn <= REPORT_STALE_LIMIT
    && typeof flags[entryKey(l)] !== 'number'
  );
  if (!candidates.length) return 0;
  const rng = localRng(state, 'frontierContradiction', `${state.turn}`);
  if (!rng.chance(0.4)) return 0;
  const take = intel.level >= 3 ? 2 : 1;
  const chosen = candidates.slice(0, take);
  const next = { ...flags };
  chosen.forEach((l) => { next[entryKey(l)] = state.turn; });
  intel.contradictionFlags = next;
  return chosen.length;
}

/** 给定边报是否被勘疑标为"互见抵牾"，供 UI 输出定性标签。 */
export function frontierReportContradicted(state: GameState, entry: IntelLogEntry): boolean {
  if (!INTEL_INTEGRITY_FLAGS.corroboration || !isBorderEntry(entry)) return false;
  const marked = state.intelligence?.contradictionFlags?.[entryKey(entry)];
  return typeof marked === 'number' && Number.isFinite(marked) && state.turn - marked <= CONTRADICTION_TURNS;
}
