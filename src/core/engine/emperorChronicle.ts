import { GameState, LegacyScores, PersonageArchiveEntry } from '../types/game';

/** 可入本纪的个人档案事件（宫闱私事、密事不录） */
const PUBLIC_ARCHIVE_KINDS: PersonageArchiveEntry['kind'][] = [
  '册封', '诞育', '婚配', '和亲', '封爵', '立储', '赐名', '进封', '薨逝',
];

/** 个人档案事件归入大事纪的筛选类别 */
const ARCHIVE_GROUP: Record<string, string> = {
  册封: '人事', 进封: '人事', 封爵: '人事',
  诞育: '宗室', 婚配: '宗室', 立储: '宗室', 赐名: '宗室', 薨逝: '宗室',
  和亲: '外交',
};

const CATEGORY_TONE: Record<string, string> = {
  政事: 'text-[var(--color-ink)]',
  人事: 'text-[var(--color-ink-soft)]',
  军务: 'text-[var(--color-cinnabar)]',
  灾异: 'text-[var(--color-ochre)]',
  宗室: 'text-[var(--color-jade)]',
  外交: 'text-[var(--color-ochre)]',
  谥议: 'text-[var(--color-ink-soft)]',
};

export const TIMELINE_GROUPS = ['全部', '政事', '人事', '军务', '灾异', '宗室', '外交', '谥议'];

/** 七维史评展示口径：皇帝卷宗与终局国史共用，避免两处满分/标签漂移 */
export const LEGACY_SCORE_META: { key: keyof LegacyScores; label: string; max: number }[] = [
  { key: 'minsheng', label: '民生', max: 15 },
  { key: 'caizheng', label: '财用', max: 15 },
  { key: 'lizhi', label: '吏治', max: 15 },
  { key: 'paixi', label: '朝局', max: 15 },
  { key: 'zongshi', label: '宗室', max: 15 },
  { key: 'junzheng', label: '军政', max: 15 },
  { key: 'zaiyi', label: '灾异', max: 10 },
];

/**
 * 玩家可见史评一律只显中文定性，不暴露后台分数。
 * 御览本纪、历代崇元庙、终局本纪共用此口径，避免同一功业在不同页面称谓漂移。
 */
export function legacyScoreDescriptor(value: number, max: number): string {
  const ratio = Math.max(0, Math.min(1, value / Math.max(1, max)));
  if (ratio >= 0.8) return '卓著';
  if (ratio >= 0.5) return '称职';
  if (ratio >= 0.25) return '平平';
  return '寡效';
}

/** 总评定性：供先帝本纪与历代崇元庙替代「总分 X」显示。 */
export function legacyOverallDescriptor(totalScore: number): string {
  if (totalScore >= 85) return '史称上主';
  if (totalScore >= 60) return '史称中主';
  return '史称下主';
}

export interface TimelineEntry {
  turn: number;
  year: number;
  season: string;
  label: string;
  group: string;
  text: string;
  tone: string;
}

export interface ReignMilestone {
  turn: number;
  year: number;
  season: string;
  title: string;
  detail: string;
}

/** 皇帝御览本纪的大事纪：公开编年 + 公开人物档案，统一按季倒排 */
export function buildEmperorTimeline(state: GameState): TimelineEntry[] {
  const items: TimelineEntry[] = state.chronicle
    .filter((r) => r.notable === true && r.category !== '密奏')
    .map((r) => ({
      turn: r.turn,
      year: r.year,
      season: r.season,
      label: r.category,
      group: r.category,
      text: r.summary,
      tone: CATEGORY_TONE[r.category] ?? 'text-[var(--color-ink)]',
    }));

  Object.entries(state.personageArchives ?? {}).forEach(([personId, entries]) => {
    const person =
      (state.consorts ?? []).find((c) => c.id === personId) ??
      (state.royals ?? []).find((r) => r.id === personId);
    if (!person) return;
    entries
      .filter((e) => PUBLIC_ARCHIVE_KINDS.includes(e.kind))
      .forEach((e) => {
        const group = ARCHIVE_GROUP[e.kind] ?? '人事';
        items.push({
          turn: e.season,
          year: e.year,
          season: e.seasonName,
          label: e.kind,
          group,
          text: `${person.name}${e.text}`,
          tone: e.kind === '册封' || e.kind === '立储'
            ? 'text-[var(--color-cinnabar)]'
            : e.kind === '诞育' || e.kind === '婚配'
            ? 'text-[var(--color-jade)]'
            : 'text-[var(--color-ochre)]',
        });
      });
  });

  return items.sort((a, b) => b.turn - a.turn);
}

