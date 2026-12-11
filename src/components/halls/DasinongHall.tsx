import React, { useState } from 'react';
import { AlertTriangle, Coins, Search, Wheat } from 'lucide-react';
import { FACTION_META, getQualitativeResentment } from '../../data/staticData';
import { FinanceActionType, RecruitOptions } from '../../engine/simulation';
import { DaoId, GameState } from '../../types/game';
import {
  financeCost, formatGrain, formatSilver, isTreasuryDeficit,
  silverByGrainAvailable, treasuryDeficitAmount,
} from '../../engine/economyScale';
import { projectPlan, sinongQingLabel } from '../../engine/sinongSystem';
import { turnActionUsed } from '../../engine/turnScope';
import { nationalPolicyBriefLine } from '../../engine/nationalPolicy';
import { clerkReliabilityLine } from '../../engine/clerkReliability';
import { useEscapeClose } from '../../hooks/useEscapeClose';

interface DasinongHallProps {
  state: GameState;
  onFinanceAction: (action: FinanceActionType, daoId?: DaoId, recruitOptions?: RecruitOptions) => void;
  onInvestigateCounty: (countyId: string, method: 'yushi' | 'zhongshi') => void;
  onInspectOffice: (officeId: string) => void;
  /** 遣使勘灾：御史下季回报 / 中使当季得实据（抬宦官势力） */
  onDisasterInquiry?: (daoId: DaoId, method: 'yushi' | 'zhongshi') => void;
  /** 2026-12-03：主动奏请转运（生成转运折交紫宸殿朱批） */
  onRequestTransport?: (daoId: DaoId) => void;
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
}) => {
  const [selectedDaoId, setSelectedDaoId] = useState<DaoId>('qinglan');
  const [onlyAbnormal, setOnlyAbnormal] = useState(false);
  const [zhongshiPreview, setZhongshiPreview] = useState<
    { kind: 'disaster'; daoId: DaoId } | { kind: 'county'; countyId: string; countyName: string } | null
  >(null);
  useEscapeClose(() => setZhongshiPreview(null), Boolean(zhongshiPreview));

  const selectedDao = state.daos[selectedDaoId];
  const daoCounties = Object.values(state.counties).filter((c) => c.daoId === selectedDaoId);
  const filteredCounties = onlyAbnormal
    ? daoCounties.filter((c) => !c.isFrontierFort && (c.vacantSeasons > 0 || c.morale < 45 || c.refugees > 200))
    : daoCounties;

  const hubuHolder = state.centralOffices.hubu.holderId ? state.officials[state.centralOffices.hubu.holderId] : null;
  const gongbuHolder = state.centralOffices.gongbu.holderId ? state.officials[state.centralOffices.gongbu.holderId] : null;
  const sinongHolder = state.centralOffices.dasinong_qing?.holderId ? state.officials[state.centralOffices.dasinong_qing.holderId] : null;
  const sinongTier = sinongQingLabel(state);
  const policyBrief = nationalPolicyBriefLine(state);
  // 2026-12-05：承办官可靠度叙事句（与勾当官可靠度独立）
  const hubuClerk = state.centralOffices.hubu?.holderId ? state.officials[state.centralOffices.hubu.holderId] : undefined;
  const clerkBrief = clerkReliabilityLine(state, hubuClerk);
  // 常平仓按玩家可知的、未赈济灾情判季：瞒报灾不泄漏为套利信息。
  const knownActiveDisaster = !!selectedDao.disaster && !selectedDao.disasterRelieved && (selectedDao.disasterReported || selectedDao.disasterVerified);
  const landPlan = projectPlan(selectedDaoId, 'land_survey');
  const popPlan = projectPlan(selectedDaoId, 'register_population');
  const waterPlan = projectPlan(selectedDaoId, 'water_works');
  const fortPlan = projectPlan(selectedDaoId, 'fortify_border');

  return (
    <div className="space-y-6">
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">司农寺</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            常平仓储 · 钱粮承办 · 按道穿透百县实收 · 清丈编审、水利拨付、赈济与流民招抚
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onInspectOffice('dasinong_qing')}
            className="office-chip border-[var(--color-cinnabar)]"
          >
            司农寺卿（承办）：<strong>{sinongHolder ? `${sinongHolder.name}·${FACTION_META[sinongHolder.faction].name}·${sinongTier}` : `空缺·${sinongTier}`}</strong>
          </button>
          <button
            type="button"
            onClick={() => onInspectOffice('hubu')}
            className="office-chip"
          >
            户部尚书：<strong>{hubuHolder ? `${hubuHolder.name}·${FACTION_META[hubuHolder.faction].name}` : '空缺'}</strong>
          </button>
          <button
            type="button"
            onClick={() => onInspectOffice('gongbu')}
            className="office-chip"
          >
            工部尚书：<strong>{gongbuHolder ? `${gongbuHolder.name}·${FACTION_META[gongbuHolder.faction].name}` : '空缺'}</strong>
          </button>
        </div>
      </div>

      {/* P2-③：国是方针的司农寺简报叙事句，不露数值 */}
      {(policyBrief || clerkBrief) && (
        <div className="text-xs text-[var(--color-ink-soft)] bg-[var(--color-paper)] border border-[var(--color-paper-deep)] p-2.5">
          {policyBrief && <>国是简报：{policyBrief}</>}
          {clerkBrief && <div className={policyBrief ? 'mt-1' : ''}>度支简报：{clerkBrief}，账册出入宜令御史覆核。</div>}
        </div>
      )}

      {/* National Fiscal Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)]">
          <div className="text-xs text-[var(--color-ink-muted)] flex items-center gap-1">
            <Coins className="w-3.5 h-3.5" />
            国库现银
          </div>
          <div className={`font-mono tabular-nums text-xl font-bold mt-1 ${isTreasuryDeficit(state) ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}`}>
            {formatSilver(state.treasury)}
          </div>
          <div className="text-xs text-[var(--color-ink-muted)] mt-1 font-mono tabular-nums">
            上季收 {formatSilver(state.lastSeasonRevenue)} / 支 {formatSilver(state.lastSeasonExpense)}
          </div>
          {isTreasuryDeficit(state) && (
            <div className="text-xs text-[var(--color-cinnabar)] mt-1 font-mono tabular-nums">
              亏空 {formatSilver(treasuryDeficitAmount(state))}{(state.lastDeficitChange ?? 0) !== 0 && `（本季${state.lastDeficitChange! > 0 ? '新增' : '填偿'} ${formatSilver(Math.abs(state.lastDeficitChange!))}）`}
            </div>
          )}
          {(state.stipendArrears ?? 0) > 0 && (
            <div className="text-xs text-[var(--color-ink-muted)] mt-1 font-mono tabular-nums">
              宗室欠禄 {formatSilver(state.stipendArrears!)}（亏空时缓发四成，有结余先补发）
            </div>
          )}
          {/* 2026-12-08：国难权宜——银尽可以常平仓粮折付脚价/赈济 */}
          <div className="text-[11px] text-[var(--color-ink-soft)] mt-2 border-t border-[var(--color-paper-deep)] pt-2 leading-relaxed">
            国难权宜：银不足时，脚价与赈济可以常平仓粮折付（3 石 = 1 两）。本季尚可折银 {formatSilver(silverByGrainAvailable(state))}，已折粮 {formatGrain(state.grainUsedForSilver ?? 0)}。
          </div>
          {(state.legacy?.deficitSeasons ?? 0) >= 3 && (
            <div className="text-[11px] text-[var(--color-cinnabar)] mt-1">
              已连续亏空 {state.legacy.deficitSeasons} 季：军心浮动、转运艰难，宜急筹银粮。
            </div>
          )}
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)]">
          <div className="text-xs text-[var(--color-ink-muted)] flex items-center gap-1">
            <Wheat className="w-3.5 h-3.5" />
            国家常平仓廪
          </div>
          <div className="font-mono tabular-nums text-xl font-bold text-[var(--color-ink)] mt-1">
            {formatGrain(state.grain)}
          </div>
          <div className="text-xs text-[var(--color-ink-muted)] mt-1">
            {state.season === '秋'
              ? '本季秋税征粮入仓（经转运有损耗）'
              : state.season === '夏'
              ? '本季夏税征银入国库，不产粮'
              : '冬春无田赋，靠商税杂课与常平仓'}
          </div>
          <div className="text-[11px] text-[var(--color-ink-muted)] mt-1">
            常平官价 3 两/石：丰年谷贱则平籴储粮，灾年谷贵则平粜济民。
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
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
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between">
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">司农寺主议 · 青苗法</div>
            <div className="text-xs text-[var(--color-ink-soft)] mt-1">
              春夏青黄不接时以官钱贷于本道各县，秋税季连本带息收回；灾年豁免本息，豪强掌寺则息钱被截留。
            </div>
            {Object.values(state.counties).some((c) => c.daoId === selectedDaoId && (c.greenSproutLoan ?? 0) > 0) && (
              <div className="text-[11px] text-[var(--color-ochre)] mt-1">
                本道在贷 {formatSilver(Object.values(state.counties).filter((c) => c.daoId === selectedDaoId).reduce((s, c) => s + (c.greenSproutLoan ?? 0), 0))}，秋后收息。
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={state.season === '秋' || state.season === '冬' || state.treasury < financeCost('green_sprout') || turnActionUsed(state, 'green_sprout')}
            onClick={() => onFinanceAction('green_sprout', selectedDaoId)}
            className="btn-base btn-accent btn-sm mt-2"
          >
            {state.season === '秋' || state.season === '冬'
              ? '青苗春贷（秋冬不可放）'
              : turnActionUsed(state, 'green_sprout')
                ? '青苗春贷（本季已放）'
                : `行青苗法（本钱 ${formatSilver(financeCost('green_sprout'))}）`}
          </button>
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)]">
          <div className="text-xs text-[var(--color-ink-muted)]">天下民心与流民</div>
          {(() => {
            const tier = getMoraleTier(state.nationalMorale);
            return (
              <>
                <div className={`font-serif text-xl font-bold mt-1 ${tier.tone}`}>
                  民心 · {tier.label}
                </div>
                <div className="text-xs text-[var(--color-ink-muted)] mt-1 font-mono tabular-nums">
                  全国流民约 {state.totalRefugees.toLocaleString()} 人
                </div>
                <div className="text-[11px] text-[var(--color-ink-soft)] mt-1.5 leading-relaxed">
                  {tier.note}
                </div>
              </>
            );
          })()}
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between">
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">司农寺承办 · 户部主议：清丈与编审</div>
            <div className="text-xs text-[var(--color-ink-soft)] mt-1">
              当前道：{selectedDao.name}（{landPlan.distanceTier}，清丈约 {landPlan.seasons} 季告成；编审约 {popPlan.seasons} 季告成）。清丈隐田、编审隐丁皆抬高夏秋两税；二事同为跨季工程，一季只可兴一项，寺卿吏治决定成效，豪强世家阻挠则折损。
            </div>
            {!!state.legacy.populationRegistrations && (
              <div className="text-[11px] text-[var(--color-ink-muted)] mt-1">
                已编审 {state.legacy.populationRegistrations} 次 · 清丈 {state.legacy.landSurveySuccesses} 次
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onFinanceAction('register_population', selectedDaoId)}
              className="px-3 py-1.5 text-xs border border-[rgba(31,28,24,0.28)] text-[var(--color-ink)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)] disabled:opacity-40"
            >
              编审人丁（{formatSilver(financeCost('register_population'))} · {popPlan.distanceTier}{popPlan.seasons}季告成）
            </button>
          </div>
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between">
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">户部主议 · 榷课商税</div>
            <div className="text-xs text-[var(--color-ink-soft)] mt-1">
              水陆要津设钞关抽分，每季可征；连征则商力渐疲、豪强怨望。为田赋之外的稳定第二收入。
            </div>
            {!!state.legacy.commercialTaxTotal && (
              <div className="text-[11px] text-[var(--color-ink-muted)] mt-1 font-mono tabular-nums">
                累计入官 {formatSilver(state.legacy.commercialTaxTotal ?? 0)}（榷课 {state.legacy.commercialTaxSeasons ?? 0} 季）
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={turnActionUsed(state, 'commercial_tax')}
            onClick={() => onFinanceAction('commercial_tax')}
            className="mt-2 px-3 py-1.5 text-xs border border-[rgba(31,28,24,0.28)] text-[var(--color-ink)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)] disabled:opacity-40"
          >
            {turnActionUsed(state, 'commercial_tax') ? '榷课商税（本季已征）' : '榷课商税'}
          </button>
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between">
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">户部主议 · 查抄贪腐</div>
            <div className="text-xs text-[var(--color-ink-soft)] mt-1">
              就御史中使已探明之贪员追赃入官，须有实据；得银可观，然涉事派系与百官忠诚俱损。
            </div>
            {!!state.legacy.confiscationTotal && (
              <div className="text-[11px] text-[var(--color-ink-muted)] mt-1 font-mono tabular-nums">
                累计追赃 {formatSilver(state.legacy.confiscationTotal ?? 0)} · 查办 {state.legacy.corruptionCasesHandled} 案
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={turnActionUsed(state, 'confiscate_corruption')}
            onClick={() => onFinanceAction('confiscate_corruption')}
            className="mt-2 px-3 py-1.5 text-xs border border-[rgba(31,28,24,0.28)] text-[var(--color-ink)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)] disabled:opacity-40"
          >
            {turnActionUsed(state, 'confiscate_corruption') ? '查抄贪腐（本季已办）' : '查抄贪腐'}
          </button>
        </div>

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] flex flex-col justify-between">
          <div>
            <div className="text-xs text-[var(--color-ink-muted)]">户部主议 · 国库救急（慎用）</div>
            <div className="text-xs text-[var(--color-ink-soft)] mt-1">加征杂税可即得银 {formatSilver(financeCost('extra_levy'))}，然大伤民心与终局史评。</div>
          </div>
          <button
            type="button"
            disabled={turnActionUsed(state, 'extra_levy')}
            onClick={() => onFinanceAction('extra_levy')}
            className="mt-2 px-3 py-1.5 text-xs border border-[rgba(158,42,43,0.45)] text-[var(--color-cinnabar)] hover:bg-[rgba(158,42,43,0.08)] disabled:opacity-40"
          >
            {turnActionUsed(state, 'extra_levy') ? '加征杂税（本季已征）' : '加征杂税'}
          </button>
        </div>
      </div>

      {/* 转运台账：七道转运使督运的中央调拨与邻道协济 */}
      <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-4">
        <div className="flex items-center justify-between gap-3 border-b border-[rgba(31,28,24,0.1)] pb-2">
          <div className="font-serif font-bold text-sm text-[var(--color-ink)]">转运台账 · 户部七道转运司</div>
          <div className="text-[11px] text-[var(--color-ink-muted)]">
            {Object.values(state.daos).filter((d) => d.transportOfficeId && state.localOffices[d.transportOfficeId]?.holderId).length} / 7 道转运使在任
          </div>
        </div>
        <p className="text-xs text-[var(--color-ink-muted)] py-2">
          本道仓储不敷下季军粮时，可命转运使奏请朝廷调拨或邻道协济；沿途计耗，脚价由国库支给（银不足可以粮折兑）。折子呈紫宸殿朱批后施行。
          {onRequestTransport && (
            <button
              type="button"
              onClick={() => onRequestTransport(selectedDaoId)}
              className="ml-2 px-2 py-1 text-[11px] border border-[rgba(31,28,24,0.28)] text-[var(--color-ink)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)]"
            >
              奏请转运 ›
            </button>
          )}
        </p>
        {(() => {
          const pending = (state.memorials ?? []).filter(
            (m) => m.kind === 'transport_relief' && !m.resolved,
          );
          return pending.length > 0 ? (
            <div className="mb-2 px-2 py-1.5 text-[11px] text-[var(--color-ochre)] border border-[rgba(158,110,42,0.3)] bg-[var(--color-paper)]">
              待批转运折 {pending.length} 道：{pending.slice(0, 3).map((m) => (m.daoId ? state.daos[m.daoId as keyof typeof state.daos]?.name ?? m.id : m.id)).join('、')}
              {pending.length > 3 ? ' 等' : ''}。脚价不足时可以常平仓粮折付，无须空等。
            </div>
          ) : null;
        })()}
        {(state.transportLedger ?? []).length === 0 ? (
          <p className="text-xs text-[var(--color-ink-muted)] py-2">尚无转运记录。</p>
        ) : (
          <div className="divide-y divide-[rgba(31,28,24,0.08)]">
            {(state.transportLedger ?? []).slice(0, 6).map((e, i) => (
              <div key={`${e.turn}-${e.toDaoId}-${i}`} className="py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--color-ink)]">
                  {e.fromName} → {e.toName}
                  <span className="text-[var(--color-ink-muted)] ml-2">
                    {e.mode === 'central' ? '中央调拨' : '邻道协济'} · {e.turn} 回合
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

      {/* Dao Selector + Dao-Level Projects */}
      <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-5">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[rgba(31,28,24,0.1)] pb-3">
          {Object.values(state.daos).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setSelectedDaoId(d.id)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedDaoId === d.id
                  ? 'bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]'
                  : 'bg-[var(--color-paper-muted)] text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'
              }`}
            >
              {d.name}
              {d.disaster && (d.disasterReported || d.disasterVerified) ? `【${d.disaster}】`
                : d.disasterConcealed && !d.disasterVerified ? '【风闻有异】' : ''}
            </button>
          ))}
        </div>

        {/* Selected Dao Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--color-ink-soft)]">
            <strong className="font-serif text-base text-[var(--color-ink)] mr-2">{selectedDao.name}</strong>
            <span>本道仓储 {formatGrain(selectedDao.grainStock)}</span>
            <span className="mx-1.5">·</span>
            <span>城防 {selectedDao.fortification}</span>
            {selectedDao.stallSeasons > 0 && (
              <>
                <span className="mx-1.5">·</span>
                <span className="text-[var(--color-ochre)]">中使巡察震恐中（政务暂滞）</span>
              </>
            )}
          </div>

          {/* 在办工程：按事项与道里远近定期，届期季末告成 */}
          {(() => {
            const active = (state.pendingProjects ?? []).filter((p) => p.status !== 'done');
            if (!active.length) return null;
            return (
              <div className="mb-3 border border-[var(--color-ochre)] bg-[var(--color-paper-muted)] p-2 text-[11px] text-[var(--color-ink-soft)]">
                <div className="font-semibold text-[var(--color-ink)] mb-1">在办工程（按道里远近定期，届期季末告成）</div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {active.map((p) => (
                    <span key={p.id}>
                      {state.daos[p.daoId]?.name} · {p.type === 'land_survey' ? '清丈隐田' : p.type === 'register_population' ? '编审人丁' : p.type === 'water_works' ? '水利屯田' : '修城马场'} · {p.distanceTier ?? '本道'}{(p.seasons ?? Math.max(1, p.dueTurn - p.orderedTurn))}季 · 第{p.dueTurn}季告成
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="space-y-2">
            <div className="text-[11px] text-[var(--color-ink-muted)] font-serif">司农寺承办 · 户部主议</div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => onFinanceAction('land_survey', selectedDaoId)}
                className="px-3 py-1.5 bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] disabled:opacity-40 text-[var(--color-ink)]"
              >
                清丈隐田（{formatSilver(financeCost('land_survey'))} · {landPlan.distanceTier}{landPlan.seasons}季告成）
              </button>
              <button
                type="button"
                onClick={() => onFinanceAction('settle_refugees', selectedDaoId)}
                className="px-3 py-1.5 bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] disabled:opacity-40 text-[var(--color-ink)]"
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
                    className="px-3 py-1.5 bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] disabled:opacity-40 text-[var(--color-ink)]"
                  >
                    {used ? '本季已募兵' : '募本道流民入镇军'}
                  </button>
                );
              })()}
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)] font-serif">工部主议 · 司农寺拨款</div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => onFinanceAction('water_works', selectedDaoId)}
                className="px-3 py-1.5 bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] disabled:opacity-40 text-[var(--color-ink)]"
              >
                水利屯田（{formatSilver(financeCost('water_works'))} · {waterPlan.distanceTier}{waterPlan.seasons}季告成）
              </button>
              <button
                type="button"
                onClick={() => onFinanceAction('fortify_border', selectedDaoId)}
                className="px-3 py-1.5 bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] disabled:opacity-40 text-[var(--color-ink)]"
              >
                修城马场（{formatSilver(financeCost('fortify_border'))} · {fortPlan.distanceTier}{fortPlan.seasons}季告成）
              </button>
            </div>
            <div className="text-[11px] text-[var(--color-ink-muted)] font-serif">司农寺经办 · 即时生效</div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {selectedDao.disaster && !selectedDao.disasterRelieved && (selectedDao.disasterReported || selectedDao.disasterVerified) && onDisasterInquiry && (
                <>
                  <button
                    type="button"
                    onClick={() => onDisasterInquiry(selectedDaoId, 'yushi')}
                    className="px-3 py-1.5 border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]"
                    title="御史下季回报，或为地方一致口径所蒙"
                  >
                    遣御史勘灾
                  </button>
                  <button
                    type="button"
                    onClick={() => setZhongshiPreview({ kind: 'disaster', daoId: selectedDaoId })}
                    className="px-3 py-1.5 border border-[var(--color-ochre)] text-[var(--color-ochre)]"
                    title="中使当季可望得实据，然耗银不赀、本道停摆、宦官势盛"
                  >
                    遣中使密查
                  </button>
                </>
              )}
              {selectedDao.disaster && !selectedDao.disasterRelieved && (selectedDao.disasterReported || selectedDao.disasterVerified) && (
                <button
                  type="button"
                  onClick={() => onFinanceAction('relieve_disaster', selectedDaoId)}
                  className="px-3 py-1.5 bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] disabled:opacity-40 flex items-center gap-1"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  开仓赈济{selectedDao.disaster}（24,000两·24万石）
                </button>
              )}
            </div>
          </div>
        </div>

        {/* County Ledger Table (penetrating down to all 103 counties/forts!) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-serif font-semibold text-sm text-[var(--color-ink)]">
              {selectedDao.name}县级钱粮账册（共 {daoCounties.length} 县/寨/堡）
            </span>
            <label className="flex items-center gap-1.5 cursor-pointer text-[var(--color-ink-soft)]">
              <input
                type="checkbox"
                checked={onlyAbnormal}
                onChange={(e) => setOnlyAbnormal(e.target.checked)}
                className="accent-[var(--color-cinnabar)]"
              />
              仅看账目异常或空缺县
            </label>
          </div>

          <div className="overflow-x-auto border border-[rgba(31,28,24,0.12)]">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[var(--color-paper-muted)] text-[var(--color-ink-soft)]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">县 / 寨 / 堡</th>
                  <th className="py-2.5 px-3 font-medium">所属府州军</th>
                  <th className="py-2.5 px-3 font-medium">现任长官</th>
                  <th className="py-2.5 px-3 font-medium">县尉（武）</th>
                  <th className="py-2.5 px-3 font-medium text-right">额定两税</th>
                  <th className="py-2.5 px-3 font-medium text-right">民心 / 流民</th>
                  <th className="py-2.5 px-3 font-medium text-right">基层核查</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(31,28,24,0.08)] bg-[var(--color-paper-bright)]">
                {filteredCounties.map((c) => {
                  const pf = state.prefectures[c.prefectureId];
                  return (
                    <tr key={c.id} className="hover:bg-[var(--color-paper)]">
                      <td className="py-2.5 px-3 font-medium text-[var(--color-ink)]">
                        {c.name}
                        {c.manUnrest && c.manUnrest > 0 ? (
                          <span className="ml-1.5 text-[var(--color-ochre)]">· 归流怨{getQualitativeResentment(c.manUnrest)}</span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--color-ink-soft)]">{pf?.name ?? '—'}</td>
                      <td className="py-2.5 px-3 text-[var(--color-ink-soft)]">
                        {c.magistrateName ? (
                          <span>
                            {c.magistrateName}
                            {c.monitoredByEunuch ? '（密监中）' : ''}
                          </span>
                        ) : (
                          <span className="text-[var(--color-cinnabar)]">空缺（署理 {c.vacantSeasons}季）</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--color-ink-soft)]">
                        {c.type === '县'
                          ? c.marshalName ?? <span className="text-[var(--color-cinnabar)]">未设</span>
                          : <span className="text-[var(--color-ink-muted)]">—</span>}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--color-ink)]">
                        {c.isFrontierFort ? '无税源' : formatSilver(c.taxBase)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[var(--color-ink-soft)]">
                        <span className={`${getMoraleTier(c.morale).tone}`}>{getMoraleTier(c.morale).label}</span>
                        <span className="font-mono tabular-nums ml-1.5">· {c.refugees}人流民</span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {c.isFrontierFort ? (
                          <span className="text-[var(--color-ink-muted)]">归边军</span>
                        ) : c.underInvestigation ? (
                          <span className="text-[var(--color-ochre)]">核查中</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onInvestigateCounty(c.id, 'yushi')}
                              className="text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] underline underline-offset-2 disabled:opacity-40"
                            >
                              御史查
                            </button>
                            <button
                              type="button"
                              disabled={state.treasury < 36000}
                              onClick={() => setZhongshiPreview({ kind: 'county', countyId: c.id, countyName: c.name })}
                              className="text-[var(--color-cinnabar)] hover:underline disabled:opacity-40 inline-flex items-center gap-0.5"
                            >
                              <Search className="w-3 h-3" />
                              中使查
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {zhongshiPreview && (
          <div className="modal-backdrop z-[80]" onClick={() => setZhongshiPreview(null)}>
            <div
              className="modal-shell max-w-md border-[var(--color-ochre)] p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="font-serif text-lg font-bold text-[var(--color-ink)] mb-2">遣中使前 · 代价预览</div>
              <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
                {zhongshiPreview.kind === 'disaster'
                  ? `拟遣中使密查本道灾情。预计耗银不赀，当季可望得实据；本道政务暂滞一季，中使得势、宦官势力渐增，地方豪强闻之多生戒备。`
                  : `拟遣中使覆核${zhongshiPreview.countyName}钱粮。预计耗银不赀，当季可望回报；本道政务暂滞一季，宦官势力渐增，豪强多生戒备，日后查核更难。`}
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
        )}
      </div>
    </div>
  );
};
