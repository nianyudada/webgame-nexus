import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronUp } from 'lucide-react';
import { GameState, HallId } from '../core/types/game';
import { HallDock } from './HallSidebar';
import { MapEmblem } from './ChineseHallIcons';
import { ImperialSealButton } from './ImperialSealButton';
import { BottomDock3D } from './dock3d/BottomDock3D';

/** 无交互停留 2 秒后向下隐藏 */
const DOCK_AUTO_HIDE_MS = 2000;
/** 视口底缘高度触发区（px），指针移入此高度内即浮出底栏 */
const DOCK_EDGE_TRIGGER_PX = 28;
/** 页面向下滚动超过此阈值（px）即立刻隐藏底栏 */
const DOCK_SCROLL_HIDE_THRESHOLD_PX = 6;

interface BottomDockProps {
  state?: GameState;
  activeHall: HallId;
  mapOpen: boolean;
  hallBadges: Partial<Record<HallId, number>>;
  activeDisasterCount: number;
  longVacancies: number;
  /** 全局待办总数（来自 getPendingCount），用于收起态常驻提示与「有待办不自动隐藏」 */
  pendingCount?: number;
  advanceDisabled?: boolean;
  /** 换季被阻断时的具体原因（演练指引／待批考课折等），供按钮提示按实况显示 */
  advanceDisabledReason?: string;
  onOpenMap: () => void;
  onSelectHall: (hall: HallId) => void;
  onOpenVacancies: () => void;
  onAdvanceSeason: () => void;
  /** 是否启用 3D 立体御案底栏（默认 false，使用经典 2D 紫檀描金手卷底栏） */
  enable3D?: boolean;
}

/**
 * 底部居中贴底一体化手卷御案 Dock（统一高度 --dock-height，零圆角）：
 * - 最左：立体紫檀鎏金立式卷轴轴柄（右端不设轴，呈手卷向右展开之势）
 * - 左起：独立「舆图」全局浮层入口（开启态深红实底白字）
 * - 中段：宫城十殿一级导航（HallDock）
 * - 右端：3D 皇帝玉玺「结束本季」主推进钮（政况已迁至顶栏御匾右侧）
 * - 显示策略：停留 2 秒后自动向下收起，或页面向下滚动时立刻隐藏；视口底缘保留 28px 高度触发区与居中触发檐，移入或点击即浮出
 */
