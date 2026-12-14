import React from 'react';
import {
  BookOpen,
  Castle,
  Coins,
  Crown,
  Flame,
  Heart,
  Landmark,
  Scale,
  ScrollText,
  Shield,
  Swords,
  type LucideIcon,
} from 'lucide-react';
import { HALL_META } from '../core/data/staticData';
import { HallId } from '../core/types/game';
import { HALL_VIEWS } from './hallViews';

export const HALL_ICONS: Record<HallId, LucideIcon> = {
  home: Castle,
  xuanzheng: Landmark,
  zichen: ScrollText,
  shumi: Swords,
  dasinong: Coins,
  chengwen: Scale,
  huangchengsi: Shield,
  zongzheng: Crown,
  wenhua: BookOpen,
  yuqin: Heart,
  zongmiao: Flame,
};

interface HallNavGroup {
  label: string;
  halls: HallId[];
}

const HALL_NAV_GROUPS: HallNavGroup[] = [
  { label: '宫阙总览', halls: ['home'] },
  { label: '前朝军国', halls: ['xuanzheng', 'zichen', 'shumi', 'dasinong'] },
  { label: '考察内廷', halls: ['chengwen', 'huangchengsi', 'zongzheng', 'wenhua', 'yuqin', 'zongmiao'] },
];

const ALL_HALLS: HallId[] = HALL_NAV_GROUPS.flatMap((g) => g.halls);

interface HallSidebarProps {
  activeHall: HallId;
  /** 当前选中的子视图 id（仅用于侧栏高亮，实际切换由 onSelectView 的 focus token 驱动殿组件） */
  activeView?: string | null;
  hallBadges: Partial<Record<HallId, number>>;
  activeDisasterCount: number;
  longVacancies: number;
  onSelectHall: (hall: HallId) => void;
  /** 点击第三层视图：由 App 转成 { hall, view, token } 发给殿组件 */
  onSelectView?: (hall: HallId, view: string) => void;
  onOpenVacancies: () => void;
}

function getBadgeLabel(
  hid: HallId,
  hallBadges: Partial<Record<HallId, number>>,
  activeDisasterCount: number,
): string | null {
  const badge = hallBadges[hid];
  if (badge) return String(badge);
  if (hid === 'dasinong' && activeDisasterCount > 0) return `灾${activeDisasterCount}`;
  return null;
}

/**
 * 宫城十殿一级导航：
 * - 桌面端（md 及以上）：左侧固定竖向导航栏，按「宫阙总览 / 前朝军国 / 考察内廷」分区并配语义图标
 * - 移动端（< md）：顶部单行可横向滚动条，保持相同图标与待办提示
 */
