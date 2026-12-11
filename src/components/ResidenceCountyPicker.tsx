import React, { useMemo, useState } from 'react';
import { DaoId, GameState, Memorial } from '../core/types/game';

/**
 * 2026-12-05：就藩折内「按道钦点就藩县」面板。
 * 候选县由 royalResidence.residenceCountyCandidates 全量落折，这里只负责按道分组呈现与点选落旨。
 */
const ResidenceCountyPicker: React.FC<{
  state: GameState;
  memorial: Memorial;
  onResolve: (choiceId: string) => void;
}> = ({ state, memorial, onResolve }) => {
  const [picked, setPicked] = useState('');
  const ids = memorial.residenceCountyIds ?? [];

  const groups = useMemo(() => {
    const map = new Map<string, { label: string; items: { id: string; label: string; hint: string }[] }>();
    for (const id of ids) {
      const c = state.counties[id];
      if (!c) continue;
      const dao = state.daos[c.daoId as DaoId];
      const pf = state.prefectures[c.prefectureId];
      const group = map.get(c.daoId) ?? { label: dao?.name ?? c.daoId, items: [] };
      group.items.push({
        id,
        label: `${c.name} · ${pf?.name ?? '所属未详'}`,
        hint: c.taxBase >= 320 ? '税基殷实' : c.taxBase >= 240 ? '税基中等' : '税基较薄',
      });
      map.set(c.daoId, group);
    }
    return [...map.values()];
  }, [ids, state.counties, state.daos, state.prefectures]);

  if (memorial.kind !== 'royal_residence' || ids.length === 0) return null;
  const chosen = picked ? state.counties[picked] : undefined;
  const chosenPf = chosen ? state.prefectures[chosen.prefectureId] : undefined;

  return (
    <div className="mb-4 p-3 border border-[var(--color-cinnabar)]/50 bg-[var(--color-paper-bright)] space-y-2">
      <div className="text-xs font-medium text-[var(--color-ink)]">按道钦点就藩县</div>
      <div className="text-[11px] text-[var(--color-ink-soft)] leading-relaxed">
        所点之县即为封地与食邑：王邸建于其地，田赋杂课二成五归王府，旧食邑归还朝廷。
        仅限内地县，边境道、寨堡、失守州府及他王食邑不与。
      </div>
      <select
        value={picked}
        onChange={(e) => setPicked(e.target.value)}
        className="w-full px-2.5 py-2 bg-[var(--color-paper)] border border-[rgba(31,28,24,0.25)] text-[var(--color-ink)] text-xs"
      >
        <option value="">— 于诸道县中择一 —</option>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((it) => (
              <option key={it.id} value={it.id}>{it.label}（{it.hint}）</option>
            ))}
          </optgroup>
        ))}
      </select>
      {chosen && (
        <div className="text-[11px] text-[var(--color-ink-soft)]">
          钦点：{chosen.name} · 隶{chosenPf?.name ?? '所属未详'} · {state.daos[chosen.daoId as DaoId]?.name ?? chosen.daoId}
          {chosen.fiefOwnerRoyalId ? ' · 现为该王食邑（本折可承袭）' : ''}
        </div>
      )}
      <button
        type="button"
        disabled={!picked}
        onClick={() => onResolve(`residence_county_${picked}`)}
        className="px-3 py-1.5 text-xs border border-[var(--color-cinnabar)] text-[var(--color-cinnabar)] hover:bg-[var(--color-cinnabar)] hover:text-[var(--color-paper-bright)] disabled:opacity-40"
      >
        钦定此县就藩
      </button>
    </div>
  );
};

export default ResidenceCountyPicker;
