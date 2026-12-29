/**
 * 差遣使
 *
 * 春钦定两项岁务后，可为每项在册重臣中择一临时专使兼领奉行，夏秋佐成、冬终一并课报。
 * 单一真相源：资格、候选、成色、成效系数、费用均在此处，UI 只读结果、不另写公式。
 *
 * 资格硬约束（用户定版）：
 * - 品级不低于六部尚书（三级），可同级或更高（二级 / 二级半 / 三级）
 * - 三公（太尉 / 司徒 / 司空，一级荣誉虚衔）不得担任
 * - 宦官、皇城司、观风参议虽有标级亦不入外朝差遣
 * - 翰林院／武英院待制可择，但按「原职」品级核验，原职不及三级者不入。
 *
 * 设计约束：
 * - 纯函数，不写 state、不掷骰
 * - 候选按才守与派系合态确定性排序，须留一名待制（若合资格）
 * - 只给中文定性，不暴露分数、系数与内部字段
 * - 旧档无 envoy 字段按「未遣使」兜底。
 */
import {
  FactionId,
  GameState,
  MinistryAgendaProject,
  MinistryAgendaTopicId,
  MinistryEnvoyCandidate,
  MinistryEnvoyQuality,
  MinistryEnvoyRecord,
  MinistryEnvoySource,
  Official,
} from '../types/game';
import { FACTION_META } from '../data/staticData';
import { ECONOMY_SCALE } from './economyScale';
import { displayOfficialLabel, tuituiOfficeLabel } from './officeLabel';
import { effectiveStats } from './officialCapacity';
import { gradeToPinLabel, getOfficialGrade, resolveLevel } from './officialRelations';
import { gradeOfOffice } from './promotionRules';
import { daizhiTitleForOffice, isDaizhi } from './daizhiSystem';
import { SANGONG_TITLES } from './sangongSystem';

/** 在任重臣兼领 / 待制复出的一次性差遣公费 */
export function envoyCostFor(source: MinistryEnvoySource): number {
  return source === '待制' ? 150 * ECONOMY_SCALE : 300 * ECONOMY_SCALE;
}

/** 议题对口派系：与岁终课报共用同一映射，避免两处口径分叉。 */
export function envoyTopicFaction(topic: MinistryAgendaTopicId): FactionId {
  if (topic === 'check_rolls' || topic === 'frontier_reward') return 'xungui';
  if (topic === 'audit_ledgers' || topic === 'commerce_audit' || topic === 'river_defense' || topic === 'disaster_repair') return 'haoqiang';
  return 'qingliu';
}

/** 议题对口能力：兵事看武略，礼闱兼看声望，其余以治才为主。 */
function relevantStat(off: Official, topic: MinistryAgendaTopicId): number {
  const s = effectiveStats(off);
  if (topic === 'check_rolls' || topic === 'frontier_reward') return s.military;
  if (topic === 'exam_supervise') return Math.round(s.admin * 0.7 + s.prestige * 0.3);
  return s.admin;
}

/** 一级荣誉虚衔（三公）与内廷/观风类标级官，不入外朝差遣。 */
const EXCLUDED_OFFICE_IDS = new Set([
  'guanfeng_1', 'guanfeng_2', 'guanfeng_3',
  'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi',
  'chenghuangsi',
]);

function isSangongHolder(state: GameState, off: Official): boolean {
  if (off.honoraryTitle && SANGONG_TITLES.includes(off.honoraryTitle as typeof SANGONG_TITLES[number])) return true;
  return (state.sangong ?? []).some((r) => r.officialId === off.id && !r.restoredTurn);
}

/** 候选资格核验：在任三级以上中央官，或原职三级以上的两院待制。 */
function eligibilityFor(state: GameState, off: Official): { source: MinistryEnvoySource; grade: number; rankLabel: string } | null {
  if (isSangongHolder(state, off)) return null;
  if (off.faction === 'eunuch') return null;

  if (isDaizhi(off)) {
    const fromId = off.displacedFromOfficeId;
    if (!fromId || EXCLUDED_OFFICE_IDS.has(fromId)) return null;
    const grade = gradeOfOffice(fromId, state);
    if (grade < 2 || grade > 3) return null;
    return { source: '待制', grade, rankLabel: gradeToPinLabel(grade) };
  }
  if (off.status !== 'active') return null;
  // 观风参议标三级而无实权、宦官标五级、皇城司不上外朝，统一排除。
  if (resolveLevel(off, state).level !== 'central') return null;
  if (off.officeId && EXCLUDED_OFFICE_IDS.has(off.officeId)) return null;
  const grade = getOfficialGrade(off, state);
  if (grade < 2 || grade > 3) return null;
  return { source: '在任', grade, rankLabel: gradeToPinLabel(grade) };
}

export interface EnvoyEvaluation {
  score: number;
  quality: MinistryEnvoyQuality;
  /** 对下阶段成效的乘数；课报折算另有封顶，避免叠加爆表 */
  factor: number;
  suitability: '相宜' | '平平' | '相碍';
  note: string;
}

