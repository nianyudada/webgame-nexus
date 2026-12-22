import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Coins,
  Map,
  Users,
  Wheat,
} from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { GameState, HallId } from '../core/types/game';
import { formatGrain, formatSilver, isTreasuryDeficit, treasuryDeficitAmount } from '../core/engine/economyScale';
import { getRebellionTier, REBELLION_TIER_LABEL } from '../core/engine/rebellionResponse';
import { imperialAuthorityLabel } from '../core/engine/powerSystem';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { HallDock } from './HallSidebar';
import { playSound } from '../core/utils/sound';

/** 无交互停留 2 秒后向下隐藏 */
const DOCK_AUTO_HIDE_MS = 2000;
/** 视口底缘高度触发区（px），指针移入此高度内即浮出底栏 */
const DOCK_EDGE_TRIGGER_PX = 28;
/** 页面向下滚动超过此阈值（px）即立刻隐藏底栏 */
const DOCK_SCROLL_HIDE_THRESHOLD_PX = 6;

interface BottomDockProps {
  state: GameState;
  activeHall: HallId;
  mapOpen: boolean;
  hallBadges: Partial<Record<HallId, number>>;
  activeDisasterCount: number;
  longVacancies: number;
  /** 全局待办总数（来自 getPendingCount），用于收起态常驻提示与「有待办不自动隐藏」 */
  pendingCount?: number;
  advanceDisabled?: boolean;
  onOpenMap: () => void;
  onSelectHall: (hall: HallId) => void;
  onOpenVacancies: () => void;
  onAdvanceSeason: () => void;
}

/**
 * 底部居中一体化直角悬浮 Dock（统一高度 --dock-height，零圆角）：
 * - 最左：独立「舆图」全局浮层入口（开启态深红实底白字）
 * - 中段：宫城十殿一级导航（HallDock）
 * - 右段合并：国库/仓廪/民情政况概览（点击向上展开朝政详情） + 「结束本季」主推进按钮
 * - 显示策略：停留 2 秒后自动向下收起，或页面向下滚动时立刻隐藏；视口底缘保留 28px 高度触发区与居中触发檐，移入或点击即浮出
 */
