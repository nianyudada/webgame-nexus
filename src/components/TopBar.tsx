import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, HeartPulse, ScrollText, Settings } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { getAgeStage } from '../core/data/staticData';
import { GameState, HallId } from '../core/types/game';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';

interface TopBarProps {
  state: GameState;
  activeHall: HallId;
  pendingCount: number;
  onInspectEmperor: () => void;
  onOpenTodos: () => void;
  onOpenSettings: () => void;
  onOpenMemoBook: () => void;
  memoCount: number;
}

/**
 * 顶部状态栏：
 * - 宫城总览（home）：透明无背景，直接融于宣纸全景画卷
 * - 进入具体殿院（activeHall !== 'home'）：冻结宣纸实底头部与细底线，避免正文滚动时与标题穿透重叠
 * - 左：御衡朱印、纪年季名、第几季与圣寿脉象（点击直达御览本纪）；右：「待办」入口与「中枢」下拉（御览备忘 / 系统设置）
 */
export const TopBar: React.FC<TopBarProps> = ({
  state,
  activeHall,
  pendingCount,
  onInspectEmperor,
  onOpenTodos,
  onOpenSettings,
  onOpenMemoBook,
  memoCount,
}) => {
  const [hubOpen, setHubOpen] = useState(false);
  const hubRef = useRef<HTMLDivElement>(null);
  useEscapeClose(() => setHubOpen(false), hubOpen);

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

  const isFrozen = activeHall !== 'home';
  const stage = getAgeStage(state.emperor.age);
  const pulseShort =
    state.emperor.health >= 72
      ? '脉象康泰'
      : state.emperor.health >= 48
      ? '微有劳损'
      : '龙体告急';
  const pulseTone =
    state.emperor.health >= 72
      ? 'text-[var(--color-jade)]'
      : state.emperor.health >= 48
      ? 'text-[var(--color-ochre)]'
      : 'text-[var(--color-cinnabar)]';

  return (
    <header
      className={`sticky top-0 z-30 px-4 lg:px-8 transition-colors duration-150 ${
        isFrozen
          ? 'py-3 bg-[var(--color-paper)]/96 backdrop-blur-md border-b border-[rgba(31,28,24,0.1)]'
          : 'pt-3.5 pb-2 pointer-events-none'
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        {/* 左：朱印、年号季名、第几季与圣寿脉象 */}
        <div className="pointer-events-auto flex items-center gap-2.5 min-w-0 whitespace-nowrap">
          <span className="seal-stamp px-1.5 py-0.5 text-xs font-bold leading-none select-none bg-[var(--color-paper)]/85 shrink-0">
            御衡
          </span>
          <span className="font-serif font-bold text-base text-[var(--color-ink)] shrink-0">
            {state.emperor.dynastyName}·{state.emperor.eraName}{formatYear(state.year)}{state.season}
          </span>
          <span aria-hidden="true" className="text-[var(--color-ink-muted)]/60 shrink-0">·</span>
          <span className="font-mono tabular-nums text-xs sm:text-[13px] font-medium text-[var(--color-ink-soft)] shrink-0">
            第 {state.turn} 季
          </span>
          <span aria-hidden="true" className="text-[var(--color-ink-muted)]/60 shrink-0">·</span>
          <button
            type="button"
            onClick={onInspectEmperor}
            title={`圣寿 ${state.emperor.age} 岁 · ${stage}（${pulseShort}），点击查阅御览本纪`}
            className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] transition-colors shrink-0"
          >
            <HeartPulse className={`w-3.5 h-3.5 shrink-0 ${pulseTone}`} />
            <span className="font-mono tabular-nums font-medium text-[var(--color-ink)]">
              圣寿 {state.emperor.age} 岁
            </span>
            <span className="hidden sm:inline text-[var(--color-ink-muted)]">· {stage}</span>
            <span className={`hidden md:inline font-medium ${pulseTone}`}>· {pulseShort}</span>
          </button>
        </div>

        {/* 右：待办入口（位于中枢左侧） + 中枢下拉（御览备忘与系统设置） */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTodos}
            title={pendingCount > 0 ? `本季有 ${pendingCount} 项待办事项` : '查看本季案头待办'}
            aria-label={pendingCount > 0 ? `待办事项，${pendingCount} 项待处理` : '待办事项'}
            className={`btn-base btn-secondary btn-md shadow-[0_2px_10px_rgba(31,28,24,0.06)] ${
              pendingCount > 0 ? 'border-[rgba(158,42,43,0.45)]' : ''
            }`}
          >
            <Bell
              className={`w-3.5 h-3.5 shrink-0 ${
                pendingCount > 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'
              }`}
            />
            <span>待办</span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums font-semibold leading-none bg-[var(--color-cinnabar)] text-white">
                {pendingCount}
              </span>
            )}
          </button>

          <div className="relative" ref={hubRef}>
            <button
              type="button"
              onClick={() => {
                playSound('wood');
                setHubOpen((v) => !v);
              }}
              title="中枢：御览备忘与系统设置"
              aria-label="打开中枢"
              aria-expanded={hubOpen}
              className={`btn-base btn-secondary btn-md shadow-[0_2px_10px_rgba(31,28,24,0.06)] ${
                hubOpen ? 'border-[var(--color-cinnabar)]' : ''
              }`}
            >
              <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--color-ink-muted)]" />
              <span>中枢</span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-[var(--color-ink-muted)] transition-transform duration-150 ${
                  hubOpen ? 'rotate-180 text-[var(--color-cinnabar)]' : ''
                }`}
              />
            </button>

            {hubOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1.5 z-50 w-52 border border-[rgba(31,28,24,0.18)] bg-[var(--color-paper-bright)] py-1 shadow-[0_12px_28px_rgba(24,21,18,0.16)]"
              >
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
        </div>
      </div>
    </header>
  );
};
