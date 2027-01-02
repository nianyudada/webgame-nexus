/**
 * 六部堂上
 * - 六部尚书派系决定本部办事效率（与现有户部系数同口径）
 * - 每部一条可下达的部务指令，挂接现有清丈/科举/兵籍/刑狱/城防数值
 * - 六部缺员各有对应代价，不止"空闻一句"
 * - 中书草诏 → 门下封驳联动：中书令缺员或异派时，中旨执行打折扣
 */
import {
  FactionId,
  GameState,
  MinistryId,
} from '../types/game';
import { FACTION_META } from '../data/staticData';
import { effectiveStats, EffectiveStats } from './officialCapacity';
import { menxiaEdictAcceptanceFactor } from './officeDutySystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const SIX_MINISTRIES: MinistryId[] = [
  'libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu',
];

export const MINISTRY_NAMES: Record<MinistryId, string> = {
  libu_personnel: '吏部', hubu: '户部', libu_rites: '礼部',
  bingbu: '兵部', xingbu: '刑部', gongbu: '工部',
  dali_qing: '大理寺',
};

/** 派系 × 部务效率：户部沿用原商税系数，其余各部按同一口径给系数。 */
const FACTION_FACTORS: Record<MinistryId, Partial<Record<FactionId, number>>> = {
  libu_personnel: { qingliu: 1.12, shijia: 0.72, haoqiang: 0.85, xungui: 0.9, eunuch: 0.8, imperial: 0.95 },
  hubu: { qingliu: 1.08, shijia: 0.72, haoqiang: 0.68, xungui: 0.9, eunuch: 0.8, imperial: 0.95 },
  libu_rites: { qingliu: 1.1, shijia: 0.82, haoqiang: 0.9, xungui: 0.95, eunuch: 0.85, imperial: 1.0 },
  bingbu: { xungui: 1.12, qingliu: 0.9, shijia: 0.8, haoqiang: 0.85, eunuch: 0.78, imperial: 1.0 },
  xingbu: { qingliu: 1.12, shijia: 0.8, haoqiang: 0.72, xungui: 0.85, eunuch: 0.75, imperial: 1.0 },
  gongbu: { shijia: 1.08, qingliu: 0.95, haoqiang: 0.9, xungui: 1.05, eunuch: 0.72, imperial: 1.0 },
  dali_qing: { qingliu: 1.14, shijia: 0.78, haoqiang: 0.7, xungui: 0.82, eunuch: 0.7, imperial: 1.0 },
};

/**
 * 六部对口能力 → 二次修正（±10% 封顶，含挽留超龄的隐性降效）。
 * 贪腐只作拖累项：仅在超过 50 后扣，清官能吏不被反向奖励。
 */
const MINISTRY_ABILITY: Record<MinistryId, (s: EffectiveStats) => number> = {
  libu_personnel: (s) => 1 + (s.admin - 50) * 0.004,
  hubu: (s) => 1 + (s.admin - 50) * 0.004 - Math.max(0, s.corruption - 50) * 0.002,
  libu_rites: (s) => 1 + (s.prestige - 50) * 0.002 + (s.admin - 50) * 0.002,
  bingbu: (s) => 1 + (s.military - 50) * 0.004 - Math.max(0, s.corruption - 50) * 0.002,
  xingbu: (s) => 1 + (s.admin - 50) * 0.004 - Math.max(0, s.corruption - 50) * 0.002,
  gongbu: (s) => 1 + (s.admin - 50) * 0.004,
  // 大理寺卿录囚：治才为主、贪腐拖累（洁身方能平反冤滞）
  dali_qing: (s) => 1 + (s.admin - 50) * 0.004 - Math.max(0, s.corruption - 50) * 0.003,
};

/** 缺员时本部效率折损（仅用于部务效率显示；缺员另有实际惩罚） */
const VACANT_FACTOR = 0.55;

