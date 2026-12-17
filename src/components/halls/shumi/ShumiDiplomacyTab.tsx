import React, { useState } from 'react';
import { FrontierFactionId, GameState } from '../../../core/types/game';
import { ensureFactionRelations, getDiplomacySummary, getDiscordRecommendation } from '../../../core/engine/diplomacy';
import { formatSilver } from '../../../core/engine/economyScale';
import { isFactionAtWar } from '../../../core/engine/simulation';
import { HallSection } from '../../HallSection';

interface ShumiDiplomacyTabProps {
  state: GameState;
  hidden?: boolean;
  onOpenMarket: (factionId: FrontierFactionId) => void;
  onSowDiscord: (spendSilver: number) => void;
  onDeclareWar?: (factionId: FrontierFactionId) => void;
  onMakePeace?: (factionId: FrontierFactionId) => void;
}

const FRONTIER_FACTIONS: FrontierFactionId[] = ['beidi', 'xirong', 'nanman'];
const THREAT_LABELS = ['安分', '小股掠边', '大举入塞', '围攻重镇', '举国南侵'];

export const ShumiDiplomacyTab: React.FC<ShumiDiplomacyTabProps> = ({
  state,
  hidden = false,
  onOpenMarket,
  onSowDiscord,
  onDeclareWar,
  onMakePeace,
}) => {
  const [discordSpend, setDiscordSpend] = useState<number | null>(null);
  const relation = ensureFactionRelations(state);
  const discordRec = getDiscordRecommendation(state);
  const discordMin = Math.round(discordRec * 0.5);
  const discordMax = Math.round(discordRec * 2);
  const discordWait = relation.lastDiscordTurn !== undefined ? relation.lastDiscordTurn + 12 - state.turn : 0;
  const effectiveSpend = Math.min(discordMax, Math.max(discordMin, discordSpend ?? discordRec));

  return (
    <div className={hidden ? 'hidden' : 'space-y-5'}>
      {/* 一、展示区：三边邦交态势与互市 */}
      <HallSection
        zone="display"
        title="邦交态势 · 密报推演"
        subtitle="盟好亲疏、内情向背与宿怨轻重唯藉密奏推演；盟约洽和时可开设边境互市"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {FRONTIER_FACTIONS.map((fid) => {
            const s = getDiplomacySummary(state, fid);
            const d = state.diplomacy[fid];
            return (
              <div key={fid} className="bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] p-3.5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif font-bold text-base text-[var(--color-ink)]">{state.frontiers[fid].name}</span>
                    <span className="text-xs text-[var(--color-ink-muted)]">
                      威胁：{THREAT_LABELS[state.frontiers[fid].threatLevel - 1]}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-xs text-center">
                    <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] p-1.5">
                      <div className="text-[10px] text-[var(--color-ink-muted)]">邦交</div>
                      <div className="font-serif font-semibold text-[var(--color-ink)] mt-0.5">{s.covenantLabel}</div>
                    </div>
                    <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] p-1.5">
                      <div className="text-[10px] text-[var(--color-ink-muted)]">内情</div>
                      <div className="font-serif font-semibold text-[var(--color-ink)] mt-0.5">{s.rulingLabel}</div>
                    </div>
                    <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.1)] p-1.5">
                      <div className="text-[10px] text-[var(--color-ink-muted)]">宿怨</div>
                      <div className="font-serif font-semibold text-[var(--color-ink)] mt-0.5">{s.grudgeLabel}</div>
                    </div>
                  </div>
                  {d.breachCount > 0 && (
                    <div className="text-[11px] text-[var(--color-cinnabar)] mt-2">
                      累计背盟 {d.breachCount} 次 · 盟约上限降至 {d.covenantCeiling}
                    </div>
                  )}
                  {d.marriageAlliance && (
                    <div className="text-[11px] text-[var(--color-jade)] mt-1">
                      {d.marriageAlliance.type}和亲存续中（第 {d.marriageAlliance.turn} 季起）
                    </div>
                  )}
                  {d.market && (
                    <div className="text-[11px] text-[var(--color-jade)] mt-1">
                      互市开设中 · 每季抽税约 {formatSilver(d.market.revenuePerSeason)} · 尚余 {Math.max(0, d.market.duration - (state.turn - d.market.openTurn))} 季
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!!d.market || d.covenant < 35 || state.frontiers[fid].threatLevel >= 5 || state.treasury < 36000}
                  onClick={() => onOpenMarket(fid)}
                  title={d.market ? '' : d.covenant < 35 ? '邦交未洽（盟约须满35）' : state.frontiers[fid].threatLevel >= 5 ? '对方举国南侵，边市已闭' : state.treasury < 36000 ? '国库不足本钱36,000两' : ''}
                  className="btn-base btn-secondary btn-sm w-full"
                >
                  {d.market
                    ? '互市已开'
                    : d.covenant < 35
                    ? '邦交未洽（需盟约35）'
                    : state.frontiers[fid].threatLevel >= 5
                    ? '边市已闭'
                    : state.treasury < 36000
                    ? '库银不足（需36,000两）'
                    : '开设边境互市（本钱36,000两）'}
                </button>
              </div>
            );
          })}
        </div>
      </HallSection>

      {/* 二、功能区：战和之诏 */}
      <HallSection
        zone="action"
        title="战和之诏 · 宣战与议和"
        subtitle="南蛮山峒久不编户，开局即在征讨；北狄、西戎为异族，平时只遣兵惩创不占地，欲羁縻或纳入版图须先下诏宣战。主动启衅须经廷议「和战之议」授权。"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {FRONTIER_FACTIONS.map((fid) => {
            const atWar = isFactionAtWar(state, fid);
            const name = state.frontiers[fid]?.name ?? '该族';
            const authorized = (state.warDebateAuthorization ?? []).includes(fid);
            return (
              <div key={fid} className="action-card gap-3">
                <div className="flex items-baseline justify-between gap-2">
                  <strong className="font-serif text-sm text-[var(--color-ink)]">{name}</strong>
                  <span className={`text-xs font-medium ${atWar ? 'text-[var(--color-cinnabar)]' : authorized ? 'text-[var(--color-ochre)]' : 'text-[var(--color-ink-muted)]'}`}>
                    {atWar ? '交战中' : authorized ? '廷议已授权启衅' : '未宣战'}
                  </span>
                </div>
                {fid === 'nanman' && (
                  <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                    山峒之民久不附编户，自开局即处征讨之局。
                  </div>
                )}
                <button
                  type="button"
                  disabled={!onDeclareWar || !onMakePeace}
                  onClick={() => (atWar ? onMakePeace : onDeclareWar)?.(fid)}
                  className={`btn-base btn-sm w-full ${atWar ? 'btn-secondary' : 'btn-accent'}`}
                >
                  {atWar ? '下诏议和' : `下诏宣讨${name}`}
                </button>
              </div>
            );
          })}
        </div>
      </HallSection>

      {/* 三、功能区：胡虏相制 · 遣使离间 */}
      <HallSection
        zone="action"
        title="胡虏相制 · 遣使离间"
        subtitle="北狄、西戎世相仇视，遣使重金离间可激其世仇、诱使相攻以分其势；投入愈多成事之机愈高。"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
          <div className="metric-card">
            <div className="text-xs text-[var(--color-ink-muted)]">北狄 ↔ 西戎 世仇</div>
            <div className="font-serif text-lg font-bold text-[var(--color-ink)] mt-1">
              {relation.rivalry >= 80 ? '深仇难解' : relation.rivalry >= 60 ? '积怨甚深' : relation.rivalry >= 40 ? '互相猜忌' : '暂相安无事'}
            </div>
            <div className="text-xs text-[var(--color-ink-muted)] mt-1.5">
              {relation.cooldown > 0 ? `相攻冷却中，尚余 ${relation.cooldown} 季` : '相攻之机未定'}
            </div>
          </div>
          <div className="action-card md:col-span-2 gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
              <span>拨银（推荐 {formatSilver(discordRec)} · 可增减五成至一倍）</span>
              <span className="font-mono tabular-nums font-semibold text-[var(--color-ink)]">拟用 {formatSilver(effectiveSpend)}</span>
            </div>
            <input
              type="range"
              min={discordMin}
              max={discordMax}
              step={Math.max(100, Math.round(discordRec / 20))}
              value={effectiveSpend}
              onChange={(e) => setDiscordSpend(Number(e.target.value))}
              className="w-full accent-[var(--color-cinnabar)]"
            />
            <button
              type="button"
              disabled={discordWait > 0 || state.treasury < effectiveSpend}
              onClick={() => onSowDiscord(effectiveSpend)}
              className="btn-base btn-accent btn-md w-full"
            >
              {discordWait > 0
                ? `遣使冷却中（尚余 ${discordWait} 季）`
                : state.treasury < effectiveSpend
                ? '国库银两不足'
                : '遣使离间'}
            </button>
          </div>
        </div>
      </HallSection>
    </div>
  );
};
