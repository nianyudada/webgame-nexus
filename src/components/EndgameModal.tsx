import React, { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { LEGACY_SCORE_META } from '../core/engine/emperorChronicle';
import { GameState } from '../core/types/game';
import { playSound } from '../core/utils/sound';

interface EndgameModalProps {
  state: GameState;
  onRestart: () => void;
  onRecordAnnals?: (shouldRecord: boolean) => void;
}

export const EndgameModal: React.FC<EndgameModalProps> = ({ state, onRestart, onRecordAnnals }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [recordAnnals, setRecordAnnals] = useState(state.autoRecordAnnals !== false);
  const res = state.endgame;
  if (!res) return null;

  const goStep = (nextStep: 1 | 2 | 3) => {
    if (nextStep === step) return;
    if (nextStep === 2) playSound('drum');
    else if (nextStep === 3) playSound('chime');
    else playSound('page');
    setStep(nextStep);
  };

  const handleRestart = () => {
    playSound('page');
    onRecordAnnals?.(recordAnnals);
    onRestart();
  };

  const exportChronicleText = () => {
    playSound('brush');
    const lines = [
      `《${state.emperor.dynastyName}国史 · ${res.fullTitle}本纪》`,
      `==========================================`,
      `结局判定：${res.triggerLabel}`,
      `治世难度：${res.difficulty === 'hard' ? '难制' : '常制'}`,
      `终局总评：${res.totalScore} 分（${res.tier}${res.upperTier ? `·${res.upperTier}` : ''} · 正谥“${res.posthumousChar}”：${res.posthumousMeaning}）`,
      ``,
      `【崇文殿三步谥议】`,
      res.libuProposal,
      res.hanlinDebate,
      res.menxiaReview,
      ``,
      `【国史本纪】`,
      ...res.historyParagraphs,
      ...(res.successorComment ? [res.successorComment] : []),
      ...(res.eventTagReview?.length ? [`【得失之鉴】`, ...res.eventTagReview] : []),
    ].join('\n');
    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `御衡国史_${state.emperor.dynastyName}_${res.fullTitle}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen paper-texture py-10 px-4 sm:px-6 flex items-center justify-center">
      <div className="max-w-4xl w-full bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] p-4 sm:p-7 lg:p-10 space-y-4 sm:space-y-6 max-h-[92vh] overflow-y-auto">
        {/* Top Banner */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[rgba(31,28,24,0.14)]">
          <div>
            <div className="text-xs text-[var(--color-ink-muted)] mb-1">
              大行皇帝驾崩 · 终局结算与崇文殿谥议
            </div>
            <h1 className="font-serif text-3xl font-bold text-[var(--color-ink)]">
              {step === 3 ? res.fullTitle : `${state.emperor.dynastyName}${state.emperor.eraName}朝 · 盖棺定论`}
            </h1>
            <p className="text-sm text-[var(--color-cinnabar)] mt-1">{res.triggerLabel}</p>
          </div>
          {step === 3 && (
            <div className="seal-stamp px-4 py-2 text-center select-none">
              <div className="text-2xl font-bold leading-none">{res.posthumousChar}</div>
              <div className="text-[11px] mt-1">{res.tier}{res.upperTier ? `·${res.upperTier}` : ''}</div>
            </div>
          )}
        </div>

        {/* Step Navigation */}
        <div className="flex items-center gap-2 text-xs">
          {(
            [
              [1, '一、崇文殿三步谥议'],
              [2, '二、七维暗分揭晓'],
              [3, '三、定谥定庙号与国史本纪'],
            ] as const
          ).map(([s, label]) => (
            <button
              key={s}
              type="button"
              onClick={() => goStep(s)}
              className={`px-3.5 py-1.5 font-medium transition-colors ${
                step === s
                  ? 'bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]'
                  : 'bg-[var(--color-paper-muted)] text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] text-sm text-[var(--color-ink)] leading-loose">
              {res.libuProposal}
            </div>
            <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] text-sm text-[var(--color-ink)] leading-loose">
              {res.hanlinDebate}
            </div>
            <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] text-sm text-[var(--color-ink)] leading-loose">
              {res.menxiaReview}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => goStep(2)}
                className="px-5 py-2 bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-xs font-medium"
              >
                启封七维终局核分
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            {/* 七维分项条：与御览本纪同源，先见分项再看加减分与总分 */}
            <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] space-y-2">
              <div className="font-serif font-semibold text-sm text-[var(--color-ink)]">七维政绩暗分</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-xs">
                {LEGACY_SCORE_META.map((meta) => {
                  const value = res.dimensions[meta.key] ?? 0;
                  const ratio = Math.max(0, Math.min(1, value / meta.max));
                  const barColor = ratio >= 0.8
                    ? 'var(--color-jade)'
                    : ratio >= 0.5
                    ? 'var(--color-ochre)'
                    : 'var(--color-cinnabar)';
                  return (
                    <div key={meta.key}>
                      <div className="flex items-baseline justify-between text-[var(--color-ink-soft)]">
                        <span>{meta.label}</span>
                        <span className="font-mono tabular-nums text-[var(--color-ink)]">{value} / {meta.max}</span>
                      </div>
                      <div className="h-1.5 bg-[rgba(31,28,24,0.1)] mt-1">
                        <div className="h-full" style={{ width: `${ratio * 100}%`, backgroundColor: barColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">
                前六项满分 15，灾异满分 10；七维小计之外，另有下方功过加减分。
              </div>
            </div>

            {(res.bonusPoints.length > 0 || res.penaltyPoints.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 bg-[var(--color-paper)] border border-[rgba(43,91,78,0.28)] space-y-1.5">
                  <div className="font-serif font-semibold text-[var(--color-jade)]">功业加分项</div>
                  {res.bonusPoints.length === 0 ? (
                    <div className="text-[var(--color-ink-muted)]">无额外加分项</div>
                  ) : (
                    res.bonusPoints.map((b, i) => (
                      <div key={i} className="flex justify-between gap-2 text-[var(--color-ink)]">
                        <span>{b.label}</span>
                        <span className="font-mono tabular-nums text-[var(--color-jade)]">+{b.points}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="p-4 bg-[var(--color-paper)] border border-[rgba(158,42,43,0.28)] space-y-1.5">
                  <div className="font-serif font-semibold text-[var(--color-cinnabar)]">过失扣分项</div>
                  {res.penaltyPoints.length === 0 ? (
                    <div className="text-[var(--color-ink-muted)]">无额外扣分项</div>
                  ) : (
                    res.penaltyPoints.map((p, i) => (
                      <div key={i} className="flex justify-between gap-2 text-[var(--color-ink)]">
                        <span>{p.label}</span>
                        <span className="font-mono tabular-nums text-[var(--color-cinnabar)]">{p.points}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="p-4 bg-[var(--color-paper-muted)] flex items-center justify-between">
              <div className="text-sm font-serif font-semibold text-[var(--color-ink)]">
                终局综合总分（85+上谥 · 60–84平谥 · 60以下下谥）
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[var(--color-cinnabar)]">
                {res.totalScore} 分 · {res.tier}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => goStep(3)}
                className="px-5 py-2 bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-xs font-medium"
              >
                恭览《国史本纪》定论
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="p-6 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.14)] space-y-4 font-serif text-sm text-[var(--color-ink)] leading-loose">
              <div className="text-center pb-3 border-b border-[rgba(31,28,24,0.1)]">
                <div className="text-xl font-bold">{res.fullTitle}</div>
                <div className="text-xs font-sans text-[var(--color-ink-muted)] mt-1">
                  正谥“{res.posthumousChar}”：{res.posthumousMeaning} · 庙号：{res.templeName ?? '无庙号'}
                </div>
              </div>
              {res.historyParagraphs.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
              {res.successorComment && (
                <p className="pt-2 border-t border-[rgba(31,28,24,0.1)]">{res.successorComment}</p>
              )}
              {res.eventTagReview && res.eventTagReview.length > 0 && (
                <div className="pt-2 border-t border-[rgba(31,28,24,0.1)] space-y-1">
                  <div className="font-semibold text-[var(--color-cinnabar)]">得失之鉴</div>
                  {res.eventTagReview.map((line, i) => <p key={i}>{line}</p>)}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={exportChronicleText}
                  className="px-4 py-2 text-xs border border-[rgba(31,28,24,0.22)] hover:bg-[var(--color-paper-muted)] text-[var(--color-ink)] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  导出《国史本纪》文本
                </button>
                <label className="text-xs text-[var(--color-ink-soft)] inline-flex items-center gap-2 cursor-pointer font-serif">
                  <input
                    type="checkbox"
                    checked={recordAnnals}
                    onChange={(e) => setRecordAnnals(e.target.checked)}
                  />
                  录入历代崇元庙
                </label>
              </div>
              <button
                type="button"
                onClick={handleRestart}
                className="px-6 py-2.5 text-xs font-medium bg-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar-dark)] text-[var(--color-paper-bright)] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                再启新朝
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
