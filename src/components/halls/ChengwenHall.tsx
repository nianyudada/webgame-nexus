import React, { useState } from 'react';
import { Landmark } from 'lucide-react';
import { getLocalOfficePortrait } from '../../core/data/portraits';
import { PersonCard } from '../PersonCard';
import { HallSection } from '../HallSection';
import { GameState, SummonQuestionId } from '../../core/types/game';
import { prefectureIdForAudit } from '../../core/engine/localLedger';
import { exchangeHasPublicIssue, stripPersonalityAside } from '../../core/engine/summonDialogue';
import { displayOfficeText } from '../../core/engine/officeLabel';
import { getOfficialQuestionDoubts, getCountyQuestionDoubts } from '../../core/engine/dossierView';
import {
  DEFAULT_QUESTION_PRESET,
  QUESTION_PRESETS,
  QuestionPresetId,
  orderQuestionsByPreset,
  sortQuestionPool,
} from '../../core/engine/summonQuestionPresets';
import { PersonNameLink } from '../PersonNameLink';

interface ChengwenHallProps {
  state: GameState;
  /** 述职问询（可含上下级私问） */
  onQuestionAudit: (auditId: string, questions: SummonQuestionId[]) => void;
  /** 县级官卷宗（知县/寨主/堡监押不在 officials 字典，走专用抽屉） */
  onInspectCounty?: (countyId: string) => void;
  /** v0.35：府州军台账（汇总下辖县寨堡） */
  onInspectPrefecture?: (prefectureId: string) => void;
  /** v0.35：道台账（汇总全部辖区，含府一级与县一级） */
  onInspectDao?: (daoId: string) => void;
  /** 2026-12-04：述职官与问对涉及人物可点卷宗（县级官仍走 onInspectCounty） */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  /** 2026-12-03：问出疑点后遣使覆核（兑现"疑点转紫宸殿核查"承诺） */
  onInvestigateCounty?: (countyId: string, method: 'yushi' | 'zhongshi') => void;
  /** 2026-12-03：一条问答改为宣付外朝（留中→公开，影响派系与声望） */
  onPublishExchange?: (auditId: string, exchangeIndex: number) => void;
  /** 2026-12-03：传被评者当殿对质 */
  onConfrontExchange?: (auditId: string, exchangeIndex: number, targetName: string) => void;
}

const BASE_QUESTIONS: { id: SummonQuestionId; label: string }[] = [
  { id: 'duty', label: '问职掌近况' },
  { id: 'advice', label: '问施政建议' },
  // 上/同/下三层合并为一问：一次回答在任的上官、同级与下属，无则跳过
  { id: 'peer', label: '问其同僚（上下同僚）' },
];
/** 2026-12-03 地方专题问：依据当前道的情势动态给出针对性题目标签 */
const TOPIC_QUESTIONS: { id: SummonQuestionId; baseLabel: string }[] = [
  { id: 'grain', baseLabel: '问钱粮积欠' },
  { id: 'bandits', baseLabel: '问盗贼治安' },
  { id: 'people', baseLabel: '问民情流徙' },
  { id: 'border', baseLabel: '问边情备战' },
];

/** 按当前道真实数据给专题问加上局势侧重点，避免"只能问对、答案套话" */
function topicLabel(id: SummonQuestionId, a: { daoId: string; isFrontier: boolean }, state: GameState): string {
  if (id === 'border' && !a.isFrontier) return '';
  const counties = Object.values(state.counties).filter((c) => c.daoId === a.daoId);
  const arrears = counties.reduce((s, c) => s + (c.taxArrears ?? 0), 0);
  const security = counties.length ? counties.reduce((s, c) => s + (c.security ?? 60), 0) / counties.length : 60;
  const refugees = counties.reduce((s, c) => s + (c.refugees ?? 0), 0);
  if (id === 'grain') return arrears > 80000 ? '问钱粮积欠（积欠相仍）' : '问钱粮积欠（输将如额）';
  if (id === 'bandits') return security < 45 ? '问盗贼治安（盗案频仍）' : '问盗贼治安（地方尚安）';
  if (id === 'people') return refugees > 60 ? '问民情流徙（流民渐集）' : '问民情流徙（民情粗安）';
  if (id === 'border') {
    const f = a.daoId === 'shuofang' ? state.frontiers.beidi : a.daoId === 'hanning' ? state.frontiers.xirong : state.frontiers.nanman;
    return f ? `问边情备战（${f.threatLabels[f.threatLevel - 1]}）` : '问边情备战';
  }
  return '';
}

