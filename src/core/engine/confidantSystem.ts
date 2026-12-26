/**
 * 皇帝心腹近臣（v0.35）：单一真相源。
 *
 * 设计约束：
 * - 皇权初期仅宗室血亲／远支／外戚；心腹近臣是玩家在治下亲手培养出的第四条来源，
 *   与宗室身份分列，终究是臣僚、不享宗室授爵／宗正寺卿／禁军等专属权限。
 * - 两条转化通道：达标自动渐转（季末结算）、卷宗主动擢（破格亲擢）；
 *   同受「同时在任 ≤ 6、每季 ≤ 1」约束；终身不改，失眷（忠诚跌至怨望暗生）或去职则退回本出派系。
 * - 全程纯判定＋纯写字段，零主随机数漂移；新字段可选，旧档缺省不回溯。
 * - 只给「心腹近臣／天子门生／战功亲拔／破格亲擢／拱卫圣意」等史笔定性，
 *   不露忠诚数值、门槛、名额与内部标记，不出现「玩家」「转为派系」等白话。
 */
import { FactionId, GameState, Official } from '../types/game';
import { gradeOfOffice } from './promotionRules';

export type ConfidantReason = '天子门生' | '战功亲拔' | '破格亲擢';

const MAX_CONFIDANTS = 6;
/** 单独召对次数下限：紫宸殿单独召见＋澄闻殿述职／宣召抵京问对，不含大朝会集体见面 */
const AUTO_AUDIENCE_MIN = 2;
const MANUAL_AUDIENCE_MIN = 1;

/** 是否为在任心腹近臣 */
export function isConfidant(off?: Pick<Official, 'confidant'> | null): boolean {
  return Boolean(off?.confidant);
}

type KinProbe = Pick<Official, 'confidant' | 'kinClass' | 'royalMemberId'> & { id?: string };

/** 是否宗室血亲／远支／外戚（皇权前三来源，与心腹分列） */
export function isImperialKin(off?: KinProbe | null): boolean {
  return Boolean(off && (off.kinClass || off.royalMemberId || off.id === 'off_royal_brother'));
}

/** 心腹由来定性文案（玩家可见只给称谓） */
export function confidantOriginLabel(reason: ConfidantReason): string {
  return reason === '天子门生' ? '殿试一甲，天子亲策'
    : reason === '战功亲拔' ? '亲历克捷，以战功见知'
    : '圣眷特达，破格亲擢';
}

/** 单独召对累计次数：复用 state.summons，恰好只含紫宸殿单独召见与澄闻殿述职／宣召，不含大朝会 */
export function audienceCountOf(state: GameState, officialId: string): number {
  return state.summons?.[officialId]?.count ?? 0;
}

/** 在任实职、非待诏／冗员（待制 status='reserve' 已由此排除） */
function inActiveDuty(off: Official): boolean {
  return off.status === 'active' && Boolean(off.officeId) && !off.hanlinWaiting;
}

/** 当前在任心腹近臣（按入列回合升序） */
export function activeConfidants(state: GameState): Official[] {
  return Object.values(state.officials)
    .filter((o) => isConfidant(o) && o.status === 'active')
    .sort((a, b) => (a.confidant?.sinceTurn ?? 0) - (b.confidant?.sinceTurn ?? 0) || a.id.localeCompare(b.id));
}

/** 本季是否已有新入列的心腹（名额与每季至多一人同用此闸） */
function promotedThisTurn(state: GameState): boolean {
  return Object.values(state.officials).some((o) => o.confidant?.sinceTurn === state.turn);
}

/** 自动渐转的四品以上在任要职门槛 */
function meetsAutoRank(off: Official, state: GameState): boolean {
  if (!inActiveDuty(off) || !off.officeId) return false;
  return gradeOfOffice(off.officeId, state) <= 4;
}

/** 文武科一甲（含恩科）或战功首功／次功 */
function meetsBasicMerit(off: Official): boolean {
  return off.kejuTier === '一甲' || off.wukeTier === '一甲'
    || off.meritTier === '首功' || off.meritTier === '次功';
}

function autoReasonFor(off: Official): ConfidantReason {
  return off.kejuTier === '一甲' || off.wukeTier === '一甲' ? '天子门生' : '战功亲拔';
}

/** 心腹通用前置：在任实职、非宗室外戚、非宦官、非现任心腹 */
function baseEligible(off: Official, state: GameState): boolean {
  if (off.faction === 'imperial') return false; // 已归皇权（含宗室／旧亲信／心腹）
  if (isImperialKin(off) || off.faction === 'eunuch') return false;
  if (!inActiveDuty(off) || !meetsAutoRank(off, state)) return false;
  return true;
}

/**
 * 达标自动渐转五要件（全部满足）：
 * ① 文武科一甲（含恩科）或战功首功／次功；
 * ② 本朝经实授并升迁过（本朝至少两任非权署实职）；
 * ③ 单独召对 ≥ 2 次；
 * ④ 忠诚定性达「忠忱可托」（≥80）；
 * ⑤ 四品及以上在任实职。
 */
export function canAutoBecomeConfidant(off: Official, state: GameState): boolean {
  if (!baseEligible(off, state)) return false;
  if (!meetsBasicMerit(off)) return false;
  if ((off.courtAppointCount ?? 0) < 2) return false;
  if (audienceCountOf(state, off.id) < AUTO_AUDIENCE_MIN) return false;
  if (off.loyalty < 80) return false;
  return true;
}

