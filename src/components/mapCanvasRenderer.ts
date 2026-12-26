import {
  GREAT_WALL_PASS_ZONE_TEMPLATE,
  getShortFortificationLabel,
} from '../core/data/staticData';
import {
  hasTerritory,
  isZoneBorderingEmpire,
  isZoneInEmpire,
  isZoneReachable,
  ZONE_TERRITORY_SPECS,
} from '../core/data/zoneAdjacency';
import {
  buildCountyCells,
  fractureCartographicEdge,
  mapHash,
  MapPt,
  ZONE_COORDS,
} from '../core/data/mapGeometry';
import {
  DaoData,
  DaoId,
  DISASTER_SEVERITY,
  FrontierFactionId,
  FrontierZone,
  GameState,
  GreatWallSegmentId,
} from '../core/types/game';
import { GREAT_WALL_SEGMENT_ORDER, getGreatWallState } from '../core/engine/greatWallSystem';
import { TacticalArrow } from '../core/data/mapTacticalAdjacency';
import { enemyTroopsEstimate } from '../core/engine/frontierIntelView';

export const MAP_WORLD_W = 1080;
export const MAP_WORLD_H = 680;
export const MAP_MIN_ZOOM = 1;
export const MAP_MAX_ZOOM = 12;

const SERIF_FONT = '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

/** 玄朔关城楼锚点：紧贴朔方北疆 EDGES.sn_w 中段精确接点 */
export const XUANSHUO_PASS_POS: readonly [number, number] = [418, 130];

/** 石门三隘竖向山脊关口锚点：紧贴瀚宁道西疆 H_W_N → H_W_MID → H_SW 山脉隘口处 */
export const SHIMEN_PASS_POS: readonly [number, number] = [201, 242];

/** 石门三隘南北两段竖向山脊峰列（中段留出 y≈232..250 隘口以容关城） */
export const SHIMEN_RIDGE_NORTH_PEAKS: ReadonlyArray<{ x: number; y: number; w: number; h: number }> = [
  { x: 199.5, y: 199, w: 19, h: 12.5 },
  { x: 201.0, y: 209, w: 22, h: 14.0 },
  { x: 199.0, y: 219, w: 21, h: 13.5 },
  { x: 201.2, y: 229, w: 18, h: 12.0 },
];
export const SHIMEN_RIDGE_SOUTH_PEAKS: ReadonlyArray<{ x: number; y: number; w: number; h: number }> = [
  { x: 202.0, y: 263, w: 19, h: 12.5 },
  { x: 200.5, y: 273, w: 22, h: 14.0 },
  { x: 198.5, y: 283, w: 21, h: 13.5 },
  { x: 196.8, y: 294, w: 19, h: 12.5 },
];

export type MapViewMode = 'overview' | 'census' | 'war';

/**
 * 玩家可见灾情的唯一口径（版籍视图角标与指标格共用）。
 * 已奏报或已勘实：披露灾种、档位与尚余季数
 * 仅瞒报未勘实：只给「风闻有异」，不泄露灾种/等级/余季
 * 尚未奏报亦未瞒报：玩家无从得知，返回 null。
 */
export function visibleDisasterInfo(dao: DaoData): { badge: string; detail: string; tone: 'alert' | 'rumor' } | null {
  if (!dao.disaster) return null;
  if (dao.disasterReported || dao.disasterVerified) {
    const severity = dao.disasterSeverity ? DISASTER_SEVERITY[dao.disasterSeverity].label : '灾情';
    const turns = Math.max(0, dao.disasterTurnsLeft ?? 0);
    const badge = `灾·${dao.disaster.replace(/灾$/, '')}`;
    return {
      badge,
      detail: `${severity} · ${dao.disaster} · 尚余 ${turns} 季`,
      tone: 'alert',
    };
  }
  if (dao.disasterConcealed) {
    return { badge: '风闻有异', detail: '风闻有异 · 详情未明', tone: 'rumor' };
  }
  return null;
}

export type MapFocus =
  | { kind: 'all' }
  | { kind: 'dao'; daoId: DaoId }
  | { kind: 'prefecture'; pfId: string; daoId: DaoId }
  | { kind: 'zone'; zoneId: string };

export interface MapCamera {
  cx: number;
  cy: number;
  zoom: number;
}

export type LegendKind =
  | 'swatch'
  | 'line'
  | 'dot'
  | 'oval'
  | 'diamond'
  | 'wave'
  | 'mountain'
  | 'hatch'
  | 'citadel'
  | 'refugee'
  | 'high_tax'
  | 'disaster'
  | 'inspection'
  | 'project'
  | 'impeachment'
  | 'remission'
  | 'unrest'
  | 'arrow';

export interface LegendItem {
  label: string;
  kind: LegendKind;
  color?: string;
}

/** 版籍贫富档位：色块只按可见在册田赋分色，边军屯戍单独成档，绝不读取隐田隐丁。 */
export type WealthTier = 'rich' | 'comfortable' | 'moderate' | 'lean' | 'garrison';

export const WEALTH_TIER_META: Record<
  WealthTier,
  { label: string; fill: string; textColor: string }
> = {
  rich: { label: '殷富之地', fill: '#B6D8BE', textColor: '#2B5B4E' },
  comfortable: { label: '丰足中邑', fill: '#D4E6D6', textColor: '#3B6A58' },
  moderate: { label: '寻常下邑', fill: '#EDE9D8', textColor: '#6A5A46' },
  lean: { label: '瘠贫之地', fill: '#E2CCB0', textColor: '#8A5A2B' },
  // 军屯免征，不按田赋比贫富；沿用丰足色，避免图例之外多出一种色块。
  garrison: { label: '边军屯戍', fill: '#D4E6D6', textColor: '#3B6A58' },
};

/** 府/县贫富分色真相源：只看在册税基与军屯身份，不含任何隐田隐丁数据。 */
export function resolveWealthTier(taxBase: number, isMilitaryZone = false): WealthTier {
  if (isMilitaryZone) return 'garrison';
  if (taxBase >= 480) return 'rich';
  if (taxBase >= 320) return 'comfortable';
  if (taxBase >= 180) return 'moderate';
  return 'lean';
}

export type CensusActivityKind = Extract<
  LegendKind,
  'inspection' | 'project' | 'impeachment' | 'remission' | 'unrest'
>;
export type CensusOmenKind = Extract<
  LegendKind,
  'refugee' | 'high_tax' | 'disaster' | 'inspection' | 'project' | 'impeachment' | 'remission' | 'unrest'
>;

export type MapArrowRole = 'friendly_attack' | 'enemy_threat' | 'marching';

const MAP_ARROW_STYLES: Record<
  MapArrowRole,
  {
    primary: string;
    accent: string;
    ribbon: string;
    tagBg: string;
    highlightFillRgb: string;
    highlightStrokeRgb: string;
  }
> = {
  friendly_attack: {
    primary: '#246A52',
    accent: '#7FE0B8',
    ribbon: 'rgba(36, 106, 82, 0.22)',
    tagBg: 'rgba(24, 78, 60, 0.94)',
    highlightFillRgb: '36, 106, 82',
    highlightStrokeRgb: '30, 96, 74',
  },
  enemy_threat: {
    primary: '#B82924',
    accent: '#FF9675',
    ribbon: 'rgba(184, 41, 36, 0.24)',
    tagBg: 'rgba(148, 28, 24, 0.94)',
    highlightFillRgb: '184, 41, 36',
    highlightStrokeRgb: '176, 36, 28',
  },
  marching: {
    primary: '#B57414',
    accent: '#FFE07A',
    ribbon: 'rgba(181, 116, 20, 0.24)',
    tagBg: 'rgba(144, 88, 12, 0.94)',
    highlightFillRgb: '181, 116, 20',
    highlightStrokeRgb: '166, 104, 16',
  },
};

export interface PrefectureGeoSpec {
  id: string;
  daoId: DaoId;
  edges: Array<{ pts: readonly MapPt[]; reverse?: boolean }>;
  cx: number;
  cy: number;
  tint: string;
}

export interface DaoOutlineSpec {
  edges: Array<{ pts: readonly MapPt[]; reverse?: boolean }>;
  ovalX: number;
  ovalY: number;
}

export interface MingMountainChain {
  name?: string;
  labelPos?: MapPt;
  peaks: Array<{ x: number; y: number; w: number; h: number }>;
}

export interface PrefectureMetrics {
  id: string;
  name: string;
  type: string;
  daoId: DaoId;
  isMilitaryZone: boolean;
  countyCount: number;
  taxTotal: number;
  avgTaxBase: number;
  wealthTier: WealthTier;
  wealthLabel: string;
  registeredPopTotal: number;
  avgMorale: number;
  avgSecurity: number;
  avgCommerce: number;
  totalArrears: number;
  refugees: number;
  avgRefugees: number;
  hasExcessRefugees: boolean;
  hasHighTax: boolean;
  isTaxRemitted: boolean;
  knownDisaster: string | null;
  garrisonShare: number;
  armyMorale: number;
  fortification: number;
  underSiege: boolean;
  daoUnderSiege: boolean;
  statRow1Label: string;
  statRow1Val: string;
  statRow2Label: string;
  statRow2Val: string;
  alertLow: boolean;
  occupiedBy?: FrontierFactionId | null;
  isSeat: boolean;
  /** 版籍舆图该府州进行中事项图徽（县/府精准命中） */
  activities?: CensusActivityKind[];
  /** 版籍舆图详数面板展示的进行中事项文案 */
  activityLabels?: string[];
}

export interface RawWallSegmentGeometry {
  baseLine: string;
  crenellationPath: string;
  wallBandPath: string;
  towers: Array<{ x: number; y: number; angle: number }>;
  midX: number;
  midY: number;
}

export interface CompiledWallSegmentGeometry {
  baseLine: Path2D;
  crenellationPath: Path2D;
  wallBandPath: Path2D;
  towers: Array<{ x: number; y: number; angleRad: number }>;
  midX: number;
  midY: number;
}

export interface RawStaticMapGeometry {
  pfPaths: Record<string, string>;
  daoPaths: Record<DaoId, string>;
  seaPath: string;
  coastSegments: string[];
  beidiPath: string;
  neWildPath: string;
  xirongPath: string;
  swWildPath: string;
  swRidgeLines: string[];
  zoneTerritoryPaths: Record<string, string>;
  islands: string[];
  yunzeLakePath: string;
  yunhuLakePath: string;
  sourcePools: string[];
  greatWallSegments: Record<GreatWallSegmentId, RawWallSegmentGeometry>;
  rivers: Array<{
    fillPath: string;
    leftBankPath: string;
    rightBankPath: string;
    waveLines: string[];
  }>;
}

export type RectBounds = readonly [number, number, number, number]; // [minX, minY, maxX, maxY]

export interface CompiledMapGeometry {
  pfPaths: Record<string, Path2D>;
  pfBounds: Record<string, RectBounds>;
  daoPaths: Record<DaoId, Path2D>;
  seaPath: Path2D;
  coastSegments: Path2D[];
  beidiPath: Path2D;
  neWildPath: Path2D;
  xirongPath: Path2D;
  swWildPath: Path2D;
  swRidgeLines: Path2D[];
  zoneTerritoryPaths: Record<string, Path2D>;
  zoneTerritoryBounds: Record<string, RectBounds>;
  islands: Path2D[];
  yunzeLakePath: Path2D;
  yunhuLakePath: Path2D;
  sourcePools: Path2D[];
  greatWallSegments: Record<GreatWallSegmentId, CompiledWallSegmentGeometry>;
  rivers: Array<{
    fillPath: Path2D;
    leftBankPath: Path2D;
    rightBankPath: Path2D;
    waveLines: Path2D[];
  }>;
  mountainFill: Path2D;
  mountainShadow: Path2D;
  mountainOutline: Path2D;
  mountainWrinkle: Path2D;
}

export interface CompiledCountyShape {
  path2D: Path2D;
  cx: number;
  cy: number;
}

export type MapHitResult =
  | { kind: 'zone'; zone: FrontierZone }
  | { kind: 'dao'; daoId: DaoId }
  | { kind: 'prefecture'; pfId: string; daoId: DaoId }
  | { kind: 'legend_toggle' }
  | null;

export interface CameraTransform {
  baseScale: number;
  effScale: number;
  offsetX: number;
  offsetY: number;
  viewMinX: number;
  viewMinY: number;
  viewMaxX: number;
  viewMaxY: number;
  frameLeft: number;
  frameTop: number;
  frameRight: number;
  frameBottom: number;
  frameW: number;
  frameH: number;
}

export interface RenderStrategicMapParams {
  state: GameState;
  compiled: CompiledMapGeometry;
  camera: MapCamera;
  canvasW: number;
  canvasH: number;
  dpr: number;
  overlayMode: boolean;
  viewMode: MapViewMode;
  focus: MapFocus;
  prefectureSpecs: readonly PrefectureGeoSpec[];
  daoOutlineMeta: Record<DaoId, DaoOutlineSpec>;
  waterLabels: ReadonlyArray<{ name: string; x: number; y: number; size?: number }>;
  mountainChains: readonly MingMountainChain[];
  prefectureMetrics: Record<string, PrefectureMetrics>;
  activePfId: string | null;
  hoveredPfId: string | null;
  selectedDaoId: DaoId | null;
  selectedZoneId: string | null;
  showDaoCartouches: boolean;
  legendOpen: boolean;
  mapLegends: Record<MapViewMode, LegendItem[]>;
  viewModeLabel: string;
  /** 战守视图下当前选中地块对应的严格接壤动态进攻箭头 */
  tacticalArrows?: readonly TacticalArrow[];
  /** 战守视图下当前选中地块正被长城屏蔽阻断的共边段 ID */
  wallBlockedSegments?: readonly GreatWallSegmentId[];
  /** 行政/版籍视图下各道进行中事项图徽（道级巡查、兴工、弹劾、蠲免、兵燹） */
  daoActivities?: Partial<Record<DaoId, CensusActivityKind[]>>;
  /** 动画时钟（秒），驱动动态方向箭头流动与脉冲 */
  animTime?: number;
  /** 跳过离线底图缓存（如 3D 沙盘一次性离屏绘贴图时直接绘入目标画布，避免双倍显存） */
  skipStaticCache?: boolean;
}

/** 三类舆图整体氛围色谱：总览（古卷暖宣）、版籍（青白粉笺·民生）、战守（玄铁兵图·防务） */
export interface MapAtmosphereTheme {
  paperBg: string;
  gridStroke: string;
  seaLight: string;
  seaDeep: string;
  seaWashOuter: string;
  seaWashInner: string;
  coastStroke: string;
  riverFill: string;
  riverBankStroke: string;
  riverWaveStroke: string;
  islandFill: string;
  beidiBaseFill: string;
  neWildBaseFill: string;
  xirongBaseFill: string;
  swWildBaseFill: string;
  outerBorderStroke: string;
  outerSubStroke: string;
  daoOutlineStroke: string;
  pfBorderStroke: string;
  pfHoverFill: string;
  pfSelectedFill: string;
  textHalo: string;
  frameOuter: string;
  frameInner: string;
  cartoucheBg: string;
  cartoucheInk: string;
  titleText: string;
  mountainFill: string;
  mountainShadow: string;
  mountainOutline: string;
  mountainWrinkle: string;
  waterLabelFill: string;
  seaLabelFill: string;
}

export const MAP_THEMES: Record<MapViewMode, MapAtmosphereTheme> = {
  overview: {
    paperBg: '#EDE5D4',
    gridStroke: 'rgba(46, 38, 28, 0.042)',
    seaLight: '#DCE3DC',
    seaDeep: '#CEDAD2',
    seaWashOuter: 'rgba(76, 104, 96, 0.14)',
    seaWashInner: 'rgba(76, 104, 96, 0.18)',
    coastStroke: 'rgba(76, 104, 96, 0.48)',
    riverFill: '#DCE3DC',
    riverBankStroke: 'rgba(78, 106, 98, 0.38)',
    riverWaveStroke: 'rgba(76, 106, 98, 0.16)',
    islandFill: '#EAE2CF',
    beidiBaseFill: '#E6DAC2',
    neWildBaseFill: '#E4DFCE',
    xirongBaseFill: '#E8DDD1',
    swWildBaseFill: '#E1DFCA',
    outerBorderStroke: 'rgba(76, 64, 48, 0.52)',
    outerSubStroke: 'rgba(104, 88, 66, 0.34)',
    daoOutlineStroke: 'rgba(66, 56, 44, 0.58)',
    pfBorderStroke: 'rgba(84, 72, 58, 0.36)',
    pfHoverFill: '#FAF2E3',
    pfSelectedFill: '#FCF4E8',
    textHalo: 'rgba(245, 238, 222, 0.85)',
    frameOuter: 'rgba(62, 52, 40, 0.54)',
    frameInner: 'rgba(62, 52, 40, 0.28)',
    cartoucheBg: '#F8F3E6',
    cartoucheInk: '#2B241C',
    titleText: '九州七道舆图',
    mountainFill: 'rgba(116, 108, 88, 0.14)',
    mountainShadow: 'rgba(74, 64, 48, 0.20)',
    mountainOutline: 'rgba(72, 60, 44, 0.44)',
    mountainWrinkle: 'rgba(68, 56, 40, 0.28)',
    waterLabelFill: 'rgba(64, 94, 86, 0.62)',
    seaLabelFill: 'rgba(72, 98, 90, 0.50)',
  },
  census: {
    paperBg: '#E7EFE4',
    gridStroke: 'rgba(38, 72, 58, 0.055)',
    seaLight: '#C9DFD7',
    seaDeep: '#B7D2C9',
    seaWashOuter: 'rgba(54, 98, 86, 0.15)',
    seaWashInner: 'rgba(54, 98, 86, 0.20)',
    coastStroke: 'rgba(52, 94, 82, 0.50)',
    riverFill: '#C9DFD7',
    riverBankStroke: 'rgba(56, 98, 86, 0.40)',
    riverWaveStroke: 'rgba(56, 98, 86, 0.17)',
    islandFill: '#E2EBE0',
    beidiBaseFill: '#DEE4D8',
    neWildBaseFill: '#DCE3DA',
    xirongBaseFill: '#E1E4DB',
    swWildBaseFill: '#D9E4D6',
    outerBorderStroke: 'rgba(66, 84, 72, 0.44)',
    outerSubStroke: 'rgba(78, 96, 84, 0.28)',
    daoOutlineStroke: 'rgba(46, 72, 58, 0.58)',
    pfBorderStroke: 'rgba(64, 86, 72, 0.36)',
    pfHoverFill: '#F2F7EE',
    pfSelectedFill: '#F7FBF4',
    textHalo: 'rgba(241, 247, 238, 0.88)',
    frameOuter: 'rgba(42, 70, 58, 0.58)',
    frameInner: 'rgba(42, 70, 58, 0.28)',
    cartoucheBg: '#F3F8F0',
    cartoucheInk: '#20352B',
    titleText: '九州版籍舆图',
    mountainFill: 'rgba(84, 106, 88, 0.12)',
    mountainShadow: 'rgba(56, 78, 62, 0.17)',
    mountainOutline: 'rgba(56, 80, 64, 0.36)',
    mountainWrinkle: 'rgba(52, 74, 58, 0.22)',
    waterLabelFill: 'rgba(48, 90, 80, 0.64)',
    seaLabelFill: 'rgba(52, 92, 82, 0.52)',
  },
  war: {
    paperBg: '#D8DFE2',
    gridStroke: 'rgba(34, 46, 56, 0.068)',
    seaLight: '#B7C6CF',
    seaDeep: '#A5B7C2',
    seaWashOuter: 'rgba(52, 72, 86, 0.18)',
    seaWashInner: 'rgba(52, 72, 86, 0.24)',
    coastStroke: 'rgba(54, 72, 84, 0.54)',
    riverFill: '#B7C6CF',
    riverBankStroke: 'rgba(56, 76, 88, 0.42)',
    riverWaveStroke: 'rgba(52, 72, 86, 0.18)',
    islandFill: '#CFD7DB',
    beidiBaseFill: '#D4CBC0',
    neWildBaseFill: '#CED4D5',
    xirongBaseFill: '#D5C9C4',
    swWildBaseFill: '#CBD2CC',
    outerBorderStroke: 'rgba(52, 60, 68, 0.58)',
    outerSubStroke: 'rgba(74, 82, 88, 0.36)',
    daoOutlineStroke: 'rgba(40, 50, 58, 0.68)',
    pfBorderStroke: 'rgba(60, 70, 78, 0.40)',
    pfHoverFill: '#E6ECEE',
    pfSelectedFill: '#EEF3F5',
    textHalo: 'rgba(232, 237, 240, 0.88)',
    frameOuter: 'rgba(38, 48, 56, 0.64)',
    frameInner: 'rgba(38, 48, 56, 0.32)',
    cartoucheBg: '#EAEFF1',
    cartoucheInk: '#1D252C',
    titleText: '九州战守舆图',
    mountainFill: 'rgba(70, 80, 88, 0.15)',
    mountainShadow: 'rgba(42, 52, 60, 0.22)',
    mountainOutline: 'rgba(46, 56, 64, 0.42)',
    mountainWrinkle: 'rgba(42, 52, 60, 0.26)',
    waterLabelFill: 'rgba(50, 72, 86, 0.64)',
    seaLabelFill: 'rgba(54, 74, 88, 0.54)',
  },
};

const MOUNTAIN_OPACITY: Record<MapViewMode, number> = {
  overview: 1,
  census: 0.45,
  war: 0.35,
};

function formatCompactPop(pop: number): string {
  if (pop >= 10000) return `${(pop / 10000).toFixed(1)}万`;
  if (pop >= 1000) return `${(pop / 1000).toFixed(1)}千`;
  return `${pop}`;
}

function formatCompactTroops(troops: number): string {
  if (troops >= 10000) return `${(troops / 10000).toFixed(1)}万`;
  if (troops >= 1000) return `${(troops / 1000).toFixed(1)}千`;
  return `${troops}`;
}

/** 流民图徽：破笠行杖，版籍视图与凡例共用。 */
function drawRefugeeIconScreen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FBF3E2';
  ctx.fill();
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 0.95;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-2.6, 2.9);
  ctx.lineTo(2.8, -2.0);
  ctx.strokeStyle = '#6B3B14';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-3.6, -0.6);
  ctx.quadraticCurveTo(-1.2, -4.0, 2.5, -0.8);
  ctx.closePath();
  ctx.fillStyle = '#D99438';
  ctx.fill();
  ctx.strokeStyle = '#5A2E0E';
  ctx.lineWidth = 0.65;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(2.0, -0.4, 1.0, 0, Math.PI * 2);
  ctx.fillStyle = '#6B3B14';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0.4, 3.0);
  ctx.quadraticCurveTo(1.9, 1.1, 3.3, 3.0);
  ctx.closePath();
  ctx.fillStyle = '#8C4A19';
  ctx.fill();
  ctx.restore();
}

