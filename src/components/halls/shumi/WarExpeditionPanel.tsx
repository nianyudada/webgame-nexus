import React, { useEffect, useState } from 'react';
import { AlertTriangle, Shield, Swords } from 'lucide-react';
import { getQualitativeStat } from '../../../core/data/staticData';
import { ActiveCampaign, DaoId, FrontierZone, GameState, GreatWallSegmentId } from '../../../core/types/game';
import { GUARD_INITIAL_TROOPS } from '../../../core/engine/imperialGuardSystem';
import { getArmyTrait } from '../../../core/engine/armyTypeSystem';
import { enemyIntelLine } from '../../../core/engine/frontierBattleSystem';
import { populationOf } from '../../../core/engine/frontierPopulationSystem';
import { isZoneReachable, zoneReachabilityNote } from '../../../core/data/zoneAdjacency';
import { isFactionAtWar } from '../../../core/engine/simulation';
import { PersonNameLink } from '../../PersonNameLink';
import { GreatWallEngineeringPanel } from './GreatWallEngineeringPanel';

interface WarExpeditionPanelProps {
  state: GameState;
  zone: FrontierZone;
  inspectors: { onInspectOfficial?: (officialId: string) => void };
  onOpenWarCouncil: (zoneId: string, sourceDaoId: DaoId, armySource: 'dao' | 'guard', purpose: 'conquest' | 'punitive') => void;
  /** 枢密院出征区附完整长城工程面板；舆图浮层已有紧凑工程台账，传 false 避免重复 */
  showGreatWallEngineering?: boolean;
  onOrderGreatWallSegment?: (segmentId: GreatWallSegmentId) => void;
}

/**
 * v0.35 公共出征部署面板：枢密院「作战与防务调度」与全局舆图浮层共用同一套部署逻辑，
 * 判定条件（接壤、长城阻隔、已纳入版图、封驳锁定、兵种特性、主帅与留守、季节提示）单一真相源，
 * 避免两处逻辑分叉。纯 UI 集成，调用既有开议动作，不改核心引擎、不消费主 RNG。
 */
