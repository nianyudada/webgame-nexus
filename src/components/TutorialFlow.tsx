/**
 * 《御衡》新手引导总控：登基过场 → 入场问候 → 先帝遗命指路 → 归朝提示。
 * 依据《御衡》新手引导全文稿实现。所有阶段状态存于 GameState.tutorial，随存档持久化。
 */
import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { CoronationModal } from './CoronationModal';
import { TutorialDialogueModal } from './TutorialDialogueModal';
import {
  CORONATION_LINES,
  ENTRY_DIALOGUE,
  ENTRY_HINT,
  ENTRY_SKIP,
  LETTER_SECTIONS,
  RETURN_DIALOGUE,
  RETURN_HINT,
  ENTRY_ARCHIVE_NAME,
  GOVERNANCE_ARCHIVE_SECTIONS,
  TOUR_OFFER_LINES,
  TOUR_OFFER_HINT,
  TOUR_OFFER_PRIMARY,
  TOUR_OFFER_SECONDARY,
  TOUR_HALL_ORDER,
  TOUR_HALL_LINES,
  TOUR_FINALE_LINES,
  TOUR_FINALE_HINT,
  TOUR_FINALE_PRIMARY,
} from '../core/data/tutorialText';
import { GameState, HallId } from '../core/types/game';
import { HALL_META } from '../core/data/staticData';
import { playSound } from '../core/utils/sound';

interface TutorialFlowProps {
  state: GameState;
  /** 引导状态更新后回调，写入 state.tutorial */
  onUpdateTutorial: (patch: Partial<NonNullable<GameState['tutorial']>>) => void;
  /** 引导全部结束后回调 */
  onFinish: () => void;
  /** 跳转到指定殿阁（指路用） */
  onGoHall: (hall: HallId) => void;
}

export const TutorialFlow: React.FC<TutorialFlowProps> = ({
  state,
  onUpdateTutorial,
  onFinish,
  onGoHall,
}) => {
  const tutorial = state.tutorial;
  const stage = tutorial?.stage ?? 'done';
  const eunuchName = tutorial?.eunuchName ?? '王谨';

  useEffect(() => {
    // 阶段切换时不做自动跳转，全部由玩家点击驱动，保持"不锁死操作"的引导原则
  }, [stage]);

  // entry：登基过场（强制播放，文本可跳过）
  if (stage === 'entry') {
    return (
      <CoronationModal
        state={state}
        onComplete={() => onUpdateTutorial({ stage: 'greeting' })}
      />
    );
  }

  // greeting：入场问候（太监王谨），提示去紫宸殿读先帝遗命
  if (stage === 'greeting') {
    return (
      <TutorialDialogueModal
        title="新君入宫"
        subtitle="入内内侍省都知候于丹陛，有先帝遗命面呈"
        lines={ENTRY_DIALOGUE}
        eunuchName={eunuchName}
        hint={ENTRY_HINT}
        primaryLabel="即刻前往紫宸殿"
        secondaryLabel={ENTRY_SKIP}
        onPrimary={() => {
          onUpdateTutorial({ stage: 'letter' });
          onGoHall('zichen');
        }}
        onSecondary={() => onUpdateTutorial({ stage: 'done' })}
        ariaLabel="新君入宫引导"
      />
    );
  }

  // tour-offer：遗诏读毕，都知请旨是否随行巡殿
  if (stage === 'tour-offer') {
    return (
      <TutorialDialogueModal
        title="遗诏已阅 · 都知请旨"
        subtitle="先帝遗诏全文已展阅，可收入御案旧档随时重阅"
        lines={TOUR_OFFER_LINES}
        eunuchName={eunuchName}
        hint={TOUR_OFFER_HINT}
        primaryLabel={TOUR_OFFER_PRIMARY}
        secondaryLabel={TOUR_OFFER_SECONDARY}
        onPrimary={() => {
          // 强制回到宫城全景，开始高亮巡殿
          onUpdateTutorial({ stage: 'tour', tourIndex: 0, tourSkipped: false });
          onGoHall('home');
        }}
        onSecondary={() => {
          onUpdateTutorial({ stage: 'done', tourSkipped: true });
          onFinish();
        }}
        ariaLabel="巡殿邀请"
      />
    );
  }

  // tour：宫城全景高亮当前殿，点击由父层拦截为"禀报"，不实际入殿
  if (stage === 'tour') {
    // 父层渲染宫城高亮、都知禀报浮条与逐殿对白，本组件不遮挡画面
    return null;
  }

  // finale：十殿巡毕，都知收尾，请前往宣政殿听朝
  if (stage === 'finale') {
    return (
      <TutorialDialogueModal
        title="十殿已阅 · 恭请听朝"
        subtitle="都知长揖，文武百官候于宣政殿"
        lines={TOUR_FINALE_LINES}
        eunuchName={eunuchName}
        hint={TOUR_FINALE_HINT}
        primaryLabel={TOUR_FINALE_PRIMARY}
        onPrimary={() => {
          onUpdateTutorial({ stage: 'done', tourIndex: TOUR_HALL_ORDER.length });
          onGoHall('xuanzheng');
          onFinish();
        }}
        ariaLabel="巡殿收尾"
      />
    );
  }

  // return：旧档兼容的归朝提示，去宣政殿上朝
  if (stage === 'return') {
    return (
      <TutorialDialogueModal
        title="遗命已阅"
        subtitle="先帝遗笔已收入御案旧档，随时可重阅"
        lines={RETURN_DIALOGUE}
        eunuchName={eunuchName}
        hint={RETURN_HINT}
        primaryLabel="前往宣政殿上朝"
        onPrimary={() => {
          onUpdateTutorial({ stage: 'done' });
          onGoHall('xuanzheng');
          onFinish();
        }}
        ariaLabel="归朝引导"
      />
    );
  }

  return null;
};

