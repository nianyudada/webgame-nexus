import React, { useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Check, ScrollText, X } from 'lucide-react';
import {
  ENTRY_ARCHIVE_NAME,
  GOVERNANCE_ARCHIVE_SECTIONS,
  LETTER_SECTIONS,
} from '../core/data/tutorialText';
import { GameState } from '../core/types/game';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';

/** 四角鎏金如意云角纹 SVG（用于先帝遗诏锦匣与内芯四角） */
const CornerFretwork: React.FC<{ position: 'tl' | 'tr' | 'bl' | 'br'; tone?: 'gold' | 'cinnabar' }> = ({
  position,
  tone = 'gold',
}) => {
  const posClass =
    position === 'tl'
      ? 'top-1.5 left-1.5'
      : position === 'tr'
      ? 'top-1.5 right-1.5 -scale-x-100'
      : position === 'bl'
      ? 'bottom-1.5 left-1.5 -scale-y-100'
      : 'bottom-1.5 right-1.5 -scale-x-100 -scale-y-100';
  const stroke = tone === 'cinnabar' ? '#9E2A2B' : '#DBAF56';
  const accent = tone === 'cinnabar' ? '#C69546' : '#F4DDA8';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      fill="none"
      className={`pointer-events-none select-none absolute w-5 h-5 ${posClass}`}
    >
      <path
        d="M2 24 V2 H24"
        stroke={stroke}
        strokeWidth="1.4"
        strokeOpacity="0.82"
      />
      <path
        d="M6 20 V6 H20"
        stroke={accent}
        strokeWidth="0.9"
        strokeOpacity="0.72"
      />
      <path
        d="M6 12 H12 V6"
        stroke={stroke}
        strokeWidth="1"
        strokeOpacity="0.7"
      />
      <rect x="2" y="2" width="3.5" height="3.5" fill={accent} fillOpacity="0.78" />
    </svg>
  );
};

/** 紫檀鎏金卷轴横杆（圣旨/遗诏上下轴头装饰） */
const ImperialScrollRod: React.FC<{ position: 'top' | 'bottom' }> = ({ position }) => (
  <div
    aria-hidden="true"
    className={`relative flex items-center w-full select-none pointer-events-none ${
      position === 'top' ? '-mb-px' : '-mt-px'
    }`}
  >
    {/* 左轴头 */}
    <div className="w-3.5 sm:w-4 h-3.5 shrink-0 bg-gradient-to-b from-[#F4DDA8] via-[#C99B44] to-[#7A5418] border border-[#5A3A0E] shadow-sm" />
    <div className="w-1.5 h-2.5 shrink-0 bg-[#4A251B] border-y border-[#9E7532]" />
    {/* 主轴杆 */}
    <div className="flex-1 h-2.5 bg-gradient-to-b from-[#5A3425] via-[#341B14] to-[#1D0E0A] border-y border-[rgba(229,198,130,0.58)] relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-px bg-[rgba(255,238,186,0.42)]" />
    </div>
    {/* 右轴头 */}
    <div className="w-1.5 h-2.5 shrink-0 bg-[#4A251B] border-y border-[#9E7532]" />
    <div className="w-3.5 sm:w-4 h-3.5 shrink-0 bg-gradient-to-b from-[#F4DDA8] via-[#C99B44] to-[#7A5418] border border-[#5A3A0E] shadow-sm" />
  </div>
);

/**
 * 先帝遗诏特殊提醒弹窗（letter 阶段御前呈递）：
 * - 结合既有龙凤祥云锦、八宝团寿锦、缠枝莲带、藤蔓带与回纹底纹打造「紫檀描金圣旨锦匣」形制
 * - 支持「启匣展诏」立即展阅全文，亦支持「暂置御案」收起为右下角御匣浮标（不锁死玩家浏览紫宸殿）
 */
