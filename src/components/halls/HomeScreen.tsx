import React from 'react';
import { HALL_META } from '../../core/data/staticData';
import { BACKGROUNDS } from '../../core/data/portraits';
import { getHallBadges } from '../../core/engine/pendingTodos';
import { GameState, HallId } from '../../core/types/game';

interface HomeScreenProps {
  state: GameState;
  onGoHall: (hall: HallId) => void;
  /** 巡殿引导：当前应点击的高亮殿；非 null 时所有殿点击改为回调，不实际切换 */
  tourTarget?: HallId | null;
  onTourHallClick?: (hall: HallId) => void;
}

/**
 * 宫城主页：一幅俯瞰大图，点击图中殿宇直接跳转（2026-11-21 按宫城布局文档重做）。
 * 中轴自南向北：宣政殿 → 紫宸殿 → 清宁殿 → 崇元庙；
 * 东列（文）：司农寺（前）· 崇文殿（中）· 宗正寺（后）；
 * 西列（兵与察）：澄闻殿（前）· 枢密院（中）· 皇城司（后）。
 */
const PALACE_HALLS: HallId[] = [
  'xuanzheng', 'zichen', 'yuqin', 'zongmiao',
  'dasinong', 'wenhua', 'zongzheng',
  'chengwen', 'shumi', 'huangchengsi',
];

/** 各殿在宫城俯瞰图上的落点（百分比坐标，按文档布局） */
const HALL_POSITIONS: Record<string, { left: number; top: number }> = {
  xuanzheng:   { left: 50, top: 74 },
  zichen:      { left: 50, top: 53 },
  yuqin:       { left: 50, top: 34 },
  zongmiao:    { left: 50, top: 15 },
  dasinong:    { left: 17, top: 63 },
  wenhua:      { left: 21, top: 51 },
  zongzheng:   { left: 27.5, top: 40 },
  chengwen:    { left: 83, top: 63 },
  shumi:       { left: 79.5, top: 51.5 },
  huangchengsi:{ left: 73.5, top: 40.5 },
};

