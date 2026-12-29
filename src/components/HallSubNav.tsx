import React, { useMemo } from 'react';
import { isXuanzhengMemorial } from '../core/data/memorialRouting';
import { activeDebateUsedThisSeason } from '../core/engine/activeDebateSystem';
import { DAIZHI_CAP, daizhiList } from '../core/engine/daizhiSystem';
import { buildVacancyOverview } from '../core/engine/vacancyOverview';
import { GameState, HallId } from '../core/types/game';
import { HALL_VIEWS } from './hallViews';

interface HallSubNavProps {
  state: GameState;
  activeHall: HallId;
  activeView: string;
  onSelectView: (hall: HallId, viewId: string) => void;
}

interface SubNavBadge {
  text: string;
  urgent?: boolean;
}

/**
 * 殿阁二级视图左侧立轴挂卷菜单：
 * - 仅当当前殿存在二级视图（宣政、紫宸、枢密、崇文、宗正）时渲染
 * - 采用淡雅绢宣浅色底与上下紫檀鎏金轴柄（天杆 / 地轴），切殿时微幅上下展卷
 * - 在文档流左侧实际占位，通过 sticky 视口高度容器 + my-auto 在顶栏与底栏之间上下居中
 * - 实时同步各二级视图的待办 / 在议 / 计数提示
 */
export const HallSubNav: React.FC<HallSubNavProps> = ({
  state,
  activeHall,
  activeView,
  onSelectView,
}) => {
  const views = HALL_VIEWS[activeHall];

  const badges = useMemo<Record<string, SubNavBadge>>(() => {
    const out: Record<string, SubNavBadge> = {};
    if (activeHall === 'xuanzheng') {
      const pending = state.memorials.filter((m) => !m.resolved && isXuanzhengMemorial(m)).length;
      if (pending > 0) out.memorials = { text: String(pending), urgent: true };
      if (state.courtDebate && !state.courtDebate.resolved) out.debate = { text: '在议', urgent: true };
      if (activeDebateUsedThisSeason(state)) out.activeConvening = { text: '已用' };
      if (state.grandCourt && !state.grandCourt.resolved) out.grandCourt = { text: '在议', urgent: true };
      const openImpeach = (state.impeachments ?? []).filter((c) => c.status !== 'closed').length;
      if (openImpeach > 0) out.impeachments = { text: String(openImpeach), urgent: true };
      const vac = buildVacancyOverview(state, false);
      if (vac.criticalCount > 0) out.vacancies = { text: String(vac.criticalCount), urgent: true };
      else if (vac.total > 0) out.vacancies = { text: String(vac.total) };
      const resolved = state.memorials.filter((m) => m.resolved && isXuanzhengMemorial(m)).slice(0, 24).length;
      if (resolved > 0) out.archive = { text: String(resolved) };
    } else if (activeHall === 'zichen') {
      const pending = state.memorials.filter((m) => !m.resolved && !isXuanzhengMemorial(m)).length;
      if (pending > 0) out.memorials = { text: String(pending), urgent: true };
      const activeCases = state.investigations.filter((i) => i.status !== 'closed');
      if (activeCases.length > 0) {
        const hasReady = activeCases.some((i) => i.status !== 'in_progress');
        out.cases = { text: String(activeCases.length), urgent: hasReady };
      }
    } else if (activeHall === 'wenhua') {
      const waitingCount = (state.talentPool ?? []).filter((t) => t.inHanlinWaiting).length;
      if (waitingCount > 0) out.rites = { text: String(waitingCount) };
      const pendingTurns = new Set(
        state.chronicle
          .filter((item) => item.notable && !state.chronicleAnnals?.[item.turn])
          .map((item) => item.turn),
      );
      if (pendingTurns.size > 0) out.chronicle = { text: String(pendingTurns.size), urgent: true };
      const starCount = (state.starchives ?? []).length;
      const shameCount = (state.shameArchives ?? []).length;
      const hanlinDzCount = daizhiList(state, 'civil').length;
      if (starCount > 0) out.starchives = { text: String(starCount) };
      if (shameCount > 0) out.shame = { text: String(shameCount) };
      if (hanlinDzCount > 0) out.hanlin = { text: `${hanlinDzCount}/${DAIZHI_CAP}` };
    } else if (activeHall === 'shumi') {
      const wuyingDzCount = daizhiList(state, 'military').length;
      if (wuyingDzCount > 0) out.affairs = { text: `${wuyingDzCount}/${DAIZHI_CAP}` };
    } else if (activeHall === 'zongzheng') {
      const branchCount = state.royals.filter((r) => r.relation === '远支宗室' && r.alive).length;
      const deceasedCount = state.royals.filter(
        (r) => !r.alive && (r.relation === '皇子' || r.relation === '皇女'),
      ).length;
      const externalCount = (state.externalRelatives ?? []).filter((r) => r.alive).length;
      if (branchCount > 0) out.branch = { text: String(branchCount) };
      if (deceasedCount > 0) out.deceased = { text: String(deceasedCount) };
      if (externalCount > 0) out.external = { text: String(externalCount) };
    }
    return out;
  }, [activeHall, state]);

  if (!views || views.length === 0) return null;

  return (
    <aside
      aria-label="殿内二级导航"
      className="sticky top-[74px] z-10 shrink-0 -mt-4 h-[calc(100vh-174px)] py-2 flex flex-col pointer-events-none"
    >
      <div
        key={activeHall}
        className="subnav-scroll-wrap pointer-events-auto my-auto max-h-full"
      >
        {/* 上卷轴·天杆与鎏金轴头 */}
        <div aria-hidden="true" className="subnav-scroll-rod subnav-scroll-rod-top">
          <span className="subnav-scroll-cap subnav-scroll-cap-left" />
          <span className="subnav-scroll-rod-bar" />
          <span className="subnav-scroll-cap subnav-scroll-cap-right" />
        </div>

        {/* 展开绢宣画心 */}
        <nav className="subnav-shell flex flex-col gap-1 overflow-y-auto">
          {views.map((view) => {
            const Icon = view.icon;
            const active = activeView === view.id;
            const badge = badges[view.id];
            return (
              <button
                key={view.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectView(activeHall, view.id)}
                className={`subnav-item group ${active ? 'subnav-item-active' : ''}`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? 'text-[var(--color-gold-bright)]'
                      : 'text-[#8C6634] group-hover:text-[var(--color-cinnabar)]'
                  }`}
                />
                <span className={`flex-1 truncate font-serif ${active ? 'text-[#FFFBF2]' : ''}`}>
                  {view.label}
                </span>
                {badge && (
                  <span
                    className={`font-mono tabular-nums text-[11px] leading-none shrink-0 ${
                      active
                        ? 'text-[var(--color-gold-bright)] font-semibold'
                        : badge.urgent
                        ? 'px-1.5 py-0.5 bg-[var(--color-cinnabar)] text-[#FFF9F0] border border-[rgba(226,194,126,0.45)] font-semibold'
                        : 'text-[#7A6B56]'
                    }`}
                  >
                    {badge.text}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* 下卷轴·地轴与鎏金轴头 */}
        <div aria-hidden="true" className="subnav-scroll-rod subnav-scroll-rod-bottom">
          <span className="subnav-scroll-cap subnav-scroll-cap-left" />
          <span className="subnav-scroll-rod-bar" />
          <span className="subnav-scroll-cap subnav-scroll-cap-right" />
        </div>
      </div>
    </aside>
  );
};
