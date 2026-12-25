import * as THREE from 'three';
import type { HallId, RebellionTier } from '../../core/types/game';
import { PALACE_3D_PALETTE } from '../shared3d/palace3dTheme';

export interface PbrMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export type DockEmblemId = HallId | 'map';

const DISPLAY_FONT_STACK = '"Alimama DongFangDaKai", "Noto Serif SC", "Songti SC", serif';
const MONO_FONT_STACK = '"JetBrains Mono", "SFMono-Regular", ui-monospace, monospace';

/** 确定性伪随机，仅用于材质肌理噪点，绝不触碰游戏主 RNG */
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

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * 紫檀大漆木纹 PBR 贴图（含暗金回纹暗饰，呼应底栏宣纸朱批与玄漆描金基调）
 */
export function createLacquerMaps(anisotropy: number): PbrMapSet {
  const w = 512;
  const h = 256;
  const rng = mulberry32(0x1f1c18);

  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALACE_3D_PALETTE.rosewoodTop);
  grad.addColorStop(0.5, PALACE_3D_PALETTE.rosewoodMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.rosewoodDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#565656'; // 与屋檐同源的中高光泽紫檀大漆
  ctxR.fillRect(0, 0, w, h);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  // 细密紫檀横向木理
  for (let i = 0; i < 190; i++) {
    const y = rng() * h;
    const thick = 0.7 + rng() * 1.9;
    const alpha = 0.04 + rng() * 0.09;
    const warm = rng() > 0.45 ? `rgba(116,78,52,${alpha})` : `rgba(16,10,7,${alpha * 1.3})`;
    ctxM.strokeStyle = warm;
    ctxM.lineWidth = thick;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    for (let x = 0; x <= w; x += 64) {
      const wave = Math.sin((x / w) * Math.PI * 2 + i * 0.37) * (1.5 + rng() * 2.5);
      ctxM.lineTo(x, y + wave);
    }
    ctxM.stroke();

    ctxR.strokeStyle = `rgba(110,110,110,${alpha * 1.4})`;
    ctxR.lineWidth = thick;
    ctxR.beginPath();
    ctxR.moveTo(0, y);
    ctxR.lineTo(w, y);
    ctxR.stroke();

    ctxB.strokeStyle = `rgba(155,155,155,${alpha * 1.1})`;
    ctxB.lineWidth = thick * 0.8;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(w, y);
    ctxB.stroke();
  }

  // 暗金宋式团花云气暗纹（极低对比，增加近景质感）
  ctxM.strokeStyle = 'rgba(208,172,102,0.08)';
  ctxM.lineWidth = 1.1;
  for (let gx = 48; gx < w; gx += 128) {
    for (let gy = 48; gy < h; gy += 128) {
      ctxM.beginPath();
      ctxM.arc(gx, gy, 18, 0, Math.PI * 2);
      ctxM.stroke();
      ctxM.beginPath();
      ctxM.arc(gx, gy, 11, 0, Math.PI * 2);
      ctxM.stroke();
    }
  }

  // 底部极淡回纹金线
  ctxM.strokeStyle = 'rgba(214,178,108,0.16)';
  ctxM.lineWidth = 1.5;
  for (let x = 0; x < w; x += 32) {
    ctxM.strokeRect(x + 6, h - 18, 20, 10);
    ctxM.strokeRect(x + 11, h - 15, 10, 5);
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy, 3, 1);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy, 3, 1);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy, 3, 1);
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
 * 拉丝鎏金青铜 PBR 贴图
 */
export function createBronzeMaps(anisotropy: number): PbrMapSet {
  const w = 256;
  const h = 128;
  const rng = mulberry32(0xc8a25a);

  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALACE_3D_PALETTE.bronzeBright);
  grad.addColorStop(0.48, PALACE_3D_PALETTE.bronzeMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.bronzeDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#4A4A4A';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 240; i++) {
    const y = rng() * h;
    const alpha = 0.05 + rng() * 0.1;
    ctxM.strokeStyle = rng() > 0.5 ? `rgba(255,244,206,${alpha})` : `rgba(88,58,18,${alpha})`;
    ctxM.lineWidth = 0.8 + rng() * 0.8;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    ctxM.lineTo(w, y + (rng() - 0.5) * 1.2);
    ctxM.stroke();

    ctxR.strokeStyle = rng() > 0.5 ? `rgba(40,40,40,${alpha * 2})` : `rgba(115,115,115,${alpha * 1.6})`;
    ctxR.beginPath();
    ctxR.moveTo(0, y);
    ctxR.lineTo(w, y);
    ctxR.stroke();

    ctxB.strokeStyle = rng() > 0.5 ? `rgba(165,165,165,${alpha * 1.2})` : `rgba(95,95,95,${alpha * 1.2})`;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(w, y);
    ctxB.stroke();
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy, 2, 1);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy, 2, 1);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy, 2, 1);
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
 * 宋制青黄玉（和田黄口青玉）肌理贴图，用于 3D 盘龙玉玺
 */
export function createJadeMaps(anisotropy: number): PbrMapSet {
  const s = 256;
  const rng = mulberry32(0xd8c682);

  const [cMap, ctxM] = createCanvas(s, s);
  const [cRough, ctxR] = createCanvas(s, s);
  const [cBump, ctxB] = createCanvas(s, s);

  const base = ctxM.createLinearGradient(0, 0, s, s);
  base.addColorStop(0, '#E8DFB4');
  base.addColorStop(0.5, '#CBBF87');
  base.addColorStop(1, '#A99C66');
  ctxM.fillStyle = base;
  ctxM.fillRect(0, 0, s, s);

  ctxR.fillStyle = '#383838'; // 温润油脂光泽
  ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, s, s);

  // 天然玉絮与淡青/琥珀沁色云团
  for (let i = 0; i < 65; i++) {
    const cx = rng() * s;
    const cy = rng() * s;
    const rad = 14 + rng() * 38;
    const g = ctxM.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const kind = rng();
    if (kind < 0.42) {
      g.addColorStop(0, 'rgba(255,250,224,0.22)');
      g.addColorStop(1, 'rgba(255,250,224,0)');
    } else if (kind < 0.78) {
      g.addColorStop(0, 'rgba(138,154,116,0.17)');
      g.addColorStop(1, 'rgba(138,154,116,0)');
    } else {
      g.addColorStop(0, 'rgba(168,126,64,0.14)');
      g.addColorStop(1, 'rgba(168,126,64,0)');
    }
    ctxM.fillStyle = g;
    ctxM.beginPath();
    ctxM.arc(cx, cy, rad, 0, Math.PI * 2);
    ctxM.fill();

    const rg = ctxR.createRadialGradient(cx, cy, 0, cx, cy, rad);
    rg.addColorStop(0, 'rgba(84,84,84,0.25)');
    rg.addColorStop(1, 'rgba(84,84,84,0)');
    ctxR.fillStyle = rg;
    ctxR.beginPath();
    ctxR.arc(cx, cy, rad, 0, Math.PI * 2);
    ctxR.fill();
  }

  // 极细玉脉
  ctxM.strokeStyle = 'rgba(255,248,220,0.18)';
  ctxM.lineWidth = 1.2;
  for (let i = 0; i < 8; i++) {
    ctxM.beginPath();
    let x = rng() * s;
    let y = rng() * s;
    ctxM.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (rng() - 0.5) * 60;
      y += (rng() - 0.5) * 60;
      ctxM.lineTo(x, y);
    }
    ctxM.stroke();
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 朱红御漆 PBR 贴图，用于右端「结束本季」御批台座
 */
