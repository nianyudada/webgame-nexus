/**
 * 第4项：地方积案轻量事件（2026-12-05 用户定稿）。
 *
 * 边界：
 * - 只做县内案牍积压的轻变量，不另起独立司法系统、不新增独立地方压力值；
 * - 积案流向流民/隐田/械斗的压力，一律经 clampP2Modifier('localUnrest', ...) 进入已有通道；
 * - 掷骰使用派生独立种子，绝不消耗全局 rngSeed，保证固定种子 AB 对照可比；
 * - 玩家侧只给定性文案，不暴露案数、概率与修正值。
 */
import { CountyData, GameState } from '../types/game';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';
import { pushSeasonNotice } from './imperialIntelligence';

export const CASE_BACKLOG_MIN = 0;
export const CASE_BACKLOG_MAX = 12;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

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
  // 与 gentryPattern 使用同一派生思路，但 tag 不同，避免两个模块撞出相同序列。
  let h = seed >>> 0;
  h ^= h << 13;
  h ^= h >>> 17;
  h ^= h << 5;
  return (h >>> 0) / 4294967296;
}

/** 新档/旧档缺省的积案底数：只看已有县指标，不掷骰。 */
export function initialCaseBacklog(c: CountyData): number {
  if (!P2_FLAGS.localCaseBacklog) return 0;
  let v = 1;
  if (c.magistrateCorruption >= 55) v += 2;
  if (c.magistrateAdmin < 45) v += 1;
  if (c.security < 40) v += 1;
  if (c.refugees >= 30) v += 1;
  if ((c.taxArrears ?? 0) >= 600) v += 1;
  if (c.vacantSeasons > 0) v += 1;
  if (c.gentryPattern === 'weak') v += 1;
  return clamp(Math.round(v), 0, 6);
}

/** 季末推进：轻增轻减，上限 12；不直接改民心、隐田与流民。 */
export function advanceLocalCaseBacklog(state: GameState, county: CountyData): void {
  if (!P2_FLAGS.localCaseBacklog) return;
  const current = county.caseBacklog ?? initialCaseBacklog(county);
  let delta = 0;
  if (county.magistrateCorruption >= 55) delta += 1;
  if (county.magistrateAdmin < 45) delta += 1;
  if (county.vacantSeasons > 0) delta += 1;
  if (county.security < 40) delta += 1;
  if (county.refugees >= 30) delta += 1;
  if ((county.taxArrears ?? 0) >= 600) delta += 1;
  if (county.magistrateAdmin >= 65 && county.magistrateCorruption < 35) delta -= 1;
  if (county.security >= 75) delta -= 1;
  county.caseBacklog = clamp(current + delta, CASE_BACKLOG_MIN, CASE_BACKLOG_MAX);
}

/** 季末统一推进所有县的积案。 */
export function advanceLocalCaseBacklogs(state: GameState): void {
  if (!P2_FLAGS.localCaseBacklog) return;
  Object.values(state.counties).forEach((c) => advanceLocalCaseBacklog(state, c));
}

/** 积案只作为 localUnrest 的一个修正源；高压档也只给 +1，避免跳变。 */
export function localCaseBacklogUnrestSource(c: CountyData): number | undefined {
  if (!P2_FLAGS.localCaseBacklog) return undefined;
  const v = c.caseBacklog ?? 0;
  if (v >= 6) return 1;
  return undefined;
}

/**
 * 轻量事件：积压到一定程度后小概率发酵一次，同县至少隔三季。
 * 压力只通过 clampP2Modifier('localUnrest', ...) 落到流民，不新开变量。
 */
export function maybeFlareCountyCases(state: GameState, county: CountyData): boolean {
  if (!P2_FLAGS.localCaseBacklog) return false;
  const v = county.caseBacklog ?? 0;
  if (v < 6) return false;
  if (state.turn - (county.caseBacklogLastFlareTurn ?? -100) < 3) return false;
  if (independentRoll(state, 'case_backlog_flare', county.id) >= 0.35) return false;
  county.caseBacklogLastFlareTurn = state.turn;
  const pressure = Math.max(0, Math.round(clampP2Modifier('localUnrest', localCaseBacklogUnrestSource(county))));
  if (pressure > 0) county.refugees += pressure;
  pushSeasonNotice(state, `${county.name}案牍积压，争田械斗之讼株连不已，流民渐集。`);
  return true;
}

export function caseBacklogLabel(county: CountyData): string {
  if (!P2_FLAGS.localCaseBacklog) return '';
  const v = county.caseBacklog ?? 0;
  if (v >= 8) return '案牍淹滞';
  if (v >= 4) return '词讼稍积';
  return '案牍粗清';
}

export function countyCaseBacklogLine(county: CountyData): string {
  const label = caseBacklogLabel(county);
  return label ? `地方积案：${label}` : '';
}

/** 道域定性汇总：给司农寺简报用，只说风气不说数量。 */
export function daoCaseBacklogSummary(state: GameState, daoId: string): string | undefined {
  if (!P2_FLAGS.localCaseBacklog) return undefined;
  const counties = Object.values(state.counties).filter((c) => c.daoId === daoId && !c.isFrontierFort);
  if (!counties.length) return undefined;
  const heavy = counties.filter((c) => (c.caseBacklog ?? 0) >= 6).length;
  const clear = counties.filter((c) => (c.caseBacklog ?? 0) < 4).length;
  if (heavy > clear && heavy > 0) return '诸县案牍淹滞，争讼株连易生事端';
  return undefined;
}
