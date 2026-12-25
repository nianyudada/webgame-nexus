import * as THREE from 'three';
import type { PbrMapSet } from '../dock3d/dock3dTextures';
import { PALACE_3D_PALETTE } from '../shared3d/palace3dTheme';

const DISPLAY_FONT_STACK = '"Alimama DongFangDaKai", "Noto Serif SC", "Songti SC", serif';

/** 确定性伪随机，仅用于建筑木纹与彩绘肌理，绝不触碰游戏主 RNG */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function makeMapSet(
  cMap: HTMLCanvasElement,
  cRough: HTMLCanvasElement,
  cBump: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): PbrMapSet {
  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy, repeatX, repeatY);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy, repeatX, repeatY);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy, repeatX, repeatY);
  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * 宫殿飞檐望板暗朱大漆贴图（与御匾朱漆、底栏紫檀同源的深朱漆面）
 */
export function createSoffitLacquerMaps(anisotropy: number): PbrMapSet {
  const w = 512;
  const h = 256;
  const rng = mulberry32(0x3a1815);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALACE_3D_PALETTE.soffitTop);
  grad.addColorStop(0.55, PALACE_3D_PALETTE.soffitMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.soffitDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#6A6A6A';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  // 横向拼板接缝与木纹
  for (let row = 0; row < 4; row++) {
    const ry = row * (h / 4);
    ctxM.fillStyle = 'rgba(10,3,3,0.52)';
    ctxM.fillRect(0, ry, w, 3);
    ctxB.fillStyle = '#303030';
    ctxB.fillRect(0, ry, w, 3);
    ctxR.fillStyle = '#B8B8B8';
    ctxR.fillRect(0, ry, w, 3);
  }

  for (let i = 0; i < 180; i++) {
    const y = rng() * h;
    const alpha = 0.04 + rng() * 0.085;
    ctxM.strokeStyle = rng() > 0.5 ? `rgba(136,46,40,${alpha})` : `rgba(14,4,4,${alpha * 1.45})`;
    ctxM.lineWidth = 0.8 + rng() * 1.5;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    ctxM.lineTo(w, y + (rng() - 0.5) * 2.5);
    ctxM.stroke();

    ctxB.strokeStyle = rng() > 0.5 ? `rgba(150,150,150,${alpha})` : `rgba(104,104,104,${alpha})`;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(w, y);
    ctxB.stroke();
  }

  return makeMapSet(cMap, cRough, cBump, anisotropy, 6, 1);
}

/**
 * 宫廷紫檀楠木深大漆贴图（与底栏紫檀御案完全同色域，用于斗拱主木、撩檐枋与承梁）
 */
export function createEavesWoodMaps(anisotropy: number, repeatX = 4, repeatY = 1): PbrMapSet {
  const w = 512;
  const h = 256;
  const rng = mulberry32(0x4a3123);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALACE_3D_PALETTE.rosewoodTop);
  grad.addColorStop(0.5, PALACE_3D_PALETTE.rosewoodMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.rosewoodDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#5E5E5E'; // 与底栏同级的润泽大漆木面
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 220; i++) {
    const y = rng() * h;
    const thick = 0.7 + rng() * 2.0;
    const alpha = 0.05 + rng() * 0.1;
    ctxM.strokeStyle =
      rng() > 0.45 ? `rgba(128,82,54,${alpha})` : `rgba(16,8,5,${alpha * 1.45})`;
    ctxM.lineWidth = thick;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    for (let x = 0; x <= w; x += 64) {
      const wave = Math.sin((x / w) * Math.PI * 2 + i * 0.43) * (1.2 + rng() * 2.2);
      ctxM.lineTo(x, y + wave);
    }
    ctxM.stroke();

    ctxR.strokeStyle =
      rng() > 0.5 ? `rgba(74,74,74,${alpha * 1.6})` : `rgba(136,136,136,${alpha * 1.3})`;
    ctxR.lineWidth = thick;
    ctxR.beginPath();
    ctxR.moveTo(0, y);
    ctxR.lineTo(w, y);
    ctxR.stroke();

    ctxB.strokeStyle =
      rng() > 0.5 ? `rgba(166,166,166,${alpha * 1.3})` : `rgba(92,92,92,${alpha * 1.3})`;
    ctxB.lineWidth = thick * 0.9;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(w, y);
    ctxB.stroke();
  }

  // 额枋下沿清晰的宫廷暗金回纹边饰（与底栏回纹呼应）
  ctxM.strokeStyle = 'rgba(232,194,116,0.28)';
  ctxM.lineWidth = 1.8;
  ctxB.strokeStyle = 'rgba(186,186,186,0.35)';
  ctxB.lineWidth = 1.8;
  for (let x = 8; x < w; x += 48) {
    ctxM.strokeRect(x, h - 26, 32, 14);
    ctxM.strokeRect(x + 7, h - 22, 18, 6);
    ctxB.strokeRect(x, h - 26, 32, 14);
  }

  return makeMapSet(cMap, cRough, cBump, anisotropy, repeatX, repeatY);
}

