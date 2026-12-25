import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createBronzeMaps,
  createGildedBronzeMaps,
  type PbrMapSet,
} from '../dock3d/dock3dTextures';
import {
  createArchPolychromeMap,
  createCeladonRafterMaps,
  createEavesWoodMaps,
  createPlaqueFrameLacquerMaps,
  createRafterCapTexture,
  createSoffitLacquerMaps,
  paintPlaqueCalligraphyMaps,
} from './topbar3dTextures';

export interface TopBar3DCallbacks {
  onWebGLFailed: () => void;
}

export interface TopBar3DOptions {
  title: string;
  showPlaque: boolean;
}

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

/**
 * 构建 3D 宫殿五块拼装「开口向前」竖式华带斗匾（严格参照太和殿 / 隆宗门实景形制）：
 * - 块 1（中央深凹竖匾心）：位于敞口盒底的实木石青群青蓝漆底板，配细鎏金内框与竖排贴金浮雕大楷字；
 * - 块 2~5（上华盖板 / 下云托板 / 左华带垂足板 / 右华带垂足板）：四块彼此独立、具有真实木板厚度与立体体积
 *   （PLANK_THICK = 0.22 + 倒角）的宫廷朱红雕漆厚板，自匾心四沿向外前倾约 37°（TILT = 0.64 rad），
 *   严密围合出「开口向前」的覆斗式立体盒腔；四角配厚重鎏金斜拼榫梁，四边浮雕连续金线云卷与如意卷涡，
 *   上板展双云飞翼，左右板下延双云垂足。
 */
