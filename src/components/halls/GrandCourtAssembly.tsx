/**
 * 大朝会界面内面板：尚书令岁终总奏置顶 → 六部述职 → 辖区陈情 → 待定夺事 → 列席百官问对。
 * 由宣政殿「岁末大朝会」子视图内嵌显示，弹窗仅作太监提醒。
 */
import React from 'react';
import { getOfficePortrait, getLocalOfficePortrait, getJingjiPortrait, getSanshiPortrait } from '../../core/data/portraits';
import { PersonCard } from '../PersonCard';
import { CourtQaEntry, CourtQuestionId, GrandCourt, NationalPolicyId } from '../../core/types/game';
import { NATIONAL_POLICY_TEXT } from '../../core/engine/nationalPolicy';
import { COURT_QUESTIONS } from '../../core/engine/courtCeremony';

interface GrandCourtAssemblyProps {
  court: GrandCourt;
  onDecision: (choiceId: string) => void;
  onAsk?: (key: string, questionId?: CourtQuestionId) => void;
  /** P2-③：现行国是方针的定性一行 */
  policyLine?: string;
  /** v2.2：现行殿最政策档位与三年生效期（朝班公问区展示） */
  appraisalPolicyLine?: string;
  /** v2.5：皇权四档定性标签（朝班概览展示，不露数值） */
  authorityLine?: string;
  /** P2-③：国是大议裁决；不传则不渲染按钮（旧档/开关关闭） */
  onNationalPolicyChoice?: (choice: NationalPolicyId | null) => void;
}

