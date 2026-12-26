/**
 * 地方台账抽屉（v0.35）：府州军台账与道台账共用。
 * - 府州军台账：直接汇总下辖县／寨／堡的全部县况；
 * - 道台账：汇总全部辖区（含府一级小计与县一级明细），并附本道军政概览。
 * 县况口径与 CountyOfficialDrawer 一致，仅用定性档位与在册人丁、流民；
 * 不涉隐田隐丁、税基、公式、内部权重与未奏报/未勘实灾情。
 */
import React from 'react';
import { X } from 'lucide-react';
import { GameState } from '../core/types/game';
import {
  countyLedgerRow,
  countiesOfDao,
  countiesOfPrefecture,
  daoMilitaryLine,
  LocalLedgerRow,
  prefecturesOfDao,
  summarizeCounties,
} from '../core/engine/localLedger';
import { getQualitativeMorale, getQualitativeSecurity } from '../core/data/staticData';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface LocalLedgerDrawerProps {
  state: GameState;
  scope: 'prefecture' | 'dao';
  id: string;
  onClose: () => void;
  /** 明细行点击后下钻到县况台账 */
  onInspectCounty?: (countyId: string) => void;
  /** 道台账内点击某府州军小计后下钻到府州军台账 */
  onInspectPrefecture?: (prefectureId: string) => void;
}

const SECTION_CLASS = 'p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2';

/** 单条县／寨／堡明细，与县况台账口径一致 */
const LedgerRow: React.FC<{
  row: LocalLedgerRow;
  onInspectCounty?: (countyId: string) => void;
}> = ({ row, onInspectCounty }) => (
  <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] space-y-1.5">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div className="flex items-baseline gap-2">
        <span className="font-serif text-sm font-semibold text-[var(--color-ink)]">
          {onInspectCounty ? (
            <button
              type="button"
              onClick={() => onInspectCounty(row.id)}
              className="hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              {row.name}
            </button>
          ) : row.name}
        </span>
        <span className="text-[11px] text-[var(--color-ink-muted)]">{row.type}</span>
        <span className="text-[11px] text-[var(--color-ink-soft)]">
          {row.magistrateName ? `${row.magistrateTitle}·${row.magistrateName}` : `${row.magistrateTitle}（空缺）`}
        </span>
      </div>
      {row.underInvestigation && (
        <span className="text-[10px] text-[var(--color-cinnabar)]">正受勘问</span>
      )}
    </div>
    <div className="text-[11px] text-[var(--color-ink-soft)] space-y-0.5">
      <div>
        民心 <strong className={row.moraleLabel.includes('离') || row.moraleLabel.includes('怨') ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>{row.moraleLabel}</strong>
        {' · '}治安 <strong className="text-[var(--color-ink)]">{row.securityLabel}</strong>
        {' · '}在册人丁 <strong className="text-[var(--color-ink)]">{row.registeredPop.toLocaleString()}</strong>
        {' · '}流民 <strong className="text-[var(--color-ink)]">{row.refugees}</strong>
      </div>
      {row.gentryLine && <div>乡里格局：{row.gentryLine}</div>}
      {row.attachmentLine && <div>地方依附：{row.attachmentLine}</div>}
      {row.inclinationLine && <div>乡里风议：{row.inclinationLine}</div>}
      {row.backlogLine && <div>{row.backlogLine}</div>}
    </div>
  </div>
);

/** 汇总栏 */
const SummaryBlock: React.FC<{ summary: ReturnType<typeof summarizeCounties>; title: string }> = ({ summary, title }) => (
  <div className={SECTION_CLASS}>
    <div className="text-[11px] text-[var(--color-ink-muted)]">{title}</div>
    <div className="text-xs text-[var(--color-ink-soft)] space-y-1">
      <div>
        民心 <strong className="text-[var(--color-ink)]">{getQualitativeMorale(summary.moraleAvg)}</strong>
        {' · '}治安 <strong className="text-[var(--color-ink)]">{getQualitativeSecurity(summary.securityAvg)}</strong>
      </div>
      <div>
        在册人丁 <strong className="text-[var(--color-ink)]">{summary.registeredPop.toLocaleString()}</strong>
        {' · '}流民 <strong className="text-[var(--color-ink)]">{summary.refugees}</strong>
      </div>
      <div>
        辖县寨堡 <strong className="text-[var(--color-ink)]">{summary.countyCount}</strong> 处
        {summary.vacantCount > 0 && <> · 长官缺额 <span className="text-[var(--color-cinnabar)]">{summary.vacantCount}</span> 处</>}
        {summary.underInvestigationCount > 0 && <> · 正受勘问 <span className="text-[var(--color-cinnabar)]">{summary.underInvestigationCount}</span> 处</>}
      </div>
    </div>
  </div>
);

