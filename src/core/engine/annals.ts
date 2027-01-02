// ===== 《御衡》V1.2 新增：列祖本纪与历代崇元庙 =====
// 第十八章：终局写入、本地存储、手记、对比、筛选、删除
import { AnnalsEntry, BehaviorTags, GameState, LegacyScores } from '../types/game';
import { getDifficultyConfig } from './difficulty';
import { legacyOverallDescriptor, legacyScoreDescriptor } from './emperorChronicle';

const STORAGE_KEY = 'yuheng_ancestral_annals_v2';

/** 结局标签：按终局总分与主导维度判定，最多三个 */
export function deriveEndingTags(state: GameState): string[] {
  const tags: string[] = [];
  const d: LegacyScores = state.endgame?.dimensions ?? {
    minsheng: 60, caizheng: 60, lizhi: 60, paixi: 60,
    zongshi: 60, junzheng: 60, zaiyi: 60,
  };
  const score = state.endgame?.totalScore ?? 60;

  // 主导维度
  const dims: { key: keyof LegacyScores; label: string }[] = [
    { key: 'minsheng', label: '民生' },
    { key: 'caizheng', label: '财政' },
    { key: 'lizhi', label: '吏治' },
    { key: 'paixi', label: '朝局' },
    { key: 'zongshi', label: '宗室稳定' },
    { key: 'junzheng', label: '军政' },
    { key: 'zaiyi', label: '灾异应对' },
  ];
  const sorted = [...dims].sort((a, b) => d[b.key] - d[a.key]);

  if (score >= 85) tags.push('守成之君');
  if (d.junzheng >= 80 && state.legacy.battlesWon > state.legacy.battlesLost) tags.push('边功赫赫');
  if (state.legacy.battlesWon < 3 && state.turn > 100) tags.push('宽仁无为');
  if (d.lizhi >= 80) tags.push('吏治严明');
  if (state.legacy.corruptionCasesHandled > 15) tags.push('屡兴大狱');
  if (d.caizheng < 45) tags.push('财用不足');
  if (state.legacy.royalStrifeOccurred || d.zongshi < 45) tags.push('宗室凋零');
  if (state.legacy.eunuchIsolatedCourt) tags.push('宦官乱政');
  if (state.legacy.maxNoCrisisStreak < 8 && d.paixi < 50) tags.push('党争不息');

  // 保底：取最强两维
  if (tags.length === 0) {
    tags.push(`${sorted[0].label}著称`);
    tags.push(`${sorted[1].label}尚可`);
  }
  return tags.slice(0, 3);
}

/** 行为标签：由行为统计转化为标签文本 */
export function deriveBehaviorTags(tags: BehaviorTags): string[] {
  const result: string[] = [];
  if (tags.重用宦官 >= 3) result.push('重用宦官');
  if (tags.偏爱世家 >= 3) result.push('偏爱世家');
  if (tags.疏远清流 >= 3) result.push('疏远清流');
  if (tags.从不兴兵 >= 4) result.push('从不兴兵');
  if (tags.好遣使探查 >= 4) result.push('好遣使探查');
  if (tags.屡兴大狱 >= 3) result.push('屡兴大狱');
  if (tags.长于理财 >= 4) result.push('长于理财');
  if (tags.怠于临朝 >= 4) result.push('怠于临朝');
  return result;
}

/** 大事纪略抓取：只取 notable 记录，一条一句事由一句结果 */
export function deriveNotableChronicles(state: GameState): AnnalsEntry['notableChronicles'] {
  return state.chronicle
    .filter((c) => c.notable)
    .slice(-40)
    .map((c) => ({ year: c.year, season: c.season, text: c.summary, category: c.category }));
}

/** 同一局终局的稳定指纹：重复进入结局页或重复点击「再启新朝」时用于本纪幂等去重 */
function deriveAnnalsSourceKey(state: GameState): string {
  const eg = state.endgame;
  if (!eg) return '';
  return [
    state.emperor.dynastyName,
    state.emperor.eraName,
    state.emperor.emperorName,
    state.turn,
    eg.fullTitle,
    eg.triggerLabel,
  ].join('|');
}

