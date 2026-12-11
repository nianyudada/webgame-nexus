import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { GameState } from '../core/types/game';
import {
  countMemos,
  listMemoEntries,
  MemoGroup,
  MEMO_GROUPS,
  MemoTarget,
} from '../core/engine/memoNotes';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface MemoBookModalProps {
  state: GameState;
  onClose: () => void;
  onOpenMemo: (target: MemoTarget) => void;
  onNewMisc: () => void;
  /**  Economical jump: 官员/宗室/县可开卷宗，派系/州府切殿 */
  onJump?: (target: MemoTarget) => void;
}

/** 御览备忘总册：分类 + 检索 + 改笔入口。纯展示，所有写入由 App 的 UI 层完成。 */
export const MemoBookModal: React.FC<MemoBookModalProps> = ({
  state,
  onClose,
  onOpenMemo,
  onNewMisc,
  onJump,
}) => {
  useEscapeClose(onClose);
  const [group, setGroup] = useState<MemoGroup>('official');
  const [query, setQuery] = useState('');

  const all = useMemo(() => listMemoEntries(state), [state]);
  const counts = useMemo(() => {
    const base: Record<MemoGroup, number> = { official: 0, faction: 0, local: 0, misc: 0 };
    all.forEach((item) => { base[item.group] += 1; });
    return base;
  }, [all]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((item) => {
      if (item.group !== group) return false;
      if (!q) return true;
      return item.label.toLowerCase().includes(q) || item.entry.text.toLowerCase().includes(q);
    });
  }, [all, group, query]);

  const active = MEMO_GROUPS.find((g) => g.id === group)!;

  return (
    <div
      className="modal-backdrop z-[90] items-start pt-10"
      onClick={onClose}
    >
      <div
        className="modal-shell max-w-3xl max-h-[84vh] paper-texture"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <div className="flex items-start gap-2.5">
            <BookOpen className="w-4 h-4 text-[var(--color-cinnabar)] mt-1 shrink-0" />
            <div>
              <h2 className="font-serif text-lg font-bold text-[var(--color-ink)]">御览备忘</h2>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                共 {countMemos(state)} 笔 · 只存本地档册，不参与任何朝局判定
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onNewMisc}
              className="btn-base btn-accent btn-sm"
            >
              添杂记
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-base btn-ghost p-2"
              aria-label="合上备忘册"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[136px_minmax(0,1fr)] min-h-0 flex-1">
          <div className="sm:border-r border-[var(--color-paper-deep)] bg-[var(--color-paper-muted)]/40 p-2 sm:p-3 flex sm:flex-col gap-1 overflow-x-auto">
            {MEMO_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroup(g.id)}
                title={g.note}
                className={`shrink-0 text-left text-xs px-2.5 py-2 font-serif border ${
                  group === g.id
                    ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-bright)]'
                    : 'border-transparent text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-muted)]'
                }`}
              >
                {g.label} <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">{counts[g.id]}</span>
              </button>
            ))}
          </div>

          <div className="p-4 min-w-0 overflow-y-auto">
            <div className="relative mb-3">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="检索姓名或批注内容"
                className="w-full box-border border border-[var(--color-paper-deep)] bg-transparent pl-7 pr-2 py-2 text-xs font-serif text-[var(--color-ink)] outline-none focus:border-[var(--color-cinnabar)]"
              />
            </div>

            {visible.length === 0 ? (
              <div className="py-12 text-center text-sm text-[var(--color-ink-muted)] font-serif leading-relaxed">
                {countMemos(state) === 0 ? (
                  <>册中尚无御笔。<br />可在官员、派系、地方条目的「批」角标上随手写一笔。</>
                ) : query ? (
                  <>此类中未检到「{query}」。</>
                ) : (
                  <>【{active.label}】类尚未落笔。<br />{active.note}</>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[rgba(31,28,24,0.08)]">
                {visible.map((item) => (
                  <div key={item.key} className="py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-serif text-sm font-bold text-[var(--color-ink)]">{item.label}</div>
                        <div className="text-[11px] text-[var(--color-ink-muted)] font-mono tabular-nums mt-0.5">
                          御笔 · 第 {item.entry.season} 季
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.category !== 'misc' && item.category !== 'prefecture' && onJump && (
                          <button
                            type="button"
                            onClick={() => onJump({ key: item.key, label: item.label, category: item.category })}
                            className="text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] font-serif"
                          >
                            前往
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenMemo({ key: item.key, label: item.label, category: item.category })}
                          className="text-[11px] text-[var(--color-cinnabar)] hover:underline font-serif"
                        >
                          改笔
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed font-serif mt-1.5 break-words">
                      {item.entry.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MemoBookModal;
