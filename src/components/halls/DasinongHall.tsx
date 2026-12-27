import React, { useState } from 'react';
import { AlertTriangle, Coins, Wheat } from 'lucide-react';
import { getQualitativeResentment, getShortFortificationLabel } from '../../core/data/staticData';
import { newTerritoryGraceLabel } from '../../core/engine/newTerritorySystem';
import { FinanceActionType, RecruitOptions } from '../../core/engine/simulation';
import { DaoId, GameState, SinongOutlineId } from '../../core/types/game';
import {
  financeCost, formatGrain, formatSilver, isTreasuryDeficit,
  silverByGrainAvailable, treasuryDeficitAmount,
} from '../../core/engine/economyScale';
import { projectPlan, sinongQingLabel } from '../../core/engine/sinongSystem';
import {
  SINONG_OUTLINE_OPTIONS,
  currentSinongOutline,
  sinongOutlineBrief,
  sinongOutlinePhase,
  sinongOutlineReliefAdjustment,
} from '../../core/engine/sinongOutlineSystem';
import { reliefCostFor, severityOf } from '../../core/engine/disasterSystem';
import { getRefugeeCurrentBrief } from '../../core/engine/refugeeCurrents';
import { turnActionUsed } from '../../core/engine/turnScope';
import { nationalPolicyBriefLine } from '../../core/engine/nationalPolicy';
import { clerkReliabilityLine } from '../../core/engine/clerkReliability';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import { HallSection, MetricCard } from '../HallSection';
import { PresidingOfficeCard } from '../PersonCard';
import { playSound } from '../../core/utils/sound';

interface DasinongHallProps {
  state: GameState;
  onFinanceAction: (action: FinanceActionType, daoId?: DaoId, recruitOptions?: RecruitOptions) => void;
  onInvestigateCounty: (countyId: string, method: 'yushi' | 'zhongshi') => void;
  onInspectOffice: (officeId: string) => void;
  /** 遣使勘灾：御史下季回报 / 中使当季得实据（抬宦官势力） */
  onDisasterInquiry?: (daoId: DaoId, method: 'yushi' | 'zhongshi') => void;
  /** 主动奏请转运（生成转运折交紫宸殿朱批） */
  onRequestTransport?: (daoId: DaoId) => void;
  /** 订立/补立司农寺岁计纲目 */
  onSetSinongOutline?: (mainId: SinongOutlineId, supportId: SinongOutlineId) => void;
}

/** 民心五档：数值不外显，仅示档位文字与注解 */
const MORALE_TIERS = [
  { min: 81, label: '天下归心', note: '万民悦服，倾心拥戴，海内民心所向。', tone: 'text-[var(--color-jade)]' },
  { min: 61, label: '黎庶安乐', note: '百姓安居乐业，感念治政，少有怨言。', tone: 'text-[var(--color-jade)]' },
  { min: 41, label: '舆情平平', note: '境内安定，百姓各安其业，不颂不怨。', tone: 'text-[var(--color-ink)]' },
  { min: 21, label: '群情怏怏', note: '百姓心中多有不快，对当下治理颇有微词。', tone: 'text-[var(--color-ochre)]' },
  { min: 0, label: '民怨沸腾', note: '百姓怨声四起，困苦不满，极易滋生动乱。', tone: 'text-[var(--color-cinnabar)]' },
] as const;
const getMoraleTier = (v: number) => MORALE_TIERS.find((t) => v >= t.min) ?? MORALE_TIERS[MORALE_TIERS.length - 1];

