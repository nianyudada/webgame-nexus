/**
 * 主帅战死判定（2026-12-07 改造）
 *
 * 旧规则：每季每场战役固定 2%（难地 6%）掷骰，与胜负档位、武略、战法、补给全无关，
 * 大胜当季照样可能战死，6 季高难战役累积约 30%，玩家常见"莫名其妙就战死了"。
 *
 * 新规则：以本季战况档位为基调，低胜高败；强攻、补给崩溃、监军掣肘显著加风险，
 * 长围、主帅武略高、补给充足显著降风险。大胜且诸事顺遂时概率趋近于 0，
 * 大败+强攻+补给崩溃时才逼近旧高难上限，但绝不归零（战场仍有流矢之险）。
 *
 * 本模块只做纯计算与理由文案，不修改 state、不掷骰，便于专项诊断直接验证。
 */
import type { ActiveCampaign, GameState, Official } from '../types/game';
import type { BattleTier } from './warfare';

export interface CommanderDeathRisk {
  chance: number;
  /** 供军报/编年定性说明，不暴露具体概率（后台数值不向玩家显示） */
  reasons: string[];
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** 战况基调：大胜几乎不阵亡，大败显著危险 */
const TIER_BASE: Record<BattleTier, number> = {
  大胜: 0.002,
  小胜: 0.006,
  僵持: 0.014,
  小败: 0.035,
  大败: 0.070,
};

/**
 * 本季主帅战死概率与定性理由。
 * @param tier 本季野战结算档位（resolveSeasonBattle 的结果）
 */
export function commanderDeathRisk(
  state: GameState,
  cmd: Official,
  cmp: ActiveCampaign,
  tier: BattleTier
): CommanderDeathRisk {
  const reasons: string[] = [`本季${tier}`];
  let chance = TIER_BASE[tier];

  // 攻城战法：强攻冒矢石、长围以逸待劳
  if (cmp.siegeStrategy === '强攻') {
    chance *= 1.6;
    reasons.push('强攻冒矢石');
  } else if (cmp.siegeStrategy === '长围') {
    chance *= 0.7;
    reasons.push('长围少接战');
  }

  // 补给：断粮之师军心先溃，主帅亲赴险地督战
  if (cmp.supplyHealth <= 12) {
    chance *= 2;
    reasons.push('补给断绝');
  } else if (cmp.supplyHealth <= 35) {
    chance *= 1.5;
    reasons.push('粮道吃紧');
  } else if (cmp.supplyHealth >= 80) {
    chance *= 0.8;
    reasons.push('补给充足');
  }

  // 主帅兵略：善兵者知进退，庸将轻身
  if (cmd.military >= 75) {
    chance *= 0.6;
    reasons.push('主帅善兵');
  } else if (cmd.military < 40) {
    chance *= 1.5;
    reasons.push('主帅兵略浅');
  }

  // 监军掣肘：号令不一、临阵误机
  if (cmp.eunuchInterfered) {
    chance *= 1.35;
    reasons.push('监军掣肘');
  }

  // 敌地险要保留一档小幅加 risks，但不再是唯一依据
  const zone = state.frontierZones[cmp.zoneId];
  if (zone && zone.difficulty >= 8) {
    chance *= 1.15;
    reasons.push('敌地险要');
  }

  // 2026-12-10：禁军为天子亲军、殿前司都指挥使统精锐出征。
  // 即便战况不利，也须把阵亡概率压得很低；不归零，保留流矢之险。
  const guardCommanderId = state.centralOffices.dianqiansi?.holderId;
  if (cmp.armySource === 'guard' && cmd.id === guardCommanderId) {
    chance *= 0.25;
    chance = Math.min(chance, 0.012);
    reasons.push('禁军精锐护帅');
  }

  return { chance: clamp(chance, 0.001, 0.12), reasons };
}

/** 军报/编年用的定性死因：不写概率数字 */
export function deathCauseNote(risk: CommanderDeathRisk): string {
  return risk.reasons.join('、');
}
