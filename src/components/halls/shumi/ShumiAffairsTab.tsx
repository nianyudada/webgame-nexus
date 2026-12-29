import React, { useState } from 'react';
import { AlertTriangle, Shield, UserRound } from 'lucide-react';
import { FACTION_META, getQualitativeArmyMorale, getQualitativeLoyalty, getQualitativeStat, getShortFortificationLabel } from '../../../core/data/staticData';
import { GUARD_INITIAL_TROOPS, guardMoraleLabel } from '../../../core/engine/imperialGuardSystem';
import { barrackMoodLabel } from '../../../core/engine/barrackMood';
import { getRebellionHotspot, getRebellionTier, hasPendingRebellionCrisis, REBELLION_TIER_LABEL } from '../../../core/engine/rebellionResponse';
import { ECONOMY_SCALE, formatSilver } from '../../../core/engine/economyScale';
import { localGrainBurden } from '../../../core/engine/supplyTransfer';
import { tuntianDeployVetoAssessment } from '../../../core/engine/powerSystem';
import { displayMeritTier } from '../../../core/engine/meritRanking';
import { getCandidatePinLabel, meritTierPinLabel } from '../../../core/engine/officialOrigin';
import { turnActionUsed } from '../../../core/engine/turnScope';
import { supervisorProfile } from '../../../core/engine/supervisorEffect';
import { ArchiveInspectors } from '../../../core/engine/personArchiveRef';
import { wukejuTeachingRequired, hasCompletedWukejuTeaching, wukejuTeacherName, isWukejuDue } from '../../../core/engine/wukejuSystem';
import { WukejuActionId, getOfficeMeta } from '../../../core/engine/simulation';
import { MapJumpFocus } from '../../StrategicMap';
import { PersonNameLink } from '../../PersonNameLink';
import { PersonCard } from '../../PersonCard';
import { getDaizhiPortrait, getUnassignedPortrait } from '../../../core/data/portraits';
import { HallSection, MetricCard } from '../../HallSection';
import { DaoId, GameState } from '../../../core/types/game';
import { WUYING_DAIZHI_TITLE, DAIZHI_CAP, DAIZHI_WAIT_SEASONS, daizhiList, daizhiVacantOffices, isDemotedDaizhi } from '../../../core/engine/daizhiSystem';

interface ShumiAffairsTabProps {
  state: GameState;
  hidden?: boolean;
  inspectors: ArchiveInspectors;
  onRecruit?: (daoId: DaoId, source: 'stream' | 'cross_stream' | 'civilian', count?: number) => void;
  onDrillGuard: () => void;
  onTransferGuard: (toGuard: boolean) => void;
  onRequestTuntianDeploy: (fromDaoId: DaoId, toDaoId: DaoId, troops: number, seasons: number) => void;
  onDispatchReinforcement?: (siegeId: string, fromDaoId: DaoId) => void;
  onOpenRebellionCrisis?: () => void;
  onGoHall?: (hall: 'zichen' | 'xuanzheng') => void;
  /** 纯 UI：只读速览表「于舆图查看」唤起全局舆图并定位到该道 */
  onOpenMap?: (focus?: MapJumpFocus) => void;
  /** 武科举操作：武恩科、武科待诏教习与散馆 */
  onWukeAction?: (action: WukejuActionId, officialId?: string) => void;
  /** 武英院待制：指定待制与空缺起补 */
  onAppointDaizhi?: (officialId: string, officeId: string) => void;
}

