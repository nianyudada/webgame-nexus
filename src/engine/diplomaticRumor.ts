/**
 * 质子与和亲公主风闻（2026-12-05 内廷、宗室、后妃线第③块）
 *
 * 和亲成立 / 廷议留质子后，持续产出低等级情报风闻，归入皇城司同一情报池。
 *
 * 硬边界：
 * - 独立开关 P2_FLAGS.diplomaticRumor；关闭时字段写入、季末产出、校验全旁路，
 *   回到旧行为（廷议仍只有一次性文案，和亲不写情报池）。
 * - 风闻只进 intelligence.surveillanceLog；不直接改 threatLevel / pressure /
 *   covenant / 派系好感 / 皇权，也不新增独立压力值。
 * - 随机一律用独立派生种子（rngSeed + 用途盐 + 目标键 + 回合），不消费全局 rngSeed。
 * - 可靠度只写数值；四档定性（确凿/可信/未确/风闻）由 reliabilityLabel 统一输出。
 * - 低频节流：每名质子/和亲对象至少间隔 DIPLOMATIC_RUMOR_INTERVAL 季，防刷屏。
 */
import { DiplomacyState, FrontierFactionId, GameState, IntelLogEntry } from '../types/game';
import { SeededRng } from './rng';
import { P2_FLAGS } from './p2Modifiers';
import { reliabilityLabel } from './imperialIntelligence';

/** 同一对象风闻最少间隔（季） */
export const DIPLOMATIC_RUMOR_INTERVAL = 4;
/** 情报池上限，与 imperialIntelligence 一致 */
const LOG_LIMIT = 60;

const FRONTIER_NAME: Record<FrontierFactionId, string> = {
  beidi: '北狄',
  xirong: '西戎',
  nanman: '南蛮',
};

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

function pushEntry(state: GameState, entry: IntelLogEntry): void {
  const intel = state.intelligence;
  if (!intel) return;
  if ((intel.surveillanceLog ?? []).some((l) => l.text === entry.text)) return;
  intel.surveillanceLog = [...(intel.surveillanceLog ?? []), entry].slice(-LOG_LIMIT);
}

/** 和亲成立时挂质子风闻源；不改任何外交数值。 */
export function noteHostageFromMarriage(
  state: GameState,
  fid: FrontierFactionId,
  memberName: string,
  type: '真公主' | '宗室女',
): void {
  if (!P2_FLAGS.diplomaticRumor) return;
  const d = state.diplomacy?.[fid];
  if (!d) return;
  d.hostage = {
    source: 'marriage',
    factionId: fid,
    memberName,
    type,
    startTurn: state.turn,
    duration: 16,
  };
}

/**
 * 廷议「留质子」一次性文案的结构化钩子。
 * 只识别含「质子」的裁决文案，其余廷议完全不动；关闭开关时全旁路。
 */
export function noteHostageFromDebate(state: GameState, note: string): void {
  if (!P2_FLAGS.diplomaticRumor) return;
  if (!note.includes('质子')) return;
  // 现有廷议中「只受其质子，不纳部众」对应西戎河湟部（evt_061）；
  // 未来自定义事件可按来源扩展，此处只写风闻源，不改 event effect。
  const fid: FrontierFactionId = 'xirong';
  const d = state.diplomacy?.[fid];
  if (!d) return;
  d.hostage = {
    source: 'court_debate',
    factionId: fid,
    memberName: `${FRONTIER_NAME[fid]}质子`,
    startTurn: state.turn,
  };
}

/** 风闻条目可靠度：低等级、随邦交冷热小幅浮动；只写数值不写档位。 */
function rumorReliability(d: DiplomacyState, negative: boolean): number {
  const base = 38 + d.covenant * 0.14 - d.grudge * 0.08;
  return clamp(negative ? base - 8 : base, 22, 62);
}

/**
 * 每季质子/和亲风闻产出。返回本次新增条目数（0~1）。
 * 调用方应在 processIntelligenceSeason 内、宫闱联络之后调用。
 */
export function maybeGenerateDiplomaticRumorIntel(state: GameState): number {
  if (!P2_FLAGS.diplomaticRumor) return 0;
  const intel = state.intelligence;
  if (!intel || intel.level <= 0) return 0;
  const lastMap = { ...(intel.hostageRumorLastTurn ?? {}) };

  for (const fid of Object.keys(state.diplomacy ?? {}) as FrontierFactionId[]) {
    const d = state.diplomacy[fid];
    const hostage = d?.hostage;
    if (!hostage || hostage.factionId !== fid) continue;
    const prev = lastMap[fid] ?? -99;
    if (state.turn - prev < DIPLOMATIC_RUMOR_INTERVAL) continue;
    const rng = localRng(state, 'diplomaticRumor', fid);
    if (!rng.chance(0.5)) continue;

    const negative = d.grudge >= 50 || d.covenant < 30;
    const who = hostage.memberName || FRONTIER_NAME[fid];
    const text = hostage.source === 'marriage'
      ? (negative
        ? `风闻：和亲${who}在${FRONTIER_NAME[fid]}王庭处境未安，随行亲信时有怨言，虚实未详。`
        : `风闻：和亲${who}在${FRONTIER_NAME[fid]}王庭粗安，边使往来稍密，然所报多影响之辞。`)
      : (negative
        ? `风闻：${FRONTIER_NAME[fid]}质子留京日久，其部中颇有异论，恐非久安之策。`
        : `风闻：${FRONTIER_NAME[fid]}质子安处京师，其部众以此稍知朝廷恩信，然细节未确。`);

    pushEntry(state, {
      turn: state.turn,
      year: state.year,
      season: state.season,
      target: who,
      text,
      core: text,
      reporterName: '边塞细作',
      category: 'foreign',
      intelLevel: 1,
      reliability: rumorReliability(d, negative),
      refKeys: [`diplomacy:${fid}`],
    });
    lastMap[fid] = state.turn;
    intel.hostageRumorLastTurn = lastMap;
    return 1;
  }
  return 0;
}

/** 四档定性复用（供卷宗/诊断使用，不直接上屏到外交摘要）。 */
export function hostageRumorLabel(state: GameState, fid: FrontierFactionId): string {
  if (!P2_FLAGS.diplomaticRumor) return '';
  const d = state.diplomacy?.[fid];
  if (!d?.hostage) return '';
  return reliabilityLabel(rumorReliability(d, d.grudge >= 50 || d.covenant < 30));
}
