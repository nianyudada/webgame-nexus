/**
 * 县况台账（2026-12-09 重定位）：
 * 知县 / 县尉已实体化，人物卷宗（履历、立绘、问对疑点）统一走 OfficialDrawer，
 * 述职卡片与本台账的现任人名均可点开。本抽屉专司 county 平铺的县况数据
 * （民心、治安、人丁、流民、乡里格局、地方依附、案牍积压）、系于县的御览备忘、
 * 缺额前任追溯与县尉切换，不再重复人物立绘与卷宗内容。
 */
import React from 'react';
import { X } from 'lucide-react';
import { FACTION_META, getQualitativeMorale, getQualitativeSecurity } from '../core/data/staticData';
import { GameState } from '../core/types/game';
import { gentryPatternLine } from '../core/engine/gentryPattern';
import { countyAttachmentLine, countyGentryInclination } from '../core/engine/countyAttachment';
import { countyCaseBacklogLine } from '../core/engine/localCaseBacklog';
import { MemoTarget } from '../core/engine/memoNotes';
import { MemoBadge } from './MemoBadge';
import { PersonNameLink } from './PersonNameLink';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { playSound } from '../core/utils/sound';

interface CountyOfficialDrawerProps {
  state: GameState;
  countyId: string;
  onClose: () => void;
  /** 县况台账里的现任人名点击后进入完整官员卷宗（履历 / 立绘 / 疑点） */
  onInspectOfficial?: (officialId: string) => void;
  /** 御览备忘角标：批注系于此县，而非某一任县令 */
  onOpenMemo?: (target: MemoTarget) => void;
}

