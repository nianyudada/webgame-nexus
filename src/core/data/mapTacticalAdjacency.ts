/**
 * 战守舆图接壤攻防拓扑引擎（严格遵循“任何进攻仅限直接接壤区域”）
 *
 * 纯确定性计算模块：不消费主 RNG、不依赖 React。
 * 统一整合：
 * 1. 帝国 25 府/州/军内部邻接（PREFECTURE_ADJACENCY）
 * 2. 域外据点邻接（ZONE_ADJACENCY）
 * 3. 大靖边防州府 ↔ 域外领地/关隘/南蛮峒寨的实图共边邻接（完全对称）
 *
 * 选中我方地块/道时：计算并输出向直接接壤敌方目标的动态进攻箭头（同时遵守引擎可达性）。
 * 选中敌方地块（敌占域外领地、峒寨或已失守州府）时：计算并输出该敌方可向直接接壤我方区域进犯的动态箭头，
 * 以及我方与之直接接壤的反击出发地列表。
 */

import { DaoId, FrontierFactionId, FrontierZone, GameState, GreatWallSegmentId } from '../types/game';
import { PREFECTURE_ADJACENCY } from './prefectureAdjacency';
import { isZoneInEmpire, isZoneReachable, ZONE_ADJACENCY, zoneReachabilityNote } from './zoneAdjacency';
import { ZONE_COORDS } from './mapGeometry';
import {
  getBlockingGreatWallSegmentForBorder,
  GREAT_WALL_SEGMENTS,
} from '../engine/greatWallSystem';

export type TacticalNodeKind = 'prefecture' | 'zone';

export interface TacticalNodeRef {
  kind: TacticalNodeKind;
  id: string;
}

export type TacticalArrowStance = 'friendly_attack' | 'enemy_attack';

export interface TacticalArrow {
  id: string;
  stance: TacticalArrowStance;
  from: TacticalNodeRef;
  to: TacticalNodeRef;
  fromName: string;
  toName: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** 箭头中段简洁战术印标（如「可攻」「收复」「可犯」） */
  tag: string;
  /** 是否可立即自战守浮层发兵/收复 */
  launchable: boolean;
  actionKind?: 'campaign' | 'recover';
  /** 建议出兵道（用于直接唤起枢密院议兵或收复战议） */
  sourceDaoId?: DaoId;
  targetZoneId?: string;
  targetPfId?: string;
  targetFactionId?: FrontierFactionId;
  /** 敌军或守军规模（供面板展示） */
  targetTroops?: number;
}

export interface TacticalBlockedNeighbor {
  node: TacticalNodeRef;
  name: string;
  reason: string;
}

export interface TacticalCounterOrigin {
  node: TacticalNodeRef;
  name: string;
  daoId: DaoId;
  troops: number;
}

export interface TacticalWallBlockedTarget {
  node: TacticalNodeRef;
  name: string;
  segmentId: GreatWallSegmentId;
  segmentName: string;
}

export interface TacticalSelectionSummary {
  /** 当前选中地块归属阵营 */
  selectedSide: 'friendly' | 'enemy' | 'none';
  /** 当前选中标题 */
  selectedLabel: string;
  /** 主箭头：以选中地块为焦点——选中我方为敌方来犯方向，选中敌方为我方进讨方向（严格接壤，已剔除长城阻断之段） */
  arrows: TacticalArrow[];
  /** 次要反向箭头：选中我方为可反击方向，选中敌方为敌可犯我方向；仅供面板小字提示，不主导行动入口 */
  reverseArrows: TacticalArrow[];
  /** 虽在地理上接壤、但尚未打通前置战线的敌方据点（仅提示，不画虚假进攻箭头） */
  blockedEnemyNeighbors: TacticalBlockedNeighbor[];
  /** 因我方对应段长城已筑成而被阻断南犯的接壤区域（敌方不可跨长城接壤进攻） */
  wallBlockedTargets: TacticalWallBlockedTarget[];
  /** 选中敌方地块时：我方与其直接接壤且可发兵反击的出发地 */
  counterOrigins: TacticalCounterOrigin[];
  /** 选中敌方地块时：我方是否可立即对其发兵进讨 / 兴兵收复 */
  canCounterAttackNow: boolean;
  counterActionKind?: 'campaign' | 'recover';
  counterSourceDaoId?: DaoId;
  counterBlockedReason?: string;
}