/**
 * 宫殿金龙和玺彩画额枋 PBR 贴图（石青主心 + 石绿箍头 + 沥粉贴金框线与卷草云龙纹）
 * 严格呼应太和殿/勤政殿实景彩画，将屋檐与石青鎏金御匾、紫檀鎏金底栏融为同一视觉体系
 */
export function createHexiArchitraveMaps(anisotropy: number, repeatX = 12): PbrMapSet {
  const w = 512;
  const h = 256;
  const rng = mulberry32(0x1a4292);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  // 紫檀深木底框
  const baseGrad = ctxM.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, PALACE_3D_PALETTE.rosewoodTop);
  baseGrad.addColorStop(0.5, PALACE_3D_PALETTE.rosewoodMid);
  baseGrad.addColorStop(1, PALACE_3D_PALETTE.rosewoodDeep);
  ctxM.fillStyle = baseGrad;
  ctxM.fillRect(0, 0, w, h);

  // 哑光矿物彩画底 + 高光沥粉贴金线
  ctxR.fillStyle = '#7A7A7A';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#787878';
  ctxB.fillRect(0, 0, w, h);

  // 中段石青和玺主藻心（左右石绿箍头分界）
  const padY = 26;
  const bandH = h - padY * 2;
  const sideW = 104;

  // 左右石绿箍头面板
  const greenGrad = ctxM.createLinearGradient(0, padY, 0, padY + bandH);
  greenGrad.addColorStop(0, PALACE_3D_PALETTE.malachiteTop);
  greenGrad.addColorStop(0.5, PALACE_3D_PALETTE.malachiteMid);
  greenGrad.addColorStop(1, PALACE_3D_PALETTE.malachiteDeep);
  ctxM.fillStyle = greenGrad;
  ctxM.fillRect(8, padY, sideW, bandH);
  ctxM.fillRect(w - sideW - 8, padY, sideW, bandH);

  // 中央石青枋心面板（与御匾蓝心完全同色系）
  const blueGrad = ctxM.createLinearGradient(0, padY, 0, padY + bandH);
  blueGrad.addColorStop(0, PALACE_3D_PALETTE.azuriteTop);
  blueGrad.addColorStop(0.5, PALACE_3D_PALETTE.azuriteMid);
  blueGrad.addColorStop(1, PALACE_3D_PALETTE.azuriteDeep);
  ctxM.fillStyle = blueGrad;
  ctxM.fillRect(sideW + 20, padY, w - (sideW + 20) * 2, bandH);

  // 矿物颜料细腻刷痕
  for (let i = 0; i < 140; i++) {
    const x = rng() * w;
    const y = padY + rng() * bandH;
    ctxM.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(6,10,18,0.08)';
    ctxM.fillRect(x, y, 8 + rng() * 20, 1.5);
  }

  // 沥粉贴金双边箍线与枋心括弧线（色彩、粗糙度、凹凸同步刻画）
  const drawGoldStroke = (fn: (c: CanvasRenderingContext2D) => void, lw: number) => {
    ctxM.save();
    ctxM.strokeStyle = PALACE_3D_PALETTE.goldBright;
    ctxM.lineWidth = lw;
    ctxM.lineJoin = 'round';
    fn(ctxM);
    ctxM.stroke();
    ctxM.restore();

    ctxR.save();
    ctxR.strokeStyle = '#2A2A2A'; // 金线高光泽
    ctxR.lineWidth = lw + 1;
    fn(ctxR);
    ctxR.stroke();
    ctxR.restore();

    ctxB.save();
    ctxB.strokeStyle = '#E8E8E8'; // 沥粉微凸
    ctxB.lineWidth = lw + 1;
    fn(ctxB);
    ctxB.stroke();
    ctxB.restore();
  };

  // 上下贯穿金线
  drawGoldStroke((c) => {
    c.beginPath();
    c.moveTo(0, padY - 5);
    c.lineTo(w, padY - 5);
    c.moveTo(0, h - padY + 5);
    c.lineTo(w, h - padY + 5);
  }, 4);

  // 宣白退晕细嵌线（宫殿和玺彩画标志性的青绿白金叠晕）
  ctxM.strokeStyle = 'rgba(236, 228, 208, 0.72)';
  ctxM.lineWidth = 2.4;
  ctxM.strokeRect(14, padY + 7, sideW - 12, bandH - 14);
  ctxM.strokeRect(w - sideW - 2, padY + 7, sideW - 12, bandH - 14);
  ctxM.strokeRect(sideW + 28, padY + 7, w - (sideW + 28) * 2, bandH - 14);

  // 中央石青藻心：对称贴金如意云龙旋纹
  const midX = w * 0.5;
  const midY = h * 0.5;
  drawGoldStroke((c) => {
    // 中心宝珠双环
    c.beginPath();
    c.arc(midX, midY, 26, 0, Math.PI * 2);
    c.moveTo(midX + 14, midY);
    c.arc(midX, midY, 14, 0, Math.PI * 2);
    // 左右对称舒展云龙卷枝
    for (const s of [-1, 1]) {
      c.moveTo(midX + s * 28, midY);
      c.bezierCurveTo(
        midX + s * 56,
        midY - 52,
        midX + s * 98,
        midY + 46,
        midX + s * 116,
        midY - 8,
      );
      c.moveTo(midX + s * 36, midY + 12);
      c.bezierCurveTo(
        midX + s * 64,
        midY + 56,
        midX + s * 96,
        midY - 38,
        midX + s * 114,
        midY + 16,
      );
    }
  }, 4.5);

  // 左右石绿箍头：金线几何工字锦纹
  drawGoldStroke((c) => {
    for (const cx of [8 + sideW * 0.5, w - 8 - sideW * 0.5]) {
      c.beginPath();
      c.arc(cx, midY, 20, 0, Math.PI * 2);
      c.moveTo(cx - 28, midY - 46);
      c.lineTo(cx + 28, midY - 46);
      c.moveTo(cx - 28, midY + 46);
      c.lineTo(cx + 28, midY + 46);
      c.moveTo(cx, midY - 46);
      c.lineTo(cx, midY - 22);
      c.moveTo(cx, midY + 22);
      c.lineTo(cx, midY + 46);
    }
  }, 3.4);

  return makeMapSet(cMap, cRough, cBump, anisotropy, repeatX, 1);
}

