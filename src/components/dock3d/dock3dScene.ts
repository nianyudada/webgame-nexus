import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HALL_META } from '../../core/data/staticData';
import type { HallId } from '../../core/types/game';
import {
  configurePalaceRenderer,
  PALACE_3D_PALETTE,
  setupPalaceEnvironment,
  setupPalaceLightingRig,
} from '../shared3d/palace3dTheme';
import { build3DHallIcon, type DockIconPalette } from './dock3dIcons';
import {
  createBronzeMaps,
  createForgedSteelMaps,
  createGildedBronzeMaps,
  createInkpadTexture,
  createIvoryMaps,
  createJadeMaps,
  createLacquerMaps,
  createMiniMapScrollFaceTexture,
  createPaperScrollMaps,
  createSealInscriptionMaps,
  createSealJadeMaps,
  createVermilionMaps,
  paintAdvanceFaceCanvas,
  paintBadgeCanvas,
  paintFlatLabelCanvas,
  type BadgeVariant,
  type DockEmblemId,
  type KeycapVisualState,
  type PbrMapSet,
} from './dock3dTextures';

export type Dock3DTargetId =
  | 'map'
  | 'advance'
  | HallId
  | 'vacancies:xuanzheng';

export interface Dock3DSnapshot {
  activeHall: HallId;
  mapOpen: boolean;
  hidden: boolean;
  hallBadges: Partial<Record<HallId, number>>;
  activeDisasterCount: number;
  longVacancies: number;
  advanceDisabled: boolean;
  /** 换季被阻断时的具体原因（演练指引／待批考课折等） */
  advanceDisabledReason?: string;
}

export interface ProjectedHitBox {
  id: Dock3DTargetId;
  left: number;
  top: number;
  width: number;
  height: number;
  label: string;
  sublabel: string | null;
  priority?: number;
}

export interface Dock3DCallbacks {
  onLayoutChange: (boxes: ProjectedHitBox[]) => void;
  onWebGLFailed: () => void;
}

const NAV_GROUPS: HallId[][] = [
  ['home'],
  ['xuanzheng', 'zichen', 'shumi', 'dasinong'],
  ['chengwen', 'huangchengsi', 'zongzheng', 'wenhua', 'yuqin', 'zongmiao'],
];

const ALL_HALLS: HallId[] = NAV_GROUPS.flat();

// 平台尺寸（顶面平放承载 3D 器物与玉玺，前立面正向朝前承载铭牌）
const KEY_W = 0.96;
const KEY_D = 0.96;
const KEY_H = 0.46;
const KEY_GAP = 0.055;
const DIV_GAP = 0.2;
const ADVANCE_W = 1.84;
const TERRACE_H = 0.6;
const TERRACE_D = 1.06;

const _projVec = new THREE.Vector3();

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '').toLowerCase();
    return (
      rendererStr.includes('swiftshader') ||
      rendererStr.includes('llvmpipe') ||
      rendererStr.includes('software') ||
      rendererStr.includes('mesa offscreen')
    );
  } catch {
    return false;
  }
}

function makeBadgeLabel(
  hid: HallId,
  hallBadges: Partial<Record<HallId, number>>,
  activeDisasterCount: number,
): string | null {
  const b = hallBadges[hid];
  if (b) return String(b);
  if (hid === 'dasinong' && activeDisasterCount > 0) return `灾${activeDisasterCount}`;
  return null;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, 4, s * 0.5, s * 0.5, s * 0.48);
  grad.addColorStop(0, 'rgba(18, 4, 3, 0.88)');
  grad.addColorStop(0.58, 'rgba(26, 6, 4, 0.44)');
  grad.addColorStop(1, 'rgba(26, 6, 4, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface HitTargetDef {
  id: Dock3DTargetId;
  object: THREE.Object3D;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  priority?: number;
}

interface KeycapEntry {
  id: HallId | 'map';
  group: THREE.Group;
  iconGroup: THREE.Group;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  frontGlowMat: THREE.MeshStandardMaterial;
  currentStateKey: string;
  baseY: number;
  offsetY: number;
  iconScale: number;
  badgeGroup: THREE.Group | null;
  badgeCanvas: HTMLCanvasElement | null;
  badgeTex: THREE.CanvasTexture | null;
  badgeStateKey: string;
  vacancyGroup: THREE.Group | null;
  vacancyCanvas: HTMLCanvasElement | null;
  vacancyTex: THREE.CanvasTexture | null;
  vacancyStateKey: string;
}

/**
 * 构建左端横卧/立柱式紫檀鎏金手卷轴柄（贴合放平平台左沿）
 */
function buildScrollRoller(
  lacquerMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const roller = new THREE.Group();
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // 沿平台前后方向（Z 轴）放置的紫檀卷轴
  const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.175, 0.175, TERRACE_D + 0.12, 24)), lacquerMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  roller.add(shaft);

  // 车削前后鎏金轴帽
  const capProf = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.205, 0),
    new THREE.Vector2(0.215, 0.055),
    new THREE.Vector2(0.185, 0.095),
    new THREE.Vector2(0.205, 0.15),
    new THREE.Vector2(0.145, 0.22),
    new THREE.Vector2(0.06, 0.265),
    new THREE.Vector2(0, 0.28),
  ];
  const capGeo = track(new THREE.LatheGeometry(capProf, 28));

  const frontCap = new THREE.Mesh(capGeo, bronzeMat);
  frontCap.rotation.x = Math.PI / 2;
  frontCap.position.z = (TERRACE_D + 0.12) * 0.5 - 0.02;
  frontCap.castShadow = true;
  roller.add(frontCap);

  const backCap = new THREE.Mesh(capGeo, bronzeMat);
  backCap.rotation.x = -Math.PI / 2;
  backCap.position.z = -(TERRACE_D + 0.12) * 0.5 + 0.02;
  backCap.castShadow = true;
  roller.add(backCap);

  // 连接卡箍
  const clampGeo = track(new THREE.BoxGeometry(0.24, 0.24, 0.14));
  const cF = new THREE.Mesh(clampGeo, bronzeMat);
  cF.position.set(0.18, -0.02, TERRACE_D * 0.34);
  cF.castShadow = true;
  roller.add(cF);
  const cB = new THREE.Mesh(clampGeo, bronzeMat);
  cB.position.set(0.18, -0.02, -TERRACE_D * 0.34);
  cB.castShadow = true;
  roller.add(cB);

  return roller;
}

/**
 * 高精细真 3D 宋制青黄玉盘龙传国玉玺雕塑：
 * - 双阶斜肩方形老玉印台（四壁深雕阴刻篆隶+回纹边饰，四角云纹雕珠，底部微沾朱泥与鎏金嵌沿）
 * - 雄健盘伏龙躯与圆润颈甲（依曲线排布叠层背鳍与肋脊，与龙头无缝衔接）
 * - 威严怒吼龙头（双叉鹿角、深目金瞳、眉脊、鼻翼、张口獠牙舌饰、多层后掠鬓毛与长须）
 * - 四只雕筋龙腿与肘毛利爪稳扣印台四角
 * - 胸前云环龙珠 + 翘卷双层火焰龙尾 + 垂落印侧的明黄/朱结丝绦流苏
 */
