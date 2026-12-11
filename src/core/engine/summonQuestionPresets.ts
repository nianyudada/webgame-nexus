/**
 * 召见问对预设（2026-12-05）
 *
 * 只做“题序 / 预选题”的视图层工具：不改问对判定、不消耗 RNG、不写存档。
 * 目标：减少玩家每次从七类问题里从头挑的疲劳，同时保留自由勾选。
 */

import { SummonQuestionId } from '../types/game';

export type QuestionPresetId =
  | 'normal'
  | 'hiddenLand'
  | 'localPulse'
  | 'personnel'
  | 'justice'
  | 'border';

export interface QuestionPreset {
  id: QuestionPresetId;
  label: string;
  hint: string;
  /** 澄闻殿地方述职官可用题序 */
  local: readonly SummonQuestionId[];
  /** 紫宸殿中央官可用题序 */
  central: readonly SummonQuestionId[];
}

export const DEFAULT_QUESTION_PRESET: QuestionPresetId = 'normal';

export const QUESTION_PRESETS: readonly QuestionPreset[] = [
  {
    id: 'normal',
    label: '常规',
    hint: '职掌、施政为先，再按局势择问',
    local: ['duty', 'advice', 'peer', 'grain', 'people', 'bandits', 'border'],
    central: ['duty', 'advice', 'peer', 'treasury', 'personnel', 'justice', 'border'],
  },
  {
    id: 'hiddenLand',
    label: '钱粮隐田',
    hint: '优先钱粮积欠与民情流徙，旁及本职',
    local: ['grain', 'people', 'duty', 'peer', 'bandits'],
    central: ['treasury', 'personnel', 'duty', 'advice'],
  },
  {
    id: 'localPulse',
    label: '乡评民情',
    hint: '优先民情、乡评与地方治安',
    local: ['people', 'bandits', 'grain', 'duty', 'peer'],
    central: ['personnel', 'treasury', 'duty', 'advice'],
  },
  {
    id: 'personnel',
    label: '吏治操守',
    hint: '优先铨政、同僚短评与刑狱',
    local: ['peer', 'duty', 'people', 'advice'],
    central: ['personnel', 'peer', 'justice', 'duty'],
  },
  {
    id: 'justice',
    label: '刑狱案牍',
    hint: '优先刑狱、盗贼与同僚短评',
    local: ['bandits', 'peer', 'duty', 'people'],
    central: ['justice', 'personnel', 'peer', 'duty'],
  },
  {
    id: 'border',
    label: '边备军政',
    hint: '优先边情、军政与财用支撑',
    local: ['border', 'duty', 'people', 'advice'],
    central: ['border', 'duty', 'treasury', 'advice'],
  },
] as const;

function presetOf(id: QuestionPresetId): QuestionPreset {
  return QUESTION_PRESETS.find((p) => p.id === id) ?? QUESTION_PRESETS[0];
}

/**
 * 按预设给题池排序；不在预设中的题保持原相对顺序，排在末尾。
 * 返回全量题序，供 UI 展示；不截断、不去重。
 */
export function sortQuestionPool(
  pool: readonly SummonQuestionId[],
  presetId: QuestionPresetId,
): SummonQuestionId[] {
  const preset = presetOf(presetId);
  const rank = new Map<SummonQuestionId, number>();
  [...preset.local, ...preset.central].forEach((q, i) => {
    if (!rank.has(q)) rank.set(q, i);
  });
  return [...pool].sort((a, b) => {
    const ra = rank.has(a) ? rank.get(a)! : 1000;
    const rb = rank.has(b) ? rank.get(b)! : 1000;
    if (ra !== rb) return ra - rb;
    return pool.indexOf(a) - pool.indexOf(b);
  });
}

/**
 * 应用预设时预选的题：剔除已问之题，最多四题（与澄闻殿每季上限一致）。
 * 紫宸殿仍可继续手动加选，预设不会锁死问题数量。
 */
export function orderQuestionsByPreset(
  pool: readonly SummonQuestionId[],
  presetId: QuestionPresetId,
  asked: readonly SummonQuestionId[] = [],
  limit = 4,
): SummonQuestionId[] {
  const askedSet = new Set(asked);
  return sortQuestionPool(pool, presetId)
    .filter((q) => !askedSet.has(q))
    .slice(0, limit);
}
