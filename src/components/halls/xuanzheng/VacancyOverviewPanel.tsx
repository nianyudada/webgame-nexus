import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import { VacancyOverview, VacancyRow, VacancyTier } from '../../../engine/vacancyOverview';

const SEVERITY_STYLE: Record<string, { row: string; badge: string; label: string }> = {
  critical: { row: 'border-l-4 border-l-[var(--color-cinnabar)]', badge: 'bg-[var(--color-cinnabar)]/10 text-[var(--color-cinnabar)]', label: '久缺' },
  warning: { row: 'border-l-4 border-l-amber-600', badge: 'bg-amber-600/10 text-amber-700', label: '渐久' },
  normal: { row: 'border-l-4 border-l-transparent', badge: 'bg-[var(--color-paper-muted)] text-[var(--color-ink-soft)]', label: '新缺' },
};

const DIAGNOSIS_COLOR: Record<string, string> = {
  '折在御案': 'text-emerald-700',
  '荐举留中': 'text-emerald-700',
  '待钦点': 'text-emerald-700',
  '候选乏人': 'text-[var(--color-cinnabar)]',
  '禁军祖制': 'text-[var(--color-ink-muted)]',
  '县级荐举': 'text-[var(--color-ink-soft)]',
  '铨选待季': 'text-amber-700',
  '在任': 'text-[var(--color-ink-muted)]',
};

interface VacancyOverviewPanelProps {
  overview: VacancyOverview;
  showFilled: boolean;
  onToggleShowFilled: () => void;
  onInspectOffice: (officeId: string) => void;
  onInspectCounty?: (countyId: string) => void;
}

export const VacancyOverviewPanel: React.FC<VacancyOverviewPanelProps> = ({
  overview,
  showFilled,
  onToggleShowFilled,
  onInspectOffice,
  onInspectCounty,
}) => {
  const [tierFilter, setTierFilter] = useState<'all' | VacancyTier>('all');

  const tierGroups: { key: VacancyTier | 'all'; label: string }[] = [
    { key: 'all', label: '全部' },
    { key: 'central', label: `京朝(${overview.byTier.central})` },
    { key: 'dao', label: `道级(${overview.byTier.dao})` },
    { key: 'prefecture', label: `府州(${overview.byTier.prefecture})` },
    { key: 'county', label: `县级(${overview.byTier.county})` },
  ];

  const visible = overview.rows.filter((r) => tierFilter === 'all' || r.tier === tierFilter);

  const renderRow = (r: VacancyRow) => {
    const sv = SEVERITY_STYLE[r.severity];
    return (
      <div
        key={r.officeId}
        className={`p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] ${sv.row} ${
          r.filled ? 'opacity-70' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-serif font-bold text-sm text-[var(--color-ink)]">{r.name}</span>
              <span className="text-[10px] px-1.5 py-0.5 bg-[var(--color-paper-muted)] text-[var(--color-ink-muted)]">{r.tierLabel}</span>
              {r.filled ? (
                <span className="text-[11px] text-emerald-700">在任 · {r.holderName}</span>
              ) : (
                <span className={`text-[10px] px-1.5 py-0.5 ${sv.badge} font-medium`}>
                  缺 {r.vacantSeasons} 季{r.vacantSeasons >= 6 ? ' · 久缺' : ''}
                </span>
              )}
            </div>
            {!r.filled && (
              <div className="mt-1 text-xs text-[var(--color-ink-soft)] leading-relaxed">
                <span className={`font-medium ${DIAGNOSIS_COLOR[r.diagnosis] ?? ''}`}>【{r.diagnosis}】</span>
                {r.diagnosisDetail}
                <span className="ml-1 text-[var(--color-ink-muted)]">合例候选 {r.candidateCount} 人</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => (r.countyId ? onInspectCounty?.(r.countyId) : onInspectOffice(r.officeId))}
            className="shrink-0 text-xs text-[var(--color-cinnabar)] hover:underline font-medium whitespace-nowrap"
          >
            {r.filled ? '卷宗' : '遴选补位'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="p-4 bg-[var(--color-paper-muted)] border border-[rgba(31,28,24,0.12)] space-y-2">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="font-serif text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[var(--color-cinnabar)]" />
            铨政 · 全国缺阙台
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--color-cinnabar)] font-medium">久缺(≥6季) {overview.criticalCount}</span>
            <span className="text-amber-700">渐久(3-5季) {overview.warningCount}</span>
            <span className="text-[var(--color-ink-muted)]">空缺合计 {overview.total}</span>
          </div>
        </div>
        <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
          一表看全国京朝、道、府州、县四级职司空缺与在任。每阙标注「为何尚无举荐折」：折在御案者候圣裁，候选乏人者待科场起复，铨选待季者可自行简授。点「遴选补位」入卷宗钦点，绝不越过圣裁自动授官。
        </p>
        {overview.criticalCount > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-[var(--color-cinnabar)]">
            <AlertTriangle className="w-3.5 h-3.5" />
            有 {overview.criticalCount} 个官位悬缺逾六季，政务积滞、朝议将起，宜速补或下旨催荐。
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex flex-wrap items-center gap-1 bg-[var(--color-paper-muted)] p-1">
          {tierGroups.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setTierFilter(g.key)}
              className={`px-2.5 py-1 text-xs transition-colors ${
                tierFilter === g.key
                  ? 'bg-[var(--color-paper-bright)] text-[var(--color-cinnabar)] font-medium'
                  : 'text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onToggleShowFilled}
          className="flex items-center gap-1 text-xs text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
        >
          {showFilled ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          {showFilled ? '收起在任 · 仅看空缺' : '显示全部官职（含在任）'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {visible.length === 0 ? (
          <div className="col-span-full p-8 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-center text-sm text-[var(--color-ink-muted)]">
            本类职司无{showFilled ? '记录' : '空缺'}。
          </div>
        ) : visible.map(renderRow)}
      </div>
    </div>
  );
};
