import React, { useState } from 'react';
import { AlertTriangle, Shield, Swords } from 'lucide-react';
import { FACTION_META, GREAT_WALL_PASS_ZONE_TEMPLATE, getQualitativeStat } from '../../data/staticData';
import { ActiveCampaign, DaoId, FrontierFactionId, FrontierZone, GameState, GreatWallSegmentId } from '../../types/game';
import { assessGuardRally, assessRecoverPrefecture, occupiedPrefectures } from '../../engine/occupationSystem';
import { greatWallStatusLabel } from '../../engine/greatWallSystem';
import { GUARD_INITIAL_TROOPS } from '../../engine/imperialGuardSystem';
import { armyTraitLine, getArmyTrait } from '../../engine/armyTypeSystem';
import { enemyIntelLine } from '../../engine/frontierBattleSystem';
import { populationOf } from '../../engine/frontierPopulationSystem';
import { isZoneReachable, zoneReachabilityNote } from '../../data/zoneAdjacency';
import { StrategicMap } from '../StrategicMap';
import { ECONOMY_SCALE, formatSilver } from '../../engine/economyScale';
import { PersonNameLink } from '../PersonNameLink';
import { MemoTarget } from '../../engine/memoNotes';
import { isFactionAtWar } from '../../engine/simulation';
import { GreatWallEngineeringPanel } from './shumi/GreatWallEngineeringPanel';
import { ShumiDiplomacyTab } from './shumi/ShumiDiplomacyTab';
import { ShumiAffairsTab } from './shumi/ShumiAffairsTab';
import { ShumiWarCouncilModal } from './shumi/ShumiWarCouncilModal';

interface ShumiHallProps {
  state: GameState;
  onInspectOffice: (officeId: string) => void;
  /** 2026-12-04：枢密院主官、主帅、问策班底姓名可点官员卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onOpenMarket: (factionId: FrontierFactionId) => void;
  onSowDiscord: (spendSilver: number) => void;
  onOpenWarCouncil: (zoneId: string, sourceDaoId: DaoId, armySource?: 'dao' | 'guard', purpose?: 'punitive' | 'conquest') => void;
  /** 2026-12-10：宣战/议和 */
  onDeclareWar?: (factionId: FrontierFactionId) => void;
  onMakePeace?: (factionId: FrontierFactionId) => void;
  /** 2026-12-10：征兵（枢密院军务页） */
  onRecruit?: (daoId: DaoId, source: 'stream' | 'cross_stream' | 'civilian', count?: number) => void;
  /** 2026-12-07：收复失地改走作战议事，复用 campaign 出兵流程 */
  onOpenRecoverCouncil: (pfId: string, sourceDaoId: DaoId) => void;
  onDrillGuard: () => void;
  onTransferGuard: (toGuard: boolean) => void;
  /** 2026-12-10：玩家指定兵源道与边道，奏请镇军移屯实边 */
  onRequestTuntianDeploy: (fromDaoId: DaoId, toDaoId: DaoId, troops: number, seasons: number) => void;
  /** 2026-12-11：玩家主动调拨镇军赴围城协防 */
  onDispatchReinforcement?: (siegeId: string, fromDaoId: DaoId) => void;
  /** 2026-12-11：枢密院北境长城四段军事工程 */
  onOrderGreatWallSegment?: (segmentId: GreatWallSegmentId) => void;
  /** 2026-12-05：枢密院常设民变戡抚入口 */
  onOpenRebellionCrisis?: () => void;
  onGuardRally: (pfId: string) => void;
  onDecideWar: (scaleId: string, customTroops?: number, useEdict?: boolean, includeSupervisor?: boolean, siegeStrategy?: '强攻' | '长围') => void;
  onWithdrawWar: () => void;
  onCloseWarCouncil: () => void;
  /** 内廷事务引导（宦官任免须往紫宸殿，外朝枢密院不得除授） */
  onGoHall?: (hall: 'zichen' | 'xuanzheng') => void;
  /** 2026-12-05 御览备忘角标：州府政区批注入口 */
  onOpenMemo?: (target: MemoTarget) => void;
}

