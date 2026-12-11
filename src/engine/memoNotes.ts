import { FACTION_META } from '../data/staticData';
import { FactionId, GameState, MemoCategory, MemoEntry } from '../types/game';

/**
 * 2026-12-05 御览备忘：纯 UI 辅助层。
 * 这里的所有函数只增删 GameState.memo 这一棵孤立的手记账，
 * 绝不读压力值、不写任何模拟状态，也禁止被 simulation / endgame 等判定模块调用。
 * 新增字段为 optional，旧档缺省按空账处理，schemaVersion 保持 7 不变。
 */

export type MemoGroup = 'official' | 'faction' | 'local' | 'misc';

/** 浮笺当前指向的条目；由各 UI 入口传入，App 统一承载编辑态 */
export interface MemoTarget {
  key: string;
  label: string;
  category: MemoCategory;
}

export const MEMO_GROUPS: { id: MemoGroup; label: string; note: string }[] = [
  { id: 'official', label: '官员', note: '朝臣、后妃、宗室与今上' },
  { id: 'faction', label: '派系', note: '五派朝堂与个人恩怨' },
  { id: 'local', label: '地方', note: '州府、县寨与边地军' },
  { id: 'misc', label: '杂记', note: '不系于具体条目的随手记' },
];

/** 存笔浮笺上的常用短语，点一下即插入，纯省字，不改变任何判定 */
export const MEMO_QUICK_PHRASES = [
  '善避祸',
  '积怨已深',
  '不可用',
  '可托大事',
  '须防其变',
  '堪用',
];

export const MEMO_MAX_LENGTH = 200;

export function memoGroupOf(category: MemoCategory): MemoGroup {
  if (category === 'faction') return 'faction';
  if (category === 'county' || category === 'prefecture') return 'local';
  if (category === 'misc') return 'misc';
  return 'official';
}

export function makeMemoKey(category: MemoCategory, id: string): string {
  return `${category}:${id}`;
}

export function parseMemoKey(key: string): { category: MemoCategory; id: string } {
  const sep = key.indexOf(':');
  if (sep <= 0) return { category: 'misc', id: key };
  return { category: key.slice(0, sep) as MemoCategory, id: key.slice(sep + 1) };
}

export function getMemoEntry(state: GameState, key: string): MemoEntry | undefined {
  return state.memo?.[key];
}

export function countMemos(state: GameState): number {
  return Object.keys(state.memo ?? {}).length;
}

/** 按存笔时的名字回显；实体已不在档时退回存笔名，再退回 id */
export function resolveMemoLabel(state: GameState, key: string): string | undefined {
  const { category, id } = parseMemoKey(key);
  switch (category) {
    case 'official':
      return state.officials?.[id]?.name;
    case 'personage':
      return (state.consorts ?? []).find((p) => p.id === id)?.name
        ?? (state.royals ?? []).find((p) => p.id === id)?.name
        ?? (state.externalRelatives ?? []).find((p) => p.id === id)?.name;
    case 'emperor':
      return state.emperor?.emperorName;
    case 'faction':
      return FACTION_META[id as FactionId]?.name;
    case 'county':
      return state.counties?.[id]?.name;
    case 'prefecture':
      return state.prefectures?.[id]?.name;
    case 'misc':
      return undefined;
  }
}

export interface MemoListItem {
  key: string;
  entry: MemoEntry;
  category: MemoCategory;
  group: MemoGroup;
  label: string;
}

/** 备忘册列表：按最近改动排序，活档名优先于存笔名 */
export function listMemoEntries(state: GameState): MemoListItem[] {
  return Object.entries(state.memo ?? {})
    .map(([key, entry]) => {
      const { category, id } = parseMemoKey(key);
      return {
        key,
        entry,
        category,
        group: memoGroupOf(category),
        label: resolveMemoLabel(state, key) || entry.label || id,
      };
    })
    .sort((a, b) => b.entry.updatedAt - a.entry.updatedAt);
}

/** 同一毫秒连续存笔也保持严格递增，备忘册排序才稳定 */
let lastMemoTimestamp = 0;
function nextMemoTimestamp(): number {
  lastMemoTimestamp = Math.max(Date.now(), lastMemoTimestamp + 1);
  return lastMemoTimestamp;
}

/** 纯 UI 写入：只返回一个新的手账对象，没有任何引擎副作用。空文本等同削笔。 */
export function setMemoEntry(
  state: GameState,
  key: string,
  text: string,
  label: string,
): GameState {
  const trimmed = text.trim().slice(0, MEMO_MAX_LENGTH);
  const memo = { ...(state.memo ?? {}) };
  if (!trimmed) {
    delete memo[key];
    return { ...state, memo };
  }
  memo[key] = {
    text: trimmed,
    season: state.turn,
    updatedAt: nextMemoTimestamp(),
    label: label.trim().slice(0, 40),
  };
  return { ...state, memo };
}

export function deleteMemoEntry(state: GameState, key: string): GameState {
  const existing = state.memo?.[key];
  if (!existing) return state;
  const memo = { ...state.memo };
  delete memo[key];
  return { ...state, memo };
}
