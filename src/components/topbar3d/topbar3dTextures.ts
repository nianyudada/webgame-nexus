import * as THREE from 'three';
import type { PbrMapSet } from '../dock3d/dock3dTextures';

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
 * 宫殿飞檐望板暗朱大漆贴图（深沉暖红褐色，拉深屋檐暗井景深）
 */
export function createSoffitLacquerMaps(anisotropy: number): PbrMapSet {
  const w = 512;
  const h = 256;
  const rng = mulberry32(0x3a1815);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#461F1B');
  grad.addColorStop(0.55, '#341614');
  grad.addColorStop(1, '#200D0C');
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#8C8C8C';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  // 横向拼板接缝与木纹
  for (let row = 0; row < 4; row++) {
    const ry = row * (h / 4);
    ctxM.fillStyle = 'rgba(12,4,4,0.45)';
    ctxM.fillRect(0, ry, w, 3);
    ctxB.fillStyle = '#383838';
    ctxB.fillRect(0, ry, w, 3);
    ctxR.fillStyle = '#C8C8C8';
    ctxR.fillRect(0, ry, w, 3);
  }

  for (let i = 0; i < 160; i++) {
    const y = rng() * h;
    const alpha = 0.04 + rng() * 0.08;
    ctxM.strokeStyle = rng() > 0.5 ? `rgba(110,48,40,${alpha})` : `rgba(14,5,5,${alpha * 1.4})`;
    ctxM.lineWidth = 0.8 + rng() * 1.6;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    ctxM.lineTo(w, y + (rng() - 0.5) * 2.5);
    ctxM.stroke();

    ctxB.strokeStyle = rng() > 0.5 ? `rgba(148,148,148,${alpha})` : `rgba(105,105,105,${alpha})`;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(w, y);
    ctxB.stroke();
  }

  return makeMapSet(cMap, cRough, cBump, anisotropy, 6, 1);
}

/**
 * 宋式古建额枋/斗拱暖赭旧木贴图
 */
export function createEavesWoodMaps(anisotropy: number, repeatX = 4, repeatY = 1): PbrMapSet {
  const w = 512;
  const h = 256;
  const rng = mulberry32(0x725c44);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#8A6F52');
  grad.addColorStop(0.5, '#6C553D');
  grad.addColorStop(1, '#4C3B2A');
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#B8B8B8';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 220; i++) {
    const y = rng() * h;
    const thick = 0.6 + rng() * 2.2;
    const alpha = 0.05 + rng() * 0.11;
    ctxM.strokeStyle =
      rng() > 0.45 ? `rgba(162,134,98,${alpha})` : `rgba(42,28,18,${alpha * 1.45})`;
    ctxM.lineWidth = thick;
    ctxM.beginPath();
    ctxM.moveTo(0, y);
    for (let x = 0; x <= w; x += 64) {
      const wave = Math.sin((x / w) * Math.PI * 2 + i * 0.43) * (1.2 + rng() * 2.4);
      ctxM.lineTo(x, y + wave);
    }
    ctxM.stroke();

    ctxR.strokeStyle =
      rng() > 0.5 ? `rgba(148,148,148,${alpha * 1.5})` : `rgba(210,210,210,${alpha * 1.2})`;
    ctxR.lineWidth = thick;
    ctxR.beginPath();
    ctxR.moveTo(0, y);
    ctxR.lineTo(w, y);
    ctxR.stroke();

    ctxB.strokeStyle =
      rng() > 0.5 ? `rgba(168,168,168,${alpha * 1.3})` : `rgba(92,92,92,${alpha * 1.3})`;
    ctxB.lineWidth = thick * 0.9;
    ctxB.beginPath();
    ctxB.moveTo(0, y);
    ctxB.lineTo(w, y);
    ctxB.stroke();
  }

  // 额枋下沿极克制的暗金回纹边饰
  ctxM.strokeStyle = 'rgba(214,182,118,0.14)';
  ctxM.lineWidth = 1.4;
  for (let x = 8; x < w; x += 48) {
    ctxM.strokeRect(x, h - 22, 32, 12);
    ctxM.strokeRect(x + 7, h - 18, 18, 5);
  }

  return makeMapSet(cMap, cRough, cBump, anisotropy, repeatX, repeatY);
}

/**
 * 青绿出檐圆椽彩漆贴图（呼应古石青御匾与宋代宫室青绿彩画）
 */
