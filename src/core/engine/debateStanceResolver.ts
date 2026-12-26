/**
 * 廷议甲：席位动态立场 / 选项势头 / 拉拢翻档 / 强推封驳 的单一真相源（2026-12-15）。
 *
 * 设计约束：
 * - 立场五档力主+2/附议+1/中立0/异议-1/力斥-2；UI 仍三档分组加强度字；
 * - 势头只看在席权重和（缺员朝廷不失真），≥+0.25 顺势、≤-0.25 逆势，其余势均；
 * - 拉拢次数按进场势锁定：逆势 2 / 势均 1 / 顺势 0，翻档后不追加不缩水；
 * - 逆势强推合法：收益七折、代价照付，力斥权重臣可触发封驳（复用既有 stanceTrend 的 vetoChance 通道，不另起第三套）；
 * - 所有新随机走 rngSeed + debate.id + officialId 的派生种子，绝不写回 state.rngSeed；
 * - 旧档缺 stanceLevel / choiceMomentum / reshapeCount 时按原稿 stance 与势均兜底。
 */
import {
  CourtDebate, DebateOpinion, DebateStanceLevel, FactionId, GameState, FrontierFactionId, Official,
} from '../types/game';
import {
  FACTION_STANCE_WEIGHTS, LEVEL_LABEL, LEVEL_TONE, LEVEL_VALUE, StanceDim, StanceLevel,
  STANCE_DIM_LABEL, mergeTagImpacts, scoreToLevel, stanceScore,
} from './factionStanceAI';
import { noteStanceTrend, STANCE_TREND_STEP } from './factionStanceTrend';
import { effectiveStats } from './officialCapacity';
import { isTreasuryDeficit } from './economyScale';
import { effectiveAppraisalStrictness } from './governanceAppraisal';
import { SeededRng } from './rng';
import { vetoChanceAuthorityAdj } from './imperialForceSystem';
import { confidantStanceFor } from './confidantSystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

export type MomentumBand = 'with' | 'even' | 'against';

/** 席位立场推导所需的最小官员切片：皇室席位无 Official 实体时传默认值即可 */
export interface StanceActor {
  faction: FactionId;
  admin?: number;
  military?: number;
  prestige?: number;
  ambition?: number;
  loyalty?: number;
  corruption?: number;
  lastAppraisal?: string;
  /** 心腹近臣／宗室身份标记（不露数值，只用于表态裁定） */
  confidant?: Official['confidant'];
  kinClass?: Official['kinClass'];
  royalMemberId?: Official['royalMemberId'];
  id?: string;
}

/** 选项效果中参与政见推导的字段（结构兼容 DebateChoiceEffect / ActiveChoice.effect） */
export interface ChoiceEffectForStance {
  silver?: number;
  grain?: number;
  morale?: number;
  authority?: number;
  frontier?: Partial<Record<FrontierFactionId, { pressure?: number; threat?: number }>>;
  dao?: {
    taxBasePct?: number;
    troops?: number;
    fortification?: number;
    relieveDisaster?: boolean;
  };
  county?: { refugees?: number; corruption?: number; security?: number };
  ideologyTags?: string[];
  warDeclare?: { factionId: FrontierFactionId; authorityCost?: number };
  taxAction?: { kind: 'levy' | 'remit' | 'remission' };
}

export interface SeatStance {
  level: StanceLevel;
  /** 内部五档强度 / 2，落在 -1~+1 */
  score: number;
  motive: string;
}

// ============ 基础映射 ============

export function levelFromStance(stance: DebateOpinion['stance']): StanceLevel {
  return stance === 'support' ? 'support' : stance === 'oppose' ? 'oppose' : 'neutral';
}

export function levelToStance(level: StanceLevel): DebateOpinion['stance'] {
  if (level === 'strong_support' || level === 'support') return 'support';
  if (level === 'strong_oppose' || level === 'oppose') return 'oppose';
  return 'neutral';
}

/** 内部五档 → UI 强度字（三档 badge 后附一字） */
export function levelLabel(level: StanceLevel): string {
  return LEVEL_LABEL[level];
}

export function levelTone(level: StanceLevel): string {
  return LEVEL_TONE[level];
}