/**
 * 矿物石绿出檐圆椽大漆贴图（与和玺彩画石绿、底栏青玉同源）
 */
export function createCeladonRafterMaps(anisotropy: number): PbrMapSet {
  const w = 256;
  const h = 256;
  const rng = mulberry32(0x214e48);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALACE_3D_PALETTE.malachiteTop);
  grad.addColorStop(0.5, PALACE_3D_PALETTE.malachiteMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.malachiteDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#5C5C5C';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 150; i++) {
    const x = rng() * w;
    const alpha = 0.04 + rng() * 0.08;
    ctxM.strokeStyle =
      rng() > 0.5 ? `rgba(102,168,156,${alpha})` : `rgba(12,28,26,${alpha * 1.4})`;
    ctxM.lineWidth = 0.8 + rng() * 1.4;
    ctxM.beginPath();
    ctxM.moveTo(x, 0);
    ctxM.lineTo(x + (rng() - 0.5) * 3, h);
    ctxM.stroke();

    ctxB.strokeStyle = rng() > 0.5 ? `rgba(150,150,150,${alpha})` : `rgba(104,104,104,${alpha})`;
    ctxB.beginPath();
    ctxB.moveTo(x, 0);
    ctxB.lineTo(x, h);
    ctxB.stroke();
  }

  // 椽身前段宫廷贴金青白箍环
  ctxM.fillStyle = 'rgba(245,214,142,0.52)';
  ctxM.fillRect(0, h * 0.78, w, 10);
  ctxM.fillStyle = 'rgba(20,53,120,0.68)';
  ctxM.fillRect(0, h * 0.83, w, 8);

  return makeMapSet(cMap, cRough, cBump, anisotropy, 1, 1);
}

