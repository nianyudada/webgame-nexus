/**
 * 宫闱联络（2026-12-05 内廷、宗室、后妃线第①块）
 *
 * 后宫信息暗流：周期性低频风闻 + 高怨望追加外泄风闻，归入皇城司同一情报池。
 *
 * 硬边界：
 * - 独立开关 P2_FLAGS.palaceLiaison；关闭时全旁路，不掷骰、不写字段、不改可靠度。
 * - 只产出情报（IntelLogEntry），不改派系好感 / 皇权 / 叛乱压力 / 怨望本身。
 * - 随机一律用独立派生种子（rngSeed + 用途盐 + 目标键 + 回合），不消费全局 rngSeed。
 * - 可靠度只写数值，四档定性由现有 reliabilityLabel 统一输出；文案只定性，不露数值。
 * - 基础风闻至少间隔 PALACE_LIAISON_MIN_INTERVAL 季；高怨望追加按后妃分别冷却，防刷屏。
 */
import { GameState, IntelLogEntry } from '../types/game';
import { SeededRng } from './rng';
import { P2_FLAGS } from './p2Modifiers';

/** 基础风闻最少间隔（季） */
export const PALACE_LIAISON_MIN_INTERVAL = 4;
/** 后妃怨望追加风闻阈值 */
export const CONSORT_RESENTMENT_THRESHOLD = 70;
/** 同一后妃外泄风闻冷却（季） */
const CONSORT_LEAK_COOLDOWN = 6;
/** 情报池上限，与 imperialIntelligence 一致 */
const LOG_LIMIT = 60;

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

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** 可靠度派生：后妃影响力 + 宦官得势 - 打压造成的噤声。只写数值，不定档。 */
function liaisonReliability(state: GameState, influence: number, negative: boolean): number {
  const eunuchFavor = state.factions?.eunuch?.favor ?? 50;
  const pressure = state.eunuchPressureStreak ?? 0;
  const base = 48 + influence * 0.18 + (eunuchFavor - 50) * 0.2 - pressure * 3;
  return clamp(negative ? base - 20 : base, 20, 90);
}

function stamp(state: GameState): { year: number; season: GameState['season'] } {
  return { year: state.year, season: state.season };
}

function pushEntry(state: GameState, entry: IntelLogEntry): void {
  const intel = state.intelligence;
  if (!intel) return;
  if ((intel.surveillanceLog ?? []).some((l) => l.text === entry.text)) return;
  intel.surveillanceLog = [...(intel.surveillanceLog ?? []), entry].slice(-LOG_LIMIT);
}

function eunuchName(state: GameState): string {
  return state.tutorial?.eunuchName ?? '王谨';
}

/**
 * 每季宫闱联络产出。返回本次新增条目数（0~2）。
 * 调用方应在 processIntelligenceSeason 内、皇城司情报产出之后调用。
 */
export function maybeGeneratePalaceLiaisonIntel(state: GameState): number {
  if (!P2_FLAGS.palaceLiaison) return 0;
  const intel = state.intelligence;
  if (!intel || intel.level <= 0) return 0;
  const consorts = (state.consorts ?? []).filter((c) => c.alive);
  if (consorts.length === 0) return 0;

  let added = 0;

  // === 基础：低频周期风闻（每若干季最多一条） ===
  const last = intel.palaceLiaisonLastTurn ?? -99;
  if (state.turn - last >= PALACE_LIAISON_MIN_INTERVAL) {
    const rng = localRng(state, 'palaceLiaison', `${state.turn}`);
    if (rng.chance(0.5)) {
      const target = [...consorts].sort((a, b) => (b.influence ?? 0) - (a.influence ?? 0))[0];
      const eunuchFavor = state.factions?.eunuch?.favor ?? 50;
      const pressure = state.eunuchPressureStreak ?? 0;
      const reliability = liaisonReliability(state, target.influence ?? 40, false);
      let text: string;
      if (pressure >= 2) {
        text = `风闻：宫中${target.name}一举一动，内廷近多避讳，都知${eunuchName(state)}所奏亦多顾忌，虚实未明。`;
      } else if (eunuchFavor >= 60) {
        text = `密档：内廷耳目报${target.name}近日与外廷略有书问往来，都知${eunuchName(state)}有所觉察，未详其故。`;
      } else {
        text = `风闻：宫中${target.name}深居简出，外廷动静未得其详，内侍省所报亦只影响而已。`;
      }
      pushEntry(state, {
        turn: state.turn,
        ...stamp(state),
        target: target.name,
        text,
        core: text,
        reporterName: eunuchName(state),
        category: 'command',
        intelLevel: intel.level as 1 | 2 | 3,
        reliability,
        refKeys: [`consort:${target.id}`],
      });
      intel.palaceLiaisonLastTurn = state.turn;
      added += 1;
    }
  }

  // === 追加：高怨望后妃外泄风闻（按人分别节流，最多一条） ===
  const leakMap = { ...(intel.palaceLiaisonLeakLastTurn ?? {}) };
  for (const c of consorts) {
    if ((c.resentment ?? 0) < CONSORT_RESENTMENT_THRESHOLD) continue;
    const prev = leakMap[c.id] ?? -99;
    if (state.turn - prev < CONSORT_LEAK_COOLDOWN) continue;
    const rng = localRng(state, 'palaceLiaisonLeak', c.id);
    if (!rng.chance(0.5)) continue;
    const reliability = liaisonReliability(state, c.influence ?? 40, true);
    const text = `风闻：${c.name}怨望形于颜色，母族时有怨言，宫中言语恐外泄生事，然未有实据。`;
    pushEntry(state, {
      turn: state.turn,
      ...stamp(state),
      target: c.name,
      text,
      core: text,
      reporterName: eunuchName(state),
      category: 'command',
      intelLevel: 1,
      reliability,
      refKeys: [`consort:${c.id}`],
    });
    leakMap[c.id] = state.turn;
    added += 1;
    break;
  }
  intel.palaceLiaisonLeakLastTurn = leakMap;

  return added;
}
