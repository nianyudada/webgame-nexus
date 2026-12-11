import React, { useMemo, useState } from 'react';
import { Eye, Search, UserCheck, ScrollText, Shield, MessageSquare } from 'lucide-react';
import { MemorialDesk } from './MemorialDesk';
import { PersonNameLink } from '../PersonNameLink';
import { ArchiveInspectors } from '../../engine/personArchiveRef';
import { MemoTarget } from '../../engine/memoNotes';
import { MemoBadge } from '../MemoBadge';
import { CENTRAL_OFFICES, FACTION_META } from '../../data/staticData';
import { isXuanzhengMemorial } from '../../data/memorialRouting';
import { LETTER_SECTIONS } from '../../data/tutorialText';
import { getStatRange, getFactionHint, stripPersonalityAside } from '../../engine/summonDialogue';
import { resolveLevel } from '../../engine/officialRelations';
import { recentAuditNote } from '../../engine/auditSystem';
import { formatSilver } from '../../engine/economyScale';
import { hasOfficialQuestionDoubt } from '../../engine/dossierView';
import {
  DEFAULT_QUESTION_PRESET,
  QUESTION_PRESETS,
  QuestionPresetId,
  orderQuestionsByPreset,
  sortQuestionPool,
} from '../../engine/summonQuestionPresets';
import {
  CentralOfficeId,
  DaoId,
  FactionId,
  GameState,
  Memorial,
  SummonQuestionId,
} from '../../types/game';

const isZichenMemorial = (m: Memorial): boolean => !isXuanzhengMemorial(m);

interface LocalAudienceTarget {
  stableKey: string;
  name: string;
  officeLabel: string;
  daoId: DaoId;
  daoName: string;
  level: '道' | '府' | '县';
  pfId?: string;
  countyId?: string;
  countyType?: '县' | '寨' | '堡';
}

interface ZichenHallProps {
  state: GameState;
  onResolveInvestigation: (
    caseId: string,
    action: 'approve' | 'reject' | 'arrest_and_blame' | 'monitor_approve' | 'dismiss_incumbent' | 'confiscate_incumbent' | 'close_case'
  ) => void;
  /** 召见：可带问题清单（紫宸殿内廷可问私密人事；不传则默认本职+建议两问） */
  onSummonOfficial: (officialId: string, questions?: SummonQuestionId[]) => void;
  onInspectOffice: (officeId: string) => void;
  /** 2026-12-04：召见名单、宣召候选、内廷官职现任姓名可点卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectCounty?: (countyId: string) => void;
  onInspectEmperor?: () => void;
  onResolveMemorial: (memorialId: string, choiceId: string, amount?: number) => void;
  /** 内侍都知：发奏折于三省议处 */
  onReferCouncil: (memorialId: string) => void;
  /** 荐举折内直接发起「驳罢举荐」廷议 */
  onConveneTuitui?: (memorialId: string) => void;
  /** 内侍都知：宣召地方官进京面圣（本季降旨、下季到京） */
  onOrderAudience: (payload: {
    stableKey: string; name: string; officeLabel: string;
    daoId: DaoId; daoName: string; countyType?: '县' | '寨' | '堡';
  }) => void;
  /** 2026-12-03 召对宣付外朝（留中→公开，按澄闻殿同款结算） */
  onPublishSummonExchange?: (officialId: string, exchangeIndex: number) => void;
  /** 2026-12-05：召见名单「隐去无疑点官员」开关 */
  onToggleHideNoDoubt?: (value: boolean) => void;
  /** 2026-12-05 御览备忘角标：五派朝堂态势逐派可批注 */
  onOpenMemo?: (target: MemoTarget) => void;
}

const EUNUCH_OFFICES: CentralOfficeId[] = [
  'bingbi_taijian',
  'jianjun_dugong',
  'suwei_taijian',
  'xuncha_zhongshi',
];

const QUESTION_OPTIONS: { id: SummonQuestionId; label: string; private: boolean }[] = [
  { id: 'duty', label: '问职掌近况', private: false },
  { id: 'advice', label: '问施政建议', private: false },
  // 上/同/下三层合并为一问：一次回答在任的上官、同级与下属，无则跳过
  { id: 'peer', label: '问其同僚（上下同僚）', private: true },
  // 2026-12-03 中央官专题问：按全局真实数据作答，与澄闻殿地方专题问错位设计
  { id: 'treasury', label: '问财用出纳', private: false },
  { id: 'border', label: '问边备军政', private: false },
  { id: 'personnel', label: '问铨政吏治', private: false },
  { id: 'justice', label: '问刑狱讼事', private: false },
];