export interface MinistryEfficiency {
  factor: number;
  /** 定性档位，不向玩家暴露数值 */
  label: '得力' | '称职' | '掣肘' | '废弛';
  faction?: FactionId;
  holderName?: string;
  vacant: boolean;
}

export function getMinistryEfficiency(state: GameState, id: MinistryId): MinistryEfficiency {
  const holderId = state.centralOffices[id]?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  if (!holder) return { factor: VACANT_FACTOR, label: '废弛', vacant: true };
  // 派系定基调，对口能力与操守作 ±10% 二次修正；总系数夹在 [0.60, 1.30]
  const ability = clamp(MINISTRY_ABILITY[id](effectiveStats(holder)), 0.9, 1.1);
  const faction = FACTION_FACTORS[id][holder.faction] ?? 0.95;
  const factor = clamp(faction * ability, 0.6, 1.3);
  const label: MinistryEfficiency['label'] = factor >= 1.08 ? '得力' : factor >= 0.94 ? '称职' : factor >= 0.8 ? '掣肘' : '废弛';
  return { factor, label, faction: holder.faction, holderName: holder.name, vacant: false };
}

/** 户部效率系数（替换 simulation 原硬编码，数值一致） */
export function hubuFactionFactor(state: GameState): number {
  return getMinistryEfficiency(state, 'hubu').factor;
}

/** 礼部 efficiency → 科场舞弊折损（0.3 ~ 0.9） */
export function examFraudFactor(state: GameState): number {
  const eff = getMinistryEfficiency(state, 'libu_rites');
  let m = eff.vacant ? 1.25 : clamp(2 - eff.factor, 0.85, 1.25);
  const affair = state.ministryAffairs?.libu_rites;
  if (affair?.order === 'exam_supervise' && affair.orderTurn !== undefined && state.turn - affair.orderTurn <= 1) {
    m *= clamp(1 - 0.45 * eff.factor, 0.4, 0.8);
  }
  return m;
}

/**
 * 中书令草诏质量：缺员 0.6；派系定基调，治才/操守作 ±12% 修正。
 * 上限夹到 1.0——「奉行如旨」已是不打折扣的顶点，能吏不应凭空抵消既有朝中观望。
 */
export function edictDraftQuality(state: GameState): { quality: number; note: string } {
  const hid = state.centralOffices.zhongshuling?.holderId;
  const off = hid ? state.officials[hid] : undefined;
  if (!off) {
    return { quality: 0.6, note: '中书省无人草诏，中旨辞意粗略，有司奉行多所观望' };
  }
  const stats = effectiveStats(off);
  const ability = clamp(1 + (stats.admin - 50) * 0.004 - Math.max(0, stats.corruption - 50) * 0.002, 0.88, 1.12);
  const loyal = off.faction === 'imperial' || off.faction === 'qingliu';
  const quality = clamp((loyal ? 1 : 0.78) * ability, 0.55, 1);
  const factionName = FACTION_META[off.faction].name;
  const note = quality >= 0.96
    ? `中书令${off.name}草诏稳妥，中旨在外奉行如旨`
    : quality >= 0.85
      ? `中书令${off.name}草诏尚属明白，中旨在外大体奉行`
      : quality >= 0.72
        ? `中书令${off.name}（${factionName}）含糊其辞，中旨在外奉行打了折扣`
        : `中书令${off.name}（${factionName}）辞意舛误，有司奉行多所观望`;
  return { quality, note };
}

/**
 * 发中旨时的额外违制代价：中书草诏越不得力，朝议反弹越大。
 * 门下审署常态化：叠加侍中门下认可度（menxiaEdictAcceptanceFactor）——
 * 侍中在任且声望/治才高，径发行政中旨的违制反弹更著；缺员或认可度低则阻力小。
 * 纯函数。
 */
