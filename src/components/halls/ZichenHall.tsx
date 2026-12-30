import React, { useEffect, useMemo, useState } from 'react';
import { Eye, MessageSquare, ScrollText, Search, UserCheck } from 'lucide-react';
import { MemorialDesk } from './MemorialDesk';
import { PersonNameLink } from '../PersonNameLink';
import { PersonCard } from '../PersonCard';
import { HallSection } from '../HallSection';
import {
  getJingjiPortrait,
  getLocalOfficePortrait,
  getOfficePortrait,
  getOfficialDisplayPortrait,
} from '../../core/data/portraits';
import { ArchiveInspectors } from '../../core/engine/personArchiveRef';
import { MemoTarget } from '../../core/engine/memoNotes';
import { MemoBadge } from '../MemoBadge';
import { CENTRAL_OFFICES, FACTION_META } from '../../core/data/staticData';
import { isXuanzhengMemorial } from '../../core/data/memorialRouting';
import { LETTER_SECTIONS } from '../../core/data/tutorialText';
import { getStatRange, getFactionHint, stripPersonalityAside } from '../../core/engine/summonDialogue';
import { resolveLevel } from '../../core/engine/officialRelations';
import { recentAuditNote } from '../../core/engine/auditSystem';
import { formatSilver } from '../../core/engine/economyScale';
import { hasOfficialQuestionDoubt } from '../../core/engine/dossierView';
import { activeConfidants, confidantOriginLabel } from '../../core/engine/confidantSystem';
import { formatYear } from '../../core/utils/chrono';
import {
  DEFAULT_QUESTION_PRESET,
  QUESTION_PRESETS,
  QuestionPresetId,
  orderQuestionsByPreset,
  sortQuestionPool,
} from '../../core/engine/summonQuestionPresets';
import {
  CentralOfficeId,
  DaoId,
  FactionId,
  GameState,
  Memorial,
  SummonQuestionId,
} from '../../core/types/game';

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
  /** 召见名单、宣召候选、内廷官职现任姓名可点卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectCounty?: (countyId: string) => void;
  onInspectEmperor?: () => void;
  onInspectCandidate?: (memorialId: string) => void;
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
  /** 召对宣付外朝（留中→公开，按澄闻殿同款结算） */
  onPublishSummonExchange?: (officialId: string, exchangeIndex: number) => void;
  /** 召见名单「隐去无疑点官员」开关 */
  onToggleHideNoDoubt?: (value: boolean) => void;
  /** 御览备忘角标：五派朝堂态势逐派可批注 */
  onOpenMemo?: (target: MemoTarget) => void;
  /** 打开先帝遗诏展卷弹窗 */
  onOpenLegacyLetter?: () => void;
  /** 左侧二级悬浮菜单点击直达（focus token 触发，不改 GameState） */
  focusView?: string | null;
  focusToken?: number;
  onSubViewChange?: (view: string) => void;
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
  { id: 'peer', label: '问其同僚（上下同僚）', private: true },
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
  onInspectCandidate,
  onResolveMemorial,
  onReferCouncil,
  onConveneTuitui,
  onOrderAudience,
  onPublishSummonExchange,
  onToggleHideNoDoubt,
  onOpenMemo,
  onOpenLegacyLetter,
  focusView,
  focusToken,
}) => {
  const inspectors: ArchiveInspectors = { onInspectOfficial, onInspectPersonage, onInspectCounty, onInspectEmperor, onInspectCandidate };
  const [subTab, setSubTabState] = useState<'memorials' | 'cases' | 'winds' | 'summon' | 'confidants' | 'audience' | 'letter' | 'eunuchs'>('memorials');
  useEffect(() => {
    if (focusView) setSubTabState(focusView as typeof subTab);
  }, [focusView, focusToken]);
  const activeCases = useMemo(() => state.investigations.filter((i) => i.status !== 'closed'), [state.investigations]);
  const closedCases = useMemo(() => state.investigations.filter((i) => i.status === 'closed').slice(0, 15), [state.investigations]);
  const activeOfficials = useMemo(
    () =>
      Object.values(state.officials)
        .filter((o) => {
          if (o.status !== 'active') return false;
          // 内廷宦官常侍御前，不预外臣单独召见；宦官另于「内廷宦官」页管理。
          if (o.faction === 'eunuch') return false;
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
      Object.values(state.counties).filter((c) => c.daoId === did).forEach((c) => {
        if (c.magistrateId && c.magistrateName) {
          const magTitle = c.type === '寨' ? '寨主' : c.type === '堡' ? '堡监押' : '知县';
          locals.push({ stableKey: c.magistrateId, name: c.magistrateName, officeLabel: `${c.name}${magTitle}`, daoId: did, daoName: dao.name, level: '县', pfId: c.prefectureId, countyId: c.id, countyType: c.type });
        }
        // 县尉已实体化入官册，宣召面圣一并纳入（仅普通县设县尉）。
        if (c.type === '县' && c.marshalOfficialId && c.marshalName) {
          locals.push({ stableKey: c.marshalOfficialId, name: c.marshalName, officeLabel: `${c.name}县尉`, daoId: did, daoName: dao.name, level: '县', pfId: c.prefectureId, countyId: c.id, countyType: c.type });
        }
      });
    });
    return locals;
  }, [subTab, state.daos, state.localOffices, state.officials, state.prefectures, state.counties]);

  const factionKeys: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang'];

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

  const hasReadyCase = activeCases.some((inv) => inv.status !== 'in_progress');

  return (
    <div className="space-y-8">
      {subTab === 'memorials' && (
        <section aria-labelledby="zichen-memorials-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 id="zichen-memorials-heading" className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide">
                内廷批折
              </h2>
              <span className="text-xs text-[var(--color-ink-muted)]">
                常折密折 · 内廷私事 · 御笔直裁
              </span>
            </div>
          </div>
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
            onInspectCandidate={onInspectCandidate}
            onReferCouncil={onReferCouncil}
            onConveneTuitui={onConveneTuitui}
          />
        </section>
      )}

      {subTab === 'cases' && (
        <section aria-labelledby="zichen-cases-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 id="zichen-cases-heading" className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide">
                核查事务
              </h2>
              <span className="text-xs text-[var(--color-ink-muted)]">
                举荐核查 · 密查覆核 · 御前裁断
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
              <span>在办 {activeCases.length} 案</span>
              {closedCases.length > 0 && <span>已结 {closedCases.length} 案</span>}
            </div>
          </div>
          <HallSection
            zone={hasReadyCase ? 'alert' : 'action'}
            title="在办核查案"
            subtitle="宣政殿举荐核查、司农寺百县密查与澄闻殿巡按覆核之回奏均在此裁决"
            right={<span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">在办 {activeCases.length} 案</span>}
          >
            {activeCases.length === 0 ? (
              <div className="py-8 text-center">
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
                    inv.targetKind === 'dao_border'
                      ? (inv.resultType === 'public_only' ? '边备实况有亏'
                        : inv.resultType === 'clean' ? '与实况相合'
                        : '在途核查中')
                      : inv.resultType === 'corrupt' ? '查实贪墨劣迹'
                      : inv.resultType === 'nepotism' ? '查实结党请托'
                      : inv.resultType === 'obstructed' ? '地方抗查/套话'
                      : inv.resultType === 'public_only' ? '当季乡评（未涉隐案）'
                      : inv.resultType === 'clean' ? '查无实据'
                      : '在途核查中';
                  return (
                    <div key={inv.id} className="action-card space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-serif font-bold text-base text-[var(--color-ink)]">{inv.title}</div>
                        <div className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                          {inv.type === 'zhongshi' ? '巡察中使（密折）' : '巡按御史（明文）'} · 已耗银 {formatSilver(inv.silverSpent)} · 预计第 {inv.dueTurn} 季回报 · 状态：
                          <span className={inv.resultType === 'corrupt' ? 'text-[var(--color-cinnabar)] font-semibold' : 'text-[var(--color-ink)]'}>{resLabel}</span>
                        </div>
                      </div>
                      {inv.status === 'in_progress' ? (
                        <p className="text-sm text-[var(--color-ink-soft)]">
                          {inv.targetKind === 'dao_border'
                            ? '御史尚在按验本道所奏军备与边情虚实，请于下季回紫宸殿查阅奏报并作最终裁决。'
                            : inv.targetKind === 'official'
                            ? '御史尚在按验所评同僚之才守案牍，请于下季回紫宸殿查阅奏报并作最终裁决。'
                            : '差遣尚在途中核查家世、田产与乡评，请于下季回紫宸殿查阅奏报并作最终裁决。期间该县由属官暂署。'}
                        </p>
                      ) : (
                        <>
                          <p className="text-sm text-[var(--color-ink)] leading-relaxed bg-[var(--color-paper-bright)] p-3.5 border border-[rgba(31,28,24,0.12)]">{inv.reportText}</p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {inv.targetKind === 'official' ? (
                              <>
                                {(inv.resultType === 'corrupt' || inv.resultType === 'public_only') && (
                                  <button type="button" onClick={() => onResolveInvestigation(inv.id, 'dismiss_incumbent')} className="btn-base btn-danger btn-sm">查实有亏，夺俸记名以俟黜陟</button>
                                )}
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'monitor_approve')} className="btn-base btn-secondary btn-sm">留任申饬、记名考察</button>
                                {(inv.resultType === 'clean' || inv.resultType === 'obstructed') && (
                                  <button type="button" onClick={() => onResolveInvestigation(inv.id, 'close_case')} className="btn-base btn-secondary btn-sm">{inv.resultType === 'obstructed' ? '查无确据，暂予销案（留任，疑点存卷）' : '查无实据，销案了结（留任）'}</button>
                                )}
                              </>
                            ) : inv.targetKind === 'candidate' ? (
                              <>
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'approve')} className="btn-base btn-accent btn-sm">准奏授任</button>
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'reject')} className="btn-base btn-secondary btn-sm">驳回另举</button>
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'monitor_approve')} className="btn-base btn-secondary btn-sm border-[rgba(43,91,78,0.4)] text-[var(--color-jade)] hover:bg-[rgba(43,91,78,0.08)]">暂准其任并派耳目长期监视</button>
                                {(inv.resultType === 'corrupt' || inv.resultType === 'nepotism') && (
                                  <button type="button" onClick={() => onResolveInvestigation(inv.id, 'arrest_and_blame')} className="btn-base btn-primary btn-sm">拿问候补并追究举荐人责任</button>
                                )}
                              </>
                            ) : inv.targetKind === 'dao_border' ? (
                              <>
                                {(inv.resultType === 'public_only') && (
                                  <button type="button" onClick={() => onResolveInvestigation(inv.id, 'dismiss_incumbent')} className="btn-base btn-primary btn-sm">边备有亏，申饬整备、修固城防</button>
                                )}
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'monitor_approve')} className="btn-base btn-secondary btn-sm">留案申饬、留意边备</button>
                                <button type="button" onClick={() => onResolveInvestigation(inv.id, 'close_case')} className="btn-base btn-secondary btn-sm">与实况相合，销案了结</button>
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
          </HallSection>

          {closedCases.length > 0 && (
            <HallSection
              zone="display"
              title="已结核查卷宗"
              flush
              right={<span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">最近 {closedCases.length} 案</span>}
            >
              <div className="divide-y divide-[rgba(31,28,24,0.08)] text-xs">
                {closedCases.map((c) => (
                  <div key={c.id} className="px-4 py-2.5 flex justify-between gap-2 text-[var(--color-ink-soft)]">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span>{c.title}</span>
                      {c.resolutionLabel && (
                        <span className="text-[var(--color-jade)]">· {c.resolutionLabel}</span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--color-ink-muted)] shrink-0">第 {c.startedTurn} 季结案</span>
                  </div>
                ))}
              </div>
            </HallSection>
          )}
        </section>
      )}

      {subTab === 'winds' && (
        <section aria-labelledby="zichen-winds-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 id="zichen-winds-heading" className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide">
                派系风闻
              </h2>
              <span className="text-xs text-[var(--color-ink-muted)]">
                五派态势 · 朝野密奏
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
              密奏 {state.rumors.length} 条
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6">
            <HallSection
              zone="display"
              title="五派朝堂态势"
              icon={<Eye className="w-4 h-4 text-[var(--color-ink-muted)]" />}
              subtitle="依密折风闻体察朝野态势；深入派系细情可于皇城司分级查报"
              flush
            >
              <div className="divide-y divide-[rgba(31,28,24,0.08)]">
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
                      <div className="text-xs text-[var(--color-ink-soft)]">诉求：{meta.coreDemand}</div>
                    </div>
                  );
                })}
              </div>
            </HallSection>
          </div>
          <div className="lg:col-span-6">
            <HallSection
              zone="display"
              title="近期密奏与朝野风闻"
              flush
              right={<span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">共 {state.rumors.length} 条</span>}
            >
              <div className="divide-y divide-[rgba(31,28,24,0.08)] max-h-[480px] overflow-y-auto">
                {(() => {
                  const renderRumor = (r: (typeof state.rumors)[number], idx: number) => (
                    <div key={`${r.id}_${idx}`} className="p-4 space-y-1">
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
            </HallSection>
          </div>
          </div>
        </section>
      )}

      {subTab === 'summon' && (
        <section aria-labelledby="zichen-summon-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 id="zichen-summon-heading" className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide">
                单独召见
              </h2>
              <span className="text-xs text-[var(--color-ink-muted)]">
                中央官与京畿道长官 · 无外臣无起居注
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
              可召 {activeOfficials.length} 员
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5">
            <HallSection
              zone="display"
              title="待召朝臣名录"
              subtitle="仅限中央官与京畿道文武长官；内廷宦官常侍御前不预此列，地方州县官请于澄闻殿接见"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOffFactionFilter('')}
                    className={`btn-base btn-sm ${!offFactionFilter ? 'btn-accent' : 'btn-secondary'}`}
                  >全部</button>
                  {factionKeys.map((fid) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setOffFactionFilter(fid)}
                      className={`btn-base btn-sm ${offFactionFilter === fid ? 'btn-accent' : 'btn-secondary'}`}
                    >{FACTION_META[fid].name}</button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={offNameQuery}
                    onChange={(e) => setOffNameQuery(e.target.value)}
                    placeholder="姓名或官职检索"
                    className="flex-1 min-w-[7rem] px-2.5 py-1.5 text-xs bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => onToggleHideNoDoubt?.(!(state.settings.hideNoDoubtSummon ?? false))}
                    className={`btn-base btn-sm ${state.settings.hideNoDoubtSummon ? 'btn-accent' : 'btn-secondary'}`}
                    title="开关只为减少翻页；关闭后仍可照常轮询所有官员"
                  >
                    {state.settings.hideNoDoubtSummon ? '无疑点已隐去' : '隐去无疑点'}
                  </button>
                </div>
                <div className="space-y-2 max-h-[440px] overflow-y-auto pr-0.5">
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
                        <div className="px-2 py-8 text-center text-xs text-[var(--color-ink-muted)]">
                          {hideNoDoubt ? '当前筛选下暂无有疑点官员；可关闭过滤查看全部。' : '无匹配官员，请调整筛选。'}
                        </div>
                      );
                    }
                    return list.map((o) => {
                      const rec = state.summons?.[o.id];
                      const isSelected = selectedOffId === o.id;
                      return (
                        <PersonCard
                          key={o.id}
                          layout="row"
                          compact
                          tone="paper"
                          selected={isSelected}
                          onClick={() => setSelectedOffId(o.id)}
                          portraitSrc={getOfficialDisplayPortrait(state, o)}
                          portraitAlt={o.name}
                          name={<PersonNameLink state={state} name={o.name} preferredId={o.id} kind="official" inspectors={inspectors} />}
                          role={o.officeLabel}
                          meta={`${FACTION_META[o.faction].name} · ${o.age}岁 · 已召 ${rec?.count ?? 0} 次`}
                          actions={(
                            <button
                              type="button"
                              onClick={() => setSelectedOffId(o.id)}
                              className={`btn-base btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                            >
                              {isSelected ? '已选' : '择问'}
                            </button>
                          )}
                        />
                      );
                    });
                  })()}
                </div>
              </div>
            </HallSection>
          </div>

          <div className="lg:col-span-7">
            <HallSection
              zone="action"
              title="择问与召见问对"
              subtitle="紫宸殿内廷便殿无外臣、无起居注，可问职掌施政，亦可问私密同僚臧否"
            >
              {selectedOff ? (
                <div className="space-y-4">
                  <PersonCard
                    layout="row"
                    compact
                    tone="accent"
                    portraitSrc={getOfficialDisplayPortrait(state, selectedOff)}
                    portraitAlt={selectedOff.name}
                    name={<PersonNameLink state={state} name={selectedOff.name} preferredId={selectedOff.id} kind="official" inspectors={inspectors} showArchiveIcon />}
                    role={selectedOff.officeLabel}
                    meta={`${FACTION_META[selectedOff.faction].name} · ${selectedOff.age}岁 · 任 ${selectedOff.tenureSeasons} 季`}
                  />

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
                          className={`btn-base btn-sm ${questionPreset === preset.id ? 'btn-accent' : 'btn-secondary'}`}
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
                              : 'bg-[var(--color-paper)] border-[rgba(31,28,24,0.22)] text-[var(--color-ink-soft)] hover:border-[var(--color-ink)]'
                          }`}
                        >
                          {q.label}
                          {q.private && <span className="text-[9px] opacity-80">私</span>}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--color-ink-muted)] mt-2">
                      "职掌/施政"为公事；"同僚"涉人事臧否，随召见次数收窄掌握区间；地方述职官的人事臧否则在澄闻殿据实短评。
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
                    <div className="space-y-2.5 pt-3 border-t border-[rgba(31,28,24,0.1)]">
                      <div className="text-xs font-semibold text-[var(--color-ink)]">
                        密折 · 上次召见实录（第 {selectedRecord.lastTurn} 季 · 累计 {selectedRecord.count} 次）
                      </div>
                      {selectedRecord.lastDialogue.map((d, i) => (
                        <div key={i} className="text-xs bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] p-3 leading-relaxed space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-serif font-semibold text-[var(--color-ink)]">上问：{d.questionLabel}{d.targetName ? `（${d.targetName}）` : ''}</div>
                            {onPublishSummonExchange && (
                              d.disposition === 'published' ? (
                                <span className="shrink-0 text-[11px] font-medium text-[var(--color-jade)]">已宣付外朝</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onPublishSummonExchange(selectedOff.id, i)}
                                  className="btn-base btn-accent btn-sm"
                                >宣付外朝 ›</button>
                              )
                            )}
                          </div>
                          <p className="text-[var(--color-ink-soft)]">{stripPersonalityAside(d.answer)}</p>
                          {d.intel && (
                            <p className="text-[11px] text-[var(--color-indigo-ink)] bg-[var(--color-paper-bright)] px-2.5 py-1.5 border border-[rgba(44,62,85,0.2)]">
                              密档摘记：{d.intel.text}{d.intel.reliability ? ` · 可靠度：${d.intel.reliability}` : ''}
                            </p>
                          )}
                          {d.disposition === 'published' && (
                            <div className="text-[10px] text-[var(--color-jade)]">此对已载入朝议，卷宗升为朝议可查。</div>
                          )}
                        </div>
                      ))}
                      <div className="text-[11px] font-mono text-[var(--color-indigo-ink)] pt-1">
                        掌握度：治才 {getStatRange(selectedOff.admin, selectedRecord.count)} · 武略 {getStatRange(selectedOff.military, selectedRecord.count)}
                        {' · '}声望 {getStatRange(selectedOff.prestige, selectedRecord.count)} · 野心 {getStatRange(selectedOff.ambition, selectedRecord.count)}
                        {' · '}{getFactionHint(selectedOff, selectedRecord.count, selectedRecord.stanceHistory)}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
                  请于左侧择一官员召见。
                </div>
              )}
            </HallSection>
          </div>
          </div>
        </section>
      )}

      {subTab === 'audience' && (() => {
        const pfOptions = Object.values(state.prefectures).filter((p) => p.daoId === audDao);
        const countyOptions = Object.values(state.counties).filter(
          (c) => c.daoId === audDao && (!audPf || c.prefectureId === audPf)
            && ((c.magistrateId && c.magistrateName) || (c.type === '县' && c.marshalOfficialId && c.marshalName))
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
          <button key={key} type="button" onClick={onClick} className={`btn-base btn-sm ${active ? 'btn-accent' : 'btn-secondary'}`}>{label}</button>
        );
        return (
          <section aria-labelledby="zichen-audience-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <h2 id="zichen-audience-heading" className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide">
                  宣召面圣
                </h2>
                <span className="text-xs text-[var(--color-ink-muted)]">
                  本季降旨 · 下季抵京 · 澄闻殿接见
                </span>
              </div>
              {arrivedKeys.size > 0 && (
                <span className="text-xs font-mono tabular-nums text-[var(--color-cinnabar)]">
                  已抵京待召 {arrivedKeys.size} 员
                </span>
              )}
            </div>
            {arrivedKeys.size > 0 && (
              <HallSection zone="alert" title="本季已抵京待召" subtitle="宣召地方官已抵京，请往澄闻殿召见问对，不占每季三名名额">
                <div className="text-xs text-[var(--color-ink)] leading-relaxed">
                  {summoned.filter((s) => s.arriveTurn === state.turn).map((s, i) => (
                    <React.Fragment key={`${s.stableKey}_${i}`}>
                      {i > 0 && '、'}
                      <PersonNameLink state={state} name={s.name} preferredId={s.stableKey} inspectors={inspectors} />（{s.officeLabel}）
                    </React.Fragment>
                  ))}
                </div>
              </HallSection>
            )}

            <HallSection
              zone="action"
              title="宣召面圣 · 内侍都知"
              subtitle="先择道，再按需择州/府/军、县/寨/堡；本季降旨、下季抵京，与轮番述职官同在澄闻殿接见。"
            >
              <div className="space-y-4">
                <div className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[var(--color-ink-muted)] mr-1 shrink-0">道</span>
                    {(Object.keys(state.daos) as DaoId[]).map((did) => chip(audDao === did, state.daos[did]?.name ?? '该道', () => {
                      setAudDao(did); setAudPf(''); setAudCounty('');
                    }, `dao_${did}`))}
                  </div>
                  {audDao && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[rgba(31,28,24,0.08)] pt-2.5">
                      <span className="text-[11px] font-medium text-[var(--color-ink-muted)] mr-1 shrink-0">州/府/军</span>
                      {chip(!audPf, '仅看道主官', () => { setAudPf(''); setAudCounty(''); }, 'pf_none')}
                      {pfOptions.map((p) => chip(audPf === p.id, p.name, () => { setAudPf(p.id); setAudCounty(''); }, `pf_${p.id}`))}
                    </div>
                  )}
                  {audDao && audPf && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[rgba(31,28,24,0.08)] pt-2.5">
                      <span className="text-[11px] font-medium text-[var(--color-ink-muted)] mr-1 shrink-0">县/寨/堡</span>
                      {chip(!audCounty, '仅看本州府军长官', () => setAudCounty(''), 'ct_none')}
                      {countyOptions.map((c) => chip(audCounty === c.id, c.name, () => setAudCounty(c.id), `ct_${c.id}`))}
                    </div>
                  )}
                </div>

                {!audDao ? (
                  <div className="py-8 text-center text-xs text-[var(--color-ink-muted)]">
                    请先择一道；选到哪一级，即列出该级可宣召的官员。
                  </div>
                ) : shown.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--color-ink-muted)]">
                    本级暂无在任官员，请改选其他层级。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[460px] overflow-y-auto pr-1">
                    {shown.map((l) => {
                      const isPending = pendingKeys.has(l.stableKey);
                      const recent = recentAuditNote(state, l.stableKey);
                      const noteRecent = recent && !arrivedKeys.has(l.stableKey);
                      const portrait = l.daoId === 'jingji' && l.level === '道'
                        ? getJingjiPortrait(/防御|武/.test(l.officeLabel) ? 'military' : 'civil')
                        : getLocalOfficePortrait(l.officeLabel, l.countyType);
                      return (
                        <PersonCard
                          key={`${l.level}_${l.stableKey}`}
                          layout="row"
                          compact
                          tone="paper"
                          portraitSrc={portrait}
                          portraitAlt={l.name}
                          name={<PersonNameLink state={state} name={l.name} preferredId={l.stableKey} inspectors={inspectors} />}
                          role={l.officeLabel}
                          meta={`${l.daoName} · ${l.level}级${noteRecent ? ` · ${recent}` : ''}`}
                          actions={(
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => onOrderAudience(l)}
                              className="btn-base btn-accent btn-sm shrink-0"
                            >
                              {isPending ? '已降旨' : '宣召面圣'}
                            </button>
                          )}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </HallSection>
          </section>
        );
      })()}

      {subTab === 'letter' && (
        <section aria-labelledby="zichen-letter-heading" className="space-y-4">
          <div className="imperial-edict-shell overflow-hidden">
            <div className="imperial-edict-lotus-trim h-3.5" aria-hidden="true" />
            <div className="imperial-edict-header px-6 py-5 border-b border-[rgba(229,198,130,0.42)] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="imperial-edict-seal w-10 h-10 text-xs shrink-0" aria-hidden="true">
                  遗诏
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-serif tracking-[0.22em] text-[#E8CA87] mb-0.5">
                    御案旧档 · 紫宸内廷封存
                  </div>
                  <h2
                    id="zichen-letter-heading"
                    className="font-display text-2xl tracking-[0.16em] text-[#FFF8EB]"
                  >
                    先帝遗诏
                  </h2>
                  <p className="text-xs font-serif text-[#DFC58E]/90 mt-0.5">
                    先帝亲笔治国八条 · 紫宸殿内廷独览，无外臣无史官
                  </p>
                </div>
              </div>
              {onOpenLegacyLetter && (
                <button
                  type="button"
                  onClick={onOpenLegacyLetter}
                  className="imperial-edict-cta px-5 py-2 text-xs font-serif font-semibold tracking-[0.14em] inline-flex items-center gap-2 shrink-0"
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>启匣展诏</span>
                </button>
              )}
            </div>

            <div className="imperial-edict-silk-mount p-4 sm:p-5">
              <div className="bg-[#FFFBF2] border border-[rgba(161,42,43,0.3)] shadow-[inset_0_0_0_3px_#FFFBF2,inset_0_0_0_4px_rgba(196,152,74,0.36)] p-6 md:p-8 space-y-6">
                {LETTER_SECTIONS.map((sec) => (
                  <div
                    key={sec.id}
                    className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-5 border-b border-[rgba(154,122,68,0.22)] pb-5 last:border-b-0 last:pb-0"
                  >
                    <div>
                      <h4 className="font-display text-lg tracking-wider text-[var(--color-ink)] mb-2">
                        {sec.title}
                      </h4>
                      <div className="space-y-2 font-serif text-sm text-[var(--color-ink)] leading-loose">
                        {sec.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
                      </div>
                    </div>
                    <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed bg-[var(--color-paper)] border border-[rgba(154,122,68,0.24)] p-3.5 self-start">
                      {sec.note ? (
                        <>
                          <div className="font-serif font-semibold text-[var(--color-ochre)] mb-1">
                            御案朱注
                          </div>
                          {sec.note}
                        </>
                      ) : (
                        <span className="text-[var(--color-ink-muted)]">（无注）</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="imperial-edict-lotus-trim h-3" aria-hidden="true" />
          </div>
        </section>
      )}

      {subTab === 'eunuchs' && (
        <section aria-labelledby="zichen-eunuchs-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 id="zichen-eunuchs-heading" className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide">
                内廷宦官
              </h2>
              <span className="text-xs text-[var(--color-ink-muted)]">
                近侍四职 · 检视撤换
              </span>
            </div>
          </div>
          <HallSection
            zone="action"
            title="内廷宦官官职任免"
            subtitle="秉笔、监军、宿卫与巡察中使俱为皇帝近侍，权柄过重则外朝怨望，宜随时检视撤换"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {EUNUCH_OFFICES.map((oid) => {
                const def = CENTRAL_OFFICES[oid];
                const slot = state.centralOffices[oid];
                const holder = slot.holderId ? state.officials[slot.holderId] : null;
                return (
                  <PersonCard
                    key={oid}
                    layout="card"
                    portraitSize="md"
                    tone={holder ? 'paper' : 'muted'}
                    portraitSrc={getOfficePortrait(oid)}
                    portraitAlt={holder ? holder.name : def.name}
                    portraitMuted={!holder}
                    name={holder ? (
                      <PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />
                    ) : (
                      <span className="text-[var(--color-cinnabar)]">空缺</span>
                    )}
                    role={def.name}
                    status={<span className="text-[var(--color-ink-muted)]">{def.department}</span>}
                    meta={holder ? `${holder.age}岁 · 任${holder.tenureSeasons}季` : '待简授'}
                    details={(
                      <>
                        <div>{def.summary}</div>
                        <div className="text-[var(--color-ochre)] mt-1">{def.riskNote}</div>
                      </>
                    )}
                    actions={(
                      <button type="button" onClick={() => onInspectOffice(oid)} className="btn-base btn-accent btn-sm">
                        卷宗 / 撤换
                      </button>
                    )}
                  />
                );
              })}
            </div>
          </HallSection>
        </section>
      )}

      {subTab === 'confidants' && (() => {
        const confidants = activeConfidants(state);
        return (
          <section aria-labelledby="zichen-confidants-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <h2 id="zichen-confidants-heading" className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide">
                  心腹近臣
                </h2>
                <span className="text-xs text-[var(--color-ink-muted)]">
                  腹心之寄 · 拱卫圣意
                </span>
              </div>
            </div>
            <HallSection
              zone="action"
              title="现任心腹近臣"
              subtitle="天子门生、战功亲拔与破格亲擢之臣，日侍左右、襄赞圣意；于官员卷宗可擢列或检视"
            >
              {confidants.length === 0 ? (
                <p className="text-sm text-[var(--color-ink-muted)]">尚无擢列心腹近臣者。</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {confidants.map((off) => {
                    const c = off.confidant!;
                    const year = Math.max(1, Math.floor((c.sinceTurn - 1) / 4) + 1);
                    return (
                      <PersonCard
                        key={off.id}
                        layout="card"
                        portraitSize="md"
                        tone="paper"
                        portraitSrc={getOfficialDisplayPortrait(state, off)}
                        portraitAlt={off.name}
                        name={onInspectOfficial ? (
                          <PersonNameLink state={state} name={off.name} preferredId={off.id} kind="official" inspectors={inspectors} />
                        ) : (
                          off.name
                        )}
                        role={off.officeLabel}
                        status={<span className="text-[var(--color-cinnabar)]">{confidantOriginLabel(c.reason)}</span>}
                        meta={`${off.age}岁 · ${state.emperor.eraName}${formatYear(year)}入列`}
                        details={(
                          <>
                            <div>本出{FACTION_META[c.originFaction].name} · 拱卫圣意</div>
                            <div className="text-[var(--color-ochre)] mt-1">心腹近臣不预五派势力，唯以帝眷为归。</div>
                          </>
                        )}
                        actions={onInspectOfficial ? (
                          <button type="button" onClick={() => onInspectOfficial(off.id)} className="btn-base btn-accent btn-sm">
                            阅卷宗
                          </button>
                        ) : undefined}
                      />
                    );
                  })}
                </div>
              )}
            </HallSection>
          </section>
        );
      })()}
    </div>
  );
};
