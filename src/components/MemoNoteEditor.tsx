import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { GameState } from '../core/types/game';
import {
  getMemoEntry,
  MEMO_MAX_LENGTH,
  MEMO_QUICK_PHRASES,
  MemoTarget,
  memoGroupOf,
  MEMO_GROUPS,
} from '../core/engine/memoNotes';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface MemoNoteEditorProps {
  state: GameState;
  target: MemoTarget;
  onSave: (key: string, text: string, label: string) => void;
  onDelete: (key: string) => void;
  onClose: () => void;
}

const GROUP_NAME = (category: MemoTarget['category']) =>
  MEMO_GROUPS.find((g) => g.id === memoGroupOf(category))?.label ?? '杂记';

/**
 * 御览备忘速记浮笺：玩家手写批注，存笔时记下当前季次。
 * 保存只经 App 的纯 UI setState，绝不走 applyTransition / resolveMemorial。
 */
export const MemoNoteEditor: React.FC<MemoNoteEditorProps> = ({
  state,
  target,
  onSave,
  onDelete,
  onClose,
}) => {
  useEscapeClose(onClose);
  const existing = getMemoEntry(state, target.key);
  const [draft, setDraft] = useState(existing?.text ?? '');
  const [labelDraft, setLabelDraft] = useState(target.label === '' ? '' : target.label);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const appendPhrase = (phrase: string) => {
    setDraft((prev) => {
      if (!prev) return phrase;
      return /[，。；、]$/.test(prev) ? `${prev}${phrase}` : `${prev}，${phrase}`;
    });
    textareaRef.current?.focus();
  };

  const handleSave = () => {
    const text = draft.trim().slice(0, MEMO_MAX_LENGTH);
    if (!text) return;
    const savedLabel = labelDraft.trim() || (target.category === 'misc' ? '杂记' : target.label);
    onSave(target.key, text, savedLabel);
    onClose();
  };

  const handleDelete = () => {
    if (!existing) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDelete(target.key);
    onClose();
  };

  return (
    <div
      className="modal-backdrop z-[95]"
      onClick={onClose}
    >
      <div
        className="modal-shell max-w-lg max-h-[88vh] paper-texture"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <div>
            <h2 className="font-serif text-lg font-bold text-[var(--color-ink)]">御览备忘</h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              {GROUP_NAME(target.category)} · {target.label || '新杂记'} · 仅存于本地档册，不参与朝局判定
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-ghost p-2"
            aria-label="收起速记浮笺"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {target.category === 'misc' && (
            <label className="block">
              <span className="text-[11px] text-[var(--color-ink-muted)] block mb-1.5">题签</span>
              <input
                type="text"
                value={labelDraft}
                maxLength={40}
                placeholder="如：来年边防之议"
                onChange={(e) => setLabelDraft(e.target.value)}
                className="w-full border border-[var(--color-paper-deep)] bg-transparent px-2.5 py-2 text-sm font-serif text-[var(--color-ink)] focus:border-[var(--color-cinnabar)] outline-none"
              />
            </label>
          )}

          {existing && (
            <div className="border-l-2 border-[var(--color-cinnabar)] bg-[var(--color-paper-muted)]/50 px-3 py-2">
              <div className="text-[11px] text-[var(--color-ink-muted)]">
                御笔 · 第 {existing.season} 季 · 批注时点
              </div>
              <div className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed font-serif">{existing.text}</div>
            </div>
          )}

          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <span className="text-[11px] text-[var(--color-ink-muted)]">{existing ? '改笔' : '提笔'}</span>
              <span className="text-[11px] text-[var(--color-ink-muted)] font-mono tabular-nums">
                {draft.length}/{MEMO_MAX_LENGTH}
              </span>
            </div>
            <textarea
              ref={textareaRef}
              rows={4}
              value={draft}
              maxLength={MEMO_MAX_LENGTH}
              placeholder="写下你的批注，如：此人善避祸，遇事皆推。"
              onChange={(e) => setDraft(e.target.value)}
              className="w-full box-border resize-y border border-[var(--color-paper-deep)] bg-transparent p-2.5 text-sm font-serif text-[var(--color-ink)] leading-relaxed focus:border-[var(--color-cinnabar)] outline-none"
            />
          </div>

          <div>
            <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">常用短语（点选插入）</div>
            <div className="flex flex-wrap gap-1.5">
              {MEMO_QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => appendPhrase(phrase)}
                  className="text-[11px] px-2 py-1 border border-[var(--color-paper-deep)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)] font-serif"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[rgba(31,28,24,0.12)] shrink-0">
          <div className="text-xs text-[var(--color-ink-muted)]">
            将记为第 {state.turn} 季御笔
          </div>
          <div className="flex items-center gap-2">
            {existing && (
              <button
                type="button"
                onClick={handleDelete}
                className={confirmDelete ? 'btn-base btn-danger btn-sm' : 'btn-base btn-ghost btn-sm text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)]'}
              >
                {confirmDelete ? '确认削笔' : '削笔'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-base btn-secondary btn-sm"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!draft.trim()}
              className="btn-base btn-primary btn-sm"
            >
              保存批注
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MemoNoteEditor;
