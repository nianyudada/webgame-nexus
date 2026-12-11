/**
 * P2-③ 国是方针（2026-12-04 用户定稿）。
 *
 * 设计边界：
 * - 全局同时最多一条方针生效；五年节点（第 5/10/15… 年）春季大朝会内独立区块，
 *   五条方针择一，另有"暂仍其旧"；不与待定夺事混合、不强制。
 * - 旧档缺省按"循旧制"，不输出任何修正；可选字段，不升 schemaVersion。
 * - 修正值只走 p2Modifiers 统一出口，与其他 P2 来源线性叠加后整体钳位；
 *   禁止改写 warningThreshold / rebellionPressure 等危机阈值常量。
 * - 连续两次国是大议都改成不同方针 → 朝令夕改，五派好感各 -2、士林 -4，
 *   一次性；"暂仍其旧"重置连续计数，给玩家策略缓冲。
 * - 候选议程与好感惩罚使用独立派生种子，不消耗全局 rng，保证 AB 对照可复现。
 * - 玩家侧只给定性文案，不暴露通道数值。
 */
import {
  FactionId, GameState, NationalDebateBlock, NationalPolicyId, NationalPolicyState,
} from '../types/game';
import { clampP2Modifier, P2_FLAGS, P2ModifierChannel } from './p2Modifiers';
import { nextRand } from './rng';
import { adjustFavor } from './favorSystem';
import { adjustScholarMood } from './cultureSystem';

export const NATIONAL_POLICY_TEXT: Record<NationalPolicyId, string> = {
  strict_admin: '重吏治',
  rest: '与民休息',
  military: '整军经武',
  culture: '崇文右学',
  clan: '宽宗藩',
};

export const NATIONAL_POLICY_HINT: Record<NationalPolicyId, string> = {
  strict_admin: '纠劾严明，隐田难匿。',
  rest: '省事宁人，闾阎安辑。',
  military: '中枢主战，枢密封驳稍缓。',
  culture: '士风宽和，弹劾稍稀。',
  clan: '优礼勋旧，纠劾从宽。',
};

/** 五条方针；苛政与强中央暂不开放，强中央留给后续 stanceTrend 动态倾向 */
export const NATIONAL_POLICY_IDS: readonly NationalPolicyId[] = [
  'strict_admin', 'rest', 'military', 'culture', 'clan',
];

/**
 * 中位保守修正表：调参只改本表，不动调用逻辑。
 * 全部经 clampP2Modifier 与其他来源线性叠加后整体钳位。
 */
export const NATIONAL_POLICY_MODIFIERS: Record<
  NationalPolicyId, Partial<Record<P2ModifierChannel, number>>
> = {
  strict_admin: { impeachmentHeat: 1, clearLandResistance: -0.03 },
  rest: { localUnrest: -1, clearLandResistance: 0.03, appeaseGain: 0.04 },
  military: { vetoChance: -0.015, appeaseGain: -0.04 },
  culture: { appeaseGain: 0.06, impeachmentHeat: -1 },
  clan: { appeaseGain: 0.04, impeachmentHeat: -0.5 },
};

/** 国是大议间隔（年） */
export const NATIONAL_DEBATE_INTERVAL = 5;

/** 朝令夕改惩罚：五派（不含宦官）好感各 -2，士林风向 -4，一次性 */
const FIVE_FACTIONS: readonly FactionId[] = ['imperial', 'qingliu', 'xungui', 'shijia', 'haoqiang'];
const INCONSTANCY_FAVOR_DELTA = -2;
const INCONSTANCY_SCHOLAR_DELTA = -4;

function stableHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 独立派生种子：只用于国是大议议程文本，不碰 state.rngSeed / 全局 rng */
function independentRoll(state: GameState, tag: string): number {
  const seed = (state.rngSeed || 1) ^ Math.imul(state.year ^ stableHash(tag), 0x9e3779b1);
  return nextRand(seed).value;
}

export function isNationalPolicyId(value: unknown): value is NationalPolicyId {
  return typeof value === 'string' && (NATIONAL_POLICY_IDS as readonly string[]).includes(value);
}

/** 五年节点判断；开关关闭时完全短路 */
export function isNationalDebateDue(state: GameState): boolean {
  if (!P2_FLAGS.nationalPolicy) return false;
  if (!Number.isFinite(state.year) || state.year <= 0) return false;
  if (state.year % NATIONAL_DEBATE_INTERVAL !== 0) return false;
  return (state.lastNationalDebateYear ?? -1) < state.year;
}

/**
 * 生成五年节点的国是大议区块。
 * 五条方针全列（非随机候选），只把议程开场白走独立种子，保证 AB 对照可复现。
 */
