/**
 * 朝仪弹窗（2026-11-21 新增）
 *  - SummonDialogueModal：召见/述职问对的对话弹窗（逐条"上问—回奏"）
 *  - GrandCourtReminderModal：次年春大朝会太监催请提醒（结算属第四季，朝会在春，独立弹窗）
 */
import React, { useEffect } from 'react';
import { X, ScrollText, Baby, AlertTriangle, ArrowRight, Check, Stamp, FileText } from 'lucide-react';
import { formatYear } from '../core/utils/chrono';
import { formatGrain, formatSignedGrain, formatSignedSilver, formatSilver, isTreasuryDeficit, treasuryDeficitAmount } from '../core/engine/economyScale';
import { stripPersonalityAside } from '../core/engine/summonDialogue';
import { getOfficePortrait, getLocalOfficePortrait, getJingjiPortrait } from '../core/data/portraits';
import { Portrait } from './Portrait';
import {
  GameState, HallId, SummonDialogueExchange,
} from '../core/types/game';
import { buildSeasonChecklist, CHECKLIST_IDS, ChecklistItem, ChecklistTone } from '../core/engine/seasonChecklist';
import { useEscapeClose } from '../hooks/useEscapeClose';

interface SummonDialogueModalProps {
  title: string;
  subtitle?: string;
  portrait?: string;
  dialogue: SummonDialogueExchange[];
  extraLine?: string;
  onClose: () => void;
}

/** 召见/问对奏对弹窗：逐条展示上问与回奏 */
export function SummonDialogueModal({
  title, subtitle, portrait, dialogue, extraLine, onClose,
}: SummonDialogueModalProps) {
  useEscapeClose(onClose);

  return (
    <div className="modal-backdrop z-[80]" onClick={onClose}>
      <div
        className="modal-shell max-w-2xl paper-texture"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0 items-start">
          <div className="flex gap-3 min-w-0">
            {portrait && (
              <Portrait src={portrait} alt={`${title}像`} size="sm" />
            )}
            <div className="min-w-0">
              <div className="font-serif text-lg font-bold text-[var(--color-ink)]">{title}</div>
              {subtitle && <div className="text-xs text-[var(--color-ink-muted)] mt-0.5">{subtitle}</div>}
              <div className="text-[11px] text-[var(--color-ink-muted)] mt-1 flex items-center gap-1"><ScrollText className="w-3 h-3" /> 奏对实录</div>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="btn-base btn-ghost p-2 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 md:p-6 space-y-4 overflow-y-auto flex-1">
          {dialogue.length === 0 && (
            <p className="text-sm text-[var(--color-ink-muted)]">（本次无奏对记录）</p>
          )}
          {dialogue.map((d, i) => (
            <div key={i} className="space-y-2">
              <div className="inline-block px-3 py-1.5 bg-[var(--color-ink)] text-[var(--color-paper-bright)] text-xs font-serif">
                上问：{d.questionLabel}{d.targetName ? `（${d.targetName}）` : ''}
              </div>
              <div className="text-sm text-[var(--color-ink-soft)] leading-relaxed bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] p-3 md:p-4">
                {stripPersonalityAside(d.answer)}
              </div>
            </div>
          ))}
          {extraLine && (
            <div className="text-xs text-[var(--color-indigo-ink)] border-t border-[rgba(31,28,24,0.12)] pt-3 leading-relaxed">
              {extraLine}
            </div>
          )}
        </div>

        <div className="flex justify-end px-4 md:px-6 py-3 border-t border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-bright)] shrink-0">
          <button type="button" onClick={onClose} className="btn-base btn-secondary btn-md">
            辞出
          </button>
        </div>
      </div>
    </div>
  );
}

interface GrandCourtReminderModalProps {
  year: number;
  onProceed: () => void;
}

