import React, { useEffect, useRef, useState } from 'react';
import { Bell, ScrollText, Settings } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { getAgeStage } from '../core/data/staticData';
import { GameState } from '../core/types/game';
import { formatGrain, formatSilver, isTreasuryDeficit, treasuryDeficitAmount } from '../core/engine/economyScale';
import { getRebellionTier, REBELLION_TIER_LABEL } from '../core/engine/rebellionResponse';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface TopBarProps {
  state: GameState;
  pendingCount: number;
  onAdvanceSeason: () => void;
  onOpenSettings: () => void;
  onOpenTodos: () => void;
  onOpenMemoBook: () => void;
  memoCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  state,
  pendingCount,
  onAdvanceSeason,
  onOpenSettings,
  onOpenTodos,
  onOpenMemoBook,
  memoCount,
}) => {
  const isTaxSeason = state.season === '夏' || state.season === '秋';
  const stage = getAgeStage(state.emperor.age);
  const pulseShort =
    state.emperor.health >= 72
      ? '脉象康泰'
      : state.emperor.health >= 48
      ? '微有劳损'
      : '龙体告急';
  const rebellionTier = getRebellionTier(state);
  const rebellionTone =
    rebellionTier === 'critical'
      ? 'text-[var(--color-cinnabar)]'
      : rebellionTier === 'boiling'
      ? 'text-[var(--color-ochre)]'
      : rebellionTier === 'unrest'
      ? 'text-[var(--color-ink)]'
      : 'text-[var(--color-ink-muted)]';

  // 顶栏去重：待办 / 备忘 / 设置三项聚合为单一「中枢」下拉入口
  const [hubOpen, setHubOpen] = useState(false);
  const hubRef = useRef<HTMLDivElement>(null);
  useEscapeClose(() => setHubOpen(false), hubOpen);

  // 点击下拉外部关闭（与 Esc 共用同一关闭函数，不重复注册键盘监听）
  useEffect(() => {
    if (!hubOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (hubRef.current && !hubRef.current.contains(e.target as Node)) setHubOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [hubOpen]);

  const openHubItem = (action: () => void) => {
    setHubOpen(false);
    action();
  };

  return (
    <header className="sticky top-0 z-30 bg-[var(--color-paper-bright)]/95 backdrop-blur-sm border-b border-[rgba(31,28,24,0.14)] px-4 lg:px-6 h-14 flex items-center justify-between gap-6">
      {/* Zone 1: Single-line dynasty wordmark */}
      <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
        <span className="seal-stamp px-1.5 py-0.5 text-xs font-bold leading-none select-none">御衡</span>
        <span className="font-serif font-bold text-base text-[var(--color-ink)]">
          {state.emperor.dynastyName}·{state.emperor.eraName}{formatYear(state.year)}{state.season}
        </span>
      </div>

      {/* Zone 2: Unboxed tabular-nums core imperial telemetry */}
      <div className="hidden md:flex items-center gap-3 text-xs text-[var(--color-ink-soft)] overflow-x-auto whitespace-nowrap">
        <span className="font-mono tabular-nums">
          第 {state.turn} 季
        </span>
        <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
        <span className="font-mono tabular-nums">
          圣寿 {state.emperor.age}岁（{stage}·{pulseShort}）
        </span>
        <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
        <span className={`font-mono tabular-nums font-medium ${isTreasuryDeficit(state) ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}`}>
          国库 {formatSilver(state.treasury)}{isTreasuryDeficit(state) && <span className="ml-1">（亏空 {formatSilver(treasuryDeficitAmount(state))}）</span>}
        </span>
        <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
        <span className="font-mono tabular-nums">
          仓廪 {formatGrain(state.grain)}
        </span>
        <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
        <span className={`font-mono tabular-nums ${rebellionTone}`} title="民情仅示档位，不公开叛乱压力数值">
          民情 {REBELLION_TIER_LABEL[rebellionTier]}
        </span>
        <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
        <span className={isTaxSeason ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink-muted)]'}>
          {isTaxSeason ? '本季征田赋' : '冬春无田赋'}
        </span>
      </div>

      {/* Zone 3: 中枢聚合入口 + 推进季节主操作 */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative" ref={hubRef}>
          <button
            type="button"
            onClick={() => setHubOpen((v) => !v)}
            title="中枢：待办、御览备忘与系统设置"
            aria-label="打开中枢"
            aria-expanded={hubOpen}
            className={`btn-base btn-secondary btn-md relative ${hubOpen ? 'border-[var(--color-cinnabar)]' : ''}`}
          >
            <Settings className="w-3.5 h-3.5" />
            中枢
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-0.5 rounded-full bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-[10px] font-mono leading-[16px] text-center">
                {pendingCount}
              </span>
            )}
          </button>

          {hubOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1.5 z-50 w-56 rounded border border-[rgba(31,28,24,0.18)] bg-[var(--color-paper-bright)] py-1 shadow-[0_12px_28px_rgba(24,21,18,0.18)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => openHubItem(onOpenTodos)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-[var(--color-ink)] hover:bg-[var(--color-paper-deep)]/50 transition-colors"
              >
                <Bell className="w-3.5 h-3.5 shrink-0 text-[var(--color-cinnabar)]" />
                <span className="flex-1">待办事项</span>
                {pendingCount > 0 && (
                  <span className="font-mono tabular-nums text-[10px] text-[var(--color-cinnabar)]">{pendingCount}</span>
                )}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openHubItem(onOpenMemoBook)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-[var(--color-ink)] hover:bg-[var(--color-paper-deep)]/50 transition-colors"
              >
                <ScrollText className="w-3.5 h-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                <span className="flex-1">御览备忘</span>
                {memoCount > 0 && (
                  <span className="font-mono tabular-nums text-[10px] text-[var(--color-ink-muted)]">{memoCount}</span>
                )}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openHubItem(onOpenSettings)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-[var(--color-ink)] hover:bg-[var(--color-paper-deep)]/50 transition-colors"
              >
                <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                <span className="flex-1">系统设置</span>
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onAdvanceSeason}
          className="btn-base btn-primary btn-md"
        >
          结束本季
        </button>
      </div>
    </header>
  );
};