/**
 * 彩绘椽头金莲旋子圆盘贴图（暗青外环 → 宣白圈 → 石青中环 → 高对比鎏金宝莲花心）
 */
export function createRafterCapTexture(anisotropy: number): THREE.CanvasTexture {
  const s = 128;
  const [c, ctx] = createCanvas(s, s);
  const cx = s * 0.5;
  const cy = s * 0.5;

  ctx.fillStyle = '#122228';
  ctx.fillRect(0, 0, s, s);

  const ring = (r: number, color: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };

  ring(62, '#1A3432');
  ring(56, PALACE_3D_PALETTE.goldMid);
  ring(50, PALACE_3D_PALETTE.malachiteMid);
  ring(44, '#E8DFC8');
  ring(38, PALACE_3D_PALETTE.azuriteMid);
  ring(30, PALACE_3D_PALETTE.goldBright);
  ring(25, PALACE_3D_PALETTE.azuriteDeep);

  // 八瓣清晰贴金旋子莲瓣
  ctx.fillStyle = PALACE_3D_PALETTE.goldBright;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 16.5, cy + Math.sin(a) * 16.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ring(10.5, '#FFF2C8');
  ring(5.2, '#A07124');

  return finalizeTexture(c, THREE.SRGBColorSpace, anisotropy);
}

/**
 * 斗拱耍头与坐斗彩画贴图（统一矿物石青 / 石绿 / 宣白退晕 / 亮金宝珠）
 */
export function createArchPolychromeMap(anisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const [c, ctx] = createCanvas(w, h);

  ctx.fillStyle = PALACE_3D_PALETTE.azuriteMid;
  ctx.fillRect(0, 0, w, h);

  // 中段石绿方心
  ctx.fillStyle = PALACE_3D_PALETTE.malachiteMid;
  ctx.fillRect(0, 82, w, 92);

  // 底部石青收口
  ctx.fillStyle = PALACE_3D_PALETTE.azuriteDeep;
  ctx.fillRect(0, 174, w, 82);

  // 鎏金与宣白双线套框
  ctx.strokeStyle = PALACE_3D_PALETTE.goldBright;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(10, 10, w - 20, 62);
  ctx.strokeRect(10, 92, w - 20, 72);
  ctx.strokeRect(10, 184, w - 20, 62);

  ctx.strokeStyle = 'rgba(240,232,212,0.78)';
  ctx.lineWidth = 2;
  ctx.strokeRect(17, 17, w - 34, 48);
  ctx.strokeRect(17, 99, w - 34, 58);
  ctx.strokeRect(17, 191, w - 34, 48);

  ctx.fillStyle = PALACE_3D_PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(w * 0.5, 41, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w * 0.5, 128, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w * 0.5 - 18, 206, 36, 18);

  ctx.strokeStyle = PALACE_3D_PALETTE.rosewoodDeep;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  return finalizeTexture(c, THREE.SRGBColorSpace, anisotropy);
}

