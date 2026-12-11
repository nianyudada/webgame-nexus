import React from 'react';
import {
  GREAT_WALL_SEGMENTS,
  GREAT_WALL_SEGMENT_ORDER,
  getGreatWallState,
  greatWallStatusLabel,
  isGreatWallPassHeld,
} from '../../../engine/greatWallSystem';
import { formatSilver } from '../../../engine/economyScale';
import { GameState, GreatWallSegmentId } from '../../../types/game';

interface GreatWallEngineeringPanelProps {
  state: GameState;
  onOrder?: (segmentId: GreatWallSegmentId) => void;
}

const STATUS_LABEL: Record<string, string> = {
  unbuilt: '未筑',
  building: '在建',
  built: '完固',
  damaged: '残破',
};

/** 枢密院北境长城四段进度尺（舆图城墙带辅尺） */
export const GreatWallEngineeringPanel: React.FC<GreatWallEngineeringPanelProps> = ({
  state,
  onOrder,
}) => {
  const wall = getGreatWallState(state);
  const zone = state.frontierZones.bd_wall_pass;
  const ongoing = GREAT_WALL_SEGMENT_ORDER.find((id) => wall.segments[id].status === 'building');
  const gateReady = GREAT_WALL_SEGMENT_ORDER
    .filter((id) => id !== 'gate')
    .every((id) => {
      const st = wall.segments[id].status;
      return st === 'built' || st === 'damaged';
    });

  return (
    <div className="border border-[var(--color-paper-deep)] bg-[var(--color-paper)]/70 p-3 mt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[rgba(31,28,24,0.12)] pb-2">
        <div className="font-serif text-sm font-bold text-[var(--color-ink)]">
          北境长城 · 玄朔关工程 <span className="text-[10px] font-normal text-[var(--color-ink-muted)] ml-1">枢密院军费 · 不占司农寺工程</span>
        </div>
        <div className={`text-xs ${zone?.status === 'hostile' ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-jade)]'}`}>
          {greatWallStatusLabel(state)} · {zone?.status === 'hostile' ? '三寨已复通' : isGreatWallPassHeld(state) ? '北门只此一关' : '关隘未立'}
        </div>
      </div>
      <p className="text-[11px] text-[var(--color-ink-muted)] mt-2 leading-relaxed">
        四段按东、中、西、关顺序逐段兴筑，同时只开一役，前一段告成方可续修下段；无须一次攒足全款。工程遭北狄袭扰则顺延一季并追加工费，不掷虚数。
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-3">
        {GREAT_WALL_SEGMENT_ORDER.map((id) => {
          const spec = GREAT_WALL_SEGMENTS[id];
          const seg = wall.segments[id];
          const isRepair = seg.status === 'damaged';
          const cost = isRepair ? spec.repairCost : spec.cost;
          const seasons = isRepair ? spec.repairSeasons : spec.seasons;
          const orderIndex = GREAT_WALL_SEGMENT_ORDER.indexOf(id);
          const unmetPrior = GREAT_WALL_SEGMENT_ORDER.slice(0, orderIndex).find((pid) => {
            const st = wall.segments[pid].status;
            return st !== 'built' && st !== 'damaged';
          });
          const gateLocked = id === 'gate' && seg.status === 'unbuilt' && !gateReady;
          const busy = !!ongoing && ongoing !== id;
          const orderLocked = seg.status === 'unbuilt' && !!unmetPrior;
          const canOrder = !!onOrder && (seg.status === 'unbuilt' || seg.status === 'damaged')
            && !gateLocked && !busy && !orderLocked;
          const lockNote = busy
            ? `${GREAT_WALL_SEGMENTS[ongoing!].short}尚在役，须待告成`
            : orderLocked
              ? `须先修成${GREAT_WALL_SEGMENTS[unmetPrior!].short}`
              : gateLocked ? '须先成东、中、西三段' : '';
          return (
            <div key={id} className="border border-[rgba(31,28,24,0.14)] p-2.5 text-[11px]">
              <div className="flex items-baseline justify-between gap-2">
                <strong className="font-serif text-xs text-[var(--color-ink)]">{spec.short}</strong>
                <span className={seg.status === 'built' ? 'text-[var(--color-jade)]' : seg.status === 'building' ? 'text-[var(--color-ochre)]' : 'text-[var(--color-ink-muted)]'}>
                  {STATUS_LABEL[seg.status]}
                </span>
              </div>
              <div className="text-[10px] text-[var(--color-ink-muted)] mt-1">{spec.name} · {spec.note}</div>
              <div className="mt-2 space-y-0.5 text-[10px] text-[var(--color-ink-soft)]">
                {seg.status === 'building' ? (
                  <>
                    <div>约定工期：{Math.max(0, (seg.dueTurn ?? state.turn) - state.turn)} 季</div>
                    <div>已拨银：{formatSilver(seg.silverSpent ?? 0)}</div>
                    {(seg.delayedSeasons ?? 0) > 0 && <div className="text-[var(--color-ochre)]">遭袭顺延 {seg.delayedSeasons} 次</div>}
                  </>
                ) : seg.status === 'built' ? (
                  <div>墙垣完固，北境守备得助。</div>
                ) : (
                  <>
                    <div>{isRepair ? '复修' : '兴筑'}：{formatSilver(cost)} · {seasons} 季</div>
                    <div>{isRepair ? '残段复修，工成方能复完' : '拨银后即入军务工程台账'}</div>
                  </>
                )}
              </div>
              {canOrder && (
                <button
                  type="button"
                  className="mt-2 w-full py-1 text-[10px] border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)]"
                  onClick={() => onOrder?.(id)}
                >
                  {isRepair ? '拨款复修' : '拨款兴筑'}
                </button>
              )}
              {(busy || orderLocked || gateLocked) && (
                <div className="mt-2 text-[10px] text-[var(--color-ink-muted)]">{lockNote}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