export const ZichenHall: React.FC<ZichenHallProps> = ({
  state,
  onResolveInvestigation,
  onSummonOfficial,
  onInspectOffice,
  onInspectOfficial,
  onInspectPersonage,
  onInspectCounty,
  onInspectEmperor,
  onResolveMemorial,
  onReferCouncil,
  onConveneTuitui,
  onOrderAudience,
  onPublishSummonExchange,
  onToggleHideNoDoubt,
  onOpenMemo,
}) => {
  const inspectors: ArchiveInspectors = { onInspectOfficial, onInspectPersonage, onInspectCounty, onInspectEmperor };
  const [subTab, setSubTab] = useState<'memorials' | 'cases' | 'winds' | 'summon' | 'audience' | 'letter' | 'eunuchs'>('memorials');
  const activeCases = useMemo(() => state.investigations.filter((i) => i.status !== 'closed'), [state.investigations]);
  const closedCases = useMemo(() => state.investigations.filter((i) => i.status === 'closed').slice(0, 15), [state.investigations]);
  // 紫宸殿只召见中央官与京畿道文武长官；地方官一律在澄闻殿接见。
  const activeOfficials = useMemo(
    () =>
      Object.values(state.officials)
        .filter((o) => {
          if (o.status !== 'active') return false;
          const { level, daoId } = resolveLevel(o, state);
          return level === 'central' || (level === 'dao' && daoId === 'jingji');
        })
        .sort((a, b) => a.intelLevel - b.intelLevel),
    [state],
  );
  const [selectedOffId, setSelectedOffId] = useState<string | null>(null);
  const [offFactionFilter, setOffFactionFilter] = useState<FactionId | ''>('');
  const [offNameQuery, setOffNameQuery] = useState('');
  const [questions, setQuestions] = useState<SummonQuestionId[]>(['duty', 'advice']);
  const [questionPreset, setQuestionPreset] = useState<QuestionPresetId>(DEFAULT_QUESTION_PRESET);
  /** 宣召面圣三级筛选：道 → 州/府/军 → 县/寨/堡；可停在任意一级 */
  const [audDao, setAudDao] = useState<DaoId | ''>('');
  const [audPf, setAudPf] = useState<string | ''>('');
  const [audCounty, setAudCounty] = useState<string | ''>('');

  const localOfficials = useMemo<LocalAudienceTarget[]>(() => {
    if (subTab !== 'audience') return [];
    const locals: LocalAudienceTarget[] = [];
    (Object.keys(state.daos) as DaoId[]).forEach((did) => {
      const dao = state.daos[did];
      [dao.civilOfficeId, dao.militaryOfficeId, dao.expeditionOfficeId].forEach((oid) => {
        if (!oid) return;
        const hid = state.localOffices[oid]?.holderId;
        const off = hid ? state.officials[hid] : undefined;
        if (off && off.status === 'active') {
          locals.push({ stableKey: off.id, name: off.name, officeLabel: off.officeLabel || `${dao.name}主官`, daoId: did, daoName: dao.name, level: '道' });
        }
      });
      Object.values(state.prefectures).filter((p) => p.daoId === did).forEach((p) => {
        [p.governorOfficeId, p.militaryOfficeId].forEach((oid) => {
          if (!oid) return;
          const hid = state.localOffices[oid]?.holderId;
          const off = hid ? state.officials[hid] : undefined;
          if (off && off.status === 'active') {
            locals.push({ stableKey: off.id, name: off.name, officeLabel: off.officeLabel || `${p.name}长官`, daoId: did, daoName: dao.name, level: '府', pfId: p.id });
          }
        });
      });
      Object.values(state.counties).filter((c) => c.daoId === did && c.magistrateId && c.magistrateName).forEach((c) => {
        const magTitle = c.type === '寨' ? '寨主' : c.type === '堡' ? '堡监押' : '知县';
        locals.push({ stableKey: c.magistrateId!, name: c.magistrateName!, officeLabel: `${c.name}${magTitle}`, daoId: did, daoName: dao.name, level: '县', pfId: c.prefectureId, countyId: c.id, countyType: c.type });
      });
    });
    return locals;
  }, [subTab, state.daos, state.localOffices, state.officials, state.prefectures, state.counties]);

  const factionKeys: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'];

  const toggleQuestion = (id: SummonQuestionId) => {
    setQuestions((prev) => prev.includes(id) ? prev.filter((q) => q !== id) : [...prev, id]);
  };

  const questionPool = QUESTION_OPTIONS.map((q) => q.id);
  const orderedQuestionOptions = sortQuestionPool(questionPool, questionPreset)
    .map((id) => QUESTION_OPTIONS.find((q) => q.id === id))
    .filter((q): q is (typeof QUESTION_OPTIONS)[number] => Boolean(q));
  const applyQuestionPreset = (id: QuestionPresetId) => {
    setQuestionPreset(id);
    setQuestions(orderQuestionsByPreset(questionPool, id));
  };

  const selectedOff = selectedOffId ? state.officials[selectedOffId] : undefined;
  const selectedRecord = selectedOffId ? state.summons?.[selectedOffId] : undefined;

  const TABS = [
    ['memorials', `内廷批折（${state.memorials.filter((m) => !m.resolved && !isXuanzhengMemorial(m)).length}）`],
    ['cases', `核查事务（${activeCases.length}）`],
    ['winds', '派系风闻密报'],
    ['summon', '单独召见朝臣'],
    ['audience', '宣召面圣'],
    ['letter', '先帝遗诏'],
    ['eunuchs', '内廷宦官官职'],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">紫宸殿</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            内廷独断 · 无外臣无起居注：常折密奏 · 密折核查 · 单独召见 · 先帝遗诏
          </p>
        </div>
        <div className="tab-bar">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`tab-item ${subTab === id ? 'tab-item-active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'memorials' && (
        <div className="space-y-4">
          <div className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
            人不在殿，只递折子：该准该驳、该赏该罚，不必再议，于此直接落笔。军国急事与须面议的奏事（谥号、立后、战争、灾异等）在宣政殿；此处只接常折、密折与内廷私事。
          </div>
          <MemorialDesk
            state={state}
            filter={isZichenMemorial}
            onResolveMemorial={onResolveMemorial}
            onInspectOffice={onInspectOffice}
            onInspectOfficial={onInspectOfficial}
            onInspectPersonage={onInspectPersonage}
            onInspectCounty={onInspectCounty}
            onInspectEmperor={onInspectEmperor}
            onReferCouncil={onReferCouncil}
            onConveneTuitui={onConveneTuitui}
          />
        </div>
      )}

      {subTab === 'cases' && (
        <div className="space-y-5">
          {activeCases.length === 0 ? (
            <div className="p-8 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-center">
              <Search className="w-6 h-6 mx-auto text-[var(--color-ink-muted)] mb-2" />
              <div className="font-serif text-base font-semibold text-[var(--color-ink)]">当前无在办核查案</div>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                可在宣政殿审阅县官举荐折时遣使核查、于司农寺百县账册中对税源异常县发起密查，或于澄闻殿问出疑点后遣巡按御史覆核。
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {activeCases.map((inv) => {
                const resLabel =
                  inv.resultType === 'corrupt' ? '查实贪墨劣迹'
                    : inv.resultType === 'nepotism' ? '查实结党请托'
                    : inv.resultType === 'obstructed' ? '地方抗查/套话'
                    : inv.resultType === 'public_only' ? '当季乡评（未涉隐案）'
                    : inv.resultType === 'clean' ? '查无实据'
                    : '在途核查中';
                return (
                  <div key={inv.id} className="p-5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.16)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-serif font-bold text-base text-[var(--color-ink)]">{inv.title}</div>
                      <div className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                        {inv.type === 'zhongshi' ? '巡察中使（密折）' : '巡按御史（明文）'} · 已耗银 {formatSilver(inv.silverSpent)} · 预计第 {inv.dueTurn} 季回报 · 状态：
                        <span className={inv.resultType === 'corrupt' ? 'text-[var(--color-cinnabar)] font-semibold' : 'text-[var(--color-ink)]'}>{resLabel}</span>
                      </div>
                    </div>
                    {inv.status === 'in_progress' ? (
                      <p className="text-sm text-[var(--color-ink-soft)]">
                        差遣尚在途中核查家世、田产与乡评，请于下季回紫宸殿查阅奏报并作最终裁决。期间该县由属官暂署。
                      </p>
                    ) : (
                      <>
                        <p className="text-sm text-[var(--color-ink)] leading-relaxed bg-[var(--color-paper)] p-3.5 border border-[rgba(31,28,24,0.1)]">{inv.reportText}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {inv.targetKind === 'candidate' ? (
                            <>
                              <button type="button" onClick={() => onResolveInvestigation(inv.id, 'approve')} className="btn-base btn-accent btn-sm">准奏授任</button>
                              <button type="button" onClick={() => onResolveInvestigation(inv.id, 'reject')} className="btn-base btn-secondary btn-sm">驳回另举</button>
                              <button type="button" onClick={() => onResolveInvestigation(inv.id, 'monitor_approve')} className="btn-base btn-secondary btn-sm border-[rgba(43,91,78,0.4)] text-[var(--color-jade)] hover:bg-[rgba(43,91,78,0.08)]">暂准其任并派耳目长期监视</button>
                              {(inv.resultType === 'corrupt' || inv.resultType === 'nepotism') && (
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'arrest_and_blame')} className="btn-base btn-primary btn-sm">拿问候补并追究举荐人责任</button>
                              )}
                            </>
                          ) : (
                            <>
                              <button type="button" onClick={() => onResolveInvestigation(inv.id, 'dismiss_incumbent')} className="btn-base btn-danger btn-sm">径行罢免（空缺交上级重举）</button>
                              {inv.resultType === 'corrupt' && (
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'confiscate_incumbent')} className="btn-base btn-primary btn-sm">罢免并抄没补国库</button>
                              )}
                              <button type="button" onClick={() => onResolveInvestigation(inv.id, 'monitor_approve')} className="btn-base btn-secondary btn-sm">留任密监</button>
                              {(inv.resultType === 'clean' || inv.resultType === 'public_only' || inv.resultType === 'obstructed') && (
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'close_case')} className="btn-base btn-secondary btn-sm">{inv.resultType === 'obstructed' ? '查无确据，暂予销案（留任，疑点存卷）' : '查无实据，销案了结（留任，不树耳目）'}</button>
                              )}
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {closedCases.length > 0 && (
            <div className="pt-4">
              <h3 className="font-serif text-sm font-bold text-[var(--color-ink-muted)] mb-2">已结核查卷宗</h3>
              <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] divide-y divide-[rgba(31,28,24,0.08)] text-xs">
                {closedCases.map((c) => (
                  <div key={c.id} className="px-4 py-2.5 flex justify-between gap-2 text-[var(--color-ink-soft)]">
                    <span>{c.title}</span>
                    <span className="font-mono tabular-nums text-[var(--color-ink-muted)]">第 {c.startedTurn} 季结案</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'winds' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-3">
            <h3 className="font-serif text-base font-bold text-[var(--color-ink)] flex items-center gap-2">
              <Eye className="w-4 h-4 text-[var(--color-ink-muted)]" />
              五派朝堂态势（依密折风闻定性感知）
            </h3>
            <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] divide-y divide-[rgba(31,28,24,0.08)]">
              {factionKeys.map((fid) => {
                const f = state.factions[fid];
                const meta = FACTION_META[fid];
                const statusText = f.crisisStage === 2 ? `越警戒线（触发：${meta.crisisName}）`
                  : f.crisisStage === 1 ? '逼近警戒线（暗流汹涌）'
                  : '均衡可控';
                const statusColor = f.crisisStage === 2 ? 'text-[var(--color-cinnabar)] font-semibold'
                  : f.crisisStage === 1 ? 'text-[var(--color-ochre)] font-medium' : 'text-[var(--color-jade)]';
                return (
                  <div key={fid} className="p-4 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-serif font-bold text-sm text-[var(--color-ink)] inline-flex items-center gap-1.5">
                        {meta.name}
                        {onOpenMemo && (
                          <MemoBadge
                            state={state}
                            category="faction"
                            id={fid}
                            label={meta.name}
                            onOpenMemo={onOpenMemo}
                            compact
                          />
                        )}
                      </span>
                      <span className={`text-xs ${statusColor}`}>{statusText}</span>
                    </div>
                    <div className="text-xs text-[var(--color-ink-soft)]">
                      诉求：{meta.coreDemand}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
              朝局全貌与派系态度，可投资皇城司分级获取；此页仅凭密折风闻定性感知，不出示精确数值。基层县堡派系暂不可知，须遣御史中使查明或由皇城司卷宗渐次揭示。
            </p>
          </div>
          <div className="lg:col-span-6 space-y-3">
            <h3 className="font-serif text-base font-bold text-[var(--color-ink)]">近期密奏与朝野风闻</h3>
            <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] divide-y divide-[rgba(31,28,24,0.08)] max-h-[460px] overflow-y-auto">
              {(() => {
                const renderRumor = (r: (typeof state.rumors)[number]) => (
                  <div key={r.id} className="p-4 space-y-1">
                    <div className="text-xs text-[var(--color-ink-muted)] flex justify-between">
                      <span>{r.source}</span><span className="font-mono tabular-nums">第 {r.turn} 季</span>
                    </div>
                    <p className="text-sm text-[var(--color-ink)] leading-relaxed">{stripPersonalityAside(r.text)}</p>
                  </div>
                );
                return (
                  <>
                    {state.rumors.slice(0, 12).map(renderRumor)}
                    {state.rumors.length > 12 && (
                      <details className="p-4">
                        <summary className="cursor-pointer list-none text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)]">
                          阅更早密报（{state.rumors.length - 12}） ▾
                        </summary>
                        <div className="mt-2 divide-y divide-[var(--color-paper-deep)]">
                          {state.rumors.slice(12).map(renderRumor)}
                        </div>
                      </details>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {subTab === 'summon' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] p-3 max-h-[560px] overflow-y-auto">
            <div className="px-1 pb-2 text-xs text-[var(--color-ink-muted)] leading-relaxed">
              紫宸殿内廷便殿，无外臣、无起居注、无史官。只召见中央官与京畿道文武长官；
              地方州县官一律于澄闻殿接见。问职掌、问施政，亦可问其对上官、同僚、下属的<strong className="text-[var(--color-cinnabar)]">私密臧否</strong>。
              召见次数越多，对其四维掌握越精准（只显示区间，不示精确数值）；地方述职官同僚臧否在澄闻殿据实短评，不入本殿掌握区间。
            </div>
            <div className="flex flex-wrap items-center gap-1 px-1 pb-1">
              <button
                type="button"
                onClick={() => setOffFactionFilter('')}
                className={`px-2 py-1 text-[11px] border ${!offFactionFilter ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]' : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)]'}`}
              >全部</button>
              {factionKeys.map((fid) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setOffFactionFilter(fid)}
                  className={`px-2 py-1 text-[11px] border ${offFactionFilter === fid ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]' : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)]'}`}
                >{FACTION_META[fid].name}</button>
              ))}
              <input
                type="text"
                value={offNameQuery}
                onChange={(e) => setOffNameQuery(e.target.value)}
                placeholder="姓名检索"
                className="w-24 px-2 py-1 text-[11px] bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
              />
              <button
                type="button"
                onClick={() => onToggleHideNoDoubt?.(!(state.settings.hideNoDoubtSummon ?? false))}
                className={`ml-auto px-2 py-1 text-[11px] border ${
                  state.settings.hideNoDoubtSummon
                    ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
                    : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)]'
                }`}
                title="开关只为减少翻页；关闭后仍可照常轮询所有官员"
              >
                {state.settings.hideNoDoubtSummon ? '无疑点已隐去' : '隐去无疑点官员'}
              </button>
            </div>
            {(() => {
              const q = offNameQuery.trim();
              const hideNoDoubt = state.settings.hideNoDoubtSummon ?? false;
              const list = activeOfficials.filter((o) =>
                (!offFactionFilter || o.faction === offFactionFilter) &&
                (!q || o.name.includes(q) || o.officeLabel.includes(q)) &&
                (!hideNoDoubt || hasOfficialQuestionDoubt(state, o.id))
              );
              if (list.length === 0) {
                return (
                  <div className="px-2 py-6 text-center text-xs text-[var(--color-ink-muted)]">
                    {hideNoDoubt ? '当前筛选下暂无有疑点官员；可关闭过滤查看全部。' : '无匹配官员，请调整筛选。'}
                  </div>
                );
              }
              return list.map((o) => {
                const rec = state.summons?.[o.id];
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedOffId(o.id)}
                    className={`w-full text-left px-3 py-2.5 border transition-colors ${
                      selectedOffId === o.id ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper-muted)]' : 'border-[rgba(31,28,24,0.12)] hover:border-[rgba(31,28,24,0.3)]'
                    }`}
                  >
                    <div className="text-sm font-medium text-[var(--color-ink)]">
                      <span className="font-serif font-bold"><PersonNameLink state={state} name={o.name} preferredId={o.id} kind="official" inspectors={inspectors} /></span>
                      <span className="mx-2 text-[var(--color-ink-muted)]">·</span>
                      <span>{o.officeLabel}</span>
                    </div>
                    <div className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                      {FACTION_META[o.faction].name} · {o.age}岁 · 已召 {rec?.count ?? 0} 次
                    </div>
                  </button>
                );
              });
            })()}
          </div>

          <div className="lg:col-span-7 space-y-4">
            {selectedOff ? (
              <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.16)] p-5 space-y-4">
                <div className="flex items-baseline justify-between pb-3 border-b border-[rgba(31,28,24,0.12)]">
                  <div className="font-serif text-lg font-bold text-[var(--color-ink)]"><PersonNameLink state={state} name={selectedOff.name} preferredId={selectedOff.id} kind="official" inspectors={inspectors} /></div>
                  <div className="text-xs text-[var(--color-ink-muted)]">
                    {selectedOff.officeLabel} · {FACTION_META[selectedOff.faction].name}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[var(--color-ink-muted)] mb-2 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> 问询预设
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUESTION_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.hint}
                        onClick={() => applyQuestionPreset(preset.id)}
                        className={`px-2 py-1 text-[11px] border ${
                          questionPreset === preset.id
                            ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-muted)]'
                            : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="text-xs font-medium text-[var(--color-ink-muted)] mt-3 mb-2 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> 择问（可多选，预设后可继续增删）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {orderedQuestionOptions.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => toggleQuestion(q.id)}
                        className={`px-3 py-1.5 text-xs border flex items-center gap-1 ${
                          questions.includes(q.id)
                            ? q.private
                              ? 'border-[var(--color-cinnabar)] bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]'
                              : 'border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-paper-bright)]'
                            : 'border-[rgba(31,28,24,0.22)] text-[var(--color-ink-soft)] hover:border-[var(--color-ink)]'
                        }`}
                      >
                        {q.label}
                        {q.private && <span className="text-[9px] opacity-80">私</span>}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-2">
                    "职掌/施政"为公事；"上官/同僚/下属"涉人事臧否，紫宸殿内廷可详问并随召见次数收窄掌握区间；地方述职官的人事臧否则在澄闻殿据实短评。
                  </p>
                </div>

                <button
                  type="button"
                  disabled={questions.length === 0}
                  onClick={() => onSummonOfficial(selectedOff.id, questions)}
                  className="btn-base btn-primary btn-md"
                >
                  <UserCheck className="w-3.5 h-3.5" /> 召见问对
                </button>

                {selectedRecord && selectedRecord.lastDialogue && selectedRecord.lastDialogue.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-[rgba(31,28,24,0.1)]">
                    <div className="text-xs font-semibold text-[var(--color-ink)]">
                      密折 · 上次召见实录（第 {selectedRecord.lastTurn} 季 · 累计 {selectedRecord.count} 次）
                    </div>
                    {selectedRecord.lastDialogue.map((d, i) => (
                      <div key={i} className="text-xs bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] p-3 leading-relaxed space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-serif font-semibold text-[var(--color-ink)]">上问：{d.questionLabel}{d.targetName ? `（${d.targetName}）` : ''}</div>
                          {onPublishSummonExchange && (
                            d.disposition === 'published' ? (
                              <span className="shrink-0 text-[10px] px-1.5 py-0.5 border border-[#2B5B4E] text-[#2B5B4E]">已宣付</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onPublishSummonExchange(selectedOff.id, i)}
                                className="shrink-0 text-[10px] px-1.5 py-0.5 border border-[var(--color-ochre)] text-[var(--color-ochre)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)]"
                              >宣付外朝 ›</button>
                            )
                          )}
                        </div>
                        <p className="text-[var(--color-ink-soft)]">{stripPersonalityAside(d.answer)}</p>
                        {d.intel && (
                          <p className="text-[11px] text-[var(--color-indigo-ink)] border-l-2 border-[var(--color-indigo-ink)]/40 pl-2">
                            密档摘记：{d.intel.text}{d.intel.reliability ? ` · 可靠度：${d.intel.reliability}` : ''}
                          </p>
                        )}
                        {d.disposition === 'published' && (
                          <div className="text-[10px] text-[#2B5B4E]">此对已载入朝议，卷宗升为朝议可查。</div>
                        )}
                      </div>
                    ))}
                    <div className="text-[11px] font-mono text-[var(--color-indigo-ink)] pt-1">
                      掌握度：吏治 {getStatRange(selectedOff.admin, selectedRecord.count)} · 兵略 {getStatRange(selectedOff.military, selectedRecord.count)}
                      {' · '}声望 {getStatRange(selectedOff.prestige, selectedRecord.count)} · 野心 {getStatRange(selectedOff.ambition, selectedRecord.count)}
                      {' · '}{getFactionHint(selectedOff, selectedRecord.count, selectedRecord.stanceHistory)}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-10 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-center text-sm text-[var(--color-ink-muted)]">
                请于左侧择一官员召见。
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'audience' && (() => {
        const pfOptions = Object.values(state.prefectures).filter((p) => p.daoId === audDao);
        const countyOptions = Object.values(state.counties).filter(
          (c) => c.daoId === audDao && (!audPf || c.prefectureId === audPf) && c.magistrateId && c.magistrateName
        );
        const shown = !audDao ? [] : localOfficials.filter((l) => {
          if (l.daoId !== audDao) return false;
          if (audCounty) return l.level === '县' && l.countyId === audCounty;
          if (audPf) return l.level === '府' && l.pfId === audPf;
          return l.level === '道';
        });
        const summoned = state.summonedAudiences ?? [];
        const pendingKeys = new Set(summoned.filter((s) => s.arriveTurn > state.turn).map((s) => s.stableKey));
        const arrivedKeys = new Set(summoned.filter((s) => s.arriveTurn === state.turn).map((s) => s.stableKey));
        const chip = (active: boolean, label: string, onClick: () => void, key: string) => (
          <button key={key} type="button" onClick={onClick} className={`px-2.5 py-1 text-[11px] border ${active ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] bg-[var(--color-paper-muted)]' : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)] hover:border-[var(--color-ink)]'}`}>{label}</button>
        );
        return (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)]">
              <div className="font-serif text-base font-bold text-[var(--color-ink)]">宣召面圣 · 内侍都知</div>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1 leading-relaxed">
                先择道，再按需择州/府/军、县/寨/堡；停在任一层即列出该层可召见官员。本季降旨，下季抵京，
                与轮番述职官同在<strong className="text-[var(--color-ink)]">澄闻殿</strong>接见，不占每季三名名额。
              </p>
            </div>
            {arrivedKeys.size > 0 && (
              <div className="p-3 bg-[var(--color-paper-muted)] border border-[var(--color-paper-deep)] text-xs text-[var(--color-ink)]">
                <span className="font-semibold">本季已抵京待召：</span>
                {summoned.filter((s) => s.arriveTurn === state.turn).map((s, i) => (
                  <React.Fragment key={`${s.stableKey}_${i}`}>
                    {i > 0 && '、'}
                    <PersonNameLink state={state} name={s.name} preferredId={s.stableKey} inspectors={inspectors} />（{s.officeLabel}）
                  </React.Fragment>
                ))}
                {' '}——请往澄闻殿召见问对。
              </div>
            )}

            <div className="p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--color-ink-muted)] mr-1 shrink-0">道</span>
                {(Object.keys(state.daos) as DaoId[]).map((did) => chip(audDao === did, state.daos[did]?.name ?? did, () => {
                  setAudDao(did); setAudPf(''); setAudCounty('');
                }, `dao_${did}`))}
              </div>
              {audDao && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[rgba(31,28,24,0.08)] pt-2">
                  <span className="text-[11px] text-[var(--color-ink-muted)] mr-1 shrink-0">州/府/军</span>
                  {chip(!audPf, '仅看道主官', () => { setAudPf(''); setAudCounty(''); }, 'pf_none')}
                  {pfOptions.map((p) => chip(audPf === p.id, p.name, () => { setAudPf(p.id); setAudCounty(''); }, `pf_${p.id}`))}
                </div>
              )}
              {audDao && audPf && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[rgba(31,28,24,0.08)] pt-2">
                  <span className="text-[11px] text-[var(--color-ink-muted)] mr-1 shrink-0">县/寨/堡</span>
                  {chip(!audCounty, '仅看本州府军长官', () => setAudCounty(''), 'ct_none')}
                  {countyOptions.map((c) => chip(audCounty === c.id, c.name, () => setAudCounty(c.id), `ct_${c.id}`))}
                </div>
              )}
            </div>

            {!audDao ? (
              <div className="p-8 border border-[rgba(31,28,24,0.14)] text-center text-xs text-[var(--color-ink-muted)]">
                请先择一道；选到哪一级，即列出该级可宣召的官员。
              </div>
            ) : shown.length === 0 ? (
              <div className="p-8 border border-[rgba(31,28,24,0.14)] text-center text-xs text-[var(--color-ink-muted)]">
                本级暂无在任官员，请改选其他层级。
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[460px] overflow-y-auto pr-1">
                {shown.map((l) => {
                  const isPending = pendingKeys.has(l.stableKey);
                  const recent = recentAuditNote(state, l.stableKey);
                  const noteRecent = recent && !arrivedKeys.has(l.stableKey);
                  return (
                    <div key={`${l.level}_${l.stableKey}`} className="flex items-center justify-between gap-2 border border-[rgba(31,28,24,0.14)] px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-sm text-[var(--color-ink)] truncate"><span className="font-serif font-bold"><PersonNameLink state={state} name={l.name} preferredId={l.stableKey} inspectors={inspectors} /></span> · {l.officeLabel}</div>
                        <div className="text-[11px] text-[var(--color-ink-muted)]">{l.daoName} · {l.level}级{noteRecent ? ` · ${recent}` : ''}</div>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => onOrderAudience(l)}
                        className="shrink-0 px-3 py-1.5 text-xs border border-[var(--color-ink)] text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-[var(--color-paper-bright)] disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[var(--color-ink)]"
                      >
                        {isPending ? '已降旨' : '宣召面圣'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {subTab === 'letter' && (
        <div className="bg-[var(--color-paper-bright)] border border-[var(--color-paper-deep)] p-6 md:p-8 paper-texture space-y-6">
          <div className="flex items-center gap-2 pb-3 border-b border-[var(--color-paper-deep)]">
            <ScrollText className="w-5 h-5 text-[var(--color-cinnabar)]" />
            <div>
              <h3 className="font-serif text-xl font-bold text-[var(--color-ink)]">先帝遗笔</h3>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                御案旧档 · 可反复展阅 · 紫宸殿内廷，无外臣无史官
              </p>
            </div>
          </div>
          {LETTER_SECTIONS.map((sec) => (
            <div key={sec.id} className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-5 border-b border-[rgba(31,28,24,0.1)] pb-5">
              <div>
                <h4 className="font-serif text-base font-bold text-[var(--color-ink)] mb-2">{sec.title}</h4>
                <div className="space-y-2 font-serif text-sm text-[var(--color-ink)] leading-loose">
                  {sec.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
                </div>
              </div>
              <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed border-l-2 border-[var(--color-paper-deep)] pl-3">
                {sec.note ? <><div className="font-serif font-semibold text-[var(--color-ochre)] mb-1">御案注解</div>{sec.note}</> : <span className="text-[var(--color-ink-muted)]">（无注）</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'eunuchs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {EUNUCH_OFFICES.map((oid) => {
            const def = CENTRAL_OFFICES[oid];
            const slot = state.centralOffices[oid];
            const holder = slot.holderId ? state.officials[slot.holderId] : null;
            return (
              <div key={oid} className="p-5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-serif font-bold text-base text-[var(--color-ink)]">{def.name}</span>
                    <span className="text-xs text-[var(--color-ink-muted)]">{def.department}</span>
                  </div>
                  <div className="mt-2 text-sm font-medium text-[var(--color-ink)]">
                    {holder ? <><PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />（{holder.age}岁 · 任{holder.tenureSeasons}季）</> : '空缺'}
                  </div>
                  <p className="text-xs text-[var(--color-ink-soft)] mt-2 leading-relaxed">{def.summary}</p>
                  <p className="text-xs text-[var(--color-ochre)] mt-1 leading-relaxed">{def.riskNote}</p>
                </div>
                <div className="pt-2 border-t border-[rgba(31,28,24,0.08)] flex justify-end">
                  <button type="button" onClick={() => onInspectOffice(oid)} className="text-xs font-medium text-[var(--color-cinnabar)] hover:underline">卷宗 / 撤换</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
