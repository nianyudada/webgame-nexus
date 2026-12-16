/**
 * 监军实效统一真相源（v2.3 · 2026-12-16）
 *
 * 背景：随军监军此前只有代价（将帅不和、固定 24% 掣肘、掣肘后主帅战死 ×1.35、争端折），
 * 无任何正向收益；中央职「监军督公」的实效既弱又看不见，staticData 里「干政致战事恶化」
 * 更是一句没有结算代码的空头承诺。本模块把两条线合到一个纯函数真相源：
 *  - 中央监军督公的素质决定：随军掣肘概率、反间计/核勋贵成色、边镇勋贵好感逐季下滑；
 *  - 随军监军的有无与督公成色决定：敌情探报（敌方扰动收窄）、军需稽核（补给损耗下降）、
 *    胜仗政治回报（皇权/宦官好感）、惩创削丁口加成（军功不虚报）。
 *
 * 设计约束：
 *  - 纯函数，不写 state、不掷骰；调用方原有 rng 消耗一律保持原位原次数（主 RNG 零漂移）。
 *  - 旧档兼容：无在任督公按「循职」中性兜底，掣肘概率仍为旧值 0.24、无正负加成。
 *  - 单一真相源：第 3、4、5 条共用 supervisorProfile；勿在 simulation / warfare / courtEvents
 *    等处另写掣肘概率或反间成色公式。
 */
import type { ActiveCampaign, GameState, Official } from '../types/game';
import { effectiveStats } from './officialCapacity';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export type SupervisorQuality = 'vacant' | 'clean' | 'normal' | 'corrupt';

export interface SupervisorProfile {
  quality: SupervisorQuality;
  present: boolean;
  name: string;
  /** 随军监军每季掣肘的基础概率（无督公按旧值 0.24 兜底） */
  frictionChance: number;
  /** 反间计/核勋贵送入 rollCourtOutcome 的额外能力修正 */
  counterIntelAdj: number;
  /** 贪鄙督公在任时每季令边镇勋贵（xungui）好感下滑点数 */
  nobleFavorDrain: number;
  /** 供 UI / 密折的定性说明，不暴露概率数值 */
  intelNote: string;
}

/** 在任且未停职的监军督公；缺员一律按无督公兜底。 */
function seatedDugong(state: GameState): Official | undefined {
  const id = state.centralOffices?.jianjun_dugong?.holderId;
  const off = id ? state.officials[id] : undefined;
  return off && off.status === 'active' ? off : undefined;
}

/**
 * 监军督公素质档与配套系数——第 3、4、5 条共用的唯一真相源。
 * 贪鄙线（贪墨 ≥60）：掣肘升、反间/核勋贵降、勋贵好感逐季下滑；
 * 清正线（贪墨 ≤40 且忠诚 ≥55）：掣肘降、反间/核勋贵升；
 * 其余循职：全部回退旧值，零新增存档字段。
 */
export function supervisorProfile(state: GameState): SupervisorProfile {
  const off = seatedDugong(state);
  if (!off) {
    return {
      quality: 'vacant', present: false, name: '', frictionChance: 0.24,
      counterIntelAdj: 0, nobleFavorDrain: 0,
      intelNote: '监军督公缺员，随军中使循旧例行事。',
    };
  }
  const corrupt = effectiveStats(off).corruption;
  if (corrupt >= 60) {
    return {
      quality: 'corrupt', present: true, name: off.name, frictionChance: 0.34,
      counterIntelAdj: -0.05, nobleFavorDrain: 1,
      intelNote: `监军督公${off.name}贪鄙，随军中使掣肘频仍、边报多误，边镇勋贵怨望渐深。`,
    };
  }
  if (corrupt <= 40 && (off.loyalty ?? 50) >= 55) {
    return {
      quality: 'clean', present: true, name: off.name, frictionChance: 0.12,
      counterIntelAdj: 0.05, nobleFavorDrain: 0,
      intelNote: `监军督公${off.name}清正忠诚，随军中使肃然听命，边报得实、军功不虚。`,
    };
  }
  return {
    quality: 'normal', present: true, name: off.name, frictionChance: 0.24,
    counterIntelAdj: 0, nobleFavorDrain: 0,
    intelNote: `监军督公${off.name}循职，随军监军如常。`,
  };
}

export interface FieldSupervisorBenefits {
  /** 敌方战力随机扰动的半幅，旧值 0.16；有监军探报收窄 */
  enemyNoiseSpan: number;
  /** 每季补给衰减的减免点数（监督军需、堵住贪墨损耗） */
  supplyGraftRelief: number;
  /** 胜仗皇权增量 */
  victoryAuthority: number;
  /** 胜仗宦官好感增量 */
  victoryEunuchFavor: number;
  /** 惩创削丁口的额外比例（军功不虚报） */
  punitiveLossBonus: number;
  /** 供军报/日志的定性说明 */
  note: string;
}

/**
 * 随军监军的正向收益——第 1、2 条共用的唯一真相源。
 * 未遣监军一律返回旧值（扰动 0.16、其余 0），保证旧档与「不遣监军」选择零变化。
 * 贪鄙督公即便随军也不给收益，反而扰动略放大，兑现「贪鄙反致误报」。
 */
export function fieldSupervisorBenefits(state: GameState, cmp: ActiveCampaign): FieldSupervisorBenefits {
  if (!cmp.eunuchSupervisor) {
    return {
      enemyNoiseSpan: 0.16, supplyGraftRelief: 0, victoryAuthority: 0,
      victoryEunuchFavor: 0, punitiveLossBonus: 0, note: '',
    };
  }
  const p = supervisorProfile(state);
  if (p.quality === 'corrupt') {
    return {
      enemyNoiseSpan: 0.18, supplyGraftRelief: 0, victoryAuthority: 0,
      victoryEunuchFavor: 0, punitiveLossBonus: 0,
      note: '监军贪鄙，探报舛误、军需多耗，虽随军而无益。',
    };
  }
  const scale = p.quality === 'clean' ? 1 : 0.6;
  return {
    enemyNoiseSpan: Number((0.16 - 0.06 * scale).toFixed(3)),
    supplyGraftRelief: Math.round(2 * scale),
    victoryAuthority: Math.round(2 * scale),
    victoryEunuchFavor: Math.round(3 * scale),
    punitiveLossBonus: Number((0.01 * scale).toFixed(3)),
    note: p.quality === 'clean'
      ? '监军察敌得实、稽核军需，捷报不虚。'
      : '监军随军察敌、稽核军需，敌情稍明。',
  };
}

/**
 * 申斥/换人后本战役的补给损耗减免：中使收敛，军需稽核复常。
 * 旧档无 supervisorChastened 字段按 0 兜底。
 */
export function chastenedSupplyRelief(cmp: ActiveCampaign): number {
  return cmp.supervisorChastened ? 1 : 0;
}