function build3DImperialDragonSeal(
  jadeMat: THREE.MeshPhysicalMaterial,
  jadeDarkMat: THREE.MeshPhysicalMaterial,
  inscMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  cinnabarMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const seal = new THREE.Group();
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    seal.add(m);
    return m;
  };

  const BW = 0.84;
  const BH = 0.35;
  const BD = 0.84;

  // 1) 主方形老玉印台 + 上层斜肩台阶（双阶玉台，雕工更细腻）
  const blockGeo = new RoundedBoxGeometry(BW, BH, BD, 3, 0.026);
  const block = new THREE.Mesh(track(blockGeo), jadeMat);
  block.position.y = BH * 0.5;
  block.castShadow = true;
  block.receiveShadow = true;
  seal.add(block);

  // 上层收肩玉台（形成精细阶梯倒角与高光折线）
  add(new RoundedBoxGeometry(BW - 0.075, 0.056, BD - 0.075, 3, 0.018), jadeMat, 0, BH + 0.022, 0);
  // 印台四角阴雕云肩饰珠
  for (const cx of [-0.365, 0.365]) {
    for (const cz of [-0.365, 0.365]) {
      add(new THREE.SphereGeometry(0.024, 10, 8), jadeDarkMat, cx, BH + 0.01, cz);
    }
  }

  // 四壁微凸阴刻篆文与回纹边饰贴片（受左上主光立体浮现）
  const sideGeo = track(new THREE.PlaneGeometry(BW - 0.05, BH - 0.045));
  const sides: [number, number, number, number][] = [
    [0, BH * 0.5, BD * 0.5 + 0.002, 0],
    [BW * 0.5 + 0.002, BH * 0.5, 0, Math.PI / 2],
    [0, BH * 0.5, -BD * 0.5 - 0.002, Math.PI],
    [-BW * 0.5 - 0.002, BH * 0.5, 0, -Math.PI / 2],
  ];
  for (const [sx, sy, sz, sry] of sides) {
    const p = new THREE.Mesh(sideGeo, inscMat);
    p.position.set(sx, sy, sz);
    p.rotation.y = sry;
    p.receiveShadow = true;
    seal.add(p);
  }

  // 2) 底部鎏金护沿与细朱线印底边衬
  add(new THREE.BoxGeometry(BW + 0.018, 0.024, BD + 0.018), bronzeMat, 0, 0.012, 0);
  add(new THREE.BoxGeometry(BW - 0.02, 0.012, BD - 0.02), cinnabarMat, 0, 0.004, 0);

  const topY = BH + 0.048;

  // 3) 雄健盘伏龙身（低矮宽厚 S 盘曲线，贴合方台）
  const bodyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, topY + 0.13, -0.04), // 左肩
    new THREE.Vector3(-0.21, topY + 0.11, 0.21), // 前腹绕珠
    new THREE.Vector3(0.06, topY + 0.125, 0.23), // 胸前主盘
    new THREE.Vector3(0.24, topY + 0.175, 0.02), // 右侧壮背
    new THREE.Vector3(0.14, topY + 0.215, -0.21), // 后腰起伏
    new THREE.Vector3(-0.14, topY + 0.185, -0.25), // 尾根左回
  ]);
  const bodyMesh = add(new THREE.TubeGeometry(bodyCurve, 44, 0.122, 16, false), jadeMat);
  bodyMesh.scale.set(1.04, 0.86, 1.04);

  // 粗壮拱起龙颈（无缝衔接龙胸与昂首龙头，附腹甲叠节）
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, topY + 0.14, 0.09),
    new THREE.Vector3(-0.08, topY + 0.24, 0.08),
    new THREE.Vector3(-0.03, topY + 0.34, 0.06),
  ]);
  add(new THREE.TubeGeometry(neckCurve, 18, 0.092, 14, false), jadeMat);
  for (let n = 0; n < 4; n++) {
    const pt = neckCurve.getPoint(0.2 + n * 0.22);
    add(
      new THREE.TorusGeometry(0.072 - n * 0.004, 0.012, 6, 14),
      jadeDarkMat,
      pt.x,
      pt.y,
      pt.z + 0.025,
      Math.PI * 0.42,
      -0.2,
      0,
    );
  }

  // 脊背连排精雕锯齿背鳍与脊珠（13 节依切向顺滑排布）
  for (let i = 0; i < 13; i++) {
    const t = 0.05 + i * 0.075;
    const p = bodyCurve.getPoint(t);
    const tangent = bodyCurve.getTangent(t);
    const yaw = Math.atan2(tangent.x, tangent.z);
    add(
      new THREE.ConeGeometry(0.028, 0.076, 4),
      jadeDarkMat,
      p.x,
      p.y + 0.096,
      p.z,
      -0.22,
      yaw,
      0,
    );
    // 两侧微雕肋鳞棱环
    if (i % 2 === 0) {
      add(
        new THREE.TorusGeometry(0.118, 0.011, 6, 14),
        jadeDarkMat,
        p.x,
        p.y - 0.01,
        p.z,
        0,
        yaw,
        0,
      );
    }
  }

  // 4) 胸前嵌刻云焰龙珠（双环云托 + 温润宝珠）
  add(new THREE.SphereGeometry(0.106, 18, 16), jadeDarkMat, -0.055, topY + 0.155, 0.22);
  add(new THREE.TorusGeometry(0.082, 0.015, 8, 18), jadeMat, -0.055, topY + 0.17, 0.255, 0.42, 0.28, 0);
  add(new THREE.TorusGeometry(0.062, 0.011, 8, 16), bronzeMat, -0.055, topY + 0.16, 0.265, -0.35, -0.25, 0);

  // 5) 四只雕筋粗壮龙腿、肘部火焰毛与抓地利爪（稳扣印台四角）
  const legSpecs: { x: number; z: number; yaw: number; front: boolean }[] = [
    { x: -0.29, z: 0.23, yaw: -0.46, front: true }, // 前左
    { x: 0.2, z: 0.26, yaw: 0.34, front: true }, // 前右
    { x: 0.29, z: -0.17, yaw: 1.08, front: false }, // 后右
    { x: -0.25, z: -0.21, yaw: -1.16, front: false }, // 后左
  ];
  for (const leg of legSpecs) {
    const lg = new THREE.Group();
    lg.position.set(leg.x, topY - 0.01, leg.z);
    lg.rotation.y = leg.yaw;
    // 浑圆厚实肩/腿肌
    const thigh = new THREE.Mesh(
      track(new THREE.SphereGeometry(leg.front ? 0.125 : 0.118, 14, 12)),
      jadeMat,
    );
    thigh.position.set(0, 0.135, -0.045);
    thigh.scale.set(0.94, 0.9, 1.15);
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    lg.add(thigh);
    // 肘后飘逸火焰腿毛
    const tuft = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.032, 0.1, 6)),
      jadeDarkMat,
    );
    tuft.position.set(0, 0.12, -0.155);
    tuft.rotation.x = -1.2;
    tuft.castShadow = true;
    lg.add(tuft);
    // 腕箍与厚实掌肉
    const wrist = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.062, 0.012, 6, 12)),
      jadeDarkMat,
    );
    wrist.position.set(0, 0.075, 0.035);
    wrist.rotation.x = Math.PI * 0.45;
    lg.add(wrist);
    const paw = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.18, 0.074, 0.16, 2, 0.024)),
      jadeMat,
    );
    paw.position.set(0, 0.04, 0.072);
    paw.castShadow = true;
    lg.add(paw);
    // 四枚弯曲雕节龙爪趾 + 鎏金弯爪尖
    for (let c = 0; c < 4; c++) {
      const cx = -0.066 + c * 0.044;
      const toe = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.017, 0.062, 4, 8)),
        jadeDarkMat,
      );
      toe.position.set(cx, 0.036, 0.138);
      toe.rotation.x = Math.PI * 0.42;
      toe.castShadow = true;
      lg.add(toe);
      const claw = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.014, 0.052, 6)),
        bronzeMat,
      );
      claw.position.set(cx, 0.016, 0.174);
      claw.rotation.x = Math.PI * 0.74;
      lg.add(claw);
    }
    seal.add(lg);
  }

  // 6) 威严怒吼龙头（精细雕琢吻脊、鼻翼、獠牙、鹿角双叉与多层鬓毛）
  const head = new THREE.Group();
  head.position.set(-0.02, topY + 0.365, 0.065);
  head.rotation.set(0.14, -0.25, 0);

  const hAdd = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(track(g), m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    head.add(mesh);
    return mesh;
  };

  // 宽阔颅骨、额顶玉冠与颧颊
  hAdd(new RoundedBoxGeometry(0.32, 0.2, 0.28, 3, 0.068), jadeMat, 0, 0.03, -0.02);
  hAdd(new THREE.SphereGeometry(0.088, 12, 10), jadeDarkMat, 0, 0.115, 0.02).scale.set(1.15, 0.65, 1.3);
  // 粗壮龙吻上颌与雕纹鼻梁
  hAdd(new RoundedBoxGeometry(0.24, 0.1, 0.21, 3, 0.042), jadeMat, 0, 0.008, 0.155);
  hAdd(new RoundedBoxGeometry(0.09, 0.045, 0.17, 2, 0.018), jadeDarkMat, 0, 0.058, 0.145);
  // 隆起双鼻翼与鼻孔
  hAdd(new THREE.SphereGeometry(0.054, 12, 10), jadeDarkMat, -0.058, 0.036, 0.23);
  hAdd(new THREE.SphereGeometry(0.054, 12, 10), jadeDarkMat, 0.058, 0.036, 0.23);
  hAdd(new THREE.SphereGeometry(0.018, 8, 8), bronzeMat, -0.062, 0.032, 0.272);
  hAdd(new THREE.SphereGeometry(0.018, 8, 8), bronzeMat, 0.062, 0.032, 0.272);
  // 微张怒吼下颌 + 暗金口腔 + 舌饰 + 四枚獠牙
  hAdd(new RoundedBoxGeometry(0.2, 0.064, 0.19, 2, 0.026), jadeMat, 0, -0.096, 0.125, 0.26);
  hAdd(new THREE.BoxGeometry(0.155, 0.068, 0.12), bronzeMat, 0, -0.042, 0.13);
  hAdd(new THREE.SphereGeometry(0.042, 8, 8), cinnabarMat, 0, -0.062, 0.165).scale.set(1.1, 0.42, 1.25);
  for (const fx of [-0.072, 0.072]) {
    hAdd(new THREE.ConeGeometry(0.014, 0.058, 6), bronzeMat, fx, -0.02, 0.205, Math.PI);
    hAdd(new THREE.ConeGeometry(0.012, 0.042, 6), bronzeMat, fx * 0.85, -0.064, 0.19);
  }
  // 眉骨、眼眶与圆瞪金瞳玉目
  for (const side of [-1, 1]) {
    hAdd(new RoundedBoxGeometry(0.115, 0.042, 0.095, 2, 0.016), jadeDarkMat, side * 0.102, 0.09, 0.092, 0, 0, side * -0.22);
    hAdd(new THREE.TorusGeometry(0.038, 0.009, 6, 12), jadeDarkMat, side * 0.105, 0.054, 0.102, 0, side * 0.25, 0);
    hAdd(new THREE.SphereGeometry(0.036, 12, 10), jadeMat, side * 0.105, 0.054, 0.096);
    hAdd(new THREE.SphereGeometry(0.017, 8, 8), bronzeMat, side * 0.109, 0.054, 0.129);
    // 飘逸龙须向后甩出
    const whiskCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.092, 0.005, 0.215),
      new THREE.Vector3(side * 0.225, -0.018, 0.145),
      new THREE.Vector3(side * 0.295, -0.008, -0.055),
      new THREE.Vector3(side * 0.245, 0.042, -0.245),
    ]);
    hAdd(new THREE.TubeGeometry(whiskCurve, 20, 0.017, 8, false), jadeDarkMat);
    // 后掠双叉龙角（主干 + 两级鹿角分叉）
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.085, 0.112, -0.04),
      new THREE.Vector3(side * 0.128, 0.195, -0.16),
      new THREE.Vector3(side * 0.165, 0.24, -0.3),
    ]);
    hAdd(new THREE.TubeGeometry(hornCurve, 16, 0.025, 8, false), jadeDarkMat);
    hAdd(new THREE.ConeGeometry(0.019, 0.105, 6), jadeDarkMat, side * 0.128, 0.225, -0.135, -0.45, 0, side * -0.35);
    hAdd(new THREE.ConeGeometry(0.015, 0.082, 6), jadeDarkMat, side * 0.155, 0.26, -0.225, -0.35, 0, side * -0.45);
    // 浓密鬓毛（四层后掠卷鬃）
    for (let m = 0; m < 4; m++) {
      const maneCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.13, 0.032 - m * 0.036, -0.04),
        new THREE.Vector3(side * 0.215, 0.042 - m * 0.032, -0.18),
        new THREE.Vector3(side * 0.195, 0.008 - m * 0.028, -0.32),
      ]);
      hAdd(new THREE.TubeGeometry(maneCurve, 14, 0.023, 8, false), m % 2 === 0 ? jadeMat : jadeDarkMat);
    }
  }
  // 颔下卷须
  const beardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.11, 0.16),
    new THREE.Vector3(0.03, -0.15, 0.06),
    new THREE.Vector3(0.08, -0.145, -0.08),
  ]);
  hAdd(new THREE.TubeGeometry(beardCurve, 12, 0.022, 8, false), jadeDarkMat);
  seal.add(head);

  // 7) 翘卷双层火焰龙尾
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.bezierCurveTo(0.14, 0.06, 0.24, 0.22, 0.14, 0.37);
  tailShape.bezierCurveTo(0.06, 0.31, -0.02, 0.24, -0.06, 0.1);
  tailShape.closePath();
  const tailGeo = track(
    new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelSize: 0.018,
      bevelThickness: 0.018,
      bevelSegments: 2,
    }),
  );
  tailGeo.center();
  add(tailGeo, jadeMat, 0.2, topY + 0.28, -0.19, -0.1, 0.55, -0.18);

  const tailTipShape = new THREE.Shape();
  tailTipShape.moveTo(0, 0);
  tailTipShape.bezierCurveTo(0.1, 0.04, 0.16, 0.16, 0.06, 0.27);
  tailTipShape.bezierCurveTo(0.0, 0.19, -0.05, 0.12, -0.03, 0);
  tailTipShape.closePath();
  const tailTipGeo = track(
    new THREE.ExtrudeGeometry(tailTipShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      bevelSegments: 2,
    }),
  );
  tailTipGeo.center();
  add(tailTipGeo, jadeDarkMat, 0.275, topY + 0.37, -0.12, -0.08, 0.72, -0.35);

  // 8) 传国御玺经典明黄/朱结绶带丝绦（穿龙纽垂于右前印沿，强化礼器华贵质感）
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, topY + 0.12, 0.06),
    new THREE.Vector3(0.38, topY + 0.04, 0.16),
    new THREE.Vector3(0.455, topY - 0.12, 0.22),
    new THREE.Vector3(0.465, topY - 0.28, 0.23),
  ]);
  add(new THREE.TubeGeometry(cordCurve, 18, 0.015, 8, false), bronzeMat);
  // 丝绦磐结与流苏穗
  add(new THREE.SphereGeometry(0.032, 10, 8), cinnabarMat, 0.462, topY - 0.25, 0.228);
  add(new THREE.ConeGeometry(0.042, 0.11, 10), bronzeMat, 0.466, topY - 0.33, 0.232);

  return seal;
}

