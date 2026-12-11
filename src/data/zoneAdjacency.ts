import { FrontierFactionId, FrontierZone, GameState } from '../types/game';

/**
 * 域外领地空间规则（2026-11-26）
 *
 * 北狄与西戎各有成片域外疆土，视如大靖一道之地；其中各据点相当于州府/军。
 * 南蛮四峒本在境内州县，无独立领地，不走领地地块与接壤之制。
 *
 * 接壤约束只解决"开局即可直捣王庭"的问题：入口据点（近塞牧地、三隘口）
 * 与大靖边境直接相接，开局可攻；其余据点须先取至少一个相邻据点方可进兵。
 */

/** 可自大靖边境直接进兵的入口据点 */
export const FRONTIER_ENTRY_ZONE_IDS: ReadonlySet<string> = new Set([
  'bd_dongying',  // 近塞牧地：贴近朔方道边堡
  'bd_wall_pass', // 玄朔关：长城合拢后插入，失守时可直接发兵收复
  'xr_passes',    // 石门三隘：我军防线所在，已归顺
]);

/**
 * 域外据点无向邻接表。
 * 与 PREFECTURE_ADJACENCY（州府失守/收复）分开维护：此处专指出兵推进路线。
 */
export const ZONE_ADJACENCY: Readonly<Record<string, readonly string[]>> = {
  // 北狄：近塞牧地 → 王庭/玄河源；王庭 → 白草原；白草原 → 夏营地 → 铁鹞川
  bd_dongying: ['bd_xuanheyuan', 'bd_wangting', 'bd_wall_pass'],
  bd_wall_pass: ['bd_dongying', 'bd_xuanheyuan', 'bd_wangting'],
  bd_xuanheyuan: ['bd_dongying', 'bd_wangting', 'bd_wall_pass'],
  bd_wangting: ['bd_dongying', 'bd_xuanheyuan', 'bd_baicaoyuan', 'bd_wall_pass'],
  bd_baicaoyuan: ['bd_wangting', 'bd_xiaying'],
  bd_xiaying: ['bd_baicaoyuan', 'bd_tieyaochuan'],
  bd_tieyaochuan: ['bd_xiaying'],
  // 西戎：三隘口/河湟部 → 赤岭部/沙州部 → 盟城
  xr_passes: ['xr_hehuang', 'xr_chiling_tribe'],
  xr_hehuang: ['xr_passes', 'xr_chiling_tribe', 'xr_chiling_city', 'xr_shazhou'],
  xr_chiling_tribe: ['xr_passes', 'xr_hehuang', 'xr_chiling_city'],
  xr_shazhou: ['xr_hehuang', 'xr_chiling_city'],
  xr_chiling_city: ['xr_hehuang', 'xr_chiling_tribe', 'xr_shazhou'],
};

/** 据点是否属于域外领地（南蛮为境内峒寨，不做领地地块） */
export function hasTerritory(zoneId: string): boolean {
  return !!ZONE_ADJACENCY[zoneId];
}

/** 该据点是否已被我方实际控制（可作为推进基地） */
function isHeldByUs(zone: FrontierZone | undefined): boolean {
  if (!zone) return false;
  return zone.status === 'annexed' || zone.status === 'jimi' || zone.status === 'pacified';
}

/**
 * 出征可达性：入口据点开局可达；其余据点须有相邻据点已归我方。
 * 已被我方控制的据点不再重复作为进攻目标（但可再次征讨已失守者）。
 */
export function isZoneReachable(state: GameState, zoneId: string): boolean {
  const zone = state.frontierZones[zoneId];
  if (!zone) return false;
  if (zone.factionId === 'nanman') return true; // 境内峒寨，向来可剿
  if (FRONTIER_ENTRY_ZONE_IDS.has(zoneId)) return true;
  if (isHeldByUs(zone)) return true;
  return (ZONE_ADJACENCY[zoneId] ?? []).some((neighborId) =>
    isHeldByUs(state.frontierZones[neighborId])
  );
}

/** 未可达原因（供 UI 灰化提示与出征拒绝文案） */
export function zoneReachabilityNote(state: GameState, zoneId: string): string {
  const zone = state.frontierZones[zoneId];
  if (!zone) return '目标不存在。';
  if (zone.factionId === 'nanman') return '';
  if (isZoneReachable(state, zoneId)) return '';
  const neighbors = (ZONE_ADJACENCY[zoneId] ?? [])
    .map((id) => state.frontierZones[id]?.name)
    .filter(Boolean);
  return `与我国接壤的通道尚未打通：须先取${neighbors.join('、') || '相邻据点'}之一，方可进兵${zone.name}。`;
}

/** 域外据点是否已归入版图（用于地图地块着色） */
export function isZoneInEmpire(zone: FrontierZone): boolean {
  return zone.status === 'annexed' || zone.status === 'jimi' || zone.status === 'pacified';
}

/** 地块规格：中心与半轴。王庭/盟城为腹心大据点，地块相应放大。 */
export interface ZoneTerritorySpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  seed: number;
}

export const ZONE_TERRITORY_SPECS: Readonly<Record<string, ZoneTerritorySpec>> = {
  bd_xuanheyuan: { cx: 352, cy: 76, rx: 40, ry: 30, seed: 2101 },
  bd_dongying: { cx: 452, cy: 92, rx: 42, ry: 30, seed: 2102 },
  bd_wall_pass: { cx: 420, cy: 142, rx: 34, ry: 22, seed: 2107 },
  bd_wangting: { cx: 544, cy: 52, rx: 52, ry: 34, seed: 2103 },
  bd_baicaoyuan: { cx: 646, cy: 82, rx: 44, ry: 31, seed: 2104 },
  bd_xiaying: { cx: 726, cy: 44, rx: 42, ry: 29, seed: 2105 },
  bd_tieyaochuan: { cx: 800, cy: 96, rx: 42, ry: 30, seed: 2106 },
  xr_shazhou: { cx: 58, cy: 198, rx: 35, ry: 30, seed: 2201 },
  xr_chiling_city: { cx: 128, cy: 134, rx: 45, ry: 32, seed: 2202 },
  xr_hehuang: { cx: 148, cy: 224, rx: 40, ry: 30, seed: 2203 },
  xr_chiling_tribe: { cx: 96, cy: 286, rx: 40, ry: 30, seed: 2204 },
  xr_passes: { cx: 204, cy: 240, rx: 38, ry: 30, seed: 2205 },
};

/** 各族领地色系：敌占赭石、归我青绿、未通灰色 */
export const TERRITORY_FACTION_TINT: Record<FrontierFactionId, string> = {
  beidi: 'rgba(146, 96, 58, 0.22)',
  xirong: 'rgba(150, 72, 60, 0.20)',
  nanman: 'rgba(120, 128, 88, 0.18)',
};