function buildSculptedPlaque(
  frameLacquerMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  boardMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const root = new THREE.Group();
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // 中央竖式匾心尺寸（宽高比 0.68:1，贴合太和殿 / 隆宗门竖匾比例）
  const HBW = 0.72; // 宽 1.44
  const HBH = 1.06; // 高 2.12

  // 四块外敞厚板的前倾角与木板实体厚度
  const TILT = 0.64; // ~36.7°，形成鲜明的「开口向前立体盒」敞口坡度
  const C = Math.cos(TILT);
  const S = Math.sin(TILT);
  const UM = 0.36; // 斜面主框宽度
  const DX = UM * C; // 投影外扩宽度（保证四块倾板在 3D 空间四角斜拼严丝合缝）
  const PLANK_THICK = 0.22; // 四块独立边框真实的厚木板体积厚度

  const plankOpts: THREE.ExtrudeGeometryOptions = {
    depth: PLANK_THICK,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: 18,
  };

  // 将任意雕花木板挤出为厚实体，且正面齐平局部 z=0、厚度实体向后延展至 -PLANK_THICK
  const createThickPlankMesh = (shape: THREE.Shape): THREE.Mesh => {
    const geo = new THREE.ExtrudeGeometry(shape, plankOpts);
    geo.translate(0, 0, -PLANK_THICK);
    track(geo);
    const mesh = new THREE.Mesh(geo, frameLacquerMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // 沿曲线铺设表面凸起鎏金云纹浮脊线
  const addGoldRibbon = (
    parent: THREE.Object3D,
    pts: Array<[number, number]>,
    z: number,
    radius = 0.021,
    segments = 36,
  ): void => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([x, y]) => new THREE.Vector3(x, y, z)),
    );
    const mesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(curve, segments, radius, 8, false)),
      goldMat,
    );
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
  };

  // 在雕花云头角隅添置立体鎏金如意螺旋卷涡
  const addGoldVolute = (
    parent: THREE.Object3D,
    cx: number,
    cy: number,
    z: number,
    maxR: number,
    flipX: 1 | -1,
    flipY: 1 | -1,
  ): void => {
    const pts: THREE.Vector3[] = [];
    const turns = 1.28;
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 2 * turns;
      const r = maxR * (1 - t * 0.72);
      pts.push(
        new THREE.Vector3(
          cx + Math.cos(angle) * r * flipX,
          cy + Math.sin(angle) * r * flipY,
          z + t * 0.006,
        ),
      );
    }
    const mesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.014, 6, false)),
      goldMat,
    );
    parent.add(mesh);
  };

  // ==================== 块 1：深凹于盒腔底部的独立竖式匾心底板 ====================
  const centerBlock = new THREE.Group();
  centerBlock.name = 'plaque_center_board';

  // 厚实匾心主背板（实木底匣，严封四面倾板之后）
  const backSlab = new THREE.Mesh(
    track(new RoundedBoxGeometry(HBW * 2 + 0.16, HBH * 2 + 0.16, 0.22, 2, 0.018)),
    frameLacquerMat,
  );
  backSlab.position.set(0, 0, -0.115);
  backSlab.castShadow = true;
  backSlab.receiveShadow = true;
  centerBlock.add(backSlab);

  // 宫廷石青蓝大漆匾面 + 竖排泥金浮雕大楷字（坐落于 z=0 盒底，自然承接上、左倾壁投影）
  const boardFace = new THREE.Mesh(track(new THREE.PlaneGeometry(HBW * 2, HBH * 2)), boardMat);
  boardFace.position.set(0, 0, 0.004);
  boardFace.receiveShadow = true;
  centerBlock.add(boardFace);

  // 匾心四沿独立细鎏金内框线（贴合太和殿 / 隆宗门蓝底金框）
  const innerFrameH = track(new THREE.BoxGeometry(HBW * 2 + 0.06, 0.044, 0.042));
  const innerFrameV = track(new THREE.BoxGeometry(0.044, HBH * 2 + 0.06, 0.042));
  for (const sy of [-1, 1]) {
    const bar = new THREE.Mesh(innerFrameH, goldMat);
    bar.position.set(0, sy * (HBH + 0.012), 0.016);
    bar.receiveShadow = true;
    centerBlock.add(bar);
  }
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(innerFrameV, goldMat);
    bar.position.set(sx * (HBW + 0.012), 0, 0.016);
    bar.receiveShadow = true;
    centerBlock.add(bar);
  }
  root.add(centerBlock);

  // ==================== 块 2：上华盖云翼厚板（前倾上敞，带双侧展翅云耳） ====================
  const topBlock = new THREE.Group();
  topBlock.name = 'plaque_top_board';
  topBlock.position.set(0, HBH, 0);
  topBlock.rotation.x = TILT; // 上沿向前上方外敞

  const xM = HBW + DX; // ~1.009
  const wingX = xM + 0.44; // 顶部左右大幅展翅云耳（贴合太和殿 / 隆宗门华盖外翼）
  const topShape = new THREE.Shape();
  topShape.moveTo(-HBW, 0);
  topShape.lineTo(HBW, 0);
  topShape.lineTo(xM, UM);
  // 右翼云耳
  topShape.bezierCurveTo(xM + 0.22, UM - 0.03, wingX + 0.06, UM + 0.06, wingX, UM + 0.2);
  topShape.bezierCurveTo(wingX - 0.06, UM + 0.32, xM + 0.16, UM + 0.34, xM - 0.02, UM + 0.22);
  // 右肩卷云
  topShape.bezierCurveTo(0.84, UM + 0.3, 0.64, UM + 0.34, 0.48, UM + 0.22);
  // 正中主华盖大云顶
  topShape.bezierCurveTo(0.32, UM + 0.36, 0.14, UM + 0.41, 0, UM + 0.41);
  topShape.bezierCurveTo(-0.14, UM + 0.41, -0.32, UM + 0.36, -0.48, UM + 0.22);
  // 左肩卷云
  topShape.bezierCurveTo(-0.64, UM + 0.34, -0.84, UM + 0.3, -xM + 0.02, UM + 0.22);
  // 左翼云耳
  topShape.bezierCurveTo(-xM - 0.16, UM + 0.34, -wingX + 0.06, UM + 0.32, -wingX, UM + 0.2);
  topShape.bezierCurveTo(-wingX - 0.06, UM + 0.06, -xM - 0.22, UM - 0.03, -xM, UM);
  topShape.lineTo(-HBW, 0);
  topShape.closePath();

  topBlock.add(createThickPlankMesh(topShape));

  // 上华盖正面连续鎏金云纹浮脊线与肩部卷涡
  addGoldRibbon(
    topBlock,
    [
      [-xM - 0.12, UM + 0.06],
      [-wingX + 0.08, UM + 0.15],
      [-xM - 0.04, UM + 0.24],
      [-0.72, UM + 0.25],
      [-0.46, UM + 0.18],
      [-0.22, UM + 0.31],
      [0, UM + 0.34],
      [0.22, UM + 0.31],
      [0.46, UM + 0.18],
      [0.72, UM + 0.25],
      [xM + 0.04, UM + 0.24],
      [wingX - 0.08, UM + 0.15],
      [xM + 0.12, UM + 0.06],
    ],
    0.03,
    0.021,
    48,
  );
  addGoldVolute(topBlock, -0.5, UM + 0.14, 0.03, 0.078, -1, 1);
  addGoldVolute(topBlock, 0.5, UM + 0.14, 0.03, 0.078, 1, 1);
  root.add(topBlock);

  // ==================== 块 3：下雕云托板厚板（前倾下敞，面朝上方承接暖光） ====================
  const bottomBlock = new THREE.Group();
  bottomBlock.name = 'plaque_bottom_board';
  bottomBlock.position.set(0, -HBH, 0);
  bottomBlock.rotation.x = -TILT; // 下沿向前下方外敞，内面朝上迎光

  const botShape = new THREE.Shape();
  botShape.moveTo(HBW, 0);
  botShape.lineTo(-HBW, 0);
  botShape.lineTo(-xM, -UM);
  // 下沿三瓣如意卷云托边（严格 CCW：自左向右）
  botShape.bezierCurveTo(-0.82, -UM - 0.17, -0.56, -UM - 0.18, -0.4, -UM - 0.08);
  botShape.bezierCurveTo(-0.24, -UM - 0.24, -0.1, -UM - 0.27, 0, -UM - 0.27);
  botShape.bezierCurveTo(0.1, -UM - 0.27, 0.24, -UM - 0.24, 0.4, -UM - 0.08);
  botShape.bezierCurveTo(0.56, -UM - 0.18, 0.82, -UM - 0.17, xM, -UM);
  botShape.lineTo(HBW, 0);
  botShape.closePath();

  bottomBlock.add(createThickPlankMesh(botShape));
  addGoldRibbon(
    bottomBlock,
    [
      [-xM + 0.06, -UM - 0.02],
      [-0.72, -UM - 0.11],
      [-0.4, -UM - 0.05],
      [-0.18, -UM - 0.19],
      [0, -UM - 0.21],
      [0.18, -UM - 0.19],
      [0.4, -UM - 0.05],
      [0.72, -UM - 0.11],
      [xM - 0.06, -UM - 0.02],
    ],
    0.03,
    0.021,
    36,
  );
  addGoldVolute(bottomBlock, -0.44, -UM - 0.02, 0.03, 0.072, -1, -1);
  addGoldVolute(bottomBlock, 0.44, -UM - 0.02, 0.03, 0.072, 1, -1);
  root.add(bottomBlock);

  // ==================== 块 4 & 块 5：左 / 右华带雕云厚板（前倾外敞 + 下延双云垂足） ====================
  const yM = HBH + DX; // ~1.349

  const buildSidePlank = (sign: -1 | 1): THREE.Group => {
    const side = new THREE.Group();
    side.name = sign < 0 ? 'plaque_left_board' : 'plaque_right_board';
    side.position.set(sign * HBW, 0, 0);
    // 左板绕 Y 正转使左外沿前倾；右板绕 Y 反转使右外沿前倾
    side.rotation.y = sign < 0 ? TILT : -TILT;

    const s = new THREE.Shape();
    const uOut = sign * UM;
    const ear = sign * (UM + 0.12);
    const waist = sign * (UM + 0.02);
    const belly = sign * (UM + 0.25);

    if (sign < 0) {
      // 左板：严格 CCW（右沿上行 → 上斜口 → 左外沿下行 → 下斜口）
      s.moveTo(0, -HBH);
      s.lineTo(0, HBH);
      s.lineTo(uOut, yM);
      s.bezierCurveTo(ear, HBH + 0.16, ear, HBH - 0.08, waist, 0.72);
      s.bezierCurveTo(belly, 0.56, belly + sign * 0.04, 0.16, belly + sign * 0.02, 0);
      s.bezierCurveTo(belly + sign * 0.04, -0.16, belly, -0.56, waist, -0.72);
      s.bezierCurveTo(ear, -HBH + 0.08, ear, -HBH - 0.16, uOut, -yM);
      s.lineTo(0, -HBH);
      s.closePath();
    } else {
      // 右板：严格 CCW（左沿下行 → 下斜口 → 右外沿上行 → 上斜口）
      s.moveTo(0, HBH);
      s.lineTo(0, -HBH);
      s.lineTo(uOut, -yM);
      s.bezierCurveTo(ear, -HBH - 0.16, ear, -HBH + 0.08, waist, -0.72);
      s.bezierCurveTo(belly, -0.56, belly + sign * 0.04, -0.16, belly + sign * 0.02, 0);
      s.bezierCurveTo(belly + sign * 0.04, 0.16, belly, 0.56, waist, 0.72);
      s.bezierCurveTo(ear, HBH - 0.08, ear, HBH + 0.16, uOut, yM);
      s.lineTo(0, HBH);
      s.closePath();
    }

    side.add(createThickPlankMesh(s));

    // 侧板外沿连续鎏金云带浮脊与上下角隅云卷
    addGoldRibbon(
      side,
      [
        [sign * (UM - 0.02), yM - 0.1],
        [sign * (UM + 0.06), HBH + 0.02],
        [sign * (UM - 0.01), 0.72],
        [sign * (UM + 0.17), 0.42],
        [sign * (UM + 0.2), 0],
        [sign * (UM + 0.17), -0.42],
        [sign * (UM - 0.01), -0.72],
        [sign * (UM + 0.06), -HBH - 0.02],
        [sign * (UM - 0.02), -yM + 0.1],
      ],
      0.03,
      0.021,
      40,
    );
    addGoldVolute(side, sign * (UM - 0.06), HBH - 0.06, 0.03, 0.075, sign, 1);
    addGoldVolute(side, sign * (UM - 0.06), -HBH + 0.06, 0.03, 0.075, sign, -1);

    // 下延雕云垂足（贴合隆宗门下角左右双垂足，带同厚度木板与鎏金U形包边）
    const footTop = -yM + 0.08;
    const footBot = -yM - 0.36;
    const fIn = sign * 0.08;
    const fOut = sign * (UM + 0.12);
    const fMid = sign * (UM * 0.58 + 0.04);
    const footShape = new THREE.Shape();
    if (sign < 0) {
      footShape.moveTo(fIn, footTop);
      footShape.lineTo(fOut, footTop);
      footShape.bezierCurveTo(fOut - 0.02, footBot + 0.14, fOut + 0.04, footBot, fMid, footBot);
      footShape.bezierCurveTo(fIn - 0.04, footBot, fIn - 0.02, footBot + 0.14, fIn, footTop);
      footShape.closePath();
    } else {
      footShape.moveTo(fOut, footTop);
      footShape.lineTo(fIn, footTop);
      footShape.bezierCurveTo(fIn + 0.02, footBot + 0.14, fIn + 0.04, footBot, fMid, footBot);
      footShape.bezierCurveTo(fOut - 0.04, footBot, fOut + 0.02, footBot + 0.14, fOut, footTop);
      footShape.closePath();
    }
    const footMesh = createThickPlankMesh(footShape);
    footMesh.position.z = -0.022; // 略退于下斜拼金筋之后，层次分明
    side.add(footMesh);

    addGoldRibbon(
      side,
      [
        [fOut - sign * 0.04, footTop - 0.08],
        [fOut - sign * 0.04, footBot + 0.14],
        [fMid, footBot + 0.045],
        [fIn + sign * 0.04, footBot + 0.14],
        [fIn + sign * 0.04, footTop - 0.08],
      ],
      0.01,
      0.017,
      20,
    );

    return side;
  };

  root.add(buildSidePlank(-1));
  root.add(buildSidePlank(1));

  // ==================== 四角厚重鎏金斜拼榫梁（沿 3D 斜角由内匾心向外前唇贯通） ====================
  const upVec = new THREE.Vector3(0, 1, 0);
  const addCornerMiterBeam = (sx: -1 | 1, sy: -1 | 1): void => {
    const p0 = new THREE.Vector3(sx * HBW, sy * HBH, 0.018);
    const p1 = new THREE.Vector3(
      sx * (HBW + DX + 0.04),
      sy * (HBH + DX + 0.04),
      UM * S + 0.045,
    );
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();

    // 宽面斜拼金梁（参照隆宗门与太和殿四角明晃晃的鎏金斜拼榫边）
    const beamGeo = track(new RoundedBoxGeometry(0.092, len + 0.04, 0.056, 2, 0.012));
    const beam = new THREE.Mesh(beamGeo, goldMat);
    beam.position.copy(p0).addScaledVector(dir, 0.5);
    beam.quaternion.setFromUnitVectors(upVec, dir.clone().normalize());
    beam.castShadow = true;
    beam.receiveShadow = true;
    root.add(beam);

    // 梁心细暗缝压线，强化相邻两块木板在此 45° 斜拼榫接的器物工艺
    const seamGeo = track(new THREE.BoxGeometry(0.016, len + 0.02, 0.062));
    const seam = new THREE.Mesh(seamGeo, bronzeMat);
    seam.position.copy(beam.position);
    seam.quaternion.copy(beam.quaternion);
    root.add(seam);
  };

  addCornerMiterBeam(-1, 1);
  addCornerMiterBeam(1, 1);
  addCornerMiterBeam(-1, -1);
  addCornerMiterBeam(1, -1);

  // ==================== 顶部双侧暗铜挂环与短链（藏于上华盖之后，上承宫殿额枋） ====================
  const ringGeo = track(new THREE.TorusGeometry(0.085, 0.02, 8, 14));
  const linkGeo = track(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 10));
  for (const cx of [-0.52, 0.52]) {
    const ring = new THREE.Mesh(ringGeo, goldMat);
    ring.position.set(cx, HBH + 0.42, -0.06);
    root.add(ring);

    const chain = new THREE.Mesh(linkGeo, bronzeMat);
    chain.position.set(cx, HBH + 0.72, -0.08);
    chain.rotation.x = 0.08;
    chain.castShadow = true;
    root.add(chain);
  }

  return root;
}

