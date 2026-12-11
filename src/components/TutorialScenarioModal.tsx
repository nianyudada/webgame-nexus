/**
 * 《御衡》东宫习政「导演层」（2026-12-10 重制）
 *
 * 演练档已真实接管游戏画面，玩家在真实殿宇操作。本组件是叠加其上的引导层：
 *   - 上谕/楔子/点评/观果：仍以弹窗逐段呈现文案（用户定稿文案不动）；
 *   - 操作阶段：收起为右下浮条，显示本季目标殿宇与一句话指引，不遮挡画面；
 *   - 完成判定：操作型由 App 检测引擎回调（奏批/密问/朝班/裁决），浏览型点「复命」，
 *     静待型由本层真实调用 advanceSeason 推进演练档，观果取真实结果。
 *
 * 演练档隔离由 saveSystem 的 scenarioActive 总闸保证；本组件不直接改正式档。
 */
import React from 'react';
import { motion } from 'motion/react';
import {
  SCENARIO_SEASONS, SCENARIO_TITLE, SCENARIO_SUBTITLE,
  SCENARIO_PROLOGUE, SCENARIO_PROLOGUE_NOTE,
  SCENARIO_EPILOGUE_NOTE, SCENARIO_EPILOGUE_SYSTEM,
  ScenarioSeason,
} from '../core/data/tutorialScenario';

/** 导演层阶段：楔子逐句 → 某季的上谕/操作/观果/点评 → 结局 */
type Phase = 'prologue' | 'edict' | 'operate' | 'result' | 'commentary' | 'epilogue';

interface TutorialScenarioModalProps {
  /** 当前季序号（0-based） */
  seasonIdx: number;
  /** 当前阶段（由父层持有，便于与真实引擎操作联动） */
  phase: Phase;
  /** 操作是否已完成（父层检测引擎回调 / 浏览型复命） */
  done: boolean;
  /** 推进阶段（上谕→操作、操作→观果、观果→点评、点评→下一季…） */
  onAdvancePhase: () => void;
  /** 静待型：真实推进一季演练档 */
  onWaitAdvance: () => void;
  /** 浏览型：点复命，标记本季操作完成 */
  onReportDone: () => void;
  /** 跳转目标殿宇（浮条「前往」按钮） */
  onGoHall: (hall: string) => void;
  /** 第8季：父层用 buildSeasonChecklist 生成的五项条陈（只读展示，不碰引擎） */
  checklistNote?: { label: string; tone: string; current: string; forecast: string }[];
  /** 剧本结束（走到结局）或中途跳过 */
  onFinish: (skipped: boolean) => void;
}

export type { Phase as ScenarioPhase };

/** 各阶段主按钮文案 */
function primaryLabel(phase: Phase, season: ScenarioSeason | undefined, done: boolean): string {
  if (phase === 'prologue') return '入席受教 ▸';
  if (phase === 'edict') return '领旨去办 ▸';
  if (phase === 'operate') return done ? '回禀陛下 ▸' : '';
  if (phase === 'result') return '观其后果 ▸';
  if (phase === 'commentary') {
    return season && season.n < SCENARIO_SEASONS.length ? '谨记，进入下一季 ▸' : '课业已成 ▸';
  }
  return '开启正式新局 ▸';
}

