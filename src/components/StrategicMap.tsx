import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Landmark,
  RotateCcw,
  Shield,
  Swords,
  X,
} from 'lucide-react';
import { FACTION_META, GREAT_WALL_PASS_ZONE_TEMPLATE, getQualitativeMorale, getQualitativeSecurity, getQualitativeArmyMorale, getShortFortificationLabel, getShortMoraleLabel } from '../core/data/staticData';
import { displayStationedTroops } from '../core/data/prefectureTroops';
import {
  MapPt,
  fractureEdge,
  fractureCartographicEdge,
  fractureClosedLoop,
  buildClosedPolygonFromEdges,
  buildOpenPolylineFromEdges,
} from '../core/data/mapGeometry';
import { DaoId, FrontierFactionId, FrontierZone, GameState, GreatWallSegmentId } from '../core/types/game';
import { playSound } from '../core/utils/sound';
import { ECONOMY_SCALE, formatSilver } from '../core/engine/economyScale';
import { MemoTarget } from '../core/engine/memoNotes';
import { GREAT_WALL_SEGMENTS, GREAT_WALL_SEGMENT_ORDER, getGreatWallState, greatWallStatusLabel } from '../core/engine/greatWallSystem';
import { GUARD_INITIAL_TROOPS, guardMoraleLabel } from '../core/engine/imperialGuardSystem';
import { localGrainBurden } from '../core/engine/supplyTransfer';
import { tuntianDeployVetoAssessment } from '../core/engine/powerSystem';
import { isDaoRemitted } from '../core/engine/taxSystem';
import { turnActionUsed } from '../core/engine/turnScope';
import { enemyTroopsEstimate, enemyPopulationEstimate, difficultyLabelOf } from '../core/engine/frontierIntelView';
import { isZoneBorderingEmpire, isZoneInEmpire } from '../core/data/zoneAdjacency';
import { computeTacticalSelection, TacticalNodeRef } from '../core/data/mapTacticalAdjacency';
import { MemoBadge } from './MemoBadge';
import { WarExpeditionPanel } from './halls/shumi/WarExpeditionPanel';
import {
  CensusActivityKind,
  clampCamera,
  computeCameraTransform,
  DaoOutlineSpec,
  focusToCamera,
  getCompiledMapGeometry,
  hitTestStrategicMap,
  LegendItem,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MAP_THEMES,
  MAP_WORLD_H,
  MAP_WORLD_W,
  MapCamera,
  MapFocus,
  MapHitResult,
  MapViewMode,
  MingMountainChain,
  PrefectureGeoSpec,
  PrefectureMetrics,
  RawStaticMapGeometry,
  renderStrategicMapCanvas,
  RenderStrategicMapParams,
  resolveWealthTier,
  screenToWorld,
  visibleDisasterInfo,
  WEALTH_TIER_META,
} from './mapCanvasRenderer';
import { StrategicMap3D } from './map3d/StrategicMap3D';
import type { GreatWallPolylines } from './map3d/map3dScene';

export type { MapViewMode };
export type MapSelectionKind = 'prefecture' | 'dao' | 'zone' | null;

/** 大地图跳转枢密院时携带的选中目标（纯 UI 载荷，不入存档、不消费 RNG） */
export interface MapJumpFocus {
  selectionKind: MapSelectionKind;
  daoId: DaoId | null;
  prefectureId: string | null;
  zoneId: string | null;
  token: number;
}

interface StrategicMapProps {
  state: GameState;
  selectedDaoId: DaoId | null;
  selectedPrefectureId?: string | null;
  selectedZoneId: string | null;
  onSelectDao: (daoId: DaoId) => void;
  onSelectPrefecture?: (prefectureId: string, daoId: DaoId) => void;
  onSelectZone: (zone: FrontierZone) => void;
  onInspectOffice?: (officeId: string) => void;
  /** 公共出征部署面板主帅/留守姓名可点官员卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  /** 御览备忘角标：批注系于二级政区 */
  onOpenMemo?: (target: MemoTarget) => void;
  /** 全屏浮层模式：仅保留纯净舆图画布，右侧信息浮层在点击选中政区/道牌/据点后浮现 */
  overlayMode?: boolean;
  /** 全局 3D 显示开关（默认 false，使用经典 2D 古舆图） */
  enable3D?: boolean;
  viewMode?: MapViewMode;
  onViewModeChange?: (mode: MapViewMode) => void;
  /** 是否显示三视图切换 tab（枢密院嵌入式舆图固定战守视图时传 false）
 *  大地图负责阅览（三视图只读），枢密院小地图负责指挥（锁定战守视图） */
  showViewTabs?: boolean;
  /** 只读态势图：隐藏募兵/移屯/驰援/进讨/收复/长城工程/禁军调拨等实操入口，仅保留阅览与跳转 */
  readOnly?: boolean;
  /** 嵌入式舆图自定义抬头（枢密院战守指挥图） */
  title?: string;
  selectionKind?: MapSelectionKind;
  onClearSelection?: () => void;
  /** 跳转枢密院时回传当前选中目标，供落地后同步选中（可选，不传则用枢密院默认选中） */
  onGoShumi?: (focus?: MapJumpFocus) => void;
  onGoDasinong?: () => void;
  /** 战守视图实操军务回调（全部直连既有核心引擎动作） */
  onRecruit?: (daoId: DaoId, source: 'stream' | 'cross_stream' | 'civilian', count?: number) => void;
  onRequestTuntianDeploy?: (fromDaoId: DaoId, toDaoId: DaoId, troops: number, seasons: number) => void;
  onDispatchReinforcement?: (siegeId: string, fromDaoId: DaoId) => void;
  onTransferGuard?: (toGuard: boolean) => void;
  onDrillGuard?: () => void;
  onOrderGreatWallSegment?: (segmentId: GreatWallSegmentId) => void;
  onOpenWarCouncil?: (
    zoneId: string,
    sourceDaoId: DaoId,
    armySource: 'dao' | 'guard',
    purpose: 'conquest' | 'punitive'
  ) => void;
  onOpenRecoverCouncil?: (pfId: string, sourceDaoId: DaoId) => void;
}

type Pt = MapPt;
type RiverNode = readonly [number, number, number]; // [x, y, halfWidth]

export const MAP_VIEW_MODES: ReadonlyArray<{ id: MapViewMode; label: string; hint: string }> = [
  { id: 'overview', label: '总览舆图', hint: '暖宣全图，纵览七道山川、政区与域外诸部疆域地名' },
  { id: 'census', label: '版籍舆图', hint: '青白粉笺行政视图，色块专辨州县贫富，图徽另标流民、重赋与灾情' },
  { id: 'war', label: '战守舆图', hint: '玄铁兵要视图，详察接壤敌情、驻军城防与长城关隘；未接壤敌境为迷雾所蔽' },
];

/** 各视图内嵌凡例项（label + 图元种类），随视图切换。 */
const MAP_LEGENDS: Record<MapViewMode, LegendItem[]> = {
  overview: [
    { label: '皇城 / 首府', kind: 'citadel', color: '#C68F27' },
    { label: '七道竖牌', kind: 'oval' },
    { label: '府州军界', kind: 'line', color: '#54483A' },
    { label: '江河湖海', kind: 'wave' },
    { label: '已筑长城', kind: 'line', color: '#4E3E2E' },
    { label: '峻岭山脉', kind: 'mountain' },
    { label: '正在行军', kind: 'arrow', color: '#B57414' },
    { label: '域外诸部 / 新附', kind: 'swatch', color: 'rgba(152,102,62,0.24)' },
  ],
  census: [
    { label: '殷富之地', kind: 'swatch', color: '#B6D8BE' },
    { label: '丰足中邑', kind: 'swatch', color: '#D4E6D6' },
    { label: '寻常下邑', kind: 'swatch', color: '#EDE9D8' },
    { label: '瘠贫之地', kind: 'swatch', color: '#E2CCB0' },
    { label: '流民过多', kind: 'refugee' },
    { label: '赋税偏重', kind: 'high_tax' },
    { label: '已知灾情', kind: 'disaster' },
    { label: '巡查按验', kind: 'inspection' },
    { label: '兴工营造', kind: 'project' },
    { label: '弹劾会审', kind: 'impeachment' },
    { label: '蠲免恤民', kind: 'remission' },
    { label: '兵燹警讯', kind: 'unrest' },
    { label: '县级政区界', kind: 'line', color: '#36604C' },
  ],
  war: [
    { label: '边镇固守', kind: 'swatch', color: '#C5D5CE' },
    { label: '城防吃紧', kind: 'swatch', color: '#E0C4B8' },
    { label: '受围 / 失陷', kind: 'swatch', color: '#CFA39E' },
    { label: '未接壤迷雾', kind: 'swatch', color: '#B4BEBF' },
    { label: '已筑长城', kind: 'line', color: '#224438' },
    { label: '关城 / 首府', kind: 'citadel', color: '#2C5347' },
    { label: '我方接壤可攻', kind: 'arrow', color: '#246A52' },
    { label: '敌方接壤可犯', kind: 'arrow', color: '#B82924' },
    { label: '正在行军', kind: 'arrow', color: '#B57414' },
  ],
};

/**
 * 复杂曲折折线变宽河道生成器：
 * 先对河道中轴做 3 层确定性曲折细分（河口末端渐变平缓以严密锚定海岸线）
 * 再沿两岸附加古木刻自然岸礁微折，使江河与复杂多边形地界风格浑然一体。
 */
