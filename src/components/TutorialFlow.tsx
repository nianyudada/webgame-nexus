/**
 * 《御衡》新手引导总控：登基过场 → 入场问候 → 先帝遗命指路 → 归朝提示。
 * 依据《御衡》新手引导全文稿实现。所有阶段状态存于 GameState.tutorial，随存档持久化。
 */
import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { CoronationModal } from './CoronationModal';
import { TutorialDialogueModal } from './TutorialDialogueModal';
import {
  ENTRY_DIALOGUE,
  ENTRY_HINT,
  ENTRY_SKIP,
  RETURN_DIALOGUE,
  RETURN_HINT,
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

export { LegacyEdictNotice, LegacyLetterModal } from './LegacyEdictModal';