export const BottomDock: React.FC<BottomDockProps> = ({
  activeHall,
  mapOpen,
  hallBadges,
  activeDisasterCount,
  longVacancies,
  pendingCount = 0,
  advanceDisabled = false,
  advanceDisabledReason,
  onOpenMap,
  onSelectHall,
  onOpenVacancies,
  onAdvanceSeason,
  enable3D = false,
}) => {
  const [dockHidden, setDockHidden] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const dockShellRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const isHoveringRef = useRef(false);
  const isFocusWithinRef = useRef(false);
  const inBottomZoneRef = useRef(false);
  const dockHiddenRef = useRef(dockHidden);
  const mapOpenRef = useRef(mapOpen);
  const lastScrollYRef = useRef<number>(typeof window !== 'undefined' ? window.scrollY : 0);

  // 待办口径：优先用全局待办总数；旧档/未传时退回灾情与久缺的并集，避免重复计数。
  const pendingTodoCount = Math.max(0, pendingCount);
  const pendingNoticeCount =
    pendingTodoCount > 0 ? pendingTodoCount : activeDisasterCount + longVacancies;
  const hasPendingNotice = pendingNoticeCount > 0;

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    if (
      hasPendingNotice ||
      isHoveringRef.current ||
      isFocusWithinRef.current ||
      inBottomZoneRef.current
    ) {
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (
        !hasPendingNotice &&
        !isHoveringRef.current &&
        !isFocusWithinRef.current &&
        !inBottomZoneRef.current
      ) {
        dockHiddenRef.current = true;
        setDockHidden(true);
      }
    }, DOCK_AUTO_HIDE_MS);
  }, [clearHideTimer, hasPendingNotice]);

  const revealDock = useCallback(
    (autoSchedule = true) => {
      clearHideTimer();
      dockHiddenRef.current = false;
      setDockHidden(false);
      if (autoSchedule) {
        scheduleHide();
      }
    },
    [clearHideTimer, scheduleHide]
  );

  /** 页面或殿内栏向下滚动时立即收起底栏 */
  const hideDockImmediately = useCallback(() => {
    isHoveringRef.current = false;
    isFocusWithinRef.current = false;
    clearHideTimer();
    if (!dockHiddenRef.current) {
      dockHiddenRef.current = true;
      setDockHidden(true);
    }
  }, [clearHideTimer]);

  useEffect(() => {
    dockHiddenRef.current = dockHidden;
  }, [dockHidden]);

  useEffect(() => {
    mapOpenRef.current = mapOpen;
  }, [mapOpen]);

  // 切换殿阁时刷新滚动基准，防止页面高度变化误判向下滚动
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
  }, [activeHall]);

  // 首次挂载后停留 2 秒自动收起
  useEffect(() => {
    scheduleHide();
    return () => clearHideTimer();
  }, [scheduleHide, clearHideTimer]);

  // 页面向下滚动（含殿内独立滚动栏滚动与滚轮下滚）立刻隐藏；指针移入底缘触发高度即浮出
  useEffect(() => {
    const innerScrollTop = new WeakMap<HTMLElement, number>();

    const onScrollCapture = (e: Event) => {
      const target = e.target;
      if (target === document || target === window) {
        const currentY = window.scrollY;
        const delta = currentY - lastScrollYRef.current;
        lastScrollYRef.current = currentY;
        if (delta > DOCK_SCROLL_HIDE_THRESHOLD_PX) {
          hideDockImmediately();
        }
        return;
      }
      if (target instanceof HTMLElement) {
        if (target.closest('[role="dialog"]') || dockShellRef.current?.contains(target)) return;
        const prevTop = innerScrollTop.get(target);
        const currentTop = target.scrollTop;
        innerScrollTop.set(target, currentTop);
        if (prevTop !== undefined && currentTop - prevTop > DOCK_SCROLL_HIDE_THRESHOLD_PX) {
          hideDockImmediately();
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY <= 10) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="dialog"]')) return;
      hideDockImmediately();
    };

    const onMouseMove = (e: MouseEvent) => {
      const distFromBottom = window.innerHeight - e.clientY;
      const target = e.target as HTMLElement | null;
      const insideDialog = Boolean(target?.closest('[role="dialog"]'));
      const nowInZone = !mapOpenRef.current && !insideDialog && distFromBottom <= DOCK_EDGE_TRIGGER_PX;

      if (nowInZone) {
        if (!inBottomZoneRef.current) {
          inBottomZoneRef.current = true;
          clearHideTimer();
          dockHiddenRef.current = false;
          setDockHidden(false);
        } else if (dockHiddenRef.current && e.movementY > 2) {
          clearHideTimer();
          dockHiddenRef.current = false;
          setDockHidden(false);
        }
      } else if (inBottomZoneRef.current) {
        inBottomZoneRef.current = false;
        scheduleHide();
      }
    };

    window.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollCapture, true);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [clearHideTimer, hideDockImmediately, scheduleHide]);

  return (
    <>
      {/* 底部居中高度触发檐：底栏隐藏时保留于视口底缘，移入或点击即浮出 */}
      <div className="fixed bottom-0 inset-x-0 z-30 pointer-events-none flex justify-center">
        <motion.button
          type="button"
          initial={false}
          animate={dockHidden ? { y: 0, opacity: 1 } : { y: 32, opacity: 0 }}
          transition={
            dockHidden
              ? { duration: 0.32, delay: 0.1, ease: [0.16, 1, 0.3, 1] }
              : { duration: 0.2, ease: [0.4, 0, 1, 1] }
          }
          onMouseEnter={() => revealDock(false)}
          onFocus={(e) => {
            if (e.currentTarget.matches?.(':focus-visible')) {
              revealDock(false);
            }
          }}
          onBlur={() => scheduleHide()}
          onClick={() => revealDock(true)}
          aria-label={
            hasPendingNotice
              ? `展开底部宫城殿阁导航栏（${pendingNoticeCount} 项待办）`
              : '展开底部舆图与宫城殿阁导航栏'
          }
          title={
            hasPendingNotice
              ? `${pendingNoticeCount} 项待办待处理，点击展开底栏`
              : '移入底缘或点击展开底栏'
          }
          className={`dock-trigger-handle ${dockHidden ? 'pointer-events-auto' : 'pointer-events-none'} ${
            dockHidden && hasPendingNotice ? 'dock-trigger-pending' : ''
          }`}
          tabIndex={dockHidden ? 0 : -1}
        >
          {dockHidden && hasPendingNotice ? (
            <>
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#F2797A] shrink-0"
              />
              <span className="font-serif text-[11px] font-semibold tracking-wider leading-none text-[#F9C6C6]">
                {pendingNoticeCount} 项待办
              </span>
              <ChevronUp className="w-3 h-3 text-[var(--color-gold-bright)] shrink-0" />
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-[var(--color-gold-bright)] shrink-0" />
              <span className="font-serif text-[11px] font-semibold tracking-wider leading-none text-[var(--color-ivory)]">
                宫城 · 殿阁
              </span>
              {hasPendingNotice && (
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#F2797A] shrink-0"
                />
              )}
            </>
          )}
        </motion.button>
      </div>

      <motion.div
        initial={false}
        animate={dockHidden ? { y: 112, scale: 0.99, opacity: 0 } : { y: 0, scale: 1, opacity: 1 }}
        transition={
          dockHidden
            ? { duration: 0.36, ease: [0.4, 0, 0.2, 1] }
            : { duration: 0.42, ease: [0.16, 1, 0.3, 1] }
        }
        className="fixed bottom-0 inset-x-0 z-30 px-2 sm:px-4 pointer-events-none flex justify-center items-end"
        aria-label="底部舆图、殿阁导航与推进栏"
        aria-hidden={dockHidden}
      >
        <div
          ref={dockShellRef}
          onPointerDownCapture={() => {
            isFocusWithinRef.current = false;
          }}
          onMouseEnter={() => {
            isHoveringRef.current = true;
            clearHideTimer();
            dockHiddenRef.current = false;
            setDockHidden(false);
          }}
          onMouseLeave={() => {
            isHoveringRef.current = false;
            scheduleHide();
          }}
          onFocusCapture={(e) => {
            const target = e.target as HTMLElement | null;
            // 仅键盘聚焦（focus-visible）锁住底栏，鼠标点击切殿不阻塞自动收起与下滑隐藏
            if (target?.matches?.(':focus-visible')) {
              isFocusWithinRef.current = true;
              clearHideTimer();
              dockHiddenRef.current = false;
              setDockHidden(false);
            }
          }}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              isFocusWithinRef.current = false;
              scheduleHide();
            }
          }}
          className={`relative max-w-full ${dockHidden ? 'pointer-events-none' : 'pointer-events-auto'}`}
        >
          {enable3D && !webglFailed ? (
            <BottomDock3D
              activeHall={activeHall}
              mapOpen={mapOpen}
              hidden={dockHidden}
              hallBadges={hallBadges}
              activeDisasterCount={activeDisasterCount}
              longVacancies={longVacancies}
              advanceDisabled={advanceDisabled}
              advanceDisabledReason={advanceDisabledReason}
              onOpenMap={onOpenMap}
              onSelectHall={onSelectHall}
              onOpenVacancies={onOpenVacancies}
              onAdvanceSeason={onAdvanceSeason}
              onWebGLFailed={() => setWebglFailed(true)}
            />
          ) : (
            <div className="dock-shell max-w-full">
              {/* 降级备用：原版 2D 紫檀描金手卷底栏 */}
              <div aria-hidden="true" className="dock-scroll-roller">
                <span className="dock-scroll-cap dock-scroll-cap-top" />
                <span className="dock-scroll-shaft" />
                <span className="dock-scroll-cap dock-scroll-cap-bottom" />
              </div>

              <button
                type="button"
                onClick={onOpenMap}
                aria-pressed={mapOpen}
                title="九州舆图 · 疆域版籍与边防战守（全局浮层）"
                className={`dock-item group ${mapOpen ? 'dock-item-active' : ''}`}
              >
                <MapEmblem
                  className={`w-[26px] h-[26px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                    mapOpen
                      ? 'text-[var(--color-gold-bright)]'
                      : 'text-[var(--color-gold)] group-hover:text-[var(--color-gold-bright)]'
                  }`}
                />
                <span
                  className={`font-serif text-[13px] font-semibold leading-none mt-1 whitespace-nowrap ${
                    mapOpen ? 'text-white' : 'text-[var(--color-ivory)]'
                  }`}
                >
                  舆图
                </span>
              </button>

              <span
                aria-hidden="true"
                className="w-px self-center h-10 bg-[rgba(200,162,90,0.28)] mx-1 shrink-0"
              />

              <HallDock
                activeHall={activeHall}
                mapOpen={mapOpen}
                hallBadges={hallBadges}
                activeDisasterCount={activeDisasterCount}
                longVacancies={longVacancies}
                onSelectHall={onSelectHall}
                onOpenVacancies={onOpenVacancies}
              />

              <span
                aria-hidden="true"
                className="w-px self-center h-10 bg-[rgba(200,162,90,0.28)] mx-1 shrink-0"
              />

              <ImperialSealButton disabled={advanceDisabled} disabledReason={advanceDisabledReason} onClick={onAdvanceSeason} />
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
};