export const DasinongHall: React.FC<DasinongHallProps> = ({
  state,
  onFinanceAction,
  onInvestigateCounty,
  onInspectOffice,
  onDisasterInquiry,
  onRequestTransport,
  onSetSinongOutline,
}) => {
  const [selectedDaoId, setSelectedDaoId] = useState<DaoId>('jingji');
  const [mainOutlineId, setMainOutlineId] = useState<SinongOutlineId>('grain_reserve');
  const [supportOutlineId, setSupportOutlineId] = useState<SinongOutlineId>('land_register');
  const [onlyAbnormal, setOnlyAbnormal] = useState(false);
  const [zhongshiPreview, setZhongshiPreview] = useState<
    { kind: 'disaster'; daoId: DaoId } | { kind: 'county'; countyId: string; countyName: string } | null
  >(null);
  useEscapeClose(() => setZhongshiPreview(null), Boolean(zhongshiPreview));

  const selectedDao = state.daos[selectedDaoId];
  const outlineRelief = sinongOutlineReliefAdjustment(state);
  const baseReliefCost = reliefCostFor(severityOf(selectedDao));
  const adjustedReliefSilver = Math.max(1, Math.round(baseReliefCost.silver * outlineRelief.costMultiplier));
  const adjustedReliefGrain = Math.max(1, Math.round(baseReliefCost.grain * outlineRelief.costMultiplier));
  const daoCounties = Object.values(state.counties).filter((c) => c.daoId === selectedDaoId);
  const filteredCounties = onlyAbnormal
    ? daoCounties.filter((c) => !c.isFrontierFort && (c.vacantSeasons > 0 || c.morale < 45 || c.refugees > 200))
    : daoCounties;

  const sinongTier = sinongQingLabel(state);
  const outlinePhase = sinongOutlinePhase(state);
  const outlineCurrent = currentSinongOutline(state);
  const outlineHistory = state.sinongOutline?.history ?? [];
  const outlineMainOption = SINONG_OUTLINE_OPTIONS.find((o) => o.id === mainOutlineId) ?? SINONG_OUTLINE_OPTIONS[0];
  const outlineSupportOption = SINONG_OUTLINE_OPTIONS.find((o) => o.id === supportOutlineId) ?? SINONG_OUTLINE_OPTIONS[1];
  const canSetOutline = Boolean(
    onSetSinongOutline &&
      (outlinePhase === 'open' || outlinePhase === 'supplement') &&
      !outlineCurrent?.main &&
      mainOutlineId !== supportOutlineId,
  );
  const policyBrief = nationalPolicyBriefLine(state);
  const hubuClerk = state.centralOffices.hubu?.holderId ? state.officials[state.centralOffices.hubu.holderId] : undefined;
  const clerkBrief = clerkReliabilityLine(state, hubuClerk);
  // 常平仓按玩家可知的、未赈济灾情判季：瞒报灾不泄漏为套利信息。
  const knownActiveDisaster = !!selectedDao.disaster && !selectedDao.disasterRelieved && (selectedDao.disasterReported || selectedDao.disasterVerified);
  const landPlan = projectPlan(selectedDaoId, 'land_survey');
  const popPlan = projectPlan(selectedDaoId, 'register_population');
  const waterPlan = projectPlan(selectedDaoId, 'water_works');
  const fortPlan = projectPlan(selectedDaoId, 'fortify_border');
  const moraleTier = getMoraleTier(state.nationalMorale);
  const activeProjects = (state.pendingProjects ?? []).filter((p) => p.status !== 'done');
  // 按道汇总在建工程，供分道标签栏与选中道概览条一眼可知（纯页面层，零随机数影响）
  const projectTypeLabel = (type: string) => type === 'land_survey' ? '清丈隐田'
    : type === 'register_population' ? '编审人丁'
    : type === 'water_works' ? '水利屯田' : '修城马场';
  const projectsByDao = new Map<string, typeof activeProjects>();
  for (const p of activeProjects) {
    const list = projectsByDao.get(p.daoId) ?? [];
    list.push(p);
    projectsByDao.set(p.daoId, list);
  }
  const selectedDaoProjects = projectsByDao.get(selectedDaoId) ?? [];
  const pendingTransports = (state.memorials ?? []).filter((m) => m.kind === 'transport_relief' && !m.resolved);
  const activeTransportCount = Object.values(state.daos).filter(
    (d) => d.transportOfficeId && state.localOffices[d.transportOfficeId]?.holderId
  ).length;
  const greenSproutLoanTotal = Object.values(state.counties)
    .filter((c) => c.daoId === selectedDaoId)
    .reduce((s, c) => s + (c.greenSproutLoan ?? 0), 0);

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：司署与度支（本寺主官与天下度支民情总览） ═══ */}
      <section aria-labelledby="dasinong-overview-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="dasinong-overview-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              司署与度支
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              本寺主官 · 协同堂官 · 国库仓廪 · 天下民心
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => document.getElementById('dasinong-policy-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              岁计与财税 ↓
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('dasinong-dao-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              分道调度 ↓
            </button>
          </div>
        </div>

        <HallSection
          zone="display"
          title="本寺主官与协同堂官"
          subtitle="司农寺卿承办常平仓储与清丈，户部掌财赋调度，工部司水利城防"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <PresidingOfficeCard
              state={state}
              officeId="dasinong_qing"
              layout="card"
              primary
              roleLabel="司农寺卿 · 承办"
              status={<span className="text-[var(--color-cinnabar)] font-medium">{sinongTier}</span>}
              onInspectOffice={onInspectOffice}
            />
            <PresidingOfficeCard
              state={state}
              officeId="hubu"
              layout="card"
              onInspectOffice={onInspectOffice}
            />
            <PresidingOfficeCard
              state={state}
              officeId="gongbu"
              layout="card"
              onInspectOffice={onInspectOffice}
            />
          </div>
        </HallSection>

        <HallSection
          zone="metrics"
          title="天下度支与民情概览"
          subtitle="国库银粮、常平仓储与海内民心流民实时总览"
        >
          <div className="space-y-4">
            {(policyBrief || clerkBrief) && (
              <div className="text-xs text-[var(--color-ink-soft)] bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] px-3.5 py-2.5 leading-relaxed">
                {policyBrief && <div>国是简报：{policyBrief}</div>}
                {clerkBrief && <div className={policyBrief ? 'mt-1' : ''}>度支简报：{clerkBrief}，账册出入宜令御史覆核。</div>}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <MetricCard
                label={<><Coins className="w-3.5 h-3.5" />国库现银</>}
                value={formatSilver(state.treasury)}
                valueClassName={isTreasuryDeficit(state) ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}
                meta={
                  <span className="font-mono tabular-nums">
                    上季收 {formatSilver(state.lastSeasonRevenue)} / 支 {formatSilver(state.lastSeasonExpense)}
                  </span>
                }
                note={
                  <div className="space-y-1">
                    {isTreasuryDeficit(state) && (
                      <div className="text-[var(--color-cinnabar)] font-mono tabular-nums">
                        亏空 {formatSilver(treasuryDeficitAmount(state))}
                        {(state.lastDeficitChange ?? 0) !== 0 &&
                          `（本季${state.lastDeficitChange! > 0 ? '新增' : '填偿'} ${formatSilver(Math.abs(state.lastDeficitChange!))}）`}
                      </div>
                    )}
                    {(state.stipendArrears ?? 0) > 0 && (
                      <div className="font-mono tabular-nums text-[var(--color-ink-muted)]">
                        宗室欠禄 {formatSilver(state.stipendArrears!)}（亏空时缓发部分，有结余先补发）
                      </div>
                    )}
                    {(state.officialSalaryArrears ?? 0) > 0 && (
                      <div className="font-mono tabular-nums text-[var(--color-cinnabar)]">
                        官俸积欠 {formatSilver(state.officialSalaryArrears!)}（亏空时缓发部分，有结余先补发）
                      </div>
                    )}
                    {(state.lastSeasonOfficialSalarySilver ?? 0) > 0 && (
                      <div className="font-mono tabular-nums text-[var(--color-ink-muted)]">
                        上季官俸现银 {formatSilver(state.lastSeasonOfficialSalarySilver!)} · 禄米 {formatGrain(state.lastSeasonOfficialSalaryGrain ?? 0)}
                      </div>
                    )}
                    {(state.lastSeasonReserveStipend ?? 0) > 0 && (
                      <div className="font-mono tabular-nums text-[var(--color-ink-muted)]">
                        上季候缺廪给 {formatSilver(state.lastSeasonReserveStipend!)}（候补 {state.lastSeasonReserveStipendCount ?? 0} 员 · 按县级薄俸给廪）
                      </div>
                    )}
                    {(state.lastSeasonDockedCount ?? 0) > 0 && (
                      <div className="font-mono tabular-nums text-[var(--color-cinnabar)]">
                        上季夺俸停发 {state.lastSeasonDockedCount} 员（夺俸期间本俸全停、加俸亦止）
                      </div>
                    )}
                    {(state.legacy?.deficitSeasons ?? 0) >= 3 && (
                      <div className="text-[var(--color-cinnabar)]">
                        已连续亏空 {state.legacy.deficitSeasons} 季：军心浮动、转运艰难，宜急筹银粮。
                      </div>
                    )}
                  </div>
                }
                footer={
                  <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                    国难权宜：银不足时，脚价与赈济可以常平仓粮折付（3 石 = 1 两）。本季尚可折银 {formatSilver(silverByGrainAvailable(state))}，已折粮 {formatGrain(state.grainUsedForSilver ?? 0)}。折粮抵银系银根告罄时的权宜折算，与下方常平籴粜市价不同，聊备缓急而已。
                  </div>
                }
              />

              <MetricCard
                label={<><Wheat className="w-3.5 h-3.5" />国家常平仓廪</>}
                value={formatGrain(state.grain)}
                meta={
                  state.season === '秋'
                    ? '本季秋税征粮入仓（经转运有损耗）'
                    : state.season === '夏'
                    ? '本季夏税征银入国库，不产粮'
                    : '冬春无田赋，靠商税杂课与常平仓'
                }
                note="常平官价 3 两/石：丰年谷贱则平籴储粮，灾年谷贵则平粜济民。"
                footer={
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={knownActiveDisaster || state.treasury < financeCost('buy_grain')}
                      onClick={() => onFinanceAction('buy_grain', selectedDaoId)}
                      className="btn-base btn-secondary btn-sm"
                    >
                      {knownActiveDisaster
                        ? '平籴（灾年谷贵，不宜收粮）'
                        : `平籴（银${formatSilver(financeCost('buy_grain'))}→粮${Math.round(financeCost('buy_grain') / 3).toLocaleString()}石）`}
                    </button>
                    <button
                      type="button"
                      disabled={!knownActiveDisaster || state.grain < financeCost('sell_grain') / 3}
                      onClick={() => onFinanceAction('sell_grain', selectedDaoId)}
                      className="btn-base btn-secondary btn-sm"
                    >
                      {knownActiveDisaster
                        ? `平粜（粮${Math.round(financeCost('sell_grain') / 3).toLocaleString()}石→银${formatSilver(financeCost('sell_grain'))}）`
                        : '平粜（丰年谷贱，待灾开仓）'}
                    </button>
                  </div>
                }
              />

              <MetricCard
                label="天下民心与流民"
                value={`民心 · ${moraleTier.label}`}
                mono={false}
                valueClassName={moraleTier.tone}
                meta={<span className="font-mono tabular-nums">全国流民约 {state.totalRefugees.toLocaleString()} 人</span>}
                note={<span>{moraleTier.note} {getRefugeeCurrentBrief(state)}</span>}
              />
            </div>
          </div>
        </HallSection>
      </section>

      {/* ═══ 第二部分：岁计与财税（年度岁计纲目与全国财税政令） ═══ */}
      <section
        id="dasinong-policy-section"
        aria-labelledby="dasinong-policy-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="dasinong-policy-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              岁计与财税
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              年度岁计纲目 · 全国财税政令
            </span>
          </div>
          <button
            type="button"
            onClick={() => document.getElementById('dasinong-dao-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="text-xs text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
          >
            分道调度 ↓
          </button>
        </div>

        {/* 司农寺岁计纲目——一年一主一协，春夏可立，冬终课报 */}
        <HallSection
        zone="action"
        title="本寺岁计纲目"
        subtitle="春正订立、夏月补立；一主纲一协纲，全年清丈水利赈济转运青苗依此导向，冬终按实绩课报"
      >
        <div className="space-y-3">
          <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
            {sinongOutlineBrief(state)}
            {outlineCurrent?.status === 'supplemented' && '（夏月补立，岁终课报从粗就起评。）'}
            {outlineCurrent?.status === 'skipped' && '今岁未立纲，钱粮诸务只照常例而行。'}
          </div>

          {outlineCurrent?.main ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="action-card">
                <div className="text-[11px] text-[var(--color-ink-muted)]">主纲</div>
                <div className="font-serif text-base text-[var(--color-ink)] mt-0.5">{outlineCurrent.main.name}</div>
                <div className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">{outlineCurrent.main.note}</div>
              </div>
              <div className="action-card">
                <div className="text-[11px] text-[var(--color-ink-muted)]">协纲</div>
                <div className="font-serif text-base text-[var(--color-ink)] mt-0.5">{outlineCurrent.support?.name ?? '未立'}</div>
                <div className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">{outlineCurrent.support?.note ?? '今岁只立主纲，协纲暂缺。'}</div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="action-card space-y-2">
                <label className="block text-xs font-semibold text-[var(--color-ink)]">主纲</label>
                <select
                  value={mainOutlineId}
                  onChange={(e) => setMainOutlineId(e.target.value as SinongOutlineId)}
                  className="w-full border border-[rgba(31,28,24,0.18)] bg-[var(--color-paper-bright)] text-xs text-[var(--color-ink)] px-2 py-1.5"
                >
                  {SINONG_OUTLINE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
                <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">{outlineMainOption.summary}</div>
                <div className="text-[11px] text-[var(--color-ochre)] leading-relaxed">{outlineMainOption.caution}</div>
              </div>
              <div className="action-card space-y-2">
                <label className="block text-xs font-semibold text-[var(--color-ink)]">协纲</label>
                <select
                  value={supportOutlineId}
                  onChange={(e) => setSupportOutlineId(e.target.value as SinongOutlineId)}
                  className="w-full border border-[rgba(31,28,24,0.18)] bg-[var(--color-paper-bright)] text-xs text-[var(--color-ink)] px-2 py-1.5"
                >
                  {SINONG_OUTLINE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
                <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">{outlineSupportOption.summary}</div>
                <div className="text-[11px] text-[var(--color-ochre)] leading-relaxed">{outlineSupportOption.caution}</div>
              </div>
              <div className="md:col-span-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canSetOutline}
                  onClick={() => onSetSinongOutline?.(mainOutlineId, supportOutlineId)}
                  className="btn-base btn-primary btn-sm"
                >
                  {outlinePhase === 'supplement' ? '补立岁计' : outlinePhase === 'open' ? '订立岁计' : '岁计已过立期'}
                </button>
                {mainOutlineId === supportOutlineId && (
                  <span className="text-[11px] text-[var(--color-cinnabar)]">主纲与协纲不可相同。</span>
                )}
              </div>
            </div>
          )}

          {!!outlineCurrent?.reports?.length && (
            <div className="border border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)] px-3.5 py-2.5">
              <div className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">今岁岁计课报</div>
              <div className="space-y-1">
                {outlineCurrent.reports.map((r) => (
                  <div key={`${r.role}-${r.name}`} className="text-[11px] text-[var(--color-ink-soft)]">
                    <span className="font-medium text-[var(--color-ink)]">{r.role === 'main' ? '主纲' : '协纲'} · {r.name}</span>
                    <span className={`ml-2 ${r.grade === '有成' ? 'text-[var(--color-jade)]' : r.grade === '粗就' ? 'text-[var(--color-ochre)]' : 'text-[var(--color-cinnabar)]'}`}>{r.grade}</span>
                    <span className="ml-2">{r.note}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {outlineHistory.length > 0 && (
            <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
              历年岁计：{outlineHistory.slice(0, 4).map((h) => `${h.year} 年 ${h.summary ?? '未成课报'}`).join('；')}
            </div>
          )}
        </div>
      </HallSection>

      {/* 全国财税政令 */}
      <HallSection
        zone="action"
        title="全国财税政令"
        subtitle={`当前选定承办公道：${selectedDao.name} · 司农寺主议青苗编审，户部主议商税查抄与救急`}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="action-card">
            <div>
              <div className="text-xs font-semibold text-[var(--color-ink)]">司农寺主议 · 青苗法</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                春夏青黄不接时以官钱贷于本道各县，秋税季连本带息收回；灾年豁免本息，豪强掌寺则息钱被截留。
              </p>
              {greenSproutLoanTotal > 0 && (
                <div className="text-[11px] text-[var(--color-ochre)] mt-1.5 font-mono tabular-nums">
                  {selectedDao.name}在贷 {formatSilver(greenSproutLoanTotal)}，秋后收息。
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={state.season === '秋' || state.season === '冬' || state.treasury < financeCost('green_sprout') || turnActionUsed(state, 'green_sprout')}
              onClick={() => onFinanceAction('green_sprout', selectedDaoId)}
              className="btn-base btn-accent btn-sm mt-3 self-start"
            >
              {state.season === '秋' || state.season === '冬'
                ? '青苗春贷（秋冬不可放）'
                : turnActionUsed(state, 'green_sprout')
                  ? '青苗春贷（本季已放）'
                  : `行青苗法（本钱 ${formatSilver(financeCost('green_sprout'))}）`}
            </button>
          </div>

          <div className="action-card">
            <div>
              <div className="text-xs font-semibold text-[var(--color-ink)]">司农寺承办 · 编审人丁</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                当前道：{selectedDao.name}（{landPlan.distanceTier}，清丈约 {landPlan.seasons} 季告成；编审约 {popPlan.seasons} 季告成）。清丈隐田、编审隐丁皆抬高夏秋两税，一季只可兴一项。
              </p>
              {!!state.legacy.populationRegistrations && (
                <div className="text-[11px] text-[var(--color-ink-muted)] mt-1.5 font-mono tabular-nums">
                  已编审 {state.legacy.populationRegistrations} 次 · 清丈 {state.legacy.landSurveySuccesses} 次
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onFinanceAction('register_population', selectedDaoId)}
              className="btn-base btn-secondary btn-sm mt-3 self-start"
            >
              编审人丁（{formatSilver(financeCost('register_population'))} · {popPlan.distanceTier}{popPlan.seasons}季）
            </button>
          </div>

          <div className="action-card">
            <div>
              <div className="text-xs font-semibold text-[var(--color-ink)]">户部主议 · 榷课商税</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                水陆要津设钞关抽分，每季可征；连征则商力渐疲、豪强怨望。为田赋之外的稳定第二收入。
              </p>
              {!!state.legacy.commercialTaxTotal && (
                <div className="text-[11px] text-[var(--color-ink-muted)] mt-1.5 font-mono tabular-nums">
                  累计入官 {formatSilver(state.legacy.commercialTaxTotal ?? 0)}（榷课 {state.legacy.commercialTaxSeasons ?? 0} 季）
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={turnActionUsed(state, 'commercial_tax')}
              onClick={() => onFinanceAction('commercial_tax')}
              className="btn-base btn-secondary btn-sm mt-3 self-start"
            >
              {turnActionUsed(state, 'commercial_tax') ? '榷课商税（本季已征）' : '榷课商税'}
            </button>
          </div>

          <div className="action-card">
            <div>
              <div className="text-xs font-semibold text-[var(--color-ink)]">户部主议 · 查抄贪腐</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                就御史中使已探明之贪员追赃入官，须有实据；得银可观，然涉事派系与百官忠诚俱损。
              </p>
              {!!state.legacy.confiscationTotal && (
                <div className="text-[11px] text-[var(--color-ink-muted)] mt-1.5 font-mono tabular-nums">
                  累计追赃 {formatSilver(state.legacy.confiscationTotal ?? 0)} · 查办 {state.legacy.corruptionCasesHandled} 案
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={turnActionUsed(state, 'confiscate_corruption')}
              onClick={() => onFinanceAction('confiscate_corruption')}
              className="btn-base btn-secondary btn-sm mt-3 self-start"
            >
              {turnActionUsed(state, 'confiscate_corruption') ? '查抄贪腐（本季已办）' : '查抄贪腐'}
            </button>
          </div>

          <div className="action-card">
            <div>
              <div className="text-xs font-semibold text-[var(--color-cinnabar)]">户部主议 · 国库救急（慎用）</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                加征杂税可即得银 {formatSilver(financeCost('extra_levy'))}，然大伤民心与终局史评。
              </p>
            </div>
            <button
              type="button"
              disabled={turnActionUsed(state, 'extra_levy')}
              onClick={() => onFinanceAction('extra_levy')}
              className="btn-base btn-danger btn-sm mt-3 self-start"
            >
              {turnActionUsed(state, 'extra_levy') ? '加征杂税（本季已征）' : '加征杂税'}
            </button>
          </div>
        </div>
      </HallSection>
      </section>

      {/* ═══ 第三部分：分道调度与账册（工程赈济 / 转运台账 / 县级钱粮账册） ═══ */}
      <section
        id="dasinong-dao-section"
        aria-labelledby="dasinong-dao-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="dasinong-dao-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              分道调度与账册
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              分道工程赈济 · 转运台账 · 县级钱粮账册
            </span>
          </div>
          <span className="text-xs text-[var(--color-ink-muted)]">
            当前选道：{selectedDao.name}
          </span>
        </div>

        <HallSection
        zone="action"
        title="分道工程与赈灾调度"
        subtitle="择道查看本道仓储城防，下令清丈、水利、修城、招抚与灾情勘赈"
      >
        <div className="space-y-4">
          <div className="tab-bar">
            {Object.values(state.daos).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  if (selectedDaoId !== d.id) playSound('wood');
                  setSelectedDaoId(d.id);
                }}
                className={`tab-item ${selectedDaoId === d.id ? 'tab-item-active' : ''}`}
              >
                {d.name}
                {projectsByDao.has(d.id) && (
                  <span className="ml-1 text-[var(--color-ochre)] font-semibold">【营造中】</span>
                )}
                {d.disaster && (d.disasterReported || d.disasterVerified)
                  ? `【${d.disaster}】`
                  : d.disasterConcealed && !d.disasterVerified
                    ? '【风闻有异】'
                    : ''}
              </button>
            ))}
          </div>

          {/* 选中道状态概览条 */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] text-xs text-[var(--color-ink-soft)]">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="font-serif text-base text-[var(--color-ink)]">{selectedDao.name}</strong>
              <span>· 本道仓储 <strong className="font-mono tabular-nums text-[var(--color-ink)]">{formatGrain(selectedDao.grainStock)}</strong></span>
              <span>· 城防 <strong className="text-[var(--color-ink)]">{getShortFortificationLabel(selectedDao.fortification)}</strong></span>
              {selectedDao.stallSeasons > 0 && (
                <span className="text-[var(--color-ochre)] font-medium">· 中使巡察震恐中（政务暂滞）</span>
              )}
              {selectedDaoProjects.length > 0 && (
                <span className="text-[var(--color-ochre)] font-medium">
                  · 本道现有 {selectedDaoProjects.length} 项在建工程（{selectedDaoProjects
                    .map((p) => `${projectTypeLabel(p.type)}·第${p.dueTurn}季告成`).join('、')}）
                </span>
              )}
            </div>
            {onRequestTransport && (
              <button
                type="button"
                onClick={() => onRequestTransport(selectedDaoId)}
                className="btn-base btn-secondary btn-sm"
              >
                奏请向本道转运 ›
              </button>
            )}
          </div>

          {activeProjects.length > 0 && (
            <div className="border border-[var(--color-ochre)]/60 bg-[var(--color-paper)] px-3.5 py-2.5 text-[11px] text-[var(--color-ink-soft)]">
              <div className="font-semibold text-[var(--color-ink)] mb-1">在办工程（按道里远近定期，届期季末告成）</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {activeProjects.map((p) => (
                  <span key={p.id}>
                    {state.daos[p.daoId]?.name} · {p.type === 'land_survey' ? '清丈隐田' : p.type === 'register_population' ? '编审人丁' : p.type === 'water_works' ? '水利屯田' : '修城马场'} · {p.distanceTier ?? '本道'}{(p.seasons ?? Math.max(1, p.dueTurn - p.orderedTurn))}季 · 第{p.dueTurn}季告成
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            <div className="action-card space-y-2.5">
              <div className="text-[11px] text-[var(--color-ink-muted)] font-serif font-semibold">司农寺承办 · 户部主议</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onFinanceAction('land_survey', selectedDaoId)}
                  className="btn-base btn-secondary btn-sm"
                >
                  清丈隐田（{formatSilver(financeCost('land_survey'))} · {landPlan.distanceTier}{landPlan.seasons}季）
                </button>
                <button
                  type="button"
                  onClick={() => onFinanceAction('settle_refugees', selectedDaoId)}
                  className="btn-base btn-secondary btn-sm"
                >
                  招抚流民（12,000两·16万石）
                </button>
                {(() => {
                  const selDao = state.daos[selectedDaoId];
                  const recruitable = selDao?.armyType === '镇军' && (selDao.troops ?? 0) < 40000;
                  const used = turnActionUsed(state, 'recruit', selectedDaoId);
                  return (
                    <button
                      type="button"
                      disabled={!recruitable || used}
                      title={!recruitable ? '流民只能编入镇军，且须兵额未满' : used ? '本道本季已募兵' : '募本道流民入镇军，约 24 两/人；边地军管堡寨之丁亦可在枢密院就地募良民'}
                      onClick={() => onFinanceAction('recruit', selectedDaoId, { source: 'stream' })}
                      className="btn-base btn-secondary btn-sm"
                    >
                      {used ? '本季已募兵' : '募本道流民入镇军'}
                    </button>
                  );
                })()}
              </div>
            </div>

            <div className="action-card space-y-2.5">
              <div className="text-[11px] text-[var(--color-ink-muted)] font-serif font-semibold">工部主议 · 司农寺拨款</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onFinanceAction('water_works', selectedDaoId)}
                  className="btn-base btn-secondary btn-sm"
                >
                  水利屯田（{formatSilver(financeCost('water_works'))} · {waterPlan.distanceTier}{waterPlan.seasons}季）
                </button>
                <button
                  type="button"
                  onClick={() => onFinanceAction('fortify_border', selectedDaoId)}
                  className="btn-base btn-secondary btn-sm"
                >
                  修城马场（{formatSilver(financeCost('fortify_border'))} · {fortPlan.distanceTier}{fortPlan.seasons}季）
                </button>
              </div>
            </div>

            <div className="action-card space-y-2.5">
              <div className="text-[11px] text-[var(--color-ink-muted)] font-serif font-semibold">司农寺经办 · 勘灾与赈济</div>
              {knownActiveDisaster ? (
                <div className="flex flex-wrap gap-2">
                  {onDisasterInquiry && (
                    <>
                      <button
                        type="button"
                        onClick={() => onDisasterInquiry(selectedDaoId, 'yushi')}
                        className="btn-base btn-accent btn-sm"
                        title="御史下季回报，或为地方一致口径所蒙"
                      >
                        遣御史勘灾
                      </button>
                      <button
                        type="button"
                        onClick={() => setZhongshiPreview({ kind: 'disaster', daoId: selectedDaoId })}
                        className="btn-base btn-secondary btn-sm border-[var(--color-ochre)] text-[var(--color-ochre)]"
                        title="中使当季可望得实据，然动内帑不赀、宦官势盛、豪强戒备"
                      >
                        遣中使密查
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onFinanceAction('relieve_disaster', selectedDaoId)}
                    className="btn-base btn-primary btn-sm"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    开仓赈济{selectedDao.disaster}（{adjustedReliefSilver.toLocaleString()}两·{Math.round(adjustedReliefGrain / 10000)}万石{outlineRelief.note ? ' · 岁计减费' : ''}）
                  </button>
                </div>
              ) : (
                <div className="text-xs text-[var(--color-ink-muted)]">本道当前无已报未赈之灾情。</div>
              )}
            </div>
          </div>
        </div>
      </HallSection>

      {/* 四、展示区：转运台账 */}
      <HallSection
        zone="display"
        title="转运台账 · 户部七道转运司"
        subtitle="本道仓储不敷下季军粮时，可命转运使奏请朝廷调拨或邻道协济，折子呈紫宸殿朱批后施行"
        right={
          <>
            <span className="text-[11px] text-[var(--color-ink-muted)] font-mono tabular-nums">
              {activeTransportCount} / 7 道转运使在任
            </span>
            {onRequestTransport && (
              <button
                type="button"
                onClick={() => onRequestTransport(selectedDaoId)}
                className="btn-base btn-accent btn-sm"
              >
                奏请转运 ›
              </button>
            )}
          </>
        }
      >
        <div className="space-y-3">
          {pendingTransports.length > 0 && (
            <div className="px-3 py-2 text-[11px] text-[var(--color-ochre)] border border-[rgba(158,110,42,0.3)] bg-[var(--color-paper)]">
              待批转运折 {pendingTransports.length} 道：{pendingTransports.slice(0, 3).map((m) => (m.daoId ? state.daos[m.daoId as keyof typeof state.daos]?.name ?? '转运折' : '转运折')).join('、')}
              {pendingTransports.length > 3 ? ' 等' : ''}。脚价不足时可以常平仓粮折付，无须空等。
            </div>
          )}
          {(state.transportLedger ?? []).length === 0 ? (
            <p className="text-xs text-[var(--color-ink-muted)]">尚无转运记录。</p>
          ) : (
            <div className="divide-y divide-[rgba(31,28,24,0.08)]">
              {(state.transportLedger ?? []).slice(0, 6).map((e, i) => (
                <div key={`${e.turn}-${e.toDaoId}-${i}`} className="py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--color-ink)]">
                    {e.fromName} → {e.toName}
                    <span className="text-[var(--color-ink-muted)] ml-2">
                      {e.mode === 'central' ? '中央调拨' : '邻道协济'} · 第 {e.turn} 季
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-[var(--color-ink-soft)]">
                    发 {formatGrain(e.sent)} · 途耗 {formatGrain(e.sent - e.received)} · 实收 {formatGrain(e.received)} · 脚价 {formatSilver(e.freight)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </HallSection>

      {/* 五、展示区：分道百县钱粮账册 */}
      <HallSection
        zone="display"
        title={`${selectedDao.name}县级钱粮账册`}
        subtitle={`穿透至本道所辖 ${daoCounties.length} 县/寨/堡，可直接遣御史或中使覆核基层账目`}
        flush
        right={
          <label className="flex items-center gap-1.5 cursor-pointer text-xs text-[var(--color-ink-soft)]">
            <input
              type="checkbox"
              checked={onlyAbnormal}
              onChange={(e) => setOnlyAbnormal(e.target.checked)}
              className="accent-[var(--color-cinnabar)]"
            />
            仅看账目异常或空缺县
          </label>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[var(--color-paper-muted)] text-[var(--color-ink-soft)] border-b border-[rgba(31,28,24,0.1)]">
              <tr>
                <th className="py-2.5 px-3.5 font-medium">县 / 寨 / 堡</th>
                <th className="py-2.5 px-3.5 font-medium">所属府州军</th>
                <th className="py-2.5 px-3.5 font-medium">现任长官</th>
                <th className="py-2.5 px-3.5 font-medium">县尉（武）</th>
                <th className="py-2.5 px-3.5 font-medium text-right">额定两税</th>
                <th className="py-2.5 px-3.5 font-medium text-right">民心 / 流民</th>
                <th className="py-2.5 px-3.5 font-medium text-right">基层核查</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(31,28,24,0.08)] bg-[var(--color-paper-bright)]">
              {filteredCounties.map((c) => {
                const pf = state.prefectures[c.prefectureId];
                const graceLabel = newTerritoryGraceLabel(c);
                return (
                  <tr key={c.id} className="hover:bg-[var(--color-paper)]">
                    <td className="py-2.5 px-3.5 font-medium text-[var(--color-ink)]">
                      {c.name}
                      {graceLabel ? (
                        <span className="ml-1.5 text-[var(--color-ink-muted)]">· {graceLabel}</span>
                      ) : null}
                      {c.manUnrest && c.manUnrest > 0 ? (
                        <span className="ml-1.5 text-[var(--color-ochre)]">· 归流怨{getQualitativeResentment(c.manUnrest)}</span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3.5 text-[var(--color-ink-soft)]">{pf?.name ?? '—'}</td>
                    <td className="py-2.5 px-3.5 text-[var(--color-ink-soft)]">
                      {c.magistrateName ? (
                        <span>
                          {c.magistrateName}
                          {c.monitoredByEunuch ? '（密监中）' : ''}
                        </span>
                      ) : (
                        <span className="text-[var(--color-cinnabar)]">空缺（署理 {c.vacantSeasons}季）</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 text-[var(--color-ink-soft)]">
                      {c.type === '县'
                        ? c.marshalName ?? <span className="text-[var(--color-cinnabar)]">未设</span>
                        : <span className="text-[var(--color-ink-muted)]">—</span>}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[var(--color-ink)]">
                      {c.isFrontierFort ? '无税源' : formatSilver(c.taxBase)}
                    </td>
                    <td className="py-2.5 px-3.5 text-right text-[var(--color-ink-soft)]">
                      <span className={getMoraleTier(c.morale).tone}>{getMoraleTier(c.morale).label}</span>
                      <span className="font-mono tabular-nums ml-1.5">· {c.refugees}人流民</span>
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      {c.isFrontierFort ? (
                        <span className="text-[var(--color-ink-muted)]">归边军</span>
                      ) : c.underInvestigation ? (
                        <span className="text-[var(--color-ochre)]">核查中</span>
                      ) : (
                        <div className="inline-flex flex-col items-end gap-1">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onInvestigateCounty(c.id, 'yushi')}
                              className="text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] underline underline-offset-2 disabled:opacity-40"
                            >
                              遣御史核查
                            </button>
                            <button
                              type="button"
                              disabled={(state.imperialPurser?.balance ?? 0) < 24000}
                              onClick={() => setZhongshiPreview({ kind: 'county', countyId: c.id, countyName: c.name })}
                              className="text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] underline underline-offset-2 disabled:opacity-40"
                              title="动内帑·当季得实"
                            >
                              遣中使密查
                            </button>
                          </div>
                          <span className="text-[10px] text-[var(--color-ink-muted)]">中使动内帑 · 当季得实</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </HallSection>
      </section>

      {zhongshiPreview && (
        <div className="modal-backdrop z-[80]" onClick={() => setZhongshiPreview(null)}>
          <div
            className="modal-shell max-w-md overflow-hidden border-[var(--color-ochre)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="font-serif text-base font-bold text-[var(--color-ink)]">遣中使密查 · 请三思</div>
            </div>
            <div className="bg-[#FFFDF9] p-5">
              <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
                {zhongshiPreview.kind === 'disaster'
                  ? '拟遣中使密查本道灾情。预计动内帑不赀，当季可望得实据；中使得势、宦官势力渐增，地方豪强闻之多生戒备。'
                  : `拟遣中使覆核${zhongshiPreview.countyName}钱粮。预计动内帑不赀，当季可望回报；该县钱粮稍减、政务暂滞一季，宦官势力渐增，豪强多生戒备，日后查核更难。`}
              </p>
              <div className="mt-3 text-[11px] text-[var(--color-ink-muted)]">
                以上仅为定性预估，实际损益视地方情形与中使本领而定。
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setZhongshiPreview(null)}
                  className="btn-base btn-secondary btn-md"
                >
                  暂缓
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (zhongshiPreview.kind === 'disaster') {
                      onDisasterInquiry?.(zhongshiPreview.daoId, 'zhongshi');
                    } else {
                      onInvestigateCounty(zhongshiPreview.countyId, 'zhongshi');
                    }
                    setZhongshiPreview(null);
                  }}
                  className="btn-base btn-primary btn-md"
                >
                  仍遣中使
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