/** 巡殿浮条：宫城全景底部常驻，提示当前该点哪一殿；不遮挡操作 */
export const TourGuideBar: React.FC<{
  state: GameState;
  onNext: () => void;
  onSkip: () => void;
}> = ({ state, onNext, onSkip }) => {
  const idx = Math.min(state.tutorial?.tourIndex ?? 0, TOUR_HALL_ORDER.length - 1);
  const hallId = TOUR_HALL_ORDER[idx];
  const lines = TOUR_HALL_LINES[hallId];
  const eunuchName = state.tutorial?.eunuchName ?? '王谨';
  return (
    <motion.div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[min(92vw,820px)] bg-[var(--color-paper-bright)] border-2 border-[var(--color-cinnabar)] shadow-2xl px-5 py-3"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      role="status"
    >
      <div className="flex items-center justify-between gap-3 mb-1">
        <div className="text-[11px] tracking-widest text-[var(--color-cinnabar)]">
          御前导引 · 巡殿 {idx + 1}/{TOUR_HALL_ORDER.length}
        </div>
        <button type="button" onClick={onSkip} className="text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] underline">
          跳过引导
        </button>
      </div>
      <p className="font-serif text-sm text-[var(--color-ink)] leading-relaxed">
        <span className="text-[var(--color-cinnabar)]">入内内侍省都知 · {eunuchName}：</span>
        {lines[0]}
      </p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--color-ink-soft)]">请点击宫城图中高亮的殿宇，听臣一一禀明。</p>
        <button type="button" onClick={onNext} className="px-4 py-1.5 text-xs border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-white transition-colors">
          {idx >= TOUR_HALL_ORDER.length - 1 ? '听都知收尾' : '此殿已阅 · 下一殿'}
        </button>
      </div>
    </motion.div>
  );
};

/** 单殿都知禀报：逐句展阅，读完推进下一殿 */
export const TourHallDialogue: React.FC<{
  hallId: HallId;
  state: GameState;
  onNext: () => void;
}> = ({ hallId, state, onNext }) => {
  const lines = (TOUR_HALL_LINES[hallId as keyof typeof TOUR_HALL_LINES] ?? []).map((text) => ({ speaker: '', text }));
  if (lines.length === 0) return null;
  const idx = state.tutorial?.tourIndex ?? 0;
  const isLast = idx >= TOUR_HALL_ORDER.length - 1;
  return (
    <TutorialDialogueModal
      title={`巡殿 · ${HALL_META[hallId]?.name ?? '该殿'}`}
      subtitle={`入内内侍省都知躬身禀报 · 第 ${idx + 1}/${TOUR_HALL_ORDER.length} 殿`}
      lines={lines}
      eunuchName={state.tutorial?.eunuchName ?? '王谨'}
      hint="此为教程演示，不实际入殿；读完自动前往下一殿。"
      primaryLabel={isLast ? '听都知收尾' : '随都知往下一殿'}
      onPrimary={onNext}
      ariaLabel="巡殿禀报"
    />
  );
};