export const WarExpeditionPanel: React.FC<WarExpeditionPanelProps> = ({
  state,
  zone: selectedZone,
  inspectors,
  onOpenWarCouncil,
  showGreatWallEngineering = false,
  onOrderGreatWallSegment,
}) => {
  const [expeditionSourceKey, setExpeditionSourceKey] = useState<string>(
    selectedZone.linkedDaoId ?? 'shuofang'
  );
  // 选中目标变化时，默认出征之道随其接壤道同步（纯 UI，不改存档）
  useEffect(() => {
    setExpeditionSourceKey(selectedZone.linkedDaoId ?? 'shuofang');
  }, [selectedZone.id, selectedZone.linkedDaoId]);

  const wallPassZone = state.frontierZones.bd_wall_pass;
  const selectedZoneVetoLocked = (state.warVetoLockedTargets ?? []).includes(`${state.turn}:${selectedZone.id}`);
  const selectedZoneAtWar = isFactionAtWar(state, selectedZone.factionId);
  const guardTroops = state.imperialGuard?.troops ?? GUARD_INITIAL_TROOPS;
  const isGuardSource = expeditionSourceKey === '__guard__';
  const expeditionSourceDao = (isGuardSource ? 'jingji' : expeditionSourceKey) as DaoId;
  const dianqianHolder = state.centralOffices.dianqiansi.holderId
    ? state.officials[state.centralOffices.dianqiansi.holderId]
    : null;
  const isWinterSpring = state.season === '冬' || state.season === '春';

  return (
    <div className="space-y-4">
      <div className="text-xs text-[var(--color-ink-soft)] space-y-1.5 leading-relaxed">
        <p><strong>地理性质：</strong>{selectedZone.nature}</p>
        <p><strong>攻略价值与风险：</strong>{selectedZone.valueRisk}</p>
        <p className="text-[var(--color-ink-muted)]">{enemyIntelLine(selectedZone, state)}</p>
        <p className="text-[var(--color-ink-muted)]">
          生齿消长：{populationOf(selectedZone) >= 500000 ? '生齿蕃盛，可征之众颇多' : populationOf(selectedZone) >= 200000 ? '生齿渐蕃，可征之众有限' : '部众寡少，征兵不易'}；
          可征兵额随人口逐季增长，羁縻或开互市可压其征兵之半。
        </p>
        {selectedZone.factionId === 'nanman' && selectedZone.status !== 'annexed' && (
          <p className="text-[var(--color-jade)] font-medium">
            此峒属境内山峒，向来可剿，无须顾虑接壤，可于下方调兵进讨。
          </p>
        )}
      </div>

      {selectedZone.id === 'xr_passes' && (
        <div className={`p-3 border text-xs flex items-start gap-2 ${
          selectedZone.status === 'hostile'
            ? 'bg-[rgba(150,72,60,0.10)] border-[rgba(150,72,60,0.35)] text-[var(--color-ochre)]'
            : 'bg-[rgba(46,107,90,0.10)] border-[rgba(46,107,90,0.3)] text-[var(--color-jade)]'
        }`}>
          <Shield className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {selectedZone.status === 'hostile'
              ? '三隘已陷：西戎不再受隘口所阻，宣威、威远两军同时暴露；枢密院可即刻发兵收复，复我防线。'
              : selectedZone.status === 'raided'
                ? '三隘之敌已溃，防线暂安；败残每季仍有重聚之虞，宜羁縻或留兵镇守。'
                : '三隘在手：西戎不得径犯宣威、威远，边镇守备得隘口之助，边患亦稍纾。'}
          </span>
        </div>
      )}

      {selectedZone.id === 'bd_wall_pass' && (
        <>
          <div className={`p-3 border text-xs flex items-start gap-2 ${
            wallPassZone?.status === 'hostile'
              ? 'bg-[rgba(150,72,60,0.10)] border-[rgba(150,72,60,0.35)] text-[var(--color-ochre)]'
              : 'bg-[rgba(46,107,90,0.10)] border-[rgba(46,107,90,0.3)] text-[var(--color-jade)]'
          }`}>
            <Shield className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {!wallPassZone
                ? '玄朔关尚未开筑：四段长城合拢后，北狄南下方只此一门。下方进度尺可分段拨款兴筑。'
                : wallPassZone.status === 'hostile'
                  ? '玄朔关已陷：失守当季尚为反应窗口，下一季起镇戎、安朔、怀朔三寨全面接壤；可发兵收复，关城残破须复修。'
                  : wallPassZone.status === 'raided'
                    ? '玄朔关已复：三寨复闭，关城残破未复旧观，宜拨款复修关城与墙垣。'
                    : '玄朔关在手：北狄不得径犯三寨，朔方守备得长城之助；关城若陷则三寨复通。'}
            </span>
          </div>
          {showGreatWallEngineering && onOrderGreatWallSegment && (
            <GreatWallEngineeringPanel state={state} onOrder={onOrderGreatWallSegment} />
          )}
        </>
      )}

      {!isZoneReachable(state, selectedZone.id) && (
        <div className="p-3 bg-[rgba(120,116,104,0.10)] border border-[rgba(112,106,94,0.34)] text-xs text-[var(--color-ink-soft)] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{zoneReachabilityNote(state, selectedZone.id)}</span>
        </div>
      )}

      {(isWinterSpring || selectedZone.seasonalType === 'summer_camp') && (
        <div className="p-3 bg-[rgba(154,99,36,0.08)] border border-[rgba(154,99,36,0.3)] text-xs text-[var(--color-ochre)] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {isWinterSpring ? '冬春两季无田赋进项，此时远征国库赤字风险最高。' : ''}
            {selectedZone.seasonalType === 'summer_camp' ? '北狄夏营地远迁草原深处，补给线极易崩溃！' : ''}
          </span>
        </div>
      )}

      {selectedZone.status === 'annexed' ? (
        <div className="text-xs text-[var(--color-jade)] font-medium">
          {selectedZone.factionId === 'nanman'
            ? '此峒已编户入籍，南疆底定，无须再行进讨。'
            : '该地已纳入王朝版图，无需再行出征。'}
        </div>
      ) : selectedZone.id === 'xr_passes' && selectedZone.status !== 'hostile' ? (
        <div className="text-xs text-[var(--color-jade)] font-medium flex items-center gap-1.5">
          <Shield className="w-4 h-4" />
          三隘口为瀚宁道宣威军、威远军咽喉防线，此时无须出征。
        </div>
      ) : selectedZone.id === 'bd_wall_pass' && wallPassZone?.status !== 'hostile' ? (
        <div className="text-xs text-[var(--color-jade)] font-medium flex items-center gap-1.5">
          <Shield className="w-4 h-4" />
          玄朔关为北门防务，未陷无须出征；工程款项见上方进度尺。
        </div>
      ) : !isZoneReachable(state, selectedZone.id) ? (
        <div className="text-xs text-[var(--color-ink-muted)]">
          此地尚未与我接壤，枢密院不得越境发兵。先打通相邻据点。
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          {selectedZoneVetoLocked && (
            <div className="p-3 border border-[var(--color-ochre)] bg-[rgba(154,99,36,0.08)] text-xs text-[var(--color-ochre)]">
              本季征讨{selectedZone.name}之议已因枢密使封驳而收回成命，不得再议；可改择他处，或待来季。
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="text-[var(--color-ink-muted)] block mb-1">调遣出征之道</span>
              <select
                value={expeditionSourceKey}
                onChange={(e) => setExpeditionSourceKey(e.target.value)}
                className="w-full px-2.5 py-2 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
              >
                {Object.values(state.daos).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}（{d.armyType} · {d.troops.toLocaleString()}人）
                    {d.id !== selectedZone.linkedDaoId ? ' [跨道增补给]' : ''}
                  </option>
                ))}
                <option value="__guard__">
                  殿前司禁军（{guardTroops.toLocaleString()}人 · 朝廷供给）[跨道增补给]
                </option>
              </select>
            </label>
          </div>

          {(() => {
            const trait = getArmyTrait({
              armyType: (isGuardSource ? '禁军' : (state.daos[expeditionSourceDao]?.armyType ?? '边军')) as '边军' | '镇军' | '禁军',
              armySource: isGuardSource ? 'guard' : 'dao',
            } as ActiveCampaign);
            return (
              <div className="p-2.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)] text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                <span className="font-semibold text-[var(--color-ink)]">{trait.label}</span> · {trait.feature}
                <span className="block text-[var(--color-ink-muted)] mt-0.5">
                  野战适配{trait.kind === '边军' ? '优' : trait.kind === '镇军' ? '劣' : '中'} · 攻坚{trait.kind === '镇军' ? '优' : trait.kind === '边军' ? '劣' : '中'} · 远征耗粮{trait.supplyDrain > 0 ? '大' : trait.supplyDrain < 0 ? '省' : '常'}
                </span>
              </div>
            );
          })()}

          {(() => {
            const srcDao = state.daos[expeditionSourceDao];
            const expeditionOfficeId = isGuardSource ? undefined : srcDao?.expeditionOfficeId;
            const defendOfficeId = isGuardSource ? undefined : srcDao?.militaryOfficeId;
            const expeditionHolder = expeditionOfficeId ? state.officials[state.localOffices[expeditionOfficeId]?.holderId ?? ''] : dianqianHolder;
            const defendHolder = defendOfficeId ? state.officials[state.localOffices[defendOfficeId]?.holderId ?? ''] : undefined;
            // 内地道不设经略使：出征与留守皆取防御使，合并为一张防御使卡（不示经略使／殿前司）
            if (!isGuardSource && !expeditionOfficeId) {
              return (
                <div className="p-2.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)] text-[11px]">
                  <span className="text-[var(--color-ink-muted)]">本道主将（防御使）：</span>
                  <strong className="text-[var(--color-ink)]">
                    {defendHolder ? <><PersonNameLink state={state} name={defendHolder.name} preferredId={defendHolder.id} kind="official" inspectors={inspectors} />·{getQualitativeStat(defendHolder.military, defendHolder.intelLevel)}武略</> : '空缺（须先除授）'}
                  </strong>
                  <span className="block text-[var(--color-ink-muted)] mt-0.5">内地道由防御使统率镇军，出征与留守皆其任</span>
                </div>
              );
            }
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                  <span className="text-[var(--color-ink-muted)]">出征主帅：</span>
                  <strong className="text-[var(--color-ink)]">
                    {expeditionHolder ? <><PersonNameLink state={state} name={expeditionHolder.name} preferredId={expeditionHolder.id} kind="official" inspectors={inspectors} />·{getQualitativeStat(expeditionHolder.military, expeditionHolder.intelLevel)}武略</> : '空缺（须先除授）'}
                  </strong>
                  <span className="block text-[var(--color-ink-muted)] mt-0.5">{isGuardSource ? '殿前司都指挥使统禁军出征' : '边道由经略使统兵，无则防御使权领'}</span>
                </div>
                <div className="p-2.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                  <span className="text-[var(--color-ink-muted)]">本道留守：</span>
                  <strong className="text-[var(--color-ink)]">
                    {defendHolder ? <><PersonNameLink state={state} name={defendHolder.name} preferredId={defendHolder.id} kind="official" inspectors={inspectors} />·{getQualitativeStat(defendHolder.military, defendHolder.intelLevel)}武略</> : isGuardSource ? '京畿由殿前司留镇' : '空缺（防务空虚）'}
                  </strong>
                  <span className="block text-[var(--color-ink-muted)] mt-0.5">{isGuardSource ? '禁军出征，京畿仍留驻军' : '防御使留守城寨、督屯戍'}</span>
                </div>
              </div>
            );
          })()}

          <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
            能否占地取决于议事内所选作战方式：野战惩创只削敌有生力量、不占地；强攻或长围方可羁縻、纳入版图，且须已宣战。
            {!selectedZoneAtWar && ' 此族尚未宣战，入议事后可先择野战惩创，或往战和之诏下诏宣战。'}
          </div>
          <button
            type="button"
            disabled={state.campaigns.some((c) => c.zoneId === selectedZone.id) || !isZoneReachable(state, selectedZone.id) || selectedZoneVetoLocked}
            onClick={() => onOpenWarCouncil(selectedZone.id, expeditionSourceDao, isGuardSource ? 'guard' : 'dao', 'conquest')}
            className="btn-base btn-primary btn-md w-full"
          >
            <Swords className="w-4 h-4" />
            {isGuardSource
              ? `御前定策 · 殿前司统禁军讨${selectedZone.name}（不受枢密封驳）`
              : `开议 · 议兵${selectedZone.name}（问策·定规模·择作战方式）`}
          </button>
          <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
            {isGuardSource
              ? '禁军为皇帝直属，殿前司都指挥使统兵奉诏出征，粮饷由国库支给，不关枢密院签判，亦无枢密封驳。常规据点仍须与我接壤；京兆未失时，禁军可远袭任一失地。'
              : '依祖制，皇帝不径调兵，须下旨枢密院。枢密使将陈情、问策于在京武将，拟定发兵规模与粮饷，由陛下拍板。枢密使问策主战则奉诏签发，不会封驳；唯其明言持重时，方可能封驳。若封驳后收回成命，本季不得再议同一目标；改议他处或待来季方可。中旨强推有独立的威望、战绩与违制代价。'}
          </div>
        </div>
      )}
    </div>
  );
};
