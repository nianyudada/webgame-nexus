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
      ? 'text-[#7FD1B2]'
      : state.emperor.health >= 48
      ? 'text-[#E5B869]'
      : 'text-[#F2797A]';

  return (
    <header
      className={`sticky top-0 z-30 px-4 lg:px-8 transition-all duration-200 border-b ${
        isFrozen
          ? 'py-2.5 bg-[rgba(27,22,19,0.96)] backdrop-blur-md border-[rgba(200,162,90,0.42)] shadow-[0_6px_24px_rgba(12,9,6,0.3)]'
          : 'py-2.5 bg-[rgba(27,22,19,0.88)] backdrop-blur-md border-[rgba(200,162,90,0.32)] shadow-[0_4px_18px_rgba(12,9,6,0.22)]'
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        {/* 左：朱漆御印、年号季名、第几季与圣寿脉象 */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 whitespace-nowrap">
          <span className="seal-stamp-imperial px-2 py-1 text-xs font-bold leading-none select-none shrink-0">
            御衡
          </span>
          <span className="font-serif font-bold text-[15px] sm:text-base tracking-wide text-[var(--color-ivory)] shrink-0">
            {state.emperor.dynastyName}·{state.emperor.eraName}{formatYear(state.year)}{state.season}
          </span>
          <span aria-hidden="true" className="text-[var(--color-gold)]/45 shrink-0">◆</span>
          <span className="font-mono tabular-nums text-xs sm:text-[13px] font-medium text-[var(--color-gold-bright)] shrink-0">
            第 {state.turn} 季
          </span>
          <span aria-hidden="true" className="text-[var(--color-gold)]/45 shrink-0 hidden xs:inline">·</span>
          <button
            type="button"
            onClick={onInspectEmperor}
            title={`圣寿 ${state.emperor.age} 岁 · ${stage}（${pulseShort}），点击查阅御览本纪`}
            className="inline-flex items-center gap-1.5 px-2 py-1 border border-transparent hover:border-[rgba(200,162,90,0.38)] hover:bg-[rgba(200,162,90,0.1)] text-xs sm:text-[13px] text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)] transition-colors shrink-0"
          >
            <HeartPulse className={`w-3.5 h-3.5 shrink-0 ${pulseTone}`} />
            <span className="font-mono tabular-nums font-medium text-[var(--color-ivory)]">
              圣寿 {state.emperor.age} 岁
            </span>
            <span className="hidden sm:inline text-[var(--color-ivory-muted)]">· {stage}</span>
            <span className={`hidden md:inline font-medium ${pulseTone}`}>· {pulseShort}</span>
          </button>
        </div>

        {/* 右：待办入口（位于中枢左侧） + 中枢下拉（御览备忘与系统设置） */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTodos}
            title={pendingCount > 0 ? `本季有 ${pendingCount} 项待办事项` : '查看本季案头待办'}
            aria-label={pendingCount > 0 ? `待办事项，${pendingCount} 项待处理` : '待办事项'}
            className={`btn-base btn-hud btn-md ${
              pendingCount > 0 ? 'border-[rgba(226,112,112,0.65)]' : ''
            }`}
          >
            <Bell
              className={`w-3.5 h-3.5 shrink-0 ${
                pendingCount > 0 ? 'text-[#F28482]' : 'text-[var(--color-gold)]'
              }`}
            />
            <span className="font-serif">待办</span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums font-semibold leading-none bg-[var(--color-cinnabar)] text-[#FFF9F0] border border-[rgba(226,194,126,0.45)]">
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
              className={`btn-base btn-hud btn-md ${
                hubOpen ? 'border-[var(--color-gold-bright)]' : ''
              }`}
            >
              <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--color-gold)]" />
              <span className="font-serif">中枢</span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-[var(--color-ivory-muted)] transition-transform duration-150 ${
                  hubOpen ? 'rotate-180 text-[var(--color-gold-bright)]' : ''
                }`}
              />
            </button>

            {hubOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 z-50 w-52 border border-[rgba(200,162,90,0.45)] border-t-2 border-t-[var(--color-gold)] bg-[#221B17] py-1 shadow-[0_16px_36px_rgba(10,7,5,0.48)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => openHubItem(onOpenMemoBook)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[var(--color-ivory)] hover:bg-[rgba(200,162,90,0.14)] transition-colors"
                >
                  <ScrollText className="w-3.5 h-3.5 shrink-0 text-[var(--color-gold)]" />
                  <span className="flex-1 font-serif">御览备忘</span>
                  {memoCount > 0 && (
                    <span className="font-mono tabular-nums text-[10px] text-[var(--color-gold-bright)]">{memoCount}</span>
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => openHubItem(onOpenSettings)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[var(--color-ivory)] hover:bg-[rgba(200,162,90,0.14)] transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--color-gold)]" />
                  <span className="flex-1 font-serif">系统设置</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
