import React, { useState } from 'react';
import { Coins } from 'lucide-react';
import { FACTION_META, getQualitativeMorale } from '../../../data/staticData';
import { ActiveDebateDef } from '../../../data/activeDebateEventsData';
import { ADDITIONAL_TAX_DEFS, assessTaxResistance, taxResistanceLabel, TAX_PRETEXTS } from '../../../engine/taxSystem';
import { availableActiveDebates } from '../../../engine/activeDebateSystem';
import { getTuituiTargets } from '../../../engine/courtNominationSystem';
import { formatSilver } from '../../../engine/economyScale';
import { AdditionalTaxId, CourtDebate, DaoId, GameState, TuituiTarget } from '../../../types/game';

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
    <div className="p-3.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="font-serif text-sm font-bold text-[var(--color-ink)]">{ev.title}</div>
        <span className="text-[10px] px-1.5 py-0.5 border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] whitespace-nowrap">{ev.module}</span>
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
              className="w-full px-2 py-1.5 text-xs bg-[var(--color-paper)] border border-[rgba(31,28,24,0.25)] text-[var(--color-ink)]"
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
        <div className="p-2.5 bg-[var(--color-paper-muted)] border border-[rgba(31,28,24,0.1)] space-y-2">
          <div className={`text-[11px] font-serif ${highResistance ? 'text-[var(--color-cinnabar)]' : 'text-[#2B5B4E]'}`}>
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
        <div className="p-2.5 bg-[var(--color-paper-muted)] border border-[rgba(31,28,24,0.1)] space-y-2">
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

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="text-[10px] text-[var(--color-ink-muted)]">{stat ? `曾议 ${stat.count} 次` : '未曾发起'}</div>
        <button
          type="button"
          disabled={activeUsed || (isTuitui && !selectedTarget) || (isLevy && levyCandidates.length === 0)}
          onClick={() => onConvene(ev.id, selectedTarget, plan)}
          className="px-3 py-1.5 text-xs bg-[var(--color-cinnabar)] text-white hover:bg-[var(--color-cinnabar-dark)] disabled:opacity-40 disabled:cursor-not-allowed"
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

  return (
    <div className="space-y-5">
      <div className="p-4 bg-[var(--color-paper-muted)] border border-[rgba(31,28,24,0.12)] space-y-2">
        <div className="font-serif text-sm font-bold text-[var(--color-ink)]">诏开廷议 · 主动议政</div>
        <div className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
          除每季随机朝议外，陛下可就国事主动下诏廷议，令百官列席公论而后圣断。每季限一次，与随机廷议并行——若本季常朝廷议未结，此议排入待议，裁决后依次呈上。
          「廷推补缺」「驳罢举荐」须先择空阙或未决荐举折，由朝班十四席（大朝会期间则为全体列席）各举所知，加权票高者三人候圣择，亦可另择他人。
          「议增减赋税」「诏蠲免赋税」可在议题卡内定制税目、由头、期限与监税方式，裁决后据定制下诏；原「廷议·加税」页签已并于此，财税动作一律经廷议，不再有绕过廷议的直接开征。
        </div>
        <div className={`text-xs ${activeUsed ? 'text-[var(--color-cinnabar)]' : 'text-[#2B5B4E]'}`}>
          {activeUsed ? '本季已发起过廷议，待换季后再举。' : `本季尚可发起一次 · 已解锁 ${activeList.length} / 18 题`}
        </div>
      </div>

      {(['early', 'mid', 'late'] as const).map((grp) => {
        const groupEvents = activeList.filter((e) => e.group === grp);
        if (groupEvents.length === 0) return null;
        return (
          <div key={grp} className="space-y-2">
            <div className="text-xs font-serif font-bold text-[var(--color-ink-soft)] border-b border-[rgba(31,28,24,0.12)] pb-1">
              {groupEvents[0].groupLabel}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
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

      {/* 财税台账：加税/蠲免须经上方廷议；此处只管在征项目与灾赈急蠲 */}
      <div className="border-t border-[rgba(31,28,24,0.12)] pt-5 space-y-4">
        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] space-y-2">
          <div className="flex items-center gap-2 font-serif text-base font-bold text-[var(--color-ink)]">
            <Coins className="w-4 h-4 text-[var(--color-cinnabar)]" />
            财税台账 · 在征加税与蠲免
          </div>
          <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed">
            夏秋两税乃祖制不可轻改，商税随市起伏。国库吃紧时欲加税、欲施恩蠲免，皆须于上方「议增减赋税」「诏蠲免赋税」诏廷议而定，裁决后据定制执行。
            遇灾遇战则可用下方「灾赈急蠲」，此系权宜，不占廷议额度。同时在征加税不得超过两项，同一税目不得叠加；苛敛虽不示数字，却藏于民情奏报与御史弹章。
          </p>
          <div className="flex flex-wrap gap-4 text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
            <span>在征加税：{(state.activeAdditionalTaxes ?? []).length} / 2 项</span>
            <span>民心：{getQualitativeMorale(state.nationalMorale)}</span>
            <span>累计加税收入：{formatSilver(state.legacy.additionalTaxTotal ?? 0)}</span>
            <span>蠲免：{state.legacy.remissionCount ?? 0} 次</span>
            <span>追征积欠：{formatSilver(state.legacy.arrearsCollected ?? 0)}</span>
          </div>
        </div>

        {(state.activeAdditionalTaxes ?? []).length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(state.activeAdditionalTaxes ?? []).map((tax) => {
              const def = ADDITIONAL_TAX_DEFS[tax.taxId];
              return (
                <div key={tax.taxId} className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(158,42,43,0.35)]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif font-bold text-base text-[var(--color-cinnabar)]">{def.name}</span>
                    <span className="text-[10px] text-[var(--color-ink-muted)]">
                      第 {tax.startTurn} 季起 · {tax.expiryTurn ? `第 ${tax.expiryTurn} 季止` : '无期限（常制）'}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--color-ink-soft)] mt-2 leading-relaxed">{def.summary}</div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-[var(--color-ink-muted)]">
                    <span>由头：{tax.pretext}</span>
                    {tax.forced && <span className="text-[var(--color-cinnabar)]">· 强行下旨</span>}
                    {tax.eunuchSupervised && <span>· 中使监税</span>}
                    {tax.reconsiderCount > 0 && <span className="text-[var(--color-ochre)]">· 朝令夕改×{tax.reconsiderCount}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemitTax(tax.taxId)}
                    className="mt-3 px-3 py-1.5 text-xs border border-[rgba(31,28,24,0.28)] text-[var(--color-ink)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)]"
                  >
                    下诏蠲除（当季少此收入，苛敛回落）
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="p-4 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] space-y-3">
          <h3 className="font-serif text-base font-bold text-[var(--color-ink)]">灾赈急蠲（不占廷议额度）</h3>
          <p className="text-xs text-[var(--color-ink-soft)]">
            遇灾、遇战，可下诏减免一地道一季之赋以急救民命。此为权宜之政，不必廷议；若要主动施恩收买民心，则用上方「诏蠲免赋税」廷议定制。
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {Object.values(state.daos).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onGrantRemission(d.id, 1, d.disaster ? `${d.disaster}急蠲` : '灾赈权宜')}
                className="px-3 py-1.5 text-xs bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] text-[var(--color-ink)] disabled:opacity-40"
                title={`急蠲${d.name}一季之赋`}
              >
                急蠲{d.name.replace(/道$/, '')}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