export function createVermilionMaps(anisotropy: number): PbrMapSet {
  const w = 256;
  const h = 256;
  const rng = mulberry32(0x9e2a2b);

  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, PALACE_3D_PALETTE.cinnabarTop);
  grad.addColorStop(0.52, PALACE_3D_PALETTE.cinnabarMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.cinnabarDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#484848';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 160; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 6 + rng() * 20;
    const g = ctxM.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng() > 0.5 ? 'rgba(218,86,74,0.08)' : 'rgba(56,6,6,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctxM.fillStyle = g;
    ctxM.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 细微漆面金砂星点
  for (let i = 0; i < 80; i++) {
    ctxM.fillStyle = `rgba(244,210,132,${0.06 + rng() * 0.12})`;
    ctxM.fillRect(rng() * w, rng() * h, 1.4, 1.4);
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 朱砂印泥台纹理（带方印微压痕与细腻朱砂颗粒）
 */
export function createInkpadTexture(anisotropy: number): THREE.CanvasTexture {
  const s = 256;
  const rng = mulberry32(0x7d1616);
  const [canvas, ctx] = createCanvas(s, s);

  const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, 10, s * 0.5, s * 0.5, s * 0.62);
  grad.addColorStop(0, '#C52E2B');
  grad.addColorStop(0.68, '#9A1D1C');
  grad.addColorStop(1, '#5F1010');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 1200; i++) {
    const x = rng() * s;
    const y = rng() * s;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,140,120,0.09)' : 'rgba(60,4,4,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 隐约方玺压印框
  ctx.strokeStyle = 'rgba(248,208,128,0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, s - 96, s - 96);
  ctx.strokeStyle = 'rgba(60,6,6,0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, s - 112, s - 112);

  return finalizeTexture(canvas, THREE.SRGBColorSpace, anisotropy);
}

/**
 * 复用全站 ChineseHallIcons.tsx 的精准矢量路径，在 Canvas2D 上绘制 32×32 国风殿阁纹章
 */
function drawEmblemPath(
  ctx: CanvasRenderingContext2D,
  id: DockEmblemId,
  color: string,
  cx: number,
  cy: number,
  size: number,
): void {
  const scale = size / 32;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const stroke = (d: string, width = 1.25, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(d));
    ctx.restore();
  };
  const fill = (d: string, alpha = 0.18) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fill(new Path2D(d));
    ctx.restore();
  };

  switch (id) {
    case 'map': {
      fill('M2.5 6.5 H5.5 V25.5 H2.5 Z M26.5 6.5 H29.5 V25.5 H26.5 Z', 0.2);
      stroke('M2.5 6.5 H5.5 V25.5 H2.5 Z M26.5 6.5 H29.5 V25.5 H26.5 Z', 1.2);
      stroke('M4 4.5 V6.5 M4 25.5 V27.5 M28 4.5 V6.5 M28 25.5 V27.5', 1.4);
      fill('M5.5 7.5 H26.5 V24.5 H5.5 Z', 0.08);
      stroke('M5.5 7.5 H26.5 V24.5 H5.5 Z', 1.2);
      stroke('M5.5 9.8 H26.5 M5.5 22.2 H26.5', 0.8, 0.7);
      fill('M7.5 19.5 L11.5 13.5 L14.8 17.5 L18.5 11.8 L22.5 17.8 L24.5 15.8', 0.18);
      stroke('M7.5 19.5 L11.5 13.5 L14.8 17.5 L18.5 11.8 L22.5 17.8 L24.5 15.8', 1.25);
      stroke('M8 20.6 Q13 18.8 16.5 20.4 T24.5 19.8', 0.95);
      stroke('M8 12.2 C9.2 11.2 10.8 11.5 11.6 12.2', 0.85);
      fill('M21.5 11 H24.5 V14 H21.5 Z', 0.28);
      stroke('M21.5 11 H24.5 V14 H21.5 Z', 0.9);
      break;
    }
    case 'home': {
      stroke('M11 6 H21 M11 6 L10 4.5 M21 6 L22 4.5 M16 4.2 V6', 1.2);
      fill('M6.5 11.5 C10 10.5 12 8.2 13 6 H19 C20 8.2 22 10.5 25.5 11.5 Z', 0.22);
      stroke('M6.5 11.5 C10 10.5 12 8.2 13 6 H19 C20 8.2 22 10.5 25.5 11.5 Z', 1.2);
      stroke('M10.5 11.5 V14.5 M21.5 11.5 V14.5 M14 12.2 H18', 1.05);
      fill('M3.5 17.5 C7.5 16.6 9.5 15.2 10.5 14.5 H21.5 C22.5 15.2 24.5 16.6 28.5 17.5 Z', 0.2);
      stroke('M3.5 17.5 C7.5 16.6 9.5 15.2 10.5 14.5 H21.5 C22.5 15.2 24.5 16.6 28.5 17.5 Z', 1.2);
      stroke('M7.5 17.5 V24.5 M11.5 17.5 V24.5 M20.5 17.5 V24.5 M24.5 17.5 V24.5', 1.2);
      fill('M14 24.5 V20.5 A2 2 0 0 1 18 20.5 V24.5', 0.26);
      stroke('M14 24.5 V20.5 A2 2 0 0 1 18 20.5 V24.5', 1.2);
      stroke('M4.5 24.5 H27.5 M3 27 H29 M13.5 24.5 V27 M18.5 24.5 V27', 1.2);
      break;
    }
    case 'xuanzheng': {
      fill('M16 3.5 L17.4 5.5 H14.6 Z', 0.35);
      stroke('M16 3.5 L17.4 5.5 H14.6 Z', 1.0);
      stroke('M5 10.2 C9.5 9.2 12.5 7.2 16 5.5 C19.5 7.2 22.5 9.2 27 10.2', 1.4);
      stroke('M7.5 10.2 H24.5', 0.95);
      fill('M9.5 24.5 V13.5 L12.5 12.2 V24.5 M12.5 12.2 L16 11.2 L19.5 12.2 V24.5 M19.5 12.2 L22.5 13.5 V24.5', 0.14);
      stroke('M9.5 24.5 V13.5 L12.5 12.2 V24.5 M12.5 12.2 L16 11.2 L19.5 12.2 V24.5 M19.5 12.2 L22.5 13.5 V24.5', 1.15);
      ctx.beginPath();
      ctx.arc(16, 16.2, 2.1, 0, Math.PI * 2);
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 1.0;
      ctx.stroke();
      stroke('M13.8 20.5 C14.8 19.6 17.2 19.6 18.2 20.5', 0.9);
      fill('M5.5 24.5 L6.3 14.5 L7.7 13.5 L8.3 24.5 M26.5 24.5 L25.7 14.5 L24.3 13.5 L23.7 24.5', 0.2);
      stroke('M5.5 24.5 L6.3 14.5 L7.7 13.5 L8.3 24.5 M26.5 24.5 L25.7 14.5 L24.3 13.5 L23.7 24.5', 1.05);
      stroke('M4 24.8 H28 M6 27.2 H26', 1.2);
      break;
    }
    case 'zichen': {
      fill('M4.5 9 L9.5 7 V24.5 L4.5 26.5 Z M9.5 7 L15 9 V26.5 L9.5 24.5 Z M15 9 L20.5 7 V24.5 L15 26.5 Z', 0.14);
      stroke('M4.5 9 L9.5 7 V24.5 L4.5 26.5 Z M9.5 7 L15 9 V26.5 L9.5 24.5 Z M15 9 L20.5 7 V24.5 L15 26.5 Z', 1.15);
      stroke('M7 11 V22 M12.2 10.5 V21.5 M17.8 10.5 V18.5', 0.9, 0.85);
      stroke('M11 10 H13.5 M6 11 H8', 0.8);
      stroke('M27.5 6.5 L21.2 17.5', 1.7);
      fill('M21.2 17.5 L19.6 20.6 L22.2 18.6 Z', 0.5);
      stroke('M21.2 17.5 L19.6 20.6 L22.2 18.6 Z', 0.95);
      stroke('M26.2 8.8 L27.6 9.6', 0.95);
      fill('M22 21.5 H28 V26.5 H22 Z', 0.25);
      stroke('M22 21.5 H28 V26.5 H22 Z', 1.15);
      stroke('M23.6 21.5 C23.6 19.6 26.4 19.6 26.4 21.5', 1.1);
      stroke('M23.5 24 H26.5', 0.85);
      break;
    }
    case 'shumi': {
      stroke('M6.5 27.5 L24 5.5 M25.5 27.5 L8 5.5', 1.3);
      stroke('M24 5.5 L25.8 3.6 L24.6 7.4 M8 5.5 L6.2 3.6 L7.4 7.4', 1.15);
      stroke('M21.5 8.5 C24.8 8.2 26.5 10.2 25.2 12.6 M10.5 8.5 C7.2 8.2 5.5 10.2 6.8 12.6', 1.15);
      fill('M16 9.2 L22 12 V19 C22 22.8 19.2 25.4 16 26.8 C12.8 25.4 10 22.8 10 19 V12 Z', 0.24);
      stroke('M16 9.2 L22 12 V19 C22 22.8 19.2 25.4 16 26.8 C12.8 25.4 10 22.8 10 19 V12 Z', 1.25);
      stroke('M16 11.4 L19.8 13.2 V18.6 C19.8 21.1 18 23 16 24.1 C14 23 12.2 21.1 12.2 18.6 V13.2 Z', 0.9);
      stroke('M14 15.2 H18 M16 14 V21.2 M14.2 18.2 H17.8', 1.1);
      break;
    }
    case 'dasinong': {
      ctx.beginPath();
      ctx.arc(16, 14, 6.8, 0, Math.PI * 2);
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, 14, 5.1, 0, Math.PI * 2);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      fill('M13.8 11.8 H18.2 V16.2 H13.8 Z', 0.22);
      stroke('M13.8 11.8 H18.2 V16.2 H13.8 Z', 1.1);
      stroke('M16 9.6 V10.6 M16 17.4 V18.4 M11.6 14 H12.6 M19.4 14 H20.4', 1.05);
      stroke('M14.5 26.5 C8.5 24.5 5 19.5 5.2 12.5 C5.3 9.5 6.8 7 8.5 5.5', 1.15);
      stroke('M6.4 18 L4 16.5 M5.5 14.2 L3.4 12.6 M6.2 10.6 L4.6 8.8 M7.4 16 L9.4 15 M7 12.2 L9 11.4', 1.0);
      stroke('M17.5 26.5 C23.5 24.5 27 19.5 26.8 12.5 C26.7 9.5 25.2 7 23.5 5.5', 1.15);
      stroke('M25.6 18 L28 16.5 M26.5 14.2 L28.6 12.6 M25.8 10.6 L27.4 8.8 M24.6 16 L22.6 15 M25 12.2 L23 11.4', 1.0);
      stroke('M13 27.5 L16 24.8 L19 27.5', 1.15);
      ctx.beginPath();
      ctx.arc(16, 24.8, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'chengwen': {
      const mirrorPath =
        'M16 4.2 C18 4.2 19.2 5.4 20.2 6.8 C21.8 6.4 23.4 7.4 23.6 9.2 C25.2 10 26.2 11.4 25.8 13.2 C26.8 14.8 26.2 16.8 24.8 17.8 C25 19.6 23.8 21.2 22 21.4 C21.2 22.8 19.6 23.6 17.8 23.2 C16.8 24.2 15.2 24.2 14.2 23.2 C12.4 23.6 10.8 22.8 10 21.4 C8.2 21.2 7 19.6 7.2 17.8 C5.8 16.8 5.2 14.8 6.2 13.2 C5.8 11.4 6.8 10 8.4 9.2 C8.6 7.4 10.2 6.4 11.8 6.8 C12.8 5.4 14 4.2 16 4.2 Z';
      fill(mirrorPath, 0.16);
      stroke(mirrorPath, 1.2);
      ctx.beginPath();
      ctx.arc(16, 14, 6.2, 0, Math.PI * 2);
      ctx.lineWidth = 0.95;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, 14, 2.3, 0, Math.PI * 2);
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fill();
      ctx.restore();
      ctx.stroke();
      stroke('M16 8.8 V10.6 M16 17.4 V19.2 M10.8 14 H12.6 M19.4 14 H21.2', 0.95);
      stroke('M11.5 23.6 L9.5 27.5 H22.5 L20.5 23.6 M7.5 27.5 H24.5 M16 23.5 V27.5', 1.25);
      break;
    }
    case 'huangchengsi': {
      ctx.beginPath();
      ctx.arc(16, 4.2, 1.4, 0, Math.PI * 2);
      ctx.lineWidth = 1.15;
      ctx.stroke();
      const plate =
        'M11.5 8 C11.5 6.4 13.5 5.6 16 5.6 C18.5 5.6 20.5 6.4 20.5 8 L22.5 9.6 V21.8 C22.5 23.4 20.8 24.4 16 25 C11.2 24.4 9.5 23.4 9.5 21.8 V9.6 Z';
      fill(plate, 0.18);
      stroke(plate, 1.25);
      stroke('M11.6 10.6 H20.4 V21.2 C20.4 22.1 18.8 22.7 16 23.1 C13.2 22.7 11.6 22.1 11.6 21.2 Z', 0.9);
      fill('M13 16 C14.3 14.3 17.7 14.3 19 16 C17.7 17.7 14.3 17.7 13 16 Z', 0.25);
      stroke('M13 16 C14.3 14.3 17.7 14.3 19 16 C17.7 17.7 14.3 17.7 13 16 Z', 1.0);
      ctx.beginPath();
      ctx.arc(16, 16, 1.15, 0, Math.PI * 2);
      ctx.fill();
      stroke('M16 12.2 V13.6 M16 18.4 V20.4 M16 25 V28.5 M14.2 26.2 L13.4 28.2 M17.8 26.2 L18.6 28.2', 1.0);
      break;
    }
    case 'zongzheng': {
      stroke('M12.5 7.2 C13.2 4.8 14.6 4 16 4 C17.4 4 18.8 4.8 19.5 7.2', 1.25);
      ctx.beginPath();
      ctx.arc(16, 6.2, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(16, 15, 7.8, 0, Math.PI * 2);
      ctx.save();
      ctx.globalAlpha = 0.17;
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, 15, 3.2, 0, Math.PI * 2);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      stroke('M16 8.4 V10.6 M16 19.4 V21.6 M9.4 15 H11.6 M20.4 15 H22.6', 1.0);
      stroke('M11.6 10.6 L13 12 M20.4 10.6 L19 12 M11.6 19.4 L13 18 M20.4 19.4 L19 18', 0.9);
      stroke('M8.2 12.5 C5.6 12.5 5 15 6.8 16.5 C5.4 17.5 6.4 19.5 8.6 18.8', 1.05);
      stroke('M23.8 12.5 C26.4 12.5 27 15 25.2 16.5 C26.6 17.5 25.6 19.5 23.4 18.8', 1.05);
      stroke('M13.5 22.5 L10.8 27.6 M18.5 22.5 L21.2 27.6 M16 22.8 V28.2 M14.5 25.2 H17.5', 1.15);
      break;
    }
    case 'wenhua': {
      fill('M6.5 5.5 H23 V26.5 H6.5 Z', 0.16);
      stroke('M6.5 5.5 H23 V26.5 H6.5 Z', 1.2);
      stroke('M10.2 5.5 V26.5 M6.5 9.5 H10.2 M6.5 13.8 H10.2 M6.5 18.2 H10.2 M6.5 22.5 H10.2', 1.0);
      fill('M17.2 8.2 H20.8 V17.4 H17.2 Z', 0.22);
      stroke('M17.2 8.2 H20.8 V17.4 H17.2 Z', 0.9);
      stroke('M19 10.2 V15.4 M23 8.2 H25.2 V24.5 H23', 0.95);
      fill('M14 23.2 C13.2 20.8 14.8 19.2 16 17.8 C17.2 19.2 18.8 20.8 18 23.2 Z', 0.28);
      stroke('M14 23.2 C13.2 20.8 14.8 19.2 16 17.8 C17.2 19.2 18.8 20.8 18 23.2 Z', 0.95);
      stroke('M16 17.8 C14.2 19.6 12.2 20.4 11.8 22.4 M16 17.8 C17.8 19.6 19.8 20.4 20.2 22.4', 0.9);
      break;
    }
    case 'yuqin': {
      const frame =
        'M16 4.5 C20.5 4.5 23 6.2 23 9 C25.8 9 27.5 11.5 27.5 16 C27.5 20.5 25.8 23 23 23 C23 25.8 20.5 27.5 16 27.5 C11.5 27.5 9 25.8 9 23 C6.2 23 4.5 20.5 4.5 16 C4.5 11.5 6.2 9 9 9 C9 6.2 11.5 4.5 16 4.5 Z';
      fill(frame, 0.12);
      stroke(frame, 1.2);
      fill('M16 9.5 C18 12.5 18.6 15.8 16 19.5 C13.4 15.8 14 12.5 16 9.5 Z', 0.3);
      stroke('M16 9.5 C18 12.5 18.6 15.8 16 19.5 C13.4 15.8 14 12.5 16 9.5 Z', 1.15);
      fill('M15.6 19.2 C12.4 18.6 10.2 16 10.4 12.5 C12.8 13.4 14.5 15.6 15.6 19.2 Z', 0.2);
      stroke('M15.6 19.2 C12.4 18.6 10.2 16 10.4 12.5 C12.8 13.4 14.5 15.6 15.6 19.2 Z', 1.1);
      fill('M16.4 19.2 C19.6 18.6 21.8 16 21.6 12.5 C19.2 13.4 17.5 15.6 16.4 19.2 Z', 0.2);
      stroke('M16.4 19.2 C19.6 18.6 21.8 16 21.6 12.5 C19.2 13.4 17.5 15.6 16.4 19.2 Z', 1.1);
      stroke('M13.2 20.2 C10.4 20.4 8.6 19.2 8.2 17.2 M18.8 20.2 C21.6 20.4 23.4 19.2 23.8 17.2 M12.5 22.5 C14.5 21.2 17.5 21.2 19.5 22.5 M16 20.2 V23.8', 1.0);
      break;
    }
    case 'zongmiao': {
      stroke('M16 9.8 C15 8 17 6.5 16 4.2 M12.2 10.4 C11.4 8.8 13 7.8 12.2 6.2 M19.8 10.4 C20.6 8.8 19 7.8 19.8 6.2', 1.05);
      stroke('M8.5 13 V9.6 C8.5 8.5 10.8 8.5 10.8 9.6 V13 M21.2 13 V9.6 C21.2 8.5 23.5 8.5 23.5 9.6 V13 M6.8 13 H25.2', 1.25);
      fill('M8 13 H24 V17.2 C24 20.8 20.6 23 16 23 C11.4 23 8 20.8 8 17.2 Z', 0.22);
      stroke('M8 13 H24 V17.2 C24 20.8 20.6 23 16 23 C11.4 23 8 20.8 8 17.2 Z', 1.25);
      stroke('M8.4 16 H23.6 M8.8 19 H23.2 M12 16 V19 M16 16 V19 M20 16 V19', 0.9);
      stroke('M10.4 22 L9 27.6 H11.2 M21.6 22 L23 27.6 H20.8 M16 23 V27.4', 1.3);
      break;
    }
  }
  ctx.restore();
}

