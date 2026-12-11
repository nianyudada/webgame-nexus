import React from 'react';
import { Bell, ScrollText, Settings } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { getAgeStage } from '../core/data/staticData';
import { GameState } from '../core/types/game';
import { formatGrain, formatSilver, isTreasuryDeficit, treasuryDeficitAmount } from '../core/engine/economyScale';
import { getRebellionTier, REBELLION_TIER_LABEL } from '../core/engine/rebellionResponse';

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

      {/* Zone 3: Primary turn action & utility controls */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenTodos}
          title="查看待办事项"
          className="btn-base btn-ghost relative w-9 h-9 p-0"
          aria-label="待办事项"
        >
          <Bell className="w-4 h-4" />
          {pendingCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-0.5 rounded-full bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-[10px] font-mono leading-[16px] text-center">
              {pendingCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onOpenMemoBook}
          title="御览备忘：玩家自写批注，纯辅助、不参与判定"
          className="btn-base btn-secondary btn-md relative"
          aria-label="打开御览备忘"
        >
          <ScrollText className="w-3.5 h-3.5" />
          备忘
          {memoCount > 0 && (
            <span className="font-mono tabular-nums text-[10px] text-[var(--color-cinnabar)]">{memoCount}</span>
          )}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title="系统设置（音效、偏好、存档管理与版本历史）"
          className="btn-base btn-secondary btn-md"
          aria-label="打开系统设置"
        >
          <Settings className="w-3.5 h-3.5" />
          设置
        </button>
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