export class Dock3DController {
  private container: HTMLElement;
  private callbacks: Dock3DCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator!: THREE.PMREMGenerator;
  private envRenderTarget!: THREE.WebGLRenderTarget;
  private isSoftwareGl = false;
  private disposed = false;

  private dockGroup!: THREE.Group;
  private keycaps = new Map<string, KeycapEntry>();
  private hitTargetDefs: HitTargetDef[] = [];
  private targetMeta = new Map<Dock3DTargetId, { label: string; sublabel: string | null }>();

  // 右端「结束本季」放平朱漆台座 + 真 3D 盘龙玉玺
  private advanceGroup!: THREE.Group;
  private advanceCanvas!: HTMLCanvasElement;
  private advanceTex!: THREE.CanvasTexture;
  private advanceMat!: THREE.MeshStandardMaterial;
  private advanceStateKey = '';
  private advanceOffsetY = 0;
  private sealPivot!: THREE.Group;
  private sealShadowMesh!: THREE.Mesh;
  private sealShadowMat!: THREE.MeshBasicMaterial;
  private impactRing!: THREE.Mesh;
  private impactRingMat!: THREE.MeshBasicMaterial;
  private impactProgress = 1;
  private stampClickPulse = 0;
  private sealCurrentY = 0.25;
  private sealCurrentTilt = -0.035;
  private sealCurrentScale = 0.94;
  private sealWasHovered = false;

  private snapshot: Dock3DSnapshot;
  private hoveredTarget: Dock3DTargetId | null = null;
  private pressedTarget: Dock3DTargetId | null = null;
  private focusedTarget: Dock3DTargetId | null = null;
  private pointerParallaxX = 0;
  private pointerParallaxY = 0;
  private camParallaxX = 0;
  private camParallaxY = 0;

