import React, { useEffect, useState } from 'react';
import { AlertTriangle, Shield, Swords } from 'lucide-react';
import { FACTION_META, GREAT_WALL_PASS_ZONE_TEMPLATE, getShortFortificationLabel } from '../../core/data/staticData';
import { DaoId, FrontierFactionId, FrontierZone, GameState, GreatWallSegmentId } from '../../core/types/game';
import { assessGuardRally, assessRecoverPrefecture, occupiedPrefectures } from '../../core/engine/occupationSystem';
import { greatWallStatusLabel } from '../../core/engine/greatWallSystem';
import { isZoneReachable } from '../../core/data/zoneAdjacency';
import { MapJumpFocus } from '../StrategicMap';
import { ECONOMY_SCALE, formatSilver } from '../../core/engine/economyScale';
import { PersonNameLink } from '../PersonNameLink';
import { PersonCard, PresidingOfficeCard } from '../PersonCard';
import { getOfficialDossierPortrait } from '../../core/data/portraits';
import { MemoTarget } from '../../core/engine/memoNotes';
import { WukejuActionId } from '../../core/engine/simulation';
import { shumiFactionCollusion } from '../../core/engine/shumiFactionCollusion';
import { imperialAuthorityLabel } from '../../core/engine/powerSystem';
import { GreatWallEngineeringPanel } from './shumi/GreatWallEngineeringPanel';
import { ShumiDiplomacyTab } from './shumi/ShumiDiplomacyTab';
import { ShumiAffairsTab } from './shumi/ShumiAffairsTab';
import { WarExpeditionPanel } from './shumi/WarExpeditionPanel';
import { HallSection } from '../HallSection';

