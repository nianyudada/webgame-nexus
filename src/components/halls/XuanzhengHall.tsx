import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Building2,
  Gavel,
  Landmark,
  Megaphone,
  MessageSquare,
  ScrollText,
  UserPlus,
  Users,
} from 'lucide-react';
import { CENTRAL_OFFICES, FACTION_META, getQualitativeLoyalty } from '../../core/data/staticData';
import { isXuanzhengMemorial } from '../../core/data/memorialRouting';
import { AdditionalTaxId, CentralOfficeId, CourtDebate, CourtQuestionId, DaoId, GameState, MinistryId, NationalPolicyId, TuituiTarget } from '../../core/types/game';
import { NATIONAL_POLICY_TEXT, nationalPolicyLine } from '../../core/engine/nationalPolicy';
import { effectiveAppraisalStrictness } from '../../core/engine/governanceAppraisal';
import { formatYear } from '../../core/utils/chrono';
import { activeDebateUsedThisSeason } from '../../core/engine/activeDebateSystem';
import { getMinistryEfficiency, MINISTRY_ORDERS, SIX_MINISTRIES } from '../../core/engine/ministrySystem';
import { ArchiveInspectors } from '../../core/engine/personArchiveRef';
import { buildVacancyOverview } from '../../core/engine/vacancyOverview';
import { PersonNameLink } from '../PersonNameLink';
import { HallSection } from '../HallSection';
import { MemorialDesk } from './MemorialDesk';
import { DebatePanel } from './DebatePanel';
import { GrandCourtAssembly } from './GrandCourtAssembly';
import { AnnualArchivePanel } from './AnnualArchivePanel';
import { ActiveDebatePanel } from './xuanzheng/ActiveDebatePanel';
import { ImpeachmentDocket } from './xuanzheng/ImpeachmentDocket';
import { VacancyOverviewPanel } from './xuanzheng/VacancyOverviewPanel';

interface XuanzhengHallProps {
  state: GameState;
  /** 六部堂上：下达部务指令 */
  onIssueMinistryOrder: (id: MinistryId) => void;
  onResolveMemorial: (memorialId: string, choiceId: string, amount?: number) => void;
  onInspectOffice: (officeId: string) => void;
  /** 2026-12-04：奏章署名/候选人/弹劾人可点卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectCounty?: (countyId: string) => void;
  onInspectEmperor?: () => void;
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
  /** P2-③：五年节点国是大议裁决；不传则不渲染国是按钮 */
  onResolveNationalPolicy?: (choice: NationalPolicyId | null) => void;
  /** 三法司定罪折裁决（弹劾案在刑狱页就地定罪） */
  onResolveImpeachmentVerdict?: (caseId: string, choiceId: string) => void;
  /** 外部请求跳转的子视图（结算框跳大朝会 / 顶栏久缺角标跳铨政 / 侧栏常驻树点视图） */
  focusSubView?: XuanzhengSubView | null;
  focusToken?: number;
}

const COURT_OFFICE_GROUPS: { title: string; ids: CentralOfficeId[] }[] = [
  { title: '三省主官（起草 · 封驳 · 执行）', ids: ['shangshuling', 'zhongshuling', 'shizhong'] },
  { title: '六部尚书（行政主干）', ids: ['libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu'] },
  { title: '监察与文教', ids: ['yushi_zhongcheng', 'hanlin_xueshi', 'zongzheng_qing', 'dasinong_qing'] },
  { title: '豪强列席（观风参议 · 无实权）', ids: ['guanfeng_1', 'guanfeng_2', 'guanfeng_3'] },
];

const TURN_SEASONS = ['春', '夏', '秋', '冬'] as const;

function turnPeriodLabel(turn: number): string {
  const year = Math.max(1, Math.floor((turn - 1) / 4) + 1);
  return `${formatYear(year)}${TURN_SEASONS[(turn - 1) % 4] ?? ''}`;
}