export function edictBypassPenaltyFactor(state: GameState): { factor: number; note: string } {
  const { quality, note } = edictDraftQuality(state);
  const menxia = menxiaEdictAcceptanceFactor(state);
  const factor = clamp(1 / quality + menxia.relief * 1.2, 1, 1.8);
  const menxiaNote = menxia.relief > 0.015
    ? '门下侍中主议，径发中旨朝议非议更甚'
    : menxia.relief < -0.012
      ? '门下声望未孚，径发中旨阻力稍减'
      : '';
  return { factor, note: menxiaNote ? `${note}；${menxiaNote}` : note };
}

/** 中书草诏不力 → 朝中观望累积，叠加门下认可度 */
export function accumulateCourtEdictCaution(state: GameState): void {
  const { quality } = edictDraftQuality(state);
  const menxia = menxiaEdictAcceptanceFactor(state);
  state.courtEdictCaution = clamp(
    (state.courtEdictCaution ?? 0) + (1 - quality) * 26 + menxia.relief * 160,
    0,
    100
  );
}

/** 诏令观望对执行/抗旨的加成（0 ~ 0.1 概率 / 系数） */
export function courtEdictCautionBonus(state: GameState): number {
  return clamp((state.courtEdictCaution ?? 0) / 1000, 0, 0.1);
}

function pushChronicle(state: GameState, category: '政事' | '人事' | '军务', summary: string): void {
  state.chronicle.unshift({
    turn: state.turn, year: state.year, season: state.season, category, summary, notable: false,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/** 六部缺员惩罚（换季时调用，vacantSeasons≥2 才逐年加重，避免开局即罚） */
export function applyMinistryVacancyPenalties(state: GameState): void {
  const vacants = SIX_MINISTRIES.filter((id) => {
    const slot = state.centralOffices[id];
    return !slot?.holderId && (slot?.vacantSeasons ?? 0) >= 2;
  });
  if (vacants.length === 0) return;
  const hit = (fid: FactionId, n: number) => {
    state.factions[fid].favor = clamp(state.factions[fid].favor - n, 0, 100);
  };
  const parts: string[] = [];
  if (vacants.includes('libu_personnel')) {
    hit('qingliu', 1);
    parts.push('吏部缺员，铨补稽迟');
  }
  if (vacants.includes('bingbu')) {
    Object.values(state.daos).forEach((d) => {
      if (d.isFrontier) d.armyMorale = clamp(d.armyMorale - 2, 5, 100);
    });
    parts.push('兵部缺员，兵籍失核');
  }
  if (vacants.includes('xingbu')) {
    state.nationalMorale = clamp(state.nationalMorale - 1, 0, 100);
    parts.push('刑部缺员，刑狱积压');
  }
  if (vacants.includes('gongbu')) {
    Object.values(state.daos).forEach((d) => {
      d.fortification = clamp(d.fortification - 1, 15, 100);
    });
    parts.push('工部缺员，城防失修');
  }
  if (vacants.includes('libu_rites')) {
    // 舞弊系数在 examFraudFactor 里按缺员加 25%
    parts.push('礼部缺员，科场失监');
  }
  if (parts.length) {
    pushChronicle(state, '政事', `六部缺政：${parts.join('；')}。`);
  }
}

/**
 * 兵部尚书能力档位对边军士气的年度修正
 * 缺员惩罚已在 applyMinistryVacancyPenalties 每季扣减，此处不重复罚
 * 有官时按 得力 +2 / 称职 0 / 掣肘 -2 / 废弛 -4 每年春季调一次，避免逐季滚雪球。
 */
export function applyBingbuMoraleTier(state: GameState): void {
  const eff = getMinistryEfficiency(state, 'bingbu');
  if (eff.vacant) return;
  const delta = eff.label === '得力' ? 2 : eff.label === '掣肘' ? -2 : eff.label === '废弛' ? -4 : 0;
  if (delta === 0) return;
  Object.values(state.daos).forEach((d) => {
    if (d.isFrontier) d.armyMorale = clamp(d.armyMorale + delta, 5, 100);
  });
}
