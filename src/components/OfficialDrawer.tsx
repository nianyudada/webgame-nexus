import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Gavel, UserCheck, X, Crown } from 'lucide-react';
import {
  FACTION_META,
  getAgeStage,
  getQualitativeAmbition,
  getQualitativeLoyalty,
  getQualitativeStat,
} from '../core/data/staticData';
import { getOfficeMeta, isCountySeatOfficeId, PunishmentType } from '../core/engine/simulation';
import { isForbiddenHeirAppointment } from '../core/engine/royalPeerageSystem';
import {
  eligibleCandidatesForOffice,
  hasSeniorExperience,
  getSeniorExperienceSeasons,
  nextLowerGradeCandidates,
} from '../core/engine/nominationSystem';
import { appraisalRank } from '../core/engine/governanceAppraisal';
import { yinNeedsActing } from '../core/engine/yinSystem';
import { isSanshiEligible, vacantSanshiTitle } from '../core/engine/sanshiSystem';
import { getOfficialDossierPortrait } from '../core/data/portraits';
import { Portrait } from './Portrait';
import { getClanName, isConsortClanMember } from '../core/engine/clanSystem';
import { findRecommender, recommendationCreditLabel } from '../core/engine/recommendationCredit';
import { clerkReliabilityLine } from '../core/engine/clerkReliability';
import { playSound } from '../core/utils/sound';
import { centralDutyEvidence, centralDutyEvidenceText } from '../core/engine/dutyDeeds';
import { GameState, Official } from '../core/types/game';
import {
  officeDutyNote, prefectureCivilEffect, prefectureMilitaryEffect, shumiFushiAuditFactor,
  sanshiCounselEffect, isSanshiIncumbent,
} from '../core/engine/officeDutySystem';
import { getOfficialQuestionDoubts } from '../core/engine/dossierView';
import { isHeavyPunishment, checkHeavyPunishmentEvidence } from '../core/engine/heavyPunishmentEvidence';
import { MemoTarget } from '../core/engine/memoNotes';
import { MemoBadge } from './MemoBadge';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { isRotationEligible, ROTATION_BASE_SEASONS } from '../core/engine/rotationSystem';
import { isDeputyShumishiTransferForbidden } from '../core/engine/promotionRules';
import {
  originDetailLabel, originAppointmentCheck, magistrateModeFor, teachingRequiredFor,
} from '../core/engine/officialOrigin';
import { FORBIDDEN_EUNUCH_OFFICES } from '../core/engine/v12Systems';

interface OfficialDrawerProps {
  state: GameState;
  officeId?: string | null;
  officialId?: string | null;
  onClose: () => void;
  onAppoint: (officeId: string, candidateId: string, forceViolation?: boolean) => void;
  onPunish: (officialId: string, action: PunishmentType) => void;
  /** 付御史台纠劾：开三法司会审案 */
  onImpeach?: (officialId: string) => void;
  onSummon: (officialId: string) => void;
  onProposeSanshi?: (officialId: string) => void;
  /** 家族卷宗：点击父/子/兄弟跳转到其卷宗 */
  onInspectOfficial?: (officialId: string) => void;
  /** 2026-12-05 御览备忘角标：纯玩家批注入口 */
  onOpenMemo?: (target: MemoTarget) => void;
}

const PUNISHMENT_OPTIONS: {
  id: PunishmentType;
  label: string;
  tier: string;
  desc: string;
  danger?: boolean;
}[] = [
  { id: 'dock_salary', label: '夺俸两季', tier: '轻', desc: '只损其财，不动其位，用于警告' },
  { id: 'demote', label: '贬官外放', tier: '轻', desc: '保留官身，离京失话语权，日后可复起' },
  { id: 'dismiss', label: '削职为民', tier: '中', desc: '夺一切官身回籍，三年后可起复' },
  { id: 'suspend', label: '停职待勘', tier: '中', desc: '离任受查，立明真实四维与隐案' },
  { id: 'imprison', label: '下狱三法司会审', tier: '重', desc: '涉案派系震动，可查实贪腐' },
  { id: 'exile', label: '流放远恶之地', tier: '重', desc: '多不复起，削弱其派系势力', danger: true },
  { id: 'confiscate', label: '抄没家产入官', tier: '重', desc: '直接补国库银两，但令百官寒心', danger: true },
  { id: 'execute', label: '特旨赐死', tier: '极重', desc: '不经三法司按验：冤狱计数、皇权受损、百官离心；欲依律正刑，请先付御史台纠劾', danger: true },
  { id: 'implicate', label: '特旨株连', tier: '极重', desc: '不经按验而兴大狱：连坐同党、冤狱双倍、朝堂人人自危', danger: true },
];

