import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Gavel, UserCheck, X, Crown } from 'lucide-react';
import {
  FACTION_META,
  CENTRAL_OFFICES,
  getAgeStage,
  getQualitativeAmbition,
  getQualitativeLoyalty,
  getQualitativeStat,
} from '../core/data/staticData';
import { getOfficeMeta, isCountySeatOfficeId, PunishmentType } from '../core/engine/simulation';
import { isClanKinOfficial, isForbiddenHeirAppointment } from '../core/engine/royalPeerageSystem';
import {
  eligibleCandidatesForOffice,
  hasSeniorExperience,
  getSeniorExperienceSeasons,
  nextLowerGradeCandidates,
  classifyCandidateTier,
  type CandidateTier,
} from '../core/engine/nominationSystem';
import { appraisalRank } from '../core/engine/governanceAppraisal';
import { yinNeedsActing } from '../core/engine/yinSystem';
import { isSanshiEligible, vacantSanshiTitle, SANSHI_TITLES } from '../core/engine/sanshiSystem';
import { eligibleHonoraryRank } from '../core/engine/honoraryRankSystem';
import { getOfficialDisplayPortrait, getOfficialDossierPortrait } from '../core/data/portraits';
import { Portrait } from './Portrait';
import { getClanName, isConsortClanMember } from '../core/engine/clanSystem';
import { findRecommender, recommendationCreditLabel } from '../core/engine/recommendationCredit';
import { clerkReliabilityLine } from '../core/engine/clerkReliability';
import { playSound } from '../core/utils/sound';
import { centralDutyEvidence, centralDutyEvidenceText } from '../core/engine/dutyDeeds';
import { GameState, Official } from '../core/types/game';
import {
  officeDutyNote, officeSummaryNote, officeRiskNote, prefectureCivilEffect, prefectureMilitaryEffect, shumiFushiAuditFactor,
  sanshiCounselEffect, isSanshiIncumbent,
} from '../core/engine/officeDutySystem';
import { getOfficialDossierScrutiny, getOfficialQuestionDoubts } from '../core/engine/dossierView';
import { getOfficialPinLabel } from '../core/engine/officialRelations';
import { displayOfficeText, getPostLocationLabel } from '../core/engine/officeLabel';
import { isHeavyPunishment, checkHeavyPunishmentEvidence } from '../core/engine/heavyPunishmentEvidence';
import { MemoTarget } from '../core/engine/memoNotes';
import { MemoBadge } from './MemoBadge';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { isRotationEligible, ROTATION_BASE_SEASONS, staggerOffset } from '../core/engine/rotationSystem';
import { isDeputyShumishiTransferForbidden } from '../core/engine/promotionRules';
import {
  originDetailLabel, originAppointmentCheck, magistrateModeFor, teachingRequiredFor, getCandidatePinLabel,
} from '../core/engine/officialOrigin';
import { FORBIDDEN_EUNUCH_OFFICES } from '../core/engine/v12Systems';
import { isDaizhi } from '../core/engine/daizhiSystem';
import { directAppointKinPool } from '../core/engine/dynasticKinExamSystem';
import {
  canManualPromoteConfidant,
  confidantOriginLabel,
  confidantPromoteHint,
  isConfidant,
  showConfidantPromoteEntry,
} from '../core/engine/confidantSystem';
import { formatYear } from '../core/utils/chrono';

interface OfficialDrawerProps {
  state: GameState;
  officeId?: string | null;
  officialId?: string | null;
  onClose: () => void;
  onAppoint: (officeId: string, candidateId: string, forceViolation?: boolean, specialPromotion?: boolean) => void;
  /** 玉牒宗支直任：宗正寺卿/提举皇城司免品级于未任官宗支中钦点 */
  onAppointKin?: (officeId: 'zongzheng_qing' | 'chenghuangsi', royalMemberId: string) => void;
  onPunish: (officialId: string, action: PunishmentType) => void;
  /** 付御史台纠劾：开三法司会审案 */
  onImpeach?: (officialId: string) => void;
  onSummon: (officialId: string) => void;
  onProposeSanshi?: (officialId: string) => void;
  /** 散官荣养：拟授虚衔（生成吏部奏章） */
  onProposeHonorary?: (officialId: string) => void;
  /** 家族卷宗：点击父/子/兄弟跳转到其卷宗（压栈，保留返回路径） */
  onInspectOfficial?: (officialId: string) => void;
  /** 家族亲属跳转：替换当前卷宗栈顶而非续压，避免层层叠页；缺此时回退到 onInspectOfficial */
  onJumpOfficial?: (officialId: string) => void;
  /** 御览备忘角标：纯玩家批注入口 */
  onOpenMemo?: (target: MemoTarget) => void;
  /** 皇帝心腹近臣：卷宗破格亲擢（与季末自动渐转并列的两条通道之一） */
  onPromoteConfidant?: (officialId: string) => void;
}

const PUNISHMENT_OPTIONS: {
  id: PunishmentType;
  label: string;
  tier: string;
  desc: string;
  danger?: boolean;
}[] = [
  { id: 'execute', label: '越法特旨赐死', tier: '极重', desc: '须有在案弹劾或已移交密档，不经三法司按验：冤狱计数、皇权受损、百官离心；依律论罪请先付御史台纠劾', danger: true },
  { id: 'implicate', label: '越法特旨株连', tier: '极重', desc: '须有在案弹劾或已移交密档，不经按验而兴大狱：连坐同党、冤狱双倍、朝堂人人自危', danger: true },
];