export function buildNationalDebate(state: GameState): NationalDebateBlock | undefined {
  if (!isNationalDebateDue(state)) return undefined;
  const openings = [
    '尚书令奏：国是大计，久无更定。今当集议，以定来岁五载之趋向。',
    '宰相面奏：生民安危、边备吏治，皆系朝廷方针。五年一议，敢请圣断。',
    '御史中丞奏：政出多门则民无所从。愿陛下明定国是，俾中外知所遵守。',
  ];
  const idx = Math.floor(independentRoll(state, 'national_agenda') * openings.length);
  return {
    candidates: [...NATIONAL_POLICY_IDS],
    summary: openings[Math.min(openings.length - 1, Math.max(0, idx))],
    resolved: false,
  };
}

/**
 * 国策修正源：交给调用点与其他来源线性叠加后，由 clampP2Modifier 统一钳位。
 * 无方针 / 开关关闭 / 该通道无修正时返回 undefined，等效于 0。
 */
export function nationalPolicyModifierSource(
  state: GameState,
  channel: P2ModifierChannel,
): number | undefined {
  if (!P2_FLAGS.nationalPolicy) return undefined;
  const id = state.nationalPolicy?.id;
  if (!isNationalPolicyId(id)) return undefined;
  const value = NATIONAL_POLICY_MODIFIERS[id][channel];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** 大朝会顶部 / 页签角标用：现行方针 + 定性描述，不露数值 */
export function nationalPolicyLine(state: GameState): string {
  if (!P2_FLAGS.nationalPolicy) return '';
  const id = state.nationalPolicy?.id;
  if (!isNationalPolicyId(id)) return '现行国是：循旧制，未有更定。';
  return `现行国是：${NATIONAL_POLICY_TEXT[id]}。${NATIONAL_POLICY_HINT[id]}`;
}

/** 司农寺简报用：一句叙事，不露数值 */
export function nationalPolicyBriefLine(state: GameState): string {
  if (!P2_FLAGS.nationalPolicy) return '';
  const id = state.nationalPolicy?.id;
  if (!isNationalPolicyId(id)) return '';
  switch (id) {
    case 'strict_admin': return '朝廷以重吏治为是，诸道考课清丈，莫敢稍懈。';
    case 'rest': return '朝廷务与民休息，各道省事宁人，流民渐安。';
    case 'military': return '朝廷锐意整军经武，边备日急，枢密院议多从速。';
    case 'culture': return '朝廷崇文右学，士风宽和，科场文教之议日盛。';
    case 'clan': return '朝廷优礼宗藩勋旧，朝仪从宽，纠劾之议稍稀。';
  }
}

export interface NationalPolicyChoiceResult {
  note: string;
  changed: boolean;
  punished: boolean;
}

/**
 * 裁决国是大议。choice 为 null 表示"暂仍其旧"。
 * 只改 state，不写起居注（由调用方统一入档，避免本模块与 simulation 循环依赖）。
 */
export function applyNationalPolicyChoice(
  state: GameState,
  choice: NationalPolicyId | null,
): NationalPolicyChoiceResult {
  if (!P2_FLAGS.nationalPolicy) {
    return { note: '', changed: false, punished: false };
  }
  // 到点即记年份：无论改与不改，都不在同一节点重复刷
  state.lastNationalDebateYear = state.year;

  const prev = state.nationalPolicy;
  if (choice === null) {
    if (prev) prev.lastDebateChanged = false;
    return {
      note: '国是大议：暂仍其旧，现行方针不变。',
      changed: false,
      punished: false,
    };
  }
  const changed = !prev || prev.id !== choice;
  if (!changed) {
    if (prev) prev.lastDebateChanged = false;
    return {
      note: `国是大议：仍以${NATIONAL_POLICY_TEXT[choice]}为方针。`,
      changed: false,
      punished: false,
    };
  }

  const punished = Boolean(prev?.lastDebateChanged && prev.id !== choice);
  const next: NationalPolicyState = {
    id: choice,
    sinceYear: state.year,
    sinceTurn: state.turn,
    changeCount: (prev?.changeCount ?? 0) + 1,
    lastChangeYear: state.year,
    lastDebateChanged: true,
  };
  state.nationalPolicy = next;

  if (punished) {
    // 一次性惩罚，不复利、不逐季扣；用统一好感出口保留宦官特殊规则口径
    FIVE_FACTIONS.forEach((fid) => adjustFavor(state, fid, INCONSTANCY_FAVOR_DELTA));
    adjustScholarMood(state, INCONSTANCY_SCHOLAR_DELTA);
  }

  return {
    note: punished
      ? `国是大议：改以${NATIONAL_POLICY_TEXT[choice]}为方针。朝令夕改，诸派与士林皆有微词。`
      : `国是大议：改以${NATIONAL_POLICY_TEXT[choice]}为方针。`,
    changed: true,
    punished,
  };
}