/**
 * 宫殿五块拼装华带斗匾的宫廷朱红大漆 PBR 贴图（与底栏朱漆台座完全同色域）
 */
export function createPlaqueFrameLacquerMaps(anisotropy: number): PbrMapSet {
  const w = 256;
  const h = 256;
  const rng = mulberry32(0x9a2018);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALACE_3D_PALETTE.cinnabarTop);
  grad.addColorStop(0.52, PALACE_3D_PALETTE.cinnabarMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.cinnabarDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#484848'; // 与底栏朱漆台座一致的温润大漆粗糙度
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 150; i++) {
    const y = rng() * h;
    const alpha = 0.04 + rng() * 0.08;
    ctxM.strokeStyle = rng() > 0.5 ? `rgba(218,82,66,${alpha})` : `rgba(38,5,5,${alpha * 1.4})`;
    ctxM.lineWidth = 0.8 + rng() * 1.5;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    ctxM.lineTo(w, y + (rng() - 0.5) * 2);
    ctxM.stroke();

    ctxB.strokeStyle = rng() > 0.5 ? `rgba(154,154,154,${alpha})` : `rgba(102,102,102,${alpha})`;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(w, y);
    ctxB.stroke();
  }

  return makeMapSet(cMap, cRough, cBump, anisotropy, 1, 1);
}

interface VerticalCalligraphyLayout {
  chars: string[];
  fontSize: number;
  step: number;
  centerX: number;
  startY: number;
}

function computeVerticalCalligraphyLayout(
  w: number,
  h: number,
  title: string,
): VerticalCalligraphyLayout {
  const chars = Array.from(title);
  const count = Math.max(1, chars.length);
  const padY = h * 0.11;
  const innerH = h - padY * 2;
  const step =
    count <= 2
      ? Math.min(h * 0.317, innerH / 2)
      : count === 3
      ? Math.min(h * 0.275, innerH / 2.82)
      : count === 4
      ? Math.min(h * 0.21, innerH / 3.8)
      : Math.min(h * 0.175, innerH / count);
  const fontSize =
    count <= 2
      ? Math.round(h * 0.272)
      : count === 3
      ? Math.round(h * 0.252)
      : count === 4
      ? Math.round(h * 0.198)
      : Math.round(Math.max(h * 0.128, Math.min(h * 0.172, step * 0.88)));

  const centerX = w * 0.5;
  const startY = h * 0.5 - ((count - 1) * step) / 2 + fontSize * 0.03;
  return { chars, fontSize, step, centerX, startY };
}

/**
 * 仅绘制纯石青大漆匾心底板（不含字本体，仅含清晰向右下投射的立体字影与盒腔暗角）
 * 与物理凸起 3D 贴金浮雕字分离渲染，彻底消除金属混色导致的灰蒙感
 */