export function GrandCourtAssembly({
  court, onDecision, onAsk, policyLine, appraisalPolicyLine, authorityLine, onNationalPolicyChoice,
}: GrandCourtAssemblyProps) {
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [selectedQuestion, setSelectedQuestion] = React.useState<CourtQuestionId>('decision');
  const nationalDebate = court.nationalDebate;

  return (
    <div className="border-2 border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] paper-texture">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b-2 border-[var(--color-cinnabar)]">
        <div>
          <div className="font-serif text-xl font-bold text-[var(--color-ink)]">大朝会 · 去岁岁政</div>
          <div className="text-xs text-[var(--color-ink-muted)] mt-0.5">第 {court.year} 年 · 百官朝集于宣政殿 · 六部奏岁政</div>
        </div>
        {court.resolved && (
          <span className="text-[10px] px-2 py-0.5 border border-[var(--color-jade)] text-[var(--color-jade)]">已定夺</span>
        )}
      </div>

      <div className="p-5 md:p-6 space-y-5">
        {/* P2-③：现行国是方针置顶，纯定性描述，不与待定夺事混在一起 */}
        {policyLine && (
          <div className="text-xs text-[var(--color-ink-soft)] bg-[var(--color-paper)] border border-[var(--color-paper-deep)] p-3">
            <span className="font-semibold text-[var(--color-ink)]">国是方针</span>
            <span className="ml-2">{policyLine}</span>
          </div>
        )}

        {/* v2.5：皇权只示定性档位，与国是方针并列出览 */}
        {authorityLine && (
          <div className="text-xs text-[var(--color-ink-soft)] bg-[var(--color-paper)] border border-[var(--color-paper-deep)] p-3">
            <span className="font-semibold text-[var(--color-ink)]">朝廷威柄</span>
            <span className="ml-2">{authorityLine}</span>
          </div>
        )}

        {/* 五年节点的国是大议：独立区块、非强制，可暂仍其旧 */}
        {nationalDebate && (
          <div className="border border-[var(--color-cinnabar)] bg-[var(--color-paper)] p-4">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 text-[10px] bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]">国是大议</span>
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">五载方略</div>
              {nationalDebate.resolved && <span className="text-[10px] text-[var(--color-jade)]">已定</span>}
            </div>
            <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed mb-3">{nationalDebate.summary}</p>
            {nationalDebate.note && (
              <div className="text-xs text-[var(--color-ink)] mb-3">圣断：{nationalDebate.note}</div>
            )}
            {!nationalDebate.resolved && onNationalPolicyChoice && (
              <div className="flex flex-wrap gap-2">
                {nationalDebate.candidates.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onNationalPolicyChoice(pid)}
                    className="px-3 py-2 text-xs border border-[rgba(31,28,24,0.25)] bg-[var(--color-paper-bright)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]"
                  >
                    {NATIONAL_POLICY_TEXT[pid]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onNationalPolicyChoice(null)}
                  className="px-3 py-2 text-xs border border-[var(--color-ink-muted)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-muted)]"
                >
                  暂仍其旧
                </button>
              </div>
            )}
          </div>
        )}

        {court.resolved && (
          <div className="text-sm text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-paper-deep)] p-3">
            <span className="font-semibold">圣断：</span>{court.resolutionNote}
          </div>
        )}

        {/* 尚书令岁终总奏置顶：先交代一年大势，下方六部述职与列席问对才有所指 */}
        <div className="bg-[var(--color-paper-muted)] border border-[var(--color-paper-deep)] p-4">
          <div className="font-serif text-sm font-bold text-[var(--color-ink)] mb-2">尚书令岁终总奏</div>
          <p className="text-sm text-[var(--color-ink-soft)] leading-relaxed">{court.summary}</p>
        </div>

        {/* 诸司述职：点选展开 */}
        <div>
          <div className="font-serif text-sm font-bold text-[var(--color-ink)] mb-2">诸司堂官奏岁政</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {court.reports.map((r) => {
              const reportKey = r.id ?? r.officeId;
              const portrait = r.officeId ? getOfficePortrait(r.officeId) : undefined;
              const isOpen = expanded === reportKey;
              return (
                <PersonCard
                  key={reportKey}
                  layout="card"
                  compact
                  tone="paper"
                  selected={isOpen}
                  onClick={() => setExpanded(isOpen ? null : reportKey)}
                  portraitSrc={portrait}
                  portraitAlt={r.name}
                  name={r.name}
                  role={r.officeLabel}
                  body={isOpen ? (
                    <p className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">{r.text}</p>
                  ) : undefined}
                  actions={(
                    <button
                      type="button"
                      onClick={() => setExpanded(isOpen ? null : reportKey)}
                      className="btn-base btn-ghost btn-sm"
                    >
                      {isOpen ? '收起奏报' : '展阅岁政'}
                    </button>
                  )}
                />
              );
            })}
          </div>
        </div>

        {/* 辖区相关优先奏事：事发辖区恰有述职官在京，其主动陈情 */}
        {court.regionalReports && court.regionalReports.length > 0 && (
          <div>
            <div className="font-serif text-sm font-bold text-[var(--color-ink)] mb-2">辖区官陈情</div>
            <div className="space-y-2">
              {court.regionalReports.map((r) => (
                <PersonCard
                  key={r.key}
                  layout="row"
                  compact
                  tone="paper"
                  portraitSrc={getLocalOfficePortrait(r.officeLabel)}
                  portraitAlt={r.name}
                  name={r.name}
                  role={r.officeLabel}
                  details={r.text}
                />
              ))}
            </div>
          </div>
        )}

        {/* 待定夺事 */}
        <div className="border border-[var(--color-cinnabar)] p-4 bg-[var(--color-paper)]">
          <div className="flex items-center gap-2 mb-1.5">
            {court.resolved ? (
              <span className="px-2 py-0.5 text-[10px] bg-[var(--color-jade)] text-[var(--color-paper-bright)]">已定夺</span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]">待圣断</span>
            )}
            <div className="font-serif text-base font-bold text-[var(--color-ink)]">{court.decision.title}</div>
          </div>
          <div className="text-xs text-[var(--color-ink-muted)] mb-2">{court.decision.proposerName} · {court.decision.proposerOffice}</div>
          <p className="text-sm text-[var(--color-ink-soft)] leading-relaxed mb-4">{court.decision.detail}</p>
          {court.resolved && court.resolutionNote && (
            <p className="text-sm text-[var(--color-jade)] leading-relaxed mb-4 border-l-2 border-[var(--color-jade)] pl-3">钦定：{court.resolutionNote}</p>
          )}
          {!court.resolved && (
            <div className="flex flex-wrap gap-2">
              {court.decision.directChoices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onDecision(c.id)}
                  title={c.hint}
                  className="px-3 py-2 text-xs border border-[rgba(31,28,24,0.25)] bg-[var(--color-paper-bright)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]"
                >
                  {c.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onDecision('debate_it')}
                className="px-3 py-2 text-xs border border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper-bright)] hover:opacity-90"
              >
                发起廷议问众臣
              </button>
            </div>
          )}
        </div>

        {/* 朝班公问殿后：先择题再点官员，按题折叠对照；旧档回退 opinions */}
        {court.attendees && court.attendees.length > 0 && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">宣政殿朝班 · 列席百官</div>
              <div className="text-[10px] text-[var(--color-ink-muted)]">
                {court.resolved
                  ? '朝会已定夺，公问已闭；已问记录可展开回看。'
                  : court.courtQa
                    ? '先择一题再点姓名下「问」：每人一场一题、全场至多六问。公开奏对仅供揣摩朝堂风向，不写卷宗'
                    : '点姓名下「问」可询其对当前待定夺事的立场（旧档问答）'}
              </div>
            </div>

            {appraisalPolicyLine && (
              <div className="text-[11px] text-[var(--color-ink-soft)] bg-[var(--color-paper)] border border-[var(--color-paper-deep)] p-2 mb-3">
                {appraisalPolicyLine}
              </div>
            )}

            {court.courtQa && (
              <div className="flex flex-wrap items-center gap-1.5 mb-3 p-2 bg-[var(--color-paper)] border border-[var(--color-paper-deep)]">
                <span className="text-[10px] text-[var(--color-ink-muted)] mr-1">择题</span>
                {COURT_QUESTIONS.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    title={court.resolved ? '朝会已定夺，公问已闭' : q.hint}
                    disabled={court.resolved}
                    onClick={() => setSelectedQuestion(q.id)}
                    className={`px-2 py-1 text-[10px] border ${court.resolved
                      ? 'border-[rgba(31,28,24,0.12)] text-[var(--color-ink-muted)] opacity-60 cursor-not-allowed'
                      : selectedQuestion === q.id
                        ? 'border-[var(--color-cinnabar)] bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]'
                        : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)]'}`}
                  >
                    {q.label}
                  </button>
                ))}
                <span className="ml-auto text-[10px] text-[var(--color-ink-muted)]">已问 {(court.askedIds ?? []).length}/6</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[280px] overflow-y-auto pr-1">
              {court.attendees.map((a, i) => {
                const sanshiTitle = a.honoraryTitle
                  ?? (/^(太尉|司徒|司空)$/.test(a.officeLabel) && (!a.officeId || a.officeId === 'shangshuling') ? a.officeLabel : undefined);
                const portrait = sanshiTitle
                  ? getSanshiPortrait(sanshiTitle)
                  : a.officeId?.startsWith('dao:') && a.officeId.endsWith(':transport')
                  ? getOfficePortrait(a.officeId)
                  : a.group === 'central'
                  ? getOfficePortrait(a.officeId ?? '')
                  : a.group === 'jingji'
                  ? getJingjiPortrait(a.officeLabel.includes('防御') || a.officeLabel.includes('钤辖') || a.officeLabel.includes('武') ? 'military' : 'civil')
                  : getLocalOfficePortrait(a.officeLabel, a.countyType);
                const key = `${a.name}_${a.group}`;
                const askedIds = court.askedIds ?? [];
                const asked = askedIds.some((id) => id === key || id.startsWith(`${key}:`));
                const canAsk = !court.courtQa || !!court.courtQa[`${key}:${selectedQuestion}`];
                const disabled = court.resolved || asked || askedIds.length >= 6;
                return (
                  <PersonCard
                    key={`${a.name}_${i}`}
                    layout="row"
                    compact
                    tone="paper"
                    portraitSrc={portrait}
                    portraitAlt={a.name}
                    title={`${a.officeLabel}${a.group === 'jingji' ? '（京畿/京兆府·常朝）' : a.group === 'audit' ? '（本季述职）' : ''}`}
                    name={a.name}
                    role={a.officeLabel}
                    meta={a.group === 'jingji' ? '京畿/京兆府·常朝' : a.group === 'audit' ? '本季述职' : undefined}
                    actions={onAsk && canAsk ? (
                      <button
                        type="button"
                        title={court.resolved ? '朝会已定夺，公问已闭' : undefined}
                        disabled={disabled}
                        onClick={() => onAsk(key, selectedQuestion)}
                        className={`btn-base btn-sm ${disabled ? 'btn-secondary' : 'btn-accent'}`}
                      >
                        {court.resolved ? '已闭' : asked ? '已问' : askedIds.length >= 6 ? '额满' : '问'}
                      </button>
                    ) : undefined}
                  />
                );
              })}
            </div>

            {court.courtQa && (court.askedIds ?? []).length > 0 && (
              <div className="mt-2 border-t border-[var(--color-paper-deep)] pt-2">
                <div className="text-[10px] text-[var(--color-ink-muted)] mb-1.5">朝班公问 · 按题对照</div>
                <div className="space-y-1.5">
                  {COURT_QUESTIONS.map((q) => {
                    const entries = (court.askedIds ?? [])
                      .map((id) => court.courtQa?.[id])
                      .filter((e): e is CourtQaEntry => !!e && e.questionId === q.id);
                    if (entries.length === 0) return null;
                    return (
                      <details key={q.id} className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed bg-[var(--color-paper)] p-2 border border-[var(--color-paper-deep)]">
                        <summary className="cursor-pointer list-none hover:text-[var(--color-cinnabar)]">
                          <span className="font-semibold text-[var(--color-ink)]">{q.label}</span>
                          <span className="text-[var(--color-ink-muted)]"> · {entries.length} 人 · 阅详 ▾</span>
                        </summary>
                        <div className="mt-1 pt-1 border-t border-[var(--color-paper-deep)] space-y-1.5">
                          {entries.map((e) => (
                            <div key={`${e.attendeeKey}:${e.questionId}`} className="pl-2 border-l-2 border-[var(--color-paper-deep)] whitespace-pre-line">
                              {e.text}
                            </div>
                          ))}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </div>
            )}

            {!court.courtQa && court.askedIds && court.askedIds.length > 0 && (
              <div className="mt-2 space-y-1.5 border-t border-[var(--color-paper-deep)] pt-2">
                {court.askedIds.map((key) => {
                  const full = court.opinions?.[key];
                  if (!full) return null;
                  // 摘要只取姓名与立场一句，全文折叠留档。
                  const m = full.match(/^(.+?)奏对：.*?臣以为(.+?)[。；;！？]/);
                  const brief = m ? `${m[1]}：${m[2]}。` : `${full.split(/[。；;]/)[0]}。`;
                  return (
                    <details key={key} className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed bg-[var(--color-paper)] p-2 border-l-2 border-[var(--color-cinnabar)]">
                      <summary className="cursor-pointer list-none hover:text-[var(--color-cinnabar)]">
                        {brief} <span className="text-[var(--color-ink-muted)]">· 阅详 ▾</span>
                      </summary>
                      <div className="mt-1 pt-1 border-t border-[var(--color-paper-deep)] whitespace-pre-line">{full}</div>
                    </details>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
