import { DaoId, GameState } from '../types/game';

/**
 * 流民流向账（v2.9）：
 * 流民仍以 CountyData.refugees 为真相源，并继续计入民变热点；本账只记官府安置、豪右荫附、
 * 避役隐附与啸聚为乱的流向大势，不入 FactionId，也不进 calculateAllFactionPowers()。
 * 玩家可见界面只读取定性文案，不展示本账数量，更不得借此展示隐丁确数。
 */
export type RefugeeCurrentKind = 'court' | 'private' | 'hidden' | 'rebel';

export interface RefugeeCurrentEntry {
  court?: number;
  private?: number;
  hidden?: number;
  rebel?: number;
  lastTurn?: number;
}

export type RefugeeCurrents = Partial<Record<DaoId, RefugeeCurrentEntry>>;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 稳定散列：只用 state 已有种子与回合派生，不消费主 RNG。 */
function stableHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 记录一次流民流向；amount 按人计入内部账，界面不显示。 */
export function recordRefugeeCurrent(
  state: GameState,
  daoId: DaoId,
  kind: RefugeeCurrentKind,
  amount: number,
): void {
  if (!Number.isFinite(amount) || amount <= 0 || !state.daos[daoId]) return;
  const ledger = state.refugeeCurrents ?? (state.refugeeCurrents = {});
  const entry = ledger[daoId] ?? (ledger[daoId] = {});
  entry[kind] = (entry[kind] ?? 0) + Math.round(amount);
  entry.lastTurn = state.turn;
}

/**
 * 季末流向大势：按县情与现有派系态势给流民标注主要依附方向。
 * 只记账、不扣 county.refugees、不改派系势力；未记入的流民照旧作为民变燃料。
 */
export function accrueRefugeeCurrents(state: GameState): void {
  for (const county of Object.values(state.counties)) {
    const refugees = Math.max(0, county.refugees ?? 0);
    if (refugees <= 0) continue;
    const daoId = county.daoId as DaoId;
    if (!state.daos[daoId]) continue;

    const roll = stableHash(`${state.rngSeed}:${state.turn}:${county.id}`) % 100;
    if (roll >= 42) continue;
    const amount = Math.max(1, Math.round(clamp(refugees, 0, 4000) * 0.03));

    if (
      county.security < 45 ||
      county.morale < 40 ||
      (state.rebellionPressure ?? 0) > 60
    ) {
      recordRefugeeCurrent(state, daoId, 'rebel', amount);
      continue;
    }
    if (
      county.magistrateFaction === 'haoqiang' ||
      county.magistrateFaction === 'shijia' ||
      (state.factions.haoqiang?.power ?? 0) > 75
    ) {
      recordRefugeeCurrent(state, daoId, 'private', amount);
      continue;
    }
    if (
      county.magistrateFaction === 'qingliu' &&
      (state.factions.qingliu?.favor ?? 0) > 60 &&
      roll >= 24
    ) {
      recordRefugeeCurrent(state, daoId, 'hidden', amount);
    }
  }
}

/** 旧档补空账：不升 schemaVersion、不掷骰、不追溯既有流民。 */
export function migrateRefugeeCurrents(state: GameState): void {
  if (!state.refugeeCurrents || typeof state.refugeeCurrents !== 'object') {
    state.refugeeCurrents = {};
  }
}

const CURRENT_LABELS: Record<RefugeeCurrentKind, string> = {
  court: '官府抚辑有序，流民归农可充税基。',
  private: '豪右荫附之迹渐盛，流民多投私门。',
  hidden: '避役隐附之风渐起，编审恐多阻碍。',
  rebel: '啸聚为乱之患未熄，未抚之众仍为乱源。',
};

/** 玩家可读定性文案：只给大势，不露人数、比例与内部字段。 */
export function getRefugeeCurrentBrief(state: GameState, daoId?: DaoId): string {
  const totals: Record<RefugeeCurrentKind, number> = { court: 0, private: 0, hidden: 0, rebel: 0 };
  const ledgers = daoId
    ? [state.refugeeCurrents?.[daoId]]
    : Object.values(state.refugeeCurrents ?? {});
  for (const entry of ledgers) {
    if (!entry) continue;
    totals.court += entry.court ?? 0;
    totals.private += entry.private ?? 0;
    totals.hidden += entry.hidden ?? 0;
    totals.rebel += entry.rebel ?? 0;
  }
  const kind = (Object.keys(totals) as RefugeeCurrentKind[])
    .sort((a, b) => totals[b] - totals[a])[0];
  if (!kind || totals[kind] <= 0) return '流民去向未明，地方官尚未有确报。';
  return CURRENT_LABELS[kind];
}