export const CountyOfficialDrawer: React.FC<CountyOfficialDrawerProps> = ({ state, countyId, onClose, onInspectOfficial, onOpenMemo }) => {
  useEscapeClose(onClose);
  const county = state.counties[countyId];
  // 2026-12-09：知县空缺但县尉在任时默认落在县尉 tab
  const [tab, setTab] = React.useState<'magistrate' | 'marshal'>(county && !county.magistrateId && county.marshalName ? 'marshal' : 'magistrate');
  // 2026-12-12：知县、县尉俱缺时也要能打开县况台账，否则缺阙台点「县况」会毫无反应。
  if (!county) return null;

  const civilTitle = county.type === '寨' ? '寨主' : county.type === '堡' ? '堡监押' : '知县';
  const hasMarshal = county.type === '县' && !!county.marshalName;
  const viewMarshal = tab === 'marshal' && hasMarshal;
  const faction = viewMarshal ? county.marshalFaction : county.magistrateFaction;
  const factionName = faction ? FACTION_META[faction]?.name ?? '该派' : '未详';
  const personName = viewMarshal ? county.marshalName : county.magistrateName;
  const seatId = viewMarshal ? (county.marshalOfficialId ?? county.marshalId) : (county.magistrateOfficialId ?? county.magistrateId);
  // 教学缺额县：前任真名可作追溯，但不冒充现任（缺额判定只看 magistrateId/Name）
  const formerName = !viewMarshal && !personName ? county.formerMagistrateName : undefined;
  const gentryLine = gentryPatternLine(county);
  const attachmentLine = countyAttachmentLine(county);
  const inclinationLine = countyGentryInclination(county);
  const backlogLine = countyCaseBacklogLine(county);
  const inspectors = { onInspectOfficial };

  return (
    <div className="modal-backdrop z-[70]" onClick={onClose}>
      <div
        className="modal-shell max-w-lg"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header items-start shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-[var(--color-ink)] flex items-center gap-2">
              {county.name} · 县况
              {onOpenMemo && (
                <MemoBadge
                  state={state}
                  category="county"
                  id={countyId}
                  label={`${county.name}·县况`}
                  onOpenMemo={onOpenMemo}
                />
              )}
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              {county.daoId in state.daos ? state.daos[county.daoId as keyof typeof state.daos].name : ''} · 县级 · 不列朝班
            </p>
            {hasMarshal && (
              <div className="tab-bar w-fit mt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (tab !== 'magistrate') playSound('wood');
                    setTab('magistrate');
                  }}
                  className={`tab-item ${tab === 'magistrate' ? 'tab-item-active' : ''}`}
                >
                  {civilTitle}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (tab !== 'marshal') playSound('wood');
                    setTab('marshal');
                  }}
                  className={`tab-item ${tab === 'marshal' ? 'tab-item-active' : ''}`}
                >
                  县尉
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭县况台账"
            className="btn-base btn-ghost p-2 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
          {/* 现任：人名承接"看人"入口，点开完整官员卷宗（履历 / 立绘 / 疑点） */}
          <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="font-serif text-xl font-bold text-[var(--color-ink)]">
                {personName
                  ? <PersonNameLink state={state} name={personName} preferredId={seatId ?? undefined} inspectors={inspectors} />
                  : `${county.name}${viewMarshal ? '县尉' : civilTitle}（空缺）`}
              </span>
              <span className="text-xs text-[var(--color-ink-muted)]">本任 {(viewMarshal ? county.marshalTenure : county.magistrateTenure) ?? 0} 季</span>
            </div>
            <div className="text-xs text-[var(--color-ink-soft)]">
              派系：{factionName} · {viewMarshal ? '县尉（武职）' : civilTitle}
              {formerName && <span className="text-[var(--color-ink-muted)]"> · 前任：{formerName}（已离任，此缺待补）</span>}
            </div>
            {personName && seatId && state.officials[seatId] && onInspectOfficial && (
              <div className="text-[11px] text-[var(--color-ink-muted)]">点上方姓名查看完整官员卷宗（履历 / 官服像 / 问对疑点）</div>
            )}
          </div>

          {/* v2.5 冗员外放：只作去处挂名，无官缺、不支俸、不可点击任免 */}
          {county.sinecureAssignees && county.sinecureAssignees.length > 0 && (
            <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
              <div className="text-[11px] text-[var(--color-ink-muted)]">外放县佐（候缺挂名，不预县政）</div>
              <div className="text-xs text-[var(--color-ink-soft)] space-y-1">
                {county.sinecureAssignees.map((a) => (
                  <div key={a.id}>
                    {a.name} · {a.year}年来挂县佐
                    {state.officials[a.id]?.kejuTier === '一甲' ? ' · 鼎甲出身，候特旨起复' : ''}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 县况：每季 county 数据，县维度，不区分知县 / 县尉 */}
          <div className="p-4 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.12)] space-y-2">
            <div className="text-[11px] text-[var(--color-ink-muted)]">本县县况（每季数据）</div>
            <div className="text-xs text-[var(--color-ink-soft)] space-y-1">
              <div>
                民心 <strong className={county.morale < 45 ? 'text-[var(--color-cinnabar)]' : 'text-[var(--color-ink)]'}>{getQualitativeMorale(county.morale)}</strong>
                {' · '}治安 <strong className="text-[var(--color-ink)]">{getQualitativeSecurity(county.security ?? 50)}</strong>
              </div>
              <div>在册人丁 <strong className="text-[var(--color-ink)]">{(county.registeredPop ?? 0).toLocaleString()}</strong> · 流民 <strong className="text-[var(--color-ink)]">{county.refugees}</strong></div>
              {gentryLine && <div>乡里格局：{gentryLine}</div>}
              {attachmentLine && <div>地方依附：{attachmentLine}</div>}
              {inclinationLine && <div>乡里风议：{inclinationLine}</div>}
              {backlogLine && <div>{backlogLine}</div>}
              {county.underInvestigation && <div className="text-[var(--color-cinnabar)]">此县正受御史台勘问</div>}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
          县况取自本县每季数据，不列朝班；人物履历、官服像与问对疑点请点上方姓名查看完整卷宗。
        </p>
      </div>
    </div>
  );
};

export default CountyOfficialDrawer;
