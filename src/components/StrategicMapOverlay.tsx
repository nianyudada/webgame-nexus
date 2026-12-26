import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Compass, Swords, X } from 'lucide-react';
import { DaoId, FrontierZone, GameState, GreatWallSegmentId } from '../core/types/game';
import { MemoTarget } from '../core/engine/memoNotes';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { MAP_VIEW_MODES, MapJumpFocus, MapSelectionKind, MapViewMode, StrategicMap } from './StrategicMap';
import { playSound } from '../core/utils/sound';

interface StrategicMapOverlayProps {
  state: GameState;
  /** 殿内「于舆图查看」携带的纯 UI 定位：打开时预置战守视图与选中目标 */
  initialFocus?: MapJumpFocus | null;
  /** 是否启用 3D 沙盘舆图（默认 false，使用经典 2D 古舆图） */
  enable3D?: boolean;
  onViewModeChange?: (mode: MapViewMode) => void;
  onClose: () => void;
  onGoShumi: (focus?: MapJumpFocus) => void;
  onGoDasinong?: () => void;
  onInspectOffice?: (officeId: string) => void;
  onInspectOfficial?: (officialId: string) => void;
  onOpenMemo?: (target: MemoTarget) => void;
  onRecruit?: (daoId: DaoId, source: 'stream' | 'cross_stream' | 'civilian', count?: number) => void;
  onRequestTuntianDeploy?: (fromDaoId: DaoId, toDaoId: DaoId, troops: number, seasons: number) => void;
  onDispatchReinforcement?: (siegeId: string, fromDaoId: DaoId) => void;
  onTransferGuard?: (toGuard: boolean) => void;
  onDrillGuard?: () => void;
  onOrderGreatWallSegment?: (segmentId: GreatWallSegmentId) => void;
  onOpenWarCouncil?: (
    zoneId: string,
    sourceDaoId: DaoId,
    armySource: 'dao' | 'guard',
    purpose: 'conquest' | 'punitive'
  ) => void;
  onOpenRecoverCouncil?: (pfId: string, sourceDaoId: DaoId) => void;
}

const VIEW_MODE_ICONS: Record<MapViewMode, React.ComponentType<{ className?: string }>> = {
  overview: Compass,
  census: BookOpen,
  war: Swords,
};

/**
 * 全局九州舆图浮层（由底部 Dock 最左侧独立「舆图」入口唤起）：
 * - 全屏黑色半透明遮罩覆盖整个画面（含顶栏与底部 Dock）
 * - 左上角悬浮「关闭舆图」按钮（不独占行高，画布通顶）
 * - 左侧悬浮三类舆图切换菜单（总览 / 版籍 / 战守），完全复用各殿左侧二级菜单直角深红白字样式
 * - 右侧图情信息浮层默认隐藏，仅在点击选中政区、道牌或边疆据点后浮现，并随视图呈现行政版籍或战守实操功能
 */