/** 重赋图徽：方孔钱加朱红加征箭标，仅用于已知赋役偏重，蠲免道不显示。 */
function drawHighTaxIconScreen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FDF4E3';
  ctx.fill();
  ctx.strokeStyle = '#9E2A2B';
  ctx.lineWidth = 0.95;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-0.2, 0.4, 3.1, 0, Math.PI * 2);
  ctx.fillStyle = '#D69A2D';
  ctx.fill();
  ctx.strokeStyle = '#6B4310';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  ctx.fillStyle = '#FDF4E3';
  ctx.fillRect(-1.3, -0.7, 2.2, 2.2);
  ctx.strokeStyle = '#6B4310';
  ctx.lineWidth = 0.55;
  ctx.strokeRect(-1.3, -0.7, 2.2, 2.2);

  ctx.beginPath();
  ctx.moveTo(1.6, -0.8);
  ctx.lineTo(3.4, -3.2);
  ctx.lineTo(4.4, -0.8);
  ctx.closePath();
  ctx.fillStyle = '#9E2A2B';
  ctx.fill();
  ctx.strokeStyle = '#FDF4E3';
  ctx.lineWidth = 0.4;
  ctx.stroke();
  ctx.restore();
}

/** 已知灾情图徽：按灾种取旱焰、洪涛、飞蝗或疫瘴意象；只接收玩家已奏报/已勘实的灾种。 */
function drawDisasterIconScreen(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  disasterName = ''
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FDEEEB';
  ctx.fill();
  ctx.strokeStyle = '#9E2A2B';
  ctx.lineWidth = 1.05;
  ctx.stroke();

  if (disasterName.includes('蝗')) {
    ctx.strokeStyle = '#6E1612';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(-4.0, -1.4);
    ctx.quadraticCurveTo(-1.2, -3.2, 0, -0.4);
    ctx.quadraticCurveTo(1.2, -3.2, 4.0, -1.4);
    ctx.moveTo(-4.0, 1.4);
    ctx.quadraticCurveTo(-1.2, 3.2, 0, 0.4);
    ctx.quadraticCurveTo(1.2, 3.2, 4.0, 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.1, 2.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#C62E24';
    ctx.fill();
    ctx.stroke();
  } else if (disasterName.includes('洪') || disasterName.includes('水') || disasterName.includes('涝')) {
    ctx.strokeStyle = '#C62E24';
    ctx.lineWidth = 1.0;
    for (let i = 0; i < 3; i++) {
      const wy = -2.2 + i * 2.1;
      ctx.beginPath();
      ctx.moveTo(-3.5, wy);
      ctx.quadraticCurveTo(-1.7, wy - 1.6, 0, wy);
      ctx.quadraticCurveTo(1.7, wy + 1.6, 3.5, wy);
      ctx.stroke();
    }
    ctx.fillStyle = '#F0A432';
    ctx.fillRect(-1.2, -4.2, 2.4, 1.2);
  } else if (disasterName.includes('疫') || disasterName.includes('瘴')) {
    ctx.strokeStyle = '#2B5B4E';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < 3; i++) {
      const hy = -2.4 + i * 2.2;
      ctx.beginPath();
      ctx.moveTo(-3.6, hy);
      ctx.quadraticCurveTo(-1.6, hy - 1.5, 0.2, hy);
      ctx.quadraticCurveTo(2.0, hy + 1.5, 3.8, hy);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0.6, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#9E2A2B';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -4.0);
    ctx.quadraticCurveTo(2.8, -0.8, 2.2, 1.6);
    ctx.quadraticCurveTo(1.5, 3.2, 0, 3.2);
    ctx.quadraticCurveTo(-1.5, 3.2, -2.2, 1.6);
    ctx.quadraticCurveTo(-2.8, -0.8, 0, -4.0);
    ctx.closePath();
    ctx.fillStyle = '#C62E24';
    ctx.fill();
    ctx.strokeStyle = '#6E1612';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -1.6);
    ctx.quadraticCurveTo(1.3, 0.8, 0.8, 2.0);
    ctx.quadraticCurveTo(0, 2.8, -0.8, 2.0);
    ctx.quadraticCurveTo(-1.3, 0.8, 0, -1.6);
    ctx.closePath();
    ctx.fillStyle = '#F0A432';
    ctx.fill();
  }
  ctx.restore();
}

/** 巡查按验图徽：青碧印章内绘御史巡镜，标示正在巡按/勘灾核查之域。 */
function drawInspectionIconScreen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#E6F3EE';
  ctx.fill();
  ctx.strokeStyle = '#2B5B4E';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // 巡镜铜环与镜柄
  ctx.beginPath();
  ctx.arc(-0.8, -0.9, 2.35, 0, Math.PI * 2);
  ctx.fillStyle = '#FAF8F2';
  ctx.fill();
  ctx.strokeStyle = '#1E463A';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0.95, 0.85);
  ctx.lineTo(3.2, 3.1);
  ctx.strokeStyle = '#6E4B24';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 镜心高光
  ctx.beginPath();
  ctx.arc(-1.5, -1.6, 0.65, 0, Math.PI * 2);
  ctx.fillStyle = '#4B8E78';
  ctx.fill();
  ctx.restore();
}

/** 兴工营造图徽：暖赭印章内绘工尺/版筑槌，标示在办清丈、编审、水利或修城工程。 */
function drawProjectIconScreen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FBF2E3';
  ctx.fill();
  ctx.strokeStyle = '#9A6324';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // 夯槌/木工槌
  ctx.beginPath();
  ctx.moveTo(-2.6, 2.9);
  ctx.lineTo(2.1, -1.8);
  ctx.strokeStyle = '#6D4318';
  ctx.lineWidth = 1.15;
  ctx.stroke();

  ctx.save();
  ctx.translate(1.5, -1.5);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#C4812B';
  ctx.strokeStyle = '#5A340E';
  ctx.lineWidth = 0.6;
  ctx.fillRect(-2.5, -1.2, 5.0, 2.4);
  ctx.strokeRect(-2.5, -1.2, 5.0, 2.4);
  ctx.restore();
  ctx.restore();
}

/** 弹劾会审图徽：暗绛印章内绘法台令牌，标示三法司正会审按验之域。 */
function drawImpeachmentIconScreen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#F7EBEC';
  ctx.fill();
  ctx.strokeStyle = '#7A282E';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // 令牌简牍
  ctx.fillStyle = '#9E2A2B';
  ctx.strokeStyle = '#4A1518';
  ctx.lineWidth = 0.6;
  ctx.fillRect(-2.0, -3.2, 4.0, 6.4);
  ctx.strokeRect(-2.0, -3.2, 4.0, 6.4);
  ctx.strokeStyle = '#F9ECE2';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(0, -1.8);
  ctx.lineTo(0, 0.7);
  ctx.moveTo(0, 1.8);
  ctx.lineTo(0, 2.1);
  ctx.stroke();
  ctx.restore();
}

/** 蠲免恤民图徽：素玉印章内绘青禾双穗，标示正在蠲免赋税恤民之域。 */
function drawRemissionIconScreen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#ECF6F0';
  ctx.fill();
  ctx.strokeStyle = '#2E6A56';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // 稻禾茎与双穗
  ctx.strokeStyle = '#2E6A56';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(0, 3.2);
  ctx.quadraticCurveTo(0.2, 0.2, 0, -2.8);
  ctx.moveTo(0, 0.9);
  ctx.quadraticCurveTo(-2.1, -0.3, -2.4, -2.0);
  ctx.moveTo(0, 0.3);
  ctx.quadraticCurveTo(2.1, -0.8, 2.4, -2.4);
  ctx.stroke();

  ctx.fillStyle = '#6FB08C';
  ctx.beginPath();
  ctx.arc(-2.3, -2.0, 0.85, 0, Math.PI * 2);
  ctx.arc(2.3, -2.4, 0.85, 0, Math.PI * 2);
  ctx.arc(0, -3.0, 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 兵燹警讯图徽：绯红印章内绘三角警旗，标示受围、民变或边寇劫掠告警之域。 */
function drawUnrestIconScreen(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FDECEB';
  ctx.fill();
  ctx.strokeStyle = '#A82422';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  ctx.strokeStyle = '#5C1916';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-2.0, 3.2);
  ctx.lineTo(-2.0, -3.1);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-1.8, -3.0);
  ctx.lineTo(3.2, -1.2);
  ctx.lineTo(-1.8, 0.7);
  ctx.closePath();
  ctx.fillStyle = '#C82C26';
  ctx.fill();
  ctx.strokeStyle = '#6E1612';
  ctx.lineWidth = 0.55;
  ctx.stroke();
  ctx.restore();
}

/** 统一分发绘制版籍/行政地图圆形图徽（警象与进行中事项共用同一套圆章笔法） */
function drawCensusIconScreen(
  ctx: CanvasRenderingContext2D,
  kind: CensusOmenKind,
  cx: number,
  cy: number,
  s: number,
  disasterName = ''
) {
  if (kind === 'refugee') drawRefugeeIconScreen(ctx, cx, cy, s);
  else if (kind === 'high_tax') drawHighTaxIconScreen(ctx, cx, cy, s);
  else if (kind === 'disaster') drawDisasterIconScreen(ctx, cx, cy, s, disasterName);
  else if (kind === 'inspection') drawInspectionIconScreen(ctx, cx, cy, s);
  else if (kind === 'project') drawProjectIconScreen(ctx, cx, cy, s);
  else if (kind === 'impeachment') drawImpeachmentIconScreen(ctx, cx, cy, s);
  else if (kind === 'remission') drawRemissionIconScreen(ctx, cx, cy, s);
  else if (kind === 'unrest') drawUnrestIconScreen(ctx, cx, cy, s);
}

/**
 * 全图统一弯曲流光行军箭头绘制函数：
 * 可进攻（石绿）、可进犯（朱砂）、正在行军（泥金）共用同一套几何轮廓与推进动效，仅以色彩区分语义。
 */
function drawUnifiedMapArrowScreen(
  ctx: CanvasRenderingContext2D,
  params: {
    sx0: number;
    sy0: number;
    sx1: number;
    sy1: number;
    role: MapArrowRole;
    tag: string;
    showTag: boolean;
    curveSign: number;
    ls: (n: number) => number;
    animTime: number;
    pulse: number;
  }
) {
  const { sx0, sy0, sx1, sy1, role, tag, showTag, curveSign, ls, animTime, pulse } = params;
  const rawDx = sx1 - sx0;
  const rawDy = sy1 - sy0;
  const rawDist = Math.hypot(rawDx, rawDy);
  if (rawDist < 6) return;

  const ux = rawDx / rawDist;
  const uy = rawDy / rawDist;
  const trimStart = Math.min(rawDist * 0.24, ls(15));
  const trimEnd = Math.min(rawDist * 0.26, ls(17));
  const p0x = sx0 + ux * trimStart;
  const p0y = sy0 + uy * trimStart;
  const p2x = sx1 - ux * trimEnd;
  const p2y = sy1 - uy * trimEnd;

  const spanDx = p2x - p0x;
  const spanDy = p2y - p0y;
  const spanDist = Math.hypot(spanDx, spanDy);
  if (spanDist < 6) return;

  const nx = -spanDy / spanDist;
  const ny = spanDx / spanDist;
  const arcMag = Math.min(ls(28), Math.max(ls(7), spanDist * 0.16)) * curveSign;
  const cpx = (p0x + p2x) * 0.5 + nx * arcMag;
  const cpy = (p0y + p2y) * 0.5 + ny * arcMag;

  const style = MAP_ARROW_STYLES[role];

  // 1) 淡宣纸衬底光晕
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(p0x, p0y);
  ctx.quadraticCurveTo(cpx, cpy, p2x, p2y);
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.78)';
  ctx.lineWidth = ls(6.4);
  ctx.setLineDash([]);
  ctx.stroke();

  // 2) 半透明兵道底带
  ctx.strokeStyle = style.ribbon;
  ctx.lineWidth = ls(4.4);
  ctx.stroke();

  // 3) 动态流光虚线主干（钳制最小虚线周期，防止极端缩放产生过量短划堵塞 Skia）
  const arrowDashOn = Math.max(2, ls(7.5));
  const arrowDashOff = Math.max(1.5, ls(5.5));
  ctx.strokeStyle = style.primary;
  ctx.lineWidth = ls(2.25);
  ctx.setLineDash([arrowDashOn, arrowDashOff]);
  ctx.lineDashOffset = -(animTime * Math.max(8, ls(role === 'marching' ? 34 : 28)));
  ctx.stroke();
  ctx.restore();

  // 4) 沿二次贝塞尔曲线流动的高亮方向推进楔
  const evalQuad = (u: number) => {
    const inv = 1 - u;
    const x = inv * inv * p0x + 2 * inv * u * cpx + u * u * p2x;
    const y = inv * inv * p0y + 2 * inv * u * cpy + u * u * p2y;
    const tx = 2 * inv * (cpx - p0x) + 2 * u * (p2x - cpx);
    const ty = 2 * inv * (cpy - p0y) + 2 * u * (p2y - cpy);
    return { x, y, ang: Math.atan2(ty, tx) };
  };

  const chevronCount = spanDist >= ls(68) ? 3 : 2;
  const flowSpeed = role === 'marching' ? 0.72 : 0.62;
  const chevSize = ls(4.0);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'miter';
  for (let ci = 0; ci < chevronCount; ci++) {
    const rawU = (animTime * flowSpeed + ci / chevronCount) % 1;
    const u = 0.08 + rawU * 0.78;
    const fade = Math.sin(rawU * Math.PI);
    const pt = evalQuad(u);
    ctx.save();
    ctx.globalAlpha = 0.35 + fade * 0.65;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.ang);
    ctx.beginPath();
    ctx.moveTo(-chevSize, -chevSize * 0.78);
    ctx.lineTo(chevSize * 0.5, 0);
    ctx.lineTo(-chevSize, chevSize * 0.78);
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = ls(1.85);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 5) 起始锚环
  ctx.save();
  ctx.beginPath();
  ctx.arc(p0x, p0y, ls(2.8), 0, Math.PI * 2);
  ctx.fillStyle = style.primary;
  ctx.fill();
  ctx.strokeStyle = '#FAF7F0';
  ctx.lineWidth = ls(1.0);
  ctx.stroke();
  ctx.restore();

  // 6) 末端脉冲锋镝
  const tipAngle = Math.atan2(p2y - cpy, p2x - cpx);
  const tipJitter = pulse * ls(2.2);
  const tipX = p2x + Math.cos(tipAngle) * tipJitter;
  const tipY = p2y + Math.sin(tipAngle) * tipJitter;
  const headLen = ls(11.5);
  const headHalf = ls(5.4);
  const notchDepth = ls(3.0);

  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(tipAngle);
  ctx.beginPath();
  ctx.moveTo(ls(2.0), 0);
  ctx.lineTo(-headLen, -headHalf);
  ctx.lineTo(-headLen + notchDepth, 0);
  ctx.lineTo(-headLen, headHalf);
  ctx.closePath();
  ctx.fillStyle = style.primary;
  ctx.fill();
  ctx.strokeStyle = '#FAF7F0';
  ctx.lineWidth = ls(1.25);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ls(0.2), 0);
  ctx.lineTo(-headLen * 0.62, -headHalf * 0.42);
  ctx.lineTo(-headLen * 0.45, 0);
  ctx.lineTo(-headLen * 0.62, headHalf * 0.42);
  ctx.closePath();
  ctx.fillStyle = style.accent;
  ctx.fill();
  ctx.restore();

  // 7) 直角战术印签
  if (showTag && spanDist >= ls(44)) {
    const mid = evalQuad(0.5);
    const fontSize = ls(7.4);
    ctx.save();
    ctx.font = `700 ${fontSize.toFixed(2)}px ${SERIF_FONT}`;
    const tw = ctx.measureText(tag).width;
    const padX = ls(3.6);
    const boxW = tw + padX * 2;
    const boxH = ls(11.4);
    const bx = mid.x - boxW * 0.5;
    const by = mid.y - boxH * 0.5;

    ctx.fillStyle = style.tagBg;
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = 'rgba(250, 245, 232, 0.88)';
    ctx.lineWidth = ls(0.8);
    ctx.strokeRect(bx, by, boxW, boxH);

    ctx.fillStyle = '#FAF7F0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, mid.x, mid.y + ls(0.4));
    ctx.restore();
  }
}

function boundsFromEdges(edges: Array<{ pts: readonly MapPt[] }>): RectBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const edge of edges) {
    for (const pt of edge.pts) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] > maxY) maxY = pt[1];
    }
  }
  return [minX, minY, maxX, maxY];
}

function boundsFromSvgPath(d: string): RectBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const nums = d.match(/-?\d+(?:\.\d+)?/g);
  if (!nums) return [0, 0, MAP_WORLD_W, MAP_WORLD_H];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = Number(nums[i]);
    const y = Number(nums[i + 1]);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

function rectsIntersect(a: RectBounds, minX: number, minY: number, maxX: number, maxY: number): boolean {
  return a[2] >= minX && a[0] <= maxX && a[3] >= minY && a[1] <= maxY;
}

function pointInBounds(x: number, y: number, b: RectBounds): boolean {
  return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
}

let cachedCompiledGeometry: CompiledMapGeometry | null = null;

function compileWallSegment(rawSeg: RawWallSegmentGeometry): CompiledWallSegmentGeometry {
  return {
    baseLine: new Path2D(rawSeg.baseLine),
    crenellationPath: new Path2D(rawSeg.crenellationPath),
    wallBandPath: new Path2D(rawSeg.wallBandPath),
    towers: rawSeg.towers.map((t) => ({
      x: t.x,
      y: t.y,
      angleRad: (t.angle * Math.PI) / 180,
    })),
    midX: rawSeg.midX,
    midY: rawSeg.midY,
  };
}

/** 模块级 Path2D 单例编译：全部高曲折多边形、水系、四段长城与 48 座山峰合并为原生 Path2D，仅编译一次 */
export function getCompiledMapGeometry(
  raw: RawStaticMapGeometry,
  prefectureSpecs: readonly PrefectureGeoSpec[],
  mountainChains: readonly MingMountainChain[]
): CompiledMapGeometry {
  if (cachedCompiledGeometry) return cachedCompiledGeometry;

  const pfPaths: Record<string, Path2D> = {};
  const pfBounds: Record<string, RectBounds> = {};
  for (const spec of prefectureSpecs) {
    pfPaths[spec.id] = new Path2D(raw.pfPaths[spec.id]);
    pfBounds[spec.id] = boundsFromEdges(spec.edges);
  }

  const daoPaths = {} as Record<DaoId, Path2D>;
  (Object.keys(raw.daoPaths) as DaoId[]).forEach((id) => {
    daoPaths[id] = new Path2D(raw.daoPaths[id]);
  });

  const zoneTerritoryPaths: Record<string, Path2D> = {};
  const zoneTerritoryBounds: Record<string, RectBounds> = {};
  Object.entries(raw.zoneTerritoryPaths).forEach(([id, d]) => {
    zoneTerritoryPaths[id] = new Path2D(d);
    zoneTerritoryBounds[id] = boundsFromSvgPath(d);
  });

  const greatWallSegments = {} as Record<GreatWallSegmentId, CompiledWallSegmentGeometry>;
  for (const segId of GREAT_WALL_SEGMENT_ORDER) {
    greatWallSegments[segId] = compileWallSegment(raw.greatWallSegments[segId]);
  }

  // 合并全部山脉为 4 个批处理 Path2D：改用严肃苍劲的明代古刻“斧劈皴峻峰”（硬朗折线棱面、不对称主峰与断崖阴坡，彻底告别圆润山包）
  const mountainFillParts: string[] = [];
  const mountainShadowParts: string[] = [];
  const mountainOutlineParts: string[] = [];
  const mountainWrinkleParts: string[] = [];
  const f1 = (v: number) => v.toFixed(1);
  for (const chain of mountainChains) {
    for (const pk of chain.peaks) {
      let s = mapHash(`peak_${pk.x}_${pk.y}_${pk.w}_${pk.h}`);
      const rand = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };

      const hw = pk.w * 0.58;
      const baseY = pk.y + pk.h * 0.36;
      const topY = pk.y - pk.h * (0.82 + rand() * 0.16);
      const tipX = pk.x + (rand() - 0.5) * hw * 0.22;

      // 左侧险崖与副峰
      const lfX = pk.x - hw;
      const lStepX = pk.x - hw * (0.76 + rand() * 0.06);
      const lStepY = pk.y + pk.h * (0.04 + rand() * 0.08);
      const lSpurX = pk.x - hw * (0.54 + rand() * 0.08);
      const lSpurY = pk.y - pk.h * (0.30 + rand() * 0.16);
      const lNotchX = pk.x - hw * (0.34 + rand() * 0.05);
      const lNotchY = pk.y - pk.h * (0.08 + rand() * 0.10);
      const lUpperX = tipX - hw * (0.16 + rand() * 0.05);
      const lUpperY = topY + pk.h * (0.34 + rand() * 0.08);

      // 右侧陡崖与副峰
      const rUpperX = tipX + hw * (0.15 + rand() * 0.05);
      const rUpperY = topY + pk.h * (0.30 + rand() * 0.10);
      const rNotchX = pk.x + hw * (0.34 + rand() * 0.05);
      const rNotchY = pk.y - pk.h * (0.10 + rand() * 0.10);
      const rSpurX = pk.x + hw * (0.55 + rand() * 0.08);
      const rSpurY = pk.y - pk.h * (0.32 + rand() * 0.16);
      const rStepX = pk.x + hw * (0.78 + rand() * 0.05);
      const rStepY = pk.y + pk.h * (0.02 + rand() * 0.08);
      const rfX = pk.x + hw;

      // 硬朗折线山体轮廓（零贝塞尔圆弧）
      const silhouette = [
        `M ${f1(lfX)} ${f1(baseY)}`,
        `L ${f1(lStepX)} ${f1(lStepY)}`,
        `L ${f1(lSpurX)} ${f1(lSpurY)}`,
        `L ${f1(lNotchX)} ${f1(lNotchY)}`,
        `L ${f1(lUpperX)} ${f1(lUpperY)}`,
        `L ${f1(tipX)} ${f1(topY)}`,
        `L ${f1(rUpperX)} ${f1(rUpperY)}`,
        `L ${f1(rNotchX)} ${f1(rNotchY)}`,
        `L ${f1(rSpurX)} ${f1(rSpurY)}`,
        `L ${f1(rStepX)} ${f1(rStepY)}`,
        `L ${f1(rfX)} ${f1(baseY)}`,
      ].join(' ');

      // 折线主脊脉（由主峰顶下切至山麓，分割向阳坡与背阴斧劈面）
      const sp1X = tipX + hw * (0.03 + rand() * 0.05);
      const sp1Y = topY + pk.h * 0.42;
      const sp2X = tipX - hw * 0.03 + hw * rand() * 0.09;
      const sp2Y = pk.y + pk.h * 0.08;
      const spFootX = tipX + hw * (0.08 + rand() * 0.08);

      mountainFillParts.push(`${silhouette} Z`);
      mountainOutlineParts.push(silhouette);

      // 主峰东坡硬棱阴面 + 左侧副峰小阴面
      const lSpurFootX = lSpurX + hw * 0.12;
      mountainShadowParts.push(
        [
          `M ${f1(tipX)} ${f1(topY)}`,
          `L ${f1(sp1X)} ${f1(sp1Y)}`,
          `L ${f1(sp2X)} ${f1(sp2Y)}`,
          `L ${f1(spFootX)} ${f1(baseY)}`,
          `L ${f1(rfX)} ${f1(baseY)}`,
          `L ${f1(rStepX)} ${f1(rStepY)}`,
          `L ${f1(rSpurX)} ${f1(rSpurY)}`,
          `L ${f1(rNotchX)} ${f1(rNotchY)}`,
          `L ${f1(rUpperX)} ${f1(rUpperY)}`,
          'Z',
        ].join(' '),
        [
          `M ${f1(lSpurX)} ${f1(lSpurY)}`,
          `L ${f1(lSpurX + hw * 0.06)} ${f1(pk.y + pk.h * 0.08)}`,
          `L ${f1(lSpurFootX)} ${f1(baseY)}`,
          `L ${f1(lNotchX + hw * 0.05)} ${f1(baseY)}`,
          `L ${f1(lNotchX)} ${f1(lNotchY)}`,
          'Z',
        ].join(' ')
      );

      // 斧劈皴与断崖脊线（锐利斜向直笔皴纹，凸显峻拔肃穆山势）
      const rSpurRidgeX = rSpurX + hw * 0.06;
      const hatch1Y = topY + pk.h * 0.50;
      const hatch2Y = pk.y - pk.h * 0.02;
      mountainWrinkleParts.push(
        // 主脊折线
        `M ${f1(tipX)} ${f1(topY)} L ${f1(sp1X)} ${f1(sp1Y)} L ${f1(sp2X)} ${f1(sp2Y)} L ${f1(spFootX)} ${f1(baseY)}`,
        // 左右副峰陡脊
        `M ${f1(lSpurX)} ${f1(lSpurY)} L ${f1(lSpurX + hw * 0.06)} ${f1(pk.y + pk.h * 0.08)} L ${f1(lSpurFootX)} ${f1(baseY)}`,
        `M ${f1(rSpurX)} ${f1(rSpurY)} L ${f1(rSpurRidgeX)} ${f1(pk.y + pk.h * 0.06)} L ${f1(rSpurX + hw * 0.14)} ${f1(baseY)}`,
        // 东坡硬朗斧劈斜皴
        `M ${f1(sp1X + hw * 0.04)} ${f1(hatch1Y)} L ${f1(rNotchX - hw * 0.02)} ${f1(hatch1Y + pk.h * 0.24)}`,
        `M ${f1(sp2X + hw * 0.05)} ${f1(hatch2Y)} L ${f1(rSpurX - hw * 0.08)} ${f1(baseY - pk.h * 0.04)}`,
        `M ${f1(rSpurX + hw * 0.02)} ${f1(rSpurY + pk.h * 0.22)} L ${f1(rStepX - hw * 0.02)} ${f1(baseY - pk.h * 0.06)}`
      );
    }
  }

  cachedCompiledGeometry = {
    pfPaths,
    pfBounds,
    daoPaths,
    seaPath: new Path2D(raw.seaPath),
    coastSegments: raw.coastSegments.map((d) => new Path2D(d)),
    beidiPath: new Path2D(raw.beidiPath),
    neWildPath: new Path2D(raw.neWildPath),
    xirongPath: new Path2D(raw.xirongPath),
    swWildPath: new Path2D(raw.swWildPath),
    swRidgeLines: raw.swRidgeLines.map((d) => new Path2D(d)),
    zoneTerritoryPaths,
    zoneTerritoryBounds,
    islands: raw.islands.map((d) => new Path2D(d)),
    yunzeLakePath: new Path2D(raw.yunzeLakePath),
    yunhuLakePath: new Path2D(raw.yunhuLakePath),
    sourcePools: raw.sourcePools.map((d) => new Path2D(d)),
    greatWallSegments,
    rivers: raw.rivers.map((r) => ({
      fillPath: new Path2D(r.fillPath),
      leftBankPath: new Path2D(r.leftBankPath),
      rightBankPath: new Path2D(r.rightBankPath),
      waveLines: r.waveLines.map((w) => new Path2D(w)),
    })),
    mountainFill: new Path2D(mountainFillParts.join(' ')),
    mountainShadow: new Path2D(mountainShadowParts.join(' ')),
    mountainOutline: new Path2D(mountainOutlineParts.join(' ')),
    mountainWrinkle: new Path2D(mountainWrinkleParts.join(' ')),
  };

  return cachedCompiledGeometry;
}

