import React, { useState } from 'react';
import { GUARD_INITIAL_TROOPS } from '../../../core/engine/imperialGuardSystem';
import { formatGrain, formatSilver } from '../../../core/engine/economyScale';
import { ArchiveInspectors } from '../../../core/engine/personArchiveRef';
import { isFactionAtWar } from '../../../core/engine/simulation';
import { PersonNameLink } from '../../PersonNameLink';
import { PersonCard } from '../../PersonCard';
import { getOfficialDossierPortrait } from '../../../core/data/portraits';
import { GameState, WarCouncil } from '../../../core/types/game';
import { useEscapeClose } from '../../../hooks/useEscapeClose';

interface ShumiWarCouncilModalProps {
  state: GameState;
  warCouncil: WarCouncil;
  inspectors: ArchiveInspectors;
  onDecideWar: (scaleId: string, customTroops?: number, useEdict?: boolean, includeSupervisor?: boolean, siegeStrategy?: '强攻' | '长围') => void;
  onWithdrawWar: () => void;
  onCloseWarCouncil: () => void;
}

export const ShumiWarCouncilModal: React.FC<ShumiWarCouncilModalProps> = ({
  state,
  warCouncil,
  inspectors,
  onDecideWar,
  onWithdrawWar,
  onCloseWarCouncil,
}) => {
  useEscapeClose(onCloseWarCouncil);
  const defaultScale = warCouncil.scales.find((s) => s.id === 'normal') ?? warCouncil.scales[0];
  const [selectedScaleId, setSelectedScaleId] = useState(defaultScale?.id ?? 'normal');
  const [customTroops, setCustomTroops] = useState(defaultScale?.troops ?? 20000);
  const [useEdict, setUseEdict] = useState(false);
  const [includeSupervisor, setIncludeSupervisor] = useState(true);
  const [siegeStrategy, setSiegeStrategy] = useState<'强攻' | '长围' | undefined>(undefined);

  const guardTroops = state.imperialGuard?.troops ?? GUARD_INITIAL_TROOPS;
  const councilGuardSource = warCouncil.armySource === 'guard';
  const councilSourceDao = state.daos[warCouncil.sourceDaoId];
  const councilSourceName = councilGuardSource
    ? '殿前司禁军'
    : `${councilSourceDao?.name ?? '本道'}${councilSourceDao?.armyType ?? '兵'}`;
  const councilSourceCap = councilGuardSource ? guardTroops : (councilSourceDao?.troops ?? 0);
  const councilIsPalace = warCouncil.authority === 'palace' || warCouncil.armySource === 'guard';
  // v2.3：作战方式决定能否占地——未宣战只能野战惩创，强攻/长围须先下诏宣战（收复战役不受此限）
  const targetZone = state.frontierZones[warCouncil.zoneId];
  const canOccupy = warCouncil.purpose === 'recover' || (!!targetZone && isFactionAtWar(state, targetZone.factionId));

  return (
    <div className="modal-backdrop z-50" onClick={onCloseWarCouncil}>
      <div
        className="modal-shell max-w-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <div>
            <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">
              {councilIsPalace ? '御前定策' : '枢密院作战议事'} · {warCouncil.purpose === 'recover' ? '收复' : '征讨'}{warCouncil.zoneName}
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              {councilIsPalace ? '皇帝亲命 · 殿前司都指挥使统禁军 · 不受枢密封驳' : '皇帝不径调兵 · 下旨枢密院 · 问策于众 · 陛下拍板'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseWarCouncil}
            className="btn-base btn-ghost btn-sm text-base leading-none"
            title="退议"
            aria-label="退议"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs text-[var(--color-ink-soft)] overflow-y-auto flex-1">
          {/* 枢密使发文 */}
          <div className="p-4 bg-[var(--color-paper-muted)] border-l-2 border-[var(--color-cinnabar)]">
            <div className="font-serif font-bold text-[var(--color-ink)] mb-1.5">
              {councilIsPalace ? '殿前司奏闻' : `${warCouncil.shumishiLabel ?? '枢密使'}发文`} ·{' '}
              <PersonNameLink state={state} name={warCouncil.shumishiName} preferredId={warCouncil.shumishiOfficialId} kind="official" inspectors={inspectors} />
            </div>
            <p className="leading-relaxed">{warCouncil.shumishiNotice}</p>
          </div>

          {/* 问策意见 */}
          <div>
            <h4 className="font-serif font-bold text-sm text-[var(--color-ink)] mb-2">
              {councilIsPalace ? '御前问策 · 殿前司 / 在京武将' : '枢密院问策 · 枢密使 / 同知 / 佥书 / 殿前司 / 在京武将'}
            </h4>
            <div className="space-y-2">
              {warCouncil.opinions.map((op, i) => {
                const off = op.officialId ? state.officials[op.officialId] : undefined;
                return (
                  <PersonCard
                    key={i}
                    layout="row"
                    compact
                    tone="paper"
                    portraitSrc={getOfficialDossierPortrait(off ?? { officeLabel: op.officeLabel })}
                    portraitAlt={op.name}
                    name={<PersonNameLink state={state} name={op.name} preferredId={op.officialId} kind="official" inspectors={inspectors} />}
                    role={op.officeLabel}
                    status={(
                      <span className={`font-medium ${
                        op.stance === 'hawk'
                          ? 'text-[var(--color-cinnabar)]'
                          : op.stance === 'cautious'
                          ? 'text-[var(--color-jade)]'
                          : 'text-[var(--color-ink-muted)]'
                      }`}>
                        {op.stance === 'hawk' ? '主战' : op.stance === 'cautious' ? '持重' : '中立'}
                      </span>
                    )}
                    details={op.text}
                  />
                );
              })}
            </div>
          </div>

          {/* 封驳：枢密使拒绝 */}
          {warCouncil.status === 'vetoed' && (
            <div className="p-4 bg-[rgba(154,99,36,0.1)] border border-[rgba(154,99,36,0.4)]">
              <div className="font-serif font-bold text-[var(--color-ochre)] mb-1.5">
                {warCouncil.shumishiLabel ?? '枢密使'}封驳军令 ·{' '}
                <PersonNameLink state={state} name={warCouncil.vetoedBy} kind="official" inspectors={inspectors} />
              </div>
              <p className="leading-relaxed whitespace-pre-line">{warCouncil.vetoReason}</p>
              <p className="mt-2 text-[var(--color-cinnabar)]">
                此处是枢密使依军议独立封驳，非侍中门下之封驳。中旨只能跳过侍中门下，不能自动作废枢密使军议之议；陛下可择其二：一收回成命；二命内侍都知强发中旨，直达前线。强推胜则皇权益固、枢密使声威折损；败则君威有亏，此后枢密使封驳必愈坚，边将奉中旨亦多持重。
              </p>
            </div>
          )}

          {/* 已裁定 */}
          {warCouncil.status === 'resolved' && (
            <div className="p-4 bg-[var(--color-paper-muted)] border border-[var(--color-jade)]">
              <div className="font-serif font-bold text-[var(--color-jade)]">已奉诏施行</div>
              <p className="mt-1 leading-relaxed">{warCouncil.resolvedNote}</p>
            </div>
          )}

          {/* 规模选择 */}
          {(warCouncil.status === 'consulting' || warCouncil.status === 'vetoed') && (
            <>
              <div>
                <h4 className="font-serif font-bold text-sm text-[var(--color-ink)] mb-2">出征规模</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {warCouncil.scales.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedScaleId(s.id);
                        if (s.troops) setCustomTroops(s.troops);
                      }}
                      className={`p-3 text-left border transition-colors ${
                        selectedScaleId === s.id
                          ? 'border-[var(--color-cinnabar)] bg-[rgba(154,99,36,0.08)]'
                          : 'border-[rgba(31,28,24,0.15)] hover:border-[var(--color-ochre)]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-serif font-bold text-[var(--color-ink)]">{s.label}</span>
                        <span className="text-[10px] px-1.5 border border-[var(--color-paper-deep)] text-[var(--color-ink-muted)]">{s.winChanceLabel}</span>
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-soft)] space-y-0.5">
                        <div>出兵 {s.troops.toLocaleString()} 人 · {s.durationLabel}</div>
                        <div>开拔费 {formatSilver(s.silverCost)} · 粮饷 {formatGrain(s.grainCost)}</div>
                      </div>
                    </button>
                  ))}
                </div>
                {selectedScaleId === 'custom' && (
                  <label className="block mt-3">
                    <span className="text-[var(--color-ink-muted)] block mb-1">
                      亲定出兵人数（须不超过{councilSourceName}额 {councilSourceCap.toLocaleString()} 人）
                    </span>
                    <input
                      type="number"
                      min={1000}
                      max={councilSourceCap}
                      step={100}
                      value={customTroops}
                      onChange={(e) => setCustomTroops(Math.min(councilSourceCap, Math.max(1000, Number(e.target.value) || 0)))}
                      className="w-full px-2.5 py-2 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
                    />
                  </label>
                )}
                <p className="mt-2 text-[10px] text-[var(--color-ink-muted)]">
                  {councilIsPalace
                    ? '御前旧制：禁军为天子亲军，殿前司都指挥使主兵，在京武将各陈所见，陛下亲裁，不经枢密院签判。'
                    : '枢密院旧制：枢密使主议、同知佐议、佥书核军实佐议，殿前司与在京武将各陈所见，陛下参酌裁决。若封驳后收回成命，本季不得再议同一目标。'}
                </p>
              </div>

              {/* 作战方式：一人一门，野战只削敌不占地，强攻/长围方可占地 */}
              <div>
                <h4 className="font-serif font-bold text-sm text-[var(--color-ink)] mb-2">作战方式（决定能否占地与战期长短）</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSiegeStrategy(undefined)}
                    className={`p-2.5 text-left border text-[11px] ${siegeStrategy === undefined ? 'border-[var(--color-cinnabar)] bg-[rgba(154,99,36,0.08)]' : 'border-[rgba(31,28,24,0.15)]'}`}
                  >
                    <span className="font-semibold text-[var(--color-ink)]">野战惩创</span>
                    <span className="block text-[var(--color-ink-muted)] mt-0.5">依兵种野战特长，逐季削敌有生力量、降边患，不占地</span>
                    <span className="block text-[var(--color-jade)] mt-0.5">战期如旧 · 无论宣战与否皆可用</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canOccupy}
                    title={canOccupy ? undefined : '未宣战，不得攻城占地；可先野战惩创，或下诏宣战'}
                    onClick={() => setSiegeStrategy('强攻')}
                    className={`p-2.5 text-left border text-[11px] disabled:opacity-40 ${siegeStrategy === '强攻' ? 'border-[var(--color-cinnabar)] bg-[rgba(154,99,36,0.08)]' : 'border-[rgba(31,28,24,0.15)]'}`}
                  >
                    <span className="font-semibold text-[var(--color-ink)]">强攻坚城</span>
                    <span className="block text-[var(--color-ink-muted)] mt-0.5">战期缩短一季、推进快；伤亡与主帅风险高，新附之民怨气重</span>
                    <span className="block text-[var(--color-ochre)] mt-0.5">可占地 · 须已宣战</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canOccupy}
                    title={canOccupy ? undefined : '未宣战，不得攻城占地；可先野战惩创，或下诏宣战'}
                    onClick={() => setSiegeStrategy('长围')}
                    className={`p-2.5 text-left border text-[11px] disabled:opacity-40 ${siegeStrategy === '长围' ? 'border-[var(--color-cinnabar)] bg-[rgba(154,99,36,0.08)]' : 'border-[rgba(31,28,24,0.15)]'}`}
                  >
                    <span className="font-semibold text-[var(--color-ink)]">长围困城</span>
                    <span className="block text-[var(--color-ink-muted)] mt-0.5">伤亡低、敌骑难施，新附户口较全；战期延长、耗银粮最重</span>
                    <span className="block text-[var(--color-ochre)] mt-0.5">可占地 · 须已宣战</span>
                  </button>
                </div>
                {!canOccupy && (
                  <p className="mt-2 text-[10px] text-[var(--color-ochre)] leading-relaxed">
                    此族尚未宣战，暂不能攻城占地；可择「野战惩创」削其有生力量，或往战和之诏下诏宣战后再议。
                  </p>
                )}
                <p className="mt-1.5 text-[10px] text-[var(--color-ink-muted)] leading-relaxed">
                  体系口径：野战只削敌不占地；强攻、长围方可羁縻或纳入版图。强攻快而险、长围稳而费，须按国库盈绌与将帅勇怯取舍。
                </p>
              </div>

              {/* 监军勾选 */}
              <label className="flex items-start gap-2 p-3 border border-[rgba(31,28,24,0.15)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSupervisor}
                  onChange={(e) => setIncludeSupervisor(e.target.checked)}
                  className="accent-[var(--color-cinnabar)] mt-0.5"
                />
                <span>
                  遣入内内侍省中使监军（祖制，默认随军）：中使代陛下察敌情、稽军需，敌情更明、补给少耗，捷报不易虚报；成色系于监军督公操守，贪鄙则探报反误、掣肘频仍。中使不预战术，若越权掣肘，将帅自会上奏，由陛下裁决
                </span>
              </label>

              {/* 中旨勾选 */}
              {warCouncil.status === 'vetoed' && (
                <label className="flex items-start gap-2 p-3 border border-[var(--color-ochre)] bg-[rgba(154,99,36,0.06)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useEdict}
                    onChange={(e) => setUseEdict(e.target.checked)}
                    className="accent-[var(--color-cinnabar)] mt-0.5"
                  />
                  <span>经内侍都知强发中旨（只跳过侍中门下；枢密使军议封驳另行强推，胜败皆有独立代价）</span>
                </label>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                {warCouncil.status === 'vetoed' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onDecideWar(selectedScaleId, selectedScaleId === 'custom' ? customTroops : undefined, useEdict, includeSupervisor, siegeStrategy)}
                      disabled={!useEdict}
                      className="px-5 py-2.5 bg-[var(--color-cinnabar)] disabled:opacity-40 text-[var(--color-paper-bright)] text-xs font-medium"
                    >
                      发中旨 · 强命出征
                    </button>
                    <button
                      type="button"
                      onClick={onWithdrawWar}
                      className="px-5 py-2.5 bg-[var(--color-paper-muted)] text-[var(--color-ink)] text-xs"
                    >
                      收回成命（本季不得再议此地）
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDecideWar(selectedScaleId, selectedScaleId === 'custom' ? customTroops : undefined, false, includeSupervisor, siegeStrategy)}
                    className="px-5 py-2.5 bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-xs font-medium"
                  >
                    {councilIsPalace ? '御前亲命 · 照此规模出征' : '下旨枢密院 · 照此规模出征'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseWarCouncil}
                  className="px-5 py-2.5 border border-[var(--color-paper-deep)] text-[var(--color-ink-soft)] text-xs"
                >
                  退议
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