export function createCeladonRafterMaps(anisotropy: number): PbrMapSet {
  const w = 256;
  const h = 256;
  const rng = mulberry32(0x3a6e76);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#528A91');
  grad.addColorStop(0.5, '#3B6B73');
  grad.addColorStop(1, '#25454B');
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#9C9C9C';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  // 纵向细刷漆木理
  for (let i = 0; i < 150; i++) {
    const x = rng() * w;
    const alpha = 0.04 + rng() * 0.08;
    ctxM.strokeStyle =
      rng() > 0.5 ? `rgba(116,172,178,${alpha})` : `rgba(18,34,38,${alpha * 1.4})`;
    ctxM.lineWidth = 0.8 + rng() * 1.4;
    ctxM.beginPath();
    ctxM.moveTo(x, 0);
    ctxM.lineTo(x + (rng() - 0.5) * 3, h);
    ctxM.stroke();

    ctxB.strokeStyle = rng() > 0.5 ? `rgba(150,150,150,${alpha})` : `rgba(105,105,105,${alpha})`;
    ctxB.beginPath();
    ctxB.moveTo(x, 0);
    ctxB.lineTo(x, h);
    ctxB.stroke();
  }

  // 椽身中段淡金青白箍环
  ctxM.fillStyle = 'rgba(222,202,158,0.22)';
  ctxM.fillRect(0, h * 0.82, w, 9);
  ctxM.fillStyle = 'rgba(26,52,58,0.4)';
  ctxM.fillRect(0, h * 0.855, w, 4);

  return makeMapSet(cMap, cRough, cBump, anisotropy, 1, 1);
}

/**
 * 彩绘椽头同心圆盘贴图（暗青外环 → 宣白细圈 → 古石蓝中环 → 哑金宝珠花心）
 */
export function createRafterCapTexture(anisotropy: number): THREE.CanvasTexture {
  const s = 128;
  const [c, ctx] = createCanvas(s, s);
  const cx = s * 0.5;
  const cy = s * 0.5;

  ctx.fillStyle = '#1E3439';
  ctx.fillRect(0, 0, s, s);

  const ring = (r: number, color: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };

  ring(62, '#243C42');
  ring(56, '#3B6A72');
  ring(47, '#D8D1BE');
  ring(41, '#2D4858');
  ring(31, '#C5A96A');
  ring(26, '#2A404D');

  // 六瓣极简旋子金纹点缀
  ctx.fillStyle = '#D9C28A';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ring(10, '#E6CFA0');
  ring(5, '#9A7838');

  return finalizeTexture(c, THREE.SRGBColorSpace, anisotropy);
}

/**
 * 斗拱中央耍头彩画贴图（古石青 / 石绿 / 淡白框线 / 哑金方印）
 */
export function createArchPolychromeMap(anisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const [c, ctx] = createCanvas(w, h);

  ctx.fillStyle = '#2B4256';
  ctx.fillRect(0, 0, w, h);

  // 中段石绿方心
  ctx.fillStyle = '#2E544C';
  ctx.fillRect(0, 82, w, 92);

  // 底部暗青收口
  ctx.fillStyle = '#223646';
  ctx.fillRect(0, 174, w, 82);

  ctx.strokeStyle = 'rgba(226,218,198,0.82)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, w - 28, 54);
  ctx.strokeRect(14, 96, w - 28, 64);
  ctx.strokeRect(14, 188, w - 28, 54);

  ctx.fillStyle = '#C9AC6B';
  ctx.beginPath();
  ctx.arc(w * 0.5, 41, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w * 0.5, 128, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w * 0.5 - 16, 207, 32, 16);

  // 外缘旧木描边
  ctx.strokeStyle = '#18242E';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  return finalizeTexture(c, THREE.SRGBColorSpace, anisotropy);
}

/**
 * 宫殿五块拼装华带斗匾的宫廷朱红大漆 PBR 贴图（参照太和殿/隆宗门朱漆厚板质感）
 */
