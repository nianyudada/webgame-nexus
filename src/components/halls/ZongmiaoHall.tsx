import React from 'react';
import { Flame, Landmark, ScrollText, Sparkles } from 'lucide-react';
import { canPerformSacrifice, SACRIFICE_TIERS, type SacrificeTier } from '../../core/engine/templeSystem';
import { GameState } from '../../core/types/game';
import { formatGrain, formatSilver } from '../../core/engine/economyScale';
import { legacyOverallDescriptor } from '../../core/engine/emperorChronicle';
import { HallSection, MetricCard } from '../HallSection';

interface ZongmiaoHallProps {
  state: GameState;
  onSacrifice: (tier?: SacrificeTier) => void;
  onOpenFullAnnals: () => void;
}

const SACRIFICE_TIER_COPY: Record<SacrificeTier, { label: string; desc: string }> = {
  '小祭': {
    label: '简礼致祭',
    desc: '略安宗社，五派稍敛、民心微振，遗范庇佑四季。',
  },
  '中祭': {
    label: '常礼亲祀',
    desc: '依祖制常格致祭，五派敬畏、民情小安，遗范庇佑四季。',
  },
  '大祭': {
    label: '隆礼大祭',
    desc: '盛仪谒庙以昭大统，五派咸敬、万民向化，遗范庇佑四季。',
  },
};

const SACRIFICE_TIER_ORDER: SacrificeTier[] = ['小祭', '中祭', '大祭'];