/** 按需惰性缓存县界 Path2D（含去重内部虚线县界）：只在真正放大到某府或查看某府辖县时计算一次 */
interface CompiledCountySet {
  shapes: Record<string, CompiledCountyShape>;
  internalBorderPath: Path2D;
}
const compiledCountyCache = new Map<string, CompiledCountySet>();

export function getCompiledCountyShapes(
  spec: PrefectureGeoSpec,
  countyIds: string[]
): CompiledCountySet {
  const key = `${spec.id}:${countyIds.join(',')}`;
  const hit = compiledCountyCache.get(key);
  if (hit) return hit;

  const { paths, anchors, internalBorderPath } = buildCountyCells(
    spec.edges,
    countyIds,
    mapHash(`county_${spec.id}`),
    (pts, seed) =>
      fractureCartographicEdge(pts, seed, {
        roughness: 0.26,
        targetSegLen: 2.8,
        minSegLen: 1.1,
        maxIterations: 5,
        decay: 0.72,
      })
  );
  const shapes: Record<string, CompiledCountyShape> = {};
  for (const cid of countyIds) {
    const anchor = anchors[cid] ?? [spec.cx, spec.cy];
    shapes[cid] = {
      path2D: new Path2D(paths[cid] ?? ''),
      cx: anchor[0],
      cy: anchor[1],
    };
  }
  const result: CompiledCountySet = {
    shapes,
    internalBorderPath: new Path2D(internalBorderPath),
  };
  compiledCountyCache.set(key, result);
  return result;
}

/** 轻量离线纹理缓存（8x8 斜线、44x16 海波与 96x96 战守迷雾云气），GPU 硬件加速无 SVG pattern 开销 */
interface CachedPatterns {
  seaWaves: CanvasPattern | null;
  selectedHatch: CanvasPattern | null;
  warFog: CanvasPattern | null;
}

const patternCache = new WeakMap<CanvasRenderingContext2D, CachedPatterns>();

function getCanvasPatterns(ctx: CanvasRenderingContext2D): CachedPatterns {
  const cached = patternCache.get(ctx);
  if (cached) return cached;

  const waveCanvas = document.createElement('canvas');
  waveCanvas.width = 44;
  waveCanvas.height = 16;
  const wctx = waveCanvas.getContext('2d');
  if (wctx) {
    wctx.strokeStyle = 'rgba(64, 92, 88, 0.14)';
    wctx.lineWidth = 0.75;
    wctx.beginPath();
    wctx.moveTo(0, 8);
    wctx.quadraticCurveTo(5.5, 4.5, 11, 8);
    wctx.quadraticCurveTo(16.5, 11.5, 22, 8);
    wctx.quadraticCurveTo(27.5, 4.5, 33, 8);
    wctx.quadraticCurveTo(38.5, 11.5, 44, 8);
    wctx.stroke();
  }

  const hatchCanvas = document.createElement('canvas');
  hatchCanvas.width = 8;
  hatchCanvas.height = 8;
  const hctx = hatchCanvas.getContext('2d');
  if (hctx) {
    hctx.strokeStyle = 'rgba(158, 42, 43, 0.15)';
    hctx.lineWidth = 1.15;
    hctx.beginPath();
    hctx.moveTo(0, 8);
    hctx.lineTo(8, 0);
    hctx.moveTo(-4, 4);
    hctx.lineTo(4, -4);
    hctx.moveTo(4, 12);
    hctx.lineTo(12, 4);
    hctx.stroke();
  }

  // 战守舆图未接壤迷雾：预烘焙 192x192 无缝水墨云气平铺纹（一次生成复用，零逐帧 clip / 渐变开销）
  const fogCanvas = document.createElement('canvas');
  fogCanvas.width = 192;
  fogCanvas.height = 192;
  const fctx = fogCanvas.getContext('2d');
  if (fctx) {
    const puffs: ReadonlyArray<[number, number, number, string]> = [
      [32, 34, 44, 'rgba(236, 241, 239, 0.56)'],
      [112, 26, 40, 'rgba(116, 128, 132, 0.30)'],
      [168, 44, 46, 'rgba(232, 238, 236, 0.50)'],
      [74, 88, 52, 'rgba(238, 242, 240, 0.58)'],
      [148, 102, 44, 'rgba(112, 124, 128, 0.32)'],
      [26, 134, 46, 'rgba(118, 130, 134, 0.28)'],
      [104, 154, 48, 'rgba(234, 240, 238, 0.52)'],
      [172, 162, 42, 'rgba(228, 234, 232, 0.46)'],
    ];
    for (const [px, py, pr, col] of puffs) {
      // 跨边界环绕绘制以保证无缝平铺
      for (const ox of [-192, 0, 192]) {
        for (const oy of [-192, 0, 192]) {
          const cx = px + ox;
          const cy = py + oy;
          if (cx + pr < 0 || cx - pr > 192 || cy + pr < 0 || cy - pr > 192) continue;
          const grad = fctx.createRadialGradient(cx, cy, pr * 0.1, cx, cy, pr);
          grad.addColorStop(0, col);
          grad.addColorStop(0.58, col.replace(/[\d.]+\)$/, '0.18)'));
          grad.addColorStop(1, 'rgba(170, 180, 182, 0)');
          fctx.fillStyle = grad;
          fctx.beginPath();
          fctx.arc(cx, cy, pr, 0, Math.PI * 2);
          fctx.fill();
        }
      }
    }
    // 传统古图云带淡笔
    fctx.strokeStyle = 'rgba(246, 248, 246, 0.34)';
    fctx.lineWidth = 1.25;
    fctx.beginPath();
    fctx.moveTo(0, 48);
    fctx.bezierCurveTo(32, 34, 64, 62, 96, 48);
    fctx.bezierCurveTo(128, 34, 160, 62, 192, 48);
    fctx.moveTo(0, 118);
    fctx.bezierCurveTo(36, 102, 72, 134, 108, 116);
    fctx.bezierCurveTo(140, 100, 166, 130, 192, 118);
    fctx.moveTo(0, 174);
    fctx.bezierCurveTo(44, 160, 88, 186, 132, 172);
    fctx.bezierCurveTo(158, 164, 176, 178, 192, 174);
    fctx.stroke();
  }

  const patterns: CachedPatterns = {
    seaWaves: ctx.createPattern(waveCanvas, 'repeat'),
    selectedHatch: ctx.createPattern(hatchCanvas, 'repeat'),
    warFog: ctx.createPattern(fogCanvas, 'repeat'),
  };
  patternCache.set(ctx, patterns);
  return patterns;
}

export function clampCamera(cam: MapCamera, canvasW: number, canvasH: number): MapCamera {
  const zoom = Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, cam.zoom));
  const safeW = Math.max(1, canvasW);
  const safeH = Math.max(1, canvasH);
  const baseScale = Math.min(safeW / MAP_WORLD_W, safeH / MAP_WORLD_H);
  const effScale = baseScale * zoom;
  const visibleWorldW = safeW / effScale;
  const visibleWorldH = safeH / effScale;

  let cx: number;
  if (visibleWorldW >= MAP_WORLD_W) {
    cx = MAP_WORLD_W / 2;
  } else {
    const halfW = visibleWorldW / 2;
    cx = Math.max(halfW, Math.min(MAP_WORLD_W - halfW, cam.cx));
  }

  let cy: number;
  if (visibleWorldH >= MAP_WORLD_H) {
    cy = MAP_WORLD_H / 2;
  } else {
    const halfH = visibleWorldH / 2;
    cy = Math.max(halfH, Math.min(MAP_WORLD_H - halfH, cam.cy));
  }

  return { cx, cy, zoom };
}

