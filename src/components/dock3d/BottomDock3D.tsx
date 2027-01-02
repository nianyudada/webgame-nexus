import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HALL_META } from '../../core/data/staticData';
import type { HallId } from '../../core/types/game';
import {
  Dock3DController,
  type Dock3DSnapshot,
  type Dock3DTargetId,
  type ProjectedHitBox,
} from './dock3dScene';

export interface BottomDock3DProps {
  activeHall: HallId;
  mapOpen: boolean;
  hidden: boolean;
  hallBadges: Partial<Record<HallId, number>>;
  activeDisasterCount: number;
  longVacancies: number;
  advanceDisabled: boolean;
  /** 换季被阻断时的具体原因（演练指引／待批考课折等） */
  advanceDisabledReason?: string;
  onOpenMap: () => void;
  onSelectHall: (hall: HallId) => void;
  onOpenVacancies: () => void;
  onAdvanceSeason: () => void;
  onWebGLFailed: () => void;
}

/**
 * Three.js 3D 手卷御案底栏 React 封装：
 * - WebGL 挂载节点完全独立且 pointer-events-none，仅承担视觉渲染
 * - 所有点击/悬停/键盘聚焦均由与 3D 键帽投影坐标精确对齐的原生 HTML <button> 承载，零丢点击
 * - 字体加载就绪后自动刷新 3D 键帽贴图，保证阿里妈妈东方大楷清晰呈现
 */
