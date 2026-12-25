import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * 《御衡》全站 3D 宫阙统一视觉体系（屋檐 / 御匾 / 底栏御案共用）：
 * - 统一色域：紫檀大漆、宫廷朱红大漆、矿物石青蓝、矿物石绿青、锤揲鎏金、沉古青铜
 * - 统一光照：左上暖金御日主光（统一入射矢量）+ 青穹暖案半球光 + 右后琥珀轮廓光
 * - 统一渲染管线：SRGBColorSpace + ACESFilmicToneMapping + 统一曝光与 RoomEnvironment 反射强度
 * - 统一材质体系：大漆部件共享清漆罩面（clearcoat），金属共享锤揲鎏金 PBR 参数
 */
export const PALACE_3D_PALETTE = {
  // 1. 宫廷朱红大漆（御匾雕花四框、底栏「结束本季」御批台座、器物朱漆）
  cinnabarTop: '#AA2724',
  cinnabarMid: '#861918',
  cinnabarDeep: '#590E0E',

  // 2. 紫檀深木大漆（屋檐额枋/斗拱主木、底栏御案主台座与键台）
  rosewoodTop: '#4A3123',
  rosewoodMid: '#301F16',
  rosewoodDeep: '#1D120D',

  // 3. 望板暗朱大漆（飞檐深井底壁）
  soffitTop: '#4D1A18',
  soffitMid: '#33100F',
  soffitDeep: '#1C0808',

  // 4. 矿物石青蓝（御匾匾心、屋檐和玺彩画主青、底栏微镶青金饰条）
  azuriteTop: '#1E4C9F',
  azuriteMid: '#143578',
  azuriteDeep: '#0B204E',

  // 5. 矿物石绿青（屋檐青绿飞椽、和玺彩画辅绿、斗拱彩绘，呼应底栏青玉）
  malachiteTop: '#316C63',
  malachiteMid: '#214E48',
  malachiteDeep: '#13312D',

  // 6. 御用锤揲鎏金与沉古青铜
  goldBright: '#F9E3A6',
  goldMid: '#DBAF56',
  goldDeep: '#A07124',
  bronzeBright: '#E5C479',
  bronzeMid: '#BF9342',
  bronzeDeep: '#8A6321',
} as const;

export const PALACE_3D_RENDER = {
  toneMappingExposure: 1.08,
  environmentIntensity: 0.56,
} as const;

export const PALACE_3D_LIGHTS = {
  // 统一左上→右下暖金御日主光方向（单位向量）
  keyDir: new THREE.Vector3(-0.78, 0.54, 0.32).normalize(),
  keyColor: 0xfff0d2,
  // 统一冷暖半球环境光（青灰宫穹 + 暖红木案反光）
  hemiSkyColor: 0xd6e1ee,
  hemiGroundColor: 0x381e15,
  hemiIntensity: 0.62,
  // 统一右后琥珀轮廓光方向（单位向量）
  rimDir: new THREE.Vector3(0.76, 0.28, -0.58).normalize(),
  rimColor: 0xf0ba6e,
  rimIntensity: 0.62,
} as const;

/**
 * 统一配置 WebGLRenderer 色域、色调映射、曝光与阴影管线
 */
export function configurePalaceRenderer(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): void {
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = PALACE_3D_RENDER.toneMappingExposure;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
}

/**
 * 统一生成 RoomEnvironment 工作室环境反射贴图，保证三块 3D 的金属与大漆高光完全一致
 */
export function setupPalaceEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
): { pmremGenerator: THREE.PMREMGenerator; envRenderTarget: THREE.WebGLRenderTarget } {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envRenderTarget.texture;
  scene.environmentIntensity = PALACE_3D_RENDER.environmentIntensity;
  roomEnv.dispose();
  return { pmremGenerator, envRenderTarget };
}

export interface PalaceLightingRigOptions {
  isSoftwareGl: boolean;
  keyDistance: number;
  keyIntensity: number;
  keyTarget?: THREE.Vector3;
  shadowMapSize?: [number, number];
  shadowBounds?: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    near: number;
    far: number;
    bias?: number;
    normalBias?: number;
  };
  rimDistance?: number;
  rimIntensity?: number;
  hemiIntensity?: number;
}

/**
 * 统一搭建「左上暖金主光 → 右下投射暗影 + 右后琥珀轮廓光 + 青穹暖案半球光」宫廷三点布光
 */
export function setupPalaceLightingRig(
  scene: THREE.Scene,
  opts: PalaceLightingRigOptions,
): {
  hemiLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
} {
  const hemiLight = new THREE.HemisphereLight(
    PALACE_3D_LIGHTS.hemiSkyColor,
    PALACE_3D_LIGHTS.hemiGroundColor,
    opts.hemiIntensity ?? PALACE_3D_LIGHTS.hemiIntensity,
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(PALACE_3D_LIGHTS.keyColor, opts.keyIntensity);
  const target = opts.keyTarget ?? new THREE.Vector3(0, 0, 0);
  keyLight.position.copy(target).addScaledVector(PALACE_3D_LIGHTS.keyDir, opts.keyDistance);
  keyLight.target.position.copy(target);
  scene.add(keyLight.target);

  if (!opts.isSoftwareGl && opts.shadowBounds) {
    keyLight.castShadow = true;
    const [sw, sh] = opts.shadowMapSize ?? [2048, 1024];
    keyLight.shadow.mapSize.set(sw, sh);
    keyLight.shadow.camera.near = opts.shadowBounds.near;
    keyLight.shadow.camera.far = opts.shadowBounds.far;
    keyLight.shadow.camera.left = opts.shadowBounds.left;
    keyLight.shadow.camera.right = opts.shadowBounds.right;
    keyLight.shadow.camera.top = opts.shadowBounds.top;
    keyLight.shadow.camera.bottom = opts.shadowBounds.bottom;
    keyLight.shadow.bias = opts.shadowBounds.bias ?? -0.0005;
    keyLight.shadow.normalBias = opts.shadowBounds.normalBias ?? 0.018;
  }
  scene.add(keyLight);

  const rimDist = opts.rimDistance ?? opts.keyDistance * 0.85;
  const rimLight = new THREE.DirectionalLight(
    PALACE_3D_LIGHTS.rimColor,
    opts.rimIntensity ?? PALACE_3D_LIGHTS.rimIntensity,
  );
  rimLight.position.copy(target).addScaledVector(PALACE_3D_LIGHTS.rimDir, rimDist);
  scene.add(rimLight);

  return { hemiLight, keyLight, rimLight };
}