export function computeCameraTransform(cam: MapCamera, canvasW: number, canvasH: number): CameraTransform {
  const safeW = Math.max(1, canvasW);
  const safeH = Math.max(1, canvasH);
  const baseScale = Math.min(safeW / MAP_WORLD_W, safeH / MAP_WORLD_H);
  const effScale = baseScale * cam.zoom;
  const offsetX = safeW / 2 - cam.cx * effScale;
  const offsetY = safeH / 2 - cam.cy * effScale;

  const mapLeft = offsetX;
  const mapTop = offsetY;
  const mapRight = offsetX + MAP_WORLD_W * effScale;
  const mapBottom = offsetY + MAP_WORLD_H * effScale;

  const frameLeft = Math.max(0, mapLeft);
  const frameTop = Math.max(0, mapTop);
  const frameRight = Math.min(safeW, mapRight);
  const frameBottom = Math.min(safeH, mapBottom);

  const viewMinX = Math.max(0, (frameLeft - offsetX) / effScale);
  const viewMinY = Math.max(0, (frameTop - offsetY) / effScale);
  const viewMaxX = Math.min(MAP_WORLD_W, (frameRight - offsetX) / effScale);
  const viewMaxY = Math.min(MAP_WORLD_H, (frameBottom - offsetY) / effScale);

  return {
    baseScale,
    effScale,
    offsetX,
    offsetY,
    viewMinX,
    viewMinY,
    viewMaxX,
    viewMaxY,
    frameLeft,
    frameTop,
    frameRight,
    frameBottom,
    frameW: Math.max(1, frameRight - frameLeft),
    frameH: Math.max(1, frameBottom - frameTop),
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  t: CameraTransform
): [number, number] {
  return [(sx - t.offsetX) / t.effScale, (sy - t.offsetY) / t.effScale];
}

export function focusToCamera(
  focus: MapFocus,
  canvasW: number,
  canvasH: number,
  prefectureSpecs: readonly PrefectureGeoSpec[],
  daoOutlineMeta: Record<DaoId, DaoOutlineSpec>
): MapCamera {
  if (focus.kind === 'all') {
    return { cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 };
  }
  if (focus.kind === 'dao') {
    const meta = daoOutlineMeta[focus.daoId];
    if (!meta) return { cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 };
    const zoom = Math.min(MAP_MAX_ZOOM, Math.min(MAP_WORLD_W / 236, MAP_WORLD_H / 184));
    return clampCamera({ cx: meta.ovalX, cy: meta.ovalY, zoom }, canvasW, canvasH);
  }
  if (focus.kind === 'prefecture') {
    const spec = prefectureSpecs.find((s) => s.id === focus.pfId);
    if (!spec) return { cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 };
    const zoom = Math.min(MAP_MAX_ZOOM, Math.min(MAP_WORLD_W / 128, MAP_WORLD_H / 100));
    return clampCamera({ cx: spec.cx, cy: spec.cy, zoom }, canvasW, canvasH);
  }
  const coord =
    focus.zoneId === 'bd_wall_pass'
      ? { x: XUANSHUO_PASS_POS[0], y: XUANSHUO_PASS_POS[1] }
      : focus.zoneId === 'xr_passes'
      ? { x: SHIMEN_PASS_POS[0], y: SHIMEN_PASS_POS[1] }
      : ZONE_COORDS[focus.zoneId];
  if (!coord) return { cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 };
  const zoom = Math.min(MAP_MAX_ZOOM, Math.min(MAP_WORLD_W / 192, MAP_WORLD_H / 152));
  return clampCamera({ cx: coord.x, cy: coord.y, zoom }, canvasW, canvasH);
}

/** 根据视图模式与实况指标决定府州地块底色（总览：古卷暖宣；版籍：民心流民色谱；战守：防务兵备色谱） */
function resolvePrefectureFill(
  spec: PrefectureGeoSpec,
  metrics: PrefectureMetrics | undefined,
  viewMode: MapViewMode,
  isSelected: boolean,
  isHovered: boolean,
  theme: MapAtmosphereTheme
): string {
  if (metrics?.occupiedBy) {
    return viewMode === 'war' ? '#CA9E99' : '#D9B9B0';
  }
  if (isSelected) return theme.pfSelectedFill;
  if (isHovered) return theme.pfHoverFill;

  if (viewMode === 'census' && metrics) {
    // 版籍色块只辨贫富；流民、重赋、灾情一律走图徽，不再混进底色。
    return WEALTH_TIER_META[metrics.wealthTier].fill;
  }

  if (viewMode === 'war' && metrics) {
    if (metrics.underSiege) return '#CFA39E';
    if (metrics.daoUnderSiege || metrics.fortification < 55) return '#E0C4B8';
    if (metrics.isMilitaryZone && metrics.fortification >= 65) return '#C5D5CE';
    if (metrics.daoId === 'jingji' || metrics.garrisonShare >= 8000) return '#D2DCD8';
    return '#E0E5E4';
  }

  return spec.tint;
}

/** 屏幕空间竖排古地图文字（高 DPI 抗锯齿、零浏览器最小字号钳制） */
function drawVerticalTextScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  text: string,
  opts: {
    fontSize: number;
    step?: number;
    fill?: string;
    fontWeight?: string | number;
    italic?: boolean;
    halo?: boolean;
    haloColor?: string;
    haloWidth?: number;
    anchorTop?: boolean;
    fontFamily?: string;
  }
) {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  const fontSize = opts.fontSize;
  const step = opts.step ?? fontSize * 1.15;
  const startY = opts.anchorTop
    ? sy + fontSize * 0.85
    : sy - ((chars.length - 1) * step) / 2 + fontSize * 0.36;

  ctx.font = `${opts.italic ? 'italic ' : ''}${opts.fontWeight ?? '500'} ${fontSize.toFixed(2)}px ${opts.fontFamily ?? SERIF_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  if (opts.halo) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = opts.haloColor ?? 'rgba(245, 238, 222, 0.85)';
    ctx.lineWidth = opts.haloWidth ?? Math.max(1.8, fontSize * 0.24);
    for (let i = 0; i < chars.length; i++) {
      ctx.strokeText(chars[i], sx, startY + i * step);
    }
  }

  ctx.fillStyle = opts.fill ?? '#2B241C';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], sx, startY + i * step);
  }
}

/**
 * 重绘明代古刻风「玄朔关」关城城楼（屏幕空间高 DPI 矢量插画）：
 * - 关成守固：梯形砖石敌台 + 券拱关门 + 女墙垛口 + 朱柱重檐歇山飞檐城楼 + 釉绿瓦顶 + 猎猎旗帜
 * - 关陷敌手：焦墨残台 + 裂拱朱砂 + 敌旗告警
 * - 在建：木架夯土台基 + 工役小旗 + 余季题注
 * - 未筑：清雅关口双峰山口石碑小识（无丑陋虚线大框；版籍视图隐去）
 */
function drawXuanShuoPassScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  s: number, // unit scale = ls(1)
  mode: 'unbuilt' | 'building' | 'built' | 'hostile',
  selected: boolean,
  caption: string,
  haloColor: string
) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (mode === 'unbuilt') {
    // 未筑关城：清雅山口双峰石碑意象（不堆叠虚线矩形块）
    if (selected) {
      ctx.beginPath();
      ctx.arc(sx, sy, s * 10.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(158, 42, 43, 0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(158, 42, 43, 0.72)';
      ctx.lineWidth = s * 1.1;
      ctx.setLineDash([s * 2.4, s * 2]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 两侧山口陡崖线条
    ctx.strokeStyle = selected ? '#9E2A2B' : 'rgba(84, 72, 56, 0.62)';
    ctx.lineWidth = s * 1.15;
    ctx.beginPath();
    ctx.moveTo(sx - s * 9, sy + s * 3.5);
    ctx.lineTo(sx - s * 4.2, sy - s * 3.2);
    ctx.lineTo(sx - s * 1.6, sy + s * 1.8);
    ctx.moveTo(sx + s * 9, sy + s * 3.5);
    ctx.lineTo(sx + s * 4.2, sy - s * 3.2);
    ctx.lineTo(sx + s * 1.6, sy + s * 1.8);
    ctx.stroke();

    // 居中关址界碑菱点
    ctx.beginPath();
    ctx.moveTo(sx, sy - s * 4.2);
    ctx.lineTo(sx + s * 2.6, sy);
    ctx.lineTo(sx, sy + s * 4.2);
    ctx.lineTo(sx - s * 2.6, sy);
    ctx.closePath();
    ctx.fillStyle = selected ? '#9E2A2B' : '#FAF5E8';
    ctx.fill();
    ctx.strokeStyle = selected ? '#FAF5E8' : 'rgba(72, 62, 48, 0.78)';
    ctx.lineWidth = s * 0.95;
    ctx.stroke();

    drawVerticalTextScreen(ctx, sx, sy - s * 20, caption, {
      fontSize: s * 8.2,
      step: s * 9.2,
      fontWeight: selected ? '700' : '500',
      fill: selected ? '#9E2A2B' : 'rgba(82, 72, 58, 0.76)',
      halo: true,
      haloColor,
    });
    ctx.restore();
    return;
  }

  if (mode === 'building') {
    // 兴筑在役：夯土台基 + 竖木架 + 橙褐工役旗
    if (selected) {
      ctx.beginPath();
      ctx.arc(sx, sy - s * 2, s * 14, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(158, 42, 43, 0.10)';
      ctx.fill();
      ctx.strokeStyle = '#9E2A2B';
      ctx.lineWidth = s * 1.2;
      ctx.stroke();
    }

    // 夯土梯形台基
    ctx.beginPath();
    ctx.moveTo(sx - s * 10.5, sy + s * 5.5);
    ctx.lineTo(sx - s * 8.2, sy - s * 1.5);
    ctx.lineTo(sx + s * 8.2, sy - s * 1.5);
    ctx.lineTo(sx + s * 10.5, sy + s * 5.5);
    ctx.closePath();
    ctx.fillStyle = '#D9C5A3';
    ctx.fill();
    ctx.strokeStyle = '#6E5536';
    ctx.lineWidth = s * 1.0;
    ctx.stroke();

    // 脚手木架
    ctx.strokeStyle = '#7A5428';
    ctx.lineWidth = s * 0.9;
    ctx.beginPath();
    ctx.moveTo(sx - s * 5.5, sy - s * 1.5);
    ctx.lineTo(sx - s * 5.5, sy - s * 9.5);
    ctx.moveTo(sx + s * 5.5, sy - s * 1.5);
    ctx.lineTo(sx + s * 5.5, sy - s * 9.5);
    ctx.moveTo(sx - s * 7.2, sy - s * 6.2);
    ctx.lineTo(sx + s * 7.2, sy - s * 6.2);
    ctx.stroke();

    // 工役小旗
    ctx.strokeStyle = '#6B3D14';
    ctx.lineWidth = s * 0.9;
    ctx.beginPath();
    ctx.moveTo(sx, sy - s * 1.5);
    ctx.lineTo(sx, sy - s * 12.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx, sy - s * 12.5);
    ctx.lineTo(sx + s * 6.5, sy - s * 10.5);
    ctx.lineTo(sx, sy - s * 8.2);
    ctx.closePath();
    ctx.fillStyle = '#B86E22';
    ctx.fill();

    drawVerticalTextScreen(ctx, sx, sy - s * 25, caption, {
      fontSize: s * 8.6,
      step: s * 9.6,
      fontWeight: '600',
      fill: '#8C5319',
      halo: true,
      haloColor,
    });
    ctx.restore();
    return;
  }

  // built（完固）或 hostile（失陷）：明代重檐歇山飞檐关城楼（复用共享绘法）
  const isHostile = mode === 'hostile';
  drawMingPassGatehouse(ctx, sx, sy, s, isHostile, selected);

  // 关名竖排题字（立于城楼正上方，清爽不遮挡城檐）
  drawVerticalTextScreen(ctx, sx, sy - s * 31, caption, {
    fontSize: s * 9.2,
    step: s * 10.4,
    fontWeight: '700',
    fill: isHostile ? '#9E2A2B' : selected ? '#9E2A2B' : '#1E463A',
    halo: true,
    haloColor,
  });

  ctx.restore();
}

/**
 * 明代重檐歇山飞檐关城楼核心绘法（玄朔关与石门三隘共用，保持全图关隘笔法一致）
 */
function drawMingPassGatehouse(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  s: number,
  isHostile: boolean,
  selected: boolean
) {
  const stoneFill = isHostile ? '#C4ADA6' : '#E7DFCE';
  const stoneStroke = isHostile ? '#6E221D' : '#334038';
  const archFill = isHostile ? '#521A16' : '#26231F';
  const pillarFill = isHostile ? '#6B201C' : '#8E2A26';
  const roofFill = isHostile ? '#5E2420' : '#2C5347';
  const roofStroke = isHostile ? '#3D1512' : '#1B362E';
  const accentColor = isHostile ? '#A82622' : '#9E2A2B';

  // 选中态外圈朱印框光晕
  if (selected) {
    ctx.beginPath();
    ctx.arc(sx, sy - s * 2, s * 17.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(158, 42, 43, 0.12)';
    ctx.fill();
    ctx.strokeStyle = '#9E2A2B';
    ctx.lineWidth = s * 1.35;
    ctx.stroke();
  }

  // 底部淡墨投影，让城楼立在山脊上
  ctx.beginPath();
  ctx.ellipse(sx, sy + s * 6.8, s * 13.5, s * 2.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(38, 32, 24, 0.16)';
  ctx.fill();

  // 1. 梯形砖石敌台基座
  ctx.beginPath();
  ctx.moveTo(sx - s * 12.6, sy + s * 6.4);
  ctx.lineTo(sx - s * 10.0, sy - s * 1.6);
  ctx.lineTo(sx + s * 10.0, sy - s * 1.6);
  ctx.lineTo(sx + s * 12.6, sy + s * 6.4);
  ctx.closePath();
  ctx.fillStyle = stoneFill;
  ctx.fill();
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = s * 1.1;
  ctx.stroke();

  // 砖石横缝肌理
  ctx.strokeStyle = isHostile ? 'rgba(110, 34, 29, 0.32)' : 'rgba(51, 64, 56, 0.24)';
  ctx.lineWidth = s * 0.55;
  ctx.beginPath();
  ctx.moveTo(sx - s * 11.4, sy + s * 2.6);
  ctx.lineTo(sx + s * 11.4, sy + s * 2.6);
  ctx.moveTo(sx - s * 10.6, sy + s * 0.2);
  ctx.lineTo(sx + s * 10.6, sy + s * 0.2);
  ctx.stroke();

  // 2. 券拱石门洞
  ctx.beginPath();
  ctx.moveTo(sx - s * 3.1, sy + s * 6.4);
  ctx.lineTo(sx - s * 3.1, sy + s * 2.2);
  ctx.arc(sx, sy + s * 2.2, s * 3.1, Math.PI, 0, false);
  ctx.lineTo(sx + s * 3.1, sy + s * 6.4);
  ctx.closePath();
  ctx.fillStyle = archFill;
  ctx.fill();
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = s * 0.7;
  ctx.stroke();

  // 3. 敌台女墙垛口（5 齿）
  ctx.fillStyle = stoneFill;
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = s * 0.75;
  for (let i = -2; i <= 2; i++) {
    const mx = sx + i * s * 4.1 - s * 1.25;
    ctx.fillRect(mx, sy - s * 3.4, s * 2.5, s * 1.85);
    ctx.strokeRect(mx, sy - s * 3.4, s * 2.5, s * 1.85);
  }

  // 4. 下层朱漆柱廊
  ctx.fillStyle = pillarFill;
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.7;
  ctx.fillRect(sx - s * 6.8, sy - s * 7.2, s * 13.6, s * 3.8);
  ctx.strokeRect(sx - s * 6.8, sy - s * 7.2, s * 13.6, s * 3.8);
  // 居中金字匾额
  ctx.fillStyle = '#F6E8C8';
  ctx.fillRect(sx - s * 2.1, sy - s * 6.4, s * 4.2, s * 1.9);

  // 5. 下檐飞翘（重檐下层）
  ctx.beginPath();
  ctx.moveTo(sx - s * 11.2, sy - s * 7.2);
  ctx.quadraticCurveTo(sx - s * 8.4, sy - s * 7.8, sx - s * 6.4, sy - s * 9.8);
  ctx.lineTo(sx + s * 6.4, sy - s * 9.8);
  ctx.quadraticCurveTo(sx + s * 8.4, sy - s * 7.8, sx + s * 11.2, sy - s * 7.2);
  ctx.quadraticCurveTo(sx, sy - s * 6.5, sx - s * 11.2, sy - s * 7.2);
  ctx.closePath();
  ctx.fillStyle = roofFill;
  ctx.fill();
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.85;
  ctx.stroke();

  // 6. 上层阁身
  ctx.fillStyle = pillarFill;
  ctx.fillRect(sx - s * 4.5, sy - s * 12.0, s * 9.0, s * 2.3);
  ctx.strokeRect(sx - s * 4.5, sy - s * 12.0, s * 9.0, s * 2.3);

  // 7. 顶层歇山飞檐大屋顶 + 正脊鸱吻
  ctx.beginPath();
  ctx.moveTo(sx - s * 8.8, sy - s * 11.8);
  ctx.quadraticCurveTo(sx - s * 5.6, sy - s * 12.6, sx - s * 3.5, sy - s * 15.2);
  ctx.lineTo(sx + s * 3.5, sy - s * 15.2);
  ctx.quadraticCurveTo(sx + s * 5.6, sy - s * 12.6, sx + s * 8.8, sy - s * 11.8);
  ctx.quadraticCurveTo(sx, sy - s * 11.2, sx - s * 8.8, sy - s * 11.8);
  ctx.closePath();
  ctx.fillStyle = roofFill;
  ctx.fill();
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.9;
  ctx.stroke();

  // 正脊与两端翘脊
  ctx.strokeStyle = isHostile ? '#D48A7E' : '#DCE4DB';
  ctx.lineWidth = s * 0.75;
  ctx.beginPath();
  ctx.moveTo(sx - s * 3.8, sy - s * 15.4);
  ctx.lineTo(sx + s * 3.8, sy - s * 15.4);
  ctx.stroke();

  // 8. 关楼右侧帅旗（守固朱红小帜，失陷斜倾黑红敌旗）
  const fx = sx + s * 9.6;
  const fy = sy - s * 1.6;
  ctx.strokeStyle = isHostile ? '#4A1512' : '#4C3D2E';
  ctx.lineWidth = s * 0.9;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(isHostile ? fx + s * 2.2 : fx, fy - s * 11.5);
  ctx.stroke();
  ctx.beginPath();
  const topX = isHostile ? fx + s * 2.2 : fx;
  ctx.moveTo(topX, fy - s * 11.2);
  ctx.lineTo(topX + s * 6.0, fy - s * 9.4);
  ctx.lineTo(topX, fy - s * 7.2);
  ctx.closePath();
  ctx.fillStyle = accentColor;
  ctx.fill();
}

/**
 * 绘制石门三隘竖向山脊（世界空间，斧劈皴叠峰）：
 * 南北两臂顺西疆界线纵向延展，中段自然劈开隘口并铺出东西关道。
 */
function drawShimenPassRidgeWorld(
  ctx: CanvasRenderingContext2D,
  viewMode: MapViewMode
) {
  const sunlitFill =
    viewMode === 'war' ? '#CBD1CC' : viewMode === 'census' ? '#DBD4C4' : '#E0D6C0';
  const shadowFill =
    viewMode === 'war' ? '#798982' : viewMode === 'census' ? '#ABA393' : '#A6967D';
  const ridgeStroke =
    viewMode === 'war' ? '#2B3F38' : viewMode === 'census' ? '#6B6254' : '#4A3F32';
  const wrinkleStroke =
    viewMode === 'war' ? 'rgba(32, 50, 44, 0.56)' : 'rgba(66, 54, 40, 0.52)';
  const spineShade =
    viewMode === 'war' ? 'rgba(54, 72, 66, 0.16)' : 'rgba(72, 58, 42, 0.15)';
  const roadStroke =
    viewMode === 'war' ? 'rgba(84, 72, 52, 0.55)' : 'rgba(108, 88, 58, 0.52)';

  ctx.save();
  ctx.globalAlpha = viewMode === 'census' ? 0.38 : 1;
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2.4;
  ctx.lineCap = 'round';

  const drawArm = (peaks: ReadonlyArray<{ x: number; y: number; w: number; h: number }>, armTag: string) => {
    // 竖向山麓淡影底带，强化「一道纵山」的连续体量感
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(peaks[0].x + 1, peaks[0].y - 6);
    for (let i = 1; i < peaks.length; i++) {
      ctx.lineTo(peaks[i].x + 1.5, peaks[i].y);
    }
    ctx.lineTo(peaks[peaks.length - 1].x + 1.2, peaks[peaks.length - 1].y + 4);
    ctx.strokeStyle = spineShade;
    ctx.lineWidth = 17;
    ctx.stroke();
    ctx.restore();

    // 由北向南叠绘硬朗斧劈皴山峰（南峰微压北峰脚麓，呈现山峦叠嶂）
    peaks.forEach((pk, idx) => {
      let seed = mapHash(`shimen_${armTag}_${idx}_${pk.x}_${pk.y}`);
      const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const hw = pk.w * 0.54;
      const baseY = pk.y + pk.h * 0.34;
      const topY = pk.y - pk.h * (0.80 + rand() * 0.14);
      const tipX = pk.x + (rand() - 0.5) * hw * 0.24;

      const lfX = pk.x - hw;
      const lSpurX = pk.x - hw * (0.56 + rand() * 0.10);
      const lSpurY = pk.y - pk.h * (0.28 + rand() * 0.14);
      const lNotchX = pk.x - hw * (0.30 + rand() * 0.06);
      const lNotchY = pk.y - pk.h * (0.04 + rand() * 0.10);

      const rNotchX = pk.x + hw * (0.32 + rand() * 0.06);
      const rNotchY = pk.y - pk.h * (0.10 + rand() * 0.10);
      const rSpurX = pk.x + hw * (0.58 + rand() * 0.08);
      const rSpurY = pk.y - pk.h * (0.32 + rand() * 0.14);
      const rfX = pk.x + hw;

      const sp1X = tipX + hw * (0.04 + rand() * 0.05);
      const sp1Y = topY + pk.h * 0.44;
      const spFootX = tipX + hw * (0.10 + rand() * 0.06);

      // 向阳西坡 + 全峰底色
      ctx.beginPath();
      ctx.moveTo(lfX, baseY);
      ctx.lineTo(lSpurX, lSpurY);
      ctx.lineTo(lNotchX, lNotchY);
      ctx.lineTo(tipX, topY);
      ctx.lineTo(rNotchX, rNotchY);
      ctx.lineTo(rSpurX, rSpurY);
      ctx.lineTo(rfX, baseY);
      ctx.closePath();
      ctx.fillStyle = sunlitFill;
      ctx.fill();

      // 背阴东坡棱面
      ctx.beginPath();
      ctx.moveTo(tipX, topY);
      ctx.lineTo(sp1X, sp1Y);
      ctx.lineTo(spFootX, baseY);
      ctx.lineTo(rfX, baseY);
      ctx.lineTo(rSpurX, rSpurY);
      ctx.lineTo(rNotchX, rNotchY);
      ctx.closePath();
      ctx.fillStyle = shadowFill;
      ctx.fill();

      // 外轮廓硬线
      ctx.beginPath();
      ctx.moveTo(lfX, baseY);
      ctx.lineTo(lSpurX, lSpurY);
      ctx.lineTo(lNotchX, lNotchY);
      ctx.lineTo(tipX, topY);
      ctx.lineTo(rNotchX, rNotchY);
      ctx.lineTo(rSpurX, rSpurY);
      ctx.lineTo(rfX, baseY);
      ctx.strokeStyle = ridgeStroke;
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // 主脊脉与斜向斧劈皴
      ctx.beginPath();
      ctx.moveTo(tipX, topY);
      ctx.lineTo(sp1X, sp1Y);
      ctx.lineTo(spFootX, baseY);
      ctx.moveTo(sp1X + hw * 0.06, sp1Y + pk.h * 0.10);
      ctx.lineTo(rNotchX + hw * 0.04, baseY - pk.h * 0.08);
      ctx.moveTo(lSpurX, lSpurY);
      ctx.lineTo(lSpurX + hw * 0.14, baseY - pk.h * 0.04);
      ctx.strokeStyle = wrinkleStroke;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    });
  };

  // 穿隘东西古道（点明两段纵山之间的天然隘口通道）
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(183, 245);
  ctx.quadraticCurveTo(193, 243.5, SHIMEN_PASS_POS[0], SHIMEN_PASS_POS[1]);
  ctx.quadraticCurveTo(211, 241, 221, 242);
  ctx.strokeStyle = roadStroke;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([2.6, 2.2]);
  ctx.stroke();
  ctx.restore();

  drawArm(SHIMEN_RIDGE_NORTH_PEAKS, 'n');
  drawArm(SHIMEN_RIDGE_SOUTH_PEAKS, 's');
  ctx.restore();
}

/**
 * 绘制石门三隘关城（屏幕空间精绘，常态完固显示，无须修建；仅失陷时转为朱黑警色）
 */
function drawShimenPassScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  s: number,
  isHostile: boolean,
  selected: boolean,
  caption: string,
  haloColor: string
) {
  const gs = s * 0.86;
  const stoneFill = isHostile ? '#C4ADA6' : '#E3DAC7';
  const stoneStroke = isHostile ? '#6E221D' : '#334038';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 关口两侧短翼墙，紧扣南北山崖，强化「两山夹峙、一关当道」的地形一体感
  ctx.fillStyle = stoneFill;
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = gs * 0.9;

  // 北翼断崖护墙
  ctx.beginPath();
  ctx.moveTo(sx - gs * 3.8, sy - gs * 10.6);
  ctx.lineTo(sx + gs * 3.8, sy - gs * 10.6);
  ctx.lineTo(sx + gs * 5.2, sy - gs * 1.4);
  ctx.lineTo(sx - gs * 5.2, sy - gs * 1.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 南翼护墙（衔接南侧崖足）
  ctx.beginPath();
  ctx.moveTo(sx - gs * 6.8, sy + gs * 4.8);
  ctx.lineTo(sx + gs * 6.8, sy + gs * 4.8);
  ctx.lineTo(sx + gs * 4.6, sy + gs * 11.4);
  ctx.lineTo(sx - gs * 4.6, sy + gs * 11.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 居中明代重檐歇山关城楼（复用共享绘法，常态常设不设未筑态）
  drawMingPassGatehouse(ctx, sx, sy, gs, isHostile, selected);

  // 竖排关名置关城西侧留白处，避开南北纵山与东侧宣威/威远文字
  drawVerticalTextScreen(ctx, sx - s * 22.5, sy, caption, {
    fontSize: s * 9.0,
    step: s * 10.0,
    fontWeight: '700',
    fill: isHostile ? '#9E2A2B' : selected ? '#9E2A2B' : '#1E463A',
    halo: true,
    haloColor,
  });

  ctx.restore();
}

/**
 * 明代古刻风「皇城」（京兆府 · 紫禁重阙）：
 * 与玄朔关同出一脉的矢量笔法与透视，升格为帝都礼制：
 * 汉白玉须弥座 + 朱红宫墙三券拱御门 + 白玉女墙垛口 + 左右小阙楼 + 朱柱重檐鎏金琉璃瓦庑殿大顶 + 翘脊鸱吻 + 皇城龙纛旗
 */
function drawImperialCityScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  s: number,
  isHostile: boolean,
  selected: boolean
) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const plinthFill = isHostile ? '#C4B0AA' : '#F3EBDC';
  const wallFill = isHostile ? '#9C7C76' : '#AE3E35';
  const wallStroke = isHostile ? '#5C1E1A' : '#58251E';
  const archFill = isHostile ? '#4A1815' : '#261D19';
  const merlonFill = isHostile ? '#C9B5AE' : '#F4ECE0';
  const pillarFill = isHostile ? '#6B201C' : '#962822';
  const roofLowerFill = isHostile ? '#5E2420' : '#C68F27';
  const roofUpperFill = isHostile ? '#6A2924' : '#D49E32';
  const roofStroke = isHostile ? '#3D1512' : '#65410E';
  const ridgeColor = isHostile ? '#D48A7E' : '#FCF1C8';
  const flagFill = isHostile ? '#8C201C' : '#A62422';

  // 选中态外圈朱印光晕
  if (selected) {
    ctx.beginPath();
    ctx.arc(sx, sy - s * 2.2, s * 17.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(158, 42, 43, 0.13)';
    ctx.fill();
    ctx.strokeStyle = '#9E2A2B';
    ctx.lineWidth = s * 1.35;
    ctx.stroke();
  }

  // 底部淡墨投影
  ctx.beginPath();
  ctx.ellipse(sx, sy + s * 6.8, s * 14.2, s * 2.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(38, 30, 22, 0.17)';
  ctx.fill();

  // 1. 梯形朱红宫城台基（下部镶汉白玉须弥座底线）
  ctx.beginPath();
  ctx.moveTo(sx - s * 13.0, sy + s * 6.2);
  ctx.lineTo(sx - s * 10.8, sy - s * 1.3);
  ctx.lineTo(sx + s * 10.8, sy - s * 1.3);
  ctx.lineTo(sx + s * 13.0, sy + s * 6.2);
  ctx.closePath();
  ctx.fillStyle = wallFill;
  ctx.fill();
  ctx.strokeStyle = wallStroke;
  ctx.lineWidth = s * 1.05;
  ctx.stroke();

  // 底部汉白玉须弥石基条
  ctx.beginPath();
  ctx.moveTo(sx - s * 13.0, sy + s * 6.2);
  ctx.lineTo(sx - s * 12.4, sy + s * 4.5);
  ctx.lineTo(sx + s * 12.4, sy + s * 4.5);
  ctx.lineTo(sx + s * 13.0, sy + s * 6.2);
  ctx.closePath();
  ctx.fillStyle = plinthFill;
  ctx.fill();
  ctx.strokeStyle = wallStroke;
  ctx.lineWidth = s * 0.7;
  ctx.stroke();

  // 宫墙砖石横缝肌理
  ctx.strokeStyle = isHostile ? 'rgba(92, 30, 26, 0.30)' : 'rgba(248, 232, 204, 0.24)';
  ctx.lineWidth = s * 0.5;
  ctx.beginPath();
  ctx.moveTo(sx - s * 11.7, sy + s * 2.1);
  ctx.lineTo(sx + s * 11.7, sy + s * 2.1);
  ctx.moveTo(sx - s * 11.2, sy + s * 0.2);
  ctx.lineTo(sx + s * 11.2, sy + s * 0.2);
  ctx.stroke();

  // 2. 承天三券拱御门（正中御门高阔，左右掖门对称）
  // 中门
  ctx.beginPath();
  ctx.moveTo(sx - s * 2.35, sy + s * 6.2);
  ctx.lineTo(sx - s * 2.35, sy + s * 2.1);
  ctx.arc(sx, sy + s * 2.1, s * 2.35, Math.PI, 0, false);
  ctx.lineTo(sx + s * 2.35, sy + s * 6.2);
  ctx.closePath();
  ctx.fillStyle = archFill;
  ctx.fill();
  ctx.strokeStyle = plinthFill;
  ctx.lineWidth = s * 0.65;
  ctx.stroke();

  // 左右掖门
  for (const dir of [-1, 1]) {
    const ax = sx + dir * s * 6.1;
    ctx.beginPath();
    ctx.moveTo(ax - s * 1.35, sy + s * 6.2);
    ctx.lineTo(ax - s * 1.35, sy + s * 3.4);
    ctx.arc(ax, sy + s * 3.4, s * 1.35, Math.PI, 0, false);
    ctx.lineTo(ax + s * 1.35, sy + s * 6.2);
    ctx.closePath();
    ctx.fillStyle = archFill;
    ctx.fill();
    ctx.strokeStyle = plinthFill;
    ctx.lineWidth = s * 0.55;
    ctx.stroke();
  }

  // 3. 汉白玉女墙垛口（5 齿）
  ctx.fillStyle = merlonFill;
  ctx.strokeStyle = wallStroke;
  ctx.lineWidth = s * 0.7;
  for (let i = -2; i <= 2; i++) {
    const mx = sx + i * s * 4.35 - s * 1.2;
    ctx.fillRect(mx, sy - s * 2.95, s * 2.4, s * 1.65);
    ctx.strokeRect(mx, sy - s * 2.95, s * 2.4, s * 1.65);
  }

  // 4. 左右宫城小阙楼（凸显紫禁重阙气势）
  for (const dir of [-1, 1]) {
    const kx = sx + dir * s * 8.6;
    ctx.fillStyle = pillarFill;
    ctx.strokeStyle = roofStroke;
    ctx.lineWidth = s * 0.65;
    ctx.fillRect(kx - s * 1.55, sy - s * 5.6, s * 3.1, s * 2.65);
    ctx.strokeRect(kx - s * 1.55, sy - s * 5.6, s * 3.1, s * 2.65);

    ctx.beginPath();
    ctx.moveTo(kx - s * 3.0, sy - s * 5.5);
    ctx.quadraticCurveTo(kx - s * 1.6, sy - s * 6.1, kx - s * 0.9, sy - s * 7.6);
    ctx.lineTo(kx + s * 0.9, sy - s * 7.6);
    ctx.quadraticCurveTo(kx + s * 1.6, sy - s * 6.1, kx + s * 3.0, sy - s * 5.5);
    ctx.quadraticCurveTo(kx, sy - s * 5.1, kx - s * 3.0, sy - s * 5.5);
    ctx.closePath();
    ctx.fillStyle = roofLowerFill;
    ctx.fill();
    ctx.strokeStyle = roofStroke;
    ctx.lineWidth = s * 0.7;
    ctx.stroke();
  }

  // 5. 正殿下层朱漆柱廊 + 御笔金匾
  ctx.fillStyle = pillarFill;
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.72;
  ctx.fillRect(sx - s * 6.9, sy - s * 6.9, s * 13.8, s * 3.95);
  ctx.strokeRect(sx - s * 6.9, sy - s * 6.9, s * 13.8, s * 3.95);
  // 廊柱竖纹
  ctx.strokeStyle = isHostile ? 'rgba(61, 21, 18, 0.55)' : 'rgba(250, 224, 152, 0.45)';
  ctx.lineWidth = s * 0.55;
  ctx.beginPath();
  for (const px of [-4.4, -2.3, 2.3, 4.4]) {
    ctx.moveTo(sx + s * px, sy - s * 6.8);
    ctx.lineTo(sx + s * px, sy - s * 3.1);
  }
  ctx.stroke();
  // 居中金字御匾
  ctx.fillStyle = isHostile ? '#D4B09A' : '#FAE5A2';
  ctx.fillRect(sx - s * 2.1, sy - s * 6.15, s * 4.2, s * 1.85);
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.45;
  ctx.strokeRect(sx - s * 2.1, sy - s * 6.15, s * 4.2, s * 1.85);

  // 6. 重檐下层鎏金琉璃飞檐
  ctx.beginPath();
  ctx.moveTo(sx - s * 11.4, sy - s * 6.8);
  ctx.quadraticCurveTo(sx - s * 8.4, sy - s * 7.5, sx - s * 6.4, sy - s * 9.7);
  ctx.lineTo(sx + s * 6.4, sy - s * 9.7);
  ctx.quadraticCurveTo(sx + s * 8.4, sy - s * 7.5, sx + s * 11.4, sy - s * 6.8);
  ctx.quadraticCurveTo(sx, sy - s * 6.1, sx - s * 11.4, sy - s * 6.8);
  ctx.closePath();
  ctx.fillStyle = roofLowerFill;
  ctx.fill();
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.85;
  ctx.stroke();

  // 7. 上层殿阁朱身
  ctx.fillStyle = pillarFill;
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.7;
  ctx.fillRect(sx - s * 4.7, sy - s * 11.9, s * 9.4, s * 2.3);
  ctx.strokeRect(sx - s * 4.7, sy - s * 11.9, s * 9.4, s * 2.3);

  // 8. 顶层鎏金重檐庑殿大顶 + 亮金正脊与两端翘脊鸱吻
  ctx.beginPath();
  ctx.moveTo(sx - s * 9.1, sy - s * 11.7);
  ctx.quadraticCurveTo(sx - s * 5.8, sy - s * 12.6, sx - s * 3.7, sy - s * 15.3);
  ctx.lineTo(sx + s * 3.7, sy - s * 15.3);
  ctx.quadraticCurveTo(sx + s * 5.8, sy - s * 12.6, sx + s * 9.1, sy - s * 11.7);
  ctx.quadraticCurveTo(sx, sy - s * 11.0, sx - s * 9.1, sy - s * 11.7);
  ctx.closePath();
  ctx.fillStyle = roofUpperFill;
  ctx.fill();
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.9;
  ctx.stroke();

  // 正脊与两端微翘鸱吻
  ctx.strokeStyle = ridgeColor;
  ctx.lineWidth = s * 0.85;
  ctx.beginPath();
  ctx.moveTo(sx - s * 4.2, sy - s * 15.9);
  ctx.lineTo(sx - s * 3.6, sy - s * 15.4);
  ctx.lineTo(sx + s * 3.6, sy - s * 15.4);
  ctx.lineTo(sx + s * 4.2, sy - s * 15.9);
  ctx.stroke();

  // 9. 右侧皇城龙纛旗（紧贴宫城东隅，留足与右侧竖排「京兆府」间距）
  const fx = sx + s * 9.6;
  const fy = sy - s * 1.3;
  const topX = isHostile ? fx + s * 1.9 : fx;
  ctx.strokeStyle = isHostile ? '#4A1512' : '#65410E';
  ctx.lineWidth = s * 0.85;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(topX, fy - s * 11.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(topX, fy - s * 11.3);
  ctx.lineTo(topX + s * 4.6, fy - s * 9.7);
  ctx.lineTo(topX, fy - s * 7.8);
  ctx.closePath();
  ctx.fillStyle = flagFill;
  ctx.fill();
  ctx.strokeStyle = isHostile ? '#4A1512' : '#E2B44C';
  ctx.lineWidth = s * 0.55;
  ctx.stroke();

  ctx.restore();
}

/**
 * 明代古刻风「地方首府」（六道治所府城城楼）：
 * 与玄朔关完全一致的砖石敌台、券拱城门、垛口、朱漆柱廊、双层歇山飞檐与帅旗笔法
 * 改以官式「黛青瓦顶」与略精炼尺幅区分于鎏金皇城与釉绿边关。
 */
function drawRegionalSeatScreen(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  s: number,
  isHostile: boolean,
  selected: boolean
) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const stoneFill = isHostile ? '#C4ADA6' : '#E7E0CF';
  const stoneStroke = isHostile ? '#6E221D' : '#363C40';
  const archFill = isHostile ? '#521A16' : '#262320';
  const pillarFill = isHostile ? '#6B201C' : '#8E2A26';
  const roofFill = isHostile ? '#5E2420' : '#3B5260';
  const roofStroke = isHostile ? '#3D1512' : '#202E38';
  const ridgeColor = isHostile ? '#D48A7E' : '#DCE5EA';
  const accentColor = isHostile ? '#A82622' : '#9E2A2B';

  // 选中态外圈朱印光晕
  if (selected) {
    ctx.beginPath();
    ctx.arc(sx, sy - s * 1.6, s * 14.0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(158, 42, 43, 0.12)';
    ctx.fill();
    ctx.strokeStyle = '#9E2A2B';
    ctx.lineWidth = s * 1.2;
    ctx.stroke();
  }

  // 底部淡墨投影
  ctx.beginPath();
  ctx.ellipse(sx, sy + s * 5.4, s * 10.6, s * 2.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(38, 32, 24, 0.15)';
  ctx.fill();

  // 1. 梯形砖石府城台基
  ctx.beginPath();
  ctx.moveTo(sx - s * 9.8, sy + s * 5.0);
  ctx.lineTo(sx - s * 7.8, sy - s * 1.2);
  ctx.lineTo(sx + s * 7.8, sy - s * 1.2);
  ctx.lineTo(sx + s * 9.8, sy + s * 5.0);
  ctx.closePath();
  ctx.fillStyle = stoneFill;
  ctx.fill();
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = s * 0.95;
  ctx.stroke();

  // 砖石横缝肌理
  ctx.strokeStyle = isHostile ? 'rgba(110, 34, 29, 0.30)' : 'rgba(54, 60, 64, 0.22)';
  ctx.lineWidth = s * 0.48;
  ctx.beginPath();
  ctx.moveTo(sx - s * 8.9, sy + s * 2.0);
  ctx.lineTo(sx + s * 8.9, sy + s * 2.0);
  ctx.moveTo(sx - s * 8.3, sy + s * 0.2);
  ctx.lineTo(sx + s * 8.3, sy + s * 0.2);
  ctx.stroke();

  // 2. 券拱城门洞
  ctx.beginPath();
  ctx.moveTo(sx - s * 2.35, sy + s * 5.0);
  ctx.lineTo(sx - s * 2.35, sy + s * 1.75);
  ctx.arc(sx, sy + s * 1.75, s * 2.35, Math.PI, 0, false);
  ctx.lineTo(sx + s * 2.35, sy + s * 5.0);
  ctx.closePath();
  ctx.fillStyle = archFill;
  ctx.fill();
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = s * 0.6;
  ctx.stroke();

  // 3. 府城女墙垛口（4 齿）
  ctx.fillStyle = stoneFill;
  ctx.strokeStyle = stoneStroke;
  ctx.lineWidth = s * 0.65;
  for (let i = 0; i < 4; i++) {
    const mx = sx + (-1.5 + i) * s * 3.9 - s * 1.05;
    ctx.fillRect(mx, sy - s * 2.7, s * 2.1, s * 1.5);
    ctx.strokeRect(mx, sy - s * 2.7, s * 2.1, s * 1.5);
  }

  // 4. 下层朱漆厅廊 + 府名匾额
  ctx.fillStyle = pillarFill;
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.65;
  ctx.fillRect(sx - s * 5.5, sy - s * 5.7, s * 11.0, s * 3.0);
  ctx.strokeRect(sx - s * 5.5, sy - s * 5.7, s * 11.0, s * 3.0);
  ctx.fillStyle = '#F6E8C8';
  ctx.fillRect(sx - s * 1.7, sy - s * 5.05, s * 3.4, s * 1.55);

  // 5. 下檐飞翘（重檐下层）
  ctx.beginPath();
  ctx.moveTo(sx - s * 8.9, sy - s * 5.7);
  ctx.quadraticCurveTo(sx - s * 6.7, sy - s * 6.2, sx - s * 5.1, sy - s * 7.8);
  ctx.lineTo(sx + s * 5.1, sy - s * 7.8);
  ctx.quadraticCurveTo(sx + s * 6.7, sy - s * 6.2, sx + s * 8.9, sy - s * 5.7);
  ctx.quadraticCurveTo(sx, sy - s * 5.15, sx - s * 8.9, sy - s * 5.7);
  ctx.closePath();
  ctx.fillStyle = roofFill;
  ctx.fill();
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.78;
  ctx.stroke();

  // 6. 上层阁身
  ctx.fillStyle = pillarFill;
  ctx.fillRect(sx - s * 3.55, sy - s * 9.5, s * 7.1, s * 1.8);
  ctx.strokeRect(sx - s * 3.55, sy - s * 9.5, s * 7.1, s * 1.8);

  // 7. 顶层歇山飞檐大屋顶 + 正脊
  ctx.beginPath();
  ctx.moveTo(sx - s * 7.1, sy - s * 9.4);
  ctx.quadraticCurveTo(sx - s * 4.5, sy - s * 10.1, sx - s * 2.8, sy - s * 12.1);
  ctx.lineTo(sx + s * 2.8, sy - s * 12.1);
  ctx.quadraticCurveTo(sx + s * 4.5, sy - s * 10.1, sx + s * 7.1, sy - s * 9.4);
  ctx.quadraticCurveTo(sx, sy - s * 8.9, sx - s * 7.1, sy - s * 9.4);
  ctx.closePath();
  ctx.fillStyle = roofFill;
  ctx.fill();
  ctx.strokeStyle = roofStroke;
  ctx.lineWidth = s * 0.82;
  ctx.stroke();

  ctx.strokeStyle = ridgeColor;
  ctx.lineWidth = s * 0.68;
  ctx.beginPath();
  ctx.moveTo(sx - s * 3.0, sy - s * 12.3);
  ctx.lineTo(sx + s * 3.0, sy - s * 12.3);
  ctx.stroke();

  // 8. 府城东隅官旗
  const fx = sx + s * 7.5;
  const fy = sy - s * 1.2;
  const topX = isHostile ? fx + s * 1.6 : fx;
  ctx.strokeStyle = isHostile ? '#4A1512' : '#4A3D2F';
  ctx.lineWidth = s * 0.78;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(topX, fy - s * 9.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(topX, fy - s * 9.0);
  ctx.lineTo(topX + s * 4.2, fy - s * 7.6);
  ctx.lineTo(topX, fy - s * 5.9);
  ctx.closePath();
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.restore();
}

function getEmbeddedLegendBox(
  t: CameraTransform,
  uiScale: number,
  legendOpen: boolean,
  itemCount: number
): { x: number; y: number; w: number; h: number; headerH: number; twoCol: boolean } {
  const twoCol = itemCount > 8;
  const rows = twoCol ? Math.ceil(itemCount / 2) : itemCount;
  const w = (twoCol ? 264 : 196) * uiScale;
  const headerH = 22 * uiScale;
  const h = (legendOpen ? 22 + rows * 17 + 10 : 24) * uiScale;
  const x = t.frameLeft + 20 * uiScale;
  const y = t.frameBottom - h - 20 * uiScale;
  return { x, y, w, h, headerH, twoCol };
}

interface CachedStaticMapLayer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  targetW: number;
  targetH: number;
  state: GameState;
  compiled: CompiledMapGeometry;
  prefectureMetrics: Record<string, PrefectureMetrics>;
  daoActivities: Partial<Record<DaoId, CensusActivityKind[]>> | undefined;
  viewMode: MapViewMode;
  overlayMode: boolean;
  activePfId: string | null;
  hoveredPfId: string | null;
  selectedDaoId: DaoId | null;
  selectedZoneId: string | null;
  showDaoCartouches: boolean;
  legendOpen: boolean;
  focusKey: string;
  cx: number;
  cy: number;
  zoom: number;
}

const staticMapLayerCache = new WeakMap<CanvasRenderingContext2D, CachedStaticMapLayer>();

function focusToCacheKey(focus: MapFocus): string {
  if (focus.kind === 'dao') return `dao:${focus.daoId}`;
  if (focus.kind === 'prefecture') return `pf:${focus.pfId}`;
  if (focus.kind === 'zone') return `z:${focus.zoneId}`;
  return 'all';
}

/** 渲染整幅九州七道舆图（静态底图按画布上下文离屏缓存，动态流光箭头与脉冲增量叠加，避免战守模式逐帧全图重绘卡顿） */
export function renderStrategicMapCanvas(
  ctx: CanvasRenderingContext2D,
  params: RenderStrategicMapParams
): void {
  if (params.canvasW <= 1 || params.canvasH <= 1) return;
  const targetW = Math.max(1, Math.round(params.canvasW * params.dpr));
  const targetH = Math.max(1, Math.round(params.canvasH * params.dpr));

  if (params.skipStaticCache) {
    renderStrategicMapStaticBase(ctx, params);
    renderStrategicMapDynamicOverlay(ctx, params);
    return;
  }

  const fKey = focusToCacheKey(params.focus);
  let cached = staticMapLayerCache.get(ctx);
  let isHit = false;

  if (cached) {
    isHit =
      cached.targetW === targetW &&
      cached.targetH === targetH &&
      cached.state === params.state &&
      cached.compiled === params.compiled &&
      cached.prefectureMetrics === params.prefectureMetrics &&
      cached.daoActivities === params.daoActivities &&
      cached.viewMode === params.viewMode &&
      cached.overlayMode === params.overlayMode &&
      cached.activePfId === params.activePfId &&
      cached.hoveredPfId === params.hoveredPfId &&
      cached.selectedDaoId === params.selectedDaoId &&
      cached.selectedZoneId === params.selectedZoneId &&
      cached.showDaoCartouches === params.showDaoCartouches &&
      cached.legendOpen === params.legendOpen &&
      cached.focusKey === fKey &&
      cached.cx === params.camera.cx &&
      cached.cy === params.camera.cy &&
      cached.zoom === params.camera.zoom;
  } else {
    const offCanvas = document.createElement('canvas');
    offCanvas.width = targetW;
    offCanvas.height = targetH;
    const offCtx = offCanvas.getContext('2d');
    if (offCtx) {
      cached = {
        canvas: offCanvas,
        ctx: offCtx,
        targetW: -1,
        targetH: -1,
        state: params.state,
        compiled: params.compiled,
        prefectureMetrics: params.prefectureMetrics,
        daoActivities: params.daoActivities,
        viewMode: params.viewMode,
        overlayMode: params.overlayMode,
        activePfId: params.activePfId,
        hoveredPfId: params.hoveredPfId,
        selectedDaoId: params.selectedDaoId,
        selectedZoneId: params.selectedZoneId,
        showDaoCartouches: params.showDaoCartouches,
        legendOpen: params.legendOpen,
        focusKey: fKey,
        cx: params.camera.cx,
        cy: params.camera.cy,
        zoom: params.camera.zoom,
      };
      staticMapLayerCache.set(ctx, cached);
    }
  }

  if (!cached) {
    renderStrategicMapStaticBase(ctx, params);
    renderStrategicMapDynamicOverlay(ctx, params);
    return;
  }

  if (!isHit) {
    if (cached.canvas.width !== targetW || cached.canvas.height !== targetH) {
      cached.canvas.width = targetW;
      cached.canvas.height = targetH;
    }
    renderStrategicMapStaticBase(cached.ctx, params);
    cached.targetW = targetW;
    cached.targetH = targetH;
    cached.state = params.state;
    cached.compiled = params.compiled;
    cached.prefectureMetrics = params.prefectureMetrics;
    cached.daoActivities = params.daoActivities;
    cached.viewMode = params.viewMode;
    cached.overlayMode = params.overlayMode;
    cached.activePfId = params.activePfId;
    cached.hoveredPfId = params.hoveredPfId;
    cached.selectedDaoId = params.selectedDaoId;
    cached.selectedZoneId = params.selectedZoneId;
    cached.showDaoCartouches = params.showDaoCartouches;
    cached.legendOpen = params.legendOpen;
    cached.focusKey = fKey;
    cached.cx = params.camera.cx;
    cached.cy = params.camera.cy;
    cached.zoom = params.camera.zoom;
  }

  // O(1) GPU 离屏位图拷贝，再叠加纯动态图层（战守流光箭头、目标脉冲边框、长城阻隔脉动）
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(cached.canvas, 0, 0);
  ctx.restore();

  renderStrategicMapDynamicOverlay(ctx, params);
}

/** 渲染不含动画时钟的静态全图（向量地形、水系山脉、行政边界、战雾、全量文字与版框） */
function renderStrategicMapStaticBase(
  ctx: CanvasRenderingContext2D,
  params: RenderStrategicMapParams
): void {
  const {
    state,
    compiled,
    camera,
    canvasW,
    canvasH,
    dpr,
    overlayMode,
    viewMode,
    focus,
    prefectureSpecs,
    daoOutlineMeta,
    waterLabels,
    mountainChains,
    prefectureMetrics,
    activePfId,
    hoveredPfId,
    selectedDaoId,
    selectedZoneId,
    showDaoCartouches,
    legendOpen,
    mapLegends,
    viewModeLabel,
    daoActivities,
  } = params;

  const theme = MAP_THEMES[viewMode];
  const t = computeCameraTransform(camera, canvasW, canvasH);
  const { effScale, offsetX, offsetY, baseScale, viewMinX, viewMinY, viewMaxX, viewMaxY } = t;
  const toSX = (wx: number) => wx * effScale + offsetX;
  const toSY = (wy: number) => wy * effScale + offsetY;

  const labelScale = Math.min(camera.zoom, 2) * baseScale;
  const ink = Math.min(1, 2 / camera.zoom);
  const ws = (base: number) => base * ink;
  const ls = (base: number) => base * labelScale;

  const mountainOpacity = MOUNTAIN_OPACITY[viewMode];
  const showStatLabels = focus.kind !== 'prefecture' && camera.zoom < 3.2;
  const showWaterLabels = focus.kind === 'all' && camera.zoom < 2.2;
  const showZoneLabels = (focus.kind === 'all' || focus.kind === 'zone') && camera.zoom < 4.5;
  const showDaoLabels = (focus.kind === 'all' || focus.kind === 'dao') && camera.zoom < 2.8;

  const patterns = getCanvasPatterns(ctx);
  const zones = Object.values(state.frontierZones);
  const wall = getGreatWallState(state);

  // 清空整块画布
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvasW, canvasH);

  // 卷面裁剪
  ctx.save();
  ctx.beginPath();
  ctx.rect(t.frameLeft, t.frameTop, t.frameW, t.frameH);
  ctx.clip();

  // =========================================================================
  // 阶段 A：世界坐标矢量层（Path2D + 单次矩阵变换）
  // =========================================================================
  ctx.setTransform(dpr * effScale, 0, 0, dpr * effScale, dpr * offsetX, dpr * offsetY);

  // 1. 视图氛围底纸 + 视口经纬格
  ctx.fillStyle = theme.paperBg;
  ctx.fillRect(0, 0, MAP_WORLD_W, MAP_WORLD_H);

  ctx.strokeStyle = theme.gridStroke;
  ctx.lineWidth = Math.max(0.25, 0.9 / Math.max(1, camera.zoom * 0.5));
  ctx.beginPath();
  const gxStart = Math.floor(viewMinX / 54) * 54;
  for (let gx = gxStart; gx <= viewMaxX; gx += 54) {
    ctx.moveTo(gx, viewMinY);
    ctx.lineTo(gx, viewMaxY);
  }
  const gyStart = Math.floor(viewMinY / 54) * 54;
  for (let gy = gyStart; gy <= viewMaxY; gy += 54) {
    ctx.moveTo(viewMinX, gy);
    ctx.lineTo(viewMaxX, gy);
  }
  ctx.stroke();

  // 2. 沧溟东海与南溟海 + 海波纹理 + 海岸双层晕染
  const seaGrad = ctx.createLinearGradient(0, 0, MAP_WORLD_W, 0);
  seaGrad.addColorStop(0, theme.seaLight);
  seaGrad.addColorStop(0.76, theme.seaLight);
  seaGrad.addColorStop(1, theme.seaDeep);
  ctx.fillStyle = seaGrad;
  ctx.fill(compiled.seaPath);

  if (patterns.seaWaves) {
    ctx.fillStyle = patterns.seaWaves;
    ctx.fill(compiled.seaPath);
  }

  ctx.save();
  ctx.clip(compiled.seaPath);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.seaWashOuter;
  ctx.lineWidth = 14;
  for (const seg of compiled.coastSegments) ctx.stroke(seg);
  ctx.strokeStyle = theme.seaWashInner;
  ctx.lineWidth = 5.5;
  for (const seg of compiled.coastSegments) ctx.stroke(seg);
  ctx.restore();

  // 3. 海岛底色（海岸线移至水系层统一绘制）
  ctx.fillStyle = theme.islandFill;
  for (const isl of compiled.islands) {
    ctx.fill(isl);
  }

  // 4. 域外大陆板块底色（严密共边拼合，仅铺底色，行政边界统移至水系之上以防河流遮挡）
  ctx.fillStyle = theme.beidiBaseFill;
  ctx.fill(compiled.beidiPath);
  ctx.fillStyle = theme.neWildBaseFill;
  ctx.fill(compiled.neWildPath);
  ctx.fillStyle = theme.xirongBaseFill;
  ctx.fill(compiled.xirongPath);
  ctx.fillStyle = theme.swWildBaseFill;
  ctx.fill(compiled.swWildPath);

  // 5. 域外两族领地拼图底色（先铺底色，边界留待河流之后勾勒）
  const visibleForeignZones: Array<{
    z: FrontierZone;
    path2D: Path2D;
    spec: (typeof ZONE_TERRITORY_SPECS)[string];
    reachable: boolean;
    bordering: boolean;
    fogged: boolean;
    inEmpire: boolean;
    sel: boolean;
  }> = [];
  ctx.save();
  ctx.globalAlpha = viewMode === 'census' ? 0.62 : 1;
  for (const z of zones) {
    if (z.id === 'bd_wall_pass') continue; // 玄朔关以明代关城楼绘制，不切草原实土
    const spec = ZONE_TERRITORY_SPECS[z.id];
    const path2D = compiled.zoneTerritoryPaths[z.id];
    const b = compiled.zoneTerritoryBounds[z.id];
    if (!spec || !path2D || (b && !rectsIntersect(b, viewMinX, viewMinY, viewMaxX, viewMaxY))) continue;

    const reachable = isZoneReachable(state, z.id);
    const bordering = isZoneBorderingEmpire(state, z.id);
    const inEmpire = isZoneInEmpire(z);
    const fogged = viewMode === 'war' && !bordering;
    const sel = !fogged && selectedZoneId === z.id;
    const atWar = state.campaigns.some((c) => c.zoneId === z.id);

    if (!fogged) {
      ctx.fillStyle = inEmpire
        ? viewMode === 'war'
          ? 'rgba(54, 114, 92, 0.34)'
          : 'rgba(76, 126, 102, 0.28)'
        : atWar
        ? 'rgba(158, 42, 43, 0.30)'
        : z.factionId === 'beidi'
        ? viewMode === 'war'
          ? 'rgba(152, 92, 54, 0.30)'
          : bordering
          ? 'rgba(152, 102, 62, 0.22)'
          : 'rgba(152, 106, 68, 0.16)'
        : viewMode === 'war'
        ? 'rgba(156, 72, 58, 0.28)'
        : bordering
        ? 'rgba(150, 78, 64, 0.20)'
        : 'rgba(148, 84, 70, 0.15)';
      ctx.fill(path2D);

      if (sel && patterns.selectedHatch) {
        ctx.fillStyle = patterns.selectedHatch;
        ctx.fill(path2D);
      }
    }
    visibleForeignZones.push({ z, path2D, spec, reachable, bordering, fogged, inEmpire, sel });
  }
  ctx.restore();

  // 6. 25 府/州/军二级地块底色（先铺底色，府界留待水系之上绘制以防河流压线）
  const visiblePrefectures: PrefectureGeoSpec[] = [];
  for (const spec of prefectureSpecs) {
    const b = compiled.pfBounds[spec.id];
    if (b && !rectsIntersect(b, viewMinX, viewMinY, viewMaxX, viewMaxY)) continue;
    visiblePrefectures.push(spec);

    const path2D = compiled.pfPaths[spec.id];
    const metrics = prefectureMetrics[spec.id];
    const isPfSelected = activePfId === spec.id;
    const isPfHovered = hoveredPfId === spec.id;

    ctx.fillStyle = resolvePrefectureFill(spec, metrics, viewMode, isPfSelected, isPfHovered, theme);
    ctx.fill(path2D);

    if (isPfSelected && patterns.selectedHatch) {
      ctx.fillStyle = patterns.selectedHatch;
      ctx.fill(path2D);
    }
  }

  // 7. 版籍视图县级地块底色（先铺底色，县界留待水系之上描边，确保任何河流都不遮挡县界）
  const countyLabelsToDraw: Array<{
    name: string;
    tax: number;
    pop: number;
    morale: number;
    isFort: boolean;
    wealthTier: WealthTier;
    cx: number;
    cy: number;
  }> = [];
  const countyBorderPaths: Path2D[] = [];
  if (viewMode === 'census') {
    const targetPfSpecs: PrefectureGeoSpec[] = [];
    if (camera.zoom >= 2.6) {
      for (const spec of visiblePrefectures) targetPfSpecs.push(spec);
    } else if (focus.kind === 'prefecture') {
      const fSpec = prefectureSpecs.find((s) => s.id === focus.pfId);
      if (fSpec) targetPfSpecs.push(fSpec);
    }

    if (targetPfSpecs.length > 0) {
      const countiesByPf: Record<
        string,
        Array<{
          id: string;
          name: string;
          taxBase: number;
          registeredPop: number;
          morale: number;
          type: string;
        }>
      > = {};
      const neededIds = new Set(targetPfSpecs.map((s) => s.id));
      for (const c of Object.values(state.counties)) {
        if (neededIds.has(c.prefectureId)) {
          (countiesByPf[c.prefectureId] ||= []).push({
            id: c.id,
            name: c.name,
            taxBase: c.taxBase,
            registeredPop: c.registeredPop ?? Math.round(c.taxBase * 12),
            morale: c.morale,
            type: c.type,
          });
        }
      }

      for (const spec of targetPfSpecs) {
        const cs = countiesByPf[spec.id];
        if (!cs || cs.length === 0) continue;
        const compiledCounties = getCompiledCountyShapes(spec, cs.map((c) => c.id));
        countyBorderPaths.push(compiledCounties.internalBorderPath);
        for (const c of cs) {
          const shape = compiledCounties.shapes[c.id];
          if (!shape) continue;
          const isFort = c.type === '寨' || c.type === '堡';
          const wealthTier = resolveWealthTier(c.taxBase, isFort);
          ctx.fillStyle = WEALTH_TIER_META[wealthTier].fill;
          ctx.fill(shape.path2D);

          if (
            shape.cx >= viewMinX - 24 &&
            shape.cx <= viewMaxX + 24 &&
            shape.cy >= viewMinY - 24 &&
            shape.cy <= viewMaxY + 24
          ) {
            countyLabelsToDraw.push({
              name: c.name,
              tax: c.taxBase,
              pop: c.registeredPop,
              morale: c.morale,
              isFort,
              wealthTier,
              cx: shape.cx,
              cy: shape.cy,
            });
          }
        }
      }
    }
  }

  // 8. 底层自然水系层（江河湖泊与海岸线 —— 严格处于所有行政区界之下，永不遮挡道界、府界、县界与域外疆界）
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 3;
  ctx.strokeStyle = theme.coastStroke;
  ctx.lineWidth = ws(1.2);
  for (const seg of compiled.coastSegments) ctx.stroke(seg);
  ctx.lineWidth = ws(0.9);
  for (const isl of compiled.islands) ctx.stroke(isl);

  ctx.strokeStyle = theme.riverBankStroke;
  ctx.lineWidth = ws(1.15);
  for (const r of compiled.rivers) {
    ctx.stroke(r.leftBankPath);
    ctx.stroke(r.rightBankPath);
  }
  ctx.lineWidth = ws(1.15);
  ctx.stroke(compiled.yunzeLakePath);
  ctx.stroke(compiled.yunhuLakePath);
  ctx.lineWidth = ws(1.0);
  for (const sp of compiled.sourcePools) ctx.stroke(sp);

  ctx.fillStyle = theme.riverFill;
  for (const r of compiled.rivers) ctx.fill(r.fillPath);
  ctx.fill(compiled.yunzeLakePath);
  ctx.fill(compiled.yunhuLakePath);
  for (const sp of compiled.sourcePools) ctx.fill(sp);

  ctx.strokeStyle = theme.riverWaveStroke;
  ctx.lineWidth = ws(0.55);
  ctx.setLineDash([ws(6), ws(4)]);
  for (const r of compiled.rivers) {
    for (const w of r.waveLines) ctx.stroke(w);
  }
  ctx.restore();

  // 9. 古刻斧劈皴峻峰山脉（处于自然地理层，与水系同列于行政边界之下，苍劲肃穆不压线）
  ctx.save();
  ctx.globalAlpha = mountainOpacity;
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2.4;
  ctx.lineCap = 'butt';
  ctx.fillStyle = theme.mountainFill;
  ctx.fill(compiled.mountainFill);
  ctx.fillStyle = theme.mountainShadow;
  ctx.fill(compiled.mountainShadow);
  ctx.strokeStyle = theme.mountainOutline;
  ctx.lineWidth = ws(0.82);
  ctx.stroke(compiled.mountainOutline);
  ctx.strokeStyle = theme.mountainWrinkle;
  ctx.lineWidth = ws(0.58);
  ctx.stroke(compiled.mountainWrinkle);
  ctx.restore();

  // 10. 全局行政与疆域边界线层（完整压在江河山川之上，永不被水系切断）
  // 10a. 域外荒原内部区划折线 + 域外两族领地内界
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 3;
  ctx.setLineDash([ws(3.5), ws(2.4)]);
  ctx.strokeStyle = theme.outerSubStroke;
  ctx.lineWidth = ws(0.8);
  for (const rl of compiled.swRidgeLines) ctx.stroke(rl);

  ctx.globalAlpha = viewMode === 'census' ? 0.62 : 1;
  for (const item of visibleForeignZones) {
    if (item.fogged) continue; // 战守视图未接壤迷雾地块由下方云雾层柔边覆写
    ctx.strokeStyle = item.sel
      ? '#9E2A2B'
      : item.inEmpire
      ? 'rgba(42, 94, 74, 0.80)'
      : item.bordering
      ? viewMode === 'war'
        ? 'rgba(108, 64, 44, 0.74)'
        : 'rgba(98, 76, 56, 0.60)'
      : 'rgba(108, 92, 72, 0.48)';
    ctx.lineWidth = ws(item.sel ? 1.65 : item.bordering || item.inEmpire ? 1.0 : 0.85);
    ctx.setLineDash(item.sel || item.inEmpire ? [] : [ws(3.5), ws(2.2)]);
    ctx.stroke(item.path2D);
  }
  ctx.restore();

  // 10b. 版籍视图县级行政界（去重后的跨县内部虚线折线，清晰压于河流之上、不与府界重影）
  if (countyBorderPaths.length > 0) {
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 3;
    ctx.strokeStyle = 'rgba(46, 86, 68, 0.72)';
    ctx.lineWidth = ws(0.82);
    ctx.setLineDash([ws(2.8), ws(2.2)]);
    for (const cPath of countyBorderPaths) {
      ctx.stroke(cPath);
    }
    ctx.restore();
  }

  // 10c. 25 府/州/军边界线
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 3;
  for (const spec of visiblePrefectures) {
    const path2D = compiled.pfPaths[spec.id];
    const metrics = prefectureMetrics[spec.id];
    const isPfSelected = activePfId === spec.id;
    const isPfHovered = hoveredPfId === spec.id;
    const isParentDaoSelected = selectedDaoId === spec.daoId;

    ctx.strokeStyle =
      metrics?.occupiedBy || metrics?.underSiege
        ? '#9E2A2B'
        : isPfSelected
        ? '#9E2A2B'
        : isPfHovered
        ? '#4E4438'
        : isParentDaoSelected
        ? 'rgba(130, 56, 48, 0.45)'
        : theme.pfBorderStroke;
    ctx.lineWidth = ws(
      metrics?.occupiedBy || metrics?.underSiege ? 1.2 : isPfSelected ? 1.5 : isPfHovered ? 1.15 : 0.82
    );
    ctx.setLineDash(isPfSelected || isPfHovered || metrics?.underSiege ? [] : [ws(3.5), ws(2.2)]);
    ctx.stroke(path2D);
  }
  ctx.restore();

  // 10d. 域外四大板块外疆界 + 七道外廓大界（最高层级边界，统一压在江河与次级界线之上）
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 3;
  ctx.setLineDash([]);
  ctx.strokeStyle = theme.outerBorderStroke;
  ctx.lineWidth = ws(1.1);
  ctx.stroke(compiled.beidiPath);
  ctx.stroke(compiled.neWildPath);
  ctx.stroke(compiled.xirongPath);
  ctx.stroke(compiled.swWildPath);

  (Object.keys(daoOutlineMeta) as DaoId[]).forEach((daoId) => {
    const isSel = selectedDaoId === daoId;
    const daoSiege = (state.sieges ?? []).some((s) => s.daoId === daoId);
    ctx.strokeStyle = isSel
      ? 'rgba(158, 42, 43, 0.85)'
      : daoSiege && viewMode === 'war'
      ? 'rgba(158, 42, 43, 0.65)'
      : theme.daoOutlineStroke;
    ctx.lineWidth = ws(isSel ? 1.95 : daoSiege && viewMode === 'war' ? 1.55 : 1.25);
    ctx.stroke(compiled.daoPaths[daoId]);
  });
  ctx.restore();

  // 11. 明代九边锯齿长城与敌台 —— 仅渲染「已修成（built）」或「战损残段（damaged）」，未修不显示！
  {
    const builtOrDamaged = GREAT_WALL_SEGMENT_ORDER.filter((segId) => {
      const st = wall.segments[segId]?.status;
      return st === 'built' || st === 'damaged';
    });
    if (builtOrDamaged.length > 0) {
      ctx.save();
      ctx.globalAlpha = viewMode === 'census' ? 0.35 : 1;
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 3;
      const halfTower = ws(2.15);
      const fullTower = ws(4.3);

      for (const segId of builtOrDamaged) {
        const segState = wall.segments[segId];
        const segGeo = compiled.greatWallSegments[segId];
        const isDamaged = segState.status === 'damaged';

        ctx.fillStyle = isDamaged
          ? 'rgba(148, 56, 46, 0.20)'
          : viewMode === 'war'
          ? 'rgba(42, 82, 68, 0.24)'
          : 'rgba(116, 98, 74, 0.22)';
        ctx.fill(segGeo.wallBandPath);

        ctx.setLineDash(isDamaged ? [ws(4.2), ws(3.2)] : []);
        ctx.strokeStyle = isDamaged
          ? 'rgba(154, 48, 42, 0.72)'
          : viewMode === 'war'
          ? 'rgba(34, 68, 56, 0.82)'
          : 'rgba(78, 62, 46, 0.68)';
        ctx.lineWidth = ws(1.15);
        ctx.stroke(segGeo.baseLine);

        ctx.strokeStyle = isDamaged
          ? 'rgba(154, 48, 42, 0.80)'
          : viewMode === 'war'
          ? 'rgba(28, 58, 48, 0.88)'
          : 'rgba(72, 56, 40, 0.76)';
        ctx.lineWidth = ws(1.05);
        ctx.stroke(segGeo.crenellationPath);

        ctx.setLineDash([]);
        ctx.fillStyle = isDamaged ? '#E8D5CF' : theme.paperBg;
        ctx.strokeStyle = isDamaged ? 'rgba(154, 48, 42, 0.82)' : 'rgba(64, 52, 38, 0.78)';
        ctx.lineWidth = ws(0.95);
        for (const tw of segGeo.towers) {
          if (tw.x < viewMinX - 8 || tw.x > viewMaxX + 8 || tw.y < viewMinY - 8 || tw.y > viewMaxY + 8) continue;
          ctx.save();
          ctx.translate(tw.x, tw.y);
          ctx.rotate(tw.angleRad);
          ctx.fillRect(-halfTower, -halfTower, fullTower, fullTower);
          ctx.strokeRect(-halfTower, -halfTower, fullTower, fullTower);
          ctx.restore();
        }

      }
      ctx.restore();
    }
  }

  // 11b. 石门三隘竖向山脊（常态自然雄险地形，毋须修建，沿西疆纵列并留隘口）
  if (
    SHIMEN_PASS_POS[0] >= viewMinX - 30 &&
    SHIMEN_PASS_POS[0] <= viewMaxX + 30 &&
    298 >= viewMinY - 10 &&
    190 <= viewMaxY + 10
  ) {
    drawShimenPassRidgeWorld(ctx, viewMode);
  }

  // 12b. 战守视图战争迷雾层：未与我朝接壤的纵深敌境覆以预烘焙水墨云气纹（无逐帧 clip / 渐变开销）
  if (viewMode === 'war') {
    ctx.save();
    for (const item of visibleForeignZones) {
      if (!item.fogged) continue;
      const { path2D } = item;

      // 雾底：高遮蔽青灰冷雾，使下层山川退隐难辨
      ctx.fillStyle = 'rgba(174, 183, 184, 0.92)';
      ctx.fill(path2D);

      if (patterns.warFog) {
        ctx.fillStyle = patterns.warFog;
        ctx.fill(path2D);
      }

      // 迷雾外沿柔烟界线
      ctx.strokeStyle = 'rgba(104, 116, 120, 0.44)';
      ctx.lineWidth = ws(1.3);
      ctx.setLineDash([ws(3.6), ws(2.6)]);
      ctx.stroke(path2D);
    }
    ctx.restore();
  }

  // =========================================================================
  // 阶段 B：屏幕坐标高 DPI 标注、治所符号、玄朔关城楼、县治点、道牌、据点与版框
  // =========================================================================
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 13. 海域与域外山原题名
  if (camera.zoom < 3.0) {
    drawVerticalTextScreen(ctx, toSX(1004), toSY(356), '沧溟东海', {
      fontSize: ls(14.5),
      step: ls(22),
      fill: theme.seaLabelFill,
    });
    drawVerticalTextScreen(ctx, toSX(900), toSY(594), '南溟海', {
      fontSize: ls(12),
      step: ls(17),
      fill: theme.seaLabelFill,
    });
    drawVerticalTextScreen(ctx, toSX(250), toSY(72), '北狄大漠草原', {
      fontSize: ls(9.8),
      step: ls(11.8),
      fontWeight: '600',
      fill: viewMode === 'census' ? 'rgba(92, 102, 92, 0.56)' : 'rgba(110, 82, 48, 0.72)',
      halo: true,
      haloColor: theme.textHalo,
    });
    drawVerticalTextScreen(ctx, toSX(908), toSY(66), '辽海荒原', {
      fontSize: ls(9.4),
      step: ls(11.2),
      fontWeight: '600',
      fill: viewMode === 'census' ? 'rgba(92, 102, 92, 0.52)' : 'rgba(94, 86, 68, 0.66)',
      halo: true,
      haloColor: theme.textHalo,
    });
    drawVerticalTextScreen(ctx, toSX(38), toSY(124), '西戎陇右高原', {
      fontSize: ls(9.8),
      step: ls(11.8),
      fontWeight: '600',
      fill: viewMode === 'census' ? 'rgba(92, 102, 92, 0.56)' : 'rgba(120, 56, 50, 0.72)',
      halo: true,
      haloColor: theme.textHalo,
    });
    drawVerticalTextScreen(ctx, toSX(78), toSY(442), '西南蛮荒山原', {
      fontSize: ls(9.8),
      step: ls(11.8),
      fontWeight: '600',
      fill: viewMode === 'census' ? 'rgba(84, 100, 86, 0.56)' : 'rgba(78, 90, 64, 0.72)',
      halo: true,
      haloColor: theme.textHalo,
    });
  }

  // 14. 域外领地地名统一由步骤 21 精绘：总览视图全图展示所有异族领地地名，战守视图未接壤领地由迷雾遮蔽不显地名

  // 15. 山脉竖排题名
  if (camera.zoom < 3.0) {
    ctx.save();
    ctx.globalAlpha = mountainOpacity;
    for (const chain of mountainChains) {
      if (!chain.name || !chain.labelPos) continue;
      const [mx, my] = chain.labelPos;
      if (mx < viewMinX - 24 || mx > viewMaxX + 24 || my < viewMinY - 36 || my > viewMaxY + 36) continue;
      drawVerticalTextScreen(ctx, toSX(mx), toSY(my), chain.name, {
        fontSize: ls(8.5),
        step: ls(9.6),
        fill: viewMode === 'war' ? 'rgba(64, 74, 82, 0.56)' : 'rgba(92, 80, 62, 0.56)',
        halo: true,
        haloColor: theme.textHalo,
      });
    }
    ctx.restore();
  }

  // 16. 河湖竖排题名
  if (showWaterLabels) {
    for (const wl of waterLabels) {
      if (wl.x < viewMinX - 20 || wl.x > viewMaxX + 20 || wl.y < viewMinY - 24 || wl.y > viewMaxY + 24) continue;
      const baseSz = wl.size ?? 8.2;
      drawVerticalTextScreen(ctx, toSX(wl.x), toSY(wl.y), wl.name, {
        fontSize: ls(baseSz),
        step: ls(baseSz + 1.4),
        fill: theme.waterLabelFill,
        italic: true,
        halo: true,
        haloColor: theme.textHalo,
      });
    }
  }

  // 17. 县治点 + 县名 + 人丁/田赋小注（版籍下钻或放大至县级时清晰呈献）
  if (countyLabelsToDraw.length > 0) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    const nameFs = ls(7.4);
    const metaFs = ls(6.0);
    for (const cty of countyLabelsToDraw) {
      const sx = toSX(cty.cx);
      const sy = toSY(cty.cy);
      const highTax = cty.tax >= 500;
      const r = ls(highTax ? 2.7 : 2.0);
      const warnDot = cty.morale < 50;

      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = warnDot ? '#9E2A2B' : highTax ? '#2E6B56' : '#6A5838';
      ctx.fill();
      ctx.strokeStyle = '#FAF7F0';
      ctx.lineWidth = ls(0.75);
      ctx.stroke();

      const tx = sx + ls(4.2);
      const ny = sy - ls(1.4);
      ctx.font = `${cty.tax >= 500 ? '700' : '500'} ${nameFs.toFixed(2)}px ${SERIF_FONT}`;
      ctx.strokeStyle = theme.textHalo;
      ctx.lineWidth = ls(1.8);
      ctx.strokeText(cty.name, tx, ny);
      ctx.fillStyle = '#24352C';
      ctx.fillText(cty.name, tx, ny);

      if (!cty.isFort) {
        const ty = sy + ls(6.4);
        const metaText = `丁${formatCompactPop(cty.pop)} · 赋${cty.tax}`;
        ctx.font = `500 ${metaFs.toFixed(2)}px ${MONO_FONT}`;
        ctx.strokeStyle = theme.textHalo;
        ctx.lineWidth = ls(1.5);
        ctx.strokeText(metaText, tx, ty);
        ctx.fillStyle = warnDot ? '#9E2A2B' : '#42594C';
        ctx.fillText(metaText, tx, ty);
      }
    }
    ctx.restore();
  }

  // 18. 25 府/州/军治所符号（皇城与六道首府绘制同款明代重檐城楼）+ 右列竖排政区名 + 左列视图专属数值小注
  ctx.save();
  for (const spec of visiblePrefectures) {
    const metrics = prefectureMetrics[spec.id];
    if (!metrics) continue;
    const isSel = activePfId === spec.id;
    const isHov = hoveredPfId === spec.id;
    const isCapital = spec.id === 'pf_jingzhao';
    const isFu = metrics.type === '府';
    const isJun = metrics.type === '军';
    const isOccupied = !!metrics.occupiedBy;
    const isSeat = metrics.isSeat;
    const isRegionalSeat = isSeat && !isCapital;
    const hasArchitecturalCity = isCapital || isRegionalSeat;

    const sxCenter = toSX(spec.cx);
    const syCenter = toSY(spec.cy);
    const nameChars = Array.from(metrics.name);
    const nameSize = ls(isCapital ? 10.6 : isFu || isJun ? 9.8 : 9.4);
    const nameStep = ls(isCapital ? 11.4 : 10.4);
    const nameTotalH = (nameChars.length - 1) * nameStep;
    const nameColX = isCapital
      ? sxCenter + ls(17.2)
      : isRegionalSeat
      ? sxCenter + ls(14.8)
      : sxCenter + ls(4.5);
    const symbolY = syCenter - nameTotalH / 2 - ls(8.5);

    // 治所符号 / 皇城重阙 / 地方首府城楼
    if (isCapital) {
      ctx.save();
      if (viewMode === 'census' && camera.zoom >= 2.6) ctx.globalAlpha = 0.78;
      drawImperialCityScreen(ctx, sxCenter - ls(4.5), syCenter + ls(2.2), ls(1), isOccupied, isSel);
      ctx.restore();
    } else if (isRegionalSeat) {
      ctx.save();
      if (viewMode === 'census' && camera.zoom >= 2.6) ctx.globalAlpha = 0.78;
      drawRegionalSeatScreen(ctx, sxCenter - ls(3.5), syCenter + ls(2.2), ls(1), isOccupied, isSel);
      ctx.restore();
    } else if (isJun) {
      const d = ls(4.2);
      ctx.beginPath();
      ctx.moveTo(nameColX, symbolY - d);
      ctx.lineTo(nameColX + d, symbolY);
      ctx.lineTo(nameColX, symbolY + d);
      ctx.lineTo(nameColX - d, symbolY);
      ctx.closePath();
      ctx.fillStyle = isSel ? '#9E2A2B' : '#FAF5E8';
      ctx.fill();
      ctx.strokeStyle = isSel ? '#FAF5E8' : viewMode === 'war' ? '#2F434D' : '#6A5A46';
      ctx.lineWidth = ls(1.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(nameColX, symbolY, ls(1.0), 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#FAF5E8' : viewMode === 'war' ? '#2F434D' : '#6A5A46';
      ctx.fill();
    } else if (isFu) {
      const s = ls(3.3);
      ctx.fillStyle = isSel ? '#9E2A2B' : '#FAF6EC';
      ctx.strokeStyle = isSel ? '#9E2A2B' : '#4E4438';
      ctx.lineWidth = ls(1.15);
      ctx.fillRect(nameColX - s, symbolY - s, s * 2, s * 2);
      ctx.strokeRect(nameColX - s, symbolY - s, s * 2, s * 2);
      ctx.beginPath();
      ctx.arc(nameColX, symbolY, ls(1.0), 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#FAF6EC' : '#4E4438';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(nameColX, symbolY, ls(2.5), 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#9E2A2B' : '#FAF6EC';
      ctx.fill();
      ctx.strokeStyle = isSel ? '#9E2A2B' : '#5A4F42';
      ctx.lineWidth = ls(1.05);
      ctx.stroke();
    }

    // 围城朱红「围」印标（战守/总览视图）
    if (metrics.underSiege && viewMode !== 'census') {
      const bx = hasArchitecturalCity ? nameColX : nameColX + ls(9.2);
      const by = symbolY;
      const br = ls(5.2);
      ctx.fillStyle = '#9E2A2B';
      ctx.strokeStyle = '#FAF7F0';
      ctx.lineWidth = ls(0.85);
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
      ctx.strokeRect(bx - br, by - br, br * 2, br * 2);
      ctx.font = `700 ${ls(7.2).toFixed(2)}px ${SERIF_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FAF7F0';
      ctx.fillText('围', bx, by + ls(0.3));
      ctx.textBaseline = 'alphabetic';
    }

    // 占领旗标（皇城与首府已在城楼本体切换为失陷残楼与斜倾敌旗，避免叠旗）
    if (isOccupied && !hasArchitecturalCity) {
      const fx = sxCenter - ls(9);
      const fy = syCenter - ls(16);
      ctx.fillStyle = '#4A1B0C';
      ctx.fillRect(fx, fy - ls(11), ls(0.9), ls(13));
      ctx.beginPath();
      ctx.moveTo(fx + ls(0.9), fy - ls(10.5));
      ctx.lineTo(fx + ls(8), fy - ls(8.6));
      ctx.lineTo(fx + ls(0.9), fy - ls(6.2));
      ctx.closePath();
      ctx.fillStyle = '#9E2A2B';
      ctx.fill();
      ctx.strokeStyle = '#4A1B0C';
      ctx.lineWidth = ls(0.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx + ls(0.45), fy - ls(11.4), ls(1), 0, Math.PI * 2);
      ctx.fillStyle = '#9E2A2B';
      ctx.fill();
    }

    // 本道治所「治」字（轻落于首府名列正上方，围城时让位于「围」印）
    if (isRegionalSeat && !isOccupied && !(metrics.underSiege && viewMode !== 'census')) {
      const zx = nameColX;
      const zy = syCenter - nameTotalH / 2 - ls(6.4);
      ctx.font = `600 ${ls(7.2).toFixed(2)}px ${SERIF_FONT}`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.textHalo;
      ctx.lineWidth = ls(1.6);
      ctx.strokeText('治', zx, zy);
      ctx.fillStyle = '#9E2A2B';
      ctx.fillText('治', zx, zy);
    }

    // 右列竖排政区名
    drawVerticalTextScreen(ctx, nameColX, syCenter + ls(2), metrics.name, {
      fontSize: nameSize,
      step: nameStep,
      fontWeight: isSel || isCapital || isFu ? '700' : '600',
      fill: isOccupied
        ? '#7A1F16'
        : isSel || isCapital
        ? '#9E2A2B'
        : isHov
        ? '#14120F'
        : theme.cartoucheInk,
      halo: true,
      haloColor: theme.textHalo,
    });

    // 左列并行竖排小注（按视图语义切换：总览=赋/民或戍/城；版籍=丁/赋或民心；战守=兵/防）
    if (showStatLabels) {
      let r1Label = metrics.statRow1Label;
      let r1Val = metrics.statRow1Val;
      let r2Label = metrics.statRow2Label;
      let r2Val = metrics.statRow2Val;
      let row2Alert = metrics.alertLow;

      if (viewMode === 'census') {
        r1Label = '丁';
        r1Val = formatCompactPop(metrics.registeredPopTotal);
        if (metrics.avgMorale < 50) {
          r2Label = '民';
          r2Val = '忧';
          row2Alert = true;
        } else {
          r2Label = '赋';
          r2Val = `${metrics.taxTotal}`;
          row2Alert = metrics.refugees >= 350;
        }
      } else if (viewMode === 'war') {
        r1Label = '兵';
        r1Val = formatCompactTroops(metrics.garrisonShare);
        r2Label = '防';
        r2Val = getShortFortificationLabel(metrics.fortification);
        row2Alert = metrics.fortification < 55 || metrics.underSiege;
      }

      const statColX = isCapital
        ? sxCenter - ls(25.8)
        : isRegionalSeat
        ? sxCenter - ls(20.8)
        : sxCenter - ls(12.2);
      const statStep = ls(7.6);
      const statStartY = syCenter - 1.5 * statStep + ls(2.2);
      const statRows = [
        { text: r1Label, isVal: false },
        { text: r1Val, isVal: true },
        { text: r2Label, isVal: false },
        { text: r2Val, isVal: true },
      ];
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.textHalo;
      ctx.lineWidth = ls(1.8);
      for (let idx = 0; idx < statRows.length; idx++) {
        const row = statRows[idx];
        const ry = statStartY + idx * statStep;
        ctx.font = `${row.isVal ? '600' : '500'} ${ls(row.isVal ? 6.2 : 6.7).toFixed(2)}px ${row.isVal ? MONO_FONT : SERIF_FONT}`;
        ctx.strokeText(row.text, statColX, ry);
        ctx.fillStyle =
          row2Alert && idx >= 2
            ? '#9E2A2B'
            : row.isVal
            ? viewMode === 'war'
              ? '#24343D'
              : viewMode === 'census'
              ? '#244234'
              : '#463E34'
            : viewMode === 'war'
            ? '#4C5E68'
            : viewMode === 'census'
            ? '#4D6B5B'
            : '#6E6456';
        ctx.fillText(row.text, statColX, ry);
      }
    }

    // 版籍视图圆徽：警象（流民/重赋/灾情）与府县精准命中的进行中事项（巡查/弹劾/兵燹等），超过 4 枚自动双排
    if (viewMode === 'census') {
      const omenKinds: CensusOmenKind[] = [];
      if (metrics.hasExcessRefugees) omenKinds.push('refugee');
      if (metrics.hasHighTax) omenKinds.push('high_tax');
      if (metrics.knownDisaster) omenKinds.push('disaster');
      if (metrics.activities && metrics.activities.length > 0) {
        for (const act of metrics.activities) {
          if (!omenKinds.includes(act)) omenKinds.push(act);
        }
      }
      if (omenKinds.length > 0) {
        const iconScale = ls(0.95);
        const gap = ls(9.6);
        const rowStep = ls(10.6);
        const maxPerRow = 4;
        const baseY = syCenter + nameTotalH / 2 + ls(10.5);
        omenKinds.forEach((kind, idx) => {
          const row = Math.floor(idx / maxPerRow);
          const col = idx % maxPerRow;
          const rowCount = Math.min(maxPerRow, omenKinds.length - row * maxPerRow);
          const startX = nameColX - ((rowCount - 1) * gap) / 2;
          const ix = startX + col * gap;
          const iy = baseY + row * rowStep;
          drawCensusIconScreen(ctx, kind, ix, iy, iconScale, metrics.knownDisaster ?? '');
        });
      }
    }
  }
  ctx.restore();

  // 19. 七道竖排椭圆道名牌（战守视图保持清晰并附本道兵力小注）
  if (showDaoCartouches && showDaoLabels) {
    ctx.save();
    ctx.globalAlpha = viewMode === 'war' ? 0.92 : 1;
    (Object.keys(daoOutlineMeta) as DaoId[]).forEach((daoId) => {
      const meta = daoOutlineMeta[daoId];
      if (meta.ovalX < viewMinX - 30 || meta.ovalX > viewMaxX + 30 || meta.ovalY < viewMinY - 40 || meta.ovalY > viewMaxY + 40) {
        return;
      }
      const dao = state.daos[daoId];
      const isSel = selectedDaoId === daoId;
      const isCapitalDao = daoId === 'jingji';
      const sx = toSX(meta.ovalX);
      const sy = toSY(meta.ovalY);
      const chars = Array.from(dao.name);
      const rx = ls(11.5);
      const ry = ls(Math.max(22, chars.length * 8.2 + 3));
      const strokeColor = isSel
        ? '#9E2A2B'
        : isCapitalDao
        ? '#8E2F2B'
        : viewMode === 'war'
        ? '#2E3D47'
        : viewMode === 'census'
        ? '#2F5242'
        : '#4C4236';
      const textColor = isSel
        ? '#9E2A2B'
        : isCapitalDao
        ? '#8E2F2B'
        : theme.cartoucheInk;

      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? theme.pfSelectedFill : theme.cartoucheBg;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = ls(isSel ? 1.65 : isCapitalDao ? 1.3 : 1.05);
      ctx.stroke();

      if (isCapitalDao || isSel) {
        ctx.save();
        ctx.globalAlpha *= 0.72;
        ctx.beginPath();
        ctx.ellipse(sx, sy, Math.max(1, rx - ls(2.1)), Math.max(1, ry - ls(2.3)), 0, 0, Math.PI * 2);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = ls(0.55);
        ctx.stroke();
        ctx.restore();
      }

      const charStep = ls(13);
      const startY = sy - ((chars.length - 1) * charStep) / 2 + ls(4);
      ctx.font = `700 ${ls(11).toFixed(2)}px ${SERIF_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = textColor;
      for (let i = 0; i < chars.length; i++) {
        ctx.fillText(chars[i], sx, startY + i * charStep);
      }

      // 战守视图：在道牌旁清晰标注全道驻军规模（如「3.6万」）
      if (viewMode === 'war') {
        const badgeText = `${dao.armyType}${formatCompactTroops(dao.troops)}`;
        ctx.font = `600 ${ls(6.6).toFixed(2)}px ${MONO_FONT}`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = theme.textHalo;
        ctx.lineWidth = ls(2.0);
        const by = sy + ry + ls(8.2);
        ctx.strokeText(badgeText, sx, by);
        ctx.fillStyle = dao.fortification < 55 ? '#9E2A2B' : '#243640';
        ctx.fillText(badgeText, sx, by);
      }

      // 版籍视图专属灾情角标 + 道级进行中事项小圆徽（巡查/兴工/弹劾/蠲免/兵燹）
      if (viewMode === 'census') {
        const disasterInfo = visibleDisasterInfo(dao);
        if (disasterInfo) {
          drawVerticalTextScreen(ctx, sx + ls(18), sy, disasterInfo.badge, {
            fontSize: ls(8.5),
            step: ls(9.6),
            fontWeight: '700',
            fill: disasterInfo.tone === 'alert' ? '#9E2A2B' : '#8A7A5C',
            halo: true,
            haloColor: theme.textHalo,
          });
        }
        const daoActs = daoActivities?.[daoId];
        if (daoActs && daoActs.length > 0) {
          const iconScale = ls(0.92);
          const gap = ls(10.4);
          const startX = sx - ((daoActs.length - 1) * gap) / 2;
          const iy = sy + ry + ls(8.5);
          daoActs.forEach((actKind, idx) => {
            drawCensusIconScreen(ctx, actKind, startX + idx * gap, iy, iconScale);
          });
        }
      }
    });
    ctx.restore();
  }

  // 20. 玄朔关明代城楼（屏幕空间精绘：仅战守/总览显示未筑关址；已筑/在建清晰呈现）
  {
    const wallZone = state.frontierZones.bd_wall_pass;
    const lost = wallZone?.status === 'hostile';
    const gateSeg = wall.segments.gate;
    const buildingSeg = GREAT_WALL_SEGMENT_ORDER.find((id) => wall.segments[id].status === 'building');
    const remain = buildingSeg ? Math.max(0, (wall.segments[buildingSeg].dueTurn ?? state.turn) - state.turn) : 0;
    const gateMode: 'unbuilt' | 'building' | 'built' | 'hostile' = lost
      ? 'hostile'
      : wallZone || gateSeg.status === 'built' || gateSeg.status === 'damaged'
      ? 'built'
      : gateSeg.status === 'building'
      ? 'building'
      : 'unbuilt';
    const caption = lost
      ? '玄朔关陷'
      : buildingSeg && gateMode !== 'built'
      ? `尚余${remain}季`
      : gateMode === 'built'
      ? '玄朔关'
      : '玄朔关址';

    const shouldRenderPass =
      gateMode !== 'unbuilt' || viewMode === 'war' || (viewMode === 'overview' && selectedZoneId === 'bd_wall_pass');

    const [px, py] = XUANSHUO_PASS_POS;
    if (
      shouldRenderPass &&
      px >= viewMinX - 35 &&
      px <= viewMaxX + 35 &&
      py >= viewMinY - 45 &&
      py <= viewMaxY + 35
    ) {
      drawXuanShuoPassScreen(
        ctx,
        toSX(px),
        toSY(py),
        ls(1),
        gateMode,
        selectedZoneId === 'bd_wall_pass',
        caption,
        theme.textHalo
      );
    }
  }

  // 20b. 石门三隘关城楼（常态完固显示，无需修建；立于竖向山脊中段隘口处）
  {
    const shimenZone = state.frontierZones.xr_passes;
    const [sxWorld, syWorld] = SHIMEN_PASS_POS;
    if (
      shimenZone &&
      sxWorld >= viewMinX - 45 &&
      sxWorld <= viewMaxX + 35 &&
      syWorld >= viewMinY - 40 &&
      syWorld <= viewMaxY + 40
    ) {
      const lost = shimenZone.status === 'hostile';
      const statusSuffix =
        shimenZone.status === 'jimi'
          ? '羁'
          : shimenZone.status === 'annexed'
          ? '归'
          : lost
          ? '陷'
          : '';
      const sx = toSX(sxWorld);
      const sy = toSY(syWorld);
      ctx.save();
      ctx.globalAlpha = viewMode === 'census' ? 0.35 : 1;
      drawShimenPassScreen(
        ctx,
        sx,
        sy,
        ls(1),
        lost,
        selectedZoneId === 'xr_passes',
        `石门三隘${statusSuffix}`,
        theme.textHalo
      );
      // 战守视图：若隘口沦陷且敌军盘踞，在关下补充定性守敌规模
      if (viewMode === 'war' && lost && (shimenZone.enemyTroops ?? 0) > 0) {
        const troopTag = `守敌${enemyTroopsEstimate(shimenZone.enemyTroops)}`;
        ctx.font = `600 ${ls(6.4).toFixed(2)}px ${MONO_FONT}`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = theme.textHalo;
        ctx.lineWidth = ls(1.8);
        ctx.strokeText(troopTag, sx, sy + ls(16));
        ctx.fillStyle = '#8F2624';
        ctx.fillText(troopTag, sx, sy + ls(16));
      }
      ctx.restore();
    }
  }

  // 21. 异族据点、隘口防线与南蛮四大峒：
  // 总览舆图：显示全部异族领地名称（类似地理地图，不展示兵力详数）
  // 战守舆图：仅显示与我接壤/已归附的领地名称与守敌规模，未接壤领地由迷雾遮蔽不显点位与地名
  ctx.save();
  ctx.globalAlpha = viewMode === 'census' ? 0.25 : 1;
  for (const z of zones) {
    if (z.id === 'bd_wall_pass' || z.id === 'xr_passes') continue; // 已由上方明代关城楼精绘
    const pt = ZONE_COORDS[z.id];
    if (!pt) continue;
    const bordering = isZoneBorderingEmpire(state, z.id);
    if (viewMode === 'war' && hasTerritory(z.id) && !bordering) continue;
    if (pt.x < viewMinX - 30 || pt.x > viewMaxX + 30 || pt.y < viewMinY - 40 || pt.y > viewMaxY + 40) continue;

    const sx = toSX(pt.x);
    const sy = toSY(pt.y);
    const isSel = selectedZoneId === z.id;
    const isActiveCampaign = state.campaigns.some((c) => c.zoneId === z.id);
    const isOwned = isZoneInEmpire(z);
    const isDeepAtlas = hasTerritory(z.id) && !bordering && !isOwned;
    const fill = isActiveCampaign
      ? '#9E2A2B'
      : isOwned
      ? '#2B5B4E'
      : isDeepAtlas
      ? '#6A5E50'
      : z.factionId === 'nanman'
      ? '#9A6324'
      : '#4F483E';

    ctx.beginPath();
    ctx.arc(sx, sy, ls(isSel ? 7.0 : isDeepAtlas ? 4.4 : 5.0), 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#FAF7F0';
    ctx.lineWidth = ls(isSel ? 2.0 : 1.25);
    ctx.stroke();

    if (showZoneLabels) {
      const baseLabel = z.name.length > 5 ? z.name.slice(0, 5) : z.name;
      const statusSuffix =
        z.status === 'jimi'
          ? '羁'
          : z.status === 'annexed'
          ? '归'
          : '';
      const fullVerticalLabel = `${baseLabel}${statusSuffix}`;
      const lblX =
        pt.labelSide === 'left'
          ? sx - ls(13.5)
          : pt.labelSide === 'right'
          ? sx + ls(13.5)
          : sx;
      const lblY = pt.labelSide === 'below' ? sy + ls(11) : sy;

      drawVerticalTextScreen(ctx, lblX, lblY, fullVerticalLabel, {
        fontSize: ls(isDeepAtlas ? 8.8 : 9.2),
        step: ls(isDeepAtlas ? 9.8 : 10.2),
        fontWeight: isSel ? '700' : '600',
        fill: isSel ? '#9E2A2B' : isOwned ? '#1E4A3B' : isDeepAtlas ? '#483F35' : '#1F1C18',
        halo: true,
        haloColor: theme.textHalo,
        anchorTop: pt.labelSide === 'below',
      });

      // 战守视图：仅对已接壤敌方据点补充守敌规模定性档（总览视图不展兵备详数）
      if (viewMode === 'war' && !isOwned && (z.enemyTroops ?? 0) > 0) {
        const troopTag = `守敌${enemyTroopsEstimate(z.enemyTroops)}`;
        ctx.font = `600 ${ls(6.4).toFixed(2)}px ${MONO_FONT}`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = theme.textHalo;
        ctx.lineWidth = ls(1.8);
        const ty = pt.labelSide === 'below' ? sy - ls(8.5) : sy + ls(12.5);
        ctx.strokeText(troopTag, sx, ty);
        ctx.fillStyle = '#8F2624';
        ctx.fillText(troopTag, sx, ty);
      }
    }
  }
  ctx.restore();

  // 动态行军箭头、接壤战术脉冲与长城阻隔脉动已分离至 renderStrategicMapDynamicOverlay（动画帧零全图重绘）

  // =========================================================================
  // 阶段 C：明代古籍双栏版框、四方方位标、九州舆图题签（随视图变题）、嵌入式凡例牌
  // =========================================================================
  const uiScale = Math.max(0.75, Math.min(1.25, baseScale));
  const u = (n: number) => n * uiScale;

  ctx.save();
  ctx.strokeStyle = theme.frameOuter;
  ctx.lineWidth = u(1.8);
  ctx.strokeRect(t.frameLeft + u(4), t.frameTop + u(4), Math.max(2, t.frameW - u(8)), Math.max(2, t.frameH - u(8)));

  ctx.strokeStyle = theme.frameInner;
  ctx.lineWidth = u(0.8);
  ctx.strokeRect(
    t.frameLeft + u(8.5),
    t.frameTop + u(8.5),
    Math.max(2, t.frameW - u(17)),
    Math.max(2, t.frameH - u(17))
  );

  // 北 / 南 / 西 / 东四方标
  const dirs = [
    { x: t.frameLeft + t.frameW / 2, y: t.frameTop + u(12), label: '北' },
    { x: t.frameLeft + t.frameW / 2, y: t.frameBottom - u(12), label: '南' },
    { x: t.frameLeft + u(13), y: t.frameTop + t.frameH / 2, label: '西' },
    { x: t.frameRight - u(13), y: t.frameTop + t.frameH / 2, label: '东' },
  ];
  ctx.font = `700 ${u(9.5).toFixed(2)}px ${SERIF_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const dir of dirs) {
    ctx.fillStyle = theme.cartoucheBg;
    ctx.strokeStyle = theme.frameOuter;
    ctx.lineWidth = u(0.9);
    ctx.fillRect(dir.x - u(8), dir.y - u(8), u(16), u(16));
    ctx.strokeRect(dir.x - u(8), dir.y - u(8), u(16), u(16));
    ctx.fillStyle = theme.cartoucheInk;
    ctx.fillText(dir.label, dir.x, dir.y + u(3.5));
  }

  // 右上竖排题签（按模式换题：九州七道舆图 / 九州版籍舆图 / 九州战守舆图）
  const titleX = t.frameRight - u(44);
  const titleY = t.frameTop + u(26);
  ctx.fillStyle = theme.cartoucheBg;
  ctx.strokeStyle = theme.frameOuter;
  ctx.lineWidth = u(1.2);
  ctx.fillRect(titleX - u(14), titleY, u(28), u(132));
  ctx.strokeRect(titleX - u(14), titleY, u(28), u(132));
  ctx.strokeStyle = theme.frameInner;
  ctx.lineWidth = u(0.6);
  ctx.strokeRect(titleX - u(11.5), titleY + u(2.5), u(23), u(127));
  ctx.font = `700 ${u(12.5).toFixed(2)}px ${SERIF_FONT}`;
  ctx.fillStyle = theme.cartoucheInk;
  const titleChars = Array.from(theme.titleText);
  for (let i = 0; i < titleChars.length; i++) {
    ctx.fillText(titleChars[i], titleX, titleY + u(20 + i * 18.5));
  }
  ctx.restore();

  // 非浮层模式（枢密院内嵌地图）：左下角经典可折叠凡例牌
  if (!overlayMode) {
    const items = mapLegends[viewMode];
    const box = getEmbeddedLegendBox(t, uiScale, legendOpen, items.length);
    ctx.save();
    ctx.fillStyle = theme.cartoucheBg;
    ctx.strokeStyle = theme.frameOuter;
    ctx.lineWidth = u(0.9);
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeRect(box.x, box.y, box.w, box.h);

    ctx.fillStyle = theme.paperBg;
    ctx.fillRect(box.x, box.y, box.w, box.headerH);
    ctx.font = `700 ${u(10.5).toFixed(2)}px ${SERIF_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.cartoucheInk;
    ctx.fillText(`凡例 · ${viewModeLabel}`, box.x + u(9), box.y + u(15));
    ctx.font = `500 ${u(10.5).toFixed(2)}px ${SERIF_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5E584F';
    ctx.fillText(legendOpen ? '▾ 收起' : '▸ 展开', box.x + box.w - u(10), box.y + u(15));

    if (legendOpen) {
      ctx.textAlign = 'left';
      ctx.font = `500 ${u(9.2).toFixed(2)}px ${SERIF_FONT}`;
      items.forEach((item, idx) => {
        const col = box.twoCol ? idx % 2 : 0;
        const row = box.twoCol ? Math.floor(idx / 2) : idx;
        const iy = box.y + u(32 + row * 17);
        const ix = box.x + (box.twoCol ? col * u(126) : 0);
        if (item.kind === 'swatch') {
          ctx.fillStyle = item.color ?? '#999';
          ctx.strokeStyle = 'rgba(62,52,40,0.4)';
          ctx.lineWidth = u(0.5);
          ctx.fillRect(ix + u(9), iy - u(8), u(14), u(10));
          ctx.strokeRect(ix + u(9), iy - u(8), u(14), u(10));
        } else if (item.kind === 'line') {
          ctx.save();
          ctx.strokeStyle = item.color ?? '#54483A';
          ctx.lineWidth = u(1.4);
          ctx.setLineDash([u(4), u(2)]);
          ctx.beginPath();
          ctx.moveTo(ix + u(9), iy - u(3));
          ctx.lineTo(ix + u(23), iy - u(3));
          ctx.stroke();
          ctx.restore();
        } else if (item.kind === 'dot') {
          ctx.beginPath();
          ctx.arc(ix + u(16), iy - u(3), u(3.6), 0, Math.PI * 2);
          ctx.fillStyle = item.color ?? '#9E2A2B';
          ctx.fill();
          ctx.strokeStyle = '#FAF7F0';
          ctx.lineWidth = u(0.7);
          ctx.stroke();
        } else if (item.kind === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(ix + u(16), iy - u(8));
          ctx.lineTo(ix + u(20), iy - u(3));
          ctx.lineTo(ix + u(16), iy + u(2));
          ctx.lineTo(ix + u(12), iy - u(3));
          ctx.closePath();
          ctx.fillStyle = item.color ?? '#9E2A2B';
          ctx.fill();
        } else if (item.kind === 'oval') {
          ctx.beginPath();
          ctx.ellipse(ix + u(16), iy - u(2.5), u(5), u(6.5), 0, 0, Math.PI * 2);
          ctx.fillStyle = theme.cartoucheBg;
          ctx.fill();
          ctx.strokeStyle = theme.cartoucheInk;
          ctx.lineWidth = u(0.8);
          ctx.stroke();
        } else if (item.kind === 'wave') {
          ctx.beginPath();
          ctx.moveTo(ix + u(9), iy - u(3));
          ctx.quadraticCurveTo(ix + u(12.5), iy - u(6), ix + u(16), iy - u(3));
          ctx.quadraticCurveTo(ix + u(19.5), iy, ix + u(23), iy - u(3));
          ctx.strokeStyle = '#4C6860';
          ctx.lineWidth = u(1);
          ctx.stroke();
        } else if (item.kind === 'mountain') {
          ctx.beginPath();
          ctx.moveTo(ix + u(9), iy - u(2));
          ctx.lineTo(ix + u(13), iy - u(8));
          ctx.lineTo(ix + u(16), iy - u(3));
          ctx.lineTo(ix + u(19), iy - u(9));
          ctx.lineTo(ix + u(23), iy - u(2));
          ctx.strokeStyle = '#6E6456';
          ctx.lineWidth = u(0.9);
          ctx.stroke();
        } else if (item.kind === 'hatch') {
          ctx.fillStyle = 'rgba(68,124,96,0.16)';
          ctx.strokeStyle = '#36604C';
          ctx.lineWidth = u(0.7);
          ctx.fillRect(ix + u(9), iy - u(8), u(14), u(10));
          ctx.strokeRect(ix + u(9), iy - u(8), u(14), u(10));
          ctx.lineWidth = u(0.5);
          ctx.beginPath();
          ctx.moveTo(ix + u(11), iy + u(1));
          ctx.lineTo(ix + u(16), iy - u(7));
          ctx.moveTo(ix + u(16), iy + u(1));
          ctx.lineTo(ix + u(21), iy - u(7));
          ctx.stroke();
        } else if (item.kind === 'citadel') {
          const cx = ix + u(16);
          const cy = iy - u(2);
          ctx.fillStyle = '#E7E0CF';
          ctx.strokeStyle = '#363C40';
          ctx.lineWidth = u(0.65);
          ctx.beginPath();
          ctx.moveTo(cx - u(5.6), cy + u(2.8));
          ctx.lineTo(cx - u(4.4), cy - u(0.6));
          ctx.lineTo(cx + u(4.4), cy - u(0.6));
          ctx.lineTo(cx + u(5.6), cy + u(2.8));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#262320';
          ctx.fillRect(cx - u(1.2), cy + u(0.5), u(2.4), u(2.3));
          ctx.fillStyle = '#8E2A26';
          ctx.fillRect(cx - u(3.2), cy - u(2.8), u(6.4), u(2.2));
          ctx.beginPath();
          ctx.moveTo(cx - u(6.0), cy - u(2.8));
          ctx.quadraticCurveTo(cx - u(3.4), cy - u(3.4), cx - u(2.2), cy - u(5.4));
          ctx.lineTo(cx + u(2.2), cy - u(5.4));
          ctx.quadraticCurveTo(cx + u(3.4), cy - u(3.4), cx + u(6.0), cy - u(2.8));
          ctx.closePath();
          ctx.fillStyle = item.color ?? '#C68F27';
          ctx.fill();
          ctx.strokeStyle = '#3D2B14';
          ctx.lineWidth = u(0.65);
          ctx.stroke();
        } else if (item.kind === 'arrow') {
          ctx.save();
          const c = item.color ?? '#246A52';
          ctx.strokeStyle = c;
          ctx.fillStyle = c;
          ctx.lineWidth = u(1.6);
          ctx.setLineDash([u(3.2), u(1.8)]);
          ctx.beginPath();
          ctx.moveTo(ix + u(8.5), iy - u(3));
          ctx.lineTo(ix + u(18.5), iy - u(3));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(ix + u(23.5), iy - u(3));
          ctx.lineTo(ix + u(17.2), iy - u(6.2));
          ctx.lineTo(ix + u(18.6), iy - u(3));
          ctx.lineTo(ix + u(17.2), iy + u(0.2));
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (item.kind === 'refugee') {
          drawRefugeeIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        } else if (item.kind === 'high_tax') {
          drawHighTaxIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        } else if (item.kind === 'disaster') {
          drawDisasterIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        } else if (item.kind === 'inspection') {
          drawInspectionIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        } else if (item.kind === 'project') {
          drawProjectIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        } else if (item.kind === 'impeachment') {
          drawImpeachmentIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        } else if (item.kind === 'remission') {
          drawRemissionIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        } else if (item.kind === 'unrest') {
          drawUnrestIconScreen(ctx, ix + u(16), iy - u(3), u(0.92));
        }
        ctx.fillStyle = theme.cartoucheInk;
        ctx.fillText(item.label, ix + u(30), iy);
      });
    }
    ctx.restore();
  }

  ctx.restore();
}

/** 轻量动态叠加层：仅绘制随 animTime 变化的脉冲边界、长城阻隔脉动与弯曲流光箭头（<1ms） */
function renderStrategicMapDynamicOverlay(
  ctx: CanvasRenderingContext2D,
  params: RenderStrategicMapParams
): void {
  const {
    state,
    compiled,
    camera,
    canvasW,
    canvasH,
    dpr,
    viewMode,
    daoOutlineMeta,
    tacticalArrows = [],
    wallBlockedSegments = [],
    animTime = 0,
  } = params;

  const hasCampaigns = viewMode !== 'census' && state.campaigns.length > 0;
  const hasTacticalArrows = viewMode === 'war' && tacticalArrows.length > 0;
  const hasWallBlocked = viewMode === 'war' && wallBlockedSegments.length > 0;
  if (!hasCampaigns && !hasTacticalArrows && !hasWallBlocked) return;

  const t = computeCameraTransform(camera, canvasW, canvasH);
  const { effScale, offsetX, offsetY, baseScale } = t;
  const toSX = (wx: number) => wx * effScale + offsetX;
  const toSY = (wy: number) => wy * effScale + offsetY;
  const labelScale = Math.min(camera.zoom, 2) * baseScale;
  const ink = Math.min(1, 2 / camera.zoom);
  const ws = (base: number) => base * ink;
  const ls = (base: number) => base * labelScale;
  const wall = hasWallBlocked ? getGreatWallState(state) : null;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.beginPath();
  ctx.rect(t.frameLeft, t.frameTop, t.frameW, t.frameH);
  ctx.clip();

  // 1) 世界空间脉冲层（长城阻断脉动 + 战守目标地块流光虚线）
  if (hasWallBlocked || hasTacticalArrows) {
    ctx.save();
    ctx.setTransform(dpr * effScale, 0, 0, dpr * effScale, dpr * offsetX, dpr * offsetY);

    if (hasWallBlocked && wall) {
      const wPulse = 0.5 + 0.5 * Math.sin(animTime * 3.8);
      for (const segId of wallBlockedSegments) {
        const segSt = wall.segments[segId]?.status;
        if (segSt !== 'built' && segSt !== 'damaged') continue;
        const segGeo = compiled.greatWallSegments[segId];
        if (!segGeo) continue;
        ctx.save();
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(38, 122, 96, ${(0.22 + wPulse * 0.14).toFixed(3)})`;
        ctx.fill(segGeo.wallBandPath);
        ctx.strokeStyle = `rgba(30, 114, 88, ${(0.76 + wPulse * 0.22).toFixed(3)})`;
        ctx.lineWidth = ws(2.1 + wPulse * 0.55);
        ctx.stroke(segGeo.baseLine);
        ctx.strokeStyle = `rgba(218, 246, 234, ${(0.65 + wPulse * 0.25).toFixed(3)})`;
        ctx.lineWidth = ws(1.0);
        ctx.stroke(segGeo.crenellationPath);
        ctx.restore();
      }
    }

    if (hasTacticalArrows) {
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.2);
      const drawnTargets = new Set<string>();
      ctx.save();
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 3;
      for (const arrow of tacticalArrows) {
        const targetKey = `${arrow.to.kind}:${arrow.to.id}`;
        if (drawnTargets.has(targetKey)) continue;
        drawnTargets.add(targetKey);

        const style = MAP_ARROW_STYLES[arrow.stance === 'friendly_attack' ? 'friendly_attack' : 'enemy_threat'];
        const targetPath =
          arrow.to.kind === 'prefecture'
            ? compiled.pfPaths[arrow.to.id]
            : compiled.zoneTerritoryPaths[arrow.to.id];

        if (targetPath) {
          // 用双层呼吸实线光晕替代逐帧 lineDashOffset 分形虚线描边，避免缩放后产生海量短划卡死渲染线程
          ctx.setLineDash([]);
          ctx.fillStyle = `rgba(${style.highlightFillRgb}, ${(0.08 + pulse * 0.07).toFixed(3)})`;
          ctx.fill(targetPath);

          ctx.strokeStyle = `rgba(${style.highlightStrokeRgb}, ${(0.24 + pulse * 0.16).toFixed(3)})`;
          ctx.lineWidth = ws(3.8 + pulse * 1.1);
          ctx.stroke(targetPath);

          ctx.strokeStyle = `rgba(${style.highlightStrokeRgb}, ${(0.76 + pulse * 0.22).toFixed(3)})`;
          ctx.lineWidth = ws(1.6 + pulse * 0.4);
          ctx.stroke(targetPath);
        } else {
          const baseR = ws(9.5 + pulse * 3.5);
          ctx.beginPath();
          ctx.arc(arrow.toX, arrow.toY, baseR, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${style.highlightFillRgb}, ${(0.14 + pulse * 0.08).toFixed(3)})`;
          ctx.fill();
          ctx.setLineDash([Math.max(2, ws(4.2)), Math.max(1.5, ws(2.6))]);
          ctx.lineDashOffset = -(animTime * 16) * ink;
          ctx.strokeStyle = style.primary;
          ctx.lineWidth = ws(1.45);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }

  // 2) 屏幕空间统一流光行军箭头层
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (hasCampaigns || hasTacticalArrows) {
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.5);

    if (hasCampaigns) {
      state.campaigns.forEach((cmp, idx) => {
        const src = daoOutlineMeta[cmp.daoId];
        const dst =
          cmp.zoneId === 'bd_wall_pass'
            ? { x: XUANSHUO_PASS_POS[0], y: XUANSHUO_PASS_POS[1] }
            : cmp.zoneId === 'xr_passes'
            ? { x: SHIMEN_PASS_POS[0], y: SHIMEN_PASS_POS[1] }
            : ZONE_COORDS[cmp.zoneId];
        if (!src || !dst) return;
        const remain = Math.max(0, cmp.totalSeasons - cmp.elapsedSeasons);
        drawUnifiedMapArrowScreen(ctx, {
          sx0: toSX(src.ovalX),
          sy0: toSY(src.ovalY),
          sx1: toSX(dst.x),
          sy1: toSY(dst.y),
          role: 'marching',
          tag: remain > 0 ? `行军·余${remain}季` : '行军中',
          showTag: true,
          curveSign: idx % 2 === 0 ? -1 : 1,
          ls,
          animTime,
          pulse,
        });
      });
    }

    if (hasTacticalArrows) {
      const arrowCount = tacticalArrows.length;
      tacticalArrows.forEach((arrow, idx) => {
        drawUnifiedMapArrowScreen(ctx, {
          sx0: toSX(arrow.fromX),
          sy0: toSY(arrow.fromY),
          sx1: toSX(arrow.toX),
          sy1: toSY(arrow.toY),
          role: arrow.stance === 'friendly_attack' ? 'friendly_attack' : 'enemy_threat',
          tag: arrow.tag,
          showTag: arrowCount <= 6,
          curveSign: idx % 2 === 0 ? 1 : -1,
          ls,
          animTime,
          pulse,
        });
      });
    }

    ctx.restore();
  }

  // 3) 屏幕空间「长城阻隔」石青印签
  if (hasWallBlocked && wall) {
    ctx.save();
    const fontSize = ls(7.4);
    ctx.font = `700 ${fontSize.toFixed(2)}px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const segId of wallBlockedSegments) {
      const segSt = wall.segments[segId]?.status;
      if (segSt !== 'built' && segSt !== 'damaged') continue;
      const segGeo = compiled.greatWallSegments[segId];
      if (!segGeo) continue;
      const mx = toSX(segGeo.midX);
      const my = toSY(segGeo.midY) + (segId === 'gate' ? ls(18) : -ls(10));
      const tagText = '长城阻隔';
      const tw = ctx.measureText(tagText).width;
      const padX = ls(4.0);
      const boxW = tw + padX * 2;
      const boxH = ls(11.6);
      ctx.fillStyle = 'rgba(28, 76, 62, 0.94)';
      ctx.fillRect(mx - boxW * 0.5, my - boxH * 0.5, boxW, boxH);
      ctx.strokeStyle = 'rgba(220, 245, 235, 0.88)';
      ctx.lineWidth = ls(0.85);
      ctx.strokeRect(mx - boxW * 0.5, my - boxH * 0.5, boxW, boxH);
      ctx.fillStyle = '#F4FBF8';
      ctx.fillText(tagText, mx, my + ls(0.4));
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * 像素级精确命中检测（按严格自顶向下视觉层级）：
 * 1. 非浮层模式凡例抬头
 * 2. 玄朔关城楼（屏幕空间热区）
 * 3. 边疆据点 / 隘口 / 南蛮峒寨标记
 * 4. 七道竖排椭圆道牌
 * 5. 25 府/州/军多边形（Path2D 精确判定）
 * 6. 可达域外领地多边形
 */
export function hitTestStrategicMap(
  ctx: CanvasRenderingContext2D,
  params: RenderStrategicMapParams,
  screenX: number,
  screenY: number
): MapHitResult {
  const {
    state,
    compiled,
    camera,
    canvasW,
    canvasH,
    overlayMode,
    viewMode,
    focus,
    prefectureSpecs,
    daoOutlineMeta,
    showDaoCartouches,
    legendOpen,
    mapLegends,
  } = params;

  const t = computeCameraTransform(camera, canvasW, canvasH);

  if (
    screenX < t.frameLeft ||
    screenX > t.frameRight ||
    screenY < t.frameTop ||
    screenY > t.frameBottom
  ) {
    return null;
  }

  const uiScale = Math.max(0.75, Math.min(1.25, t.baseScale));

  // 1. 嵌入式凡例栏抬头点击
  if (!overlayMode) {
    const box = getEmbeddedLegendBox(t, uiScale, legendOpen, mapLegends[viewMode].length);
    if (
      screenX >= box.x &&
      screenX <= box.x + box.w &&
      screenY >= box.y &&
      screenY <= box.y + box.headerH
    ) {
      return { kind: 'legend_toggle' };
    }
    if (
      legendOpen &&
      screenX >= box.x &&
      screenX <= box.x + box.w &&
      screenY >= box.y &&
      screenY <= box.y + box.h
    ) {
      return null;
    }
  }

  const [wx, wy] = screenToWorld(screenX, screenY, t);
  const toSX = (x: number) => x * t.effScale + t.offsetX;
  const toSY = (y: number) => y * t.effScale + t.offsetY;
  const labelScale = Math.min(camera.zoom, 2) * t.baseScale;
  const ls = (base: number) => base * labelScale;

  // 2. 玄朔关城楼（当关已修/在建或战守视图下关址可见时可点选）
  {
    const wall = getGreatWallState(state);
    const passVisible =
      Boolean(state.frontierZones.bd_wall_pass) ||
      wall.segments.gate.status !== 'unbuilt' ||
      viewMode === 'war';
    if (passVisible) {
      const psx = toSX(XUANSHUO_PASS_POS[0]);
      const psy = toSY(XUANSHUO_PASS_POS[1]) - ls(4);
      const hitRx = Math.max(14, ls(15));
      const hitRy = Math.max(14, ls(14));
      if (Math.abs(screenX - psx) <= hitRx && Math.abs(screenY - psy) <= hitRy) {
        return {
          kind: 'zone',
          zone: state.frontierZones.bd_wall_pass ?? GREAT_WALL_PASS_ZONE_TEMPLATE,
        };
      }
    }
  }

  // 2b. 石门三隘关城楼与左侧竖排关名（常态常设，非版籍模式可点选）
  if (viewMode !== 'census' && state.frontierZones.xr_passes) {
    const psx = toSX(SHIMEN_PASS_POS[0]);
    const psy = toSY(SHIMEN_PASS_POS[1]);
    if (
      screenX >= psx - Math.max(26, ls(30)) &&
      screenX <= psx + Math.max(12, ls(14)) &&
      screenY >= psy - Math.max(18, ls(22)) &&
      screenY <= psy + Math.max(18, ls(22))
    ) {
      return { kind: 'zone', zone: state.frontierZones.xr_passes };
    }
  }

  // 3. 边疆据点 / 隘口 / 南蛮峒寨（总览全图可点选看地理归属；战守视图未接壤迷雾区不可点选）
  const zones = Object.values(state.frontierZones);
  const pinHitR = Math.max(10, ls(9));
  if (viewMode !== 'census') {
    for (const z of zones) {
      if (z.id === 'bd_wall_pass' || z.id === 'xr_passes') continue;
      const pt = ZONE_COORDS[z.id];
      if (!pt) continue;
      if (viewMode === 'war' && hasTerritory(z.id) && !isZoneBorderingEmpire(state, z.id)) continue;
      const dx = screenX - toSX(pt.x);
      const dy = screenY - toSY(pt.y);
      if (dx * dx + dy * dy <= pinHitR * pinHitR) {
        return { kind: 'zone', zone: z };
      }
    }
  }

  // 4. 七道竖排椭圆道牌
  const showDaoLabels = (focus.kind === 'all' || focus.kind === 'dao') && camera.zoom < 2.8;
  if (showDaoCartouches && showDaoLabels) {
    for (const daoId of Object.keys(daoOutlineMeta) as DaoId[]) {
      const meta = daoOutlineMeta[daoId];
      const dao = state.daos[daoId];
      const sx = toSX(meta.ovalX);
      const sy = toSY(meta.ovalY);
      const rx = ls(12.5);
      const ry = ls(Math.max(22, Array.from(dao.name).length * 8.2 + 4));
      const nx = (screenX - sx) / rx;
      const ny = (screenY - sy) / ry;
      if (nx * nx + ny * ny <= 1) {
        return { kind: 'dao', daoId };
      }
    }
  }

  // 5. 25 府/州/军（先 O(1) 包围盒筛选，再原生 Path2D.isPointInPath 精确判定）
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const spec of prefectureSpecs) {
    const b = compiled.pfBounds[spec.id];
    if (b && !pointInBounds(wx, wy, b)) continue;
    const p2d = compiled.pfPaths[spec.id];
    if (p2d && ctx.isPointInPath(p2d, wx, wy)) {
      ctx.restore();
      return { kind: 'prefecture', pfId: spec.id, daoId: spec.daoId };
    }
  }

  // 6. 域外两族领地拼图（总览开放全部域外地块查看地名归属；战守视图未接壤迷雾区屏蔽点选）
  if (viewMode !== 'census') {
    for (const z of zones) {
      if (z.id === 'bd_wall_pass') continue;
      if (!ZONE_TERRITORY_SPECS[z.id]) continue;
      if (viewMode === 'war' && !isZoneBorderingEmpire(state, z.id)) continue;
      const b = compiled.zoneTerritoryBounds[z.id];
      if (b && !pointInBounds(wx, wy, b)) continue;
      const p2d = compiled.zoneTerritoryPaths[z.id];
      if (p2d && ctx.isPointInPath(p2d, wx, wy)) {
        ctx.restore();
        return { kind: 'zone', zone: z };
      }
    }
  }
  ctx.restore();

  return null;
}