/** 翻档：向中间挪一档；中立者不动 */
export function oneStepTowardNeutral(level: StanceLevel): StanceLevel | null {
  if (level === 'strong_support') return 'support';
  if (level === 'strong_oppose') return 'oppose';
  if (level === 'support' || level === 'oppose') return 'neutral';
  return null;
}

function bandFromScore(score: number): MomentumBand {
  if (score >= 0.25) return 'with';
  if (score <= -0.25) return 'against';
  return 'even';
}

export function bandOfDebate(debate: CourtDebate, choiceIndex = 0): MomentumBand {
  const score = debate.choiceMomentum?.[choiceIndex];
  return typeof score === 'number' && Number.isFinite(score) ? bandFromScore(score) : 'even';
}

export function momentumReadout(band: MomentumBand): string {
  return band === 'with' ? '众议相合' : band === 'against' ? '众议相左' : '议论纷纭';
}

export function momentumText(band: MomentumBand): string {
  return band === 'with' ? '顺势' : band === 'against' ? '逆势' : '势均';
}

/** 进场按势锁定拉拢次数；旧档无 choiceMomentum 时按势均给 1 次 */
export function reshapeBudget(band: MomentumBand): number {
  return band === 'against' ? 2 : band === 'even' ? 1 : 0;
}

// ============ 标签推导：每个选项独立打行为标签 ============

export function choiceBehaviorTags(fx: ChoiceEffectForStance | undefined): string[] {
  if (!fx) return ['维持规制'];
  const tags = new Set<string>();
  (fx.ideologyTags ?? []).forEach((t) => tags.add(t));
  if ((fx.silver ?? 0) < 0 || (fx.grain ?? 0) < 0) tags.add('耗费经费');
  if ((fx.silver ?? 0) > 0) tags.add('短期增收');
  if ((fx.morale ?? 0) > 0) tags.add('安抚百姓');
  if ((fx.morale ?? 0) < 0) tags.add('加重民户负担');
  if ((fx.authority ?? 0) > 0) tags.add('强中央');
  if ((fx.dao?.taxBasePct ?? 0) > 0) tags.add('短期增收');
  if ((fx.dao?.troops ?? 0) > 0) tags.add('优恤军士');
  if ((fx.dao?.fortification ?? 0) > 0) tags.add('巩固边防');
  if (fx.dao?.relieveDisaster) tags.add('安抚百姓');
  if ((fx.county?.corruption ?? 0) < 0) tags.add('肃吏治');
  if ((fx.county?.corruption ?? 0) > 0) tags.add('纵容贪邪');
  if ((fx.county?.refugees ?? 0) < 0) tags.add('安抚百姓');
  if ((fx.county?.security ?? 0) > 0) tags.add('平息争端');
  if (fx.frontier) {
    Object.values(fx.frontier).forEach((ch) => {
      if (!ch) return;
      if ((ch.pressure ?? 0) < 0 || (ch.threat ?? 0) < 0) tags.add('巩固边防');
      if ((ch.pressure ?? 0) > 0 || (ch.threat ?? 0) > 0) tags.add('边军军备不足');
    });
  }
  if (fx.warDeclare) tags.add('巩固边防');
  if (fx.taxAction?.kind === 'levy') tags.add('短期增收');
  if (fx.taxAction?.kind === 'remit' || fx.taxAction?.kind === 'remission') tags.add('安抚百姓');
  if (tags.size === 0) tags.add('维持规制');
  return Array.from(tags);
}

/** 旧通用廷议主题 → 行为标签（无选项效果表可用时的兜底） */
export function topicBehaviorTags(topic: string): string[] {
  if (topic === 'extra_tax') return ['短期增收', '加重民户负担'];
  if (topic === 'water_works') return ['保障漕运', '耗费经费', '安抚百姓'];
  if (topic === 'fortify') return ['巩固边防', '耗费经费'];
  if (topic === 'relieve') return ['安抚百姓', '省财崇俭'];
  return ['维持规制'];
}

// ============ 席位立场：派系政见 × 原稿锚点 × 个体属性 × 局势 ============