/**
 * 构建单攒 3D 双层立体斗拱（慢栱 → 瓜子栱 → 梯形坐斗 → 彩画/素木昂耍头）
 */
function buildDougongCluster(
  woodMat: THREE.MeshStandardMaterial,
  darkWoodMat: THREE.MeshStandardMaterial,
  noseMat: THREE.MeshStandardMaterial,
  geometries: {
    manGong: THREE.BufferGeometry;
    guaziGong: THREE.BufferGeometry;
    zuodou: THREE.BufferGeometry;
    sandou: THREE.BufferGeometry;
    angNose: THREE.BufferGeometry;
  },
): THREE.Group {
  const g = new THREE.Group();

  // 第 1 层：宽展慢栱 + 四枚散斗
  const man = new THREE.Mesh(geometries.manGong, woodMat);
  man.position.set(0, 0.28, 0.16);
  man.castShadow = true;
  man.receiveShadow = true;
  g.add(man);

  for (const dx of [-1.06, -0.52, 0.52, 1.06]) {
    const sd = new THREE.Mesh(geometries.sandou, darkWoodMat);
    sd.position.set(dx, 0.45, 0.17);
    sd.castShadow = true;
    g.add(sd);
  }

  // 第 2 层：瓜子栱 + 两枚散斗
  const gz = new THREE.Mesh(geometries.guaziGong, woodMat);
  gz.position.set(0, -0.08, 0.24);
  gz.castShadow = true;
  gz.receiveShadow = true;
  g.add(gz);

  for (const dx of [-0.66, 0.66]) {
    const sd = new THREE.Mesh(geometries.sandou, darkWoodMat);
    sd.position.set(dx, 0.08, 0.25);
    sd.scale.setScalar(0.86);
    g.add(sd);
  }

  // 底层厚重梯形坐斗
  const zd = new THREE.Mesh(geometries.zuodou, darkWoodMat);
  zd.position.set(0, -0.45, 0.2);
  zd.castShadow = true;
  zd.receiveShadow = true;
  g.add(zd);

  // 中轴出挑昂/耍头（最近镜头，带彩画或古木）
  const ang = new THREE.Mesh(geometries.angNose, noseMat);
  ang.position.set(0, 0.06, 0.42);
  ang.rotation.x = 0.08;
  ang.castShadow = true;
  ang.receiveShadow = true;
  g.add(ang);

  return g;
}

