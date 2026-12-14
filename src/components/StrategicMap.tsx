import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FACTION_META, GREAT_WALL_PASS_ZONE_TEMPLATE, getQualitativeMorale, getQualitativeSecurity, getQualitativeArmyMorale, getShortMoraleLabel } from '../core/data/staticData';
import { displayStationedTroops } from '../core/data/prefectureTroops';
import { hasTerritory, isZoneInEmpire, isZoneReachable, ZONE_TERRITORY_SPECS } from '../core/data/zoneAdjacency';
import {
  MapPt,
  ZONE_COORDS,
  fractureEdge,
  fractureClosedLoop,
  buildClosedPolygonFromEdges,
  buildOpenPolylineFromEdges,
  buildZoneTerritoryPaths,
  mapHash,
  buildCountyCells,
} from '../core/data/mapGeometry';
import { DaoId, FrontierFactionId, FrontierZone, GameState } from '../core/types/game';
import { formatSilver } from '../core/engine/economyScale';
import { MemoTarget } from '../core/engine/memoNotes';
import { MemoBadge } from './MemoBadge';
import { GREAT_WALL_SEGMENT_ORDER, getGreatWallState } from '../core/engine/greatWallSystem';

interface StrategicMapProps {
  state: GameState;
  selectedDaoId: DaoId | null;
  selectedPrefectureId?: string | null;
  selectedZoneId: string | null;
  onSelectDao: (daoId: DaoId) => void;
  onSelectPrefecture?: (prefectureId: string, daoId: DaoId) => void;
  onSelectZone: (zone: FrontierZone) => void;
  onInspectOffice?: (officeId: string) => void;
  /** 2026-12-05 御览备忘角标：批注系于二级政区 */
  onOpenMemo?: (target: MemoTarget) => void;
}

type Pt = MapPt;
type RiverNode = readonly [number, number, number]; // [x, y, halfWidth]

/** v2.3 舆图视图模式：总览（全要素）/ 版籍（民政县界）/ 战守（边备战线） */
type MapViewMode = 'overview' | 'census' | 'war';
type MapFocus =
  | { kind: 'all' }
  | { kind: 'dao'; daoId: DaoId }
  | { kind: 'prefecture'; pfId: string; daoId: DaoId }
  | { kind: 'zone'; zoneId: string };

const MAP_VIEW_MODES: ReadonlyArray<{ id: MapViewMode; label: string; hint: string }> = [
  { id: 'overview', label: '总览舆图', hint: '全要素并陈，纵览七道与三方边疆' },
  { id: 'census', label: '版籍舆图', hint: '点选府州放大，尽览辖内县界与田赋民情' },
  { id: 'war', label: '战守舆图', hint: '突出长城关隘、边军分防与进军战线' },
];

/** 各视图内嵌凡例项（label + 图元种类），随视图切换，避免全要素堆叠。 */
type LegendKind = 'swatch' | 'line' | 'dot' | 'oval' | 'diamond' | 'wave' | 'mountain' | 'hatch';
interface LegendItem { label: string; kind: LegendKind; color?: string }
const MAP_LEGENDS: Record<MapViewMode, LegendItem[]> = {
  overview: [
    { label: '京师 / 治所', kind: 'diamond', color: '#9E2A2B' },
    { label: '七道竖牌', kind: 'oval' },
    { label: '府州军界', kind: 'line', color: '#54483A' },
    { label: '江河湖海', kind: 'wave' },
    { label: '九边长城', kind: 'line', color: '#584836' },
    { label: '笔架叠峰', kind: 'mountain' },
    { label: '未通之地', kind: 'swatch', color: 'rgba(120,116,104,0.18)' },
    { label: '敌境 / 新附', kind: 'swatch', color: 'rgba(146,96,58,0.26)' },
  ],
  census: [
    { label: '府州军界', kind: 'line', color: '#54483A' },
    { label: '县级政区界', kind: 'hatch', color: '#8A6A3C' },
    { label: '县治点', kind: 'dot', color: '#9E2A2B' },
    { label: '附郭 / 高赋县', kind: 'dot', color: '#8A6A3C' },
    { label: '田赋 / 民情小注', kind: 'mountain' },
    { label: '江河湖海', kind: 'wave' },
    { label: '本道治所', kind: 'oval' },
  ],
  war: [
    { label: '九边锯齿长城', kind: 'line', color: '#584836' },
    { label: '玄朔关 / 隘口', kind: 'diamond', color: '#2B5B4E' },
    { label: '边军据点', kind: 'dot', color: '#4F483E' },
    { label: '交战 / 陷落', kind: 'dot', color: '#9E2A2B' },
    { label: '羁縻 / 新附', kind: 'dot', color: '#2B5B4E' },
    { label: '进军路线', kind: 'line', color: '#9E2A2B' },
    { label: '域外未通之地', kind: 'swatch', color: 'rgba(120,116,104,0.18)' },
  ],
};

/**
 * v2.5 图层语义分层：宣纸底图恒显，民政 civil 与军政 military 按视图主次显隐。
 * 府州多边形始终全显作空间定位，只淡化其附属指标，避免战守视图失去坐标感。
 */
type SemanticLayer = 'civil' | 'military';
const LAYER_OPACITY: Record<MapViewMode, Record<SemanticLayer, number>> = {
  overview: { civil: 1, military: 1 },
  census: { civil: 1, military: 0.14 },
  war: { civil: 0.14, military: 1 },
};
const MOUNTAIN_OPACITY: Record<MapViewMode, number> = {
  overview: 1,
  census: 0.45,
  war: 0.28,
};

/** 下钻缩放补偿：zoom 为相对全域的倍率，收敛系数让文字/线宽在屏幕上保持可读。 */
function inkCompensation(animatedVb: string): number {
  const parts = animatedVb.split(' ').map(Number);
  const w = parts[2] || 1080;
  return Math.min(1, 2 / (1080 / w));
}

/** 单个视图的 SVG viewBox（下钻时放大到目标矩形，留 6% 页边）。 */
function focusViewBox(focus: MapFocus, state: GameState): string {
  if (focus.kind === 'all') return '0 0 1080 680';
  if (focus.kind === 'dao') {
    const meta = DAO_OUTLINE_META[focus.daoId];
    if (!meta) return '0 0 1080 680';
    const x = meta.ovalX - 118;
    const y = meta.ovalY - 92;
    return `${x} ${y} 236 184`;
  }
  if (focus.kind === 'prefecture') {
    const spec = PREFECTURE_SPECS.find((s) => s.id === focus.pfId);
    if (!spec) return '0 0 1080 680';
    return `${spec.cx - 52} ${spec.cy - 42} 104 84`;
  }
  const coord = ZONE_COORDS[focus.zoneId];
  if (!coord) return '0 0 1080 680';
  return `${coord.x - 96} ${coord.y - 76} 192 152`;
}

function viewBoxCenter(vb: string): [number, number, number, number] {
  const [x, y, w, h] = vb.split(' ').map(Number);
  return [x, y, w, h];
}

/**
 * 复杂曲折折线变宽河道生成器：
 * 先对河道中轴做 3 层确定性曲折细分（河口末端渐变平缓以严密锚定海岸线），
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

  return { baseLine, crenellationPath, wallBandPath, towers };
}

// ============================================================================
// 共享拓扑节点与 3 层高曲折分形边库（画布 1080 x 680，7道 + 25府州军 + 域外大陆严密共边）
// ============================================================================

// --- 核心顶点 ---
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

// 东北与西南域外非大靖大陆接点
const NE_COAST_TOP: Pt = [1012, 12];
const NE_DIV_TOP: Pt = [838, 22];
const SW_COAST_BOT: Pt = [408, 668];

// --- 预生成所有 3 层高曲折规范边（折线复杂程度为原先 2 倍，共享边严格零缝隙） ---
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

  // --- 域外非大靖大陆复杂折线多边形（东北辽海荒原 / 北狄大漠 / 西戎高原 / 西南蛮荒山原） ---
  // 东北域外海岸线（由朔方东北角延展至图框右上，岬角海湾交错）
  ne_coast_outer: fractureEdge(
    [S_NE, [798, 144], [826, 152], [860, 120], [894, 128], [924, 92], [954, 98], [978, 56], NE_COAST_TOP],
    201,
    0.32,
    3
  ),
  // 北狄与东北辽海荒原分界
  ne_steppe_div: fractureEdge([S_NE, [796, 118], [834, 72], NE_DIV_TOP], 202, 0.28, 3),
  // 东北辽海荒原北缘
  ne_north_edge: fractureEdge([NE_DIV_TOP, [926, 16], NE_COAST_TOP], 203, 0.22, 3),
  // 北狄境外大漠草原外廓（西→北→东）
  beidi_outer: fractureEdge(
    [H_W_N, [224, 142], [250, 92], [268, 34], [386, 20], [546, 18], [708, 22], NE_DIV_TOP],
    204,
    0.3,
    3
  ),
  // 西戎陇右高原外廓（南→西→北）
  xirong_outer: fractureEdge(
    [H_SW, [146, 326], [82, 314], [24, 276], [18, 204], [24, 126], [84, 92], [166, 112], [206, 148], H_W_N],
    205,
    0.3,
    3
  ),
  // 南溟海西岸（承平/泰宁交界南延至底框的复杂半岛海岸线）
  sw_sea_coast: fractureEdge(
    [C_T_S, [414, 598], [428, 622], [404, 646], SW_COAST_BOT],
    206,
    0.32,
    3
  ),
  // 西南蛮荒山原外廓（承平西南疆向外延伸的复杂多边形大陆板块）
  sw_wild_outer: fractureEdge(
    [
      H_SW,
      [142, 328],
      [76, 324],
      [26, 364],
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
    0.32,
    3
  ),
  // 西南蛮荒内部山岭折线分区（增强西南非地图区域多边形层次）
  sw_wild_ridge_a: fractureEdge([[26, 480], [92, 466], [148, 452]], 208, 0.28, 3),
  sw_wild_ridge_b: fractureEdge([[174, 656], [204, 610], C_SW_MID], 209, 0.28, 3),
  // 东北荒原内部折线分区
  ne_wild_ridge: fractureEdge([[834, 72], [898, 64], [954, 98]], 210, 0.28, 3),
};

// --- 25 个二级地块（府 / 州 / 军）几何与严格错开的竖排标签中心 ---
interface PrefectureGeoSpec {
  id: string;
  daoId: DaoId;
  edges: Array<{ pts: readonly Pt[]; reverse?: boolean }>;
  cx: number;
  cy: number;
  tint: string;
}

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

// --- 七道外廓与错位竖排椭圆道牌位置 ---
const DAO_OUTLINE_META: Record<
  DaoId,
  {
    edges: Array<{ pts: readonly Pt[]; reverse?: boolean }>;
    ovalX: number;
    ovalY: number;
  }
> = {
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
interface MingMountainChain {
  name?: string;
  labelPos?: Pt;
  peaks: Array<{ x: number; y: number; w: number; h: number }>;
}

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

/**
 * 通用古地图竖排文字组件（逐字精确纵排，支持柔和宣纸护边确保压线亦清晰）
 */
