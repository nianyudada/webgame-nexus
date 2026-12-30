import React, { useEffect, useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import { CENTRAL_OFFICES, FACTION_META, getQualitativeLoyalty } from '../../core/data/staticData';
import { isXuanzhengMemorial } from '../../core/data/memorialRouting';
import { AdditionalTaxId, CentralOfficeId, CourtDebate, CourtQuestionId, DaoId, GameState, MinistryId, NationalPolicyId, TuituiTarget } from '../../core/types/game';
import { nationalPolicyLine } from '../../core/engine/nationalPolicy';
import { imperialAuthorityLabel } from '../../core/engine/powerSystem';
import { effectiveAppraisalStrictness } from '../../core/engine/governanceAppraisal';
import { formatYear } from '../../core/utils/chrono';
import { activeDebateUsedThisSeason } from '../../core/engine/activeDebateSystem';
import { getMinistryEfficiency, SIX_MINISTRIES } from '../../core/engine/ministrySystem';
import { ministryAgendaPhase, suitabilityFor } from '../../core/engine/ministryAgendaSystem';
import { buildEnvoyCandidates, envoyCostFor } from '../../core/engine/ministryEnvoySystem';
import { pinLabelForDisplay } from '../../core/engine/officialRelations';
import { ArchiveInspectors } from '../../core/engine/personArchiveRef';
import { buildVacancyOverview } from '../../core/engine/vacancyOverview';
import { PersonNameLink } from '../PersonNameLink';
import { PersonCard } from '../PersonCard';
import { HallSection } from '../HallSection';
import { getOfficePortrait } from '../../core/data/portraits';
import { FoldableBody, MemorialDesk } from './MemorialDesk';
import { DebatePanel } from './DebatePanel';
import { GrandCourtAssembly } from './GrandCourtAssembly';
import { AnnualArchivePanel } from './AnnualArchivePanel';
import { ActiveDebatePanel } from './xuanzheng/ActiveDebatePanel';
import { ImpeachmentDocket } from './xuanzheng/ImpeachmentDocket';
import { VacancyOverviewPanel } from './xuanzheng/VacancyOverviewPanel';

interface XuanzhengHallProps {
  state: GameState;
  /** 岁务钦定：春季择两项、夏秋督责 */
  onConfirmMinistryAgenda: (ministries: MinistryId[]) => void;
  /** 差遣使：春季委任/改派/撤回，officialId 为 null 表示不遣 */
  onAssignMinistryEnvoy: (ministry: MinistryId, officialId: string | null) => void;
  onOverseeMinistryAgenda: (ministry: MinistryId) => void;
  onResolveMemorial: (memorialId: string, choiceId: string, amount?: number) => void;
  onInspectOffice: (officeId: string) => void;
  /** 奏章署名/候选人/弹劾人可点卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectCounty?: (countyId: string) => void;
  onInspectEmperor?: () => void;
  onInspectCandidate?: (memorialId: string) => void;
  onRemitTax: (taxId: AdditionalTaxId) => void;
  onGrantRemission: (daoId: DaoId, seasons: number, reason: string) => void;
  /** 廷议：追问 / 拍板（议题本季由事件池自动抽取，不再手动发起） */
  onQuestionDebate: (officialId: string) => void;
  onResolveDebate: (choiceId: string) => void;
  /** 玩家主动发起廷议（每季一次）；廷推/驳罢需带目标空阙或折子，财税议题需带定制参数 */
  onConveneActiveDebate?: (eventId: string, target?: TuituiTarget, plan?: CourtDebate['taxPlan']) => void;
  /** 荐举折内直接发起「驳罢举荐」廷议（与特召廷议共用每季一次额度） */
  onConveneTuituiFromMemorial?: (memorialId: string) => void;
  /** 大朝会：朝班公问（先选题再点官）/ 定夺（界面内处理） */
  onAskGrandCourt: (key: string, questionId?: CourtQuestionId) => void;
  onResolveGrandCourt: (choiceId: string) => void;
  /** 大朝会内发起廷议后，返回大朝会（继续处理或看结案总结） */
  onReturnToGrandCourt?: () => void;
  /** 五年节点国是大议裁决；不传则不渲染国是按钮 */
  onResolveNationalPolicy?: (choice: NationalPolicyId | null) => void;
  /** 三法司定罪折裁决（弹劾案在刑狱页就地定罪） */
  onResolveImpeachmentVerdict?: (caseId: string, choiceId: string) => void;
  /** 外部请求跳转的子视图（结算框跳大朝会 / 顶栏久缺角标跳铨政 / 左侧二级悬浮菜单点击） */
  focusSubView?: XuanzhengSubView | null;
  focusToken?: number;
  onSubViewChange?: (view: string) => void;
}

const COURT_OFFICE_GROUPS: { title: string; ids: CentralOfficeId[] }[] = [
  { title: '三省主官（掌诏敕起草、封驳审覆、政令施行）', ids: ['shangshuling', 'zhongshuling', 'shizhong'] },
  { title: '六部尚书（国朝行政主干，总揽天下庶政）', ids: ['libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu'] },
  { title: '诸寺翰臣', ids: ['hanlin_xueshi', 'zongzheng_qing', 'dasinong_qing'] },
  { title: '三法司', ids: ['xingbu', 'yushi_zhongcheng', 'dali_qing'] },
  { title: '观风参议（地方豪望，随朝列席，不参政务）', ids: ['guanfeng_1', 'guanfeng_2', 'guanfeng_3'] },
];

const TURN_SEASONS = ['春', '夏', '秋', '冬'] as const;

function turnPeriodLabel(turn: number): string {
  const year = Math.max(1, Math.floor((turn - 1) / 4) + 1);
  return `${formatYear(year)}${TURN_SEASONS[(turn - 1) % 4] ?? ''}`;
}

/** 朝班公问区展示当前殿最政策档位与三年窗口。 */
function appraisalPolicyLineOf(state: GameState): string {
  const strictness = effectiveAppraisalStrictness(state);
  const label = strictness === 'strict' ? '从严' : strictness === 'lenient' ? '从宽' : '仍旧贯';
  const start = state.appraisalStrictnessStartTurn;
  const until = state.appraisalStrictnessUntilTurn;
  if (start === undefined || until === undefined) {
    return `殿最政策：${label}（旧档未记起讫，沿用旧例）`;
  }
  const active = state.turn >= start && state.turn <= until;
  return `殿最政策：${label}（${turnPeriodLabel(start)}—${turnPeriodLabel(until)}，${active ? '本届适用' : '窗口已过，本届照旧'}）`;
}

type XuanzhengSubView =
  | 'memorials'
  | 'debate'
  | 'offices'
  | 'ministries'
  | 'vacancies'
  | 'archive'
  | 'grandCourt'
  | 'activeConvening'
  | 'impeachments';

export const XuanzhengHall: React.FC<XuanzhengHallProps> = ({
  state,
  onResolveMemorial,
  onInspectOffice,
  onInspectOfficial,
  onInspectPersonage,
  onInspectCounty,
  onInspectEmperor,
  onInspectCandidate,
  onConfirmMinistryAgenda,
  onAssignMinistryEnvoy,
  onOverseeMinistryAgenda,
  onRemitTax,
  onGrantRemission,
  onQuestionDebate,
  onResolveDebate,
  onConveneActiveDebate,
  onConveneTuituiFromMemorial,
  onAskGrandCourt,
  onResolveGrandCourt,
  onReturnToGrandCourt,
  onResolveNationalPolicy,
  onResolveImpeachmentVerdict,
  focusSubView,
  focusToken,
  onSubViewChange,
}) => {
  const inspectors: ArchiveInspectors = { onInspectOfficial, onInspectPersonage, onInspectCounty, onInspectEmperor, onInspectCandidate };
  const policyLine = nationalPolicyLine(state);
  const appraisalLine = appraisalPolicyLineOf(state);
  const [subView, setSubViewState] = useState<XuanzhengSubView>('memorials');
  const setSubView = (view: XuanzhengSubView) => {
    setSubViewState(view);
    onSubViewChange?.(view);
  };
  const [vacancyShowFilled, setVacancyShowFilled] = useState(false);
  const [selectedAgenda, setSelectedAgenda] = useState<MinistryId[]>([]);
  const [envoyFor, setEnvoyFor] = useState<MinistryId | null>(null);

  const agenda = state.ministryAgenda?.current;
  const agendaPhase = ministryAgendaPhase(state);
  const agendaProjects = agenda?.projects ?? [];
  const agendaReports = agenda?.reports ?? [];
  const agendaSelected = agenda?.selected ?? [];
  const agendaYear = agenda?.year;

  useEffect(() => {
    setSelectedAgenda([]);
    setEnvoyFor(null);
  }, [agendaYear, agendaProjects.length]);

  const toggleAgendaPick = (mid: MinistryId, locked: boolean) => {
    if (locked) return;
    setSelectedAgenda((prev) => prev.includes(mid)
      ? prev.filter((id) => id !== mid)
      : (prev.length >= 2 ? [...prev.slice(1), mid] : [...prev, mid]));
  };

  const vacancyOverview = useMemo(() => buildVacancyOverview(state, vacancyShowFilled), [state, vacancyShowFilled]);
  const activeUsed = activeDebateUsedThisSeason(state);

  useEffect(() => {
    if (focusSubView) setSubViewState(focusSubView);
  }, [focusSubView, focusToken]);

  const resolvedMemorials = useMemo(
    () => state.memorials.filter((m) => m.resolved && isXuanzhengMemorial(m)).slice(0, 24),
    [state.memorials],
  );

  const subViewMeta: Record<XuanzhengSubView, { heading: string; subtitle: string }> = {
    memorials: { heading: '面议军国', subtitle: '军国急事 · 须面议之奏章' },
    impeachments: { heading: '刑狱·会审', subtitle: '三法司按验 · 定罪圣裁' },
    debate: { heading: '常朝廷议', subtitle: '百官集议 · 追问诘实 · 圣裁决断' },
    activeConvening: { heading: '诏开廷议', subtitle: '特召廷议 · 廷推驳罢 · 财税大议' },
    grandCourt: { heading: '大朝会·岁计', subtitle: '岁政总评 · 往年岁计总录' },
    offices: { heading: '朝班诸司', subtitle: '三省六部 · 诸寺翰臣 · 三法司 · 观风参议' },
    ministries: { heading: '部寺岁务', subtitle: '四时之序 · 差遣使 · 岁课缺政' },
    vacancies: { heading: '铨政·缺阙台', subtitle: '内外空阙 · 久缺总览' },
    archive: { heading: '已批卷宗', subtitle: '宣政殿已裁军国奏章存照' },
  };
  const currentMeta = subViewMeta[subView];

  return (
    <div className="space-y-8">
      <section aria-labelledby="xuanzheng-view-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="xuanzheng-view-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              {currentMeta.heading}
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              {currentMeta.subtitle}
            </span>
          </div>
          {subView === 'archive' && (
            <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
              共 {resolvedMemorials.length} 卷
            </span>
          )}
          {subView === 'ministries' && (
            <span className="text-xs text-[var(--color-ink-muted)]">
              今岁第 {agenda?.year ?? state.year} 岁
            </span>
          )}
        </div>

      {subView === 'memorials' && (
        <MemorialDesk
          state={state}
          filter={isXuanzhengMemorial}
          emptyHint="本季宣政殿面议奏事已尽。其余折子请往紫宸殿批阅。"
          onResolveMemorial={onResolveMemorial}
          onInspectOffice={onInspectOffice}
          onInspectOfficial={onInspectOfficial}
          onInspectPersonage={onInspectPersonage}
          onInspectCounty={onInspectCounty}
          onInspectEmperor={onInspectEmperor}
          onInspectCandidate={onInspectCandidate}
          onConveneTuitui={onConveneTuituiFromMemorial}
        />
      )}

      {subView === 'impeachments' && (
        <ImpeachmentDocket
          state={state}
          onResolveVerdict={(caseId, choiceId) => onResolveImpeachmentVerdict?.(caseId, choiceId)}
          onInspectOffice={onInspectOffice}
          onInspectOfficial={(oid) => {
            if (onInspectOfficial) { onInspectOfficial(oid); return; }
            const off = state.officials[oid];
            if (off?.officeId) onInspectOffice(off.officeId);
          }}
        />
      )}

      {subView === 'debate' && (
        <HallSection
          zone={state.courtDebate && !state.courtDebate.resolved ? 'action' : 'display'}
          title="常朝廷议"
          subtitle="国有大事，则百官集议。主管陈其事由与处置之策，列席官员各以派系职掌公言可否，陛下可追问诘实，而后圣裁。"
        >
          {state.courtDebate ? (
            <div className="space-y-4">
              <DebatePanel
                state={state}
                debate={state.courtDebate}
                onQuestion={onQuestionDebate}
                onResolve={onResolveDebate}
                onReturnToGrandCourt={state.grandCourt && !state.grandCourt.resolved ? onReturnToGrandCourt : undefined}
              />
              {(state.pendingDebates?.length ?? 0) > 0 && !state.courtDebate.resolved && (
                <div className="text-xs text-[var(--color-ink-muted)] px-1">
                  另仍有 {state.pendingDebates?.length} 件廷议候于后，裁决本件后依次呈上。
                </div>
              )}
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
              本季暂无廷议。春夏秋三季由事件池自动抽取议题，届时列席廷对、待圣裁。
            </div>
          )}
        </HallSection>
      )}

      {subView === 'activeConvening' && (
        <ActiveDebatePanel
          state={state}
          activeUsed={activeUsed}
          onConveneActiveDebate={onConveneActiveDebate}
          onAfterConveneToDebate={() => setSubView('debate')}
          onRemitTax={onRemitTax}
          onGrantRemission={onGrantRemission}
        />
      )}

      {subView === 'grandCourt' && state.grandCourt && (
        <HallSection
          zone={state.grandCourt.resolved ? 'display' : 'action'}
          title="春季大朝会"
          subtitle="百官齐集宣政殿，总结去岁四季岁政，六部各奏成绩，辖区述职官陈情，列席诸臣可询，陛下于待定夺事圣断。"
        >
          <div className="space-y-4">
            <GrandCourtAssembly
              court={state.grandCourt}
              onAsk={onAskGrandCourt}
              onDecision={onResolveGrandCourt}
              policyLine={policyLine}
              appraisalPolicyLine={appraisalLine}
              authorityLine={imperialAuthorityLabel(state)}
              onNationalPolicyChoice={onResolveNationalPolicy}
            />
            {(state.annualArchive?.length ?? 0) > 0 && (
              <div className="text-[11px] text-[var(--color-ink-muted)]">
                往年岁政已归档。朝会了结后，此页即转为「岁计总录」，可逐年回看。
              </div>
            )}
          </div>
        </HallSection>
      )}

      {subView === 'grandCourt' && !state.grandCourt && (
        <AnnualArchivePanel state={state} />
      )}

      {subView === 'offices' && (
        <div className="space-y-5">
          {COURT_OFFICE_GROUPS.map((group) => (
            <HallSection
              key={group.title}
              zone="display"
              title={group.title}
              icon={<Users className="w-4 h-4 text-[var(--color-ink-muted)]" />}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {group.ids.map((oid) => {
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
                      meta={holder
                        ? `${FACTION_META[holder.faction].name} · ${holder.age}岁 · 任${holder.tenureSeasons}季`
                        : `已缺 ${slot.vacantSeasons} 季，政务折损`}
                      details={def.summary}
                      actionsAlign="between"
                      actions={(
                        <>
                          <span className="text-[11px] text-[var(--color-ink-muted)] truncate">
                            倾向：{def.preferredFactions.map((f) => FACTION_META[f].name).join('/')}
                          </span>
                          <button
                            type="button"
                            onClick={() => onInspectOffice(oid)}
                            className={`btn-base btn-sm shrink-0 ${holder ? 'btn-secondary' : 'btn-accent'}`}
                          >
                            {holder ? '卷宗 / 任免' : '遴选补位'}
                          </button>
                        </>
                      )}
                    />
                  );
                })}
              </div>
            </HallSection>
          ))}
        </div>
      )}

      {subView === 'vacancies' && (
        <VacancyOverviewPanel
          overview={vacancyOverview}
          showFilled={vacancyShowFilled}
          onToggleShowFilled={() => setVacancyShowFilled((v) => !v)}
          onInspectOffice={onInspectOffice}
          onInspectCounty={onInspectCounty}
        />
      )}

      {subView === 'ministries' && (
        <HallSection
          zone="action"
          title="部寺岁务 · 岁课与缺政"
          subtitle="岁务一年一议：春择二务并可差遣重臣兼领，夏秋奉行可督责，冬终课报。六部一寺各按主官才守与当岁局势成效不同，缺员则铨补、兵籍、刑狱、城防、科场各有实损；大理寺卿掌三法司覆核。"
          right={<span className="text-[11px] text-[var(--color-ink-muted)]">今岁第 {agenda?.year ?? state.year} 岁</span>}
        >
          <div className="mb-4 border border-[var(--color-paper-deep)] bg-[var(--color-paper)] p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">今岁岁务 · 四时之序</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                {[
                  { label: '可议', index: 0 },
                  { label: '奉行', index: 1 },
                  { label: '待课', index: 2 },
                  { label: '岁报', index: 3 },
                ].map((step) => {
                  const active = (agendaPhase === 'proposal' ? 0 : agendaPhase === 'execution' ? 1 : (agendaReports.length ? 3 : 2)) === step.index;
                  return (
                    <span
                      key={step.label}
                      className={`border px-2 py-0.5 ${active
                        ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] text-[var(--color-cinnabar)] font-semibold'
                        : 'border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)] text-[var(--color-ink-muted)]'}`}
                    >
                      {step.label}
                    </span>
                  );
                })}
              </div>
            </div>

            {agendaPhase === 'proposal' && agendaProjects.length === 0 && (
              <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                春议：六部一寺各陈一项岁务，于下方堂官卡择其二钦定。工费于钦定时一次支给，夏秋只须另拨督责之费；余部仍照常视事，不得每季纷更。
              </div>
            )}

            {agendaPhase === 'proposal' && agendaProjects.length > 0 && (
              <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
                今岁已钦定：{agendaProjects.map((p) => `${CENTRAL_OFFICES[p.ministry].name}「${p.name}」`).join('、')}。
                夏秋奉行，冬终课报；欲改弦更张须待来春。
              </div>
            )}

            {agendaPhase === 'execution' && (
              <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
                {agendaProjects.length
                  ? `奉行中：${agendaProjects.map((p) => `${CENTRAL_OFFICES[p.ministry].name}「${p.name}」`).join('、')}。季末自动入账；督责另支银，只补成效与课绩，不重复支取工费。`
                  : '今岁春季未钦定岁务，夏秋只可按旧例视事，须待来春再议。'}
              </div>
            )}

            {agendaPhase === 'report' && (
              <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
                {agendaReports.length
                  ? `岁报已成：${agendaReports.map((r) => `${CENTRAL_OFFICES[r.ministry].name}「${r.name}」${r.grade}`).join('、')}。课绩已记入主官行状，历年结果可在此回看。`
                  : '今岁未成课报；旧档或从缺岁之年起，须待来春重议。'}
              </div>
            )}
          </div>

          {agendaPhase === 'proposal' && agendaProjects.length === 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border border-[var(--color-paper-deep)] bg-[var(--color-paper)] px-3 py-2">
              <span className="text-[11px] text-[var(--color-ink-muted)]">
                已择 {selectedAgenda.length}/2 项；于下方堂官卡点「择入岁议」，择满二项方可钦定。
              </span>
              <button
                type="button"
                disabled={selectedAgenda.length !== 2}
                onClick={() => onConfirmMinistryAgenda(selectedAgenda)}
                className="btn-base btn-accent btn-sm"
              >
                钦定岁务
              </button>
            </div>
          )}

          {agendaProjects.length > 0 && (
            <div className="mb-4 border border-[var(--color-paper-deep)] bg-[var(--color-paper)] p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-serif text-sm font-bold text-[var(--color-ink)]">差遣使 · 临时兼领</div>
                <div className="text-[10px] text-[var(--color-ink-muted)]">
                  {agendaPhase === 'proposal'
                    ? '春议可择使，改派不另支公费；不占官缺、不改本任。'
                    : '差遣已定，佐成与课绩并入岁报。'}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {agendaProjects.map((project) => {
                  const canAssign = agendaPhase === 'proposal';
                  const open = envoyFor === project.ministry;
                  const candidates = canAssign && open ? buildEnvoyCandidates(state, project) : [];
                  return (
                    <div key={project.ministry} className="rounded border border-[var(--color-paper-deep)] p-3 space-y-2">
                      <div className="font-serif text-sm font-semibold text-[var(--color-ink)]">
                        {CENTRAL_OFFICES[project.ministry].name}「{project.name}」
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                        {project.envoy ? (
                          <>
                            <PersonNameLink
                              state={state}
                              name={project.envoy.name}
                              preferredId={project.envoy.officialId}
                              kind="official"
                              inspectors={inspectors}
                            />
                            <span> · {project.envoy.source}{pinLabelForDisplay(project.envoy.rankLabel)} · {project.envoy.officeLabel} · {project.envoy.quality}</span>
                            <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">{project.envoy.note}</div>
                          </>
                        ) : (
                          <span>未遣使：由{CENTRAL_OFFICES[project.ministry].name}主官自行奉行。</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {canAssign && (
                          <button
                            type="button"
                            onClick={() => setEnvoyFor(open ? null : project.ministry)}
                            className="btn-base btn-ghost btn-sm"
                          >
                            {project.envoy ? '改派' : '择使'}
                          </button>
                        )}
                        {canAssign && project.envoy && (
                          <button
                            type="button"
                            onClick={() => {
                              onAssignMinistryEnvoy(project.ministry, null);
                              setEnvoyFor(null);
                            }}
                            className="btn-base btn-ghost btn-sm"
                          >
                            不遣
                          </button>
                        )}
                        {!canAssign && project.envoy && (
                          <span className="text-[10px] text-[var(--color-ink-muted)]">已随岁务佐理</span>
                        )}
                      </div>
                      {canAssign && open && (
                        <div className="space-y-2 pt-2 border-t border-[var(--color-paper-deep)]">
                          <div className="text-[10px] text-[var(--color-ink-muted)] leading-relaxed">
                            候选按才守与所司合态列次，不另计官缺；在任兼领费银 {envoyCostFor('在任').toLocaleString()} 两，待制复出费银 {envoyCostFor('待制').toLocaleString()} 两，改派不重复支给。
                          </div>
                          {candidates.length ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {candidates.map((c) => (
                                <button
                                  key={c.officialId}
                                  type="button"
                                  onClick={() => {
                                    onAssignMinistryEnvoy(project.ministry, c.officialId);
                                    setEnvoyFor(null);
                                  }}
                                  className="rounded border border-[var(--color-paper-deep)] p-2 text-left hover:border-[var(--color-cinnabar)] transition"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-serif text-xs font-semibold text-[var(--color-ink)]">{c.name} · {pinLabelForDisplay(c.rankLabel)}</span>
                                    <span className={`text-[10px] shrink-0 ${c.suitability === '相碍' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
                                      {c.suitability}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">{c.source} · {c.officeLabel} · {c.factionLabel}</div>
                                  <div className="text-[10px] text-[var(--color-ink-soft)] mt-1 leading-relaxed">{c.note}</div>
                                  <div className="text-[10px] text-[var(--color-ink-muted)] mt-1">
                                    {project.envoy ? '改派不另支银' : `公费 ${envoyCostFor(c.source).toLocaleString()} 两`}
                                  </div>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[11px] text-[var(--color-ink-muted)]">
                              今岁无合资格重臣可遣；此务仍由本部堂官奉行。
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(agenda?.proposals.map((p) => p.ministry) ?? [...SIX_MINISTRIES, 'dali_qing']).map((mid) => {
              const def = CENTRAL_OFFICES[mid];
              const slot = state.centralOffices[mid]!;
              const holder = slot.holderId ? state.officials[slot.holderId] : undefined;
              const eff = getMinistryEfficiency(state, mid);
              const proposal = agenda?.proposals.find((p) => p.ministry === mid);
              const project = agendaProjects.find((p) => p.ministry === mid);
              const report = agendaReports.find((r) => r.ministry === mid);
              const overseen = project?.oversightTurns.includes(state.turn) ?? false;
              const picked = selectedAgenda.includes(mid) || agendaSelected.includes(mid);
              // 缺员判定用实时在任状态（eff.vacant），不读建表快照：开局补官后当年即可择入岁议。
              const pickLocked = agendaPhase !== 'proposal' || agendaProjects.length > 0 || eff.vacant;
              const tone = eff.label === '得力' ? 'text-[var(--color-jade)]' : eff.label === '废弛' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-soft)]';
              const body = agendaPhase === 'report'
                ? report ? (
                  <div className="space-y-1">
                    <div className="font-medium text-[var(--color-ink-soft)]">
                      {report.name} · {report.grade} · {report.holderName}
                    </div>
                    <div>{report.effectNote || '奉行记录未详。'}</div>
                    <div>{report.consequenceNote}</div>
                  </div>
                ) : <div>今岁未列岁务，无课可报。</div>
                : project ? (
                  <div className="space-y-1">
                    <div className="font-medium text-[var(--color-ink-soft)]">今岁岁务：{project.name}</div>
                    <div>{project.stageNotes.slice(-1)[0] ?? (agendaPhase === 'proposal' ? '已钦定，待夏奉行。' : '尚无回报，待季末入账。')}</div>
                    <div>督责 {project.oversightTurns.length} 次 · 主官 {project.holderName || '缺员'}</div>
                  </div>
                ) : proposal ? (
                  <div className="space-y-1">
                    <div className="font-medium text-[var(--color-ink-soft)]">岁议：{proposal.name}</div>
                    <div>{proposal.summary}</div>
                    <div>{proposal.riskNote} · {eff.vacant ? '缺员不可钦定' : `主官${suitabilityFor(state, mid, eff.vacant)}`}</div>
                    <div>费银 {proposal.costSilver.toLocaleString()} 两</div>
                  </div>
                ) : <div>岁务未立。</div>;

              return (
                <PersonCard
                  key={mid}
                  layout="card"
                  portraitSize="md"
                  tone={holder ? 'paper' : 'muted'}
                  portraitSrc={getOfficePortrait(mid)}
                  portraitAlt={holder ? holder.name : def.name}
                  portraitMuted={!holder}
                  name={holder ? (
                    <PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />
                  ) : (
                    <span className="text-[var(--color-cinnabar)]">空缺</span>
                  )}
                  role={def.name}
                  status={<span className={`font-medium ${tone}`}>{eff.label}</span>}
                  meta={holder
                    ? `${FACTION_META[holder.faction].name} · 忠诚${getQualitativeLoyalty(holder.loyalty, holder.intelLevel ?? 0)} · 任 ${holder.tenureSeasons} 季`
                    : `空缺已 ${slot.vacantSeasons} 季 · ${mid === 'dali_qing' ? '三法司覆核暂缺' : '政务折损'}`}
                  details={def.summary}
                  body={<div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">{body}</div>}
                  actionsAlign="between"
                  actions={(
                    <>
                      <button
                        type="button"
                        onClick={() => onInspectOffice(mid)}
                        className="btn-base btn-ghost btn-sm"
                      >
                        卷宗 / 任免
                      </button>
                      {agendaPhase === 'proposal' ? (
                        <button
                          type="button"
                          disabled={pickLocked}
                          onClick={() => toggleAgendaPick(mid, pickLocked)}
                          className="btn-base btn-accent btn-sm"
                        >
                          {agendaProjects.length ? '岁务已定' : picked ? '已择入' : '择入岁议'}
                        </button>
                      ) : agendaPhase === 'execution' ? (
                        <button
                          type="button"
                          disabled={!project || !holder || overseen}
                          onClick={() => onOverseeMinistryAgenda(mid)}
                          className="btn-base btn-accent btn-sm"
                        >
                          {!project ? '今岁未与' : overseen ? '本季已督' : holder ? '督责' : '主官缺员'}
                        </button>
                      ) : (
                        <button type="button" disabled className="btn-base btn-ghost btn-sm">
                          {report ? `岁报·${report.grade}` : '今岁未与'}
                        </button>
                      )}
                    </>
                  )}
                />
              );
            })}
          </div>
        </HallSection>
      )}

      {subView === 'archive' && (
        <HallSection
          zone="display"
          title="已批卷宗"
          subtitle="宣政殿近期已裁决军国奏章存照"
          flush
          right={<span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">共 {resolvedMemorials.length} 卷</span>}
        >
          <div className="divide-y divide-[rgba(31,28,24,0.08)]">
            {resolvedMemorials.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--color-ink-muted)]">尚无已批卷宗。</div>
            ) : (
              resolvedMemorials.map((m) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-serif font-semibold text-sm text-[var(--color-ink)]">{m.title}</div>
                    <div className="text-xs text-[var(--color-ink-soft)] mt-0.5">
                      <FoldableBody text={m.resolutionNote ?? ''} />
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)] shrink-0">
                    第 {m.turn} 季 · <PersonNameLink state={state} name={m.senderName} preferredId={m.senderId} kind="official" inspectors={inspectors} />
                  </div>
                </div>
              ))
            )}
          </div>
        </HallSection>
      )}
      </section>
    </div>
  );
};
