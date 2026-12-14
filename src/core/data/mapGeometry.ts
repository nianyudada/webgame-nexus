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

/** 保留到 a 不远于到 b 的半平面（垂直平分线裁剪，Sutherland–Hodgman）。 */
function clipHalfPlane(poly: MapPt[], a: MapPt, b: MapPt): MapPt[] {
  if (poly.length === 0) return [];
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const inside = (p: MapPt) => (p[0] - mx) * dx + (p[1] - my) * dy <= 1e-7;

  const out: MapPt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const nxt = poly[(i + 1) % poly.length];
    const ci = inside(cur);
    const ni = inside(nxt);
    if (ci) out.push(cur);
    if (ci !== ni) {
      const ex = nxt[0] - cur[0];
      const ey = nxt[1] - cur[1];
      const den = ex * dx + ey * dy;
      if (Math.abs(den) > 1e-12) {
        const t = ((mx - cur[0]) * dx + (my - cur[1]) * dy) / den;
        out.push([cur[0] + ex * t, cur[1] + ey * t] as MapPt);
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
  return seeds.map((seed, i) => {
    let poly: MapPt[] = region.map((p) => [p[0], p[1]] as MapPt);
    seeds.forEach((other, j) => {
      if (j !== i && poly.length > 0) poly = clipHalfPlane(poly, seed, other);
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
  fracture: (pts: readonly MapPt[], seed: number) => readonly MapPt[]
): Record<string, string> {
  const cells = voronoiCells(region, seeds);
  const edgeStore = new Map<string, { head: MapPt; fractured: readonly MapPt[] }>();

  cells.forEach((cell) => {
    for (let i = 0; i < cell.length; i++) {
      const a = cell[i];
      const b = cell[(i + 1) % cell.length];
      const key = mapEdgeKey(a, b);
      if (!edgeStore.has(key)) {
        edgeStore.set(key, { head: a, fractured: fracture([a, b], hashKey(key)) });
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
      const a = cell[k];
      const b = cell[(k + 1) % cell.length];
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
  bd_xuanheyuan: { x: 352, y: 76, labelSide: 'left' },
  bd_dongying: { x: 452, y: 92, labelSide: 'left' },
  bd_wall_pass: { x: 420, y: 142, labelSide: 'right' },
  bd_wangting: { x: 544, y: 52, labelSide: 'right' },
  bd_baicaoyuan: { x: 646, y: 82, labelSide: 'right' },
  bd_xiaying: { x: 726, y: 44, labelSide: 'right' },
  bd_tieyaochuan: { x: 800, y: 96, labelSide: 'right' },

  xr_shazhou: { x: 58, y: 198, labelSide: 'left' },
  xr_chiling_city: { x: 128, y: 134, labelSide: 'right' },
  xr_hehuang: { x: 148, y: 224, labelSide: 'left' },
  xr_chiling_tribe: { x: 96, y: 286, labelSide: 'left' },
  xr_passes: { x: 204, y: 240, labelSide: 'left' },

  nm_panhu: { x: 268, y: 560, labelSide: 'below' },
  nm_heishui: { x: 454, y: 576, labelSide: 'below' },
  nm_leigong: { x: 588, y: 578, labelSide: 'below' },
  nm_baiyi: { x: 708, y: 562, labelSide: 'below' },
};

/** 北狄大漠领地轮廓：北缘沿 beidi_outer，南缘沿大靖北疆（东→西）。 */
export const BEIDI_REGION: readonly MapPt[] = [
  [200, 196],
  [224, 142],
  [250, 92],
  [268, 34],
  [386, 20],
  [546, 18],
  [708, 22],
  [838, 22],
  [796, 118],
  [760, 160],
  [686, 146],
  [612, 138],
  [542, 122],
  [472, 120],
  [418, 130],
  [368, 154],
  [328, 164],
  [242, 180],
];

/** 西戎陇右高原领地轮廓：外缘沿 xirong_outer，东缘沿大靖西疆（含 H_W_MID）。 */
export const XIRONG_REGION: readonly MapPt[] = [
  [200, 196],
  [206, 148],
  [166, 112],
  [84, 92],
  [24, 126],
  [18, 204],
  [24, 276],
  [82, 314],
  [146, 326],
  [196, 296],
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

/**
 * 由府州分形边直接生成辖内各县的共享边 path 与县治锚点。
 * 复用 buildRegionCells 的共享边缓存机制，保证县界两两咬合、无缝隙。
 */
export function buildCountyCells(
  edges: ReadonlyArray<{ pts: readonly MapPt[]; reverse?: boolean }>,
  countyIds: readonly string[],
  salt: number,
  fracture: (pts: readonly MapPt[], seed: number) => readonly MapPt[]
): { paths: Record<string, string>; anchors: Record<string, MapPt> } {
  const region = regionPointsFromEdges(edges);
  const seeds = countySeeds(region, countyIds.length, salt);
  const paths = buildRegionCells(region, countyIds, seeds, fracture);
  const anchors: Record<string, MapPt> = {};
  countyIds.forEach((id, i) => { anchors[id] = seeds[i] ?? [0, 0]; });
  return { paths, anchors };
}

/** 一次生成北狄 + 西戎全部领地块 path（id → path d）。 */
export function buildZoneTerritoryPaths(
  fracture: (pts: readonly MapPt[], seed: number) => readonly MapPt[] = (pts) => pts
): Record<string, string> {
  return {
    ...buildRegionCells(BEIDI_REGION, BEIDI_TERRITORY_IDS, seedsOf(BEIDI_TERRITORY_IDS), fracture),
    ...buildRegionCells(XIRONG_REGION, XIRONG_TERRITORY_IDS, seedsOf(XIRONG_TERRITORY_IDS), fracture),
  };
}