export const LegacyEdictNotice: React.FC<{
  eunuchName: string;
  dynastyName: string;
  eraName: string;
  readCount: number;
  onOpenEdict: () => void;
}> = ({ eunuchName, dynastyName, eraName, readCount, onOpenEdict }) => {
  const [minimized, setMinimized] = useState(false);

  useEscapeClose(() => setMinimized(true), !minimized);

  if (minimized) {
    return (
      <motion.button
        type="button"
        onClick={() => {
          playSound('page');
          onOpenEdict();
        }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        title="点击启匣展阅先帝遗诏"
        className="fixed right-5 bottom-[calc(var(--dock-height)+1.75rem)] z-40 imperial-edict-mini-trigger flex items-center gap-3 px-4 py-2.5 text-left cursor-pointer"
      >
        <span className="imperial-edict-seal w-8 h-8 text-[11px]">遗诏</span>
        <span className="flex flex-col leading-tight">
          <span className="font-display text-sm tracking-[0.14em] text-[#FFF8EB]">
            先帝遗诏 · 待启
          </span>
          <span className="text-[11px] font-serif text-[#DFC58E] mt-0.5">
            点击启匣展阅御笔
          </span>
        </span>
      </motion.button>
    );
  }

  return (
    <motion.div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[rgba(18,12,8,0.58)] backdrop-blur-[2px] px-4 py-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="legacy-edict-notice-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[540px] flex flex-col items-center"
      >
        <ImperialScrollRod position="top" />

        {/* 圣旨锦匣主体（外紫檀龙凤祥云锦 + 缠枝莲金带 + 浅金明黄锦绫裱边 + 纯素宣纸正文） */}
        <div className="w-[calc(100%-1.25rem)] imperial-edict-shell overflow-hidden shadow-[0_28px_64px_rgba(8,4,2,0.68)]">
          {/* 顶部缠枝莲鎏金锦带 */}
          <div className="imperial-edict-lotus-trim h-5" aria-hidden="true" />

          {/* 紫檀龙凤祥云锦抬头 */}
          <div className="imperial-edict-header relative px-7 pt-5 pb-5 text-center border-b border-[rgba(229,198,130,0.45)]">
            <CornerFretwork position="tl" tone="gold" />
            <CornerFretwork position="tr" tone="gold" />

            <button
              type="button"
              onClick={() => {
                playSound('wood');
                setMinimized(true);
              }}
              aria-label="暂置御案"
              title="暂置御案（可随时于右下角重启）"
              className="absolute top-3 right-3 p-1.5 text-[#DFC58E]/80 hover:text-[#FFF8EB] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center gap-2 text-[11px] font-serif tracking-[0.26em] text-[#E8CA87] mb-2.5">
              <span>大行皇帝亲笔封存</span>
              <span aria-hidden="true" className="text-[#C8A25A]/60">·</span>
              <span>紫宸御案待启</span>
            </div>

            <div className="flex items-center justify-center gap-3.5">
              <span className="imperial-edict-seal w-9 h-9 text-xs" aria-hidden="true">
                御宝
              </span>
              <h2
                id="legacy-edict-notice-title"
                className="font-display text-3xl sm:text-[34px] tracking-[0.22em] text-[#FFF8EB] drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
              >
                先帝遗诏
              </h2>
            </div>

            <p className="mt-2 text-xs font-serif tracking-[0.14em] text-[#DFC58E]/90">
              {dynastyName}·{eraName}新政启幕 · 敬呈御览
            </p>
          </div>

          {/* 明黄八宝团寿祥云锦绫裱边 + 素宣正文内芯 */}
          <div className="imperial-edict-silk-mount p-4 sm:p-5">
            <div className="relative bg-[#FFFBF2] border border-[rgba(161,42,43,0.34)] shadow-[inset_0_0_0_3px_#FFFBF2,inset_0_0_0_4px_rgba(196,152,74,0.42)] px-6 py-5">
              <CornerFretwork position="tl" tone="cinnabar" />
              <CornerFretwork position="tr" tone="cinnabar" />
              <CornerFretwork position="bl" tone="cinnabar" />
              <CornerFretwork position="br" tone="cinnabar" />

              <p className="text-xs font-serif tracking-wider text-[var(--color-cinnabar)] mb-2.5">
                入内内侍省都知 · {eunuchName} 跪呈遗匣
              </p>

              <p className="font-serif text-[15px] leading-[1.95] text-[var(--color-ink)]">
                “先帝龙驭上宾前，屏退左右，手书治国遗笔八条封入紫檀龙纹御匣，敕命非新君亲启不得展阅。今已奉置紫宸殿御案，伏请陛下启匣圣览。”
              </p>

              <div className="mt-4 pt-3.5 border-t border-[rgba(154,122,68,0.24)] flex items-center justify-between gap-3">
                <div className="text-xs font-serif text-[var(--color-ink-muted)] space-y-0.5">
                  <div>
                    共 {LETTER_SECTIONS.length} 条治国遗笔
                    {readCount > 0 && (
                      <span className="text-[var(--color-cinnabar)]">
                        {' '}· 已阅 {readCount}/{LETTER_SECTIONS.length}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px]">阅毕自动收入紫宸殿「{ENTRY_ARCHIVE_NAME}」，随时可重阅</div>
                </div>

                {/* 落款朱砂御印 */}
                <div
                  aria-hidden="true"
                  className="shrink-0 w-10 h-10 border border-[var(--color-cinnabar)]/75 bg-[rgba(161,42,43,0.06)] flex items-center justify-center p-0.5"
                >
                  <div className="w-full h-full border border-[var(--color-cinnabar)]/55 flex items-center justify-center font-display text-[11px] leading-[1.08] tracking-wider text-[var(--color-cinnabar)] text-center">
                    先帝
                    <br />
                    遗笔
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 底部紫檀藤蔓回纹操作带 */}
          <div className="imperial-edict-footer px-6 py-4 border-t border-[rgba(229,198,130,0.42)] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                playSound('wood');
                setMinimized(true);
              }}
              className="btn-base btn-hud btn-md text-xs font-serif tracking-wide"
            >
              暂置御案
            </button>

            <button
              type="button"
              onClick={() => {
                playSound('page');
                onOpenEdict();
              }}
              className="imperial-edict-cta px-6 py-2.5 text-sm font-serif font-semibold tracking-[0.16em] inline-flex items-center gap-2"
            >
              <ScrollText className="w-4 h-4 shrink-0" />
              <span>启匣展诏</span>
            </button>
          </div>

          {/* 底部缠枝莲鎏金锦带 */}
          <div className="imperial-edict-lotus-trim h-4" aria-hidden="true" />
        </div>

        <ImperialScrollRod position="bottom" />
      </motion.div>
    </motion.div>
  );
};

