import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import { VacancyOverview, VacancyRow, VacancyTier } from '../../../core/engine/vacancyOverview';
import { HallSection, MetricCard } from '../../HallSection';
import { playSound } from '../../../core/utils/sound';

const SEVERITY_STYLE: Record<string, { border: string; tone: string; label: string }> = {
  critical: { border: 'border-[rgba(158,42,43,0.45)] bg-[rgba(158,42,43,0.025)]', tone: 'text-[var(--color-cinnabar)] font-semibold', label: '久缺' },
  warning: { border: 'border-[rgba(154,99,36,0.4)]', tone: 'text-[var(--color-ochre)] font-medium', label: '渐久' },
  normal: { border: 'border-[rgba(31,28,24,0.12)]', tone: 'text-[var(--color-ink-muted)]', label: '新缺' },
};

const VACANCY_REASON_LABEL: Record<string, string> = {
  battle_death: '战死出缺',
  rotation: '秩满出缺',
  retirement: '致仕出缺',
  death: '病故出缺',
  mourning: '丁忧出缺',
  demotion: '贬官出缺',
  dismissal: '罢免出缺',
  transfer: '迁转出缺',
};

const DIAGNOSIS_COLOR: Record<string, string> = {
  '折在御案': 'text-[var(--color-jade)]',
  '荐举留中': 'text-[var(--color-jade)]',
  '待钦点': 'text-[var(--color-jade)]',
  '候选乏人': 'text-[var(--color-cinnabar)]',
  '禁军祖制': 'text-[var(--color-ink-muted)]',
  '县级荐举': 'text-[var(--color-ink-soft)]',
  '铨选待季': 'text-[var(--color-ochre)]',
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
    const sv = SEVERITY_STYLE[r.severity] ?? SEVERITY_STYLE.normal;
    return (
      <div
        key={r.officeId}
        className={`p-3.5 bg-[var(--color-paper)] border ${sv.border} ${r.filled ? 'opacity-75' : ''}`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-serif font-bold text-sm text-[var(--color-ink)]">{r.name}</span>
              <span className="text-[11px] text-[var(--color-ink-muted)]">· {r.tierLabel}</span>
              {r.filled ? (
                <span className="text-xs text-[var(--color-jade)]">在任 · {r.holderName}</span>
              ) : (
                <span className={`text-xs font-mono tabular-nums ${sv.tone}`}>
                  缺 {r.vacantSeasons} 季{r.vacantSeasons >= 6 ? '（久缺）' : ''}
                </span>
              )}
            </div>
            {!r.filled && (
              <div className="mt-1 text-xs text-[var(--color-ink-soft)] leading-relaxed">
                {r.reason && VACANCY_REASON_LABEL[r.reason] && (
                  <span className="mr-1 px-1.5 py-0.5 text-[10px] border border-[rgba(154,99,36,0.4)] text-[var(--color-ochre)]">
                    {VACANCY_REASON_LABEL[r.reason]}
                  </span>
                )}
                <span className={`font-medium ${DIAGNOSIS_COLOR[r.diagnosis] ?? ''}`}>【{r.diagnosis}】</span>
                {r.diagnosisDetail}
                <span className="ml-1 text-[var(--color-ink-muted)] font-mono tabular-nums">合例候选 {r.candidateCount} 人</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onInspectOffice(r.officeId)}
            className={`btn-base btn-sm shrink-0 ${r.filled ? 'btn-secondary' : 'btn-accent'}`}
          >
            {r.filled ? '卷宗' : '遴选补位'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 一、指标区：全国缺阙汇总 */}
      <HallSection
        zone="metrics"
        title="铨政 · 全国缺阙概览"
        icon={<ClipboardList className="w-4 h-4 text-[var(--color-cinnabar)]" />}
        subtitle="一表通览京朝、道、府州、县四级职司空缺与在任；点「遴选补位」入卷宗钦点，绝不越过圣裁自动授官。"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <MetricCard
              label="久缺（≥ 6 季）"
              value={`${overview.criticalCount} 阙`}
              valueClassName={overview.criticalCount > 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}
              meta="逾六季将致政务积滞与朝议问责"
            />
            <MetricCard
              label="渐久（3–5 季）"
              value={`${overview.warningCount} 阙`}
              valueClassName={overview.warningCount > 0 ? 'text-[var(--color-ochre)]' : 'text-[var(--color-ink)]'}
              meta="宜留意吏部荐举或自选补位"
            />
            <MetricCard
              label="全国空缺合计"
              value={`${overview.total} 阙`}
              meta={`京朝 ${overview.byTier.central} · 道 ${overview.byTier.dao} · 府州 ${overview.byTier.prefecture} · 县 ${overview.byTier.county}`}
            />
          </div>
          {overview.criticalCount > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 bg-[rgba(158,42,43,0.05)] border border-[rgba(158,42,43,0.3)] text-xs text-[var(--color-cinnabar)]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              有 {overview.criticalCount} 个官位悬缺逾六季，政务积滞、朝议将起，宜速补或下旨催荐。
            </div>
          )}
        </div>
      </HallSection>

      {/* 二、展示区：四级职司缺阙名录 */}
      <HallSection
        zone="display"
        title="四级职司缺阙台"
        right={
          <>
            <div className="tab-bar bg-[var(--color-paper-bright)]">
              {tierGroups.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => {
                    if (tierFilter !== g.key) playSound('wood');
                    setTierFilter(g.key);
                  }}
                  className={`tab-item ${tierFilter === g.key ? 'tab-item-active' : ''}`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                playSound('wood');
                onToggleShowFilled();
              }}
              className="btn-base btn-secondary btn-sm"
            >
              {showFilled ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              {showFilled ? '仅看空缺' : '含在任'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {visible.length === 0 ? (
            <div className="col-span-full py-10 text-center text-sm text-[var(--color-ink-muted)]">
              本类职司无{showFilled ? '记录' : '空缺'}。
            </div>
          ) : visible.map(renderRow)}
        </div>
      </HallSection>
    </div>
  );
};