export const ShumiAffairsTab: React.FC<ShumiAffairsTabProps> = ({
  state,
  hidden = false,
  inspectors,
  onRecruit,
  onDrillGuard,
  onTransferGuard,
  onRequestTuntianDeploy,
  onDispatchReinforcement,
  onOpenRebellionCrisis,
  onGoHall,
  onOpenMap,
  onWukeAction,
  onAppointDaizhi,
}) => {
  const [selectedDaizhiOffice, setSelectedDaizhiOffice] = useState<Record<string, string>>({});
  const [recruitDaoKey, setRecruitDaoKey] = useState<string>('');
  const [recruitSource, setRecruitSource] = useState<'stream' | 'cross_stream' | 'civilian'>('stream');
  const [recruitCount, setRecruitCount] = useState(3000);
  const [reliefSiegeId, setReliefSiegeId] = useState<string>('');
  const [reliefFromKey, setReliefFromKey] = useState<string>('');
  const [deployFromKey, setDeployFromKey] = useState<string>('');
  const [deployToKey, setDeployToKey] = useState<string>('');
  const [deployTroopsInput, setDeployTroopsInput] = useState(4000);
  const [deploySeasonsInput, setDeploySeasonsInput] = useState(4);

  const guardTroops = state.imperialGuard?.troops ?? GUARD_INITIAL_TROOPS;
  const guardMorale = state.imperialGuard?.morale ?? 74;

  // 三军战功候补滚动功绩榜——只列在册未授实职者，档位按当前候补动态重排
  const meritCandidates = (state.talentPool ?? []).filter(
    (t) => t.source === '三军战功' && !t.clerkTrack && state.officials[t.id]?.status === 'reserve'
  ).map((t) => ({
    id: t.id,
    name: t.name,
    military: state.officials[t.id]?.military ?? 50,
    meritScore: t.meritScore,
    meritTier: t.meritTier ?? state.officials[t.id]?.meritTier,
  }));
  // 入池固化档位优先，旧档按滚动榜派生
  const meritRanked = displayMeritTier(meritCandidates);
  // 武英院候补名录——荫补武备候补（散馆后）+ 武英院吏员候补 + 荫叙武轨散馆者（不入功绩档位榜）
  // 武备兜底已纳入教习，待诏散馆前归入下方「武英院待诏名录」，不在此列。
  const wuyingReserves = (state.talentPool ?? []).filter(
    (t) => state.officials[t.id]?.status === 'reserve'
      && !t.inWukeWaiting
      && (t.militaryReserve === true
        || (t.source === '吏员迁转' && t.clerkTrack === '武')
        || (t.source === '恩荫子弟' && t.inWukeWaiting === false && state.officials[t.id]?.yinTrack === '武'))
  ).map((t) => ({
    id: t.id,
    name: t.name,
    kind: (t.source === '吏员迁转' && t.clerkTrack === '武') ? '武英院吏员候补'
      : (t.source === '恩荫子弟' && !t.militaryReserve) ? '荫叙武轨散馆候补' : '荫补武备候补',
  }));

  // 武英院待诏名录：武科二三甲与荫叙武轨（恩荫/难荫）教习散馆中；一甲与散馆者已在候选池、不在此列
  const wukejuWaiters = (state.talentPool ?? []).filter(
    (t) => (t.source === '武科举人' || (t.source === '恩荫子弟' && t.inWukeWaiting))
      && t.inWukeWaiting && state.officials[t.id]?.wukeWaiting
  ).map((t) => {
    const off = state.officials[t.id];
    const isYin = t.source === '恩荫子弟';
    return {
      id: t.id, name: t.name, faction: t.faction,
      tier: isYin ? ('三甲' as const) : (t.wukeTier ?? off?.wukeTier),
      taught: off?.wukeTeachCount ?? 0,
      need: isYin ? 2 : wukejuTeachingRequired(off?.wukeTier),
      done: isYin ? ((off?.wukeTeachCount ?? 0) >= 2) : (off ? hasCompletedWukejuTeaching(off) : false),
    };
  });
  // 武科散馆候缺（含武一甲候选待缺）——武科举人中已散馆、尚未授实职者，与待诏名录互斥
  const wukeSanguan = (state.talentPool ?? []).filter(
    (t) => t.source === '武科举人' && !t.inWukeWaiting && state.officials[t.id]?.status === 'reserve'
  ).map((t) => ({
    id: t.id,
    name: t.name,
    tier: t.wukeTier ?? state.officials[t.id]?.wukeTier,
  }));
  const wukejuTeacher = wukejuTeacherName(state);
  const wukejuDue = isWukejuDue(state);

  const rebellionTier = getRebellionTier(state);
  const rebellionSpot = getRebellionHotspot(state);
  const rebellionPending = hasPendingRebellionCrisis(state);

  const tuntianSources = Object.values(state.daos).filter((d) => d.armyType === '镇军');
  const tuntianTargets = Object.values(state.daos).filter((d) => d.isFrontier);
  const deployFrom = tuntianSources.find((d) => d.id === deployFromKey) ?? tuntianSources[0];
  const deployTo = tuntianTargets.find((d) => d.id === deployToKey) ?? tuntianTargets[0];
  const deployTroops = Math.max(0, Math.round((Number(deployTroopsInput) || 0) / 100) * 100);
  const deployRemaining = deployFrom ? Math.max(0, deployFrom.troops - deployTroops) : 0;
  const deployVeto = deployFrom ? tuntianDeployVetoAssessment(state, deployFrom, deployRemaining) : undefined;
  const deployLocked = deployFrom && deployTo
    ? (state.tuntianDeployVetoLockedKeys ?? []).includes(`${state.turn}:${deployFrom.id}:${deployTo.id}`)
    : false;
  const deployHighRisk = deployVeto?.reasons.some((r) => r.includes('兵事') || r.includes('守备不足')) ?? false;

  const archiveYears = (state.annualArchive ?? []).map((r) => r.year).sort((a, b) => b - a);
  const latestWarYear = archiveYears[0];
  const liveWarLedger = (state.campaigns ?? []).flatMap((cmp) =>
    (cmp.logs ?? []).map((line) => ({
      season: `${cmp.zoneName}·第${cmp.elapsedSeasons}/${cmp.totalSeasons}季`,
      summary: line,
    })),
  ).slice(-14).reverse();
  const warLedger: { season: string; summary: string }[] = liveWarLedger.length > 0
    ? liveWarLedger
    : latestWarYear !== undefined
      ? ((state.annualArchive ?? []).find((r) => r.year === latestWarYear)?.events ?? [])
          .filter((e) => e.category === '军务')
          .slice(-14)
          .reverse()
          .map((e) => ({ season: e.season, summary: e.summary }))
      : [];
  const ledgerIsLive = liveWarLedger.length > 0;

  const dugongId = state.centralOffices.jianjun_dugong?.holderId;
  const dugong = dugongId ? state.officials[dugongId] : null;
  const supProfile = supervisorProfile(state);
  const sieges = state.sieges ?? [];
  const chosenSiege = sieges.find((s) => s.id === reliefSiegeId) ?? sieges[0];
  const allDaos = Object.values(state.daos);
  const selectedRecruitDao = allDaos.find((d) => d.id === recruitDaoKey) ?? allDaos[0];
  const recruitCap = selectedRecruitDao?.armyType === '边军' ? 60000 : selectedRecruitDao?.armyType === '禁军' ? 50000 : 40000;
  const recruitSlot = selectedRecruitDao ? Math.max(0, recruitCap - selectedRecruitDao.troops) : 0;
  const recruitSourceValid = recruitSource === 'civilian' ? true : selectedRecruitDao?.armyType === '镇军';
  const recruitUsed = turnActionUsed(state, 'recruit', selectedRecruitDao?.id ?? '');

  /** 速览表官职只给姓名与定性档，不暴露内部槽位；点姓名仍进卷宗。 */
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

  return (
    <div className={hidden ? 'hidden' : 'space-y-5'}>
      {/* 只读：七道兵备速览表（置于军务页上方；原三功能不动） */}
      <HallSection
        zone="display"
        title="七道兵备速览"
        subtitle="只读总览各道兵额、城防、士气、屯田与粮储；点姓名阅卷宗，点道名于全局舆图查看"
        right={<span className="text-xs text-[var(--color-ink-muted)]">共 {allDaos.length} 道</span>}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs border-collapse">
            <thead>
              <tr className="text-[11px] text-[var(--color-ink-muted)] border-b border-[rgba(31,28,24,0.16)]">
                <th className="text-left py-1.5 pr-3 font-normal">道 / 兵类</th>
                <th className="text-left py-1.5 pr-3 font-normal">在籍 / 城防</th>
                <th className="text-left py-1.5 pr-3 font-normal">士气 / 屯田</th>
                <th className="text-left py-1.5 pr-3 font-normal">粮储 / 季担</th>
                <th className="text-left py-1.5 pr-3 font-normal">民政 / 军政</th>
                <th className="text-left py-1.5 pr-3 font-normal">经略 / 转运 / 监察</th>
                <th className="text-left py-1.5 font-normal">舆图</th>
              </tr>
            </thead>
            <tbody>
              {allDaos.map((d) => (
                <tr key={d.id} className="border-b border-[rgba(31,28,24,0.08)] last:border-b-0">
                  <td className="py-2 pr-3">
                    <button
                      type="button"
                      onClick={() => openDaoOnMap(d.id)}
                      className="font-serif font-semibold text-[var(--color-ink)] hover:text-[var(--color-cinnabar)]"
                    >
                      {d.name}
                    </button>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">{d.armyType}</div>
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-[var(--color-ink-soft)]">
                    {d.troops.toLocaleString()} 人 / 城防 {getShortFortificationLabel(d.fortification)}
                  </td>
                  <td className="py-2 pr-3 text-[var(--color-ink-soft)]">
                    {getQualitativeArmyMorale(d.armyMorale)} / {(d.tuntianRatio ?? 0) > 0 ? `屯田 ${Math.round((d.tuntianRatio ?? 0) * 100)}%` : '无屯田'}
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-[var(--color-ink-soft)]">
                    {d.grainStock.toLocaleString()} 石 / {localGrainBurden(d).toLocaleString()} 石
                  </td>
                  <td className="py-2 pr-3 text-[var(--color-ink-soft)]">
                    民：{officeHolderLink(d.civilOfficeId)} · 军：{officeHolderLink(d.militaryOfficeId)}
                  </td>
                  <td className="py-2 pr-3 text-[var(--color-ink-soft)]">
                    经略：{d.expeditionOfficeId ? officeHolderLink(d.expeditionOfficeId) : '—'} · 转运：{d.transportOfficeId ? officeHolderLink(d.transportOfficeId) : '—'}
                    <div>监察：{d.censorOfficeId ? officeHolderLink(d.censorOfficeId) : '—'}</div>
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => openDaoOnMap(d.id)}
                      className="text-[var(--color-cinnabar)] hover:underline"
                    >
                      于舆图查看 ›
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HallSection>

      {/* 一、急报区：边城被围（条件置顶） */}
      {sieges.length > 0 && chosenSiege && (
        <HallSection
          zone="alert"
          title="边城被围 · 逐季守御"
          subtitle="异族筑垒久攻，非一季可下；可主动调拨镇军赴援或于围城急折裁决"
          right={<span className="text-xs font-mono tabular-nums text-[var(--color-cinnabar)]">受围 {sieges.length} 城</span>}
        >
          <div className="space-y-4">
            <div className="space-y-2">
              {sieges.map((sg) => {
                const aid = (sg.reinforcements ?? []).reduce((s, r) => s + r.troops, 0);
                const tierText = sg.progressScore >= 80 ? '垂危' : sg.progressScore >= 60 ? '危急' : sg.progressScore >= 30 ? '胶着' : '相持';
                const tierColor = sg.progressScore >= 60 ? 'text-[var(--color-cinnabar)] font-semibold' : 'text-[var(--color-ink)]';
                return (
                  <div key={sg.id} className="border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper)] p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-serif font-bold text-[var(--color-ink)]">
                        {sg.prefName}
                        <span className={`ml-2 text-xs font-sans ${tierColor}`}>[{tierText}]</span>
                        <span className="ml-2 text-[11px] font-mono tabular-nums font-normal text-[var(--color-ink-muted)]">被围 {sg.elapsedSeasons} 季</span>
                      </div>
                      <div className="text-xs text-[var(--color-ink-soft)] mt-0.5">
                        {sg.lastTier === '猛攻' ? '敌连日猛攻，城垣多处崩坏' : sg.lastTier === '挫退' ? '守军出击挫敌前锋，围势稍松' : '双方相持，攻守未分'}
                        {aid > 0 ? ` · 已赴援 ${aid.toLocaleString()} 人` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReliefSiegeId(sg.id)}
                      className={`btn-base btn-sm ${chosenSiege.id === sg.id ? 'btn-accent' : 'btn-secondary'}`}
                    >
                      择此驰援
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-[rgba(31,28,24,0.1)] pt-3">
              <p className="text-xs text-[var(--color-ink-soft)] mb-2">
                主动调拨 · 择镇军道赴援 <span className="text-[var(--color-ink-muted)]">（受围：{state.prefectures[chosenSiege.prefId]?.name ?? chosenSiege.prefName}）</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={reliefFromKey}
                  onChange={(e) => setReliefFromKey(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
                >
                  <option value="">— 择兵源镇军道 —</option>
                  {tuntianSources.filter((d) => d.id !== chosenSiege.daoId && d.troops >= 15000).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}（可调约 {Math.round(d.troops * 0.15 / 100) * 100}）</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!reliefFromKey || !onDispatchReinforcement || !tuntianSources.some((d) => d.id === reliefFromKey && d.id !== chosenSiege.daoId && d.troops >= 15000)}
                  onClick={() => { if (reliefFromKey && onDispatchReinforcement) onDispatchReinforcement(chosenSiege.id, reliefFromKey as DaoId); }}
                  className="btn-base btn-primary btn-sm"
                >
                  下旨赴援
                </button>
              </div>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-2 leading-relaxed">
                调出道守备转薄，敌或乘虚他图（声东击西）；解围后援兵归本道，城破则随守军散佚。亦可在围城急折中就近裁决。
              </p>
            </div>
          </div>
        </HallSection>
      )}

      {/* 二、指标区：禁军、民情与监军态势 */}
      <HallSection
        zone="metrics"
        title="禁军、民情与监军态势"
        subtitle="殿前司亲军规模、地方民情预警与内廷监军差遣总览"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <MetricCard
            label={<><Shield className="w-3.5 h-3.5" />殿前司直属禁军</>}
            value={`${guardTroops.toLocaleString()} 人`}
            meta={`军心 ${guardMoraleLabel(guardMorale)} · 营伍 ${barrackMoodLabel(state.imperialGuard?.barrackMood)}`}
            note="皇帝亲军，国库支给，出征不受枢密封驳。"
          />
          <MetricCard
            label={<><AlertTriangle className="w-3.5 h-3.5 text-[var(--color-ochre)]" />民情戡抚态势</>}
            mono={false}
            value={`民情 · ${REBELLION_TIER_LABEL[rebellionTier]}`}
            valueClassName={rebellionTier === 'calm' ? 'text-[var(--color-jade)]' : 'text-[var(--color-cinnabar)]'}
            meta={`风闻：${rebellionSpot.countyName ? `${rebellionSpot.daoName}${rebellionSpot.countyName}` : rebellionSpot.daoName}`}
            note={rebellionPending ? '戡抚急折已在待批奏章中。' : rebellionTier === 'calm' ? '境内尚安，无需戡抚。' : '达骚动以上，可下旨枢密院议戡抚。'}
          />
          <MetricCard
            label="监军督公 · 内廷差遣"
            mono={false}
            value={
              dugong && dugong.status === 'active'
                ? <><PersonNameLink state={state} name={dugong.name} preferredId={dugong.id} kind="official" inspectors={inspectors} />·{FACTION_META[dugong.faction].name}</>
                : '空缺'
            }
            meta="内廷职务 · 外朝不预除授"
            note={supProfile.intelNote}
            footer={
              onGoHall ? (
                <button
                  type="button"
                  onClick={() => onGoHall('zichen')}
                  className="btn-base btn-secondary btn-sm"
                >
                  赴紫宸殿任免内廷宦官 ›
                </button>
              ) : undefined
            }
          />
        </div>
      </HallSection>

      {/* 三、功能区：禁军调度与民情戡抚 */}
      <HallSection
        zone="action"
        title="禁军调度与民情戡抚"
        subtitle="校阅操练亲军、京畿互调兵额及下旨枢密院戡抚地方啸聚"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="action-card space-y-3">
            <div>
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">殿前司 · 禁军校阅与调拨</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                出征时在作战页选殿前司禁军即由都指挥使统率出征；此处可校阅提振军心，或与京畿互调兵额。
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onDrillGuard} className="btn-base btn-accent btn-sm">
                校阅禁军（精1·银{formatSilver(3000 * ECONOMY_SCALE)}）
              </button>
              <button type="button" onClick={() => onTransferGuard(true)} className="btn-base btn-secondary btn-sm">
                京畿拨兵入禁军（2,000人）
              </button>
              <button type="button" onClick={() => onTransferGuard(false)} className="btn-base btn-secondary btn-sm">
                禁军归建京畿（2,000人）
              </button>
            </div>
          </div>

          <div className="action-card space-y-3">
            <div>
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">民情戡抚 · 地方啸聚</div>
              <p className="text-xs text-[var(--color-ink-soft)] mt-1 leading-relaxed">
                民情达骚动以上，枢密院可奉旨议戡抚：赈抚、调禁军、调本道镇军或按甲侦伺。禁军出京虽胜算较高，京畿守备必暂虚。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenRebellionCrisis}
                disabled={rebellionTier === 'calm' || rebellionPending || !onOpenRebellionCrisis}
                className="btn-base btn-accent btn-sm"
              >
                下旨枢密院议戡抚
              </button>
              {rebellionPending && <span className="text-xs text-[var(--color-ochre)]">戡抚急折已在待批奏章中</span>}
              {rebellionTier === 'calm' && <span className="text-xs text-[var(--color-ink-muted)]">境内尚安，无需戡抚</span>}
            </div>
          </div>
        </div>
      </HallSection>

      {/* 四、功能区：募兵补伍与镇军移屯 */}
      <HallSection
        zone="action"
        title="募兵补伍与镇军移屯实边"
        subtitle="各道补伍扩军及抽调内地镇军赴边道屯田充仓"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 募兵 */}
          <div className="action-card space-y-3">
            <div>
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">募兵 · 补伍实边</div>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 leading-relaxed">
                每季一道一募。镇军可募流民（约24两/人）或跨道流民；边军、禁军只募良民（约40两/人）。新兵初年战力折减，约四季方成劲旅。
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="block">
                <span className="text-[var(--color-ink-muted)] block mb-1">募入之道</span>
                <select
                  value={selectedRecruitDao?.id ?? ''}
                  onChange={(e) => setRecruitDaoKey(e.target.value)}
                  className="w-full bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] px-2 py-1.5"
                >
                  {allDaos.map((d) => {
                    const dCap = d.armyType === '边军' ? 60000 : d.armyType === '禁军' ? 50000 : 40000;
                    return <option key={d.id} value={d.id}>{d.name}（{d.armyType} · 缺 {Math.max(0, dCap - d.troops)}）</option>;
                  })}
                </select>
              </label>
              <label className="block">
                <span className="text-[var(--color-ink-muted)] block mb-1">来源</span>
                <select
                  value={recruitSource}
                  onChange={(e) => setRecruitSource(e.target.value as typeof recruitSource)}
                  className="w-full bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] px-2 py-1.5"
                >
                  <option value="stream">本道流民（仅镇军）</option>
                  <option value="cross_stream">跨道流民（仅镇军 · 加脚价）</option>
                  <option value="civilian">本道良民（各兵种可）</option>
                </select>
              </label>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                <span className="text-[var(--color-ink-muted)]">募额</span>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={recruitCount}
                  onChange={(e) => setRecruitCount(Number(e.target.value) || 0)}
                  className="w-28 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] px-2 py-1 font-mono tabular-nums"
                />
                <span className="text-[11px] text-[var(--color-ink-muted)] font-mono tabular-nums">兵额缺口 {recruitSlot}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={!onRecruit || !selectedRecruitDao || !recruitSourceValid || recruitSlot <= 0 || recruitUsed || recruitCount <= 0}
              onClick={() => selectedRecruitDao && onRecruit?.(selectedRecruitDao.id, recruitSource, recruitCount)}
              title={!recruitSourceValid ? '流民只能编入镇军' : recruitUsed ? '本道本季已募兵' : undefined}
              className="btn-base btn-primary btn-md w-full"
            >
              {recruitUsed ? `${selectedRecruitDao?.name ?? ''}本季已募兵` : `下旨募兵 · ${selectedRecruitDao?.name ?? ''}`}
            </button>
          </div>

          {/* 镇军移屯实边 */}
          <div className="action-card space-y-3">
            <div>
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">镇军移屯 · 实边奏请</div>
              <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 leading-relaxed">
                抽调内地镇军赴边道屯田充仓，兵源、边道由陛下亲择，枢密院核议可否上奏。
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="block">
                <span className="text-[var(--color-ink-muted)] block mb-1">兵源镇军道</span>
                <select
                  value={deployFrom?.id ?? ''}
                  onChange={(e) => setDeployFromKey(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
                >
                  {tuntianSources.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}（在籍 {d.troops.toLocaleString()} 人）
                      {state.campaigns.some((c) => c.daoId === d.id) ? ' · 正在兵事' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[var(--color-ink-muted)] block mb-1">受屯边道</span>
                <select
                  value={deployTo?.id ?? ''}
                  onChange={(e) => setDeployToKey(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)]"
                >
                  {tuntianTargets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}（仓 {d.grainStock.toLocaleString()} 石 · 季担约 {localGrainBurden(d).toLocaleString()} 石）
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[var(--color-ink-muted)] block mb-1">抽调兵力（留六千）</span>
                <input
                  type="number"
                  min={100}
                  step={100}
                  max={Math.max(100, (deployFrom?.troops ?? 6000) - 6000)}
                  value={deployTroopsInput}
                  onChange={(e) => setDeployTroopsInput(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] font-mono tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[var(--color-ink-muted)] block mb-1">屯田季数（1–8季）</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  step={1}
                  value={deploySeasonsInput}
                  onChange={(e) => setDeploySeasonsInput(Math.min(8, Math.max(1, Number(e.target.value) || 4)))}
                  className="w-full px-2 py-1.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] font-mono tabular-nums"
                />
              </label>
            </div>
            <p className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
              {deployFrom && deployTo
                ? `拟自${deployFrom.name}抽调 ${deployTroops.toLocaleString()} 人赴${deployTo.name}屯田，${deploySeasonsInput}季后归还；留守约 ${deployRemaining.toLocaleString()} 人。`
                : '尚无可用镇军道或边境道。'}
              {deployHighRisk && (
                <span className="block text-[var(--color-cinnabar)] mt-1">
                  枢密院多半持重：{deployVeto?.reasons.filter((r) => r.includes('兵事') || r.includes('守备不足')).join('、')}。
                </span>
              )}
              {deployLocked && (
                <span className="block text-[var(--color-cinnabar)] mt-1">此兵源与边道组合本季已被封驳，须改择或待来季。</span>
              )}
            </p>
            <button
              type="button"
              disabled={!deployFrom || !deployTo || deployTroops <= 0 || deployTroops > (deployFrom?.troops ?? 0) - 6000 || deployLocked}
              onClick={() => deployFrom && deployTo && onRequestTuntianDeploy(deployFrom.id, deployTo.id, deployTroops, deploySeasonsInput)}
              className="btn-base btn-primary btn-md w-full"
            >
              奏请移屯实边（枢密院核议）
            </button>
          </div>
        </div>
      </HallSection>

      {/* 五、展示区：三军军需核销 */}
      <HallSection
        zone="display"
        title="三军军需 · 兵籍与粮饷核销"
        subtitle="兵部核兵籍、司农寺拨工款，枢密院只核军需大数，不预钱粮出纳"
        right={<span className="text-xs font-mono tabular-nums text-[var(--color-ink-soft)]">殿前司禁军 {guardTroops.toLocaleString()} 人</span>}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.values(state.daos).map((d) => {
            const share = d.isFrontier ? '朝廷与本道分携' : d.armyType === '禁军' ? '国库支给' : '以本道供给为主';
            const tuntianRatio = d.tuntianRatio ?? 0;
            const tuntian = tuntianRatio > 0 ? `屯田 ${Math.round(tuntianRatio * 100)}%` : '无屯田';
            const deployments = state.tuntianDeployments ?? [];
            const sent = deployments.filter((x) => x.fromDaoId === d.id);
            const received = deployments.filter((x) => x.toDaoId === d.id);
            const sentTroops = sent.reduce((s, x) => s + x.troops, 0);
            const recvGrain = received.reduce((s, x) => s + x.grainPerSeason, 0);
            const remainTurns = (x: (typeof deployments)[number]) => Math.max(0, x.endTurn - state.turn);
            return (
              <div key={d.id} className="bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] p-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="font-serif font-bold text-[var(--color-ink)]">{d.name}</span>
                  <span className="text-[11px] font-medium text-[var(--color-cinnabar)]">{d.armyType}</span>
                </div>
                <div className="text-[var(--color-ink-soft)] mt-1 font-mono tabular-nums">
                  在籍 {d.troops.toLocaleString()} 人 · 士气 {getQualitativeArmyMorale(d.armyMorale)} · {tuntian}
                </div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">军饷：{share}</div>
                {sentTroops > 0 && (
                  <div className="mt-1 text-[11px] text-[var(--color-cinnabar)]">
                    移屯外戍 {sentTroops.toLocaleString()} 人（{sent.map((x) => `${state.daos[x.toDaoId]?.name ?? '该道'}·余${remainTurns(x)}季`).join('、')}），不预本道战事
                  </div>
                )}
                {recvGrain > 0 && (
                  <div className="mt-1 text-[11px] text-[var(--color-ink-soft)]">
                    受屯田兵岁入 · 每季净增粮约 {recvGrain.toLocaleString()} 石（{received.map((x) => `${state.daos[x.fromDaoId]?.name ?? '该道'}·余${remainTurns(x)}季`).join('、')}）
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </HallSection>

      {/* 六、展示区：军务台账 */}
      <HallSection
        zone="display"
        title="军务台账 · 枢府录案"
        subtitle="在征战事读逐季战报（即时回查），无战事时回查岁末归档，与大朝会奏报同源"
        right={
          <span className="text-xs text-[var(--color-ink-soft)]">
            {ledgerIsLive ? `在征战事 · 最近 ${warLedger.length} 条` : latestWarYear !== undefined ? `${latestWarYear} 年归档 · 最近 ${warLedger.length} 条` : '尚无军务记录'}
          </span>
        }
      >
        {warLedger.length === 0 ? (
          <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
            诸路无大战事。一旦诏开征讨，每季战报即时登账；岁末另与大朝会同源归档。
          </p>
        ) : (
          <div className="divide-y divide-[rgba(31,28,24,0.08)] max-h-56 overflow-y-auto pr-1">
            {warLedger.map((e, i) => (
              <div key={i} className="flex gap-2.5 text-xs py-2">
                <span className="text-[var(--color-ink-muted)] font-mono tabular-nums shrink-0">{e.season}</span>
                <span className="text-[var(--color-ink-soft)] leading-relaxed">{e.summary}</span>
              </div>
            ))}
          </div>
        )}
      </HallSection>

      {/* 七、展示区：武英院官员名录 · 在册武职候补（战功榜 + 荫补武备 + 武英院吏员 + 武科散馆候缺） */}
      <HallSection
        zone="display"
        title="武英院官员名录 · 在册武职候补"
        subtitle="未授实官的武职候补总名册；武科待诏散馆后入此，姓名可点开卷宗。三军战功者入录定档、此后不改；荫补武备、吏员与武科散馆候补不列功绩档"
        right={<span className="text-xs text-[var(--color-ink-soft)]">在册 {meritRanked.length + wuyingReserves.length + wukeSanguan.length} 人</span>}
      >
        {meritRanked.length === 0 && wuyingReserves.length === 0 && wukeSanguan.length === 0 ? (
          <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
            目前无在册武职候补。边镇士卒积有战功、武科放榜散馆、或恩荫武备、吏员迁转习武者，将列入此册。
          </p>
        ) : (
          <div className="max-h-48 overflow-y-auto pr-1 space-y-2">
            {meritRanked.length > 0 && (
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">积功候补（三军战功）</div>
                <div className="divide-y divide-[rgba(31,28,24,0.08)]">
                  {meritRanked.map((m) => (
                    <PersonCard
                      key={m.id}
                      layout="row"
                      compact
                      tone="paper"
                      portraitSrc={getUnassignedPortrait(state.officials[m.id], 'shumishi', '武英院')}
                      portraitAlt={m.name}
                      name={<PersonNameLink state={state} name={m.name} preferredId={m.id} kind="official" inspectors={inspectors} />}
                      role="候补武官"
                      status={<span className="font-medium text-[var(--color-cinnabar)]">{m.tier}</span>}
                      meta={meritTierPinLabel(m.tier)}
                    />
                  ))}
                </div>
              </div>
            )}
            {wuyingReserves.length > 0 && (
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">荫补武备与武英院吏员候补</div>
                <div className="divide-y divide-[rgba(31,28,24,0.08)]">
                  {wuyingReserves.map((w) => (
                    <PersonCard
                      key={w.id}
                      layout="row"
                      compact
                      tone="paper"
                      portraitSrc={getUnassignedPortrait(state.officials[w.id], 'shumishi', '武英院')}
                      portraitAlt={w.name}
                      name={<PersonNameLink state={state} name={w.name} preferredId={w.id} kind="official" inspectors={inspectors} />}
                      role={w.kind}
                      meta={state.officials[w.id] ? getCandidatePinLabel(state.officials[w.id], state) : undefined}
                    />
                  ))}
                </div>
              </div>
            )}
            {wukeSanguan.length > 0 && (
              <div>
                <div className="text-[11px] text-[var(--color-ink-muted)] mb-1">武科散馆候缺（翊威郎·承节郎）</div>
                <div className="divide-y divide-[rgba(31,28,24,0.08)]">
                  {wukeSanguan.map((w) => (
                    <PersonCard
                      key={w.id}
                      layout="row"
                      compact
                      tone="paper"
                      portraitSrc={getUnassignedPortrait(state.officials[w.id], 'shumishi', '武英院')}
                      portraitAlt={w.name}
                      name={<PersonNameLink state={state} name={w.name} preferredId={w.id} kind="official" inspectors={inspectors} />}
                      role="武科散馆候缺"
                      status={<span className="font-medium text-[var(--color-cinnabar)]">武科{w.tier ?? '三甲'}</span>}
                      meta={state.officials[w.id] ? getCandidatePinLabel(state.officials[w.id], state) : undefined}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </HallSection>

      {/* ===== 武英院待制（武）：无过腾阙与贬后降品，各录上限 5 ===== */}
      {(() => {
        const militaryDaizhi = daizhiList(state, 'military');
        return (
          <HallSection
            zone="action"
            title="武英院待制"
            icon={<UserRound className="w-4 h-4 text-[var(--color-cinnabar)]" />}
            subtitle={`原任武职的无过腾阙者，或考课下下/议罪贬官而无合例下位阙者，降一等入「${WUYING_DAIZHI_TITLE}」候缺，不占实职。无过腾阙者遇同级阙优先起补，贬后降品者次之；品级随原任官（贬后者按降后品），俸禄按品级五成。`}
            right={
              <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                在录 {militaryDaizhi.length} / {DAIZHI_CAP} 人 · 候缺满 {DAIZHI_WAIT_SEASONS} 季改授
              </span>
            }
          >
            {militaryDaizhi.length === 0 ? (
              <div className="text-xs text-[var(--color-ink-muted)] border border-dashed border-[rgba(31,28,24,0.18)] p-6 text-center">
                院中暂无待制。原任武职无过腾阙、或贬官而无合例下位阙时，依制入录。
              </div>
            ) : (
              <div className="space-y-3">
                {militaryDaizhi.map((off) => {
                  const vacancies = daizhiVacantOffices(state, off);
                  const chosen = selectedDaizhiOffice[off.id] ?? vacancies.find((v) => v.sameTier)?.officeId ?? vacancies[0]?.officeId ?? '';
                  const waited = state.turn - (off.displacedTurn ?? state.turn);
                  const formerLabel = off.displacedFromOfficeId ? getOfficeMeta(off.displacedFromOfficeId, state).label : '—';
                  const demoted = isDemotedDaizhi(off);
                  return (
                    <PersonCard
                      key={off.id}
                      layout="row"
                      tone="paper"
                      portraitSrc={getDaizhiPortrait(off.displacedFromOfficeId, formerLabel)}
                      portraitAlt={off.name}
                      name={
                        <PersonNameLink state={state} name={off.name} preferredId={off.id} kind="official" inspectors={inspectors} showArchiveIcon />
                      }
                      role={<span className="text-[var(--color-cinnabar)]">{WUYING_DAIZHI_TITLE}{demoted ? '（贬后）' : ''}</span>}
                      status={
                        <span className={waited >= DAIZHI_WAIT_SEASONS - 2 ? 'text-[var(--color-cinnabar)] font-medium' : 'text-[var(--color-ink-muted)]'}>
                          候缺 {waited} 季{waited >= DAIZHI_WAIT_SEASONS - 2 ? ' · 将满改授之期' : ''}
                        </span>
                      }
                      meta={`${FACTION_META[off.faction]?.name ?? '该派'} · ${demoted ? '贬自' : '原任'} ${formerLabel} · ${getCandidatePinLabel(off, state)} · 第${off.displacedTurn}季入录`}
                      details={`治才 ${getQualitativeStat(off.admin, off.intelLevel)} · 武略 ${getQualitativeStat(off.military, off.intelLevel)} · 声望 ${getQualitativeStat(off.prestige, off.intelLevel)} · 忠诚 ${getQualitativeLoyalty(off.loyalty, off.intelLevel)}`}
                      actionsClassName="sm:max-w-[380px]"
                      actions={
                        <>
                          <select
                            value={chosen}
                            onChange={(e) => setSelectedDaizhiOffice((prev) => ({ ...prev, [off.id]: e.target.value }))}
                            className="text-xs bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.2)] px-2.5 py-1.5 max-w-[14rem]"
                          >
                            {vacancies.length === 0 && <option value="">暂无相当空缺</option>}
                            {vacancies.map((v) => (
                              <option key={v.officeId} value={v.officeId}>
                                {v.label}{v.sameTier ? '（同级）' : ''}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!chosen || !onAppointDaizhi}
                            onClick={() => chosen && onAppointDaizhi?.(off.id, chosen)}
                            className="btn-base btn-primary btn-sm"
                          >
                            起补视事
                          </button>
                        </>
                      }
                    />
                  );
                })}
              </div>
            )}
          </HallSection>
        );
      })()}

      {/* 武科举：武英院待诏名录（教习散馆）与武恩科 */}
      <HallSection
        zone="display"
        title="武科待诏 · 武英院教习"
        subtitle="武科举二三甲入武英院待诏，由枢密使（缺则佥书）执教，教习满方散馆入候选池；武一甲径入候缺。"
        right={<span className="text-xs text-[var(--color-ink-soft)]">执教：{wukejuTeacher}</span>}
      >
        {wukejuWaiters.length === 0 ? (
          <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
            武英院现无待诏承节郎。武科三年一科放榜，二三甲入此教习散馆。
          </p>
        ) : (
          <div className="divide-y divide-[rgba(31,28,24,0.08)]">
            {wukejuWaiters.map((w) => (
              <PersonCard
                key={w.id}
                layout="row"
                compact
                tone="paper"
                portraitSrc={getUnassignedPortrait(state.officials[w.id], 'shumi_qianshu', '武英院')}
                portraitAlt={w.name}
                name={<PersonNameLink state={state} name={w.name} preferredId={w.id} kind="official" inspectors={inspectors} />}
                role="武英院待诏"
                status={<span className="font-medium text-[var(--color-cinnabar)]">武科{w.tier ?? '三甲'}</span>}
                meta={`教习 ${w.taught}/${w.need}`}
                actions={(
                  <span className="flex gap-1.5">
                    {!w.done && w.need > 0 && (
                      <button
                        type="button"
                        disabled={!onWukeAction}
                        onClick={() => onWukeAction?.('teach_wuke', w.id)}
                        className="px-2 py-0.5 rounded border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] disabled:opacity-40"
                      >教习</button>
                    )}
                    <button
                      type="button"
                      disabled={!onWukeAction}
                      onClick={() => onWukeAction?.('promote_wuke', w.id)}
                      className="px-2 py-0.5 rounded border border-[var(--color-line)] text-[var(--color-ink)] disabled:opacity-40"
                    >散馆</button>
                  </span>
                )}
              />
            ))}
          </div>
        )}
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={!onWukeAction}
            onClick={() => onWukeAction?.('expand_wuke')}
            className="px-2.5 py-1 rounded border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] text-xs disabled:opacity-40"
          >特开武恩科（耗银）</button>
          <span className="text-[11px] text-[var(--color-ink-muted)]">
            {wukejuDue ? '本届武科大比将届' : '武科三年一科，文举之后、考课之前开科'}；恩科每季一次。
          </span>
        </div>
      </HallSection>
    </div>
  );
};
