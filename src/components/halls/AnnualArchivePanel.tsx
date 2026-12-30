/**
 * 岁计 · 历代总录：换季后大朝会页签的常驻内容。
 * 按年查阅财赋总账、官员出入、派系势力消长、皇嗣宗室变动与编年大事。
 * 数据来自结算时归档的 annualArchive，不是实时推算，也不只保留上一年。
 */
import React from 'react';
import { BookOpen, ScrollText } from 'lucide-react';
import { GameState } from '../../core/types/game';
import { formatSilver } from '../../core/engine/economyScale';
import { eunuchLoyaltyLabel, eunuchPressureHint, eunuchPressureLabel } from '../../core/engine/favorSystem';
import { stanceTrendText } from '../../core/engine/factionStanceTrend';
import { formatYear } from '../../core/utils/chrono';

interface AnnualArchivePanelProps {
  state: GameState;
}

const sign = (n: number): string => `${n > 0 ? '+' : ''}${n.toLocaleString()}`;

/** 派系消长只作定性陈述，不出示精确数值（与皇城司密折口径一致） */
const powerDesc = (p: number): string => p >= 180 ? '势焰熏天' : p >= 120 ? '枝叶繁茂' : p >= 70 ? '根基尚稳' : '气象萎缩';
const favorDesc = (f: number): string => f >= 80 ? '感戴圣恩' : f >= 60 ? '恭顺' : f >= 40 ? '观望' : '怨望渐生';
const trendDesc = (d: number): string => d > 0 ? '较前稍盛' : d < 0 ? '较前稍衰' : '与前相若';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] p-4">
      <div className="font-serif text-sm font-bold text-[var(--color-ink)] mb-3">{title}</div>
      {children}
    </div>
  );
}

function LineList({ items, emptyText }: { items: string[]; emptyText: string }) {
  if (!items.length) return <div className="text-[11px] text-[var(--color-ink-muted)]">{emptyText}</div>;
  return (
    <ul className="space-y-1 max-h-28 overflow-y-auto pr-1">
      {items.map((item, i) => (
        <li key={`${i}_${item}`} className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed border-l-2 border-[var(--color-paper-deep)] pl-2">
          {item}
        </li>
      ))}
    </ul>
  );
}

