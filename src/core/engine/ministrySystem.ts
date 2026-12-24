/**
 * 六部堂上（2026-11-25）
 * - 六部尚书派系决定本部办事效率（与现有户部系数同口径）
 * - 每部一条可下达的部务指令，挂接现有清丈/科举/兵籍/刑狱/城防数值
 * - 六部缺员各有对应代价，不止"空闻一句"
 * - 中书草诏 → 门下封驳联动：中书令缺员或异派时，中旨执行打折扣
 */
import {
  FactionId,
  GameState,
  MinistryAffair,
  MinistryId,
  MinistryOrderId,
} from '../types/game';
import { FACTION_META } from '../data/staticData';
import { ECONOMY_SCALE } from './economyScale';
import { effectiveStats, EffectiveStats } from './officialCapacity';
import { chancelleryCoordinationFactor, menxiaEdictAcceptanceFactor } from './officeDutySystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const SIX_MINISTRIES: MinistryId[] = [
  'libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu',
];

export const MINISTRY_NAMES: Record<MinistryId, string> = {
  libu_personnel: '吏部', hubu: '户部', libu_rites: '礼部',
  bingbu: '兵部', xingbu: '刑部', gongbu: '工部',
  dali_qing: '大理寺',
};

export interface MinistryOrderDef {
  id: MinistryOrderId;
  name: string;
  summary: string;
  cooldown: number;
}