/** 统治里程碑：全部取自结构化档案/编年/legacy 计数，不依赖虚构剧情 */
export function buildReignMilestones(state: GameState): ReignMilestone[] {
  const { emperor, legacy } = state;
  const list: ReignMilestone[] = [];
  const accessionYear = state.year - Math.floor(Math.max(0, state.turn - 1) / 4);
  list.push({
    turn: 1,
    year: accessionYear,
    season: '',
    title: '登极改元',
    detail: `${emperor.dynastyName}·${emperor.eraName}肇元`,
  });

  Object.entries(state.personageArchives ?? {}).forEach(([personId, entries]) => {
    const consort = (state.consorts ?? []).find((c) => c.id === personId);
    const royal = (state.royals ?? []).find((r) => r.id === personId);
    entries.forEach((e) => {
      if (consort && e.kind === '册封' && (e.text.includes('皇后') || consort.rank === '皇后')) {
        list.push({ turn: e.season, year: e.year, season: e.seasonName, title: '册立皇后', detail: `${consort.name}入主中宫` });
      }
      if (royal && e.kind === '立储') {
        list.push({ turn: e.season, year: e.year, season: e.seasonName, title: '册立储君', detail: `${royal.name}正位东宫` });
      }
      if (royal && royal.relation === '皇子' && e.kind === '封爵') {
        list.push({ turn: e.season, year: e.year, season: e.seasonName, title: '皇子封王', detail: `${royal.name}${e.text}` });
      }
    });
  });

  const earliest = (predicate: (r: (typeof state.chronicle)[number]) => boolean) =>
    [...state.chronicle].reverse().find(predicate);

  const haremEntry = earliest((r) => r.notable === true && /广选|采选/.test(r.summary));
  if (haremEntry) {
    list.push({ turn: haremEntry.turn, year: haremEntry.year, season: haremEntry.season, title: '广选妃嫔', detail: '诏选民女，充掖庭之缺' });
  }
  if (legacy.battlesWon > 0) {
    const victory = earliest((r) => r.notable === true && r.category === '军务' && /捷|胜|大破|克复/.test(r.summary));
    if (victory) {
      list.push({ turn: victory.turn, year: victory.year, season: victory.season, title: '边庭奏捷', detail: `任内对外胜仗累计 ${legacy.battlesWon} 役` });
    }
  }
  if (legacy.rebellionsQuelled > 0) {
    const rebellion = earliest((r) => r.notable === true && /叛|民变/.test(r.summary));
    if (rebellion) {
      list.push({ turn: rebellion.turn, year: rebellion.year, season: rebellion.season, title: '平定叛乱', detail: `任内平乱累计 ${legacy.rebellionsQuelled} 起` });
    }
  }
  if (legacy.famineCount > 0) {
    const disaster = earliest((r) => r.notable === true && r.category === '灾异');
    if (disaster) {
      list.push({ turn: disaster.turn, year: disaster.year, season: disaster.season, title: '灾异赈济', detail: `任内赈济 ${legacy.disastersRelieved ?? 0} / ${legacy.disastersTotal ?? 0} 次` });
    }
  }

  return list.sort((a, b) => a.turn - b.turn || a.title.localeCompare(b.title)).slice(0, 9);
}

/** 统治阶段：按登极年数切分，阶段内挂现有里程碑与编年概览，全部现算不落存档 */
export interface ReignPhase {
  key: string;
  label: string;
  startTurn: number;
  endTurn: number;
  startYear: number;
  endYear: number;
  milestoneTitles: string[];
  summary: string;
}

const REIGN_PHASE_DEFS: { key: string; label: string; maxYears: number; note: string }[] = [
  { key: 'chuzheng', label: '初政', maxYears: 5, note: '登极布新，百废待举' },
  { key: 'jianzuo', label: '践祚', maxYears: 15, note: '朝局既定，渐入轨辙' },
  { key: 'shoucheng', label: '守成', maxYears: 30, note: '承平既久，制度循行' },
  { key: 'wanzheng', label: '晚政', maxYears: Number.POSITIVE_INFINITY, note: '晚节攸关，史笔论定' },
];

export function buildReignPhases(state: GameState, milestones: ReignMilestone[]): ReignPhase[] {
  const accessionYear = state.year - Math.floor(Math.max(0, state.turn - 1) / 4);
  const lastTurn = Math.max(1, state.turn);
  const phases: ReignPhase[] = [];
  let startTurn = 1;
  REIGN_PHASE_DEFS.forEach((def) => {
    if (startTurn > lastTurn) return;
    const endTurn = def.maxYears === Number.POSITIVE_INFINITY
      ? lastTurn
      : Math.min(lastTurn, 1 + def.maxYears * 4);
    const inRange = milestones.filter((m) => m.turn >= startTurn && m.turn <= endTurn);
    const cats = new Map<string, number>();
    state.chronicle.forEach((c) => {
      if (c.turn >= startTurn && c.turn <= endTurn) cats.set(c.category, (cats.get(c.category) ?? 0) + 1);
    });
    const top = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2)
      .map(([k, v]) => `${k}${v}`).join('、');
    phases.push({
      key: def.key,
      label: def.label,
      startTurn,
      endTurn,
      startYear: accessionYear + Math.floor((startTurn - 1) / 4),
      endYear: accessionYear + Math.floor((endTurn - 1) / 4),
      milestoneTitles: inRange.map((m) => m.title),
      summary: top ? `${def.note}；编年以${top}居多` : def.note,
    });
    startTurn = endTurn + 1;
  });
  return phases;
}