/** 玄朔关锚点坐标（与 mapCanvasRenderer.XUANSHUO_PASS_POS 及 EDGES.sn_w 中段接点完全一致） */
const XUANSHUO_PASS_XY: readonly [number, number] = [418, 130];

/**
 * 大靖边疆州府 ↔ 域外据点/关隘/南蛮峒寨的实图共边邻接表（严格一一对齐）。
 * 北疆四段与北狄前排四地一一对应：
 * - 宣威军/靖瀚府 ↔ 玄河源（长城西段·瀚宁垣）
 * - 镇戎军 ↔ 近塞牧地 / 玄朔关（长城关城·玄朔关）
 * - 安朔军 ↔ 白草原（长城中段·安朔障）
 * - 怀朔军 ↔ 铁鹞川（长城东段·怀朔塞）
 * 北狄后排（狼胥山单于庭、夏营地）不与我方州府直接接壤。
 */
export const BORDER_PREFECTURE_TO_ZONES: Readonly<Record<string, readonly string[]>> = {
  // 瀚宁道西疆（石门三隘）与北疆（玄河源）
  pf_xuanwei: ['xr_passes', 'bd_xuanheyuan'],
  pf_weiyuan: ['xr_passes'],
  pf_jinghan: ['bd_xuanheyuan'],
  // 朔方道北疆（三军与北狄前排三地严格一一对应）
  pf_zhenrong: ['bd_dongying', 'bd_wall_pass'],
  pf_anshuo: ['bd_baicaoyuan'],
  pf_huaishuo: ['bd_tieyaochuan'],
  // 南蛮四大峒（各踞其直属接壤州府）
  pf_fengjing: ['nm_heishui'],
  pf_suizhou: ['nm_leigong'],
  pf_xihe: ['nm_panhu'],
  pf_taizhou: ['nm_baiyi'],
};

/** 反向索引：域外据点 → 直接接壤的大靖州府（由上表自动推导，确保 100% 对称） */
export const BORDER_ZONE_TO_PREFECTURES: Readonly<Record<string, readonly string[]>> = (() => {
  const rev: Record<string, string[]> = {};
  for (const [pfId, zIds] of Object.entries(BORDER_PREFECTURE_TO_ZONES)) {
    for (const zId of zIds) {
      if (!rev[zId]) rev[zId] = [];
      if (!rev[zId].includes(pfId)) rev[zId].push(pfId);
    }
  }
  return rev;
})();

export function isPrefectureFriendly(state: GameState, pfId: string): boolean {
  const pf = state.prefectures[pfId];
  return Boolean(pf && !pf.occupiedBy);
}

export function isZoneFriendly(zone: FrontierZone | undefined): boolean {
  return Boolean(zone && isZoneInEmpire(zone));
}

export function isNodeFriendly(state: GameState, node: TacticalNodeRef): boolean {
  if (node.kind === 'prefecture') return isPrefectureFriendly(state, node.id);
  return isZoneFriendly(state.frontierZones[node.id]);
}

function getZoneCoord(zoneId: string): { x: number; y: number } | null {
  if (zoneId === 'bd_wall_pass') {
    return { x: XUANSHUO_PASS_XY[0], y: XUANSHUO_PASS_XY[1] };
  }
  const pt = ZONE_COORDS[zoneId];
  return pt ? { x: pt.x, y: pt.y } : null;
}

function getNodeCoord(
  node: TacticalNodeRef,
  pfCenters: Readonly<Record<string, { x: number; y: number }>>
): { x: number; y: number } | null {
  if (node.kind === 'prefecture') {
    return pfCenters[node.id] ?? null;
  }
  return getZoneCoord(node.id);
}

function getNodeName(state: GameState, node: TacticalNodeRef): string {
  if (node.kind === 'prefecture') {
    return state.prefectures[node.id]?.name ?? node.id;
  }
  const z = state.frontierZones[node.id];
  if (z) return z.name;
  if (node.id === 'bd_wall_pass') return '玄朔关';
  return node.id;
}