export const OfficialDrawer: React.FC<OfficialDrawerProps> = ({
  state,
  officeId,
  officialId,
  onClose,
  onAppoint,
  onPunish,
  onImpeach,
  onSummon,
  onProposeSanshi,
  onInspectOfficial,
  onOpenMemo,
}) => {
  useEscapeClose(onClose);
  // 卷宗/任免默认进入现任卷宗；空缺官署自动落到任免遴选，防止空白页
  const [tab, setTab] = useState<'info' | 'appoint' | 'punish'>('info');
  const [showNonXunguiOverride, setShowNonXunguiOverride] = useState(false);
  /** 三公甲：重刑行内二次确认，记录当前待确认的处置 id（不用原生 confirm） */
  const [confirmPunishId, setConfirmPunishId] = useState<PunishmentType | null>(null);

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

  const candidates = useMemo(() => {
    if (!officeMeta) return [];
    if (countySeat) {
      const pool = eligibleCandidatesForOffice(state, countySeat);
      if (!showNonXunguiOverride || !officeMeta.isFrontierMilitary) return pool;
      // 破例显示非勋贵武官：仅放开派系门槛，文武分轨与候补身份仍须合规。
      const extra = Object.values(state.officials).filter((o) =>
        !pool.includes(o) && o.id !== currentHolderId &&
        ['reserve', 'retired', 'demoted'].includes(o.status) &&
        !o.hanlinWaiting && !o.neverReuse &&
        o.faction !== 'eunuch' && o.faction !== 'imperial' && (o.military ?? 0) >= 55);
      return [...pool, ...extra];
    }
    // 在野/致仕/贬谪候补（保留玩家破格权署的手动入口）
    const reservePool = Object.values(state.officials).filter((o) => {
      if (o.id === currentHolderId) return false;
      if (o.status !== 'reserve' && o.status !== 'retired' && o.status !== 'demoted') return false;
      if (o.hanlinWaiting) return false; // 翰林待诏须先在崇文殿拔擢
      if (o.neverReuse) return false;
      if (officeId && isDeputyShumishiTransferForbidden(o, officeId, state)) return false; // 同知禁转武职
      if (officeMeta.isFrontierMilitary) {
        if (!showNonXunguiOverride && o.faction !== 'xungui') return false;
      } else if (officeMeta.lockedFaction && o.faction !== officeMeta.lockedFaction) {
        return false;
      }
      return true;
    });
    // v2.0：补列在任「下一迁」官，与荐举折同口径（枢密使只取边境经略使/京畿防御使）。
    // nextLowerGradeCandidates 已过滤考等、文武分轨、祖制红线，且不消费 RNG。
    const lowerPool = officeId && !officeId.startsWith('county:')
      ? nextLowerGradeCandidates(state, officeId, false).filter((o) => o.id !== currentHolderId)
      : [];
    const seen = new Set<string>();
    return [...reservePool, ...lowerPool]
      .filter((o) => {
        if (seen.has(o.id)) return false;
        seen.add(o.id);
        return true;
      })
      // v2.3.3：考课优先——先按考等档位，再按立场偏好与声望
      .sort((a, b) => {
        const rankGap = appraisalRank(b) - appraisalRank(a);
        if (rankGap !== 0) return rankGap;
        const aPref = officeMeta.preferredFactions.includes(a.faction) ? 1 : 0;
        const bPref = officeMeta.preferredFactions.includes(b.faction) ? 1 : 0;
        if (aPref !== bPref) return bPref - aPref;
        return b.prestige - a.prestige;
      });
  }, [officeMeta, state, countySeat, currentHolderId, showNonXunguiOverride, officeId]);

  const dossierPortraitSrc = targetOfficial
    ? getOfficialDossierPortrait({
        officeId: targetOfficial.officeId,
        officeLabel: targetOfficial.officeLabel,
        honoraryTitle: targetOfficial.honoraryTitle,
        countyType: countyForSeat?.type,
      })
    : officeId
    ? getOfficialDossierPortrait({
        officeId,
        officeLabel: officeMeta?.label,
        countyType: countyForSeat?.type,
      })
    : null;
  const dossierOfficeLabel =
    targetOfficial?.officeLabel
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
                ? `${FACTION_META[targetOfficial.faction].name} · ${originDetailLabel(targetOfficial)} · ${targetOfficial.officeLabel}`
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
                        : targetOfficial.honoraryTitle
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
                    贬黜与刑处置
                  </button>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
              {effectiveTab === 'info' && targetOfficial && (
                <div className="space-y-5">
                  {/* 三公荣养卷宗：升任辞、原职、俸禄、起复条件 */}
              {targetOfficial.honoraryTitle && (() => {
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
              <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)]">
                <div className="flex items-baseline justify-between mb-2">
                  <span className="font-serif text-xl font-bold text-[var(--color-ink)]">{targetOfficial.name}</span>
                  <span className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                    {targetOfficial.age}岁（{getAgeStage(targetOfficial.age)}） · 本任 {targetOfficial.tenureSeasons} 季
                  </span>
                </div>
                {isRotationEligible(state, targetOfficial) && (
                  <div className="mb-3">
                    <div className="flex items-center justify-between text-[11px] text-[var(--color-ink-muted)] mb-1">
                      <span>地方任期（三年一迁）</span>
                      <span className="font-mono tabular-nums">
                        {(targetOfficial.rotationExemptUntil ?? 0) > state.turn
                          ? `战事暂缓至第${targetOfficial.rotationExemptUntil}季`
                          : `${Math.min(targetOfficial.tenureSeasons, ROTATION_BASE_SEASONS)}/${ROTATION_BASE_SEASONS} 季${targetOfficial.rotationRetainedOnce ? ' · 已留任再考' : ''}`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[rgba(31,28,24,0.08)] rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-[var(--color-cinnabar)]"
                        style={{ width: `${Math.min(100, (targetOfficial.tenureSeasons / ROTATION_BASE_SEASONS) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="text-xs text-[var(--color-ink-soft)] flex flex-wrap gap-x-2 gap-y-1 mb-3">
                  <span title={targetOfficial.faction === 'imperial' ? '皇权派兼收宗室本支与皇帝亲信；国姓者出自宗室，非国姓者为亲信恩荫或举荐。' : undefined}>
                    派系：{FACTION_META[targetOfficial.faction].name}
                  </span>
                  <span>·</span>
                  <span title={targetOfficial.faction === 'imperial' && !targetOfficial.name.startsWith(state.emperor.surname) ? '皇帝亲信，非宗室本支。' : undefined}>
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
                {officeDutyNote(officeId ?? targetOfficial.officeId, targetOfficial.officeLabel) && (
                  <div className="mt-2 text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                    本朝职掌：{officeDutyNote(officeId ?? targetOfficial.officeId, targetOfficial.officeLabel)}
                  </div>
                )}
                {(() => {
                  // v2.3：府州文/武职与同知枢密院事卷宗显示本任成效的中文定性说明，不暴露公式与内部 ID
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
                {targetOfficial.careerHistory && targetOfficial.careerHistory.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[rgba(31,28,24,0.08)]">
                    <div className="text-[11px] text-[var(--color-ink-muted)] mb-1.5">历任履历（铨选资历以高级任职累计季数计）</div>
                    <div className="flex flex-wrap gap-1.5">
                      {targetOfficial.careerHistory.slice().reverse().map((r, i) => (
                        <span key={i} className="text-[11px] px-2 py-0.5 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.12)] text-[var(--color-ink-soft)]">
                          {r.acting ? '权' : ''}{r.officeLabel} · {r.seasons}季
                        </span>
                      ))}
                    </div>
                  </div>
                )}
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
                  const hasKin = Boolean(father) || children.length > 0 || siblings.length > 0;
                  const kinNode = (kin: Official) => {
                    // 族诛连坐者：状态与亲等后果在族谱中醒目标出
                    const implicated = kin.officeLabel?.includes('族诛');
                    const label = implicated ? (
                      <>
                        <span className="font-semibold">{kin.name}</span>
                        <span className="text-[var(--color-cinnabar)]">（{kin.officeLabel}）</span>
                      </>
                    ) : (
                      <>{kin.name}（{kin.officeLabel}）</>
                    );
                    return onInspectOfficial ? (
                      <button
                        key={kin.id}
                        type="button"
                        onClick={() => onInspectOfficial(kin.id)}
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
                          {children.length > 0 && (
                            <div className="flex flex-wrap items-center gap-x-2">
                              <span>子：</span>{children.map(kinNode)}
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
                  </div>
                </div>
              </div>
            </div>
          )}

          {effectiveTab === 'appoint' && officeId && officeMeta && (
            <div className="space-y-4">
              {countySeat && (
                <div className="p-3.5 bg-[rgba(43,91,78,0.06)] border border-[rgba(43,91,78,0.3)] text-xs text-[var(--color-ink-soft)]">
                  县职既可由本道、府州按季荐举后朱批，亦可由陛下于此自候补、致仕、贬后复起者中简授。两途皆需圣裁，县况与官员卷宗同步写回。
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
                  此刻无合此职的候补（文职可赴崇文殿查看翰林院官员池，或待下轮科举/荫补/起复；武职见枢密院武英院候补名录）。
                </div>
              ) : (
                <div className="space-y-2.5">
                  {candidates.map((cand) => {
                    const isBreakRule = !officeMeta.preferredFactions.includes(cand.faction);
                    const isFrontierViolation = officeMeta.isFrontierMilitary && cand.faction !== 'xungui';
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
                    return (
                      <div
                        key={cand.id}
                        className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm">
                            <span className="font-serif font-bold text-[var(--color-ink)]">{cand.name}</span>
                            <span className="text-xs text-[var(--color-ink-muted)]">
                              {FACTION_META[cand.faction].name} · {originDetailLabel(cand)} · {cand.age}岁
                              {cand.status === 'retired' ? ' · 致仕起复'
                                : cand.status === 'demoted' ? ' · 贬后复起'
                                : cand.status === 'active' && cand.officeLabel ? ` · 在任${cand.officeLabel}` : ''}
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
                              祖制红线：{heirForbidden
                                ? '在册皇太子不得任此类实兵权职，破格亦不可授'
                                : '后族不得掌此职，破格亦不可授'}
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
                          disabled={alreadyAppointedThisTurn || heirForbidden || consortForbidden || originBlocked}
                          title={originBlocked ? originCheck?.reason
                            : heirForbidden ? '祖制：储君不得任实兵权职'
                            : consortForbidden ? '祖制：后族不得掌此职'
                            : alreadyAppointedThisTurn ? '此官职本季已下敕命，须待来季方可再换人'
                            : undefined}
                          onClick={() => {
                            onAppoint(officeId, cand.id, isFrontierViolation);
                            onClose();
                          }}
                          className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                            isFrontierViolation
                              ? 'bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]'
                              : 'bg-[var(--color-ink)] hover:bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] transition-colors'
                          }`}
                        >
                          {originBlocked ? '出身不合' : heirForbidden || consortForbidden ? '祖制禁任' : alreadyAppointedThisTurn ? '本季已授' : actingNeeded ? '权署' : '授任'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'punish' && targetOfficial && (
            <div className="space-y-2.5">
              <div className="text-xs text-[var(--color-ink-muted)] mb-2 flex items-center gap-1.5">
                <Gavel className="w-3.5 h-3.5" />
                极刑不可逆，且必入国史史评。欲使诛罚有名，宜先付法司按验。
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