function optionsForAudit(
  a: { daoId: string; isFrontier: boolean; officialId?: string; countyId?: string },
  state: GameState,
): { id: SummonQuestionId; label: string }[] {
  const topics = TOPIC_QUESTIONS.map((t) => {
    const label = topicLabel(t.id, a, state);
    return label ? { id: t.id, label } : null;
  }).filter(Boolean) as { id: SummonQuestionId; label: string }[];
  const base = [...BASE_QUESTIONS, ...topics];
  // 2026-12-09 P3：卷宗已有问对疑点时才追加"问本季疑点"题，旧档无疑点不出现。
  const doubts = a.officialId
    ? getOfficialQuestionDoubts(state, a.officialId)
    : a.countyId ? getCountyQuestionDoubts(state, a.countyId) : [];
  if (doubts.length) {
    base.push({ id: 'doubt', label: `问本季疑点（${doubts[0].text.slice(0, 12)}${doubts[0].text.length > 12 ? '…' : ''}）` });
  }
  return base;
}

/** 按预设重排述职官题单；只改顺序，不改题目本身。 */
function orderedAuditOptions(
  a: { daoId: string; isFrontier: boolean; officialId?: string; countyId?: string },
  state: GameState,
  presetId: QuestionPresetId,
): { id: SummonQuestionId; label: string }[] {
  const base = optionsForAudit(a, state);
  const byId = new Map(base.map((q) => [q.id, q]));
  return sortQuestionPool(base.map((q) => q.id), presetId)
    .map((id) => byId.get(id))
    .filter((q): q is { id: SummonQuestionId; label: string } => Boolean(q));
}

/**
 * 澄闻殿（西列前列·考与问，2026-11-21 按宫城文档新设）
 * 接见回京述职的地方官员，一问一答，不设朝会。
 * 官员在此所言比奏章近实情，亦更会藏私；疑点可转紫宸殿遣御史或中使核查。
 */
