/**
 * 舆图共享几何算法（v2.3 · 2026-12-12）
 *
 * 纯确定性空间层：不消费主 RNG、不依赖 React，供 `StrategicMap.tsx` 与诊断脚本共用。
 *
 * 1. 分形折线 / 闭环 / 拼边工具由原 StrategicMap 内迁出，逻辑逐字保留，
 *    保证既有 25 府州军、七道外廓、水系与长城的几何零漂移。
 * 2. 新增 Voronoi 半平面裁剪：给一组种子点与区域轮廓，把区域切成互不重叠、
 *    两两共享边的 cell。域外两族领地拼图、府内完整县界均由此生成，
 *    相邻 cell 天然严丝合缝，且种子即据点 / 县治锚点。
 * 3. 每条无向共享边只做一次确定性分形并按坐标量化键缓存，两侧反向引用，
 *    因此锯齿笔意与零缝隙同时成立。
 */

export type MapPt = readonly [number, number];

// ---------------------------------------------------------------------------
// 一、分形与拼边（由 StrategicMap.tsx 迁入，签名与行为不变）
// ---------------------------------------------------------------------------

/** 确定性 3 层分形折线：严格锁定首尾端点，确保共享边正逆向完全咬合。 */
export function fractureEdge(
  pts: readonly MapPt[],
  seed: number,
  roughness = 0.24,
  iterations = 3
): MapPt[] {
  if (pts.length < 2) return [...pts];

  let current: MapPt[] = pts.map((p) => [p[0], p[1]] as MapPt);
  let state = seed >>> 0;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 4294967296) * 2 - 1;
  };

  for (let iter = 0; iter < iterations; iter++) {
    const scale = roughness * Math.pow(0.64, iter);
    const nextPts: MapPt[] = [current[0]];
    for (let i = 0; i < current.length - 1; i++) {
      const [x1, y1] = current[i];
      const [x2, y2] = current[i + 1];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 3.0) {
        nextPts.push(current[i + 1]);
        continue;
      }
      const along = 0.5 + nextRand() * 0.12;
      const mx = x1 + dx * along;
      const my = y1 + dy * along;
      const nx = -dy / len;
      const ny = dx / len;
      const disp = nextRand() * len * scale;
      nextPts.push([Number((mx + nx * disp).toFixed(1)), Number((my + ny * disp).toFixed(1))]);
      nextPts.push(current[i + 1]);
    }
    current = nextPts;
  }

  return current;
}

/**
 * 尺度自适应古舆图折线分形：
 * 无论边段长（如百像素域外长边）或短（如二三十像素县界），均按一致目标步长持续细分至统一锯齿密度，
 * 严锁首尾端点、仅生成硬朗折线（非圆滑曲线、非笔直尺线），使外族轮廓、外族内界、府界与县界笔意完全一致。
 */
export function fractureCartographicEdge(
  pts: readonly MapPt[],
  seed: number,
  options?: {
    roughness?: number;
    targetSegLen?: number;
    minSegLen?: number;
    maxIterations?: number;
    decay?: number;
  }
): MapPt[] {
  if (pts.length < 2) return [...pts];

  const roughness = options?.roughness ?? 0.26;
  const targetSegLen = options?.targetSegLen ?? 5.8;
  const minSegLen = options?.minSegLen ?? Math.max(1.2, targetSegLen * 0.42);
  const maxIterations = options?.maxIterations ?? 5;
  const decay = options?.decay ?? 0.72;

  let current: MapPt[] = pts.map((p) => [p[0], p[1]] as MapPt);
  let state = seed >>> 0;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 4294967296) * 2 - 1;
  };

  for (let iter = 0; iter < maxIterations; iter++) {
    const scale = roughness * Math.pow(decay, iter);
    const nextPts: MapPt[] = [current[0]];
    let subdivided = false;

    for (let i = 0; i < current.length - 1; i++) {
      const [x1, y1] = current[i];
      const [x2, y2] = current[i + 1];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len <= targetSegLen || len < minSegLen) {
        nextPts.push(current[i + 1]);
        continue;
      }
      subdivided = true;
      const along = 0.5 + nextRand() * 0.14;
      const mx = x1 + dx * along;
      const my = y1 + dy * along;
      const nx = -dy / len;
      const ny = dx / len;
      // 避免过小随机值导致出现长直段：赋予轻微最小偏折门槛（保持符号随机）
      const raw = nextRand();
      const shaped = Math.sign(raw || 1) * (0.28 + 0.72 * Math.abs(raw));
      const disp = shaped * len * scale;
      nextPts.push([Number((mx + nx * disp).toFixed(1)), Number((my + ny * disp).toFixed(1))]);
      nextPts.push(current[i + 1]);
    }

    current = nextPts;
    if (!subdivided) break;
  }

  return current;
}

