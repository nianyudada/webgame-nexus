/**
 * P2-① 举荐信用（2026-12-03）。
 *
 * 底层规则（用户定死）：
 * - 信用绑定在举荐人本人（Official.recommendationCredit），不是一次性标记；
 * - 自带向 0 的周期慢衰减，每季度回落 1 点，持续抹平旧履历；
 * - 褒扬（所荐考课优等升迁）为增量扰动、失察（所荐坐罪）为增量扰动；
 * - 只输出定性文案，不向玩家展示内部数值；
 * - 信用效果经 p2Modifiers 统一出口钳位，不直接改写危机阈值。
 *
 * 举荐人链路用 Official.patronId（原注释即"举荐人/座师"），
 * 不复用 patronOfficialId —— 后者已被 clanSystem 当作恩荫父祖绑定，语义污染。
 */
import type { GameState, Official } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';

/** 信用值域（内部数值，不外示）。 */
export const RECOMMEND_CREDIT_MIN = -9;
export const RECOMMEND_CREDIT_MAX = 9;
/** 每季向 0 回落点数：慢衰减，一次失察不会永久固化。 */
const SEASON_DECAY = 1;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** 读取举荐人信用；未启用模块 / 旧档缺省一律 0。 */
export function getRecommendationCredit(official: Official | undefined): number {
  if (!P2_FLAGS.recommendationCredit || !official) return 0;
  const v = official.recommendationCredit;
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v, RECOMMEND_CREDIT_MIN, RECOMMEND_CREDIT_MAX) : 0;
}

/** 按举荐人 ID 增减信用，越界钳位；reason 仅入编年定性，不暴露数值。 */
export function adjustRecommendationCredit(
  state: GameState,
  officialId: string | undefined,
  delta: number,
  reason?: string
): void {
  if (!P2_FLAGS.recommendationCredit || !officialId || delta === 0) return;
  const patron = state.officials[officialId];
  if (!patron) return;
  const before = getRecommendationCredit(patron);
  const after = clamp(before + delta, RECOMMEND_CREDIT_MIN, RECOMMEND_CREDIT_MAX);
  if (after === before) return;
  patron.recommendationCredit = after;
  if (reason) {
    // 定性留痕只做"举主声誉"叙述，不写增减数值
    void reason;
  }
}

/** 季末向 0 慢衰减，不跨零。 */
export function decayRecommendationCredits(state: GameState): void {
  if (!P2_FLAGS.recommendationCredit) return;
  for (const o of Object.values(state.officials)) {
    const c = o.recommendationCredit;
    if (typeof c !== 'number' || !Number.isFinite(c) || c === 0) continue;
    o.recommendationCredit = c > 0
      ? Math.max(0, c - SEASON_DECAY)
      : Math.min(0, c + SEASON_DECAY);
  }
}

/** 定性文案：只给区间描述，隐藏内部信用值。 */
export function recommendationCreditLabel(official: Official | undefined): string {
  const c = getRecommendationCredit(official);
  if (c >= 3) return '荐士多有实证';
  if (c <= -3) return '近年所荐颇涉疑议';
  if (c > 0) return '所荐尚无败举';
  if (c < 0) return '所荐偶有失察';
  return '荐举毁誉未显';
}

/**
 * 荐章自带疑点概率的"原始修正源"：信用越低越容易被情报层记疑点。
 * 刻意不在此钳位——由调用点把国策/派系等所有源一并送进统一出口整体钳位，
 * 避免多路各自钳位后再叠加导致越界。
 */
export function recommendationDoubtSource(patron: Official | undefined): number {
  const c = getRecommendationCredit(patron);
  return c < 0 ? -c * 0.02 : c > 0 ? -c * 0.01 : 0;
}

/**
 * 御史关注度的"原始修正源"：用于自动弹劾目标打分，信用越低目标越"显眼"。
 * 同样不在此钳位，交由统一出口与后续修正源叠加后整体钳位。
 */
export function recommendationImpeachmentHeatSource(patron: Official | undefined): number {
  const c = getRecommendationCredit(patron);
  return c <= -7 ? 3.5 : c <= -5 ? 2.5 : c <= -3 ? 1.5 : 0;
}

/**
 * 取被举荐者的举荐人。patronId 由举荐折授官时写入，与原本 entryPath 无关；
 * 荫补父祖链单走 patronOfficialId，不在此列。
 */
export function findRecommender(state: GameState, official: Official | undefined): Official | undefined {
  if (!official || !official.patronId) return undefined;
  return state.officials[official.patronId];
}
