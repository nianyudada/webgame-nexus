import React from 'react';
import { Landmark, ScrollText, Sparkles } from 'lucide-react';
import { canPerformSacrifice, SACRIFICE_TIERS } from '../../engine/templeSystem';
import { GameState } from '../../types/game';
import { formatGrain, formatSilver } from '../../engine/economyScale';

interface ZongmiaoHallProps {
  state: GameState;
  onSacrifice: (tier?: '小祭' | '中祭' | '大祭') => void;
  onOpenFullAnnals: () => void;
}

/** 崇元庙（2026-11-21 新增）：先帝本纪 + 列祖本纪入口 + 三年一祭 */
export const ZongmiaoHall: React.FC<ZongmiaoHallProps> = ({ state, onSacrifice, onOpenFullAnnals }) => {
  const pred = state.predecessorAnnals;
  const sac = state.templeSacrifice;
  const canSacrifice = canPerformSacrifice(state);

  return (
    <div className="space-y-6">
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">崇元庙</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            列祖本纪 · 先帝谥号 · 岁时祭祀（三年一祭，安宗社、固皇权）
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenFullAnnals}
          className="btn-base btn-secondary btn-md"
        >
          <ScrollText className="w-3.5 h-3.5" />
          历代先帝本纪全卷
        </button>
      </div>

      {/* 三年祭祀 */}
      <div className="p-5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)]">
        <div className="flex items-center gap-2 font-serif text-base font-bold text-[var(--color-ink)]">
          <Sparkles className="w-4 h-4 text-[var(--color-cinnabar)]" />
          三年大祭 · 亲祀历代先君
        </div>
        <p className="text-xs text-[var(--color-ink-soft)] mt-2 leading-relaxed">
          依祖制三年一祭。帝亲祀崇元庙、谒历代先君，可安宗社：五派敬畏稍增，全国民心小涨，先帝遗范庇佑四季。
          分小祭、中祭、大祭三等，规格越高耗费与庇佑越厚（中祭需银 {formatSilver(SACRIFICE_TIERS['中祭'].silver)}、粮 {formatGrain(SACRIFICE_TIERS['中祭'].grain)}）。
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
          <span>在位第 {state.year} 年</span>
          <span>已祭 {sac?.totalSacrifices ?? 0} 次</span>
          <span>上次祭祀：{sac?.lastSacrificeYear ? `第 ${sac.lastSacrificeYear} 年` : '未曾祭祀'}</span>
          <span>国库 {formatSilver(state.treasury)} · 仓廪 {formatGrain(state.grain)}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {!canSacrifice ? (
            <span className="text-xs text-[var(--color-ochre)]">
              {(sac?.totalSacrifices ?? 0) === 0 ? '登基未满四载，祭期未至' : '三年之期未满'}
            </span>
          ) : (['小祭', '中祭', '大祭'] as const).map((tier) => {
            const spec = SACRIFICE_TIERS[tier];
            const ok = state.treasury >= spec.silver && state.grain >= spec.grain;
            return (
              <button
                key={tier}
                type="button"
                disabled={!ok}
                onClick={() => onSacrifice(tier)}
                title="五派敬畏、民心稍安，遗范庇佑四季"
                className={`btn-base btn-md ${tier === '大祭' ? 'btn-primary' : 'btn-accent'}`}
              >
                {tier}（银-{formatSilver(spec.silver)} 粮-{formatGrain(spec.grain)}）
              </button>
            );
          })}
        </div>
      </div>

      {/* 先帝本纪（单条覆盖，先朝旧史，不计入本朝评价） */}
      <div className="p-5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] space-y-3">
        <div className="flex items-center gap-2 font-serif text-base font-bold text-[var(--color-ink)]">
          <Landmark className="w-4 h-4 text-[var(--color-ochre)]" />
          先帝本纪 · {state.emperor.dynastyName}
        </div>
        {pred ? (
          <>
            <div className="font-serif text-lg font-bold text-[var(--color-ink)]">
              {pred.posthumousTemple} · {pred.emperorName} · 谥「{pred.posthumousChar}」
            </div>
            <div className="text-xs text-[var(--color-ink-muted)]">
              {pred.eraName} · 在位 {pred.reignYears} 年 · 结局：{pred.endingTriggerLabel} · 评断 {pred.totalScore} 分
            </div>
            <p className="text-sm text-[var(--color-ink)] leading-relaxed bg-[var(--color-paper)] p-3.5 border border-[rgba(31,28,24,0.1)]">
              {pred.summary}
            </p>
            {pred.notableDeeds.length > 0 && (
              <div className="space-y-1 text-xs text-[var(--color-ink-soft)]">
                <div className="font-serif font-semibold text-[var(--color-ink)]">生平要事</div>
                {pred.notableDeeds.map((d, i) => <div key={i}>· {d}</div>)}
              </div>
            )}
            <p className="text-xs text-[var(--color-ink-muted)] font-serif leading-relaxed">
              谥义：{pred.posthumousMeaning}
            </p>
          </>
        ) : (
          <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
            先帝本纪尚未议定。登基首朝，礼部奏请拟谥，钦定之后此处即载入先帝一生评断。
          </p>
        )}
      </div>

      {/* 列祖法度：只保留祭祀与庇佑状态，生平与谥义见上《先帝本纪》 */}
      <div className="p-5 bg-[var(--color-paper-muted)] border border-[rgba(31,28,24,0.12)] space-y-3">
        <div className="flex items-center gap-2 font-serif text-base font-bold text-[var(--color-ink)]">
          <Landmark className="w-4 h-4 text-[var(--color-cinnabar)]" />
          列祖法度 · 先帝遗范
        </div>
        <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
          祖有功、宗有德。岁时致祭，正欲使先帝之善者可法、其失者可戒常存于心。
          {(sac?.totalSacrifices ?? 0) === 0
            ? '今尚未亲祀，遗范犹待御览。'
            : `已亲祀 ${sac!.totalSacrifices} 次，香火相承。`}
          {(sac?.blessingUntilTurn ?? 0) >= state.turn && (sac?.blessingMerit ?? 0) > 0
            ? ` 先帝遗范庇佑尚在：每季民情稍安、叛压稍纾，余 ${(sac!.blessingUntilTurn ?? 0) - state.turn + 1} 季。`
            : ''}
        </p>
        <p className="text-xs text-[var(--color-ink-muted)]">
          先帝生平要事与谥义，详见上《先帝本纪》。
        </p>
      </div>
    </div>
  );
};
