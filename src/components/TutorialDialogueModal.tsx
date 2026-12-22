import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { playSound } from '../core/utils/sound';

interface TutorialDialogueModalProps {
  title: string;
  subtitle: string;
  lines: { speaker: string; text: string }[];
  /** 太监角色在本局的随机姓名（稿中"王谨"为示例名） */
  eunuchName: string;
  hint: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  ariaLabel: string;
}

/** 引导对白弹窗：入场问候与归朝提示共用，逐句展阅。 */
export const TutorialDialogueModal: React.FC<TutorialDialogueModalProps> = ({
  title,
  subtitle,
  lines,
  eunuchName,
  hint,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  ariaLabel,
}) => {
  const [index, setIndex] = useState(0);
  const speaker = eunuchName || '王谨';
  const line = lines[index];

  return (
    <motion.div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[rgba(18,16,13,0.62)] backdrop-blur-sm px-4 py-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-2xl bg-[#FFFDF9] border border-[rgba(154,118,62,0.52)] border-t-[3px] border-t-[var(--color-cinnabar)] shadow-2xl overflow-hidden"
      >
        <div className="px-7 pt-6 pb-4 border-b border-[rgba(154,122,68,0.28)] panel-header-brocade">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-[var(--color-cinnabar)]" />
            <span className="text-[11px] tracking-widest text-[var(--color-ink-muted)]">宫闱密奏</span>
          </div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">{title}</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1">{subtitle}</p>
        </div>

        <div className="px-7 py-6 min-h-[190px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
            >
              <p className="text-xs font-serif tracking-wide text-[var(--color-cinnabar)] mb-3">
                入内内侍省都知 · {speaker}
              </p>
              <p className="font-serif text-base md:text-lg leading-[1.95] text-[var(--color-ink)]">
                {line.text}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="px-7 py-4 bg-[var(--color-paper-muted)] border-t border-[rgba(31,28,24,0.1)]">
          <p className="text-xs text-[var(--color-cinnabar)] font-medium mb-4">{hint}</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {lines.map((_, i) => (
                <span
                  key={i}
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    i === index ? 'bg-[var(--color-cinnabar)]' : i < index ? 'bg-[var(--color-ink-muted)]/50' : 'bg-[var(--color-ink-muted)]/20'
                  }`}
                />
              ))}
              <span className="ml-2 text-[11px] font-mono text-[var(--color-ink-muted)]">
                {index + 1}/{lines.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onSecondary && secondaryLabel && (
                <button
                  type="button"
                  onClick={() => {
                    playSound('wood');
                    onSecondary();
                  }}
                  className="px-4 py-2 text-xs border border-[rgba(31,28,24,0.22)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-deep)] transition-colors"
                >
                  {secondaryLabel}
                </button>
              )}
              {index < lines.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    playSound('wood');
                    setIndex((i) => i + 1);
                  }}
                  className="px-5 py-2 text-xs bg-[var(--color-ink)] text-[var(--color-paper-bright)] hover:opacity-90 transition-opacity"
                >
                  续
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    playSound('page');
                    onPrimary();
                  }}
                  className="px-5 py-2 text-xs bg-[var(--color-cinnabar)] text-white hover:bg-[var(--color-cinnabar-dark)] transition-colors"
                >
                  {primaryLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
