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

export interface HallDockProps {
  activeHall: HallId;
  mapOpen?: boolean;
  hallBadges: Partial<Record<HallId, number>>;
  activeDisasterCount: number;
  longVacancies: number;
  onSelectHall: (hall: HallId) => void;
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
 * 底部居中一体化直角 Dock 中的宫城十殿导航段：
 * - 按「宫阙总览 | 前朝军国 | 考察内廷」以细竖线分组，直角无圆角
 * - 选中态采用深红实底 + 纯白图标与文字，角标反色保持高对比可读
 */
export const HallDock: React.FC<HallDockProps> = ({
  activeHall,
  mapOpen = false,
  hallBadges,
  activeDisasterCount,
  longVacancies,
  onSelectHall,
  onOpenVacancies,
}) => {
  return (
    <nav
      aria-label="宫城十殿"
      className="flex items-stretch h-full min-w-0 overflow-x-auto"
    >
      <div className="flex items-stretch h-full">
        {HALL_NAV_GROUPS.map((group, gi) => (
          <React.Fragment key={group.label}>
            {gi > 0 && (
              <span
                aria-hidden="true"
                className="w-px self-center h-9 bg-[rgba(200,162,90,0.22)] mx-1 shrink-0"
              />
            )}
            {group.halls.map((hid) => {
              const active = !mapOpen && activeHall === hid;
              const Icon = HALL_ICONS[hid];
              const badgeText = getBadgeLabel(hid, hallBadges, activeDisasterCount);
              return (
                <div key={hid} className="relative h-full shrink-0">
                  <button
                    type="button"
                    title={`${HALL_META[hid].name} · ${HALL_META[hid].subtitle}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onSelectHall(hid)}
                    className={`dock-item group ${active ? 'dock-item-active' : ''}`}
                  >
                    <Icon
                      className={`w-[21px] h-[21px] shrink-0 ${
                        active
                          ? 'text-[var(--color-gold-bright)]'
                          : 'text-[var(--color-ivory-muted)] group-hover:text-[var(--color-gold-bright)]'
                      }`}
                    />
                    <span
                      className={`font-serif text-[13px] font-semibold leading-none mt-1.5 whitespace-nowrap ${
                        active ? 'text-white' : 'text-[var(--color-ivory)]/90 group-hover:text-white'
                      }`}
                    >
                      {HALL_META[hid].name}
                    </span>
                  </button>

                  {/* 常规待办 / 灾情右上直角角标 */}
                  {badgeText && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-1 right-1 min-w-[16px] h-[16px] px-1 text-[10px] font-mono tabular-nums font-semibold leading-[15px] text-center border ${
                        active
                          ? 'bg-[var(--color-ivory)] text-[var(--color-cinnabar-dark)] border-[var(--color-gold-bright)]'
                          : 'bg-[#B53132] text-[#FFF9F0] border-[rgba(226,194,126,0.45)]'
                      }`}
                    >
                      {badgeText}
                    </span>
                  )}

                  {/* 宣政殿久缺直达角标（≥6季空缺时可点击直达「铨政·缺阙台」） */}
                  {hid === 'xuanzheng' && longVacancies > 0 && (
                    <button
                      type="button"
                      title={`${longVacancies} 个官位悬缺逾六季，点击直达铨政缺阙台`}
                      aria-label={`${longVacancies} 个官位悬缺逾六季，查看缺阙台`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenVacancies();
                      }}
                      className={`absolute top-1 left-1 min-w-[16px] h-[16px] px-1 text-[10px] font-mono tabular-nums font-bold leading-[15px] text-center border hover:brightness-110 ${
                        active
                          ? 'bg-[var(--color-ivory)] text-[var(--color-ochre)] border-[var(--color-gold-bright)]'
                          : 'bg-[#B67A2E] text-[#FFF9F0] border-[rgba(226,194,126,0.5)]'
                      }`}
                    >
                      缺{longVacancies}
                    </button>
                  )}
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </nav>
  );
};

export const HallSidebar = HallDock;
