import React, { useState } from 'react';
import { FrontierFactionId, GameState } from '../../../types/game';
import { ensureFactionRelations, getDiplomacySummary, getDiscordRecommendation } from '../../../engine/diplomacy';
import { formatSilver } from '../../../engine/economyScale';
import { isFactionAtWar } from '../../../engine/simulation';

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
    <div className={hidden ? 'hidden' : 'space-y-6'}>
      {/* 宣战/议和 */}
      <section className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)]/60 p-4">
        <h3 className="font-serif font-bold text-[var(--color-ink)] mb-2 text-sm">战和之诏 · 宣战与惩创</h3>
        <p className="text-[11px] text-[var(--color-ink-muted)] mb-3 font-serif leading-relaxed">
          平时边地冲突只遣兵惩创，击溃其众、逐季削弱其丁口，不占其地。欲羁縻、改土归流、纳入版图，须先下诏宣战。
          对方背盟、深仇或势大时，陛下可径下诏；主动启衅则须廷议「和战之议」授权，并损威望。
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {FRONTIER_FACTIONS.map((fid) => {
            const atWar = isFactionAtWar(state, fid);
            const name = state.frontiers[fid]?.name ?? fid;
            const authorized = (state.warDebateAuthorization ?? []).includes(fid);
            return (
              <div key={fid} className="border border-[var(--color-paper-deep)] p-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <strong className="text-xs text-[var(--color-ink)]">{name}</strong>
                  <span className={`text-[10px] ${atWar ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'}`}>
                    {atWar ? '交战中' : authorized ? '廷议已授权启衅' : '未宣战'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!onDeclareWar || !onMakePeace}
                  onClick={() => (atWar ? onMakePeace : onDeclareWar)?.(fid)}
                  className="mt-2 w-full py-1.5 text-[11px] bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] disabled:opacity-40 text-[var(--color-ink)]"
                >
                  {atWar ? '下诏议和' : `下诏宣讨${name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 邦交态势 */}
      <section className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)]/60 p-4">
        <h3 className="font-serif font-bold text-[var(--color-ink)] mb-3 text-sm">邦交态势 · 密报推演</h3>
        <p className="text-[11px] text-[var(--color-ink-muted)] mb-3 font-serif">
          盟好之亲疏、民心之向背、夙怨之轻重，不显于外，唯藉事变密奏以窥消息。若二心已萌，则背盟即在旦夕。
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {FRONTIER_FACTIONS.map((fid) => {
            const s = getDiplomacySummary(state, fid);
            const d = state.diplomacy[fid];
            return (
              <div key={fid} className="border border-[var(--color-paper-deep)] p-3">
                <div className="font-serif font-bold text-[var(--color-ink)]">
                  {state.frontiers[fid].name}
                  <span className="text-[11px] font-sans font-normal text-[var(--color-ink-muted)] ml-2">
                    威胁 {THREAT_LABELS[state.frontiers[fid].threatLevel - 1]}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1 text-[11px] text-center">
                  <div className="border border-[var(--color-paper-deep)] p-1.5">
                    <div className="text-[var(--color-ink-muted)]">邦交</div>
                    <div className="font-serif text-[var(--color-ink)]">{s.covenantLabel}</div>
                  </div>
                  <div className="border border-[var(--color-paper-deep)] p-1.5">
                    <div className="text-[var(--color-ink-muted)]">内情</div>
                    <div className="font-serif text-[var(--color-ink)]">{s.rulingLabel}</div>
                  </div>
                  <div className="border border-[var(--color-paper-deep)] p-1.5">
                    <div className="text-[var(--color-ink-muted)]">宿怨</div>
                    <div className="font-serif text-[var(--color-ink)]">{s.grudgeLabel}</div>
                  </div>
                </div>
                {d.breachCount > 0 && (
                  <div className="text-[10px] text-[var(--color-cinnabar)] mt-2">
                    累计背盟 {d.breachCount} 次 · 盟约上限降至 {d.covenantCeiling}
                  </div>
                )}
                {d.marriageAlliance && (
                  <div className="text-[10px] text-[var(--color-jade)] mt-1">
                    {d.marriageAlliance.type}和亲存续中（第 {d.marriageAlliance.turn} 季起）
                  </div>
                )}
                {d.market && (
                  <div className="text-[10px] text-[var(--color-jade)] mt-1">
                    互市开设中 · 每季抽税约 {formatSilver(d.market.revenuePerSeason)} · 尚余 {Math.max(0, d.market.duration - (state.turn - d.market.openTurn))} 季
                  </div>
                )}
                <button
                  type="button"
                  disabled={!!d.market || d.covenant < 35 || state.frontiers[fid].threatLevel >= 5 || state.treasury < 36000}
                  onClick={() => onOpenMarket(fid)}
                  title={d.market ? '' : d.covenant < 35 ? '邦交未洽（盟约须满35）' : state.frontiers[fid].threatLevel >= 5 ? '对方举国南侵，边市已闭' : state.treasury < 36000 ? '国库不足本钱36,000两' : ''}
                  className="mt-2 w-full px-2 py-1.5 text-[11px] border border-[rgba(31,28,24,0.25)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)] disabled:opacity-40"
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
      </section>

      {/* 胡虏相制：北狄西戎世仇与遣使离间 */}
      <section className="border border-[var(--color-paper-deep)] bg-[var(--color-paper-bright)]/60 p-4">
        <h3 className="font-serif font-bold text-[var(--color-ink)] mb-2 text-sm">胡虏相制 · 遣使离间</h3>
        <p className="text-[11px] text-[var(--color-ink-muted)] mb-3 font-serif leading-relaxed">
          北狄、西戎世相仇视，皆欲吞并对方，唯贪大靖之富，故先南掠。若一方攻我过猛，另一方忌其坐大，或趁虚相攻以分其势。
          遣使重金离间，可激其世仇；投入愈多，成事之机愈高，然银钱亦愈巨。
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
          <div className="border border-[var(--color-paper-deep)] p-2.5">
            <div className="text-[10px] text-[var(--color-ink-muted)]">北狄 ↔ 西戎 世仇</div>
            <div className="font-serif text-[var(--color-ink)] text-sm mt-0.5">
              {relation.rivalry >= 80 ? '深仇难解' : relation.rivalry >= 60 ? '积怨甚深' : relation.rivalry >= 40 ? '互相猜忌' : '暂相安无事'}
            </div>
            <div className="text-[10px] text-[var(--color-ink-muted)] mt-1">
              {relation.cooldown > 0 ? `相攻冷却中，尚余 ${relation.cooldown} 季` : '相攻之机未定'}
            </div>
          </div>
          <div className="border border-[var(--color-paper-deep)] p-2.5 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--color-ink-muted)]">
              <span>拨银（推荐 {formatSilver(discordRec)} · 可增减五成至一倍）</span>
              <span className="font-serif text-[var(--color-ink)]">拟用 {formatSilver(effectiveSpend)}</span>
            </div>
            <input
              type="range"
              min={discordMin}
              max={discordMax}
              step={Math.max(100, Math.round(discordRec / 20))}
              value={effectiveSpend}
              onChange={(e) => setDiscordSpend(Number(e.target.value))}
              className="w-full my-2 accent-[var(--color-cinnabar)]"
            />
            <button
              type="button"
              disabled={discordWait > 0 || state.treasury < effectiveSpend}
              onClick={() => onSowDiscord(effectiveSpend)}
              className="w-full px-2 py-1.5 text-[11px] border border-[rgba(31,28,24,0.25)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)] disabled:opacity-40"
            >
              {discordWait > 0
                ? `遣使冷却中（尚余 ${discordWait} 季）`
                : state.treasury < effectiveSpend
                ? '国库银两不足'
                : '遣使离间'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