/** 先帝遗诏展卷正本弹窗：紫檀龙凤祥云锦匣形制，逐段展阅八条遗笔与治国要略，可速览、可收进御案旧档。 */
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
  const [source, setSource] = useState<'letter' | 'archive'>('letter');
  const sections = source === 'letter' ? LETTER_SECTIONS : GOVERNANCE_ARCHIVE_SECTIONS;
  const [activeId, setActiveId] = useState<string>(
    LETTER_SECTIONS.find((s) => !readIds.includes(s.id))?.id ?? LETTER_SECTIONS[0].id,
  );
  const active = sections.find((s) => s.id === activeId) ?? sections[0];
  const allRead = LETTER_SECTIONS.every((s) => readIds.includes(s.id));

  useEscapeClose(onClose, true);

  const selectSection = (id: string) => {
    if (activeId !== id) playSound('page');
    setActiveId(id);
    if (!readIds.includes(id)) onReadSection(id);
  };

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(16,11,7,0.68)] backdrop-blur-sm px-4 py-6 sm:py-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label="先帝遗诏"
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-4xl max-h-[90vh] flex flex-col items-center"
      >
        <ImperialScrollRod position="top" />

        <div className="w-[calc(100%-1rem)] flex-1 min-h-0 flex flex-col imperial-edict-shell overflow-hidden shadow-[0_32px_72px_rgba(6,3,1,0.72)]">
          {/* 顶部缠枝莲金带 */}
          <div className="imperial-edict-lotus-trim h-4 shrink-0" aria-hidden="true" />

          {/* 紫檀龙凤祥云锦抬头 */}
          <div className="imperial-edict-header relative shrink-0 px-6 sm:px-8 pt-5 pb-4 border-b border-[rgba(229,198,130,0.45)] flex items-start justify-between gap-4">
            <CornerFretwork position="tl" tone="gold" />
            <CornerFretwork position="tr" tone="gold" />

            <div className="flex items-start gap-3.5 min-w-0">
              <span className="imperial-edict-seal w-10 h-10 text-xs mt-0.5 shrink-0" aria-hidden="true">
                遗诏
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-serif tracking-[0.22em] text-[#E8CA87] mb-1">
                  大行皇帝御笔 · 紫宸殿封存
                </div>
                <h2 className="font-display text-2xl sm:text-[28px] tracking-[0.16em] text-[#FFF8EB] leading-tight">
                  先帝遗诏
                </h2>
                <p className="text-xs font-serif text-[#DFC58E]/90 mt-1">
                  {eunuchName}捧紫檀龙纹遗匣呈览：“先帝龙驭上宾前，手书数纸，命臣候新君御极后呈览。”
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="btn-base btn-hud btn-sm text-xs shrink-0 gap-1"
            >
              <span>合卷</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 卷轴正文双栏（左锦绫目录 + 右素宣御笔） */}
          <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
            {/* 左：明黄祥云锦绫目录 */}
            <aside className="sm:w-52 shrink-0 overflow-y-auto border-b sm:border-b-0 sm:border-r border-[rgba(154,122,68,0.34)] imperial-edict-silk-mount py-3">
              <div className="px-3 pb-2.5 mb-2 border-b border-[rgba(154,122,68,0.28)] flex sm:flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (source !== 'letter') playSound('page');
                    setSource('letter');
                    setActiveId(LETTER_SECTIONS[0].id);
                  }}
                  className={`flex-1 sm:flex-none text-left px-2.5 py-1.5 text-xs font-serif border transition-colors ${
                    source === 'letter'
                      ? 'bg-[#7F1D1E] text-[#FFF8EB] border-[rgba(229,198,130,0.65)] font-semibold'
                      : 'bg-[rgba(255,251,242,0.72)] text-[var(--color-ink-soft)] border-[rgba(154,122,68,0.28)] hover:bg-[#FFFBF2] hover:text-[var(--color-ink)]'
                  }`}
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
                  className={`flex-1 sm:flex-none text-left px-2.5 py-1.5 text-xs font-serif border transition-colors ${
                    source === 'archive'
                      ? 'bg-[#7F1D1E] text-[#FFF8EB] border-[rgba(229,198,130,0.65)] font-semibold'
                      : 'bg-[rgba(255,251,242,0.72)] text-[var(--color-ink-soft)] border-[rgba(154,122,68,0.28)] hover:bg-[#FFFBF2] hover:text-[var(--color-ink)]'
                  }`}
                >
                  御案旧档 · 治国要略
                </button>
              </div>

              <div className="px-2 space-y-1 flex sm:flex-col overflow-x-auto sm:overflow-x-visible">
                {sections.map((s) => {
                  const read = readIds.includes(s.id);
                  const isActive = activeId === s.id;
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
                      className={`shrink-0 sm:w-full text-left px-3 py-2 text-xs font-serif transition-colors flex items-center justify-between gap-2 border ${
                        isActive
                          ? 'bg-[#FFFBF2] text-[var(--color-cinnabar)] border-[rgba(161,42,43,0.48)] font-semibold shadow-xs'
                          : 'bg-transparent text-[var(--color-ink-soft)] border-transparent hover:bg-[rgba(255,251,242,0.65)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      <span className="truncate">{s.title}</span>
                      {source === 'letter' && (
                        read ? (
                          <Check className="w-3.5 h-3.5 shrink-0 text-[var(--color-jade)]" />
                        ) : (
                          <span className="text-[10px] text-[var(--color-ink-muted)] shrink-0">未阅</span>
                        )
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* 右：纯净素宣御笔正文 */}
            <div className="flex-1 min-h-0 overflow-y-auto bg-[#FFFBF2] relative px-6 sm:px-9 py-6 sm:py-7">
              <div className="relative border border-[rgba(154,122,68,0.26)] bg-[#FFFDF8] px-6 sm:px-8 py-6">
                <CornerFretwork position="tl" tone="cinnabar" />
                <CornerFretwork position="tr" tone="cinnabar" />
                <CornerFretwork position="bl" tone="cinnabar" />
                <CornerFretwork position="br" tone="cinnabar" />

                <div className="flex items-center justify-between gap-3 pb-3 mb-5 border-b border-[rgba(161,42,43,0.22)]">
                  <h3 className="font-display text-2xl tracking-[0.12em] text-[var(--color-ink)]">
                    {active.title}
                  </h3>
                  <span className="text-[11px] font-serif text-[var(--color-cinnabar)] inline-flex items-center gap-1 shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{source === 'letter' ? '先帝御笔' : '御案要略'}</span>
                  </span>
                </div>

                <div className="space-y-4">
                  {active.paragraphs.map((p, i) => (
                    <p key={i} className="font-serif text-[15px] leading-[2.05] text-[var(--color-ink)]">
                      {p}
                    </p>
                  ))}
                </div>

                {active.note && (
                  <div className="mt-7 pt-4 border-t border-[rgba(154,122,68,0.24)]">
                    <div className="text-[11px] font-serif font-semibold tracking-wider text-[var(--color-ochre)] mb-1">
                      御案朱注
                    </div>
                    <p className="font-serif text-xs leading-relaxed text-[var(--color-ink-muted)]">
                      {active.note}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 底部紫檀藤蔓回纹底栏 */}
          <div className="imperial-edict-footer shrink-0 px-6 sm:px-8 py-3.5 border-t border-[rgba(229,198,130,0.42)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-serif text-[#DFC58E] tabular-nums">
              已阅 {readIds.length} / {LETTER_SECTIONS.length} 段
              {allRead ? ' · 全文已览' : ''}
              {archived ? ` · 已收入「${ENTRY_ARCHIVE_NAME}」` : ''}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onSkipAll}
                className="btn-base btn-hud btn-sm text-xs font-serif"
              >
                速览全文
              </button>
              <button
                type="button"
                onClick={onArchive}
                className="imperial-edict-cta px-5 py-2 text-xs font-serif font-semibold tracking-[0.12em]"
              >
                {archived ? '收匣存案并重阅' : '收起遗匣，收入御案旧档'}
              </button>
            </div>
          </div>

          {/* 底部缠枝莲金带 */}
          <div className="imperial-edict-lotus-trim h-3.5 shrink-0" aria-hidden="true" />
        </div>

        <ImperialScrollRod position="bottom" />
      </motion.div>
    </motion.div>
  );
};