/** 从终局状态生成一条本纪 */
export function buildAnnalsEntry(state: GameState): AnnalsEntry | null {
  const eg = state.endgame;
  if (!eg) return null;
  return {
    id: `annals_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    recordedAt: new Date().toISOString(),
    sourceKey: deriveAnnalsSourceKey(state),
    dynastyName: state.emperor.dynastyName,
    eraName: state.emperor.eraName,
    emperorName: state.emperor.emperorName,
    templeName: eg.templeName,
    posthumousChar: eg.posthumousChar,
    fullTitle: eg.fullTitle,
    reignYears: eg.reignYears,
    reignTurns: state.turn,
    eraStart: 1,
    eraEnd: state.year,
    difficultyLabel: getDifficultyConfig(state).label,
    recorded: true,
    dimensions: eg.dimensions,
    totalScore: eg.totalScore,
    endingTags: deriveEndingTags(state),
    notableChronicles: deriveNotableChronicles(state),
    historyParagraphs: eg.historyParagraphs,
    successorComment: eg.successorComment,
    eventTagReview: eg.eventTagReview,
    posthumousMeaning: eg.posthumousMeaning,
    behaviorTags: deriveBehaviorTags(state.behaviorTags),
    note: '',
  };
}

export interface RecordAnnalsResult {
  ok: boolean;
  /** 同一局终局此前已录入崇元庙，本次未重复写入 */
  duplicated?: boolean;
  error?: string;
}

/** 写入本纪到本地（仅完整终局、玩家未关闭开关时调用）；同一局终局幂等，重复调用不新增条目 */
export function recordAnnals(state: GameState): RecordAnnalsResult {
  if (!state.autoRecordAnnals || !state.endgame) {
    return { ok: false, error: '未开启录入崇元庙，或当前尚无可录之终局。' };
  }
  const entry = buildAnnalsEntry(state);
  if (!entry) return { ok: false, error: '未能生成本纪条目。' };
  const list = loadAnnals();
  if (entry.sourceKey && list.some((e) => e.sourceKey === entry.sourceKey)) {
    return { ok: true, duplicated: true };
  }
  list.unshift(entry);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: '本纪写入失败：浏览器本地存储空间不足或被禁用。可稍后重试，或取消勾选「录入历代崇元庙」后进入新朝。',
    };
  }
}

export function loadAnnals(): AnnalsEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AnnalsEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveAnnals(list: AnnalsEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* 存储失败静默 */
  }
}

export function updateAnnalsNote(id: string, note: string): void {
  if (note.length > 200) note = note.slice(0, 200);
  const list = loadAnnals();
  const entry = list.find((e) => e.id === id);
  if (entry) {
    entry.note = note;
    saveAnnals(list);
  }
}

export function deleteAnnals(id: string): void {
  saveAnnals(loadAnnals().filter((e) => e.id !== id));
}

export type AnnalsSortMode = 'recent' | 'generation';

export function sortAnnals(list: AnnalsEntry[], mode: AnnalsSortMode): AnnalsEntry[] {
  const copy = [...list];
  if (mode === 'recent') {
    return copy.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
  }
  return copy.sort((a, b) => a.eraEnd - b.eraEnd);
}

export interface AnnalsFilter {
  endingTag?: string;
  usedWar?: boolean;
  dominantFaction?: string;
  recorded?: boolean;
}

export function filterAnnals(list: AnnalsEntry[], filter: AnnalsFilter): AnnalsEntry[] {
  return list.filter((e) => {
    if (filter.endingTag && !e.endingTags.includes(filter.endingTag)) return false;
    if (filter.recorded !== undefined && e.recorded !== filter.recorded) return false;
    if (filter.usedWar !== undefined) {
      const hasWar = e.behaviorTags.includes('从不兴兵') === false;
      if (hasWar !== filter.usedWar) return false;
    }
    if (filter.dominantFaction) {
      // 主导派系倾向以行为标签近似
      if (!e.behaviorTags.some((t) => t.includes(filter.dominantFaction!))) return false;
    }
    return true;
  });
}

/** 对比两代帝王：返回差异摘要 */
export function compareAnnals(a: AnnalsEntry, b: AnnalsEntry): {
  title: string;
  lines: string[];
} {
  const dims: { key: keyof AnnalsEntry['dimensions']; label: string; max: number }[] = [
    { key: 'minsheng', label: '民生', max: 15 }, { key: 'caizheng', label: '财政', max: 15 },
    { key: 'lizhi', label: '吏治', max: 15 }, { key: 'paixi', label: '朝局', max: 15 },
    { key: 'zongshi', label: '宗室稳定', max: 15 }, { key: 'junzheng', label: '军政', max: 15 },
    { key: 'zaiyi', label: '灾异应对', max: 10 },
  ];
  const lines = dims.map((d) => {
    const va = legacyScoreDescriptor(a.dimensions[d.key], d.max);
    const vb = legacyScoreDescriptor(b.dimensions[d.key], d.max);
    return `${d.label}：${va} ／ ${vb}`;
  });
  lines.push(`总评：${legacyOverallDescriptor(a.totalScore)} ／ ${legacyOverallDescriptor(b.totalScore)}`);
  lines.push(`谥号：${a.fullTitle} ／ ${b.fullTitle}`);
  lines.push(`结局：${a.endingTags.join('、')} ／ ${b.endingTags.join('、')}`);
  return { title: `${a.eraName}·${a.fullTitle} 与 ${b.eraName}·${b.fullTitle} 对观`, lines };
}