/** 次年春大朝会提醒弹窗：入内内侍省都知来催请移驾（结算属第四季，朝会属次年春，故独立弹窗） */
export function GrandCourtReminderModal({ year, onProceed }: GrandCourtReminderModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') onProceed(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onProceed]);

  return (
    <div className="modal-backdrop z-[90] p-3 md:p-6">
      <div className="modal-shell max-w-lg paper-texture">
        <div className="px-5 py-3.5 border-b border-[rgba(200,162,90,0.45)] lacquer-header-band">
          <div className="font-serif text-base font-bold tracking-wider text-[var(--color-gold-bright)]">入内内侍省都知 · 奏请临朝</div>
          <div className="text-[11px] text-[var(--color-ivory-muted)] mt-0.5">第 {year} 年 · 新春</div>
        </div>
        <div className="p-6 flex gap-4 items-start">
          <Portrait src={getOfficePortrait('bingbi_taijian')} alt="内侍都知" size="lg" />
          <div className="flex-1">
            <div className="text-xs text-[var(--color-ochre)] font-serif font-semibold mb-2">入内内侍省都知 跪奏：</div>
            <p className="font-serif text-sm text-[var(--color-ink)] leading-loose">
              「陛下，新岁肇启，去岁岁政已毕。百官齐集宣政殿，恭请陛下移驾临朝，听六部述职、议定新岁大计。」
            </p>
          </div>
        </div>
        <div className="flex justify-end px-5 py-3.5 border-t border-[rgba(138,108,62,0.24)] bg-[var(--color-paper)]/65">
          <button
            type="button"
            onClick={onProceed}
            className="btn-base btn-primary btn-md"
          >
            移驾宣政殿 · 临朝
          </button>
        </div>
      </div>
    </div>
  );
}

interface SeasonSettlementModalProps {
  /** 结算前状态：玩家本季操作所在状态（季度初） */
  state: GameState;
  /** 已由 advanceSeason 算出但尚未提交的下一状态 */
  next: GameState;
  onConfirm: () => void;
  onCancel: () => void;
  /** 季末钦定皇嗣名：确认换季前须先落实，避免结算与谱牒出现"赵某"占位 */
  onNameRoyal: (royalId: string, name: string) => void;
  /** 确认换季后是否接着开次年春大朝会：把都知催请并入本框，不再单独弹窗 */
  nextGrandCourt?: boolean;
  /** 都知条陈：是否强制逐项打勾（跳过剧本者前三年） */
  checklistMandatory?: boolean;
  /** 都知条陈：本季已阅项 id */
  checklistReadIds?: string[];
  /** 都知条陈：点开某项打勾 */
  onToggleChecklist?: (id: string) => void;
  /** 都知条陈：点击「去哪看」跳转对应殿 */
  onGoHall?: (hall: HallId) => void;
}

const SEASON_STYLE: Record<
  GameState['season'],
  {
    epithet: string;
    sealClass: string;
    topRuleClass: string;
    accentTextClass: string;
  }
> = {
  春: {
    epithet: '阳和启蛰',
    sealClass: 'bg-gradient-to-b from-[#35705F] to-[#244E42] border-[rgba(226,194,126,0.72)] text-[var(--color-ivory)]',
    topRuleClass: 'border-t-[#2A5B4E]',
    accentTextClass: 'text-[#8EC0AC]',
  },
  夏: {
    epithet: '朱明盛暑',
    sealClass: 'bg-gradient-to-b from-[#B53334] to-[#8A1E1F] border-[rgba(226,194,126,0.72)] text-[var(--color-ivory)]',
    topRuleClass: 'border-t-[#A12A2B]',
    accentTextClass: 'text-[#E3A08D]',
  },
  秋: {
    epithet: '素商岁成',
    sealClass: 'bg-gradient-to-b from-[#B0722A] to-[#82521B] border-[rgba(226,194,126,0.72)] text-[var(--color-ivory)]',
    topRuleClass: 'border-t-[#9A6324]',
    accentTextClass: 'text-[#E5C682]',
  },
  冬: {
    epithet: '玄英岁暮',
    sealClass: 'bg-gradient-to-b from-[#3B526E] to-[#253447] border-[rgba(226,194,126,0.72)] text-[var(--color-ivory)]',
    topRuleClass: 'border-t-[#2C3E55]',
    accentTextClass: 'text-[#A8BDD6]',
  },
};

