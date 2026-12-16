import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import {
  ActionFeedback,
  DeltaCategory,
  DeltaTone,
  FeedbackSeverity,
  MetricDelta,
} from '../core/engine/feedbackDiff';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface ToastStackProps {
  toasts: ActionFeedback[];
  onDismiss: (id: string) => void;
}

interface EventOutcomeModalProps {
  feedback: ActionFeedback;
  onClose: () => void;
}

const CATEGORY_ORDER: DeltaCategory[] = ['国计财政', '朝堂派系', '地方边防', '圣体人物'];

function getDeltaToneClass(tone: DeltaTone): string {
  switch (tone) {
    case 'positive':
      return 'text-[#2B5B4E]';
    case 'negative':
      return 'text-[var(--color-cinnabar)]';
    case 'warning':
      return 'text-[#9A6324]';
    default:
      return 'text-[var(--color-ink-soft)]';
  }
}

function getSeverityAccent(severity: FeedbackSeverity): {
  topBorder: string;
  stampClass: string;
} {
  switch (severity) {
    case 'danger':
      return {
        topBorder: 'border-t-[var(--color-cinnabar)]',
        stampClass: 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]',
      };
    case 'success':
      return {
        topBorder: 'border-t-[#2B5B4E]',
        stampClass: 'border-[#2B5B4E] text-[#2B5B4E]',
      };
    case 'warning':
      return {
        topBorder: 'border-t-[#9A6324]',
        stampClass: 'border-[#9A6324] text-[#9A6324]',
      };
    default:
      return {
        topBorder: 'border-t-[#5A5044]',
        stampClass: 'border-[rgba(31,28,24,0.38)] text-[var(--color-ink-soft)]',
      };
  }
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      aria-live="polite"
      aria-label="政令数值变动提示"
      className="fixed bottom-[calc(var(--dock-height)+2rem)] left-5 z-[60] flex flex-col gap-2.5 w-[min(24rem,calc(100vw-2rem))] pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((item) => {
          const accent = getSeverityAccent(item.severity);
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, x: -16, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: -16, scale: 0.98 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className={`pointer-events-auto bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] border-t-2 ${accent.topBorder} shadow-[0_8px_24px_rgba(31,28,24,0.14)] px-3.5 py-3 space-y-2`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 px-1.5 py-0.5 text-[10px] leading-none font-serif font-semibold border ${accent.stampClass}`}
                  >
                    {item.stamp}
                  </span>
                  <h4 className="font-serif text-sm font-bold text-[var(--color-ink)] truncate">
                    {item.title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(item.id)}
                  className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] shrink-0 p-0.5"
                  aria-label="关闭提示"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {item.summary && (
                <p className="text-xs leading-relaxed text-[var(--color-ink-soft)]">
                  {item.summary}
                </p>
              )}

              {item.deltas.length > 0 && (
                <div className="pt-1.5 border-t border-[rgba(31,28,24,0.1)] flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                  {item.deltas.slice(0, 8).map((d, idx) => (
                    <span key={`${d.label}_${idx}`} className="inline-flex items-baseline gap-1 whitespace-nowrap">
                      <span className="text-[var(--color-ink-muted)] font-sans">{d.label}</span>
                      <strong className={`font-semibold ${getDeltaToneClass(d.tone)}`}>
                        {d.deltaText}
                      </strong>
                    </span>
                  ))}
                  {item.deltas.length > 8 && (
                    <span className="text-[var(--color-ink-muted)] font-sans">
                      等共 {item.deltas.length} 项变动
                    </span>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

export const EventOutcomeModal: React.FC<EventOutcomeModalProps> = ({ feedback, onClose }) => {
  const accent = getSeverityAccent(feedback.severity);
  useEscapeClose(onClose);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const groupedDeltas = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    items: feedback.deltas.filter((d) => d.category === cat),
  })).filter((g) => g.items.length > 0);

  return (
    <div
      className="modal-backdrop z-[70]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-outcome-modal-title"
      onClick={onClose}
    >
      <div
        className={`modal-shell max-w-xl max-h-[90vh] sm:max-h-[85vh] border border-[rgba(31,28,24,0.28)] border-t-2 ${accent.topBorder}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏印鉴与标题 */}
        <div className="px-4 sm:px-6 py-4 border-b border-[rgba(31,28,24,0.12)] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className={`px-1.5 py-0.5 text-[11px] leading-none font-serif font-bold border ${accent.stampClass}`}
              >
                {feedback.stamp}
              </span>
              <span className="text-xs text-[var(--color-ink-muted)] font-serif">
                重大政事结报
              </span>
            </div>
            <h3
              id="event-outcome-modal-title"
              className="font-serif text-lg font-bold text-[var(--color-ink)]"
            >
              {feedback.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] p-1 shrink-0"
            aria-label="关闭弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 正文与数值账目 */}
        <div className="px-6 py-5 overflow-y-auto space-y-5">
          {feedback.summary && (
            <p className="text-sm leading-relaxed text-[var(--color-ink)]">
              {feedback.summary}
            </p>
          )}

          {feedback.highlights.length > 0 && (
            <div className="bg-[var(--color-paper-muted)]/60 border border-[rgba(31,28,24,0.12)] px-4 py-3 space-y-1.5">
              <div className="text-xs font-serif font-bold text-[var(--color-ink-soft)]">
                重大事变与连锁回响
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--color-ink)]">
                {feedback.highlights.map((hl, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-[var(--color-cinnabar)] shrink-0 mt-0.5" aria-hidden="true">
                      ▪
                    </span>
                    <span>{hl}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {groupedDeltas.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-serif font-bold text-[var(--color-ink-soft)] border-b border-[rgba(31,28,24,0.12)] pb-1">
                数值变动清册
              </div>
              <div className="space-y-3">
                {groupedDeltas.map((group) => (
                  <div key={group.category} className="space-y-1.5">
                    <div className="text-[11px] font-serif text-[var(--color-ink-muted)]">
                      {group.category}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 bg-[var(--color-paper)]/65 border border-[rgba(31,28,24,0.1)] px-3.5 py-2.5">
                      {group.items.map((d: MetricDelta, idx: number) => (
                        <div
                          key={`${d.label}_${idx}`}
                          className="flex items-baseline justify-between gap-2 text-xs"
                        >
                          <span className="text-[var(--color-ink-soft)] truncate">{d.label}</span>
                          <span className={`font-mono tabular-nums font-semibold shrink-0 ${getDeltaToneClass(d.tone)}`}>
                            {d.deltaText}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 底部御批确认栏 */}
        <div className="px-6 py-3.5 border-t border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-muted)]/35 flex items-center justify-between gap-3">
          <span className="text-[11px] text-[var(--color-ink-muted)]">
            按 Esc 或回车键即可继续理政
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-primary btn-md font-serif"
          >
            朕已阅知
          </button>
        </div>
      </div>
    </div>
  );
};
