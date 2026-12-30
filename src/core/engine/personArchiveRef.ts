import { GameState } from '../types/game';

/**
 * 人员姓名 → 卷宗入口的统一解析层。
 * 只做只读解析，不改 GameState；无法唯一定位时返回 undefined，UI 保持纯文本。
 */
export type PersonArchiveRef =
  | { kind: 'official'; id: string }
  | { kind: 'personage'; id: string }
  | { kind: 'county'; id: string }
  | { kind: 'emperor'; id: 'emperor' }
  | { kind: 'candidate'; id: string }; // 折中候补候选卷宗：id 为奏折 ID，只展示公开家世乡评与核查后底细

export interface ArchiveInspectors {
  onInspectOfficial?: (officialId: string) => void;
  onInspectPersonage?: (personId: string) => void;
  onInspectCounty?: (countyId: string) => void;
  onInspectEmperor?: () => void;
  onInspectCandidate?: (memorialId: string) => void;
}

export type PersonNameKind = 'official' | 'personage' | 'auto' | 'emperor' | 'candidate';

function findOfficialByName(state: GameState, name?: string) {
  if (!name) return undefined;
  return Object.values(state.officials ?? {}).find((o) => o.name === name);
}

function findPersonageRefByName(state: GameState, name?: string): PersonArchiveRef | undefined {
  if (!name) return undefined;
  if ((state.consorts ?? []).some((c) => c.name === name)) {
    return { kind: 'personage', id: (state.consorts ?? []).find((c) => c.name === name)!.id };
  }
  if ((state.royals ?? []).some((r) => r.name === name)) {
    return { kind: 'personage', id: (state.royals ?? []).find((r) => r.name === name)!.id };
  }
  if ((state.externalRelatives ?? []).some((r) => r.name === name)) {
    return { kind: 'personage', id: (state.externalRelatives ?? []).find((r) => r.name === name)!.id };
  }
  return undefined;
}

function findCountyRefByName(state: GameState, name?: string): PersonArchiveRef | undefined {
  if (!name) return undefined;
  for (const county of Object.values(state.counties ?? {})) {
    if (county.magistrateName === name || county.marshalName === name) {
      return { kind: 'county', id: county.id };
    }
  }
  return undefined;
}

function isPersonageId(state: GameState, id?: string): boolean {
  if (!id) return false;
  return (state.consorts ?? []).some((c) => c.id === id)
    || (state.royals ?? []).some((r) => r.id === id)
    || (state.externalRelatives ?? []).some((r) => r.id === id);
}

/** 把姓名（可选带首选 ID）解析为卷宗引用；auto 顺序：官员 → 后妃/宗室/外戚 → 县级官。 */
export function resolvePersonRef(
  state: GameState,
  name?: string,
  preferredId?: string,
  kind: PersonNameKind = 'auto',
): PersonArchiveRef | undefined {
  if (kind === 'emperor') return { kind: 'emperor', id: 'emperor' };

  // 折中候补候选卷宗：走独立受限展示，绝不落到 officials 完整卷宗以免泄露未核查隐案。
  // preferredId 传奏折 ID；折中确有候选快照方可点开，否则退化为纯文本。
  if (kind === 'candidate') {
    if (preferredId && (state.memorials ?? []).some((m) => m.id === preferredId && (m.candidate || m.yinCandidate))) {
      return { kind: 'candidate', id: preferredId };
    }
    return undefined;
  }

  if (kind === 'official') {
    if (preferredId && state.officials?.[preferredId]) return { kind: 'official', id: preferredId };
    const off = findOfficialByName(state, name);
    return off ? { kind: 'official', id: off.id } : undefined;
  }

  if (kind === 'personage') {
    if (preferredId && isPersonageId(state, preferredId)) return { kind: 'personage', id: preferredId };
    return findPersonageRefByName(state, name);
  }

  if (preferredId && state.officials?.[preferredId]) return { kind: 'official', id: preferredId };
  const off = findOfficialByName(state, name);
  if (off) return { kind: 'official', id: off.id };
  const person = findPersonageRefByName(state, name);
  if (person) return person;
  return findCountyRefByName(state, name);
}

export function canOpenPersonArchive(ref: PersonArchiveRef, inspectors: ArchiveInspectors): boolean {
  switch (ref.kind) {
    case 'official': return typeof inspectors.onInspectOfficial === 'function';
    case 'personage': return typeof inspectors.onInspectPersonage === 'function';
    case 'county': return typeof inspectors.onInspectCounty === 'function';
    case 'emperor': return typeof inspectors.onInspectEmperor === 'function';
    case 'candidate': return typeof inspectors.onInspectCandidate === 'function';
  }
}

export function openPersonArchive(ref: PersonArchiveRef, inspectors: ArchiveInspectors): void {
  switch (ref.kind) {
    case 'official': inspectors.onInspectOfficial?.(ref.id); return;
    case 'personage': inspectors.onInspectPersonage?.(ref.id); return;
    case 'county': inspectors.onInspectCounty?.(ref.id); return;
    case 'emperor': inspectors.onInspectEmperor?.(); return;
    case 'candidate': inspectors.onInspectCandidate?.(ref.id); return;
  }
}
