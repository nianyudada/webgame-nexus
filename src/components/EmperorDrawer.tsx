import React, { useMemo, useState } from 'react';
import { ScrollText, X } from 'lucide-react';
import { getEmperorPortrait } from '../core/data/portraits';
import { getHealthLabel } from '../core/data/staticData';
import { getCurrentLegacyScores } from '../core/engine/endgame';
import {
  buildEmperorTimeline, buildReignMilestones, buildReignPhases,
  LEGACY_SCORE_META, TIMELINE_GROUPS,
} from '../core/engine/emperorChronicle';
import { Portrait } from './Portrait';
import { formatEraYear } from '../core/utils/chrono';
import { GameState } from '../core/types/game';
import { MemoTarget } from '../core/engine/memoNotes';
import { MemoBadge } from './MemoBadge';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface EmperorDrawerProps {
  state: GameState;
  onClose: () => void;
  /** 2026-12-05 御览备忘角标：纯玩家批注入口 */
  onOpenMemo?: (target: MemoTarget) => void;
}

/** 皇帝御览本纪：只收公开史实，密奏不入 */
export const EmperorDrawer: React.FC<EmperorDrawerProps> = ({ state, onClose, onOpenMemo }) => {
  useEscapeClose(onClose);
  const { emperor, legacy } = state;
  const [timelineGroup, setTimelineGroup] = useState('全部');
  const [expandedYears, setExpandedYears] = useState<Set<number> | null>(null);

  const timeline = useMemo(() => buildEmperorTimeline(state), [state]);

  const filteredTimeline = useMemo(
    () => timeline.filter((item) => timelineGroup === '全部' || item.group === timelineGroup),
    [timeline, timelineGroup]
  );

  const yearGroups = useMemo(() => {
    const map = new Map<number, typeof timeline>();
    filteredTimeline.forEach((item) => {
      const list = map.get(item.year) ?? [];
      list.push(item);
      map.set(item.year, list);
    });
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [filteredTimeline, timeline]);

  const isYearExpanded = (index: number, year: number): boolean =>
    expandedYears ? expandedYears.has(year) : index < 2;

  const toggleYear = (index: number, year: number) => {
    const base = expandedYears ?? new Set(yearGroups.slice(0, 2).map(([y]) => y));
    const next = new Set(base);
    if (next.has(year)) next.delete(year);
    else next.add(year);
    setExpandedYears(next);
  };

  const milestones = useMemo(() => buildReignMilestones(state), [state]);
  const reignPhases = useMemo(() => buildReignPhases(state, milestones), [state, milestones]);

  const scores = useMemo(() => getCurrentLegacyScores(state), [state]);

  // 2026-12-03：统一圣体口径，与清宁殿、太医脉案同阈值
  const healthLabel = getHealthLabel(emperor.health);

  const merits: { label: string; value: string }[] = [
    { label: '克敌取胜', value: `${legacy.battlesWon ?? 0} 役` },
    { label: '丧师失利', value: `${legacy.battlesLost ?? 0} 役` },
    { label: '拓地置州', value: `${legacy.territoriesExpanded ?? 0} 处` },
    { label: '改土归流', value: `${legacy.gaituguiliuSuccesses ?? 0} 处` },
    { label: '平定叛乱', value: `${legacy.rebellionsQuelled ?? 0} 起` },
    { label: '灾异赈济', value: `${legacy.disastersRelieved ?? 0} / ${legacy.disastersTotal ?? 0} 次` },
  ];

  const traces: { label: string; value: number; bad?: boolean }[] = [
    { label: '中旨失当（受挫/战败）', value: emperor.bypassedShizhongCount ?? 0, bad: true },
    { label: '干预考课', value: emperor.appraisalInterveneStreak ?? 0, bad: true },
    { label: '违制以非勋贵任边将', value: emperor.frontierRuleViolations ?? 0, bad: true },
    { label: '无故诛戮宗室朝臣', value: emperor.unjustExecutions ?? 0, bad: true },
    { label: '滥征杂税', value: emperor.excessiveTaxCount ?? 0, bad: true },
    { label: '弃守边镇', value: emperor.abandonedFrontierCount ?? 0, bad: true },
    { label: '查办贪墨', value: legacy.corruptionCasesHandled ?? 0 },
    { label: '清丈田亩', value: legacy.landSurveySuccesses ?? 0 },
    { label: '蠲免赋税', value: legacy.remissionCount ?? 0 },
  ].filter((t) => t.value > 0);

  return (
    <div className="modal-backdrop z-[75]" onClick={onClose}>
      <div
        className="modal-shell max-w-4xl"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header items-start shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
              <ScrollText className="w-5 h-5 text-[var(--color-cinnabar)]" />
              御览本纪 · 皇帝卷宗
              {onOpenMemo && (
                <MemoBadge
                  state={state}
                  category="emperor"
                  id="emperor"
                  label={state.emperor.emperorName}
                  onOpenMemo={onOpenMemo}
                />
              )}
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              所录皆公开史实；密折与内廷私事不书于此，另藏紫宸殿。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭皇帝卷宗"
            className="btn-base btn-ghost p-2 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="dossier-split">
          {/* 左区：独立御容大立绘区 */}
          <aside className="dossier-portrait-pane">
            <div className="dossier-portrait-frame">
              <Portrait
                src={getEmperorPortrait(emperor.age)}
                alt="陛下御容"
                size="hero"
              />
            </div>
            <div className="w-full text-center space-y-1">
              <div className="font-serif text-base font-bold text-[var(--color-ink)]">
                {emperor.surname}{emperor.emperorName}
              </div>
              <div className="text-xs text-[var(--color-ink-soft)]">
                {emperor.dynastyName}皇帝 · 陛下御容
              </div>
              <div className="text-[11px] text-[var(--color-ink-muted)] pt-0.5 border-t border-[rgba(31,28,24,0.1)]">
                {formatEraYear(emperor.eraName, state.year)}{state.season} · 圣寿 {emperor.age} 岁 · {healthLabel}
              </div>
            </div>
          </aside>

          {/* 右区：帝纪小传、里程碑与编年 */}
          <div className="dossier-content-pane">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* 一、帝纪小传 */}
              <section className="bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] p-4 space-y-2 text-xs text-[var(--color-ink-soft)]">
                <h3 className="font-serif font-semibold text-sm text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.1)] pb-2">
                  帝纪小传
                </h3>
                <div>帝号：<strong className="text-[var(--color-ink)]">{emperor.surname}{emperor.emperorName}</strong> · {emperor.dynastyName}皇帝</div>
                <div>纪元：<strong className="text-[var(--color-ink)]">{formatEraYear(emperor.eraName, state.year)}</strong>{state.season}</div>
                <div>圣寿：<strong className="text-[var(--color-ink)]">{emperor.age} 岁</strong> · 龙体 {healthLabel}</div>
                <div>在位：<strong className="text-[var(--color-ink)]">第 {state.turn} 季</strong></div>
                {emperor.predecessorPosthumous && (
                  <div>先帝谥号：<strong className="text-[var(--color-ink)]">{emperor.predecessorTemple} {emperor.predecessorPosthumous}</strong></div>
                )}
                <div className="pt-1 text-[var(--color-ink-muted)] leading-relaxed">
                  {emperor.pulseNote || '太医院未上脉案。'}
                </div>
              </section>

          {/* 二、统治里程碑 */}
          <section className="space-y-3">
            <h3 className="font-serif font-semibold text-sm text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.1)] pb-2">
              一朝脉络 · 统治阶段与里程碑
            </h3>
            {/* 统治阶段带：按登极年数切段，段内里程碑现算，零存档改动 */}
            {reignPhases.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px]" title="按登极年数划分：初政五年、践祚至十五年、守成至三十年、其后为晚政">
                {reignPhases.map((p) => (
                  <div key={p.key} className="px-2 py-1 border border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)]">
                    <span className="font-serif font-semibold text-[var(--color-cinnabar)]">{p.label}</span>
                    <span className="ml-1 text-[var(--color-ink-muted)]">
                      {formatEraYear(emperor.eraName, p.startYear)}—{formatEraYear(emperor.eraName, p.endYear)}
                    </span>
                    <div className="text-[10px] text-[var(--color-ink-soft)] mt-0.5">{p.summary}</div>
                    {p.milestoneTitles.length > 0 && (
                      <div className="text-[10px] text-[var(--color-jade)] mt-0.5">
                        {p.milestoneTitles.join('、')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {milestones.length <= 1 ? (
              <div className="text-xs text-[var(--color-ink-muted)] italic">在位未久，史笔尚简。</div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="flex min-w-max">
                  {milestones.map((m, i) => (
                    <div key={`${m.turn}-${m.title}-${i}`} className="relative w-[152px] shrink-0 pt-5">
                      {i < milestones.length - 1 && (
                        <div className="absolute top-[7px] left-0 right-0 h-px bg-[var(--color-cinnabar)]/35" />
                      )}
                      <div className="absolute top-[3px] left-0 w-2 h-2 rounded-full bg-[var(--color-cinnabar)]" />
                      <div className="pr-3">
                        <div className="text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                          {formatEraYear(emperor.eraName, m.year)}{m.season}
                        </div>
                        <div className="text-xs font-semibold text-[var(--color-ink)] mt-0.5 font-serif">{m.title}</div>
                        <div className="text-[11px] text-[var(--color-ink-soft)] leading-snug mt-0.5">{m.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 三、大事纪：类别筛选 + 按年折叠 */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-2 border-b border-[rgba(31,28,24,0.1)] pb-2 flex-wrap">
              <h3 className="font-serif font-semibold text-sm text-[var(--color-ink)]">
                大事纪（{filteredTimeline.length}）
              </h3>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  onClick={() => setExpandedYears(new Set(yearGroups.map(([y]) => y)))}
                >
                  尽展诸年
                </button>
                <span className="text-[var(--color-ink-muted)]/50">·</span>
                <button
                  type="button"
                  className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  onClick={() => setExpandedYears(new Set())}
                >
                  悉收
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TIMELINE_GROUPS.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => { setTimelineGroup(group); setExpandedYears(null); }}
                  className={`px-2 py-1 text-[11px] border ${
                    timelineGroup === group
                      ? 'bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] border-[var(--color-cinnabar)]'
                      : 'border-[rgba(31,28,24,0.18)] text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>
            {filteredTimeline.length === 0 && (
              <div className="text-xs text-[var(--color-ink-muted)] italic">此类史笔尚简，暂无可纪大事。</div>
            )}
            {yearGroups.map(([year, items], index) => {
              const expanded = isYearExpanded(index, year);
              return (
                <div key={year} className="border border-[rgba(31,28,24,0.1)] bg-[var(--color-paper)]/50">
                  <button
                    type="button"
                    onClick={() => toggleYear(index, year)}
                    className="w-full px-3 py-2 text-left flex items-center justify-between text-xs text-[var(--color-ink)] hover:bg-[var(--color-paper)]"
                  >
                    <span className="font-serif font-semibold">{formatEraYear(emperor.eraName, year)}年</span>
                    <span className="text-[11px] text-[var(--color-ink-muted)]">
                      {items.length} 条 · {expanded ? '▾' : '▸'}
                    </span>
                  </button>
                  {expanded && (
                    <div className="px-3 pb-3 pt-1 space-y-2 border-t border-[rgba(31,28,24,0.08)]">
                      {items.map((item, i) => (
                        <div key={`${item.turn}-${i}`} className="border-l-2 border-[var(--color-cinnabar)]/40 pl-3.5 py-0.5">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                              {item.season} · 第{item.turn}季
                            </span>
                            <span className={`text-xs font-semibold ${item.tone}`}>〔{item.label}〕</span>
                          </div>
                          <div className="text-xs text-[var(--color-ink)] leading-relaxed font-serif mt-0.5">{item.text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* 四、军政功业 */}
          <section className="space-y-3">
            <h3 className="font-serif font-semibold text-sm text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.1)] pb-2">
              军政功业
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {merits.map((m) => (
                <div key={m.label} className="p-3 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)]">
                  <div className="text-[11px] text-[var(--color-ink-muted)]">{m.label}</div>
                  <div className="font-serif text-sm font-bold text-[var(--color-ink)] mt-0.5">{m.value}</div>
                </div>
              ))}
            </div>
          </section>

          {/* 五、史评：中途七维 + 功过痕迹 */}
          <section className="space-y-3 pb-4">
            <h3 className="font-serif font-semibold text-sm text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.1)] pb-2">
              史评
            </h3>
            <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-3 text-xs text-[var(--color-ink-soft)]">
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[var(--color-ink)] font-serif">七维政绩（随时而评）</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
                  {LEGACY_SCORE_META.map((meta) => {
                    const value = scores[meta.key] ?? 0;
                    const ratio = Math.max(0, Math.min(1, value / meta.max));
                    const barColor = ratio >= 0.8
                      ? 'var(--color-jade)'
                      : ratio >= 0.5
                      ? 'var(--color-ochre)'
                      : 'var(--color-cinnabar)';
                    return (
                      <div key={meta.key}>
                        <div className="flex items-baseline justify-between">
                          <span>{meta.label}</span>
                          <span className="font-mono tabular-nums text-[var(--color-ink)]">{value} / {meta.max}</span>
                        </div>
                        <div className="h-1.5 bg-[rgba(31,28,24,0.1)] mt-1">
                          <div className="h-full transition-all" style={{ width: `${ratio * 100}%`, backgroundColor: barColor }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="text-[11px] text-[var(--color-ink-muted)]">
                  口径与终局国史一致（前六项满分 15，灾异满分 10）；不含亡国、宫变等结局专属修正。
                </div>
              </div>
              <div className="pt-2 border-t border-[rgba(31,28,24,0.08)] space-y-2">
                <div>
                  <span className="text-[var(--color-jade)] font-semibold">功：</span>
                  {legacy.notableAchievements.length > 0
                    ? legacy.notableAchievements.join('；')
                    : '尚无显功见于史册。'}
                </div>
                <div>
                  <span className="text-[var(--color-cinnabar)] font-semibold">过：</span>
                  {legacy.notableFaults.length > 0
                    ? legacy.notableFaults.join('；')
                    : '史笔未见显过。'}
                </div>
              </div>
              {traces.length > 0 && (
                <div className="pt-2 border-t border-[rgba(31,28,24,0.08)] flex flex-wrap gap-2">
                  {traces.map((t) => (
                    <span
                      key={t.label}
                      className={`text-[11px] px-2 py-0.5 border ${
                        t.bad
                          ? 'border-[var(--color-cinnabar)]/40 text-[var(--color-cinnabar)]'
                          : 'border-[var(--color-jade)]/40 text-[var(--color-jade)]'
                      }`}
                    >
                      {t.label} {t.value}
                    </span>
                  ))}
                </div>
              )}
              <div className="text-[11px] text-[var(--color-ink-muted)] pt-1">
                本纪随政事自动记录；终局国史另有定评。
              </div>
            </div>
          </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