type ShumiTab = 'war' | 'affairs' | 'diplomacy';

export const ShumiHall: React.FC<ShumiHallProps> = ({
  state,
  onInspectOffice,
  onInspectOfficial,
  onOpenMarket,
  onSowDiscord,
  onOpenWarCouncil,
  onDeclareWar,
  onMakePeace,
  onRecruit,
  onOpenRecoverCouncil,
  onDrillGuard,
  onTransferGuard,
  onRequestTuntianDeploy,
  onDispatchReinforcement,
  onOrderGreatWallSegment,
  onOpenRebellionCrisis,
  onGuardRally,
  onDecideWar,
  onWithdrawWar,
  onCloseWarCouncil,
  onGoHall,
  onOpenMemo,
}) => {
  const inspectors = { onInspectOfficial };
  // 出征性质：未宣战时自动回退为边界惩创，避免主出征按钮被卡死在禁用状态
  const [warPurpose, setWarPurpose] = useState<'punitive' | 'conquest'>('conquest');
  const [selectedDaoId, setSelectedDaoId] = useState<DaoId>('shuofang');
  const [selectedPrefectureId, setSelectedPrefectureId] = useState<string | null>('pf_dingshuo');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>('bd_dongying');
  // 出征兵源：道 id 或 '__guard__'（殿前司直属禁军）
  const [expeditionSourceKey, setExpeditionSourceKey] = useState<string>('shuofang');
  const [activeTab, setActiveTab] = useState<ShumiTab>('war');

  const selectedDao = state.daos[selectedDaoId];
  const wallPassZone = state.frontierZones.bd_wall_pass;
  const selectedZone: FrontierZone | null = selectedZoneId
    ? state.frontierZones[selectedZoneId]
      ?? (selectedZoneId === 'bd_wall_pass' ? GREAT_WALL_PASS_ZONE_TEMPLATE : null)
    : null;
  const selectedZoneVetoLocked = selectedZone
    ? (state.warVetoLockedTargets ?? []).includes(`${state.turn}:${selectedZone.id}`)
    : false;
  const selectedZoneAtWar = selectedZone ? isFactionAtWar(state, selectedZone.factionId) : false;
  const effectiveWarPurpose: 'punitive' | 'conquest' =
    warPurpose === 'conquest' && !selectedZoneAtWar ? 'punitive' : warPurpose;

  const guardTroops = state.imperialGuard?.troops ?? GUARD_INITIAL_TROOPS;
  const isGuardSource = expeditionSourceKey === '__guard__';
  const expeditionSourceDao = (isGuardSource ? 'jingji' : expeditionSourceKey) as DaoId;

  const handleSelectZone = (z: FrontierZone) => {
    setSelectedZoneId(z.id);
    setExpeditionSourceKey(z.linkedDaoId);
  };

  const shumishiHolder = state.centralOffices.shumishi.holderId
    ? state.officials[state.centralOffices.shumishi.holderId]
    : null;
  const shumiFushiHolder = state.centralOffices.shumi_fushi?.holderId
    ? state.officials[state.centralOffices.shumi_fushi.holderId]
    : null;
  const shumiSameFaction = Boolean(shumishiHolder && shumiFushiHolder && shumishiHolder.faction === shumiFushiHolder.faction);
  const dianqianHolder = state.centralOffices.dianqiansi.holderId
    ? state.officials[state.centralOffices.dianqiansi.holderId]
    : null;

  const isWinterSpring = state.season === '冬' || state.season === '春';

  const daoOfficeRows = [
    { id: selectedDao.civilOfficeId, label: selectedDao.isFrontier ? '安抚使（边道民政粮饷）' : '观察使（内地民政节制镇军）' },
    ...(selectedDao.expeditionOfficeId ? [{ id: selectedDao.expeditionOfficeId, label: '经略使（边军出征主帅·限勋贵）' }] : []),
    { id: selectedDao.militaryOfficeId, label: selectedDao.isFrontier ? '防御使（日常戍守·限勋贵）' : '防御使（统领镇军·不限勋贵）' },
    ...(selectedDao.transportOfficeId ? [{ id: selectedDao.transportOfficeId, label: '转运使（户部差遣·专司粮草转运与协济）' }] : []),
  ];

  const daoPrefectures = Object.values(state.prefectures).filter((p) => p.daoId === selectedDaoId);

  return (
    <div className="space-y-6">
      {/* 枢密院顶栏与页签条（标题在上、页签在下，与诸殿一致） */}
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">枢密院</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            调兵与统兵分离 · 三军粮饷体系 · 边境武职限勋贵 · 跨季北伐西征与南蛮平叛
          </p>
        </div>

        <div className="tab-bar">
          {([
            { id: 'war' as ShumiTab, label: '作战 · 舆图部署' },
            { id: 'affairs' as ShumiTab, label: '军务 · 禁军军需' },
            { id: 'diplomacy' as ShumiTab, label: '邦交 · 盟约离间' },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`tab-item ${activeTab === t.id ? 'tab-item-active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 枢密院主官态势条 */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => onInspectOffice('shumishi')}
          className="office-chip"
        >
          枢密使（掌调令）：<strong>{shumishiHolder ? <><PersonNameLink state={state} name={shumishiHolder.name} preferredId={shumishiHolder.id} kind="official" inspectors={inspectors} />·{FACTION_META[shumishiHolder.faction].name}</> : '空缺'}</strong>
        </button>
        <button
          type="button"
          onClick={() => onInspectOffice('shumi_fushi')}
          className="office-chip"
        >
          同知枢密院事（文官佐议）：<strong>{shumiFushiHolder ? <><PersonNameLink state={state} name={shumiFushiHolder.name} preferredId={shumiFushiHolder.id} kind="official" inspectors={inspectors} />·{FACTION_META[shumiFushiHolder.faction].name}</> : '空缺'}</strong>
        </button>
        <span className={`px-3 py-1.5 border text-[11px] ${
          shumishiHolder
            ? 'bg-[var(--color-paper-muted)] border-[var(--color-paper-deep)] text-[var(--color-ink-soft)]'
            : shumiFushiHolder
            ? 'bg-[var(--color-paper-muted)] border-[var(--color-ochre)] text-[var(--color-ochre)]'
            : 'bg-[var(--color-paper-muted)] border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
        }`}>
          主事：{shumishiHolder
            ? <>枢密使<PersonNameLink state={state} name={shumishiHolder.name} preferredId={shumishiHolder.id} kind="official" inspectors={inspectors} /></>
            : shumiFushiHolder
            ? <>同知<PersonNameLink state={state} name={shumiFushiHolder.name} preferredId={shumiFushiHolder.id} kind="official" inspectors={inspectors} />暂代枢密使（至新授枢密使止）</>
            : '两使并缺·枢密院停摆（宣政殿已下军国急递）'}
        </span>
        {shumiSameFaction && (
          <span className="px-3 py-1.5 bg-[var(--color-paper-muted)] border border-[var(--color-ochre)] text-[var(--color-ochre)]">
            枢密院两职皆出{FACTION_META[shumishiHolder!.faction].name}，上下一心——每次军议皇权-3、该派势焰+3
          </span>
        )}
        <button
          type="button"
          onClick={() => onInspectOffice('dianqiansi')}
          className="office-chip"
        >
          殿前司都指挥使（统禁军）：<strong>{dianqianHolder ? <><PersonNameLink state={state} name={dianqianHolder.name} preferredId={dianqianHolder.id} kind="official" inspectors={inspectors} />·{FACTION_META[dianqianHolder.faction].name}</> : '空缺'}</strong>
        </button>
        <button
          type="button"
          onClick={() => { setActiveTab('war'); setSelectedZoneId('bd_wall_pass'); }}
          className="office-chip border-[var(--color-ochre)] text-[var(--color-ochre)] bg-[var(--color-paper-muted)]"
        >
          玄朔关工程：{wallPassZone?.status === 'hostile' ? '关隘已陷' : greatWallStatusLabel(state)}
        </button>
      </div>

      {/* 邦交页 */}
      <ShumiDiplomacyTab
        state={state}
        hidden={activeTab !== 'diplomacy'}
        onOpenMarket={onOpenMarket}
        onSowDiscord={onSowDiscord}
        onDeclareWar={onDeclareWar}
        onMakePeace={onMakePeace}
      />

      {/* 军务页 */}
      <ShumiAffairsTab
        state={state}
        hidden={activeTab !== 'affairs'}
        inspectors={inspectors}
        onRecruit={onRecruit}
        onDrillGuard={onDrillGuard}
        onTransferGuard={onTransferGuard}
        onRequestTuntianDeploy={onRequestTuntianDeploy}
        onDispatchReinforcement={onDispatchReinforcement}
        onOpenRebellionCrisis={onOpenRebellionCrisis}
        onGoHall={onGoHall}
      />

      {/* 作战页：舆图与部署 */}
      <div className={activeTab === 'war' ? 'space-y-6' : 'hidden'}>
        <StrategicMap
          state={state}
          selectedDaoId={selectedDaoId}
          selectedPrefectureId={selectedPrefectureId}
          selectedZoneId={selectedZoneId}
          onSelectDao={(id) => {
            setSelectedDaoId(id);
            const firstPf = Object.values(state.prefectures).find((p) => p.daoId === id && !p.isJimi);
            if (firstPf && state.prefectures[selectedPrefectureId ?? '']?.daoId !== id) {
              setSelectedPrefectureId(firstPf.id);
            }
          }}
          onSelectPrefecture={(pfId, daoId) => {
            setSelectedDaoId(daoId);
            setSelectedPrefectureId(pfId);
          }}
          onSelectZone={handleSelectZone}
          onInspectOffice={onInspectOffice}
          onOpenMemo={onOpenMemo}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Selected Dao Garrison & Offices */}
          <div className="lg:col-span-6 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[rgba(31,28,24,0.1)] pb-3">
              <div>
                <h3 className="font-serif text-lg font-bold text-[var(--color-ink)]">
                  {selectedDao.name} · {selectedDao.armyType}防务
                </h3>
                <div className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                  {selectedDao.regionLabel} · {selectedDao.isFrontier ? '边境道（粮饷朝廷与本道各半）' : selectedDao.armyType === '禁军' ? '京畿禁军（朝廷全额拨付）' : '内地镇军（本道七成、朝廷三成）'}
                </div>
              </div>
              <div className="text-xs font-mono tabular-nums text-[var(--color-ink-soft)]">
                兵额 {selectedDao.troops.toLocaleString()} · 城防 {selectedDao.fortification}
              </div>
            </div>

            <div className="space-y-2">
              {daoOfficeRows.map((row) => {
                const slot = state.localOffices[row.id];
                const holder = slot?.holderId ? state.officials[slot.holderId] : null;
                return (
                  <div
                    key={row.id}
                    className="p-3 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[var(--color-ink)]">{row.label}</div>
                      <div className="text-[var(--color-ink-soft)] mt-0.5">
                        {holder
                          ? <><PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />（{FACTION_META[holder.faction].name} · {holder.age}岁）</>
                          : `空缺（已缺 ${slot?.vacantSeasons ?? 0} 季）`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectOffice(row.id)}
                      className="text-[var(--color-cinnabar)] hover:underline whitespace-nowrap shrink-0 font-medium"
                    >
                      任免 / 卷宗
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[rgba(31,28,24,0.1)]">
              <div className="text-xs font-serif font-semibold text-[var(--color-ink)] mb-2">
                辖下府 / 州 / 边地军长官（皇帝直任）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {daoPrefectures.map((pf) => {
                  const govHolder = pf.governorOfficeId && state.localOffices[pf.governorOfficeId]?.holderId
                    ? state.officials[state.localOffices[pf.governorOfficeId].holderId!]
                    : null;
                  const milHolder = state.localOffices[pf.militaryOfficeId]?.holderId
                    ? state.officials[state.localOffices[pf.militaryOfficeId].holderId!]
                    : null;
                  const isSelectedPf = selectedPrefectureId === pf.id;
                  return (
                    <div
                      key={pf.id}
                      onClick={() => setSelectedPrefectureId(pf.id)}
                      className={`p-2.5 bg-[var(--color-paper)] border space-y-1 cursor-pointer transition-colors ${
                        isSelectedPf
                          ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)]'
                          : 'border-[rgba(31,28,24,0.1)] hover:border-[rgba(31,28,24,0.28)]'
                      }`}
                    >
                      <div className="font-serif font-semibold text-[var(--color-ink)]">
                        {pf.name}（{pf.type}）
                      </div>
                      {pf.governorOfficeId && (
                        <div className="flex justify-between gap-1 text-[var(--color-ink-soft)]">
                          <span>文：{govHolder ? <><PersonNameLink state={state} name={govHolder.name} preferredId={govHolder.id} kind="official" inspectors={inspectors} />·{FACTION_META[govHolder.faction].name}</> : '空缺'}</span>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onInspectOffice(pf.governorOfficeId!); }}
                            className="text-[var(--color-cinnabar)] hover:underline"
                          >
                            调
                          </button>
                        </div>
                      )}
                      {!pf.isJimi && (
                        <div className="flex justify-between gap-1 text-[var(--color-ink-soft)]">
                          <span>武：{milHolder ? <><PersonNameLink state={state} name={milHolder.name} preferredId={milHolder.id} kind="official" inspectors={inspectors} />·{FACTION_META[milHolder.faction].name}</> : '空缺'}</span>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onInspectOffice(pf.militaryOfficeId); }}
                            className="text-[var(--color-cinnabar)] hover:underline"
                          >
                            调
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Frontier Expedition & Active Campaigns */}
          <div className="lg:col-span-6 space-y-5">
            {selectedZone && (
              <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-[rgba(31,28,24,0.1)] pb-3">
                  <div>
                    <div className="text-xs text-[var(--color-ink-muted)]">
                      {state.frontiers[selectedZone.factionId].name} · {selectedZone.tierLabel} · {selectedZone.locationNote}
                    </div>
                    <h3 className="font-serif text-lg font-bold text-[var(--color-ink)] mt-0.5">
                      {selectedZone.name}
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[var(--color-ink-soft)]">
                    预计战期 {selectedZone.minSeasons}–{selectedZone.maxSeasons} 季
                  </span>
                </div>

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
                    <GreatWallEngineeringPanel state={state} onOrder={onOrderGreatWallSegment} />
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
                            殿前司禁军（{guardTroops.toLocaleString()}人 · 朝廷全额拨付）[跨道增补给]
                          </option>
                        </select>
                      </label>
                    </div>

                    {/* 兵种特性 */}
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

                    {/* 主帅/留守分工 */}
                    {(() => {
                      const srcDao = state.daos[expeditionSourceDao];
                      const expeditionOfficeId = isGuardSource ? undefined : srcDao?.expeditionOfficeId;
                      const defendOfficeId = isGuardSource ? undefined : srcDao?.militaryOfficeId;
                      const expeditionHolder = expeditionOfficeId ? state.officials[state.localOffices[expeditionOfficeId]?.holderId ?? ''] : dianqianHolder;
                      const defendHolder = defendOfficeId ? state.officials[state.localOffices[defendOfficeId]?.holderId ?? ''] : undefined;
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                            <span className="text-[var(--color-ink-muted)]">出征主帅：</span>
                            <strong className="text-[var(--color-ink)]">
                              {expeditionHolder ? <><PersonNameLink state={state} name={expeditionHolder.name} preferredId={expeditionHolder.id} kind="official" inspectors={inspectors} />·{getQualitativeStat(expeditionHolder.military, expeditionHolder.intelLevel)}武略</> : '空缺（须先除授）'}
                            </strong>
                            <span className="block text-[var(--color-ink-muted)] mt-0.5">{isGuardSource ? '殿前司都指挥使统禁军出征' : '边道由经略使统兵，无则防御使权领'}</span>
                          </div>
                          <div className="p-2 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)]">
                            <span className="text-[var(--color-ink-muted)]">本道留守：</span>
                            <strong className="text-[var(--color-ink)]">
                              {defendHolder ? <><PersonNameLink state={state} name={defendHolder.name} preferredId={defendHolder.id} kind="official" inspectors={inspectors} />·{getQualitativeStat(defendHolder.military, defendHolder.intelLevel)}武略</> : isGuardSource ? '京畿由殿前司留镇' : '空缺（防务空虚）'}
                            </strong>
                            <span className="block text-[var(--color-ink-muted)] mt-0.5">{isGuardSource ? '禁军出征，京畿仍留驻军' : '防御使留守城寨、督屯戍'}</span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* 出征性质：未宣战自动回退惩创；已宣战可切换征伐 */}
                    <div className="flex gap-2 my-2 text-[11px]">
                      {(['punitive', 'conquest'] as const).map((p) => {
                        const disabled = p === 'conquest' && !selectedZoneAtWar;
                        return (
                          <button
                            key={p}
                            type="button"
                            disabled={disabled}
                            onClick={() => setWarPurpose(p)}
                            title={disabled ? '未宣战，不得征伐占地；须先下诏宣战' : undefined}
                            className={`px-2.5 py-1 border disabled:opacity-40 ${effectiveWarPurpose === p ? 'bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] border-[var(--color-cinnabar)]' : 'border-[var(--color-paper-deep)] text-[var(--color-ink)]'}`}
                          >
                            {p === 'punitive' ? '边界惩创（击溃不占）' : '宣战征伐（可羁縻/占领）'}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={state.campaigns.some((c) => c.zoneId === selectedZone.id) || !isZoneReachable(state, selectedZone.id) || selectedZoneVetoLocked}
                      onClick={() => onOpenWarCouncil(selectedZone.id, expeditionSourceDao, isGuardSource ? 'guard' : 'dao', effectiveWarPurpose)}
                      className="w-full py-2.5 bg-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar-dark)] disabled:opacity-45 text-[var(--color-paper-bright)] text-xs font-medium flex items-center justify-center gap-1.5"
                    >
                      <Swords className="w-4 h-4" />
                      {effectiveWarPurpose === 'punitive'
                        ? `遣兵惩创${selectedZone.name}（逐季削敌，不占地）`
                        : isGuardSource
                          ? `御前定策 · 殿前司统禁军征讨${selectedZone.name}（不受枢密封驳）`
                          : `出征 · 开议征讨${selectedZone.name}（问策·定规模·枢密使签发）`}
                    </button>
                    <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                      {isGuardSource
                        ? '禁军为皇帝直属，殿前司都指挥使统兵奉诏出征，粮饷由国库全额拨付，不关枢密院签判，亦无枢密封驳。常规据点仍须与我接壤；京兆未失时，禁军可远袭任一失地。'
                        : '依祖制，皇帝不径调兵，须下旨枢密院。枢密使将陈情、问策于在京武将，拟定发兵规模与粮饷，由陛下拍板。枢密使问策主战则奉诏签发，不会封驳；唯其明言持重时，方可能封驳。若封驳后收回成命，本季不得再议同一目标；改议他处或待来季方可。中旨强推有独立的威望、战绩与违制代价。'}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Active Multi-season Campaigns */}
            <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-5 space-y-3">
              <h3 className="font-serif text-base font-bold text-[var(--color-ink)]">
                在途跨季战事与阶段战报（{state.campaigns.length}）
              </h3>
              {state.campaigns.length === 0 ? (
                <p className="text-xs text-[var(--color-ink-muted)]">当前无在途远征战事，三军按例戍守。</p>
              ) : (
                <div className="space-y-3">
                  {state.campaigns.map((cmp) => {
                    const tier = cmp.victoryTier;
                    const tierStyle = tier === '大胜' || tier === '小胜'
                      ? 'border-[var(--color-jade)] text-[var(--color-jade)]'
                      : tier === '僵持'
                      ? 'border-[var(--color-ochre)] text-[var(--color-ochre)]'
                      : tier
                      ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]'
                      : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink-soft)]';
                    const trait = getArmyTrait(cmp);
                    const grouped = cmp.logs.reduce<{ battle: string[]; other: string[] }>((acc, line) => {
                      if (/野战【/.test(line)) acc.battle.push(line);
                      else acc.other.push(line);
                      return acc;
                    }, { battle: [], other: [] });
                    return (
                      <div key={cmp.id} className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
                        <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                          <span className="font-serif font-bold text-sm text-[var(--color-ink)]">
                            征讨{cmp.zoneName} · 主帅 {cmp.commanderName}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className={`px-1.5 py-0.5 border text-[10px] ${tierStyle}`}>
                              {trait.label.split(' · ')[0]}
                            </span>
                            {tier && <span className={`px-1.5 py-0.5 border text-[10px] ${tierStyle}`}>{tier}</span>}
                            <span className="font-mono tabular-nums text-[var(--color-cinnabar)]">
                              第 {cmp.elapsedSeasons}/{cmp.totalSeasons} 季 · 补给 {cmp.supplyHealth}%
                            </span>
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--color-ink-muted)]">{armyTraitLine(cmp)}</div>
                        {grouped.battle.length > 0 && (
                          <div className="space-y-1 text-xs">
                            {grouped.battle.slice(-2).map((line, i) => (
                              <div key={i} className={`px-2 py-1 border-l-2 ${tierStyle}`}>{line}</div>
                            ))}
                          </div>
                        )}
                        <div className="space-y-1 text-xs text-[var(--color-ink-soft)]">
                          {grouped.other.slice(-2).map((line, i) => (
                            <div key={i}>{line}</div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 战后区划裁定提示 */}
        {(() => {
          const pending = state.memorials.filter((m) => !m.resolved && m.kind === 'campaign_settlement');
          if (pending.length === 0) return null;
          return (
            <section className="border border-[var(--color-ochre)] bg-[rgba(154,99,36,0.06)] p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-sm font-bold text-[var(--color-ochre)]">战后区划裁定 · 待圣裁（{pending.length}）</h3>
                <span className="text-[10px] px-1.5 py-0.5 border border-[var(--color-ochre)] text-[var(--color-ochre)]">裁定权在宣政殿</span>
              </div>
              <p className="text-[11px] text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                前线大捷后，羁縻、改土归流、犁庭扫穴等区划处置由枢密院录案，最终裁定须于宣政殿批答捷报奏章。枢密院不擅定疆土，仅备舆图与兵籍以闻。
              </p>
              <div className="flex flex-wrap gap-2 mt-2">
                {pending.map((m) => (
                  <span key={m.id} className="text-[11px] px-2 py-1 border border-[rgba(154,99,36,0.4)] text-[var(--color-ink-soft)]">
                    {m.title}
                  </span>
                ))}
              </div>
              {onGoHall && (
                <button
                  type="button"
                  onClick={() => onGoHall('xuanzheng')}
                  className="mt-3 px-3 py-1.5 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)]"
                >
                  赴宣政殿批答捷报奏章
                </button>
              )}
            </section>
          );
        })()}

        {/* 失地收复 */}
        {(() => {
          const lost = occupiedPrefectures(state);
          if (lost.length === 0) return null;
          const ownerName = (fid?: string | null) => fid ? (state.frontiers[fid as FrontierFactionId]?.name ?? fid) : '敌';
          const capitalHeld = !state.prefectures.pf_jingzhao?.occupiedBy;
          return (
            <div className="bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)] p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-base font-bold text-[var(--color-cinnabar)]">失地收复 · 逐府经营</h3>
                <span className="text-xs text-[var(--color-ink-muted)]">失守 {lost.length} 州府</span>
              </div>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 mb-3 leading-relaxed">
                失守州府停税断饷、官吏避乱。须自接壤的我方州府进兵，一府一府夺回；治所府收复后即还旧治。敌势衰微时，边地亦有逐季自归之机。
                {capitalHeld
                  ? '京兆府尚在，殿前司禁军可越邻接远袭任一失地，唯粮饷昂贵、失利折兵。'
                  : '京兆府已失，禁军无从集结，只能逐府打回。'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {lost.map((pfId) => {
                  const pf = state.prefectures[pfId];
                  const assess = assessRecoverPrefecture(state, pfId);
                  const rally = assessGuardRally(state, pfId);
                  return (
                    <div key={pfId} className="px-3 py-2 border border-[rgba(31,28,24,0.18)] bg-[var(--color-paper)] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif font-bold text-sm text-[var(--color-ink)]">{pf.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]">
                          {ownerName(pf.occupiedBy)}据
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-muted)]">
                        {state.daos[pf.daoId as DaoId]?.name} · 失守第 {Math.max(1, state.turn - (pf.occupiedTurn ?? state.turn) + 1)} 季 ·{' '}
                        {assess.canAttack
                          ? `自${assess.baseName}进兵 · 胜算${assess.label}`
                          : '四面皆敌，须先收复邻近州府'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!assess.canAttack}
                          onClick={() => onOpenRecoverCouncil(pfId, (state.prefectures[assess.basePfId ?? '']?.daoId ?? pf.daoId) as DaoId)}
                          className="px-2 py-1 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[rgba(154,99,36,0.08)] disabled:opacity-40 disabled:border-[var(--color-paper-deep)] disabled:text-[var(--color-ink-muted)]"
                        >
                          {assess.canAttack ? '开议收复（议事择兵·跨季推进）' : '无可进兵之基'}
                        </button>
                        {rally.available && (
                          <button
                            type="button"
                            onClick={() => onGuardRally(pfId)}
                            className="px-2 py-1 text-[11px] border border-[var(--color-paper-deep)] text-[var(--color-ink-soft)] hover:border-[var(--color-cinnabar)] hover:text-[var(--color-cinnabar)]"
                          >
                            禁军远袭（精2·银{formatSilver(8000 * ECONOMY_SCALE)} · {rally.label}）
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {/* 作战议事弹窗（按目标与兵源 key 挂载，每次开议表单状态自动复位） */}
      {state.warCouncil && (
        <ShumiWarCouncilModal
          key={`${state.warCouncil.zoneId}_${state.warCouncil.sourceDaoId}_${state.warCouncil.purpose ?? ''}`}
          state={state}
          warCouncil={state.warCouncil}
          inspectors={inspectors}
          onDecideWar={onDecideWar}
          onWithdrawWar={onWithdrawWar}
          onCloseWarCouncil={onCloseWarCouncil}
        />
      )}
    </div>
  );
};