/** 朝班公问区展示当前殿最政策档位与三年窗口；旧档无窗口字段时按旧例显示。 */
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
  onIssueMinistryOrder,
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
}) => {
  const inspectors: ArchiveInspectors = { onInspectOfficial, onInspectPersonage, onInspectCounty, onInspectEmperor };
  const policyLine = nationalPolicyLine(state);
  const appraisalLine = appraisalPolicyLineOf(state);
  const policyTag = state.nationalPolicy?.id ? NATIONAL_POLICY_TEXT[state.nationalPolicy.id] : '循旧制';
  const [subView, setSubView] = useState<XuanzhengSubView>('memorials');
  const [vacancyShowFilled, setVacancyShowFilled] = useState(false);

  const vacancyOverview = useMemo(() => buildVacancyOverview(state, vacancyShowFilled), [state, vacancyShowFilled]);
  const activeUsed = activeDebateUsedThisSeason(state);

  useEffect(() => {
    if (focusSubView) setSubView(focusSubView);
  }, [focusSubView, focusToken]);

  const pendingMemorialCount = useMemo(
    () => state.memorials.filter((m) => !m.resolved && isXuanzhengMemorial(m)).length,
    [state.memorials],
  );
  const resolvedMemorials = useMemo(
    () => state.memorials.filter((m) => m.resolved && isXuanzhengMemorial(m)).slice(0, 24),
    [state.memorials],
  );
  const openImpeachmentCount = (state.impeachments ?? []).filter((c) => c.status !== 'closed').length;

  const tabClass = (id: XuanzhengSubView) =>
    `tab-item ${subView === id ? 'tab-item-active' : ''}`;

  return (
    <div className="space-y-6">
      {/* 宣政殿抬头与二级页签（页签固定置于标题栏下方） */}
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">宣政殿</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            正衙临朝 · 军国大事面议：谥号 · 立后 · 战争 · 灾异，朝臣在侧以备咨询
          </p>
        </div>
      </div>

      <div className="tab-bar hall-viewbar">
        <button type="button" onClick={() => setSubView('memorials')} className={tabClass('memorials')}>
          <ScrollText className="w-3.5 h-3.5 shrink-0" />
          面议军国（{pendingMemorialCount}）
        </button>
        <button type="button" onClick={() => setSubView('debate')} className={tabClass('debate')}>
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          常朝廷议{state.courtDebate && !state.courtDebate.resolved ? ' · 进行中' : ''}
        </button>
        <button type="button" onClick={() => setSubView('activeConvening')} className={tabClass('activeConvening')}>
          <Megaphone className="w-3.5 h-3.5 shrink-0" />
          诏开廷议{activeUsed ? ' · 本季已用' : ''}
        </button>
        <button type="button" onClick={() => setSubView('grandCourt')} className={tabClass('grandCourt')}>
          <Landmark className="w-3.5 h-3.5 shrink-0" />
          {state.grandCourt ? `大朝会${!state.grandCourt.resolved ? ' · 进行中' : ''}` : '岁计总录'} · {policyTag}
        </button>
        <button type="button" onClick={() => setSubView('impeachments')} className={tabClass('impeachments')}>
          <Gavel className="w-3.5 h-3.5 shrink-0" />
          刑狱 · 三法司（{openImpeachmentCount}）
        </button>
        <button type="button" onClick={() => setSubView('offices')} className={tabClass('offices')}>
          <Users className="w-3.5 h-3.5 shrink-0" />
          三省六部与观风参议
        </button>
        <button type="button" onClick={() => setSubView('ministries')} className={tabClass('ministries')}>
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          六部堂上
        </button>
        <button type="button" onClick={() => setSubView('vacancies')} className={`${tabClass('vacancies')} relative`}>
          <UserPlus className="w-3.5 h-3.5 shrink-0" />
          铨政 · 缺阙台（{vacancyOverview.total}）
          {vacancyOverview.criticalCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold text-white bg-[var(--color-cinnabar)] rounded-full">
              {vacancyOverview.criticalCount}
            </span>
          )}
        </button>
        <button type="button" onClick={() => setSubView('archive')} className={tabClass('archive')}>
          <Archive className="w-3.5 h-3.5 shrink-0" />
          已批卷宗（{resolvedMemorials.length}）
        </button>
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
          onConveneTuitui={onConveneTuituiFromMemorial}
        />
      )}

      {subView === 'impeachments' && (
        <ImpeachmentDocket
          state={state}
          onResolveVerdict={(caseId, choiceId) => onResolveImpeachmentVerdict?.(caseId, choiceId)}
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
                    <div
                      key={oid}
                      className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-serif font-bold text-base text-[var(--color-ink)]">{def.name}</span>
                          <span className="text-xs text-[var(--color-ink-muted)]">{def.department}</span>
                        </div>
                        <div className="mt-2 text-sm">
                          {holder ? (
                            <span className="text-[var(--color-ink)] font-medium">
                              {holder.name}
                              <span className="text-xs text-[var(--color-ink-soft)] font-normal ml-2">
                                {FACTION_META[holder.faction].name} · {holder.age}岁 · 任{holder.tenureSeasons}季
                              </span>
                            </span>
                          ) : (
                            <span className="text-[var(--color-cinnabar)] font-medium">
                              空缺（已缺 {slot.vacantSeasons} 季，政务折损）
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--color-ink-muted)] mt-2 leading-relaxed">{def.summary}</p>
                      </div>

                      <div className="pt-2.5 border-t border-[rgba(31,28,24,0.08)] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--color-ink-muted)] truncate">
                          倾向：{def.preferredFactions.map((f) => FACTION_META[f].name).join('/')}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectOffice(oid)}
                          className={`btn-base btn-sm ${holder ? 'btn-secondary' : 'btn-accent'}`}
                        >
                          {holder ? '卷宗 / 任免' : '遴选补位'}
                        </button>
                      </div>
                    </div>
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
          title="六部堂上 · 部务与缺政"
          subtitle="六部尚书各掌一部，每部可下一道部务指令（有冷却期）；缺员则铨补、兵籍、刑狱、城防、科场各有实损。"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SIX_MINISTRIES.map((mid) => {
              const def = CENTRAL_OFFICES[mid];
              const slot = state.centralOffices[mid];
              const holder = slot.holderId ? state.officials[slot.holderId] : undefined;
              const eff = getMinistryEfficiency(state, mid);
              const order = MINISTRY_ORDERS[mid];
              const affair = state.ministryAffairs?.[mid];
              const onCooldown = (affair?.cooldownUntil ?? -1) > state.turn;
              const tone = eff.label === '得力' ? 'text-[var(--color-jade)]' : eff.label === '废弛' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-soft)]';
              return (
                <div key={mid} className="action-card space-y-3">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-serif font-bold text-base text-[var(--color-ink)]">{def.name}</div>
                        <div className="text-[11px] text-[var(--color-ink-muted)]">{def.department}</div>
                      </div>
                      <span className={`text-xs font-medium ${tone}`}>{eff.label}</span>
                    </div>
                    {holder ? (
                      <div className="text-xs">
                        <button
                          type="button"
                          onClick={() => onInspectOffice(mid)}
                          className="font-medium text-[var(--color-ink)] hover:text-[var(--color-cinnabar)] underline underline-offset-2"
                        >
                          {holder.name}
                        </button>
                        <span className="ml-2 text-[var(--color-ink-soft)]">
                          {FACTION_META[holder.faction].name} · 忠诚{getQualitativeLoyalty(holder.loyalty, holder.intelLevel ?? 0)} · 任 {holder.tenureSeasons} 季
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-[var(--color-cinnabar)]">
                        空缺已 {slot.vacantSeasons} 季 · 政务折损
                      </div>
                    )}
                    <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">{def.summary}</div>
                    <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed border-t border-[rgba(31,28,24,0.08)] pt-2">
                      {affair?.effectNote && affair.orderTurn !== undefined && state.turn - affair.orderTurn <= 1
                        ? `近令：${affair.effectNote}`
                        : `可下：${order.name} — ${order.summary}`}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[rgba(31,28,24,0.08)]">
                    <button
                      type="button"
                      onClick={() => onInspectOffice(mid)}
                      className="btn-base btn-ghost btn-sm"
                    >
                      卷宗 / 任免
                    </button>
                    <button
                      type="button"
                      disabled={!holder || onCooldown || (affair?.orderTurn !== undefined && state.turn - affair.orderTurn <= 1)}
                      onClick={() => onIssueMinistryOrder(mid)}
                      className="btn-base btn-accent btn-sm"
                    >
                      {onCooldown ? `冷却至第 ${affair?.cooldownUntil} 季` : '下令'}
                    </button>
                  </div>
                </div>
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
                    <div className="text-xs text-[var(--color-ink-soft)] mt-0.5">{m.resolutionNote}</div>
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
    </div>
  );
};