export const OfficialDrawer: React.FC<OfficialDrawerProps> = ({
  state,
  officeId,
  officialId,
  onClose,
  onAppoint,
  onAppointKin,
  onPunish,
  onImpeach,
  onSummon,
  onProposeSanshi,
  onProposeHonorary,
  onInspectOfficial,
  onJumpOfficial,
  onOpenMemo,
  onPromoteConfidant,
}) => {
  useEscapeClose(onClose);
  // 卷宗/任免默认进入现任卷宗；空缺官署自动落到任免遴选，防止空白页
  const [tab, setTab] = useState<'info' | 'appoint' | 'punish'>('info');
  const [showNonXunguiOverride, setShowNonXunguiOverride] = useState(false);
  /** 三公甲：重刑行内二次确认，记录当前待确认的处置 id（不用原生 confirm） */
  const [confirmPunishId, setConfirmPunishId] = useState<PunishmentType | null>(null);
  /** 心腹近臣：破格亲擢行内二次确认，纯 UI，不写存档 */
  const [confirmConfidant, setConfirmConfidant] = useState(false);
  useEffect(() => {
    setConfirmConfidant(false);
    setConfirmPunishId(null);
  }, [officialId, officeId]);
  /** 嫌迹稽核：分组与单条详情默认收起状态，纯 UI，不写存档。 */
  const [expandedScrutinyGroups, setExpandedScrutinyGroups] = useState<Record<string, boolean>>({});
  const [expandedScrutinyEntries, setExpandedScrutinyEntries] = useState<Record<string, boolean>>({});

  const officeMeta = officeId ? getOfficeMeta(officeId, state) : null;
  // 提举皇城司是皇帝爪牙，不列入 centralOffices，仅由 intelligence.chiefId 指向
  const countySeat = officeId && isCountySeatOfficeId(officeId) ? officeId : null;
  const countySeatInfo = countySeat ? /^county:([^:]+)(?::(marshal))?$/.exec(countySeat) : null;
  const countyForSeat = countySeatInfo ? state.counties[countySeatInfo[1]] : undefined;
  const isMarshalSeat = Boolean(countySeatInfo?.[2]);
  const currentHolderId = officeId === 'chenghuangsi'
    ? state.intelligence?.chiefId ?? null
    : countyForSeat
    ? (isMarshalSeat
        ? countyForSeat.marshalOfficialId ?? countyForSeat.marshalId ?? null
        : countyForSeat.magistrateOfficialId ?? countyForSeat.magistrateId ?? null)
    : officeId
    ? officeId in state.centralOffices
      ? state.centralOffices[officeId as keyof typeof state.centralOffices].holderId
      : state.localOffices[officeId]?.holderId ?? null
    : officialId ?? null;

  const targetOfficial: Official | null = currentHolderId ? state.officials[currentHolderId] ?? null : null;
  /** 三公荣养：须无实任且虚衔属太尉/司徒/司空，排除已任实职与崇文殿待制残留虚衔 */
  const isSanshiHonor = targetOfficial !== null
    && !targetOfficial.officeId
    && Boolean(targetOfficial.honoraryTitle)
    && (SANSHI_TITLES as readonly string[]).includes(targetOfficial.honoraryTitle ?? '');

  useEffect(() => {
    setTab(targetOfficial ? 'info' : 'appoint');
    setShowNonXunguiOverride(false);
  }, [officeId, officialId]);

  const canShowInfo = Boolean(targetOfficial);
  const canShowAppoint = Boolean(officeId);
  // 县官处置走弹劾/考课折；此处不开放卷宗直惩，避免平铺县况与 officials 实体脱节。
  const canShowPunish = Boolean(targetOfficial && targetOfficial.status !== 'dead' && !countySeat);
  const effectiveTab: 'info' | 'appoint' | 'punish' =
    tab === 'info' && canShowInfo
      ? 'info'
      : tab === 'appoint' && canShowAppoint
      ? 'appoint'
      : tab === 'punish' && canShowPunish
      ? 'punish'
      : canShowInfo
      ? 'info'
      : canShowAppoint
      ? 'appoint'
      : 'info';

  // 祖制：同一官职本季已下敕命，则本季不得再授他人
  const alreadyAppointedThisTurn = Boolean(officeId && (state.appointedOfficesThisTurn ?? []).includes(officeId));
  const questionDoubts = targetOfficial ? getOfficialQuestionDoubts(state, targetOfficial.id) : [];
  const scrutinyGroups = useMemo(
    () => targetOfficial
      ? getOfficialDossierScrutiny(state, targetOfficial.id, targetOfficial.name)
      : [],
    [state, targetOfficial?.id, targetOfficial?.name],
  );

  const candidates = useMemo(() => {
    if (!officeMeta) return [];
    // 宗正寺卿祖制宗室专任，不预文官铨选之序：常规任免遴选不列人选，只保留下方「玉牒宗支直任」合例入口。
    if (officeId === 'zongzheng_qing') return [];
    if (countySeat) {
      const pool = eligibleCandidatesForOffice(state, countySeat);
      if (!showNonXunguiOverride || !officeMeta.isFrontierMilitary) return pool;
      // 破例显示非勋贵武官：仅放开派系门槛，文武分轨与候补身份仍须合规。
      const extra = Object.values(state.officials).filter((o) =>
        !pool.includes(o) && o.id !== currentHolderId &&
        ['reserve', 'retired', 'demoted'].includes(o.status) &&
        !o.hanlinWaiting && !o.wukeWaiting && !o.neverReuse &&
        o.faction !== 'eunuch' && o.faction !== 'imperial' && (o.military ?? 0) >= 55);
      return [...pool, ...extra];
    }
    // 在野/致仕/贬谪候补（保留玩家破格权署的手动入口）
    const reservePool = Object.values(state.officials).filter((o) => {
      if (o.id === currentHolderId) return false;
      if (o.status !== 'reserve' && o.status !== 'retired' && o.status !== 'demoted') return false;
      if (o.hanlinWaiting) return false; // 翰林待诏须先在崇文殿拔擢
      if (o.wukeWaiting) return false; // 武科待诏须先在武英院散馆
      if (o.neverReuse) return false;
      if (officeId && isDeputyShumishiTransferForbidden(o, officeId, state)) return false; // 同知禁转武职
      if (officeMeta.isFrontierMilitary) {
        if (!showNonXunguiOverride && o.faction !== 'xungui' && !isClanKinOfficial(o)) return false;
      } else if (officeMeta.lockedFaction && o.faction !== officeMeta.lockedFaction) {
        // 提举皇城司锁 imperial，远支/外戚同属皇权势力，天然满足；其余锁派仍按原口径
        if (!(officeMeta.lockedFaction === 'imperial' && o.faction === 'imperial')) return false;
      }
      return true;
    });
    // 补列在任「下一迁」官，与荐举折同口径（枢密使只取边境经略使/京畿防御使）。
    // nextLowerGradeCandidates 已过滤考等、文武分轨、祖制红线，且不消费 RNG。
    const lowerPool = officeId && !officeId.startsWith('county:')
      ? nextLowerGradeCandidates(state, officeId, false).filter((o) => o.id !== currentHolderId)
      : [];
    const seen = new Set<string>();
    const tiered = [...reservePool, ...lowerPool].filter((o) => {
      if (seen.has(o.id)) return false;
      seen.add(o.id);
      return true;
    });
    // 遴选三档——合例可授 > 可加权 > 破格拔擢；完全不满足者剔除。
    // 同档内沿用「考等优先→立场偏好→声望」原次序。
    const needsSenior = Boolean(officeMeta.requiresSeniorExperience);
    const tierOf = (o: Official): CandidateTier | null => classifyCandidateTier(
      o, officeId!, state,
      {
        requiresSenior: needsSenior,
        shijiaExempt: officeId === 'shizhong' && o.faction === 'shijia',
        preferredFactions: officeMeta.preferredFactions,
      },
    );
    const kept = tiered.filter((o) => tierOf(o) !== null);
    const order: Record<CandidateTier, number> = { regular: 0, acting: 1, special: 2 };
    return kept.sort((a, b) => {
      const tierGap = order[tierOf(a)!] - order[tierOf(b)!];
      if (tierGap !== 0) return tierGap;
      const rankGap = appraisalRank(b) - appraisalRank(a);
      if (rankGap !== 0) return rankGap;
      const aPref = officeMeta.preferredFactions.includes(a.faction) ? 1 : 0;
      const bPref = officeMeta.preferredFactions.includes(b.faction) ? 1 : 0;
      if (aPref !== bPref) return bPref - aPref;
      return b.prestige - a.prestige;
    });
  }, [officeMeta, state, countySeat, currentHolderId, showNonXunguiOverride, officeId]);

  const dossierPortraitSrc = targetOfficial
    ? getOfficialDisplayPortrait(state, targetOfficial, officeId, officeMeta?.label, countyForSeat?.type)
    : officeId
    ? getOfficialDossierPortrait({
        officeId,
        officeLabel: officeMeta?.label,
        countyType: countyForSeat?.type,
      })
    : null;
  const dossierOfficeLabel =
    (targetOfficial?.officeLabel ? displayOfficeText(state, targetOfficial.officeLabel) : null)
    ?? (targetOfficial?.officeId ? getOfficeMeta(targetOfficial.officeId, state).label : null)
    ?? officeMeta?.label
    ?? '';

  return (
    <div className="modal-backdrop z-[70]" onClick={onClose}>
      <div
        className="modal-shell max-w-4xl"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header items-start shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
              {officeMeta ? officeMeta.label : targetOfficial?.name ?? '官员卷宗'}
              {targetOfficial && onOpenMemo && (
                <MemoBadge
                  state={state}
                  category="official"
                  id={targetOfficial.id}
                  label={targetOfficial.name}
                  onOpenMemo={onOpenMemo}
                />
              )}
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              {officeId === 'chenghuangsi'
                ? '皇帝爪牙 · 不列朝班内廷 · 仅皇城司可见 · 现任卷宗'
                : officeMeta
                ? `${countySeat ? '县级职司' : officeMeta.isCentral ? '中央官署' : '地方官署'}${officeMeta.isFrontierMilitary ? ' · 边境武职' : ''} · 卷宗 / 遴选`
                : targetOfficial
                ? `${FACTION_META[targetOfficial.faction].name} · ${originDetailLabel(targetOfficial)} · ${displayOfficeText(state, targetOfficial.officeLabel)}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭卷宗"
            className="btn-base btn-ghost p-2 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 左右分栏：左独立大立绘区 + 右功能区 */}
        <div className="dossier-split">
          {dossierPortraitSrc && (
            <aside className="dossier-portrait-pane">
              <div className="dossier-portrait-frame">
                <Portrait
                  src={dossierPortraitSrc}
                  alt={`${dossierOfficeLabel || targetOfficial?.name || '官员'}官服像`}
                  size="hero"
                  grayscale={!targetOfficial || targetOfficial.status === 'dead'}
                  imgClassName={!targetOfficial ? 'opacity-50' : ''}
                />
              </div>
              <div className="w-full text-center space-y-1">
                <div className="font-serif text-base font-bold text-[var(--color-ink)]">
                  {targetOfficial ? targetOfficial.name : <span className="text-[var(--color-cinnabar)]">官职空缺</span>}
                </div>
                {dossierOfficeLabel && (
                  <div className="text-xs text-[var(--color-ink-soft)] leading-snug">
                    {dossierOfficeLabel}
                  </div>
                )}
                <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed pt-0.5 border-t border-[rgba(31,28,24,0.1)]">
                  {targetOfficial ? (
                    <>
                      {FACTION_META[targetOfficial.faction].name} · {targetOfficial.age}岁
                      {targetOfficial.status === 'dead'
                        ? ' · 已故'
                        : isDaizhi(targetOfficial)
                        ? ' · 候缺待制'
                        : isSanshiHonor
                        ? ' · 荣养优礼'
                        : ` · 任 ${targetOfficial.tenureSeasons} 季`}
                    </>
                  ) : (
                    '此职待补 · 可于右栏遴选授官'
                  )}
                </div>
              </div>
            </aside>
          )}

          <div className="dossier-content-pane">
            {/* Sub-tabs */}
            <div className="px-6 py-2.5 border-b border-[rgba(31,28,24,0.1)] bg-[var(--color-paper)]/60 shrink-0">
              <div className="tab-bar w-fit">
                {canShowInfo && (
                  <button
                    type="button"
                    onClick={() => {
                      if (effectiveTab !== 'info') playSound('wood');
                      setTab('info');
                    }}
                    className={`tab-item ${effectiveTab === 'info' ? 'tab-item-active' : ''}`}
                  >
                    现任卷宗
                  </button>
                )}
                {canShowAppoint && (
                  <button
                    type="button"
                    onClick={() => {
                      if (effectiveTab !== 'appoint') playSound('wood');
                      setTab('appoint');
                    }}
                    className={`tab-item ${effectiveTab === 'appoint' ? 'tab-item-active' : ''}`}
                  >
                    任免遴选（{candidates.length}）
                  </button>
                )}
                {canShowPunish && (
                  <button
                    type="button"
                    onClick={() => {
                      if (effectiveTab !== 'punish') playSound('wood');
                      setTab('punish');
                    }}
                    className={`tab-item ${effectiveTab === 'punish' ? 'tab-item-active' : ''}`}
                  >
                    纠劾与议罪
                  </button>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
              {effectiveTab === 'info' && targetOfficial && (
                <div className="space-y-5">
                  {/* 三公荣养卷宗：升任辞、原职、俸禄、起复条件（待制虽带虚衔，不属三公荣养） */}
              {isSanshiHonor && (() => {
                const rec = (state.sanshi ?? []).find((r) => r.officialId === targetOfficial.id);
                return (
                  <div className="p-4 bg-[var(--color-paper)] border border-[var(--color-ochre)] space-y-1.5">
                    <div className="font-serif text-sm font-bold text-[var(--color-ochre)]">三公荣养卷宗</div>
                    {rec ? (
                      <>
                        <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                          由{rec.formerOfficeLabel}擢为{rec.title}，第{rec.promotedTurn}季荣养。位极人臣而优礼不预政，
                          每季国库支俸银 8,000两。
                        </div>
                        <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                          可议政而不掌实权，不听其言无派系之损{rec.restoredTurn ? `；已于第${rec.restoredTurn}季起复` : '；国难之际可起复'}:
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-[var(--color-ink-soft)]">现居{targetOfficial.honoraryTitle}荣养虚衔，优礼不预政。</div>
                    )}
                  </div>
                );
              })()}
              {/* 散官荣养卷宗：虚衔、原职、起复次数与下次代价定性 */}
              {targetOfficial.honoraryRank && (() => {
                const rec = (state.honoraryRoster ?? []).find(
                  (r) => r.officialId === targetOfficial.id && r.restoredTurn === undefined,
                );
                const restored = state.honoraryRestoreCounts?.[targetOfficial.id] ?? 0;
                return (
                  <div className="p-4 bg-[var(--color-paper)] border border-[var(--color-ochre)] space-y-1.5">
                    <div className="font-serif text-sm font-bold text-[var(--color-ochre)]">散官荣养卷宗</div>
                    <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                      由{rec?.formerOfficeLabel ?? '原职'}优礼荣养为{targetOfficial.honoraryRank}，位望愈尊而不预军国实政，岁禄优厚。
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                      已起复 {restored} 次{restored > 0 ? '；再起复时代价将更重' : '；有合例空阙可于崇文殿散官荣养录起复'}。
                    </div>
                  </div>
                );
              })()}
              <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)]">
                <div className="flex items-baseline justify-between mb-2">
                  <span className="font-serif text-xl font-bold text-[var(--color-ink)]">{targetOfficial.name}</span>
                  <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                    {targetOfficial.age}岁（{getAgeStage(targetOfficial.age)}） · 本任 {targetOfficial.tenureSeasons} 季
                    {` · 品级 ${getCandidatePinLabel(targetOfficial, state) || getOfficialPinLabel(targetOfficial, state)}`}
                    {getPostLocationLabel(state, targetOfficial.officeId) && ` · 任地 ${getPostLocationLabel(state, targetOfficial.officeId)}`}
                  </span>
                </div>
                {isRotationEligible(state, targetOfficial) && (
                  <div className="mb-3">
                    <div className="flex items-center justify-between text-[11px] text-[var(--color-ink-muted)] mb-1">
                      <span>地方任期（三年一迁）</span>
                      <span className="font-mono tabular-nums">
                        {(targetOfficial.rotationExemptUntil ?? 0) > state.turn
                          ? `战事暂缓至第${targetOfficial.rotationExemptUntil}季`
                          : `${Math.min(targetOfficial.tenureSeasons, ROTATION_BASE_SEASONS + staggerOffset(targetOfficial.officeId ?? ''))}/${ROTATION_BASE_SEASONS + staggerOffset(targetOfficial.officeId ?? '')} 季${targetOfficial.rotationRetainedOnce ? ' · 已留任再考' : ''}`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[rgba(31,28,24,0.08)] rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-[var(--color-cinnabar)]"
                        style={{ width: `${Math.min(100, (targetOfficial.tenureSeasons / (ROTATION_BASE_SEASONS + staggerOffset(targetOfficial.officeId ?? ''))) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="text-xs text-[var(--color-ink-soft)] flex flex-wrap gap-x-2 gap-y-1 mb-3">
                  <span title={targetOfficial.faction === 'imperial' ? '皇权派兼收宗室血亲、远支、外戚与心腹近臣；国姓者出自玉牒，非国姓而列皇权者为心腹近臣，由天子门生、战功亲拔或破格亲擢而来。' : undefined}>
                    派系：{FACTION_META[targetOfficial.faction].name}
                  </span>
                  <span>·</span>
                  <span title={targetOfficial.faction === 'imperial' && !targetOfficial.name.startsWith(state.emperor.surname) ? '心腹近臣，出自亲拔，非宗室本支。' : undefined}>
                    入仕：{originDetailLabel(targetOfficial)}
                  </span>
                  <span>·</span>
                  <span>情报度：{targetOfficial.intelLevel === 2 ? '详明' : targetOfficial.intelLevel === 1 ? '略知' : '未知底细'}</span>
                  {targetOfficial.lastAppraisal && (
                    <>
                      <span>·</span>
                      <span>最近考等：{targetOfficial.lastAppraisal}</span>
                    </>
                  )}
                  {(() => {
                    const dutyText = centralDutyEvidenceText(centralDutyEvidence(state, targetOfficial));
                    return dutyText ? (
                      <>
                        <span>·</span>
                        <span className="text-[var(--color-jade)]">{dutyText}</span>
                      </>
                    ) : null;
                  })()}
                  {clerkReliabilityLine(state, targetOfficial) && (
                    <>
                      <span>·</span>
                      <span className="text-[var(--color-ochre)]">{clerkReliabilityLine(state, targetOfficial)}</span>
                    </>
                  )}
                </div>
                {isConfidant(targetOfficial) && targetOfficial.confidant && (() => {
                  const c = targetOfficial.confidant;
                  const year = Math.max(1, Math.floor((c.sinceTurn - 1) / 4) + 1);
                  return (
                    <div className="mb-2 text-xs text-[var(--color-cinnabar)]">
                      心腹近臣 · {confidantOriginLabel(c.reason)} · {state.emperor.eraName}{formatYear(year)}入列 · 拱卫圣意
                    </div>
                  );
                })()}
                <p className="text-sm text-[var(--color-ink-soft)] leading-relaxed">{targetOfficial.bio}</p>
                {(() => {
                  const recommender = findRecommender(state, targetOfficial);
                  if (!recommender) return null;
                  return (
                    <div className="mt-2 text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                      举主：{recommender.name} · 荐举之声：{recommendationCreditLabel(recommender)}
                    </div>
                  );
                })()}
                {(() => {
                  // 卷宗简介单行展示——中央官读 CENTRAL_OFFICES.summary，地方官与皇城司走 officeSummaryNote
                  const oid = officeId ?? targetOfficial.officeId;
                  const centralDef = oid ? CENTRAL_OFFICES[oid as keyof typeof CENTRAL_OFFICES] : undefined;
                  const intro = centralDef?.summary ?? officeSummaryNote(oid, targetOfficial.officeLabel);
                  return intro ? (
                    <div className="mt-2 text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                      简介：{intro}
                    </div>
                  ) : null;
                })()}
                {officeDutyNote(officeId ?? targetOfficial.officeId, targetOfficial.officeLabel) && (
                  <div className="mt-2 text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                    本朝职掌：{officeDutyNote(officeId ?? targetOfficial.officeId, targetOfficial.officeLabel)}
                  </div>
                )}
                {(() => {
                  // 卷宗典制警示单行展示——中央官读 CENTRAL_OFFICES.riskNote，地方官与皇城司走 officeRiskNote
                  const oid = officeId ?? targetOfficial.officeId;
                  const centralDef = oid ? CENTRAL_OFFICES[oid as keyof typeof CENTRAL_OFFICES] : undefined;
                  const risk = centralDef?.riskNote ?? officeRiskNote(oid, targetOfficial.officeLabel);
                  return risk ? (
                    <div className="mt-1 text-[11px] text-[var(--color-ochre)] leading-relaxed">
                      {risk}
                    </div>
                  ) : null;
                })()}
                {(() => {
                  // 府州文/武职与同知枢密院事卷宗显示本任成效的中文定性说明，不暴露公式与内部 ID
                  const oid = officeId ?? targetOfficial.officeId ?? '';
                  const pfMatch = /^pf:([^:]+):(gov|mil)$/.exec(oid);
                  let fx = '';
                  if (pfMatch) {
                    fx = pfMatch[2] === 'gov'
                      ? prefectureCivilEffect(state, pfMatch[1]).note
                      : prefectureMilitaryEffect(state, pfMatch[1]).note;
                  } else if (oid === 'shumi_fushi') {
                    fx = shumiFushiAuditFactor(state).note;
                  } else if (isSanshiIncumbent(state, targetOfficial.id)) {
                    fx = sanshiCounselEffect(state).note;
                  }
                  return fx ? (
                    <div className="mt-1 text-[11px] text-[var(--color-ochre)] leading-relaxed">
                      本任成效：{fx}
                    </div>
                  ) : null;
                })()}
                {(() => {
                  const currentOfficeId = officeId ?? targetOfficial.officeId ?? '';
                  const isGuanfeng = currentOfficeId.startsWith('guanfeng_') || targetOfficial.officeLabel?.includes('观风参议');
                  if (isGuanfeng) {
                    const homeDaoName = targetOfficial.hometownDaoId
                      ? state.daos[targetOfficial.hometownDaoId as keyof GameState['daos']]?.name
                      : undefined;
                    const fame = (targetOfficial.prestige ?? 0) >= 70
                      ? '乡里推重'
                      : (targetOfficial.prestige ?? 0) >= 45 ? '薄有声名' : '乡评平平';
                    return (
                      <div className="mt-3 pt-3 border-t border-[rgba(31,28,24,0.08)]">
                        <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">乡里声望</div>
                        <div className="text-[11px] text-[var(--color-ink-soft)]">
                          本籍：{homeDaoName ?? '本道'} · {fame}；由地方豪强列席朝廷，不列铨选升迁。
                        </div>
                      </div>
                    );
                  }
                  if (!targetOfficial.careerHistory || targetOfficial.careerHistory.length === 0) return null;
                  return (
                    <div className="mt-3 pt-3 border-t border-[rgba(31,28,24,0.08)]">
                      <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">历任履历</div>
                      <div className="flex flex-wrap gap-1.5">
                        {targetOfficial.careerHistory.slice().reverse().map((r, i) => (
                          <span key={i} className="text-[11px] px-2 py-0.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-[var(--color-ink-soft)]">
                            {r.acting ? '权' : ''}{displayOfficeText(state, r.officeLabel, '某职')} · {r.seasons}季
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                {/* 问对疑点自动归集：不必逐季翻对话，也不再暴露隐藏数值 */}
                {questionDoubts.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[rgba(31,28,24,0.08)]">
                    <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">
                      已问疑点（澄闻殿／紫宸殿问对与互证对质自动汇录）
                    </div>
                    <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                      {questionDoubts.map((d, i) => (
                        <div key={`${d.turn}_${i}`} className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                          <span className="text-[var(--color-ink-muted)] font-mono">第{d.turn}季 · {d.tier}：</span>{d.text}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {/* 言行实录：只记客观行为史实，不写性格标签；玩家据此自行判断行事风格 */}
                {targetOfficial.conductLog && targetOfficial.conductLog.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[rgba(31,28,24,0.08)]">
                    <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">
                      言行实录（据朝议、召见、弹劾逐条存档，可据此观其行事）
                    </div>
                    <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                      {targetOfficial.conductLog.slice().reverse().slice(0, 20).map((rec, i) => (
                        <div key={i} className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
                          <span className="text-[var(--color-ink-muted)] font-mono">{rec.year}年·{rec.type}：</span>{rec.text}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {/* 家族：据实列出在朝亲属；族中仅其一人在任则明示，可点击跳转亲属卷宗 */}
                {(() => {
                  const clanName = getClanName(state, targetOfficial);
                  const father = targetOfficial.fatherId ? state.officials[targetOfficial.fatherId] : undefined;
                  const children = (targetOfficial.childrenIds ?? [])
                    .map((id) => state.officials[id])
                    .filter((o): o is Official => Boolean(o));
                  const siblings = (targetOfficial.siblingIds ?? [])
                    .map((id) => state.officials[id])
                    .filter((o): o is Official => Boolean(o));
                  // 未仕男丁亦入族谱，定性显示「某（未仕）」，不露数值、不可点击跳转
                  const unadmittedSons = (state.offspring ?? []).filter(
                    (o) => o.fatherId === targetOfficial.id && o.alive && o.gender === '男' && !o.admittedOfficialId,
                  );
                  const hasKin = Boolean(father) || children.length > 0 || siblings.length > 0 || unadmittedSons.length > 0;
                  const kinNode = (kin: Official) => {
                    // 家族亲属跳转为「替换当前卷宗」，不层层压栈；无专用回调时回退到普通下钻
                    const jumpTo = onJumpOfficial ?? onInspectOfficial;
                    // 族诛连坐者：状态与亲等后果在族谱中醒目标出
                    const implicated = kin.officeLabel?.includes('族诛');
                    const label = implicated ? (
                      <>
                        <span className="font-semibold">{kin.name}</span>
                        <span className="text-[var(--color-cinnabar)]">（{displayOfficeText(state, kin.officeLabel)}）</span>
                      </>
                    ) : (
                      <>{kin.name}（{displayOfficeText(state, kin.officeLabel)}）</>
                    );
                    return jumpTo ? (
                      <button
                        key={kin.id}
                        type="button"
                        onClick={() => jumpTo(kin.id)}
                        title={`查看${kin.name}卷宗`}
                        className="text-[var(--color-cinnabar)] hover:underline"
                      >
                        {label}
                      </button>
                    ) : (
                      <span key={kin.id}>{label}</span>
                    );
                  };
                  return (
                    <div className="mt-3 pt-3 border-t border-[rgba(31,28,24,0.08)]">
                      <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">家族</div>
                      {(clanName || targetOfficial.familyNote) && (
                        <div className="text-[11px] text-[var(--color-ochre)] leading-relaxed mb-1">
                          门第：{[clanName, targetOfficial.familyNote].filter(Boolean).join(' · ')}
                        </div>
                      )}
                      {!hasKin ? (
                        <div className="text-[11px] text-[var(--color-ink-soft)]">该官员家族无他人任官</div>
                      ) : (
                        <div className="space-y-1 text-[11px] text-[var(--color-ink-soft)]">
                          {father && (
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span>父：</span>{kinNode(father)}
                            </div>
                          )}
                          {(children.length > 0 || unadmittedSons.length > 0) && (
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span>子：</span>
                              {children.map(kinNode)}
                              {unadmittedSons.map((o) => (
                                <span key={o.id}>{o.name}（未仕）</span>
                              ))}
                            </div>
                          )}
                          {siblings.length > 0 && (
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span>兄弟：</span>{siblings.map(kinNode)}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                  <div className="text-xs text-[var(--color-ink-muted)]">治才</div>
                  <div className="font-mono tabular-nums font-semibold text-[var(--color-ink)] mt-1">
                    {getQualitativeStat(targetOfficial.admin, targetOfficial.intelLevel)}
                  </div>
                </div>
                <div className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                  <div className="text-xs text-[var(--color-ink-muted)]">兵略</div>
                  <div className="font-mono tabular-nums font-semibold text-[var(--color-ink)] mt-1">
                    {getQualitativeStat(targetOfficial.military, targetOfficial.intelLevel)}
                  </div>
                </div>
                <div className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                  <div className="text-xs text-[var(--color-ink-muted)]">声望</div>
                  <div className="font-mono tabular-nums font-semibold text-[var(--color-ink)] mt-1">
                    {getQualitativeStat(targetOfficial.prestige, targetOfficial.intelLevel)}
                  </div>
                </div>
                <div className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)]">
                  <div className="text-xs text-[var(--color-ink-muted)]">野心</div>
                  <div className="font-mono tabular-nums font-semibold text-[var(--color-ink)] mt-1">
                    {getQualitativeAmbition(targetOfficial.ambition, targetOfficial.intelLevel)}
                  </div>
                </div>
                <div className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.1)] col-span-2 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-[var(--color-ink-muted)]">对圣上个人忠诚度</div>
                    <div className="font-mono tabular-nums font-semibold text-[var(--color-ink)] mt-1">
                      {getQualitativeLoyalty(targetOfficial.loyalty, targetOfficial.intelLevel)}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSummon(targetOfficial.id)}
                      className="px-3.5 py-2 text-xs bg-[var(--color-paper-muted)] hover:bg-[var(--color-paper-deep)] text-[var(--color-ink)] flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      单独召见
                    </button>
                    {onPromoteConfidant && showConfidantPromoteEntry(targetOfficial, state) && (() => {
                      const eligible = canManualPromoteConfidant(targetOfficial, state);
                      const hint = confidantPromoteHint(targetOfficial, state);
                      return (
                        <button
                          type="button"
                          disabled={!eligible}
                          onClick={() => {
                            if (!confirmConfidant) { setConfirmConfidant(true); return; }
                            setConfirmConfidant(false);
                            onPromoteConfidant(targetOfficial.id);
                          }}
                          className={`px-3.5 py-2 text-xs flex items-center gap-1.5 border border-[var(--color-cinnabar)] transition-colors ${
                            !eligible
                              ? 'text-[var(--color-ink-muted)] opacity-50 cursor-not-allowed border-[rgba(31,28,24,0.14)]'
                              : confirmConfidant
                              ? 'btn-base btn-danger btn-sm'
                              : 'bg-[var(--color-paper-bright)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)] text-[var(--color-cinnabar)]'
                          }`}
                          title={eligible ? `${hint}${confirmConfidant ? ' · 擢列心腹后恒拱卫圣意，请再确认' : ''}` : hint}
                        >
                          <Crown className="w-3.5 h-3.5" />
                          {confirmConfidant ? '确认擢列心腹' : '擢为心腹近臣'}
                        </button>
                      );
                    })()}
                    {onProposeSanshi && isSanshiEligible(targetOfficial) && vacantSanshiTitle(state) && (
                      <button
                        type="button"
                        onClick={() => onProposeSanshi(targetOfficial.id)}
                        className="px-3.5 py-2 text-xs bg-[var(--color-paper-bright)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)] text-[var(--color-cinnabar)] border border-[var(--color-cinnabar)] flex items-center gap-1.5"
                        title="升为太尉/司徒/司空荣养虚衔：优禄无实权，提升忠诚与派系好感"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        荣养三师（{vacantSanshiTitle(state)}）
                      </button>
                    )}
                    {onProposeHonorary && eligibleHonoraryRank(state, targetOfficial) && (() => {
                      const def = eligibleHonoraryRank(state, targetOfficial)!;
                      return (
                        <button
                          type="button"
                          onClick={() => onProposeHonorary(targetOfficial.id)}
                          className="px-3.5 py-2 text-xs bg-[var(--color-paper-bright)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)] text-[var(--color-cinnabar)] border border-[var(--color-cinnabar)] flex items-center gap-1.5"
                          title="优礼荣养：授散官虚衔、位望愈尊而不预军国实政，厚禄优厚；所遗职事另择贤能"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          优礼荣养（{def.rank}）
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}

          {effectiveTab === 'appoint' && officeId && officeMeta && (
            <div className="space-y-4">
              {countySeat && (
                <div className="p-3.5 bg-[rgba(43,91,78,0.06)] border border-[rgba(43,91,78,0.3)] text-xs text-[var(--color-ink-soft)]">
                  县职既可由本道、府州按季荐举后朱批，亦可由陛下于此自候补、致仕、贬后复起者中简授。两途皆需圣裁，县况与官员卷宗同步写回。本席若已有荐折在案而另简名单外之人，是为不纳州府所举；连三不纳，朝议将有反响。
                </div>
              )}
              {alreadyAppointedThisTurn && (
                <div className="p-3.5 bg-[rgba(154,42,43,0.06)] border border-[rgba(154,42,43,0.3)] text-xs text-[var(--color-cinnabar)]">
                  祖制：同一官职一季只下一道敕命。此职本季已授任，须待来季方可再换人。
                </div>
              )}
              {officeMeta.isFrontierMilitary && (
                <div className="p-3.5 bg-[rgba(154,99,36,0.08)] border border-[rgba(154,99,36,0.3)] text-xs text-[var(--color-ochre)] space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      硬性规则：朔方道、瀚宁道边境武职自动过滤非勋贵人选。若强行违制以他派充任，将致勋贵集体反弹且边军士气大跌。
                    </span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={showNonXunguiOverride}
                      onChange={(e) => setShowNonXunguiOverride(e.target.checked)}
                      className="accent-[var(--color-cinnabar)]"
                    />
                    <span>破例显示非勋贵候选人（强行违制任命）</span>
                  </label>
                </div>
              )}

              {candidates.length === 0 ? (
                <div className="p-6 text-center text-sm text-[var(--color-ink-muted)] border border-[rgba(31,28,24,0.12)]">
                  {officeId === 'zongzheng_qing'
                    ? '宗正寺卿祖制宗室专任，不预文官铨选之序，请于下方「玉牒宗支直任」于玉牒成年远支中钦点。'
                    : '此刻无合此职的候补（文职可赴崇文殿查看翰林院官员名录，或待下轮科举/荫补/起复；武职见枢密院武英院官员名录）。'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(() => {
                    // 候选三档小标题，仅在档位切换处渲染；县席不分组。
                    const tierLabels: Record<CandidateTier, string> = {
                      regular: '合例可授', acting: '权署可用', special: '破格拔擢',
                    };
                    const tierOrder: CandidateTier[] = ['regular', 'acting', 'special'];
                    const tierFor = (o: Official): CandidateTier | null => countySeat ? 'regular' : classifyCandidateTier(
                      o, officeId!, state,
                      {
                        requiresSenior: Boolean(officeMeta.requiresSeniorExperience),
                        shijiaExempt: officeId === 'shizhong' && o.faction === 'shijia',
                        preferredFactions: officeMeta.preferredFactions,
                        isCountySeat: Boolean(countySeat),
                      },
                    );
                    let lastTier: CandidateTier | null = null;
                    return candidates.map((cand) => {
                      const curTier = tierFor(cand);
                      const header = !countySeat && curTier && curTier !== lastTier
                        ? (
                          <div key={`tier-${curTier}`} className="pt-1 text-[11px] font-serif font-bold tracking-wide text-[var(--color-cinnabar)] border-b border-[rgba(154,42,43,0.25)] pb-1">
                            {tierLabels[curTier]} · {tierOrder.indexOf(curTier) === 0 ? '循资格而授' : tierOrder.indexOf(curTier) === 1 ? '加「权」字暂署，俟合例者改授' : '特旨破格，朝议或有反弹'}
                          </div>
                        ) : null;
                      lastTier = curTier;
                      const isBreakRule = !officeMeta.preferredFactions.includes(cand.faction);
                    // 远支宗室视同勋贵，边镇武职不算违制
                    const isFrontierViolation = officeMeta.isFrontierMilitary && cand.faction !== 'xungui' && !isClanKinOfficial(cand);
                    const heirForbidden = officeId ? isForbiddenHeirAppointment(state, officeId, cand) : false;
                    const consortForbidden = Boolean(officeId &&
                      FORBIDDEN_EUNUCH_OFFICES.includes(officeId) && isConsortClanMember(state, cand));
                    const needsSenior = Boolean(officeMeta.requiresSeniorExperience);
                    const shijiaException = officeId === 'shizhong' && cand.faction === 'shijia';
                    const isSanSheng = ['shangshuling', 'zhongshuling', 'shizhong'].includes(officeId ?? '');
                    const yinCeiling = cand.entryPath === '荫补' && isSanSheng &&
                      yinNeedsActing(cand.entryPath, true, false, getSeniorExperienceSeasons(cand));
                    const originCheck = officeId
                      ? originAppointmentCheck(cand, officeId, state, { isCountySeat: Boolean(countySeat) })
                      : undefined;
                    const actingNeeded = originCheck?.acting
                      || (needsSenior && !shijiaException && (!hasSeniorExperience(cand) || yinCeiling));
                    const originBlocked = Boolean(originCheck && !originCheck.allowed);
                    // 破格档候选须以 specialPromotion 放行；祖制红线仍禁授。
                    const needsSpecial = curTier === 'special';
                    return (
                      <React.Fragment key={cand.id}>
                      {header}
                      <div
                        className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm">
                            <span className="font-serif font-bold text-[var(--color-ink)]">{cand.name}</span>
                            <span className="text-xs text-[var(--color-ink-muted)]">
                              {FACTION_META[cand.faction].name} · {originDetailLabel(cand)} · {cand.age}岁
                              {cand.status === 'retired' ? ' · 致仕起复'
                                : cand.status === 'demoted' ? ' · 贬后复起'
                                : cand.status === 'active' && cand.officeLabel ? ` · 在任${displayOfficeText(state, cand.officeLabel)}` : ''}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--color-ink-soft)] mt-1 font-mono tabular-nums">
                            治才 {getQualitativeStat(cand.admin, cand.intelLevel)} · 兵略 {getQualitativeStat(cand.military, cand.intelLevel)} · 声望 {getQualitativeStat(cand.prestige, cand.intelLevel)}
                          </div>
                          {yinCeiling ? (
                            <div className="text-xs text-[var(--color-ochre)] mt-1">
                              恩荫天花板：文职恩荫出身极难至三省，须累计12季高级经历（现{getSeniorExperienceSeasons(cand)}季），否则加“权”字暂代。
                            </div>
                          ) : actingNeeded ? (
                            <div className="text-xs text-[var(--color-ochre)] mt-1">
                              {originCheck?.reason ?? '资历未足：须累计6季高级官员经历，此为破格权署，职务前加“权”字，俟合例者再奏。'}
                            </div>
                          ) : shijiaException ? (
                            <div className="text-xs text-[var(--color-jade)] mt-1">
                              门下侍中，例简衣冠旧族，不必尽拘资序——此祖宗优礼世胄之意。
                            </div>
                          ) : null}
                          {originBlocked ? (
                            <div className="text-xs text-[var(--color-cinnabar)] mt-1">
                              铨选限制：{originCheck?.reason ?? '出身不合此职。'}
                            </div>
                          ) : heirForbidden || consortForbidden ? (
                            <div className="text-xs text-[var(--color-cinnabar)] mt-1">
                              祖制所格：不得授此职。
                            </div>
                          ) : isFrontierViolation ? (
                            <div className="text-xs text-[var(--color-cinnabar)] mt-1">
                              违制警告：非勋贵任边将，勋贵反弹且边军士气骤跌
                            </div>
                          ) : isBreakRule ? (
                            <div className="text-xs text-[var(--color-ochre)] mt-1">
                              破格任用：将触发原倾向派系抗议与好感下降
                            </div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          disabled={alreadyAppointedThisTurn || heirForbidden || consortForbidden}
                          title={heirForbidden || consortForbidden ? '祖制所格，不得授此职。'
                            : alreadyAppointedThisTurn ? '此官职本季已下敕命，须待来季方可再换人'
                            : needsSpecial ? '特旨破格任命，将有朝议反弹' : undefined}
                          onClick={() => {
                            onAppoint(officeId, cand.id, isFrontierViolation, needsSpecial);
                            onClose();
                          }}
                          className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                            isFrontierViolation || needsSpecial
                              ? 'bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]'
                              : 'bg-[var(--color-ink)] hover:bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] transition-colors'
                          }`}
                        >
                          {heirForbidden || consortForbidden ? '祖制禁任' : alreadyAppointedThisTurn ? '本季已授' : needsSpecial ? '破格拔擢' : actingNeeded ? '权署' : '授任'}
                        </button>
                      </div>
                      </React.Fragment>
                    );
                    });
                  })()}
                </div>
              )}
              {(officeId === 'zongzheng_qing' || officeId === 'chenghuangsi') && onAppointKin && (() => {
                const kinPool = directAppointKinPool(state, officeId);
                if (kinPool.length === 0) return null;
                return (
                  <div className="p-3.5 bg-[rgba(154,99,36,0.06)] border border-[rgba(154,99,36,0.3)] space-y-2">
                    <div className="text-xs font-serif font-bold text-[var(--color-ochre)]">
                      玉牒宗支直任 · 免品级出身，钦点未任官{officeId === 'zongzheng_qing' ? '成年远支' : '成年远支／外戚'}
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">
                      {officeId === 'zongzheng_qing'
                        ? '宗正寺卿祖制宗室专任，于玉牒成年远支中径行钦点，不预文官升迁之序。'
                        : '提举皇城司为皇帝直授，于玉牒成年远支或外戚中径行钦点。'}
                    </div>
                    <div className="space-y-1.5">
                      {kinPool.map((r) => (
                        <div key={r.id} className="flex items-center justify-between gap-3 px-2.5 py-2 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)]">
                          <div className="text-xs text-[var(--color-ink)]">
                            {r.name}
                            <span className="text-[var(--color-ink-muted)] ml-2">
                              {r.relation === '外戚' ? '外戚' : '宗室远支'} · {r.age}岁
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={alreadyAppointedThisTurn}
                            onClick={() => {
                              onAppointKin(officeId, r.id);
                              onClose();
                            }}
                            className="px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 bg-[var(--color-ink)] hover:bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {alreadyAppointedThisTurn ? '本季已授' : '钦点直任'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {effectiveTab === 'punish' && targetOfficial && (
            <div className="space-y-2.5">
              <div className="text-xs text-[var(--color-ink-muted)] mb-2 flex items-center gap-1.5">
                <Gavel className="w-3.5 h-3.5" />
                越法重刑仍须在案弹劾或已移交密档，极刑不可逆，且必入国史史评。
              </div>
              <div className="p-3 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
                <div className="text-xs font-serif font-semibold text-[var(--color-ink)]">嫌迹稽核</div>
                <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                  以下仅汇录风闻、密记、问对短评与纠劾旧案，供圣裁参考；未经按验者不得径作实据。
                </div>
                {scrutinyGroups.length === 0 ? (
                  <div className="text-[11px] text-[var(--color-ink-muted)]">
                    未见可汇录的密记、问对短评或纠劾旧案。
                  </div>
                ) : (
                  scrutinyGroups.map((group) => {
                    const groupOpen = expandedScrutinyGroups[group.kind] ?? true;
                    return (
                      <div key={group.kind} className="border border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-bright)]">
                        <button
                          type="button"
                          onClick={() => setExpandedScrutinyGroups((prev) => ({ ...prev, [group.kind]: !groupOpen }))}
                          className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] text-[var(--color-ink)]"
                        >
                          <span className="font-medium">{group.kind}</span>
                          <span className="text-[var(--color-ink-muted)]">{groupOpen ? '收起' : '展开'}</span>
                        </button>
                        {groupOpen && (
                          <div className="border-t border-[rgba(31,28,24,0.08)] p-2 space-y-1.5 max-h-64 overflow-y-auto">
                            {group.entries.map((entry) => {
                              const entryOpen = expandedScrutinyEntries[entry.id] ?? false;
                              return (
                                <div key={entry.id} className="text-[11px] leading-relaxed">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="text-[var(--color-ink-muted)]">
                                        {entry.title}{entry.status ? ` · ${entry.status}` : ''}
                                      </div>
                                      <div className="text-[var(--color-ink-soft)]">{entry.text}</div>
                                    </div>
                                    {entry.detail && entry.detail.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => setExpandedScrutinyEntries((prev) => ({ ...prev, [entry.id]: !entryOpen }))}
                                        className="shrink-0 text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)]"
                                      >
                                        {entryOpen ? '收起' : '展开'}
                                      </button>
                                    )}
                                  </div>
                                  {entryOpen && entry.detail && (
                                    <div className="mt-1.5 pt-1.5 border-t border-[rgba(31,28,24,0.08)] space-y-1">
                                      {entry.detail.map((row, i) => (
                                        <div key={`${row.label}_${i}`} className="text-[11px] text-[var(--color-ink-soft)]">
                                          <span className="text-[var(--color-ink-muted)]">{row.label}：</span>
                                          <span className="whitespace-pre-line">{row.text}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              {onImpeach && (
                <button
                  type="button"
                  onClick={() => { onImpeach(targetOfficial.id); onClose(); }}
                  className="w-full px-3 py-2 text-xs border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-white transition-colors"
                >
                  付御史台纠劾 · 付三法司按验后再论罪
                </button>
              )}
              {PUNISHMENT_OPTIONS.map((opt) => {
                const heavy = isHeavyPunishment(opt.id);
                const evidence = heavy ? checkHeavyPunishmentEvidence(state, targetOfficial.id) : null;
                const blocked = Boolean(evidence && !evidence.ok);
                const confirming = confirmPunishId === opt.id;
                return (
                  <div
                    key={opt.id}
                    className="p-3.5 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--color-ink)]">
                        {opt.label}
                        <span className="ml-2 text-xs text-[var(--color-ink-muted)]">· 强度：{opt.tier}</span>
                      </div>
                      <div className="text-xs text-[var(--color-ink-soft)] mt-0.5">{opt.desc}</div>
                      {heavy && (
                        <div className={`text-[11px] mt-1 ${blocked ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
                          {blocked ? evidence!.source : `在案凭据：${evidence!.source}`}
                          {confirming && ' · 此刑不可逆，且必入国史史评，请再确认'}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={blocked}
                      onClick={() => {
                        if (heavy && !confirming) { setConfirmPunishId(opt.id); return; }
                        setConfirmPunishId(null);
                        onPunish(targetOfficial.id, opt.id);
                        onClose();
                      }}
                      className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                        blocked
                          ? 'border border-[rgba(31,28,24,0.14)] text-[var(--color-ink-muted)] opacity-50 cursor-not-allowed'
                          : confirming
                          ? 'btn-base btn-danger btn-sm'
                          : opt.danger
                          ? 'border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)]'
                          : 'border border-[rgba(31,28,24,0.22)] text-[var(--color-ink)] hover:bg-[var(--color-paper-muted)]'
                      } transition-colors`}
                    >
                      {blocked ? '缺凭据' : confirming ? '确认执行' : '执行'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
