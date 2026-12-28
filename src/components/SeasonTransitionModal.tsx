import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, ArrowRight, ScrollText, Stamp, X } from 'lucide-react';
import { GameState } from '../core/types/game';
import {
  ActionFeedback,
  DeltaCategory,
  DeltaTone,
  MetricDelta,
} from '../core/engine/feedbackDiff';
import {
  formatGrain,
  formatSignedGrain,
  formatSignedSilver,
  formatSilver,
  isTreasuryDeficit,
  treasuryDeficitAmount,
} from '../core/engine/economyScale';
import { formatYear } from '../core/utils/chrono';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { SEASON_STYLE } from './CeremonyModals';

export interface SeasonTransitionPayload {
  prev: GameState;
  next: GameState;
  feedback: ActionFeedback;
  hasGrandCourt: boolean;
}

interface SeasonTransitionModalProps {
  payload: SeasonTransitionPayload;
  onClose: () => void;
}

const ANIM_DURATION_MS = 2000;
const COUNTUP_DURATION_MS = 650;
const CATEGORY_ORDER: DeltaCategory[] = ['国计财政', '朝堂派系', '地方边防', '圣体人物'];

function getDeltaToneClass(tone: DeltaTone): string {
  switch (tone) {
    case 'positive':
      return 'text-[var(--color-jade)]';
    case 'negative':
      return 'text-[var(--color-cinnabar)]';
    case 'warning':
      return 'text-[var(--color-ochre)]';
    default:
      return 'text-[var(--color-ink-soft)]';
  }
}

function getMoraleMeta(diff: number): { label: string; className: string } {
  const label =
    diff >= 8 ? '大振' : diff >= 3 ? '稍安' : diff <= -8 ? '大扰' : diff <= -3 ? '浮动' : '如常';
  const className =
    label === '大振'
      ? 'text-[var(--color-jade)] border-[var(--color-jade)] bg-[#EFF6F2]'
      : label === '稍安'
        ? 'text-[#2D6253] border-[#4B7E6F] bg-[#F3F8F5]'
        : label === '大扰'
          ? 'text-[var(--color-cinnabar)] border-[var(--color-cinnabar)] bg-[#FCF1EF]'
          : label === '浮动'
            ? 'text-[var(--color-ochre)] border-[var(--color-ochre)] bg-[#FAF3E6]'
            : 'text-[var(--color-ink-soft)] border-[rgba(138,108,62,0.52)] bg-[#F7F1E6]';
  return { label, className };
}

