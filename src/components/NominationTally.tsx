/** 廷推名单公示：加权票数 + 推荐人官职 + 所荐之人（常朝弹窗与宣政殿面板共用） */
import React from 'react';
import { CourtNomination } from '../core/types/game';
import { FACTION_META } from '../core/data/staticData';

interface Props {
  nomination: CourtNomination;
}

export function NominationTally({ nomination }: Props) {
  return (
    <div className="border border-[var(--color-paper-deep)] bg-[var(--color-paper)] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="font-serif text-sm font-bold text-[var(--color-ink)]">
          廷推名单 · {nomination.officeLabel}
        </div>
        <div className="text-[10px] text-[var(--color-ink-muted)]">
          {nomination.kind === 'vacancy' ? '官职空阙 · 众臣公推' : '驳罢原荐 · 另求众议'}
          {' · '}{nomination.fromGrandCourt ? '大朝会全体列席' : '朝班十四席'}
        </div>
      </div>
      <div className="text-[11px] text-[var(--color-ink-muted)]">
        荐举权重按推荐人官职品秩：三公、三省长官四票；枢密六部等三票；道级二票；府州一票。并列者全列，候圣择者至多三人。
      </div>
      <div className="space-y-2">
        {nomination.candidates.map((n, i) => (
          <div key={n.candidateId} className="border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)] p-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs text-[var(--color-ink)]">
                <span className="font-semibold">{i + 1}. {n.candidateName}</span>
                <span className="text-[var(--color-ink-muted)]">
                  {' · '}{FACTION_META[n.candidateFaction]?.name ?? n.candidateFaction}
                  {n.currentOfficeLabel ? ` · 现任${n.currentOfficeLabel}` : ' · 候补在籍'}
                </span>
              </div>
              <span className="text-xs font-mono text-[var(--color-cinnabar)]">加权 {n.score} 票</span>
            </div>
            <div className="mt-1.5 space-y-0.5">
              {n.voters.map((v, vi) => (
                <div key={`${v.name}_${vi}`} className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                  <span className="text-[var(--color-ink-muted)]">[{v.officeLabel} · {v.weight}票] </span>{v.note}
                </div>
              ))}
              {n.ambitionRiskNote && (
                <div className="text-[11px] text-[var(--color-cinnabar)] leading-relaxed">
                  〔风险〕{n.ambitionRiskNote}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {nomination.otherCandidates.length > 0 && (
        <div className="text-[11px] text-[var(--color-ink-muted)] border-t border-[var(--color-paper-deep)] pt-1.5">
          另择人选：{nomination.otherCandidates.map((n) => `${n.candidateName}${n.currentOfficeLabel ? `（${n.currentOfficeLabel}）` : ''}`).join('、')}
          。钦点调任者，其原阙另走正常举荐。
        </div>
      )}
    </div>
  );
}
