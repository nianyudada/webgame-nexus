import { FrontierFactionId, FrontierZone, GameState } from '../types/game';
import { isZoneFrontallyShieldedByGreatWall } from '../engine/greatWallSystem';

/**
 * 域外领地空间规则
 *
 * 北狄与西戎各有成片域外疆土，视如大靖一道之地；其中各据点相当于州府/军。
 * 南蛮四峒本在境内州县，无独立领地，不走领地地块与接壤之制。
 *
 * 接壤约束只解决"开局即可直捣王庭"的问题：入口据点（近塞牧地、三隘口）
 * 与大靖边境直接相接，开局可攻；其余据点须先取至少一个相邻据点方可进兵。
 */

/** 可自大靖边境直接进兵的入口据点（北疆四块正面草原与西疆石门三隘一一对应） */
export const FRONTIER_ENTRY_ZONE_IDS: ReadonlySet<string> = new Set([
  'bd_xuanheyuan', // 玄河源：正对宣威军、靖瀚府（长城西段）
  'bd_dongying',   // 近塞牧地：正对镇戎军（玄朔关段）
  'bd_baicaoyuan', // 白草原：正对安朔军（长城中段）
  'bd_tieyaochuan',// 铁鹞川：正对怀朔军（长城东段）
  'bd_wall_pass',  // 玄朔关：长城合拢后插入，失守时可直接发兵收复
  'xr_passes',     // 石门三隘：我军防线所在，已归顺
]);

/**
 * 域外据点无向邻接表。
 * 北狄前排四地（玄河源、近塞牧地、白草原、铁鹞川）与我北疆四段一一对应
 * 后排腹心（狼胥山单于庭、夏营地）不与我境直接接壤，须先克前排相邻据点方可纵深进兵。
 */
export const ZONE_ADJACENCY: Readonly<Record<string, readonly string[]>> = {
  // 北狄前排（西→东）与后排（王庭、夏营地）
  bd_xuanheyuan: ['bd_dongying', 'bd_wangting', 'bd_wall_pass'],
  bd_dongying: ['bd_xuanheyuan', 'bd_wangting', 'bd_baicaoyuan', 'bd_wall_pass'],
  bd_wall_pass: ['bd_dongying', 'bd_xuanheyuan', 'bd_wangting'],
  bd_baicaoyuan: ['bd_dongying', 'bd_wangting', 'bd_xiaying', 'bd_tieyaochuan'],
  bd_tieyaochuan: ['bd_baicaoyuan', 'bd_xiaying'],
  bd_wangting: ['bd_xuanheyuan', 'bd_dongying', 'bd_baicaoyuan', 'bd_xiaying', 'bd_wall_pass'],
  bd_xiaying: ['bd_wangting', 'bd_baicaoyuan', 'bd_tieyaochuan'],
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
  if (isHeldByUs(zone)) return true;
  // 侧翼通路：相邻据点已归我方即可绕行进兵（长城只断正面接壤那条边）。
  // 但当正面被长城屏蔽时，玄朔关本身是挡在这条边上的屏障据点，不是绕行通道，须排除
  // 否则关城在我手反而让其正对的近塞牧地/玄河源显得可绕行——那正是长城要封的边。
  const frontallyShielded = isZoneFrontallyShieldedByGreatWall(state, zoneId);
  const hasFlank = (ZONE_ADJACENCY[zoneId] ?? []).some((neighborId) => {
    if (frontallyShielded && neighborId === 'bd_wall_pass') return false;
    return isHeldByUs(state.frontierZones[neighborId]);
  });
  if (hasFlank) return true;
  // 长城双向阻隔：无侧翼通路时，入口据点本可自正面进兵
  // 但其正面若被我方已筑长城段屏蔽，则该跨界通道敌我皆断——我军不得越墙出讨
  // （敌军南犯亦由同段 isPrefectureShieldedByGreatWall 屏蔽），须待长城受损/关破或绕经旁道。
  if (FRONTIER_ENTRY_ZONE_IDS.has(zoneId)) {
    return !frontallyShielded;
  }
  return false;
}