/** 封闭环分形折线（湖泊、海岛等非共边轮廓）。 */
export function fractureClosedLoop(
  pts: readonly MapPt[],
  seed: number,
  roughness = 0.24,
  iterations = 3
): string {
  if (pts.length < 3) return '';
  const closed = [...pts, pts[0]];
  const fractured = fractureEdge(closed, seed, roughness, iterations);
  const body = fractured.slice(0, -1);
  return `M ${body[0][0]} ${body[0][1]} ${body.slice(1).map((p) => `L ${p[0]} ${p[1]}`).join(' ')} Z`;
}

export function buildPolylineCommands(pts: readonly MapPt[], includeMove = false): string {
  if (pts.length === 0) return '';
  const cmds: string[] = [];
  if (includeMove) {
    cmds.push(`M ${pts[0][0]} ${pts[0][1]}`);
  }
  for (let i = 1; i < pts.length; i++) {
    cmds.push(`L ${pts[i][0]} ${pts[i][1]}`);
  }
  return cmds.join(' ');
}

export function buildClosedPolygonFromEdges(
  segments: Array<{ pts: readonly MapPt[]; reverse?: boolean }>
): string {
  const parts: string[] = [];
  segments.forEach((seg, idx) => {
    const ordered = seg.reverse ? [...seg.pts].reverse() : seg.pts;
    parts.push(buildPolylineCommands(ordered, idx === 0));
  });
  parts.push('Z');
  return parts.join(' ');
}

export function buildOpenPolylineFromEdges(
  segments: Array<{ pts: readonly MapPt[]; reverse?: boolean }>
): string {
  const parts: string[] = [];
  segments.forEach((seg, idx) => {
    const ordered = seg.reverse ? [...seg.pts].reverse() : seg.pts;
    parts.push(buildPolylineCommands(ordered, idx === 0));
  });
  return parts.join(' ');
}

// ---------------------------------------------------------------------------
// 二、Voronoi 半平面裁剪：区域 → 互不重叠、两两共享边的 cell
// ---------------------------------------------------------------------------

/** 带外框边标记的半平面裁剪：保留原区域外廓边（boundary=true），仅对内部新切出的平分线标记 boundary=false。 */
interface TaggedVertex {
  pt: MapPt;
  /** 从当前顶点到下一顶点的边是否属于原外廓 */
  boundary: boolean;
}

function clipHalfPlaneTagged(poly: TaggedVertex[], a: MapPt, b: MapPt): TaggedVertex[] {
  if (poly.length === 0) return [];
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const inside = (p: MapPt) => (p[0] - mx) * dx + (p[1] - my) * dy <= 1e-7;

  const out: TaggedVertex[] = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const nxt = poly[(i + 1) % poly.length];
    const ci = inside(cur.pt);
    const ni = inside(nxt.pt);

    if (ci && ni) {
      out.push(cur);
    } else if (ci && !ni) {
      out.push(cur);
      const ex = nxt.pt[0] - cur.pt[0];
      const ey = nxt.pt[1] - cur.pt[1];
      const den = ex * dx + ey * dy;
      if (Math.abs(den) > 1e-12) {
        const t = ((mx - cur.pt[0]) * dx + (my - cur.pt[1]) * dy) / den;
        // 从交点出发的新边为内部平分线，非原外廓
        out.push({
          pt: [cur.pt[0] + ex * t, cur.pt[1] + ey * t] as MapPt,
          boundary: false,
        });
      }
    } else if (!ci && ni) {
      const ex = nxt.pt[0] - cur.pt[0];
      const ey = nxt.pt[1] - cur.pt[1];
      const den = ex * dx + ey * dy;
      if (Math.abs(den) > 1e-12) {
        const t = ((mx - cur.pt[0]) * dx + (my - cur.pt[1]) * dy) / den;
        // 交点→nxt 属于原边 cur→nxt 的剩余段，继承原 boundary 属性
        out.push({
          pt: [cur.pt[0] + ex * t, cur.pt[1] + ey * t] as MapPt,
          boundary: cur.boundary,
        });
      }
    }
  }
  return out;
}

/** 给定区域轮廓与种子点，返回每个种子的 Voronoi cell 顶点序列。 */
export function voronoiCells(
  region: readonly MapPt[],
  seeds: readonly MapPt[]
): MapPt[][] {
  return voronoiCellsTagged(region, seeds).map((cell) => cell.map((v) => v.pt));
}

function voronoiCellsTagged(
  region: readonly MapPt[],
  seeds: readonly MapPt[]
): TaggedVertex[][] {
  return seeds.map((seed, i) => {
    let poly: TaggedVertex[] = region.map((p) => ({ pt: [p[0], p[1]] as MapPt, boundary: true }));
    seeds.forEach((other, j) => {
      if (j !== i && poly.length > 0) poly = clipHalfPlaneTagged(poly, seed, other);
    });
    return poly;
  });
}