interface ShumiHallProps {
  state: GameState;
  onInspectOffice: (officeId: string) => void;
  /** 枢密院主官、主帅、问策班底姓名可点官员卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  onOpenMarket: (factionId: FrontierFactionId) => void;
  onSowDiscord: (spendSilver: number) => void;
  onOpenWarCouncil: (zoneId: string, sourceDaoId: DaoId, armySource?: 'dao' | 'guard', purpose?: 'punitive' | 'conquest') => void;
  /** 宣战/议和 */
  onDeclareWar?: (factionId: FrontierFactionId) => void;
  onMakePeace?: (factionId: FrontierFactionId) => void;
  /** 征兵（枢密院军务页） */
  onRecruit?: (daoId: DaoId, source: 'stream' | 'cross_stream' | 'civilian', count?: number) => void;
  /** 收复失地改走作战议事，复用 campaign 出兵流程 */
  onOpenRecoverCouncil: (pfId: string, sourceDaoId: DaoId) => void;
  onDrillGuard: () => void;
  onTransferGuard: (toGuard: boolean) => void;
  /** 玩家指定兵源道与边道，奏请镇军移屯实边 */
  onRequestTuntianDeploy: (fromDaoId: DaoId, toDaoId: DaoId, troops: number, seasons: number) => void;
  /** 玩家主动调拨镇军赴围城协防 */
  onDispatchReinforcement?: (siegeId: string, fromDaoId: DaoId) => void;
  /** 枢密院北境长城四段军事工程 */
  onOrderGreatWallSegment?: (segmentId: GreatWallSegmentId) => void;
  /** 枢密院常设民变戡抚入口 */
  onOpenRebellionCrisis?: () => void;
  onGuardRally: (pfId: string) => void;
  /** 内廷事务引导（宦官任免须往紫宸殿，外朝枢密院不得除授） */
  onGoHall?: (hall: 'zichen' | 'xuanzheng') => void;
  /** 御览备忘角标：州府政区批注入口 */
  onOpenMemo?: (target: MemoTarget) => void;
  /** 左侧二级悬浮菜单点击直达（focus token 触发，不改 GameState） */
  focusView?: string | null;
  focusToken?: number;
  /** 大地图「前往枢密院统筹战守」携带的选中目标：token 变化时同步面板选中，不改 GameState */
  mapFocus?: MapJumpFocus | null;
  /** 枢密院面板「于舆图查看」：打开全局舆图并定位到对应道/据点，纯 UI 不改存档 */
  onOpenMap?: (focus?: MapJumpFocus) => void;
  onSubViewChange?: (view: string) => void;
  /** 武科举操作：武恩科、武科待诏教习与散馆 */
  onWukeAction?: (action: WukejuActionId, officialId?: string) => void;
  /** 武英院待制：指定待制与空缺起补 */
  onAppointDaizhi?: (officialId: string, officeId: string) => void;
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
  onGoHall,
  focusView,
  focusToken,
  mapFocus,
  onOpenMap,
  onSubViewChange,
  onWukeAction,
  onAppointDaizhi,
}) => {
  const inspectors = { onInspectOfficial };
  const [selectedDaoId, setSelectedDaoId] = useState<DaoId>('shuofang');
  const [selectedPrefectureId, setSelectedPrefectureId] = useState<string | null>('pf_dingshuo');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>('bd_dongying');
  const [activeTab, setActiveTabState] = useState<ShumiTab>('war');
  const setActiveTab = (tab: ShumiTab) => {
    setActiveTabState(tab);
    onSubViewChange?.(tab);
  };
  useEffect(() => {
    if (focusView) setActiveTabState(focusView as ShumiTab);
  }, [focusView, focusToken]);

  // 大地图跳转落地后同步舆图选中目标（纯 UI，不改存档）：仅认合法且存在的目标
  useEffect(() => {
    if (!mapFocus) return;
    if (mapFocus.selectionKind === 'zone' && mapFocus.zoneId) {
      const zone = state.frontierZones[mapFocus.zoneId];
      if (zone || mapFocus.zoneId === 'bd_wall_pass') {
        setSelectedZoneId(mapFocus.zoneId);
        setSelectedPrefectureId(null);
        if (zone?.linkedDaoId) {
          setSelectedDaoId(zone.linkedDaoId);
        }
      }
    } else if (mapFocus.selectionKind === 'prefecture' && mapFocus.prefectureId) {
      const pf = state.prefectures[mapFocus.prefectureId];
      if (pf) {
        setSelectedPrefectureId(pf.id);
        setSelectedDaoId(pf.daoId as DaoId);
        setSelectedZoneId(null);
      }
    } else if (mapFocus.selectionKind === 'dao' && mapFocus.daoId) {
      if (state.daos[mapFocus.daoId]) {
        setSelectedDaoId(mapFocus.daoId);
        setSelectedZoneId(null);
      }
    }
  }, [mapFocus?.token]);

  const selectedDao = state.daos[selectedDaoId];
  const wallPassZone = state.frontierZones.bd_wall_pass;
  const selectedZone: FrontierZone | null = selectedZoneId
    ? state.frontierZones[selectedZoneId]
      ?? (selectedZoneId === 'bd_wall_pass' ? GREAT_WALL_PASS_ZONE_TEMPLATE : null)
    : null;

  const handleSelectZone = (z: FrontierZone) => {
    setSelectedZoneId(z.id);
    setSelectedPrefectureId(null);
    if (z.linkedDaoId) {
      setSelectedDaoId(z.linkedDaoId);
    }
  };

  /** 面板内官职姓名一律走卷宗入口；空缺用「阙」字定性，不暴露内部槽位 id。 */
  const officeHolderLink = (officeId?: string | null) => {
    const holderId = officeId ? state.localOffices[officeId]?.holderId : undefined;
    const holder = holderId ? state.officials[holderId] : null;
    return holder
      ? <PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />
      : <span className="text-[var(--color-cinnabar)]">阙</span>;
  };

  const openDaoOnMap = (daoId: DaoId) => {
    onOpenMap?.({ selectionKind: 'dao', daoId, prefectureId: null, zoneId: null, token: Date.now() });
  };

  const openZoneOnMap = (zone: FrontierZone) => {
    onOpenMap?.({
      selectionKind: 'zone',
      daoId: zone.linkedDaoId ?? null,
      prefectureId: null,
      zoneId: zone.id,
      token: Date.now(),
    });
  };

  const zoneStatusLabel = (z: FrontierZone) => {
    if (z.status === 'annexed') return '已内附';
    if (z.status === 'hostile') return '敌据';
    if (z.status === 'raided') return '新挫';
    return '未附';
  };

  const shumishiHolder = state.centralOffices.shumishi.holderId
    ? state.officials[state.centralOffices.shumishi.holderId]
    : null;
  const shumiFushiHolder = state.centralOffices.shumi_fushi?.holderId
    ? state.officials[state.centralOffices.shumi_fushi.holderId]
    : null;
  // 佥书甲：同派坐大三处判定共用单一真相源——同知被枢密使/佥书武官集团同化才算，武官内部同派或同知权署不算。
  const shumiCollusion = shumiFactionCollusion(state);

  const daoOfficeRows = [
    { id: selectedDao.civilOfficeId, label: selectedDao.isFrontier ? '安抚使（边道民政粮饷）' : '观察使（内地民政）' },
    ...(selectedDao.expeditionOfficeId ? [{ id: selectedDao.expeditionOfficeId, label: '经略使（边军出征主帅·限勋贵）' }] : []),
    { id: selectedDao.militaryOfficeId, label: selectedDao.isFrontier ? '防御使（日常戍守·限勋贵）' : '防御使（统领镇军·不限勋贵）' },
    ...(selectedDao.transportOfficeId ? [{ id: selectedDao.transportOfficeId, label: '转运使（户部差遣·专司粮草转运与协济）' }] : []),
    ...(selectedDao.censorOfficeId ? [{ id: selectedDao.censorOfficeId, label: '监察御史（御史中丞属官·监察本道）' }] : []),
  ];

  const daoPrefectures = Object.values(state.prefectures).filter((p) => p.daoId === selectedDaoId);

  const tabMeta: Record<ShumiTab, { heading: string; subtitle: string }> = {
    war: { heading: '作战与防务调度', subtitle: '七道堂官 · 边情据点 · 战事议兵' },
    affairs: { heading: '军务与禁军', subtitle: '募兵屯田 · 宿卫演练 · 武英院' },
    diplomacy: { heading: '邦交与盟约', subtitle: '互市离间 · 战和之诏' },
  };
  const currentTabMeta = tabMeta[activeTab];

  return (
    <div className="space-y-8">
      {/* ═══ 第一部分：院司主官 ═══ */}
      <section aria-labelledby="shumi-offices-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="shumi-offices-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              院司主官
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              枢密使 · 同知 · 佥书 · 殿前司都指挥使
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="text-[var(--color-ink-muted)]">
              朝廷威柄：<strong className="text-[var(--color-ink)]">{imperialAuthorityLabel(state)}</strong>
            </span>
            <button
              type="button"
              onClick={() => document.getElementById('shumi-view-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="text-[var(--color-ink-soft)] hover:text-[var(--color-cinnabar)] hover:underline underline-offset-4 cursor-pointer"
            >
              {currentTabMeta.heading} ↓
            </button>
          </div>
        </div>

        {/* 枢密院与禁军主官 */}
        <HallSection
          zone={shumiCollusion.colluded || (!shumishiHolder && !shumiFushiHolder) ? 'alert' : 'display'}
          title="本院与禁军主官"
          subtitle="调兵与统兵分权：枢密使掌调令，同知文官佐议，佥书核兵籍方略，殿前司统禁军"
          right={(
            <button
              type="button"
              onClick={() => { setActiveTab('war'); setSelectedZoneId('bd_wall_pass'); }}
              className="btn-base btn-secondary btn-sm text-[var(--color-ochre)] border-[var(--color-ochre)]/60"
            >
              玄朔关工程：{wallPassZone?.status === 'hostile' ? '关隘已陷' : greatWallStatusLabel(state)}
            </button>
          )}
          bodyClassName="space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <PresidingOfficeCard
              state={state}
              officeId="shumishi"
              primary
              roleLabel="枢密使 · 掌调令"
              onInspectOffice={onInspectOffice}
              inspectors={inspectors}
            />
            <PresidingOfficeCard
              state={state}
              officeId="shumi_fushi"
              roleLabel="同知枢密院事 · 文官佐议"
              onInspectOffice={onInspectOffice}
              inspectors={inspectors}
            />
            {state.centralOffices.shumi_qianshu && (
              <PresidingOfficeCard
                state={state}
                officeId="shumi_qianshu"
                roleLabel="佥书枢密院事 · 兵籍方略"
                onInspectOffice={onInspectOffice}
                inspectors={inspectors}
              />
            )}
            <PresidingOfficeCard
              state={state}
              officeId="dianqiansi"
              roleLabel="殿前司都指挥使 · 统禁军"
              onInspectOffice={onInspectOffice}
              inspectors={inspectors}
            />
          </div>
          <div className="pt-2.5 border-t border-[rgba(31,28,24,0.1)] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <span className="text-[var(--color-ink-soft)]">
              朝廷威柄：{imperialAuthorityLabel(state)}
            </span>
            <span className={
              shumishiHolder
                ? 'text-[var(--color-ink-soft)]'
                : shumiFushiHolder
                ? 'text-[var(--color-ochre)] font-medium'
                : 'text-[var(--color-cinnabar)] font-medium'
            }>
              主事：{shumishiHolder
                ? <>枢密使 <PersonNameLink state={state} name={shumishiHolder.name} preferredId={shumishiHolder.id} kind="official" inspectors={inspectors} /></>
                : shumiFushiHolder
                ? <>同知 <PersonNameLink state={state} name={shumiFushiHolder.name} preferredId={shumiFushiHolder.id} kind="official" inspectors={inspectors} /> 暂代枢密使（至新授枢密使止）</>
                : '两使并缺 · 枢密院停摆（宣政殿已下军国急递）'}
            </span>
            {shumiCollusion.colluded && shumiCollusion.faction && (
              <span className="text-[var(--color-ochre)] font-medium">
                同派坐大：同知{shumiCollusion.supervisorName}与枢密院武臣{shumiCollusion.colluderName}同出{FACTION_META[shumiCollusion.faction].name}，军议监督失效，朝廷威柄与派系声势将受影响
              </span>
            )}
          </div>
        </HallSection>
      </section>

      {/* ═══ 第二部分：当前分章（作战 / 军务 / 邦交，左侧二级菜单切换） ═══ */}
      <section
        id="shumi-view-section"
        aria-labelledby="shumi-view-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[rgba(154,122,68,0.35)]">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2
              id="shumi-view-heading"
              className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-wide"
            >
              {currentTabMeta.heading}
            </h2>
            <span className="text-xs text-[var(--color-ink-muted)]">
              {currentTabMeta.subtitle}
            </span>
          </div>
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
        onOpenMap={onOpenMap}
        onWukeAction={onWukeAction}
        onAppointDaizhi={onAppointDaizhi}
      />

      {/* 作战页：三面板取代内嵌战守舆图；全局舆图仍由底部 Dock 唤起，可「于舆图查看」 */}
      <div className={activeTab === 'war' ? 'space-y-6' : 'hidden'}>
        {/* 急报置顶：战后区划裁定 */}
        {(() => {
          const pending = state.memorials.filter((m) => !m.resolved && m.kind === 'campaign_settlement');
          if (pending.length === 0) return null;
          return (
            <HallSection
              zone="alert"
              title="战后区划裁定 · 待圣裁"
              subtitle="前线大捷后，羁縻、改土归流、犁庭扫穴等区划处置须于宣政殿批答捷报奏章"
              right={
                onGoHall && (
                  <button
                    type="button"
                    onClick={() => onGoHall('xuanzheng')}
                    className="btn-base btn-accent btn-sm"
                  >
                    赴宣政殿批答捷报 ›
                  </button>
                )
              }
            >
              <div className="flex flex-wrap gap-2">
                {pending.map((m) => (
                  <span key={m.id} className="text-xs px-2.5 py-1 bg-[var(--color-paper)] border border-[rgba(154,99,36,0.35)] text-[var(--color-ink)]">
                    {m.title}
                  </span>
                ))}
              </div>
            </HallSection>
          );
        })()}

        {/* 急报置顶：失地收复 */}
        {(() => {
          const lost = occupiedPrefectures(state);
          if (lost.length === 0) return null;
          const ownerName = (fid?: string | null) => fid ? (state.frontiers[fid as FrontierFactionId]?.name ?? '该族') : '敌';
          const capitalHeld = !state.prefectures.pf_jingzhao?.occupiedBy;
          return (
            <HallSection
              zone="alert"
              title="失地收复 · 逐府经营"
              subtitle={
                capitalHeld
                  ? '失守州府停税断饷，须自接壤我方州府进兵逐府夺回；京兆尚在，禁军亦可越邻接远袭。'
                  : '京兆府已失，禁军无从集结，只能自接壤州府逐府打回。'
              }
              right={<span className="text-xs font-mono tabular-nums text-[var(--color-cinnabar)]">失守 {lost.length} 州府</span>}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {lost.map((pfId) => {
                  const pf = state.prefectures[pfId];
                  const assess = assessRecoverPrefecture(state, pfId);
                  const rally = assessGuardRally(state, pfId);
                  return (
                    <div key={pfId} className="action-card space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif font-bold text-sm text-[var(--color-ink)]">{pf.name}</span>
                          <span className="text-xs font-medium text-[var(--color-cinnabar)]">
                            {ownerName(pf.occupiedBy)}据
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--color-ink-muted)] mt-1">
                          {state.daos[pf.daoId as DaoId]?.name} · 失守第 {Math.max(1, state.turn - (pf.occupiedTurn ?? state.turn) + 1)} 季 ·{' '}
                          {assess.canAttack
                            ? `自${assess.baseName}进兵 · 胜算${assess.label}`
                            : '四面皆敌，须先收复邻近州府'}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!assess.canAttack}
                          onClick={() => onOpenRecoverCouncil(pfId, (state.prefectures[assess.basePfId ?? '']?.daoId ?? pf.daoId) as DaoId)}
                          className="btn-base btn-accent btn-sm"
                        >
                          {assess.canAttack ? '开议收复' : '无可进兵之基'}
                        </button>
                        {rally.available && (
                          <button
                            type="button"
                            onClick={() => onGuardRally(pfId)}
                            className="btn-base btn-secondary btn-sm"
                          >
                            禁军远袭（银{formatSilver(8000 * ECONOMY_SCALE)} · {rally.label}）
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </HallSection>
          );
        })()}

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
          {/* 面板一：七道堂官名录（只读总览，点姓名进卷宗） */}
          <HallSection
            zone="display"
            title="七道堂官名录"
            subtitle="各道军政、民政、经略、转运与监察堂官一览；点姓名可阅卷宗"
            right={<span className="text-xs text-[var(--color-ink-muted)]">共 {Object.values(state.daos).length} 道</span>}
          >
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {Object.values(state.daos).map((d) => {
                const isSelected = d.id === selectedDaoId;
                return (
                  <div
                    key={d.id}
                    onClick={() => {
                      setSelectedDaoId(d.id);
                      setSelectedZoneId(null);
                      const firstPf = Object.values(state.prefectures).find((p) => p.daoId === d.id && !p.isJimi);
                      setSelectedPrefectureId(firstPf?.id ?? null);
                    }}
                    className={`p-2.5 border cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)]'
                        : 'border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)] hover:border-[rgba(31,28,24,0.3)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif font-semibold text-sm text-[var(--color-ink)]">{d.name}</span>
                      <span className="text-[11px] text-[var(--color-ink-muted)]">{d.armyType} · 兵额 {d.troops.toLocaleString()}</span>
                    </div>
                    <div className="mt-1 grid grid-cols-1 gap-0.5 text-[11px] text-[var(--color-ink-soft)]">
                      <div>民政：{officeHolderLink(d.civilOfficeId)}</div>
                      <div>军政：{officeHolderLink(d.militaryOfficeId)}</div>
                      {d.expeditionOfficeId && <div>经略：{officeHolderLink(d.expeditionOfficeId)}</div>}
                      {d.transportOfficeId && <div>转运：{officeHolderLink(d.transportOfficeId)}</div>}
                      {d.censorOfficeId && <div>监察：{officeHolderLink(d.censorOfficeId)}</div>}
                    </div>
                    <div className="mt-1.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openDaoOnMap(d.id); }}
                        className="text-[11px] text-[var(--color-cinnabar)] hover:underline"
                      >
                        于舆图查看 ›
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </HallSection>

          {/* 面板二：边情据点（点选后下方出征区联动；不在此重复画舆图） */}
          <HallSection
            zone="display"
            title="边情据点"
            subtitle="依三族分列据点态势；未接壤者不得越境发兵"
            right={<span className="text-xs text-[var(--color-ink-muted)]">据点 {Object.keys(state.frontierZones).length} 处</span>}
          >
            <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
              {(['beidi', 'xirong', 'nanman'] as FrontierFactionId[]).map((fid) => {
                const zones = Object.values(state.frontierZones).filter((z) => z.factionId === fid);
                if (zones.length === 0) return null;
                return (
                  <div key={fid} className="space-y-1.5">
                    <div className="text-[11px] font-serif font-semibold text-[var(--color-ink)] border-b border-[rgba(31,28,24,0.1)] pb-1">
                      {state.frontiers[fid]?.name ?? fid}
                    </div>
                    {zones.map((z) => {
                      const reachable = isZoneReachable(state, z.id);
                      const isSelected = selectedZoneId === z.id;
                      return (
                        <div key={z.id} className={`p-2 border text-[11px] ${
                          isSelected
                            ? 'border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)]'
                            : 'border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)]'
                        }`}>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectZone(z)}
                              className="font-serif font-semibold text-[var(--color-ink)] hover:text-[var(--color-cinnabar)]"
                            >
                              {z.name}
                            </button>
                            <span className={z.status === 'annexed' ? 'text-[var(--color-jade)]' : 'text-[var(--color-ochre)]'}>
                              {zoneStatusLabel(z)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[var(--color-ink-muted)]">
                            {z.tierLabel} · {reachable ? '已接壤' : '未接壤'}
                          </div>
                          <div className="mt-1 text-right">
                            <button
                              type="button"
                              onClick={() => openZoneOnMap(z)}
                              className="text-[var(--color-cinnabar)] hover:underline"
                            >
                              于舆图查看 ›
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </HallSection>

          {/* 面板三：在途战报（浅表速览，详情见下方出征区与军务页台账） */}
          <HallSection
            zone="display"
            title="在途战报"
            subtitle="各路征讨逐季军情摘要；详细战报见军务台账"
            right={<span className="text-xs text-[var(--color-ink-muted)]">在途 {state.campaigns.length} 路</span>}
          >
            {state.campaigns.length === 0 ? (
              <p className="text-xs text-[var(--color-ink-muted)]">当前无在途远征，三军按例戍守。</p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {state.campaigns.map((cmp) => (
                  <div key={cmp.id} className="p-2.5 border border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)] text-[11px] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif font-semibold text-[var(--color-ink)]">征讨{cmp.zoneName}</span>
                      <span className="text-[var(--color-cinnabar)]">第 {cmp.elapsedSeasons}/{cmp.totalSeasons} 季</span>
                    </div>
                    <div className="text-[var(--color-ink-soft)]">主帅 {cmp.commanderName} · {cmp.victoryTier ?? '胜负未分'}</div>
                    {(cmp.logs ?? []).slice(-2).map((line, i) => (
                      <div key={i} className="text-[var(--color-ink-muted)] leading-relaxed">{line}</div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </HallSection>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 展示区：选中道防务与辖下官职 */}
          <div className="lg:col-span-6">
            <HallSection
              zone="display"
              title={`${selectedDao.name} · ${selectedDao.armyType}防务`}
              subtitle={`${selectedDao.regionLabel} · ${selectedDao.isFrontier ? '边境道（粮饷朝廷与本道分携）' : selectedDao.armyType === '禁军' ? '京畿禁军（朝廷供给）' : '内地镇军（以本道供给为主）'}`}
              right={
                <span className="text-xs font-mono tabular-nums text-[var(--color-ink-soft)]">
                  兵额 {selectedDao.troops.toLocaleString()} · 城防 {getShortFortificationLabel(selectedDao.fortification)}
                </span>
              }
            >
              <div className="space-y-4">
                <div className="space-y-2">
                  {daoOfficeRows.map((row) => {
                    const slot = state.localOffices[row.id];
                    const holder = slot?.holderId ? state.officials[slot.holderId] : null;
                    return (
                      <PersonCard
                        key={row.id}
                        layout="row"
                        compact
                        tone={holder ? 'paper' : 'muted'}
                        portraitSrc={getOfficialDossierPortrait(holder ?? { officeId: row.id, officeLabel: row.label })}
                        portraitAlt={holder ? holder.name : row.label}
                        portraitMuted={!holder}
                        name={holder ? (
                          <PersonNameLink state={state} name={holder.name} preferredId={holder.id} kind="official" inspectors={inspectors} />
                        ) : (
                          <span className="text-[var(--color-cinnabar)]">空缺</span>
                        )}
                        role={row.label}
                        meta={holder
                          ? `${FACTION_META[holder.faction].name} · ${holder.age}岁`
                          : `已缺 ${slot?.vacantSeasons ?? 0} 季`}
                        actions={(
                          <button
                            type="button"
                            onClick={() => onInspectOffice(row.id)}
                            className={`btn-base btn-sm ${holder ? 'btn-secondary' : 'btn-accent'}`}
                          >
                            任免 / 卷宗
                          </button>
                        )}
                      />
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[rgba(31,28,24,0.1)]">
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
            </HallSection>
          </div>

          {/* 右栏：功能区（边疆出征部署） + 展示区（在途战事） */}
          <div className="lg:col-span-6 space-y-5">
            {selectedZone && (
              <HallSection
                zone="action"
                title={selectedZone.name}
                subtitle={`${state.frontiers[selectedZone.factionId].name} · ${selectedZone.tierLabel} · ${selectedZone.locationNote}`}
                right={
                  <span className="text-xs font-mono tabular-nums text-[var(--color-ink-soft)]">
                    预计战期 {selectedZone.minSeasons}–{selectedZone.maxSeasons} 季
                  </span>
                }
              >
                <WarExpeditionPanel
                  state={state}
                  zone={selectedZone}
                  inspectors={inspectors}
                  onOpenWarCouncil={onOpenWarCouncil}
                  showGreatWallEngineering
                  onOrderGreatWallSegment={onOrderGreatWallSegment}
                />
              </HallSection>
            )}

            {/* 在途战报已并入上方「三面板」，不再重复陈列 */}
          </div>
        </div>

      </div>
      </section>
    </div>
  );
};