/** 专用于朝报核心总数的缓动计数动画 */
function useCountUp(from: number, to: number, active: boolean, reduceMotion: boolean): number {
  const [value, setValue] = useState(active ? (reduceMotion ? to : from) : from);

  useEffect(() => {
    if (!active) {
      setValue(from);
      return;
    }
    if (reduceMotion || from === to) {
      setValue(to);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / COUNTUP_DURATION_MS);
      // easeOutQuart
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [from, to, active, reduceMotion]);

  return value;
}

/**
 * 换季专属结卷过场与朝报弹窗：
 * - 第一阶段（2000ms）：玄漆幕启，旧季落印「本季已毕」→ 鎏金横扫 → 新季篆印升起与「第 X 季」翻册
 * - 第二阶段：自动展呈专版「换季朝报」，突出季序编号、四项核心账目跳变、重大事变与全部数值变动清册
 * - 完全取代底部 ToastStack，避免季末变动被截断
 */
export const SeasonTransitionModal: React.FC<SeasonTransitionModalProps> = ({ payload, onClose }) => {
  const { prev, next, feedback, hasGrandCourt } = payload;
  const reduceMotion = Boolean(useReducedMotion());
  const [phase, setPhase] = useState<'animate' | 'report'>('animate');
  const [tickedNewTurn, setTickedNewTurn] = useState(false);
  const finishedRef = useRef(false);

  const goReport = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setTickedNewTurn(true);
    setPhase('report');
  };

  useEffect(() => {
    const turnTimer = window.setTimeout(() => {
      setTickedNewTurn(true);
    }, 920);
    const doneTimer = window.setTimeout(() => {
      goReport();
    }, ANIM_DURATION_MS);
    return () => {
      window.clearTimeout(turnTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  useEscapeClose(() => {
    if (phase === 'animate') {
      goReport();
    } else {
      onClose();
    }
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (phase === 'animate') {
          goReport();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, onClose]);

  const prevSeasonStyle = SEASON_STYLE[prev.season];
  const nextSeasonStyle = SEASON_STYLE[next.season];
  const isNewYear = next.year > prev.year;
  const isSettledTaxSeason = prev.season === '夏' || prev.season === '秋';

  const treasuryDelta = next.treasury - prev.treasury;
  const grainDelta = next.grain - prev.grain;
  const purserPrev = prev.imperialPurser?.balance ?? 0;
  const purserNext = next.imperialPurser?.balance ?? 0;
  const purserDelta = purserNext - purserPrev;
  const refugeesDelta = next.totalRefugees - prev.totalRefugees;
  const netSilver = next.lastSeasonRevenue - next.lastSeasonExpense;
  const moraleMeta = getMoraleMeta(next.nationalMorale - prev.nationalMorale);
  const deficitNow = isTreasuryDeficit(next);

  const animatedTreasury = useCountUp(prev.treasury, next.treasury, phase === 'report', reduceMotion);
  const animatedGrain = useCountUp(prev.grain, next.grain, phase === 'report', reduceMotion);
  const animatedRefugees = useCountUp(prev.totalRefugees, next.totalRefugees, phase === 'report', reduceMotion);
  const animatedNet = useCountUp(0, netSilver, phase === 'report', reduceMotion);

  // 全量合并数值变动（不遗漏内帑变动，且避免与 feedback.deltas 重复）
  const groupedDeltas = useMemo(() => {
    const allDeltas: MetricDelta[] = [...feedback.deltas];
    if (purserDelta !== 0 && !allDeltas.some((d) => d.label.includes('内帑'))) {
      allDeltas.unshift({
        category: '国计财政',
        label: '内帑私银',
        deltaText: `${purserDelta > 0 ? '+' : '-'}${Math.abs(purserDelta).toLocaleString()}两`,
        tone: purserDelta > 0 ? 'positive' : 'negative',
        magnitude: Math.abs(purserDelta) >= 8000 ? 3 : 2,
      });
    }
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: allDeltas.filter((d) => d.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [feedback.deltas, purserDelta]);

  const totalDeltaCount = groupedDeltas.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <AnimatePresence mode="wait">
      {phase === 'animate' ? (
        <motion.div
          key="season-curtain"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          onClick={goReport}
          role="dialog"
          aria-modal="true"
          aria-label={`第 ${prev.turn} 季结卷，转入第 ${next.turn} 季`}
          className="fixed inset-0 z-[96] flex flex-col items-center justify-center p-6 cursor-pointer select-none overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse 72% 62% at 50% 48%, rgba(44,30,22,0.96) 0%, rgba(20,14,10,0.98) 68%, rgba(10,7,5,0.99) 100%)',
          }}
        >
          {/* 顶部岁次横线 */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center gap-4 mb-9"
          >
            <span className="h-px w-14 sm:w-24 bg-gradient-to-r from-transparent to-[rgba(229,198,130,0.58)]" />
            <div className="font-serif text-xs sm:text-sm tracking-[0.28em] text-[var(--color-gold-bright)] whitespace-nowrap pl-[0.28em]">
              {isNewYear
                ? `${prev.emperor.eraName}${formatYear(prev.year)} → ${next.emperor.eraName}${formatYear(next.year)}`
                : `${next.emperor.eraName}${formatYear(next.year)} · 岁时更迭`}
            </div>
            <span className="h-px w-14 sm:w-24 bg-gradient-to-l from-transparent to-[rgba(229,198,130,0.58)]" />
          </motion.div>

          {/* 中央双印更迭舞台 */}
          <div className="relative flex flex-col items-center">
            {/* 四隅微金折角 */}
            <span aria-hidden="true" className="pointer-events-none absolute -top-7 -left-10 w-4 h-4 border-t border-l border-[rgba(229,198,130,0.45)]" />
            <span aria-hidden="true" className="pointer-events-none absolute -top-7 -right-10 w-4 h-4 border-t border-r border-[rgba(229,198,130,0.45)]" />
            <span aria-hidden="true" className="pointer-events-none absolute -bottom-7 -left-10 w-4 h-4 border-b border-l border-[rgba(229,198,130,0.45)]" />
            <span aria-hidden="true" className="pointer-events-none absolute -bottom-7 -right-10 w-4 h-4 border-b border-r border-[rgba(229,198,130,0.45)]" />

            <div className="relative w-[280px] sm:w-[340px] h-[156px] flex items-center justify-center">
              {/* 第一幕：旧季封印落定 */}
              <motion.div
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.92, y: 8 }}
                animate={
                  reduceMotion
                    ? { opacity: tickedNewTurn ? 0 : 1 }
                    : tickedNewTurn
                      ? { opacity: 0, scale: 0.88, y: -22 }
                      : { opacity: 1, scale: 1, y: 0 }
                }
                transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 flex flex-col items-center justify-center"
              >
                <div className="relative">
                  <div
                    className={`w-[86px] h-[86px] flex items-center justify-center border-2 plaque-font text-5xl shadow-[inset_0_0_0_1px_rgba(24,14,10,0.45),0_12px_32px_rgba(0,0,0,0.52)] ${prevSeasonStyle.sealClass}`}
                  >
                    {prev.season}
                  </div>
                  {/* 朱批「已毕」压印 */}
                  <motion.span
                    initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 1.9, rotate: -14 }}
                    animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: -8 }}
                    transition={{ delay: 0.28, duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute -right-14 -bottom-2 px-2 py-1 border-2 border-[#D94A4B] bg-[#241311]/95 text-[#F6D6C8] font-serif text-xs font-bold tracking-[0.2em] pl-[0.35em] shadow-[0_6px_18px_rgba(0,0,0,0.55)] whitespace-nowrap"
                  >
                    本季已毕
                  </motion.span>
                </div>
                <div className={`mt-4 font-serif text-sm tracking-[0.28em] pl-[0.28em] ${prevSeasonStyle.accentTextClass}`}>
                  {prevSeasonStyle.epithet}
                </div>
              </motion.div>

              {/* 鎏金横扫过场线 */}
              {!reduceMotion && (
                <motion.div
                  aria-hidden="true"
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: [0, 1, 1, 0], opacity: [0, 1, 0.9, 0] }}
                  transition={{ delay: 0.72, duration: 0.56, times: [0, 0.35, 0.65, 1], ease: 'easeInOut' }}
                  style={{ transformOrigin: 'center' }}
                  className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-transparent via-[#F2D08A] to-transparent shadow-[0_0_20px_rgba(242,208,138,0.85)]"
                />
              )}

              {/* 第二幕：新季印章升起 */}
              <motion.div
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 24 }}
                animate={
                  tickedNewTurn
                    ? { opacity: 1, scale: 1, y: 0 }
                    : { opacity: 0, scale: 0.86, y: 24 }
                }
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 flex flex-col items-center justify-center"
              >
                <div className="relative">
                  {!reduceMotion && tickedNewTurn && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ opacity: 0.85, scale: 0.95 }}
                      animate={{ opacity: 0, scale: 1.65 }}
                      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-0 border border-[#E5C682]"
                    />
                  )}
                  <div
                    className={`w-[92px] h-[92px] flex items-center justify-center border-2 plaque-font text-[52px] shadow-[inset_0_0_0_1px_rgba(24,14,10,0.45),0_14px_38px_rgba(0,0,0,0.58),0_0_32px_rgba(229,198,130,0.22)] ${nextSeasonStyle.sealClass}`}
                  >
                    {next.season}
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2.5">
                  <span className={`font-serif text-sm tracking-[0.28em] pl-[0.28em] ${nextSeasonStyle.accentTextClass}`}>
                    {nextSeasonStyle.epithet}
                  </span>
                  {isNewYear && (
                    <span className="px-1.5 py-0.5 border border-[rgba(229,198,130,0.65)] bg-[rgba(229,198,130,0.12)] font-serif text-[10px] tracking-[0.18em] text-[#FCE2A6] pl-[0.3em]">
                      新岁肇启
                    </span>
                  )}
                </div>
              </motion.div>
            </div>

            {/* 核心季序计数翻册 */}
            <div className="mt-6 flex items-baseline gap-3">
              <span className="font-serif text-lg sm:text-xl tracking-[0.22em] text-[var(--color-ivory-muted)]">
                第
              </span>
              <div className="relative h-12 sm:h-14 min-w-[78px] overflow-hidden flex items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={tickedNewTurn ? next.turn : prev.turn}
                    initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -24 }}
                    transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                    className={`font-mono tabular-nums text-4xl sm:text-5xl font-bold leading-none ${
                      tickedNewTurn ? 'text-[#FCE2A6]' : 'text-[var(--color-ivory)]'
                    }`}
                  >
                    {tickedNewTurn ? next.turn : prev.turn}
                  </motion.span>
                </AnimatePresence>
              </div>
              <span className="font-serif text-lg sm:text-xl tracking-[0.22em] text-[var(--color-ivory-muted)]">
                季
              </span>
            </div>

            {/* 副标题：由哪季入哪季 */}
            <div className="mt-2.5 flex items-center gap-2 font-serif text-xs sm:text-sm tracking-[0.14em] text-[rgba(246,240,228,0.72)]">
              <span>{prev.season}季结卷</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--color-gold)]" />
              <span className={tickedNewTurn ? 'text-[var(--color-ivory)] font-semibold' : ''}>
                {tickedNewTurn ? `启入${next.season}季` : '正呈朝报'}
              </span>
            </div>
          </div>

          {/* 底部 2 秒精确进度线与略过提示 */}
          <div className="w-full max-w-xs sm:max-w-sm mt-12 space-y-2.5">
            <div className="w-full h-[2px] bg-[rgba(229,198,130,0.18)] overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: ANIM_DURATION_MS / 1000, ease: 'linear' }}
                style={{ transformOrigin: 'left' }}
                className="h-full w-full bg-gradient-to-r from-[#B8924A] via-[#F2D08A] to-[#C8A25A]"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-serif text-[rgba(246,240,228,0.48)] tracking-wider">
              <span className="tabular-nums">第 {prev.turn} 季 → 第 {next.turn} 季</span>
              <span>点击或按 Esc 略过</span>
            </div>
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="season-report"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="modal-backdrop z-[96] p-3 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="season-transition-title"
          onClick={onClose}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className={`modal-shell max-w-3xl max-h-[90vh] relative border-[rgba(176,138,74,0.62)] border-t-[3px] ${nextSeasonStyle.topRuleClass}`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 四隅鎏金折角 */}
            <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-3 h-3 border-t border-l border-[rgba(229,198,130,0.65)] z-20" />
            <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-3 h-3 border-t border-r border-[rgba(229,198,130,0.65)] z-20" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 w-3 h-3 border-b border-l border-[rgba(154,118,62,0.55)] z-20" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 w-3 h-3 border-b border-r border-[rgba(154,118,62,0.55)] z-20" />

            {/* 顶栏：突出新季节与「第 X 季」 */}
            <div className="shrink-0 relative px-5 sm:px-6 py-4 border-b border-[rgba(200,162,90,0.52)] lacquer-header-band flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-13 h-13 shrink-0 flex items-center justify-center border plaque-font text-[28px] leading-none shadow-[inset_0_0_0_1px_rgba(32,20,12,0.45),0_3px_10px_rgba(12,8,5,0.42)] ${nextSeasonStyle.sealClass}`}
                >
                  {next.season}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="season-transition-title"
                      className="font-serif text-lg sm:text-[21px] font-bold tracking-[0.14em] text-[var(--color-gold-bright)] leading-snug"
                    >
                      {next.emperor.eraName}{formatYear(next.year)}{next.season}
                    </h2>
                    <span className="px-2 py-0.5 border border-[rgba(229,198,130,0.72)] bg-[#231912]/90 font-mono tabular-nums text-xs sm:text-sm font-bold text-[#FCE2A6] tracking-wider leading-tight">
                      第 {next.turn} 季
                    </span>
                    {isNewYear && (
                      <span className="px-1.5 py-0.5 border border-[rgba(229,198,130,0.52)] bg-[rgba(229,198,130,0.12)] font-serif text-[10px] tracking-widest text-[#FCE2A6] leading-tight">
                        新岁更始
                      </span>
                    )}
                    {hasGrandCourt && (
                      <span className="px-1.5 py-0.5 border border-[rgba(196,68,68,0.75)] bg-[rgba(158,42,43,0.32)] font-serif text-[10px] tracking-widest text-[#FDE4D8] leading-tight">
                        岁首大朝
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--color-ivory-muted)] mt-1">
                    <span className="tabular-nums">
                      第 {prev.turn} 季（{prev.season} · {prevSeasonStyle.epithet}）已结
                    </span>
                    <ArrowRight className="w-3 h-3 text-[var(--color-gold)] shrink-0" />
                    <span className={nextSeasonStyle.accentTextClass}>
                      {nextSeasonStyle.epithet}
                    </span>
                    <span className="text-[rgba(229,198,130,0.55)]">·</span>
                    <span>换季朝报</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="关闭换季朝报"
                className="p-1.5 border border-transparent hover:border-[rgba(200,162,90,0.38)] text-[var(--color-ivory-muted)] hover:text-[var(--color-gold-bright)] transition-colors shrink-0 ml-auto"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 正文卷册 */}
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5 bg-[#FFFDF9]">
              {/* 四项核心数值总览卡片（带跳变计数动画） */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="metric-card p-3.5 space-y-1">
                  <div className="text-[11px] font-serif text-[var(--color-ink-muted)]">国库银两</div>
                  <div className="font-mono tabular-nums text-base sm:text-[17px] font-bold text-[var(--color-ink)] leading-tight">
                    {formatSilver(animatedTreasury)}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      treasuryDelta > 0
                        ? 'text-[var(--color-jade)]'
                        : treasuryDelta < 0
                          ? 'text-[var(--color-cinnabar)]'
                          : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {treasuryDelta === 0 ? '持平' : formatSignedSilver(treasuryDelta)}
                  </div>
                  {deficitNow && (
                    <div className="text-[10px] text-[var(--color-cinnabar)] font-medium pt-0.5">
                      亏空 {formatSilver(treasuryDeficitAmount(next))}
                    </div>
                  )}
                </div>

                <div className="metric-card p-3.5 space-y-1">
                  <div className="text-[11px] font-serif text-[var(--color-ink-muted)]">国家仓廪</div>
                  <div className="font-mono tabular-nums text-base sm:text-[17px] font-bold text-[var(--color-ink)] leading-tight">
                    {formatGrain(animatedGrain)}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      grainDelta > 0
                        ? 'text-[var(--color-jade)]'
                        : grainDelta < 0
                          ? 'text-[var(--color-cinnabar)]'
                          : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {grainDelta === 0 ? '持平' : formatSignedGrain(grainDelta)}
                  </div>
                  {(next.lastSeasonGrainRevenue ?? 0) > 0 && (
                    <div className="text-[10px] text-[var(--color-ink-muted)] pt-0.5 font-mono tabular-nums">
                      征粮 +{formatGrain(next.lastSeasonGrainRevenue!)}
                    </div>
                  )}
                </div>

                <div className="metric-card p-3.5 space-y-1">
                  <div className="text-[11px] font-serif text-[var(--color-ink-muted)]">
                    {isSettledTaxSeason ? '两税净结余' : '杂课净结余'}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-base sm:text-[17px] font-bold leading-tight ${
                      netSilver > 0
                        ? 'text-[var(--color-jade)]'
                        : netSilver < 0
                          ? 'text-[var(--color-cinnabar)]'
                          : 'text-[var(--color-ink)]'
                    }`}
                  >
                    {netSilver === 0 ? '持平' : formatSignedSilver(animatedNet)}
                  </div>
                  <div className="text-[10px] text-[var(--color-ink-muted)] font-mono tabular-nums space-y-0.5 pt-0.5">
                    <div>入 {formatSilver(next.lastSeasonRevenue)}</div>
                    <div>出 {formatSilver(next.lastSeasonExpense)}</div>
                  </div>
                </div>

                <div className="metric-card p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-serif text-[var(--color-ink-muted)]">天下流民</span>
                    <span className={`px-1.5 py-0.5 border font-serif text-[10px] font-bold leading-none ${moraleMeta.className}`}>
                      民心{moraleMeta.label}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-base sm:text-[17px] font-bold text-[var(--color-ink)] leading-tight">
                    {animatedRefugees.toLocaleString()} 人
                  </div>
                  <div
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      refugeesDelta < 0
                        ? 'text-[var(--color-jade)]'
                        : refugeesDelta > 0
                          ? 'text-[var(--color-cinnabar)]'
                          : 'text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {refugeesDelta === 0
                      ? '持平'
                      : `${refugeesDelta > 0 ? '+' : '-'}${Math.abs(refugeesDelta).toLocaleString()} 人`}
                  </div>
                </div>
              </div>

              {/* 重大事变与连锁回响 */}
              {feedback.highlights.length > 0 && (
                <section
                  data-zone={feedback.severity === 'danger' ? 'alert' : 'display'}
                  className={`zone-section ${feedback.severity === 'danger' ? 'zone-alert' : 'zone-display'}`}
                >
                  <header className="zone-header py-2 px-4">
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 ${
                          feedback.severity === 'danger' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ochre)]'
                        }`}
                      />
                      <h3
                        className={`font-serif text-sm font-bold tracking-wider ${
                          feedback.severity === 'danger' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'
                        }`}
                      >
                        重大事变与季末要闻
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                      {feedback.highlights.length} 条
                    </span>
                  </header>
                  <ul className="p-3.5 sm:px-4 space-y-2 text-xs leading-relaxed text-[var(--color-ink)]">
                    {feedback.highlights.map((hl, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 mt-[6px] shrink-0 rotate-45 ${
                            feedback.severity === 'danger' ? 'bg-[var(--color-cinnabar)]' : 'bg-[var(--color-ochre)]'
                          }`}
                        />
                        <span className="flex-1">{hl}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* 全项数值变动总册（完整列出，无截断） */}
              <section data-zone="metrics" className="zone-section zone-metrics">
                <header className="zone-header py-2 px-4">
                  <div className="flex items-center gap-2">
                    <ScrollText className="w-4 h-4 text-[var(--color-ochre)] shrink-0" />
                    <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-ink)]">
                      第 {prev.turn} → {next.turn} 季 · 全项数值变动清册
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                    共 {totalDeltaCount} 项
                  </span>
                </header>

                {groupedDeltas.length > 0 ? (
                  <div className="p-3.5 sm:p-4 space-y-4">
                    {groupedDeltas.map((group, gIdx) => (
                      <div key={group.category} className="space-y-2">
                        <div className="flex items-center justify-between border-b border-[rgba(154,122,68,0.2)] pb-1">
                          <span className="text-xs font-serif font-semibold text-[var(--color-ink-soft)] tracking-wider">
                            {group.category}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                            {group.items.length} 项
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 bg-[#FCF9F2] border border-[rgba(154,122,68,0.18)] px-3.5 py-2.5">
                          {group.items.map((d: MetricDelta, idx: number) => (
                            <motion.div
                              key={`${d.label}_${idx}`}
                              initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: 0.24,
                                delay: reduceMotion ? 0 : Math.min(0.45, gIdx * 0.06 + idx * 0.02),
                                ease: [0.16, 1, 0.3, 1],
                              }}
                              className="flex items-baseline justify-between gap-3 text-xs py-0.5"
                            >
                              <span className="text-[var(--color-ink-soft)] truncate">{d.label}</span>
                              <span
                                className={`font-mono tabular-nums font-semibold shrink-0 text-right ${getDeltaToneClass(d.tone)}`}
                              >
                                {d.deltaText}
                              </span>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-6 text-center text-xs font-serif text-[var(--color-ink-muted)]">
                    本季四方晏然，余项未见明显波动。
                  </div>
                )}
              </section>
            </div>

            {/* 底栏：启政确认 */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-[rgba(154,122,68,0.34)] bg-[#F2EADF]">
              <span className="text-[11px] font-serif text-[var(--color-ink-muted)]">
                {hasGrandCourt
                  ? '新季进度已自动存档 · 关闭后即移驾宣政殿启岁首大朝'
                  : '新季进度已自动存档 · 按 Esc 或回车键即可启政'}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="btn-base btn-primary btn-md font-serif"
              >
                <Stamp className="w-3.5 h-3.5 shrink-0" />
                {hasGrandCourt ? '启政 · 移驾临朝' : `启政 · 入第 ${next.turn} 季`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