export const BottomDock: React.FC<BottomDockProps> = ({
  state,
  activeHall,
  mapOpen,
  hallBadges,
  activeDisasterCount,
  longVacancies,
  pendingCount = 0,
  advanceDisabled = false,
  onOpenMap,
  onSelectHall,
  onOpenVacancies,
  onAdvanceSeason,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [dockHidden, setDockHidden] = useState(false);

  const dockShellRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const isHoveringRef = useRef(false);
  const isFocusWithinRef = useRef(false);
  const inBottomZoneRef = useRef(false);
  const dockHiddenRef = useRef(dockHidden);
  const expandedRef = useRef(expanded);
  const mapOpenRef = useRef(mapOpen);
  const lastScrollYRef = useRef<number>(typeof window !== 'undefined' ? window.scrollY : 0);

  // 待办口径：优先用全局待办总数；旧档/未传时退回灾情与久缺的并集，避免重复计数。
  const pendingTodoCount = Math.max(0, pendingCount);
  const pendingNoticeCount =
    pendingTodoCount > 0 ? pendingTodoCount : activeDisasterCount + longVacancies;
  const hasPendingNotice = pendingNoticeCount > 0;

  useEscapeClose(() => setExpanded(false), expanded);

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
      inBottomZoneRef.current ||
      expandedRef.current
    ) {
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      if (
        !hasPendingNotice &&
        !isHoveringRef.current &&
        !isFocusWithinRef.current &&
        !inBottomZoneRef.current &&
        !expandedRef.current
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

  /** 页面或殿内栏向下滚动时立即收起底栏（仅在政况详情面板展开时保留） */
  const hideDockImmediately = useCallback(() => {
    if (expandedRef.current) return;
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

  // 同步 ref 并在政况详情展开/收起时维护隐藏计时
  useEffect(() => {
    expandedRef.current = expanded;
    if (expanded) {
      clearHideTimer();
      dockHiddenRef.current = false;
      setDockHidden(false);
    } else {
      scheduleHide();
    }
  }, [expanded, clearHideTimer, scheduleHide]);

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
      if (expandedRef.current && dockShellRef.current?.contains(target)) return;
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

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [expanded]);

  const isTaxSeason = state.season === '夏' || state.season === '秋';
  const deficit = isTreasuryDeficit(state);
  const rebellionTier = getRebellionTier(state);
  const rebellionTone =
    rebellionTier === 'critical'
      ? 'text-[var(--color-cinnabar)]'
      : rebellionTier === 'boiling'
      ? 'text-[var(--color-ochre)]'
      : rebellionTier === 'unrest'
      ? 'text-[var(--color-ink)]'
      : 'text-[var(--color-jade)]';
  const rebellionHudTone =
    rebellionTier === 'critical'
      ? 'text-[#F2797A]'
      : rebellionTier === 'boiling'
      ? 'text-[#E5B869]'
      : rebellionTier === 'unrest'
      ? 'text-[var(--color-ivory)]'
      : 'text-[#7FD1B2]';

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
              ? `展开底部导航与政况栏（${pendingNoticeCount} 项待办）`
              : '展开底部舆图、殿阁导航与政况栏'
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
                殿阁 · 政况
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
        animate={dockHidden ? { y: 112, scale: 0.985, opacity: 0 } : { y: 0, scale: 1, opacity: 1 }}
        transition={
          dockHidden
            ? { duration: 0.36, ease: [0.4, 0, 0.2, 1] }
            : { duration: 0.42, ease: [0.16, 1, 0.3, 1] }
        }
        className="fixed bottom-4 inset-x-0 z-30 px-2 sm:px-4 pointer-events-none flex justify-center"
        aria-label="底部舆图、殿阁导航、政况与推进栏"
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
            // 仅键盘聚焦（:focus-visible）锁住底栏，鼠标点击切殿不阻塞自动收起与下滑隐藏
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
          className={`dock-shell max-w-full ${dockHidden ? 'pointer-events-none' : 'pointer-events-auto'}`}
        >
          {/* 最左：独立「舆图」全局浮层入口 */}
          <button
            type="button"
            onClick={onOpenMap}
            aria-pressed={mapOpen}
            title="九州舆图 · 疆域版籍与边防战守（全局浮层）"
            className={`dock-item group ${mapOpen ? 'dock-item-active' : ''}`}
          >
            <Map
              className={`w-[21px] h-[21px] shrink-0 ${
                mapOpen
                  ? 'text-[var(--color-gold-bright)]'
                  : 'text-[var(--color-gold)] group-hover:text-[var(--color-gold-bright)]'
              }`}
            />
            <span
              className={`font-serif text-[13px] font-semibold leading-none mt-1.5 whitespace-nowrap ${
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

        {/* 中段：宫城十殿一级导航 */}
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

        {/* 右段合并①：国库/仓廪/民情政况概览（点击向上展开朝政详情） */}
        <div className="relative h-full shrink-0" ref={drawerRef}>
          <AnimatePresence>
            {expanded && (
              <motion.section
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.985 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                aria-label="朝政数值详情"
                className="absolute right-0 bottom-full mb-3 w-[min(92vw,440px)] bg-[var(--color-paper-bright)] border border-[rgba(154,118,62,0.52)] border-t-[3px] border-t-[var(--color-cinnabar)] shadow-[0_24px_52px_rgba(12,9,6,0.4)] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[rgba(145,114,64,0.26)] bg-gradient-to-b from-[#F5EEDD] to-[#ECE1CB]">
                  <div className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
                    <span className="font-serif font-bold text-base">朝政实况</span>
                    <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                    <span className="font-serif text-[var(--color-ink-soft)]">
                      {state.emperor.dynastyName}·{state.emperor.eraName}{formatYear(state.year)}{state.season}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="btn-base btn-ghost btn-sm text-xs"
                  >
                    收起
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 p-5 text-xs">
                  <div className="space-y-1">
                    <div className="text-xs text-[var(--color-ink-muted)]">国库现银</div>
                    <div className={`font-mono tabular-nums text-base font-semibold ${deficit ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}`}>
                      {formatSilver(state.treasury)}
                    </div>
                    {deficit ? (
                      <div className="font-mono tabular-nums text-xs text-[var(--color-cinnabar)]">
                        亏空 {formatSilver(treasuryDeficitAmount(state))}
                      </div>
                    ) : (
                      <div className="text-xs text-[var(--color-ink-muted)]">收支尚平</div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs text-[var(--color-ink-muted)]">全国仓廪</div>
                    <div className="font-mono tabular-nums text-base font-semibold text-[var(--color-ink)]">
                      {formatGrain(state.grain)}
                    </div>
                    <div className={`text-xs ${isTaxSeason ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink-muted)]'}`}>
                      {isTaxSeason ? '本季征田赋' : '冬春无田赋'}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs text-[var(--color-ink-muted)]">天下民情</div>
                    <div className={`font-serif text-base font-semibold ${rebellionTone}`} title="民情仅示档位，不公开叛乱压力数值">
                      {REBELLION_TIER_LABEL[rebellionTier]}
                    </div>
                    <div className="text-xs text-[var(--color-ink-muted)]">仅示档位</div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs text-[var(--color-ink-muted)]">朝廷威柄</div>
                    <div className="font-serif text-base font-semibold text-[var(--color-ink)]" title="朝廷威柄以档位示人">
                      {imperialAuthorityLabel(state)}
                    </div>
                    <div className="text-xs text-[var(--color-ink-muted)]">仅示档位</div>
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => {
              playSound('wood');
              setExpanded((v) => !v);
            }}
            aria-expanded={expanded}
            aria-label="朝政政况，点击展开详情"
            title={expanded ? '收起政况详情' : '点击向上展开国库、仓廪与民情详情'}
            className={`h-full px-3 sm:px-3.5 flex items-center gap-2.5 transition-colors ${
              expanded
                ? 'bg-[var(--color-cinnabar-dark)] text-white'
                : 'bg-transparent text-[var(--color-ivory)] hover:bg-[rgba(200,162,90,0.12)]'
            }`}
          >
            {/* 左侧两行：现银与仓粮；右侧两行：民情档位 */}
            <div className="flex items-center gap-3 text-left">
              <div className="flex flex-col gap-2">
                <span
                  className="inline-flex items-center gap-1.5 whitespace-nowrap"
                  title={`国库现银：${formatSilver(state.treasury)}${deficit ? `（亏空 ${formatSilver(treasuryDeficitAmount(state))}）` : ''}`}
                >
                  <Coins
                    className={`w-[15px] h-[15px] shrink-0 ${
                      expanded
                        ? 'text-[var(--color-gold-bright)]'
                        : deficit
                        ? 'text-[#F2797A]'
                        : 'text-[var(--color-gold-bright)]'
                    }`}
                  />
                  <span
                    className={`font-mono tabular-nums text-[13px] font-semibold leading-none ${
                      expanded
                        ? 'text-white'
                        : deficit
                        ? 'text-[#F2797A]'
                        : 'text-[var(--color-ivory)]'
                    }`}
                  >
                    {formatSilver(state.treasury)}
                  </span>
                </span>

                <span
                  className="inline-flex items-center gap-1.5 whitespace-nowrap"
                  title={`全国仓廪：${formatGrain(state.grain)}（${isTaxSeason ? '本季征田赋' : '冬春无田赋'}）`}
                >
                  <Wheat
                    className={`w-[15px] h-[15px] shrink-0 ${
                      expanded ? 'text-white' : 'text-[#7FD1B2]'
                    }`}
                  />
                  <span
                    className={`font-mono tabular-nums text-[13px] font-semibold leading-none ${
                      expanded ? 'text-white' : 'text-[var(--color-ivory)]'
                    }`}
                  >
                    {formatGrain(state.grain)}
                  </span>
                </span>
              </div>

              <span
                aria-hidden="true"
                className={`w-px h-8 shrink-0 ${
                  expanded ? 'bg-white/25' : 'bg-[rgba(200,162,90,0.24)]'
                }`}
              />

              <div
                className="flex flex-col gap-1.5 whitespace-nowrap"
                title={`天下民情：${REBELLION_TIER_LABEL[rebellionTier]}（仅示档位）`}
              >
                <span
                  className={`text-[11px] leading-none ${
                    expanded ? 'text-white/80' : 'text-[var(--color-ivory-muted)]'
                  }`}
                >
                  民情
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users
                    className={`w-[14px] h-[14px] shrink-0 ${expanded ? 'text-white' : rebellionHudTone}`}
                  />
                  <span
                    className={`font-serif text-[13px] font-semibold leading-none ${
                      expanded ? 'text-white' : rebellionHudTone
                    }`}
                  >
                    {REBELLION_TIER_LABEL[rebellionTier]}
                  </span>
                </span>
              </div>
            </div>

            <ChevronUp
              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                expanded ? 'rotate-180 text-white' : 'text-[var(--color-gold)]'
              }`}
            />
          </button>
        </div>

        {/* 右段合并②：「结束本季」朱漆御印主推进按钮 */}
        <button
          type="button"
          onClick={onAdvanceSeason}
          disabled={advanceDisabled}
          className="h-full px-4 sm:px-5 bg-gradient-to-b from-[#B53233] via-[#9E2526] to-[#7A1B1C] hover:from-[#C43A3B] hover:to-[#8B1F20] text-[#FFF9F0] border-l border-[rgba(226,194,126,0.45)] shadow-[inset_0_1px_0_rgba(255,232,196,0.28)] flex items-center justify-center gap-1.5 text-sm sm:text-[15px] font-serif font-semibold tracking-wider whitespace-nowrap shrink-0 transition-all disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <span>结束本季</span>
          <ArrowRight className="w-[17px] h-[17px] shrink-0 text-[var(--color-gold-bright)]" />
        </button>
        </div>
      </motion.div>
    </>
  );
};
