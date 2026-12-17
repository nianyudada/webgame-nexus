import { FrontierFactionId, FrontierZone, GameState } from '../types/game';
import { getDifficultyConfig } from './difficulty';

/**
 * 异族人口系统（2026-11-26）
 *
 * 丁口为源，可征兵额 = 丁口 × 征兵率，战力随兵额成长。
 * 旧档无 population 字段时按 enemyTroops ÷ 征兵率反推，保证存档兼容。
 * 每季自然繁衍（难制 ×1.3），封顶初始丁口 ×2.2；战争、羁縻、灾荒会削减。
 */

/** 各族基础征兵率：游牧北狄最高，山地西戎次之，林瘴南蛮最低 */
export const CONSCRIPTION_RATE: Record<FrontierFactionId, number> = {
  beidi: 0.2,
  xirong: 0.18,
  nanman: 0.16,
};

/** 人口繁衍上限：初始丁口的倍数 */
export const POPULATION_CAP_FACTOR = 2.2;
/** 每季自然繁衍率（难制按 threatGrowth 放大） */
export const POPULATION_GROWTH_PER_SEASON = 0.008;

/** 据点当前征兵率：羁縻/互市下调 40%，其余取族基准 */
export function conscriptionRateOf(state: GameState, zone: FrontierZone): number {
  const base = zone.conscriptionRate ?? CONSCRIPTION_RATE[zone.factionId];
  const d = state.diplomacy?.[zone.factionId];
  const jimi = zone.status === 'jimi';
  const marketOpen = !!d?.market && state.turn < d.market.openTurn + d.market.duration;
  if (jimi || marketOpen) return base * 0.6;
  return base;
}

/** 据点当前丁口：旧档按敌兵额反推，新档取 population */
export function populationOf(zone: FrontierZone): number {
  if (zone.population && zone.population > 0) return zone.population;
  const troops = zone.enemyTroops && zone.enemyTroops > 0
    ? zone.enemyTroops
    : 5000 + zone.difficulty * 1500;
  return Math.round(troops / CONSCRIPTION_RATE[zone.factionId]);
}

/** 据点丁口封顶（初始 ×2.2），旧档按其当前丁口反推 */
export function populationCapOf(zone: FrontierZone): number {
  const initial = zone.initialPopulation && zone.initialPopulation > 0
    ? zone.initialPopulation
    : populationOf(zone);
  return Math.round(initial * POPULATION_CAP_FACTOR);
}

/** 由丁口派生当前可征兵额：用于战力结算与敌情展示 */
export function enemyTroopsFromPopulation(state: GameState, zone: FrontierZone): number {
  const raw = populationOf(zone) * conscriptionRateOf(state, zone);
  return Math.max(1000, Math.round(raw / 1000) * 1000);
}

/** 全族丁口合计（仅计敌对/劫掠/羁縻势力，已纳版图者不计入敌力） */
export function factionPopulation(state: GameState, fid: FrontierFactionId): number {
  return Object.values(state.frontierZones)
    .filter((z) => z.factionId === fid && z.status !== 'annexed')
    .reduce((sum, z) => sum + populationOf(z), 0);
}

/** 每季人口繁衍：敌对/劫掠据点增长，羁縻据点减半，已占领不增长；封顶初始×2.2 */
export function breedFrontierPopulation(state: GameState): void {
  const growth = POPULATION_GROWTH_PER_SEASON * getDifficultyConfig(state).threatGrowth;
  Object.values(state.frontierZones).forEach((z) => {
    if (z.status === 'annexed') return;
    const cap = populationCapOf(z);
    const cur = populationOf(z);
    if (cur >= cap) return;
    const rate = z.status === 'jimi' ? growth * 0.5 : growth;
    z.population = Math.min(cap, Math.round(cur * (1 + rate)));
    if (!z.initialPopulation) z.initialPopulation = cur;
  });
}

/** 战争损耗：按档位削减据点丁口，王庭/盟城被占领有斩首效应 */
export function applyPopulationLoss(
  state: GameState,
  zone: FrontierZone,
  kind: 'raid' | 'crush' | 'occupy' | 'disaster',
  /** v2.3 可选额外折损比例（监军核实军功，惩创加成）；缺省 0，旧调用零漂移 */
  extraRate = 0,
  /** v2.5 军报歼敌下限：战后丁口折损不得少于军报斩获，旧调用 0 零漂移 */
  minLoss = 0
): number {
  const lossRate: Record<typeof kind, number> = {
    raid: 0.03,
    crush: 0.12,
    occupy: 0.2,
    disaster: 0.08,
  };
  const before = populationOf(zone);
  const rate = lossRate[kind] + extraRate;
  if (kind === 'occupy' && (zone.tierLabel === '王庭' || zone.tierLabel === '盟城')) {
    // 斩首效应：王庭/盟城陷落，全族丁口额外折损 15%
    const peerZones = Object.values(state.frontierZones).filter(
      (z) => z.factionId === zone.factionId && z.id !== zone.id && z.status !== 'annexed'
    );
    peerZones.forEach((peer) => {
      peer.population = Math.round(populationOf(peer) * 0.85);
    });
  }
  // v2.5：歼敌数来自军报，丁口折损取「档位比例」与「军报歼敌」较大者；
  // 保留千丁底数，避免一次战役把据点从人口层面抹平。
  const targetLoss = Math.min(before - 1000, Math.max(Math.round(before * rate), Math.max(0, Math.round(minLoss))));
  zone.population = Math.max(1000, Math.round(before - Math.max(0, targetLoss)));
  return before - populationOf(zone);
}

/** 记录年度人口基线：每年首季调用，供大朝会奏报同比 */
export function snapshotYearlyPopulation(state: GameState): void {
  (['beidi', 'xirong', 'nanman'] as const).forEach((fid) => {
    state.frontiers[fid].lastYearPopulation = factionPopulation(state, fid);
  });
}

/** 人口同比文案：去年基线缺省时按当前值（首年不虚报增减） */
export function populationTrendLine(state: GameState, fid: FrontierFactionId): string {
  const f = state.frontiers[fid];
  const cur = factionPopulation(state, fid);
  const last = f.lastYearPopulation ?? cur;
  const diff = cur - last;
  const trend = diff > cur * 0.02 ? '生齿渐蕃' : diff < -cur * 0.02 ? '生齿稍耗' : '生齿持平';
  return `${f.name}${trend}，可征之众随消长而增减`;
}