/**
 * 统一季度结算框：季末唯一入口。
 * 先展示刚结束一季的收支、民心与待办，并把大朝会催请整合在框内；
 * 玩家确认后才提交换季，避免结算框与太监催请弹窗叠成多层提醒。
 */
export function SeasonSettlementModal({ state, next, onConfirm, onCancel, onNameRoyal, nextGrandCourt, checklistMandatory, checklistReadIds, onToggleChecklist, onGoHall }: SeasonSettlementModalProps) {
  useEscapeClose(onCancel);
  const checklistItems = buildSeasonChecklist(next);
  const checklistRead = checklistReadIds ?? [];
  const checklistAllRead = CHECKLIST_IDS.every((id) => checklistRead.includes(id));
  const pendingMemorials = next.memorials.filter((m) => !m.resolved).length;
  const newMemorials = next.memorials.filter(
    (m) => !state.memorials.some((old) => old.id === m.id)
  ).length;
  const debateCount = (next.courtDebate && !next.courtDebate.resolved ? 1 : 0) + (next.pendingDebates?.length ?? 0);
  const auditCount = next.currentAudits?.length ?? 0;
  // 2026-12-09：民心属隐性状态，季末只报倾向不露数值。
  const moraleTrend = (n: number) => n >= 8 ? '大振' : n >= 3 ? '稍安' : n <= -8 ? '大扰' : n <= -3 ? '浮动' : '如常';
  const moraleLabel = moraleTrend(next.nationalMorale - state.nationalMorale);
  const moraleStampClass =
    moraleLabel === '大振'
      ? 'text-[var(--color-jade)] border-[var(--color-jade)] bg-[#EFF6F2]'
      : moraleLabel === '稍安'
        ? 'text-[#2D6253] border-[#4B7E6F] bg-[#F3F8F5]'
        : moraleLabel === '大扰'
          ? 'text-[var(--color-cinnabar)] border-[var(--color-cinnabar)] bg-[#FCF1EF]'
          : moraleLabel === '浮动'
            ? 'text-[var(--color-ochre)] border-[var(--color-ochre)] bg-[#FAF3E6]'
            : 'text-[var(--color-ink-soft)] border-[rgba(138,108,62,0.52)] bg-[#F7F1E6]';

  const treasuryDelta = next.treasury - state.treasury;
  const grainDelta = next.grain - state.grain;
  const treasuryDeltaTone =
    treasuryDelta > 0 ? 'text-[var(--color-jade)]' : treasuryDelta < 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]';
  const grainDeltaTone =
    grainDelta > 0 ? 'text-[var(--color-jade)]' : grainDelta < 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]';

  const namingQueue = next.pendingRoyalNaming ?? [];
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  // 结算时新急报以 state.turn（结算季）记录：turn 严格等于结算季者即本季新增
  const urgentIntelCount = (next.intelligence?.surveillanceLog ?? []).filter((l) => l.urgent && l.turn === state.turn).length;
  const seasonMeta = SEASON_STYLE[state.season];
  const nextSeasonMeta = SEASON_STYLE[next.season];
  const canConfirm = namingQueue.length === 0 && !(checklistMandatory === true && !checklistAllRead);

  return (
    <div className="modal-backdrop z-[95] p-3 md:p-6">
      <div
        className={`modal-shell max-w-5xl max-h-[90vh] relative border-[rgba(176,138,74,0.62)] border-t-[3px] ${seasonMeta.topRuleClass}`}
        role="dialog"
        aria-modal="true"
      >
        {/* 四隅鎏金折角装裱（纯装饰，不遮挡交互） */}
        <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-3 h-3 border-t border-l border-[rgba(229,198,130,0.65)] z-20" />
        <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-3 h-3 border-t border-r border-[rgba(229,198,130,0.65)] z-20" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 w-3 h-3 border-b border-l border-[rgba(154,118,62,0.55)] z-20" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 w-3 h-3 border-b border-r border-[rgba(154,118,62,0.55)] z-20" />

        {/* 顶栏：玄漆描金御案横额 + 岁时朱印与季序流转 */}
        <div className="shrink-0 relative px-5 sm:px-6 py-4 border-b border-[rgba(200,162,90,0.52)] lacquer-header-band flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-12 h-12 shrink-0 flex items-center justify-center border font-serif text-xl font-bold tracking-wider select-none shadow-[inset_0_0_0_1px_rgba(32,20,12,0.45),0_3px_10px_rgba(12,8,5,0.42)] ${
                nextGrandCourt ? 'seal-stamp-imperial' : seasonMeta.sealClass
              }`}
              title={nextGrandCourt ? '岁末临朝' : `${state.season}季结算`}
            >
              {nextGrandCourt ? '岁' : state.season}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h2 className="font-serif text-lg sm:text-[19px] font-bold tracking-[0.14em] text-[var(--color-gold-bright)] leading-snug">
                  {nextGrandCourt ? '岁末御览 · 恭请临朝' : '季末御览 · 岁政总结'}
                </h2>
                <span className={`text-[11px] font-serif tracking-[0.16em] ${seasonMeta.accentTextClass}`}>
                  {nextGrandCourt ? '新岁肇启' : seasonMeta.epithet}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--color-ivory-muted)] mt-1">
                <span>
                  {state.emperor.eraName}{formatYear(state.year)}{state.season}之政已毕
                </span>
                <ArrowRight className="w-3 h-3 text-[var(--color-gold)] shrink-0" />
                <span className="text-[var(--color-ivory)] font-medium">
                  {next.emperor.eraName}{formatYear(next.year)}{next.season}
                </span>
                <span className="text-[rgba(229,198,130,0.75)] tabular-nums">· 第 {next.turn} 季</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 ml-auto">
            {/* 四季更迭简额 */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 border border-[rgba(200,162,90,0.38)] bg-[#231B15]/85">
              <span className="font-serif text-xs tracking-widest text-[var(--color-ivory-muted)]">{state.season}</span>
              <span className="h-px w-4 bg-gradient-to-r from-[rgba(200,162,90,0.45)] to-[var(--color-gold-bright)]" />
              <span className={`font-serif text-xs font-bold tracking-widest ${nextSeasonMeta.accentTextClass}`}>{next.season}</span>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="暂不换季"
              className="p-1.5 border border-transparent hover:border-[rgba(200,162,90,0.38)] text-[var(--color-ivory-muted)] hover:text-[var(--color-gold-bright)] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 左右双卷：左栏度支账册与政况、右栏都知条陈点阅与本季要务（纯素不透明宣纸正文） */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* 左卷：本季度支总账与四方政况 */}
          <div className="lg:w-[44%] lg:shrink-0 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-[rgba(154,122,68,0.3)] bg-[#F7F1E5] lg:overflow-y-auto space-y-4">
            {/* 急报置顶（如有） */}
            {next.phase === 'ENDGAME' && (
              <section data-zone="alert" className="zone-section zone-alert">
                <header className="zone-header py-2 px-3.5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[var(--color-cinnabar)] shrink-0" />
                    <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-cinnabar)]">本纪将终</h3>
                  </div>
                  <span className="seal-stamp px-1.5 py-0.5 text-[10px] font-bold leading-none">终局</span>
                </header>
                <div className="px-3.5 py-2.5 text-xs text-[var(--color-cinnabar)] leading-relaxed">
                  本季换季将触发结局，确认签押后即可恭览结局卷宗。
                </div>
              </section>
            )}

            {urgentIntelCount > 0 && (
              <section data-zone="alert" className="zone-section zone-alert">
                <header className="zone-header py-2 px-3.5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[var(--color-cinnabar)] shrink-0" />
                    <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-cinnabar)]">皇城司急递</h3>
                  </div>
                  <span className="seal-stamp px-1.5 py-0.5 text-[10px] font-bold leading-none">急报</span>
                </header>
                <div className="px-3.5 py-2.5 text-xs text-[var(--color-cinnabar)] leading-relaxed">
                  本季新呈 <strong className="font-mono tabular-nums">{urgentIntelCount}</strong> 条急报（灾情／边情），已置密档卷首，请移步皇城司御览。
                </div>
              </section>
            )}

            {/* 本季度支账册 */}
            <section data-zone="metrics" className="zone-section zone-metrics">
              <header className="zone-header py-2 px-3.5">
                <div className="flex items-center gap-2">
                  <ScrollText className="w-4 h-4 text-[var(--color-ochre)] shrink-0" />
                  <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-ink)]">本季度支账册</h3>
                </div>
                <span className="text-[11px] font-serif text-[var(--color-ink-muted)] tracking-wider">银两 · 粮石</span>
              </header>

              <div className="p-3.5 space-y-2.5">
                {/* 净增减双主牌 */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="metric-card p-3">
                    <div className="text-[11px] text-[var(--color-ink-muted)]">府库增减</div>
                    <div className={`font-mono tabular-nums text-[17px] font-bold mt-1 leading-tight ${treasuryDeltaTone}`}>
                      {formatSignedSilver(treasuryDelta)}
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t border-[rgba(154,122,68,0.16)] space-y-0.5 text-[10px] text-[var(--color-ink-muted)]">
                      <div>结余 <span className="font-mono tabular-nums text-[var(--color-ink-soft)]">{formatSilver(next.treasury)}</span></div>
                      {isTreasuryDeficit(next) && (
                        <div className="text-[var(--color-cinnabar)] font-medium">亏空 {formatSilver(treasuryDeficitAmount(next))}</div>
                      )}
                      {(next.stipendArrears ?? 0) > 0 && (
                        <div>宗室欠禄 {formatSilver(next.stipendArrears!)}</div>
                      )}
                      {(next.officialSalaryArrears ?? 0) > 0 && (
                        <div className="text-[var(--color-cinnabar)] font-medium">官俸积欠 {formatSilver(next.officialSalaryArrears!)}</div>
                      )}
                    </div>
                  </div>

                  <div className="metric-card p-3">
                    <div className="text-[11px] text-[var(--color-ink-muted)]">仓廪增减</div>
                    <div className={`font-mono tabular-nums text-[17px] font-bold mt-1 leading-tight ${grainDeltaTone}`}>
                      {formatSignedGrain(grainDelta)}
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t border-[rgba(154,122,68,0.16)] text-[10px] text-[var(--color-ink-muted)]">
                      结余 <span className="font-mono tabular-nums text-[var(--color-ink-soft)]">{formatGrain(next.grain)}</span>
                    </div>
                  </div>
                </div>

                {/* 收支细目 */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 border border-[rgba(154,122,68,0.22)] bg-[#FCF9F2]">
                    <div className="text-[11px] text-[var(--color-ink-muted)]">本季国库进项</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-0.5">
                      {formatSilver(next.lastSeasonRevenue)}
                    </div>
                  </div>
                  <div className="p-2.5 border border-[rgba(154,122,68,0.22)] bg-[#FCF9F2]">
                    <div className="text-[11px] text-[var(--color-ink-muted)]">加税入库</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-0.5">
                      {formatSilver(next.lastSeasonAdditionalTaxRevenue ?? 0)}
                    </div>
                    <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">已含于进项</div>
                  </div>
                  <div className="p-2.5 border border-[rgba(154,122,68,0.22)] bg-[#FCF9F2]">
                    <div className="text-[11px] text-[var(--color-ink-muted)]">本季田赋征粮</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-0.5">
                      {formatGrain(next.lastSeasonGrainRevenue ?? 0)}
                    </div>
                    {(next.lastSeasonOfficialSalaryGrain ?? 0) > 0 && (
                      <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">
                        禄米折俸支 {formatGrain(next.lastSeasonOfficialSalaryGrain!)}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 border border-[rgba(154,122,68,0.22)] bg-[#FCF9F2]">
                    <div className="text-[11px] text-[var(--color-ink-muted)]">本季支出</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-0.5">
                      {formatSilver(next.lastSeasonExpense)}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 民心走势与下季朝政待办 */}
            <section data-zone="display" className="zone-section zone-display">
              <header className="zone-header py-2 px-3.5">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[var(--color-ochre)] shrink-0" />
                  <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-ink)]">民心与朝政案头</h3>
                </div>
                <span className="text-[11px] font-serif text-[var(--color-ink-muted)] tracking-wider">启季要略</span>
              </header>

              <div className="p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[rgba(154,122,68,0.2)]">
                  <div>
                    <div className="text-xs font-serif font-semibold text-[var(--color-ink)]">本季民心走势</div>
                    <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">依天下赋役灾荒大势拟判</div>
                  </div>
                  <span className={`px-2.5 py-1 border font-serif text-sm font-bold tracking-[0.18em] leading-none shrink-0 ${moraleStampClass}`}>
                    {moraleLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs tabular-nums">
                  <div className="flex items-center justify-between border-b border-dotted border-[rgba(154,122,68,0.28)] pb-1.5">
                    <span className="text-[var(--color-ink-muted)]">新递奏折</span>
                    <strong className={`font-mono ${newMemorials > 0 ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink-muted)]'}`}>{newMemorials} 封</strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-dotted border-[rgba(154,122,68,0.28)] pb-1.5">
                    <span className="text-[var(--color-ink-muted)]">待批奏折</span>
                    <strong className={`font-mono ${pendingMemorials > 0 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'}`}>{pendingMemorials} 封</strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-dotted border-[rgba(154,122,68,0.28)] pb-1.5">
                    <span className="text-[var(--color-ink-muted)]">待决廷议</span>
                    <strong className={`font-mono ${debateCount > 0 ? 'text-[var(--color-ochre)]' : 'text-[var(--color-ink-muted)]'}`}>{debateCount} 件</strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-dotted border-[rgba(154,122,68,0.28)] pb-1.5">
                    <span className="text-[var(--color-ink-muted)]">澄闻殿述职</span>
                    <strong className={`font-mono ${auditCount > 0 ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink-muted)]'}`}>{auditCount} 人</strong>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* 右卷：都知条陈点阅与本季要务 */}
          <div className="flex-1 min-w-0 p-4 sm:p-5 lg:overflow-y-auto space-y-4 bg-[#FFFDF9]">
            {/* 天家添丁置顶（强制钦定） */}
            {namingQueue.length > 0 && (
              <section data-zone="alert" className="zone-section zone-alert">
                <header className="zone-header py-2.5 px-4">
                  <div className="flex items-center gap-2">
                    <Baby className="w-4 h-4 text-[var(--color-cinnabar)] shrink-0" />
                    <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-cinnabar)]">天家添丁 · 钦定御名</h3>
                  </div>
                  <span className="seal-stamp px-1.5 py-0.5 text-[10px] font-bold leading-none">待钦定 {namingQueue.length}</span>
                </header>
                <div className="p-4 space-y-3">
                  <p className="text-xs text-[var(--color-ink-soft)] leading-relaxed border-l-2 border-[rgba(161,42,43,0.45)] pl-2.5">
                    {eunuch}叩贺：本季新生 {namingQueue.length} 位皇嗣。宗正寺已拟三名，须先钦定，方可换季入玉牒。
                  </p>
                  {namingQueue.map((entry) => {
                    const isPrince = entry.relation === '皇子';
                    return (
                      <div key={entry.id} className="border-t border-[rgba(161,42,43,0.18)] pt-2.5">
                        <div className="text-xs font-serif text-[var(--color-ink-soft)] mb-2">
                          {entry.motherName ? `${entry.motherName}所出` : '后宫所出'} · {isPrince ? '皇子' : '皇女'}
                          {isPrince ? ` · 字辈「${state.generationName?.heirGenerationChar ?? '承'}」` : ' · 不设字辈'}
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                          {(entry.candidates ?? []).map((name, i) => (
                            <button
                              key={name}
                              type="button"
                              onClick={() => onNameRoyal(entry.id, name)}
                              className="group py-2.5 px-2 border border-[rgba(154,118,62,0.42)] border-t-2 border-t-[var(--color-cinnabar)] bg-[#FCF9F2] hover:bg-[var(--color-cinnabar)] hover:border-[var(--color-cinnabar-dark)] transition-colors text-center shadow-[0_2px_6px_rgba(27,22,19,0.06)]"
                            >
                              <div className="text-[10px] text-[var(--color-ink-muted)] group-hover:text-[rgba(246,240,228,0.85)] tracking-widest">
                                {['上', '中', '下'][i] ?? '次'}拟
                              </div>
                              <div className="font-serif text-base font-bold tracking-[0.22em] text-[var(--color-ink)] group-hover:text-[var(--color-ivory)] mt-0.5 pl-[0.22em]">
                                {name}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 次年春大朝会催请并入结算框：一处御览即知换季后须临朝 */}
            {nextGrandCourt && (
              <section data-zone="action" className="zone-section border-[rgba(154,118,62,0.52)] border-t-2 border-t-[var(--color-gold)]">
                <header className="zone-header py-2.5 px-4">
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-ink)]">岁首大朝 · 都知奏请</h3>
                  </div>
                  <span className="text-[11px] font-serif text-[var(--color-ochre)] tracking-wider">新岁仪轨</span>
                </header>
                <div className="flex items-stretch">
                  <div className="person-card-portrait-pane py-2.5 px-2.5">
                    <Portrait src={getOfficePortrait('bingbi_taijian')} alt="内侍都知" size="sm" />
                  </div>
                  <div className="flex-1 min-w-0 p-3.5 bg-[#FCF9F2] flex flex-col justify-center">
                    <div className="text-[11px] font-serif font-semibold text-[var(--color-ochre)] mb-1">入内内侍省都知 · 跪奏</div>
                    <p className="font-serif text-xs text-[var(--color-ink)] leading-loose">
                      「陛下，新岁肇启，去岁岁政已毕。确认换季后，百官齐集宣政殿，恭请陛下移驾临朝，听六部述职、议定新岁大计。」
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* 都知条陈：财/民/灾/党/边五项必看清单 */}
            <section data-zone="action" className="zone-section zone-action">
              <header className="zone-header py-2.5 px-4">
                <div className="flex items-center gap-2">
                  <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-ink)]">入内内侍省都知 · 条陈五事</h3>
                </div>
                <span
                  className={`px-2 py-0.5 border font-serif text-[11px] font-semibold leading-none tabular-nums ${
                    checklistAllRead
                      ? 'text-[var(--color-jade)] border-[var(--color-jade)] bg-[#EFF6F2]'
                      : 'text-[var(--color-cinnabar)] border-[rgba(161,42,43,0.48)] bg-[#FCF1EF]'
                  }`}
                >
                  已阅 {checklistRead.length} / 5
                </span>
              </header>

              {/* 绢本画龛呈奏 */}
              <div className="flex items-stretch border-b border-[rgba(154,122,68,0.22)]">
                <div className="person-card-portrait-pane py-2.5 px-2.5">
                  <Portrait src={getOfficePortrait('bingbi_taijian')} alt="内侍都知" size="sm" />
                </div>
                <div className="flex-1 min-w-0 px-3.5 py-3 bg-[#FCF9F2] flex flex-col justify-center">
                  <p className="font-serif text-xs text-[var(--color-ink)] leading-relaxed">
                    「陛下，今日有五事须过目：财、民、灾、党、边。臣逐条陈之，陛下阅过再签押不迟。」
                  </p>
                </div>
              </div>

              {/* 奏目五条 */}
              <div className="divide-y divide-[rgba(154,122,68,0.18)]">
                {checklistItems.map((item) => {
                  const read = checklistRead.includes(item.id);
                  const toneClass: Record<ChecklistTone, string> = {
                    安: 'text-[var(--color-jade)] border-[rgba(42,91,78,0.58)] bg-[#EFF6F2]',
                    留意: 'text-[var(--color-ochre)] border-[rgba(154,99,36,0.58)] bg-[#FAF3E6]',
                    危: 'text-[var(--color-cinnabar)] border-[rgba(161,42,43,0.65)] bg-[#FCF1EF]',
                  };
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (!read) onToggleChecklist?.(item.id);
                        else onGoHall?.(item.hall);
                      }}
                      className={`w-full text-left flex items-center gap-2.5 px-4 py-2.5 text-xs transition-colors ${
                        read
                          ? 'bg-[#FFFDF9] hover:bg-[#F5EFE2]'
                          : 'bg-[#FCF8F0] hover:bg-[#F3EBD9]'
                      }`}
                    >
                      <span className={`min-w-9 text-center border px-1 py-0.5 font-serif text-[11px] font-semibold leading-none shrink-0 ${toneClass[item.tone]}`}>
                        {item.tone}
                      </span>
                      <span className="font-serif font-bold text-[var(--color-ink)] shrink-0 tracking-wider">{item.label}</span>
                      <span className="flex-1 text-[var(--color-ink-soft)] leading-snug">{item.current}</span>
                      {read ? (
                        <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 border border-[rgba(42,91,78,0.45)] bg-[#EFF6F2] text-[var(--color-jade)] text-[11px] font-serif leading-none">
                          <Check className="w-3 h-3" />
                          已阅
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 border border-[rgba(161,42,43,0.52)] text-[var(--color-cinnabar)] text-[11px] font-serif leading-none">
                          ○ 点阅
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {checklistMandatory && !checklistAllRead && (
                <div className="px-4 py-2.5 border-t border-[rgba(161,42,43,0.22)] bg-[#FCF4F2] text-[11px] text-[var(--color-cinnabar)] flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>初登大宝，须逐项点阅五事方可签押换季（已阅 {checklistRead.length}/5）。</span>
                </div>
              )}
            </section>

            {/* 季末内廷奏报 */}
            {(next.seasonNotices ?? []).length > 0 && (
              <section data-zone="display" className="zone-section zone-display">
                <header className="zone-header py-2 px-4">
                  <h3 className="font-serif text-sm font-bold tracking-wider text-[var(--color-ink)]">本季内廷奏报</h3>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--color-ink-muted)]">
                    共 {next.seasonNotices!.length} 条
                  </span>
                </header>
                <ul className="p-3.5 space-y-2 text-xs text-[var(--color-ink-soft)] leading-relaxed">
                  {next.seasonNotices!.map((note, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span aria-hidden="true" className="w-1.5 h-1.5 bg-[var(--color-ochre)] mt-[7px] shrink-0 rotate-45 opacity-75" />
                      <span className="flex-1">{note}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>

        {/* 底部签押案台 */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-[rgba(154,122,68,0.34)] bg-[#F2EADF]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`px-1.5 py-0.5 border font-serif text-[11px] font-bold tracking-[0.14em] leading-none shrink-0 ${
                canConfirm
                  ? 'seal-stamp bg-[#FCF4F1]'
                  : 'border-[rgba(138,108,62,0.45)] text-[var(--color-ink-muted)] bg-[#F8F3E9]'
              }`}
            >
              {namingQueue.length > 0 ? '待钦定' : checklistMandatory === true && !checklistAllRead ? '待御览' : '准'}
            </span>
            <span className="text-xs font-serif text-[var(--color-ink-soft)] truncate">
              {namingQueue.length > 0
                ? `尚有 ${namingQueue.length} 位皇嗣待钦定御名，定后方可入玉牒换季`
                : checklistMandatory === true && !checklistAllRead
                  ? `请先逐项点阅条陈五事（已阅 ${checklistRead.length}/5）`
                  : nextGrandCourt
                    ? '岁政已核，签押后即转入新岁新春并启宣政殿大朝会'
                    : `签押用印，转入${next.emperor.eraName}${formatYear(next.year)}${next.season}`}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-auto">
            <button type="button" onClick={onCancel} className="btn-base btn-secondary btn-md">
              暂不换季
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={!canConfirm}
              title={namingQueue.length > 0
                ? '请先为新生皇嗣钦定御名'
                : checklistMandatory === true && !checklistAllRead
                  ? '请先逐项点阅都知条陈五事'
                  : undefined}
              className="btn-base btn-primary btn-md"
            >
              <Stamp className="w-3.5 h-3.5 shrink-0" />
              {namingQueue.length > 0
                ? `待钦定 ${namingQueue.length} 名`
                : checklistMandatory === true && !checklistAllRead
                  ? `待阅条陈 ${checklistRead.length}/5`
                  : nextGrandCourt ? '确认换季 · 移驾临朝' : '签押入下一季'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