export function AnnualArchivePanel({ state }: AnnualArchivePanelProps) {
  const archive = state.annualArchive ?? [];
  const [selectedYear, setSelectedYear] = React.useState<number | null>(null);
  const [eventCategory, setEventCategory] = React.useState('全部');
  const years = React.useMemo(() => archive.map((r) => r.year).sort((a, b) => b - a), [archive]);
  const year = selectedYear && years.includes(selectedYear) ? selectedYear : years[0];
  const record = archive.find((r) => r.year === year);
  // 旧存档兼容：灾情统计字段为本次新增，缺失时按空账显示
  const disasters = record?.disasters ?? {
    total: 0, small: 0, medium: 0, large: 0,
    reported: 0, concealed: 0, verified: 0, relieved: 0, details: [] as string[],
  };

  if (!record) {
    return (
      <div className="border-2 border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] paper-texture p-8 text-center">
        <BookOpen className="w-7 h-7 text-[var(--color-ink-muted)] mx-auto mb-3" />
        <div className="font-serif text-base font-bold text-[var(--color-ink)]">岁计总录尚未成编</div>
        <div className="text-xs text-[var(--color-ink-muted)] mt-2 leading-relaxed">
          每年冬季结算后，宗正寺与三省会同归档一岁财赋、人事与宗室。待跨年之后再来查阅。
        </div>
      </div>
    );
  }

  const incomeTotal = record.ledger.income.reduce((s, x) => s + x.amount, 0);
  const expenseTotal = record.ledger.expense.reduce((s, x) => s + x.amount, 0);
  const balance = incomeTotal - expenseTotal;
  const taxDelta = record.ledger.taxBaseEnd - record.ledger.taxBaseStart;
  const notable = record.events.filter((e) => e.category === '人事' || e.category === '军务' || e.category === '宗室' || e.notable);

  return (
    <div className="space-y-4">
      <div className="border-2 border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] paper-texture">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b-2 border-[var(--color-cinnabar)]">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[var(--color-cinnabar)]" />
            <div>
              <div className="font-serif text-lg font-bold text-[var(--color-ink)]">岁计 · 历代总录</div>
              <div className="text-[11px] text-[var(--color-ink-muted)]">换季之后的朝会殿，即为逐年可查的国史卷宗</div>
            </div>
          </div>
          <select
            value={year}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-2 py-1.5 text-xs bg-[var(--color-paper)] border border-[rgba(31,28,24,0.25)] text-[var(--color-ink)]"
          >
            {years.map((y) => (
              <option key={y} value={y}>{formatYear(y)}</option>
            ))}
          </select>
        </div>
        <div className="p-5 space-y-4">
          <div className="text-xs text-[var(--color-ink-muted)]">
            当前阅览：{formatYear(record.year)}整岁卷宗 · 共收录 {years.length} 年
          </div>

          <Section title="财赋总账">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-center mb-3">
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">岁入</div>
                <div className="text-sm text-[var(--color-ink)] mt-0.5">{formatSilver(incomeTotal)}</div>
              </div>
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">岁出</div>
                <div className="text-sm text-[var(--color-ink)] mt-0.5">{formatSilver(expenseTotal)}</div>
              </div>
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">收支</div>
                <div className={`text-sm mt-0.5 ${balance >= 0 ? 'text-[var(--color-jade)]' : 'text-[var(--color-cinnabar)]'}`}>
                  {sign(balance)} 两
                </div>
              </div>
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">田亩税基</div>
                <div className={`text-sm mt-0.5 ${taxDelta >= 0 ? 'text-[var(--color-jade)]' : 'text-[var(--color-cinnabar)]'}`}>
                  {sign(taxDelta)}
                </div>
              </div>
            </div>
            <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
              入项：{record.ledger.income.map((x) => `${x.label} ${formatSilver(x.amount)}`).join('、') || '无'}。
              出项：{record.ledger.expense.map((x) => `${x.label} ${formatSilver(x.amount)}`).join('、') || '无'}。
            </div>
          </Section>

          <Section title="官员出入与缺额">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">薨逝 · 病故</div>
                <LineList items={record.personnel.deaths} emptyText="是岁无官员薨逝。" />
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">战死 · 殉国</div>
                <LineList items={record.personnel.battleDeaths ?? []} emptyText="是岁无官员战死。" />
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">致仕 · 乞休</div>
                <LineList items={record.personnel.retirements} emptyText="是岁无官员致仕。" />
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">伏诛 · 赐死</div>
                <LineList items={record.personnel.executions} emptyText="是岁无极刑。" />
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">新授 · 补授</div>
                <LineList items={record.personnel.appointments} emptyText="是岁无新授记录。" />
              </div>
            </div>
            <div className="text-[11px] text-[var(--color-ink-soft)] mt-3 border-t border-[var(--color-paper-deep)] pt-2">
              岁末在任官职空缺：{record.personnel.vacancies} 处。
            </div>
          </Section>

          <Section title="考课诫勉清单">
            {(() => {
              const records = (state.appraisalAdmonitionLedger ?? []).filter((r) => r.year === year);
              const items = records.flatMap((r) => r.notes ?? r.entries.map((e) => `${e.officeLabel}${e.name}：中下，申饬留任。`));
              return (
                <>
                  <div className="text-[11px] text-[var(--color-ink-muted)] mb-2">
                    中下等只记档、不出折；本届共 {items.length} 员申饬留任，不占批折队列。
                  </div>
                  <LineList items={items} emptyText="是岁考课无中下等诫勉记录。" />
                </>
              );
            })()}
          </Section>

          <Section title="派系势力消长">
            <div className="space-y-1.5">
              {record.factionTrends.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-2 text-xs border-b border-[rgba(31,28,24,0.08)] pb-1.5">
                  <span className="text-[var(--color-ink)]">{f.name}</span>
                  <span className="text-[var(--color-ink-soft)] text-right">
                    <span className="block">
                      势力{powerDesc(f.power)}、{trendDesc(f.powerDelta)} · 圣眷{favorDesc(f.favor)}、{trendDesc(f.favorDelta)}
                    </span>
                    {stanceTrendText(f.stanceTrend) && (
                      <span className="block text-[10px] text-[var(--color-ink-muted)] mt-0.5">
                        朝议：{stanceTrendText(f.stanceTrend)}
                      </span>
                    )}
                    {(state.factions[f.id]?.eventModifier ?? 0) !== 0 && (
                      <span className="block text-[10px] text-[var(--color-ink-muted)] mt-0.5">
                        近事余波（当前）：{(() => { const m = state.factions[f.id].eventModifier; return m >= 25 ? '余波鼎沸' : m >= 10 ? '余波未平' : m <= -25 ? '一蹶不振' : m <= -10 ? '元气微损' : '微有起伏'; })()}
                        （抄家、大狱、赐死等一次性事件所致，非岁俸常态）
                      </span>
                    )}
                    {f.id === 'eunuch' && (
                      <span className="block text-[10px] text-[var(--color-ink-muted)] mt-0.5">
                        内廷：{eunuchLoyaltyLabel(state)} · 裁抑{eunuchPressureLabel(state)}（{eunuchPressureHint(state)}）
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </Section>

          <Section title="灾异与赈济">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-center mb-3">
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">灾异总数</div>
                <div className="text-sm text-[var(--color-ink)] mt-0.5">{disasters.total} 起</div>
              </div>
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">大灾</div>
                <div className="text-sm text-[var(--color-cinnabar)] mt-0.5">{disasters.large} 起</div>
              </div>
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">隐匿不报</div>
                <div className="text-sm text-[var(--color-cinnabar)] mt-0.5">{disasters.concealed} 起</div>
              </div>
              <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                <div className="text-[10px] text-[var(--color-ink-muted)]">已赈济</div>
                <div className="text-sm text-[var(--color-jade)] mt-0.5">{disasters.relieved} 起</div>
              </div>
            </div>
            <LineList items={disasters.details} emptyText="是岁各道无灾异奏报。" />
            <div className="text-[11px] text-[var(--color-ink-soft)] mt-3 border-t border-[var(--color-paper-deep)] pt-2">
              小灾 {disasters.small} · 中灾 {disasters.medium} · 大灾 {disasters.large}；据实奏报 {disasters.reported}，遣使勘实 {disasters.verified}，已发银米赈济 {disasters.relieved}。
            </div>
          </Section>

          <Section title="皇嗣 · 宗室变动">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">诞育</div>
                <LineList items={record.royals.births} emptyText="是岁天家无添丁。" />
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">薨逝</div>
                <LineList items={record.royals.deaths} emptyText="是岁宗室无薨逝。" />
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">婚配</div>
                <LineList items={record.royals.marriages} emptyText="是岁无宗室婚配。" />
              </div>
            </div>
            <div className="text-[11px] text-[var(--color-ink-soft)] mt-3 border-t border-[var(--color-paper-deep)] pt-2">
              岁末在世宗室（外戚另册不计）：{record.royals.total} 人。
            </div>
          </Section>

          <Section title="编年大事纪">
            <div className="flex flex-wrap gap-1 text-[10px] mb-2">
              {['全部', '政事', '人事', '军务', '灾异', '宗室', '外交', '谥议'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEventCategory(cat)}
                  className={`px-1.5 py-0.5 border ${eventCategory === cat
                    ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
                    : 'border-[rgba(31,28,24,0.12)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'}`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="max-h-72 overflow-y-auto pr-1 space-y-1">
              {(() => {
                const shown = eventCategory === '全部'
                  ? notable
                  : record.events.filter((e) => e.category === eventCategory);
                return shown.length === 0 ? (
                  <div className="text-[11px] text-[var(--color-ink-muted)]">是岁此类无事可纪。</div>
                ) : shown.map((e, i) => (
                  <div key={`${e.season}_${i}_${e.summary}`} className="flex gap-2 text-[11px] leading-relaxed">
                    <span className="text-[var(--color-ink-muted)] shrink-0">{e.season}·{e.category}</span>
                    <span className="text-[var(--color-ink-soft)]">{e.summary}</span>
                  </div>
                ));
              })()}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-[var(--color-ink-muted)] mt-2 border-t border-[var(--color-paper-deep)] pt-2">
              <ScrollText className="w-3 h-3" /> 共 {record.events.length} 条编年记录，可按类别查阅全量。
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