export const StrategicMapOverlay: React.FC<StrategicMapOverlayProps> = ({
  state,
  initialFocus,
  enable3D = false,
  onViewModeChange,
  onClose,
  onGoShumi,
  onGoDasinong,
  onInspectOffice,
  onInspectOfficial,
  onOpenMemo,
  onRecruit,
  onRequestTuntianDeploy,
  onDispatchReinforcement,
  onTransferGuard,
  onDrillGuard,
  onOrderGreatWallSegment,
  onOpenWarCouncil,
  onOpenRecoverCouncil,
}) => {
  const [viewMode, setViewMode] = useState<MapViewMode>(() => initialFocus ? 'war' : 'overview');
  const [selectionKind, setSelectionKind] = useState<MapSelectionKind>(() => initialFocus?.selectionKind ?? null);
  const [selectedDaoId, setSelectedDaoId] = useState<DaoId | null>(() => initialFocus?.daoId ?? null);
  const [selectedPrefectureId, setSelectedPrefectureId] = useState<string | null>(() => initialFocus?.prefectureId ?? null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(() => initialFocus?.zoneId ?? null);

  // 浮层常驻时若再次收到殿内定位（token 变化），同步选中目标；纯 UI，不改存档。
  useEffect(() => {
    if (!initialFocus) return;
    setViewMode('war');
    setSelectionKind(initialFocus.selectionKind);
    setSelectedDaoId(initialFocus.daoId);
    setSelectedPrefectureId(initialFocus.prefectureId);
    setSelectedZoneId(initialFocus.zoneId);
  }, [initialFocus?.token]);

  useEffect(() => {
    onViewModeChange?.(viewMode);
  }, [viewMode, onViewModeChange]);

  useEscapeClose(onClose, true);

  const handleClearSelection = useCallback(() => {
    setSelectionKind(null);
    setSelectedDaoId(null);
    setSelectedPrefectureId(null);
    setSelectedZoneId(null);
  }, []);

  const handleSelectDao = (id: DaoId) => {
    playSound('wood');
    setSelectedDaoId(id);
    setSelectedPrefectureId(null);
    setSelectedZoneId(null);
    setSelectionKind('dao');
  };

  const handleSelectPrefecture = (pfId: string, daoId: DaoId) => {
    playSound('wood');
    setSelectedDaoId(daoId);
    setSelectedPrefectureId(pfId);
    setSelectedZoneId(null);
    setSelectionKind('prefecture');
  };

  const handleSelectZone = (zone: FrontierZone) => {
    playSound('wood');
    setSelectedZoneId(zone.id);
    setSelectedDaoId(zone.linkedDaoId);
    setSelectedPrefectureId(null);
    setSelectionKind('zone');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="九州舆图"
      className="fixed inset-0 z-40 bg-black/78 overflow-hidden"
    >
      {/* 左上角悬浮关闭按钮：玄漆描金样式，不独立占据行高 */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed top-3.5 left-3 sm:left-5 z-30 btn-base btn-hud h-10 px-4 hover:bg-[var(--color-cinnabar-dark)] hover:border-[var(--color-gold-bright)] shadow-[0_10px_28px_rgba(0,0,0,0.45)] text-xs sm:text-[13px] font-serif font-semibold rounded-none shrink-0"
      >
        <X className="w-4 h-4 shrink-0 text-[var(--color-gold-bright)]" />
        <span>关闭舆图</span>
      </button>

      {/* 左侧悬浮三类舆图切换菜单（与殿内左侧玄漆描金二级菜单保持一致） */}
      <aside
        aria-label="舆图类型切换"
        onClick={(e) => e.stopPropagation()}
        className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-30"
      >
        <nav
          role="tablist"
          aria-label="舆图类型切换"
          className="subnav-shell flex flex-col gap-1 shadow-[0_14px_36px_rgba(0,0,0,0.48)]"
        >
          {MAP_VIEW_MODES.map((m) => {
            const Icon = VIEW_MODE_ICONS[m.id];
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (viewMode !== m.id) playSound('wood');
                  setViewMode(m.id);
                }}
                className={`subnav-item group ${active ? 'subnav-item-active' : ''}`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? 'text-[var(--color-gold-bright)]'
                      : 'text-[var(--color-gold)]/70 group-hover:text-[var(--color-gold-bright)]'
                  }`}
                />
                <span className={`flex-1 truncate font-serif ${active ? 'text-white' : ''}`}>
                  {m.label}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* 全视口通顶舆图画布 + 点击选中后浮现的右侧图情信息浮层 */}
      <div className="relative w-full h-full">
        <StrategicMap
          state={state}
          overlayMode
          enable3D={enable3D}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          selectionKind={selectionKind}
          selectedDaoId={selectedDaoId}
          selectedPrefectureId={selectedPrefectureId}
          selectedZoneId={selectedZoneId}
          onSelectDao={handleSelectDao}
          onSelectPrefecture={handleSelectPrefecture}
          onSelectZone={handleSelectZone}
          onClearSelection={handleClearSelection}
          onInspectOffice={onInspectOffice}
          onInspectOfficial={onInspectOfficial}
          onOpenMemo={onOpenMemo}
          onGoShumi={onGoShumi}
          onGoDasinong={onGoDasinong}
          onRecruit={onRecruit}
          onRequestTuntianDeploy={onRequestTuntianDeploy}
          onDispatchReinforcement={onDispatchReinforcement}
          onTransferGuard={onTransferGuard}
          onDrillGuard={onDrillGuard}
          onOrderGreatWallSegment={onOrderGreatWallSegment}
          onOpenWarCouncil={onOpenWarCouncil}
          onOpenRecoverCouncil={onOpenRecoverCouncil}
        />
      </div>
    </div>
  );
};
