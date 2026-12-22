import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CORONATION_LINES } from '../core/data/tutorialText';
import { BACKGROUNDS, getEmperorPortrait } from '../core/data/portraits';
import { Portrait } from './Portrait';
import { GameState } from '../core/types/game';
import { playSound } from '../core/utils/sound';

interface CoronationModalProps {
  state: GameState;
  onComplete: () => void;
}

/**
 * 登基过场：强制播放、文本可跳过。
 * 逐段推进旁白，支持上一段/下一段与「跳过文本」。
 */
export const CoronationModal: React.FC<CoronationModalProps> = ({ state, onComplete }) => {
  const [index, setIndex] = useState(0);
  const line = CORONATION_LINES[index];

  useEffect(() => {
    // 载入即静音式进入，不打断玩家；由 onComplete 处理后续音效
  }, []);

  const next = () => {
    if (index >= CORONATION_LINES.length - 1) {
      playSound('drum');
      onComplete();
    } else {
      playSound('page');
      setIndex((i) => i + 1);
    }
  };

  const displayText = line.text
    .replace(/改元。/g, `改元「${state.emperor.eraName}」。`);

  return (
    <motion.div
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#241D17] text-[#efe7d6] px-6 py-10"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8 }}
      role="dialog"
      aria-modal="true"
      aria-label="登基过场"
    >
      {/* 宫廷背景图（纯净暗化衬底，图片上不叠底纹） */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.28]"
        style={{ backgroundImage: `url(${BACKGROUNDS.palace})` }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_85%_75%_at_50%_40%,rgba(28,22,17,0.32)_0%,rgba(24,19,15,0.72)_72%,rgba(20,16,12,0.88)_100%)]"
        aria-hidden="true"
      />
      {/* 雨幕与钟声氛围：纯 CSS 竖线，轻量不遮字 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.12]" aria-hidden="true">
        {Array.from({ length: 36 }).map((_, i) => (
          <span
            key={i}
            className="absolute block w-px bg-[#cfc6b2]"
            style={{
              left: `${(i * 37) % 100}%`,
              top: '-10%',
              height: `${18 + (i % 5) * 8}%`,
              transform: `rotate(${6 + (i % 3)}deg)`,
              animation: `coronation-rain ${1.6 + (i % 4) * 0.35}s linear ${(i % 7) * 0.2}s infinite`,
            }}
          />
        ))}
      </div>
      <style>{`
        @keyframes coronation-rain {
          0% { transform: translateY(-20%) rotate(7deg); opacity: 0; }
          20% { opacity: 0.7; }
          100% { transform: translateY(760%) rotate(7deg); opacity: 0; }
        }
      `}</style>

      <div className="relative w-full max-w-5xl grid grid-cols-1 md:grid-cols-[1fr_300px] gap-8 items-center">
        <div>
          <div className="mb-5 flex items-center gap-3 text-[11px] tracking-[0.35em] text-[#a89b83] uppercase">
            <span>大行皇帝龙驭上宾 · 太子当立</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.45 }}
              className="min-h-[220px]"
            >
              {line.scene && (
                <p className="font-serif text-sm leading-7 text-[#9d927d] italic mb-5 border-l border-[#5c5547] pl-4">
                  （{line.scene}）
                </p>
              )}
              <p className="font-serif text-xl md:text-2xl leading-[2.1] tracking-wide text-[#e8e0cf]">
                {displayText}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* 皇帝立绘（陛下御容） */}
        <motion.div
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1, delay: 0.3 }}
          className="hidden md:flex flex-col items-center"
        >
          <div className="relative w-full aspect-[3/4] border border-[#5c5547] shadow-[0_0_40px_rgba(0,0,0,0.6)] overflow-hidden">
            <Portrait
              src={getEmperorPortrait(state.emperor.age)}
              alt="陛下御容"
              size="hero"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#241D17] via-transparent to-transparent opacity-50" />
          </div>
          <div className="mt-3 text-center">
            <div className="font-serif text-sm tracking-[0.3em] text-[#c9bda4]">陛下御容</div>
            <div className="text-[10px] text-[#8f8571] mt-1 font-serif">
              {state.emperor.surname}{state.emperor.emperorName} · 建元「{state.emperor.eraName}」
            </div>
          </div>
        </motion.div>

        <div className="md:col-span-2 mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#3a352c] pt-5">
          <div className="flex items-center gap-2 text-xs text-[#8f8571]">
            {CORONATION_LINES.map((_, i) => (
              <span
                key={i}
                className={`inline-block w-2 h-2 rounded-full transition-colors ${
                  i === index ? 'bg-[#c0493d]' : i < index ? 'bg-[#6b6252]' : 'bg-[#37332b]'
                }`}
              />
            ))}
            <span className="ml-2 font-mono">{index + 1} / {CORONATION_LINES.length}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playSound('wood');
                onComplete();
              }}
              className="px-4 py-2 text-xs tracking-wide text-[#a99e88] hover:text-[#e8e0cf] transition-colors"
            >
              跳过文本
            </button>
            {index > 0 && (
              <button
                type="button"
                onClick={() => {
                  playSound('page');
                  setIndex((i) => i - 1);
                }}
                className="px-4 py-2 text-xs border border-[#4a4438] text-[#c9bda4] hover:bg-[#2a2620] transition-colors"
              >
                上一段
              </button>
            )}
            <button
              type="button"
              onClick={next}
              className="px-6 py-2.5 text-sm font-serif bg-[#8e3329] hover:bg-[#a63e32] text-[#f5ecdc] transition-colors"
            >
              {index >= CORONATION_LINES.length - 1 ? '登极践祚' : '续'}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
