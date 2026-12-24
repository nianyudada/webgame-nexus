/**
 * v0.34 科举按才具竞争与官员子嗣应举（方案甲＋Y 完整配套）。
 *
 * 设计要点（守项目铁律）：
 * - 应试池扩至录取名额 4 倍（四取一，录取率约 25%），子嗣占池内至多三成、平民始终占多数；
 * - 身份只影响「成长环境→才具分布」，不设名额、不加分：子嗣下限高（教育托底、方差小），
 *   平民上限高（方差大、既出天才亦多落第）；全员统一按才具降序取前 N 中榜，余者落第；
 * - 主 RNG 零漂移：文举/恩科前 4 名造人仍走主 rng（与旧版逐位一致），扩池与落第候选一律派生 RNG；
 * - 中榜子嗣写 fatherId/clanId/childrenIds/clan.memberIds 入族谱，平民中榜者无家族链；
 * - 玩家侧只给定性中文，不露概率/公式/数值；旧档无 offspring 时全部退化为纯平民扩池、无感兼容。
 */
import { FactionId, GameState, Official, OffspringRecord } from '../types/game';
import { SeededRng } from './rng';
import { eligibleAdultOffspring } from './officialBirthSystem';

/** 应试池倍数：四取一（录取率约 25%） */
export const EXAM_POOL_MULTIPLIER = 4;
/** 子嗣占应试池上限（三成） */
export const OFFSPRING_POOL_CAP_RATIO = 0.3;

export interface ExamCandidate<T> {
  /** 供 rankKejuAdmitted / rankWukeAdmitted 使用的条目 */
  entry: T;
  official: Official;
  /** 竞争才具：文=admin、武=military */
  score: number;
  /** 仅官员子嗣候选携带，中榜后据此挂接家族 */
  offspring?: OffspringRecord;
}

/** 竞争才具：平民上限高、方差大；子嗣下限高（教育托底）、方差小 */
export function examScoreFor(isOffspring: boolean, talent: number, r: SeededRng): number {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  if (isOffspring) {
    // 教育托底：下限 66，随出生资质缓升，窄幅波动；高资质可与平民天才争鼎甲
    return clamp(66 + Math.round(talent * 0.28) + r.int(-3, 3), 66, 94);
  }
  // 白身平民：宽分布、上限 96，既可能拔尖夺魁，也大量落第
  return r.int(46, 96);
}

/** 统一按才具降序取前 quota 名中榜，同分按入池原序稳定排列（零 rng） */
export function selectExamWinners<T>(candidates: ExamCandidate<T>[], quota: number): ExamCandidate<T>[] {
  return candidates
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c.score - a.c.score || a.i - b.i)
    .slice(0, quota)
    .map(({ c }) => c);
}

/**
 * v0.34 武举录取（A1）：按武略降序取前 quota，并保池内武略最高的勋贵至少占「勋贵过半」席
 * （floor = max(1, ceil(quota*0.6))，与 wukejuFactionPlan 勋贵过半口径一致：正科 3/5、恩科 2/3）。
 * 若武略择优结果中勋贵不足 floor，从落第者中按武略降序取勋贵，替换榜内非勋贵且武略最低者；
 * 榜内最终名次仍由 rankWukeAdmitted 纯按武略重排（零 rng、主 RNG 零消耗、不露配额）。
 */
export function selectWukeWinners<T extends { faction: FactionId }>(
  candidates: ExamCandidate<T>[],
  quota: number,
): ExamCandidate<T>[] {
  const ranked = candidates
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c.score - a.c.score || a.i - b.i)
    .map(({ c }) => c);
  const winners = ranked.slice(0, quota);
  const xunguiCount = () => winners.filter((w) => w.entry.faction === 'xungui').length;
  const floor = Math.min(
    Math.max(1, Math.ceil(quota * 0.6)),
    ranked.filter((c) => c.entry.faction === 'xungui').length,
  );
  if (floor > xunguiCount()) {
    const xunguiLosers = ranked.slice(quota).filter((c) => c.entry.faction === 'xungui');
    let li = 0;
    for (let k = winners.length - 1; k >= 0 && xunguiCount() < floor && li < xunguiLosers.length; k--) {
      if (winners[k].entry.faction === 'xungui') continue;
      winners[k] = xunguiLosers[li++];
    }
  }
  return winners;
}

/** 从名册中确定性取至多 maxCount 名适龄成年男丁应举（按年龄降序、id 稳定） */
export function pickExamOffspring(state: GameState, maxCount: number): OffspringRecord[] {
  if (maxCount <= 0) return [];
  return eligibleAdultOffspring(state)
    .slice()
    .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id))
    .slice(0, maxCount);
}

/** 官员子嗣中榜后挂接父祖家族：写双向亲缘链与家族成员表，标记子嗣已转正 */
export function attachBirthFamily(
  state: GameState,
  official: Official,
  offspring: OffspringRecord,
): void {
  const father = state.officials[offspring.fatherId];
  official.fatherId = offspring.fatherId;
  official.clanId = offspring.clanId ?? father?.clanId;
  if (official.clanId && state.clans?.[official.clanId]) {
    const clanName = state.clans[official.clanId].name;
    official.familyNote = `${offspring.fatherName}之子，出自${clanName}门第`;
    if (!state.clans[official.clanId].memberIds.includes(official.id)) {
      state.clans[official.clanId].memberIds.push(official.id);
    }
  } else {
    official.familyNote = `${offspring.fatherName}之子`;
  }
  if (father) {
    if (!father.childrenIds) father.childrenIds = [];
    if (!father.childrenIds.includes(official.id)) father.childrenIds.push(official.id);
  }
  offspring.admittedOfficialId = official.id;
}

/** 取某官名下适龄成年未仕男丁（恩荫结转优先用 longest-waiting 成年子） */
export function takeAdultOffspringOf(state: GameState, fatherId: string): OffspringRecord | undefined {
  const list = eligibleAdultOffspring(state)
    .filter((o) => o.fatherId === fatherId)
    .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id));
  return list[0];
}

/** 派生 RNG 盐（按科别与季次稳定，主 RNG 零消耗） */
export function examDerivedRng(state: GameState, salt: number): SeededRng {
  return new SeededRng((state.rngSeed + state.turn * 7919 + salt) | 0);
}

/** 构造考试派系标签（供 rankCandidates.entry 复用，子嗣随父派系） */
export function offspringFaction(state: GameState, offspring: OffspringRecord): FactionId {
  return state.officials[offspring.fatherId]?.faction ?? 'qingliu';
}
