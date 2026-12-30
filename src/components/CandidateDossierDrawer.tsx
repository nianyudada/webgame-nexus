import React from 'react';
import { ScrollText, X } from 'lucide-react';
import { FACTION_META } from '../core/data/staticData';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { GameState } from '../core/types/game';

interface CandidateDossierDrawerProps {
  state: GameState;
  /** 奏折 ID：折中候选快照为唯一数据源 */
  memorialId: string;
  onClose: () => void;
}

/**
 * 候补候选卷宗（受限展示）。
 * 只展示公开家世履历、公开乡评，以及经遣使核查或耳目密档揭示的真实底细；
 * 绝不外露操守、隐案、结党等内部数值与标记，未核查时底细一律「未详」。
 */
export const CandidateDossierDrawer: React.FC<CandidateDossierDrawerProps> = ({
  state,
  memorialId,
  onClose,
}) => {
  useEscapeClose(onClose);
  const memorial = (state.memorials ?? []).find((m) => m.id === memorialId);
  const cand = memorial?.candidate ?? memorial?.yinCandidate;
  if (!memorial || !cand) return null;

  // 核查回报：仅取已回报的候选核查案，按回报季倒序
  const reports = (state.investigations ?? [])
    .filter((inv) => inv.memorialId === memorial.id && inv.status === 'reported' && inv.reportText)
    .slice()
    .reverse();
  // 平时耳目密档：按候选引用键归集，属平时所得、未必针对本折、未必属实
  const intelNotes = (state.intelligence?.surveillanceLog ?? [])
    .filter((entry) => (entry.refKeys ?? []).includes(`candidate:${cand.id}`))
    .slice(-4)
    .reverse();
  const hasRevealed = reports.length > 0 || Boolean(cand.revealedSummary);

  const isYin = memorial.kind === 'yin_petition' || memorial.kind === 'nanyin_petition';

  return (
    <div className="modal-backdrop z-[70]" onClick={onClose}>
      <div
        className="modal-shell max-w-xl"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header items-start shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
              <ScrollText className="w-5 h-5 text-[var(--color-cinnabar)]" />
              {cand.name} · 候补候选卷宗
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              {isYin ? '荫叙子弟 · 未入仕' : '道府举荐 · 候补在籍'} · {cand.entryPath}出身 · {FACTION_META[cand.faction].name} · {cand.age}岁
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-body space-y-4 text-xs text-[var(--color-ink-soft)]">
          <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
            <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">家世履历与公开乡评</div>
            <div><span className="text-[var(--color-ink-muted)]">家世履历：</span>{cand.hometownNote}</div>
            <div><span className="text-[var(--color-ink-muted)]">公开乡评：</span>{cand.reputationNote}</div>
            <div><span className="text-[var(--color-ink-muted)]">出身派系：</span>{cand.entryPath}出身，{FACTION_META[cand.faction].name}</div>
            {isYin && memorial.yinFamilyNote && (
              <div><span className="text-[var(--color-ink-muted)]">门第说明：</span>{memorial.yinFamilyNote}</div>
            )}
            {!isYin && memorial.countyName && (
              <div><span className="text-[var(--color-ink-muted)]">拟任：</span>{memorial.countyName}</div>
            )}
          </div>

          <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
            <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">真实底细</div>
            {hasRevealed ? (
              <>
                {cand.revealedSummary && <div>{cand.revealedSummary}</div>}
                {reports.map((inv) => (
                  <div key={inv.id} className="border-l-2 border-[var(--color-cinnabar)] pl-2">
                    {inv.reportText}
                  </div>
                ))}
              </>
            ) : (
              <div className="text-[var(--color-ink-muted)]">未详（须遣巡按御史或巡察中使核查方可知晓）</div>
            )}
          </div>

          {intelNotes.length > 0 && (
            <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
              <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">平时耳目密档</div>
              <p className="text-[var(--color-ink-muted)] text-[11px]">皇城司平日见闻，未必针对本次举荐，亦未必属实。</p>
              {intelNotes.map((entry, i) => (
                <div key={`${entry.turn}-${i}`} className="border-l-2 border-[var(--color-ochre)] pl-2">
                  {entry.core ?? entry.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
