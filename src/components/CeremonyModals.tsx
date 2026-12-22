/**
 * 朝仪弹窗（2026-11-21 新增）
 *  - SummonDialogueModal：召见/述职问对的对话弹窗（逐条"上问—回奏"）
 *  - GrandCourtReminderModal：次年春大朝会太监催请提醒（结算属第四季，朝会在春，独立弹窗）
 */
import React, { useEffect } from 'react';
import { X, ScrollText, CalendarClock, Baby } from 'lucide-react';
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
        <div className="px-5 py-3.5 border-b border-[rgba(200,162,90,0.45)] bg-gradient-to-b from-[#2A221C] to-[#1E1814]">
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
  const treasuryDelta = next.treasury - state.treasury;
  const grainDelta = next.grain - state.grain;
  const moraleDelta = next.nationalMorale - state.nationalMorale;
  const namingQueue = next.pendingRoyalNaming ?? [];
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  // 结算时新急报以 state.turn（结算季）记录：turn 严格等于结算季者即本季新增
  const urgentIntelCount = (next.intelligence?.surveillanceLog ?? []).filter((l) => l.urgent && l.turn === state.turn).length;

  return (
    <div className="modal-backdrop z-[95] p-3 md:p-6">
      <div
        className="modal-shell max-w-5xl max-h-[90vh] paper-texture"
        role="dialog"
        aria-modal="true"
      >
        <div className="shrink-0 px-5 py-3.5 border-b border-[rgba(200,162,90,0.45)] bg-gradient-to-b from-[#2A221C] to-[#1E1814] flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CalendarClock className="w-5 h-5 text-[var(--color-gold-bright)] mt-0.5 shrink-0" />
            <div>
              <div className="font-serif text-base font-bold tracking-wider text-[var(--color-ivory)]">季末结算 · 请御览</div>
              <div className="text-[11px] text-[var(--color-ivory-muted)] mt-0.5">
                {state.emperor.eraName}{formatYear(state.year)}{state.season}之政已毕 · 确认后转入
                {next.emperor.eraName}{formatYear(next.year)}{next.season}（第{next.turn}季）
              </div>
            </div>
          </div>
          <button type="button" onClick={onCancel} aria-label="暂不换季" className="p-1.5 text-[var(--color-ivory-muted)] hover:text-[var(--color-gold-bright)] transition-colors shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 左右分栏：左栏指标与政况、右栏都知条陈点阅与本季要务 */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* 左栏：本季指标 */}
          <div className="lg:w-[44%] lg:shrink-0 p-5 border-b lg:border-b-0 lg:border-r border-[rgba(31,28,24,0.12)] bg-[var(--color-paper)]/65 lg:overflow-y-auto space-y-4">
            <div className="font-serif text-xs font-semibold tracking-wider text-[var(--color-ink-muted)]">
              本季度支与政况指标
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)]">
                <div className="text-[11px] text-[var(--color-ink-muted)]">本季国库进项</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-1">
                  {formatSilver(next.lastSeasonRevenue)}
                </div>
              </div>
              <div className="p-3 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)]">
                <div className="text-[11px] text-[var(--color-ink-muted)]">加税入库</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-1">
                  {formatSilver(next.lastSeasonAdditionalTaxRevenue ?? 0)}
                </div>
                <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">已含于进项</div>
              </div>
              <div className="p-3 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)]">
                <div className="text-[11px] text-[var(--color-ink-muted)]">本季田赋征粮</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-1">
                  {formatGrain(next.lastSeasonGrainRevenue ?? 0)}
                </div>
                {(next.lastSeasonOfficialSalaryGrain ?? 0) > 0 && (
                  <div className="text-[10px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">
                    其中禄米折俸支 {formatGrain(next.lastSeasonOfficialSalaryGrain!)}
                  </div>
                )}
              </div>
              <div className="p-3 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)]">
                <div className="text-[11px] text-[var(--color-ink-muted)]">本季支出</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-1">
                  {formatSilver(next.lastSeasonExpense)}
                </div>
              </div>
              <div className="p-3 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)]">
                <div className="text-[11px] text-[var(--color-ink-muted)]">府库增减</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-1">
                  {formatSignedSilver(treasuryDelta)}
                </div>
                {isTreasuryDeficit(next) && (
                  <div className="text-[11px] text-[var(--color-cinnabar)] mt-0.5">
                    亏空 {formatSilver(treasuryDeficitAmount(next))}
                  </div>
                )}
                {(next.stipendArrears ?? 0) > 0 && (
                  <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                    宗室欠禄 {formatSilver(next.stipendArrears!)}
                  </div>
                )}
                {(next.officialSalaryArrears ?? 0) > 0 && (
                  <div className="text-[11px] text-[var(--color-cinnabar)] mt-0.5">
                    官俸积欠 {formatSilver(next.officialSalaryArrears!)}
                  </div>
                )}
              </div>
              <div className="p-3 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)]">
                <div className="text-[11px] text-[var(--color-ink-muted)]">仓廪增减</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-[var(--color-ink)] mt-1">
                  {formatSignedGrain(grainDelta)}
                </div>
              </div>
            </div>

            <div className="p-3.5 border border-[rgba(31,28,24,0.14)] bg-[var(--color-paper-bright)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--color-ink-muted)]">本季民心走势</span>
                <span className="font-serif font-semibold text-[var(--color-ink)]">{moraleTrend(moraleDelta)}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-2 border-t border-[rgba(31,28,24,0.08)] text-xs text-[var(--color-ink-soft)] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-ink-muted)]">新递奏折</span>
                  <strong className="font-mono text-[var(--color-ink)]">{newMemorials} 封</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-ink-muted)]">待批奏折</span>
                  <strong className="font-mono text-[var(--color-ink)]">{pendingMemorials} 封</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-ink-muted)]">待决廷议</span>
                  <strong className="font-mono text-[var(--color-ink)]">{debateCount} 件</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-ink-muted)]">澄闻殿述职</span>
                  <strong className="font-mono text-[var(--color-ink)]">{auditCount} 人</strong>
                </div>
              </div>
            </div>

            {urgentIntelCount > 0 && (
              <div className="text-xs text-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] border border-[var(--color-cinnabar)] p-3 leading-relaxed">
                本季有 <strong>{urgentIntelCount}</strong> 条皇城司急报（灾情/边情），已置于密档顶部，请至皇城司御览。
              </div>
            )}

            {next.phase === 'ENDGAME' && (
              <div className="p-3 border border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)] text-xs text-[var(--color-cinnabar)] leading-relaxed">
                本季换季将触发结局，请确认后查看结局卷宗。
              </div>
            )}
          </div>

          {/* 右栏：都知条陈点阅与本季要务 */}
          <div className="flex-1 min-w-0 p-5 lg:overflow-y-auto space-y-4 bg-[var(--color-paper-bright)]">
            {/* 都知条陈：财/民/灾/党/边五项必看清单（跳过剧本者前三年强制逐项打勾） */}
            <div className="p-3.5 md:p-4 border border-[var(--color-ochre)] bg-[var(--color-paper)]">
              <div className="flex gap-3 items-start mb-2.5">
                <Portrait src={getOfficePortrait('bingbi_taijian')} alt="内侍都知" size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="font-serif text-sm font-bold text-[var(--color-ochre)] mb-1">入内内侍省都知 · 条陈五事</div>
                  <p className="text-xs text-[var(--color-ink)] leading-relaxed">
                    「陛下，今日有五事须过目：财、民、灾、党、边。臣逐条陈之，陛下阅过再签押不迟。」
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                {checklistItems.map((item) => {
                  const read = checklistRead.includes(item.id);
                  const toneClass: Record<ChecklistTone, string> = {
                    安: 'text-[var(--color-jade)] border-[var(--color-jade)]',
                    留意: 'text-[var(--color-ochre)] border-[var(--color-ochre)]',
                    危: 'text-[var(--color-cinnabar)] border-[var(--color-cinnabar)]',
                  };
                  return (
                    <div key={item.id} className="border-t border-[var(--color-paper-deep)] pt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!read) onToggleChecklist?.(item.id);
                          else onGoHall?.(item.hall);
                        }}
                        className="w-full text-left flex items-center gap-2 py-1.5 text-xs hover:bg-[var(--color-paper-muted)] px-1.5 transition-colors"
                      >
                        <span className={`min-w-8 text-center border px-1 shrink-0 ${toneClass[item.tone]}`}>{item.tone}</span>
                        <span className="font-serif font-semibold text-[var(--color-ink)] shrink-0">{item.label}</span>
                        <span className="flex-1 text-[var(--color-ink-soft)] leading-snug">{item.current}</span>
                        <span className={`shrink-0 ${read ? 'text-[var(--color-jade)] font-medium' : 'text-[var(--color-cinnabar)]'}`}>
                          {read ? '✓ 已阅' : '○ 点阅'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
              {checklistMandatory && !checklistAllRead && (
                <p className="mt-2.5 text-[11px] text-[var(--color-cinnabar)]">
                  初登大宝，须逐项点阅五事方可签押换季（已阅 {checklistRead.length}/5）。
                </p>
              )}
            </div>

            {namingQueue.length > 0 && (
              <div className="border border-[var(--color-cinnabar)] bg-[var(--color-paper)] p-3.5 md:p-4">
                <div className="flex items-start gap-2 mb-2">
                  <Baby className="w-4 h-4 text-[var(--color-cinnabar)] mt-0.5 shrink-0" />
                  <div>
                    <div className="font-serif text-sm font-bold text-[var(--color-ink)]">天家添丁 · 钦定御名</div>
                    <div className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed mt-0.5">
                      {eunuch}叩贺：本季新生{namingQueue.length}位皇嗣。宗正寺已拟三名，须先钦定，方可换季入玉牒。
                    </div>
                  </div>
                </div>
                <div className="space-y-3">
                  {namingQueue.map((entry) => {
                    const isPrince = entry.relation === '皇子';
                    return (
                      <div key={entry.id} className="border-t border-[var(--color-paper-deep)] pt-2">
                        <div className="text-xs text-[var(--color-ink-soft)] mb-2">
                          {entry.motherName ? `${entry.motherName}所出` : '后宫所出'} · {isPrince ? '皇子' : '皇女'}
                          {isPrince ? ` · 字辈「${state.generationName?.heirGenerationChar ?? '承'}」` : ' · 不设字辈'}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(entry.candidates ?? []).map((name, i) => (
                            <button
                              key={name}
                              type="button"
                              onClick={() => onNameRoyal(entry.id, name)}
                              className="py-2.5 border border-[rgba(31,28,24,0.28)] bg-[var(--color-paper-bright)] hover:border-[var(--color-cinnabar)] hover:bg-[var(--color-paper-muted)] transition-colors text-center"
                            >
                              <div className="text-[10px] text-[var(--color-ink-muted)]">{['上', '中', '下'][i] ?? '次'}拟</div>
                              <div className="font-serif text-sm font-bold tracking-widest text-[var(--color-ink)]">{name}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 次年春大朝会催请并入结算框：一处御览即知换季后须临朝，不再另弹太监催请窗 */}
            {nextGrandCourt && (
              <div className="p-3.5 md:p-4 border border-[var(--color-ochre)] bg-[var(--color-paper)]">
                <div className="flex gap-3 items-start">
                  <Portrait src={getOfficePortrait('bingbi_taijian')} alt="内侍都知" size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="font-serif text-sm font-bold text-[var(--color-ochre)] mb-1">入内内侍省都知 · 奏请临朝</div>
                    <p className="text-xs text-[var(--color-ink)] leading-loose">
                      「陛下，新岁肇启，去岁岁政已毕。确认换季后，百官齐集宣政殿，恭请陛下移驾临朝，听六部述职、议定新岁大计。」
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 2026-12-03：季末内廷奏报逐条展示，不再被统一换季提示覆盖 */}
            {(next.seasonNotices ?? []).length > 0 && (
              <div className="p-3.5 border border-[rgba(31,28,24,0.16)] bg-[var(--color-paper)]">
                <div className="text-xs font-semibold text-[var(--color-ink)] mb-1.5">本季内廷奏报</div>
                <ul className="space-y-1 text-[11px] text-[var(--color-ink-soft)] leading-relaxed list-disc pl-4">
                  {next.seasonNotices!.map((note, i) => <li key={i}>{note}</li>)}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 flex justify-end gap-2 px-5 py-3 border-t border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-bright)]">
          <button type="button" onClick={onCancel} className="btn-base btn-secondary btn-md">
            暂不换季
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={namingQueue.length > 0 || (checklistMandatory === true && !checklistAllRead)}
            title={namingQueue.length > 0
              ? '请先为新生皇嗣钦定御名'
              : checklistMandatory === true && !checklistAllRead
                ? '请先逐项点阅都知条陈五事'
                : undefined}
            className="btn-base btn-primary btn-md"
          >
            {namingQueue.length > 0
              ? `待钦定 ${namingQueue.length} 名`
              : checklistMandatory === true && !checklistAllRead
                ? `待阅条陈 ${checklistRead.length}/5`
                : nextGrandCourt ? '确认换季 · 移驾临朝' : '确认入下一季'}
          </button>
        </div>
      </div>
    </div>
  );
}
