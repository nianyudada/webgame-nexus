import { FrontierBattleTrait, FrontierFactionId, FrontierZone, GameState } from '../types/game';
import { enemyTroopsFromPopulation, populationCapOf, populationOf } from './frontierPopulationSystem';

/**
 * 异族战力特性（2026-11-26）
 *
 * 敌兵少而野战强：战力 = 兵额系数 × 战场特长 × 地形 × 随机。
 * 兵额由丁口 × 征兵率派生，随人口繁衍增长（旧档按 enemyTroops 兼容）；
 * 长围可克其野战之长，但敌方人口越盛、围城之利越薄，防后期无脑长围平推。
 */
export const FRONTIER_TRAITS: Record<FrontierFactionId, FrontierBattleTrait> = {
  beidi: {
    label: '北狄 · 骑射野战',
    field: 1.85,
    siege: 0.68,
    terrain: 1.0,
    feature: '控弦之士少而精，草原野战锐不可当，长于骑射突袭。',
    weakness: '部众寡、难久持；一旦被长围断粮、逼入城寨，锐气立挫。',
  },
  xirong: {
    label: '西戎 · 山地步骑',
    field: 1.32,
    siege: 0.9,
    terrain: 1.16,
    feature: '步骑混杂，据高原山势伏击，行军两侧高坡皆为险。',
    weakness: '诸部盟约松散，盟城一旦有失则众部离散；山地之外战力稍逊。',
  },
  nanman: {
    label: '南蛮 · 林瘴峒寨',
    field: 1.4,
    siege: 0.75,
    terrain: 1.22,
    feature: '熟山林、惯瘴疠，夏秋疾疫最烈，散峒伏击难以清剿。',
    weakness: '峒众寡弱、器械不利；秋冬瘴消，坚壁长围可困其自溃。',
  },
};

/** 敌兵额：优先按丁口派生；旧档无人口字段时按静态配置兜底 */
export function enemyTroopsOf(zone: FrontierZone, state?: GameState): number {
  if (state) return enemyTroopsFromPopulation(state, zone);
  if (zone.enemyTroops && zone.enemyTroops > 0) return zone.enemyTroops;
  return Math.round((5000 + zone.difficulty * 1500) / 1000) * 1000;
}

/** 兵额系数：以两万人为基准，上限 1.6（与我方堆兵封顶对齐），下限 0.3 */
export function enemyTroopFactor(zone: FrontierZone, state?: GameState): number {
  return Math.max(0.3, Math.min(1.6, enemyTroopsOf(zone, state) / 20000));
}

/** 长围克制力度随敌方人口回升：人口初始→2.2倍封顶时，系数从 siege → 0.95 */
function longSiegeFactor(zone: FrontierZone, baseSiege: number): number {
  if (!zone.population || !zone.initialPopulation || zone.initialPopulation <= 0) return baseSiege;
  const cap = populationCapOf(zone);
  const ratio = Math.max(0, Math.min(1, (populationOf(zone) - zone.initialPopulation) / Math.max(1, cap - zone.initialPopulation)));
  return baseSiege + (0.95 - baseSiege) * ratio;
}

/** 战场系数：强攻/遭遇用野战特长，长围则特长被克制（但人口越盛克制越弱） */
export function enemyBattleFactor(
  factionId: FrontierFactionId,
  siegeStrategy: '强攻' | '长围' | undefined,
  zone?: FrontierZone
): { factor: number; note: string } {
  const trait = FRONTIER_TRAITS[factionId];
  if (siegeStrategy === '长围') {
    const factor = zone ? longSiegeFactor(zone, trait.siege) : trait.siege;
    const hardened = factor > trait.siege + 0.06;
    return {
      factor,
      note: hardened ? `${trait.label}人丁繁衍、长围难制` : `${trait.label}被长围所制`,
    };
  }
  return { factor: trait.field, note: `${trait.label}野战之利` };
}

/** 地形系数：西戎山高、南蛮林瘴，我军 terrainFactor 已另减，此处体现地利全归敌方 */
export function enemyTerrainFactor(zone: FrontierZone): number {
  if (zone.factionId === 'beidi') return zone.seasonalType ? 1.08 : 1.0;
  return FRONTIER_TRAITS[zone.factionId].terrain;
}

/** 枢密院敌情一行提示：显示丁口、可征兵额、族特长 */
export function enemyIntelLine(zone: FrontierZone, state?: GameState): string {
  const trait = FRONTIER_TRAITS[zone.factionId];
  const troops = state ? enemyTroopsFromPopulation(state, zone) : enemyTroopsOf(zone);
  const strength = troops >= 150000 ? '部众蕃盛，可征之众颇多' : troops >= 60000 ? '部众稍蕃，可征有限' : '部众寡少，征兵不易';
  return `敌情：${strength} · ${trait.label}｜长：${trait.feature}｜短：${trait.weakness}`;
}