/**
 * 卷宗主动擢（破格亲擢）：放宽出身功绩，守君臣相契——
 * 忠诚至少「奉公守礼」（≥60）、单独召见 ≥ 1 次、本朝经实授 ≥ 1 次；
 * 同受名额、频率与二次确认约束。
 */
export function canManualPromoteConfidant(off: Official, state: GameState): boolean {
  if (!baseEligible(off, state)) return false;
  if (off.loyalty < 60) return false;
  if (audienceCountOf(state, off.id) < MANUAL_AUDIENCE_MIN) return false;
  if ((off.courtAppointCount ?? 0) < 1) return false;
  return true;
}

/** 卷宗是否显示「擢为心腹近臣」入口：四品以上在任、非宗室／宦官／皇权／现任心腹者方显 */
export function showConfidantPromoteEntry(off: Official, state: GameState): boolean {
  if (isConfidant(off) || isImperialKin(off)) return false;
  if (off.faction === 'eunuch' || off.faction === 'imperial') return false;
  if (!inActiveDuty(off) || !off.officeId) return false;
  return gradeOfOffice(off.officeId, state) <= 4;
}

/** 卷宗「擢为心腹」门槛定性提示（只给条件定性，不露数值、名额与内部字段） */
export function confidantPromoteHint(off: Official, state: GameState): string {
  if (isConfidant(off)) return '已列心腹近臣。';
  if (isImperialKin(off)) return '宗室本支自有玉牒，不在此列。';
  if (off.faction === 'eunuch') return '内廷宦官不预此列。';
  if (off.faction === 'imperial') return '已归皇权。';
  if (off.status !== 'active' || !off.officeId) return '须在任实职方可擢列。';
  if (gradeOfOffice(off.officeId, state) > 4) return '须历练至四品以上要职，方堪腹心之寄。';
  if ((off.courtAppointCount ?? 0) < 1) return '须本朝经实授、亲加拔擢，方得擢列。';
  if (audienceCountOf(state, off.id) < MANUAL_AUDIENCE_MIN) return '须曾单独召对、面谈得失，方得擢列。';
  if (off.loyalty < 60) return '忠诚未孚，难托腹心。';
  return '可擢为心腹近臣。';
}

export interface ConfidantSettleResult {
  lost: { id: string; name: string; originFaction: FactionId; lostFavor: boolean }[];
  gained: { id: string; name: string; reason: ConfidantReason } | null;
}

/**
 * 季末结算：先查失眷／去职，再按稳定顺序自动渐转至多一人。
 * 纯写字段，不消费主 RNG；编年与季末提示由调用方据结果写入。
 */
export function settleConfidants(state: GameState): ConfidantSettleResult {
  const result: ConfidantSettleResult = { lost: [], gained: null };
  for (const off of Object.values(state.officials)) {
    if (!off.confidant) continue;
    const lostFavor = off.loyalty < 40; // 「怨望暗生」档：最低一档，留足缓冲
    const leftOffice = off.status !== 'active';
    if (!lostFavor && !leftOffice) continue;
    const origin = off.confidant.originFaction;
    delete off.confidant;
    if (lostFavor && off.faction === 'imperial') off.faction = origin;
    result.lost.push({ id: off.id, name: off.name, originFaction: origin, lostFavor });
  }
  if (activeConfidants(state).length >= MAX_CONFIDANTS) return result;
  if (promotedThisTurn(state)) return result;
  const ordered = Object.values(state.officials).sort((a, b) => a.id.localeCompare(b.id));
  for (const off of ordered) {
    if (!canAutoBecomeConfidant(off, state)) continue;
    const reason = autoReasonFor(off);
    const originFaction = off.faction;
    off.faction = 'imperial';
    off.confidant = { sinceTurn: state.turn, originFaction, reason };
    result.gained = { id: off.id, name: off.name, reason };
    break;
  }
  return result;
}

/** 卷宗主动擢：返回是否成功与定性回执，纯写字段、零主 RNG */
export function promoteConfidant(state: GameState, officialId: string): { ok: boolean; note: string } {
  const off = state.officials[officialId];
  if (!off) return { ok: false, note: '查无此人。' };
  if (!canManualPromoteConfidant(off, state)) {
    return { ok: false, note: confidantPromoteHint(off, state) };
  }
  if (activeConfidants(state).length >= MAX_CONFIDANTS) {
    return { ok: false, note: '腹心之臣已满，须俟员阙。' };
  }
  if (promotedThisTurn(state)) {
    return { ok: false, note: '本季已擢腹心，须俟来季。' };
  }
  const originFaction = off.faction;
  off.faction = 'imperial';
  off.confidant = { sinceTurn: state.turn, originFaction, reason: '破格亲擢' };
  return { ok: true, note: `帝亲擢${off.name}列心腹近臣。` };
}

/**
 * 一切表态场合的心腹裁定：
 * - 心腹近臣 → 恒取附议及以上、拱卫圣意，不异议、不力斥、不封驳、不抗旨；
 * - 宗室血亲／远支／外戚 → 不投反对，最多中立。
 * 返回 null 表示非特殊身份，按原派系／性格口径推演。
 */
export function confidantStanceFor(
  off?: KinProbe | null,
): 'support' | 'neutral' | null {
  if (!off) return null;
  if (isConfidant(off)) return 'support';
  if (isImperialKin(off)) return 'neutral';
  return null;
}