/** 才守 × 派系合态的确定性评价；不掷骰、不暴露数值。 */
export function evaluateEnvoy(off: Official, state: GameState, topic: MinistryAgendaTopicId): EnvoyEvaluation {
  const s = effectiveStats(off);
  const ability = relevantStat(off, topic);
  const fit = off.faction === envoyTopicFaction(topic) ? 1 : off.faction === 'imperial' ? 0.35 : 0;
  const loyalty = off.loyalty ?? 50;
  const drag = Math.max(0, s.corruption - 45) * 0.4 + Math.max(0, 45 - loyalty) * 0.2;
  const score = ability * 0.45 + s.prestige * 0.1 + fit * 10 - drag;

  let quality: MinistryEnvoyQuality;
  let factor: number;
  let qualityNote: string;
  if (score >= 48) {
    quality = '得力'; factor = 1.1; qualityNote = '才守相称，足堪委任';
  } else if (score >= 34) {
    quality = '称职'; factor = 1.04; qualityNote = '循谨可用，难期非常之效';
  } else if (score >= 22) {
    quality = '勉强'; factor = 0.95; qualityNote = '才守平平，须赖督责扶持';
  } else {
    quality = '偾事'; factor = 0.87; qualityNote = '性情才守与所司相碍，恐致偾事';
  }
  const suitability = score >= 44 ? '相宜' : score >= 30 ? '平平' : '相碍';
  const fitNote = fit === 1 ? '与所司意气相投' : fit > 0 ? '素秉公忠' : '派系与所司未尽相合';
  return { score, quality, factor, suitability, note: `${qualityNote}；${fitNote}。` };
}

/** 候选名单：确定性排序取四名，合资格的待制至少保留一名。 */
export function buildEnvoyCandidates(state: GameState, project: MinistryAgendaProject): MinistryEnvoyCandidate[] {
  const taken = new Set(
    (state.ministryAgenda?.current?.projects ?? [])
      .filter((p) => p.ministry !== project.ministry)
      .map((p) => p.envoy?.officialId)
      .filter((id): id is string => Boolean(id)),
  );
  taken.add(project.holderId ?? '');

  const scored = Object.values(state.officials)
    .map((off) => {
      const elig = eligibilityFor(state, off);
      if (!elig || taken.has(off.id)) return null;
      const ev = evaluateEnvoy(off, state, project.topic);
      const candidate: MinistryEnvoyCandidate = {
        officialId: off.id,
        name: off.name,
        source: elig.source,
        rankLabel: elig.rankLabel,
        officeLabel: isDaizhi(off)
          ? `${daizhiTitleForOffice(off.displacedFromOfficeId)}·原任${off.displacedFromOfficeId ? tuituiOfficeLabel(state, off.displacedFromOfficeId) : '旧职'}`
          : displayOfficialLabel(state, off),
        factionLabel: FACTION_META[off.faction].name,
        suitability: ev.suitability,
        note: ev.note,
      };
      return { candidate, score: ev.score, source: elig.source };
    })
    .filter((x): x is { candidate: MinistryEnvoyCandidate; score: number; source: MinistryEnvoySource } => x !== null)
    .sort((a, b) => b.score - a.score || a.candidate.name.localeCompare(b.candidate.name));

  const out = scored.slice(0, 4).map((x) => x.candidate);
  const hasDaizhi = out.some((c) => c.source === '待制');
  if (!scored.some((x) => x.source === '待制') || hasDaizhi) return out;
  // 合资格待制存在却未入前四：替换末位，保证玩家总有待制可选。
  const daizhi = scored.find((x) => x.source === '待制');
  if (daizhi) out[out.length - 1] = daizhi.candidate;
  return out;
}

/** 委任：仅接受本项候选名单内的人，返回可落盘的使臣快照。 */
export function makeEnvoyRecord(
  state: GameState,
  project: MinistryAgendaProject,
  officialId: string,
): MinistryEnvoyRecord | null {
  const candidate = buildEnvoyCandidates(state, project).find((c) => c.officialId === officialId);
  const off = state.officials[officialId];
  if (!candidate || !off) return null;
  const ev = evaluateEnvoy(off, state, project.topic);
  return {
    officialId,
    name: candidate.name,
    source: candidate.source,
    rankLabel: candidate.rankLabel,
    officeLabel: candidate.officeLabel,
    quality: ev.quality,
    note: ev.note,
    costSilver: envoyCostFor(candidate.source),
    assignedTurn: state.turn,
  };
}

/** 使臣成色 → 对阶段成效的乘数（未遣使为 1）。 */
export function envoyFactorOf(project: MinistryAgendaProject): number {
  return project.envoy ? (evaluateEnvoyQualityFactor(project.envoy.quality)) : 1;
}

function evaluateEnvoyQualityFactor(q: MinistryEnvoyQuality): number {
  return q === '得力' ? 1.1 : q === '称职' ? 1.04 : q === '勉强' ? 0.95 : 0.87;
}

/** 课报折算：使臣加成封顶 ±10 分，避免与督责叠加爆表。 */
export function envoyGradeAdjustment(q: MinistryEnvoyQuality | undefined): number {
  if (!q) return 0;
  return q === '得力' ? 9 : q === '称职' ? 4 : q === '勉强' ? -3 : -9;
}

/** 使臣姓名 × 成色的一句话定性，供阶段回报与课报使用。 */
export function envoyBrief(record: MinistryEnvoyRecord | undefined, prefix = '差遣使'): string {
  if (!record) return '';
  return `${prefix}${record.name}（${record.quality}）`;
}
