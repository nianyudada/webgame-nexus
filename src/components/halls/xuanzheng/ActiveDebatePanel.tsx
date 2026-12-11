import React, { useState } from 'react';
import { Coins } from 'lucide-react';
import { FACTION_META, getQualitativeMorale } from '../../../core/data/staticData';
import { ActiveDebateDef } from '../../../core/data/activeDebateEventsData';
import { ADDITIONAL_TAX_DEFS, assessTaxResistance, taxResistanceLabel, TAX_PRETEXTS } from '../../../core/engine/taxSystem';
import { availableActiveDebates } from '../../../core/engine/activeDebateSystem';
import { getTuituiTargets } from '../../../core/engine/courtNominationSystem';
import { formatSilver } from '../../../core/engine/economyScale';
import { AdditionalTaxId, CourtDebate, DaoId, GameState, TuituiTarget } from '../../../core/types/game';
import { HallSection, MetricCard } from '../../HallSection';

/**
 * 主动廷议议题卡：财税两题在卡内定制参数，随「诏开廷议」一并写入 courtDebate.taxPlan。
 */
const ActiveDebateCard: React.FC<{
  ev: ActiveDebateDef;
  state: GameState;
  activeUsed: boolean;
  targets: TuituiTarget[];
  selectedKey: string;
  onSelectKey: (key: string) => void;
  onConvene: (eventId: string, target?: TuituiTarget, plan?: CourtDebate['taxPlan']) => void;
}> = ({ ev, state, activeUsed, targets, selectedKey, onSelectKey, onConvene }) => {
  const [taxId, setTaxId] = useState<AdditionalTaxId>('tianmu');
  const [pretext, setPretext] = useState<string>(TAX_PRETEXTS[0]);
  const [years, setYears] = useState<number | null>(2);
  const [eunuch, setEunuch] = useState(false);
  const [forced, setForced] = useState(false);
  const [remissionDao, setRemissionDao] = useState<DaoId>('jingji');
  const [seasons, setSeasons] = useState(1);

  const stat = state.activeDebateStats?.[ev.id];
  const isTuitui = ev.id === 'act_01' || ev.id === 'act_02';
  const isLevy = ev.id === 'act_03';
  const isRemission = ev.id === 'act_04';

  const levyCandidates = (Object.keys(ADDITIONAL_TAX_DEFS) as AdditionalTaxId[])
    .filter((id) => !(state.activeAdditionalTaxes ?? []).some((t) => t.taxId === id));
  const effectiveTaxId = levyCandidates.includes(taxId) ? taxId : (levyCandidates[0] ?? taxId);
  const resistance = isLevy ? assessTaxResistance(state, effectiveTaxId) : 0;
  const highResistance = resistance >= 70;
  const selectedTarget = targets.find((t) => (t.memorialId ?? t.officeId) === selectedKey);
  const plan: CourtDebate['taxPlan'] | undefined = isLevy
    ? { kind: 'levy', taxId: effectiveTaxId, pretext, years, eunuchSupervised: eunuch, forced }
    : isRemission
      ? { kind: 'remission', daoId: remissionDao, seasons }
      : undefined;

  return (
    <div className="action-card space-y-2.5">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="font-serif text-sm font-bold text-[var(--color-ink)]">{ev.title}</div>
          <span className="text-[11px] font-medium text-[var(--color-cinnabar)] whitespace-nowrap">{ev.module}</span>
        </div>
        <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">{ev.briefFull}</p>

        {isTuitui && (
          <div className="space-y-1">
            <div className="text-[10px] text-[var(--color-ink-muted)]">
              {ev.id === 'act_01' ? '择一空阙（州府及以上，未收荐举折）' : '择一未决荐举折（所荐不惬圣意）'}
            </div>
            {targets.length > 0 ? (
              <select
                value={selectedKey}
                onChange={(e) => onSelectKey(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)]"
              >
                {targets.map((t) => (
                  <option key={t.memorialId ?? t.officeId} value={t.memorialId ?? t.officeId}>
                    {t.officeLabel}{t.reason ? ` · ${t.reason}` : ''}{t.recommendedNames ? ` · 原荐${t.recommendedNames}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-[11px] text-[var(--color-cinnabar)]">
                {ev.id === 'act_01' ? '当前无可用空阙；有荐举折者可改用「驳罢举荐」。' : '当前无可驳荐举折；无荐举折者可改用「廷推补缺」。'}
              </div>
            )}
          </div>
        )}

        {isLevy && (
          <div className="p-2.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] space-y-2">
            <div className={`text-[11px] font-serif ${highResistance ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
              廷议{taxResistanceLabel(resistance)}{highResistance ? '（照准无望，须强行下旨）' : ''}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
              <label className="flex items-center gap-1">
                <span className="text-[var(--color-ink-muted)]">税目</span>
                <select value={effectiveTaxId} onChange={(e) => setTaxId(e.target.value as AdditionalTaxId)} className="px-1.5 py-1 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]">
                  {levyCandidates.map((id) => (
                    <option key={id} value={id}>{ADDITIONAL_TAX_DEFS[id].name}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                <span className="text-[var(--color-ink-muted)]">由头</span>
                <select value={pretext} onChange={(e) => setPretext(e.target.value)} className="px-1.5 py-1 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]">
                  {TAX_PRETEXTS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1">
                <span className="text-[var(--color-ink-muted)]">期限</span>
                <select value={years ?? 0} onChange={(e) => { const n = Number(e.target.value); setYears(n === 0 ? null : n); }} className="px-1.5 py-1 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]">
                  <option value={1}>1年</option><option value={2}>2年</option><option value={3}>3年</option><option value={0}>无期限</option>
                </select>
              </label>
            </div>
            {levyCandidates.length === 0 && (
              <div className="text-[10px] text-[var(--color-cinnabar)]">各税目皆已在征，无可再开之税。</div>
            )}
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={eunuch} onChange={(e) => setEunuch(e.target.checked)} className="accent-[var(--color-cinnabar)]" />
                <span className="text-[var(--color-ink-soft)]">遣中使监税（增收·清流怨）</span>
              </label>
              {highResistance && (
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={forced} onChange={(e) => setForced(e.target.checked)} className="accent-[var(--color-cinnabar)]" />
                  <span className="text-[var(--color-cinnabar)]">强行下旨（留把柄）</span>
                </label>
              )}
            </div>
            <div className="text-[10px] text-[var(--color-ink-muted)] leading-relaxed">
              反对：{ADDITIONAL_TAX_DEFS[effectiveTaxId].opposes.map((f) => FACTION_META[f].name).join('、') || '无'}
              {' · '}支持：{ADDITIONAL_TAX_DEFS[effectiveTaxId].supports.map((f) => FACTION_META[f].name).join('、') || '无'}
              {' · '}{ADDITIONAL_TAX_DEFS[effectiveTaxId].longTermCost}
            </div>
          </div>
        )}

        {isRemission && (
          <div className="p-2.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
              <label className="flex items-center gap-1">
                <span className="text-[var(--color-ink-muted)]">蠲免之道</span>
                <select value={remissionDao} onChange={(e) => setRemissionDao(e.target.value as DaoId)} className="px-1.5 py-1 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]">
                  {Object.values(state.daos).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1">
                <span className="text-[var(--color-ink-muted)]">季数</span>
                <select value={seasons} onChange={(e) => setSeasons(Number(e.target.value))} className="px-1.5 py-1 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]">
                  <option value={1}>1季</option><option value={2}>2季</option><option value={3}>3季</option><option value={4}>4季</option>
                </select>
              </label>
            </div>
            <div className="text-[10px] text-[var(--color-ink-muted)]">德政之惠在民心，代价是当年财赋缺口；灾年急蠲可于下方「灾赈急蠲」办理，不占廷议额度。</div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[rgba(31,28,24,0.08)]">
        <div className="text-[11px] text-[var(--color-ink-muted)]">{stat ? `曾议 ${stat.count} 次` : '未曾发起'}</div>
        <button
          type="button"
          disabled={activeUsed || (isTuitui && !selectedTarget) || (isLevy && levyCandidates.length === 0)}
          onClick={() => onConvene(ev.id, selectedTarget, plan)}
          className="btn-base btn-primary btn-sm"
        >
          诏开廷议
        </button>
      </div>
    </div>
  );
};

interface ActiveDebatePanelProps {
  state: GameState;
  activeUsed: boolean;
  onConveneActiveDebate?: (eventId: string, target?: TuituiTarget, plan?: CourtDebate['taxPlan']) => void;
  onAfterConveneToDebate: () => void;
  onRemitTax: (taxId: AdditionalTaxId) => void;
  onGrantRemission: (daoId: DaoId, seasons: number, reason: string) => void;
}

export const ActiveDebatePanel: React.FC<ActiveDebatePanelProps> = ({
  state,
  activeUsed,
  onConveneActiveDebate,
  onAfterConveneToDebate,
  onRemitTax,
  onGrantRemission,
}) => {
  const [tuituiSelection, setTuituiSelection] = useState<Record<string, string>>({});
  const activeList = availableActiveDebates(state);
  const vacancyTargets = getTuituiTargets(state, 'vacancy');
  const rejectedTargets = getTuituiTargets(state, 'rejected');
  const targetKey = (t: TuituiTarget) => t.memorialId ?? t.officeId;
  const targetsOf = (evId: string): TuituiTarget[] =>
    evId === 'act_01' ? vacancyTargets : evId === 'act_02' ? rejectedTargets : [];
  const activeTaxes = state.activeAdditionalTaxes ?? [];

  return (
    <div className="space-y-5">
      {/* 一、指标区：廷议额度与财税加征态势 */}
      <HallSection
        zone="metrics"
        title="廷议额度与财税台账概览"
        subtitle="每季可主动下诏廷议一次；加税与德政蠲免须经廷议定制，同时在征加税不得逾两项"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <MetricCard
            label="本季诏开廷议额度"
            mono={false}
            value={activeUsed ? '本季已用' : '尚可发起 1 次'}
            valueClassName={activeUsed ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}
            meta={<span className="font-mono tabular-nums">已解锁 {activeList.length} / 18 题</span>}
          />
          <MetricCard
            label={<><Coins className="w-3.5 h-3.5" />在征加税项</>}
            value={`${activeTaxes.length} / 2 项`}
            valueClassName={activeTaxes.length > 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}
            meta="同一税目不可叠加"
          />
          <MetricCard
            label="天下民心"
            mono={false}
            value={getQualitativeMorale(state.nationalMorale)}
            meta={`累计蠲免 ${state.legacy.remissionCount ?? 0} 次`}
          />
          <MetricCard
            label="累计加税与积欠"
            value={formatSilver(state.legacy.additionalTaxTotal ?? 0)}
            meta={<span className="font-mono tabular-nums">追征积欠 {formatSilver(state.legacy.arrearsCollected ?? 0)}</span>}
          />
        </div>
      </HallSection>

      {/* 二、功能区：诏开廷议议题卡 */}
      <HallSection
        zone="action"
        title="诏开廷议 · 主动议政"
        subtitle="除每季随机朝议外，陛下可择题主动召集百官公论；若本季常朝廷议未结，新议排入待议依次呈上。"
      >
        <div className="space-y-5">
          {(['early', 'mid', 'late'] as const).map((grp) => {
            const groupEvents = activeList.filter((e) => e.group === grp);
            if (groupEvents.length === 0) return null;
            return (
              <div key={grp} className="space-y-2.5">
                <div className="text-xs font-serif font-bold text-[var(--color-ink-soft)] border-b border-[rgba(31,28,24,0.12)] pb-1">
                  {groupEvents[0].groupLabel}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {groupEvents.map((ev) => {
                    const targets = targetsOf(ev.id);
                    return (
                      <ActiveDebateCard
                        key={ev.id}
                        ev={ev}
                        state={state}
                        activeUsed={activeUsed}
                        targets={targets}
                        selectedKey={tuituiSelection[ev.id] ?? (targets.length ? targetKey(targets[0]) : '')}
                        onSelectKey={(key) => setTuituiSelection((prev) => ({ ...prev, [ev.id]: key }))}
                        onConvene={(eventId, target, plan) => {
                          onConveneActiveDebate?.(eventId, target, plan);
                          if (!state.courtDebate || state.courtDebate.resolved) onAfterConveneToDebate();
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </HallSection>

      {/* 三、功能区：在征加税蠲除与灾赈急蠲 */}
      <HallSection
        zone="action"
        title="在征加税蠲除与灾赈急蠲"
        subtitle="在征加税可随时下诏蠲除；遇灾遇战可直下「灾赈急蠲」，不占本季廷议额度"
      >
        <div className="space-y-4">
          {activeTaxes.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeTaxes.map((tax) => {
                const def = ADDITIONAL_TAX_DEFS[tax.taxId];
                return (
                  <div key={tax.taxId} className="action-card border-[rgba(158,42,43,0.38)] space-y-2.5">
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-serif font-bold text-base text-[var(--color-cinnabar)]">{def.name}</span>
                        <span className="text-[11px] text-[var(--color-ink-muted)] font-mono tabular-nums">
                          第 {tax.startTurn} 季起 · {tax.expiryTurn ? `第 ${tax.expiryTurn} 季止` : '无期限（常制）'}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--color-ink-soft)] mt-1.5 leading-relaxed">{def.summary}</div>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[var(--color-ink-muted)]">
                        <span>由头：{tax.pretext}</span>
                        {tax.forced && <span className="text-[var(--color-cinnabar)]">· 强行下旨</span>}
                        {tax.eunuchSupervised && <span>· 中使监税</span>}
                        {tax.reconsiderCount > 0 && <span className="text-[var(--color-ochre)]">· 朝令夕改×{tax.reconsiderCount}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemitTax(tax.taxId)}
                      className="btn-base btn-secondary btn-sm self-start"
                    >
                      下诏蠲除（当季少此收入，苛敛回落）
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="action-card space-y-2.5">
            <div>
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">灾赈急蠲（不占廷议额度）</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1">
                遇灾、遇战，可下诏减免一地道一季之赋以急救民命；若要主动施恩收买民心，请于上方「诏蠲免赋税」廷议定制。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {Object.values(state.daos).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onGrantRemission(d.id, 1, d.disaster ? `${d.disaster}急蠲` : '灾赈权宜')}
                  className="btn-base btn-secondary btn-sm"
                  title={`急蠲${d.name}一季之赋`}
                >
                  急蠲{d.name.replace(/道$/, '')}
                </button>
              ))}
            </div>
          </div>
        </div>
      </HallSection>
    </div>
  );
};
