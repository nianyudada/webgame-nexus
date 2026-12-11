import { GameState, PersonageArchiveEntry } from '../types/game';
import { formatYear } from '../utils/chrono';

/**
 * 后妃 / 宗室个人档案（卷宗）系统。
 * 记录与此人相关的重大事件：册封、诞育、婚配、和亲、封爵、立储、赐名、薨逝等。
 * 数据挂在 state.personageArchives[id]，key 为后妃或宗室的 id。
 */

const SEASON_NAMES = ['春', '夏', '秋', '冬'];

/** 记一条个人档案事件 */
export function recordPersonageEvent(
  state: GameState,
  personId: string,
  text: string,
  kind: PersonageArchiveEntry['kind']
): void {
  if (!state.personageArchives) state.personageArchives = {};
  const list = state.personageArchives[personId] ?? (state.personageArchives[personId] = []);
  const seasonIdx = ((state.turn - 1) % 4 + 4) % 4;
  list.unshift({
    season: state.turn,
    year: state.year,
    seasonName: SEASON_NAMES[seasonIdx],
    kind,
    text,
  });
  if (list.length > 60) list.length = 60;
}

/** 取某人档案（只读，按时间倒序） */
export function getPersonageArchive(state: GameState, personId: string): PersonageArchiveEntry[] {
  return state.personageArchives?.[personId] ?? [];
}

/**
 * 从开局已有的后妃/宗室数据回填基线档案。
 * 仅在开局调用一次：把"入宫/出生/封爵/执掌禁军/储君"等已知事实记入。
 */
export function initializePersonageArchives(state: GameState): void {
  if (!state.personageArchives) state.personageArchives = {};
  const eraLabel = `${state.emperor.eraName}${formatYear(state.year)}`;

  // 后妃基线
  (state.consorts ?? []).forEach((c) => {
    if (!state.personageArchives![c.id]) state.personageArchives![c.id] = [];
    state.personageArchives![c.id].unshift({
      season: 1, year: state.year, seasonName: '春', kind: '册封',
      text: `${eraLabel}入宫，位列${c.rank}，母族${c.familyFaction}。`,
    });
  });

  // 宗室基线：皇弟/皇子/亲王记录更详，其余从简
  (state.royals ?? []).forEach((r) => {
    const list = state.personageArchives![r.id] ?? (state.personageArchives![r.id] = []);
    const detailed = r.relation === '皇弟' || r.relation === '皇子' || r.title.includes('亲王') || r.title.includes('太子');
    list.unshift({
      season: 1, year: state.year, seasonName: '春', kind: r.isCrownPrince ? '立储' : '封爵',
      text: detailed
        ? `${eraLabel}玉牒在册：${r.relation}·${r.title}${r.isCrownPrince ? '（东宫储君）' : ''}，年${r.age}岁，资质${r.talent >= 75 ? '聪慧' : r.talent >= 55 ? '中正' : '平庸'}。`
        : `${eraLabel}玉牒在册：${r.relation}·${r.title}，年${r.age}岁。`,
    });
    if (detailed && r.commandsGuards) {
      list.unshift({
        season: 1, year: state.year, seasonName: '春', kind: '封爵',
        text: `${eraLabel}奉旨执掌皇城禁军，典京师宿卫。`,
      });
    }
    if (r.marriedFaction) {
      list.unshift({
        season: 1, year: state.year, seasonName: '春', kind: '婚配',
        text: `${eraLabel}赐婚联姻${r.marriedFaction}，所出属外戚。`,
      });
    }
  });
}