/**
 * 返回与指定节点严格直接接壤的全部相邻节点（府↔府、府↔域外据点、域外据点↔域外据点）。
 * 绝不跨过中间区域。
 */
export function getBorderNeighbors(state: GameState, node: TacticalNodeRef): TacticalNodeRef[] {
  const out: TacticalNodeRef[] = [];
  const seen = new Set<string>();
  const push = (kind: TacticalNodeKind, id: string) => {
    if (kind === node.kind && id === node.id) return;
    if (kind === 'prefecture' && !state.prefectures[id]) return;
    if (kind === 'zone' && !state.frontierZones[id]) return;
    const key = `${kind}:${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, id });
  };

  if (node.kind === 'prefecture') {
    for (const nbPf of PREFECTURE_ADJACENCY[node.id] ?? []) {
      push('prefecture', nbPf);
    }
    for (const nbZone of BORDER_PREFECTURE_TO_ZONES[node.id] ?? []) {
      push('zone', nbZone);
    }
  } else {
    for (const nbZone of ZONE_ADJACENCY[node.id] ?? []) {
      push('zone', nbZone);
    }
    for (const nbPf of BORDER_ZONE_TO_PREFECTURES[node.id] ?? []) {
      push('prefecture', nbPf);
    }
  }

  return out;
}

function getNodeDaoId(state: GameState, node: TacticalNodeRef): DaoId | undefined {
  if (node.kind === 'prefecture') {
    return state.prefectures[node.id]?.daoId as DaoId | undefined;
  }
  return state.frontierZones[node.id]?.linkedDaoId;
}

/** 计算我方某节点向直接接壤敌方目标的进攻箭头与未通路接壤敌境 */
function computeFriendlyOriginArrows(
  state: GameState,
  origin: TacticalNodeRef,
  pfCenters: Readonly<Record<string, { x: number; y: number }>>,
  pfTroops?: Readonly<Record<string, number>>
): { arrows: TacticalArrow[]; blocked: TacticalBlockedNeighbor[] } {
  const originCoord = getNodeCoord(origin, pfCenters);
  if (!originCoord) return { arrows: [], blocked: [] };
  const originName = getNodeName(state, origin);
  const originDaoId = getNodeDaoId(state, origin);

  const arrows: TacticalArrow[] = [];
  const blocked: TacticalBlockedNeighbor[] = [];

  for (const nb of getBorderNeighbors(state, origin)) {
    if (isNodeFriendly(state, nb)) continue; // 仅指向敌方接壤地块
    const nbCoord = getNodeCoord(nb, pfCenters);
    if (!nbCoord) continue;
    const nbName = getNodeName(state, nb);

    if (nb.kind === 'prefecture') {
      const pf = state.prefectures[nb.id];
      if (!pf?.occupiedBy) continue;
      arrows.push({
        id: `fa:${origin.kind}:${origin.id}->pf:${nb.id}`,
        stance: 'friendly_attack',
        from: origin,
        to: nb,
        fromName: originName,
        toName: nbName,
        fromX: originCoord.x,
        fromY: originCoord.y,
        toX: nbCoord.x,
        toY: nbCoord.y,
        tag: '可收复',
        launchable: true,
        actionKind: 'recover',
        sourceDaoId: originDaoId,
        targetPfId: nb.id,
        targetFactionId: pf.occupiedBy,
        targetTroops: pfTroops?.[nb.id],
      });
    } else {
      const z = state.frontierZones[nb.id];
      if (!z || isZoneFriendly(z)) continue;
      const reachable = isZoneReachable(state, z.id);
      if (reachable) {
        arrows.push({
          id: `fa:${origin.kind}:${origin.id}->zone:${z.id}`,
          stance: 'friendly_attack',
          from: origin,
          to: nb,
          fromName: originName,
          toName: nbName,
          fromX: originCoord.x,
          fromY: originCoord.y,
          toX: nbCoord.x,
          toY: nbCoord.y,
          tag: z.factionId === 'nanman' ? '可进剿' : '可进攻',
          launchable: true,
          actionKind: 'campaign',
          sourceDaoId: originDaoId ?? z.linkedDaoId,
          targetZoneId: z.id,
          targetFactionId: z.factionId,
          targetTroops: z.enemyTroops,
        });
      } else {
        blocked.push({
          node: nb,
          name: nbName,
          reason: zoneReachabilityNote(state, z.id) || '须先克复相邻前沿据点方可进兵。',
        });
      }
    }
  }

  return { arrows, blocked };
}

/** 计算敌方某节点向直接接壤我方区域的进犯箭头（若对应北疆已修长城，敌方不可跨长城接壤进攻） */
function computeEnemySelectedSummary(
  state: GameState,
  enemyNode: TacticalNodeRef,
  pfCenters: Readonly<Record<string, { x: number; y: number }>>,
  pfTroops?: Readonly<Record<string, number>>
): TacticalSelectionSummary {
  const enemyCoord = getNodeCoord(enemyNode, pfCenters);
  const enemyName = getNodeName(state, enemyNode);
  const arrows: TacticalArrow[] = [];
  const counterOrigins: TacticalCounterOrigin[] = [];
  const wallBlockedTargets: TacticalWallBlockedTarget[] = [];

  if (enemyCoord) {
    for (const nb of getBorderNeighbors(state, enemyNode)) {
      if (!isNodeFriendly(state, nb)) continue; // 敌方只能向直接接壤的我方区域进攻
      const nbCoord = getNodeCoord(nb, pfCenters);
      if (!nbCoord) continue;
      const nbName = getNodeName(state, nb);
      const nbDaoId = getNodeDaoId(state, nb);

      // 关键规则：若北疆该段长城已筑成且未破口，该条府州↔敌境边敌我双向皆断——
      // 敌方不可由此南犯，我军亦不可由此出塞（2026-12-15 起双向生效）。
      let blockingSegId: ReturnType<typeof getBlockingGreatWallSegmentForBorder> = null;
      if (enemyNode.kind === 'zone' && nb.kind === 'prefecture') {
        blockingSegId = getBlockingGreatWallSegmentForBorder(state, nb.id, enemyNode.id);
        if (blockingSegId) {
          wallBlockedTargets.push({
            node: nb,
            name: nbName,
            segmentId: blockingSegId,
            segmentName: GREAT_WALL_SEGMENTS[blockingSegId].name,
          });
        }
      }

      // 2026-12-15 长城双向阻隔：被长城正面阻断的府州不再登记为可出塞反击的出发地；
      // 绕经其它相邻敌境的出发地照常保留（长城只断这条正面边）。
      if (nbDaoId && !blockingSegId) {
        const dao = state.daos[nbDaoId];
        counterOrigins.push({
          node: nb,
          name: nbName,
          daoId: nbDaoId,
          troops: nb.kind === 'prefecture' ? (pfTroops?.[nb.id] ?? dao?.troops ?? 0) : (dao?.troops ?? 0),
        });
      }

      // 被长城阻断的正面边：敌军箭头也不能画（敌我同断）
      if (blockingSegId) continue;

      arrows.push({
        id: `ea:${enemyNode.kind}:${enemyNode.id}->${nb.kind}:${nb.id}`,
        stance: 'enemy_attack',
        from: enemyNode,
        to: nb,
        fromName: enemyName,
        toName: nbName,
        fromX: enemyCoord.x,
        fromY: enemyCoord.y,
        toX: nbCoord.x,
        toY: nbCoord.y,
        tag: '可犯境',
        launchable: false,
        sourceDaoId: nbDaoId,
        targetPfId: nb.kind === 'prefecture' ? nb.id : undefined,
        targetZoneId: nb.kind === 'zone' ? nb.id : undefined,
        targetTroops: nb.kind === 'prefecture' ? pfTroops?.[nb.id] : undefined,
      });
    }
  }

  // 判断我方是否可立即自接壤处反击该敌方地块
  let canCounterAttackNow = false;
  let counterActionKind: 'campaign' | 'recover' | undefined;
  let counterSourceDaoId: DaoId | undefined;
  let counterBlockedReason: string | undefined;

  if (enemyNode.kind === 'prefecture') {
    const pf = state.prefectures[enemyNode.id];
    if (pf?.occupiedBy) {
      if (counterOrigins.length > 0) {
        canCounterAttackNow = true;
        counterActionKind = 'recover';
        counterSourceDaoId = counterOrigins[0].daoId;
      } else {
        counterBlockedReason = '该失陷州府四周皆为敌控，尚无我军直接接壤出发地，须先收复相邻州府。';
      }
    }
  } else {
    const z = state.frontierZones[enemyNode.id];
    if (z && !isZoneFriendly(z)) {
      if (isZoneReachable(state, z.id) && (counterOrigins.length > 0 || z.factionId === 'nanman')) {
        canCounterAttackNow = true;
        counterActionKind = 'campaign';
        counterSourceDaoId = counterOrigins[0]?.daoId ?? z.linkedDaoId;
      } else if (!isZoneReachable(state, z.id)) {
        counterBlockedReason = zoneReachabilityNote(state, z.id) || '未与我军前沿打通战线，暂不可越境进攻。';
      } else {
        counterBlockedReason = '未与我军领地直接接壤，暂不可越境进攻。';
      }
    }
  }

  return {
    selectedSide: 'enemy',
    selectedLabel: enemyName,
    arrows,
    reverseArrows: [],
    blockedEnemyNeighbors: [],
    wallBlockedTargets,
    counterOrigins,
    canCounterAttackNow,
    counterActionKind,
    counterSourceDaoId,
    counterBlockedReason,
  };
}

/**
 * 镜像一：给定我方节点，求"哪些接壤敌方地块能来犯它"（敌方→我方箭头）。
 * 完全复用 computeEnemySelectedSummary 的箭头/长城/可达真相源，只按 to=本我方节点过滤，不重造判定。
 */
function incomingEnemyArrows(
  state: GameState,
  friendlyNode: TacticalNodeRef,
  pfCenters: Readonly<Record<string, { x: number; y: number }>>,
  pfTroops?: Readonly<Record<string, number>>
): TacticalArrow[] {
  const out: TacticalArrow[] = [];
  const seen = new Set<string>();
  for (const nb of getBorderNeighbors(state, friendlyNode)) {
    if (isNodeFriendly(state, nb)) continue;
    const enemySummary = computeEnemySelectedSummary(state, nb, pfCenters, pfTroops);
    for (const a of enemySummary.arrows) {
      if (a.to.kind !== friendlyNode.kind || a.to.id !== friendlyNode.id) continue;
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      out.push(a);
    }
  }
  return out;
}

/**
 * 镜像二：给定敌方节点，求"我方可从哪些接壤地块进讨它"（我方→敌方箭头）。
 * 完全复用 computeFriendlyOriginArrows 的箭头/长城/可达真相源，只按 to=本敌方节点过滤，不重造判定。
 */
function outgoingFriendlyArrows(
  state: GameState,
  enemyNode: TacticalNodeRef,
  pfCenters: Readonly<Record<string, { x: number; y: number }>>,
  pfTroops?: Readonly<Record<string, number>>
): { arrows: TacticalArrow[]; blocked: TacticalBlockedNeighbor[] } {
  const arrows: TacticalArrow[] = [];
  const blocked: TacticalBlockedNeighbor[] = [];
  const seenArrow = new Set<string>();
  const seenBlocked = new Set<string>();
  for (const nb of getBorderNeighbors(state, enemyNode)) {
    if (!isNodeFriendly(state, nb)) continue;
    const friendly = computeFriendlyOriginArrows(state, nb, pfCenters, pfTroops);
    for (const a of friendly.arrows) {
      if (a.to.kind !== enemyNode.kind || a.to.id !== enemyNode.id) continue;
      if (seenArrow.has(a.id)) continue;
      seenArrow.add(a.id);
      arrows.push(a);
    }
    for (const b of friendly.blocked) {
      if (b.node.kind !== enemyNode.kind || b.node.id !== enemyNode.id) continue;
      if (seenBlocked.has(b.node.id)) continue;
      seenBlocked.add(b.node.id);
      blocked.push(b);
    }
  }
  return { arrows, blocked };
}

/**
 * 统一入口：根据当前战守视图选中对象（二级府州 / 一级道 / 边疆据点）计算全部严格接壤的战术进攻箭头与攻守摘要。
 *
 * 主/次箭头以"当前选中地块"为焦点重新分配（2026-12-16 战守点击逻辑反转）：
 * - 选中我方地块/道：主 = 敌方来犯方向（incomingEnemyArrows），次 = 我方反击方向（computeFriendlyOriginArrows）。
 * - 选中敌方地块：主 = 我方可进讨方向（outgoingFriendlyArrows，带可发起行动字段），次 = 敌方来犯方向（computeEnemySelectedSummary.arrows）。
 * 两类箭头均复用同一批真相源函数，长城双向阻隔与可达性口径与反转前完全一致。
 */
export function computeTacticalSelection(params: {
  state: GameState;
  selectionKind: 'prefecture' | 'dao' | 'zone' | null;
  activePfId: string | null;
  selectedDaoId: DaoId | null;
  selectedZoneId: string | null;
  pfCenters: Readonly<Record<string, { x: number; y: number }>>;
  pfTroops?: Readonly<Record<string, number>>;
}): TacticalSelectionSummary {
  const { state, selectionKind, activePfId, selectedDaoId, selectedZoneId, pfCenters, pfTroops } = params;

  const empty: TacticalSelectionSummary = {
    selectedSide: 'none',
    selectedLabel: '',
    arrows: [],
    reverseArrows: [],
    blockedEnemyNeighbors: [],
    wallBlockedTargets: [],
    counterOrigins: [],
    canCounterAttackNow: false,
  };

  // 1. 选中二级政区（府 / 州 / 军）—— 若已失守，视为敌方地块；否则视为我方地块
  if ((selectionKind === 'prefecture' || (!selectionKind && activePfId)) && activePfId) {
    const pf = state.prefectures[activePfId];
    if (!pf) return empty;
    const node: TacticalNodeRef = { kind: 'prefecture', id: pf.id };
    if (pf.occupiedBy) {
      // 失守府州（敌方）：主 = 我方可从接壤处兴兵收复，次 = 该敌境仍可犯我何处
      const enemySummary = computeEnemySelectedSummary(state, node, pfCenters, pfTroops);
      const outgoing = outgoingFriendlyArrows(state, node, pfCenters, pfTroops);
      return {
        ...enemySummary,
        arrows: outgoing.arrows,
        reverseArrows: enemySummary.arrows,
        blockedEnemyNeighbors: outgoing.blocked,
      };
    }
    // 我方府州：主 = 接壤敌境来犯方向，次 = 我方可出击方向
    const incoming = incomingEnemyArrows(state, node, pfCenters, pfTroops);
    const { arrows: outgoing, blocked } = computeFriendlyOriginArrows(state, node, pfCenters, pfTroops);
    // 检查本府北疆是否已有对应长城屏蔽敌军南犯（用于面板展示“已筑长城阻敌”）
    const wallBlockedTargets: TacticalWallBlockedTarget[] = [];
    for (const nb of getBorderNeighbors(state, node)) {
      if (nb.kind !== 'zone' || isNodeFriendly(state, nb)) continue;
      const segId = getBlockingGreatWallSegmentForBorder(state, pf.id, nb.id);
      if (segId) {
        wallBlockedTargets.push({
          node: nb,
          name: getNodeName(state, nb),
          segmentId: segId,
          segmentName: GREAT_WALL_SEGMENTS[segId].name,
        });
      }
    }
    return {
      selectedSide: 'friendly',
      selectedLabel: pf.name,
      arrows: incoming,
      reverseArrows: outgoing,
      blockedEnemyNeighbors: blocked,
      wallBlockedTargets,
      counterOrigins: [],
      canCounterAttackNow: false,
    };
  }

  // 2. 选中边疆据点 / 关隘 / 南蛮峒寨 —— 若已归附/羁縻/平定，视为我方地块；否则视为敌方地块
  if ((selectionKind === 'zone' || (!selectionKind && selectedZoneId)) && selectedZoneId) {
    const z = state.frontierZones[selectedZoneId];
    if (!z) {
      // 未筑成的玄朔关址视为我方前哨（尚无实体关城时按朔方北疆展示）
      if (selectedZoneId === 'bd_wall_pass') {
        const zhenrongNode: TacticalNodeRef = { kind: 'prefecture', id: 'pf_zhenrong' };
        if (isPrefectureFriendly(state, 'pf_zhenrong')) {
          const incoming = incomingEnemyArrows(state, zhenrongNode, pfCenters, pfTroops);
          const { arrows: outgoing, blocked } = computeFriendlyOriginArrows(state, zhenrongNode, pfCenters, pfTroops);
          return {
            selectedSide: 'friendly',
            selectedLabel: '玄朔关址',
            arrows: incoming,
            reverseArrows: outgoing,
            blockedEnemyNeighbors: blocked,
            wallBlockedTargets: [],
            counterOrigins: [],
            canCounterAttackNow: false,
          };
        }
      }
      return empty;
    }
    const node: TacticalNodeRef = { kind: 'zone', id: z.id };
    if (isZoneFriendly(z)) {
      // 归附/羁縻据点（我方）：主 = 来犯方向，次 = 出击方向
      const incoming = incomingEnemyArrows(state, node, pfCenters, pfTroops);
      const { arrows: outgoing, blocked } = computeFriendlyOriginArrows(state, node, pfCenters, pfTroops);
      return {
        selectedSide: 'friendly',
        selectedLabel: z.name,
        arrows: incoming,
        reverseArrows: outgoing,
        blockedEnemyNeighbors: blocked,
        wallBlockedTargets: [],
        counterOrigins: [],
        canCounterAttackNow: false,
      };
    }
    // 敌境据点：主 = 我方可进讨方向，次 = 该敌境来犯方向
    const enemySummary = computeEnemySelectedSummary(state, node, pfCenters, pfTroops);
    const outgoing = outgoingFriendlyArrows(state, node, pfCenters, pfTroops);
    return {
      ...enemySummary,
      arrows: outgoing.arrows,
      reverseArrows: enemySummary.arrows,
      blockedEnemyNeighbors: outgoing.blocked,
    };
  }

  // 3. 选中一级道（七道竖牌）—— 汇总本道全部我方辖府对直接接壤敌境的进攻路线
  if ((selectionKind === 'dao' || (!selectionKind && selectedDaoId)) && selectedDaoId) {
    const dao = state.daos[selectedDaoId];
    if (!dao) return empty;
    const incomingArrows: TacticalArrow[] = [];
    const outgoingArrows: TacticalArrow[] = [];
    const seenIncoming = new Set<string>();
    const seenOutgoing = new Set<string>();
    const blockedMap = new Map<string, TacticalBlockedNeighbor>();
    const wallMap = new Map<string, TacticalWallBlockedTarget>();
    const pfList = Object.values(state.prefectures).filter(
      (p) => p.daoId === selectedDaoId && !p.isJimi && !p.occupiedBy
    );
    for (const pf of pfList) {
      const node: TacticalNodeRef = { kind: 'prefecture', id: pf.id };
      for (const a of incomingEnemyArrows(state, node, pfCenters, pfTroops)) {
        if (seenIncoming.has(a.id)) continue;
        seenIncoming.add(a.id);
        incomingArrows.push(a);
      }
      const { arrows, blocked } = computeFriendlyOriginArrows(state, node, pfCenters, pfTroops);
      for (const a of arrows) {
        if (seenOutgoing.has(a.id)) continue;
        seenOutgoing.add(a.id);
        outgoingArrows.push(a);
      }
      for (const b of blocked) {
        const k = `${b.node.kind}:${b.node.id}`;
        if (!blockedMap.has(k)) blockedMap.set(k, b);
      }
      for (const nb of getBorderNeighbors(state, node)) {
        if (nb.kind !== 'zone' || isNodeFriendly(state, nb)) continue;
        const segId = getBlockingGreatWallSegmentForBorder(state, pf.id, nb.id);
        if (segId) {
          const wk = `${segId}:${nb.id}`;
          if (!wallMap.has(wk)) {
            wallMap.set(wk, {
              node: nb,
              name: getNodeName(state, nb),
              segmentId: segId,
              segmentName: GREAT_WALL_SEGMENTS[segId].name,
            });
          }
        }
      }
    }
    return {
      selectedSide: 'friendly',
      selectedLabel: dao.name,
      arrows: incomingArrows,
      reverseArrows: outgoingArrows,
      blockedEnemyNeighbors: Array.from(blockedMap.values()),
      wallBlockedTargets: Array.from(wallMap.values()),
      counterOrigins: [],
      canCounterAttackNow: false,
    };
  }

  return empty;
}
