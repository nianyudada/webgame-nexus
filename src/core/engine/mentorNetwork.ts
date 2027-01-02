/**
 * 第3项下半：座师—门生—同年轻量关系网。
 *
 * 硬约束：
 * - 只复用 patronId（座师/举荐人）与科举出身，不新建独立关系表
 * - 单次弹劾最多 2 条联动，同一官员只参与一次
 * - 派系利益高于师门：对立派系、高野心/高贪腐/低忠诚者不保奏，甚至反水
 * - 只写定性展示与极轻微好感扰动，不新增奏章、不改定罪阈值、不消耗全局 RNG
 * - 旧档无 examCohort 时由 id 确定性派生，不回填、不升版本；开关关闭时全链路短路。
 */
import type { FactionId, GameState, MentorLink, Official } from '../types/game';
import { FACTION_MEMORY_FLAGS } from './factionMemory';

export const MENTOR_LINK_LIMIT = 2;
/** 科举同年批次跨度：6 个批次，仅用于判定「同年」，不向玩家展示。 */
export const EXAM_COHORT_COUNT = 6;

const HOSTILE: Partial<Record<FactionId, readonly FactionId[]>> = {
  qingliu: ['haoqiang', 'eunuch'],
  haoqiang: ['qingliu'],
  eunuch: ['qingliu'],
  xungui: ['qingliu'],
  shijia: ['qingliu'],
};

function stableHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 派生科举同年批次；非科举出身返回 undefined。不消耗 rng。 */
export function deriveExamCohort(id: string, entryPath: Official['entryPath']): number | undefined {
  if (entryPath !== '科举') return undefined;
  return stableHash(`cohort:${id}`) % EXAM_COHORT_COUNT;
}

/** 按开科年份派生同年批次（0..5）：同科同批次，避免写入越界季次被校验判错或全数钳到末批。 */
export function deriveExamCohortByYear(year: number): number {
  return stableHash(`cohort-year:${year}`) % EXAM_COHORT_COUNT;
}

/** 读同年批次：新档用字段，旧档按 id 确定性派生。 */
export function examCohortOf(o: Official | undefined): number | undefined {
  if (!o) return undefined;
  if (o.entryPath !== '科举') return undefined;
  const v = o.examCohort;
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(0, Math.min(EXAM_COHORT_COUNT - 1, Math.floor(v)))
    : deriveExamCohort(o.id, o.entryPath);
}

/** 派系利益冲突：对立派系即使有师门名分，也不保奏。 */
function hasFactionConflict(a: FactionId, b: FactionId): boolean {
  if (a === b) return false;
  return (HOSTILE[a] ?? []).includes(b) || (HOSTILE[b] ?? []).includes(a);
}

/** 高野心 / 高贪腐 / 低忠诚者可以反水；否则按师门情分保奏。 */
function stanceFor(supporter: Official, target: Official): MentorLink['stance'] {
  if (hasFactionConflict(supporter.faction, target.faction)) return 'defect';
  if ((supporter.ambition ?? 0) >= 75 || (supporter.corruption ?? 0) >= 70 || (supporter.loyalty ?? 100) <= 30) {
    return 'defect';
  }
  return 'protect';
}

function linkOf(supporter: Official, target: Official, relation: MentorLink['relation']): MentorLink {
  const stance = stanceFor(supporter, target);
  const note = stance === 'protect'
    ? relation === '座师'
      ? `${supporter.name}以座师名义上疏，请留任覆核`
      : relation === '门生'
        ? `${supporter.name}以门生名义联署，请宽其罪`
        : `${supporter.name}以同年之谊附议，请勿骤罪`
    : relation === '座师'
      ? `${supporter.name}以座师名义请付法司严按，与${target.name}割席`
      : `${supporter.name}与${target.name}虽有旧谊，然以派系大义请严按`;
  return { officialId: supporter.id, name: supporter.name, relation, stance, note };
}

/**
 * 取弹劾目标的师门/同年联动，至多 2 条。
 * 优先级：座师 > 门生 > 同年；同一官员只出现一次。
 */
export function buildMentorLinks(
  state: GameState,
  targetId: string,
  excludeIds: readonly string[] = [],
): MentorLink[] {
  if (!FACTION_MEMORY_FLAGS.mentorNetwork) return [];
  const target = state.officials?.[targetId];
  if (!target || target.status !== 'active') return [];
  const excluded = new Set([targetId, ...excludeIds]);
  const isActive = (o: Official | undefined): o is Official => Boolean(o && o.status === 'active' && !excluded.has(o.id));
  const links: MentorLink[] = [];
  const seen = new Set<string>();
  const add = (supporter: Official | undefined, relation: MentorLink['relation']) => {
    if (links.length >= MENTOR_LINK_LIMIT || !isActive(supporter) || seen.has(supporter.id)) return;
    seen.add(supporter.id);
    links.push(linkOf(supporter, target, relation));
  };

  // 座师：举荐人链（patronId），与恩荫父祖链严格隔离
  add(target.patronId ? state.officials[target.patronId] : undefined, '座师');

  // 门生：以本人为举荐人的在任官员
  Object.values(state.officials ?? {})
    .filter((o) => o.patronId === target.id)
    .sort((a, b) => b.prestige - a.prestige)
    .forEach((o) => add(o, '门生'));

  // 同年：科举同批次；旧档按 id 确定性派生，不额外消耗 rng
  const cohort = examCohortOf(target);
  if (cohort !== undefined) {
    Object.values(state.officials ?? {})
      .filter((o) => examCohortOf(o) === cohort)
      .sort((a, b) => b.prestige - a.prestige)
      .forEach((o) => add(o, '同年'));
  }

  return links.slice(0, MENTOR_LINK_LIMIT);
}

/** 弹劾折正文中的定性一句；无联动返回空串。 */
export function mentorLinkSentence(links: readonly MentorLink[] | undefined): string {
  if (!FACTION_MEMORY_FLAGS.mentorNetwork || !links?.length) return '';
  return `师门声响：${links.map((l) => l.note).join('；')}。`;
}

/**
 * 弹劾立案时的极轻微好感扰动：保奏者所属派系 -1，反水者所属派系 +1。
 * 只作用于 favor，不改 power / eventModifier / stanceTrend / 定罪阈值。
 */
export function applyMentorLinkFavor(state: GameState, links: readonly MentorLink[]): void {
  if (!FACTION_MEMORY_FLAGS.mentorNetwork) return;
  links.forEach((l) => {
    const off = state.officials?.[l.officialId];
    const f = off?.faction;
    if (!f || !state.factions?.[f]) return;
    const delta = l.stance === 'protect' ? -1 : 1;
    state.factions[f].favor = Math.max(0, Math.min(100, state.factions[f].favor + delta));
  });
}

/**
 * 廷议同席提示：仅在席上确有师门/同年关系时给一句，至多一条。
 * 不新增奏章、不改廷议判定。
 */
export function mentorDebateNote(state: GameState, officialIds: readonly string[]): string {
  if (!FACTION_MEMORY_FLAGS.mentorNetwork || officialIds.length < 2) return '';
  const roster = officialIds
    .map((id) => state.officials?.[id])
    .filter((o): o is Official => Boolean(o && o.status === 'active'));
  for (const a of roster) {
    for (const b of roster) {
      if (a.id === b.id) continue;
      if (a.patronId === b.id) return `${a.name}出${b.name}之门，席上议论多相回护。`;
      const ca = examCohortOf(a);
      if (ca !== undefined && ca === examCohortOf(b)) {
        return `${a.name}与${b.name}同为科举一榜，席上声气相通。`;
      }
    }
  }
  return '';
}
