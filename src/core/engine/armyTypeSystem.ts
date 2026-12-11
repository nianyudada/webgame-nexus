import { ActiveCampaign, FrontierFactionId } from '../types/game';

/** 三军兵种：边军善野战、镇军善屯守、禁军器械精而远征耗大 */
export type ArmyKind = '边军' | '镇军' | '禁军';

export interface ArmyTrait {
  kind: ArmyKind;
  label: string;
  feature: string;
  /** 强攻每季兵力留存比例（越高伤亡越轻） */
  casualtyRate: number;
  /** 每季补给线衰减修正（正数更耗、负数省） */
  supplyDrain: number;
  /** 士气崩坏时战力下限修正（禁军更稳） */
  lowMoraleBonus: number;
  /** 战败时军心折损修正 */
  moraleLossRate: number;
}

const TRAITS: Record<ArmyKind, ArmyTrait> = {
  边军: {
    kind: '边军',
    label: '边军 · 善野战',
    feature: '久历锋镝，草原野战占优，伤亡较轻；补给倚沿途州县转输。',
    casualtyRate: 0.955,
    supplyDrain: 0,
    lowMoraleBonus: 0,
    moraleLossRate: 0.9,
  },
  镇军: {
    kind: '镇军',
    label: '镇军 · 善屯守',
    feature: '屯田自给、城寨坚利，攻坚守城有加成；野战偏弱，遇挫易溃。',
    casualtyRate: 0.925,
    supplyDrain: -4,
    lowMoraleBonus: -0.05,
    moraleLossRate: 1.2,
  },
  禁军: {
    kind: '禁军',
    label: '禁军 · 器械精',
    feature: '京营器械精良、军心易整；然远征补给消耗尤巨，久战乏力。',
    casualtyRate: 0.945,
    supplyDrain: 6,
    lowMoraleBonus: 0.08,
    moraleLossRate: 0.8,
  },
};

/** 取战役实际兵种：殿前司独立禁军按禁军计 */
export function getArmyTrait(cmp: ActiveCampaign): ArmyTrait {
  const kind: ArmyKind = cmp.armySource === 'guard' ? '禁军' : (cmp.armyType ?? '边军');
  return TRAITS[kind];
}

/** 兵种×地形适配：返回乘算系数（1 为基准） */
export function armyTerrainFactor(
  cmp: ActiveCampaign,
  zone: { seasonalType?: string; nature?: string } | undefined,
  factionId: FrontierFactionId
): { factor: number; note: string } {
  const kind = getArmyTrait(cmp).kind;
  const openField = factionId === 'beidi' || zone?.seasonalType === 'summer_camp';
  const fort = !!zone?.nature?.includes('城');
  if (kind === '边军') {
    if (openField) return { factor: 1.12, note: '边军草原野战之利' };
    if (fort) return { factor: 0.94, note: '边军不擅攻坚' };
    return { factor: 1.02, note: '边军野战熟手' };
  }
  if (kind === '镇军') {
    if (fort) return { factor: 1.14, note: '镇军城寨攻坚之长' };
    if (openField) return { factor: 0.9, note: '镇军不擅草原野战' };
    return { factor: 1.0, note: '镇军步伍稳重' };
  }
  if (zone?.seasonalType || factionId === 'xirong') return { factor: 0.97, note: '禁军远地水土未习' };
  return { factor: 1.05, note: '禁军器械精良' };
}

/** 兵种特性标签，供枢密院出征规划与阶段战报展示 */
export function armyTraitLine(cmp: ActiveCampaign): string {
  const t = getArmyTrait(cmp);
  return `${t.label}：${t.feature}`;
}