function buildJaggedRiverRibbon(
  nodes: readonly RiverNode[],
  seed: number,
  options?: {
    roughness?: number;
    iterations?: number;
    snapMouthLeft?: Pt;
    snapMouthRight?: Pt;
    seaBlendExtend?: number;
  }
): {
  fillPath: string;
  leftBankPath: string;
  rightBankPath: string;
  waveLines: string[];
} {
  if (nodes.length < 2) {
    return { fillPath: '', leftBankPath: '', rightBankPath: '', waveLines: [] };
  }

  const roughness = options?.roughness ?? 0.16;
  const iterations = options?.iterations ?? 3;
  const hasMouthSnap = Boolean(options?.snapMouthLeft && options?.snapMouthRight);

  let state = seed >>> 0;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 4294967296) * 2 - 1;
  };

  let current: Array<{ x: number; y: number; w: number }> = nodes.map((p) => ({
    x: p[0],
    y: p[1],
    w: Math.max(0.55, p[2]),
  }));

  for (let iter = 0; iter < iterations; iter++) {
    const scale = roughness * Math.pow(0.62, iter);
    const nextArr: Array<{ x: number; y: number; w: number }> = [current[0]];
    const totalSegs = current.length - 1;
    for (let i = 0; i < totalSegs; i++) {
      const a = current[i];
      const b = current[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 3.4) {
        nextArr.push(b);
        continue;
      }
      // 接近入海口末段时衰减摆幅，避免河口扭曲错位
      const mouthDamp = hasMouthSnap && i >= totalSegs - 2 ? 0.18 : 1.0;
      const along = 0.5 + nextRand() * 0.1;
      const mx = a.x + dx * along;
      const my = a.y + dy * along;
      const mw = a.w + (b.w - a.w) * along;
      const nx = -dy / len;
      const ny = dx / len;
      const disp = nextRand() * len * scale * mouthDamp;
      nextArr.push({
        x: mx + nx * disp,
        y: my + ny * disp,
        w: Math.max(0.55, mw),
      });
      nextArr.push(b);
    }
    current = nextArr;
  }

  const leftBank: Pt[] = [];
  const rightBank: Pt[] = [];
  const innerWaveA: Pt[] = [];
  const innerWaveB: Pt[] = [];

  for (let i = 0; i < current.length; i++) {
    const prev = current[Math.max(0, i - 1)];
    const next = current[Math.min(current.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    // 顺流左岸/北岸法向 (dy, -dx)
    const nx = dy;
    const ny = -dx;
    const { x, y, w } = current[i];

    // 给两岸加细微古刻岸礁起伏（端点除外）
    const edgeFactor = i === 0 || i >= current.length - 3 ? 0 : 1;
    const jitL = 1 + nextRand() * 0.18 * edgeFactor;
    const jitR = 1 + nextRand() * 0.18 * edgeFactor;

    leftBank.push([x + nx * w * jitL, y + ny * w * jitL]);
    rightBank.push([x - nx * w * jitR, y - ny * w * jitR]);

    if (w >= 2.2) {
      innerWaveA.push([x + nx * w * 0.36, y + ny * w * 0.36]);
      innerWaveB.push([x - nx * w * 0.36, y - ny * w * 0.36]);
    }
  }

  if (options?.snapMouthLeft && options?.snapMouthRight && leftBank.length >= 8) {
    const lastIdx = leftBank.length - 1;
    const errLx = options.snapMouthLeft[0] - leftBank[lastIdx][0];
    const errLy = options.snapMouthLeft[1] - leftBank[lastIdx][1];
    const errRx = options.snapMouthRight[0] - rightBank[lastIdx][0];
    const errRy = options.snapMouthRight[1] - rightBank[lastIdx][1];
    const blendSpan = Math.min(10, lastIdx);
    for (let k = 0; k <= blendSpan; k++) {
      const idx = lastIdx - blendSpan + k;
      const ratio = (k / blendSpan) ** 1.35;
      leftBank[idx] = [leftBank[idx][0] + errLx * ratio, leftBank[idx][1] + errLy * ratio];
      rightBank[idx] = [rightBank[idx][0] + errRx * ratio, rightBank[idx][1] + errRy * ratio];
    }
  }

  const fmt = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const leftBankPath = `M ${fmt(leftBank[0])} ${leftBank.slice(1).map((p) => `L ${fmt(p)}`).join(' ')}`;
  const rightBankPath = `M ${fmt(rightBank[0])} ${rightBank.slice(1).map((p) => `L ${fmt(p)}`).join(' ')}`;

  const fillLeft = [...leftBank];
  const fillRight = [...rightBank];
  if (options?.seaBlendExtend && current.length >= 2) {
    const a = current[current.length - 2];
    const b = current[current.length - 1];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const ext = options.seaBlendExtend;
    const lEnd = fillLeft[fillLeft.length - 1];
    const rEnd = fillRight[fillRight.length - 1];
    fillLeft.push([lEnd[0] + dx * ext, lEnd[1] + dy * ext]);
    fillRight.push([rEnd[0] + dx * ext, rEnd[1] + dy * ext]);
  }

  const fillPath = [
    `M ${fmt(fillLeft[0])}`,
    ...fillLeft.slice(1).map((p) => `L ${fmt(p)}`),
    ...fillRight.reverse().map((p) => `L ${fmt(p)}`),
    'Z',
  ].join(' ');

  const waveLines: string[] = [];
  if (innerWaveA.length >= 2) {
    waveLines.push(`M ${fmt(innerWaveA[0])} ${innerWaveA.slice(1).map((p) => `L ${fmt(p)}`).join(' ')}`);
  }
  if (innerWaveB.length >= 2) {
    waveLines.push(`M ${fmt(innerWaveB[0])} ${innerWaveB.slice(1).map((p) => `L ${fmt(p)}`).join(' ')}`);
  }

  return { fillPath, leftBankPath, rightBankPath, waveLines };
}

/**
 * 仿明代《广舆图》九边图：双线城垣 + 连续锯齿垛口 + 沿边方形敌台
 */
function buildMingGreatWall(polyline: readonly Pt[]): {
  baseLine: string;
  crenellationPath: string;
  wallBandPath: string;
  towers: Array<{ x: number; y: number; angle: number }>;
  midX: number;
  midY: number;
} {
  const dense: Pt[] = [];
  const step = 4.6;
  for (let i = 0; i < polyline.length - 1; i++) {
    const [x1, y1] = polyline[i];
    const [x2, y2] = polyline[i + 1];
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const count = Math.max(1, Math.round(dist / step));
    for (let s = 0; s < count; s++) {
      const t = s / count;
      dense.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  }
  dense.push(polyline[polyline.length - 1]);

  const innerPts: Pt[] = [];
  const outerPts: Pt[] = [];
  const crenPts: Pt[] = [];
  const towers: Array<{ x: number; y: number; angle: number }> = [];

  for (let i = 0; i < dense.length; i++) {
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(dense.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const outX = dy;
    const outY = -dx;
    const [x, y] = dense[i];

    innerPts.push([x - outX * 1.1, y - outY * 1.1]);
    outerPts.push([x + outX * 1.8, y + outY * 1.8]);

    const isMerlon = i % 2 === 0;
    const h = isMerlon ? 4.4 : 1.7;
    if (i > 0) {
      const prevMerlon = (i - 1) % 2 === 0;
      if (prevMerlon !== isMerlon) {
        const midX = (dense[i - 1][0] + x) / 2;
        const midY = (dense[i - 1][1] + y) / 2;
        const prevH = prevMerlon ? 4.4 : 1.7;
        crenPts.push([midX + outX * prevH, midY + outY * prevH]);
        crenPts.push([midX + outX * h, midY + outY * h]);
      }
    }
    crenPts.push([x + outX * h, y + outY * h]);

    if (i > 4 && i < dense.length - 4 && i % 18 === 0) {
      towers.push({ x: x + outX * 1.2, y: y + outY * 1.2, angle: (Math.atan2(dy, dx) * 180) / Math.PI });
    }
  }

  const fmt = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const baseLine = `M ${fmt(innerPts[0])} ${innerPts.slice(1).map((p) => `L ${fmt(p)}`).join(' ')}`;
  const crenellationPath = `M ${fmt(crenPts[0])} ${crenPts.slice(1).map((p) => `L ${fmt(p)}`).join(' ')}`;
  const wallBandPath = [
    `M ${fmt(innerPts[0])}`,
    ...innerPts.slice(1).map((p) => `L ${fmt(p)}`),
    ...outerPts.reverse().map((p) => `L ${fmt(p)}`),
    'Z',
  ].join(' ');

  const midPt = dense[Math.floor(dense.length / 2)] ?? polyline[Math.floor(polyline.length / 2)] ?? [0, 0];
  return { baseLine, crenellationPath, wallBandPath, towers, midX: midPt[0], midY: midPt[1] };
}

// ============================================================================
// 共享拓扑节点与 3 层高曲折分形边库（画布 1080 x 680，7道 + 25府州军 + 域外大陆严密共边）
// ============================================================================

// -- 核心顶点 ---
const H_SW: Pt = [196, 296];
const H_W_MID: Pt = [204, 240];
const H_W_N: Pt = [200, 196];
const H_N_MID: Pt = [288, 170];
const H_S_MID: Pt = [298, 308];
const H_INT: Pt = [284, 240];

const J_SH_N: Pt = [368, 154];
const S_W_MID: Pt = [392, 206];
const J_SH_J: Pt = [414, 252];
const J_H_J_C: Pt = [394, 316];

const S_N_1: Pt = [472, 120];
const S_N_2: Pt = [612, 138];
const S_NE: Pt = [760, 160];
const S_E_SE: Pt = [746, 198];
const S_INT_W: Pt = [458, 186];
const S_INT_E: Pt = [584, 188];
const J_S_J_Q: Pt = [632, 220];

const J_N_MID: Pt = [526, 238];
const J_E_MID: Pt = [648, 294];
const J_J_Q_X: Pt = [652, 358];
const J_J_T_X: Pt = [612, 384];
const J_S_MID: Pt = [522, 386];
const J_J_C_T: Pt = [436, 384];
const JZ_NW: Pt = [484, 274];
const JZ_NE: Pt = [572, 268];
const JZ_SW: Pt = [488, 336];
const JZ_SE: Pt = [576, 334];

// 精确入海口接点
const M_CANG_N: Pt = [814, 206];
const M_CANG_MID: Pt = [828, 214];
const M_CANG_S: Pt = [840, 224];

const M_LAN_N: Pt = [876, 374];
const M_LAN_MID: Pt = [876, 388];
const M_LAN_S: Pt = [876, 402];

const Q_COAST_BAY: Pt = [846, 298];
const Q_S_MID: Pt = [764, 380];
const Q_INT: Pt = [756, 286];

const X_COAST_1: Pt = [862, 462];
const X_SW: Pt = [660, 586];
const X_W_MID: Pt = [632, 492];
const X_INT: Pt = [734, 468];

const T_S_MID: Pt = [538, 594];
const C_T_S: Pt = [430, 578];
const C_T_MID: Pt = [436, 482];
const T_INT: Pt = [532, 480];

const C_SW_MID: Pt = [232, 566];
const C_INT: Pt = [288, 448];

// 东北、西北与西南域外大陆严密共边接点（消除板块间任何缝隙）
const NE_COAST_TOP: Pt = [1012, 12];
const NE_DIV_TOP: Pt = [838, 22];
const BD_XR_TOP: Pt = [238, 36];
const XR_SW_WEST: Pt = [24, 306];
const SW_COAST_BOT: Pt = [408, 668];

// 北狄草原前排四部与大靖北疆四段长城 1:1 严密对齐接点（后排王庭/夏营地退居大漠深处，不与中土直接接壤）
const BD_TOP_1: Pt = [386, 20];
const BD_TOP_2: Pt = [628, 24];
const BD_E_MID: Pt = [814, 96];
const BD_INT_W: Pt = [380, 76];
const BD_INT_M: Pt = [492, 74];
const BD_INT_E1: Pt = [620, 74];
const BD_INT_E2: Pt = [644, 84];

// 西戎陇右五部严格共边接点（石门三隘东缘精确锁定 H_W_N → H_W_MID → H_SW，与宣威/威远严密 1:1 共边）
const XR_NE_MID: Pt = [212, 148];
const XR_W_NW: Pt = [24, 126];
const XR_W_SW: Pt = [18, 250];
const XR_INT_NW: Pt = [92, 166];
const XR_INT_SW: Pt = [88, 244];
const XR_INT_NE: Pt = [154, 174];
const XR_INT_P: Pt = [152, 246];

  // --- 预生成所有 3 层高曲折规范边（共享边严格零缝隙） ---
const EDGES = {
  // 瀚宁外疆与内部边
  hw_s: fractureEdge([H_SW, [202, 268], H_W_MID], 101, 0.25, 3),
  hw_n: fractureEdge([H_W_MID, [198, 218], H_W_N], 102, 0.25, 3),
  hn_w: fractureEdge([H_W_N, [242, 180], H_N_MID], 103, 0.26, 3),
  hn_e: fractureEdge([H_N_MID, [328, 164], J_SH_N], 104, 0.26, 3),
  hs_w: fractureEdge([H_SW, [246, 306], H_S_MID], 105, 0.24, 3),
  hs_e: fractureEdge([H_S_MID, [346, 314], J_H_J_C], 106, 0.24, 3),
  hi_w: fractureEdge([H_W_MID, [244, 244], H_INT], 107, 0.2, 3),
  hi_n: fractureEdge([H_N_MID, [282, 206], H_INT], 108, 0.2, 3),
  hi_s: fractureEdge([H_INT, [294, 274], H_S_MID], 109, 0.2, 3),

  // 朔方与瀚宁、京畿、青澜边界 + 内部边
  sh_n: fractureEdge([J_SH_N, [380, 180], S_W_MID], 110, 0.22, 3),
  sh_s: fractureEdge([S_W_MID, [404, 230], J_SH_J], 111, 0.22, 3),
  sn_w: fractureEdge([J_SH_N, [418, 130], S_N_1], 112, 0.26, 3),
  sn_m: fractureEdge([S_N_1, [542, 122], S_N_2], 113, 0.26, 3),
  sn_e: fractureEdge([S_N_2, [686, 146], S_NE], 114, 0.26, 3),
  se_coast: fractureEdge([S_NE, [752, 178], S_E_SE], 115, 0.3, 3),
  sq: fractureEdge([J_S_J_Q, [690, 206], S_E_SE], 116, 0.22, 3),
  sj_w: fractureEdge([J_SH_J, [470, 246], J_N_MID], 117, 0.22, 3),
  sj_e: fractureEdge([J_N_MID, [580, 230], J_S_J_Q], 118, 0.22, 3),
  si_wn: fractureEdge([S_N_1, [462, 152], S_INT_W], 119, 0.2, 3),
  si_ww: fractureEdge([S_W_MID, [426, 194], S_INT_W], 120, 0.2, 3),
  si_mid: fractureEdge([S_INT_W, [522, 190], S_INT_E], 121, 0.2, 3),
  si_en: fractureEdge([S_N_2, [598, 162], S_INT_E], 122, 0.2, 3),
  si_es: fractureEdge([S_INT_E, [608, 204], J_S_J_Q], 123, 0.2, 3),

  // 京畿外边与内部 5 府州边
  hj: fractureEdge([J_SH_J, [404, 284], J_H_J_C], 124, 0.22, 3),
  jc: fractureEdge([J_H_J_C, [414, 350], J_J_C_T], 125, 0.22, 3),
  jt_w: fractureEdge([J_J_C_T, [478, 380], J_S_MID], 126, 0.22, 3),
  jt_e: fractureEdge([J_S_MID, [568, 388], J_J_T_X], 127, 0.22, 3),
  jx: fractureEdge([J_J_T_X, [632, 370], J_J_Q_X], 128, 0.22, 3),
  jq_n: fractureEdge([J_S_J_Q, [640, 256], J_E_MID], 129, 0.22, 3),
  jq_s: fractureEdge([J_E_MID, [650, 326], J_J_Q_X], 130, 0.22, 3),
  ji_n: fractureEdge([J_N_MID, [504, 256], JZ_NW], 131, 0.19, 3),
  ji_w: fractureEdge([J_H_J_C, [438, 294], JZ_NW], 132, 0.19, 3),
  ji_e: fractureEdge([JZ_NE, [610, 282], J_E_MID], 133, 0.19, 3),
  ji_s: fractureEdge([JZ_SW, [504, 362], J_S_MID], 134, 0.19, 3),
  jz_n: fractureEdge([JZ_NW, [528, 268], JZ_NE], 135, 0.18, 3),
  jz_e: fractureEdge([JZ_NE, [576, 302], JZ_SE], 136, 0.18, 3),
  jz_s: fractureEdge([JZ_SE, [532, 338], JZ_SW], 137, 0.18, 3),
  jz_w: fractureEdge([JZ_SW, [484, 306], JZ_NW], 138, 0.18, 3),

  // 青澜海岸与内部 4 府州边
  qc_n: fractureEdge([S_E_SE, [780, 198], M_CANG_N], 139, 0.3, 3),
  cang_mouth_n: [M_CANG_N, M_CANG_MID] as Pt[],
  cang_mouth_s: [M_CANG_MID, M_CANG_S] as Pt[],
  qc_pen: fractureEdge(
    [M_CANG_S, [876, 212], [916, 220], [944, 240], [926, 268], [880, 278], Q_COAST_BAY],
    140,
    0.32,
    3
  ),
  qc_s: fractureEdge([Q_COAST_BAY, [866, 330], [880, 354], M_LAN_N], 141, 0.32, 3),
  lan_mouth_n: [M_LAN_N, M_LAN_MID] as Pt[],
  lan_mouth_s: [M_LAN_MID, M_LAN_S] as Pt[],
  qx_w: fractureEdge([J_J_Q_X, [708, 372], Q_S_MID], 142, 0.22, 3),
  qx_e: fractureEdge([Q_S_MID, [820, 384], M_LAN_MID], 143, 0.2, 3),
  qi_w: fractureEdge([J_E_MID, [702, 290], Q_INT], 144, 0.19, 3),
  qi_n: fractureEdge([M_CANG_MID, [792, 248], Q_INT], 145, 0.19, 3),
  qi_e: fractureEdge([Q_INT, [802, 292], Q_COAST_BAY], 146, 0.19, 3),
  qi_s: fractureEdge([Q_INT, [758, 334], Q_S_MID], 147, 0.19, 3),

  // 宣和海岸与内部 3 府州边
  xc_n: fractureEdge([M_LAN_S, [888, 430], X_COAST_1], 148, 0.32, 3),
  xc_s: fractureEdge(
    [X_COAST_1, [842, 498], [798, 538], [748, 570], [698, 586], X_SW],
    149,
    0.32,
    3
  ),
  tx_n: fractureEdge([J_J_T_X, [624, 438], X_W_MID], 150, 0.22, 3),
  tx_s: fractureEdge([X_W_MID, [648, 540], X_SW], 151, 0.22, 3),
  xi_nw: fractureEdge([J_J_Q_X, [694, 412], X_INT], 152, 0.19, 3),
  xi_e: fractureEdge([X_INT, [798, 464], X_COAST_1], 153, 0.19, 3),
  xi_w: fractureEdge([X_W_MID, [684, 478], X_INT], 154, 0.19, 3),

  // 泰宁南界与内部 3 府州边
  ts_e: fractureEdge([X_SW, [600, 602], T_S_MID], 155, 0.28, 3),
  ts_w: fractureEdge([T_S_MID, [484, 592], C_T_S], 156, 0.28, 3),
  ct_n: fractureEdge([J_J_C_T, [440, 432], C_T_MID], 157, 0.22, 3),
  ct_s: fractureEdge([C_T_MID, [434, 530], C_T_S], 158, 0.22, 3),
  ti_w: fractureEdge([C_T_MID, [484, 478], T_INT], 159, 0.19, 3),
  ti_e: fractureEdge([T_INT, [582, 486], X_W_MID], 160, 0.19, 3),
  ti_s: fractureEdge([T_INT, [534, 538], T_S_MID], 161, 0.19, 3),

  // 承平西南疆与内部 3 府州边
  c_sw_e: fractureEdge([C_T_S, [336, 574], C_SW_MID], 162, 0.28, 3),
  c_sw_w: fractureEdge(
    [C_SW_MID, [174, 526], [148, 452], [158, 368], [178, 326], H_SW],
    163,
    0.3,
    3
  ),
  ci_n: fractureEdge([H_S_MID, [294, 378], C_INT], 164, 0.2, 3),
  ci_e: fractureEdge([C_INT, [362, 466], C_T_MID], 165, 0.2, 3),
  ci_sw: fractureEdge([C_INT, [260, 506], C_SW_MID], 166, 0.2, 3),

  // -- 域外非大靖大陆严密共边折线多边形（采用尺度自适应古舆图分形，外廓与内界锯齿密度与中土七道完全一致） ---
  // 东北域外海岸线（由朔方东北角延展至图框右上，岬角海湾交错）
  ne_coast_outer: fractureCartographicEdge(
    [S_NE, [798, 144], [826, 152], [860, 120], [894, 128], [924, 92], [954, 98], [978, 56], NE_COAST_TOP],
    201,
    { roughness: 0.28, targetSegLen: 5.8 }
  ),
  // 北狄与东北辽海荒原共享分界（拆分为南北两段，BD_E_MID 处接夏营地与铁鹞川分界）
  ne_steppe_div_s: fractureCartographicEdge([S_NE, [792, 126], BD_E_MID], 202, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  ne_steppe_div_n: fractureCartographicEdge([BD_E_MID, [832, 66], NE_DIV_TOP], 222, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  // 东北辽海荒原北缘
  ne_north_edge: fractureCartographicEdge([NE_DIV_TOP, [896, 18], [954, 15], NE_COAST_TOP], 203, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  // 北狄与西戎共享分界（拆分为南北两段，XR_NE_MID 处接赤岭盟城与河湟部分界，严丝合缝）
  bd_xr_div_s: fractureCartographicEdge([H_W_N, XR_NE_MID], 212, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_xr_div_n: fractureCartographicEdge([XR_NE_MID, [226, 94], BD_XR_TOP], 242, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  // 北狄境外大漠草原北缘（拆分为三段，严密对接玄河源 / 狼胥山单于庭 / 夏营地）
  beidi_north_w: fractureCartographicEdge([BD_XR_TOP, [312, 26], BD_TOP_1], 204, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  beidi_north_m: fractureCartographicEdge([BD_TOP_1, [466, 22], [546, 18], BD_TOP_2], 224, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  beidi_north_e: fractureCartographicEdge([BD_TOP_2, [708, 22], [774, 24], NE_DIV_TOP], 225, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  // 北狄六部内部共边分界（与大靖北疆顶点 J_SH_N / S_N_1 / S_N_2 一一对齐，零缝咬合）
  bd_div_wt_w: fractureCartographicEdge([BD_TOP_1, [382, 48], BD_INT_W], 231, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_xh_dy: fractureCartographicEdge([BD_INT_W, [374, 116], J_SH_N], 232, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_wt_sw: fractureCartographicEdge([BD_INT_W, [436, 74], BD_INT_M], 233, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_dy_bc: fractureCartographicEdge([BD_INT_M, [482, 98], S_N_1], 234, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_wt_se: fractureCartographicEdge([BD_INT_M, [556, 74], BD_INT_E1], 235, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_wt_xy: fractureCartographicEdge([BD_TOP_2, [624, 48], BD_INT_E1], 236, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_bc_xy: fractureCartographicEdge([BD_INT_E1, [632, 79], BD_INT_E2], 237, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_bc_ty: fractureCartographicEdge([BD_INT_E2, [626, 112], S_N_2], 238, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  bd_div_xy_ty: fractureCartographicEdge([BD_INT_E2, [730, 90], BD_E_MID], 239, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  // 西戎与西南蛮荒共享分界（自瀚宁西南角 H_SW 向西直抵 XR_SW_WEST，彻底消除楔形缝隙）
  xr_sw_div: fractureCartographicEdge([H_SW, [144, 326], [80, 318], XR_SW_WEST], 211, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  // 西戎陇右高原西缘与北缘（拆分为三段，严密对接赤岭部 / 沙州部 / 赤岭盟城）
  xr_west_s: fractureCartographicEdge([XR_SW_WEST, XR_W_SW], 205, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  xr_west_m: fractureCartographicEdge([XR_W_SW, [18, 196], XR_W_NW], 245, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  xr_west_n: fractureCartographicEdge([XR_W_NW, [84, 82], [164, 58], BD_XR_TOP], 246, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  // 西戎五部内部严格共边分界（石门三隘与宣威/威远西界 H_W_N → H_W_MID → H_SW 精确对齐）
  xr_div_sz_cc: fractureCartographicEdge([XR_W_NW, [58, 146], XR_INT_NW], 251, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  xr_div_sz_hh: fractureCartographicEdge([XR_INT_NW, [90, 206], XR_INT_SW], 252, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  xr_div_sz_ct: fractureCartographicEdge([XR_W_SW, [52, 248], XR_INT_SW], 253, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  xr_div_cc_hh_w: fractureCartographicEdge([XR_INT_NW, [122, 170], XR_INT_NE], 254, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  xr_div_cc_hh_e: fractureCartographicEdge([XR_INT_NE, [182, 160], XR_NE_MID], 255, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  xr_div_hh_ct: fractureCartographicEdge([XR_INT_SW, [120, 246], XR_INT_P], 256, {
    roughness: 0.25,
    targetSegLen: 5.8,
  }),
  xr_div_hh_ps: fractureCartographicEdge([H_W_N, [168, 200], XR_INT_P], 257, {
    roughness: 0.22,
    targetSegLen: 5.8,
  }),
  xr_div_ct_ps: fractureCartographicEdge([XR_INT_P, [166, 286], H_SW], 258, {
    roughness: 0.22,
    targetSegLen: 5.8,
  }),
  // 南溟海西岸（承平/泰宁交界南延至底框的复杂半岛海岸线）
  sw_sea_coast: fractureCartographicEdge(
    [C_T_S, [414, 598], [428, 622], [404, 646], SW_COAST_BOT],
    206,
    { roughness: 0.28, targetSegLen: 5.8 }
  ),
  // 西南蛮荒山原外廓（自 XR_SW_WEST 沿西缘南下至 SW_COAST_BOT）
  sw_wild_outer: fractureCartographicEdge(
    [
      XR_SW_WEST,
      [24, 364],
      [34, 434],
      [20, 502],
      [48, 568],
      [96, 626],
      [174, 656],
      [264, 650],
      [344, 662],
      SW_COAST_BOT,
    ],
    207,
    { roughness: 0.26, targetSegLen: 5.8 }
  ),
  // 西南蛮荒与东北荒原内部山川区划折线（与府州边界一脉相承）
  sw_wild_ridge_a: fractureCartographicEdge([[30, 468], [92, 462], [148, 452]], 208, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  sw_wild_ridge_b: fractureCartographicEdge([[174, 656], [204, 610], C_SW_MID], 209, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
  ne_wild_ridge: fractureCartographicEdge([[832, 66], [898, 64], [954, 98]], 210, {
    roughness: 0.26,
    targetSegLen: 5.8,
  }),
};

// -- 25 个二级地块（府 / 州 / 军）几何与严格错开的竖排标签中心 ---

const PREFECTURE_SPECS: PrefectureGeoSpec[] = [
  // 瀚宁道 (3)
  {
    id: 'pf_xuanwei',
    daoId: 'hanning',
    edges: [{ pts: EDGES.hw_n }, { pts: EDGES.hn_w }, { pts: EDGES.hi_n }, { pts: EDGES.hi_w, reverse: true }],
    cx: 244,
    cy: 206,
    tint: '#EFE3CA',
  },
  {
    id: 'pf_weiyuan',
    daoId: 'hanning',
    edges: [{ pts: EDGES.hw_s }, { pts: EDGES.hi_w }, { pts: EDGES.hi_s }, { pts: EDGES.hs_w, reverse: true }],
    cx: 248,
    cy: 274,
    tint: '#EBDFC6',
  },
  {
    id: 'pf_jinghan',
    daoId: 'hanning',
    edges: [
      { pts: EDGES.hn_e },
      { pts: EDGES.sh_n },
      { pts: EDGES.sh_s },
      { pts: EDGES.hj },
      { pts: EDGES.hs_e, reverse: true },
      { pts: EDGES.hi_s, reverse: true },
      { pts: EDGES.hi_n, reverse: true },
    ],
    cx: 356,
    cy: 246,
    tint: '#F3E9D4',
  },

  // 朔方道 (4)
  {
    id: 'pf_zhenrong',
    daoId: 'shuofang',
    edges: [{ pts: EDGES.sn_w }, { pts: EDGES.si_wn }, { pts: EDGES.si_ww, reverse: true }, { pts: EDGES.sh_n, reverse: true }],
    cx: 422,
    cy: 162,
    tint: '#EDE1C8',
  },
  {
    id: 'pf_anshuo',
    daoId: 'shuofang',
    edges: [{ pts: EDGES.sn_m }, { pts: EDGES.si_en }, { pts: EDGES.si_mid, reverse: true }, { pts: EDGES.si_wn, reverse: true }],
    cx: 534,
    cy: 154,
    tint: '#F1E6CE',
  },
  {
    id: 'pf_huaishuo',
    daoId: 'shuofang',
    edges: [
      { pts: EDGES.sn_e },
      { pts: EDGES.se_coast },
      { pts: EDGES.sq, reverse: true },
      { pts: EDGES.si_es, reverse: true },
      { pts: EDGES.si_en, reverse: true },
    ],
    cx: 682,
    cy: 176,
    tint: '#ECE0C6',
  },
  {
    id: 'pf_dingshuo',
    daoId: 'shuofang',
    edges: [
      { pts: EDGES.si_ww },
      { pts: EDGES.si_mid },
      { pts: EDGES.si_es },
      { pts: EDGES.sj_e, reverse: true },
      { pts: EDGES.sj_w, reverse: true },
      { pts: EDGES.sh_s, reverse: true },
    ],
    cx: 494,
    cy: 214,
    tint: '#F4EBD7',
  },

  // 京畿道 (5)
  {
    id: 'pf_jingzhao',
    daoId: 'jingji',
    edges: [{ pts: EDGES.jz_n }, { pts: EDGES.jz_e }, { pts: EDGES.jz_s }, { pts: EDGES.jz_w }],
    cx: 534,
    cy: 304,
    tint: '#FAF4E7',
  },
  {
    id: 'pf_linzhou',
    daoId: 'jingji',
    edges: [{ pts: EDGES.sj_w }, { pts: EDGES.ji_n }, { pts: EDGES.ji_w, reverse: true }, { pts: EDGES.hj, reverse: true }],
    cx: 442,
    cy: 272,
    tint: '#F5EFE0',
  },
  {
    id: 'pf_zhaozhou',
    daoId: 'jingji',
    edges: [
      { pts: EDGES.sj_e },
      { pts: EDGES.jq_n },
      { pts: EDGES.ji_e, reverse: true },
      { pts: EDGES.jz_n, reverse: true },
      { pts: EDGES.ji_n, reverse: true },
    ],
    cx: 606,
    cy: 256,
    tint: '#F3ECE0',
  },
  {
    id: 'pf_yuanzhou',
    daoId: 'jingji',
    edges: [
      { pts: EDGES.ji_w },
      { pts: EDGES.jz_w, reverse: true },
      { pts: EDGES.ji_s },
      { pts: EDGES.jt_w, reverse: true },
      { pts: EDGES.jc, reverse: true },
    ],
    cx: 456,
    cy: 350,
    tint: '#F3EDE0',
  },
  {
    id: 'pf_xizhou',
    daoId: 'jingji',
    edges: [
      { pts: EDGES.ji_e },
      { pts: EDGES.jq_s },
      { pts: EDGES.jx, reverse: true },
      { pts: EDGES.jt_e, reverse: true },
      { pts: EDGES.ji_s, reverse: true },
      { pts: EDGES.jz_s, reverse: true },
      { pts: EDGES.jz_e, reverse: true },
    ],
    cx: 612,
    cy: 338,
    tint: '#F6F0E2',
  },

  // 青澜道 (4)
  {
    id: 'pf_wangzhou',
    daoId: 'qinglan',
    edges: [
      { pts: EDGES.sq },
      { pts: EDGES.qc_n },
      { pts: EDGES.cang_mouth_n },
      { pts: EDGES.qi_n },
      { pts: EDGES.qi_w, reverse: true },
      { pts: EDGES.jq_n, reverse: true },
    ],
    cx: 704,
    cy: 244,
    tint: '#F1ECDE',
  },
  {
    id: 'pf_minglan',
    daoId: 'qinglan',
    edges: [
      { pts: EDGES.cang_mouth_s },
      { pts: EDGES.qc_pen },
      { pts: EDGES.qi_e, reverse: true },
      { pts: EDGES.qi_n, reverse: true },
    ],
    cx: 856,
    cy: 252,
    tint: '#F6F1E4',
  },
  {
    id: 'pf_yunzhou',
    daoId: 'qinglan',
    edges: [{ pts: EDGES.qi_w }, { pts: EDGES.qi_s }, { pts: EDGES.qx_w, reverse: true }, { pts: EDGES.jq_s, reverse: true }],
    cx: 696,
    cy: 336,
    tint: '#EFEADA',
  },
  {
    id: 'pf_chunzhou',
    daoId: 'qinglan',
    edges: [
      { pts: EDGES.qi_e },
      { pts: EDGES.qc_s },
      { pts: EDGES.lan_mouth_n },
      { pts: EDGES.qx_e, reverse: true },
      { pts: EDGES.qi_s, reverse: true },
    ],
    cx: 814,
    cy: 340,
    tint: '#F4EFE2',
  },

  // 宣和道 (3)
  {
    id: 'pf_huaichuan',
    daoId: 'xuanhe',
    edges: [
      { pts: EDGES.qx_w },
      { pts: EDGES.qx_e },
      { pts: EDGES.lan_mouth_s },
      { pts: EDGES.xc_n },
      { pts: EDGES.xi_e, reverse: true },
      { pts: EDGES.xi_nw, reverse: true },
    ],
    cx: 806,
    cy: 424,
    tint: '#F6F1E5',
  },
  {
    id: 'pf_ningzhou',
    daoId: 'xuanhe',
    edges: [{ pts: EDGES.jx }, { pts: EDGES.xi_nw }, { pts: EDGES.xi_w, reverse: true }, { pts: EDGES.tx_n, reverse: true }],
    cx: 676,
    cy: 434,
    tint: '#F1ECDD',
  },
  {
    id: 'pf_taizhou',
    daoId: 'xuanhe',
    edges: [{ pts: EDGES.xi_w }, { pts: EDGES.xi_e }, { pts: EDGES.xc_s }, { pts: EDGES.tx_s, reverse: true }],
    cx: 774,
    cy: 514,
    tint: '#F3EDE0',
  },

  // 泰宁道 (3)
  {
    id: 'pf_fengjing',
    daoId: 'taining',
    edges: [
      { pts: EDGES.jt_w },
      { pts: EDGES.jt_e },
      { pts: EDGES.tx_n },
      { pts: EDGES.ti_e, reverse: true },
      { pts: EDGES.ti_w, reverse: true },
      { pts: EDGES.ct_n, reverse: true },
    ],
    cx: 524,
    cy: 424,
    tint: '#F4EEE0',
  },
  {
    id: 'pf_fengzhou',
    daoId: 'taining',
    edges: [{ pts: EDGES.ti_w }, { pts: EDGES.ti_s }, { pts: EDGES.ts_w }, { pts: EDGES.ct_s, reverse: true }],
    cx: 488,
    cy: 524,
    tint: '#EFE9D8',
  },
  {
    id: 'pf_suizhou',
    daoId: 'taining',
    edges: [{ pts: EDGES.ti_e }, { pts: EDGES.tx_s }, { pts: EDGES.ts_e }, { pts: EDGES.ti_s, reverse: true }],
    cx: 598,
    cy: 522,
    tint: '#F1EBDC',
  },

  // 承平道 (3)
  {
    id: 'pf_liangzhou',
    daoId: 'chengping',
    edges: [{ pts: EDGES.hs_w }, { pts: EDGES.ci_n }, { pts: EDGES.ci_sw }, { pts: EDGES.c_sw_w }],
    cx: 222,
    cy: 422,
    tint: '#ECE6D3',
  },
  {
    id: 'pf_xihe',
    daoId: 'chengping',
    edges: [
      { pts: EDGES.hs_e },
      { pts: EDGES.jc },
      { pts: EDGES.ct_n },
      { pts: EDGES.ci_e, reverse: true },
      { pts: EDGES.ci_n, reverse: true },
    ],
    cx: 364,
    cy: 386,
    tint: '#F2ECD9',
  },
  {
    id: 'pf_songzhou',
    daoId: 'chengping',
    edges: [{ pts: EDGES.ci_e }, { pts: EDGES.ct_s }, { pts: EDGES.c_sw_e }, { pts: EDGES.ci_sw, reverse: true }],
    cx: 356,
    cy: 514,
    tint: '#EFE8D5',
  },
];

// -- 七道外廓与错位竖排椭圆道牌位置 ---
const DAO_OUTLINE_META: Record<DaoId, DaoOutlineSpec> = {
  hanning: {
    edges: [
      { pts: EDGES.hw_s },
      { pts: EDGES.hw_n },
      { pts: EDGES.hn_w },
      { pts: EDGES.hn_e },
      { pts: EDGES.sh_n },
      { pts: EDGES.sh_s },
      { pts: EDGES.hj },
      { pts: EDGES.hs_e, reverse: true },
      { pts: EDGES.hs_w, reverse: true },
    ],
    ovalX: 306,
    ovalY: 204,
  },
  shuofang: {
    edges: [
      { pts: EDGES.sn_w },
      { pts: EDGES.sn_m },
      { pts: EDGES.sn_e },
      { pts: EDGES.se_coast },
      { pts: EDGES.sq, reverse: true },
      { pts: EDGES.sj_e, reverse: true },
      { pts: EDGES.sj_w, reverse: true },
      { pts: EDGES.sh_s, reverse: true },
      { pts: EDGES.sh_n, reverse: true },
    ],
    ovalX: 614,
    ovalY: 186,
  },
  jingji: {
    edges: [
      { pts: EDGES.sj_w },
      { pts: EDGES.sj_e },
      { pts: EDGES.jq_n },
      { pts: EDGES.jq_s },
      { pts: EDGES.jx, reverse: true },
      { pts: EDGES.jt_e, reverse: true },
      { pts: EDGES.jt_w, reverse: true },
      { pts: EDGES.jc, reverse: true },
      { pts: EDGES.hj, reverse: true },
    ],
    ovalX: 554,
    ovalY: 248,
  },
  qinglan: {
    edges: [
      { pts: EDGES.sq },
      { pts: EDGES.qc_n },
      { pts: EDGES.cang_mouth_n },
      { pts: EDGES.cang_mouth_s },
      { pts: EDGES.qc_pen },
      { pts: EDGES.qc_s },
      { pts: EDGES.lan_mouth_n },
      { pts: EDGES.qx_e, reverse: true },
      { pts: EDGES.qx_w, reverse: true },
      { pts: EDGES.jq_s, reverse: true },
      { pts: EDGES.jq_n, reverse: true },
    ],
    ovalX: 762,
    ovalY: 286,
  },
  xuanhe: {
    edges: [
      { pts: EDGES.jx },
      { pts: EDGES.qx_w },
      { pts: EDGES.qx_e },
      { pts: EDGES.lan_mouth_s },
      { pts: EDGES.xc_n },
      { pts: EDGES.xc_s },
      { pts: EDGES.tx_s, reverse: true },
      { pts: EDGES.tx_n, reverse: true },
    ],
    ovalX: 730,
    ovalY: 466,
  },
  taining: {
    edges: [
      { pts: EDGES.jt_w },
      { pts: EDGES.jt_e },
      { pts: EDGES.tx_n },
      { pts: EDGES.tx_s },
      { pts: EDGES.ts_e },
      { pts: EDGES.ts_w },
      { pts: EDGES.ct_s, reverse: true },
      { pts: EDGES.ct_n, reverse: true },
    ],
    ovalX: 536,
    ovalY: 486,
  },
  chengping: {
    edges: [
      { pts: EDGES.hs_w },
      { pts: EDGES.hs_e },
      { pts: EDGES.jc },
      { pts: EDGES.ct_n },
      { pts: EDGES.ct_s },
      { pts: EDGES.c_sw_e },
      { pts: EDGES.c_sw_w },
    ],
    ovalX: 292,
    ovalY: 448,
  },
};

// ============================================================================
// 水系网络（1080 x 680，3 层高曲折河道 + 精确锚定入海口 M_CANG_N/S 与 M_LAN_N/S）
// ============================================================================
const CANGHE_NODES: readonly RiverNode[] = [
  [92, 238, 0.85],
  [140, 228, 1.25],
  [190, 218, 1.6],
  [252, 208, 2.0],
  [316, 196, 2.3],
  [376, 178, 2.6],
  [442, 152, 2.95], // 抵阴山南麓东折
  [516, 148, 3.15],
  [584, 162, 3.05], // 抵恒岭西侧急折南下
  [600, 198, 2.25], // 穿恒岭峡谷束窄
  [590, 244, 2.35],
  [580, 286, 2.8], // 抵中岳北麓折东
  [604, 302, 3.9], // 纳洛水后骤阔
  [656, 288, 4.4],
  [720, 268, 4.9], // 绕泰蒙山北侧折东北
  [766, 248, 6.2],
  [800, 228, 8.8],
  [828, 214, 13.8], // 精准对齐 M_CANG_N / M_CANG_S
];

const LUOSHUI_NODES: readonly RiverNode[] = [
  [400, 310, 0.65],
  [458, 298, 1.1],
  [524, 298, 1.55],
  [570, 300, 2.0],
  [602, 301, 2.3],
];

const LANJIANG_NODES: readonly RiverNode[] = [
  [174, 344, 0.8],
  [192, 400, 1.25], // 横断纵谷南下
  [212, 456, 1.65],
  [246, 498, 2.05], // 盘瓠群山阻挡，V字急折东北
  [290, 486, 2.45],
  [336, 444, 3.0],
  [384, 416, 3.65], // 纳嘉水变宽
  [436, 404, 2.2], // 穿巫岭窄峡束水
  [476, 416, 2.5],
  [522, 438, 4.25], // 出峡入云泽平阔
  [574, 456, 5.2], // 云泽与湘南水汇合
  [630, 434, 4.95], // 北山丘陵阻挡，折东北
  [688, 400, 5.5],
  [758, 384, 6.6],
  [820, 386, 9.4],
  [876, 388, 14.2], // 精准对齐 M_LAN_N / M_LAN_S
];

const JIASHUI_NODES: readonly RiverNode[] = [
  [318, 330, 0.6],
  [340, 368, 1.15],
  [366, 404, 1.65],
  [384, 416, 2.05],
];

const XIANGSHUI_NODES: readonly RiverNode[] = [
  [512, 560, 0.65],
  [536, 522, 1.25],
  [558, 488, 1.85],
  [574, 458, 2.45],
];

const XUANHE_NODES: readonly RiverNode[] = [
  [318, 76, 0.65],
  [378, 86, 1.35],
  [436, 94, 1.6],
  [494, 80, 1.0],
];

// 河湖竖排标注（与所有府州军/道牌/山名严格错位）
const WATER_LABELS: Array<{ name: string; x: number; y: number; size?: number }> = [
  { name: '沧河', x: 342, y: 184, size: 8.6 },
  { name: '沧河', x: 780, y: 232, size: 8.6 },
  { name: '洛水', x: 486, y: 294, size: 7.8 },
  { name: '澜江', x: 280, y: 498, size: 8.6 },
  { name: '澜江', x: 662, y: 392, size: 8.6 },
  { name: '嘉水', x: 324, y: 388, size: 7.8 },
  { name: '云泽', x: 576, y: 462, size: 8.0 },
  { name: '允湖', x: 756, y: 394, size: 8.0 },
];

// ============================================================================
// 明代“笔架叠峰 / 披麻皴”低对比度山脉群（山名全部竖排且错开文字区）
// ============================================================================

const MING_MOUNTAIN_CHAINS: MingMountainChain[] = [
  {
    name: '狼胥山',
    labelPos: [486, 56],
    peaks: [
      { x: 496, y: 48, w: 32, h: 16 },
      { x: 526, y: 44, w: 38, h: 22 },
      { x: 558, y: 50, w: 30, h: 16 },
    ],
  },
  {
    name: '阴山',
    labelPos: [486, 114],
    peaks: [
      { x: 426, y: 132, w: 34, h: 15 },
      { x: 464, y: 126, w: 40, h: 18 },
      { x: 508, y: 124, w: 42, h: 18 },
      { x: 552, y: 130, w: 38, h: 16 },
      { x: 590, y: 140, w: 32, h: 14 },
    ],
  },
  {
    name: '恒岭',
    labelPos: [642, 234],
    peaks: [
      { x: 624, y: 174, w: 28, h: 16 },
      { x: 620, y: 202, w: 30, h: 17 },
      { x: 614, y: 230, w: 28, h: 15 },
      { x: 610, y: 256, w: 26, h: 14 },
    ],
  },
  {
    name: '秦岭',
    labelPos: [324, 336],
    peaks: [
      { x: 274, y: 310, w: 36, h: 17 },
      { x: 318, y: 318, w: 42, h: 19 },
      { x: 364, y: 322, w: 42, h: 19 },
      { x: 404, y: 328, w: 34, h: 16 },
    ],
  },
  {
    name: '中岳',
    labelPos: [552, 362],
    peaks: [
      { x: 556, y: 344, w: 34, h: 16 },
      { x: 588, y: 348, w: 36, h: 17 },
      { x: 616, y: 354, w: 28, h: 14 },
    ],
  },
  {
    name: '泰蒙山',
    labelPos: [732, 316],
    peaks: [
      { x: 696, y: 288, w: 30, h: 14 },
      { x: 724, y: 284, w: 34, h: 16 },
      { x: 750, y: 292, w: 28, h: 13 },
    ],
  },
  {
    name: '赤岭高原',
    labelPos: [98, 184],
    peaks: [
      { x: 72, y: 156, w: 36, h: 19 },
      { x: 110, y: 164, w: 40, h: 21 },
      { x: 152, y: 180, w: 34, h: 17 },
      { x: 86, y: 258, w: 36, h: 18 },
      { x: 130, y: 274, w: 34, h: 17 },
    ],
  },
  {
    name: '横断山',
    labelPos: [168, 424],
    peaks: [
      { x: 164, y: 378, w: 30, h: 18 },
      { x: 220, y: 386, w: 28, h: 17 },
      { x: 170, y: 428, w: 30, h: 19 },
      { x: 230, y: 434, w: 28, h: 17 },
      { x: 184, y: 478, w: 30, h: 18 },
    ],
  },
  {
    name: '盘瓠山',
    labelPos: [224, 520],
    peaks: [
      { x: 224, y: 518, w: 36, h: 18 },
      { x: 266, y: 526, w: 42, h: 20 },
      { x: 308, y: 516, w: 34, h: 17 },
    ],
  },
  {
    name: '巫岭',
    labelPos: [416, 434],
    peaks: [
      { x: 428, y: 388, w: 28, h: 14 },
      { x: 460, y: 394, w: 28, h: 14 },
      { x: 434, y: 428, w: 28, h: 14 },
      { x: 466, y: 434, w: 26, h: 13 },
    ],
  },
  {
    name: '南岭',
    labelPos: [536, 578],
    peaks: [
      { x: 468, y: 566, w: 34, h: 16 },
      { x: 512, y: 572, w: 40, h: 18 },
      { x: 558, y: 568, w: 38, h: 17 },
      { x: 604, y: 574, w: 34, h: 16 },
    ],
  },
  {
    name: '北山',
    labelPos: [648, 496],
    peaks: [
      { x: 652, y: 458, w: 32, h: 15 },
      { x: 686, y: 450, w: 36, h: 17 },
      { x: 720, y: 460, w: 30, h: 15 },
      { x: 678, y: 504, w: 32, h: 15 },
    ],
  },
  // 域外东北与西南山原意象（无字，烘托域外地形）
  {
    peaks: [
      { x: 866, y: 74, w: 34, h: 17 },
      { x: 928, y: 56, w: 38, h: 19 },
      { x: 108, y: 368, w: 36, h: 18 },
      { x: 118, y: 530, w: 40, h: 20 },
      { x: 164, y: 590, w: 38, h: 18 },
      { x: 324, y: 616, w: 34, h: 16 },
    ],
  },
];

// 三方异族据点与南蛮四大峒坐标及竖排标签错位方向（1080 x 680）
// 据点像素锚点已迁出至 core/data/mapGeometry.ts（ZONE_COORDS），与领地拼图种子共用同一份坐标。

let cachedStaticMapGeometry: RawStaticMapGeometry | null = null;

/** 模块级惰性单例缓存：3 层分形多边形、Voronoi 域外领地、曲折河道与明代锯齿长城仅首次打开计算一次 */
function getStaticMapGeometry(): RawStaticMapGeometry {
  if (cachedStaticMapGeometry) return cachedStaticMapGeometry;

  const pfPaths: Record<string, string> = {};
  PREFECTURE_SPECS.forEach((spec) => {
    pfPaths[spec.id] = buildClosedPolygonFromEdges(spec.edges);
  });

  const daoPaths = {} as Record<DaoId, string>;
  (Object.keys(DAO_OUTLINE_META) as DaoId[]).forEach((id) => {
    daoPaths[id] = buildClosedPolygonFromEdges(DAO_OUTLINE_META[id].edges);
  });

  const seaCoastFull = buildOpenPolylineFromEdges([
    { pts: EDGES.ne_coast_outer, reverse: true },
    { pts: EDGES.se_coast },
    { pts: EDGES.qc_n },
    { pts: EDGES.cang_mouth_n },
    { pts: EDGES.cang_mouth_s },
    { pts: EDGES.qc_pen },
    { pts: EDGES.qc_s },
    { pts: EDGES.lan_mouth_n },
    { pts: EDGES.lan_mouth_s },
    { pts: EDGES.xc_n },
    { pts: EDGES.xc_s },
    { pts: EDGES.ts_e },
    { pts: EDGES.ts_w },
    { pts: EDGES.sw_sea_coast },
  ]);
  const seaPath = `${seaCoastFull} L ${SW_COAST_BOT[0]} 680 L 1080 680 L 1080 0 L ${NE_COAST_TOP[0]} 0 Z`;

  const coastNorthOfCang = buildOpenPolylineFromEdges([
    { pts: EDGES.ne_coast_outer, reverse: true },
    { pts: EDGES.se_coast },
    { pts: EDGES.qc_n },
  ]);
  const coastBetweenMouths = buildOpenPolylineFromEdges([{ pts: EDGES.qc_pen }, { pts: EDGES.qc_s }]);
  const coastSouthOfLan = buildOpenPolylineFromEdges([
    { pts: EDGES.xc_n },
    { pts: EDGES.xc_s },
    { pts: EDGES.ts_e },
    { pts: EDGES.ts_w },
    { pts: EDGES.sw_sea_coast },
  ]);

  const beidiEdges: Array<{ pts: readonly MapPt[]; reverse?: boolean }> = [
    { pts: EDGES.bd_xr_div_s },
    { pts: EDGES.bd_xr_div_n },
    { pts: EDGES.beidi_north_w },
    { pts: EDGES.beidi_north_m },
    { pts: EDGES.beidi_north_e },
    { pts: EDGES.ne_steppe_div_n, reverse: true },
    { pts: EDGES.ne_steppe_div_s, reverse: true },
    { pts: EDGES.sn_e, reverse: true },
    { pts: EDGES.sn_m, reverse: true },
    { pts: EDGES.sn_w, reverse: true },
    { pts: EDGES.hn_e, reverse: true },
    { pts: EDGES.hn_w, reverse: true },
  ];
  const beidiPath = buildClosedPolygonFromEdges(beidiEdges);

  const neWildPath = buildClosedPolygonFromEdges([
    { pts: EDGES.ne_steppe_div_s },
    { pts: EDGES.ne_steppe_div_n },
    { pts: EDGES.ne_north_edge },
    { pts: EDGES.ne_coast_outer, reverse: true },
  ]);

  const xirongEdges: Array<{ pts: readonly MapPt[]; reverse?: boolean }> = [
    { pts: EDGES.xr_sw_div },
    { pts: EDGES.xr_west_s },
    { pts: EDGES.xr_west_m },
    { pts: EDGES.xr_west_n },
    { pts: EDGES.bd_xr_div_n, reverse: true },
    { pts: EDGES.bd_xr_div_s, reverse: true },
    { pts: EDGES.hw_n, reverse: true },
    { pts: EDGES.hw_s, reverse: true },
  ];
  const xirongPath = buildClosedPolygonFromEdges(xirongEdges);

  const swWildPath = buildClosedPolygonFromEdges([
    { pts: EDGES.xr_sw_div },
    { pts: EDGES.sw_wild_outer },
    { pts: EDGES.sw_sea_coast, reverse: true },
    { pts: EDGES.c_sw_e },
    { pts: EDGES.c_sw_w },
  ]);

  const swRidgeLines = [
    buildOpenPolylineFromEdges([{ pts: EDGES.sw_wild_ridge_a }]),
    buildOpenPolylineFromEdges([{ pts: EDGES.sw_wild_ridge_b }]),
    buildOpenPolylineFromEdges([{ pts: EDGES.ne_wild_ridge }]),
  ];

  // 北狄六部采用与大靖北疆府州 / 长城四段严格 1:1 共边咬合的多边形（前排四部一一对应四段长城，后排二部不直接接壤中土）
  const beidiTerritoryPaths: Record<string, string> = {
    bd_xuanheyuan: buildClosedPolygonFromEdges([
      { pts: EDGES.bd_xr_div_s },
      { pts: EDGES.bd_xr_div_n },
      { pts: EDGES.beidi_north_w },
      { pts: EDGES.bd_div_wt_w },
      { pts: EDGES.bd_div_xh_dy },
      { pts: EDGES.hn_e, reverse: true },
      { pts: EDGES.hn_w, reverse: true },
    ]),
    bd_dongying: buildClosedPolygonFromEdges([
      { pts: EDGES.bd_div_xh_dy, reverse: true },
      { pts: EDGES.bd_div_wt_sw },
      { pts: EDGES.bd_div_dy_bc },
      { pts: EDGES.sn_w, reverse: true },
    ]),
    bd_baicaoyuan: buildClosedPolygonFromEdges([
      { pts: EDGES.bd_div_dy_bc, reverse: true },
      { pts: EDGES.bd_div_wt_se },
      { pts: EDGES.bd_div_bc_xy },
      { pts: EDGES.bd_div_bc_ty },
      { pts: EDGES.sn_m, reverse: true },
    ]),
    bd_tieyaochuan: buildClosedPolygonFromEdges([
      { pts: EDGES.bd_div_bc_ty, reverse: true },
      { pts: EDGES.bd_div_xy_ty },
      { pts: EDGES.ne_steppe_div_s, reverse: true },
      { pts: EDGES.sn_e, reverse: true },
    ]),
    bd_wangting: buildClosedPolygonFromEdges([
      { pts: EDGES.bd_div_wt_w, reverse: true },
      { pts: EDGES.beidi_north_m },
      { pts: EDGES.bd_div_wt_xy },
      { pts: EDGES.bd_div_wt_se, reverse: true },
      { pts: EDGES.bd_div_wt_sw, reverse: true },
    ]),
    bd_xiaying: buildClosedPolygonFromEdges([
      { pts: EDGES.bd_div_wt_xy, reverse: true },
      { pts: EDGES.beidi_north_e },
      { pts: EDGES.ne_steppe_div_n, reverse: true },
      { pts: EDGES.bd_div_xy_ty, reverse: true },
      { pts: EDGES.bd_div_bc_xy, reverse: true },
    ]),
  };

  // 西戎五部同样采用严格共边多边形：石门三隘东缘精确咬合宣威/威远西界（EDGES.hw_n + EDGES.hw_s），不越界外溢
  const xirongTerritoryPaths: Record<string, string> = {
    xr_chiling_city: buildClosedPolygonFromEdges([
      { pts: EDGES.xr_west_n },
      { pts: EDGES.bd_xr_div_n, reverse: true },
      { pts: EDGES.xr_div_cc_hh_e, reverse: true },
      { pts: EDGES.xr_div_cc_hh_w, reverse: true },
      { pts: EDGES.xr_div_sz_cc, reverse: true },
    ]),
    xr_shazhou: buildClosedPolygonFromEdges([
      { pts: EDGES.xr_west_m },
      { pts: EDGES.xr_div_sz_cc },
      { pts: EDGES.xr_div_sz_hh },
      { pts: EDGES.xr_div_sz_ct, reverse: true },
    ]),
    xr_hehuang: buildClosedPolygonFromEdges([
      { pts: EDGES.xr_div_sz_hh, reverse: true },
      { pts: EDGES.xr_div_cc_hh_w },
      { pts: EDGES.xr_div_cc_hh_e },
      { pts: EDGES.bd_xr_div_s, reverse: true },
      { pts: EDGES.xr_div_hh_ps },
      { pts: EDGES.xr_div_hh_ct, reverse: true },
    ]),
    xr_chiling_tribe: buildClosedPolygonFromEdges([
      { pts: EDGES.xr_west_s },
      { pts: EDGES.xr_div_sz_ct },
      { pts: EDGES.xr_div_hh_ct },
      { pts: EDGES.xr_div_ct_ps },
      { pts: EDGES.xr_sw_div },
    ]),
    xr_passes: buildClosedPolygonFromEdges([
      { pts: EDGES.xr_div_hh_ps, reverse: true },
      { pts: EDGES.hw_n, reverse: true },
      { pts: EDGES.hw_s, reverse: true },
      { pts: EDGES.xr_div_ct_ps, reverse: true },
    ]),
  };
  const zoneTerritoryPaths: Record<string, string> = {
    ...xirongTerritoryPaths,
    ...beidiTerritoryPaths,
  };

  const islands = [
    fractureClosedLoop([[958, 224], [976, 214], [988, 226], [980, 240], [960, 238]], 301, 0.25, 2),
    fractureClosedLoop([[924, 326], [944, 316], [958, 330], [948, 348], [926, 342]], 302, 0.25, 2),
    fractureClosedLoop([[906, 444], [924, 434], [936, 448], [924, 464], [906, 458]], 303, 0.25, 2),
    fractureClosedLoop([[848, 538], [872, 526], [886, 544], [870, 562], [846, 552]], 304, 0.25, 2),
    fractureClosedLoop([[942, 146], [958, 138], [970, 150], [960, 162], [944, 158]], 305, 0.25, 2),
  ];

  const yunzeLakePath = fractureClosedLoop(
    [[546, 452], [574, 440], [600, 452], [608, 468], [588, 484], [556, 482], [538, 466]],
    311,
    0.22,
    3
  );
  const yunhuLakePath = fractureClosedLoop(
    [[736, 386], [762, 382], [782, 396], [776, 412], [750, 414], [732, 402]],
    312,
    0.22,
    3
  );
  const sourcePools = [
    fractureClosedLoop([[76, 232], [86, 226], [94, 234], [88, 242], [78, 240]], 313, 0.22, 2),
    fractureClosedLoop([[88, 242], [98, 236], [104, 242], [98, 250], [88, 248]], 314, 0.22, 2),
    fractureClosedLoop([[84, 222], [94, 218], [100, 224], [94, 230], [86, 228]], 315, 0.22, 2),
  ];

  // 北境长城四段分别生成独立几何：未筑不显，随工程逐段告成渐次连绵北疆
  const greatWallSegments: RawStaticMapGeometry['greatWallSegments'] = {
    east: buildMingGreatWall(EDGES.sn_e),
    middle: buildMingGreatWall(EDGES.sn_m),
    west: buildMingGreatWall([...EDGES.hn_w, ...EDGES.hn_e.slice(1)]),
    gate: buildMingGreatWall(EDGES.sn_w),
  };

  const canghe = buildJaggedRiverRibbon(CANGHE_NODES, 401, {
    roughness: 0.17,
    iterations: 3,
    snapMouthLeft: M_CANG_N,
    snapMouthRight: M_CANG_S,
    seaBlendExtend: 14,
  });
  const luoshui = buildJaggedRiverRibbon(LUOSHUI_NODES, 402, { roughness: 0.16, iterations: 3 });
  const lanjiang = buildJaggedRiverRibbon(LANJIANG_NODES, 403, {
    roughness: 0.17,
    iterations: 3,
    snapMouthLeft: M_LAN_N,
    snapMouthRight: M_LAN_S,
    seaBlendExtend: 14,
  });
  const jiashui = buildJaggedRiverRibbon(JIASHUI_NODES, 404, { roughness: 0.16, iterations: 3 });
  const xiangshui = buildJaggedRiverRibbon(XIANGSHUI_NODES, 405, { roughness: 0.16, iterations: 3 });
  const xuanhe = buildJaggedRiverRibbon(XUANHE_NODES, 406, { roughness: 0.18, iterations: 3 });

  cachedStaticMapGeometry = {
    pfPaths,
    daoPaths,
    seaPath,
    coastSegments: [coastNorthOfCang, coastBetweenMouths, coastSouthOfLan],
    beidiPath,
    neWildPath,
    xirongPath,
    swWildPath,
    swRidgeLines,
    zoneTerritoryPaths,
    islands,
    yunzeLakePath,
    yunhuLakePath,
    sourcePools,
    greatWallSegments,
    rivers: [canghe, luoshui, lanjiang, jiashui, xiangshui, xuanhe],
  };
  return cachedStaticMapGeometry;
}

export const StrategicMap: React.FC<StrategicMapProps> = ({
  state,
  selectedDaoId,
  selectedPrefectureId,
  selectedZoneId,
  onSelectDao,
  onSelectPrefecture,
  onSelectZone,
  onInspectOffice,
  onInspectOfficial,
  onOpenMemo,
  overlayMode = false,
  enable3D = false,
  viewMode: controlledViewMode,
  onViewModeChange,
  showViewTabs = true,
  readOnly = false,
  title,
  selectionKind = null,
  onClearSelection,
  onGoShumi,
  onGoDasinong,
  onRecruit,
  onRequestTuntianDeploy,
  onDispatchReinforcement,
  onTransferGuard,
  onDrillGuard,
  onOrderGreatWallSegment,
  onOpenWarCouncil,
  onOpenRecoverCouncil,
}) => {
  const [hoveredPfId, setHoveredPfId] = useState<string | null>(null);
  const [localSelectedPfId, setLocalSelectedPfId] = useState<string | null>(null);
  const [internalSelectionKind, setInternalSelectionKind] = useState<MapSelectionKind>(null);
  const [showDaoCartouches, setShowDaoCartouches] = useState<boolean>(true);
  // 视图与下钻（支持外部受控切换，供全屏舆图浮层左侧悬浮菜单复用）
  const [internalViewMode, setInternalViewMode] = useState<MapViewMode>('overview');
  const viewMode = controlledViewMode ?? internalViewMode;
  const effectiveSelectionKind = overlayMode ? selectionKind : (selectionKind ?? internalSelectionKind);
  const [focus, setFocus] = useState<MapFocus>({ kind: 'all' });
  const [legendOpen, setLegendOpen] = useState<boolean>(true);
  const [overlayLegendOpen, setOverlayLegendOpen] = useState<boolean>(false);
  const [isZoomed, setIsZoomed] = useState<boolean>(false);
  // 3D 沙盘视图开关（遵循系统设置 2D/3D 模式，默认 2D；WebGL 不可用或上下文丢失时自动降级回 2D Canvas）
  const [is3D, setIs3D] = useState<boolean>(() => enable3D);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);
  useEffect(() => {
    setIs3D(enable3D);
  }, [enable3D]);
  const show3D = enable3D && is3D && !webglFailed;

  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasSizeRef = useRef<{ w: number; h: number; dpr: number }>({ w: MAP_WORLD_W, h: MAP_WORLD_H, dpr: 1 });
  const cameraRef = useRef<MapCamera>({ cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 });
  const hoveredPfRef = useRef<string | null>(null);
  const animRafRef = useRef<number | null>(null);
  const paintRafRef = useRef<number | null>(null);
  const tacticalAnimRafRef = useRef<number | null>(null);
  const tacticalAnimTimeRef = useRef<number>(0);
  const lastHoverHitTsRef = useRef<number>(0);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const prevControlledViewModeRef = useRef<MapViewMode | undefined>(controlledViewMode);

  const activePfId = overlayMode ? (selectedPrefectureId ?? null) : (selectedPrefectureId ?? localSelectedPfId);
  const inspectedPfId = overlayMode ? activePfId : (hoveredPfId ?? activePfId);

  // 计算 25 个二级地块（府 / 州 / 军）的实时行政与军事指标
  // 统计版籍视图进行中事项：县/府精准落到府州圆徽，道级事项落到道牌下方小徽章，零重复铺陈
  const regionalActivities = useMemo(() => {
    const daoKinds: Partial<Record<DaoId, CensusActivityKind[]>> = {};
    const daoLabels: Partial<Record<DaoId, string[]>> = {};
    const pfKinds: Record<string, CensusActivityKind[]> = {};
    const pfLabels: Record<string, string[]> = {};

    const pushDao = (daoId: DaoId | undefined, kind: CensusActivityKind, label: string) => {
      if (!daoId) return;
      const ks = (daoKinds[daoId] ??= []);
      if (!ks.includes(kind)) ks.push(kind);
      const ls = (daoLabels[daoId] ??= []);
      if (!ls.includes(label)) ls.push(label);
    };
    const pushPf = (pfId: string | undefined, kind: CensusActivityKind, label: string) => {
      if (!pfId || !state.prefectures[pfId]) return;
      const ks = (pfKinds[pfId] ??= []);
      if (!ks.includes(kind)) ks.push(kind);
      const ls = (pfLabels[pfId] ??= []);
      if (!ls.includes(label)) ls.push(label);
    };

    // 1. 巡按御史 / 巡察中使
    for (const inv of state.investigations ?? []) {
      if (inv.status !== 'in_progress') continue;
      const tag = inv.type === 'zhongshi' ? '中使巡察中' : '御史巡按中';
      if (inv.countyId && state.counties[inv.countyId]?.prefectureId) {
        pushPf(state.counties[inv.countyId].prefectureId, 'inspection', tag);
      } else if (inv.daoId) {
        pushDao(inv.daoId, 'inspection', tag);
      }
    }

    // 2. 勘灾核查差遣
    for (const q of state.disasterInquiries ?? []) {
      if (q.status !== 'in_progress') continue;
      pushDao(q.daoId, 'inspection', q.method === 'zhongshi' ? '中使勘灾中' : '御史勘灾中');
    }

    // 3. 在办清丈 / 编审 / 水利 / 修城 / 文教工程
    const projLabelMap: Record<string, string> = {
      land_survey: '清丈隐田中',
      register_population: '编审人丁中',
      water_works: '兴修水利中',
      fortify_border: '修筑城防中',
      publish_classics: '刊经史颁学',
      compile_history: '修国史实录',
      found_school: '兴建州县学',
    };
    for (const prj of state.pendingProjects ?? []) {
      if (prj.status === 'done') continue;
      pushDao(prj.daoId, 'project', projLabelMap[prj.type] ?? '兴工营造中');
    }

    // 4. 在办弹劾会审（按官员现任官职精确落到府州或道）
    const prefList = Object.values(state.prefectures);
    const countyList = Object.values(state.counties);
    for (const imp of state.impeachments ?? []) {
      if (imp.status !== 'in_progress') continue;
      const off = state.officials[imp.targetOfficialId];
      if (!off) continue;
      const oid = String(off.officeId ?? '');
      const daoMatch = oid.match(/^dao:([^:]+):/);
      if (daoMatch) {
        pushDao(daoMatch[1] as DaoId, 'impeachment', '弹劾会审中');
        continue;
      }
      const pref = prefList.find((p) => p.governorOfficeId === oid || p.militaryOfficeId === oid);
      if (pref) {
        pushPf(pref.id, 'impeachment', '弹劾会审中');
        continue;
      }
      const cty = countyList.find(
        (c) =>
          c.magistrateOfficialId === off.id ||
          c.magistrateId === off.id ||
          c.marshalOfficialId === off.id ||
          c.marshalId === off.id
      );
      if (cty?.prefectureId) {
        pushPf(cty.prefectureId, 'impeachment', '弹劾会审中');
      } else if (cty?.daoId && cty.daoId in state.daos) {
        pushDao(cty.daoId as DaoId, 'impeachment', '弹劾会审中');
      }
    }

    // 5. 兵燹警讯：受围、近 2 季民变预警、近 2 季南蛮劫掠
    for (const sg of state.sieges ?? []) {
      if (sg.prefId) pushPf(sg.prefId, 'unrest', '正受围攻');
      else pushDao(sg.daoId, 'unrest', '边警受围');
    }
    if (state.rebellionAlert && state.turn - state.rebellionAlert.turn <= 2) {
      const rCty = state.rebellionAlert.countyId ? state.counties[state.rebellionAlert.countyId] : undefined;
      if (rCty?.prefectureId) pushPf(rCty.prefectureId, 'unrest', '民变警讯');
      else pushDao(state.rebellionAlert.daoId, 'unrest', '民变警讯');
    }
    if (state.nanmanRaidAlert && state.turn - state.nanmanRaidAlert.turn <= 2) {
      if (state.nanmanRaidAlert.prefId) pushPf(state.nanmanRaidAlert.prefId, 'unrest', '南蛮劫掠');
      else pushDao(state.nanmanRaidAlert.daoId, 'unrest', '南蛮劫掠');
    }

    // 6. 蠲免恤民生效中
    (Object.keys(state.daos) as DaoId[]).forEach((daoId) => {
      if (isDaoRemitted(state, daoId)) {
        pushDao(daoId, 'remission', '蠲免恤民中');
      }
    });

    return { daoKinds, daoLabels, pfKinds, pfLabels };
  }, [
    state,
    state.investigations,
    state.disasterInquiries,
    state.pendingProjects,
    state.impeachments,
    state.officials,
    state.prefectures,
    state.counties,
    state.sieges,
    state.rebellionAlert,
    state.nanmanRaidAlert,
    state.taxRemissions,
    state.daos,
    state.turn,
  ]);

  const prefectureMetrics = useMemo(() => {
    const map: Record<string, PrefectureMetrics> = {};
    const counties = Object.values(state.counties);
    const activeSieges = state.sieges ?? [];

    const daoMilCounts: Record<string, number> = {};
    const daoPfCounts: Record<string, number> = {};
    Object.values(state.prefectures).forEach((p) => {
      if (p.isJimi) return;
      daoPfCounts[p.daoId] = (daoPfCounts[p.daoId] ?? 0) + 1;
      if (p.isMilitaryZone) {
        daoMilCounts[p.daoId] = (daoMilCounts[p.daoId] ?? 0) + 1;
      }
    });

    const activeExtraTaxCount = state.activeAdditionalTaxes?.length ?? 0;

    Object.values(state.prefectures).forEach((pf) => {
      if (pf.isJimi) return;
      const dao = state.daos[pf.daoId as DaoId];
      const subCounties = counties.filter((c) => c.prefectureId === pf.id);
      const count = subCounties.length || 1;
      const taxTotal = subCounties.reduce((s, c) => s + c.taxBase, 0);
      const avgTaxBase = Math.round(taxTotal / count);
      const wealthTier = resolveWealthTier(avgTaxBase, pf.isMilitaryZone);
      const wealthLabel = WEALTH_TIER_META[wealthTier].label;
      const registeredPopTotal = subCounties.reduce(
        (s, c) => s + (c.registeredPop ?? Math.round(c.taxBase * 12)),
        0
      );
      const avgMorale = Math.round(subCounties.reduce((s, c) => s + c.morale, 0) / count);
      const avgSecurity = Math.round(subCounties.reduce((s, c) => s + c.security, 0) / count);
      const avgCommerce = Math.round(
        subCounties.reduce((s, c) => s + (c.commerce ?? 0), 0) / count
      );
      const totalArrears = subCounties.reduce((s, c) => s + (c.taxArrears ?? 0), 0);
      const hasTaxResistance = subCounties.some((c) => (c.taxResistance ?? 0) > 0);
      const refugees = subCounties.reduce((s, c) => s + c.refugees, 0);
      const avgRefugees = Math.round(refugees / count);
      const isTaxRemitted = isDaoRemitted(state, pf.daoId as DaoId);
      const isOccupied = Boolean(pf.occupiedBy);
      const hasExcessRefugees =
        !pf.isMilitaryZone && !isOccupied && (avgRefugees >= 200 || refugees >= 900);
      const hasHighTax =
        !pf.isMilitaryZone &&
        !isOccupied &&
        !isTaxRemitted &&
        (activeExtraTaxCount >= 1 || hasTaxResistance || totalArrears >= count * 1200);
      const knownDisaster =
        dao.disaster && (dao.disasterReported || dao.disasterVerified) ? dao.disaster : null;

      const milCount = daoMilCounts[pf.daoId] ?? 0;
      const pfCount = daoPfCounts[pf.daoId] ?? 1;
      const garrisonShare = displayStationedTroops(pf, dao, milCount, pfCount);
      const underSiege = activeSieges.some((sg) => sg.prefId === pf.id);
      const daoUnderSiege = activeSieges.some((sg) => sg.daoId === pf.daoId);

      const pfAct = regionalActivities.pfKinds[pf.id] ?? [];
      const mergedLabels = Array.from(
        new Set([
          ...(regionalActivities.pfLabels[pf.id] ?? []),
          ...(regionalActivities.daoLabels[pf.daoId as DaoId] ?? []),
        ])
      );

      map[pf.id] = {
        id: pf.id,
        name: pf.name,
        type: pf.type,
        daoId: pf.daoId as DaoId,
        isMilitaryZone: pf.isMilitaryZone,
        countyCount: subCounties.length,
        taxTotal,
        avgTaxBase,
        wealthTier,
        wealthLabel,
        registeredPopTotal,
        avgMorale,
        avgSecurity,
        avgCommerce,
        totalArrears,
        refugees,
        avgRefugees,
        hasExcessRefugees,
        hasHighTax,
        isTaxRemitted,
        knownDisaster,
        garrisonShare,
        armyMorale: dao.armyMorale,
        fortification: dao.fortification,
        underSiege,
        daoUnderSiege,
        statRow1Label: pf.isMilitaryZone ? '戍' : '赋',
        statRow1Val: pf.isMilitaryZone ? `${garrisonShare.toLocaleString()}人` : `${taxTotal}`,
        statRow2Label: pf.isMilitaryZone ? '城' : '民',
        statRow2Val: pf.isMilitaryZone ? getShortFortificationLabel(dao.fortification) : getShortMoraleLabel(avgMorale),
        alertLow: pf.isMilitaryZone ? dao.fortification < 55 || underSiege : avgMorale < 50,
        occupiedBy: pf.occupiedBy ?? null,
        isSeat: (dao.seatPfId ?? dao.originalSeatPfId) === pf.id,
        activities: pfAct.length > 0 ? pfAct : undefined,
        activityLabels: mergedLabels.length > 0 ? mergedLabels : undefined,
      };
    });
    return map;
  }, [
    state,
    state.counties,
    state.daos,
    state.prefectures,
    state.sieges,
    state.activeAdditionalTaxes,
    state.taxRemissions,
    state.turn,
    regionalActivities,
  ]);

  const compiled = useMemo(
    () => getCompiledMapGeometry(getStaticMapGeometry(), PREFECTURE_SPECS, MING_MOUNTAIN_CHAINS),
    []
  );

  const viewModeLabel = useMemo(
    () => MAP_VIEW_MODES.find((m) => m.id === viewMode)?.label ?? '总览舆图',
    [viewMode]
  );

  // 25 府/州/军中心坐标查表（供接壤战术方向箭头使用）
  const pfCenters = useMemo(() => {
    const rec: Record<string, { x: number; y: number }> = {};
    for (const s of PREFECTURE_SPECS) {
      rec[s.id] = { x: s.cx, y: s.cy };
    }
    return rec;
  }, []);

  // 战守视图：按当前选中的我方或敌方地块，严格依地理接壤关系计算动态进攻箭头
  const tacticalSelection = useMemo(() => {
    if (viewMode !== 'war') {
      return {
        selectedSide: 'none' as const,
        selectedLabel: '',
        arrows: [],
        blockedEnemyNeighbors: [],
        wallBlockedTargets: [],
        counterOrigins: [],
        canCounterAttackNow: false,
      };
    }
    const pfTroops: Record<string, number> = {};
    for (const [id, m] of Object.entries(prefectureMetrics)) {
      pfTroops[id] = m.garrisonShare;
    }
    return computeTacticalSelection({
      state,
      selectionKind: effectiveSelectionKind,
      activePfId,
      selectedDaoId,
      selectedZoneId,
      pfCenters,
      pfTroops,
    });
  }, [
    viewMode,
    state,
    effectiveSelectionKind,
    activePfId,
    selectedDaoId,
    selectedZoneId,
    pfCenters,
    prefectureMetrics,
  ]);

  const tacticalArrows = tacticalSelection.arrows;
  const wallBlockedSegments = useMemo<GreatWallSegmentId[]>(() => {
    const seen = new Set<GreatWallSegmentId>();
    const out: GreatWallSegmentId[] = [];
    for (const w of tacticalSelection.wallBlockedTargets) {
      if (!seen.has(w.segmentId)) {
        seen.add(w.segmentId);
        out.push(w.segmentId);
      }
    }
    return out;
  }, [tacticalSelection.wallBlockedTargets]);

  // 最新渲染上下文快照：缩放、拖拽、悬停、动画期间直接读 ref 绘 Canvas，零 React 重渲染
  const renderParamsRef = useRef<RenderStrategicMapParams>({
    state,
    compiled,
    camera: cameraRef.current,
    canvasW: canvasSizeRef.current.w,
    canvasH: canvasSizeRef.current.h,
    dpr: canvasSizeRef.current.dpr,
    overlayMode,
    viewMode,
    focus,
    prefectureSpecs: PREFECTURE_SPECS,
    daoOutlineMeta: DAO_OUTLINE_META,
    waterLabels: WATER_LABELS,
    mountainChains: MING_MOUNTAIN_CHAINS,
    prefectureMetrics,
    activePfId,
    hoveredPfId: hoveredPfRef.current,
    selectedDaoId,
    selectedZoneId,
    showDaoCartouches,
    legendOpen,
    mapLegends: MAP_LEGENDS,
    viewModeLabel,
    tacticalArrows,
    wallBlockedSegments,
    daoActivities: regionalActivities.daoKinds,
    animTime: tacticalAnimTimeRef.current,
  });

  renderParamsRef.current = {
    state,
    compiled,
    camera: cameraRef.current,
    canvasW: canvasSizeRef.current.w,
    canvasH: canvasSizeRef.current.h,
    dpr: canvasSizeRef.current.dpr,
    overlayMode,
    viewMode,
    focus,
    prefectureSpecs: PREFECTURE_SPECS,
    daoOutlineMeta: DAO_OUTLINE_META,
    waterLabels: WATER_LABELS,
    mountainChains: MING_MOUNTAIN_CHAINS,
    prefectureMetrics,
    activePfId,
    hoveredPfId: hoveredPfRef.current,
    selectedDaoId,
    selectedZoneId,
    showDaoCartouches,
    legendOpen,
    mapLegends: MAP_LEGENDS,
    viewModeLabel,
    tacticalArrows,
    wallBlockedSegments,
    daoActivities: regionalActivities.daoKinds,
    animTime: tacticalAnimTimeRef.current,
  };

  const greatWallPolylines = useMemo<GreatWallPolylines>(
    () => ({
      east: EDGES.sn_e,
      middle: EDGES.sn_m,
      west: [...EDGES.hn_w, ...EDGES.hn_e.slice(1)],
      gate: EDGES.sn_w,
    }),
    []
  );

  // 供 3D 沙盘使用的稳定渲染参数快照（避免悬停期间无谓重绘与 2048×1290 贴图反复上传）
  const map3DRenderParams = useMemo<RenderStrategicMapParams>(
    () => ({
      state,
      compiled,
      camera: { cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 },
      canvasW: MAP_WORLD_W,
      canvasH: MAP_WORLD_H,
      dpr: 1,
      overlayMode: true,
      viewMode,
      focus,
      prefectureSpecs: PREFECTURE_SPECS,
      daoOutlineMeta: DAO_OUTLINE_META,
      waterLabels: WATER_LABELS,
      mountainChains: MING_MOUNTAIN_CHAINS,
      prefectureMetrics,
      activePfId,
      hoveredPfId: null,
      selectedDaoId,
      selectedZoneId,
      showDaoCartouches,
      legendOpen: false,
      mapLegends: MAP_LEGENDS,
      viewModeLabel,
      tacticalArrows,
      wallBlockedSegments,
      daoActivities: regionalActivities.daoKinds,
      animTime: 0,
      skipStaticCache: true,
    }),
    [
      state,
      compiled,
      overlayMode,
      viewMode,
      focus,
      prefectureMetrics,
      activePfId,
      selectedDaoId,
      selectedZoneId,
      showDaoCartouches,
      viewModeLabel,
      tacticalArrows,
      wallBlockedSegments,
      regionalActivities.daoKinds,
    ]
  );

  const syncZoomedFlag = useCallback((zoom: number) => {
    const next = zoom > 1.04;
    setIsZoomed((prev) => (prev === next ? prev : next));
  }, []);

  const paintNow = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvasSizeRef.current;
    renderParamsRef.current.camera = cameraRef.current;
    renderParamsRef.current.canvasW = size.w;
    renderParamsRef.current.canvasH = size.h;
    renderParamsRef.current.dpr = size.dpr;
    renderParamsRef.current.hoveredPfId = hoveredPfRef.current;
    renderParamsRef.current.animTime = tacticalAnimTimeRef.current;
    renderStrategicMapCanvas(ctx, renderParamsRef.current);
  }, []);

  const schedulePaint = useCallback(() => {
    if (paintRafRef.current !== null) return;
    paintRafRef.current = requestAnimationFrame(() => {
      paintRafRef.current = null;
      paintNow();
    });
  }, [paintNow]);

  const animateCameraTo = useCallback(
    (target: MapCamera, duration = 260) => {
      if (animRafRef.current !== null) {
        cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
      const from = { ...cameraRef.current };
      const size = canvasSizeRef.current;
      const to = clampCamera(target, size.w, size.h);
      if (
        Math.abs(from.cx - to.cx) < 0.05 &&
        Math.abs(from.cy - to.cy) < 0.05 &&
        Math.abs(from.zoom - to.zoom) < 0.005
      ) {
        cameraRef.current = to;
        syncZoomedFlag(to.zoom);
        paintNow();
        return;
      }
      const started = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - started) / duration);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        cameraRef.current = {
          cx: from.cx + (to.cx - from.cx) * e,
          cy: from.cy + (to.cy - from.cy) * e,
          zoom: from.zoom + (to.zoom - from.zoom) * e,
        };
        paintNow();
        if (t < 1) {
          animRafRef.current = requestAnimationFrame(tick);
        } else {
          cameraRef.current = to;
          animRafRef.current = null;
          syncZoomedFlag(to.zoom);
          paintNow();
        }
      };
      animRafRef.current = requestAnimationFrame(tick);
    },
    [paintNow, syncZoomedFlag]
  );

  // 外部切换视图模式时回退全域
  useEffect(() => {
    if (controlledViewMode && controlledViewMode !== prevControlledViewModeRef.current) {
      prevControlledViewModeRef.current = controlledViewMode;
      setFocus({ kind: 'all' });
    }
  }, [controlledViewMode]);

  // focus 变更时平滑缩放至目标镜头
  useEffect(() => {
    const size = canvasSizeRef.current;
    const target = focusToCamera(focus, size.w, size.h, PREFECTURE_SPECS, DAO_OUTLINE_META);
    animateCameraTo(target);
  }, [focus, animateCameraTo]);

  // 状态、选中态、图层开关变化时立即重绘
  useEffect(() => {
    paintNow();
  }, [
    state,
    overlayMode,
    viewMode,
    focus,
    prefectureMetrics,
    activePfId,
    selectedDaoId,
    selectedZoneId,
    showDaoCartouches,
    legendOpen,
    tacticalArrows,
    wallBlockedSegments,
    paintNow,
  ]);

  // 动态流光箭头时钟：仅在 2D 模式且存在在途行军/接壤战术箭头/长城阻断段时运行限频 rAF（~30fps，复用离屏静态底图缓存）
  useEffect(() => {
    const hasActiveCampaigns = viewMode !== 'census' && state.campaigns.length > 0;
    const shouldAnimate =
      !show3D &&
      (hasActiveCampaigns || (viewMode === 'war' && (tacticalArrows.length > 0 || wallBlockedSegments.length > 0)));
    if (!shouldAnimate) {
      if (tacticalAnimRafRef.current !== null) {
        cancelAnimationFrame(tacticalAnimRafRef.current);
        tacticalAnimRafRef.current = null;
      }
      tacticalAnimTimeRef.current = 0;
      return;
    }

    const startTs = performance.now();
    let lastPaintTs = 0;
    let nextIntervalMs = 33;
    const tick = (now: number) => {
      // 页面隐藏、正在镜头缩放动画、或未达自适应帧间隔时跳过，防止慢设备/软件合成器帧堆积卡死
      if (
        !document.hidden &&
        animRafRef.current === null &&
        paintRafRef.current === null &&
        now - lastPaintTs >= nextIntervalMs
      ) {
        const frameStart = performance.now();
        tacticalAnimTimeRef.current = (now - startTs) / 1000;
        paintNow();
        const frameCost = performance.now() - frameStart;
        lastPaintTs = now;
        nextIntervalMs = frameCost > 12 ? Math.min(200, Math.max(33, frameCost * 2.5)) : 33;
      }
      tacticalAnimRafRef.current = requestAnimationFrame(tick);
    };
    tacticalAnimRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (tacticalAnimRafRef.current !== null) {
        cancelAnimationFrame(tacticalAnimRafRef.current);
        tacticalAnimRafRef.current = null;
      }
    };
  }, [show3D, viewMode, state.campaigns.length, tacticalArrows.length, wallBlockedSegments.length, paintNow]);

  // 监听容器尺寸变化，自动同步高 DPI 画布分辨率并重绘
  useEffect(() => {
    const container = canvasContainerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasSizeRef.current = { w, h, dpr };
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      cameraRef.current = clampCamera(cameraRef.current, w, h);
      paintNow();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => {
      ro.disconnect();
      if (animRafRef.current !== null) cancelAnimationFrame(animRafRef.current);
      if (paintRafRef.current !== null) cancelAnimationFrame(paintRafRef.current);
      if (tacticalAnimRafRef.current !== null) cancelAnimationFrame(tacticalAnimRafRef.current);
    };
  }, [show3D, paintNow]);

  const handleClickPrefecture = useCallback(
    (pfId: string, daoId: DaoId) => {
      if (!overlayMode) {
        setLocalSelectedPfId(pfId);
        setInternalSelectionKind('prefecture');
        onSelectDao(daoId);
      }
      onSelectPrefecture?.(pfId, daoId);
      // 版籍视图：点选府州即下钻到该府，展开完整县界；战守视图保留当前视野以便纵观接壤进攻箭头。
      if (viewMode === 'census') setFocus({ kind: 'prefecture', pfId, daoId });
    },
    [overlayMode, onSelectDao, onSelectPrefecture, viewMode]
  );

  const handleSelectDaoPin = useCallback(
    (daoId: DaoId) => {
      if (!overlayMode) {
        setLocalSelectedPfId(null);
        setInternalSelectionKind('dao');
      }
      onSelectDao(daoId);
      if (viewMode === 'census') setFocus({ kind: 'dao', daoId });
    },
    [overlayMode, onSelectDao, viewMode]
  );

  const handleSelectZonePin = useCallback(
    (z: FrontierZone) => {
      if (!overlayMode) {
        setLocalSelectedPfId(null);
        setInternalSelectionKind('zone');
      }
      onSelectZone(z);
      // 异族据点只选中、不缩放——域外据点无详情可下钻，放大反遮挡接壤进攻箭头
    },
    [overlayMode, onSelectZone]
  );

  const handleSelectTacticalNode = useCallback(
    (node: TacticalNodeRef) => {
      if (node.kind === 'prefecture') {
        const pf = state.prefectures[node.id];
        if (pf) handleClickPrefecture(pf.id, pf.daoId as DaoId);
      } else {
        const z = state.frontierZones[node.id] ?? (node.id === 'bd_wall_pass' ? GREAT_WALL_PASS_ZONE_TEMPLATE : undefined);
        if (z) handleSelectZonePin(z);
      }
    },
    [state.prefectures, state.frontierZones, handleClickPrefecture, handleSelectZonePin]
  );

  const handleViewMode = (mode: MapViewMode) => {
    if (viewMode !== mode) playSound('wood');
    // 若当前选中的是未接壤的域外敌境，切入战守舆图时自动取消选中，避免迷雾区域信息泄露
    if (
      mode === 'war' &&
      selectedZoneId &&
      selectedZoneId !== 'bd_wall_pass' &&
      !isZoneBorderingEmpire(state, selectedZoneId)
    ) {
      onClearSelection?.();
      if (!overlayMode) setInternalSelectionKind('dao');
    }
    if (onViewModeChange) onViewModeChange(mode);
    else setInternalViewMode(mode);
    setFocus({ kind: 'all' });
    animateCameraTo({ cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 });
  };

  useEffect(() => {
    if (
      viewMode === 'war' &&
      selectionKind === 'zone' &&
      selectedZoneId &&
      selectedZoneId !== 'bd_wall_pass' &&
      !isZoneBorderingEmpire(state, selectedZoneId)
    ) {
      onClearSelection?.();
    }
  }, [viewMode, selectionKind, selectedZoneId, state, onClearSelection]);

  const handleResetView = () => {
    playSound('wood');
    setFocus({ kind: 'all' });
    setLocalSelectedPfId(null);
    animateCameraTo({ cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 });
  };

  // 全屏模式原生滚轮缩放（以鼠标指针所在世界坐标为锚点平滑缩放，零页面滚动穿透）
  useEffect(() => {
    if (!overlayMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (animRafRef.current !== null) {
        cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { w, h } = canvasSizeRef.current;
      const cam = cameraRef.current;
      const tBefore = computeCameraTransform(cam, w, h);
      const [wx, wy] = screenToWorld(mx, my, tBefore);

      // 归一化不同设备的 deltaMode（像素 / 行 / 页）
      const deltaPx =
        e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * 120 : e.deltaY;
      const factor = Math.exp(-deltaPx * 0.0018);
      const nextZoom = Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, cam.zoom * factor));
      const nextEffScale = tBefore.baseScale * nextZoom;
      const nextCx = wx - (mx - w / 2) / nextEffScale;
      const nextCy = wy - (my - h / 2) / nextEffScale;

      cameraRef.current = clampCamera({ cx: nextCx, cy: nextCy, zoom: nextZoom }, w, h);
      syncZoomedFlag(cameraRef.current.zoom);
      schedulePaint();
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [show3D, overlayMode, schedulePaint, syncZoomedFlag]);

  // 鼠标左键按住拖拽平移 + 像素级点击/悬停命中（短位移判为点击、超阈值判为拖拽）
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      moved: false,
    };
    canvas.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const drag = dragRef.current;

    if (drag && drag.active && drag.pointerId === e.pointerId) {
      const canPan = overlayMode || cameraRef.current.zoom > 1.02;
      const totalDist = Math.hypot(x - drag.startX, y - drag.startY);
      if (canPan && (drag.moved || totalDist >= 5)) {
        if (!drag.moved) {
          drag.moved = true;
          if (animRafRef.current !== null) {
            cancelAnimationFrame(animRafRef.current);
            animRafRef.current = null;
          }
        }
        const dx = x - drag.lastX;
        const dy = y - drag.lastY;
        drag.lastX = x;
        drag.lastY = y;
        const { w, h } = canvasSizeRef.current;
        const t = computeCameraTransform(cameraRef.current, w, h);
        cameraRef.current = clampCamera(
          {
            cx: cameraRef.current.cx - dx / t.effScale,
            cy: cameraRef.current.cy - dy / t.effScale,
            zoom: cameraRef.current.zoom,
          },
          w,
          h
        );
        canvas.style.cursor = 'grabbing';
        schedulePaint();
      }
      return;
    }

    // 非拖拽态：限频轻量命中更新光标与 Canvas 悬停高亮（约 30Hz 节流，防止高回报率鼠标堵塞主线程）
    const nowTs = performance.now();
    if (nowTs - lastHoverHitTsRef.current < 32) return;
    lastHoverHitTsRef.current = nowTs;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderParamsRef.current.camera = cameraRef.current;
    const hit = hitTestStrategicMap(ctx, renderParamsRef.current, x, y);
    const nextHoverPf = hit?.kind === 'prefecture' ? hit.pfId : null;
    if (hoveredPfRef.current !== nextHoverPf) {
      hoveredPfRef.current = nextHoverPf;
      schedulePaint();
      if (!overlayMode) {
        setHoveredPfId(nextHoverPf);
      }
    }
    if (hit) {
      canvas.style.cursor = 'pointer';
    } else if (overlayMode || cameraRef.current.zoom > 1.02) {
      canvas.style.cursor = 'grab';
    } else {
      canvas.style.cursor = 'default';
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const drag = dragRef.current;
    if (!canvas || !drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (drag.moved) {
      canvas.style.cursor = overlayMode || cameraRef.current.zoom > 1.02 ? 'grab' : 'default';
      return;
    }

    // 短位移点击：执行像素级命中分发
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderParamsRef.current.camera = cameraRef.current;
    const hit = hitTestStrategicMap(ctx, renderParamsRef.current, x, y);
    dispatchMapHit(hit);
  };

  const dispatchMapHit = useCallback(
    (hit: MapHitResult) => {
      if (!hit) {
        if (overlayMode && selectionKind) onClearSelection?.();
        return;
      }
      if (hit.kind === 'legend_toggle') {
        setLegendOpen((v) => !v);
        return;
      }
      if (hit.kind === 'zone') {
        handleSelectZonePin(hit.zone);
        return;
      }
      if (hit.kind === 'dao') {
        handleSelectDaoPin(hit.daoId);
        return;
      }
      if (hit.kind === 'prefecture') {
        handleClickPrefecture(hit.pfId, hit.daoId);
      }
    },
    [overlayMode, selectionKind, onClearSelection, handleSelectZonePin, handleSelectDaoPin, handleClickPrefecture]
  );

  const handle3DHoverPrefecture = useCallback(
    (pfId: string | null) => {
      if (hoveredPfRef.current === pfId) return;
      hoveredPfRef.current = pfId;
      if (!overlayMode) {
        setHoveredPfId(pfId);
      }
    },
    [overlayMode]
  );

  const handlePointerLeave = () => {
    if (dragRef.current?.active) return;
    if (hoveredPfRef.current !== null) {
      hoveredPfRef.current = null;
      schedulePaint();
      if (!overlayMode) setHoveredPfId(null);
    }
  };

  const [deployCounterpartDaoId, setDeployCounterpartDaoId] = useState<string>('');
  const [deployTroopsInput, setDeployTroopsInput] = useState<number>(4000);
  const [deploySeasonsInput, setDeploySeasonsInput] = useState<number>(4);
  const [recruitSource, setRecruitSource] = useState<'stream' | 'cross_stream' | 'civilian'>('civilian');
  const [recruitCountInput, setRecruitCountInput] = useState<number>(2000);
  const [reliefFromDaoId, setReliefFromDaoId] = useState<string>('');

  const inspectedPf = inspectedPfId ? state.prefectures[inspectedPfId] : null;
  const inspectedMetrics = inspectedPfId ? prefectureMetrics[inspectedPfId] : null;
  const inspectedGov =
    inspectedPf?.governorOfficeId && state.localOffices[inspectedPf.governorOfficeId]?.holderId
      ? state.officials[state.localOffices[inspectedPf.governorOfficeId].holderId!]
      : null;
  const inspectedMil =
    inspectedPf && state.localOffices[inspectedPf.militaryOfficeId]?.holderId
      ? state.officials[state.localOffices[inspectedPf.militaryOfficeId].holderId!]
      : null;

  const countyOfficerName = (countyId: string, seat: 'magistrate' | 'marshal'): string | null => {
    const oid = seat === 'marshal' ? `county:${countyId}:marshal` : `county:${countyId}`;
    const holderId = state.localOffices[oid]?.holderId;
    return holderId ? state.officials[holderId]?.name ?? null : null;
  };

  const inspectedPfCounties = useMemo(() => {
    const targetPfId = inspectedPf?.id ?? (focus.kind === 'prefecture' ? focus.pfId : null);
    if (!targetPfId) return [];
    return Object.values(state.counties)
      .filter((c) => c.prefectureId === targetPfId)
      .map((c) => {
        const isFort = c.type === '寨' || c.type === '堡';
        const wealthTier = resolveWealthTier(c.taxBase, isFort);
        return {
          id: c.id,
          name: c.name,
          tax: c.taxBase,
          pop: c.registeredPop ?? Math.round(c.taxBase * 12),
          morale: c.morale,
          refugees: c.refugees,
          commerce: Math.round(c.commerce ?? 0),
          wealthLabel: WEALTH_TIER_META[wealthTier].label,
          type: c.type,
        };
      });
  }, [inspectedPf?.id, focus, state.counties]);

  const drilledCounties = useMemo(() => {
    if (focus.kind !== 'prefecture') return [];
    return Object.values(state.counties)
      .filter((c) => c.prefectureId === focus.pfId)
      .map((c) => ({ id: c.id, name: c.name, tax: c.taxBase, type: c.type }));
  }, [focus, state.counties]);

  const drilledZone = focus.kind === 'zone' ? state.frontierZones[focus.zoneId] : null;
  const selectedZoneObj = selectedZoneId
    ? (state.frontierZones[selectedZoneId] ?? (selectedZoneId === 'bd_wall_pass' ? GREAT_WALL_PASS_ZONE_TEMPLATE : null))
    : null;
  const selectedDaoObj = selectedDaoId ? state.daos[selectedDaoId] : null;
  const selectedDaoPrefectures = useMemo(() => {
    if (!selectedDaoId) return [];
    return Object.values(state.prefectures)
      .filter((p) => !p.isJimi && p.daoId === selectedDaoId)
      .map((p) => ({ pf: p, metrics: prefectureMetrics[p.id] }))
      .filter((entry) => Boolean(entry.metrics));
  }, [selectedDaoId, state.prefectures, prefectureMetrics]);

  const selectedDaoCivilSummary = useMemo(() => {
    if (!selectedDaoId) return null;
    const pfs = selectedDaoPrefectures;
    if (pfs.length === 0) return null;
    const totalTax = pfs.reduce((s, e) => s + e.metrics.taxTotal, 0);
    const totalPop = pfs.reduce((s, e) => s + e.metrics.registeredPopTotal, 0);
    const totalRefugees = pfs.reduce((s, e) => s + e.metrics.refugees, 0);
    const avgMorale = Math.round(pfs.reduce((s, e) => s + e.metrics.avgMorale, 0) / pfs.length);
    const avgCommerce = Math.round(pfs.reduce((s, e) => s + e.metrics.avgCommerce, 0) / pfs.length);
    return { totalTax, totalPop, totalRefugees, avgMorale, avgCommerce };
  }, [selectedDaoId, selectedDaoPrefectures]);

  const zoneStatusLabel: Record<string, string> = {
    hostile: '敌对', raided: '侵扰', jimi: '羁縻', annexed: '新附', pacified: '平定',
  };

  const wallStatusText: Record<string, string> = {
    unbuilt: '未筑', building: '在建', built: '完固', damaged: '残破',
  };

  /** 渲染北境长城四段紧凑台账（战守视图中选中朔方道或玄朔关时呈现） */
  const renderGreatWallCompact = () => {
    const wall = getGreatWallState(state);
    const ongoing = GREAT_WALL_SEGMENT_ORDER.find((id) => wall.segments[id].status === 'building');
    const gateReady = GREAT_WALL_SEGMENT_ORDER.filter((id) => id !== 'gate').every((id) => {
      const st = wall.segments[id].status;
      return st === 'built' || st === 'damaged';
    });

    return (
      <section className="px-3.5 py-2.5 space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <strong className="font-serif text-xs text-[var(--color-ink)]">北境长城工程</strong>
          <span className="text-[11px] text-[var(--color-ink-muted)]">{greatWallStatusLabel(state)}</span>
        </div>
        <div className="space-y-1.5">
          {GREAT_WALL_SEGMENT_ORDER.map((id) => {
            const spec = GREAT_WALL_SEGMENTS[id];
            const seg = wall.segments[id];
            const isRepair = seg.status === 'damaged';
            const cost = isRepair ? spec.repairCost : spec.cost;
            const seasons = isRepair ? spec.repairSeasons : spec.seasons;
            const orderIdx = GREAT_WALL_SEGMENT_ORDER.indexOf(id);
            const unmetPrior = GREAT_WALL_SEGMENT_ORDER.slice(0, orderIdx).find((pid) => {
              const st = wall.segments[pid].status;
              return st !== 'built' && st !== 'damaged';
            });
            const gateLocked = id === 'gate' && seg.status === 'unbuilt' && !gateReady;
            const busy = Boolean(ongoing && ongoing !== id);
            const orderLocked = seg.status === 'unbuilt' && Boolean(unmetPrior);
            const canOrder =
              !readOnly &&
              Boolean(onOrderGreatWallSegment) &&
              (seg.status === 'unbuilt' || seg.status === 'damaged') &&
              !gateLocked &&
              !busy &&
              !orderLocked;

            return (
              <div
                key={id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] text-[11px]"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-serif font-semibold text-[var(--color-ink)]">{spec.short}</span>
                    <span className="text-[10px] text-[var(--color-ink-muted)] truncate">{spec.name}</span>
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-[var(--color-ink-soft)] mt-0.5">
                    {seg.status === 'building'
                      ? `在建 · 尚余 ${Math.max(0, (seg.dueTurn ?? state.turn) - state.turn)} 季`
                      : seg.status === 'built'
                      ? '墙垣完固'
                      : `${isRepair ? '复修' : '兴筑'} ${formatSilver(cost)} · ${seasons}季`}
                  </div>
                </div>
                {canOrder ? (
                  <button
                    type="button"
                    onClick={() => onOrderGreatWallSegment?.(id)}
                    className="px-2 py-1 text-[11px] font-serif font-semibold bg-[var(--color-cinnabar-dark)] hover:bg-[var(--color-cinnabar)] text-white rounded-none shrink-0 transition-colors"
                  >
                    {isRepair ? '复修' : '兴筑'}
                  </button>
                ) : (
                  <span
                    className={`text-[10px] font-medium shrink-0 ${
                      seg.status === 'built'
                        ? 'text-[#2B5B4E]'
                        : seg.status === 'building'
                        ? 'text-[var(--color-ochre)]'
                        : seg.status === 'damaged'
                        ? 'text-[var(--color-cinnabar)]'
                        : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {wallStatusText[seg.status]}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  /** 战守视图：接壤攻防态势卡（展示当前选中我方/敌方地块的严格接壤可攻目标、敌军进犯方向与直达议兵按钮） */
  const renderTacticalAdjacencySection = () => {
    if (viewMode !== 'war' || tacticalSelection.selectedSide === 'none') return null;

    const isFriendly = tacticalSelection.selectedSide === 'friendly';
    const {
      arrows,
      reverseArrows,
      blockedEnemyNeighbors,
      wallBlockedTargets,
      counterOrigins,
      canCounterAttackNow,
      counterActionKind,
      counterSourceDaoId,
      counterBlockedReason,
    } = tacticalSelection;

    return (
      <section className="px-3.5 py-2.5 bg-[rgba(158,42,43,0.05)] space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <strong className="font-serif text-[var(--color-ink)] inline-flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-[var(--color-cinnabar)] shrink-0" />
            <span>{isFriendly ? '我方接壤攻守态势 · 敌军来犯方向' : '敌方接壤攻守态势 · 我军进讨方向'}</span>
          </strong>
          <span className="px-1.5 py-0.5 text-[10px] font-medium bg-[var(--color-paper)] border border-[rgba(31,28,24,0.18)] text-[var(--color-ink-soft)]">
            限接壤
          </span>
        </div>

        {isFriendly ? (
          <>
            {arrows.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[10px] text-[var(--color-ink-muted)]">敌军可自以下接壤方向来犯（点击敌境可转往进讨）：</div>
                <div className="grid grid-cols-1 gap-1">
                  {arrows.map((arrow) => (
                    <button
                      key={arrow.id}
                      type="button"
                      onClick={() => handleSelectTacticalNode(arrow.from)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[var(--color-paper-bright)] hover:bg-[rgba(246,232,226,0.95)] border border-[rgba(200,71,30,0.3)] text-left transition-colors"
                    >
                      <span className="flex items-center gap-1 text-[11px] font-serif font-semibold text-[var(--color-ink)] truncate">
                        <span className="text-[#B8431B] truncate">{arrow.fromName}</span>
                        <ArrowRight className="w-3 h-3 shrink-0 text-[#B8431B]" />
                        <span className="truncate">{arrow.toName}</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[var(--color-ink-soft)] shrink-0">
                        {arrow.targetTroops ? `我军 ${arrow.targetTroops.toLocaleString()}` : arrow.tag}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                {wallBlockedTargets.length > 0
                  ? '正面已为长城所阻，接壤敌境暂不得南犯；可自下方调兵移屯或驰援边关。'
                  : '周边接壤暂无敌境可来犯；可自下方调兵移屯或驰援边关。'}
              </p>
            )}

            {wallBlockedTargets.length > 0 && (
              <div className="space-y-1 pt-1.5 border-t border-dashed border-[rgba(43,91,78,0.28)]">
                <div className="text-[10px] font-medium text-[#2B5B4E] inline-flex items-center gap-1">
                  <Shield className="w-3 h-3 shrink-0" />
                  <span>长城边墙阻隔（敌我双向皆不可越界：敌军不得南犯，我军亦不得出塞）：</span>
                </div>
                {wallBlockedTargets.map((w) => (
                  <button
                    key={`wall-f-${w.segmentId}-${w.node.id}`}
                    type="button"
                    onClick={() => handleSelectTacticalNode(w.node)}
                    className="w-full text-left px-2 py-1 bg-[rgba(43,91,78,0.08)] hover:bg-[rgba(43,91,78,0.14)] border border-[rgba(43,91,78,0.3)] text-[10px] text-[#224B40] transition-colors"
                  >
                    <strong className="font-serif">【{w.segmentName}】</strong>已筑成：<strong className="font-serif">{w.name}</strong> 方向敌我双向阻隔，不得越界
                  </button>
                ))}
              </div>
            )}

            {blockedEnemyNeighbors.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-dashed border-[rgba(31,28,24,0.14)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">邻境尚未通路（须先克前置据点）：</div>
                {blockedEnemyNeighbors.map((b) => (
                  <button
                    key={`${b.node.kind}:${b.node.id}`}
                    type="button"
                    onClick={() => handleSelectTacticalNode(b.node)}
                    className="w-full text-left px-2 py-1 bg-[var(--color-paper)] hover:bg-[rgba(235,228,214,0.9)] border border-[rgba(31,28,24,0.12)] text-[10px] text-[var(--color-ink-soft)] transition-colors"
                  >
                    <strong className="font-serif text-[var(--color-ink)]">{b.name}</strong>：{b.reason}
                  </button>
                ))}
              </div>
            )}

            {reverseArrows.length > 0 && (
              <div className="pt-1 border-t border-dashed border-[rgba(31,28,24,0.14)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">反向参考 · 我亦可自此处出塞进讨（点击转往该敌境）：</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {reverseArrows.map((arrow) => (
                    <button
                      key={arrow.id}
                      type="button"
                      onClick={() => handleSelectTacticalNode(arrow.to)}
                      className="px-2 py-0.5 text-[10px] font-serif bg-[var(--color-paper)] hover:bg-[rgba(235,228,214,0.9)] border border-[rgba(31,28,24,0.12)] text-[var(--color-ink-soft)] transition-colors"
                    >
                      {arrow.fromName} → {arrow.toName}（{arrow.tag}）
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {arrows.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[10px] text-[var(--color-ink-muted)]">
                  我朝可自以下接壤防线进讨（点击敌境可再查看其来犯方向）：
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {arrows.map((arrow) => (
                    <button
                      key={arrow.id}
                      type="button"
                      onClick={() => handleSelectTacticalNode(arrow.from)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[var(--color-paper-bright)] hover:bg-[rgba(246,232,226,0.95)] border border-[rgba(158,42,43,0.28)] text-left transition-colors"
                    >
                      <span className="flex items-center gap-1 text-[11px] font-serif font-semibold text-[var(--color-ink)] truncate">
                        <span className="truncate">{arrow.fromName}</span>
                        <ArrowRight className="w-3 h-3 shrink-0 text-[var(--color-cinnabar)]" />
                        <span className="truncate text-[var(--color-cinnabar)]">{arrow.toName}</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[var(--color-ink-soft)] shrink-0">
                        {arrow.targetTroops ? `守敌约${enemyTroopsEstimate(arrow.targetTroops)}` : arrow.tag}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : wallBlockedTargets.length > 0 ? (
              <p className="text-[11px] text-[#224B40] leading-relaxed">
                此敌境正面的北疆防线已筑成边墙长城，敌我双向皆不得越界：敌军无法南犯，我军亦不可出塞进讨。
              </p>
            ) : (
              <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                此敌境未与我军领地直接接壤，敌我双方均不可越境直接进攻。
              </p>
            )}

            {wallBlockedTargets.length > 0 && (
              <div className="space-y-1 pt-1.5 border-t border-dashed border-[rgba(43,91,78,0.28)]">
                <div className="text-[10px] font-medium text-[#2B5B4E] inline-flex items-center gap-1">
                  <Shield className="w-3 h-3 shrink-0" />
                  <span>长城双向阻隔防线（敌我皆不可越界进攻）：</span>
                </div>
                {wallBlockedTargets.map((w) => (
                  <button
                    key={`wall-e-${w.segmentId}-${w.node.id}`}
                    type="button"
                    onClick={() => handleSelectTacticalNode(w.node)}
                    className="w-full text-left px-2 py-1 bg-[rgba(43,91,78,0.08)] hover:bg-[rgba(43,91,78,0.14)] border border-[rgba(43,91,78,0.3)] text-[10px] text-[#224B40] transition-colors"
                  >
                    已为长城<strong className="font-serif">【{w.segmentName}】</strong>双向阻断，敌我皆不可越界进攻{' '}
                    <strong className="font-serif">{w.name}</strong>
                  </button>
                ))}
              </div>
            )}

            {/* 选中敌方地块时：若我军已与之接壤打通，可直接由此发起议兵进讨 / 兴兵收复 */}
            {canCounterAttackNow && counterSourceDaoId ? (
              <div className="pt-1.5 border-t border-dashed border-[rgba(31,28,24,0.14)] space-y-1.5">
                {counterOrigins.length > 0 && (
                  <div className="text-[10px] text-[var(--color-ink-soft)]">
                    我军接壤出发地：{counterOrigins.map((o) => o.name).join('、')}
                  </div>
                )}
                {!readOnly && !overlayMode && counterActionKind === 'campaign' && selectedZoneObj && onOpenWarCouncil && (
                  <button
                    type="button"
                    onClick={() => {
                      // 地图入口不再预设占地性质，统一入议事择作战方式（野战不占地，强攻/长围可占地）
                      onOpenWarCouncil(selectedZoneObj.id, counterSourceDaoId, 'dao', 'conquest');
                    }}
                    className="w-full py-1.5 text-xs font-serif font-semibold bg-[var(--color-cinnabar-dark)] hover:bg-[var(--color-cinnabar)] text-white rounded-none transition-colors"
                  >
                    自接壤防线议兵进讨{selectedZoneObj.name}
                  </button>
                )}
                {!readOnly && counterActionKind === 'recover' && inspectedPf && onOpenRecoverCouncil && (
                  <button
                    type="button"
                    onClick={() => onOpenRecoverCouncil(inspectedPf.id, counterSourceDaoId)}
                    className="w-full py-1.5 text-xs font-serif font-semibold bg-[var(--color-cinnabar-dark)] hover:bg-[var(--color-cinnabar)] text-white rounded-none transition-colors"
                  >
                    自接壤州府兴兵收复{inspectedPf.name}
                  </button>
                )}
              </div>
            ) : counterBlockedReason ? (
              <p className="pt-1 border-t border-dashed border-[rgba(31,28,24,0.14)] text-[10px] text-[var(--color-ink-muted)] leading-relaxed">
                {counterBlockedReason}
              </p>
            ) : null}

            {reverseArrows.length > 0 && (
              <div className="pt-1 border-t border-dashed border-[rgba(31,28,24,0.14)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">反向参考 · 该敌境亦可犯我以下接壤地（点击可转往布防）：</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {reverseArrows.map((arrow) => (
                    <button
                      key={arrow.id}
                      type="button"
                      onClick={() => handleSelectTacticalNode(arrow.to)}
                      className="px-2 py-0.5 text-[10px] font-serif bg-[var(--color-paper)] hover:bg-[rgba(246,232,226,0.9)] border border-[rgba(200,71,30,0.22)] text-[#B8431B] transition-colors"
                    >
                      {arrow.fromName} → {arrow.toName}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  /** 战守视图实时兵备调度区（直连既有围城驰援 / 镇军移屯 / 募兵 / 禁军 / 长城接口） */
  const renderWarCommandSection = (targetDaoId: DaoId, targetPfId?: string | null) => {
    const dao = state.daos[targetDaoId];
    if (!dao) return null;

    const tuntianSources = Object.values(state.daos).filter((d) => d.armyType === '镇军');
    const tuntianTargets = Object.values(state.daos).filter((d) => d.isFrontier);
    const activeSieges = (state.sieges ?? []).filter(
      (sg) => (targetPfId ? sg.prefId === targetPfId : false) || sg.daoId === targetDaoId
    );
    const primarySiege = activeSieges[0];
    const reliefSources = primarySiege
      ? tuntianSources.filter((d) => d.id !== primarySiege.daoId && d.troops >= 15000)
      : [];
    const chosenReliefFrom = reliefSources.find((d) => d.id === reliefFromDaoId) ?? reliefSources[0];

    // 移屯方向自动适配：选边道→调内地镇军赴此；选镇军道→调本道赴边道
    const isFrontierTarget = dao.isFrontier;
    const isZhenjunSource = dao.armyType === '镇军';
    const deployFrom = isZhenjunSource
      ? dao
      : tuntianSources.find((d) => d.id === deployCounterpartDaoId) ?? tuntianSources[0];
    const deployTo = isFrontierTarget
      ? dao
      : tuntianTargets.find((d) => d.id === deployCounterpartDaoId) ?? tuntianTargets[0];
    const deployTroops = Math.max(0, Math.round((Number(deployTroopsInput) || 0) / 100) * 100);
    const deployRemaining = deployFrom ? Math.max(0, deployFrom.troops - deployTroops) : 0;
    const deployVeto = deployFrom ? tuntianDeployVetoAssessment(state, deployFrom, deployRemaining) : undefined;
    const deployLocked =
      deployFrom && deployTo
        ? (state.tuntianDeployVetoLockedKeys ?? []).includes(`${state.turn}:${deployFrom.id}:${deployTo.id}`)
        : false;
    const deployHighRisk =
      deployVeto?.reasons.some((r) => r.includes('兵事') || r.includes('守备不足')) ?? false;

    // 募兵参数
    const recruitCap = dao.armyType === '边军' ? 60000 : dao.armyType === '禁军' ? 50000 : 40000;
    const recruitSlot = Math.max(0, recruitCap - dao.troops);
    const effectiveRecruitSource =
      dao.armyType === '镇军' ? recruitSource : 'civilian';
    const recruitUsed = turnActionUsed(state, 'recruit', dao.id);
    const safeRecruitCount = Math.min(Math.max(100, recruitCountInput), Math.max(100, recruitSlot));

    const deployments = state.tuntianDeployments ?? [];
    const sent = deployments.filter((x) => x.fromDaoId === dao.id);
    const received = deployments.filter((x) => x.toDaoId === dao.id);
    const guardTroops = state.imperialGuard?.troops ?? GUARD_INITIAL_TROOPS;
    const guardMorale = state.imperialGuard?.morale ?? 74;

    return (
      <>
        {/* 移屯现况速览 */}
        {(sent.length > 0 || received.length > 0) && (
          <section className="px-3.5 py-2 bg-[var(--color-paper)]/70 text-[11px] space-y-1 text-[var(--color-ink-soft)]">
            {sent.length > 0 && (
              <div className="text-[var(--color-cinnabar)]">
                移屯外戍：{sent.map((x) => `${state.daos[x.toDaoId]?.name ?? '该道'} ${x.troops.toLocaleString()}人（余${Math.max(0, x.endTurn - state.turn)}季）`).join('、')}
              </div>
            )}
            {received.length > 0 && (
              <div>
                受屯实边：{received.map((x) => `${state.daos[x.fromDaoId]?.name ?? '该道'} ${x.troops.toLocaleString()}人（余${Math.max(0, x.endTurn - state.turn)}季）`).join('、')}
              </div>
            )}
          </section>
        )}

        {/* 围城急报与即时驰援 */}
        {primarySiege && (
          <section className="px-3.5 py-2.5 bg-[#F6E8E5] space-y-2 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <strong className="font-serif text-[var(--color-cinnabar)]">
                危急 · {primarySiege.prefName}正被围攻
              </strong>
              <span className="text-[11px] font-mono tabular-nums text-[var(--color-cinnabar)]">
                被围 {primarySiege.elapsedSeasons} 季
              </span>
            </div>
            {onDispatchReinforcement && (
              <div className="flex items-center gap-1.5">
                <select
                  value={chosenReliefFrom?.id ?? ''}
                  onChange={(e) => setReliefFromDaoId(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] rounded-none"
                >
                  {reliefSources.length === 0 ? (
                    <option value="">无可用镇军道（须≥1.5万人）</option>
                  ) : (
                    reliefSources.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}（驰援约 {Math.round((d.troops * 0.15) / 100) * 100}）
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  disabled={!chosenReliefFrom}
                  onClick={() => chosenReliefFrom && onDispatchReinforcement(primarySiege.id, chosenReliefFrom.id)}
                  className="px-2.5 py-1 text-[11px] font-serif font-semibold bg-[var(--color-cinnabar-dark)] hover:bg-[var(--color-cinnabar)] disabled:opacity-45 text-white rounded-none shrink-0 transition-colors"
                >
                  下旨驰援
                </button>
              </div>
            )}
          </section>
        )}

        {/* 移屯调兵 */}
        {onRequestTuntianDeploy && (isFrontierTarget || isZhenjunSource) && deployFrom && deployTo && (
          <section className="px-3.5 py-2.5 space-y-2 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <strong className="font-serif text-[var(--color-ink)]">
                {isFrontierTarget ? '调兵移屯 · 实边充仓' : '抽调镇军 · 赴边移屯'}
              </strong>
              <span className="text-[10px] text-[var(--color-ink-muted)]">留守须≥6,000</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <label className="col-span-2 block">
                <span className="text-[10px] text-[var(--color-ink-muted)] block mb-0.5">
                  {isFrontierTarget ? '抽调兵源（镇军道）' : '受屯目标（边境道）'}
                </span>
                <select
                  value={isFrontierTarget ? deployFrom.id : deployTo.id}
                  onChange={(e) => setDeployCounterpartDaoId(e.target.value)}
                  className="w-full px-2 py-1 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] rounded-none"
                >
                  {(isFrontierTarget ? tuntianSources : tuntianTargets).map((d) => (
                    <option key={d.id} value={d.id}>
                      {isFrontierTarget
                        ? `${d.name}（在籍 ${d.troops.toLocaleString()}）`
                        : `${d.name}（仓 ${d.grainStock.toLocaleString()} 石）`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-[var(--color-ink-muted)] block mb-0.5">调兵数</span>
                <input
                  type="number"
                  min={100}
                  step={500}
                  max={Math.max(100, deployFrom.troops - 6000)}
                  value={deployTroopsInput}
                  onChange={(e) => setDeployTroopsInput(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] font-mono tabular-nums rounded-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[var(--color-ink-muted)] block mb-0.5">屯田季数</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  step={1}
                  value={deploySeasonsInput}
                  onChange={(e) => setDeploySeasonsInput(Math.min(8, Math.max(1, Number(e.target.value) || 4)))}
                  className="w-full px-2 py-1 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] font-mono tabular-nums rounded-none"
                />
              </label>
            </div>
            <p className="text-[10px] text-[var(--color-ink-muted)] leading-snug">
              自{deployFrom.name}调 {deployTroops.toLocaleString()} 人赴{deployTo.name}，留守 {deployRemaining.toLocaleString()} 人。
              {deployHighRisk && (
                <span className="text-[var(--color-cinnabar)]">
                  {' '}枢密多半持重：{deployVeto?.reasons.filter((r) => r.includes('兵事') || r.includes('守备不足')).join('、')}。
                </span>
              )}
              {deployLocked && <span className="text-[var(--color-cinnabar)]"> 本季已被封驳。</span>}
            </p>
            <button
              type="button"
              disabled={deployTroops <= 0 || deployTroops > deployFrom.troops - 6000 || deployLocked}
              onClick={() => onRequestTuntianDeploy(deployFrom.id, deployTo.id, deployTroops, deploySeasonsInput)}
              className="w-full py-1.5 text-xs font-serif font-semibold bg-[var(--color-cinnabar-dark)] hover:bg-[var(--color-cinnabar)] disabled:opacity-45 text-white rounded-none transition-colors"
            >
              奏请移屯实边
            </button>
          </section>
        )}

        {/* 募兵补伍 */}
        {onRecruit && (
          <section className="px-3.5 py-2.5 space-y-2 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <strong className="font-serif text-[var(--color-ink)]">募兵补伍 · {dao.name}</strong>
              <span className="text-[10px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                缺额 {recruitSlot.toLocaleString()}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <select
                value={effectiveRecruitSource}
                disabled={dao.armyType !== '镇军'}
                onChange={(e) => setRecruitSource(e.target.value as 'stream' | 'cross_stream' | 'civilian')}
                className="px-2 py-1 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] disabled:opacity-70 rounded-none"
              >
                {dao.armyType === '镇军' && <option value="stream">本道流民</option>}
                {dao.armyType === '镇军' && <option value="cross_stream">跨道流民</option>}
                <option value="civilian">本道良民</option>
              </select>
              <input
                type="number"
                min={100}
                step={500}
                max={Math.max(100, recruitSlot)}
                value={recruitCountInput}
                onChange={(e) => setRecruitCountInput(Math.max(100, Number(e.target.value) || 0))}
                className="px-2 py-1 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] font-mono tabular-nums rounded-none"
              />
            </div>
            <button
              type="button"
              disabled={recruitUsed || recruitSlot <= 0 || safeRecruitCount <= 0}
              onClick={() => onRecruit(dao.id, effectiveRecruitSource, safeRecruitCount)}
              className="w-full py-1.5 text-xs font-serif font-semibold bg-[var(--color-paper)] hover:bg-[var(--color-cinnabar-dark)] text-[var(--color-ink)] hover:text-white disabled:opacity-45 border border-[rgba(31,28,24,0.22)] hover:border-[var(--color-cinnabar-dark)] rounded-none transition-colors"
            >
              {recruitUsed ? '本道本季已募兵' : recruitSlot <= 0 ? '兵额已满' : `下旨募兵 ${safeRecruitCount.toLocaleString()} 人`}
            </button>
          </section>
        )}

        {/* 京畿殿前司禁军调度 */}
        {targetDaoId === 'jingji' && (onDrillGuard || onTransferGuard) && (
          <section className="px-3.5 py-2.5 space-y-2 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <strong className="font-serif text-[var(--color-ink)] inline-flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-[var(--color-cinnabar)]" />
                殿前司禁军
              </strong>
              <span className="text-[11px] font-mono tabular-nums text-[var(--color-ink-soft)]">
                {guardTroops.toLocaleString()} 人 · {guardMoraleLabel(guardMorale)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {onDrillGuard && (
                <button
                  type="button"
                  onClick={onDrillGuard}
                  className="col-span-2 py-1.5 text-[11px] font-serif font-semibold bg-[var(--color-paper)] hover:bg-[var(--color-cinnabar-dark)] text-[var(--color-ink)] hover:text-white border border-[rgba(31,28,24,0.22)] hover:border-[var(--color-cinnabar-dark)] rounded-none transition-colors"
                >
                  校阅禁军（精1 · {formatSilver(3000 * ECONOMY_SCALE)}）
                </button>
              )}
              {onTransferGuard && (
                <>
                  <button
                    type="button"
                    onClick={() => onTransferGuard(true)}
                    className="py-1.5 text-[11px] font-serif bg-[var(--color-paper)] hover:bg-[rgba(235,228,214,0.95)] text-[var(--color-ink)] border border-[rgba(31,28,24,0.18)] rounded-none transition-colors"
                  >
                    拨入禁军 2千
                  </button>
                  <button
                    type="button"
                    onClick={() => onTransferGuard(false)}
                    className="py-1.5 text-[11px] font-serif bg-[var(--color-paper)] hover:bg-[rgba(235,228,214,0.95)] text-[var(--color-ink)] border border-[rgba(31,28,24,0.18)] rounded-none transition-colors"
                  >
                    归建京畿 2千
                  </button>
                </>
              )}
            </div>
          </section>
        )}

        {/* 朔方道自动附带北境长城工程台账 */}
        {targetDaoId === 'shuofang' && renderGreatWallCompact()}
      </>
    );
  };

  const mapCanvas = (
    <div
      ref={canvasContainerRef}
      style={!overlayMode && !show3D ? { backgroundColor: MAP_THEMES[viewMode].paperBg } : undefined}
      className={
        overlayMode
          ? 'relative w-full h-full select-none overflow-hidden'
          : 'relative w-full min-w-[780px] aspect-[1080/680] select-none border border-[rgba(31,28,24,0.22)] overflow-hidden'
      }
    >
      {show3D ? (
        <StrategicMap3D
          renderParams={map3DRenderParams}
          wallPolylines={greatWallPolylines}
          overlayMode={overlayMode}
          onHit={dispatchMapHit}
          onHoverPrefecture={handle3DHoverPrefecture}
          onSwitchTo2D={() => {
            playSound('wood');
            setIs3D(false);
          }}
          onWebGLFailed={() => setWebglFailed(true)}
        />
      ) : (
        <>
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="明代全竖排古舆图风格七道二十五府州军与三方边疆战略图"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            className="block w-full h-full touch-none"
          />
          {enable3D && !webglFailed && (
            <button
              type="button"
              onClick={() => {
                playSound('wood');
                setIs3D(true);
              }}
              className={`absolute ${
                overlayMode ? 'top-3.5 left-36 sm:left-40' : 'bottom-2.5 right-2.5'
              } z-20 inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-serif bg-[#221611] hover:bg-[#7f1e22] text-[#f3e6c8] border border-[#b89246]/55 shadow-[0_6px_16px_rgba(0,0,0,0.4)] transition-colors`}
            >
              切换 3D 沙盘
            </button>
          )}
        </>
      )}
    </div>
  );

  if (overlayMode) {
    const activeModeMeta = MAP_VIEW_MODES.find((m) => m.id === viewMode);
    const hasSelection =
      (selectionKind === 'prefecture' && Boolean(inspectedPf && inspectedMetrics)) ||
      (selectionKind === 'dao' && Boolean(selectedDaoObj)) ||
      (selectionKind === 'zone' && Boolean(selectedZoneObj));

    return (
      <div className="relative w-full h-full">
        {mapCanvas}

        {/* 右侧信息浮层：仅在点击选中政区 / 道牌 / 边疆据点后显示 */}
        {hasSelection && (
          <aside
            aria-label="舆图详情浮层"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-3 right-3 sm:right-4 bottom-3 z-10 flex flex-col items-end pointer-events-none"
          >
            <div className="pointer-events-auto w-[312px] sm:w-[356px] max-h-full flex flex-col bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.28)] shadow-[0_18px_48px_rgba(0,0,0,0.44)] rounded-none overflow-hidden">
              {/* 浮层抬头：选中对象标题 + 图面快捷控制 + 关闭 */}
              <div className="shrink-0 px-3.5 py-2.5 bg-[var(--color-paper)]/95 border-b border-[rgba(31,28,24,0.14)] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-serif text-sm font-bold text-[var(--color-ink)] truncate">
                      {selectionKind === 'prefecture' && inspectedMetrics
                        ? `${state.daos[inspectedMetrics.daoId].name} · ${inspectedMetrics.name}`
                        : selectionKind === 'dao' && selectedDaoObj
                        ? selectedDaoObj.name
                        : selectionKind === 'zone' && selectedZoneObj
                        ? selectedZoneObj.name
                        : activeModeMeta?.label ?? '九州舆图'}
                    </h3>
                    {(focus.kind !== 'all' || isZoomed) && (
                      <button
                        type="button"
                        onClick={handleResetView}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium bg-[var(--color-cinnabar-dark)] text-white hover:bg-[var(--color-cinnabar)] rounded-none transition-colors shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>全域</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">
                    {selectionKind === 'prefecture' && inspectedMetrics
                      ? `二级${inspectedMetrics.type} · 辖 ${inspectedMetrics.countyCount} ${inspectedMetrics.isMilitaryZone ? '寨堡' : '县'}${
                          inspectedMetrics.isSeat && !inspectedMetrics.occupiedBy
                            ? ` · ${state.daos[inspectedMetrics.daoId].originalSeatPfId === inspectedMetrics.id ? '本道治所' : '临时治所'}`
                            : ''
                        }${
                          inspectedMetrics.occupiedBy
                            ? ` · ${state.frontiers[inspectedMetrics.occupiedBy as FrontierFactionId]?.name ?? '异族'}占领`
                            : ''
                        }`
                      : selectionKind === 'dao' && selectedDaoObj
                      ? `${selectedDaoObj.armyType}驻防 · 辖 ${selectedDaoPrefectures.length} 府州军 · ${visibleDisasterInfo(selectedDaoObj)?.badge ?? '境内无灾情'}`
                      : selectionKind === 'zone' && selectedZoneObj
                      ? viewMode === 'war' || isZoneInEmpire(selectedZoneObj)
                        ? `${selectedZoneObj.tierLabel} · ${zoneStatusLabel[selectedZoneObj.status] ?? '态势未详'}`
                        : `${selectedZoneObj.tierLabel} · 域外疆域`
                      : activeModeMeta?.hint}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowDaoCartouches((v) => !v)}
                    title={showDaoCartouches ? '隐藏七道竖牌' : '显示七道竖牌'}
                    className={`p-1.5 border rounded-none transition-colors ${
                      showDaoCartouches
                        ? 'border-[rgba(31,28,24,0.2)] bg-[var(--color-paper-bright)] text-[var(--color-ink)]'
                        : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {showDaoCartouches ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFocus({ kind: 'all' });
                      onClearSelection?.();
                    }}
                    title="关闭详情浮层"
                    className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[rgba(235,228,214,0.8)] rounded-none transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 滚动详情体 */}
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[rgba(31,28,24,0.12)]">
                {/* 选中类型 A：二级政区（府 / 州 / 军）—— 按视图突出行政版籍或战守防务 */}
                {selectionKind === 'prefecture' && inspectedPf && inspectedMetrics && (
                  <>
                    <section className="px-3.5 py-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-muted)]">
                        <span>
                          {viewMode === 'census'
                            ? '版籍行政 · 田赋人丁'
                            : viewMode === 'war'
                            ? `战守兵备 · ${state.daos[inspectedMetrics.daoId].armyType}`
                            : '政区要览'}
                        </span>
                        {onOpenMemo && (
                          <MemoBadge
                            state={state}
                            category="prefecture"
                            id={inspectedPf.id}
                            label={`${state.daos[inspectedMetrics.daoId].name}·${inspectedMetrics.name}`}
                            onOpenMemo={onOpenMemo}
                            compact
                          />
                        )}
                      </div>

                      {viewMode === 'census' ? (
                        /* 版籍行政视图指标格：贫富档位、田赋、在册人丁、民心治安、流民、商度赋役（永不展示隐田隐丁数据） */
                        <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums">
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">地方贫富</div>
                            <div className="font-sans font-semibold mt-0.5 flex items-center gap-1.5">
                              <span
                                className="inline-block w-2.5 h-2.5 border border-[rgba(31,28,24,0.28)] shrink-0"
                                style={{ backgroundColor: WEALTH_TIER_META[inspectedMetrics.wealthTier].fill }}
                              />
                              <span style={{ color: WEALTH_TIER_META[inspectedMetrics.wealthTier].textColor }}>
                                {inspectedMetrics.wealthLabel}
                              </span>
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">季额田赋</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {inspectedMetrics.isMilitaryZone ? '军屯免征' : formatSilver(inspectedMetrics.taxTotal * 23)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">在册人丁</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {inspectedMetrics.registeredPopTotal.toLocaleString()} 口
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">流民</div>
                            <div
                              className={`font-semibold mt-0.5 ${
                                inspectedMetrics.hasExcessRefugees ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'
                              }`}
                            >
                              {inspectedMetrics.refugees.toLocaleString()} 人
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">民心 · 治安</div>
                            <div className="font-sans font-semibold text-[var(--color-ink)] mt-0.5">
                              <span className={inspectedMetrics.avgMorale < 50 ? 'text-[var(--color-cinnabar)]' : 'text-[#2B5B4E]'}>
                                {getQualitativeMorale(inspectedMetrics.avgMorale)}
                              </span>
                              {' · '}
                              {getQualitativeSecurity(inspectedMetrics.avgSecurity)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">商度 · 赋役</div>
                            <div className="font-sans font-semibold text-[var(--color-ink)] mt-0.5">
                              <span className="font-mono">{inspectedMetrics.avgCommerce}</span>
                              {' · '}
                              <span
                                className={
                                  inspectedMetrics.hasHighTax
                                    ? 'text-[var(--color-cinnabar)]'
                                    : inspectedMetrics.isTaxRemitted
                                    ? 'text-[#2B5B4E]'
                                    : 'text-[var(--color-ink-soft)]'
                                }
                              >
                                {inspectedMetrics.isTaxRemitted ? '蠲免' : inspectedMetrics.hasHighTax ? '重赋' : '常赋'}
                              </span>
                            </div>
                          </div>
                          {(inspectedMetrics.hasExcessRefugees ||
                            inspectedMetrics.hasHighTax ||
                            inspectedMetrics.knownDisaster) && (
                            <div className="col-span-2 px-2.5 py-1.5 bg-[#F6ECE9] border border-[rgba(158,42,43,0.22)] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-sans text-[var(--color-cinnabar)]">
                              <span className="font-semibold">地方警象：</span>
                              {inspectedMetrics.hasExcessRefugees && <span>流民过多</span>}
                              {inspectedMetrics.hasHighTax && <span>赋税偏重</span>}
                              {inspectedMetrics.knownDisaster && <span>灾情（{inspectedMetrics.knownDisaster}）</span>}
                            </div>
                          )}
                          {inspectedMetrics.activityLabels && inspectedMetrics.activityLabels.length > 0 && (
                            <div className="col-span-2 px-2.5 py-1.5 bg-[#EEF4F0] border border-[rgba(43,91,78,0.22)] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-sans text-[var(--color-jade)]">
                              <span className="font-semibold">正在办理：</span>
                              {inspectedMetrics.activityLabels.map((lbl) => (
                                <span key={lbl}>{lbl}</span>
                              ))}
                            </div>
                          )}
                          {inspectedMetrics.totalArrears > 0 && (
                            <div className="col-span-2 px-2.5 py-1.5 bg-[#F6ECE9] border border-[rgba(158,42,43,0.22)] flex items-center justify-between">
                              <span className="text-[10px] font-sans text-[var(--color-cinnabar)]">田赋积欠</span>
                              <strong className="font-semibold text-[var(--color-cinnabar)]">
                                {formatSilver(inspectedMetrics.totalArrears)}
                              </strong>
                            </div>
                          )}
                        </div>
                      ) : viewMode === 'war' ? (
                        /* 战守战备视图指标格：分防兵力、全道总兵、城防、军心、道仓存粮与季担 */
                        <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums">
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">本区驻军</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {inspectedMetrics.garrisonShare.toLocaleString()} 人
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">城防</div>
                            <div
                              className={`font-semibold mt-0.5 ${
                                inspectedMetrics.fortification < 55 ? 'text-[var(--color-cinnabar)]' : 'text-[#2B5B4E]'
                              }`}
                            >
                              {getShortFortificationLabel(inspectedMetrics.fortification)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">全道兵额</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {state.daos[inspectedMetrics.daoId].troops.toLocaleString()} 人
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">三军士气</div>
                            <div className="font-sans font-semibold text-[var(--color-ink)] mt-0.5">
                              {getQualitativeArmyMorale(inspectedMetrics.armyMorale)}
                            </div>
                          </div>
                          <div className="col-span-2 px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] flex items-center justify-between">
                            <span className="text-[10px] font-sans text-[var(--color-ink-muted)]">道仓军粮 / 季担</span>
                            <strong className="font-semibold text-[var(--color-ink)]">
                              {state.daos[inspectedMetrics.daoId].grainStock.toLocaleString()} / {localGrainBurden(state.daos[inspectedMetrics.daoId]).toLocaleString()} 石
                            </strong>
                          </div>
                        </div>
                      ) : (
                        /* 总览视图指标格：兼顾民生与防务 */
                        <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums">
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">
                              {inspectedMetrics.isMilitaryZone ? '分驻边军' : '季额田赋'}
                            </div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {inspectedMetrics.isMilitaryZone
                                ? `${inspectedMetrics.garrisonShare.toLocaleString()} 人`
                                : formatSilver(inspectedMetrics.taxTotal * 23)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">
                              {inspectedMetrics.isMilitaryZone ? '城防' : '在册人丁'}
                            </div>
                            <div
                              className={`font-semibold mt-0.5 ${
                                inspectedMetrics.isMilitaryZone && inspectedMetrics.fortification < 55
                                  ? 'text-[var(--color-cinnabar)]'
                                  : 'text-[var(--color-ink)]'
                              }`}
                            >
                              {inspectedMetrics.isMilitaryZone
                                ? getShortFortificationLabel(inspectedMetrics.fortification)
                                : `${inspectedMetrics.registeredPopTotal.toLocaleString()} 口`}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">
                              {inspectedMetrics.isMilitaryZone ? '三军士气' : '民心'}
                            </div>
                            <div
                              className={`font-sans font-semibold mt-0.5 ${
                                !inspectedMetrics.isMilitaryZone && inspectedMetrics.avgMorale < 50
                                  ? 'text-[var(--color-cinnabar)]'
                                  : 'text-[#2B5B4E]'
                              }`}
                            >
                              {inspectedMetrics.isMilitaryZone
                                ? getQualitativeArmyMorale(inspectedMetrics.armyMorale)
                                : getQualitativeMorale(inspectedMetrics.avgMorale)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">
                              {inspectedMetrics.isMilitaryZone ? '寨堡治安' : '分防兵额'}
                            </div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {inspectedMetrics.isMilitaryZone
                                ? getQualitativeSecurity(inspectedMetrics.avgSecurity)
                                : `${inspectedMetrics.garrisonShare.toLocaleString()} 人`}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1 text-xs text-[var(--color-ink-soft)] pt-0.5">
                        {inspectedPf.governorOfficeId && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              文：{inspectedGov ? `${inspectedGov.name}·${FACTION_META[inspectedGov.faction].name}` : '空缺'}
                            </span>
                            {onInspectOffice && (
                              <button
                                type="button"
                                onClick={() => onInspectOffice(inspectedPf.governorOfficeId!)}
                                className="text-[var(--color-cinnabar)] hover:underline cursor-pointer shrink-0 font-medium"
                              >
                                调任
                              </button>
                            )}
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            武：{inspectedMil ? `${inspectedMil.name}·${FACTION_META[inspectedMil.faction].name}` : '空缺'}
                          </span>
                          {onInspectOffice && (
                            <button
                              type="button"
                              onClick={() => onInspectOffice(inspectedPf.militaryOfficeId)}
                              className="text-[var(--color-cinnabar)] hover:underline cursor-pointer shrink-0 font-medium"
                            >
                              调任
                            </button>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* 版籍视图：选中任意府州即列出全部辖县的人丁、田赋、流民与在任县令（不泄露隐田隐丁） */}
                    {viewMode === 'census' && inspectedPfCounties.length > 0 && (
                      <section className="px-3.5 py-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-[var(--color-ink-soft)]">
                          <strong className="font-serif text-[var(--color-ink)]">辖县版籍明细</strong>
                          <span className="text-[11px] text-[var(--color-ink-muted)]">
                            共 {inspectedPfCounties.length} 县/寨堡
                          </span>
                        </div>
                        <div className="space-y-1 text-[11px]">
                          {inspectedPfCounties.map((c) => {
                            const isFort = c.type === '寨' || c.type === '堡';
                            const officer = countyOfficerName(c.id, isFort ? 'marshal' : 'magistrate');
                            return (
                              <div
                                key={c.id}
                                className="border-b border-dashed border-[rgba(31,28,24,0.12)] py-1 space-y-0.5"
                              >
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="font-serif font-semibold text-[var(--color-ink)]">
                                    {c.name}
                                    <span className="ml-1.5 text-[10px] font-sans font-normal text-[var(--color-ink-muted)]">
                                      {c.wealthLabel}
                                    </span>
                                  </span>
                                  <span className="text-[10px] text-[var(--color-ink-muted)]">
                                    {officer ? `${isFort ? '寨主' : '县令'} ${officer}` : '官缺'}
                                  </span>
                                </div>
                                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums text-[10px] text-[var(--color-ink-soft)]">
                                  <span>丁 {c.pop.toLocaleString()} · 赋 {c.tax}</span>
                                  <span>
                                    <span className={!isFort && c.refugees > 200 ? 'text-[var(--color-cinnabar)] font-semibold' : ''}>
                                      流民 {c.refugees}
                                    </span>
                                    {' · '}
                                    <span className={c.morale < 50 ? 'text-[var(--color-cinnabar)] font-semibold' : 'text-[#2B5B4E]'}>
                                      民{getShortMoraleLabel(c.morale)}
                                    </span>
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* 战守视图：接壤攻防态势（动态箭头联动）+ 实时兵备调度 */}
                    {viewMode === 'war' && renderTacticalAdjacencySection()}
                    {viewMode === 'war' && !readOnly && !inspectedMetrics.occupiedBy && renderWarCommandSection(inspectedMetrics.daoId, inspectedPf.id)}
                  </>
                )}

                {/* 选中类型 B：一级大区（七道竖牌） */}
                {selectionKind === 'dao' && selectedDaoObj && (
                  <>
                    <section className="px-3.5 py-3 space-y-2">
                      {viewMode === 'census' && selectedDaoCivilSummary ? (
                        <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums">
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">全道在册人丁</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {selectedDaoCivilSummary.totalPop.toLocaleString()} 口
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">全道季额田赋</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {formatSilver(selectedDaoCivilSummary.totalTax * 23)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">民心 · 商度</div>
                            <div className="font-sans font-semibold text-[var(--color-ink)] mt-0.5">
                              <span className={selectedDaoCivilSummary.avgMorale < 50 ? 'text-[var(--color-cinnabar)]' : 'text-[#2B5B4E]'}>
                                {getQualitativeMorale(selectedDaoCivilSummary.avgMorale)}
                              </span>
                              {' · '}
                              <span className="font-mono">{selectedDaoCivilSummary.avgCommerce}</span>
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">全道流民 · 仓粮</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {selectedDaoCivilSummary.totalRefugees}人 · {selectedDaoObj.grainStock.toLocaleString()}石
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 text-xs font-mono tabular-nums">
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">全道兵额（{selectedDaoObj.armyType}）</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {selectedDaoObj.troops.toLocaleString()} 人
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">城防</div>
                            <div
                              className={`font-semibold mt-0.5 ${
                                selectedDaoObj.fortification < 55
                                  ? 'text-[var(--color-cinnabar)]'
                                  : 'text-[#2B5B4E]'
                              }`}
                            >
                              {getShortFortificationLabel(selectedDaoObj.fortification)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">军心士气</div>
                            <div className="font-sans font-semibold text-[var(--color-ink)] mt-0.5">
                              {getQualitativeArmyMorale(selectedDaoObj.armyMorale)}
                            </div>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">道仓存粮 / 季担</div>
                            <div className="font-semibold text-[var(--color-ink)] mt-0.5">
                              {selectedDaoObj.grainStock.toLocaleString()} / {localGrainBurden(selectedDaoObj).toLocaleString()}石
                            </div>
                          </div>
                        </div>
                      )}
                    </section>

                    {viewMode === 'war' && renderTacticalAdjacencySection()}
                    {viewMode === 'war' && !readOnly && renderWarCommandSection(selectedDaoObj.id, null)}

                    <section className="px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[var(--color-ink-soft)]">
                        <strong className="font-serif text-[var(--color-ink)]">辖下府州军</strong>
                        <span className="text-[11px] text-[var(--color-ink-muted)]">点击可详查</span>
                      </div>
                      <div className="space-y-1">
                        {selectedDaoPrefectures.map(({ pf, metrics }) => (
                          <button
                            key={pf.id}
                            type="button"
                            onClick={() => handleClickPrefecture(pf.id, pf.daoId as DaoId)}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs bg-[var(--color-paper)] hover:bg-[rgba(235,228,214,0.9)] border border-[rgba(31,28,24,0.12)] rounded-none transition-colors text-left"
                          >
                            <span className="font-serif font-semibold text-[var(--color-ink)]">{pf.name}</span>
                            <span className="font-mono tabular-nums text-[11px] text-[var(--color-ink-soft)]">
                              {viewMode === 'census'
                                ? `${metrics.wealthLabel} · 丁${(metrics.registeredPopTotal / 10000).toFixed(1)}万 · 赋${metrics.taxTotal}`
                                : viewMode === 'war'
                                ? `兵${metrics.garrisonShare.toLocaleString()} · 防${getShortFortificationLabel(metrics.fortification)}`
                                : `${metrics.statRow1Label} ${metrics.statRow1Val} · ${metrics.statRow2Label} ${metrics.statRow2Val}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  </>
                )}

                {/* 选中类型 C：边疆据点 / 玄朔关 / 南蛮峒寨 */}
                {selectionKind === 'zone' && selectedZoneObj && (
                  viewMode !== 'war' ? (
                    <>
                      {/* 总览舆图（及版籍）：纯地理图志口径，仅示地名、部族归属与地望，不展敌情兵备详数 */}
                      <section className="px-3.5 py-3 space-y-2.5 text-xs">
                        <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[var(--color-ink-soft)]">
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] text-[var(--color-ink-muted)]">部族</div>
                            <strong className="font-serif text-xs text-[var(--color-ink)]">
                              {state.frontiers[selectedZoneObj.factionId]?.name ?? '域外诸部'}
                            </strong>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] text-[var(--color-ink-muted)]">疆域归属</div>
                            <strong className="font-serif text-xs text-[var(--color-ink)]">
                              {isZoneInEmpire(selectedZoneObj)
                                ? (zoneStatusLabel[selectedZoneObj.status] ?? '已入版图')
                                : '域外异族领地'}
                            </strong>
                          </div>
                        </div>
                        {selectedZoneObj.locationNote && (
                          <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                            地望：{selectedZoneObj.locationNote}
                          </p>
                        )}
                        <div className="pt-2 border-t border-dashed border-[rgba(31,28,24,0.14)] space-y-2">
                          <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                            总览舆图仅载山川疆域与各地名称，不录敌情兵备；欲详察接壤敌情或调兵筹划，请切至战守舆图。
                          </p>
                          <button
                            type="button"
                            onClick={() => handleViewMode('war')}
                            className="btn-base btn-secondary btn-sm w-full justify-center text-xs"
                          >
                            切至战守舆图
                          </button>
                        </div>
                      </section>
                      {selectedZoneObj.id === 'bd_wall_pass' && renderGreatWallCompact()}
                    </>
                  ) : (selectedZoneObj.id === 'bd_wall_pass' || isZoneBorderingEmpire(state, selectedZoneObj.id)) ? (
                    <>
                      <section className="px-3.5 py-3 space-y-2.5 text-xs">
                        <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums text-[var(--color-ink-soft)]">
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">部族</div>
                            <strong className="font-sans text-xs text-[var(--color-ink)]">
                              {state.frontiers[selectedZoneObj.factionId]?.name ?? '该族'}
                            </strong>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">威慑阶位</div>
                            <strong
                              className={`font-sans text-xs ${
                                (state.frontiers[selectedZoneObj.factionId]?.threatLevel ?? 0) >= 4
                                  ? 'text-[var(--color-cinnabar)]'
                                  : 'text-[var(--color-ink)]'
                              }`}
                            >
                              {state.frontiers[selectedZoneObj.factionId]
                                ? state.frontiers[selectedZoneObj.factionId].threatLabels[state.frontiers[selectedZoneObj.factionId].threatLevel - 1]
                                : '—'}
                            </strong>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">攻取难易</div>
                            <strong className="text-xs text-[var(--color-ink)]">{difficultyLabelOf(selectedZoneObj.difficulty)}</strong>
                          </div>
                          <div className="px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                            <div className="text-[10px] font-sans text-[var(--color-ink-muted)]">守敌规模</div>
                            <strong className="text-xs text-[var(--color-ink)]">
                              约{enemyTroopsEstimate(selectedZoneObj.enemyTroops)}
                            </strong>
                          </div>
                          <div className="col-span-2 px-2.5 py-1.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] flex items-center justify-between">
                            <span className="text-[10px] font-sans text-[var(--color-ink-muted)]">部众</span>
                            <strong className="text-xs text-[var(--color-ink)]">
                              约{enemyPopulationEstimate(selectedZoneObj.population)}
                            </strong>
                          </div>
                        </div>
                        {selectedZoneObj.locationNote && (
                          <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                            地望：{selectedZoneObj.locationNote}
                          </p>
                        )}
                      </section>
                      {renderTacticalAdjacencySection()}
                      {selectedZoneObj.id === 'bd_wall_pass' && renderGreatWallCompact()}
                      {/* 战守舆图浮层选中敌境时就地渲染枢密院同源出征部署面板，可直接在舆图内开议 */}
                      {!readOnly && onOpenWarCouncil && (
                        <section className="px-3.5 py-3 border-t border-[rgba(31,28,24,0.14)] space-y-2.5">
                          <div className="flex items-center justify-between">
                            <strong className="font-serif text-xs text-[var(--color-ink)]">出征部署 · 就地开议</strong>
                            <span className="text-[10px] text-[var(--color-ink-muted)]">与枢密院同源</span>
                          </div>
                          <WarExpeditionPanel
                            state={state}
                            zone={selectedZoneObj}
                            inspectors={{ onInspectOfficial }}
                            onOpenWarCouncil={(zoneId, sourceDaoId, armySource, purpose) =>
                              onOpenWarCouncil(zoneId, sourceDaoId, armySource, purpose)
                            }
                          />
                        </section>
                      )}
                    </>
                  ) : null
                )}

                {/* 折叠凡例 */}
                <section className="px-3.5 py-2">
                  <button
                    type="button"
                    onClick={() => setOverlayLegendOpen((v) => !v)}
                    className="w-full flex items-center justify-between py-0.5 text-xs font-serif font-semibold text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  >
                    <span>凡例 · {activeModeMeta?.label}</span>
                    {overlayLegendOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {overlayLegendOpen && (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 pb-1">
                      {MAP_LEGENDS[viewMode].map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-[11px] text-[var(--color-ink-soft)]">
                          <svg width="18" height="12" viewBox="0 0 18 12" className="shrink-0" aria-hidden="true">
                            {item.kind === 'swatch' && (
                              <rect x="1" y="1" width="16" height="10" fill={item.color ?? '#999'} stroke="rgba(62,52,40,0.4)" strokeWidth="0.7" />
                            )}
                            {item.kind === 'line' && (
                              <path d="M 1 6 L 17 6" fill="none" stroke={item.color ?? '#54483A'} strokeWidth="1.6" strokeDasharray="4 2" />
                            )}
                            {item.kind === 'dot' && (
                              <circle cx="9" cy="6" r="4" fill={item.color ?? '#9E2A2B'} stroke="#FAF7F0" strokeWidth="0.8" />
                            )}
                            {item.kind === 'diamond' && (
                              <polygon points="9,1 14,6 9,11 4,6" fill={item.color ?? '#9E2A2B'} />
                            )}
                            {item.kind === 'oval' && (
                              <rect x="4" y="0.5" width="10" height="11" rx="5" fill="#FAF5E8" stroke="#4C4236" strokeWidth="0.9" />
                            )}
                            {item.kind === 'wave' && (
                              <path d="M 1 6 Q 5 2 9 6 T 17 6" fill="none" stroke="#4C6860" strokeWidth="1.2" />
                            )}
                            {item.kind === 'mountain' && (
                              <path d="M 1 10 L 5 3 L 9 8 L 13 2 L 17 10" fill="none" stroke="#6E6456" strokeWidth="1.1" />
                            )}
                            {item.kind === 'hatch' && (
                              <g>
                                <rect x="1" y="1" width="16" height="10" fill="rgba(68,124,96,0.16)" stroke="#36604C" strokeWidth="0.8" />
                                <path d="M 4 11 L 9 1 M 10 11 L 15 1" stroke="#36604C" strokeWidth="0.6" />
                              </g>
                            )}
                            {item.kind === 'citadel' && (
                              <g>
                                <polygon points="3,11 4.4,7.4 13.6,7.4 15,11" fill="#E7E0CF" stroke="#363C40" strokeWidth="0.7" />
                                <rect x="7.8" y="8.4" width="2.4" height="2.6" fill="#262320" />
                                <rect x="5.4" y="5" width="7.2" height="2.4" fill="#8E2A26" />
                                <path d="M 2.4 5 Q 5.2 4.3 6.6 2 L 11.4 2 Q 12.8 4.3 15.6 5 Z" fill={item.color ?? '#C68F27'} stroke="#3D2B14" strokeWidth="0.7" />
                              </g>
                            )}
                            {item.kind === 'refugee' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#FBF3E2" stroke="#B45309" strokeWidth="0.95" />
                                <line x1="6.4" y1="8.6" x2="11.8" y2="4.4" stroke="#6B3B14" strokeWidth="0.8" />
                                <circle cx="11.2" cy="5.5" r="1.1" fill="#C47A2C" stroke="#5A2E0E" strokeWidth="0.45" />
                                <path d="M 5.6 5.4 Q 8.4 2.4 11.2 5.4 Z" fill="#D99438" stroke="#5A2E0E" strokeWidth="0.65" />
                                <circle cx="8.4" cy="6.6" r="0.9" fill="#6B3B14" />
                                <path d="M 7.0 9.0 Q 8.4 7.2 9.8 9.0 Z" fill="#8C4A19" />
                              </g>
                            )}
                            {item.kind === 'high_tax' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#FDF4E3" stroke="#9E2A2B" strokeWidth="0.95" />
                                <circle cx="8.5" cy="6.4" r="3.1" fill="#D69A2D" stroke="#6B4310" strokeWidth="0.7" />
                                <rect x="7.4" y="5.3" width="2.2" height="2.2" fill="#FDF4E3" stroke="#6B4310" strokeWidth="0.55" />
                                <polygon points="10.2,4.8 11.9,2.6 13.2,4.8" fill="#9E2A2B" stroke="#FDF4E3" strokeWidth="0.4" />
                              </g>
                            )}
                            {item.kind === 'arrow' && (
                              <g>
                                <line x1="1" y1="6" x2="12.5" y2="6" stroke={item.color ?? '#246A52'} strokeWidth="1.8" strokeDasharray="3.2 1.8" />
                                <polygon points="17.5,6 11.2,2.6 12.6,6 11.2,9.4" fill={item.color ?? '#246A52'} />
                              </g>
                            )}
                            {item.kind === 'disaster' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#FDEEEB" stroke="#9E2A2B" strokeWidth="1.05" />
                                <path d="M 9 2.4 Q 11.6 5.0 11.4 7.2 Q 11.0 9.1 9 9.1 Q 7.0 9.1 6.6 7.2 Q 6.4 5.0 9 2.4 Z" fill="#C62E24" stroke="#6E1612" strokeWidth="0.5" />
                                <path d="M 9 4.8 Q 10.2 6.5 9.9 7.9 Q 9 8.5 8.1 7.9 Q 7.8 6.5 9 4.8 Z" fill="#F0A432" />
                              </g>
                            )}
                            {item.kind === 'inspection' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#E6F3EE" stroke="#2B5B4E" strokeWidth="1.0" />
                                <circle cx="8.2" cy="5.1" r="2.3" fill="#FAF8F2" stroke="#1E463A" strokeWidth="1.0" />
                                <line x1="9.9" y1="6.8" x2="12.2" y2="9.1" stroke="#6E4B24" strokeWidth="1.25" strokeLinecap="round" />
                              </g>
                            )}
                            {item.kind === 'project' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#FBF2E3" stroke="#9A6324" strokeWidth="1.0" />
                                <line x1="6.4" y1="8.8" x2="11.1" y2="4.1" stroke="#6D4318" strokeWidth="1.15" strokeLinecap="round" />
                                <rect x="8.8" y="2.8" width="4.6" height="2.3" transform="rotate(45 10.8 4.2)" fill="#C4812B" stroke="#5A340E" strokeWidth="0.55" />
                              </g>
                            )}
                            {item.kind === 'impeachment' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#F7EBEC" stroke="#7A282E" strokeWidth="1.0" />
                                <rect x="7" y="2.8" width="4" height="6.4" fill="#9E2A2B" stroke="#4A1518" strokeWidth="0.6" />
                                <line x1="9" y1="4.2" x2="9" y2="6.6" stroke="#F9ECE2" strokeWidth="0.75" />
                                <circle cx="9" cy="7.9" r="0.45" fill="#F9ECE2" />
                              </g>
                            )}
                            {item.kind === 'remission' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#ECF6F0" stroke="#2E6A56" strokeWidth="1.0" />
                                <path d="M 9 9.2 L 9 3.2 M 9 6.8 Q 6.9 5.6 6.6 4.0 M 9 6.2 Q 11.1 5.1 11.4 3.6" fill="none" stroke="#2E6A56" strokeWidth="0.95" strokeLinecap="round" />
                                <circle cx="6.7" cy="4.0" r="0.85" fill="#6FB08C" />
                                <circle cx="11.3" cy="3.6" r="0.85" fill="#6FB08C" />
                                <circle cx="9" cy="3.0" r="0.85" fill="#6FB08C" />
                              </g>
                            )}
                            {item.kind === 'unrest' && (
                              <g>
                                <circle cx="9" cy="6" r="5.3" fill="#FDECEB" stroke="#A82422" strokeWidth="1.0" />
                                <line x1="7.0" y1="9.2" x2="7.0" y2="2.9" stroke="#5C1916" strokeWidth="0.9" strokeLinecap="round" />
                                <polygon points="7.2,3.0 12.2,4.8 7.2,6.7" fill="#C82C26" stroke="#6E1612" strokeWidth="0.55" />
                              </g>
                            )}
                          </svg>
                          <span className="truncate">{item.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* 浮层底栏：随视图切换对应殿堂入口（版籍→司农寺清丈编审；战守/总览→枢密院军务） */}
              {(viewMode === 'census' ? onGoDasinong : onGoShumi) && (
                <div className="shrink-0 p-2.5 bg-[var(--color-paper)]/92 border-t border-[rgba(31,28,24,0.14)]">
                  {viewMode === 'census' && onGoDasinong ? (
                    <button
                      type="button"
                      onClick={onGoDasinong}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-serif font-semibold bg-[var(--color-paper-bright)] hover:bg-[var(--color-cinnabar-dark)] text-[var(--color-ink)] hover:text-white border border-[rgba(31,28,24,0.22)] hover:border-[var(--color-cinnabar-dark)] rounded-none transition-colors"
                    >
                      <Landmark className="w-3.5 h-3.5 shrink-0" />
                      <span>前往司农寺清丈编审</span>
                    </button>
                  ) : (
                    onGoShumi && (
                      <button
                        type="button"
                        onClick={() =>
                          onGoShumi?.({
                            selectionKind,
                            daoId: selectedDaoId,
                            prefectureId: selectedPrefectureId ?? null,
                            zoneId: selectedZoneId,
                            token: Date.now(),
                          })
                        }
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-serif font-semibold bg-[var(--color-paper-bright)] hover:bg-[var(--color-cinnabar-dark)] text-[var(--color-ink)] hover:text-white border border-[rgba(31,28,24,0.22)] hover:border-[var(--color-cinnabar-dark)] rounded-none transition-colors"
                      >
                        <Swords className="w-3.5 h-3.5 shrink-0" />
                        <span>赴枢密院统筹其余军务</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    );
  }

  return (
    <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-4 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-serif text-base font-bold text-[var(--color-ink)]">{title ?? '九州七道二十五府州军舆图'}</h3>
          <p className="text-xs text-[var(--color-ink-muted)]">
            {MAP_VIEW_MODES.find((m) => m.id === viewMode)?.hint}　·　点选政区/据点可下钻详察，凡例可随时收起
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-ink-soft)]">
          <span aria-hidden="true">·</span>
          <span>
            北狄：<strong className={state.frontiers.beidi.threatLevel >= 4 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>
              {state.frontiers.beidi.threatLabels[state.frontiers.beidi.threatLevel - 1]}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            西戎：<strong className={state.frontiers.xirong.threatLevel >= 4 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>
              {state.frontiers.xirong.threatLabels[state.frontiers.xirong.threatLevel - 1]}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            南蛮：<strong className={state.frontiers.nanman.threatLevel >= 4 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>
              {state.frontiers.nanman.threatLabels[state.frontiers.nanman.threatLevel - 1]}
            </strong>
          </span>
        </div>
      </div>

      {/* 视图切换行（tab-bar 紧跟抬头之下）与下钻返回、道牌开关；枢密院嵌入式舆图 showViewTabs=false 隐藏三视图切换 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[rgba(31,28,24,0.12)] py-1.5">
        {showViewTabs && (
          <div className="tab-bar" role="tablist" aria-label="舆图视图模式">
            {MAP_VIEW_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={viewMode === m.id}
                className={`tab-item ${viewMode === m.id ? 'tab-item-active' : ''}`}
                onClick={() => handleViewMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(focus.kind !== 'all' || isZoomed) && (
            <button type="button" className="btn-base btn-sm btn-secondary" onClick={handleResetView}>
              ↩ 返回全域
            </button>
          )}
          <button
            type="button"
            className="btn-base btn-sm btn-ghost"
            onClick={() => setShowDaoCartouches((v) => !v)}
          >
            {showDaoCartouches ? '收起道牌' : '显示道牌'}
          </button>
          <button
            type="button"
            className="btn-base btn-sm btn-ghost"
            onClick={() => setLegendOpen((v) => !v)}
          >
            {legendOpen ? '收起凡例' : '展开凡例'}
          </button>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        {mapCanvas}
      </div>

      {/* === 二级地块实时详数栏（悬停或选中任意府/州/军即刻呈现完整数值与长官） === */}
      {inspectedPf && inspectedMetrics ? (
        <div className="bg-[var(--color-paper)] border border-[rgba(31,28,24,0.16)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-1.5 py-0.5 text-[10px] leading-none font-serif font-bold border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]">
              二级{inspectedMetrics.type}
            </span>
            <strong className="font-serif text-sm text-[var(--color-ink)] inline-flex items-center gap-1.5">
              {state.daos[inspectedMetrics.daoId].name} · {inspectedMetrics.name}
              {onOpenMemo && (
                <MemoBadge
                  state={state}
                  category="prefecture"
                  id={inspectedPf.id}
                  label={`${state.daos[inspectedMetrics.daoId].name}·${inspectedMetrics.name}`}
                  onOpenMemo={onOpenMemo}
                  compact
                />
              )}
            </strong>
            <span className="text-[var(--color-ink-muted)]">
              辖 {inspectedMetrics.countyCount} {inspectedMetrics.isMilitaryZone ? '寨堡' : '县'}
            </span>
            {inspectedMetrics.occupiedBy && (
              <span className="px-1.5 py-0.5 text-[10px] leading-none font-serif font-bold bg-[#9E2A2B] text-[#FAF7F0]">
                {state.frontiers[inspectedMetrics.occupiedBy as FrontierFactionId]?.name ?? '异族'}占领 · 停税断饷
              </span>
            )}
            {inspectedMetrics.isSeat && !inspectedMetrics.occupiedBy && (
              <span className="px-1.5 py-0.5 text-[10px] leading-none font-serif font-bold border border-[var(--color-ochre)] text-[var(--color-ochre)]">
                {state.daos[inspectedMetrics.daoId].originalSeatPfId === inspectedMetrics.id ? '本道治所' : '临时治所'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[var(--color-ink-soft)]">
            {inspectedMetrics.isMilitaryZone ? (
              <>
                <span>
                  分驻边军 <strong className="text-[var(--color-ink)]">{inspectedMetrics.garrisonShare.toLocaleString()}</strong>
                </span>
                <span>
                  城防 <strong className={inspectedMetrics.fortification < 55 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>{getShortFortificationLabel(inspectedMetrics.fortification)}</strong>
                </span>
                <span>
                  士气 <strong className="text-[var(--color-ink)]">{getQualitativeArmyMorale(inspectedMetrics.armyMorale)}</strong>
                </span>
                <span>
                  寨堡治安 <strong className="text-[var(--color-ink)]">{getQualitativeSecurity(inspectedMetrics.avgSecurity)}</strong>
                </span>
              </>
            ) : (
              <>
                <span>
                  季额田赋 <strong className="text-[var(--color-ink)]">{formatSilver(inspectedMetrics.taxTotal * 23)}</strong>
                </span>
                <span>
                  民心 <strong className={inspectedMetrics.avgMorale < 50 ? 'text-[var(--color-cinnabar)]' : 'text-[#2B5B4E]'}>{getQualitativeMorale(inspectedMetrics.avgMorale)}</strong>
                </span>
                <span>
                  治安 <strong className="text-[var(--color-ink)]">{getQualitativeSecurity(inspectedMetrics.avgSecurity)}</strong>
                </span>
                <span>
                  流民 <strong className={inspectedMetrics.refugees >= 300 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>{inspectedMetrics.refugees}人</strong>
                </span>
                <span>
                  分防兵额 <strong className="text-[var(--color-ink)]">{inspectedMetrics.garrisonShare.toLocaleString()}</strong>
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[var(--color-ink-soft)]">
            {inspectedPf.governorOfficeId && (
              <span>
                文：{inspectedGov ? `${inspectedGov.name}·${FACTION_META[inspectedGov.faction].name}` : '空缺'}
                {onInspectOffice && (
                  <button
                    type="button"
                    onClick={() => onInspectOffice(inspectedPf.governorOfficeId!)}
                    className="ml-1 text-[var(--color-cinnabar)] hover:underline cursor-pointer"
                  >
                    调任
                  </button>
                )}
              </span>
            )}
            <span>
              武：{inspectedMil ? `${inspectedMil.name}·${FACTION_META[inspectedMil.faction].name}` : '空缺'}
              {onInspectOffice && (
                <button
                  type="button"
                  onClick={() => onInspectOffice(inspectedPf.militaryOfficeId)}
                  className="ml-1 text-[var(--color-cinnabar)] hover:underline cursor-pointer"
                >
                  调任
                </button>
              )}
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-[var(--color-paper)]/70 border border-[rgba(31,28,24,0.1)] px-4 py-2 text-xs text-[var(--color-ink-muted)]">
          将鼠标移至或点击地图上任意二级政区（府 / 州 / 边地军），可实时查看该区田赋、民心、治安、流民、分防兵额与文武长官。
        </div>
      )}

      {/* 下钻详情：版籍列辖县与县官，战守列据点边备实况 */}
      {viewMode === 'census' && focus.kind === 'prefecture' && drilledCounties.length > 0 && (
        <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] px-4 py-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--color-ink-soft)] mb-1.5">
            <strong className="font-serif text-[var(--color-ink)]">
              {state.daos[focus.daoId]?.name ?? ''} · {state.prefectures[focus.pfId]?.name ?? ''} 辖县详目
            </strong>
            <span>共 {drilledCounties.length} 县/寨堡</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-1 text-[11px]">
            {drilledCounties.map((c) => {
              const isFort = c.type === '寨' || c.type === '堡';
              const officer = countyOfficerName(c.id, isFort ? 'marshal' : 'magistrate');
              return (
                <div key={c.id} className="flex items-baseline justify-between gap-2 border-b border-dashed border-[rgba(31,28,24,0.1)] py-0.5">
                  <span className="font-serif text-[var(--color-ink)]">{c.name}</span>
                  <span className="font-mono tabular-nums text-[var(--color-ink-soft)]">
                    赋{c.tax} · {officer ? `${isFort ? '寨' : '令'}${officer}` : '阙'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'war' && drilledZone && (
        <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] px-4 py-2.5 text-xs text-[var(--color-ink-soft)] flex flex-wrap items-center gap-x-5 gap-y-1">
          <strong className="font-serif text-[var(--color-ink)]">{drilledZone.name} · {drilledZone.tierLabel}</strong>
          <span>部族：{state.frontiers[drilledZone.factionId]?.name ?? '该族'}</span>
          <span>态势：{zoneStatusLabel[drilledZone.status] ?? '态势未详'}</span>
          <span>攻取：{difficultyLabelOf(drilledZone.difficulty)}</span>
          <span>守敌：约{enemyTroopsEstimate(drilledZone.enemyTroops)}</span>
          <span>部众：约{enemyPopulationEstimate(drilledZone.population)}</span>
          <span>地望：{drilledZone.locationNote}</span>
        </div>
      )}

    </div>
  );
};