export const TutorialScenarioModal: React.FC<TutorialScenarioModalProps> = ({
  seasonIdx, phase, done, onAdvancePhase, onWaitAdvance, onReportDone, onGoHall, checklistNote, onFinish,
}) => {
  const [prologueLine, setPrologueLine] = React.useState(0);
  const [epilogueLine, setEpilogueLine] = React.useState(0);
  const [showChecklist, setShowChecklist] = React.useState(false);
  const season = SCENARIO_SEASONS[seasonIdx];
  const isNegative = season?.actionKind === 'negative';

  const advance = () => {
    if (phase === 'prologue') {
      if (prologueLine < SCENARIO_PROLOGUE.length - 1) setPrologueLine((i) => i + 1);
      else onAdvancePhase(); // 父层切到第一季 edict
      return;
    }
    if (phase === 'epilogue') {
      if (epilogueLine < 1) setEpilogueLine(1);
      else onFinish(false);
      return;
    }
    onAdvancePhase();
  };

  // 操作阶段：收起为浮条，不遮挡真实殿宇画面
  if (phase === 'operate' && season) {
    return (
      <>
        <div className="fixed top-0 left-0 right-0 z-[95] flex justify-center pointer-events-none px-3">
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className="pointer-events-auto mt-2 w-full max-w-3xl bg-[var(--color-paper-bright)] border-2 border-[var(--color-cinnabar)] shadow-xl px-4 py-2.5 flex items-center gap-3"
          >
            <div className="shrink-0 text-center">
              <div className="text-[10px] text-[var(--color-cinnabar)] tracking-widest">第 {season.n}/{SCENARIO_SEASONS.length} 季</div>
              <div className="font-serif text-sm font-bold text-[var(--color-ink)]">{season.title}</div>
            </div>
            <div className="flex-1 min-w-0 border-l border-[var(--color-paper-deep)] pl-3">
              <p className="text-xs text-[var(--color-ink)] leading-relaxed">{season.goal.hint}</p>
              {isNegative && (
                <p className="text-[10px] text-[var(--color-ochre)] mt-0.5">这是朕特意安排的观验，不必处置，静观其变。</p>
              )}
            </div>
            <div className="shrink-0 flex flex-col gap-1.5 items-end">
              <button
                type="button"
                onClick={() => onGoHall(season.goal.hall)}
                className="px-3 py-1 text-[11px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-paper-muted)]"
              >
                前往{season.goal.hall === 'home' ? '宫城' : season.goal.hallName} ▸
              </button>
              {season.goal.kind === 'readChecklist' && !!checklistNote?.length && (
                <button
                  type="button"
                  onClick={() => setShowChecklist(true)}
                  className="px-3 py-1 text-[11px] border border-[var(--color-ochre)] text-[var(--color-ochre)] hover:bg-[var(--color-paper-muted)]"
                >
                  看都知条陈 ▸
                </button>
              )}
              {isNegative ? (
                <button
                  type="button"
                  onClick={onWaitAdvance}
                  className="px-3 py-1 text-[11px] bg-[var(--color-ochre)] text-[var(--color-paper-bright)] hover:opacity-90"
                >
                  静待一季 ▸
                </button>
              ) : season.goal.browseOnly ? (
                <button
                  type="button"
                  onClick={onReportDone}
                  className="px-3 py-1 text-[11px] bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] hover:opacity-90"
                >
                  复命 ▸
                </button>
              ) : (
                <span className={`text-[10px] ${done ? 'text-[var(--color-jade)]' : 'text-[var(--color-ink-muted)]'}`}>
                  {done ? '✓ 已成，可回禀' : '待办：在殿内操作'}
                </span>
              )}
            </div>
          </motion.div>
        </div>
        <div className="fixed top-2 left-2 z-[96]">
          <button
            type="button"
            onClick={() => onFinish(true)}
            className="text-[10px] text-[var(--color-ink-muted)] bg-[var(--color-paper-bright)]/90 px-2 py-1 underline underline-offset-2"
          >
            跳过剧本，直接登基
          </button>
        </div>
        {showChecklist && season.goal.kind === 'readChecklist' && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-[rgba(18,16,13,0.6)] px-4"
            onClick={() => setShowChecklist(false)}
          >
            <div
              className="w-full max-w-lg max-h-[80vh] overflow-y-auto bg-[var(--color-paper-bright)] border-2 border-[var(--color-ochre)] shadow-2xl p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="font-serif text-base font-bold text-[var(--color-ochre)] mb-1">入内内侍省都知 · 条陈五事</div>
              <p className="text-[11px] text-[var(--color-ink-muted)] mb-3">
                「陛下，今日有五事须过目：财、民、灾、党、边。臣逐条陈之。」——只看定性，不显确数。
              </p>
              <div className="space-y-1.5">
                {(checklistNote ?? []).map((item) => (
                  <div key={item.label} className="border-t border-[var(--color-paper-deep)] pt-1.5 text-xs">
                    <span className={`inline-block w-9 text-center border px-1 mr-2 ${
                      item.tone === '危' ? 'text-[var(--color-cinnabar)] border-[var(--color-cinnabar)]'
                        : item.tone === '留意' ? 'text-[var(--color-ochre)] border-[var(--color-ochre)]'
                        : 'text-[var(--color-jade)] border-[var(--color-jade)]'
                    }`}>{item.tone}</span>
                    <span className="font-serif font-semibold text-[var(--color-ink)] mr-2">{item.label}</span>
                    <span className="text-[var(--color-ink-soft)]">{item.current}</span>
                    {item.forecast && <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">{item.forecast}</div>}
                  </div>
                ))}
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowChecklist(false)}
                  className="px-5 py-2 text-xs bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)]"
                >
                  已阅，退下 ▸
                </button>
              </div>
            </div>
          </div>
        )}
        {done && !isNegative && !season.goal.browseOnly && (
          <div className="fixed bottom-5 right-5 z-[96]">
            <button
              type="button"
              onClick={onAdvancePhase}
              className="px-5 py-2 text-sm bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] shadow-lg hover:opacity-90"
            >
              回禀陛下 ▸
            </button>
          </div>
        )}
      </>
    );
  }

  // 其余阶段：居中弹窗（文案演示）
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(18,16,13,0.82)] backdrop-blur-sm px-3 py-5">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-3xl max-h-[94vh] flex flex-col bg-[var(--color-paper-bright)] border-2 border-[var(--color-cinnabar)] shadow-2xl paper-texture"
        role="dialog"
        aria-modal="true"
        aria-label="东宫习政新手剧本"
      >
        <div className="shrink-0 px-5 py-3 border-b-2 border-[var(--color-cinnabar)] bg-[var(--color-paper-muted)] flex items-start justify-between gap-3">
          <div>
            <div className="font-serif text-lg font-bold text-[var(--color-ink)] tracking-widest">{SCENARIO_TITLE}</div>
            <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
              {phase === 'prologue'
                ? '楔子 · 召入禁中'
                : phase === 'epilogue'
                  ? '结局 · 习政毕'
                  : season && `第 ${season.n} / ${SCENARIO_SEASONS.length} 季 · ${season.title}（${season.halls}） · ${phase === 'edict' ? '上谕' : phase === 'result' ? '观果' : '点评'}`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onFinish(true)}
            className="text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-cinnabar)] underline underline-offset-2 shrink-0"
          >
            跳过剧本，直接登基
          </button>
        </div>

        {phase !== 'prologue' && phase !== 'epilogue' && (
          <div className="shrink-0 flex gap-1 px-5 pt-3">
            {SCENARIO_SEASONS.map((s) => (
              <div
                key={s.n}
                className={`h-1 flex-1 ${s.n < (season?.n ?? 1) ? 'bg-[var(--color-jade)]' : s.n === (season?.n ?? 1) ? 'bg-[var(--color-cinnabar)]' : 'bg-[var(--color-paper-deep)]'}`}
              />
            ))}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-6 md:px-8 py-6">
          {phase === 'prologue' ? (
            <>
              <p className="text-[11px] tracking-widest text-[var(--color-cinnabar)] mb-4">{SCENARIO_SUBTITLE}</p>
              <p className="font-serif text-base md:text-lg leading-[2.1] text-[var(--color-ink)] whitespace-pre-line">
                {SCENARIO_PROLOGUE[prologueLine]}
              </p>
              {prologueLine === SCENARIO_PROLOGUE.length - 1 && (
                <p className="mt-6 text-xs text-[var(--color-ink-muted)] italic">{SCENARIO_PROLOGUE_NOTE}</p>
              )}
            </>
          ) : phase === 'epilogue' ? (
            <>
              <p className="font-serif text-base leading-[2.1] text-[var(--color-ink)]">
                {epilogueLine === 0 ? SCENARIO_EPILOGUE_NOTE : SCENARIO_EPILOGUE_SYSTEM}
              </p>
              {epilogueLine === 1 && (
                <div className="mt-6 p-3 border border-[var(--color-jade)] bg-[var(--color-paper)] text-xs text-[var(--color-ink-soft)] leading-relaxed">
                  你此次若跳过剧本，则前三年每季须逐项阅过都知条陈，方可换季；若完成剧本，则条陈只作摘要提示，不再强制。
                </div>
              )}
            </>
          ) : season && phase === 'edict' ? (
            <>
              <div className="text-[11px] tracking-widest text-[var(--color-cinnabar)] mb-2">上谕 · 第 {season.n} 季</div>
              <p className="text-xs text-[var(--color-ink-muted)] mb-4">{season.scene}</p>
              <div className="space-y-4">
                {season.edict.map((line, i) => (
                  <p key={i} className="font-serif text-sm md:text-base leading-[2] text-[var(--color-ink)]">{line}</p>
                ))}
              </div>
            </>
          ) : season && phase === 'result' ? (
            <>
              <div className="text-[11px] tracking-widest text-[var(--color-cinnabar)] mb-3">观果 · 事态呈现</div>
              <div className="p-4 border border-[var(--color-paper-deep)] bg-[var(--color-paper)]">
                <p className="font-serif text-sm md:text-base leading-[2] text-[var(--color-ink)] whitespace-pre-line">{season.result}</p>
                {season.resultNote && (
                  <p className="mt-2 text-[11px] text-[var(--color-ink-muted)] italic">{season.resultNote}</p>
                )}
              </div>
            </>
          ) : season && phase === 'commentary' ? (
            <>
              <div className="text-[11px] tracking-widest text-[var(--color-cinnabar)] mb-3">点评 · 老皇帝训导</div>
              <div className="space-y-4">
                {season.commentary.map((line, i) => (
                  <p key={i} className="font-serif text-sm md:text-base leading-[2] text-[var(--color-ink)]">{line}</p>
                ))}
              </div>
              {season.transition && (
                <p className="mt-6 pt-3 border-t border-[var(--color-paper-deep)] text-xs text-[var(--color-ink-soft)] italic leading-relaxed">
                  {season.transition}
                </p>
              )}
            </>
          ) : null}
        </div>

        <div className="shrink-0 px-5 py-3 border-t border-[var(--color-paper-deep)] bg-[var(--color-paper-muted)] flex items-center justify-between gap-3">
          <span className="text-[10px] text-[var(--color-ink-muted)]">
            {phase === 'prologue' ? '先帝在世，亲授储君' : phase === 'epilogue' ? '演练数据不带入正式局' : '演练剧本 · 不影响正式对局数值'}
          </span>
          <button
            type="button"
            onClick={advance}
            className="px-6 py-2.5 text-sm bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            {primaryLabel(phase, season, done)}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