function topMotive(faction: FactionId, tags: string[]): string {
  if (faction === 'imperial') return '拱卫宗社';
  const impact = mergeTagImpacts(tags);
  const weights = FACTION_STANCE_WEIGHTS[faction as Exclude<FactionId, 'imperial'>] ?? {};
  const dims = Object.keys(impact) as StanceDim[];
  // 按「标签影响 × 该派权重」取主因，避免清流在财利题上被误写成「素重财利」
  const ranked = dims
    .map((d) => ({ dim: d, value: Math.abs(impact[d] * (weights[d] ?? 0)) }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
  return ranked.length > 0 ? `素重${STANCE_DIM_LABEL[ranked[0].dim]}` : '持论平允';
}

export function resolveSeatStance(
  state: GameState,
  actor: StanceActor,
  tags: string[],
  anchor?: StanceLevel,
): SeatStance {
  // v0.35 心腹近臣恒附议、拱卫圣意；宗室血亲／远支／外戚不投反对、最多中立
  const imperialRole = confidantStanceFor(actor);
  if (imperialRole === 'support') {
    return { level: 'support', score: LEVEL_VALUE.support / 2, motive: '拱卫圣意' };
  }
  if (imperialRole === 'neutral') {
    return { level: 'neutral', score: 0, motive: '拱卫宗社' };
  }
  if (actor.faction === 'imperial') {
    return { level: 'support', score: LEVEL_VALUE.support / 2, motive: '拱卫宗社' };
  }
  const raw = stanceScore(actor.faction as Exclude<FactionId, 'imperial'>, tags);
  // 五档阈值沿用 factionStanceAI 的 ±2 / ±5.5：先按 8 点≈满档折算为 0~8 域
  let scaled = raw * (8 / 6);
  if (anchor) scaled += LEVEL_VALUE[anchor] * 1.75; // 原稿席位锚点只作轻修正，翻档后随之改写

  const admin = actor.admin ?? 50;
  const military = actor.military ?? 50;
  const ambition = actor.ambition ?? 50;
  const loyalty = actor.loyalty ?? 50;
  const corruption = actor.corruption ?? 50;
  if (tags.includes('肃吏治') || tags.includes('杜绝朋党') || tags.includes('规范言责')) {
    scaled += (admin - 50) / 25 - (corruption - 50) / 25;
  }
  if (tags.includes('巩固边防') || tags.includes('优恤军士')) scaled += (military - 50) / 25;
  if (tags.includes('短期增收') || tags.includes('官营专卖')) {
    scaled += (ambition - 50) / 30 + (corruption - 50) / 30;
  }
  if (tags.includes('约束内廷') || tags.includes('强中央')) scaled += (loyalty - 50) / 30;

  // 局势：国库亏空厌耗费、边患急则重边防、灾情重则重安民、殿最宽严影响吏治议题
  if (isTreasuryDeficit(state) && (tags.includes('耗费经费') || tags.includes('短期增收'))) scaled += 1.5;
  const frontierHot = Object.values(state.frontiers ?? {}).some(
    (f) => (f?.pressure ?? 0) >= 70 || (f?.threatLevel ?? 1) >= 4,
  );
  if (frontierHot && tags.includes('巩固边防')) scaled += 1.5;
  const inDisaster = Object.values(state.daos ?? {}).some((d) => Boolean(d?.disaster));
  if (inDisaster && tags.includes('安抚百姓')) scaled += 1.2;
  const strictness = effectiveAppraisalStrictness(state);
  if (tags.includes('肃吏治')) {
    if (strictness === 'strict') scaled += 1.2;
    if (strictness === 'lenient') scaled -= 1.2;
  }

  const level = scoreToLevel(clamp(scaled, -8, 8));
  return { level, score: LEVEL_VALUE[level] / 2, motive: topMotive(actor.faction, tags) };
}

/** 席位权重：以席称为准；分母只取在席者，缺员不失真 */
export function seatWeight(op: DebateOpinion): number {
  const seat = `${op.seat ?? ''} ${op.officeLabel ?? ''} ${op.officeId ?? ''}`;
  if (/三师|太尉|司徒|司空|枢密使|尚书令|中书令|侍中|皇后|太子|亲王/.test(seat)) return 2;
  if (/同知|佥书|御史中丞|都知|观风|六部|尚书/.test(seat)) return 1.5;
  return 1;
}

function actorOf(state: GameState, op: DebateOpinion): StanceActor {
  const off = state.officials[op.officialId];
  if (off) return off;
  return {
    faction: op.faction, admin: 50, military: 50, ambition: 50,
    loyalty: 50, corruption: 50,
  };
}

/**
 * v0.35：文案定方向、派系定强度——把重算后的五档立场钳制在原稿 stance 的方向内。
 * 事件数据里逐席写死的 publicText/privateText 是立场真相源，动态推导只决定同方向内的
 * 强度（附议↔力主、异议↔力斥），绝不跨过中立线翻到文案反面，保证 badge 与表态一致。
 * 仅作用于新生成的廷议；旧档已存 stanceLevel 不回溯。
 */
function clampLevelToAnchorDirection(level: StanceLevel, anchor: StanceLevel): StanceLevel {
  if (anchor === 'support') return level === 'strong_support' ? 'strong_support' : 'support';
  if (anchor === 'oppose') return level === 'strong_oppose' ? 'strong_oppose' : 'oppose';
  return 'neutral';
}

/** 把主议选项的立场写入席位（同时同步三档 stance，保证 badge 与私议一致） */
export function applyDebateStanceLevels(
  state: GameState,
  debate: CourtDebate,
  tagsByChoice: string[][],
): void {
  const tags = tagsByChoice[0] ?? [];
  debate.debate.forEach((op) => {
    const actor = actorOf(state, op);
    const imperialRole = confidantStanceFor(actor);
    // v0.35 心腹近臣恒附议、拱卫圣意：不受原稿方向钳制，并改写表态文案为襄赞措辞，杜绝徽记与话术相左
    if (imperialRole === 'support') {
      op.stanceLevel = 'support';
      op.motive = '拱卫圣意';
      op.stance = 'support';
      op.publicText = '臣受国厚恩，敢不竭愚诚，谨附圣议以赞襄盛举。';
      op.privateText = '臣列腹心，义当拱卫圣意，唯陛下所向是从。';
      return;
    }
    // 宗室血亲／远支／外戚：不投反对，最多中立；原稿若写死反对，改判中立并换措辞
    if (imperialRole === 'neutral') {
      op.stanceLevel = 'neutral';
      op.motive = '拱卫宗社';
      op.stance = 'neutral';
      op.publicText = '臣备位宗支，不预外朝短长，唯以宗社安危为念。';
      op.privateText = '臣系宗室，于朝议持中以观，不敢妄参末议。';
      return;
    }
    const anchor = levelFromStance(op.stance);
    const resolved = resolveSeatStance(state, actor, tags, anchor);
    const level = clampLevelToAnchorDirection(resolved.level, anchor);
    op.stanceLevel = level;
    op.motive = resolved.motive;
    op.stance = levelToStance(level);
  });
}

/** 逐选项算势头：首选直接取席位现值（与 UI 一致），其余按同一席位对新标签重算 */
export function computeChoiceMomentum(
  state: GameState,
  debate: CourtDebate,
  tagsByChoice: string[][],
): number[] {
  const totalWeight = debate.debate.reduce((sum, op) => sum + seatWeight(op), 0);
  if (totalWeight === 0) return debate.choices.map(() => 0);
  return debate.choices.map((_choice, ci) => {
    const tags = tagsByChoice[ci] ?? [];
    const weighted = debate.debate.reduce((sum, op) => {
      let level: StanceLevel;
      if (ci === 0 && op.stanceLevel) {
        level = op.stanceLevel;
      } else {
        const anchor = op.stanceLevel ?? levelFromStance(op.stance);
        level = resolveSeatStance(state, actorOf(state, op), tags, anchor).level;
      }
      return sum + seatWeight(op) * (LEVEL_VALUE[level] / 2);
    }, 0);
    return round2(clamp(weighted / totalWeight, -1, 1));
  });
}

/** 生成时一次性写入五档立场、势头与拉拢次数 */
export function initializeDebateMeta(
  state: GameState,
  debate: CourtDebate,
  tagsByChoice: string[][],
): void {
  applyDebateStanceLevels(state, debate, tagsByChoice);
  debate.choiceMomentum = computeChoiceMomentum(state, debate, tagsByChoice);
  debate.reshapeCount = reshapeBudget(bandFromScore(debate.choiceMomentum[0] ?? 0));
}

/** 翻档后重算势头（次数不动） */
export function refreshChoiceMomentum(
  state: GameState,
  debate: CourtDebate,
  tagsByChoice: string[][],
): void {
  debate.choiceMomentum = computeChoiceMomentum(state, debate, tagsByChoice);
}

function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 派生随机种子：只依赖 rngSeed + 议题 id + 官员 id，不写回主 RNG */
function derivedRng(state: GameState, debate: CourtDebate, salt: string): SeededRng {
  return new SeededRng(
    (state.rngSeed >>> 0) + hashText(debate.id) * 31 + hashText(salt) * 17,
  );
}

export interface ReshapeResult {
  ok: boolean;
  note: string;
  flipped: boolean;
}

/**
 * 拉拢翻档：按忠诚/野心/贪腐判定能否把该席对主议的立场往中间挪一档。
 * 次数为 0 时仍允许读取私议，但不再翻档；清流忠臣回「此人不可干以私」。
 */
export function tryReshapeSeat(
  state: GameState,
  debate: CourtDebate,
  officialId: string,
  tagsByChoice: string[][],
): ReshapeResult {
  const op = debate.debate.find((o) => o.officialId === officialId);
  if (!op) return { ok: false, note: '此人未在列席之数。', flipped: false };
  const current = op.stanceLevel ?? levelFromStance(op.stance);
  const budget = debate.reshapeCount ?? 0;
  if (budget <= 0) {
    return { ok: false, note: `${op.name}具述其详，然本场劝改之机已尽。`, flipped: false };
  }
  const off = state.officials[officialId];
  // v0.35 心腹近臣恒附议、拱卫圣意，不入拉拢翻档对象；宗室持中亦不翻档
  if (confidantStanceFor(off)) {
    return { ok: false, note: `${op.name}志在拱卫圣意，此人不可干以私。`, flipped: false };
  }
  const loyalty = off?.loyalty ?? 50;
  const ambition = off?.ambition ?? 50;
  const corruption = off?.corruption ?? 50;
  if (loyalty >= 75 && corruption <= 25) {
    return { ok: false, note: `${op.name}守正不阿，此人不可干以私。`, flipped: false };
  }
  const next = oneStepTowardNeutral(current);
  if (!next) {
    return { ok: false, note: `${op.name}持论如故，无档可翻。`, flipped: false };
  }
  const rng = derivedRng(state, debate, officialId);
  const chance = clamp(0.32 + (ambition - 50) * 0.004 + (corruption - 50) * 0.004 - (loyalty - 50) * 0.006, 0.08, 0.85);
  if (!rng.chance(chance)) {
    return { ok: false, note: `${op.name}仍持「${levelLabel(current)}」之论：${levelTone(current)}。`, flipped: false };
  }
  op.stanceLevel = next as DebateStanceLevel;
  op.stance = levelToStance(next);
  op.publicText = `〔改口〕${levelTone(next)}。`;
  op.privateText = `臣承顾问，退而再思：${levelTone(next)}。前议过激之处，容臣收回。`;
  debate.reshapeCount = budget - 1;
  refreshChoiceMomentum(state, debate, tagsByChoice);
  return { ok: true, note: `${op.name}改口为「${levelLabel(next)}」，朝论为之稍移。`, flipped: true };
}

// ============ 结算侧：好感跟随最终立场、强推封驳 ============

/** 席位最终立场 → 好感 delta；皇室席位不计五派好感；末选项（暂缓）反转 */
export function debateFavorDelta(
  debate: CourtDebate,
  officialId: string,
  isLastChoice: boolean,
): { faction: FactionId; delta: number } | null {
  const op = debate.debate.find((o) => o.officialId === officialId);
  if (!op || op.faction === 'imperial') return null;
  const level = op.stanceLevel ?? levelFromStance(op.stance);
  const magnitude = Math.abs(LEVEL_VALUE[level]);
  if (magnitude === 0) return null;
  const sign = LEVEL_VALUE[level] > 0 ? 1 : -1;
  return { faction: op.faction, delta: (isLastChoice ? -sign : sign) * magnitude };
}

export interface VetoResult {
  fired: boolean;
  note: string;
  authorityCost: number;
}

/** 入坐大档（3/5 季）从 state.factions 直接读，避免与 initGame 形成循环依赖 */
function entrenchLevel(state: GameState, fid: FactionId): number {
  const seasons = state.factions[fid]?.factionEntrenchedSeasons ?? 0;
  return seasons >= 5 ? 2 : seasons >= 3 ? 1 : 0;
}

/**
 * 逆势强推：力斥权重臣可封还诏书。合法不强阻，只收政治代价；
 * 躁进埋点走既有 stanceTrend 的 vetoChance 通道，不新起第三套封驳。
 */
export function resolveStrongPushVeto(state: GameState, debate: CourtDebate): VetoResult {
  const protesters = debate.debate.filter((op) => {
    const level = op.stanceLevel ?? levelFromStance(op.stance);
    return level === 'strong_oppose' && op.faction !== 'imperial' && seatWeight(op) >= 1.5;
  });
  if (protesters.length === 0) return { fired: false, note: '', authorityCost: 0 };
  protesters.sort((a, b) => seatWeight(b) - seatWeight(a));
  const lead = protesters[0];
  const level = entrenchLevel(state, lead.faction);
  const rng = derivedRng(state, debate, `veto:${lead.officialId}`);
  // v2.5 皇权闭环修正：皇权低落时门下更易封还、稳固时稍敛，幅度走 imperialForceSystem 单一真相源；
  // 仍走同一派生 RNG，主 RNG 零漂移。
  const authorityAdj = vetoChanceAuthorityAdj(state);
  const chance = clamp(
    0.22 + level * 0.18 + (seatWeight(lead) >= 2 ? 0.12 : 0) + (protesters.length > 1 ? 0.08 : 0) + authorityAdj,
    0.08,
    0.85,
  );
  if (!rng.chance(chance)) return { fired: false, note: '', authorityCost: 0 };
  const authorityCost = 3 + 3 * level;
  noteStanceTrend(state, lead.faction, STANCE_TREND_STEP.debateHigh * (level === 2 ? 2 : 1));
  if (state.factions[lead.faction]) {
    state.factions[lead.faction].favor = clamp(state.factions[lead.faction].favor - 1, 0, 100);
  }
  return {
    fired: true,
    authorityCost,
    note: `${lead.name}（${lead.officeLabel}）力斥此议，封还诏书；帝强行之，皇权受损${level >= 1 ? '，其派益躁进' : ''}。`,
  };
}

/**
 * v2.5 人事任命廷推的仪式性门下异议：
 * 逆势强推时按折 ID 派生 RNG 决定是否留下封还记录，只扣皇权与领衔派系好感，任命仍照常生效。
 * 不走真封驳、不消费主 RNG、不阻断任命链。
 */
export function resolveNominationCeremonialVeto(
  state: GameState,
  debate: CourtDebate,
  band: 'with' | 'even' | 'against',
): VetoResult {
  if (band !== 'against') return { fired: false, note: '', authorityCost: 0 };
  const protesters = (debate.debate ?? []).filter((op) => {
    const level = op.stanceLevel ?? levelFromStance(op.stance);
    return LEVEL_VALUE[level] < 0 && op.faction !== 'imperial';
  });
  if (protesters.length === 0) return { fired: false, note: '', authorityCost: 0 };
  protesters.sort((a, b) => Math.abs(LEVEL_VALUE[b.stanceLevel ?? levelFromStance(b.stance)]) - Math.abs(LEVEL_VALUE[a.stanceLevel ?? levelFromStance(a.stance)]) || seatWeight(b) - seatWeight(a));
  const lead = protesters[0];
  const rng = derivedRng(state, debate, `menxia:${lead.officialId}`);
  if (!rng.chance(0.5)) return { fired: false, note: '', authorityCost: 0 };
  state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 2, 0, 100);
  if (state.factions[lead.faction]) {
    state.factions[lead.faction].favor = clamp(state.factions[lead.faction].favor - 1, 0, 100);
  }
  return {
    fired: true,
    authorityCost: 2,
    note: `${lead.name}（${lead.officeLabel}）封还诏书，门下执奏；帝命仍下，威柄稍损。`,
  };
}