export function createPlaqueFrameLacquerMaps(anisotropy: number): PbrMapSet {
  const w = 256;
  const h = 256;
  const rng = mulberry32(0x9a2018);
  const [cMap, ctxM] = createCanvas(w, h);
  const [cRough, ctxR] = createCanvas(w, h);
  const [cBump, ctxB] = createCanvas(w, h);

  const grad = ctxM.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#B5281E');
  grad.addColorStop(0.5, '#961C15');
  grad.addColorStop(1, '#6E120D');
  ctxM.fillStyle = grad;
  ctxM.fillRect(0, 0, w, h);

  ctxR.fillStyle = '#585858';
  ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 140; i++) {
    const y = rng() * h;
    const alpha = 0.04 + rng() * 0.085;
    ctxM.strokeStyle = rng() > 0.5 ? `rgba(218,76,56,${alpha})` : `rgba(42,6,4,${alpha * 1.35})`;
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

/**
 * 在竖向匾心双画布上绘制宫廷石青蓝大漆底 + 竖向居中排列泥金浮雕大楷匾字与对应凹凸贴图
 * （参照太和殿/隆宗门竖式御匾：青蓝底板、四周凹腔微暗角、正中竖列贴金楷书）
 */
export function paintPlaqueCalligraphyMaps(
  colorCanvas: HTMLCanvasElement,
  bumpCanvas: HTMLCanvasElement,
  title: string,
): void {
  const w = colorCanvas.width;
  const h = colorCanvas.height;
  const ctx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rng = mulberry32(0x1b3f8a);

  // 1) 宫廷石青群青蓝漆底（参照太和殿/隆宗门蓝底，沉稳饱满且与贴金大字高对比）
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2754A8');
  bg.addColorStop(0.5, '#1D418C');
  bg.addColorStop(1, '#142F68');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 凹凸基面（平滑沉漆底）
  bCtx.fillStyle = '#585858';
  bCtx.fillRect(0, 0, w, h);

  // 细腻矿物青金石大漆刷纹与古旧微斑
  for (let i = 0; i < 120; i++) {
    const x = rng() * w;
    const alpha = 0.03 + rng() * 0.05;
    ctx.strokeStyle =
      rng() > 0.5 ? `rgba(106,156,236,${alpha})` : `rgba(8,18,42,${alpha * 1.4})`;
    ctx.lineWidth = 1.2 + rng() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rng() - 0.5) * 4, h);
    ctx.stroke();

    bCtx.strokeStyle = rng() > 0.5 ? 'rgba(104,104,104,0.22)' : 'rgba(78,78,78,0.22)';
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, h);
    bCtx.stroke();
  }

  // 四周盒腔内陷阴影（顶部与左侧略深，呼应左上角主光投射入开口向前盒腔的自然阴影）
  const topShadow = ctx.createLinearGradient(0, 0, 0, h * 0.24);
  topShadow.addColorStop(0, 'rgba(6, 12, 28, 0.52)');
  topShadow.addColorStop(1, 'rgba(6, 12, 28, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, w, h * 0.24);

  const leftShadow = ctx.createLinearGradient(0, 0, w * 0.22, 0);
  leftShadow.addColorStop(0, 'rgba(6, 12, 28, 0.42)');
  leftShadow.addColorStop(1, 'rgba(6, 12, 28, 0)');
  ctx.fillStyle = leftShadow;
  ctx.fillRect(0, 0, w * 0.22, h);

  const bottomEdge = ctx.createLinearGradient(0, h * 0.84, 0, h);
  bottomEdge.addColorStop(0, 'rgba(6, 12, 28, 0)');
  bottomEdge.addColorStop(1, 'rgba(6, 12, 28, 0.32)');
  ctx.fillStyle = bottomEdge;
  ctx.fillRect(0, h * 0.84, w, h * 0.16);

  // 2) 竖向居中排列泥金浮雕大楷匾字（阿里妈妈东方大楷）
  const chars = Array.from(title);
  const count = Math.max(1, chars.length);
  const padY = h * 0.11;
  const innerH = h - padY * 2;
  const step =
    count <= 2
      ? Math.min(240, innerH / 2)
      : count === 3
      ? Math.min(208, innerH / 2.85)
      : count === 4
      ? Math.min(158, innerH / 3.82)
      : Math.min(132, innerH / count);
  const fontSize =
    count <= 2
      ? 204
      : count === 3
      ? 188
      : count === 4
      ? 148
      : Math.max(96, Math.min(130, step * 0.88));

  const centerX = w * 0.5;
  const startY = h * 0.5 - ((count - 1) * step) / 2 + fontSize * 0.03;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px ${DISPLAY_FONT_STACK}`;

  bCtx.textAlign = 'center';
  bCtx.textBaseline = 'middle';
  bCtx.font = `700 ${fontSize}px ${DISPLAY_FONT_STACK}`;

  // 浮雕底影（向右下偏移，模拟厚贴金木刻大字在石青底板上的清晰立体投影）
  ctx.fillStyle = 'rgba(5, 11, 28, 0.78)';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, centerX + 7, startY + idx * step + 10);
  });

  // 逐字鎏金渐变与描边，保证每一字皆具饱满贴金厚重感
  chars.forEach((ch, idx) => {
    const cy = startY + idx * step;
    const goldGrad = ctx.createLinearGradient(
      centerX - fontSize * 0.35,
      cy - fontSize * 0.48,
      centerX + fontSize * 0.35,
      cy + fontSize * 0.48,
    );
    goldGrad.addColorStop(0, '#FFF8DF');
    goldGrad.addColorStop(0.32, '#F1D484');
    goldGrad.addColorStop(0.72, '#CDA44C');
    goldGrad.addColorStop(1, '#98702A');

    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(104, 72, 22, 0.72)';
    ctx.lineWidth = 4.5;
    ctx.strokeText(ch, centerX, cy);

    ctx.fillStyle = goldGrad;
    ctx.fillText(ch, centerX, cy);

    bCtx.lineJoin = 'round';
    bCtx.strokeStyle = '#C8C8C8';
    bCtx.lineWidth = 6;
    bCtx.strokeText(ch, centerX, cy);
    bCtx.fillStyle = '#FFFFFF';
    bCtx.fillText(ch, centerX, cy);
  });
}
