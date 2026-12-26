import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { DaoId, GreatWallSegmentId } from '../../core/types/game';
import { ZONE_COORDS, type MapPt } from '../../core/data/mapGeometry';
import { isZoneBorderingEmpire } from '../../core/data/zoneAdjacency';
import { GREAT_WALL_SEGMENT_ORDER, getGreatWallState } from '../../core/engine/greatWallSystem';
import {
  MAP_THEMES,
  MAP_WORLD_H,
  MAP_WORLD_W,
  SHIMEN_PASS_POS,
  SHIMEN_RIDGE_NORTH_PEAKS,
  SHIMEN_RIDGE_SOUTH_PEAKS,
  XUANSHUO_PASS_POS,
  hitTestStrategicMap,
  renderStrategicMapCanvas,
  type MapHitResult,
  type RenderStrategicMapParams,
} from '../mapCanvasRenderer';
import { createBronzeMaps, createLacquerMaps, type PbrMapSet } from '../dock3d/dock3dTextures';

export type GreatWallPolylines = Record<GreatWallSegmentId, readonly MapPt[]>;

export interface Map3DSceneCallbacks {
  onHit: (hit: MapHitResult) => void;
  onHoverPrefecture: (pfId: string | null) => void;
  onWebGLFailed: () => void;
}

const TABLE_W = 16.2;
const TABLE_D = (TABLE_W * MAP_WORLD_H) / MAP_WORLD_W; // 10.2 exact 1080/680 aspect
const GRID_SEG_X = 144;
const GRID_SEG_Z = 90;
const TEX_W = 2048;
const TEX_H = Math.round((TEX_W * MAP_WORLD_H) / MAP_WORLD_W); // 1290
const MASK_W = 360;
const MASK_H = Math.round((MASK_W * MAP_WORLD_H) / MAP_WORLD_W); // 227

const DEFAULT_CAM_POS = new THREE.Vector3(0, 13.0, 10.6);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0.05, 0.2);

interface AnimatedArrowEntry {
  curve: THREE.QuadraticBezierCurve3;
  beads: THREE.Mesh[];
  speed: number;
  basePhase: number;
}

interface SiegeBeaconEntry {
  mesh: THREE.Mesh;
  baseScale: number;
  phase: number;
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const str = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '').toLowerCase();
    return (
      str.includes('swiftshader') ||
      str.includes('llvmpipe') ||
      str.includes('software') ||
      str.includes('mesa offscreen')
    );
  } catch {
    return false;
  }
}

function worldToTableX(wx: number): number {
  return (wx / MAP_WORLD_W - 0.5) * TABLE_W;
}

function worldToTableZ(wy: number): number {
  return (wy / MAP_WORLD_H - 0.5) * TABLE_D;
}

function createCardinalPlaqueTexture(char: string, anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#241812';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#c89e4b';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.strokeStyle = 'rgba(200, 158, 75, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 96, 96);
  ctx.fillStyle = '#e8cf90';
  ctx.font = 'bold 68px "STKaiti", "KaiTi", "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 64, 67);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2 - 2);
  g.addColorStop(0, 'rgba(18, 10, 6, 0.55)');
  g.addColorStop(1, 'rgba(18, 10, 6, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function samplePolyline(pts: readonly MapPt[], stepDist: number): MapPt[] {
  if (pts.length < 2) return [...pts];
  const out: MapPt[] = [pts[0]];
  let accum = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const segLen = Math.hypot(x1 - x0, y1 - y0);
    if (segLen < 0.5) continue;
    let walked = stepDist - accum;
    while (walked <= segLen) {
      const t = walked / segLen;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      walked += stepDist;
    }
    accum = segLen - (walked - stepDist);
  }
  const last = pts[pts.length - 1];
  const prev = out[out.length - 1];
  if (Math.hypot(last[0] - prev[0], last[1] - prev[1]) > 1) out.push(last);
  return out;
}

function disposeObjectTree(
  root: THREE.Object3D,
  skipGeos?: Set<THREE.BufferGeometry>,
  skipMats?: Set<THREE.Material>
): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry && !seenGeos.has(m.geometry) && !skipGeos?.has(m.geometry)) {
        seenGeos.add(m.geometry);
        m.geometry.dispose();
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat && !seenMats.has(mat) && !skipMats?.has(mat)) {
          seenMats.add(mat);
          mat.dispose();
        }
      }
    }
  });
}

/**
 * 九州七道二十五府州军 3D 沙盘舆图控制器（紫檀描金边框 + 程序浮雕地形 + 3D 城阙长城 + 动态弧光箭矢）
 * 点击与悬停通过 Raycaster 精确 UV → 世界坐标反查既有 hitTestStrategicMap，实现任意视角 100% 像素级命中。
 */
export class StrategicMap3DController {
  private container: HTMLElement;
  private callbacks: Map3DSceneCallbacks;
  private overlayMode: boolean;

  private renderer: THREE.WebGLRenderer;
  private gl: WebGLRenderingContext | WebGL2RenderingContext;
  private isWebGL2: boolean;
  private isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget;

  private lacquerMaps: PbrMapSet;
  private bronzeMaps: PbrMapSet;
  private mapCanvas: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D;
  private mapTexture: THREE.CanvasTexture;
  private hitCanvas: HTMLCanvasElement;
  private hitCtx: CanvasRenderingContext2D;
  private roughnessTex: THREE.CanvasTexture | null = null;
  private reliefMesh!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private shadowDiscTex: THREE.CanvasTexture;
  private plaqueTextures: THREE.CanvasTexture[] = [];

  private wallGroup = new THREE.Group();
  private citiesGroup = new THREE.Group();
  private arrowsGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();

  private heightField = new Float32Array((GRID_SEG_X + 1) * (GRID_SEG_Z + 1));
  private reliefReady = false;

  private latestParams: RenderStrategicMapParams | null = null;
  private latestPolylines: GreatWallPolylines | null = null;

  private animatedArrows: AnimatedArrowEntry[] = [];
  private siegeBeacons: SiegeBeaconEntry[] = [];
  private selectionRings: THREE.Mesh[] = [];
  private animPhase = 0;
  private lastWallKey = '';
  private lastCitiesKey = '';
  private lastArrowsKey = '';
  private lastSelectionKey = '';
  private lastTextureKey = '';
  private lastBgMode: string = '';