export const BottomDock3D: React.FC<BottomDock3DProps> = ({
  activeHall,
  mapOpen,
  hidden,
  hallBadges,
  activeDisasterCount,
  longVacancies,
  advanceDisabled,
  advanceDisabledReason,
  onOpenMap,
  onSelectHall,
  onOpenVacancies,
  onAdvanceSeason,
  onWebGLFailed,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<Dock3DController | null>(null);
  const [hitBoxes, setHitBoxes] = useState<ProjectedHitBox[]>([]);
  const [hoveredBox, setHoveredBox] = useState<ProjectedHitBox | null>(null);

  const callbacksRef = useRef({
    onOpenMap,
    onSelectHall,
    onOpenVacancies,
    onAdvanceSeason,
    onWebGLFailed,
  });
  callbacksRef.current = {
    onOpenMap,
    onSelectHall,
    onOpenVacancies,
    onAdvanceSeason,
    onWebGLFailed,
  };

  const snapshot: Dock3DSnapshot = useMemo(
    () => ({
      activeHall,
      mapOpen,
      hidden,
      hallBadges,
      activeDisasterCount,
      longVacancies,
      advanceDisabled,
      advanceDisabledReason,
    }),
    [
      activeHall,
      mapOpen,
      hidden,
      hallBadges,
      activeDisasterCount,
      longVacancies,
      advanceDisabled,
      advanceDisabledReason,
    ],
  );

  const initialSnapshotRef = useRef(snapshot);

  // 仅挂载一次 WebGL 控制器
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const controller = new Dock3DController(mount, initialSnapshotRef.current, {
      onLayoutChange: (boxes) => {
        setHitBoxes(boxes);
      },
      onWebGLFailed: () => {
        callbacksRef.current.onWebGLFailed();
      },
    });
    controllerRef.current = controller;

    let alive = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (alive) controllerRef.current?.refreshFonts();
      });
    }

    return () => {
      alive = false;
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.updateState(snapshot, false);
  }, [snapshot]);

  useEffect(() => {
    if (hidden) {
      setHoveredBox(null);
      controllerRef.current?.setHoveredTarget(null);
      controllerRef.current?.setPressedTarget(null);
    }
  }, [hidden]);

  const handleActivate = useCallback((targetId: Dock3DTargetId) => {
    const cb = callbacksRef.current;
    if (targetId === 'map') {
      cb.onOpenMap();
    } else if (targetId === 'advance') {
      if (!advanceDisabled) {
        controllerRef.current?.triggerStampPulse();
        cb.onAdvanceSeason();
      }
    } else if (targetId === 'vacancies:xuanzheng') {
      cb.onOpenVacancies();
    } else {
      cb.onSelectHall(targetId);
    }
  }, [advanceDisabled]);

  const handleWrapPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const wrap = wrapRef.current;
    if (!wrap || hidden) return;
    const rect = wrap.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    controllerRef.current?.setPointerParallax(nx, ny);
  }, [hidden]);

  const handleWrapPointerLeave = useCallback(() => {
    controllerRef.current?.setPointerParallax(0, 0);
    controllerRef.current?.setHoveredTarget(null);
    controllerRef.current?.setPressedTarget(null);
    setHoveredBox(null);
  }, []);

  const getAriaLabel = (id: Dock3DTargetId): string => {
    if (id === 'map') return '九州舆图 · 疆域版籍与边防战守';
    if (id === 'advance') return '结束本季';
    if (id === 'vacancies:xuanzheng') {
      return `${longVacancies} 个官位悬缺逾六季，查看缺阙台`;
    }
    const badge = hallBadges[id];
    const disaster = id === 'dasinong' && !badge && activeDisasterCount > 0 ? `（灾${activeDisasterCount}）` : '';
    return `${HALL_META[id].name}${badge ? `（${badge}）` : disaster}`;
  };

  const tooltipLeft = useMemo(() => {
    if (!hoveredBox) return 0;
    const wrapW = wrapRef.current?.clientWidth ?? 1220;
    const rawCenter = hoveredBox.left + hoveredBox.width * 0.5;
    return Math.min(Math.max(rawCenter, 96), Math.max(96, wrapW - 96));
  }, [hoveredBox]);

  return (
    <div
      ref={wrapRef}
      onPointerMove={handleWrapPointerMove}
      onPointerLeave={handleWrapPointerLeave}
      className="relative w-[min(100vw-8px,1240px)] h-[146px] sm:h-[156px] select-none pointer-events-none"
    >
      {/* 独立 WebGL 画布容器（完全不拦截点击，仅渲染 3D 模型） */}
      <div
        ref={mountRef}
        className="w-full h-full pointer-events-none"
        aria-hidden="true"
      />

      {/* 与 3D 键帽投影坐标精确对齐的原生交互按钮层（100% 稳定点击/悬停/读屏/键盘） */}
      {!hidden && (
        <nav aria-label="宫城十殿底栏" className="absolute inset-0 pointer-events-none">
          {hitBoxes.map((box) => {
            const isDisabled = box.id === 'advance' && advanceDisabled;
            const isVacancy = box.id === 'vacancies:xuanzheng';
            const isActiveHall =
              box.id === 'map'
                ? mapOpen
                : !mapOpen && box.id !== 'advance' && !isVacancy && activeHall === box.id;

            return (
              <button
                key={box.id}
                type="button"
                disabled={isDisabled}
                aria-label={getAriaLabel(box.id)}
                aria-pressed={box.id === 'map' ? mapOpen : undefined}
                aria-current={isActiveHall ? 'page' : undefined}
                onMouseEnter={() => {
                  controllerRef.current?.setHoveredTarget(box.id);
                  setHoveredBox(box);
                }}
                onMouseLeave={() => {
                  setHoveredBox((prev) => (prev?.id === box.id ? null : prev));
                  controllerRef.current?.setHoveredTarget(null);
                  controllerRef.current?.setPressedTarget(null);
                }}
                onPointerDown={(e) => {
                  if (isVacancy) e.stopPropagation();
                  if (!isDisabled) {
                    controllerRef.current?.setPressedTarget(box.id);
                  }
                }}
                onPointerUp={() => {
                  controllerRef.current?.setPressedTarget(null);
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches?.(':focus-visible')) {
                    controllerRef.current?.setFocusedTarget(box.id);
                    setHoveredBox(box);
                  }
                }}
                onBlur={() => {
                  controllerRef.current?.setFocusedTarget(null);
                  setHoveredBox((prev) => (prev?.id === box.id ? null : prev));
                }}
                onClick={(e) => {
                  if (isVacancy) e.stopPropagation();
                  handleActivate(box.id);
                }}
                style={{
                  left: `${box.left}px`,
                  top: `${box.top}px`,
                  width: `${box.width}px`,
                  height: `${box.height}px`,
                  zIndex: box.priority ?? 10,
                }}
                className={`absolute pointer-events-auto bg-transparent border-0 p-0 focus-visible:outline-2 focus-visible:outline-[#F7DFAA] focus-visible:outline-offset-[-1px] ${
                  isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'
                }`}
              />
            );
          })}
        </nav>
      )}

      {/* 实底玄漆描金悬停提示（不叠加 backdrop-filter，保证边缘锐利与 WebGL 帧率） */}
      {hoveredBox && !hidden && (
        <div
          role="tooltip"
          style={{
            left: `${tooltipLeft}px`,
            top: `${Math.max(-56, hoveredBox.top - 56)}px`,
          }}
          className="absolute -translate-x-1/2 z-40 pointer-events-none px-3 py-1.5 bg-[#2A1F18] border border-[rgba(220,184,112,0.68)] shadow-[0_10px_24px_rgba(12,7,4,0.48)] text-center whitespace-nowrap"
        >
          <div className="plaque-font text-[13px] leading-tight text-[#FFF6E5]">
            {hoveredBox.label}
          </div>
          {hoveredBox.sublabel && (
            <div className="text-[11px] leading-tight text-[#D7C39A] mt-0.5">
              {hoveredBox.sublabel}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