const quant = (p: MapPt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;

/** 字符串稳定 hash（供县治锚点等确定性布局派生 seed）。 */
export function mapHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 点是否在多边形内（射线法），供县治锚点筛选用。 */
export function mapPointInPolygon(p: MapPt, poly: readonly MapPt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a[1] > p[1] !== b[1] > p[1] &&
        p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * 把府州的分形边序列拼成 Voronoi 区域顶点（去掉每段首点重复与闭合尾点）。
 * 这样县界外延严格贴合府界，不与府多边形产生缝隙。
 */
export function regionPointsFromEdges(
  edges: ReadonlyArray<{ pts: readonly MapPt[]; reverse?: boolean }>
): MapPt[] {
  const out: MapPt[] = [];
  edges.forEach((edge) => {
    const seq: readonly MapPt[] = edge.reverse ? [...edge.pts].reverse() : edge.pts;
    seq.forEach((p, i) => {
      if (i === 0 && out.length > 0 && quant(p) === quant(out[out.length - 1])) return;
      out.push(p);
    });
  });
  if (out.length > 1 && quant(out[0]) === quant(out[out.length - 1])) out.pop();
  return out;
}

/**
 * 府内确定性县治锚点：按包围盒撒网格候选点 + 局部抖动，筛出落在府界内者，
 * 由中心向外取足 count 个。只用局部 LCG，不消费主 RNG；同 (region,count,salt) 恒定输出。
 * 方位由确定性算法给出（用户确认"具体方位随便设置"）。
 */
export function countySeeds(
  region: readonly MapPt[],
  count: number,
  salt: number
): MapPt[] {
  if (count <= 0 || region.length < 3) return [];
  const xs = region.map((p) => p[0]);
  const ys = region.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const cols = Math.max(2, Math.ceil(Math.sqrt(count * 2)));
  const rows = Math.max(2, Math.ceil(count * 1.6));
  const candidates: MapPt[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let s = (salt + r * 7919 + c * 104729) >>> 0;
      const rnd = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
      const x = minX + ((c + 0.15 + rnd() * 0.7) / cols) * (maxX - minX);
      const y = minY + ((r + 0.15 + rnd() * 0.7) / rows) * (maxY - minY);
      const p = [Number(x.toFixed(1)), Number(y.toFixed(1))] as MapPt;
      if (mapPointInPolygon(p, region)) candidates.push(p);
    }
  }
  candidates.sort((a, b) =>
    Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy) ||
    a[0] - b[0] ||
    a[1] - b[1]
  );
  if (candidates.length >= count) return candidates.slice(0, count);

  const extra = [...candidates];
  const radius = Math.min(maxX - minX, maxY - minY) * 0.09;
  for (let k = 0; extra.length < count && k < 240; k++) {
    const angle = k * 2.399963;
    const rad = Math.sqrt(k) * radius;
    const p = [Number((cx + Math.cos(angle) * rad).toFixed(1)), Number((cy + Math.sin(angle) * rad).toFixed(1))] as MapPt;
    if (mapPointInPolygon(p, region)) extra.push(p);
  }
  return extra;
}