function VerticalText({
  x,
  y,
  text,
  fontSize = 9.5,
  step,
  fill = '#2B241C',
  fontWeight = '500',
  italic = false,
  halo = false,
  anchorTop = false,
}: {
  x: number;
  y: number;
  text: string;
  fontSize?: number;
  step?: number;
  fill?: string;
  fontWeight?: string | number;
  italic?: boolean;
  halo?: boolean;
  anchorTop?: boolean;
}) {
  const chars = Array.from(text);
  const charStep = step ?? fontSize + 1.4;
  const startY = anchorTop
    ? y + fontSize * 0.85
    : y - ((chars.length - 1) * charStep) / 2 + fontSize * 0.36;

  return (
    <g>
      {chars.map((ch, idx) => (
        <text
          key={idx}
          x={x}
          y={startY + idx * charStep}
          textAnchor="middle"
          fontSize={fontSize}
          fontWeight={fontWeight}
          fill={fill}
          className={`font-serif ${italic ? 'italic' : ''}`}
          style={
            halo
              ? {
                  paintOrder: 'stroke',
                  stroke: 'rgba(245, 238, 222, 0.78)',
                  strokeWidth: 2.2,
                  strokeLinejoin: 'round',
                }
              : undefined
          }
        >
          {ch}
        </text>
      ))}
    </g>
  );
}

function MingMountainGroup({ chain }: { chain: MingMountainChain }) {
  return (
    <g className="pointer-events-none">
      {chain.peaks.map((pk, idx) => {
        const hw = pk.w / 2;
        const baseY = pk.y + pk.h * 0.34;
        const topY = pk.y - pk.h * 0.72;
        const shLY = pk.y - pk.h * 0.24;
        const shRY = pk.y - pk.h * 0.18;
        const silhouette = [
          `M ${(pk.x - hw).toFixed(1)} ${baseY.toFixed(1)}`,
          `C ${(pk.x - hw * 0.82).toFixed(1)} ${(shLY + 2).toFixed(1)}, ${(pk.x - hw * 0.56).toFixed(1)} ${shLY.toFixed(1)}, ${(pk.x - hw * 0.42).toFixed(1)} ${(shLY + 3).toFixed(1)}`,
          `C ${(pk.x - hw * 0.22).toFixed(1)} ${(topY + pk.h * 0.36).toFixed(1)}, ${(pk.x - hw * 0.12).toFixed(1)} ${topY.toFixed(1)}, ${pk.x.toFixed(1)} ${topY.toFixed(1)}`,
          `C ${(pk.x + hw * 0.14).toFixed(1)} ${topY.toFixed(1)}, ${(pk.x + hw * 0.24).toFixed(1)} ${(topY + pk.h * 0.4).toFixed(1)}, ${(pk.x + hw * 0.44).toFixed(1)} ${(shRY + 2).toFixed(1)}`,
          `C ${(pk.x + hw * 0.62).toFixed(1)} ${shRY.toFixed(1)}, ${(pk.x + hw * 0.84).toFixed(1)} ${(shRY + 3).toFixed(1)}, ${(pk.x + hw).toFixed(1)} ${baseY.toFixed(1)}`,
        ].join(' ');

        return (
          <g key={idx}>
            <path d={`${silhouette} Z`} fill="rgba(124, 122, 98, 0.10)" />
            <path
              d={`M ${pk.x.toFixed(1)} ${topY.toFixed(1)} Q ${(pk.x + hw * 0.12).toFixed(1)} ${(pk.y + 1).toFixed(1)} ${(pk.x + hw * 0.18).toFixed(1)} ${baseY.toFixed(1)} L ${(pk.x + hw).toFixed(1)} ${baseY.toFixed(1)} C ${(pk.x + hw * 0.84).toFixed(1)} ${(shRY + 3).toFixed(1)}, ${(pk.x + hw * 0.62).toFixed(1)} ${shRY.toFixed(1)}, ${(pk.x + hw * 0.44).toFixed(1)} ${(shRY + 2).toFixed(1)} C ${(pk.x + hw * 0.24).toFixed(1)} ${(topY + pk.h * 0.4).toFixed(1)}, ${(pk.x + hw * 0.14).toFixed(1)} ${topY.toFixed(1)}, ${pk.x.toFixed(1)} ${topY.toFixed(1)} Z`}
              fill="rgba(104, 94, 76, 0.08)"
            />
            <path
              d={silhouette}
              fill="none"
              stroke="rgba(98, 86, 68, 0.24)"
              strokeWidth="0.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={`M ${pk.x.toFixed(1)} ${(topY + 1.5).toFixed(1)} Q ${(pk.x + hw * 0.1).toFixed(1)} ${(pk.y + 1).toFixed(1)} ${(pk.x + hw * 0.16).toFixed(1)} ${baseY.toFixed(1)} M ${(pk.x - hw * 0.46).toFixed(1)} ${(shLY + 3).toFixed(1)} Q ${(pk.x - hw * 0.36).toFixed(1)} ${(pk.y + 2).toFixed(1)} ${(pk.x - hw * 0.32).toFixed(1)} ${baseY.toFixed(1)} M ${(pk.x + hw * 0.48).toFixed(1)} ${(shRY + 3).toFixed(1)} Q ${(pk.x + hw * 0.56).toFixed(1)} ${(pk.y + 2).toFixed(1)} ${(pk.x + hw * 0.6).toFixed(1)} ${baseY.toFixed(1)}`}
              fill="none"
              stroke="rgba(98, 86, 68, 0.15)"
              strokeWidth="0.55"
              strokeLinecap="round"
            />
          </g>
        );
      })}
      {chain.name && chain.labelPos && (
        <VerticalText
          x={chain.labelPos[0]}
          y={chain.labelPos[1]}
          text={chain.name}
          fontSize={8.5}
          step={9.6}
          fill="rgba(92, 80, 62, 0.56)"
          halo
        />
      )}
    </g>
  );
}

/**
 * 明代竖排椭圆框道名牌
 */
function VerticalOvalCartouche({
  x,
  y,
  name,
  isCapitalDao,
  isSelected,
  scale = 1,
}: {
  x: number;
  y: number;
  name: string;
  isCapitalDao: boolean;
  isSelected: boolean;
  scale?: number;
}) {
  const chars = Array.from(name);
  const ry = (Math.max(22, chars.length * 8.2 + 3)) * scale;
  const rx = 11.5 * scale;
  const strokeColor = isSelected ? '#9E2A2B' : isCapitalDao ? '#8E2F2B' : '#4C4236';
  const textColor = isSelected ? '#9E2A2B' : isCapitalDao ? '#8E2F2B' : '#1F1C18';
  const charStep = 13 * scale;
  const startY = y - ((chars.length - 1) * charStep) / 2 + 4 * scale;

  return (
    <g>
      <ellipse
        cx={x}
        cy={y}
        rx={rx}
        ry={ry}
        fill={isSelected ? '#FCF5EC' : '#FAF5E8'}
        stroke={strokeColor}
        strokeWidth={(isSelected ? 1.65 : isCapitalDao ? 1.3 : 1.05) * scale}
      />
      {(isCapitalDao || isSelected) && (
        <ellipse
          cx={x}
          cy={y}
          rx={rx - 2.1 * scale}
          ry={ry - 2.3 * scale}
          fill="none"
          stroke={strokeColor}
          strokeWidth={0.55 * scale}
          strokeOpacity="0.72"
        />
      )}
      {chars.map((ch, idx) => (
        <text
          key={idx}
          x={x}
          y={startY + idx * charStep}
          textAnchor="middle"
          fontSize={11 * scale}
          fontWeight="700"
          fill={textColor}
          className="font-serif"
        >
          {ch}
        </text>
      ))}
    </g>
  );
}