export const ChengwenHall: React.FC<ChengwenHallProps> = ({
  state, onQuestionAudit, onInspectCounty, onInspectPrefecture, onInspectDao, onInspectOfficial, onInspectPersonage, onInvestigateCounty, onPublishExchange, onConfrontExchange,
}) => {
  const inspectors = { onInspectOfficial, onInspectPersonage, onInspectCounty };
  const [questionsByAudit, setQuestionsByAudit] = useState<Record<string, SummonQuestionId[]>>({});
  const [presetByAudit, setPresetByAudit] = useState<Record<string, QuestionPresetId>>({});
  // 每官每季最多问 4 题（放宽原三问锁，专题问才有机会问到）
  const QUESTION_LIMIT = 4;
  const audits = state.currentAudits ?? [];
  // 未问过的题才允许勾选；已问过的不可重复问
  const getAsked = (id: string): SummonQuestionId[] =>
    audits.find((a) => a.id === id)?.askedQuestions ?? [];
  /** v0.35：默认预选满四题，边地官员默认把「问边情备战」选上 */
  const defaultQuestionsForAudit = (a: { id: string; daoId: string; isFrontier: boolean }): SummonQuestionId[] => {
    const available = optionsForAudit(a, state).map((q) => q.id);
    const wanted: SummonQuestionId[] = a.isFrontier
      ? ['duty', 'advice', 'border', 'peer']
      : ['duty', 'advice', 'peer', 'grain'];
    return wanted.filter((q) => available.includes(q)).slice(0, QUESTION_LIMIT);
  };
  const getQuestions = (id: string): SummonQuestionId[] => {
    const asked = getAsked(id);
    const audit = audits.find((a) => a.id === id);
    const picked = questionsByAudit[id] ?? (audit ? defaultQuestionsForAudit(audit) : ['duty', 'advice', 'peer']);
    return picked.filter((q) => !asked.includes(q));
  };
  const toggleQuestion = (auditId: string, q: SummonQuestionId) => {
    if (getAsked(auditId).includes(q)) return;
    setQuestionsByAudit((prev) => {
      const asked = getAsked(auditId);
      const audit = audits.find((a) => a.id === auditId);
      const fallback = audit ? defaultQuestionsForAudit(audit) : ['duty', 'advice', 'peer'];
      const cur = (prev[auditId] ?? fallback).filter((x) => !asked.includes(x));
      if (cur.includes(q)) return { ...prev, [auditId]: cur.filter((x) => x !== q) };
      if (cur.length >= QUESTION_LIMIT) return prev;
      return { ...prev, [auditId]: [...cur, q] };
    });
  };
  const applyQuestionPreset = (audit: { id: string; daoId: string; isFrontier: boolean }, presetId: QuestionPresetId) => {
    setPresetByAudit((prev) => ({ ...prev, [audit.id]: presetId }));
    const pool = optionsForAudit(audit, state).map((q) => q.id);
    setQuestionsByAudit((prev) => ({
      ...prev,
      [audit.id]: orderQuestionsByPreset(pool, presetId, getAsked(audit.id), QUESTION_LIMIT),
    }));
  };

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：问对规制（置顶，便于初入殿即了解规则） ═══ */}
      <section
        id="chengwen-rules-section"
        aria-labelledby="chengwen-rules-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="chengwen-rules-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              问对规制
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              接见范围 · 留中宣付 · 疑点覆核
            </span>
          </div>
        </div>

        <HallSection
          zone="display"
          title="澄闻殿问对规制"
        >
          <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
            非京官一律于此殿接见：含本季轮番述职官与降旨宣召抵京者（宣召不占三名名额），中央官与京畿道文武长官在紫宸殿召见。此处不设朝会、无起居注在侧，
            可问其<strong className="text-[var(--color-ink)]">本职近况</strong>、<strong className="text-[var(--color-ink)]">施政建议</strong>、
            <strong className="text-[var(--color-ink)]">钱粮／盗贼／民情／边情</strong>诸事，亦可问其对<strong className="text-[var(--color-ink)]">上官、同僚、下属</strong>的据实短评。
            专题所答依本道真实情势而定，疑点入卷宗可供查考。问答可<strong className="text-[var(--color-ink)]">留中</strong>（皇帝独知）或<strong className="text-[var(--color-ink)]">宣付外朝</strong>（载入朝议、影响派系与声望）；问同僚若涉本季述职者，可<strong className="text-[var(--color-ink)]">传其对质</strong>，两说互异则记疑点入卷宗。问出疑点可转紫宸殿遣御史或中使核查。每季限问四题。
          </p>
        </HallSection>
      </section>

      {/* ═══ 第二部分：述职问对（本季轮番述职与宣召抵京） ═══ */}
      <section aria-labelledby="chengwen-audits-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="chengwen-audits-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              述职问对
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              轮番述职 · 宣召抵京 · 当殿问对
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">
              本季待问 {audits.length} 员
            </span>
          </div>
        </div>

        <HallSection
        zone="action"
        title="本季地方官述职与宣召抵京 · 澄闻殿问对"
        icon={<Landmark className="w-4 h-4 text-[var(--color-cinnabar)]" />}
        right={
          <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
            本季待问 {audits.length} 员
          </span>
        }
      >
        {audits.length === 0 ? (
          <div className="py-6 text-center">
            <Landmark className="w-6 h-6 mx-auto text-[var(--color-ink-muted)] mb-2" />
            <div className="font-serif text-base font-semibold text-[var(--color-ink)]">本季尚无述职官员</div>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1">
              换季后，道、府州军、县寨堡三级长官将循例回京述职。
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {audits.map((a) => {
              const asked = getAsked(a.id);
              const askedCount = asked.length;
              return (
                <PersonCard
                  key={a.id}
                  layout="row"
                  portraitSize="md"
                  tone={a.isSummoned ? 'accent' : 'paper'}
                  portraitSrc={getLocalOfficePortrait(a.officeLabel, a.countyType)}
                  portraitAlt={`${a.officialName}官服像`}
                  portraitTitle={displayOfficeText(state, a.officeLabel)}
                  name={
                    <PersonNameLink state={state} name={a.officialName} preferredId={a.stableKey ?? a.officialId} inspectors={inspectors} />
                  }
                  role={<span className="text-[var(--color-cinnabar)]">{displayOfficeText(state, a.officeLabel)}</span>}
                  status={
                    a.isSummoned ? (
                      <span className="text-[var(--color-ochre)] font-medium">宣召抵京</span>
                    ) : undefined
                  }
                  meta={`${a.level}级述职 · ${a.daoName}${a.countyType === '寨' || a.countyType === '堡' ? ' · 勋贵武职' : ''}${a.isSummoned ? ' · 不占名额' : ''}`}
                  details={
                    a.isFrontier ? (
                      <span className="text-[var(--color-ochre)]">{a.borderNote}</span>
                    ) : undefined
                  }
                  body={
                    <div className="space-y-2.5">
                      <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed font-mono tabular-nums">
                        问对进度 {askedCount}/{QUESTION_LIMIT} 题（每季上限）{askedCount < QUESTION_LIMIT ? ' · 可继续追问未问之题' : ' · 已问满'}
                      </p>
                      {a.dialogue && a.dialogue.length > 0 ? (
                        a.dialogue.map((d, i) => {
                          const peers = audits.filter(
                            (p) => p.id !== a.id && d.targetName?.includes(p.officialName)
                              && !(a.confrontedTargets ?? []).includes(p.officialName),
                          );
                          return (
                            <div key={i} className="text-xs bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] p-3 leading-relaxed">
                              <div className="flex items-baseline justify-between gap-2 mb-1">
                                <div className="font-serif font-semibold text-[var(--color-ink)]">
                                  上问：{d.questionLabel}{d.targetName ? <>（<PersonNameLink state={state} name={d.targetName} inspectors={inspectors} />）</> : ''}
                                </div>
                                <span className={`text-[10px] whitespace-nowrap ${d.disposition === 'published' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'}`}>
                                  {d.disposition === 'published' ? '宣付外朝' : '留中'}
                                </span>
                              </div>
                              <p className="text-[var(--color-ink-soft)]">{stripPersonalityAside(d.answer)}</p>
                              {d.intel && (
                                <p className="mt-2 text-[11px] text-[var(--color-indigo-ink)] bg-[rgba(47,72,88,0.04)] border border-[rgba(47,72,88,0.24)] p-2">
                                  密档摘记：{d.intel.text}{d.intel.reliability ? ` · 可靠度：${d.intel.reliability}` : ''}
                                </p>
                              )}
                              {d.confrontation && (
                                <div className="mt-2 p-2.5 border border-[rgba(154,99,36,0.3)] bg-[var(--color-paper-muted)] space-y-1">
                                  <p className="text-[var(--color-ink-soft)]">{stripPersonalityAside(d.confrontation.challengerAnswer)}</p>
                                  <p className={`text-[11px] ${d.confrontation.verdict === 'disputed' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
                                    {d.confrontation.summary}
                                  </p>
                                </div>
                              )}
                              <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {d.disposition !== 'published' && onPublishExchange && exchangeHasPublicIssue(d) && (
                                  <button
                                    type="button"
                                    onClick={() => onPublishExchange(a.id, i)}
                                    className="btn-base btn-secondary btn-sm"
                                  >
                                    宣付外朝 ›
                                  </button>
                                )}
                                {d.questionId === 'peer' && onConfrontExchange && peers.map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => onConfrontExchange(a.id, i, p.officialName)}
                                    className="btn-base btn-accent btn-sm"
                                  >
                                    传{p.officialName}对质 ›
                                  </button>
                                ))}
                                {a.countyId && onInvestigateCounty && i === 0 && !state.counties[a.countyId]?.underInvestigation && (
                                  <button
                                    type="button"
                                    onClick={() => onInvestigateCounty(a.countyId!, 'yushi')}
                                    className="btn-base btn-accent btn-sm"
                                  >
                                    疑点覆核 · 遣巡按御史 ›
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
                          地方官于此殿接见，可问其职掌、施政，亦可问其同僚（上官、同级、下属并为一问）。
                        </p>
                      )}
                      {!a.questioned && (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[10px] text-[var(--color-ink-muted)]">问询预设</span>
                            {QUESTION_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                title={preset.hint}
                                onClick={() => applyQuestionPreset(a, preset.id)}
                                className={`text-[10px] px-1.5 py-0.5 border transition-colors ${
                                  (presetByAudit[a.id] ?? DEFAULT_QUESTION_PRESET) === preset.id
                                    ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] font-semibold'
                                    : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {orderedAuditOptions(a, state, presetByAudit[a.id] ?? DEFAULT_QUESTION_PRESET).map((q) => {
                              const isAsked = asked.includes(q.id);
                              const on = getQuestions(a.id).includes(q.id);
                              return (
                                <button
                                  key={q.id}
                                  type="button"
                                  disabled={isAsked}
                                  onClick={() => toggleQuestion(a.id, q.id)}
                                  className={`text-[11px] px-2 py-1 border transition-colors ${
                                    isAsked
                                      ? 'border-[rgba(31,28,24,0.12)] text-[var(--color-ink-muted)] opacity-50 cursor-not-allowed line-through'
                                      : on
                                      ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] font-medium'
                                      : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                                  }`}
                                >
                                  {isAsked ? `${q.label}·已问` : q.label}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  }
                  actionsAlign="start"
                  actionsClassName="sm:flex-col sm:items-stretch sm:justify-center sm:w-44"
                  actions={
                    <>
                      {a.level === '县' && a.countyId && onInspectCounty && (
                        <button
                          type="button"
                          onClick={() => onInspectCounty(a.countyId!)}
                          className="btn-base btn-secondary btn-sm flex-1 sm:flex-none"
                          title="查看本县县况台账（人物卷宗请点上方姓名）"
                        >
                          查看本县县况 ›
                        </button>
                      )}
                      {a.level === '府' && onInspectPrefecture && prefectureIdForAudit(state, a.officialId) && (
                        <button
                          type="button"
                          onClick={() => onInspectPrefecture(prefectureIdForAudit(state, a.officialId)!)}
                          className="btn-base btn-secondary btn-sm flex-1 sm:flex-none"
                          title="查看本府州军台账（汇总下辖县寨堡县况）"
                        >
                          查看本{state.prefectures[prefectureIdForAudit(state, a.officialId)!]?.type ?? '府'}台账 ›
                        </button>
                      )}
                      {a.level === '道' && onInspectDao && (
                        <button
                          type="button"
                          onClick={() => onInspectDao(a.daoId)}
                          className="btn-base btn-secondary btn-sm flex-1 sm:flex-none"
                          title="查看本道台账（汇总全部府州军与县寨堡）"
                        >
                          查看本道台账 ›
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={a.questioned || getQuestions(a.id).length === 0}
                        onClick={() => onQuestionAudit(a.id, getQuestions(a.id))}
                        className="btn-base btn-primary btn-sm flex-1 sm:flex-none"
                      >
                        {a.questioned ? '已问对（本季问毕）' : '召见问对'}
                      </button>
                    </>
                  }
                />
              );
            })}
          </div>
        )}
      </HallSection>
      </section>
    </div>
  );
};