/** 每部一条部务指令。名字与效果以现有系统落点为准，不另造大机制。 */
export const MINISTRY_ORDERS: Record<MinistryId, MinistryOrderDef> = {
  libu_personnel: {
    id: 'rectify_staff', name: '整饬铨政',
    summary: '寒门录用与考课从严，清流称善、世家怨望', cooldown: 3,
  },
  hubu: {
    id: 'audit_ledgers', name: '复核账册',
    summary: '清丈各县隐田，查出率提高，豪强受阻', cooldown: 3,
  },
  libu_rites: {
    id: 'exam_supervise', name: '贡院监临',
    summary: '本季科场舞弊之风大减，寒门士子得尽其才', cooldown: 4,
  },
  bingbu: {
    id: 'check_rolls', name: '核兵籍',
    summary: '虚兵冒籍渐清，边军士气与守备提升，勋贵不悦', cooldown: 3,
  },
  xingbu: {
    id: 'review_cases', name: '大案会审',
    summary: '刑狱积压得疏，冤狱少而民心安', cooldown: 3,
  },
  gongbu: {
    id: 'build_works', name: '河工城防营造',
    summary: '各道城防增修，国库支银，民力稍劳', cooldown: 3,
  },
  // v2.6：大理寺卿专属部务——录囚清狱，与刑部"大案会审"分司（刑部主审、大理覆核平反）
  dali_qing: {
    id: 'record_prisoners', name: '录囚清狱',
    summary: '覆核在案、平反冤滞，冤狱渐消、民心稍安，清流称善', cooldown: 3,
  },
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
 * 中书令草诏质量（2026-12-10）：缺员 0.6；派系定基调，吏治/操守作 ±12% 修正。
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
 * v0.33 门下审署常态化：叠加侍中门下认可度（menxiaEdictAcceptanceFactor）——
 * 侍中在任且声望/吏治高，径发行政中旨的违制反弹更著；缺员或认可度低则阻力小。
 * 纯函数、零 RNG、旧档无感（缺员 relief=0 时与旧口径完全一致）。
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

/** 中书草诏不力 → 朝中观望累积（与 frontierEdictCaution 同类）；v0.33 叠加门下认可度，纯函数零 RNG */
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

/** 下达部务指令（每部每冷却期一次，缺员不可下） */
export function issueMinistryOrderAction(prevState: GameState, id: MinistryId): GameState {
  const state: GameState = structuredClone(prevState);
  const eff = getMinistryEfficiency(state, id);
  const def = MINISTRY_ORDERS[id];
  if (eff.vacant) {
    state.toastMessage = `${MINISTRY_NAMES[id]}缺员，部务未可遽下，宜先简补。`;
    return state;
  }
  state.ministryAffairs = state.ministryAffairs ?? {};
  const affair: MinistryAffair = state.ministryAffairs[id] ?? { lastOrderTurn: -99 };
  if ((affair.cooldownUntil ?? -1) > state.turn) {
    state.toastMessage = `${def.name}方行，未可再下，须待数季。`;
    return state;
  }

  const f = eff.factor;
  const favor = (fid: FactionId, delta: number) => {
    state.factions[fid].favor = clamp(state.factions[fid].favor + Math.round(delta), 0, 100);
  };
  let note = '';

  switch (id) {
    case 'libu_personnel':
      favor('qingliu', 3 * f);
      favor('shijia', -3 * f);
      // 铨政整饬：候选池中考课成绩略升（寒门得进）
      Object.values(state.talentPool ?? {}).forEach((c: any) => {
        if (c.faction === 'qingliu' && typeof c.admin === 'number') c.admin = clamp(c.admin + Math.round(2 * f), 0, 100);
      });
      note = '铨政整饬，寒门候补得进，世家怨望。';
      pushChronicle(state, '人事', `敕吏部整饬铨政，${eff.holderName}主之，清流称善、世家常以为不便。`);
      break;
    case 'hubu': {
      const counties = Object.values(state.counties)
        .filter((c: any) => !c.isFrontierFort && (c.hiddenLandRate ?? 0) > 0.06)
        .sort((a: any, b: any) => (b.hiddenLandRate ?? 0) - (a.hiddenLandRate ?? 0))
        .slice(0, Math.max(2, Math.round(4 * f))) as any[];
      counties.forEach((c) => {
        c.hiddenLandRate = clamp(c.hiddenLandRate - 0.02 * f, 0.02, 0.55);
        c.commerce = clamp((c.commerce ?? 30) + 1, 0, 100);
      });
      favor('haoqiang', -2 * f);
      favor('shijia', -1 * f);
      note = `复核${counties.length}县账册，隐田稍敛。`;
      pushChronicle(state, '政事', `敕户部复核州县账册，${eff.holderName}遣吏勾稽，查出隐田若干入册。`);
      break;
    }
    case 'libu_rites':
      // 效果在科举舞弊掷定处读取本季 order（见 examFraudFactor）
      favor('qingliu', 2 * f);
      note = '贡院监临已定，科场舞弊之风可望稍息。';
      pushChronicle(state, '政事', `敕礼部贡院监临，${eff.holderName}主考棚之政，士林称公。`);
      break;
    case 'bingbu':
      Object.values(state.daos).forEach((d) => {
        if (!d.isFrontier) return;
        d.armyMorale = clamp(d.armyMorale + Math.round(4 * f), 5, 100);
        d.fortification = clamp(d.fortification + Math.round(2 * f), 15, 100);
      });
      favor('xungui', -2 * f);
      note = '兵籍既核，虚冒渐清，边军士气与守备提升。';
      pushChronicle(state, '军务', `敕兵部核兵籍，${eff.holderName}钩考军伍，虚兵冒籍稍清，边将怨其苛。`);
      break;
    case 'xingbu':
      state.nationalMorale = clamp(state.nationalMorale + Math.round(2 * f), 0, 100);
      state.legacy.impeachmentsHandled = (state.legacy.impeachmentsHandled ?? 0) + 1;
      favor('qingliu', 2 * f);
      favor('haoqiang', -1 * f);
      note = '大案会审，刑狱积压得疏，民心稍安。';
      pushChronicle(state, '政事', `敕刑部会审大案，${eff.holderName}平反冤滞，民情稍安。`);
      break;
    case 'gongbu': {
      const cost = Math.round(1500 * ECONOMY_SCALE);
      if (state.treasury < cost) {
        state.toastMessage = '国库不足，河工城防之役暂罢。';
        return state;
      }
      state.treasury -= cost;
      state.lastSeasonExpense = (state.lastSeasonExpense ?? 0) + cost;
      Object.values(state.daos).forEach((d) => {
        d.fortification = clamp(d.fortification + Math.round(3 * f), 15, 100);
      });
      state.nationalMorale = clamp(state.nationalMorale + 1, 0, 100);
      note = `各道城防增修，支银${cost.toLocaleString()}两。`;
      pushChronicle(state, '政事', `敕工部缮治河工城防，${eff.holderName}董其役，支银${cost.toLocaleString()}两。`);
      break;
    }
    case 'dali_qing': {
      // v2.6 录囚清狱：覆核在案、平反冤滞，消化既有冤狱计数（下限 0），安民心、清流称善。
      const before = state.emperor.unjustExecutions ?? 0;
      const cleared = Math.min(before, 0.5 * f);
      state.emperor.unjustExecutions = Math.max(0, before - cleared);
      state.nationalMorale = clamp(state.nationalMorale + Math.round(3 * f), 0, 100);
      favor('qingliu', 3 * f);
      favor('haoqiang', -1 * f);
      note = cleared > 0
        ? `录囚${Math.round(cleared * 10) / 10}案、平反冤滞，民心稍安。`
        : '录囚覆核，狱案持平，民心稍安。';
      pushChronicle(state, '政事', `敕大理寺录囚清狱，${eff.holderName}覆核案牍、平反冤滞，民情称允。`);
      break;
    }
  }

  // v2.2 尚书令中枢统筹：只缩短/延长部务指令冷却（章奏流转快慢），
  // 不改上面各部尚书自带的效率 f——尚书懒政仍拖本部，中枢强只减少跨部阻滞与堆压。
  const coord = chancelleryCoordinationFactor(state);
  const finalCooldown = Math.max(1, def.cooldown - coord.cooldownCut);
  state.ministryAffairs[id] = {
    order: def.id,
    orderTurn: state.turn,
    lastOrderTurn: state.turn,
    effectNote: note,
    cooldownUntil: state.turn + finalCooldown,
  };
  state.toastMessage = `敕${MINISTRY_NAMES[id]}：${def.name}。${note}${coord.note ? `（${coord.note}）` : ''}`;
  return state;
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
 * 兵部尚书能力档位对边军士气的年度修正（2026-12-10）
 * 缺员惩罚已在 applyMinistryVacancyPenalties 每季扣减，此处不重复罚；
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
