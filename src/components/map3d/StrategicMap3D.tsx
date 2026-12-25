import React, { useEffect, useRef } from 'react';
import { Compass, Eye, Layers, RotateCcw } from 'lucide-react';
import type { MapHitResult, RenderStrategicMapParams } from '../mapCanvasRenderer';
import {
  StrategicMap3DController,
  type GreatWallPolylines,
} from './map3dScene';

interface StrategicMap3DProps {
  renderParams: RenderStrategicMapParams;
  wallPolylines: GreatWallPolylines;
  overlayMode: boolean;
  onHit: (hit: MapHitResult) => void;
  onHoverPrefecture: (pfId: string | null) => void;
  onSwitchTo2D: () => void;
  onWebGLFailed: () => void;
}

/**
 * 3D 沙盘舆图 React 宿主：
 * - 隔离挂载 WebGL 容器，不在其上覆盖 backdrop-filter
 * - 底部提供实底玄漆描金视角按钮（俯瞰 / 斜视 / 复位 / 切换 2D）
 * - WebGL 不可用或上下文丢失时自动回调降级至原有 2D Canvas 舆图
 */
export const StrategicMap3D: React.FC<StrategicMap3DProps> = ({
  renderParams,
  wallPolylines,
  overlayMode,
  onHit,
  onHoverPrefecture,
  onSwitchTo2D,
  onWebGLFailed,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<StrategicMap3DController | null>(null);

  const onHitRef = useRef(onHit);
  const onHoverRef = useRef(onHoverPrefecture);
  const onFailRef = useRef(onWebGLFailed);
  onHitRef.current = onHit;
  onHoverRef.current = onHoverPrefecture;
  onFailRef.current = onWebGLFailed;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let ctrl: StrategicMap3DController | null = null;
    try {
      ctrl = new StrategicMap3DController(el, overlayMode, {
        onHit: (h) => onHitRef.current(h),
        onHoverPrefecture: (pfId) => onHoverRef.current(pfId),
        onWebGLFailed: () => onFailRef.current(),
      });
      controllerRef.current = ctrl;
    } catch {
      onFailRef.current();
      return;
    }

    // 字体加载完毕后重绘一次高分贴图，确保古风竖排楷体清晰
    let cancelled = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled && controllerRef.current) {
          controllerRef.current.repaintTextureNow();
        }
      });
    }

    return () => {
      cancelled = true;
      ctrl?.dispose();
      controllerRef.current = null;
    };
  }, [overlayMode]);

  useEffect(() => {
    controllerRef.current?.sync(renderParams, wallPolylines);
  }, [renderParams, wallPolylines]);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />

      {/* 实底玄漆描金 3D 沙盘操控条（无 backdrop-filter，避免干扰 WebGL 合成） */}
      <div
        role="toolbar"
        aria-label="三维沙盘视角控制"
        onClick={(e) => e.stopPropagation()}
        className={`absolute ${
          overlayMode ? 'top-3.5 left-36 sm:left-40' : 'bottom-2.5 right-2.5'
        } z-20 flex items-center gap-1 bg-[#221611] border border-[#b89246]/55 p-1 shadow-[0_8px_22px_rgba(0,0,0,0.45)]`}
      >
        <button
          type="button"
          onClick={() => controllerRef.current?.setTopDownView()}
          title="俯瞰全图"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-serif text-[#f3e6c8] hover:bg-[#7f1e22] hover:text-white transition-colors"
        >
          <Compass className="w-3.5 h-3.5 text-[#e6c56e]" />
          <span>俯瞰</span>
        </button>
        <button
          type="button"
          onClick={() => controllerRef.current?.setAngledView()}
          title="低斜沙盘视角"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-serif text-[#f3e6c8] hover:bg-[#7f1e22] hover:text-white transition-colors"
        >
          <Eye className="w-3.5 h-3.5 text-[#e6c56e]" />
          <span>斜视</span>
        </button>
        <button
          type="button"
          onClick={() => controllerRef.current?.resetView()}
          title="复原视角"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-serif text-[#f3e6c8] hover:bg-[#7f1e22] hover:text-white transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#e6c56e]" />
          <span>复位</span>
        </button>
        <span className="w-px h-4 bg-[#b89246]/35 mx-0.5" aria-hidden="true" />
        <button
          type="button"
          onClick={onSwitchTo2D}
          title="切换至平面舆图"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-serif text-[#f3e6c8] hover:bg-[#7f1e22] hover:text-white transition-colors"
        >
          <Layers className="w-3.5 h-3.5 text-[#e6c56e]" />
          <span>2D</span>
        </button>
      </div>
    </div>
  );
};
