import React, { useEffect, useRef, useState } from 'react';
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
import { useEscapeClose } from '../hooks/useEscapeClose';
import { HallDock } from './HallSidebar';

interface BottomDockProps {
  state: GameState;
  activeHall: HallId;
  mapOpen: boolean;
  hallBadges: Partial<Record<HallId, number>>;
  activeDisasterCount: number;
  longVacancies: number;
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
 */
export const BottomDock: React.FC<BottomDockProps> = ({
  state,
  activeHall,
  mapOpen,
  hallBadges,
  activeDisasterCount,
  longVacancies,
  advanceDisabled = false,
  onOpenMap,
  onSelectHall,
  onOpenVacancies,
  onAdvanceSeason,
}) => {
  const [expanded, setExpanded] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  useEscapeClose(() => setExpanded(false), expanded);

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

  return (
    <div
      className="fixed bottom-4 inset-x-0 z-30 px-2 sm:px-4 pointer-events-none flex justify-center"
      aria-label="底部舆图、殿阁导航、政况与推进栏"
    >
      <div className="pointer-events-auto dock-shell max-w-full">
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
                ? 'text-white'
                : 'text-[var(--color-cinnabar)] group-hover:text-[var(--color-cinnabar-dark)]'
            }`}
          />
          <span
            className={`font-serif text-[13px] font-semibold leading-none mt-1.5 whitespace-nowrap ${
              mapOpen ? 'text-white' : ''
            }`}
          >
            舆图
          </span>
        </button>

        <span
          aria-hidden="true"
          className="w-px self-center h-10 bg-[rgba(31,28,24,0.18)] mx-1 shrink-0"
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
          className="w-px self-center h-10 bg-[rgba(31,28,24,0.18)] mx-1 shrink-0"
        />

        {/* 右段合并①：国库/仓廪/民情政况概览（点击向上展开朝政详情） */}
        <div className="relative h-full shrink-0" ref={drawerRef}>
          {expanded && (
            <section
              aria-label="朝政数值详情"
              className="absolute right-0 bottom-full mb-3 w-[min(92vw,440px)] bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.22)] shadow-[0_20px_48px_rgba(24,21,18,0.18)] overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[rgba(31,28,24,0.1)] bg-[var(--color-paper)]/75">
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

              <div className="grid grid-cols-3 gap-x-4 gap-y-3 p-5 text-xs">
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
              </div>
            </section>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label="朝政政况，点击展开详情"
            title={expanded ? '收起政况详情' : '点击向上展开国库、仓廪与民情详情'}
            className={`h-full px-3 sm:px-3.5 flex items-center gap-2.5 transition-colors ${
              expanded
                ? 'bg-[var(--color-cinnabar-dark)] text-white'
                : 'bg-transparent text-[var(--color-ink)] hover:bg-[rgba(235,228,214,0.85)]'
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
                        ? 'text-white'
                        : deficit
                        ? 'text-[var(--color-cinnabar)]'
                        : 'text-[var(--color-ochre)]'
                    }`}
                  />
                  <span
                    className={`font-mono tabular-nums text-[13px] font-semibold leading-none ${
                      expanded
                        ? 'text-white'
                        : deficit
                        ? 'text-[var(--color-cinnabar)]'
                        : 'text-[var(--color-ink)]'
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
                      expanded ? 'text-white' : 'text-[var(--color-jade)]'
                    }`}
                  />
                  <span
                    className={`font-mono tabular-nums text-[13px] font-semibold leading-none ${
                      expanded ? 'text-white' : 'text-[var(--color-ink)]'
                    }`}
                  >
                    {formatGrain(state.grain)}
                  </span>
                </span>
              </div>

              <span
                aria-hidden="true"
                className={`w-px h-8 shrink-0 ${
                  expanded ? 'bg-white/25' : 'bg-[rgba(31,28,24,0.12)]'
                }`}
              />

              <div
                className="flex flex-col gap-1.5 whitespace-nowrap"
                title={`天下民情：${REBELLION_TIER_LABEL[rebellionTier]}（仅示档位）`}
              >
                <span
                  className={`text-[11px] leading-none ${
                    expanded ? 'text-white/80' : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  民情
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users
                    className={`w-[14px] h-[14px] shrink-0 ${expanded ? 'text-white' : rebellionTone}`}
                  />
                  <span
                    className={`font-serif text-[13px] font-semibold leading-none ${
                      expanded ? 'text-white' : rebellionTone
                    }`}
                  >
                    {REBELLION_TIER_LABEL[rebellionTier]}
                  </span>
                </span>
              </div>
            </div>

            <ChevronUp
              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                expanded ? 'rotate-180 text-white' : 'text-[var(--color-ink-muted)]'
              }`}
            />
          </button>
        </div>

        {/* 右段合并②：「结束本季」主推进按钮（直角无圆角，与 Dock 严格等高合并） */}
        <button
          type="button"
          onClick={onAdvanceSeason}
          disabled={advanceDisabled}
          className="h-full px-4 sm:px-5 bg-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar-dark)] text-white border-l border-[rgba(31,28,24,0.18)] flex items-center justify-center gap-1.5 text-sm sm:text-[15px] font-serif font-semibold tracking-wide whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <span>结束本季</span>
          <ArrowRight className="w-[17px] h-[17px] shrink-0" />
        </button>
      </div>
    </div>
  );
};