export const LocalLedgerDrawer: React.FC<LocalLedgerDrawerProps> = ({
  state, scope, id, onClose, onInspectCounty, onInspectPrefecture,
}) => {
  useEscapeClose(onClose);
  const pf = scope === 'prefecture' ? state.prefectures[id] : undefined;
  const dao = scope === 'dao' ? state.daos[id as keyof typeof state.daos] : undefined;
  if (!pf && !dao) return null;

  const title = pf ? pf.name : dao!.name;
  const subtitle = pf
    ? `${state.daos[pf.daoId as keyof typeof state.daos]?.name ?? ''} · ${pf.type} · 下辖县寨堡台账`
    : `${dao!.regionLabel} · ${dao!.isFrontier ? '边境道' : '内地道'} · 道属全辖区台账`;

  if (pf) {
    const rows = countiesOfPrefecture(state, pf.id).map(countyLedgerRow);
    const summary = summarizeCounties(countiesOfPrefecture(state, pf.id));
    return (
      <div className="modal-backdrop z-[70]" onClick={onClose}>
        <div className="modal-shell max-w-2xl" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header items-start shrink-0">
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-bold text-[var(--color-ink)]">{title} · {pf.type}况</h2>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">{subtitle}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="关闭台账" className="btn-base btn-ghost p-2 shrink-0">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
            <SummaryBlock summary={summary} title="本辖区汇总（下辖县／寨／堡）" />
            <div className="space-y-2">
              {rows.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--color-ink-muted)]">本辖区暂无县寨堡建置。</div>
              ) : rows.map((row) => (
                <LedgerRow key={row.id} row={row} onInspectCounty={onInspectCounty} />
              ))}
            </div>
          </div>
          <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
            本台账汇总下辖县／寨／堡的县况，点县名可查看该县县况台账；人物履历、官服像与问对疑点请点姓名查看完整卷宗。
          </p>
        </div>
      </div>
    );
  }

  // 道台账：本道军政 + 全辖区汇总（府一级小计 + 县一级明细）
  const d = dao!;
  const pfList = prefecturesOfDao(state, d.id);
  const allCounties = countiesOfDao(state, d.id);
  const summary = summarizeCounties(allCounties);
  const knownDisaster = d.disaster && (d.disasterReported || d.disasterVerified) && !d.disasterRelieved
    ? ` · ${d.disaster}${d.disasterSeverity === 'large' ? '（大灾）' : d.disasterSeverity === 'medium' ? '（中灾）' : ''}`
    : '';

  return (
    <div className="modal-backdrop z-[70]" onClick={onClose}>
      <div className="modal-shell max-w-3xl" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header items-start shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-[var(--color-ink)]">{title} · 道况</h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">{subtitle}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭台账" className="btn-base btn-ghost p-2 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
          <div className={SECTION_CLASS}>
            <div className="text-[11px] text-[var(--color-ink-muted)]">本道军政</div>
            <div className="text-xs text-[var(--color-ink-soft)]">
              {daoMilitaryLine(d)} · 仓储粮草 {d.grainStock.toLocaleString()}{knownDisaster}
            </div>
          </div>
          <SummaryBlock summary={summary} title="全道汇总（府一级与县一级辖区合计）" />
          <div className="space-y-3">
            {pfList.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--color-ink-muted)]">本道暂无府州军建置。</div>
            ) : pfList.map((p) => {
              const pCounties = countiesOfPrefecture(state, p.id);
              const pSummary = summarizeCounties(pCounties);
              return (
                <div key={p.id} className="space-y-2">
                  <div className="p-3 bg-[var(--color-paper-muted)] border border-[rgba(31,28,24,0.12)] flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                        {onInspectPrefecture ? (
                          <button
                            type="button"
                            onClick={() => onInspectPrefecture(p.id)}
                            className="hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
                          >
                            {p.name}
                          </button>
                        ) : p.name}
                      </span>
                      <span className="text-[11px] text-[var(--color-ink-muted)]">{p.type} · 辖 {pSummary.countyCount} 县寨堡</span>
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-soft)]">
                      民心 {getQualitativeMorale(pSummary.moraleAvg)} · 治安 {getQualitativeSecurity(pSummary.securityAvg)}
                      {' · '}在册人丁 {pSummary.registeredPop.toLocaleString()} · 流民 {pSummary.refugees}
                    </div>
                  </div>
                  <div className="pl-2 sm:pl-4 space-y-2">
                    {pCounties.map((c) => (
                      <LedgerRow key={c.id} row={countyLedgerRow(c)} onInspectCounty={onInspectCounty} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
          本台账汇总本道全部府州军与县寨堡的县况；点府州军名查看该级台账，点县名查看该县县况台账，点姓名查看完整官员卷宗。
        </p>
      </div>
    </div>
  );
};

export default LocalLedgerDrawer;
