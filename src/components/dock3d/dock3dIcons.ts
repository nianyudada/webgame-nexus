import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { DockEmblemId } from './dock3dTextures';

export interface DockIconPalette {
  bronze: THREE.MeshStandardMaterial;
  bronzeBright: THREE.MeshStandardMaterial;
  cinnabar: THREE.MeshStandardMaterial;
  jade: THREE.MeshPhysicalMaterial;
  ivory: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  paperScroll: THREE.MeshStandardMaterial;
  mapScrollFace: THREE.MeshStandardMaterial;
}

/**
 * 集中创建宫城十殿与九州舆图的真实 3D 微缩雕塑图标：
 * 每一枚均忠实呼应 ChineseHallIcons.tsx 的传统宋韵器物轮廓，
 * 由多件几何体组合而成，在左上→右向主光下呈现清晰立体明暗与长影。
 */
export function build3DHallIcon(
  id: DockEmblemId,
  pal: DockIconPalette,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const root = new THREE.Group();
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
    root.add(m);
    return m;
  };

  switch (id) {
    case 'map': {
      // 九州舆图：竖立挂轴山河卷（紫檀底托 + 宣纸立轴画心 + 上下轴杆金帽 + 朱丝挂绳）
      // 底层暗木托座与托柱
      add(new RoundedBoxGeometry(0.46, 0.044, 0.24, 2, 0.01), pal.darkWood, 0, 0.022, 0.01);
      add(new THREE.BoxGeometry(0.036, 0.075, 0.042), pal.bronze, -0.18, 0.06, 0.04);
      add(new THREE.BoxGeometry(0.036, 0.075, 0.042), pal.bronze, 0.18, 0.06, 0.04);

      // 微微后仰 8° 的竖卷主体，正对镜头呈现青绿山水画芯
      const scrollGroup = new THREE.Group();
      scrollGroup.position.set(0, 0.34, 0.0);
      scrollGroup.rotation.x = -0.14;

      const sAdd = (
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
        scrollGroup.add(m);
        return m;
      };

      // 竖向宣纸厚轴背板
      sAdd(new RoundedBoxGeometry(0.38, 0.48, 0.028, 2, 0.006), pal.paperScroll, 0, 0, 0);
      // 正面青绿山水舆图画芯
      const faceMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(0.355, 0.455)), pal.mapScrollFace);
      faceMesh.position.set(0, 0, 0.0155);
      faceMesh.receiveShadow = true;
      scrollGroup.add(faceMesh);

      // 上下紫檀卷轴圆杆（水平横置）与两端鎏金轴头
      for (const ryPos of [0.245, -0.245]) {
        const radius = ryPos < 0 ? 0.036 : 0.028;
        sAdd(new THREE.CylinderGeometry(radius, radius, 0.47, 16), pal.darkWood, 0, ryPos, 0.006, 0, 0, Math.PI / 2);
        for (const side of [-1, 1]) {
          // 金环套箍
          sAdd(
            new THREE.CylinderGeometry(radius * 1.15, radius * 1.15, 0.028, 14),
            pal.bronze,
            side * 0.225,
            ryPos,
            0.006,
            0,
            0,
            Math.PI / 2,
          );
          // 鎏金轴头圆帽
          sAdd(
            new THREE.SphereGeometry(radius * 1.24, 12, 10),
            pal.bronzeBright,
            side * 0.258,
            ryPos,
            0.006,
          );
        }
      }

      // 顶部朱丝挂绳与鎏金挂环
      const cordCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.14, 0.265, 0.004),
        new THREE.Vector3(-0.055, 0.325, 0.004),
        new THREE.Vector3(0, 0.355, 0.004),
        new THREE.Vector3(0.055, 0.325, 0.004),
        new THREE.Vector3(0.14, 0.265, 0.004),
      ]);
      sAdd(new THREE.TubeGeometry(cordCurve, 16, 0.009, 8, false), pal.cinnabar, 0, 0, 0);
      sAdd(new THREE.TorusGeometry(0.026, 0.008, 8, 14), pal.bronzeBright, 0, 0.365, 0.004);

      root.add(scrollGroup);
      break;
    }

    case 'home': {
      // 大内宫城：重檐歇山宫阙（须弥石台 + 四柱朱门 + 上下飞檐 + 正脊宝顶）
      add(new RoundedBoxGeometry(0.68, 0.08, 0.44, 2, 0.014), pal.ivory, 0, 0.04, 0);
      add(new THREE.BoxGeometry(0.54, 0.19, 0.28), pal.cinnabar, 0, 0.17, 0);
      // 殿门拱洞暗木
      add(new THREE.BoxGeometry(0.14, 0.15, 0.04), pal.darkWood, 0, 0.15, 0.135);
      // 四根立柱
      for (const px of [-0.22, -0.11, 0.11, 0.22]) {
        add(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8), pal.bronzeBright, px, 0.175, 0.155);
      }
      // 下层大飞檐
      add(new THREE.ConeGeometry(0.46, 0.15, 4), pal.bronze, 0, 0.32, 0, 0, Math.PI / 4);
      // 上层阁身
      add(new THREE.BoxGeometry(0.32, 0.11, 0.18), pal.cinnabar, 0, 0.41, 0);
      // 上层重檐歇山顶
      add(new THREE.ConeGeometry(0.3, 0.16, 4), pal.bronzeBright, 0, 0.51, 0, 0, Math.PI / 4);
      // 正脊鸱吻
      add(new THREE.BoxGeometry(0.24, 0.032, 0.035), pal.bronzeBright, 0, 0.585, 0);
      add(new THREE.SphereGeometry(0.025, 8, 8), pal.bronzeBright, -0.12, 0.605, 0);
      add(new THREE.SphereGeometry(0.025, 8, 8), pal.bronzeBright, 0.12, 0.605, 0);
      break;
    }

    case 'xuanzheng': {
      // 宣政殿：五扇九曲御屏 + 日轮云纹 + 双象牙朝笏
      add(new RoundedBoxGeometry(0.66, 0.07, 0.36, 2, 0.012), pal.darkWood, 0, 0.035, 0);
      // 中扇主屏
      add(new RoundedBoxGeometry(0.18, 0.46, 0.045, 2, 0.01), pal.bronze, 0, 0.29, -0.04);
      // 日轮鎏金圆璧
      add(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 18), pal.bronzeBright, 0, 0.35, -0.01, Math.PI / 2);
      // 左右折扇（呈八字围抱御案）
      add(new RoundedBoxGeometry(0.14, 0.39, 0.04, 2, 0.008), pal.cinnabar, -0.15, 0.26, 0.0, 0, 0.42);
      add(new RoundedBoxGeometry(0.14, 0.39, 0.04, 2, 0.008), pal.cinnabar, 0.15, 0.26, 0.0, 0, -0.42);
      add(new RoundedBoxGeometry(0.11, 0.31, 0.038, 2, 0.008), pal.bronze, -0.25, 0.22, 0.08, 0, 0.78);
      add(new RoundedBoxGeometry(0.11, 0.31, 0.038, 2, 0.008), pal.bronze, 0.25, 0.22, 0.08, 0, -0.78);
      // 前方双朝笏
      add(new RoundedBoxGeometry(0.052, 0.28, 0.024, 2, 0.006), pal.ivory, -0.12, 0.2, 0.14, -0.18, 0.1, -0.1);
      add(new RoundedBoxGeometry(0.052, 0.28, 0.024, 2, 0.006), pal.ivory, 0.12, 0.2, 0.14, -0.18, -0.1, 0.1);
      break;
    }

    case 'zichen': {
      // 紫宸殿：折本奏疏 + 斜置狼毫御笔 + 方钮小玉玺
      for (let i = 0; i < 4; i++) {
        const tilt = i % 2 === 0 ? 0.32 : -0.32;
        add(
          new RoundedBoxGeometry(0.13, 0.38, 0.026, 2, 0.005),
          i === 0 ? pal.cinnabar : pal.ivory,
          -0.21 + i * 0.1,
          0.21,
          -0.02 + (i % 2) * 0.035,
          0,
          tilt,
        );
      }
      // 笔架 + 斜置朱杆御笔
      add(new THREE.CylinderGeometry(0.022, 0.02, 0.56, 10), pal.cinnabar, 0.22, 0.28, 0.02, 0.15, 0, -0.45);
      add(new THREE.ConeGeometry(0.028, 0.1, 10), pal.darkWood, 0.1, 0.055, 0.055, 0.15, 0, -0.45 + Math.PI);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 10), pal.bronzeBright, 0.33, 0.49, -0.01, 0.15, 0, -0.45);
      // 右前方钮青玉小玺
      add(new RoundedBoxGeometry(0.17, 0.11, 0.17, 2, 0.016), pal.jade, 0.19, 0.06, 0.16);
      add(new THREE.TorusGeometry(0.042, 0.015, 8, 14, Math.PI), pal.bronzeBright, 0.19, 0.115, 0.16);
      break;
    }

    case 'shumi': {
      // 枢密院：纯中式兵械（紫檀兵器架 + 交叉双杆方天画戟配朱红缨穗 + 横置百炼钢环首汉剑）
      // 底层紫檀兵器托架
      add(new RoundedBoxGeometry(0.58, 0.046, 0.22, 2, 0.01), pal.darkWood, 0, 0.023, 0.02);
      for (const side of [-1, 1]) {
        add(new RoundedBoxGeometry(0.048, 0.17, 0.06, 2, 0.008), pal.darkWood, side * 0.2, 0.11, 0.06);
        add(new THREE.TorusGeometry(0.034, 0.01, 6, 12, Math.PI), pal.bronzeBright, side * 0.2, 0.205, 0.06, 0, 0, Math.PI);
      }

      // 构建两杆交叉方天画戟（左杆与右杆）
      const spearBladeShape = new THREE.Shape();
      spearBladeShape.moveTo(0, 0.185);
      spearBladeShape.quadraticCurveTo(0.038, 0.07, 0.028, 0);
      spearBladeShape.lineTo(0, -0.022);
      spearBladeShape.lineTo(-0.028, 0);
      spearBladeShape.quadraticCurveTo(-0.038, 0.07, 0, 0.185);

      // 月牙小枝轮廓
      const crescentShape = new THREE.Shape();
      crescentShape.moveTo(0.014, 0.065);
      crescentShape.quadraticCurveTo(0.095, 0.085, 0.105, -0.018);
      crescentShape.quadraticCurveTo(0.078, -0.078, 0.014, -0.052);
      crescentShape.quadraticCurveTo(0.058, -0.028, 0.056, 0.006);
      crescentShape.quadraticCurveTo(0.054, 0.036, 0.014, 0.026);
      crescentShape.closePath();

      for (const side of [-1, 1]) {
        const halberd = new THREE.Group();
        halberd.position.set(0, 0.31, -0.06 + (side > 0 ? 0.012 : -0.012));
        halberd.rotation.z = side * -0.5;

        const hAdd = (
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
          halberd.add(m);
          return m;
        };

        // 紫檀黑漆长杆 + 鎏金鐏尾与吞口箍
        hAdd(new THREE.CylinderGeometry(0.016, 0.018, 0.56, 10), pal.darkWood, 0, -0.04, 0);
        hAdd(new THREE.ConeGeometry(0.02, 0.065, 8), pal.bronzeBright, 0, -0.34, 0, Math.PI);
        hAdd(new THREE.CylinderGeometry(0.024, 0.022, 0.046, 10), pal.bronzeBright, 0, 0.22, 0);

        // 朱红丝缨（红缨束腰垂穗）
        hAdd(new THREE.ConeGeometry(0.046, 0.095, 12), pal.cinnabar, 0, 0.165, 0);
        hAdd(new THREE.TorusGeometry(0.024, 0.008, 6, 12), pal.bronzeBright, 0, 0.205, 0, Math.PI / 2);

        // 精钢直刺主枪尖
        const tipGeo = new THREE.ExtrudeGeometry(spearBladeShape, {
          depth: 0.014,
          bevelEnabled: true,
          bevelSize: 0.005,
          bevelThickness: 0.005,
          bevelSegments: 2,
        });
        tipGeo.translate(0, 0, -0.007);
        hAdd(tipGeo, pal.steel, 0, 0.24, 0);

        // 两侧方天双月牙刃（百炼精钢）
        for (const cSide of [-1, 1]) {
          const cGeo = new THREE.ExtrudeGeometry(crescentShape, {
            depth: 0.01,
            bevelEnabled: true,
            bevelSize: 0.004,
            bevelThickness: 0.004,
            bevelSegments: 2,
          });
          cGeo.translate(0, 0, -0.005);
          const cMesh = hAdd(cGeo, pal.steel, 0, 0.275, 0);
          if (cSide < 0) cMesh.scale.x = -1;
        }

        root.add(halberd);
      }

      // 前置横卧中式环首汉剑 / 唐横刀（百炼花纹钢刃 + 鎏金云头剑格 + 朱绳缠柄 + 鎏金环首）
      const sword = new THREE.Group();
      sword.position.set(0.02, 0.215, 0.072);
      sword.rotation.set(0.08, -0.06, -0.07);

      const swAdd = (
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
        sword.add(m);
        return m;
      };

      // 八面汉剑钢刃
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.12, 0.032);
      bladeShape.lineTo(0.24, 0.023);
      bladeShape.lineTo(0.32, 0);
      bladeShape.lineTo(0.24, -0.023);
      bladeShape.lineTo(-0.12, -0.032);
      bladeShape.closePath();
      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelSize: 0.005,
        bevelThickness: 0.005,
        bevelSegments: 2,
      });
      bladeGeo.translate(0, 0, -0.006);
      swAdd(bladeGeo, pal.steel, 0, 0, 0);
      // 剑脊金线微棱
      swAdd(new THREE.BoxGeometry(0.34, 0.008, 0.02), pal.bronzeBright, 0.06, 0, 0);

      // 鎏金云头剑格（护手）
      swAdd(new RoundedBoxGeometry(0.038, 0.135, 0.044, 2, 0.009), pal.bronzeBright, -0.135, 0, 0);
      swAdd(new THREE.SphereGeometry(0.022, 8, 8), pal.bronze, -0.135, 0.068, 0);
      swAdd(new THREE.SphereGeometry(0.022, 8, 8), pal.bronze, -0.135, -0.068, 0);

      // 朱红丝绳缠柄 + 鎏金束环
      swAdd(new THREE.CylinderGeometry(0.021, 0.024, 0.145, 10), pal.cinnabar, -0.225, 0, 0, 0, 0, Math.PI / 2);
      for (const gx of [-0.18, -0.225, -0.27]) {
        swAdd(new THREE.TorusGeometry(0.024, 0.006, 6, 12), pal.bronzeBright, gx, 0, 0, 0, Math.PI / 2, 0);
      }

      // 经典汉唐环首剑柄圆环
      swAdd(new THREE.TorusGeometry(0.036, 0.011, 8, 16), pal.bronzeBright, -0.325, 0, 0);

      root.add(sword);
      break;
    }

    case 'dasinong': {
      // 司农寺：外圆内方古钱 + 两侧嘉禾稻穗
      const coinShape = new THREE.Shape();
      coinShape.absarc(0, 0, 0.21, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.moveTo(-0.072, -0.072);
      hole.lineTo(0.072, -0.072);
      hole.lineTo(0.072, 0.072);
      hole.lineTo(-0.072, 0.072);
      hole.closePath();
      coinShape.holes.push(hole);
      const coinGeo = new THREE.ExtrudeGeometry(coinShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      });
      coinGeo.center();
      add(coinGeo, pal.bronzeBright, 0, 0.27, 0);
      // 底座小台
      add(new RoundedBoxGeometry(0.32, 0.055, 0.2, 2, 0.01), pal.darkWood, 0, 0.028, 0);
      // 两侧环抱嘉禾麦穗（多颗金麦粒排列成弧）
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const ang = 0.28 + i * 0.34;
          const x = side * Math.sin(ang) * 0.32;
          const y = 0.1 + i * 0.085;
          add(
            new THREE.SphereGeometry(0.042 - i * 0.003, 8, 8),
            pal.bronze,
            x,
            y,
            0.01,
            0,
            0,
            side * -0.5,
          ).scale.set(0.65, 1.45, 0.65);
        }
      }
      break;
    }

    case 'chengwen': {
      // 澄闻殿：八瓣菱花青铜明镜与mirror台架
      add(new RoundedBoxGeometry(0.46, 0.06, 0.26, 2, 0.01), pal.darkWood, 0, 0.03, 0);
      // 支架立柱
      add(new THREE.BoxGeometry(0.06, 0.14, 0.1), pal.bronze, -0.14, 0.1, 0);
      add(new THREE.BoxGeometry(0.06, 0.14, 0.1), pal.bronze, 0.14, 0.1, 0);
      // 八瓣菱花镜盘
      const mShape = new THREE.Shape();
      const petals = 8;
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const r = 0.22 + Math.cos(a * petals) * 0.026;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) mShape.moveTo(x, y);
        else mShape.lineTo(x, y);
      }
      const mGeo = new THREE.ExtrudeGeometry(mShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.01,
        bevelSegments: 2,
      });
      mGeo.center();
      add(mGeo, pal.bronzeBright, 0, 0.34, 0);
      // 镜面亮圆与中央凸钮
      add(new THREE.CylinderGeometry(0.15, 0.15, 0.022, 24), pal.ivory, 0, 0.34, 0.026, Math.PI / 2);
      add(new THREE.SphereGeometry(0.048, 12, 10), pal.bronze, 0, 0.34, 0.036);
      break;
    }

    case 'huangchengsi': {
      // 皇城司：云头御赐腰牌与明察之目
      const pShape = new THREE.Shape();
      pShape.moveTo(-0.14, 0.24);
      pShape.quadraticCurveTo(0, 0.36, 0.14, 0.24);
      pShape.lineTo(0.19, 0.16);
      pShape.lineTo(0.19, -0.18);
      pShape.quadraticCurveTo(0, -0.26, -0.19, -0.18);
      pShape.lineTo(-0.19, 0.16);
      pShape.closePath();
      const pGeo = new THREE.ExtrudeGeometry(pShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      });
      pGeo.center();
      add(pGeo, pal.darkWood, 0, 0.28, 0);
      // 鎏金描框
      const rim = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.145, 0.016, 6, 18)),
        pal.bronzeBright,
      );
      rim.position.set(0, 0.28, 0.04);
      rim.scale.set(1.05, 1.35, 1);
      rim.castShadow = true;
      root.add(rim);
      // 牌心朱目与金瞳
      add(new THREE.SphereGeometry(0.068, 12, 10), pal.bronzeBright, 0, 0.28, 0.035).scale.set(1.35, 0.72, 0.55);
      add(new THREE.SphereGeometry(0.032, 10, 8), pal.cinnabar, 0, 0.28, 0.064);
      // 顶环与底穗
      add(new THREE.TorusGeometry(0.048, 0.013, 8, 14), pal.bronzeBright, 0, 0.585, 0);
      add(new THREE.ConeGeometry(0.05, 0.11, 10), pal.cinnabar, 0, 0.055, 0);
      break;
    }

    case 'zongzheng': {
      // 宗正寺：镂空宝相玉璧 + 双耳 + 垂缨绶带
      add(new RoundedBoxGeometry(0.42, 0.055, 0.22, 2, 0.01), pal.darkWood, 0, 0.028, 0);
      const biShape = new THREE.Shape();
      biShape.absarc(0, 0, 0.23, 0, Math.PI * 2, false);
      const biHole = new THREE.Path();
      biHole.absarc(0, 0, 0.095, 0, Math.PI * 2, true);
      biShape.holes.push(biHole);
      const biGeo = new THREE.ExtrudeGeometry(biShape, {
        depth: 0.058,
        bevelEnabled: true,
        bevelSize: 0.014,
        bevelThickness: 0.014,
        bevelSegments: 2,
      });
      biGeo.center();
      add(biGeo, pal.jade, 0, 0.31, 0);
      // 四方金点与顶耳
      for (const [nx, ny] of [
        [0, 0.16],
        [0, -0.16],
        [0.16, 0],
        [-0.16, 0],
      ]) {
        add(new THREE.SphereGeometry(0.026, 8, 8), pal.bronzeBright, nx, 0.31 + ny, 0.042);
      }
      add(new THREE.TorusGeometry(0.055, 0.014, 8, 14, Math.PI), pal.bronzeBright, 0, 0.54, 0);
      // 底部朱红双飘绶带
      add(new THREE.BoxGeometry(0.052, 0.17, 0.024), pal.cinnabar, -0.09, 0.095, 0.03, 0, 0, -0.25);
      add(new THREE.BoxGeometry(0.052, 0.17, 0.024), pal.cinnabar, 0.09, 0.095, 0.03, 0, 0, 0.25);
      break;
    }

    case 'wenhua': {
      // 崇文殿：四眼线装古籍厚册 + 青莲花苞
      const book = new THREE.Group();
      book.position.set(-0.04, 0.26, 0);
      book.rotation.set(-0.18, 0.28, -0.08);
      const bAdd = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
        const mesh = new THREE.Mesh(track(g), m);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        book.add(mesh);
      };
      // 书页白芯 + 靛漆封面
      bAdd(new THREE.BoxGeometry(0.38, 0.48, 0.09), pal.ivory, 0, 0, 0);
      bAdd(new THREE.BoxGeometry(0.39, 0.49, 0.018), pal.darkWood, 0, 0, 0.048);
      bAdd(new THREE.BoxGeometry(0.39, 0.49, 0.018), pal.darkWood, 0, 0, -0.048);
      // 封面金题签
      bAdd(new THREE.BoxGeometry(0.095, 0.24, 0.016), pal.bronzeBright, 0.09, 0.06, 0.06);
      // 四眼金线装订
      for (const cy of [-0.15, -0.05, 0.05, 0.15]) {
        bAdd(new THREE.BoxGeometry(0.11, 0.016, 0.118), pal.bronze, -0.145, cy, 0);
      }
      root.add(book);
      // 右前小莲花苞
      add(new THREE.ConeGeometry(0.075, 0.19, 8), pal.jade, 0.22, 0.11, 0.11);
      break;
    }

    case 'yuqin': {
      // 清宁殿：海棠花窗 + 盛放宝相宫莲
      const frame = new THREE.Shape();
      const s = 0.25;
      frame.moveTo(0, s);
      frame.bezierCurveTo(s * 0.72, s, s, s * 0.72, s, 0);
      frame.bezierCurveTo(s, -s * 0.72, s * 0.72, -s, 0, -s);
      frame.bezierCurveTo(-s * 0.72, -s, -s, -s * 0.72, -s, 0);
      frame.bezierCurveTo(-s, s * 0.72, -s * 0.72, s, 0, s);
      const hole = new THREE.Path();
      const hs = 0.185;
      hole.moveTo(0, hs);
      hole.bezierCurveTo(hs * 0.72, hs, hs, hs * 0.72, hs, 0);
      hole.bezierCurveTo(hs, -hs * 0.72, hs * 0.72, -hs, 0, -hs);
      hole.bezierCurveTo(-hs * 0.72, -hs, -hs, -hs * 0.72, -hs, 0);
      hole.bezierCurveTo(-hs, hs * 0.72, -hs * 0.72, hs, 0, hs);
      frame.holes.push(hole);
      const fGeo = new THREE.ExtrudeGeometry(frame, {
        depth: 0.055,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      });
      fGeo.center();
      add(fGeo, pal.bronzeBright, 0, 0.29, -0.02);
      // 底座托木
      add(new RoundedBoxGeometry(0.42, 0.05, 0.22, 2, 0.01), pal.darkWood, 0, 0.025, 0);
      // 中央多层立体盛放宫莲
      add(new THREE.SphereGeometry(0.068, 12, 10), pal.cinnabar, 0, 0.28, 0.04).scale.set(0.75, 1.45, 0.7);
      for (const side of [-1, 1]) {
        add(
          new THREE.SphereGeometry(0.062, 10, 8),
          pal.ivory,
          side * 0.095,
          0.25,
          0.03,
          0,
          0,
          side * -0.58,
        ).scale.set(0.7, 1.38, 0.65);
        add(
          new THREE.SphereGeometry(0.052, 10, 8),
          pal.bronzeBright,
          side * 0.145,
          0.21,
          0.02,
          0,
          0,
          side * -1.02,
        ).scale.set(0.65, 1.25, 0.55);
      }
      break;
    }

    case 'zongmiao': {
      // 崇元庙：双耳青铜三足礼鼎 + 祥云香烟
      // 三足
      for (const [fx, fz] of [
        [-0.14, 0.09],
        [0.14, 0.09],
        [0, -0.14],
      ]) {
        add(new THREE.CylinderGeometry(0.038, 0.024, 0.18, 10), pal.bronze, fx, 0.09, fz);
      }
      // 浑圆鼎腹（LatheGeometry 车削）
      const dingProf = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.14, 0.01),
        new THREE.Vector2(0.22, 0.08),
        new THREE.Vector2(0.24, 0.18),
        new THREE.Vector2(0.2, 0.25),
        new THREE.Vector2(0.23, 0.27),
        new THREE.Vector2(0.17, 0.27),
        new THREE.Vector2(0.16, 0.18),
      ];
      add(new THREE.LatheGeometry(dingProf, 22), pal.bronzeBright, 0, 0.13, 0);
      // 鼎腹暗玉回纹腰带
      add(new THREE.TorusGeometry(0.225, 0.014, 8, 22), pal.jade, 0, 0.26, 0, Math.PI / 2);
      // 双立耳
      add(new THREE.TorusGeometry(0.052, 0.016, 8, 14, Math.PI), pal.bronzeBright, -0.18, 0.4, 0);
      add(new THREE.TorusGeometry(0.052, 0.016, 8, 14, Math.PI), pal.bronzeBright, 0.18, 0.4, 0);
      // 袅袅白玉篆香
      const smokeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.38, 0),
        new THREE.Vector3(-0.04, 0.46, 0.01),
        new THREE.Vector3(0.03, 0.54, -0.01),
        new THREE.Vector3(-0.01, 0.62, 0),
      ]);
      add(new THREE.TubeGeometry(smokeCurve, 16, 0.014, 8, false), pal.ivory, 0, 0, 0);
      break;
    }
  }

  return root;
}
