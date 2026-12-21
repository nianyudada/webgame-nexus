/**
 * 廷议面板（宣政殿界面内嵌，非弹窗）
 * 主管上奏 → 列席官员依次表态 → 玩家追问 → 圣裁。
 * 追问回复取自 DebateOpinion.privateText；事件型廷议按席位差异化，固定预设议题已移除。
 */
import React from 'react';
import { Users, ScrollText } from 'lucide-react';
import { CourtDebate, DebateOpinion, GameState } from '../../core/types/game';
import { getDebateOpinionPortrait } from '../../core/data/portraits';
import { PersonCard } from '../PersonCard';
import { FACTION_META } from '../../core/data/staticData';
import { CATEGORY_CLASS, DebateEventCategory } from '../../core/engine/debateEvents';
import { NominationTally } from '../NominationTally';
import { formatSilver } from '../../core/engine/economyScale';
import { bandOfDebate, levelLabel, momentumReadout } from '../../core/engine/debateStanceResolver';

interface DebatePanelProps {
  state: GameState;
  debate: CourtDebate;
  onQuestion: (officialId: string) => void;
  onResolve: (choiceId: string) => void;
  /** 从大朝会发起的廷议：可随时返回大朝会 */
  onReturnToGrandCourt?: () => void;
}

const stanceLabel = (s: DebateOpinion['stance']) => s === 'support' ? '附议' : s === 'oppose' ? '异议' : '中立';
const opinionBadge = (op: DebateOpinion) => op.stanceLevel ? levelLabel(op.stanceLevel) : stanceLabel(op.stance);
const stanceTextClass = (s: DebateOpinion['stance']) =>
  s === 'support' ? 'text-[#2B5B4E]'
    : s === 'oppose' ? 'text-[var(--color-cinnabar)]'
    : 'text-[var(--color-ink-muted)]';

