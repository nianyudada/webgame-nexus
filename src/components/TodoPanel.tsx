import React from 'react';
import { X, Bell, ChevronRight } from 'lucide-react';
import { buildTodoViewItems, classifyTodo, getPendingTodos, TodoCategory } from '../core/engine/pendingTodos';
import { HALL_META } from '../core/data/staticData';
import { GameState, HallId } from '../core/types/game';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface TodoPanelProps {
  state: GameState;
  onClose: () => void;
  onGoHall: (hall: HallId, subView?: string) => void;
}

const TODO_GROUPS: { id: TodoCategory; title: string; note: string; tone: string }[] = [
  { id: '急奏', title: '急奏', note: '兵荒边患与未决军国折，宜先圣裁', tone: 'text-[var(--color-cinnabar)]' },
  { id: '时序任务', title: '时序任务', note: '按季按时递进而行，错过须俟来期', tone: 'text-[var(--color-ochre)]' },
  { id: '长期隐患', title: '长期隐患', note: '未必即发，久积则难图', tone: 'text-[var(--color-ink-soft)]' },
];

/** 待办清单弹窗：按急奏/时序/隐患三类汇总，点击条目跳转对应殿宇。 */
export const TodoPanel: React.FC<TodoPanelProps> = ({ state, onClose, onGoHall }) => {
  useEscapeClose(onClose);
  const todos = buildTodoViewItems(getPendingTodos(state));
  return (
    <div className="modal-backdrop z-[88] items-start pt-10" onClick={onClose}>
      <div
        className="modal-shell max-w-lg max-h-[84vh] paper-texture"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[var(--color-cinnabar)] shrink-0" />
            <div>
              <h2 className="font-serif text-lg font-bold text-[var(--color-ink)]">待办事项</h2>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                {todos.length > 0 ? `尚有 ${todos.length} 类事项未处理` : '万机已理，暂无待办'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-ghost p-2"
            aria-label="关闭待办事项"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {todos.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--color-ink-muted)] font-serif">
              朝政清平，诸事已毕。
            </div>
          ) : (
            <div className="space-y-4">
              {TODO_GROUPS.map((group) => {
                const items = todos.filter((t) => classifyTodo(t) === group.id);
                if (items.length === 0) return null;
                return (
                  <div key={group.id}>
                    <div className="flex items-baseline justify-between gap-2 mb-2 pb-1.5 border-b border-[var(--color-paper-deep)]">
                      <span className={`font-serif text-sm font-bold ${group.tone}`}>【{group.title}】</span>
                      <span className="text-[10px] text-[var(--color-ink-muted)]">{group.note} · {items.length} 项</span>
                    </div>
                    <div className="space-y-2">
                      {items.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => { onGoHall(t.hall, t.subView); onClose(); }}
                          className="w-full flex items-center gap-3 p-3 text-left border border-[rgba(31,28,24,0.16)] bg-[var(--color-paper)] hover:bg-[var(--color-paper-muted)] transition-colors"
                        >
                          <span className="min-w-[22px] h-[22px] px-1 rounded-full bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-[11px] font-mono leading-[22px] text-center shrink-0">
                            {t.badge}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-[var(--color-ink)]">{t.label}</span>
                            <span className="block text-[11px] text-[var(--color-ink-muted)] mt-0.5">{t.detail}</span>
                          </span>
                          <span className="text-[11px] text-[var(--color-ink-soft)] shrink-0">{HALL_META[t.hall].name}</span>
                          <ChevronRight className="w-4 h-4 text-[var(--color-ink-muted)] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