/** 无向边量化键：端点顺序无关，供相邻 cell 命中同一条分形边。 */
export function mapEdgeKey(a: MapPt, b: MapPt): string {
  const ka = quant(a);
  const kb = quant(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

function hashKey(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 把区域按种子切成共享边拼图，返回每个 id 的 SVG path。
 *
 * - 每条无向边只生成一次分形（seed 由端点量化键派生），两侧反向引用，零缝隙。
 * - `fracture` 由调用方注入（UI 传 3 层分形，诊断可传恒等函数校验拓扑）。
 */
export function buildRegionCells(
  region: readonly MapPt[],
  ids: readonly string[],
  seeds: readonly MapPt[],
  fracture: (pts: readonly MapPt[], seed: number) => readonly MapPt[],
  preserveBoundary = false
): Record<string, string> {
  const cells = voronoiCellsTagged(region, seeds);
  const edgeStore = new Map<string, { head: MapPt; fractured: readonly MapPt[] }>();

  cells.forEach((cell) => {
    for (let i = 0; i < cell.length; i++) {
      const a = cell[i];
      const b = cell[(i + 1) % cell.length];
      const key = mapEdgeKey(a.pt, b.pt);
      if (!edgeStore.has(key)) {
        const seg = preserveBoundary && a.boundary
          ? ([a.pt, b.pt] as readonly MapPt[])
          : fracture([a.pt, b.pt], hashKey(key));
        edgeStore.set(key, { head: a.pt, fractured: seg });
      }
    }
  });

  const paths: Record<string, string> = {};
  cells.forEach((cell, i) => {
    const id = ids[i];
    if (cell.length < 3) {
      paths[id] = '';
      return;
    }
    const cmds: string[] = [];
    let first = true;
    for (let k = 0; k < cell.length; k++) {
      const a = cell[k].pt;
      const b = cell[(k + 1) % cell.length].pt;
      const edge = edgeStore.get(mapEdgeKey(a, b));
      if (!edge) continue;
      let seg: readonly MapPt[] = edge.fractured;
      if (quant(seg[0]) !== quant(edge.head)) seg = [...seg].reverse();
      if (quant(seg[0]) !== quant(a)) seg = [...seg].reverse();
      for (const p of seg) {
        cmds.push(`${first ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`);
        first = false;
      }
    }
    paths[id] = `${cmds.join(' ')} Z`;
  });
  return paths;
}

// ---------------------------------------------------------------------------
// 三、域外两族领地拼图定义（区域轮廓 / 据点种子 / 据点像素锚点）
// ---------------------------------------------------------------------------

/** 据点像素锚点：种子、marker、领地题字共用同一份坐标。 */
export interface ZoneMapCoord {
  x: number;
  y: number;
  labelSide: 'left' | 'right' | 'below';
}

export const ZONE_COORDS: Readonly<Record<string, ZoneMapCoord>> = {
  bd_xuanheyuan: { x: 308, y: 106, labelSide: 'right' },
  bd_dongying: { x: 432, y: 102, labelSide: 'right' },
  bd_wall_pass: { x: 418, y: 130, labelSide: 'right' },
  bd_wangting: { x: 506, y: 51, labelSide: 'right' },
  bd_baicaoyuan: { x: 556, y: 104, labelSide: 'right' },
  bd_xiaying: { x: 728, y: 56, labelSide: 'right' },
  bd_tieyaochuan: { x: 716, y: 120, labelSide: 'right' },

  xr_shazhou: { x: 54, y: 198, labelSide: 'left' },
  xr_chiling_city: { x: 134, y: 118, labelSide: 'right' },
  xr_hehuang: { x: 130, y: 210, labelSide: 'left' },
  xr_chiling_tribe: { x: 104, y: 286, labelSide: 'left' },
  xr_passes: { x: 182, y: 244, labelSide: 'left' },

  nm_panhu: { x: 268, y: 560, labelSide: 'below' },
  nm_heishui: { x: 454, y: 576, labelSide: 'below' },
  nm_leigong: { x: 588, y: 578, labelSide: 'below' },
  nm_baiyi: { x: 708, y: 562, labelSide: 'below' },
};

/** 北狄大漠领地轮廓：北缘沿 beidi_north_*，南缘沿大靖北疆长城四段（东→西）。 */
export const BEIDI_REGION: readonly MapPt[] = [
  [200, 196],
  [212, 148],
  [226, 94],
  [238, 36],
  [386, 20],
  [546, 18],
  [628, 24],
  [838, 22],
  [814, 96],
  [760, 160],
  [686, 146],
  [612, 138],
  [542, 122],
  [472, 120],
  [418, 130],
  [368, 154],
  [288, 170],
];

/** 西戎陇右高原领地轮廓：外缘沿 xr_west_* / xr_sw_div，东缘沿大靖西疆（H_SW → H_W_MID → H_W_N）。 */
export const XIRONG_REGION: readonly MapPt[] = [
  [196, 296],
  [144, 326],
  [80, 318],
  [24, 306],
  [18, 250],
  [18, 196],
  [24, 126],
  [84, 82],
  [164, 58],
  [238, 36],
  [226, 94],
  [212, 148],
  [200, 196],
  [204, 240],
];

export const BEIDI_TERRITORY_IDS: readonly string[] = [
  'bd_xuanheyuan',
  'bd_dongying',
  'bd_wall_pass',
  'bd_wangting',
  'bd_baicaoyuan',
  'bd_xiaying',
  'bd_tieyaochuan',
];

/** 北狄草原六块实土（不含关隘节点 bd_wall_pass，使北疆领地拼图无缝铺满草原） */
export const BEIDI_STEPPE_TERRITORY_IDS: readonly string[] = [
  'bd_xuanheyuan',
  'bd_dongying',
  'bd_wangting',
  'bd_baicaoyuan',
  'bd_xiaying',
  'bd_tieyaochuan',
];

export const XIRONG_TERRITORY_IDS: readonly string[] = [
  'xr_chiling_city',
  'xr_shazhou',
  'xr_hehuang',
  'xr_chiling_tribe',
  'xr_passes',
];

function seedsOf(ids: readonly string[]): MapPt[] {
  return ids.map((id) => {
    const c = ZONE_COORDS[id];
    if (!c) throw new Error(`missing zone coord: ${id}`);
    return [c.x, c.y] as MapPt;
  });
}

function polygonAreaAndCentroid(pts: readonly MapPt[]): { area: number; cx: number; cy: number } {
  const n = pts.length;
  if (n < 3) return { area: 0, cx: pts[0]?.[0] ?? 0, cy: pts[0]?.[1] ?? 0 };
  let sum2 = 0;
  let cxAcc = 0;
  let cyAcc = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const cross = x1 * y2 - x2 * y1;
    sum2 += cross;
    cxAcc += (x1 + x2) * cross;
    cyAcc += (y1 + y2) * cross;
  }
  const area = Math.abs(sum2) * 0.5;
  if (Math.abs(sum2) < 1e-6) {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p[0];
      sy += p[1];
    }
    return { area: 0, cx: sx / n, cy: sy / n };
  }
  return { area, cx: cxAcc / (3 * sum2), cy: cyAcc / (3 * sum2) };
}

/** 确定性有机微地格撒点（最远点采样 + 2 轮 Lloyd 松弛），确保微地格均匀铺满整个府界而不挤在中心 */
function sampleOrganicParcelSites(
  region: readonly MapPt[],
  parcelCount: number,
  salt: number
): MapPt[] {
  const xs = region.map((p) => p[0]);
  const ys = region.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  let s = (salt ^ 0x9e3779b9) >>> 0;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const grid = Math.max(12, Math.min(20, Math.ceil(Math.sqrt(parcelCount * 7))));
  const candidates: MapPt[] = [];
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const x = minX + ((c + 0.18 + rnd() * 0.64) / grid) * (maxX - minX);
      const y = minY + ((r + 0.18 + rnd() * 0.64) / grid) * (maxY - minY);
      const pt: MapPt = [Number(x.toFixed(1)), Number(y.toFixed(1))];
      if (mapPointInPolygon(pt, region)) candidates.push(pt);
    }
  }
  if (candidates.length < parcelCount) {
    return countySeeds(region, parcelCount, salt);
  }

  // 最远点采样：从最靠近确定性起点的候选开始，逐个挑出距已选集最远的点
  const chosen: MapPt[] = [];
  const used = new Uint8Array(candidates.length);
  const firstIdx = Math.floor(rnd() * candidates.length);
  chosen.push(candidates[firstIdx]);
  used[firstIdx] = 1;

  while (chosen.length < parcelCount) {
    let bestIdx = -1;
    let bestMinD2 = -1;
    for (let i = 0; i < candidates.length; i++) {
      if (used[i]) continue;
      const p = candidates[i];
      let minD2 = Infinity;
      for (let j = 0; j < chosen.length; j++) {
        const dx = p[0] - chosen[j][0];
        const dy = p[1] - chosen[j][1];
        const d2 = dx * dx + dy * dy;
        if (d2 < minD2) minD2 = d2;
      }
      if (minD2 > bestMinD2) {
        bestMinD2 = minD2;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    used[bestIdx] = 1;
    chosen.push(candidates[bestIdx]);
  }

  // 2 轮温和 Lloyd 松弛（80% 质心 + 20% 原位微扰，避免规则蜂巢感）
  let sites = chosen;
  for (let pass = 0; pass < 2; pass++) {
    const cells = voronoiCellsTagged(region, sites);
    sites = sites.map((orig, idx) => {
      const cellPts = cells[idx].map((v) => v.pt);
      if (cellPts.length < 3) return orig;
      const { cx, cy } = polygonAreaAndCentroid(cellPts);
      const nx = orig[0] * 0.22 + cx * 0.78;
      const ny = orig[1] * 0.22 + cy * 0.78;
      const nextPt: MapPt = [Number(nx.toFixed(1)), Number(ny.toFixed(1))];
      return mapPointInPolygon(nextPt, region) ? nextPt : orig;
    });
  }
  return sites;
}

interface DirectedHalfEdge {
  a: MapPt;
  b: MapPt;
  ka: string;
  kb: string;
  boundary: boolean;
}

/** 将消去同县内部缝后的有向边界半边首尾拼接成闭环（遇到四度角点按最小右转角消歧，杜绝自交） */
function stitchDirectedLoops(edges: DirectedHalfEdge[]): DirectedHalfEdge[][] {
  if (edges.length === 0) return [];
  const outByKey = new Map<string, number[]>();
  for (let i = 0; i < edges.length; i++) {
    const list = outByKey.get(edges[i].ka);
    if (list) list.push(i);
    else outByKey.set(edges[i].ka, [i]);
  }

  const visited = new Uint8Array(edges.length);
  const loops: DirectedHalfEdge[][] = [];

  for (let start = 0; start < edges.length; start++) {
    if (visited[start]) continue;
    const loop: DirectedHalfEdge[] = [];
    let curIdx = start;
    let safety = edges.length + 2;

    while (curIdx >= 0 && !visited[curIdx] && safety-- > 0) {
      visited[curIdx] = 1;
      const cur = edges[curIdx];
      loop.push(cur);
      if (cur.kb === edges[start].ka) break;

      const cands = outByKey.get(cur.kb);
      if (!cands || cands.length === 0) break;

      let nextIdx = -1;
      let unusedCount = 0;
      for (const idx of cands) {
        if (!visited[idx]) {
          nextIdx = idx;
          unusedCount++;
        }
      }
      if (unusedCount > 1) {
        // 多分支交点：选择相对入射方向顺时针转角最小的边，保证贴外轮廓不跨环
        const inAng = Math.atan2(cur.a[1] - cur.b[1], cur.a[0] - cur.b[0]);
        let bestTurn = Infinity;
        for (const idx of cands) {
          if (visited[idx]) continue;
          const e = edges[idx];
          const outAng = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]);
          let turn = outAng - inAng;
          while (turn <= 0) turn += Math.PI * 2;
          if (turn < bestTurn) {
            bestTurn = turn;
            nextIdx = idx;
          }
        }
      }
      curIdx = nextIdx;
    }

    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/**
 * 由府州分形边生成自然咬合的辖内各县共享边 path 与县治锚点：
 * 先在府内铺设高密度有机微地格，再从空间最大分离的各县种子出发执行面积均衡、犬牙交错的有机聚合，
 * 消去同县内部缝隙后对跨县共享边统一施加高曲折古舆图分形，实现与一级府州完全一致的自然地界质感，
 * 且严格贴合府界与相邻县界（零缝隙、零重叠、县治锚点恒居本县腹地）。
 */
export function buildCountyCells(
  edges: ReadonlyArray<{ pts: readonly MapPt[]; reverse?: boolean }>,
  countyIds: readonly string[],
  salt: number,
  fracture: (pts: readonly MapPt[], seed: number) => readonly MapPt[]
): { paths: Record<string, string>; anchors: Record<string, MapPt>; internalBorderPath: string } {
  const region = regionPointsFromEdges(edges);
  const count = countyIds.length;
  const fallback = (): { paths: Record<string, string>; anchors: Record<string, MapPt>; internalBorderPath: string } => {
    const seeds = countySeeds(region, count, salt);
    const paths = buildRegionCells(region, countyIds, seeds, fracture, true);
    const anchors: Record<string, MapPt> = {};
    countyIds.forEach((id, i) => {
      anchors[id] = seeds[i] ?? [0, 0];
    });
    return { paths, anchors, internalBorderPath: Object.values(paths).join(' ') };
  };

  if (count <= 0 || region.length < 3) return { paths: {}, anchors: {}, internalBorderPath: '' };
  if (count === 1) {
    const { cx, cy } = polygonAreaAndCentroid(region);
    const pt: MapPt = [Number(cx.toFixed(1)), Number(cy.toFixed(1))];
    const cmds = region.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    return {
      paths: { [countyIds[0]]: `${cmds} Z` },
      anchors: { [countyIds[0]]: mapPointInPolygon(pt, region) ? pt : region[0] },
      internalBorderPath: '',
    };
  }

  // 1. 生成 K 个分布均衡的微地格（每县约 5~6 个子地格，塑造自然曲折的“犬牙交错”轮廓）
  const parcelTarget = Math.max(count * 5 + 3, Math.min(38, count * 6));
  const parcelSites = sampleOrganicParcelSites(region, parcelTarget, salt);
  if (parcelSites.length < count) return fallback();

  const rawParcels = voronoiCellsTagged(region, parcelSites);
  interface ParcelInfo {
    idx: number;
    verts: TaggedVertex[];
    area: number;
    cx: number;
    cy: number;
  }
  const parcels: ParcelInfo[] = [];
  rawParcels.forEach((verts) => {
    if (verts.length < 3) return;
    const { area, cx, cy } = polygonAreaAndCentroid(verts.map((v) => v.pt));
    if (area < 0.25) return;
    parcels.push({ idx: parcels.length, verts, area, cx, cy });
  });
  if (parcels.length < count) return fallback();

  // 2. 构建微地格邻接图（通过反向共享半边识别真实公共边）
  const P = parcels.length;
  const neighbors: Set<number>[] = Array.from({ length: P }, () => new Set<number>());
  const dirEdgeOwner = new Map<string, number>();
  for (let p = 0; p < P; p++) {
    const vs = parcels[p].verts;
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i];
      const b = vs[(i + 1) % vs.length];
      if (a.boundary) continue;
      const ka = quant(a.pt);
      const kb = quant(b.pt);
      if (ka === kb) continue;
      const revOwner = dirEdgeOwner.get(`${kb}>${ka}`);
      if (revOwner !== undefined && revOwner !== p) {
        neighbors[p].add(revOwner);
        neighbors[revOwner].add(p);
      } else {
        dirEdgeOwner.set(`${ka}>${kb}`, p);
      }
    }
  }

  // 3. 最远点采样选取 count 个彼此疏朗错开的县治核心微地格
  const seedParcels: number[] = [];
  const seedChosen = new Uint8Array(P);
  const firstSeed = Math.abs(salt) % P;
  seedParcels.push(firstSeed);
  seedChosen[firstSeed] = 1;
  while (seedParcels.length < count) {
    let bestP = -1;
    let bestD2 = -1;
    for (let p = 0; p < P; p++) {
      if (seedChosen[p]) continue;
      let minD2 = Infinity;
      for (const sp of seedParcels) {
        const dx = parcels[p].cx - parcels[sp].cx;
        const dy = parcels[p].cy - parcels[sp].cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD2) minD2 = d2;
      }
      if (minD2 > bestD2) {
        bestD2 = minD2;
        bestP = p;
      }
    }
    if (bestP < 0) break;
    seedChosen[bestP] = 1;
    seedParcels.push(bestP);
  }
  if (seedParcels.length < count) return fallback();

  // 4. 确定性均衡有机区域生长（面积最小者优先扩张 + 局部有机扰动 + 紧凑度保护）
  const owner = new Int32Array(P).fill(-1);
  const countyAreas = new Float64Array(count);
  const countyParcelLists: number[][] = Array.from({ length: count }, () => []);

  for (let c = 0; c < count; c++) {
    const sp = seedParcels[c];
    owner[sp] = c;
    countyAreas[c] = parcels[sp].area;
    countyParcelLists[c].push(sp);
  }

  const pairNoise = (c: number, p: number): number => {
    let h = (salt ^ Math.imul(c + 1, 2654435761) ^ Math.imul(p + 1, 2246822519)) >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };

  let unassigned = P - count;
  let guard = P * 3;
  while (unassigned > 0 && guard-- > 0) {
    // 找出尚有未领邻格且当前面积最小的县
    let bestCounty = -1;
    let bestCountyArea = Infinity;
    for (let c = 0; c < count; c++) {
      if (countyAreas[c] >= bestCountyArea) continue;
      let hasCand = false;
      for (const mp of countyParcelLists[c]) {
        for (const nb of neighbors[mp]) {
          if (owner[nb] === -1) {
            hasCand = true;
            break;
          }
        }
        if (hasCand) break;
      }
      if (hasCand) {
        bestCountyArea = countyAreas[c];
        bestCounty = c;
      }
    }

    if (bestCounty < 0) {
      // 极少见的孤立凹角微地格：就近归入最近已领微地格所属之县
      for (let p = 0; p < P; p++) {
        if (owner[p] !== -1) continue;
        let nearC = 0;
        let nearD2 = Infinity;
        for (let q = 0; q < P; q++) {
          if (owner[q] === -1) continue;
          const dx = parcels[p].cx - parcels[q].cx;
          const dy = parcels[p].cy - parcels[q].cy;
          const d2 = dx * dx + dy * dy;
          if (d2 < nearD2) {
            nearD2 = d2;
            nearC = owner[q];
          }
        }
        owner[p] = nearC;
        countyAreas[nearC] += parcels[p].area;
        countyParcelLists[nearC].push(p);
        unassigned--;
      }
      break;
    }

    const seed = parcels[seedParcels[bestCounty]];
    const frontier = new Set<number>();
    for (const mp of countyParcelLists[bestCounty]) {
      for (const nb of neighbors[mp]) {
        if (owner[nb] === -1) frontier.add(nb);
      }
    }

    let pick = -1;
    let bestScore = Infinity;
    for (const cand of frontier) {
      let touchCount = 0;
      for (const nb of neighbors[cand]) {
        if (owner[nb] === bestCounty) touchCount++;
      }
      const dist = Math.hypot(parcels[cand].cx - seed.cx, parcels[cand].cy - seed.cy);
      // 有机摆动系数 0.68 ~ 1.32，形成曲折咬合的天然县界；多边相接微减分防细长触须
      const jitter = 0.68 + 0.64 * pairNoise(bestCounty, cand);
      const compactBonus = Math.max(0, touchCount - 1) * 4.5;
      const score = dist * jitter - compactBonus;
      if (score < bestScore) {
        bestScore = score;
        pick = cand;
      }
    }

    if (pick >= 0) {
      owner[pick] = bestCounty;
      countyAreas[bestCounty] += parcels[pick].area;
      countyParcelLists[bestCounty].push(pick);
      unassigned--;
    }
  }

  // 5. 半边对消提取每县真实外廓 + 共享无向边统一高曲折分形缓存（确保跨县零缝隙 + 去重内部虚线县界）
  const edgeStore = new Map<string, { head: MapPt; fractured: readonly MapPt[]; isInternal: boolean }>();
  const countyLoops: DirectedHalfEdge[][][] = [];

  for (let c = 0; c < count; c++) {
    const dirMap = new Map<string, DirectedHalfEdge[]>();
    for (const pIdx of countyParcelLists[c]) {
      const vs = parcels[pIdx].verts;
      for (let i = 0; i < vs.length; i++) {
        const a = vs[i];
        const b = vs[(i + 1) % vs.length];
        const ka = quant(a.pt);
        const kb = quant(b.pt);
        if (ka === kb) continue;

        const revKey = `${kb}>${ka}`;
        const revList = dirMap.get(revKey);
        if (revList && revList.length > 0) {
          revList.pop();
          if (revList.length === 0) dirMap.delete(revKey);
        } else {
          const fwdKey = `${ka}>${kb}`;
          const list = dirMap.get(fwdKey);
          const he: DirectedHalfEdge = { a: a.pt, b: b.pt, ka, kb, boundary: a.boundary };
          if (list) list.push(he);
          else dirMap.set(fwdKey, [he]);
        }
      }
    }

    const surviving: DirectedHalfEdge[] = [];
    dirMap.forEach((list) => {
      for (const he of list) surviving.push(he);
    });

    for (const he of surviving) {
      const uKey = mapEdgeKey(he.a, he.b);
      if (!edgeStore.has(uKey)) {
        const seg = he.boundary
          ? ([he.a, he.b] as readonly MapPt[])
          : fracture([he.a, he.b], hashKey(uKey));
        edgeStore.set(uKey, { head: he.a, fractured: seg, isInternal: !he.boundary });
      }
    }

    countyLoops.push(stitchDirectedLoops(surviving));
  }

  // 生成去重的跨县内部共享边 path（每条县界只描一次，避免双县重叠导致虚线相位糊成实线）
  const internalBorderParts: string[] = [];
  edgeStore.forEach((entry) => {
    if (!entry.isInternal || entry.fractured.length < 2) return;
    const seg = entry.fractured;
    internalBorderParts.push(
      `M ${seg[0][0].toFixed(1)} ${seg[0][1].toFixed(1)} ${seg
        .slice(1)
        .map((p) => `L ${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
        .join(' ')}`
    );
  });
  const internalBorderPath = internalBorderParts.join(' ');

  // 6. 装配每县闭合 SVG path 与恒居腹地的县治锚点
  const paths: Record<string, string> = {};
  const anchors: Record<string, MapPt> = {};

  for (let c = 0; c < count; c++) {
    const id = countyIds[c];
    const loops = countyLoops[c];
    if (loops.length === 0) {
      return fallback();
    }

    const pathParts: string[] = [];
    for (const loop of loops) {
      const cmds: string[] = [];
      let first = true;
      for (const he of loop) {
        const stored = edgeStore.get(mapEdgeKey(he.a, he.b));
        if (!stored) continue;
        let seg: readonly MapPt[] = stored.fractured;
        if (quant(seg[0]) !== quant(stored.head)) seg = [...seg].reverse();
        if (quant(seg[0]) !== quant(he.a)) seg = [...seg].reverse();
        for (let i = 0; i < seg.length; i++) {
          if (!first && i === 0) continue;
          const p = seg[i];
          cmds.push(`${first ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`);
          first = false;
        }
      }
      if (cmds.length >= 3) pathParts.push(`${cmds.join(' ')} Z`);
    }
    paths[id] = pathParts.join(' ');

    // 县治锚点：取面积加权质心最近的核心子地格质心，保证严格落在本县多边形腹地内
    const plist = countyParcelLists[c];
    let wSum = 0;
    let wx = 0;
    let wy = 0;
    for (const pIdx of plist) {
      wSum += parcels[pIdx].area;
      wx += parcels[pIdx].cx * parcels[pIdx].area;
      wy += parcels[pIdx].cy * parcels[pIdx].area;
    }
    const meanX = wSum > 0 ? wx / wSum : parcels[plist[0]].cx;
    const meanY = wSum > 0 ? wy / wSum : parcels[plist[0]].cy;

    let bestAnchorParcel = plist[0];
    let bestAnchorScore = Infinity;
    for (const pIdx of plist) {
      const d = Math.hypot(parcels[pIdx].cx - meanX, parcels[pIdx].cy - meanY);
      const score = d / Math.sqrt(Math.max(1, parcels[pIdx].area));
      if (score < bestAnchorScore) {
        bestAnchorScore = score;
        bestAnchorParcel = pIdx;
      }
    }
    anchors[id] = [
      Number(parcels[bestAnchorParcel].cx.toFixed(1)),
      Number(parcels[bestAnchorParcel].cy.toFixed(1)),
    ];
  }

  return { paths, anchors, internalBorderPath };
}

/** 一次生成北狄 + 西戎全部领地块 path（id → path d）；支持传入精确共边分形外廓以实现零缝咬合。 */
export function buildZoneTerritoryPaths(
  fracture: (pts: readonly MapPt[], seed: number) => readonly MapPt[] = (pts) => pts,
  options?: {
    beidiRegion?: readonly MapPt[];
    xirongRegion?: readonly MapPt[];
    beidiIds?: readonly string[];
    xirongIds?: readonly string[];
    preserveBoundary?: boolean;
  }
): Record<string, string> {
  const beidiRegion = options?.beidiRegion ?? BEIDI_REGION;
  const xirongRegion = options?.xirongRegion ?? XIRONG_REGION;
  const beidiIds = options?.beidiIds ?? BEIDI_TERRITORY_IDS;
  const xirongIds = options?.xirongIds ?? XIRONG_TERRITORY_IDS;
  const preserveBoundary = options?.preserveBoundary ?? false;
  return {
    ...buildRegionCells(beidiRegion, beidiIds, seedsOf(beidiIds), fracture, preserveBoundary),
    ...buildRegionCells(xirongRegion, xirongIds, seedsOf(xirongIds), fracture, preserveBoundary),
  };
}
