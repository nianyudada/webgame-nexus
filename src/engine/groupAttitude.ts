/**
 * 朝臣 / 群体态度事件结算（2026-11-23，用户确认规则）
 *
 * 派系好感只在明确归属五派系的事件里结算。言官、转运司、禁军、边军、世家、
 * 寒门、宦官、军户等角色若作为事件主体，一律归为【朝臣 / 群体态度事件】：
 * - 只改变七项核心评价指标（民生、财用、吏治、朝局、宗室、军政、灾异）；
 * - 谏言台词体现该群体好恶，增强代入感；
 * - 不产生任何派系好感增减，不触发派系报复 / 支持结算。
 *
 * 群体态度只是叙事包装，不会形成独立派系；连锁事件也默认沿用本规则，
 * 只有文案点明五派之一时才会单独走派系结算。
 */
import { GameState, GroupMetricKey } from '../types/game';
import { SeededRng } from './rng';

export interface GroupMetricEffect {
  /** 七维指标修正；小幅=±1，微幅=±0.5，终局折算时再取整 */
  metrics?: Partial<Record<GroupMetricKey, number>>;
  /** 即时国库银两变动（正为入库，负为支出） */
  treasury?: number;
  /** 即时仓粮变动（正为入仓，负为支出） */
  grain?: number;
  /** 全国州县民心即时变动（正为安抚，负为怨望） */
  morale?: number;
  /** 短期朝局承压季数，每季再扣 0.5 朝局分 */
  courtPressureTurns?: number;
  /** 埋下的隐患 / 后续连锁标记 */
  flags?: {
    saltContracted?: boolean;
    lecturePermitted?: boolean;
    luxuryRisk?: boolean;
  };
  /** 延迟连锁：按概率在若干季后生成专项奏折 */
  chain?: {
    templateId: string;
    chance: number;
    delayMin: number;
    delayMax: number;
    note?: string;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function ensureMetrics(state: GameState): Partial<Record<GroupMetricKey, number>> {
  if (!state.legacy.groupMetrics) state.legacy.groupMetrics = {};
  return state.legacy.groupMetrics;
}

/** 施加一次群体态度事件效果，返回给结算文案用的简短注记 */
export function applyGroupEffect(
  state: GameState,
  effect: GroupMetricEffect,
  rng: SeededRng
): string[] {
  const notes: string[] = [];
  const metrics = ensureMetrics(state);

  Object.entries(effect.metrics ?? {}).forEach(([key, delta]) => {
    if (!delta) return;
    const k = key as GroupMetricKey;
    metrics[k] = clamp((metrics[k] ?? 0) + delta, -4, 4);
  });

  if (effect.treasury) {
    state.treasury += effect.treasury;
    notes.push(effect.treasury > 0 ? `国库进银 ${effect.treasury.toLocaleString()} 两` : `国库耗银 ${Math.abs(effect.treasury).toLocaleString()} 两`);
  }
  if (effect.grain) {
    state.grain = Math.max(0, state.grain + effect.grain);
    notes.push(effect.grain > 0 ? `仓廪入粮 ${effect.grain.toLocaleString()} 石` : `仓廪拨粮 ${Math.abs(effect.grain).toLocaleString()} 石`);
  }
  if (effect.morale) {
    Object.values(state.counties).forEach((c) => {
      c.morale = clamp(c.morale + effect.morale!, 5, 100);
    });
    notes.push(effect.morale > 0 ? '各地民心稍安' : '各地民心稍怨');
  }
  if (effect.courtPressureTurns) {
    const p = (state.groupPressures ??= {});
    p.courtTurns = Math.max(p.courtTurns ?? 0, effect.courtPressureTurns);
    notes.push('朝局短期承压');
  }
  if (effect.flags) {
    const flags = (state.legacy.groupFlags ??= {});
    Object.assign(flags, effect.flags);
  }
  if (effect.chain && rng.chance(effect.chain.chance)) {
    const delay = rng.int(effect.chain.delayMin, effect.chain.delayMax);
    (state.pendingGroupChains ??= []).push({
      templateId: effect.chain.templateId,
      dueTurn: state.turn + delay,
      note: effect.chain.note,
    });
  }
  return notes;
}

/** 换季时结算短期朝局压力；每组压力每季只扣一次 0.5 分 */
export function applySeasonalGroupPressure(state: GameState): void {
  const p = state.groupPressures;
  if (!p || !p.courtTurns || p.courtTurns <= 0) return;
  const metrics = ensureMetrics(state);
  metrics.court = clamp((metrics.court ?? 0) - 0.5, -4, 4);
  p.courtTurns -= 1;
  if (p.courtTurns <= 0) delete state.groupPressures;
}