export class TopBar3DController {
  private container: HTMLElement;
  private callbacks: TopBar3DCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator!: THREE.PMREMGenerator;
  private envRenderTarget!: THREE.WebGLRenderTarget;
  private isSoftwareGl = false;
  private disposed = false;

  private plaquePivot!: THREE.Group;
  private plaqueColorCanvas!: HTMLCanvasElement;
  private plaqueBumpCanvas!: HTMLCanvasElement;
  private plaqueColorTex!: THREE.CanvasTexture;
  private plaqueBumpTex!: THREE.CanvasTexture;

  private title = '';
  private showPlaque = true;

  private pointerParallaxX = 0;
  private pointerParallaxY = 0;
  private currentParallaxX = 0;
  private currentParallaxY = 0;

  private pbrMaps: PbrMapSet[] = [];
  private disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } = { geometries: [], materials: [], textures: [] };

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private pendingFence: WebGLSync | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private contextLostHandler!: (e: Event) => void;
  private contextRestoredHandler!: () => void;

  // 固定画幅世界高度（对应桌面端约 84px 宫殿飞檐 + 56px 悬匾下垂透明余白）
  private readonly WORLD_VIEW_H = 4.55;
  private readonly CAM_LOOK_Y = -0.48;
  private readonly CAM_POS_Y = -0.78;

  constructor(
    container: HTMLElement,
    initialOptions: TopBar3DOptions,
    callbacks: TopBar3DCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.title = initialOptions.title;
    this.showPlaque = initialOptions.showPlaque;

    this.initRendererAndScene();
    if (this.disposed) return;

    this.buildPalaceEavesAndPlaque();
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

    const attrs: WebGLContextAttributes = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
    };

    const gl = (canvas.getContext('webgl2', attrs) ||
      canvas.getContext('webgl', attrs)) as WebGLRenderingContext | WebGL2RenderingContext | null;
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

    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 1 : 2));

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

    // 窄视场角微仰视角：圆椽呈现自然古建仰视纵深，匾额清晰挺立不畸变
    this.camera = new THREE.PerspectiveCamera(18, 12, 1, 120);
    this.camera.position.set(0, -0.35, 10);
    this.camera.lookAt(0, 0.14, 0);

    // RoomEnvironment + PMREMGenerator：保证鎏金匾框与青铜链条拥有真实高光
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.5;
    roomEnv.dispose();

    // ========== 左上角向右斜射宫廷布光（与 3D 底栏方向统一） ==========
    const hemi = new THREE.HemisphereLight(0xd9e1ec, 0x2c1614, 0.65);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffeed0, 2.55);
    keyLight.position.set(-16, 12, 9);
    keyLight.target.position.set(2, 0, 0);
    this.scene.add(keyLight.target);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 512);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 42;
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 5;
      keyLight.shadow.camera.bottom = -5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // 中央暖琥珀微补光，柔和照入竖向敞口斗匾并托出贴金竖排楷书与四壁厚板光影
    const plaqueLight = new THREE.PointLight(0xffe2ab, 1.65, 18, 1.3);
    plaqueLight.position.set(-2.0, -0.35, 5.4);
    this.scene.add(plaqueLight);

    // 右后轮廓光，勾勒檐角椽头与雕花板侧缘
    const rimLight = new THREE.DirectionalLight(0xeab770, 0.52);
    rimLight.position.set(16, 3.5, -3.5);
    this.scene.add(rimLight);
  }

  private buildPalaceEavesAndPlaque(): void {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    const soffitMaps = createSoffitLacquerMaps(maxAniso);
    const woodMaps = createEavesWoodMaps(maxAniso, 6, 1);
    const bracketWoodMaps = createEavesWoodMaps(maxAniso, 1, 1);
    const rafterMaps = createCeladonRafterMaps(maxAniso);
    const plaqueFrameMaps = createPlaqueFrameLacquerMaps(maxAniso);
    const bronzeMaps = createBronzeMaps(maxAniso);
    const goldMaps = createGildedBronzeMaps(maxAniso);
    this.pbrMaps.push(
      soffitMaps,
      woodMaps,
      bracketWoodMaps,
      rafterMaps,
      plaqueFrameMaps,
      bronzeMaps,
      goldMaps,
    );

    const rafterCapTex = createRafterCapTexture(maxAniso);
    const archPolyTex = createArchPolychromeMap(maxAniso);
    this.disposables.textures.push(rafterCapTex, archPolyTex);

    const soffitMat = new THREE.MeshStandardMaterial({
      map: soffitMaps.map,
      roughnessMap: soffitMaps.roughnessMap,
      bumpMap: soffitMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.72,
      metalness: 0.04,
    });
    const beamMat = new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      roughnessMap: woodMaps.roughnessMap,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.022,
      roughness: 0.76,
      metalness: 0.05,
    });
    const bracketWoodMat = new THREE.MeshStandardMaterial({
      map: bracketWoodMaps.map,
      roughnessMap: bracketWoodMaps.roughnessMap,
      bumpMap: bracketWoodMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.68,
      metalness: 0.06,
    });
    const bracketDarkMat = new THREE.MeshStandardMaterial({
      color: 0x8e725c,
      map: bracketWoodMaps.map,
      roughnessMap: bracketWoodMaps.roughnessMap,
      bumpMap: bracketWoodMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.72,
      metalness: 0.05,
    });
    const nosePolyMat = new THREE.MeshStandardMaterial({
      map: archPolyTex,
      roughness: 0.56,
      metalness: 0.08,
    });
    const rafterMat = new THREE.MeshStandardMaterial({
      map: rafterMaps.map,
      roughnessMap: rafterMaps.roughnessMap,
      bumpMap: rafterMaps.bumpMap,
      bumpScale: 0.016,
      roughness: 0.58,
      metalness: 0.06,
    });
    const rafterCapMat = new THREE.MeshStandardMaterial({
      map: rafterCapTex,
      roughness: 0.5,
      metalness: 0.14,
    });
    const plaqueFrameMat = new THREE.MeshStandardMaterial({
      map: plaqueFrameMaps.map,
      roughnessMap: plaqueFrameMaps.roughnessMap,
      bumpMap: plaqueFrameMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.36,
      metalness: 0.08,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      map: bronzeMaps.map,
      roughnessMap: bronzeMaps.roughnessMap,
      bumpMap: bronzeMaps.bumpMap,
      bumpScale: 0.012,
      roughness: 0.32,
      metalness: 0.86,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      map: goldMaps.map,
      roughnessMap: goldMaps.roughnessMap,
      bumpMap: goldMaps.bumpMap,
      bumpScale: 0.012,
      roughness: 0.22,
      metalness: 0.92,
    });

    // 竖式匾心书法贴图（高分辨率 512×756 竖幅 + 凹凸贴图，比例贴合 1.44×2.12 匾心）
    this.plaqueColorCanvas = document.createElement('canvas');
    this.plaqueColorCanvas.width = 512;
    this.plaqueColorCanvas.height = 756;
    this.plaqueBumpCanvas = document.createElement('canvas');
    this.plaqueBumpCanvas.width = 512;
    this.plaqueBumpCanvas.height = 756;
    paintPlaqueCalligraphyMaps(this.plaqueColorCanvas, this.plaqueBumpCanvas, this.title);

    this.plaqueColorTex = new THREE.CanvasTexture(this.plaqueColorCanvas);
    this.plaqueColorTex.colorSpace = THREE.SRGBColorSpace;
    this.plaqueColorTex.anisotropy = maxAniso;
    this.plaqueBumpTex = new THREE.CanvasTexture(this.plaqueBumpCanvas);
    this.plaqueBumpTex.colorSpace = THREE.NoColorSpace;
    this.plaqueBumpTex.anisotropy = maxAniso;
    this.disposables.textures.push(this.plaqueColorTex, this.plaqueBumpTex);

    const boardMat = new THREE.MeshStandardMaterial({
      map: this.plaqueColorTex,
      bumpMap: this.plaqueBumpTex,
      bumpScale: 0.06,
      roughness: 0.34,
      metalness: 0.22,
    });

    this.disposables.materials.push(
      soffitMat,
      beamMat,
      bracketWoodMat,
      bracketDarkMat,
      nosePolyMat,
      rafterMat,
      rafterCapMat,
      plaqueFrameMat,
      bronzeMat,
      goldMat,
      boardMat,
    );

    const TOTAL_SPAN = 96; // 足以无缝铺满 2560px+ 超宽屏

    // ========== 1) 深凹望板背景壁与大额枋/撩檐枋 ==========
    // 下缘齐平大额枋底沿（y≈-0.91），使画布向下伸出的 56px 竖匾悬垂区保持 100% 透明
    const soffitGeo = new THREE.BoxGeometry(TOTAL_SPAN, 2.76, 0.2);
    const soffit = new THREE.Mesh(soffitGeo, soffitMat);
    soffit.position.set(0, 0.46, -1.25);
    soffit.receiveShadow = true;
    this.scene.add(soffit);

    // 退凹深影大额枋
    const lowerBeamGeo = new THREE.BoxGeometry(TOTAL_SPAN, 0.56, 0.56);
    const lowerBeam = new THREE.Mesh(lowerBeamGeo, beamMat);
    lowerBeam.position.set(0, -0.63, -0.35);
    lowerBeam.receiveShadow = true;
    lowerBeam.castShadow = true;
    this.scene.add(lowerBeam);

    // 下额枋细金线压边
    const seamGeo = new THREE.BoxGeometry(TOTAL_SPAN, 0.05, 0.08);
    const lowerSeam = new THREE.Mesh(seamGeo, bronzeMat);
    lowerSeam.position.set(0, -0.9, -0.06);
    this.scene.add(lowerSeam);

    // 中部承托斗拱的平板枋
    const midBeamGeo = new THREE.BoxGeometry(TOTAL_SPAN, 0.36, 0.64);
    const midBeam = new THREE.Mesh(midBeamGeo, beamMat);
    midBeam.position.set(0, 0.64, -0.18);
    midBeam.castShadow = true;
    midBeam.receiveShadow = true;
    this.scene.add(midBeam);

    // 前出撩檐枋（承接一排圆椽底面）
    const fasciaGeo = new THREE.BoxGeometry(TOTAL_SPAN, 0.34, 0.46);
    const fascia = new THREE.Mesh(fasciaGeo, beamMat);
    fascia.position.set(0, 1.56, 0.92);
    fascia.castShadow = true;
    fascia.receiveShadow = true;
    this.scene.add(fascia);

    const topGoldGeo = new THREE.BoxGeometry(TOTAL_SPAN, 0.04, 0.08);
    const topGold = new THREE.Mesh(topGoldGeo, goldMat);
    topGold.position.set(0, 1.4, 1.16);
    this.scene.add(topGold);

    this.disposables.geometries.push(
      soffitGeo,
      lowerBeamGeo,
      seamGeo,
      midBeamGeo,
      fasciaGeo,
      topGoldGeo,
    );

    // ========== 2) 前景透视青绿圆椽与彩绘椽头阵列（InstancedMesh） ==========
    const rafterPitch = 1.12;
    const rafterCount = Math.floor(TOTAL_SPAN / rafterPitch) + 1;
    const rafterLen = 2.45;
    const rafterGeo = new THREE.CylinderGeometry(0.18, 0.2, rafterLen, 14);
    rafterGeo.rotateX(Math.PI / 2);
    const capGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.06, 16);
    capGeo.rotateX(Math.PI / 2);
    this.disposables.geometries.push(rafterGeo, capGeo);

    const rafters = new THREE.InstancedMesh(rafterGeo, rafterMat, rafterCount);
    rafters.castShadow = true;
    rafters.receiveShadow = true;
    const caps = new THREE.InstancedMesh(capGeo, rafterCapMat, rafterCount);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < rafterCount; i++) {
      const rx = (i - (rafterCount - 1) * 0.5) * rafterPitch;
      dummy.position.set(rx, 1.16, 0.05);
      dummy.rotation.set(-0.24, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rafters.setMatrixAt(i, dummy.matrix);

      dummy.position.set(rx, 1.44, 1.24);
      dummy.rotation.set(-0.24, 0, 0);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    }
    rafters.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    this.scene.add(rafters);
    this.scene.add(caps);

    // ========== 3) 对称立体双层斗拱阵列 ==========
    const createArchShape = (halfW: number, height: number): THREE.Shape => {
      const s = new THREE.Shape();
      s.moveTo(-halfW, height);
      s.lineTo(halfW, height);
      s.bezierCurveTo(halfW - 0.04, height * 0.24, halfW - 0.24, 0, halfW - 0.52, 0);
      s.lineTo(-halfW + 0.52, 0);
      s.bezierCurveTo(-halfW + 0.24, 0, -halfW + 0.04, height * 0.24, -halfW, height);
      s.closePath();
      return s;
    };

    const gongOpts: THREE.ExtrudeGeometryOptions = {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 10,
    };

    const manGongGeo = new THREE.ExtrudeGeometry(createArchShape(1.36, 0.3), gongOpts);
    manGongGeo.center();
    const guaziGongGeo = new THREE.ExtrudeGeometry(createArchShape(0.88, 0.26), gongOpts);
    guaziGongGeo.center();
    const zuodouGeo = new THREE.CylinderGeometry(0.46, 0.34, 0.36, 4);
    zuodouGeo.rotateY(Math.PI / 4);
    const sandouGeo = new THREE.CylinderGeometry(0.18, 0.12, 0.18, 4);
    sandouGeo.rotateY(Math.PI / 4);
    const angNoseGeo = new RoundedBoxGeometry(0.38, 0.88, 0.42, 2, 0.03);

    this.disposables.geometries.push(manGongGeo, guaziGongGeo, zuodouGeo, sandouGeo, angNoseGeo);

    const dgGeos = {
      manGong: manGongGeo,
      guaziGong: guaziGongGeo,
      zuodou: zuodouGeo,
      sandou: sandouGeo,
      angNose: angNoseGeo,
    };

    // 对称布置：正中 ±3.55 紧邻拱卫竖向御匾，向外每 5.2 单位递次排开铺满超宽屏
    const clusterPositions: { x: number; poly: boolean }[] = [];
    for (let k = 0; k < 8; k++) {
      const dist = 3.55 + k * 5.2;
      const poly = k === 0 || k === 2 || k === 5;
      clusterPositions.push({ x: -dist, poly }, { x: dist, poly });
    }
    clusterPositions.forEach(({ x, poly }) => {
      const dg = buildDougongCluster(
        bracketWoodMat,
        bracketDarkMat,
        poly ? nosePolyMat : bracketWoodMat,
        dgGeos,
      );
      dg.position.set(x, 0.04, -0.05);
      this.scene.add(dg);
    });

    // ========== 4) 正中悬吊 3D 五块拼装开口向前竖式华带斗匾 ==========
    this.plaquePivot = new THREE.Group();
    this.plaquePivot.position.set(0, -0.58, 0.72);
    this.plaquePivot.rotation.x = 0.085; // 宫殿高悬竖匾微前俯仪态
    this.plaquePivot.visible = this.showPlaque;

    const plaqueModel = buildSculptedPlaque(
      plaqueFrameMat,
      goldMat,
      bronzeMat,
      boardMat,
      this.disposables.geometries,
    );
    // 上承青绿圆椽、下垂越出额枋，完整展示五块厚板外敞盒腔、四角鎏金斜拼榫梁与竖排泥金楷书
    plaqueModel.scale.setScalar(1.06);
    this.plaquePivot.add(plaqueModel);
    this.scene.add(this.plaquePivot);
  }

  public updateOptions(title: string, showPlaque: boolean): void {
    if (this.disposed) return;
    let changed = false;
    if (title !== this.title) {
      this.title = title;
      paintPlaqueCalligraphyMaps(this.plaqueColorCanvas, this.plaqueBumpCanvas, title);
      this.plaqueColorTex.needsUpdate = true;
      this.plaqueBumpTex.needsUpdate = true;
      changed = true;
    }
    if (showPlaque !== this.showPlaque) {
      this.showPlaque = showPlaque;
      this.plaquePivot.visible = showPlaque;
      changed = true;
    }
    if (changed) this.requestRender();
  }

  public refreshFonts(): void {
    if (this.disposed) return;
    paintPlaqueCalligraphyMaps(this.plaqueColorCanvas, this.plaqueBumpCanvas, this.title);
    this.plaqueColorTex.needsUpdate = true;
    this.plaqueBumpTex.needsUpdate = true;
    this.requestRender();
  }

  public setPointerParallax(nx: number, ny: number): void {
    this.pointerParallaxX = THREE.MathUtils.clamp(nx, -1, 1) * 0.25;
    this.pointerParallaxY = THREE.MathUtils.clamp(ny, -1, 1) * 0.08;
    this.requestRender();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 1 : 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // 以垂直世界高度恒定为基准计算相机距离，保证任意宽屏下飞檐层数与竖向御匾尺寸稳定
    const vHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const dist = this.WORLD_VIEW_H * 0.5 / vHalf;
    this.camera.position.set(0, this.CAM_POS_Y, dist);
    this.camera.lookAt(0, this.CAM_LOOK_Y, 0);

    this.requestRender();
  }

  private requestRender(): void {
    if (this.disposed || this.rafId !== null) return;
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
    if (this.disposed) return;

    if (!this.canDrawNextFrame()) {
      this.rafId = requestAnimationFrame(this.renderFrame);
      return;
    }

    const dt = this.lastTimeMs > 0 ? Math.min(0.05, (nowMs - this.lastTimeMs) / 1000) : 0.016;
    this.lastTimeMs = nowMs;

    this.currentParallaxX = THREE.MathUtils.damp(this.currentParallaxX, this.pointerParallaxX, 6, dt);
    this.currentParallaxY = THREE.MathUtils.damp(this.currentParallaxY, this.pointerParallaxY, 6, dt);

    const vHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const dist = this.WORLD_VIEW_H * 0.5 / vHalf;
    this.camera.position.set(
      this.currentParallaxX * 1.15,
      this.CAM_POS_Y + this.currentParallaxY * 0.32,
      dist,
    );
    this.camera.lookAt(0, this.CAM_LOOK_Y, 0);

    // 悬匾极轻随指针呼吸微倾，凸显开口向前五块厚板盒腔与左右垂足纵深
    this.plaquePivot.rotation.y = this.currentParallaxX * 0.16;
    this.plaquePivot.rotation.x = 0.085 - this.currentParallaxY * 0.06;

    this.renderer.render(this.scene, this.camera);
    this.afterDraw();

    if (
      Math.abs(this.currentParallaxX - this.pointerParallaxX) > 0.002 ||
      Math.abs(this.currentParallaxY - this.pointerParallaxY) > 0.002
    ) {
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
    this.disposables.geometries.forEach((g) => g.dispose());
    this.disposables.materials.forEach((m) => m.dispose());
    this.disposables.textures.forEach((t) => t.dispose());
    this.envRenderTarget?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer?.dispose();
  }
}