export function paintPlaqueBoardMap(boardCanvas: HTMLCanvasElement, title: string): void {
  const w = boardCanvas.width;
  const h = boardCanvas.height;
  const ctx = boardCanvas.getContext('2d')!;
  const rng = mulberry32(0x143578);

  // 1) 饱润纯粹的宫廷矿物石青群青蓝大漆底
  const bg = ctx.createLinearGradient(0, 0, w * 0.25, h);
  bg.addColorStop(0, PALACE_3D_PALETTE.azuriteTop);
  bg.addColorStop(0.52, PALACE_3D_PALETTE.azuriteMid);
  bg.addColorStop(1, PALACE_3D_PALETTE.azuriteDeep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 细腻矿物青金石刷漆肌理
  for (let i = 0; i < 110; i++) {
    const x = rng() * w;
    const alpha = 0.025 + rng() * 0.045;
    ctx.strokeStyle =
      rng() > 0.5 ? `rgba(116,166,246,${alpha})` : `rgba(6,14,38,${alpha * 1.45})`;
    ctx.lineWidth = 1.2 + rng() * 2.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rng() - 0.5) * 3.5, h);
    ctx.stroke();
  }

  // 开口向前盒腔内壁投射阴影（强左→右主光下，左敞口板向匾心左沿投下明显纵深折影）
  const topShadow = ctx.createLinearGradient(0, 0, 0, h * 0.16);
  topShadow.addColorStop(0, 'rgba(4, 10, 26, 0.44)');
  topShadow.addColorStop(1, 'rgba(4, 10, 26, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, w, h * 0.16);

  const leftShadow = ctx.createLinearGradient(0, 0, w * 0.28, 0);
  leftShadow.addColorStop(0, 'rgba(3, 8, 24, 0.56)');
  leftShadow.addColorStop(0.55, 'rgba(3, 8, 24, 0.22)');
  leftShadow.addColorStop(1, 'rgba(3, 8, 24, 0)');
  ctx.fillStyle = leftShadow;
  ctx.fillRect(0, 0, w * 0.28, h);

  const bottomEdge = ctx.createLinearGradient(0, h * 0.88, 0, h);
  bottomEdge.addColorStop(0, 'rgba(4, 10, 26, 0)');
  bottomEdge.addColorStop(1, 'rgba(4, 10, 26, 0.22)');
  ctx.fillStyle = bottomEdge;
  ctx.fillRect(0, h * 0.88, w, h * 0.12);

  // 2) 物理凸起 3D 鎏金大字投射在石青漆板上的真实向右偏下软/硬双层接触投影
  const { chars, fontSize, step, centerX, startY } = computeVerticalCalligraphyLayout(w, h, title);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px ${DISPLAY_FONT_STACK}`;

  // 远影柔和半影（左→右主光明显向右投射）
  ctx.save();
  ctx.filter = 'blur(8px)';
  ctx.fillStyle = 'rgba(3, 8, 24, 0.58)';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, centerX + w * 0.044, startY + idx * step + h * 0.016);
  });
  ctx.restore();

  // 近影实心本影（紧贴笔画右侧根部，托出木刻浮雕厚重悬起感）
  ctx.save();
  ctx.filter = 'blur(2.5px)';
  ctx.fillStyle = 'rgba(2, 6, 20, 0.74)';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, centerX + w * 0.025, startY + idx * step + h * 0.01);
  });
  ctx.restore();
}

/**
 * 为物理立体挤出 3D 鎏金匾字生成三张高精贴图：
 * 1) frontColorCanvas：24K 贴金大字透明遮罩反照率（纯净金箔色泽，零底板混色）
 * 2) sideColorCanvas：暗古铜金挤出侧壁遮罩（略扩边 2px，形成扎实坡面字侧壁）
 * 3) frontNormalCanvas：由多级模糊高度场经 Sobel 实时算出的真切线空间倒角法线贴图，
 *    使每一笔划的左上坡面捕捉强烈鎏金高光、右下坡面落入深邃暗金阴影！
 */
export function paintPlaqueCalligraphyReliefMaps(
  frontColorCanvas: HTMLCanvasElement,
  sideColorCanvas: HTMLCanvasElement,
  frontNormalCanvas: HTMLCanvasElement,
  title: string,
): void {
  const w = frontColorCanvas.width;
  const h = frontColorCanvas.height;
  const fCtx = frontColorCanvas.getContext('2d')!;
  const sCtx = sideColorCanvas.getContext('2d')!;
  const nCtx = frontNormalCanvas.getContext('2d')!;

  fCtx.clearRect(0, 0, w, h);
  sCtx.clearRect(0, 0, w, h);

  const { chars, fontSize, step, centerX, startY } = computeVerticalCalligraphyLayout(w, h, title);
  const fontSpec = `700 ${fontSize}px ${DISPLAY_FONT_STACK}`;

  fCtx.textAlign = 'center';
  fCtx.textBaseline = 'middle';
  fCtx.font = fontSpec;
  fCtx.lineJoin = 'round';

  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.font = fontSpec;
  sCtx.lineJoin = 'round';

  // 1) 正面 24K 贴金漆面（每字独立的左上亮金 → 右下深金锤揲渐变，高饱和不发灰）
  chars.forEach((ch, idx) => {
    const cy = startY + idx * step;
    const goldGrad = fCtx.createLinearGradient(
      centerX - fontSize * 0.36,
      cy - fontSize * 0.48,
      centerX + fontSize * 0.36,
      cy + fontSize * 0.48,
    );
    goldGrad.addColorStop(0, '#FFFDF0');
    goldGrad.addColorStop(0.28, '#FCE49A');
    goldGrad.addColorStop(0.68, '#DDA842');
    goldGrad.addColorStop(1, '#AC7820');

    // 细微深金倒角边线 + 饱满贴金主笔
    fCtx.strokeStyle = '#9C6A1A';
    fCtx.lineWidth = Math.max(2, w * 0.005);
    fCtx.strokeText(ch, centerX, cy);
    fCtx.fillStyle = goldGrad;
    fCtx.fillText(ch, centerX, cy);

    // 侧壁挤出层遮罩（沉古金铜，略微外扩形成厚实雕刻侧坡）
    const sideGrad = sCtx.createLinearGradient(
      centerX - fontSize * 0.4,
      cy - fontSize * 0.45,
      centerX + fontSize * 0.4,
      cy + fontSize * 0.45,
    );
    sideGrad.addColorStop(0, '#C9983A');
    sideGrad.addColorStop(0.55, '#8F621B');
    sideGrad.addColorStop(1, '#58380B');
    sCtx.strokeStyle = sideGrad;
    sCtx.lineWidth = Math.max(4, w * 0.011);
    sCtx.strokeText(ch, centerX, cy);
    sCtx.fillStyle = sideGrad;
    sCtx.fillText(ch, centerX, cy);
  });

  // 2) 由笔画高度场实时计算真切线空间倒角法线贴图（3D 雕刻坡面立体光影核心）
  const nw = frontNormalCanvas.width;
  const nh = frontNormalCanvas.height;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = nw;
  hCanvas.height = nh;
  const hCtx = hCanvas.getContext('2d')!;

  const nLayout = computeVerticalCalligraphyLayout(nw, nh, title);
  hCtx.fillStyle = '#000000';
  hCtx.fillRect(0, 0, nw, nh);
  hCtx.textAlign = 'center';
  hCtx.textBaseline = 'middle';
  hCtx.font = `700 ${nLayout.fontSize}px ${DISPLAY_FONT_STACK}`;
  hCtx.lineJoin = 'round';

  // 三级模糊叠加构造饱满圆拱形木刻笔画截面（边缘斜坡 → 中脊隆起）
  const passes: Array<{ blur: number; alpha: number }> = [
    { blur: 7, alpha: 0.35 },
    { blur: 3.5, alpha: 0.45 },
    { blur: 1.4, alpha: 0.65 },
    { blur: 0, alpha: 0.55 },
  ];
  for (const pass of passes) {
    hCtx.save();
    hCtx.filter = pass.blur > 0 ? `blur(${pass.blur}px)` : 'none';
    hCtx.fillStyle = `rgba(255, 255, 255, ${pass.alpha})`;
    nLayout.chars.forEach((ch, idx) => {
      hCtx.fillText(ch, nLayout.centerX, nLayout.startY + idx * nLayout.step);
    });
    hCtx.restore();
  }

  const src = hCtx.getImageData(0, 0, nw, nh).data;
  const outImg = nCtx.createImageData(nw, nh);
  const dst = outImg.data;
  const strength = 5.4;

  const sampleH = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= nw ? nw - 1 : x;
    const cy = y < 0 ? 0 : y >= nh ? nh - 1 : y;
    return src[(cy * nw + cx) * 4] / 255;
  };

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      // 切线空间法线：+X 向右，+Y 向上（与 Canvas Y 向下相反）
      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p = (y * nw + x) * 4;
      dst[p] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[p + 3] = 255;
    }
  }

  nCtx.putImageData(outImg, 0, 0);
}