/** 先帝遗命弹窗：逐段展阅八条遗笔，可速览、可收进御案旧档。 */
export const LegacyLetterModal: React.FC<{
  state: GameState;
  eunuchName: string;
  onReadSection: (sectionId: string) => void;
  onSkipAll: () => void;
  onArchive: () => void;
  onClose: () => void;
}> = ({ state, eunuchName, onReadSection, onSkipAll, onArchive, onClose }) => {
  const readIds = state.tutorial?.letterReadIds ?? [];
  const archived = state.tutorial?.letterArchived ?? false;
  const [source, setSource] = React.useState<'letter' | 'archive'>('letter');
  const sections = source === 'letter' ? LETTER_SECTIONS : GOVERNANCE_ARCHIVE_SECTIONS;
  const [activeId, setActiveId] = React.useState<string>(
    LETTER_SECTIONS.find((s) => !readIds.includes(s.id))?.id ?? LETTER_SECTIONS[0].id
  );
  const active = sections.find((s) => s.id === activeId) ?? sections[0];
  const allRead = LETTER_SECTIONS.every((s) => readIds.includes(s.id));

  const selectSection = (id: string) => {
    if (activeId !== id) playSound('page');
    setActiveId(id);
    if (!readIds.includes(id)) onReadSection(id);
  };

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(18,16,13,0.6)] backdrop-blur-sm px-4 py-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label="先帝遗命"
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#FFFDF9] border border-[rgba(154,118,62,0.52)] border-t-[3px] border-t-[var(--color-cinnabar)] shadow-2xl overflow-hidden"
      >
        <div className="px-7 pt-6 pb-4 border-b border-[rgba(154,122,68,0.28)] panel-header-brocade flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] tracking-widest text-[var(--color-cinnabar)] mb-1">先帝遗笔 · 御案封存</div>
            <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">先帝遗命</h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1">
              {eunuchName}捧遗匣而入：“先帝龙驭上宾前，手书数纸，命臣候新君御极后呈览。”
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] text-sm">
            退下 ✕
          </button>
        </div>

        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* 遗笔目录 */}
          <div className="w-44 shrink-0 overflow-y-auto border-r border-[rgba(31,28,24,0.1)] bg-[var(--color-paper-muted)] py-3">
            <div className="px-3 pb-2 flex flex-col gap-1 border-b border-[rgba(31,28,24,0.12)] mb-2">
              <button
                type="button"
                onClick={() => {
                  if (source !== 'letter') playSound('page');
                  setSource('letter');
                  setActiveId(LETTER_SECTIONS[0].id);
                }}
                className={`text-left px-2 py-1.5 text-xs font-serif transition-colors ${source === 'letter' ? 'text-[var(--color-cinnabar)] font-bold' : 'text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'}`}
              >
                先帝遗笔 · 治国八条
              </button>
              <button
                type="button"
                onClick={() => {
                  if (source !== 'archive') playSound('page');
                  setSource('archive');
                  setActiveId(GOVERNANCE_ARCHIVE_SECTIONS[0].id);
                }}
                className={`text-left px-2 py-1.5 text-xs font-serif transition-colors ${source === 'archive' ? 'text-[var(--color-cinnabar)] font-bold' : 'text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'}`}
              >
                御案旧档 · 治国要略
              </button>
            </div>
            {sections.map((s) => {
              const read = readIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (source === 'archive') {
                      if (activeId !== s.id) playSound('page');
                      setActiveId(s.id);
                    } else {
                      selectSection(s.id);
                    }
                  }}
                  className={`w-full text-left px-4 py-2.5 text-xs font-serif transition-colors ${
                    activeId === s.id
                      ? 'bg-[var(--color-paper-bright)] text-[var(--color-cinnabar)] border-l-2 border-[var(--color-cinnabar)]'
                      : 'text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {source === 'letter' ? (read ? '✓ ' : '○ ') : '· '}{s.title}
                </button>
              );
            })}
          </div>

          {/* 遗笔正文 */}
          <div className="flex-1 overflow-y-auto px-8 py-6">
            <h3 className="font-serif text-xl font-bold text-[var(--color-ink)] mb-5">{active.title}</h3>
            <div className="space-y-4">
              {active.paragraphs.map((p, i) => (
                <p key={i} className="font-serif text-sm leading-[2] text-[var(--color-ink)]">{p}</p>
              ))}
            </div>
            {active.note && (
              <div className="mt-8 pt-3 border-t border-[rgba(31,28,24,0.1)]">
                <p className="font-serif text-[11px] leading-relaxed text-[var(--color-ink-muted)] italic">
                  {active.note}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="px-7 py-4 bg-[var(--color-paper-muted)] border-t border-[rgba(31,28,24,0.1)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--color-ink-muted)]">
            已阅 {readIds.length} / {LETTER_SECTIONS.length} 段{allRead ? ' · 全文已览' : ''}{archived ? ` · 已收入「${ENTRY_ARCHIVE_NAME}」` : ''}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onSkipAll} className="px-4 py-2 text-xs border border-[rgba(31,28,24,0.22)] text-[var(--color-ink-soft)]">
              速览全文
            </button>
            <button
              type="button"
              onClick={onArchive}
              className="px-4 py-2 text-xs bg-[var(--color-cinnabar)] text-white hover:bg-[var(--color-cinnabar-dark)]"
            >
              {archived ? '收入御案旧档并重阅' : '收起遗匣，收入御案旧档'}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
