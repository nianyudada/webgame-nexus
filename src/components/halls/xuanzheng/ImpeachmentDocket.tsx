import React from 'react';
import { GameState } from '../../../types/game';
import { getDossierStatus } from '../../../engine/dossierView';
import { getDossierCorroborationLabelFor } from '../../../engine/evidenceIntegrity';
import { memorialIntelLine } from '../../../engine/imperialIntelligence';
import { PersonNameLink } from '../../PersonNameLink';

const IMPEACH_STANCE_LABEL: Record<string, string> = {
  severe: '请依律严办',
  lenient: '请从宽宥',
  neutral: '据律平议',
};

interface ImpeachmentDocketProps {
  state: GameState;
  onResolveVerdict: (caseId: string, choiceId: string) => void;
  onInspectOfficial: (officialId: string) => void;
}

export const ImpeachmentDocket: React.FC<ImpeachmentDocketProps> = ({
  state,
  onResolveVerdict,
  onInspectOfficial,
}) => {
  const cases = (state.impeachments ?? []).slice().reverse();
  const inProgress = cases.filter((c) => c.status === 'in_progress');
  const reported = cases.filter((c) => c.status === 'reported');
  const closed = cases.filter((c) => c.status === 'closed');

  const stanceBadge = (stance: string) => (
    <span className={`text-[10px] px-1.5 py-0.5 border ${
      stance === 'severe' ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
        : stance === 'lenient' ? 'border-[var(--color-jade)] text-[var(--color-jade)]'
        : 'border-[var(--color-paper-deep)] text-[var(--color-ink-muted)]'
    }`}>{IMPEACH_STANCE_LABEL[stance] ?? '平议'}</span>
  );

  const renderCase = (c: (typeof cases)[number]) => {
    const target = state.officials[c.targetOfficialId];
    const resultLabel = c.result === 'substantiated' ? '查实' : c.result === 'false_charge' ? '诬告' : c.result === 'insufficient' ? '证据不足' : '在审';
    return (
      <div key={c.id} className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <button
              type="button"
              onClick={() => target && onInspectOfficial(target.id)}
              className="font-serif text-sm font-bold text-[var(--color-ink)] hover:text-[var(--color-cinnabar)] underline underline-offset-2"
            >
              {c.targetLabel}{c.targetName}
            </button>
            <span className="ml-2 text-xs text-[var(--color-ink-muted)]">劾以{c.crime}{c.severity ? `（罪${c.severity}）` : ''}</span>
          </div>
          <span className={`text-[10px] px-2 py-0.5 border ${
            c.result === 'substantiated' ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
              : c.result === 'false_charge' ? 'border-[var(--color-jade)] text-[var(--color-jade)]'
              : 'border-[var(--color-paper-deep)] text-[var(--color-ink-muted)]'
          }`}>{resultLabel}</span>
        </div>
        <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
          <span className="text-[var(--color-ink-muted)]">弹劾人：</span>
          <PersonNameLink state={state} name={c.accuserName} preferredId={c.accuserId} kind="official" inspectors={{ onInspectOfficial }} />
          <span className="mx-2 text-[var(--color-paper-deep)]">|</span>
          <span className="text-[var(--color-ink-muted)]">外朝证据：</span>{c.evidence}
        </div>
        {(c.transferredDossiers?.length ?? 0) > 0 && (
          <div className="p-3 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] space-y-1.5 text-xs">
            <div className="font-serif text-[11px] font-semibold text-[var(--color-ink)]">
              皇城司移文在案 · {c.transferredDossiers!.length} 条
              <span className="ml-2 font-normal text-[var(--color-ink-muted)]">
                {c.transferKind === 'proactive' ? '该司主动移送' : '三法司函询移送'} · 经御批以公文入卷
              </span>
            </div>
            {c.transferredDossiers!.slice(-4).reverse().map((d, i) => {
              const status = getDossierStatus(state, {
                turn: d.turn, target: d.target, text: d.text, reporterName: d.reporterName, category: d.category,
              });
              const corroboration = getDossierCorroborationLabelFor(state, d);
              const statusTone = status === '核验不符作废'
                ? 'text-[var(--color-ink-muted)] line-through'
                : status === '已移交法司'
                ? 'text-[var(--color-jade)]'
                : status === '密档待移'
                ? 'text-[var(--color-ochre)]'
                : 'text-[var(--color-cinnabar)]';
              return (
                <div key={`${d.turn}_${i}`} className="pl-3 border-l-2 border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)] leading-relaxed">
                  <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">第 {d.turn} 季 · {d.target}： </span>
                  <span className={statusTone}>［{status}］</span>
                  {corroboration && <span className="text-[var(--color-ink-muted)]">［{corroboration}］</span>}
                  {memorialIntelLine(d.text)}
                  {d.reporterName ? <span className="text-[var(--color-ink-muted)]">（勾当皇城司公事{d.reporterName}）</span> : null}
                </div>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[var(--color-ink)]">刑部尚书 {c.xingbuName}</span>{stanceBadge(c.xingbuStance)}
            </div>
            <div className="text-[var(--color-ink-soft)] leading-relaxed">{c.xingbuNote}</div>
          </div>
          <div className="p-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[var(--color-ink)]">御史中丞 {c.yushiName}</span>{stanceBadge(c.yushiStance)}
            </div>
            <div className="text-[var(--color-ink-soft)] leading-relaxed">{c.yushiNote}</div>
          </div>
          {c.daliName && (
            <div className="p-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] space-y-1 sm:col-span-2">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[var(--color-ink)]">大理寺复核 {c.daliName}</span>{c.daliStance && stanceBadge(c.daliStance)}
              </div>
              <div className="text-[var(--color-ink-soft)] leading-relaxed">{c.daliNote}</div>
            </div>
          )}
        </div>
        {c.status === 'in_progress' && (
          <div className="text-xs text-[var(--color-ink-muted)]">
            三法司按验中，预计第 {c.dueTurn} 季回报。若弹章仍在宣政殿待批，请先于「面议军国」裁决付法司或留中。
          </div>
        )}
        {c.status === 'reported' && (
          <>
            <div className="text-xs text-[var(--color-ink)] leading-relaxed bg-[var(--color-paper)] p-3 border border-[rgba(31,28,24,0.1)] whitespace-pre-line">
              {c.reportText}
            </div>
            <div className="space-y-2 pt-1">
              <div>
                <div className="text-[10px] text-[var(--color-ink-muted)] mb-1">圣裁 · 常规处置</div>
                <div className="flex flex-wrap gap-1.5">
                  {c.result === 'substantiated' ? (
                    <>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'law_dock')} className="px-2.5 py-1 text-[11px] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]">夺俸两季</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'law_demote')} className="px-2.5 py-1 text-[11px] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]">贬官外放</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'law_dismiss')} className="px-2.5 py-1 text-[11px] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]">削职为民</button>
                    </>
                  ) : c.result === 'false_charge' ? (
                    <>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'rebuke_accuser')} className="px-2.5 py-1 text-[11px] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]">斥责御史</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'warn_both')} className="px-2.5 py-1 text-[11px] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]">告诫双方</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'uphold_accuser')} className="px-2.5 py-1 text-[11px] border border-[var(--color-jade)] text-[var(--color-jade)] hover:bg-[rgba(43,91,78,0.08)]">维护御史续查</button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'transfer')} className="px-2.5 py-1 text-[11px] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]">明升暗降调离</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'monitor')} className="px-2.5 py-1 text-[11px] border border-[var(--color-jade)] text-[var(--color-jade)] hover:bg-[rgba(43,91,78,0.08)]">留任长期监视</button>
                      <button type="button" onClick={() => onResolveVerdict(c.id, 'close_case')} className="px-2.5 py-1 text-[11px] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]">结案不问</button>
                    </>
                  )}
                </div>
              </div>
              {c.result === 'substantiated' && (
                <div>
                  <div className="text-[10px] text-[var(--color-cinnabar)] mb-1">查实重罪 · 依律极刑</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => onResolveVerdict(c.id, 'law_execute')} className="px-2.5 py-1 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-white">依律赐死</button>
                    <button type="button" onClick={() => onResolveVerdict(c.id, 'law_implicate')} className="px-2.5 py-1 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-white">依律株连</button>
                  </div>
                </div>
              )}
              <div>
                <div className="text-[10px] text-[var(--color-ink-muted)] mb-1">特旨 · 不经查实亦可，冤狱计数、朝局动荡</div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => onResolveVerdict(c.id, 'special_execute')} className="px-2.5 py-1 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-white">特旨赐死</button>
                  <button type="button" onClick={() => onResolveVerdict(c.id, 'special_implicate')} className="px-2.5 py-1 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-white">特旨诛杀</button>
                </div>
              </div>
            </div>
          </>
        )}
        {c.status === 'closed' && (
          <div className="text-xs text-[var(--color-ink-muted)]">已结案 · {c.disposition ?? '—'}（第 {c.closedTurn ?? c.startTurn} 季）</div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
        御史纠劾在任高官，付三法司按验：刑部尚书主持、御史中丞会签、大理寺复核（权知寺事者署第三票），一至二季回报。查实方可依律论罪；若强以特旨诛杀，虽逞一时之威，冤狱与朝局动荡并记于史。
      </div>
      {reported.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-serif text-sm font-bold text-[var(--color-cinnabar)]">待定罪（{reported.length}）</h3>
          {reported.map(renderCase)}
        </div>
      )}
      {inProgress.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-serif text-sm font-bold text-[var(--color-ink-muted)]">在审（{inProgress.length}）</h3>
          {inProgress.map(renderCase)}
        </div>
      )}
      {reported.length === 0 && inProgress.length === 0 && (
        <div className="p-8 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-center text-xs text-[var(--color-ink-muted)]">
          当前无在审弹劾案。御史风闻或卷宗「付御史台纠劾」可开新案。
        </div>
      )}
      {closed.length > 0 && (
        <div className="pt-3">
          <h3 className="font-serif text-sm font-bold text-[var(--color-ink-muted)] mb-2">已结案卷宗（{closed.length}）</h3>
          <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] divide-y divide-[rgba(31,28,24,0.08)] text-xs">
            {closed.slice(0, 20).map((c) => (
              <div key={c.id} className="px-4 py-2 flex flex-wrap justify-between gap-2 text-[var(--color-ink-soft)]">
                <span>{c.targetName} · {c.crime} · {c.disposition ?? '—'}</span>
                <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">第 {c.closedTurn ?? c.startTurn} 季结</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