export function DebatePanel({ state, debate, onQuestion, onResolve, onReturnToGrandCourt }: DebatePanelProps) {
  const [openGroup, setOpenGroup] = React.useState<Record<DebateOpinion['stance'], boolean>>({
    support: true, oppose: true, neutral: true,
  });

  const toggleGroup = (s: DebateOpinion['stance']) => setOpenGroup((prev) => ({ ...prev, [s]: !prev[s] }));
  const groups: { key: DebateOpinion['stance']; label: string; cls: string }[] = [
    { key: 'support', label: '附议', cls: 'text-[#2B5B4E] border-[#2B5B4E]' },
    { key: 'oppose', label: '异议', cls: 'text-[var(--color-cinnabar)] border-[var(--color-cinnabar)]' },
    { key: 'neutral', label: '中立', cls: 'text-[var(--color-ink-muted)] border-[rgba(31,28,24,0.25)]' },
  ];

  return (
    <div className="border-2 border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] paper-texture">
      <div className="flex items-start justify-between gap-3 px-5 py-4 border-b-2 border-[var(--color-cinnabar)]">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[var(--color-cinnabar)]" />
            <span className="font-serif text-lg font-bold text-[var(--color-ink)]">廷议 · {debate.topicTitle ?? debate.topic}</span>
          </div>
          <div className="text-[11px] text-[var(--color-ink-muted)] mt-1">
            第 {debate.turn} 季 · 公开朝议 · 无起居注之外臣私议
            {debate.stanceTag && CATEGORY_CLASS[debate.stanceTag as DebateEventCategory] && (
              <span className={`ml-2 px-1.5 py-0.5 border ${CATEGORY_CLASS[debate.stanceTag as DebateEventCategory]}`}>{debate.stanceTag}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onReturnToGrandCourt && (
            <button
              type="button"
              onClick={onReturnToGrandCourt}
              className="text-[10px] px-2 py-0.5 border border-[var(--color-ink)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)]"
            >
              返回大朝会
            </button>
          )}
          <span className={`text-[10px] px-2 py-0.5 border ${
            debate.resolved ? 'border-[var(--color-jade)] text-[var(--color-jade)]' : 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
          }`}>
            {debate.resolved ? '已定夺' : '待圣断'}
          </span>
        </div>
      </div>

      <div className="p-5 space-y-5">
        <div className="bg-[var(--color-paper)] border border-[var(--color-paper-deep)] p-4">
          <div className="text-xs text-[var(--color-ink-muted)] mb-1">主管上奏 · {debate.proposerName}（{debate.proposerOffice}）</div>
          <p className="text-sm text-[var(--color-ink)] leading-relaxed">{debate.proposal}</p>
          {debate.proposalFull && debate.proposalFull !== debate.proposal && (
            <details className="mt-2 border-t border-[var(--color-paper-deep)] pt-2">
              <summary className="cursor-pointer text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] list-none">阅议由详情 ▾</summary>
              <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed mt-1.5 whitespace-pre-line">{debate.proposalFull}</p>
            </details>
          )}
          {debate.requestedSilver > 0 && (
            <div className="text-xs text-[var(--color-ink-soft)] mt-2">拟拨银 {formatSilver(debate.requestedSilver)}</div>
          )}
        </div>

        {!debate.nomination && (
        <div>
          <div className="font-serif text-sm font-bold text-[var(--color-ink)] mb-3 flex items-center gap-1.5"><ScrollText className="w-4 h-4" /> 列席官员表态</div>
          <div className="space-y-3">
            {groups.map((g) => {
              const opinions = debate.debate.filter((op) => op.stance === g.key);
              if (opinions.length === 0) return null;
              const isOpen = openGroup[g.key];
              return (
                <div key={g.key} className="border border-[rgba(31,28,24,0.14)]">
                  <button
                    type="button"
                    onClick={() => toggleGroup(g.key)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--color-paper)]"
                  >
                    <span className={`text-xs font-semibold px-2 py-0.5 border ${g.cls}`}>{g.label} · {opinions.length} 人</span>
                    <span className="text-xs text-[var(--color-ink-soft)]">
                      {opinions.map((op) => op.name).join('、')}
                    </span>
                    <span className="text-[var(--color-ink-muted)] text-xs shrink-0">{isOpen ? '收起 ▴' : '展开 ▾'}</span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-[rgba(31,28,24,0.1)] p-2.5 space-y-2 bg-[var(--color-paper)]/40">
                      {opinions.map((op) => {
                        const questioned = debate.questionedIds.includes(op.officialId);
                        return (
                          <PersonCard
                            key={op.officialId}
                            layout="row"
                            compact
                            tone="paper"
                            portraitSrc={getDebateOpinionPortrait(state, op)}
                            portraitAlt={op.name}
                            name={op.name}
                            role={op.officeLabel}
                            status={<span className={`font-medium ${stanceTextClass(op.stance)}`}>{opinionBadge(op)}</span>}
                            meta={`${FACTION_META[op.faction].name}${op.motive ? ` · ${op.motive}` : ''}${op.silverSuggestion !== undefined ? ` · 议减至 ${formatSilver(op.silverSuggestion)}` : ''}`}
                            body={(
                              <>
                                <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">{op.publicText}</p>
                                {questioned && op.privateText && (
                                  <div className="mt-2 text-xs text-[var(--color-ink-soft)] bg-[var(--color-paper-muted)] border-l-2 border-[var(--color-cinnabar)] p-2 leading-relaxed">{op.privateText}</div>
                                )}
                                {questioned && op.reshapeNote && (
                                  <div className="mt-2 text-xs text-[var(--color-cinnabar)] leading-relaxed">劝改回执 · {op.reshapeNote}</div>
                                )}
                              </>
                            )}
                            actions={!debate.resolved && !questioned ? (
                              <button
                                type="button"
                                onClick={() => onQuestion(op.officialId)}
                                className="btn-base btn-secondary btn-sm"
                              >
                                {debate.reshapeCount === undefined
                                  ? '追问 · 听其详'
                                  : debate.reshapeCount > 0
                                    ? `劝改其议（余 ${debate.reshapeCount}）`
                                    : '问其详（劝改之机已尽）'}
                              </button>
                            ) : questioned ? (
                              <span className="text-[11px] text-[var(--color-ink-muted)]">已问其详</span>
                            ) : undefined}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        )}

        {debate.nomination && <NominationTally nomination={debate.nomination} />}

        <div className="border-t border-[var(--color-paper-deep)] pt-4">
          <div className="text-xs font-medium text-[var(--color-ink-muted)] mb-2">圣裁</div>
          {debate.resolved ? (
            <div className="p-3 border border-[var(--color-jade)] text-xs text-[var(--color-jade)]">
              {debate.resolutionNote}
            </div>
          ) : (
            <div className={`grid grid-cols-1 ${debate.nomination ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-2`}>
              {debate.choices.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onResolve(c.id)}
                  className="text-left p-3 border border-[rgba(31,28,24,0.25)] bg-[var(--color-paper)] hover:bg-[var(--color-paper-muted)] text-[var(--color-ink)]"
                >
                  <div className="text-sm font-medium">{c.label}</div>
                  {c.hint && <div className="text-[11px] mt-0.5 text-[var(--color-ink-muted)]">{c.hint}</div>}
                  {debate.choiceMomentum && (
                    <div className="text-[11px] mt-0.5 text-[var(--color-ink-soft)]">朝议：{momentumReadout(bandOfDebate(debate, i))}</div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