  private pbrMaps: PbrMapSet[] = [];
  private extraDisposers: (() => void)[] = [];
  private disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } = { geometries: [], materials: [], textures: [] };

  private totalWidth = 18.0;
  private totalHeight = 2.18;

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private pendingFence: WebGLSync | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private contextLostHandler!: (e: Event) => void;
  private contextRestoredHandler!: () => void;

  constructor(
    container: HTMLElement,
    initialSnapshot: Dock3DSnapshot,
    callbacks: Dock3DCallbacks,
  ) {
    this.container = container;
    this.snapshot = initialSnapshot;
    this.callbacks = callbacks;

    this.initRendererAndScene();
    if (this.disposed) return;

    this.buildDockGeometry();
    this.updateState(initialSnapshot, true);
    this.handleResize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.requestRender();
  }

  private initRendererAndScene(): void {
    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';

    const contextAttrs: WebGLContextAttributes = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
    };

    const gl = (canvas.getContext('webgl2', contextAttrs) ||
      canvas.getContext('webgl', contextAttrs)) as WebGLRenderingContext | WebGL2RenderingContext | null;
    if (!gl) {
      this.callbacks.onWebGLFailed();
      this.disposed = true;
      return;
    }

    this.isSoftwareGl = detectSoftwareGl(gl);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl,
        alpha: true,
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.callbacks.onWebGLFailed();
      this.disposed = true;
      return;
    }

    // 统一色域、ACES 色调映射、曝光与阴影管线（与顶栏飞檐与御匾完全同源）
    configurePalaceRenderer(this.renderer, this.isSoftwareGl);

    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.callbacks.onWebGLFailed();
    };
    this.contextRestoredHandler = () => {
      if (!this.disposed) this.requestRender();
    };
    canvas.addEventListener('webglcontextlost', this.contextLostHandler, false);
    canvas.addEventListener('webglcontextrestored', this.contextRestoredHandler, false);

    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();

    // 极窄视场角（近正交长焦透视），消除左右两端透视畸变，同时保留 3D 立体纵深
    this.camera = new THREE.PerspectiveCamera(9, 10, 1.5, 160);
    this.camera.position.set(0, 4.2, 17.5);
    this.camera.lookAt(0, 0.22, 0.0);

    // 统一 RoomEnvironment 工作室反射（与顶栏共享完全一致的 environmentIntensity）
    const env = setupPalaceEnvironment(this.renderer, this.scene);
    this.pmremGenerator = env.pmremGenerator;
    this.envRenderTarget = env.envRenderTarget;

    // 统一左上→右下暖金御日三点布光（与顶栏屋檐与御匾方向、色温、明暗层次完全一致）
    setupPalaceLightingRig(this.scene, {
      isSoftwareGl: this.isSoftwareGl,
      keyDistance: 18.5,
      keyIntensity: 2.95,
      keyTarget: new THREE.Vector3(1.8, 0.0, 0.0),
      shadowMapSize: [2048, 1024],
      shadowBounds: {
        left: -12,
        right: 12,
        top: 5,
        bottom: -5,
        near: 2,
        far: 36,
        bias: -0.0005,
        normalBias: 0.015,
      },
      rimDistance: 13.5,
      rimIntensity: 0.62,
    });

    // 极淡左侧微补光，保持左面篆文刻痕温润清晰（不冲淡右下投影）
    const leftFill = new THREE.PointLight(0xffe9be, 0.6, 16, 1.6);
    leftFill.position.set(-8.5, 2.2, 4.5);
    this.scene.add(leftFill);
  }

  private buildDockGeometry(): void {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    const lacquerMaps = createLacquerMaps(maxAniso);
    const bronzeMaps = createBronzeMaps(maxAniso);
    const gildedBronzeMaps = createGildedBronzeMaps(maxAniso);
    const vermilionMaps = createVermilionMaps(maxAniso);
    const ivoryMaps = createIvoryMaps(maxAniso);
    const iconJadeMaps = createJadeMaps(maxAniso);
    const steelMaps = createForgedSteelMaps(maxAniso);
    const paperScrollMaps = createPaperScrollMaps(maxAniso);
    const sealJadeMaps = createSealJadeMaps(maxAniso);
    const sealInscMaps = createSealInscriptionMaps(maxAniso);
    this.pbrMaps.push(
      lacquerMaps,
      bronzeMaps,
      gildedBronzeMaps,
      vermilionMaps,
      ivoryMaps,
      iconJadeMaps,
      steelMaps,
      paperScrollMaps,
      sealJadeMaps,
      sealInscMaps,
    );

    const miniMapScrollTex = createMiniMapScrollFaceTexture(maxAniso);
    const inkpadTex = createInkpadTexture(maxAniso);
    const shadowDiscTex = createContactShadowTexture();
    this.disposables.textures.push(miniMapScrollTex, inkpadTex, shadowDiscTex);

    // 统一采用 MeshPhysicalMaterial 清漆大漆（与顶栏紫檀额枋、朱红御匾共享完全一致的光泽与色域）
    const lacquerMat = new THREE.MeshPhysicalMaterial({
      map: lacquerMaps.map,
      roughnessMap: lacquerMaps.roughnessMap,
      bumpMap: lacquerMaps.bumpMap,
      bumpScale: 0.016,
      roughness: 0.42,
      metalness: 0.06,
      clearcoat: 0.44,
      clearcoatRoughness: 0.24,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      map: bronzeMaps.map,
      roughnessMap: bronzeMaps.roughnessMap,
      bumpMap: bronzeMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.3,
      metalness: 0.88,
    });
    const bronzeBrightMat = new THREE.MeshStandardMaterial({
      map: gildedBronzeMaps.map,
      roughnessMap: gildedBronzeMaps.roughnessMap,
      bumpMap: gildedBronzeMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.22,
      metalness: 0.92,
    });
    const vermilionMat = new THREE.MeshPhysicalMaterial({
      map: vermilionMaps.map,
      roughnessMap: vermilionMaps.roughnessMap,
      bumpMap: vermilionMaps.bumpMap,
      bumpScale: 0.016,
      roughness: 0.32,
      metalness: 0.06,
      clearcoat: 0.68,
      clearcoatRoughness: 0.18,
    });
    const azuriteEnamelMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(PALACE_3D_PALETTE.azuriteMid),
      roughness: 0.24,
      metalness: 0.0,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
    });
    const ivoryMat = new THREE.MeshStandardMaterial({
      map: ivoryMaps.map,
      roughnessMap: ivoryMaps.roughnessMap,
      bumpMap: ivoryMaps.bumpMap,
      bumpScale: 0.012,
      roughness: 0.54,
      metalness: 0.04,
    });
    const darkWoodMat = new THREE.MeshPhysicalMaterial({
      color: 0x9b7e68,
      map: lacquerMaps.map,
      roughnessMap: lacquerMaps.roughnessMap,
      bumpMap: lacquerMaps.bumpMap,
      bumpScale: 0.018,
      roughness: 0.46,
      metalness: 0.06,
      clearcoat: 0.36,
      clearcoatRoughness: 0.26,
    });
    const iconJadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x89bba6,
      map: iconJadeMaps.map,
      roughnessMap: iconJadeMaps.roughnessMap,
      bumpMap: iconJadeMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.86,
      clearcoatRoughness: 0.13,
      sheen: 0.28,
      sheenColor: new THREE.Color(0xd8efe4),
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: steelMaps.map,
      roughnessMap: steelMaps.roughnessMap,
      bumpMap: steelMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.26,
      metalness: 0.94,
    });
    const paperScrollMat = new THREE.MeshStandardMaterial({
      map: paperScrollMaps.map,
      roughnessMap: paperScrollMaps.roughnessMap,
      bumpMap: paperScrollMaps.bumpMap,
      bumpScale: 0.01,
      roughness: 0.82,
      metalness: 0.01,
    });
    const mapScrollFaceMat = new THREE.MeshStandardMaterial({
      map: miniMapScrollTex,
      bumpMap: paperScrollMaps.bumpMap,
      bumpScale: 0.008,
      roughness: 0.78,
      metalness: 0.02,
    });
    const sealJadeMat = new THREE.MeshPhysicalMaterial({
      map: sealJadeMaps.map,
      roughnessMap: sealJadeMaps.roughnessMap,
      bumpMap: sealJadeMaps.bumpMap,
      bumpScale: 0.024,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.92,
      clearcoatRoughness: 0.13,
      sheen: 0.36,
      sheenColor: new THREE.Color(0xf7ebc0),
    });
    const sealJadeDarkMat = new THREE.MeshPhysicalMaterial({
      color: 0x9b8444,
      map: sealJadeMaps.map,
      roughnessMap: sealJadeMaps.roughnessMap,
      bumpMap: sealJadeMaps.bumpMap,
      bumpScale: 0.026,
      roughness: 0.28,
      metalness: 0.03,
      clearcoat: 0.82,
      clearcoatRoughness: 0.16,
    });
    const sealInscMat = new THREE.MeshStandardMaterial({
      map: sealInscMaps.map,
      roughnessMap: sealInscMaps.roughnessMap,
      bumpMap: sealInscMaps.bumpMap,
      bumpScale: 0.028,
      roughness: 0.32,
      metalness: 0.04,
    });
    const inkpadMat = new THREE.MeshStandardMaterial({
      map: inkpadTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const shadowCatcherMat = new THREE.ShadowMaterial({ opacity: 0.36 });

    this.disposables.materials.push(
      lacquerMat,
      bronzeMat,
      bronzeBrightMat,
      vermilionMat,
      azuriteEnamelMat,
      ivoryMat,
      darkWoodMat,
      iconJadeMat,
      steelMat,
      paperScrollMat,
      mapScrollFaceMat,
      sealJadeMat,
      sealJadeDarkMat,
      sealInscMat,
      inkpadMat,
      shadowCatcherMat,
    );

    const iconPalette: DockIconPalette = {
      bronze: bronzeMat,
      bronzeBright: bronzeBrightMat,
      cinnabar: vermilionMat,
      jade: iconJadeMat,
      ivory: ivoryMat,
      darkWood: darkWoodMat,
      steel: steelMat,
      paperScroll: paperScrollMat,
      mapScrollFace: mapScrollFaceMat,
    };

    // 宫城十殿与舆图所占暗漆平台宽度（政况白卷独立矗立于其右侧，不与暗漆平台混为一体）
    const hallsSectionWidth =
      KEY_W +
      DIV_GAP +
      KEY_W +
      DIV_GAP +
      4 * KEY_W +
      3 * KEY_GAP +
      DIV_GAP +
      6 * KEY_W +
      5 * KEY_GAP;

    const rollerWidth = 0.44;
    const padLeft = 0.14;
    const padRight = 0.14;
    const advanceGap = 0.24;
    const mainBodyW = padLeft + hallsSectionWidth + padRight;
    const totalInner = mainBodyW + advanceGap + ADVANCE_W;
    this.totalWidth = rollerWidth + totalInner + 0.18;

    const startX = -this.totalWidth * 0.5 + rollerWidth + 0.08;

    // 水平御案平台组
    this.dockGroup = new THREE.Group();
    this.dockGroup.position.y = -0.34;
    this.scene.add(this.dockGroup);

    const mainBodyCenterX = startX + mainBodyW * 0.5;

    // 主紫檀漆木承托底座（置于舆图与十殿键台下方）
    const mainBodyGeo = new RoundedBoxGeometry(mainBodyW, 0.2, TERRACE_D, 3, 0.03);
    const mainBody = new THREE.Mesh(mainBodyGeo, lacquerMat);
    mainBody.position.set(mainBodyCenterX, -0.21, 0);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    this.dockGroup.add(mainBody);
    this.disposables.geometries.push(mainBodyGeo);

    // 前沿下阶与后沿鎏金护檐压条（前压条在铭牌下方，后压条托住后景）
    const frontLipGeo = new RoundedBoxGeometry(mainBodyW + 0.06, 0.052, 0.08, 2, 0.014);
    const frontLip = new THREE.Mesh(frontLipGeo, bronzeMat);
    frontLip.position.set(mainBodyCenterX, -0.115, TERRACE_D * 0.5 + 0.005);
    frontLip.castShadow = true;
    this.dockGroup.add(frontLip);

    const backLip = new THREE.Mesh(frontLipGeo, bronzeMat);
    backLip.position.set(mainBodyCenterX, 0.31, -TERRACE_D * 0.5 + 0.02);
    backLip.castShadow = true;
    this.dockGroup.add(backLip);

    const botTrimGeo = new THREE.BoxGeometry(mainBodyW + 0.02, 0.04, TERRACE_D + 0.04);
    const botTrim = new THREE.Mesh(botTrimGeo, bronzeMat);
    botTrim.position.set(mainBodyCenterX, -0.32, 0);
    this.dockGroup.add(botTrim);

    // 底部前沿石青珐琅细嵌条（极克制地呼应顶栏石青御匾与和玺彩画，将上下 3D 融为一体）
    const azuriteTrimGeo = new RoundedBoxGeometry(mainBodyW - 0.14, 0.03, 0.04, 2, 0.008);
    const azuriteTrim = new THREE.Mesh(azuriteTrimGeo, azuriteEnamelMat);
    azuriteTrim.position.set(mainBodyCenterX, -0.21, TERRACE_D * 0.5 + 0.004);
    this.dockGroup.add(azuriteTrim);
    this.disposables.geometries.push(frontLipGeo, botTrimGeo, azuriteTrimGeo);

    // 左端紫檀鎏金手卷轴柄
    const roller = buildScrollRoller(lacquerMat, bronzeMat, this.disposables.geometries);
    roller.position.set(startX - 0.17, 0.02, 0);
    this.dockGroup.add(roller);

    // 共享键台几何：平顶台面 + 正向朝前铭牌立面
    const daisGeo = new RoundedBoxGeometry(KEY_W, KEY_H, KEY_D, 2, 0.02);
    const labelPlaneGeo = new THREE.PlaneGeometry(KEY_W - 0.06, 0.36);
    const glowBarGeo = new THREE.BoxGeometry(KEY_W - 0.08, 0.032, 0.036);
    const divRibGeo = new THREE.BoxGeometry(0.036, KEY_H + 0.06, KEY_D + 0.04);
    const divFinialGeo = new THREE.SphereGeometry(0.036, 10, 8);
    const badgeGeo = new RoundedBoxGeometry(0.32, 0.24, 0.055, 2, 0.012);
    const badgeFaceGeo = new THREE.PlaneGeometry(0.3, 0.22);
    this.disposables.geometries.push(
      daisGeo,
      labelPlaneGeo,
      glowBarGeo,
      divRibGeo,
      divFinialGeo,
      badgeGeo,
      badgeFaceGeo,
    );

    const addDivider = (x: number) => {
      const rib = new THREE.Mesh(divRibGeo, bronzeMat);
      rib.position.set(x, 0.1, 0);
      rib.castShadow = true;
      rib.receiveShadow = true;
      this.dockGroup.add(rib);

      // 分隔金柱前顶饰以石青宝珠
      const finial = new THREE.Mesh(divFinialGeo, azuriteEnamelMat);
      finial.position.set(x, 0.1 + (KEY_H + 0.06) * 0.5 + 0.012, KEY_D * 0.42);
      this.dockGroup.add(finial);
    };

    const createKeycap = (
      id: HallId | 'map',
      xCenter: number,
      label: string,
      subtitle: string,
      withBadge: boolean,
      withVacancyPip: boolean,
    ) => {
      this.targetMeta.set(id, { label, sublabel: subtitle });

      const group = new THREE.Group();
      const baseY = 0.1;
      group.position.set(xCenter, baseY, 0);
      this.dockGroup.add(group);

      // 扁平顶面阶台底座
      const dais = new THREE.Mesh(daisGeo, lacquerMat);
      dais.castShadow = true;
      dais.receiveShadow = true;
      group.add(dais);

      // 前端正向朝前铭牌（垂直面向屏幕，无透视仰斜）
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 270;
      labelCanvas.height = 108;
      paintFlatLabelCanvas(labelCanvas, label, 'normal');
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      labelTex.anisotropy = maxAniso;
      this.disposables.textures.push(labelTex);

      const labelMat = new THREE.MeshStandardMaterial({
        map: labelTex,
        roughness: 0.44,
        metalness: 0.06,
      });
      this.disposables.materials.push(labelMat);

      const labelMesh = new THREE.Mesh(labelPlaneGeo, labelMat);
      labelMesh.position.set(0, -0.005, KEY_D * 0.5 + 0.008);
      labelMesh.receiveShadow = true;
      group.add(labelMesh);

      // 顶面沿口选中高亮金线
      const frontGlowMat = new THREE.MeshStandardMaterial({
        color: 0xd8b163,
        emissive: 0x000000,
        roughness: 0.25,
        metalness: 0.88,
      });
      this.disposables.materials.push(frontGlowMat);
      const glowBar = new THREE.Mesh(glowBarGeo, frontGlowMat);
      glowBar.position.set(0, KEY_H * 0.5 + 0.006, KEY_D * 0.5 - 0.01);
      group.add(glowBar);

      // 平台顶部：矗立真实 3D 微缩雕塑器物图标
      const iconGroup = build3DHallIcon(
        id as DockEmblemId,
        iconPalette,
        this.disposables.geometries,
      );
      iconGroup.position.set(0, KEY_H * 0.5, -0.02);
      iconGroup.scale.setScalar(1.1);
      group.add(iconGroup);

      // 交互热区包围盒覆盖整块台面 + 上方 3D 雕塑图标
      this.hitTargetDefs.push({
        id,
        object: group,
        minX: -KEY_W * 0.5,
        maxX: KEY_W * 0.5,
        minY: -KEY_H * 0.5,
        maxY: KEY_H * 0.5 + 0.78,
        minZ: -KEY_D * 0.5,
        maxZ: KEY_D * 0.5 + 0.05,
      });

      // 右上角正向朝前朱印角标
      let badgeGroup: THREE.Group | null = null;
      let badgeCanvas: HTMLCanvasElement | null = null;
      let badgeTex: THREE.CanvasTexture | null = null;
      if (withBadge) {
        badgeGroup = new THREE.Group();
        badgeGroup.position.set(KEY_W * 0.34, KEY_H * 0.5 + 0.02, KEY_D * 0.5 + 0.032);
        badgeGroup.visible = false;
        const bBody = new THREE.Mesh(badgeGeo, bronzeMat);
        bBody.castShadow = true;
        badgeGroup.add(bBody);

        badgeCanvas = document.createElement('canvas');
        badgeCanvas.width = 128;
        badgeCanvas.height = 96;
        badgeTex = new THREE.CanvasTexture(badgeCanvas);
        badgeTex.colorSpace = THREE.SRGBColorSpace;
        badgeTex.anisotropy = maxAniso;
        this.disposables.textures.push(badgeTex);

        const bMat = new THREE.MeshStandardMaterial({
          map: badgeTex,
          roughness: 0.38,
          metalness: 0.05,
        });
        this.disposables.materials.push(bMat);
        const bFace = new THREE.Mesh(badgeFaceGeo, bMat);
        bFace.position.z = 0.03;
        badgeGroup.add(bFace);
        group.add(badgeGroup);
      }

      // 宣政殿左上角正向朝前「缺N」独立可点角标
      let vacancyGroup: THREE.Group | null = null;
      let vacancyCanvas: HTMLCanvasElement | null = null;
      let vacancyTex: THREE.CanvasTexture | null = null;
      if (withVacancyPip) {
        vacancyGroup = new THREE.Group();
        vacancyGroup.position.set(-KEY_W * 0.33, KEY_H * 0.5 + 0.02, KEY_D * 0.5 + 0.036);
        vacancyGroup.visible = false;
        const vBody = new THREE.Mesh(badgeGeo, bronzeMat);
        vBody.castShadow = true;
        vacancyGroup.add(vBody);

        vacancyCanvas = document.createElement('canvas');
        vacancyCanvas.width = 128;
        vacancyCanvas.height = 96;
        vacancyTex = new THREE.CanvasTexture(vacancyCanvas);
        vacancyTex.colorSpace = THREE.SRGBColorSpace;
        vacancyTex.anisotropy = maxAniso;
        this.disposables.textures.push(vacancyTex);

        const vMat = new THREE.MeshStandardMaterial({
          map: vacancyTex,
          roughness: 0.36,
          metalness: 0.08,
        });
        this.disposables.materials.push(vMat);
        const vFace = new THREE.Mesh(badgeFaceGeo, vMat);
        vFace.position.z = 0.03;
        vacancyGroup.add(vFace);
        group.add(vacancyGroup);

        this.hitTargetDefs.push({
          id: 'vacancies:xuanzheng',
          object: vacancyGroup,
          minX: -0.22,
          maxX: 0.22,
          minY: -0.18,
          maxY: 0.18,
          minZ: -0.06,
          maxZ: 0.08,
          priority: 20,
        });
      }

      this.keycaps.set(id, {
        id,
        group,
        iconGroup,
        labelCanvas,
        labelTex,
        frontGlowMat,
        currentStateKey: '',
        baseY,
        offsetY: 0,
        iconScale: 1,
        badgeGroup,
        badgeCanvas,
        badgeTex,
        badgeStateKey: '',
        vacancyGroup,
        vacancyCanvas,
        vacancyTex,
        vacancyStateKey: '',
      });
    };

    let cursorX = startX + padLeft;
    createKeycap(
      'map',
      cursorX + KEY_W * 0.5,
      '舆图',
      '九州舆图 · 疆域版籍与边防战守',
      false,
      false,
    );
    cursorX += KEY_W;

    addDivider(cursorX + DIV_GAP * 0.5);
    cursorX += DIV_GAP;

    NAV_GROUPS.forEach((groupHalls, gi) => {
      if (gi > 0) {
        addDivider(cursorX + DIV_GAP * 0.5);
        cursorX += DIV_GAP;
      }
      groupHalls.forEach((hid, hi) => {
        if (hi > 0) cursorX += KEY_GAP;
        const meta = HALL_META[hid];
        createKeycap(
          hid,
          cursorX + KEY_W * 0.5,
          meta.name,
          meta.subtitle,
          true,
          hid === 'xuanzheng',
        );
        cursorX += KEY_W;
      });
    });

    // 最右端：「结束本季」紧凑朱红御漆台座（横向缩短、无箭头居中匾面，平顶立高精细 3D 盘龙玉玺；政况已移至顶栏御匾右侧）
    const advanceX = startX + mainBodyW + advanceGap + ADVANCE_W * 0.5;
    this.targetMeta.set('advance', {
      label: '结束本季',
      sublabel: '盖印推进至下一季',
    });

    this.advanceGroup = new THREE.Group();
    this.advanceGroup.position.set(advanceX, 0.02, 0);
    this.dockGroup.add(this.advanceGroup);

    const advBodyGeo = new RoundedBoxGeometry(ADVANCE_W, TERRACE_H, TERRACE_D + 0.02, 3, 0.032);
    const advBody = new THREE.Mesh(advBodyGeo, vermilionMat);
    advBody.castShadow = true;
    advBody.receiveShadow = true;
    this.advanceGroup.add(advBody);

    const advRimGeo = new RoundedBoxGeometry(ADVANCE_W + 0.06, 0.068, 0.085, 2, 0.016);
    const advFrontRim = new THREE.Mesh(advRimGeo, bronzeMat);
    advFrontRim.position.set(0, TERRACE_H * 0.5 - 0.01, TERRACE_D * 0.5 + 0.02);
    advFrontRim.castShadow = true;
    this.advanceGroup.add(advFrontRim);

    const advBackRim = new THREE.Mesh(advRimGeo, bronzeMat);
    advBackRim.position.set(0, TERRACE_H * 0.5 + 0.02, -TERRACE_D * 0.5 - 0.02);
    advBackRim.castShadow = true;
    this.advanceGroup.add(advBackRim);

    // 正向朝前朱漆匾面居中展示「结束本季」（无箭头）
    this.advanceCanvas = document.createElement('canvas');
    this.advanceCanvas.width = 480;
    this.advanceCanvas.height = 132;
    this.advanceTex = new THREE.CanvasTexture(this.advanceCanvas);
    this.advanceTex.colorSpace = THREE.SRGBColorSpace;
    this.advanceTex.anisotropy = maxAniso;
    this.disposables.textures.push(this.advanceTex);

    this.advanceMat = new THREE.MeshStandardMaterial({
      map: this.advanceTex,
      roughness: 0.34,
      metalness: 0.1,
      emissive: 0x000000,
      emissiveIntensity: 0.2,
    });
    const advFaceGeo = new THREE.PlaneGeometry(ADVANCE_W - 0.08, 0.48);
    const advFace = new THREE.Mesh(advFaceGeo, this.advanceMat);
    advFace.position.set(0, -0.02, TERRACE_D * 0.5 + 0.02);
    advFace.receiveShadow = true;
    this.advanceGroup.add(advFace);

    // 平顶台面中央：朱砂印泥座 + 高精细真 3D 雕塑盘龙玉玺
    const sealStation = new THREE.Group();
    sealStation.position.set(0, TERRACE_H * 0.5 + 0.01, -0.02);
    this.advanceGroup.add(sealStation);

    const padFrameGeo = new RoundedBoxGeometry(1.04, 0.075, 0.94, 2, 0.018);
    const padFrame = new THREE.Mesh(padFrameGeo, bronzeMat);
    padFrame.position.y = 0.035;
    padFrame.castShadow = true;
    padFrame.receiveShadow = true;
    sealStation.add(padFrame);

    const padGeo = new THREE.BoxGeometry(0.9, 0.045, 0.8);
    const padMesh = new THREE.Mesh(padGeo, inkpadMat);
    padMesh.position.y = 0.068;
    padMesh.receiveShadow = true;
    sealStation.add(padMesh);

    const shadowDiscGeo = new THREE.PlaneGeometry(1.02, 0.92);
    this.sealShadowMat = new THREE.MeshBasicMaterial({
      map: shadowDiscTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.sealShadowMesh = new THREE.Mesh(shadowDiscGeo, this.sealShadowMat);
    this.sealShadowMesh.rotation.x = -Math.PI / 2;
    this.sealShadowMesh.position.y = 0.094;
    sealStation.add(this.sealShadowMesh);

    const ringGeo = new THREE.RingGeometry(0.38, 0.56, 32);
    this.impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xfad282,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.impactRing = new THREE.Mesh(ringGeo, this.impactRingMat);
    this.impactRing.rotation.x = -Math.PI / 2;
    this.impactRing.position.y = 0.098;
    sealStation.add(this.impactRing);

    const dragonSeal = build3DImperialDragonSeal(
      sealJadeMat,
      sealJadeDarkMat,
      sealInscMat,
      bronzeBrightMat,
      vermilionMat,
      this.disposables.geometries,
    );
    this.sealPivot = new THREE.Group();
    this.sealPivot.position.set(0, 0.25, 0);
    this.sealPivot.rotation.y = 0.34;
    this.sealPivot.scale.setScalar(0.94);
    this.sealPivot.add(dragonSeal);
    sealStation.add(this.sealPivot);

    this.hitTargetDefs.push({
      id: 'advance',
      object: this.advanceGroup,
      minX: -ADVANCE_W * 0.5,
      maxX: ADVANCE_W * 0.5,
      minY: -TERRACE_H * 0.5,
      maxY: TERRACE_H * 0.5 + 1.15,
      minZ: -TERRACE_D * 0.5,
      maxZ: TERRACE_D * 0.5 + 0.05,
    });

    this.disposables.geometries.push(
      advBodyGeo,
      advRimGeo,
      advFaceGeo,
      padFrameGeo,
      padGeo,
      shadowDiscGeo,
      ringGeo,
    );
    this.disposables.materials.push(this.advanceMat, this.sealShadowMat, this.impactRingMat);

    // 平台下柔和投影面
    if (!this.isSoftwareGl) {
      const groundGeo = new THREE.PlaneGeometry(this.totalWidth + 6, 6);
      const ground = new THREE.Mesh(groundGeo, shadowCatcherMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(0.8, -TERRACE_H * 0.5 - 0.25, 0);
      ground.receiveShadow = true;
      this.scene.add(ground);
      this.disposables.geometries.push(groundGeo);
    }
  }

  public updateState(snapshot: Dock3DSnapshot, forceRepaint = false): void {
    const prevVac = this.snapshot.longVacancies;
    this.snapshot = snapshot;
    const hoverOrFocus = this.focusedTarget ?? this.hoveredTarget;

    const refreshCap = (entry: KeycapEntry) => {
      const isActive =
        entry.id === 'map'
          ? snapshot.mapOpen
          : !snapshot.mapOpen && snapshot.activeHall === entry.id;
      const isHover = hoverOrFocus === entry.id;
      const visualState: KeycapVisualState = isActive ? 'active' : isHover ? 'hover' : 'normal';
      const label = entry.id === 'map' ? '舆图' : HALL_META[entry.id].name;
      const key = `${visualState}|${label}`;
      if (forceRepaint || entry.currentStateKey !== key) {
        entry.currentStateKey = key;
        paintFlatLabelCanvas(entry.labelCanvas, label, visualState);
        entry.labelTex.needsUpdate = true;
        entry.frontGlowMat.emissive.setHex(
          isActive ? 0xe0a83e : isHover ? 0x8a6120 : 0x000000,
        );
        entry.frontGlowMat.emissiveIntensity = isActive ? 0.6 : isHover ? 0.38 : 0;
      }

      if (entry.id !== 'map' && entry.badgeGroup && entry.badgeCanvas && entry.badgeTex) {
        const badgeText = makeBadgeLabel(
          entry.id,
          snapshot.hallBadges,
          snapshot.activeDisasterCount,
        );
        if (badgeText) {
          const bKey = `${badgeText}|${isActive ? 1 : 0}`;
          if (forceRepaint || entry.badgeStateKey !== bKey) {
            entry.badgeStateKey = bKey;
            paintBadgeCanvas(entry.badgeCanvas, badgeText, 'todo' as BadgeVariant, isActive);
            entry.badgeTex.needsUpdate = true;
          }
          entry.badgeGroup.visible = true;
        } else {
          entry.badgeGroup.visible = false;
        }
      }

      if (entry.id === 'xuanzheng' && entry.vacancyGroup && entry.vacancyCanvas && entry.vacancyTex) {
        if (snapshot.longVacancies > 0) {
          const vText = `缺${snapshot.longVacancies}`;
          const vHover = hoverOrFocus === 'vacancies:xuanzheng';
          const vKey = `${vText}|${isActive ? 1 : 0}|${vHover ? 1 : 0}`;
          if (forceRepaint || entry.vacancyStateKey !== vKey) {
            entry.vacancyStateKey = vKey;
            paintBadgeCanvas(entry.vacancyCanvas, vText, 'vacancy', isActive);
            entry.vacancyTex.needsUpdate = true;
          }
          entry.vacancyGroup.scale.setScalar(vHover ? 1.14 : 1.0);
          entry.vacancyGroup.visible = true;
          this.targetMeta.set('vacancies:xuanzheng', {
            label: `${snapshot.longVacancies} 个官位久缺`,
            sublabel: '点击直达宣政殿·铨政缺阙台',
          });
        } else {
          entry.vacancyGroup.visible = false;
        }
      }
    };

    this.keycaps.forEach(refreshCap);

    const advHovered = !snapshot.advanceDisabled && hoverOrFocus === 'advance';
    if (advHovered && !this.sealWasHovered) {
      this.impactProgress = 0;
    }
    this.sealWasHovered = advHovered;

    const disabledReasonText = snapshot.advanceDisabled
      ? (snapshot.advanceDisabledReason ?? '请先完成当前演练指引')
      : '';
    const aKey = `${advHovered ? 1 : 0}|${snapshot.advanceDisabled ? 1 : 0}|${disabledReasonText}`;
    if (forceRepaint || this.advanceStateKey !== aKey) {
      this.advanceStateKey = aKey;
      paintAdvanceFaceCanvas(this.advanceCanvas, advHovered, snapshot.advanceDisabled);
      this.advanceTex.needsUpdate = true;
      this.advanceMat.emissive.setHex(advHovered ? 0x5c1414 : 0x000000);
      this.targetMeta.set('advance', {
        label: '结束本季',
        sublabel: snapshot.advanceDisabled ? disabledReasonText : '盖印结束本季，推进至下一季',
      });
    }

    if (prevVac !== snapshot.longVacancies) {
      this.emitProjectedLayout();
    }

    if (!snapshot.hidden) {
      this.requestRender();
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setHoveredTarget(targetId: Dock3DTargetId | null): void {
    if (this.hoveredTarget === targetId) return;
    this.hoveredTarget = targetId;
    this.updateState(this.snapshot, false);
  }

  public setPressedTarget(targetId: Dock3DTargetId | null): void {
    this.pressedTarget = targetId;
    if (targetId === 'advance' && !this.snapshot.advanceDisabled) {
      this.stampClickPulse = 1;
      this.impactProgress = 0;
    }
    this.requestRender();
  }

  public setFocusedTarget(targetId: Dock3DTargetId | null): void {
    if (this.focusedTarget === targetId) return;
    this.focusedTarget = targetId;
    this.updateState(this.snapshot, false);
  }

  public setPointerParallax(nx: number, ny: number): void {
    this.pointerParallaxX = THREE.MathUtils.clamp(nx, -1, 1) * 0.25;
    this.pointerParallaxY = THREE.MathUtils.clamp(ny, -1, 1) * 0.08;
    this.requestRender();
  }

  public triggerStampPulse(): void {
    if (this.snapshot.advanceDisabled) return;
    this.stampClickPulse = 1;
    this.impactProgress = 0;
    this.requestRender();
  }

  public refreshFonts(): void {
    if (this.disposed) return;
    this.updateState(this.snapshot, true);
  }

  private emitProjectedLayout(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const savedRotX = this.dockGroup.rotation.x;
    const savedRotY = this.dockGroup.rotation.y;
    this.dockGroup.rotation.set(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.dockGroup.updateMatrixWorld(true);

    const boxes: ProjectedHitBox[] = [];
    for (const def of this.hitTargetDefs) {
      if (def.id === 'vacancies:xuanzheng' && this.snapshot.longVacancies <= 0) continue;
      let minSX = Infinity;
      let maxSX = -Infinity;
      let minSY = Infinity;
      let maxSY = -Infinity;

      const xs = [def.minX, def.maxX];
      const ys = [def.minY, def.maxY];
      const zs = [def.minZ, def.maxZ];
      for (const lx of xs) {
        for (const ly of ys) {
          for (const lz of zs) {
            _projVec.set(lx, ly, lz);
            def.object.localToWorld(_projVec);
            _projVec.project(this.camera);
            const sx = (_projVec.x * 0.5 + 0.5) * width;
            const sy = (-_projVec.y * 0.5 + 0.5) * height;
            if (sx < minSX) minSX = sx;
            if (sx > maxSX) maxSX = sx;
            if (sy < minSY) minSY = sy;
            if (sy > maxSY) maxSY = sy;
          }
        }
      }

      const meta = this.targetMeta.get(def.id);
      boxes.push({
        id: def.id,
        left: minSX,
        top: minSY,
        width: Math.max(18, maxSX - minSX),
        height: Math.max(18, maxSY - minSY),
        label: meta?.label ?? def.id,
        sublabel: meta?.sublabel ?? null,
        priority: def.priority,
      });
    }

    this.dockGroup.rotation.x = savedRotX;
    this.dockGroup.rotation.y = savedRotY;
    this.dockGroup.updateMatrixWorld(true);

    this.callbacks.onLayoutChange(boxes);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 1 : 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // 近正交低俯仰角（约 14°）：文字正向清晰平直，同时稳健托出顶面平放平台上的 3D 器物与盘龙玉玺
    const vHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const aspect = Math.max(1.2, width / height);
    const dForWidth = (this.totalWidth * 0.515) / (vHalf * aspect);
    const dForHeight = (this.totalHeight * 0.56) / vHalf;
    const dist = Math.max(dForWidth, dForHeight);
    this.camera.position.set(0, dist * 0.24, dist * 0.97);
    this.camera.lookAt(0, 0.16, 0.0);

    this.emitProjectedLayout();
    this.requestRender();
  }

  private requestRender(): void {
    if (this.disposed || this.rafId !== null || this.snapshot.hidden) return;
    this.rafId = requestAnimationFrame(this.renderFrame);
  }

  private afterDraw(): void {
    if (!this.isSoftwareGl) return;
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext)) return;
    if (this.pendingFence) {
      gl.deleteSync(this.pendingFence);
      this.pendingFence = null;
    }
    this.pendingFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }

  private canDrawNextFrame(): boolean {
    if (!this.isSoftwareGl || !this.pendingFence) return true;
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext)) return true;
    const status = gl.clientWaitSync(this.pendingFence, 0, 0);
    if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
      gl.deleteSync(this.pendingFence);
      this.pendingFence = null;
      return true;
    }
    return false;
  }

  private renderFrame = (nowMs: number): void => {
    this.rafId = null;
    if (this.disposed || this.snapshot.hidden) return;

    if (!this.canDrawNextFrame()) {
      this.rafId = requestAnimationFrame(this.renderFrame);
      return;
    }

    const dt = this.lastTimeMs > 0 ? Math.min(0.05, (nowMs - this.lastTimeMs) / 1000) : 0.016;
    this.lastTimeMs = nowMs;
    this.elapsedSec += dt;

    let needsMore = false;
    const hoverOrFocus = this.focusedTarget ?? this.hoveredTarget;

    // 1) 极轻柔御案视差阻尼（保持正向文字不歪斜）
    this.camParallaxX = THREE.MathUtils.damp(this.camParallaxX, this.pointerParallaxX, 6, dt);
    this.camParallaxY = THREE.MathUtils.damp(this.camParallaxY, this.pointerParallaxY, 6, dt);
    this.dockGroup.rotation.y = this.camParallaxX * 0.018;
    this.dockGroup.rotation.x = -this.camParallaxY * 0.014;
    if (
      Math.abs(this.camParallaxX - this.pointerParallaxX) > 0.002 ||
      Math.abs(this.camParallaxY - this.pointerParallaxY) > 0.002
    ) {
      needsMore = true;
    }

    // 2) 各扁平键台升降 & 3D 器物微缩放动效
    this.keycaps.forEach((entry) => {
      const isActive =
        entry.id === 'map'
          ? this.snapshot.mapOpen
          : !this.snapshot.mapOpen && this.snapshot.activeHall === entry.id;
      const isHover = hoverOrFocus === entry.id;
      const isPressed = this.pressedTarget === entry.id;

      const targetY = isPressed ? -0.04 : isActive ? 0.065 : isHover ? 0.045 : 0;
      const targetScale = isPressed ? 0.96 : isActive ? 1.14 : isHover ? 1.11 : 1.04;

      entry.offsetY = THREE.MathUtils.damp(entry.offsetY, targetY, 16, dt);
      entry.iconScale = THREE.MathUtils.damp(entry.iconScale, targetScale, 14, dt);
      entry.group.position.y = entry.baseY + entry.offsetY;
      entry.iconGroup.scale.setScalar(entry.iconScale);

      if (
        Math.abs(entry.offsetY - targetY) > 0.001 ||
        Math.abs(entry.iconScale - targetScale) > 0.002
      ) {
        needsMore = true;
      }
    });

    // 3) 「结束本季」台座与真 3D 盘龙玉玺落印物理
    const advPressed = this.pressedTarget === 'advance' && !this.snapshot.advanceDisabled;
    const advHover = hoverOrFocus === 'advance' && !this.snapshot.advanceDisabled;
    const advTargetY = advPressed ? -0.032 : advHover ? 0.035 : 0;
    this.advanceOffsetY = THREE.MathUtils.damp(this.advanceOffsetY, advTargetY, 16, dt);
    this.advanceGroup.position.y = 0.02 + this.advanceOffsetY;
    if (Math.abs(this.advanceOffsetY - advTargetY) > 0.001) needsMore = true;

    if (this.stampClickPulse > 0) {
      this.stampClickPulse = Math.max(0, this.stampClickPulse - dt * 3.8);
      needsMore = true;
    }

    const idleBob = this.snapshot.advanceDisabled ? 0 : Math.sin(this.elapsedSec * 2.0) * 0.022;
    const targetSealY =
      advPressed || this.stampClickPulse > 0.35 ? 0.088 : advHover ? 0.095 : 0.25 + idleBob;
    const targetSealTilt =
      advPressed || advHover ? 0 : -0.035 + Math.sin(this.elapsedSec * 1.4) * 0.012;
    const targetSealScale = advPressed ? 0.90 : advHover ? 0.93 : 0.94;

    this.sealCurrentY = THREE.MathUtils.damp(this.sealCurrentY, targetSealY, 15, dt);
    this.sealCurrentTilt = THREE.MathUtils.damp(this.sealCurrentTilt, targetSealTilt, 12, dt);
    this.sealCurrentScale = THREE.MathUtils.damp(this.sealCurrentScale, targetSealScale, 14, dt);

    this.sealPivot.position.y = this.sealCurrentY;
    this.sealPivot.rotation.z = this.sealCurrentTilt;
    this.sealPivot.scale.set(
      this.sealCurrentScale,
      advPressed ? this.sealCurrentScale * 0.94 : this.sealCurrentScale,
      this.sealCurrentScale,
    );

    const hRatio = THREE.MathUtils.clamp((this.sealCurrentY - 0.088) / 0.22, 0, 1);
    const shScale = 0.88 + hRatio * 0.24;
    this.sealShadowMesh.scale.set(shScale, shScale, 1);
    this.sealShadowMat.opacity = 0.94 - hRatio * 0.4;

    if (this.impactProgress < 1) {
      this.impactProgress = Math.min(1, this.impactProgress + dt * 2.2);
      const easeOut = 1 - Math.pow(1 - this.impactProgress, 3);
      const s = 0.72 + easeOut * 1.15;
      this.impactRing.scale.set(s, s, 1);
      this.impactRingMat.opacity = (1 - easeOut) * 0.88;
      needsMore = true;
    } else if (this.impactRingMat.opacity > 0) {
      this.impactRingMat.opacity = 0;
    }

    this.renderer.render(this.scene, this.camera);
    this.afterDraw();

    const wantAmbientBreath = !this.isSoftwareGl && !this.snapshot.hidden && !this.snapshot.advanceDisabled;
    if (needsMore || wantAmbientBreath) {
      this.rafId = requestAnimationFrame(this.renderFrame);
    }
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    const el = this.renderer?.domElement;
    if (el) {
      el.removeEventListener('webglcontextlost', this.contextLostHandler);
      el.removeEventListener('webglcontextrestored', this.contextRestoredHandler);
      if (el.parentNode) el.parentNode.removeChild(el);
    }

    if (this.pendingFence && this.renderer) {
      const gl = this.renderer.getContext();
      if (gl instanceof WebGL2RenderingContext) {
        gl.deleteSync(this.pendingFence);
      }
      this.pendingFence = null;
    }

    this.pbrMaps.forEach((m) => m.dispose());
    this.pbrMaps = [];
    this.extraDisposers.forEach((fn) => fn());
    this.extraDisposers = [];
    this.disposables.geometries.forEach((g) => g.dispose());
    this.disposables.materials.forEach((m) => m.dispose());
    this.disposables.textures.forEach((t) => t.dispose());
    this.envRenderTarget?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer?.dispose();
  }
}

export const DOCK3D_ORDERED_HALLS: HallId[] = ALL_HALLS;