/** 未可达原因（供 UI 灰化提示与出征拒绝文案） */
export function zoneReachabilityNote(state: GameState, zoneId: string): string {
  const zone = state.frontierZones[zoneId];
  if (!zone) return '目标不存在。';
  if (zone.factionId === 'nanman') return '';
  if (isZoneReachable(state, zoneId)) return '';
  if (isZoneFrontallyShieldedByGreatWall(state, zoneId)) {
    return `${zone.name}正面已被我方已筑长城阻断，敌我皆不得越界：须待该段长城受损、玄朔关失守，或绕经旁道据点方可进兵。`;
  }
  const neighbors = (ZONE_ADJACENCY[zoneId] ?? [])
    .map((id) => state.frontierZones[id]?.name)
    .filter(Boolean);
  return `与我国接壤的通道尚未打通：须先取${neighbors.join('、') || '相邻据点'}之一，方可进兵${zone.name}。`;
}

/** 域外据点是否已归入版图（用于地图地块着色） */
export function isZoneInEmpire(zone: FrontierZone): boolean {
  return zone.status === 'annexed' || zone.status === 'jimi' || zone.status === 'pacified';
}

/**
 * 域外据点是否与我朝版图实际接壤（供战守舆图战争迷雾判定）：
 * - 境内南蛮峒寨、已归我版图据点、以及与我北疆/西疆正面接壤的入口据点（含已筑长城正面段）皆视为接壤可见
 * - 纵深敌境须至少有一处相邻领地（不含关城屏障 bd_wall_pass）已归我方控制，或正有我军在途行军，方揭开迷雾。
 */
export function isZoneBorderingEmpire(state: GameState, zoneId: string): boolean {
  const zone = state.frontierZones[zoneId];
  if (!zone) return false;
  if (zone.factionId === 'nanman') return true;
  if (isZoneInEmpire(zone)) return true;
  if (FRONTIER_ENTRY_ZONE_IDS.has(zoneId)) return true;
  if (state.campaigns.some((c) => c.zoneId === zoneId)) return true;
  return (ZONE_ADJACENCY[zoneId] ?? []).some((neighborId) => {
    if (neighborId === 'bd_wall_pass') return false;
    return isHeldByUs(state.frontierZones[neighborId]);
  });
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
  bd_xuanheyuan: { cx: 308, cy: 106, rx: 46, ry: 32, seed: 2101 },
  bd_dongying: { cx: 432, cy: 102, rx: 40, ry: 26, seed: 2102 },
  bd_wall_pass: { cx: 418, cy: 130, rx: 32, ry: 20, seed: 2107 },
  bd_wangting: { cx: 506, cy: 51, rx: 52, ry: 24, seed: 2103 },
  bd_baicaoyuan: { cx: 556, cy: 104, rx: 46, ry: 26, seed: 2104 },
  bd_xiaying: { cx: 728, cy: 56, rx: 46, ry: 24, seed: 2105 },
  bd_tieyaochuan: { cx: 716, cy: 120, rx: 46, ry: 26, seed: 2106 },
  xr_shazhou: { cx: 54, cy: 198, rx: 35, ry: 30, seed: 2201 },
  xr_chiling_city: { cx: 134, cy: 118, rx: 45, ry: 32, seed: 2202 },
  xr_hehuang: { cx: 130, cy: 210, rx: 40, ry: 30, seed: 2203 },
  xr_chiling_tribe: { cx: 104, cy: 286, rx: 40, ry: 30, seed: 2204 },
  xr_passes: { cx: 182, cy: 244, rx: 34, ry: 28, seed: 2205 },
};

/** 各族领地色系：敌占赭石、归我青绿、未通灰色 */
export const TERRITORY_FACTION_TINT: Record<FrontierFactionId, string> = {
  beidi: 'rgba(146, 96, 58, 0.22)',
  xirong: 'rgba(150, 72, 60, 0.20)',
  nanman: 'rgba(120, 128, 88, 0.18)',
};