interface PrefectureMetrics {
  id: string;
  name: string;
  type: string;
  daoId: DaoId;
  isMilitaryZone: boolean;
  countyCount: number;
  taxTotal: number;
  avgMorale: number;
  avgSecurity: number;
  avgHiddenPct: number;
  refugees: number;
  garrisonShare: number;
  armyMorale: number;
  fortification: number;
  statRow1Label: string;
  statRow1Val: string;
  statRow2Label: string;
  statRow2Val: string;
  alertLow: boolean;
  occupiedBy?: FrontierFactionId | null;
  isSeat: boolean;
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
  onOpenMemo,
}) => {
  const [hoveredPfId, setHoveredPfId] = useState<string | null>(null);
  const [localSelectedPfId, setLocalSelectedPfId] = useState<string | null>(null);
  const [showDaoCartouches, setShowDaoCartouches] = useState<boolean>(true);
  // v2.3 视图与下钻
  const [viewMode, setViewMode] = useState<MapViewMode>('overview');
  const [focus, setFocus] = useState<MapFocus>({ kind: 'all' });
  const [legendOpen, setLegendOpen] = useState<boolean>(true);
  const [animatedVb, setAnimatedVb] = useState<string>('0 0 1080 680');
  const vbAnimRef = useRef<number | null>(null);

  // v2.5：视图分层与下钻字号补偿。ink 随 viewBox 动画连续收敛，避免放大后文字爆量。
  const layerOpacity = LAYER_OPACITY[viewMode];
  const mountainOpacity = MOUNTAIN_OPACITY[viewMode];
  const ink = inkCompensation(animatedVb);
  const fs = (base: number) => Number((base * ink).toFixed(2));
  const vbOrigin = animatedVb.split(' ').map(Number);
  // v2.5：分级标签——下钻后只留该层级该看的注记，不再把全域标签硬塞进局部视野。
  const showStatLabels = focus.kind === 'all' || focus.kind === 'dao';
  const showWaterLabels = focus.kind === 'all';
  const showZoneLabels = focus.kind === 'all' || focus.kind === 'zone';
  const showDaoLabels = focus.kind === 'all' || focus.kind === 'dao';
  const vbFromRef = useRef<string>('0 0 1080 680');

  const targetVb = focusViewBox(focus, state);
  useEffect(() => {
    if (vbAnimRef.current !== null) window.clearTimeout(vbAnimRef.current);
    const from = vbFromRef.current;
    const [ax, ay, aw, ah] = viewBoxCenter(from);
    const [bx, by, bw, bh] = viewBoxCenter(targetVb);
    if (from === targetVb) {
      setAnimatedVb(targetVb);
      return;
    }
    const started = performance.now();
    const duration = 280;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const v = [ax + (bx - ax) * e, ay + (by - ay) * e, aw + (bw - aw) * e, ah + (bh - ah) * e]
        .map((n) => Number(n.toFixed(2)))
        .join(' ');
      setAnimatedVb(v);
      if (t < 1) vbAnimRef.current = window.setTimeout(() => tick(performance.now()), 16);
      else vbFromRef.current = targetVb;
    };
    vbAnimRef.current = window.setTimeout(() => tick(performance.now()), 16);
    return () => {
      if (vbAnimRef.current !== null) window.clearTimeout(vbAnimRef.current);
    };
  }, [targetVb]);

  // v2.3 完整县界：按府切分共享边县界，仅在版籍视图府级放大时绘制。
  const countyGeometry = useMemo(() => {
    const grouped: Record<string, typeof state.counties[string][]> = {};
    Object.values(state.counties).forEach((c) => {
      (grouped[c.prefectureId] ||= []).push(c);
    });
    const result: Record<string, Array<{ id: string; name: string; tax: number; type: string; path: string; cx: number; cy: number }>> = {};
    PREFECTURE_SPECS.forEach((spec) => {
      const cs = grouped[spec.id] ?? [];
      if (cs.length === 0) return;
      const ids = cs.map((c) => c.id);
      const { paths, anchors } = buildCountyCells(
        spec.edges,
        ids,
        mapHash(`county_${spec.id}`),
        (pts, seed) => fractureEdge(pts, seed, 0.12, 2)
      );
      result[spec.id] = cs.map((c) => {
        const anchor = anchors[c.id] ?? [spec.cx, spec.cy];
        return {
          id: c.id,
          name: c.name,
          tax: c.taxBase,
          type: c.type,
          path: paths[c.id] ?? '',
          cx: anchor[0],
          cy: anchor[1],
        };
      });
    });
    return result;
  }, [state.counties]);

  const activePfId = selectedPrefectureId ?? localSelectedPfId;
  const inspectedPfId = hoveredPfId ?? activePfId;
  const zones = Object.values(state.frontierZones);
  const wall = getGreatWallState(state);

  // 计算 25 个二级地块（府 / 州 / 军）的实时数值指标
  const prefectureMetrics = useMemo(() => {
    const map: Record<string, PrefectureMetrics> = {};
    const counties = Object.values(state.counties);

    const daoMilCounts: Record<string, number> = {};
    const daoPfCounts: Record<string, number> = {};
    Object.values(state.prefectures).forEach((p) => {
      if (p.isJimi) return;
      daoPfCounts[p.daoId] = (daoPfCounts[p.daoId] ?? 0) + 1;
      if (p.isMilitaryZone) {
        daoMilCounts[p.daoId] = (daoMilCounts[p.daoId] ?? 0) + 1;
      }
    });

    Object.values(state.prefectures).forEach((pf) => {
      if (pf.isJimi) return;
      const dao = state.daos[pf.daoId as DaoId];
      const subCounties = counties.filter((c) => c.prefectureId === pf.id);
      const count = subCounties.length || 1;
      const taxTotal = subCounties.reduce((s, c) => s + c.taxBase, 0);
      const avgMorale = Math.round(subCounties.reduce((s, c) => s + c.morale, 0) / count);
      const avgSecurity = Math.round(subCounties.reduce((s, c) => s + c.security, 0) / count);
      const avgHiddenPct = Math.round(
        (subCounties.reduce((s, c) => s + c.hiddenLandRate, 0) / count) * 100
      );
      const refugees = subCounties.reduce((s, c) => s + c.refugees, 0);

      const milCount = daoMilCounts[pf.daoId] ?? 0;
      const pfCount = daoPfCounts[pf.daoId] ?? 1;
      // 2026-12-11：分防兵额按道兵额派生显示，兵籍归道、分驻州府（旧档缺字段时仍走旧公式）
      const garrisonShare = displayStationedTroops(pf, dao, milCount, pfCount);

      map[pf.id] = {
        id: pf.id,
        name: pf.name,
        type: pf.type,
        daoId: pf.daoId as DaoId,
        isMilitaryZone: pf.isMilitaryZone,
        countyCount: subCounties.length,
        taxTotal,
        avgMorale,
        avgSecurity,
        avgHiddenPct,
        refugees,
        garrisonShare,
        armyMorale: dao.armyMorale,
        fortification: dao.fortification,
        statRow1Label: pf.isMilitaryZone ? '戍' : '赋',
        statRow1Val: pf.isMilitaryZone ? `${garrisonShare.toLocaleString()}人` : `${taxTotal}`,
        statRow2Label: pf.isMilitaryZone ? '城' : '民',
        statRow2Val: pf.isMilitaryZone ? `${dao.fortification}` : getShortMoraleLabel(avgMorale),
        alertLow: pf.isMilitaryZone ? dao.fortification < 55 : avgMorale < 50,
        occupiedBy: pf.occupiedBy ?? null,
        isSeat: (dao.seatPfId ?? dao.originalSeatPfId) === pf.id,
      };
    });
    return map;
  }, [state.counties, state.daos, state.prefectures]);

  // 预计算 3 层复杂折线多边形、域外大陆板块、海岸线、湖岛、长城与 3 层曲折河流
  const geometry = useMemo(() => {
    const pfPaths: Record<string, string> = {};
    PREFECTURE_SPECS.forEach((spec) => {
      pfPaths[spec.id] = buildClosedPolygonFromEdges(spec.edges);
    });

    const daoPaths = {} as Record<DaoId, string>;
    (Object.keys(DAO_OUTLINE_META) as DaoId[]).forEach((id) => {
      daoPaths[id] = buildClosedPolygonFromEdges(DAO_OUTLINE_META[id].edges);
    });

    // 海域沿东北域外海岸 -> 七道东岸 -> 南溟西岸一路严密贴合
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

    // 域外四大复杂多边形区域（与大靖疆界严密共边零缝隙）
    const beidiPath = buildClosedPolygonFromEdges([
      { pts: EDGES.beidi_outer },
      { pts: EDGES.ne_steppe_div, reverse: true },
      { pts: EDGES.sn_e, reverse: true },
      { pts: EDGES.sn_m, reverse: true },
      { pts: EDGES.sn_w, reverse: true },
      { pts: EDGES.hn_e, reverse: true },
      { pts: EDGES.hn_w, reverse: true },
    ]);

    const neWildPath = buildClosedPolygonFromEdges([
      { pts: EDGES.ne_steppe_div },
      { pts: EDGES.ne_north_edge },
      { pts: EDGES.ne_coast_outer, reverse: true },
    ]);

    const xirongPath = buildClosedPolygonFromEdges([
      { pts: EDGES.xirong_outer },
      { pts: EDGES.hw_n, reverse: true },
      { pts: EDGES.hw_s, reverse: true },
    ]);

    const swWildPath = buildClosedPolygonFromEdges([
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

    // 域外两族领地拼图（v2.3）：按 ZONE_ADJACENCY 拓扑选种子，Voronoi 共享边切成连片区块。
    // 每条共享边只分形一次、两侧反向引用，故零缝隙；只用局部确定性 RNG，不消费主 RNG。
    const zoneTerritoryPaths = buildZoneTerritoryPaths(
      (pts, seed) => fractureEdge(pts, seed, 0.16, 2) as readonly MapPt[]
    );

    // 复杂折线海岛与湖泊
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

    // 明代锯齿长城严格沿 3 层分形北疆走向
    const wallPolyline: Pt[] = [
      ...EDGES.hw_s,
      ...EDGES.hw_n.slice(1),
      ...EDGES.hn_w.slice(1),
      ...EDGES.hn_e.slice(1),
      ...EDGES.sn_w.slice(1),
      ...EDGES.sn_m.slice(1),
      ...EDGES.sn_e.slice(1),
    ];
    const greatWall = buildMingGreatWall(wallPolyline);

    // 复杂曲折变宽江河水系（3 层分形中轴 + 岸礁微折 + 精确入海口对齐）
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

    return {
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
      greatWall,
      rivers: [canghe, luoshui, lanjiang, jiashui, xiangshui, xuanhe],
    };
  }, []);

  const handleClickPrefecture = (pfId: string, daoId: DaoId) => {
    setLocalSelectedPfId(pfId);
    onSelectDao(daoId);
    onSelectPrefecture?.(pfId, daoId);
    // 版籍视图：点选府州即下钻到该府，展开完整县界；其余视图保留既有点选联动。
    if (viewMode === 'census') setFocus({ kind: 'prefecture', pfId, daoId });
  };

  const handleSelectDaoPin = (daoId: DaoId) => {
    onSelectDao(daoId);
    if (viewMode === 'census') setFocus({ kind: 'dao', daoId });
  };

  const handleSelectZonePin = (z: FrontierZone) => {
    onSelectZone(z);
    if (viewMode === 'war' && ZONE_COORDS[z.id]) setFocus({ kind: 'zone', zoneId: z.id });
  };

  const handleViewMode = (mode: MapViewMode) => {
    setViewMode(mode);
    setFocus({ kind: 'all' });
    vbFromRef.current = targetVb;
  };

  const handleResetView = () => {
    setFocus({ kind: 'all' });
    setLocalSelectedPfId(null);
  };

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

  // v2.5 下钻详情：县官槽位 ID 与 simulation.countySeatOfficeId 同规则，只读不改状态。
  const countyOfficerName = (countyId: string, seat: 'magistrate' | 'marshal'): string | null => {
    const oid = seat === 'marshal' ? `county:${countyId}:marshal` : `county:${countyId}`;
    const holderId = state.localOffices[oid]?.holderId;
    return holderId ? state.officials[holderId]?.name ?? null : null;
  };
  const drilledCounties = focus.kind === 'prefecture' ? (countyGeometry[focus.pfId] ?? []) : [];
  const drilledZone = focus.kind === 'zone' ? state.frontierZones[focus.zoneId] : null;
  const zoneStatusLabel: Record<string, string> = {
    hostile: '敌对', raided: '侵扰', jimi: '羁縻', annexed: '新附', pacified: '平定',
  };

  return (
    <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-4 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-serif text-base font-bold text-[var(--color-ink)]">九州七道二十五府州军舆图</h3>
          <p className="text-xs text-[var(--color-ink-muted)]">
            {MAP_VIEW_MODES.find((m) => m.id === viewMode)?.hint}　·　点选政区/据点可下钻详察，凡例可随时收起
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-ink-soft)]">
          <span aria-hidden="true">·</span>
          <span>
            北狄：<strong className={state.frontiers.beidi.threatLevel >= 4 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>
              {state.frontiers.beidi.threatLabels[state.frontiers.beidi.threatLevel - 1]}（{state.frontiers.beidi.threatLevel}阶）
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            西戎：<strong className={state.frontiers.xirong.threatLevel >= 4 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>
              {state.frontiers.xirong.threatLabels[state.frontiers.xirong.threatLevel - 1]}（{state.frontiers.xirong.threatLevel}阶）
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            南蛮：<strong className={state.frontiers.nanman.threatLevel >= 4 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>
              {state.frontiers.nanman.threatLabels[state.frontiers.nanman.threatLevel - 1]}（{state.frontiers.nanman.threatLevel}阶）
            </strong>
          </span>
        </div>
      </div>

      {/* v2.3 视图切换行（tab-bar 紧跟抬头之下）与下钻返回、道牌开关 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[rgba(31,28,24,0.12)] py-1.5">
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
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {focus.kind !== 'all' && (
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
        <svg
          viewBox={animatedVb}
          className="w-full h-auto min-w-[780px] select-none bg-[#EDE5D4] border border-[rgba(31,28,24,0.22)] transition-[view-box] duration-200"
          role="img"
          aria-label="明代全竖排古舆图风格七道二十五府州军与三方边疆战略图"
        >
          <defs>
            {/* 计里画方宣纸暗格 */}
            <pattern id="mapGrid" width="54" height="54" patternUnits="userSpaceOnUse">
              <path d="M 54 0 L 0 0 0 54" fill="none" stroke="rgba(46,38,28,0.042)" strokeWidth="0.9" />
            </pattern>
            {/* 明代木刻海波水纹 */}
            <pattern id="mingSeaWaves" width="44" height="16" patternUnits="userSpaceOnUse">
              <path
                d="M 0 8 Q 5.5 4.5 11 8 T 22 8 T 33 8 T 44 8"
                fill="none"
                stroke="rgba(76, 104, 96, 0.14)"
                strokeWidth="0.75"
              />
            </pattern>
            {/* 选中二级地块淡朱砂斜纹 */}
            <pattern id="selectedHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(158,42,43,0.13)" strokeWidth="1.15" />
            </pattern>
            {/* 出征朱红箭矢 */}
            <marker id="campaignArrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
              <path d="M 0 1 L 8 4.5 L 0 8 z" fill="#9E2A2B" />
            </marker>
            {/* 淡雅青灰海域底色（近岸至河口保持 #DCE3DC 零接缝融海） */}
            <linearGradient id="seaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#DCE3DC" />
              <stop offset="76%" stopColor="#DCE3DC" />
              <stop offset="100%" stopColor="#CEDAD2" />
            </linearGradient>
            <clipPath id="seaClip">
              <path d={geometry.seaPath} />
            </clipPath>
          </defs>

          {/* 宣纸底图与计里画方 */}
          <rect width="1080" height="680" fill="#EDE5D4" />
          <rect width="1080" height="680" fill="url(#mapGrid)" />

          {/* === 东海与南海水域底色与明代水波纹 === */}
          <path d={geometry.seaPath} fill="url(#seaGrad)" />
          <path d={geometry.seaPath} fill="url(#mingSeaWaves)" />
          <g clipPath="url(#seaClip)" className="pointer-events-none">
            {geometry.coastSegments.map((seg, i) => (
              <g key={i}>
                <path d={seg} fill="none" stroke="rgba(76, 104, 96, 0.14)" strokeWidth="14" strokeLinejoin="round" />
                <path d={seg} fill="none" stroke="rgba(76, 104, 96, 0.18)" strokeWidth="5.5" strokeLinejoin="round" />
              </g>
            ))}
          </g>

          {/* 东海外海复杂折线岛屿与全竖排海名 */}
          <g className="pointer-events-none">
            {geometry.islands.map((isl, idx) => (
              <path
                key={idx}
                d={isl}
                fill="#EAE2CF"
                stroke="rgba(82, 102, 94, 0.38)"
                strokeWidth="0.9"
                strokeLinejoin="miter"
              />
            ))}
            <VerticalText
              x={1004}
              y={356}
              text="沧溟东海"
              fontSize={14.5}
              step={22}
              fill="rgba(72, 98, 90, 0.50)"
            />
            <VerticalText
              x={900}
              y={594}
              text="南溟海"
              fontSize={12}
              step={17}
              fill="rgba(72, 98, 90, 0.48)"
            />
          </g>

          {/* === 域外非大靖大陆复杂折线多边形（北狄大漠 / 东北辽海荒原 / 西戎高原 / 西南蛮荒山原） === */}
          <g className="pointer-events-none">
            <path
              d={geometry.beidiPath}
              fill="rgba(166, 136, 90, 0.085)"
              stroke="rgba(136, 102, 60, 0.28)"
              strokeWidth="0.95"
              strokeDasharray="4.5 3"
              strokeLinejoin="miter"
            />
            <path
              d={geometry.neWildPath}
              fill="rgba(148, 136, 106, 0.095)"
              stroke="rgba(114, 102, 78, 0.28)"
              strokeWidth="0.95"
              strokeDasharray="4 3"
              strokeLinejoin="miter"
            />
            <path
              d={geometry.xirongPath}
              fill="rgba(154, 84, 72, 0.06)"
              stroke="rgba(142, 68, 58, 0.26)"
              strokeWidth="0.95"
              strokeDasharray="4.5 3"
              strokeLinejoin="miter"
            />
            <path
              d={geometry.swWildPath}
              fill="rgba(116, 128, 92, 0.085)"
              stroke="rgba(96, 106, 76, 0.28)"
              strokeWidth="0.95"
              strokeDasharray="4.5 3"
              strokeLinejoin="miter"
            />
            {geometry.swRidgeLines.map((rl, idx) => (
              <path
                key={idx}
                d={rl}
                fill="none"
                stroke="rgba(104, 96, 78, 0.2)"
                strokeWidth="0.75"
                strokeDasharray="3 3"
                strokeLinejoin="miter"
              />
            ))}

            {/* 域外区域全竖排题名（严格错开所有据点与山名） */}
            <VerticalText
              x={278}
              y={74}
              text="北狄大漠草原"
              fontSize={10}
              step={12}
              fontWeight="600"
              fill="rgba(116, 88, 50, 0.72)"
              halo
            />
            <VerticalText
              x={908}
              y={66}
              text="辽海荒原"
              fontSize={9.5}
              step={11.5}
              fontWeight="600"
              fill="rgba(102, 92, 70, 0.66)"
              halo
            />
            <VerticalText
              x={38}
              y={120}
              text="西戎陇右高原"
              fontSize={10}
              step={12}
              fontWeight="600"
              fill="rgba(126, 58, 52, 0.72)"
              halo
            />
            <VerticalText
              x={78}
              y={442}
              text="西南蛮荒山原"
              fontSize={10}
              step={12}
              fontWeight="600"
              fill="rgba(86, 96, 68, 0.72)"
              halo
            />
          </g>

          {/* 2026-12-11：北境只留玄朔关城楼点击入口 + 剩余工期提示；四段进度尺移至枢密院面板。 */}
          {(() => {
            const wallZone = state.frontierZones.bd_wall_pass;
            const lost = wallZone?.status === 'hostile';
            const gateSel = selectedZoneId === 'bd_wall_pass';
            const buildingSeg = GREAT_WALL_SEGMENT_ORDER.find((id) => wall.segments[id].status === 'building');
            const remain = buildingSeg ? Math.max(0, (wall.segments[buildingSeg].dueTurn ?? state.turn) - state.turn) : 0;
            const caption = lost ? '玄朔关陷'
              : buildingSeg ? `尚余${remain}季`
              : wallZone ? '玄朔关' : '玄朔关址';
            return (
              <g
                onClick={() => handleSelectZonePin(wallZone ?? GREAT_WALL_PASS_ZONE_TEMPLATE)}
                className="cursor-pointer"
              >
                <rect
                  x={401} y={105} width={36} height={30}
                  fill={lost ? 'rgba(150,60,48,0.24)' : wallZone ? 'rgba(44,92,74,0.28)' : 'rgba(112,106,94,0.08)'}
                  stroke={gateSel ? 'rgba(158,42,43,0.95)' : lost ? 'rgba(150,60,48,0.85)' : 'rgba(34,72,58,0.78)'}
                  strokeWidth={gateSel ? 2 : 1.2}
                  strokeDasharray={wallZone ? undefined : '4 3'}
                />
                <rect x={406} y={99} width={26} height={7}
                  fill={lost ? 'rgba(150,60,48,0.2)' : 'rgba(44,92,74,0.2)'}
                  stroke={lost ? 'rgba(150,60,48,0.8)' : 'rgba(34,72,58,0.72)'} strokeWidth={1} />
                {[408, 415, 422, 429].map((x) => (
                  <rect key={`gate_crenel_${x}`} x={x} y={96} width={4} height={4}
                    fill={lost ? 'rgba(150,60,48,0.8)' : 'rgba(34,72,58,0.75)'} opacity={wallZone ? 0.85 : 0.45} />
                ))}
                <VerticalText
                  x={419} y={80}
                  text={caption} fontSize={9} step={11} fontWeight="600"
                  fill={lost ? 'rgba(150,60,48,0.92)' : 'rgba(34,72,58,0.86)'}
                  halo
                />
              </g>
            );
          })()}

          {/* === 域外两族领地地块：未通者雾幕无字，接壤者显名可攻，归我者用大靖色 === */}
          {zones.filter((z) => !!ZONE_TERRITORY_SPECS[z.id]).map((z) => {
            const spec = ZONE_TERRITORY_SPECS[z.id];
            const pathD = geometry.zoneTerritoryPaths[z.id];
            if (!pathD || !spec) return null;
            const reachable = isZoneReachable(state, z.id);
            const inEmpire = isZoneInEmpire(z);
            const sel = selectedZoneId === z.id;
            const atWar = state.campaigns.some((c) => c.zoneId === z.id);
            const fill = inEmpire
              ? 'rgba(76, 118, 96, 0.24)'
              : atWar
              ? 'rgba(158, 42, 43, 0.28)'
              : reachable
              ? z.factionId === 'beidi'
                ? 'rgba(146, 96, 58, 0.26)'
                : 'rgba(150, 72, 60, 0.24)'
              : 'rgba(120, 116, 104, 0.10)';
            const stroke = inEmpire
              ? 'rgba(44, 92, 74, 0.72)'
              : reachable
              ? sel ? 'rgba(158, 42, 43, 0.95)' : 'rgba(112, 78, 52, 0.66)'
              : 'rgba(112, 106, 94, 0.32)';
            const ownedPf = Object.values(state.prefectures).find(
              (p) => p.isNewTerritory && (p.name.includes(z.name.slice(0, 2)) || p.id === `pf_new_${z.id}`)
            );
            const label = inEmpire ? (ownedPf?.name ?? z.name) : reachable ? z.name : '';
            return (
              <g
                key={`terr_${z.id}`}
                opacity={layerOpacity.military}
                onClick={reachable ? () => handleSelectZonePin(z) : undefined}
                className={reachable ? 'cursor-pointer' : 'cursor-default'}
              >
                <path
                  d={pathD}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={fs(sel ? 1.7 : 0.9)}
                  strokeDasharray={reachable ? undefined : '3.5 3'}
                  strokeLinejoin="miter"
                />
                {label && showZoneLabels && (
                  <VerticalText
                    x={spec.cx}
                    y={spec.cy - 2}
                    text={label.length > 5 ? label.slice(0, 5) : label}
                    fontSize={fs(8.8)}
                    step={fs(9.6)}
                    fontWeight={inEmpire ? '600' : '500'}
                    fill={inEmpire ? 'rgba(42, 84, 68, 0.88)' : 'rgba(84, 58, 40, 0.82)'}
                    halo
                  />
                )}
                {!reachable && !inEmpire && showZoneLabels && (
                  <VerticalText
                    x={spec.cx}
                    y={spec.cy - 2}
                    text="未通"
                    fontSize={fs(8.6)}
                    step={fs(9.4)}
                    fontWeight="400"
                    fill="rgba(112, 106, 94, 0.55)"
                  />
                )}
                {inEmpire && showZoneLabels && (
                  <VerticalText
                    x={spec.cx + 15}
                    y={spec.cy + 9}
                    text="新附"
                    fontSize={fs(7.8)}
                    step={fs(8.6)}
                    fill="rgba(42, 84, 68, 0.72)"
                  />
                )}
              </g>
            );
          })}

          {/* === 二级地块层：25 个 3 层高曲折、严格咬合的府 / 州 / 军多边形 === */}
          {PREFECTURE_SPECS.map((spec) => {
            const pathD = geometry.pfPaths[spec.id];
            const metrics = prefectureMetrics[spec.id];
            const isPfSelected = activePfId === spec.id;
            const isPfHovered = hoveredPfId === spec.id;
            const isParentDaoSelected = selectedDaoId === spec.daoId;

            return (
              <g
                key={spec.id}
                onClick={() => handleClickPrefecture(spec.id, spec.daoId)}
                onMouseEnter={() => setHoveredPfId(spec.id)}
                onMouseLeave={() => setHoveredPfId(null)}
                className="cursor-pointer"
              >
                <path
                  d={pathD}
                  fill={metrics?.occupiedBy ? '#D9B9B0' : isPfSelected ? '#FCF4E8' : isPfHovered ? '#FAF2E3' : spec.tint}
                  stroke={
                    metrics?.occupiedBy
                      ? '#9E2A2B'
                      : isPfSelected
                      ? '#9E2A2B'
                      : isPfHovered
                      ? '#5A4D3E'
                      : isParentDaoSelected
                      ? 'rgba(130, 56, 48, 0.42)'
                      : 'rgba(84, 72, 58, 0.34)'
                  }
                  strokeWidth={fs(metrics?.occupiedBy ? 1.1 : isPfSelected ? 1.5 : isPfHovered ? 1.15 : 0.75)}
                  strokeDasharray={isPfSelected || isPfHovered ? undefined : '3.5 2.2'}
                  strokeLinejoin="miter"
                  strokeMiterlimit={3}
                  className="transition-colors duration-150"
                />
                {isPfSelected && (
                  <path d={pathD} fill="url(#selectedHatch)" className="pointer-events-none" />
                )}
              </g>
            );
          })}

          {/* === v2.3 版籍视图：府级下钻后展开辖内完整县界（共享边拼图 + 县治点 + 田赋小注） === */}
          {viewMode === 'census' && focus.kind === 'prefecture' &&
            (countyGeometry[focus.pfId] ?? []).map((cty) => {
              const isFort = cty.type === '寨' || cty.type === '堡';
              return (
                <g key={`cty_${cty.id}`} className="cursor-default">
                  <path
                    d={cty.path}
                    fill={isFort ? 'rgba(154,99,36,0.10)' : 'rgba(138,106,60,0.09)'}
                    stroke="rgba(122, 92, 50, 0.66)"
                    strokeWidth={fs(0.85)}
                    strokeLinejoin="miter"
                  />
                  {/* 县治点：附郭/高赋县加深；半径随缩放收敛，避免下钻后变成大圆饼 */}
                  <circle
                    cx={cty.cx}
                    cy={cty.cy}
                    r={fs(cty.tax >= 500 ? 2.6 : 1.9)}
                    fill={cty.tax >= 500 ? '#8A6A3C' : '#9E2A2B'}
                    stroke="#FAF7F0"
                    strokeWidth={fs(0.7)}
                  />
                  <text
                    x={cty.cx + fs(4)}
                    y={cty.cy - fs(1.5)}
                    fontSize={fs(7.4)}
                    fontWeight={cty.tax >= 500 ? '700' : '500'}
                    fill="#4A3B2A"
                    style={{ paintOrder: 'stroke', stroke: 'rgba(250,247,240,0.85)', strokeWidth: fs(1.5), strokeLinejoin: 'round' }}
                  >
                    {cty.name}
                  </text>
                  {!isFort && (
                    <text
                      x={cty.cx + fs(4)}
                      y={cty.cy + fs(6.5)}
                      fontSize={fs(6.2)}
                      fontFamily="var(--font-mono)"
                      fill="#6E5C46"
                      style={{ paintOrder: 'stroke', stroke: 'rgba(250,247,240,0.85)', strokeWidth: fs(1.3) }}
                    >
                      赋 {cty.tax}
                    </text>
                  )}
                </g>
              );
            })}

          {/* === 一级道界轮廓描边层 === */}
          <g className="pointer-events-none">
            {(Object.keys(DAO_OUTLINE_META) as DaoId[]).map((daoId) => {
              const isSelected = selectedDaoId === daoId;
              return (
                <path
                  key={`dao_border_${daoId}`}
                  d={geometry.daoPaths[daoId]}
                  fill="none"
                  stroke={isSelected ? 'rgba(158, 42, 43, 0.78)' : 'rgba(66, 56, 44, 0.56)'}
                  strokeWidth={fs(isSelected ? 1.9 : 1.25)}
                  strokeLinejoin="miter"
                  strokeMiterlimit={3}
                />
              );
            })}
          </g>

          {/* === 统一融合水系层（3 层曲折河道 + 统一填水，河口岸线零缝隙） === */}
          <g className="pointer-events-none">
            {geometry.coastSegments.map((seg, i) => (
              <path
                key={`coast_s_${i}`}
                d={seg}
                fill="none"
                stroke="rgba(76, 104, 96, 0.48)"
                strokeWidth="1.25"
                strokeLinejoin="miter"
                strokeMiterlimit={3}
              />
            ))}
            {geometry.rivers.map((r, i) => (
              <g key={`rbank_${i}`}>
                <path
                  d={r.leftBankPath}
                  fill="none"
                  stroke="rgba(78, 106, 98, 0.38)"
                  strokeWidth="1.25"
                  strokeLinejoin="miter"
                  strokeMiterlimit={3}
                />
                <path
                  d={r.rightBankPath}
                  fill="none"
                  stroke="rgba(78, 106, 98, 0.38)"
                  strokeWidth="1.25"
                  strokeLinejoin="miter"
                  strokeMiterlimit={3}
                />
              </g>
            ))}
            <path d={geometry.yunzeLakePath} fill="none" stroke="rgba(78, 106, 98, 0.38)" strokeWidth="1.2" strokeLinejoin="miter" />
            <path d={geometry.yunhuLakePath} fill="none" stroke="rgba(78, 106, 98, 0.38)" strokeWidth="1.2" strokeLinejoin="miter" />
            {geometry.sourcePools.map((p, i) => (
              <path key={`sp_s_${i}`} d={p} fill="none" stroke="rgba(78, 106, 98, 0.34)" strokeWidth="1.05" strokeLinejoin="miter" />
            ))}

            {geometry.rivers.map((r, i) => (
              <path key={`rfill_${i}`} d={r.fillPath} fill="#DCE3DC" />
            ))}
            <path d={geometry.yunzeLakePath} fill="#DCE3DC" />
            <path d={geometry.yunhuLakePath} fill="#DCE3DC" />
            {geometry.sourcePools.map((p, i) => (
              <path key={`sp_f_${i}`} d={p} fill="#DCE3DC" />
            ))}

            {geometry.rivers.map((r, i) =>
              r.waveLines.map((w, j) => (
                <path
                  key={`rwave_${i}_${j}`}
                  d={w}
                  fill="none"
                  stroke="rgba(76, 106, 98, 0.16)"
                  strokeWidth="0.55"
                  strokeDasharray="6 4"
                />
              ))
            )}

            {/* 全部河流湖泊竖排题名（严格错开地区文字） */}
            {showWaterLabels && WATER_LABELS.map((wl, idx) => (
              <VerticalText
                key={idx}
                x={wl.x}
                y={wl.y}
                text={wl.name}
                fontSize={fs(wl.size ?? 8.2)}
                step={fs((wl.size ?? 8.2) + 1.4)}
                fill="rgba(64, 94, 86, 0.62)"
                italic
                halo
              />
            ))}
          </g>

          {/* === 明代笔架叠峰与披麻皴低对比度山脉（战守视图淡出以突出防线） === */}
          <g opacity={mountainOpacity} className="pointer-events-none">
            {MING_MOUNTAIN_CHAINS.map((chain, idx) => (
              <MingMountainGroup key={idx} chain={chain} />
            ))}
          </g>

          {/* === 明代《广舆图》九边锯齿长城与敌台（军政层：版籍视图淡出） === */}
          <g opacity={layerOpacity.military} className="pointer-events-none">
            <path d={geometry.greatWall.wallBandPath} fill="rgba(122, 104, 80, 0.16)" />
            <path
              d={geometry.greatWall.baseLine}
              fill="none"
              stroke="rgba(88, 72, 54, 0.52)"
              strokeWidth={fs(1.05)}
              strokeLinejoin="miter"
              strokeMiterlimit={3}
            />
            <path
              d={geometry.greatWall.crenellationPath}
              fill="none"
              stroke="rgba(84, 68, 50, 0.62)"
              strokeWidth={fs(1.0)}
              strokeLinejoin="miter"
              strokeMiterlimit={3}
            />
            {geometry.greatWall.towers.map((t, i) => (
              <g key={i} transform={`translate(${t.x.toFixed(1)}, ${t.y.toFixed(1)}) rotate(${t.angle.toFixed(1)})`}>
                <rect x={fs(-2.1)} y={fs(-2.1)} width={fs(4.2)} height={fs(4.2)} fill="#EDE5D4" stroke="rgba(84, 68, 50, 0.65)" strokeWidth={fs(0.9)} />
              </g>
            ))}
          </g>

          {/* === 二级地块（25 府/州/军）全竖排治所名 + 左列古籍小注式竖排实时数值 === */}
          {PREFECTURE_SPECS.map((spec) => {
            const metrics = prefectureMetrics[spec.id];
            if (!metrics) return null;
            const isSelected = activePfId === spec.id;
            const isHovered = hoveredPfId === spec.id;
            const isCapital = spec.id === 'pf_jingzhao';
            const isFu = metrics.type === '府';
            const isJun = metrics.type === '军';
            const isOccupied = !!metrics.occupiedBy;
            const isSeat = metrics.isSeat;

            const nameChars = Array.from(metrics.name);
            const nameSize = fs(isCapital ? 10.6 : isFu || isJun ? 9.8 : 9.4);
            const nameStep = fs(isCapital ? 11.4 : 10.4);
            const nameTotalH = (nameChars.length - 1) * nameStep;
            const nameColX = spec.cx + fs(4.5);
            const symbolY = spec.cy - nameTotalH / 2 - fs(8.5);

            // 左列并行竖排小注（传统古籍由右向左读序：右列政区名、左列细字数值）
            // 2026-12-09：民心由数字改 2 字定性（归心/安堵/平顺/浮动/怨沸），左列略左移并缩字距以免与政区名挤压。
            const statColX = spec.cx - fs(12.2);
            const statStep = fs(7.6);
            const statStartY = spec.cy - 1.5 * statStep + fs(2.2);
            const statRows = [
              { text: metrics.statRow1Label, isVal: false },
              { text: metrics.statRow1Val, isVal: true },
              { text: metrics.statRow2Label, isVal: false },
              { text: metrics.statRow2Val, isVal: true },
            ];

            return (
              <g
                key={`pf_lbl_${spec.id}`}
                opacity={viewMode === 'war' ? 0.5 : 1}
                onClick={() => handleClickPrefecture(spec.id, spec.daoId)}
                onMouseEnter={() => setHoveredPfId(spec.id)}
                onMouseLeave={() => setHoveredPfId(null)}
                className="cursor-pointer"
              >
                {/* 明代《广舆图》二级治所图例符号置于竖排政区名之顶 */}
                <g transform={`translate(${nameColX}, ${symbolY})`}>
                  {isCapital ? (
                    <>
                      <rect x="-4.8" y="-4.8" width="9.6" height="9.6" fill="#9E2A2B" stroke="#FAF7F0" strokeWidth="0.9" />
                      <rect x="-2.1" y="-2.1" width="4.2" height="4.2" fill="#FAF7F0" />
                    </>
                  ) : isJun ? (
                    <>
                      <polygon
                        points="0,-4.2 4.2,0 0,4.2 -4.2,0"
                        fill={isSelected ? '#9E2A2B' : '#FAF5E8'}
                        stroke={isSelected ? '#FAF5E8' : '#6A5A46'}
                        strokeWidth="1.05"
                      />
                      <circle cx="0" cy="0" r="1.0" fill={isSelected ? '#FAF5E8' : '#6A5A46'} />
                    </>
                  ) : isFu ? (
                    <>
                      <rect
                        x="-3.3"
                        y="-3.3"
                        width="6.6"
                        height="6.6"
                        fill={isSelected ? '#9E2A2B' : '#FAF6EC'}
                        stroke={isSelected ? '#9E2A2B' : '#4E4438'}
                        strokeWidth="1.15"
                      />
                      <circle cx="0" cy="0" r="1.0" fill={isSelected ? '#FAF6EC' : '#4E4438'} />
                    </>
                  ) : (
                    <circle
                      cx="0"
                      cy="0"
                      r="2.5"
                      fill={isSelected ? '#9E2A2B' : '#FAF6EC'}
                      stroke={isSelected ? '#9E2A2B' : '#5A4F42'}
                      strokeWidth="1.05"
                    />
                  )}
                </g>

                {/* V1.4 异族占领旗标：竖旗 + 缨，颜色按占领方；治所临时迁移另加“权”字角标 */}
                {isOccupied && (
                  <g transform={`translate(${spec.cx - 9}, ${spec.cy - 16})`} className="pointer-events-none">
                    <rect x="0" y="-11" width="0.9" height="13" fill="#4A1B0C" />
                    <path d="M0.9 -10.5 L8 -8.6 L0.9 -6.2 Z" fill="#9E2A2B" stroke="#4A1B0C" strokeWidth="0.4" />
                    <circle cx="0.45" cy="-11.4" r="1" fill="#9E2A2B" />
                  </g>
                )}
                {isSeat && !isOccupied && !isCapital && (
                  <g transform={`translate(${spec.cx - fs(10)}, ${spec.cy + fs(12)})`} className="pointer-events-none">
                    <text fontSize={fs(7.4)} fontFamily="var(--font-serif)" fill="#9E2A2B" style={{ paintOrder: 'stroke', stroke: '#FAF5E8', strokeWidth: fs(1.4) }}>治</text>
                  </g>
                )}

                {/* 右列：竖排二级政区名 */}
                <VerticalText
                  x={nameColX}
                  y={spec.cy + 2}
                  text={metrics.name}
                  fontSize={nameSize}
                  step={nameStep}
                  fontWeight={isSelected || isCapital || isFu ? '700' : '600'}
                  fill={isOccupied ? '#7A1F16' : isSelected || isCapital ? '#9E2A2B' : isHovered ? '#1F1C18' : '#2C261E'}
                  halo
                />

                {/* 左列：竖排双项实时数值小注（赋/民 或 戍/城）；下钻后按层级收敛，不再刷屏 */}
                {showStatLabels && statRows.map((row, idx) => (
                  <text
                    key={idx}
                    x={statColX}
                    y={statStartY + idx * statStep}
                    textAnchor="middle"
                    fontSize={fs(row.isVal ? 6.3 : 6.8)}
                    fontWeight={row.isVal ? '600' : '500'}
                    fill={
                      metrics.alertLow && idx >= 2
                        ? '#9E2A2B'
                        : row.isVal
                        ? '#463E34'
                        : '#6E6456'
                    }
                    className={row.isVal ? 'font-mono' : 'font-serif'}
                    style={{
                      paintOrder: 'stroke',
                      stroke: 'rgba(245, 238, 222, 0.78)',
                      strokeWidth: fs(1.8),
                      strokeLinejoin: 'round',
                    }}
                  >
                    {row.text}
                  </text>
                ))}
              </g>
            );
          })}

          {/* === 七道竖排椭圆道名牌（置于二级地块交汇处，严格错开府州军） === */}
          {showDaoCartouches && showDaoLabels &&
            (Object.keys(DAO_OUTLINE_META) as DaoId[]).map((daoId) => {
              const meta = DAO_OUTLINE_META[daoId];
              const dao = state.daos[daoId];
              const isSelected = selectedDaoId === daoId;
              return (
                <g
                  key={`dao_oval_${daoId}`}
                  opacity={layerOpacity.civil}
                  onClick={() => handleSelectDaoPin(daoId)}
                  className="cursor-pointer"
                >
                  <VerticalOvalCartouche
                    x={meta.ovalX}
                    y={meta.ovalY}
                    name={dao.name}
                    isCapitalDao={daoId === 'jingji'}
                    isSelected={isSelected}
                    scale={ink}
                  />
                  {dao.disaster && (dao.disasterReported || dao.disasterVerified) && (
                    <VerticalText
                      x={meta.ovalX + fs(18)}
                      y={meta.ovalY}
                      text={`灾${dao.disaster}`}
                      fontSize={fs(8.5)}
                      step={fs(9.6)}
                      fontWeight="700"
                      fill="#9E2A2B"
                      halo
                    />
                  )}
                  {dao.disaster && dao.disasterConcealed && !dao.disasterVerified && (
                    <VerticalText
                      x={meta.ovalX + fs(18)}
                      y={meta.ovalY}
                      text="风闻有异"
                      fontSize={fs(8.5)}
                      step={fs(9.6)}
                      fontWeight="700"
                      fill="#8A7A5C"
                      halo
                    />
                  )}
                </g>
              );
            })}

          {/* === 在途跨季战事进军路线（军政层：版籍视图淡出） === */}
          <g opacity={layerOpacity.military}>
          {state.campaigns.map((cmp) => {
            const src = DAO_OUTLINE_META[cmp.daoId];
            const dst = ZONE_COORDS[cmp.zoneId];
            if (!src || !dst) return null;
            const midX = (src.ovalX + dst.x) / 2;
            const midY = (src.ovalY + dst.y) / 2 - 22;
            return (
              <path
                key={cmp.id}
                d={`M ${src.ovalX} ${src.ovalY} Q ${midX} ${midY} ${dst.x} ${dst.y}`}
                fill="none"
                stroke="#9E2A2B"
                strokeWidth={fs(2.2)}
                strokeDasharray={`${fs(6)} ${fs(3)}`}
                markerEnd="url(#campaignArrow)"
              />
            );
          })}
          </g>

          {/* === 异族据点、隘口防线与南蛮四大峒（全竖排标签且按方位错位防遮挡） === */}
          {zones.map((z) => {
            const pt = ZONE_COORDS[z.id];
            if (!pt) return null;
            // 域外未通之地不显据点标记（雾幕只留"未通"题字）；境内南蛮峒寨照常显示
            if (hasTerritory(z.id) && !isZoneReachable(state, z.id)) return null;
            const isSel = selectedZoneId === z.id;
            const isActiveCampaign = state.campaigns.some((c) => c.zoneId === z.id);
            const isOwned = isZoneInEmpire(z);
            const fill = isActiveCampaign
              ? '#9E2A2B'
              : isOwned
              ? '#2B5B4E'
              : z.factionId === 'nanman'
              ? '#9A6324'
              : '#4F483E';

            const baseLabel =
              z.id === 'xr_passes'
                ? '石门三隘'
                : z.name.length > 5
                ? z.name.slice(0, 5)
                : z.name;
            const statusSuffix = z.status === 'jimi' ? '羁'
              : z.status === 'annexed' ? '归'
              : z.id === 'xr_passes' && z.status === 'hostile' ? '陷' : '';
            const fullVerticalLabel = `${baseLabel}${statusSuffix}`;

            const lblX =
              pt.labelSide === 'left'
                ? pt.x - fs(13.5)
                : pt.labelSide === 'right'
                ? pt.x + fs(13.5)
                : pt.x;
            const lblY = pt.labelSide === 'below' ? pt.y + fs(11) : pt.y;

            return (
              <g
                key={z.id}
                opacity={layerOpacity.military}
                onClick={() => handleSelectZonePin(z)}
                className="cursor-pointer"
              >
                {z.id === 'xr_passes' ? (
                  <polygon
                    points={`${pt.x},${pt.y - fs(6.5)} ${pt.x + fs(6.5)},${pt.y} ${pt.x},${pt.y + fs(6.5)} ${pt.x - fs(6.5)},${pt.y}`}
                    fill={z.status === 'hostile' ? '#9E2A2B' : '#2B5B4E'}
                    stroke="#FAF7F0"
                    strokeWidth={fs(isSel ? 2.2 : 1.4)}
                  />
                ) : (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={fs(isSel ? 7.0 : 5.0)}
                    fill={fill}
                    stroke="#FAF7F0"
                    strokeWidth={fs(isSel ? 2.0 : 1.25)}
                  />
                )}
                {showZoneLabels && <VerticalText
                  x={lblX}
                  y={lblY}
                  text={fullVerticalLabel}
                  fontSize={fs(9.2)}
                  step={fs(10.2)}
                  fontWeight={isSel ? '700' : '600'}
                  fill={isSel ? '#9E2A2B' : '#1F1C18'}
                  halo
                  anchorTop={pt.labelSide === 'below'}
                />}
              </g>
            );
          })}

          {/* === 明代古籍双栏版框：跟随当前 viewBox，下钻后仍贴视野边缘而不被裁掉 === */}
          <g className="pointer-events-none">
            <rect
              x={vbOrigin[0] + fs(4)} y={vbOrigin[1] + fs(4)}
              width={fs(vbOrigin[2] - 8)} height={fs(vbOrigin[3] - 8)}
              fill="none" stroke="rgba(62, 52, 40, 0.54)" strokeWidth={fs(1.8)}
            />
            <rect
              x={vbOrigin[0] + fs(8.5)} y={vbOrigin[1] + fs(8.5)}
              width={fs(vbOrigin[2] - 17)} height={fs(vbOrigin[3] - 17)}
              fill="none" stroke="rgba(62, 52, 40, 0.28)" strokeWidth={fs(0.8)}
            />

            {[
              { x: vbOrigin[0] + vbOrigin[2] / 2, y: vbOrigin[1] + fs(12), label: '北' },
              { x: vbOrigin[0] + vbOrigin[2] / 2, y: vbOrigin[1] + vbOrigin[3] - fs(12), label: '南' },
              { x: vbOrigin[0] + fs(13), y: vbOrigin[1] + vbOrigin[3] / 2, label: '西' },
              { x: vbOrigin[0] + vbOrigin[2] - fs(13), y: vbOrigin[1] + vbOrigin[3] / 2, label: '东' },
            ].map((dir) => (
              <g key={dir.label} transform={`translate(${dir.x}, ${dir.y})`}>
                <rect x={fs(-8)} y={fs(-8)} width={fs(16)} height={fs(16)} fill="#F5EFE0" stroke="rgba(62, 52, 40, 0.45)" strokeWidth={fs(0.9)} />
                <text x="0" y={fs(3.5)} textAnchor="middle" fontSize={fs(9.5)} fontWeight="700" fill="#3D342A" className="font-serif">
                  {dir.label}
                </text>
              </g>
            ))}

            <g transform={`translate(${vbOrigin[0] + vbOrigin[2] - fs(44)}, ${vbOrigin[1] + fs(26)})`}>
              <rect x={fs(-14)} y="0" width={fs(28)} height={fs(132)} fill="#F8F3E6" stroke="rgba(62, 52, 40, 0.55)" strokeWidth={fs(1.2)} />
              <rect x={fs(-11.5)} y={fs(2.5)} width={fs(23)} height={fs(127)} fill="none" stroke="rgba(62, 52, 40, 0.28)" strokeWidth={fs(0.6)} />
              {Array.from('九州七道舆图').map((ch, idx) => (
                <text
                  key={idx}
                  x="0"
                  y={fs(20 + idx * 18.5)}
                  textAnchor="middle"
                  fontSize={fs(12.5)}
                  fontWeight="700"
                  fill="#2B241C"
                  className="font-serif"
                >
                  {ch}
                </text>
              ))}
            </g>
          </g>

          {/* === 内嵌凡例牌：随视图切换图例项、随 viewBox 贴脚，下钻后仍可读 === */}
          <g
            transform={`translate(${vbOrigin[0] + fs(20)}, ${vbOrigin[1] + vbOrigin[3] - fs((legendOpen ? 22 + MAP_LEGENDS[viewMode].length * 17 + 10 : 24) + 20)})`}
            className="cursor-default"
          >
            <rect x="0" y="0" width={fs(196)} height={fs(legendOpen ? 22 + MAP_LEGENDS[viewMode].length * 17 + 10 : 24)}
              fill="rgba(250,247,240,0.94)" stroke="rgba(62,52,40,0.42)" strokeWidth={fs(0.9)} />
            <g onClick={() => setLegendOpen((v) => !v)} className="cursor-pointer">
              <rect x="0" y="0" width={fs(196)} height={fs(22)} fill="rgba(245,241,232,0.9)" />
              <text x={fs(9)} y={fs(15)} fontSize={fs(10.5)} fontWeight="700" fill="#3D342A" className="font-serif">凡例 · {MAP_VIEW_MODES.find((m) => m.id === viewMode)?.label}</text>
              <text x={fs(184)} y={fs(15)} fontSize={fs(11)} textAnchor="end" fill="#6E6456">{legendOpen ? '▾ 收起' : '▸ 展开'}</text>
            </g>
            {legendOpen && MAP_LEGENDS[viewMode].map((item, idx) => {
              const y = fs(32 + idx * 17);
              return (
                <g key={idx}>
                  {item.kind === 'swatch' && (
                    <rect x={fs(9)} y={y - fs(8)} width={fs(14)} height={fs(10)} fill={item.color ?? '#999'} stroke="rgba(62,52,40,0.4)" strokeWidth={fs(0.5)} />
                  )}
                  {item.kind === 'line' && (
                    <path d={`M ${fs(9)} ${y - fs(3)} L ${fs(23)} ${y - fs(3)}`} fill="none" stroke={item.color ?? '#54483A'} strokeWidth={fs(1.4)} strokeDasharray={`${fs(4)} ${fs(2)}`} />
                  )}
                  {item.kind === 'dot' && (
                    <circle cx={fs(16)} cy={y - fs(3)} r={fs(3.6)} fill={item.color ?? '#9E2A2B'} stroke="#FAF7F0" strokeWidth={fs(0.7)} />
                  )}
                  {item.kind === 'diamond' && (
                    <polygon points={`${fs(16)},${y - fs(8)} ${fs(20)},${y - fs(3)} ${fs(16)},${y + fs(2)} ${fs(12)},${y - fs(3)}`} fill={item.color ?? '#9E2A2B'} />
                  )}
                  {item.kind === 'oval' && (
                    <rect x={fs(11)} y={y - fs(9)} width={fs(10)} height={fs(13)} rx={fs(5)} fill="#FAF5E8" stroke="#4C4236" strokeWidth={fs(0.8)} />
                  )}
                  {item.kind === 'wave' && (
                    <path d={`M ${fs(9)} ${y - fs(3)} Q ${fs(12)} ${y - fs(6)} ${fs(16)} ${y - fs(3)} T ${fs(23)} ${y - fs(3)}`} fill="none" stroke="#4C6860" strokeWidth={fs(1)} />
                  )}
                  {item.kind === 'mountain' && (
                    <path d={`M ${fs(9)} ${y - fs(2)} L ${fs(13)} ${y - fs(8)} L ${fs(16)} ${y - fs(3)} L ${fs(19)} ${y - fs(9)} L ${fs(23)} ${y - fs(2)}`} fill="none" stroke="#6E6456" strokeWidth={fs(0.9)} />
                  )}
                  {item.kind === 'hatch' && (
                    <g><rect x={fs(9)} y={y - fs(8)} width={fs(14)} height={fs(10)} fill="rgba(138,106,60,0.16)" stroke="#8A6A3C" strokeWidth={fs(0.7)} /><path d={`M ${fs(11)} ${y + fs(1)} L ${fs(16)} ${y - fs(7)} M ${fs(16)} ${y + fs(1)} L ${fs(21)} ${y - fs(7)}`} stroke="#8A6A3C" strokeWidth={fs(0.5)} /></g>
                  )}
                  <text x={fs(30)} y={y} fontSize={fs(9.2)} fill="#463E34">{item.label}</text>
                </g>
              );
            })}
          </g>
        </svg>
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
                  城防 <strong className={inspectedMetrics.fortification < 55 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>{inspectedMetrics.fortification}</strong>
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

      {/* v2.5 下钻详情：版籍列辖县与县官，战守列据点边备实况 */}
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
          <span>部族：{state.frontiers[drilledZone.factionId]?.name ?? drilledZone.factionId}</span>
          <span>态势：{zoneStatusLabel[drilledZone.status] ?? drilledZone.status}</span>
          <span>难度：{drilledZone.difficulty}/10</span>
          <span>敌兵：{(drilledZone.enemyTroops ?? 0).toLocaleString()}</span>
          <span>丁口：{(drilledZone.population ?? 0).toLocaleString()}</span>
          <span>地望：{drilledZone.locationNote}</span>
        </div>
      )}

    </div>
  );
};
