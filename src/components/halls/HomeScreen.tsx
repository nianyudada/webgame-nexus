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
      <div className="pb-2 border-b border-[rgba(31,28,24,0.12)] flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[var(--color-ink)]">宫城</h2>
          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
            {HALL_META.home.summary}
          </p>
        </div>
        <div className="text-xs text-[var(--color-ink-muted)] font-serif">
          {state.emperor.dynastyName} · {state.emperor.eraName} · 宫阙巍巍，八方在望
        </div>
      </div>

      {/* 宫城俯瞰大图 + 殿宇热点：点击图片上的殿名即前往（窄屏改用下方分组列表） */}
      <div className="hidden md:block relative w-full overflow-hidden border border-[rgba(31,28,24,0.22)] bg-[var(--color-paper-muted)] shadow-sm">
        <img
          src={BACKGROUNDS.palaceMap}
          alt="宫城俯瞰全景，点击殿宇前往"
          className="w-full h-auto object-contain object-center"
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
              className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none ${isTour && !targeted ? 'opacity-55' : ''}`}
              style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
            >
              <span className={`relative flex items-center justify-center w-8 h-8 rounded-full border-2 border-[var(--color-cinnabar)] bg-[var(--color-paper-bright)]/95 shadow-md transition-transform ${targeted ? 'scale-125 ring-4 ring-[var(--color-cinnabar)]/40 animate-pulse' : 'group-hover:scale-125 group-hover:bg-[var(--color-cinnabar)]'}`}>
                <span className={`w-2 h-2 rounded-full bg-[var(--color-cinnabar)] ${targeted ? '' : 'group-hover:bg-[var(--color-paper-bright)]'}`} />
                {badge && (
                  <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-[10px] font-mono leading-[18px] text-center">
                    {badge}
                  </span>
                )}
              </span>
              <span className={`mt-1 px-2 py-0.5 bg-[var(--color-paper-bright)]/95 border font-serif text-xs font-bold shadow whitespace-nowrap ${targeted ? 'border-[var(--color-cinnabar)] text-[var(--color-cinnabar)]' : 'border-[rgba(31,28,24,0.2)] text-[var(--color-ink)] group-hover:text-[var(--color-cinnabar)] group-hover:border-[var(--color-cinnabar)]'}`}>
                {HALL_META[id].name}
              </span>
            </button>
          );
        })}
      </div>

      <p className="hidden md:block text-[11px] text-[var(--color-ink-muted)] font-serif text-center">
        中轴自南向北：宣政殿（议）· 紫宸殿（决）· 清宁殿（燕居）· 崇元庙（奉先）　｜　东列司农寺·崇文殿·宗正寺　｜　西列澄闻殿·枢密院·皇城司
      </p>

      {/* 窄屏：殿宇分组列表，触控目标放大，避免小图上热点拥挤 */}
      <div className="md:hidden grid grid-cols-2 gap-3">
        {([
          ['中轴 · 朝政', ['xuanzheng', 'zichen', 'yuqin', 'zongmiao']],
          ['东列 · 文治', ['dasinong', 'wenhua', 'zongzheng']],
          ['西列 · 兵察', ['chengwen', 'shumi', 'huangchengsi']],
        ] as Array<[string, HallId[]]>).map(([group, ids]) => (
          <div key={group} className="col-span-2 p-3 bg-[var(--color-paper-bright)] border border-[rgba(31,28,24,0.14)]">
            <div className="text-xs font-serif font-bold text-[var(--color-ink-soft)] mb-2">{group}</div>
            <div className="grid grid-cols-2 gap-2">
              {ids.map((id) => {
                const badge = hallBadge(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => clickHall(id)}
                    className={`relative min-h-[46px] px-3 py-2 text-sm font-serif text-[var(--color-ink)] bg-[var(--color-paper)] border text-center ${isTour && tourTarget !== id ? 'border-[rgba(31,28,24,0.28)] opacity-55' : tourTarget === id ? 'border-2 border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] ring-2 ring-[var(--color-cinnabar)]/30 animate-pulse' : 'border-[rgba(31,28,24,0.28)] hover:bg-[var(--color-paper-muted)] active:bg-[var(--color-paper-deep)]'}`}
                  >
                    {HALL_META[id].name}
                    {badge && (
                      <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--color-cinnabar)] text-[var(--color-paper-bright)] text-[10px] font-mono leading-[18px] text-center">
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