/** 崇元庙：上下分章——上章「岁时祭祀」（祭仪/国用/庇佑），下章「先帝本纪」（谥册/生平/全卷） */
export const ZongmiaoHall: React.FC<ZongmiaoHallProps> = ({ state, onSacrifice, onOpenFullAnnals }) => {
  const pred = state.predecessorAnnals;
  const sac = state.templeSacrifice;
  const canSacrifice = canPerformSacrifice(state);
  const totalSacrifices = sac?.totalSacrifices ?? 0;
  const blessingRemaining = (sac?.blessingUntilTurn ?? 0) >= state.turn && (sac?.blessingMerit ?? 0) > 0
    ? (sac!.blessingUntilTurn ?? 0) - state.turn + 1
    : 0;

  const scrollToAnnals = () => {
    document.getElementById('zongmiao-annals-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：岁时祭祀（祭礼、国用与遗范庇佑） ═══ */}
      <section aria-labelledby="zongmiao-sacrifice-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="zongmiao-sacrifice-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              岁时祭祀
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              亲祀仪轨 · 国用核验 · 遗范庇佑
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">
              在位第 {state.year} 年
            </span>
            <button
              type="button"
              onClick={scrollToAnnals}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              先帝本纪 ↓
            </button>
          </div>
        </div>

        {/* 1. 指标区：祭祀与庇佑概览 */}
        <HallSection
          zone="metrics"
          title="祭祀与庇佑概览"
          icon={<Flame className="w-4 h-4 text-[var(--color-ochre)]" />}
          right={
            <span
              className={`text-xs font-medium ${
                canSacrifice ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'
              }`}
            >
              {canSacrifice ? '当季正逢祭期' : '祭期未至'}
            </span>
          }
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard
              label="已亲祀次数"
              value={`${totalSacrifices} 次`}
              note={totalSacrifices === 0 ? '尚未亲祀，香火待启' : '香火相承，慎终追远'}
            />
            <MetricCard
              label="上次祭祀"
              value={sac?.lastSacrificeYear ? `第 ${sac.lastSacrificeYear} 年` : '未曾祭祀'}
              mono={Boolean(sac?.lastSacrificeYear)}
              note="依祖制三年一祭"
            />
            <MetricCard
              label="遗范庇佑"
              value={blessingRemaining > 0 ? `余 ${blessingRemaining} 季` : '无在期庇佑'}
              mono={blessingRemaining > 0}
              valueClassName={blessingRemaining > 0 ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink)]'}
              note={blessingRemaining > 0 ? '每季民情稍安、叛压稍纾' : '亲祀后可得遗范庇佑四季'}
            />
            <MetricCard
              label="国库现银"
              value={formatSilver(state.treasury)}
              meta={`仓廪 ${formatGrain(state.grain)}`}
            />
          </div>
        </HallSection>

        {/* 2. 功能区：三年大祭 · 亲祀历代先君（并入列祖法度要旨） */}
        <HallSection
          zone="action"
          title="三年大祭 · 亲祀历代先君"
          icon={<Sparkles className="w-4 h-4 text-[var(--color-cinnabar)]" />}
          bodyClassName="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--color-paper-deep)]">
            <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
              祖有功、宗有德。帝亲祀崇元庙、谒历代先君，可使先帝之善可法、其失可戒，亦令五派敬畏、民情稍安、遗范庇佑四季。
            </p>
            {!canSacrifice && (
              <span className="shrink-0 text-xs font-medium text-[var(--color-ochre)] bg-[var(--color-paper)] border border-[rgba(154,99,36,0.28)] px-2.5 py-1">
                例于第三年夏举行，祭期未至
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SACRIFICE_TIER_ORDER.map((tier) => {
              const spec = SACRIFICE_TIERS[tier];
              const copy = SACRIFICE_TIER_COPY[tier];
              const hasSilver = state.treasury >= spec.silver;
              const hasGrain = state.grain >= spec.grain;
              const affordable = hasSilver && hasGrain;
              const isMajor = tier === '大祭';

              return (
                <div
                  key={tier}
                  className={`flex flex-col justify-between gap-4 p-4 border bg-[var(--color-paper)] ${
                    isMajor ? 'border-[rgba(158,42,43,0.42)]' : 'border-[rgba(31,28,24,0.14)]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className={`font-serif text-base font-bold ${isMajor ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}`}>
                        {tier}
                      </h4>
                      <span className="text-[11px] text-[var(--color-ink-muted)]">{copy.label}</span>
                    </div>
                    <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">{copy.desc}</p>
                    <div className="pt-2 border-t border-[var(--color-paper-deep)] grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[var(--color-ink-muted)]">需银：</span>
                        <span className={`font-mono tabular-nums ${hasSilver ? 'text-[var(--color-ink)]' : 'text-[var(--color-cinnabar)] font-medium'}`}>
                          {formatSilver(spec.silver)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--color-ink-muted)]">需粮：</span>
                        <span className={`font-mono tabular-nums ${hasGrain ? 'text-[var(--color-ink)]' : 'text-[var(--color-cinnabar)] font-medium'}`}>
                          {formatGrain(spec.grain)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canSacrifice || !affordable}
                    onClick={() => onSacrifice(tier)}
                    title={!canSacrifice ? '祭期未至，三年一祭，例于第三年夏举行' : '五派敬畏、民心稍安，遗范庇佑四季'}
                    className={`btn-base btn-md w-full justify-center ${isMajor ? 'btn-primary' : 'btn-accent'}`}
                  >
                    {!canSacrifice
                      ? '祭期未至'
                      : !affordable
                      ? '银粮不足'
                      : `举行${tier}`}
                  </button>
                </div>
              );
            })}
          </div>
        </HallSection>
      </section>

      {/* ═══ 第二部分：先帝本纪（历朝旧史与先君谥册） ═══ */}
      <section
        id="zongmiao-annals-section"
        aria-labelledby="zongmiao-annals-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="zongmiao-annals-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              先帝本纪
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              庙号谥义 · 生平要事 · 历代全卷
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenFullAnnals}
            className="btn-base btn-secondary btn-sm"
          >
            <ScrollText className="w-3.5 h-3.5" />
            历代先帝本纪全卷
          </button>
        </div>

        <HallSection
          zone="display"
          title={`先帝本纪 · ${state.emperor.dynastyName}`}
          subtitle="先朝旧史，以备法戒，不计入今上考评"
          icon={<Landmark className="w-4 h-4 text-[var(--color-ochre)]" />}
          bodyClassName="space-y-4"
        >
          {pred ? (
            <>
              <div className="pb-3 border-b border-[var(--color-paper-deep)] flex flex-wrap items-baseline justify-between gap-2">
                <div className="font-serif text-lg font-bold text-[var(--color-ink)]">
                  {pred.posthumousTemple} · {pred.emperorName} · 谥「{pred.posthumousChar}」
                </div>
                <div className="text-xs text-[var(--color-ink-muted)]">
                  {pred.eraName} · 在位 <span className="font-mono tabular-nums">{pred.reignYears}</span> 年 · 结局：{pred.endingTriggerLabel} · {legacyOverallDescriptor(pred.totalScore)}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className={`${pred.notableDeeds.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
                  <div className="bg-[var(--color-paper)] p-4 border border-[rgba(31,28,24,0.12)] space-y-1.5">
                    <div className="text-[11px] text-[var(--color-ink-muted)] tracking-wider">本纪总叙</div>
                    <p className="text-sm text-[var(--color-ink)] leading-relaxed font-serif">
                      {pred.summary}
                    </p>
                  </div>
                  <div className="bg-[var(--color-paper)] px-4 py-3 border border-[rgba(154,122,68,0.28)] text-xs text-[var(--color-ink-soft)] font-serif leading-relaxed">
                    <span className="text-[var(--color-ink)] font-semibold">谥义：</span>
                    {pred.posthumousMeaning}
                  </div>
                </div>

                {pred.notableDeeds.length > 0 && (
                  <div className="lg:col-span-5 bg-[var(--color-paper)] p-4 border border-[rgba(31,28,24,0.12)] space-y-2">
                    <div className="font-serif text-sm font-bold text-[var(--color-ink)] pb-1.5 border-b border-[var(--color-paper-deep)]">
                      生平要事
                    </div>
                    <ul className="space-y-1.5 text-xs text-[var(--color-ink-soft)] leading-relaxed font-serif">
                      {pred.notableDeeds.map((d, i) => (
                        <li key={i}>· {d}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-[var(--color-paper)] p-6 border border-[rgba(31,28,24,0.1)] text-center space-y-2">
              <p className="font-serif text-sm text-[var(--color-ink)]">先帝本纪尚未议定</p>
              <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
                登基首朝，礼部奏请拟谥，钦定之后此处即载入先帝一生评断。
              </p>
            </div>
          )}
        </HallSection>
      </section>
    </div>
  );
};