export type KeycapVisualState = 'normal' | 'hover' | 'active';

/**
 * 绘制单个殿阁 / 舆图键帽顶面纹理（支持常驻 / 悬停 / 选中三态）
 */
export function paintKeycapFaceCanvas(
  canvas: HTMLCanvasElement,
  emblemId: DockEmblemId,
  label: string,
  visualState: KeycapVisualState,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // 底层漆色渐变
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (visualState === 'active') {
    bg.addColorStop(0, '#AD2E2F');
    bg.addColorStop(0.55, '#8A1F20');
    bg.addColorStop(1, '#5F1314');
  } else if (visualState === 'hover') {
    bg.addColorStop(0, '#4E392B');
    bg.addColorStop(1, '#31231A');
  } else {
    bg.addColorStop(0, '#3C2D23');
    bg.addColorStop(1, '#261B14');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 顶边描金嵌线（选中态加厚亮金）
  const topBarH = visualState === 'active' ? 14 : visualState === 'hover' ? 10 : 5;
  ctx.fillStyle =
    visualState === 'active'
      ? '#F4D58D'
      : visualState === 'hover'
      ? 'rgba(232,196,120,0.85)'
      : 'rgba(208,172,102,0.34)';
  ctx.fillRect(0, 0, w, topBarH);

  // 四周极细内金线框
  ctx.strokeStyle =
    visualState === 'active'
      ? 'rgba(247,223,170,0.52)'
      : visualState === 'hover'
      ? 'rgba(220,184,112,0.42)'
      : 'rgba(200,162,90,0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // 国风纹章
  const emblemColor =
    visualState === 'active'
      ? '#F8E3AE'
      : visualState === 'hover'
      ? '#F2D492'
      : emblemId === 'map'
      ? '#D7B36A'
      : '#D4C5AA';
  drawEmblemPath(ctx, emblemId, emblemColor, w * 0.5, h * 0.39, h * 0.45);

  // 阿里妈妈东方大楷标签
  ctx.font = `400 ${Math.round(h * 0.21)}px ${DISPLAY_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(18, 8, 6, 0.72)';
  ctx.fillText(label, w * 0.5, h * 0.76 + 2.5);
  ctx.fillStyle =
    visualState === 'active'
      ? '#FFFFFF'
      : visualState === 'hover'
      ? '#FFF7E8'
      : '#EAE0CE';
  ctx.fillText(label, w * 0.5, h * 0.76);
}

export interface PolityFaceData {
  silverText: string;
  grainText: string;
  moraleLabel: string;
  moraleTier: RebellionTier;
  deficit: boolean;
  expanded: boolean;
  hovered: boolean;
}

/**
 * 绘制右侧「政况」竖向宣纸白卷纹理（两行排布：上行现银/仓粮，下行民情档位与收展印记）
 */
export function paintPolityFaceCanvas(canvas: HTMLCanvasElement, data: PolityFaceData): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // 温润宣纸白底渐变（与其余深漆平台截然区分）
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (data.expanded) {
    bg.addColorStop(0, '#FFFDF7');
    bg.addColorStop(0.5, '#FBF4E5');
    bg.addColorStop(1, '#F3E7D2');
  } else if (data.hovered) {
    bg.addColorStop(0, '#FFFDF8');
    bg.addColorStop(0.55, '#FAF5E9');
    bg.addColorStop(1, '#F1E8D7');
  } else {
    bg.addColorStop(0, '#FBF8F0');
    bg.addColorStop(0.55, '#F5EFE2');
    bg.addColorStop(1, '#EBE2D0');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 细微宣纸竹帘横纹与纤维肌理（确定性伪随机，避免重绘闪烁）
  const rng = mulberry32(0xf5f1e8);
  ctx.strokeStyle = 'rgba(138, 118, 86, 0.055)';
  ctx.lineWidth = 1;
  for (let y = 18; y < h - 18; y += 7) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let i = 0; i < 160; i++) {
    const x = rng() * w;
    const y = 16 + rng() * (h - 32);
    const len = 4 + rng() * 14;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(162, 140, 104, 0.07)' : 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x, y, len, 1.3);
  }

  // 上下绫边装裱带（衔接 3D 上下卷轴木杆）
  const mountH = Math.round(h * 0.068);
  const mountGradTop = ctx.createLinearGradient(0, 0, 0, mountH);
  mountGradTop.addColorStop(0, data.expanded ? '#B83435' : '#D9CEB6');
  mountGradTop.addColorStop(1, data.expanded ? '#8C1E1F' : '#C5B698');
  ctx.fillStyle = mountGradTop;
  ctx.fillRect(0, 0, w, mountH);

  const mountGradBot = ctx.createLinearGradient(0, h - mountH, 0, h);
  mountGradBot.addColorStop(0, data.expanded ? '#8C1E1F' : '#C5B698');
  mountGradBot.addColorStop(1, data.expanded ? '#B83435' : '#D9CEB6');
  ctx.fillStyle = mountGradBot;
  ctx.fillRect(0, h - mountH, w, mountH);

  // 隔水金赭细线
  const ruleCol = data.expanded
    ? 'rgba(158, 42, 43, 0.72)'
    : data.hovered
    ? 'rgba(158, 42, 43, 0.52)'
    : 'rgba(154, 114, 58, 0.44)';
  ctx.fillStyle = data.expanded ? '#D9AE5E' : '#B9924F';
  ctx.fillRect(0, mountH, w, 2.5);
  ctx.fillRect(0, h - mountH - 2.5, w, 2.5);

  // 左右宣纸卷心内框与四角回纹饰
  const padX = 16;
  const topY = mountH + 10;
  const botY = h - mountH - 10;
  ctx.strokeStyle = ruleCol;
  ctx.lineWidth = data.expanded ? 2.6 : 1.8;
  ctx.strokeRect(padX, topY, w - padX * 2, botY - topY);

  // 四角小直角折饰
  const cLen = 14;
  ctx.strokeStyle = data.expanded ? '#9E2A2B' : '#9A6324';
  ctx.lineWidth = 3;
  ctx.beginPath();
  // 左上
  ctx.moveTo(padX + 6, topY + 6 + cLen);
  ctx.lineTo(padX + 6, topY + 6);
  ctx.lineTo(padX + 6 + cLen, topY + 6);
  // 右上
  ctx.moveTo(w - padX - 6 - cLen, topY + 6);
  ctx.lineTo(w - padX - 6, topY + 6);
  ctx.lineTo(w - padX - 6, topY + 6 + cLen);
  // 左下
  ctx.moveTo(padX + 6, botY - 6 - cLen);
  ctx.lineTo(padX + 6, botY - 6);
  ctx.lineTo(padX + 6 + cLen, botY - 6);
  // 右下
  ctx.moveTo(w - padX - 6 - cLen, botY - 6);
  ctx.lineTo(w - padX - 6, botY - 6);
  ctx.lineTo(w - padX - 6, botY - 6 - cLen);
  ctx.stroke();

  // ========== 第一行：国库现银（左） | 全国仓粮（右） ==========
  const row1Y = topY + (botY - topY) * 0.285;
  const midDivY = topY + (botY - topY) * 0.54;
  const colMidX = w * 0.505;

  // 行间横线
  ctx.strokeStyle = 'rgba(130, 102, 62, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(padX + 16, midDivY);
  ctx.lineTo(w - padX - 16, midDivY);
  ctx.stroke();

  // 第一行中隔竖线
  ctx.beginPath();
  ctx.moveTo(colMidX, topY + 14);
  ctx.lineTo(colMidX, midDivY - 12);
  ctx.stroke();

  // 左：方孔钱纹 + 现银数值
  const coinX = padX + 36;
  ctx.save();
  ctx.strokeStyle = data.deficit ? '#A82425' : '#9A6324';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(coinX, row1Y, 13.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(coinX - 4.8, row1Y - 4.8, 9.6, 9.6);
  ctx.restore();

  ctx.font = `700 34px ${MONO_FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = data.deficit ? '#A62223' : '#1F1C18';
  ctx.fillText(data.silverText, coinX + 24, row1Y + 1);

  // 右：嘉禾稻穗纹 + 仓粮数值
  const grainX = colMidX + 28;
  ctx.save();
  ctx.strokeStyle = '#2B5B4E';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(grainX, row1Y + 14);
  ctx.lineTo(grainX, row1Y - 13);
  ctx.moveTo(grainX, row1Y + 7);
  ctx.lineTo(grainX - 9, row1Y);
  ctx.moveTo(grainX, row1Y + 7);
  ctx.lineTo(grainX + 9, row1Y);
  ctx.moveTo(grainX, row1Y - 3);
  ctx.lineTo(grainX - 8, row1Y - 10);
  ctx.moveTo(grainX, row1Y - 3);
  ctx.lineTo(grainX + 8, row1Y - 10);
  ctx.stroke();
  ctx.restore();

  ctx.font = `700 34px ${MONO_FONT_STACK}`;
  ctx.fillStyle = '#1F1C18';
  ctx.fillText(data.grainText, grainX + 22, row1Y + 1);

  // ========== 第二行：朱印「政」+ 民情档位（左） | 详览/收卷提示（右） ==========
  const row2Y = topY + (botY - topY) * 0.78;

  // 方形朱泥小印「政」
  const sealX = padX + 24;
  const sealSize = 32;
  ctx.fillStyle = '#9E2A2B';
  ctx.fillRect(sealX, row2Y - sealSize * 0.5, sealSize, sealSize);
  ctx.strokeStyle = '#FAF5EA';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(sealX + 3, row2Y - sealSize * 0.5 + 3, sealSize - 6, sealSize - 6);
  ctx.font = `400 20px ${DISPLAY_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFF9F0';
  ctx.fillText('政', sealX + sealSize * 0.5, row2Y + 1);

  // 「民情」小字 + 档位大字
  ctx.textAlign = 'left';
  ctx.font = `400 26px ${DISPLAY_FONT_STACK}`;
  ctx.fillStyle = '#5E5346';
  ctx.fillText('民情', sealX + sealSize + 14, row2Y + 1);

  const moraleCol =
    data.moraleTier === 'critical'
      ? '#A62223'
      : data.moraleTier === 'boiling'
      ? '#9E4B18'
      : data.moraleTier === 'unrest'
      ? '#8C5B1A'
      : '#26594A';
  ctx.font = `400 36px ${DISPLAY_FONT_STACK}`;
  ctx.fillStyle = moraleCol;
  ctx.fillText(data.moraleLabel, sealX + sealSize + 78, row2Y + 1);

  // 右侧「详览 / 收卷」与展开折尖
  const chevronX = w - padX - 28;
  ctx.font = `400 23px ${DISPLAY_FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = data.expanded ? '#9E2A2B' : '#7A6852';
  ctx.fillText(data.expanded ? '收卷' : '详览', chevronX - 18, row2Y + 1);

  ctx.strokeStyle = data.expanded ? '#9E2A2B' : '#9A6324';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (data.expanded) {
    ctx.moveTo(chevronX - 9, row2Y - 4);
    ctx.lineTo(chevronX, row2Y + 6);
    ctx.lineTo(chevronX + 9, row2Y - 4);
  } else {
    ctx.moveTo(chevronX - 9, row2Y + 5);
    ctx.lineTo(chevronX, row2Y - 5);
    ctx.lineTo(chevronX + 9, row2Y + 5);
  }
  ctx.stroke();
}

/**
 * 绘制右侧「结束本季」朱漆匾面纹理（居中纯字、无箭头，更紧凑庄重）
 */
export function paintAdvanceFaceCanvas(
  canvas: HTMLCanvasElement,
  hovered: boolean,
  disabled: boolean,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (disabled) {
    bg.addColorStop(0, '#6B2F2E');
    bg.addColorStop(1, '#471C1B');
  } else if (hovered) {
    bg.addColorStop(0, '#C4322E');
    bg.addColorStop(0.55, '#991E1D');
    bg.addColorStop(1, '#6B1212');
  } else {
    bg.addColorStop(0, PALACE_3D_PALETTE.cinnabarTop);
    bg.addColorStop(0.55, PALACE_3D_PALETTE.cinnabarMid);
    bg.addColorStop(1, PALACE_3D_PALETTE.cinnabarDeep);
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 底部亮金御线
  ctx.fillStyle = hovered ? '#FFE9B4' : '#E6C374';
  ctx.fillRect(0, h - 10, w, 10);

  // 极细双层内金框与四角折饰
  ctx.strokeStyle = hovered ? 'rgba(255,233,180,0.68)' : 'rgba(247,223,170,0.46)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, w - 12, h - 16);

  const corner = 16;
  ctx.strokeStyle = hovered ? '#FFE9B4' : 'rgba(247,223,170,0.72)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(14, 14 + corner);
  ctx.lineTo(14, 14);
  ctx.lineTo(14 + corner, 14);
  ctx.moveTo(w - 14 - corner, 14);
  ctx.lineTo(w - 14, 14);
  ctx.lineTo(w - 14, 14 + corner);
  ctx.stroke();

  // 玉玺立于上方平台，正向匾面居中端庄展示「结束本季」
  ctx.font = `400 ${Math.round(h * 0.54)}px ${DISPLAY_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textX = w * 0.5;
  const textY = h * 0.485;
  ctx.fillStyle = 'rgba(32, 6, 6, 0.76)';
  ctx.fillText('结束本季', textX, textY + 3);
  ctx.fillStyle = disabled ? 'rgba(255,244,236,0.58)' : '#FFFFFF';
  ctx.fillText('结束本季', textX, textY);
}

export type BadgeVariant = 'todo' | 'vacancy';

/**
 * 角标方块顶面纹理（常规/灾情朱印 与 宣政久缺赭金印）
 */
export function paintBadgeCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  variant: BadgeVariant,
  inverted: boolean,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (inverted) {
    ctx.fillStyle = '#FAF5EA';
  } else if (variant === 'vacancy') {
    ctx.fillStyle = '#B87A2B';
  } else {
    ctx.fillStyle = '#BD2F30';
  }
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = inverted ? '#E5BF6E' : 'rgba(246,217,150,0.85)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  ctx.font = `700 ${text.length >= 3 ? 42 : 52}px ${MONO_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = inverted
    ? variant === 'vacancy'
      ? '#9A6324'
      : '#8F1E1F'
    : '#FFF9F0';
  ctx.fillText(text, w * 0.5, h * 0.53);
}

/**
 * 放平平台前端横向铭牌纹理（阿里妈妈东方大楷平铺于案面，配微凹描金线）
 */
export function paintFlatLabelCanvas(
  canvas: HTMLCanvasElement,
  label: string,
  visualState: KeycapVisualState,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (visualState === 'active') {
    bg.addColorStop(0, PALACE_3D_PALETTE.cinnabarTop);
    bg.addColorStop(1, PALACE_3D_PALETTE.cinnabarDeep);
  } else if (visualState === 'hover') {
    bg.addColorStop(0, '#5A3D2C');
    bg.addColorStop(1, '#362319');
  } else {
    bg.addColorStop(0, PALACE_3D_PALETTE.rosewoodTop);
    bg.addColorStop(1, PALACE_3D_PALETTE.rosewoodDeep);
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 前端亮金沿边（选中态加粗）
  ctx.fillStyle =
    visualState === 'active'
      ? '#F7DC94'
      : visualState === 'hover'
      ? '#E4C076'
      : 'rgba(208,172,102,0.42)';
  ctx.fillRect(0, h - (visualState === 'active' ? 12 : 7), w, visualState === 'active' ? 12 : 7);

  ctx.strokeStyle =
    visualState === 'active'
      ? 'rgba(247,223,170,0.58)'
      : 'rgba(208,172,102,0.24)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.font = `400 ${Math.round(h * 0.56)}px ${DISPLAY_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(14, 6, 4, 0.72)';
  ctx.fillText(label, w * 0.5, h * 0.5 + 3);
  ctx.fillStyle =
    visualState === 'active'
      ? '#FFFFFF'
      : visualState === 'hover'
      ? '#FFF7E6'
      : '#EDE2CF';
  ctx.fillText(label, w * 0.5, h * 0.5);
}

/**
 * 高精细青黄和田老玉（暖金橄榄青、天然玉絮云团、琥珀玉沁脉与细密叠瓦雕鳞）PBR 贴图
 */
export function createSealJadeMaps(anisotropy: number): PbrMapSet {
  const s = 512;
  const rng = mulberry32(0x9f8b4e);

  const [cMap, ctxM] = createCanvas(s, s);
  const [cRough, ctxR] = createCanvas(s, s);
  const [cBump, ctxB] = createCanvas(s, s);

  const base = ctxM.createLinearGradient(0, 0, s, s);
  base.addColorStop(0, '#E3D38D');
  base.addColorStop(0.45, '#BCA660');
  base.addColorStop(1, '#84703A');
  ctxM.fillStyle = base;
  ctxM.fillRect(0, 0, s, s);

  ctxR.fillStyle = '#363636'; // 温润油脂抛光玉面
  ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, s, s);

  // 多层半透明玉絮与琥珀/青灰沁色云团
  for (let i = 0; i < 140; i++) {
    const cx = rng() * s;
    const cy = rng() * s;
    const r = 18 + rng() * 64;
    const g = ctxM.createRadialGradient(cx, cy, 0, cx, cy, r);
    const kind = rng();
    if (kind < 0.42) {
      g.addColorStop(0, 'rgba(252,240,186,0.28)');
      g.addColorStop(1, 'rgba(252,240,186,0)');
    } else if (kind < 0.74) {
      g.addColorStop(0, 'rgba(104,96,48,0.24)');
      g.addColorStop(1, 'rgba(104,96,48,0)');
    } else {
      g.addColorStop(0, 'rgba(168,118,46,0.22)');
      g.addColorStop(1, 'rgba(168,118,46,0)');
    }
    ctxM.fillStyle = g;
    ctxM.beginPath();
    ctxM.arc(cx, cy, r, 0, Math.PI * 2);
    ctxM.fill();

    // 沁色区略偏哑光，玉脂区更润泽
    const rg = ctxR.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, kind < 0.42 ? 'rgba(38,38,38,0.34)' : 'rgba(110,110,110,0.32)');
    rg.addColorStop(1, 'rgba(60,60,60,0)');
    ctxR.fillStyle = rg;
    ctxR.beginPath();
    ctxR.arc(cx, cy, r, 0, Math.PI * 2);
    ctxR.fill();
  }

  // 天然玉脉纹（温润裂沁线）
  for (let i = 0; i < 16; i++) {
    let x = rng() * s;
    let y = rng() * s;
    const isDarkVein = rng() > 0.45;
    ctxM.strokeStyle = isDarkVein ? 'rgba(92,68,26,0.28)' : 'rgba(255,248,214,0.26)';
    ctxM.lineWidth = 1.0 + rng() * 1.4;
    ctxB.strokeStyle = isDarkVein ? 'rgba(92,92,92,0.36)' : 'rgba(162,162,162,0.24)';
    ctxB.lineWidth = 1.2;
    ctxM.beginPath();
    ctxB.beginPath();
    ctxM.moveTo(x, y);
    ctxB.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (rng() - 0.5) * 90;
      y += (rng() - 0.5) * 90;
      ctxM.lineTo(x, y);
      ctxB.lineTo(x, y);
    }
    ctxM.stroke();
    ctxB.stroke();
  }

  // 细微老玉星点斑沁
  for (let i = 0; i < 820; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const sz = 0.8 + rng() * 2.1;
    ctxM.fillStyle = rng() > 0.35 ? 'rgba(68,50,18,0.26)' : 'rgba(255,246,204,0.22)';
    ctxM.beginPath();
    ctxM.arc(x, y, sz, 0, Math.PI * 2);
    ctxM.fill();
    ctxB.fillStyle = 'rgba(96,96,96,0.32)';
    ctxB.fillRect(x, y, sz, sz);
  }

  // 精细叠瓦龙鳞雕工凹凸与沟壑哑光
  for (let row = 0; row < 20; row++) {
    const y = row * 26;
    const off = (row % 2) * 18;
    for (let x = -18 + off; x < s + 18; x += 36) {
      // 凹缝暗影
      ctxM.strokeStyle = 'rgba(72,56,22,0.16)';
      ctxM.lineWidth = 2.2;
      ctxM.beginPath();
      ctxM.arc(x, y, 16, 0.14 * Math.PI, 0.86 * Math.PI);
      ctxM.stroke();

      // 凹凸高光脊
      ctxB.strokeStyle = 'rgba(196,196,196,0.38)';
      ctxB.lineWidth = 2.6;
      ctxB.beginPath();
      ctxB.arc(x, y - 1.5, 16, 0.18 * Math.PI, 0.82 * Math.PI);
      ctxB.stroke();

      // 刻缝偏糙
      ctxR.strokeStyle = 'rgba(148,148,148,0.34)';
      ctxR.lineWidth = 2.2;
      ctxR.beginPath();
      ctxR.arc(x, y + 1, 16, 0.14 * Math.PI, 0.86 * Math.PI);
      ctxR.stroke();
    }
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 玉玺印台四周阴刻篆隶铭文与回纹边饰贴图（同步生成颜色、粗糙度与凹凸）
 */
export function createSealInscriptionMaps(anisotropy: number): PbrMapSet {
  const w = 512;
  const h = 256;
  const rng = mulberry32(0x4b3f1e);

  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const bg = ctxM.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#D2BD74');
  bg.addColorStop(0.5, '#AF9854');
  bg.addColorStop(1, '#7D6A35');
  ctxM.fillStyle = bg;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#3C3C3C';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#C4C4C4';
  ctxB.fillRect(0, 0, w, h);

  // 老玉微斑与云沁
  for (let i = 0; i < 420; i++) {
    ctxM.fillStyle = rng() > 0.4 ? 'rgba(68,52,22,0.24)' : 'rgba(248,236,184,0.18)';
    ctxM.fillRect(rng() * w, rng() * h, 1.6 + rng() * 2.2, 1.6 + rng() * 2.2);
  }

  // 上下阴刻回纹边带
  ctxM.strokeStyle = 'rgba(58, 42, 14, 0.62)';
  ctxM.lineWidth = 2.2;
  ctxB.strokeStyle = '#3A3A3A';
  ctxB.lineWidth = 2.6;
  ctxR.strokeStyle = '#9C9C9C';
  ctxR.lineWidth = 2.6;
  for (let x = 8; x < w - 8; x += 24) {
    // 顶部回纹
    ctxM.strokeRect(x, 8, 16, 10);
    ctxB.strokeRect(x, 8, 16, 10);
    ctxR.strokeRect(x, 8, 16, 10);
    // 底部回纹
    ctxM.strokeRect(x, h - 22, 16, 10);
    ctxB.strokeRect(x, h - 22, 16, 10);
    ctxR.strokeRect(x, h - 22, 16, 10);
  }

  // 竖排阴刻铭文（受命于天既寿永昌 等古玺篆韵字样）
  const cols = [
    '受命于天',
    '既寿永昌',
    '御衡镇国',
    '百代承平',
    '德配乾坤',
    '威行四海',
    '钦命之宝',
    '永膺景福',
  ];

  ctxM.font = `400 32px ${DISPLAY_FONT_STACK}`;
  ctxM.textAlign = 'center';
  ctxM.textBaseline = 'middle';
  ctxB.font = `400 32px ${DISPLAY_FONT_STACK}`;
  ctxB.textAlign = 'center';
  ctxB.textBaseline = 'middle';
  ctxR.font = `400 32px ${DISPLAY_FONT_STACK}`;
  ctxR.textAlign = 'center';
  ctxR.textBaseline = 'middle';

  const colCount = cols.length;
  for (let c = 0; c < colCount; c++) {
    const cx = w * ((c + 0.5) / colCount);
    const text = cols[colCount - 1 - c];
    for (let r = 0; r < text.length; r++) {
      const cy = 48 + r * 47;
      ctxM.fillStyle = 'rgba(52, 38, 12, 0.78)';
      ctxM.fillText(text[r], cx + 1.5, cy + 1.5);
      ctxM.fillStyle = 'rgba(244, 226, 164, 0.54)';
      ctxM.fillText(text[r], cx - 0.9, cy - 0.9);
      ctxB.fillStyle = '#2A2A2A';
      ctxB.fillText(text[r], cx, cy);
      ctxR.fillStyle = '#A8A8A8';
      ctxR.fillText(text[r], cx, cy);
    }
  }

  // 底部沾染极淡朱砂印泥痕迹（真实用印质感）
  const cinnabarKiss = ctxM.createLinearGradient(0, h - 22, 0, h);
  cinnabarKiss.addColorStop(0, 'rgba(158, 30, 28, 0)');
  cinnabarKiss.addColorStop(0.65, 'rgba(158, 30, 28, 0.24)');
  cinnabarKiss.addColorStop(1, 'rgba(138, 22, 20, 0.54)');
  ctxM.fillStyle = cinnabarKiss;
  ctxM.fillRect(0, h - 22, w, 22);

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 锤揲鎏金亮铜 PBR 贴图（用于 3D 殿阁图标鎏金饰件、护手与卷轴金帽）
 */
export function createGildedBronzeMaps(anisotropy: number): PbrMapSet {
  const s = 256;
  const rng = mulberry32(0xf0d28b);

  const [cMap, ctxM] = createCanvas(s, s);
  const [cRough, ctxR] = createCanvas(s, s);
  const [cBump, ctxB] = createCanvas(s, s);

  const grad = ctxM.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, PALACE_3D_PALETTE.goldBright);
  grad.addColorStop(0.5, PALACE_3D_PALETTE.goldMid);
  grad.addColorStop(1, PALACE_3D_PALETTE.goldDeep);
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, s, s);

  ctxR.fillStyle = '#3E3E3E';
  ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, s, s);

  // 细微手工锤揲圆痕与金属拉丝
  for (let i = 0; i < 110; i++) {
    const cx = rng() * s;
    const cy = rng() * s;
    const r = 6 + rng() * 14;
    const g = ctxB.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(104,104,104,0.34)');
    g.addColorStop(0.8, 'rgba(156,156,156,0.22)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctxB.fillStyle = g;
    ctxB.beginPath();
    ctxB.arc(cx, cy, r, 0, Math.PI * 2);
    ctxB.fill();

    const cg = ctxM.createRadialGradient(cx, cy, 0, cx, cy, r);
    cg.addColorStop(0, rng() > 0.5 ? 'rgba(255,248,218,0.16)' : 'rgba(110,72,22,0.14)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctxM.fillStyle = cg;
    ctxM.beginPath();
    ctxM.arc(cx, cy, r, 0, Math.PI * 2);
    ctxM.fill();
  }

  for (let i = 0; i < 190; i++) {
    const y = rng() * s;
    const a = 0.06 + rng() * 0.1;
    ctxM.strokeStyle = rng() > 0.5 ? `rgba(255,250,224,${a})` : `rgba(98,66,20,${a})`;
    ctxM.lineWidth = 0.8;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    ctxM.lineTo(s, y + (rng() - 0.5) * 3);
    ctxM.stroke();

    ctxR.strokeStyle = rng() > 0.5 ? `rgba(32,32,32,${a * 2})` : `rgba(110,110,110,${a * 1.8})`;
    ctxR.beginPath();
    ctxR.moveTo(0, y);
    ctxR.lineTo(s, y);
    ctxR.stroke();
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 温润古象牙 / 宣纸书页纹理 PBR 贴图（细微平行牙纹与微孔质感）
 */
export function createIvoryMaps(anisotropy: number): PbrMapSet {
  const s = 256;
  const rng = mulberry32(0xe9dec8);

  const [cMap, ctxM] = createCanvas(s, s);
  const [cRough, ctxR] = createCanvas(s, s);
  const [cBump, ctxB] = createCanvas(s, s);

  const grad = ctxM.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, '#F5ECDA');
  grad.addColorStop(0.55, '#E7DAC0');
  grad.addColorStop(1, '#D3C1A0');
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, s, s);

  ctxR.fillStyle = '#767676';
  ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, s, s);

  for (let i = 0; i < 180; i++) {
    const y = rng() * s;
    const a = 0.05 + rng() * 0.09;
    ctxM.strokeStyle = rng() > 0.5 ? `rgba(148,120,76,${a})` : `rgba(255,252,242,${a * 1.4})`;
    ctxM.lineWidth = 0.9 + rng() * 1.3;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    ctxM.bezierCurveTo(s * 0.33, y + (rng() - 0.5) * 6, s * 0.66, y + (rng() - 0.5) * 6, s, y);
    ctxM.stroke();

    ctxB.strokeStyle = `rgba(148,148,148,${a * 1.4})`;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(s, y);
    ctxB.stroke();
  }

  for (let i = 0; i < 240; i++) {
    ctxR.fillStyle = rng() > 0.5 ? 'rgba(98,98,98,0.25)' : 'rgba(148,148,148,0.22)';
    ctxR.fillRect(rng() * s, rng() * s, 2.5, 2.5);
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 百炼花纹钢（中式兵刃精钢）PBR 贴图（冷冽银青、流水锻纹与研磨光泽）
 */
export function createForgedSteelMaps(anisotropy: number): PbrMapSet {
  const s = 256;
  const rng = mulberry32(0x7c8794);

  const [cMap, ctxM] = createCanvas(s, s);
  const [cRough, ctxR] = createCanvas(s, s);
  const [cBump, ctxB] = createCanvas(s, s);

  const grad = ctxM.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, '#C5CED8');
  grad.addColorStop(0.45, '#96A1AE');
  grad.addColorStop(1, '#66707D');
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, s, s);

  ctxR.fillStyle = '#363636';
  ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, s, s);

  // 百炼折叠流水锻纹
  for (let i = 0; i < 120; i++) {
    const y = (i / 120) * s;
    const isBright = i % 2 === 0;
    ctxM.strokeStyle = isBright ? 'rgba(232,240,248,0.18)' : 'rgba(42,50,62,0.22)';
    ctxM.lineWidth = 1.2 + rng() * 1.4;
    ctxR.strokeStyle = isBright ? 'rgba(30,30,30,0.28)' : 'rgba(98,98,98,0.26)';
    ctxR.lineWidth = 1.4;
    ctxB.strokeStyle = isBright ? 'rgba(158,158,158,0.25)' : 'rgba(100,100,100,0.25)';
    ctxB.lineWidth = 1.2;

    ctxM.beginPath();
    ctxR.beginPath();
    ctxB.beginPath();
    for (let x = 0; x <= s; x += 16) {
      const wy = y + Math.sin((x / s) * Math.PI * 4 + i * 0.45) * 4.5;
      if (x === 0) {
        ctxM.moveTo(x, wy);
        ctxR.moveTo(x, wy);
        ctxB.moveTo(x, wy);
      } else {
        ctxM.lineTo(x, wy);
        ctxR.lineTo(x, wy);
        ctxB.lineTo(x, wy);
      }
    }
    ctxM.stroke();
    ctxR.stroke();
    ctxB.stroke();
  }

  // 细微磨砺刃纹
  for (let i = 0; i < 160; i++) {
    const x = rng() * s;
    const y = rng() * s;
    ctxM.strokeStyle = 'rgba(255,255,255,0.14)';
    ctxM.lineWidth = 0.7;
    ctxM.beginPath();
    ctxM.moveTo(x, y);
    ctxM.lineTo(x + 18 + rng() * 24, y + (rng() - 0.5) * 4);
    ctxM.stroke();
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 宣纸白卷肌理 PBR 贴图（用于政况立卷背板与舆图立轴纸身）
 */
export function createPaperScrollMaps(anisotropy: number): PbrMapSet {
  const s = 256;
  const rng = mulberry32(0xfaf6ec);

  const [cMap, ctxM] = createCanvas(s, s);
  const [cRough, ctxR] = createCanvas(s, s);
  const [cBump, ctxB] = createCanvas(s, s);

  const grad = ctxM.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, '#FDFBF5');
  grad.addColorStop(0.5, '#F6F0E3');
  grad.addColorStop(1, '#EAE1CE');
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, s, s);

  ctxR.fillStyle = '#B8B8B8'; // 宣纸温润哑光
  ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, s, s);

  // 竹帘横纹
  for (let y = 0; y < s; y += 5) {
    ctxM.strokeStyle = 'rgba(154,132,96,0.06)';
    ctxM.lineWidth = 1;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    ctxM.lineTo(s, y);
    ctxM.stroke();

    ctxB.strokeStyle = 'rgba(148,148,148,0.22)';
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(s, y);
    ctxB.stroke();
  }

  // 棉麻细纤维
  for (let i = 0; i < 320; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const len = 3 + rng() * 10;
    const ang = rng() * Math.PI;
    ctxM.strokeStyle = rng() > 0.5 ? 'rgba(168,146,108,0.09)' : 'rgba(255,255,255,0.3)';
    ctxM.lineWidth = 0.9;
    ctxM.beginPath();
    ctxM.moveTo(x, y);
    ctxM.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctxM.stroke();

    ctxB.strokeStyle = rng() > 0.5 ? 'rgba(166,166,166,0.24)' : 'rgba(98,98,98,0.24)';
    ctxB.beginPath();
    ctxB.moveTo(x, y);
    ctxB.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctxB.stroke();
  }

  const map = finalizeTexture(cMap, THREE.SRGBColorSpace, anisotropy);
  const roughnessMap = finalizeTexture(cRough, THREE.NoColorSpace, anisotropy);
  const bumpMap = finalizeTexture(cBump, THREE.NoColorSpace, anisotropy);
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
 * 舆图图标竖卷青绿山水疆域画心纹理（供 3D 竖立卷轴画芯使用）
 */
export function createMiniMapScrollFaceTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 192;
  const h = 288;
  const rng = mulberry32(0x2b5b4e);
  const [canvas, ctx] = createCanvas(w, h);

  // 宣纸画心底色
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#FAF5E7');
  bg.addColorStop(0.55, '#F1E7D2');
  bg.addColorStop(1, '#E4D5B8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 上下青灰绫边装裱
  ctx.fillStyle = '#C9BA98';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillRect(0, h - 24, w, 24);
  ctx.fillStyle = '#9E7B42';
  ctx.fillRect(0, 24, w, 3);
  ctx.fillRect(0, h - 27, w, 3);

  // 细微宣纸肌理
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(136,110,72,0.08)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(rng() * w, 28 + rng() * (h - 56), 6 + rng() * 12, 1.5);
  }

  // 内画框
  ctx.strokeStyle = 'rgba(128, 92, 44, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(14, 34, w - 28, h - 68);

  // 远山青绿峰峦
  ctx.fillStyle = '#4C7A68';
  ctx.beginPath();
  ctx.moveTo(16, 152);
  ctx.lineTo(48, 92);
  ctx.lineTo(78, 128);
  ctx.lineTo(114, 72);
  ctx.lineTo(148, 120);
  ctx.lineTo(176, 100);
  ctx.lineTo(176, 166);
  ctx.lineTo(16, 166);
  ctx.closePath();
  ctx.fill();

  // 近岭石青石绿叠峰
  ctx.fillStyle = '#2B5B4E';
  ctx.beginPath();
  ctx.moveTo(16, 198);
  ctx.lineTo(42, 138);
  ctx.lineTo(72, 170);
  ctx.lineTo(106, 122);
  ctx.lineTo(142, 166);
  ctx.lineTo(176, 142);
  ctx.lineTo(176, 204);
  ctx.lineTo(16, 204);
  ctx.closePath();
  ctx.fill();

  // 山脊金赭勾勒
  ctx.strokeStyle = 'rgba(226, 196, 126, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(48, 92);
  ctx.lineTo(78, 128);
  ctx.lineTo(114, 72);
  ctx.lineTo(148, 120);
  ctx.stroke();

  // 蜿蜒水脉与疆界线
  ctx.strokeStyle = '#6FA2A8';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(22, 224);
  ctx.bezierCurveTo(64, 198, 114, 240, 170, 208);
  ctx.stroke();

  ctx.strokeStyle = '#9E2A2B';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(28, 164);
  ctx.quadraticCurveTo(96, 152, 164, 174);
  ctx.stroke();
  ctx.setLineDash([]);

  // 右上角朱砂方印
  ctx.fillStyle = '#9E2A2B';
  ctx.fillRect(w - 44, 44, 22, 22);
  ctx.strokeStyle = '#FAF5E7';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(w - 41, 47, 16, 16);

  return finalizeTexture(canvas, THREE.SRGBColorSpace, anisotropy);
}