export const HallSidebar: React.FC<HallSidebarProps> = ({
  activeHall,
  activeView,
  hallBadges,
  activeDisasterCount,
  longVacancies,
  onSelectHall,
  onSelectView,
  onOpenVacancies,
}) => {
  return (
    <>
      {/* 移动端紧凑横向条（避免窄屏挤压正文） */}
      <nav
        aria-label="宫城十殿"
        className="md:hidden bg-[var(--color-paper-muted)]/75 border-b border-[rgba(31,28,24,0.12)] px-3 py-1.5 overflow-x-auto"
      >
        <div className="flex items-center gap-1">
          {ALL_HALLS.map((hid) => {
            const active = activeHall === hid;
            const Icon = HALL_ICONS[hid];
            const badgeText = getBadgeLabel(hid, hallBadges, activeDisasterCount);
            return (
              <button
                key={hid}
                type="button"
                title={HALL_META[hid].subtitle}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectHall(hid)}
                className={`hall-nav-item !w-auto !px-2.5 !py-1.5 !min-h-[34px] text-xs ${
                  active ? 'hall-nav-item-active' : ''
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink-muted)]'
                  }`}
                />
                <span className="font-serif font-semibold">{HALL_META[hid].name}</span>
                {badgeText && (
                  <span className="font-mono tabular-nums text-[11px] text-[var(--color-cinnabar)]">
                    {badgeText}
                  </span>
                )}
                {hid === 'xuanzheng' && longVacancies > 0 && (
                  <span
                    role="button"
                    tabIndex={0}
                    title={`${longVacancies} 个官位悬缺逾六季，点击查铨政缺阙台`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenVacancies();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                        onOpenVacancies();
                      }
                    }}
                    className="min-w-[16px] h-4 px-1 inline-flex items-center justify-center text-[10px] font-mono font-bold text-white bg-[var(--color-cinnabar)] rounded-full hover:brightness-110"
                  >
                    {longVacancies}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* 桌面端左侧竖向一级导航 */}
      <aside
        aria-label="宫城十殿"
        className="hidden md:flex flex-col w-[204px] lg:w-[220px] shrink-0 border-r border-[rgba(31,28,24,0.12)] bg-[var(--color-paper-muted)]/55 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto"
      >
        <nav className="p-3 space-y-4">
          {HALL_NAV_GROUPS.map((group, gi) => (
            <div
              key={group.label}
              className={gi > 0 ? 'pt-3 border-t border-[rgba(31,28,24,0.1)]' : ''}
            >
              <div className="px-2.5 mb-1.5 text-[11px] font-medium tracking-[0.08em] text-[var(--color-ink-muted)] select-none">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.halls.map((hid) => {
                  const active = activeHall === hid;
                  const Icon = HALL_ICONS[hid];
                  const badgeText = getBadgeLabel(hid, hallBadges, activeDisasterCount);
                  const subViews = HALL_VIEWS[hid];
                  return (
                    <React.Fragment key={hid}>
                    <button
                      type="button"
                      title={HALL_META[hid].subtitle}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => onSelectHall(hid)}
                      className={`hall-nav-item ${active ? 'hall-nav-item-active' : ''}`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          active
                            ? 'text-[var(--color-cinnabar)]'
                            : 'text-[var(--color-ink-muted)] group-hover:text-[var(--color-ink)]'
                        }`}
                      />
                      <span className="font-serif text-sm font-semibold truncate">
                        {HALL_META[hid].name}
                      </span>
                      <span className="ml-auto flex items-center gap-1.5 shrink-0">
                        {badgeText && (
                          <span
                            className={`font-mono tabular-nums text-[11px] ${
                              active ? 'text-[var(--color-cinnabar)] font-semibold' : 'text-[var(--color-cinnabar)]'
                            }`}
                          >
                            {badgeText}
                          </span>
                        )}
                        {/* 铨政久缺提示：≥6季空缺时常亮，点击直达「铨政·缺阙台」 */}
                        {hid === 'xuanzheng' && longVacancies > 0 && (
                          <span
                            role="button"
                            tabIndex={0}
                            title={`${longVacancies} 个官位悬缺逾六季，点击查铨政缺阙台`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenVacancies();
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.stopPropagation();
                                onOpenVacancies();
                              }
                            }}
                            className="min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center text-[10px] font-mono tabular-nums font-bold text-white bg-[var(--color-cinnabar)] rounded-full hover:brightness-110 cursor-pointer"
                          >
                            {longVacancies}
                          </span>
                        )}
                      </span>
                    </button>
                    {/* 第三层：当前殿的子视图常驻树，点一次直达；仅展开 active 殿且注册了视图的情况 */}
                    {active && subViews && subViews.length > 0 && (
                      <div className="ml-3 pl-2 border-l border-[rgba(31,28,24,0.12)] space-y-px pb-1">
                        {subViews.map((v) => {
                      const viewActive = activeView === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          title={v.label}
                          aria-current={viewActive ? 'page' : undefined}
                          onClick={() => onSelectView?.(hid, v.id)}
                          className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded text-[12px] leading-snug transition-colors ${
                            viewActive
                              ? 'bg-[var(--color-cinnabar)]/10 text-[var(--color-cinnabar)] font-medium'
                              : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-paper-deep)]/40 hover:text-[var(--color-ink)]'
                          }`}
                        >
                          <span className={`w-1 h-1 rounded-full shrink-0 ${viewActive ? 'bg-[var(--color-cinnabar)]' : 'bg-[var(--color-ink-muted)]/50'}`} />
                          <span className="truncate">{v.label}</span>
                        </button>
                        );
                        })}
                      </div>
                    )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
};