  // Camera transition state
  private camAnim: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    t0: number;
    duration: number;
  } | null = null;

  // Pointer / Raycast state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos: { x: number; y: number } | null = null;
  private isDraggingOrbit = false;
  private lastHoverPf: string | null = null;
  private hoverThrottleTs = 0;

  // Loop & Fence sync
  private rafId: number | null = null;
  private renderRequested = false;
  private disposed = false;
  private lastFrameTs = 0;
  private lastRenderTs = 0;
  private pendingFence: WebGLSync | null = null;
  private pendingFenceTs = 0;
  private resizeObserver: ResizeObserver;

  // Reusable shared materials for dynamic props (disposed on teardown)
  private matStoneWall: THREE.MeshStandardMaterial;
  private matStoneDark: THREE.MeshStandardMaterial;
  private matGreatWallStone: THREE.MeshStandardMaterial;
  private matGreatWallCap: THREE.MeshStandardMaterial;
  private matTimber: THREE.MeshStandardMaterial;
  private matGoldRoof: THREE.MeshStandardMaterial;
  private matJadeTrim: THREE.MeshStandardMaterial;
  private matCinnabar: THREE.MeshStandardMaterial;
  private matCinnabarGlow: THREE.MeshStandardMaterial;
  private matArrowFriendly: THREE.MeshStandardMaterial;
  private matArrowEnemy: THREE.MeshStandardMaterial;
  private matArrowMarch: THREE.MeshStandardMaterial;
  private matBeadFriendly: THREE.MeshStandardMaterial;
  private matBeadEnemy: THREE.MeshStandardMaterial;
  private matBeadMarch: THREE.MeshStandardMaterial;
  private matBrassRing: THREE.MeshStandardMaterial;
  private sharedBox = new THREE.BoxGeometry(1, 1, 1);
  private sharedCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  private sharedCone = new THREE.ConeGeometry(0.5, 1, 10);
  private sharedSphere = new THREE.SphereGeometry(0.5, 10, 8);

  constructor(
    container: HTMLElement,
    overlayMode: boolean,
    callbacks: Map3DSceneCallbacks
  ) {
    this.container = container;
    this.overlayMode = overlayMode;
    this.callbacks = callbacks;

    // 1. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.gl = this.renderer.getContext();
    this.isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && this.gl instanceof WebGL2RenderingContext;
    this.isSoftwareGl = detectSoftwareGl(this.gl);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const w = Math.max(200, container.clientWidth);
    const h = Math.max(150, container.clientHeight);
    this.renderer.setSize(w, h, false);
    const dom = this.renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    dom.style.touchAction = 'none';
    dom.setAttribute('role', 'img');
    dom.setAttribute('aria-label', '三维九州七道二十五府州军沙盘舆图');
    container.appendChild(dom);

    dom.addEventListener('webglcontextlost', this.handleContextLost, false);

    // 2. Scene, fog, environment
    this.scene = new THREE.Scene();
    const bgHex = overlayMode ? 0x1b130f : 0x261b15;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.016);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envTarget.texture;
    roomEnv.dispose();

    // 3. Camera & Controls
    this.camera = new THREE.PerspectiveCamera(30, w / h, 0.5, 160);
    this.camera.position.copy(DEFAULT_CAM_POS);

    this.controls = new OrbitControls(this.camera, dom);
    this.controls.target.copy(DEFAULT_CAM_TARGET);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.085;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = 1.16;
    this.controls.minDistance = 5.4;
    this.controls.maxDistance = 28.5;
    this.controls.rotateSpeed = 0.68;
    this.controls.panSpeed = 0.85;
    this.controls.zoomSpeed = 0.9;
    this.controls.addEventListener('change', this.handleControlsChange);
    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.addEventListener('end', this.handleControlsEnd);
    this.controls.update();

    // 4. Lighting (top-left → rightward warm key light matching dock3d)
    const hemi = new THREE.HemisphereLight('#f6ead5', '#2c1f18', 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffebd0', 1.85);
    keyLight.position.set(-13, 18, 9);
    keyLight.castShadow = !this.isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 48;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -10;
      keyLight.shadow.bias = -0.0006;
      keyLight.shadow.normalBias = 0.03;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#c9d7ee', 0.44);
    rimLight.position.set(14, 9, -11);
    this.scene.add(rimLight);

    // 5. Shared materials & textures (reusing dock3d procedural wood lacquer & bronze!)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.lacquerMaps = createLacquerMaps(maxAniso);
    this.bronzeMaps = createBronzeMaps(maxAniso);
    this.shadowDiscTex = createShadowDiscTexture();

    this.matStoneWall = new THREE.MeshStandardMaterial({ color: '#c4bca9', roughness: 0.88, metalness: 0.05 });
    this.matStoneDark = new THREE.MeshStandardMaterial({ color: '#5b564e', roughness: 0.85, metalness: 0.1 });
    this.matGreatWallStone = new THREE.MeshStandardMaterial({ color: '#524b41', roughness: 0.9, metalness: 0.08 });
    this.matGreatWallCap = new THREE.MeshStandardMaterial({ color: '#1b3830', roughness: 0.56, metalness: 0.16 });
    this.matTimber = new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.78, metalness: 0.05 });
    this.matGoldRoof = new THREE.MeshStandardMaterial({ color: '#d49d35', roughness: 0.34, metalness: 0.62 });
    this.matJadeTrim = new THREE.MeshStandardMaterial({ color: '#2b5b4e', roughness: 0.46, metalness: 0.2 });
    this.matCinnabar = new THREE.MeshStandardMaterial({ color: '#9e2a2b', roughness: 0.6, metalness: 0.08 });
    this.matCinnabarGlow = new THREE.MeshStandardMaterial({
      color: '#d93829',
      emissive: '#b8251a',
      emissiveIntensity: 0.85,
      roughness: 0.35,
      metalness: 0.1,
    });
    this.matArrowFriendly = new THREE.MeshStandardMaterial({
      color: '#246a52',
      emissive: '#114231',
      emissiveIntensity: 0.35,
      roughness: 0.38,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    this.matArrowEnemy = new THREE.MeshStandardMaterial({
      color: '#b82924',
      emissive: '#6e110e',
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.22,
      transparent: true,
      opacity: 0.92,
    });
    this.matArrowMarch = new THREE.MeshStandardMaterial({
      color: '#c98a1f',
      emissive: '#784e08',
      emissiveIntensity: 0.42,
      roughness: 0.34,
      metalness: 0.4,
      transparent: true,
      opacity: 0.94,
    });
    this.matBeadFriendly = new THREE.MeshStandardMaterial({
      color: '#7fe0b6',
      emissive: '#38b583',
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    this.matBeadEnemy = new THREE.MeshStandardMaterial({
      color: '#ff9680',
      emissive: '#d63322',
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    this.matBeadMarch = new THREE.MeshStandardMaterial({
      color: '#ffe299',
      emissive: '#d48d1a',
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    this.matBrassRing = new THREE.MeshStandardMaterial({
      color: '#e6c56e',
      emissive: '#9c731d',
      emissiveIntensity: 0.5,
      roughness: 0.32,
      metalness: 0.78,
      transparent: true,
      opacity: 0.92,
    });

    // 6. Offscreen map rendering canvas & texture
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = TEX_W;
    this.mapCanvas.height = TEX_H;
    this.mapCtx = this.mapCanvas.getContext('2d')!;

    this.hitCanvas = document.createElement('canvas');
    this.hitCanvas.width = 4;
    this.hitCanvas.height = 4;
    this.hitCtx = this.hitCanvas.getContext('2d')!;

    this.mapTexture = new THREE.CanvasTexture(this.mapCanvas);
    this.mapTexture.colorSpace = THREE.SRGBColorSpace;
    this.mapTexture.anisotropy = maxAniso;
    this.mapTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.mapTexture.magFilter = THREE.LinearFilter;

    // 7. Build sand-table frame + relief mesh
    this.buildSandTableFrame(maxAniso);
    this.buildReliefMesh();

    this.scene.add(this.wallGroup);
    this.scene.add(this.citiesGroup);
    this.scene.add(this.arrowsGroup);
    this.scene.add(this.selectionGroup);

    // 8. Pointer listeners
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);

    // 9. ResizeObserver
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private buildSandTableFrame(anisotropy: number): void {
    const frameGroup = new THREE.Group();
    const matLacquer = new THREE.MeshStandardMaterial({
      map: this.lacquerMaps.map,
      roughnessMap: this.lacquerMaps.roughnessMap,
      bumpMap: this.lacquerMaps.bumpMap,
      bumpScale: 0.015,
      color: '#3a2218',
      roughness: 0.54,
      metalness: 0.08,
    });
    const matBronze = new THREE.MeshStandardMaterial({
      map: this.bronzeMaps.map,
      roughnessMap: this.bronzeMaps.roughnessMap,
      bumpMap: this.bronzeMaps.bumpMap,
      bumpScale: 0.012,
      color: '#d4b068',
      roughness: 0.34,
      metalness: 0.78,
    });

    const railW = 0.68;
    const railH = 0.54;
    const outerW = TABLE_W + railW * 2;
    const outerD = TABLE_D + railW * 2;

    // Recessed under-bed slab
    const bedGeo = new THREE.BoxGeometry(outerW - 0.16, 0.32, outerD - 0.16);
    const bed = new THREE.Mesh(bedGeo, matLacquer);
    bed.position.y = -0.22;
    bed.receiveShadow = true;
    frameGroup.add(bed);

    // Lower stepped plinth base
    const plinthGeo = new RoundedBoxGeometry(outerW + 0.52, 0.28, outerD + 0.52, 2, 0.06);
    const plinth = new THREE.Mesh(plinthGeo, matLacquer);
    plinth.position.y = -0.48;
    plinth.receiveShadow = true;
    frameGroup.add(plinth);

    // Four outer molded rails around the map bed
    const northRail = new THREE.Mesh(new RoundedBoxGeometry(outerW, railH, railW, 2, 0.05), matLacquer);
    northRail.position.set(0, 0.12, -(TABLE_D / 2 + railW / 2));
    northRail.receiveShadow = true;
    northRail.castShadow = true;
    frameGroup.add(northRail);

    const southRail = northRail.clone();
    southRail.position.z = TABLE_D / 2 + railW / 2;
    frameGroup.add(southRail);

    const westRail = new THREE.Mesh(new RoundedBoxGeometry(railW, railH, TABLE_D, 2, 0.05), matLacquer);
    westRail.position.set(-(TABLE_W / 2 + railW / 2), 0.12, 0);
    westRail.receiveShadow = true;
    westRail.castShadow = true;
    frameGroup.add(westRail);

    const eastRail = westRail.clone();
    eastRail.position.x = TABLE_W / 2 + railW / 2;
    frameGroup.add(eastRail);

    // Inner thin brass trim surrounding map parchment
    const trimT = 0.075;
    const trimH = 0.08;
    const trimY = 0.26;
    const trimN = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W + trimT * 2, trimH, trimT), matBronze);
    trimN.position.set(0, trimY, -(TABLE_D / 2 + trimT / 2));
    frameGroup.add(trimN);
    const trimS = trimN.clone();
    trimS.position.z = TABLE_D / 2 + trimT / 2;
    frameGroup.add(trimS);
    const trimW = new THREE.Mesh(new THREE.BoxGeometry(trimT, trimH, TABLE_D), matBronze);
    trimW.position.set(-(TABLE_W / 2 + trimT / 2), trimY, 0);
    frameGroup.add(trimW);
    const trimE = trimW.clone();
    trimE.position.x = TABLE_W / 2 + trimT / 2;
    frameGroup.add(trimE);

    // Four bronze corner brackets with domed rivets
    const cornerOffsets: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    const cornerGeo = new RoundedBoxGeometry(0.92, 0.59, 0.92, 2, 0.04);
    const rivetGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.04, 10);
    for (const [sx, sz] of cornerOffsets) {
      const cx = sx * (TABLE_W / 2 + railW * 0.5);
      const cz = sz * (TABLE_D / 2 + railW * 0.5);
      const cap = new THREE.Mesh(cornerGeo, matBronze);
      cap.position.set(cx, 0.135, cz);
      cap.scale.set(1, 0.98, 1);
      cap.receiveShadow = true;
      frameGroup.add(cap);

      const rivet = new THREE.Mesh(rivetGeo, matBronze);
      rivet.position.set(cx, 0.435, cz);
      frameGroup.add(rivet);
    }

    // Subtle inlaid cardinal plaques (北 / 南 / 西 / 东)
    const cardinals: Array<{ char: string; x: number; z: number; ry: number }> = [
      { char: '北', x: 0, z: -(TABLE_D / 2 + railW * 0.5), ry: 0 },
      { char: '南', x: 0, z: TABLE_D / 2 + railW * 0.5, ry: 0 },
      { char: '西', x: -(TABLE_W / 2 + railW * 0.5), z: 0, ry: 0 },
      { char: '东', x: TABLE_W / 2 + railW * 0.5, z: 0, ry: 0 },
    ];
    const plaqueGeo = new THREE.BoxGeometry(0.56, 0.035, 0.56);
    for (const c of cardinals) {
      const tex = createCardinalPlaqueTexture(c.char, anisotropy);
      this.plaqueTextures.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0.25,
      });
      const mesh = new THREE.Mesh(plaqueGeo, mat);
      mesh.position.set(c.x, 0.39, c.z);
      mesh.rotation.y = c.ry;
      frameGroup.add(mesh);
    }

    this.scene.add(frameGroup);
  }

  private buildReliefMesh(): void {
    const geo = new THREE.PlaneGeometry(TABLE_W, TABLE_D, GRID_SEG_X, GRID_SEG_Z);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshStandardMaterial({
      map: this.mapTexture,
      roughness: 0.78,
      metalness: 0.03,
      bumpScale: 0.015,
    });

    this.reliefMesh = new THREE.Mesh(geo, mat);
    this.reliefMesh.position.y = 0;
    this.reliefMesh.receiveShadow = true;
    this.reliefMesh.castShadow = !this.isSoftwareGl;
    this.scene.add(this.reliefMesh);
  }

  /** Build water mask & heightfield from compiled static map geometry + mountain chains once. */
  private buildReliefHeightfieldOnce(params: RenderStrategicMapParams): void {
    if (this.reliefReady) return;
    this.reliefReady = true;

    // 1. Rasterize water bodies (sea, lakes, rivers) onto tiny mask canvas
    const mc = document.createElement('canvas');
    mc.width = MASK_W;
    mc.height = MASK_H;
    const mctx = mc.getContext('2d')!;
    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, MASK_W, MASK_H);

    mctx.save();
    mctx.scale(MASK_W / MAP_WORLD_W, MASK_H / MAP_WORLD_H);
    mctx.fillStyle = '#ffffff';
    mctx.fill(params.compiled.seaPath);
    mctx.fill(params.compiled.yunzeLakePath);
    mctx.fill(params.compiled.yunhuLakePath);
    for (const r of params.compiled.rivers) {
      mctx.fill(r.fillPath);
    }
    mctx.restore();
    const waterData = mctx.getImageData(0, 0, MASK_W, MASK_H).data;

    // Roughness map matching water vs land (land matte 0.80, water smooth 0.28)
    const rc = document.createElement('canvas');
    rc.width = MASK_W;
    rc.height = MASK_H;
    const rctx = rc.getContext('2d')!;
    const rImg = rctx.createImageData(MASK_W, MASK_H);
    for (let i = 0; i < MASK_W * MASK_H; i++) {
      const water = waterData[i * 4] / 255;
      const val = Math.round(206 * (1 - water) + 74 * water);
      rImg.data[i * 4] = val;
      rImg.data[i * 4 + 1] = val;
      rImg.data[i * 4 + 2] = val;
      rImg.data[i * 4 + 3] = 255;
    }
    rctx.putImageData(rImg, 0, 0);
    this.roughnessTex = new THREE.CanvasTexture(rc);
    this.roughnessTex.minFilter = THREE.LinearFilter;
    this.roughnessTex.magFilter = THREE.LinearFilter;
    this.reliefMesh.material.roughnessMap = this.roughnessTex;
    this.reliefMesh.material.needsUpdate = true;

    // 2. Flatten peaks array for fast heightfield evaluation (including Shimen Three Passes ridge arms)
    const peaks: Array<{ x: number; y: number; rx: number; ry: number; h: number }> = [];
    for (const chain of params.mountainChains) {
      for (const p of chain.peaks) {
        peaks.push({
          x: p.x,
          y: p.y,
          rx: Math.max(12, p.w * 0.9),
          ry: Math.max(10, p.h * 0.95),
          h: Math.min(0.46, Math.max(0.14, p.h * 0.011)),
        });
      }
    }
    for (const p of [...SHIMEN_RIDGE_NORTH_PEAKS, ...SHIMEN_RIDGE_SOUTH_PEAKS]) {
      peaks.push({
        x: p.x,
        y: p.y,
        rx: Math.max(12, p.w * 0.9),
        ry: Math.max(10, p.h * 0.95),
        h: Math.min(0.46, Math.max(0.14, p.h * 0.011)),
      });
    }

    const pos = this.reliefMesh.geometry.attributes.position as THREE.BufferAttribute;
    const stride = GRID_SEG_X + 1;
    for (let iz = 0; iz <= GRID_SEG_Z; iz++) {
      for (let ix = 0; ix <= GRID_SEG_X; ix++) {
        const vIdx = iz * stride + ix;
        const wx = (ix / GRID_SEG_X) * MAP_WORLD_W;
        const wy = (iz / GRID_SEG_Z) * MAP_WORLD_H;

        // Sample 3x3 smoothed water mask for bevelled coastline cliffs
        const mx = Math.min(MASK_W - 1, Math.max(0, Math.round((wx / MAP_WORLD_W) * (MASK_W - 1))));
        const my = Math.min(MASK_H - 1, Math.max(0, Math.round((wy / MAP_WORLD_H) * (MASK_H - 1))));
        let waterSum = 0;
        let cnt = 0;
        for (let oy = -1; oy <= 1; oy++) {
          const sy = Math.min(MASK_H - 1, Math.max(0, my + oy));
          for (let ox = -1; ox <= 1; ox++) {
            const sx = Math.min(MASK_W - 1, Math.max(0, mx + ox));
            waterSum += waterData[(sy * MASK_W + sx) * 4] / 255;
            cnt++;
          }
        }
        const water = waterSum / cnt;

        // Gentle macro elevation (slightly higher in northwest & southwest highlands)
        const westSlope = Math.max(0, 1 - wx / 760) * 0.095;
        const northSlope = Math.max(0, 1 - wy / 420) * 0.04;
        const micro =
          Math.sin(wx * 0.025 + wy * 0.019) * 0.012 +
          Math.cos(wx * 0.043 - wy * 0.031) * 0.008;
        let h = 0.14 + westSlope + northSlope + micro;

        // Mountain ridges
        if (water < 0.7) {
          let mAdd = 0;
          for (let k = 0; k < peaks.length; k++) {
            const pk = peaks[k];
            const dx = (wx - pk.x) / pk.rx;
            const dy = (wy - pk.y) / pk.ry;
            const d2 = dx * dx + dy * dy;
            if (d2 < 3.6) {
              const c = pk.h * Math.exp(-d2 * 1.15);
              if (c > mAdd) mAdd = c;
              else mAdd += c * 0.18;
            }
          }
          h += Math.min(0.55, mAdd) * (1 - water * 0.65);
        }

        // Gentle saddle at Shimen Three Passes (石门三隘) matching the rest of the relief map
        const gdx = (wx - SHIMEN_PASS_POS[0]) / 18;
        const gdy = (wy - SHIMEN_PASS_POS[1]) / 11;
        const gd2 = gdx * gdx + gdy * gdy;
        if (gd2 < 2.2 && water < 0.5) {
          const carve = Math.exp(-gd2 * 1.4);
          h = h * (1 - carve * 0.34) + 0.19 * (carve * 0.34);
        }

        // Recess sea/lakes/rivers cleanly below land plateau
        h = h * (1 - water) + 0.022 * water;

        this.heightField[vIdx] = h;
        pos.setY(vIdx, h);
      }
    }
    pos.needsUpdate = true;
    this.reliefMesh.geometry.computeVertexNormals();
  }

  /** Bilinear lookup of terrain relief height at 2D world coords (wx, wy). */
  private getReliefY(wx: number, wy: number): number {
    if (!this.reliefReady) return 0.14;
    const fx = Math.max(0, Math.min(GRID_SEG_X - 0.001, (wx / MAP_WORLD_W) * GRID_SEG_X));
    const fz = Math.max(0, Math.min(GRID_SEG_Z - 0.001, (wy / MAP_WORLD_H) * GRID_SEG_Z));
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const stride = GRID_SEG_X + 1;
    const h00 = this.heightField[iz * stride + ix];
    const h10 = this.heightField[iz * stride + ix + 1];
    const h01 = this.heightField[(iz + 1) * stride + ix];
    const h11 = this.heightField[(iz + 1) * stride + ix + 1];
    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  public sync(params: RenderStrategicMapParams, wallPolylines: GreatWallPolylines): void {
    if (this.disposed) return;
    this.latestParams = params;
    this.latestPolylines = wallPolylines;

    this.buildReliefHeightfieldOnce(params);

    // Theme-matched background tone
    const bgMode = `${this.overlayMode ? 'o' : 'e'}:${params.viewMode}`;
    if (bgMode !== this.lastBgMode) {
      this.lastBgMode = bgMode;
      const hex =
        params.viewMode === 'war'
          ? 0x151110
          : params.viewMode === 'census'
          ? 0x1c2220
          : this.overlayMode
          ? 0x1b130f
          : 0x261b15;
      (this.scene.background as THREE.Color).setHex(hex);
      (this.scene.fog as THREE.FogExp2).color.setHex(hex);
    }

    // 1. Repaint offscreen 2D canvas texture when visible map state changes
    const wall = getGreatWallState(params.state);
    const wallKey = GREAT_WALL_SEGMENT_ORDER.map((id) => wall.segments[id].status).join(',');
    const siegeKey = (params.state.sieges ?? []).map((s) => `${s.id}:${s.prefId}`).join(',');
    const occKey = Object.values(params.state.prefectures)
      .filter((p) => p.occupiedBy)
      .map((p) => `${p.id}:${p.occupiedBy}`)
      .join(',');
    const cmpKey = params.state.campaigns.map((c) => `${c.zoneId}:${c.daoId}`).join(',');
    const arrowKey = (params.tacticalArrows ?? []).map((a) => `${a.id}:${a.stance}`).join(',');
    const texKey = [
      params.state.turn,
      params.viewMode,
      params.activePfId ?? '',
      params.hoveredPfId ?? '',
      params.selectedDaoId ?? '',
      params.selectedZoneId ?? '',
      params.showDaoCartouches ? 1 : 0,
      wallKey,
      siegeKey,
      occKey,
      cmpKey,
      arrowKey,
      params.wallBlockedSegments?.join(',') ?? '',
      params.focus.kind,
      params.state.campaigns.length,
    ].join('|');

    if (texKey !== this.lastTextureKey) {
      this.lastTextureKey = texKey;
      this.paintBaseTexture(params);
    }

    // 2. Rebuild 3D Great Wall ramparts if wall status changed
    if (wallKey !== this.lastWallKey) {
      this.lastWallKey = wallKey;
      this.rebuildGreatWall(params, wallPolylines);
    }

    // 3. Rebuild 3D city/citadel markers if occupancy or siege changed
    const citiesKey = `${params.viewMode}|${siegeKey}|${occKey}`;
    if (citiesKey !== this.lastCitiesKey) {
      this.lastCitiesKey = citiesKey;
      this.rebuildCityMiniatures(params);
    }

    // 4. Rebuild 3D elevated animated arrows
    const fullArrowKey = `${params.viewMode}|${cmpKey}|${arrowKey}`;
    if (fullArrowKey !== this.lastArrowsKey) {
      this.lastArrowsKey = fullArrowKey;
      this.rebuildArrows(params);
    }

    // 5. Update 3D ground selection ring
    const selKey = `${params.activePfId ?? ''}|${params.selectedDaoId ?? ''}|${params.selectedZoneId ?? ''}|${params.viewMode}`;
    if (selKey !== this.lastSelectionKey) {
      this.lastSelectionKey = selKey;
      this.rebuildSelectionRing(params);
    }

    this.requestRender();
    this.ensureAnimationLoopIfNeeded();
  }

  public repaintTextureNow(): void {
    if (this.disposed || !this.latestParams) return;
    this.paintBaseTexture(this.latestParams);
    this.requestRender();
  }

  private paintBaseTexture(params: RenderStrategicMapParams): void {
    const texParams: RenderStrategicMapParams = {
      ...params,
      canvasW: TEX_W,
      canvasH: TEX_H,
      dpr: 1,
      overlayMode: true, // keep embedded legend box off the 3D tabletop
      camera: { cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 },
      tacticalArrows: params.tacticalArrows,
      animTime: 0,
      skipStaticCache: true,
    };
    this.mapCtx.save();
    this.mapCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.mapCtx.fillStyle = MAP_THEMES[params.viewMode].paperBg;
    this.mapCtx.fillRect(0, 0, TEX_W, TEX_H);
    this.mapCtx.restore();
    renderStrategicMapCanvas(this.mapCtx, texParams);
    this.mapTexture.needsUpdate = true;
  }

  private getSharedResourceSets(): {
    geos: Set<THREE.BufferGeometry>;
    mats: Set<THREE.Material>;
  } {
    return {
      geos: new Set([this.sharedBox, this.sharedCyl, this.sharedCone, this.sharedSphere]),
      mats: new Set([
        this.matStoneWall,
        this.matStoneDark,
        this.matGreatWallStone,
        this.matGreatWallCap,
        this.matTimber,
        this.matGoldRoof,
        this.matJadeTrim,
        this.matCinnabar,
        this.matCinnabarGlow,
        this.matArrowFriendly,
        this.matArrowEnemy,
        this.matArrowMarch,
        this.matBeadFriendly,
        this.matBeadEnemy,
        this.matBeadMarch,
        this.matBrassRing,
      ]),
    };
  }

  private rebuildGreatWall(params: RenderStrategicMapParams, polylines: GreatWallPolylines): void {
    const shared = this.getSharedResourceSets();
    disposeObjectTree(this.wallGroup, shared.geos, shared.mats);
    this.wallGroup.clear();

    const wall = getGreatWallState(params.state);

    for (const segId of GREAT_WALL_SEGMENT_ORDER) {
      const status = wall.segments[segId].status;
      const pts = polylines[segId];
      if (!pts || pts.length < 2) continue;

      if (status === 'unbuilt') {
        // Subtle marker stones only at pass site
        if (segId === 'gate') {
          const [gx, gy] = XUANSHUO_PASS_POS;
          const base = new THREE.Mesh(this.sharedBox, this.matStoneDark);
          base.scale.set(0.28, 0.08, 0.14);
          base.position.set(worldToTableX(gx), this.getReliefY(gx, gy) + 0.04, worldToTableZ(gy));
          this.wallGroup.add(base);
        }
        continue;
      }

      const sampled = samplePolyline(pts, 14);
      for (let i = 0; i < sampled.length - 1; i++) {
        const [x0, y0] = sampled[i];
        const [x1, y1] = sampled[i + 1];
        if (status === 'damaged' && i % 4 === 2) continue; // breached gap

        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        const tx0 = worldToTableX(x0);
        const tz0 = worldToTableZ(y0);
        const tx1 = worldToTableX(x1);
        const tz1 = worldToTableZ(y1);
        const segLen = Math.hypot(tx1 - tx0, tz1 - tz0);
        if (segLen < 0.02) continue;
        const angle = Math.atan2(tz1 - tz0, tx1 - tx0);
        const groundY = this.getReliefY(mx, my);

        const h = status === 'built' ? 0.14 : status === 'damaged' ? 0.1 : 0.07;
        const mat = status === 'building' ? this.matTimber : this.matGreatWallStone;
        const block = new THREE.Mesh(this.sharedBox, mat);
        block.scale.set(segLen * 1.04, h, status === 'built' ? 0.095 : 0.075);
        block.position.set(worldToTableX(mx), groundY + h * 0.45, worldToTableZ(my));
        block.rotation.y = -angle;
        block.castShadow = !this.isSoftwareGl;
        block.receiveShadow = true;
        this.wallGroup.add(block);

        // Crenellations / watchtower every 4th span
        if (status === 'built' && i % 4 === 0) {
          const tower = new THREE.Mesh(this.sharedBox, this.matGreatWallStone);
          tower.scale.set(0.14, 0.24, 0.14);
          tower.position.set(tx0, this.getReliefY(x0, y0) + 0.11, tz0);
          tower.castShadow = !this.isSoftwareGl;
          tower.receiveShadow = true;
          this.wallGroup.add(tower);

          const cap = new THREE.Mesh(this.sharedBox, this.matGreatWallCap);
          cap.scale.set(0.17, 0.035, 0.17);
          cap.position.set(tx0, this.getReliefY(x0, y0) + 0.235, tz0);
          this.wallGroup.add(cap);
        } else if (status === 'damaged' && i % 4 === 1) {
          const warn = new THREE.Mesh(this.sharedCone, this.matCinnabarGlow);
          warn.scale.set(0.06, 0.14, 0.06);
          warn.position.set(tx0, this.getReliefY(x0, y0) + 0.14, tz0);
          this.wallGroup.add(warn);
        }
      }

      // Grand gatehouse at Xuanshuo Pass when gate is built
      if (segId === 'gate' && status === 'built') {
        const [gx, gy] = XUANSHUO_PASS_POS;
        const gGroup = this.buildMiniCitadel(0.95, true);
        gGroup.position.set(worldToTableX(gx), this.getReliefY(gx, gy), worldToTableZ(gy));
        this.wallGroup.add(gGroup);
      }
    }
  }

  private buildMiniCitadel(scale: number, isJadePass = false): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(this.sharedBox, this.matStoneWall);
    base.scale.set(0.32, 0.14, 0.28);
    base.position.y = 0.065;
    base.castShadow = !this.isSoftwareGl;
    base.receiveShadow = true;
    g.add(base);

    const wall = new THREE.Mesh(this.sharedBox, isJadePass ? this.matStoneDark : this.matCinnabar);
    wall.scale.set(0.24, 0.12, 0.2);
    wall.position.y = 0.19;
    wall.castShadow = !this.isSoftwareGl;
    g.add(wall);

    const roof1 = new THREE.Mesh(this.sharedCone, isJadePass ? this.matJadeTrim : this.matGoldRoof);
    roof1.scale.set(0.34, 0.11, 0.28);
    roof1.rotation.y = Math.PI * 0.25;
    roof1.position.y = 0.28;
    roof1.castShadow = !this.isSoftwareGl;
    g.add(roof1);

    const roof2 = new THREE.Mesh(this.sharedCone, isJadePass ? this.matJadeTrim : this.matGoldRoof);
    roof2.scale.set(0.22, 0.09, 0.18);
    roof2.rotation.y = Math.PI * 0.25;
    roof2.position.y = 0.36;
    g.add(roof2);

    const finial = new THREE.Mesh(this.sharedCyl, this.matGoldRoof);
    finial.scale.set(0.03, 0.09, 0.03);
    finial.position.y = 0.43;
    g.add(finial);

    // Subtle ground contact shadow disc
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.55),
      new THREE.MeshBasicMaterial({
        map: this.shadowDiscTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.012;
    g.add(sh);

    g.scale.setScalar(scale);
    return g;
  }

  private rebuildCityMiniatures(params: RenderStrategicMapParams): void {
    const shared = this.getSharedResourceSets();
    disposeObjectTree(this.citiesGroup, shared.geos, shared.mats);
    this.citiesGroup.clear();
    this.siegeBeacons = [];

    const besiegedPfSet = new Set((params.state.sieges ?? []).map((s) => s.prefId));

    for (const spec of params.prefectureSpecs) {
      const pf = params.state.prefectures[spec.id];
      if (!pf) continue;
      const dao = params.state.daos[spec.daoId];
      const isCapital = spec.id === 'pf_jingzhao';
      const isSeat = dao?.seatPfId === spec.id;
      const isOccupied = Boolean(pf.occupiedBy);
      const isSieged = besiegedPfSet.has(spec.id);

      const tx = worldToTableX(spec.cx);
      const tz = worldToTableZ(spec.cy);
      const gy = this.getReliefY(spec.cx, spec.cy);

      if (isCapital) {
        // Grand multi-part Imperial Palace citadel (off-center slightly north so label stays crisp)
        const palace = this.buildMiniCitadel(1.18, false);
        palace.position.set(tx, gy, tz - 0.14);
        this.citiesGroup.add(palace);
      } else if (isOccupied || isSieged) {
        // Occupied / besieged fortress with glowing cinnabar beacon
        const tower = new THREE.Mesh(this.sharedBox, this.matStoneDark);
        tower.scale.set(0.16, 0.18, 0.16);
        tower.position.set(tx, gy + 0.08, tz - 0.12);
        tower.castShadow = !this.isSoftwareGl;
        this.citiesGroup.add(tower);

        const beacon = new THREE.Mesh(this.sharedSphere, this.matCinnabarGlow);
        beacon.scale.setScalar(0.11);
        beacon.position.set(tx, gy + 0.25, tz - 0.12);
        this.citiesGroup.add(beacon);
        this.siegeBeacons.push({ mesh: beacon, baseScale: 0.11, phase: spec.cx * 0.05 });
      } else if (isSeat) {
        // Compact dao seat drum tower
        const base = new THREE.Mesh(this.sharedBox, this.matStoneWall);
        base.scale.set(0.17, 0.1, 0.17);
        base.position.set(tx, gy + 0.045, tz - 0.12);
        base.castShadow = !this.isSoftwareGl;
        this.citiesGroup.add(base);

        const roof = new THREE.Mesh(this.sharedCone, params.viewMode === 'war' ? this.matTimber : this.matJadeTrim);
        roof.scale.set(0.24, 0.1, 0.24);
        roof.rotation.y = Math.PI * 0.25;
        roof.position.set(tx, gy + 0.135, tz - 0.12);
        roof.castShadow = !this.isSoftwareGl;
        this.citiesGroup.add(roof);
      }
    }

    // Western pass fort marker (Shimen) seated naturally on the relief ridge saddle
    if (params.viewMode !== 'census') {
      const [sx, sy] = SHIMEN_PASS_POS;
      const shimen = this.buildMiniCitadel(0.68, true);
      shimen.position.set(worldToTableX(sx), this.getReliefY(sx, sy), worldToTableZ(sy));
      this.citiesGroup.add(shimen);
    }
  }

  private addCurvedArrow(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    role: 'friendly' | 'enemy' | 'march',
    phaseOffset: number
  ): void {
    const x0 = worldToTableX(fromX);
    const z0 = worldToTableZ(fromY);
    const x1 = worldToTableX(toX);
    const z1 = worldToTableZ(toY);
    const y0 = this.getReliefY(fromX, fromY) + 0.08;
    const y1 = this.getReliefY(toX, toY) + 0.08;

    const dist = Math.hypot(x1 - x0, z1 - z0);
    if (dist < 0.18) return;

    // Slight lateral curve so opposing arrows never overlap cleanly
    const nx = -(z1 - z0) / dist;
    const nz = (x1 - x0) / dist;
    const midX = (x0 + x1) * 0.5 + nx * Math.min(0.45, dist * 0.12);
    const midZ = (z0 + z1) * 0.5 + nz * Math.min(0.45, dist * 0.12);
    const arcH = Math.max(0.55, Math.min(1.45, dist * 0.28 + 0.25));

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x0, y0, z0),
      new THREE.Vector3(midX, Math.max(y0, y1) + arcH, midZ),
      new THREE.Vector3(x1, y1, z1)
    );

    const shaftMat =
      role === 'friendly'
        ? this.matArrowFriendly
        : role === 'enemy'
        ? this.matArrowEnemy
        : this.matArrowMarch;
    const beadMat =
      role === 'friendly'
        ? this.matBeadFriendly
        : role === 'enemy'
        ? this.matBeadEnemy
        : this.matBeadMarch;

    const tubeGeo = new THREE.TubeGeometry(curve, 24, role === 'march' ? 0.042 : 0.032, 6, false);
    const tube = new THREE.Mesh(tubeGeo, shaftMat);
    tube.castShadow = !this.isSoftwareGl;
    this.arrowsGroup.add(tube);

    // Arrowhead cone aligned to curve tangent near destination
    const endPt = curve.getPoint(0.95);
    const tangent = curve.getTangent(0.95).normalize();
    const head = new THREE.Mesh(this.sharedCone, shaftMat);
    head.scale.set(role === 'march' ? 0.14 : 0.12, 0.26, role === 'march' ? 0.14 : 0.12);
    head.position.copy(endPt);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    this.arrowsGroup.add(head);

    // Animated marching beads gliding along arc
    const beads: THREE.Mesh[] = [];
    for (let b = 0; b < 3; b++) {
      const bead = new THREE.Mesh(this.sharedSphere, beadMat);
      bead.scale.setScalar(role === 'march' ? 0.088 : 0.072);
      const t = (b / 3 + phaseOffset) % 1;
      bead.position.copy(curve.getPoint(t));
      this.arrowsGroup.add(bead);
      beads.push(bead);
    }

    this.animatedArrows.push({
      curve,
      beads,
      speed: role === 'march' ? 0.28 : 0.34,
      basePhase: phaseOffset,
    });
  }

  private rebuildArrows(params: RenderStrategicMapParams): void {
    // Only dispose TubeGeometries created here (keep shared mats & primitives!)
    for (const child of [...this.arrowsGroup.children]) {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry && mesh.geometry !== this.sharedCone && mesh.geometry !== this.sharedSphere) {
        mesh.geometry.dispose();
      }
      this.arrowsGroup.remove(child);
    }
    this.animatedArrows = [];

    if (params.viewMode === 'census') return;

    // 1. Tactical adjacency arrows in war view
    if (params.viewMode === 'war' && params.tacticalArrows) {
      params.tacticalArrows.forEach((a, idx) => {
        this.addCurvedArrow(
          a.fromX,
          a.fromY,
          a.toX,
          a.toY,
          a.stance === 'friendly_attack' ? 'friendly' : 'enemy',
          idx * 0.23
        );
      });
    }

    // 2. Active marching campaigns in overview & war view
    const pfLookup = new Map(params.prefectureSpecs.map((s) => [s.id, s]));
    params.state.campaigns.forEach((cmp, idx) => {
      const dao = params.state.daos[cmp.daoId];
      const srcPf = dao?.seatPfId ? pfLookup.get(dao.seatPfId) : undefined;
      const dstPf = cmp.prefectureId ? pfLookup.get(cmp.prefectureId) : undefined;
      const dstZone =
        cmp.zoneId === 'bd_wall_pass'
          ? { x: XUANSHUO_PASS_POS[0], y: XUANSHUO_PASS_POS[1] }
          : ZONE_COORDS[cmp.zoneId];
      const toPt = dstPf ? { x: dstPf.cx, y: dstPf.cy } : dstZone;
      if (srcPf && toPt) {
        this.addCurvedArrow(srcPf.cx, srcPf.cy, toPt.x, toPt.y, 'march', idx * 0.31);
      }
    });
  }

  private rebuildSelectionRing(params: RenderStrategicMapParams): void {
    for (const child of [...this.selectionGroup.children]) {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      this.selectionGroup.remove(child);
    }
    this.selectionRings = [];

    let wx: number | null = null;
    let wy: number | null = null;
    let radius = 0.56;

    if (params.activePfId) {
      const spec = params.prefectureSpecs.find((s) => s.id === params.activePfId);
      if (spec) {
        wx = spec.cx;
        wy = spec.cy;
        radius = 0.58;
      }
    } else if (params.selectedZoneId) {
      if (params.selectedZoneId === 'bd_wall_pass') {
        wx = XUANSHUO_PASS_POS[0];
        wy = XUANSHUO_PASS_POS[1];
      } else if (params.viewMode !== 'war' || isZoneBorderingEmpire(params.state, params.selectedZoneId)) {
        const pt = ZONE_COORDS[params.selectedZoneId];
        if (pt) {
          wx = pt.x;
          wy = pt.y;
        }
      }
      radius = 0.5;
    } else if (params.selectedDaoId) {
      const meta = params.daoOutlineMeta[params.selectedDaoId as DaoId];
      if (meta) {
        wx = meta.ovalX;
        wy = meta.ovalY;
        radius = 0.92;
      }
    }

    if (wx === null || wy === null) return;

    const ringGeo = new THREE.RingGeometry(radius * 0.86, radius, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, this.matBrassRing);
    ring.position.set(worldToTableX(wx), this.getReliefY(wx, wy) + 0.055, worldToTableZ(wy));
    this.selectionGroup.add(ring);
    this.selectionRings.push(ring);
  }

  public resetView(): void {
    this.startCameraTransition(DEFAULT_CAM_POS.clone(), DEFAULT_CAM_TARGET.clone(), 480);
  }

  public setTopDownView(): void {
    this.startCameraTransition(new THREE.Vector3(0, 17.6, 1.4), new THREE.Vector3(0, 0, 0), 480);
  }

  public setAngledView(): void {
    this.startCameraTransition(new THREE.Vector3(-2.4, 9.8, 11.4), new THREE.Vector3(0, 0.1, 0.3), 500);
  }

  private startCameraTransition(pos: THREE.Vector3, target: THREE.Vector3, duration: number): void {
    this.camAnim = {
      startPos: this.camera.position.clone(),
      endPos: pos,
      startTarget: this.controls.target.clone(),
      endTarget: target,
      t0: performance.now(),
      duration,
    };
    this.requestRender();
    this.ensureAnimationLoopIfNeeded();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(200, this.container.clientWidth);
    const h = Math.max(150, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.requestRender();
  }

  private handleControlsStart = (): void => {
    this.isDraggingOrbit = true;
    this.camAnim = null;
    this.ensureAnimationLoopIfNeeded();
  };

  private handleControlsEnd = (): void => {
    this.isDraggingOrbit = false;
    this.requestRender();
  };

  private handleControlsChange = (): void => {
    // Clamp pan target softly onto sand-table bounds
    const maxPanX = TABLE_W * 0.44;
    const maxPanZ = TABLE_D * 0.44;
    this.controls.target.x = Math.max(-maxPanX, Math.min(maxPanX, this.controls.target.x));
    this.controls.target.z = Math.max(-maxPanZ, Math.min(maxPanZ, this.controls.target.z));
    this.controls.target.y = Math.max(0, Math.min(0.8, this.controls.target.y));
    this.requestRender();
  };

  private raycastMapWorld(clientX: number, clientY: number): { wx: number; wy: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.reliefMesh, false);
    if (hits.length === 0 || !hits[0].uv) return null;
    const uv = hits[0].uv;
    return {
      wx: Math.max(0, Math.min(MAP_WORLD_W, uv.x * MAP_WORLD_W)),
      wy: Math.max(0, Math.min(MAP_WORLD_H, (1 - uv.y) * MAP_WORLD_H)),
    };
  }

  private performHitTest(clientX: number, clientY: number): MapHitResult {
    if (!this.latestParams) return null;
    const pt = this.raycastMapWorld(clientX, clientY);
    if (!pt) return null;
    const identityParams: RenderStrategicMapParams = {
      ...this.latestParams,
      camera: { cx: MAP_WORLD_W / 2, cy: MAP_WORLD_H / 2, zoom: 1 },
      canvasW: MAP_WORLD_W,
      canvasH: MAP_WORLD_H,
      overlayMode: true,
    };
    return hitTestStrategicMap(this.hitCtx, identityParams, pt.wx, pt.wy);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.pointerDownPos || this.isDraggingOrbit) return;
    const now = performance.now();
    if (now - this.hoverThrottleTs < 64) return;
    this.hoverThrottleTs = now;

    const hit = this.performHitTest(e.clientX, e.clientY);
    const pfId = hit?.kind === 'prefecture' ? hit.pfId : null;
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    if (pfId !== this.lastHoverPf) {
      this.lastHoverPf = pfId;
      this.callbacks.onHoverPrefecture(pfId);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const start = this.pointerDownPos;
    this.pointerDownPos = null;
    if (!start || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (moved >= 6) return; // dragged to orbit/pan

    const hit = this.performHitTest(e.clientX, e.clientY);
    this.callbacks.onHit(hit);
  };

  private handlePointerLeave = (): void => {
    if (this.lastHoverPf !== null) {
      this.lastHoverPf = null;
      this.callbacks.onHoverPrefecture(null);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebGLFailed();
  };

  private needsContinuousAnimation(): boolean {
    return (
      this.animatedArrows.length > 0 ||
      this.siegeBeacons.length > 0 ||
      this.selectionRings.length > 0 ||
      this.camAnim !== null ||
      this.isDraggingOrbit
    );
  }

  private requestRender(): void {
    if (this.disposed) return;
    this.renderRequested = true;
    this.ensureAnimationLoopIfNeeded();
  }

  private ensureAnimationLoopIfNeeded(): void {
    if (this.disposed || this.rafId !== null) return;
    this.lastFrameTs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    this.rafId = null;
    if (this.disposed) return;

    if (document.hidden) {
      if (this.needsContinuousAnimation() || this.renderRequested) {
        this.rafId = requestAnimationFrame(this.tick);
      }
      return;
    }

    const isInteractive =
      this.camAnim !== null || this.isDraggingOrbit || this.renderRequested;
    // 空闲态箭头/烽火/选中环呼吸限频至 ~30fps（软件渲染放宽至 ~18fps），避免无操作时满载 GPU 队列
    const idleInterval = this.isSoftwareGl ? 56 : 32;
    if (!isInteractive && now - this.lastRenderTs < idleInterval) {
      if (this.needsContinuousAnimation()) {
        this.rafId = requestAnimationFrame(this.tick);
      }
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTs) / 1000));
    this.lastFrameTs = now;

    // WebGL2 fence sync pacing so software/slow GPUs never build an input lag queue
    if (this.isWebGL2 && this.pendingFence) {
      const gl2 = this.gl as WebGL2RenderingContext;
      const status = gl2.clientWaitSync(this.pendingFence, 0, 0);
      if (status === gl2.TIMEOUT_EXPIRED && now - this.pendingFenceTs < 250) {
        this.rafId = requestAnimationFrame(this.tick);
        return;
      }
      gl2.deleteSync(this.pendingFence);
      this.pendingFence = null;
    }

    let didAnimate = false;

    // Smooth camera preset transition
    if (this.camAnim) {
      const raw = Math.min(1, (now - this.camAnim.t0) / this.camAnim.duration);
      const ease = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, ease);
      this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, ease);
      if (raw >= 1) this.camAnim = null;
      didAnimate = true;
    }

    const dampingChanged = this.controls.update();

    // Animate curved battle arrow beads
    if (this.animatedArrows.length > 0) {
      this.animPhase += dt;
      for (let i = 0; i < this.animatedArrows.length; i++) {
        const entry = this.animatedArrows[i];
        const count = entry.beads.length;
        for (let b = 0; b < count; b++) {
          const t = (this.animPhase * entry.speed + entry.basePhase + b / count) % 1;
          entry.beads[b].position.copy(entry.curve.getPoint(t));
        }
      }
      didAnimate = true;
    }

    // Gentle beacon glow pulse on besieged / occupied forts
    if (this.siegeBeacons.length > 0) {
      const pulsePhase = now * 0.004;
      for (let i = 0; i < this.siegeBeacons.length; i++) {
        const b = this.siegeBeacons[i];
        const s = b.baseScale * (1 + 0.18 * Math.sin(pulsePhase + b.phase));
        b.mesh.scale.setScalar(s);
      }
      didAnimate = true;
    }

    // Subtle selection ring breathing scale
    if (this.selectionRings.length > 0) {
      const s = 1 + 0.045 * Math.sin(now * 0.0036);
      for (let i = 0; i < this.selectionRings.length; i++) {
        this.selectionRings[i].scale.set(s, 1, s);
      }
      didAnimate = true;
    }

    if (this.renderRequested || didAnimate || dampingChanged) {
      this.renderRequested = false;
      this.lastRenderTs = now;
      this.renderer.render(this.scene, this.camera);
      if (this.isWebGL2) {
        const gl2 = this.gl as WebGL2RenderingContext;
        this.pendingFence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        this.pendingFenceTs = now;
        gl2.flush();
      }
    }

    if (this.needsContinuousAnimation() || dampingChanged || this.renderRequested) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.isWebGL2 && this.pendingFence) {
      (this.gl as WebGL2RenderingContext).deleteSync(this.pendingFence);
      this.pendingFence = null;
    }
    this.resizeObserver.disconnect();
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('end', this.handleControlsEnd);
    this.controls.dispose();

    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);

    disposeObjectTree(this.wallGroup);
    disposeObjectTree(this.citiesGroup);
    disposeObjectTree(this.arrowsGroup);
    disposeObjectTree(this.selectionGroup);
    disposeObjectTree(this.scene);

    this.sharedBox.dispose();
    this.sharedCyl.dispose();
    this.sharedCone.dispose();
    this.sharedSphere.dispose();

    this.mapTexture.dispose();
    this.roughnessTex?.dispose();
    this.shadowDiscTex.dispose();
    this.plaqueTextures.forEach((t) => t.dispose());
    [this.lacquerMaps, this.bronzeMaps].forEach((set) => {
      set.map.dispose();
      set.roughnessMap.dispose();
      set.bumpMap.dispose();
    });
    this.envTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