export const HomeScreen: React.FC<HomeScreenProps> = ({ state, onGoHall, tourTarget, onTourHallClick }) => {
  const hallBadges = getHallBadges(state);
  const hallBadge = (id: HallId): string => hallBadges[id] ?? '';
  const isTour = !!tourTarget;
  const clickHall = (id: HallId) => {
    if (isTour) onTourHallClick?.(id);
    else onGoHall(id);
  };

  return (
    <div className="space-y-4">
      <div className="hall-header">
        <div>
          <h2 className="font-serif text-2xl font-bold tracking-wide text-[var(--color-ink)]">大内宫城</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            {HALL_META.home.summary}
          </p>
        </div>
        <div className="text-xs text-[var(--color-ochre)] font-serif tracking-wider">
          {state.emperor.dynastyName} · {state.emperor.eraName} · 宫阙巍巍，八方在望
        </div>
      </div>

      {/* 宫城俯瞰大图 + 玄漆描金悬匾热点：点击殿宇匾额即前往（窄屏改用下方分组列表） */}
      <div className="hidden md:block relative w-full overflow-hidden border-2 border-[rgba(154,118,62,0.58)] bg-[#1B1613] shadow-[0_18px_46px_rgba(20,15,10,0.28)]">
        <img
          src={BACKGROUNDS.palaceMap}
          alt="宫城俯瞰全景，点击殿宇前往"
          className="w-full h-auto object-contain object-center block"
        />
        {/* 宣纸画卷暗角内框 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 shadow-[inset_0_0_42px_rgba(18,13,9,0.34)] ring-1 ring-inset ring-[rgba(226,194,126,0.35)]"
        />
        {PALACE_HALLS.map((id) => {
          const pos = HALL_POSITIONS[id];
          const badge = hallBadge(id);
          const targeted = isTour && tourTarget === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => clickHall(id)}
              title={targeted ? `${HALL_META[id].name} · 请点此殿听都知禀报` : `${HALL_META[id].name} · ${HALL_META[id].summary}`}
              className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none ${isTour && !targeted ? 'opacity-50' : ''}`}
              style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
            >
              {/* 宫殿玄漆描金悬匾 */}
              <span
                className={`relative px-2.5 py-1 border font-serif text-xs font-bold tracking-wider whitespace-nowrap shadow-[0_6px_18px_rgba(12,9,6,0.48)] transition-all duration-200 ${
                  targeted
                    ? 'bg-[var(--color-cinnabar)] border-[var(--color-gold-bright)] text-[#FFF9F0] scale-115 ring-4 ring-[rgba(226,194,126,0.45)] animate-pulse'
                    : 'bg-[rgba(25,20,17,0.9)] border-[rgba(200,162,90,0.68)] text-[var(--color-ivory)] group-hover:-translate-y-0.5 group-hover:bg-[var(--color-cinnabar-dark)] group-hover:border-[var(--color-gold-bright)] group-hover:text-white group-hover:shadow-[0_10px_24px_rgba(123,29,30,0.45)]'
                }`}
              >
                {HALL_META[id].name}
                {badge && (
                  <span className="absolute -top-2.5 -right-2.5 min-w-[18px] h-[18px] px-1 bg-[#B53132] border border-[var(--color-gold-bright)] text-[#FFF9F0] text-[10px] font-mono tabular-nums font-bold leading-[16px] text-center shadow-md">
                    {badge}
                  </span>
                )}
              </span>
              {/* 殿宇朱砂菱形坐标锚珠 */}
              <span
                aria-hidden="true"
                className={`mt-1.5 w-2.5 h-2.5 rotate-45 border transition-transform duration-200 shadow-[0_2px_6px_rgba(0,0,0,0.5)] ${
                  targeted
                    ? 'bg-[var(--color-gold-bright)] border-[var(--color-cinnabar)] scale-125'
                    : 'bg-[var(--color-cinnabar)] border-[var(--color-gold-bright)] group-hover:scale-125 group-hover:bg-[var(--color-gold-bright)]'
                }`}
              />
            </button>
          );
        })}
      </div>

      <p className="hidden md:block text-[11px] text-[var(--color-ink-muted)] font-serif tracking-wide text-center">
        中轴自南向北：宣政殿（议）· 紫宸殿（决）· 清宁殿（燕居）· 崇元庙（奉先）　｜　东列司农寺·崇文殿·宗正寺　｜　西列澄闻殿·枢密院·皇城司
      </p>

      {/* 窄屏：殿宇分组列表，触控目标放大，避免小图上热点拥挤 */}
      <div className="md:hidden grid grid-cols-2 gap-3">
        {([
          ['中轴 · 朝政', ['xuanzheng', 'zichen', 'yuqin', 'zongmiao']],
          ['东列 · 文治', ['dasinong', 'wenhua', 'zongzheng']],
          ['西列 · 兵察', ['chengwen', 'shumi', 'huangchengsi']],
        ] as Array<[string, HallId[]]>).map(([group, ids]) => (
          <div key={group} className="col-span-2 zone-section zone-display p-3">
            <div className="text-xs font-serif font-bold text-[var(--color-ochre)] mb-2 tracking-wide">{group}</div>
            <div className="grid grid-cols-2 gap-2">
              {ids.map((id) => {
                const badge = hallBadge(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => clickHall(id)}
                    className={`relative min-h-[46px] px-3 py-2 text-sm font-serif font-semibold border text-center transition-colors ${isTour && tourTarget !== id ? 'border-[rgba(138,108,62,0.28)] bg-[var(--color-paper)] text-[var(--color-ink)] opacity-55' : tourTarget === id ? 'border-2 border-[var(--color-cinnabar)] bg-[var(--color-cinnabar)] text-[#FFF9F0] ring-2 ring-[var(--color-gold)]/50 animate-pulse' : 'border-[rgba(138,108,62,0.36)] bg-gradient-to-b from-[#FBF8F1] to-[#EFE6D4] text-[var(--color-ink)] hover:border-[var(--color-cinnabar)] active:bg-[var(--color-paper-deep)]'}`}
                  >
                    {HALL_META[id].name}
                    {badge && (
                      <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 bg-[#B53132] border border-[var(--color-gold-bright)] text-[#FFF9F0] text-[10px] font-mono tabular-nums font-bold leading-[16px] text-center">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
