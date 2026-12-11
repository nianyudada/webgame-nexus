import React from 'react';
import { GameState, MemoCategory } from '../core/types/game';
import { getMemoEntry, makeMemoKey, MemoTarget } from '../core/engine/memoNotes';

interface MemoBadgeProps {
  state: GameState;
  category: MemoCategory;
  id: string;
  label: string;
  onOpenMemo: (target: MemoTarget) => void;
  /** 表格行内等密集场景用更小的方印 */
  compact?: boolean;
  className?: string;
}

/**
 * 御览备忘角标：有批注为朱印实线，无批注为淡墨虚线。
 * 点开速记浮笺；只做 UI 跳转，不改任何游戏状态。
 */
export const MemoBadge: React.FC<MemoBadgeProps> = ({
  state,
  category,
  id,
  label,
  onOpenMemo,
  compact = false,
  className = '',
}) => {
  const key = makeMemoKey(category, id);
  const entry = getMemoEntry(state, key);
  const size = compact ? 'w-[19px] h-[19px] text-[10px]' : 'w-[22px] h-[22px] text-[11px]';
  const tone = entry
    ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-bright)]'
    : 'border-dashed border-[rgba(31,28,24,0.28)] text-[var(--color-ink-muted)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)]';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpenMemo({ key, label, category });
      }}
      title={entry ? `御览备忘：${entry.text}` : `为「${label}」添一条御览备忘`}
      aria-label={entry ? `查看「${label}」的御览备忘` : `为「${label}」写御览备忘`}
      className={`inline-flex shrink-0 items-center justify-center border font-serif leading-none transition-colors ${size} ${tone} ${className}`}
    >
      批
    </button>
  );
};

export default MemoBadge;
