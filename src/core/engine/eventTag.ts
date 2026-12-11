/**
 * 第7项① 终局史笔：事件定性标签（2026-12-05 用户定稿）。
 *
 * 边界（用户拍板）：
 * - 只有两个标签：compelled【不得已】/ indiscretion【失策】，纯定性；
 * - 默认不改七维计分，不与原有污点/功绩计数重复叠分；本次只做叙事归集；
 * - 白名单埋点，不在通用 favor / 判定出口扩散；
 * - 开关关闭时埋点与摘录全部短路，回到无标签旧行为。
 *
 * 标签落在 HistoricalRecord.eventTag 上；终局「得失之鉴」从 chronicle 摘录。
 */
import type { EventTag, GameState, HistoricalRecord } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';

/** 白名单定性档位：仅此两类 */
export const EVENT_TAG_VALUES = ['compelled', 'indiscretion'] as const;

export const EVENT_TAG_LABEL: Record<EventTag, string> = {
  compelled: '不得已',
  indiscretion: '失策',
};

/** 每类在「得失之鉴」里最多摘录几条，避免史笔刷屏 */
export const EVENT_TAG_REVIEW_LIMIT = 3;

/**
 * 给最近写入的一条编年打定性标签（白名单埋点统一出口）。
 * 找到 summary 含标记片段的最新一条；找不到则不写，绝不新建编年。
 */
export function tagRecentChronicle(
  state: GameState,
  tag: EventTag,
  matchText: string,
): boolean {
  if (!P2_FLAGS.eventTag) return false;
  for (let i = 0; i < state.chronicle.length; i += 1) {
    const rec = state.chronicle[i];
    if (rec.summary.includes(matchText)) {
      // 同一条编年只保留首次定性，后到的埋点不覆盖
      if (!rec.eventTag) rec.eventTag = tag;
      return true;
    }
  }
  return false;
}

/** 直接写一条带标签的编年（用于原本没有编年的事件，如弃守州府） */
export function addTaggedChronicle(
  state: GameState,
  category: HistoricalRecord['category'],
  summary: string,
  tag: EventTag,
): void {
  if (!P2_FLAGS.eventTag) return;
  state.chronicle.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category,
    summary,
    notable: true,
    eventTag: tag,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/**
 * 终局「得失之鉴」：按标签各取最近若干条编年，不评分、不改档位。
 * 格式：〔不得已〕...；〔失策〕...
 */
export function collectEventTagReview(state: GameState): string[] {
  if (!P2_FLAGS.eventTag) return [];
  const compelled: string[] = [];
  const indiscretion: string[] = [];
  // chronicle 是 unshift 入队，数组顺序即由近及远，直接取前 N 条即可
  for (const rec of state.chronicle) {
    if (!rec.eventTag) continue;
    const text = `${rec.year}年${rec.season}·${rec.summary}`;
    if (rec.eventTag === 'compelled' && compelled.length < EVENT_TAG_REVIEW_LIMIT) compelled.push(text);
    if (rec.eventTag === 'indiscretion' && indiscretion.length < EVENT_TAG_REVIEW_LIMIT) indiscretion.push(text);
    if (compelled.length >= EVENT_TAG_REVIEW_LIMIT && indiscretion.length >= EVENT_TAG_REVIEW_LIMIT) break;
  }
  const lines: string[] = [];
  if (compelled.length) lines.push(`【不得已】${compelled.join('；')}。`);
  if (indiscretion.length) lines.push(`【失策】${indiscretion.join('；')}。`);
  return lines;
}
