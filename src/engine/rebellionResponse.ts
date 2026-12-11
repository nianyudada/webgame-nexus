/**
 * 2026-12-05 民变镇压/预警轻量版（用户拍板 A 方案）。
 *
 * 边界：
 * - 不升 schemaVersion；新增字段均为 optional，旧档按当前压力现算；
 * - 不改 rebellionDoom 阈值，只做「可见预警 + 常设戡抚急折 + 禁军代价」；
 * - 确定性生成（不掷新 rng），保持固定种子 AB 零漂移；
 * - 恶性结果只打 eventTag: 'indiscretion'，不重复计七维分。
 */
import type {
  DaoId,
  GameState,
  Memorial,
  MemorialChoice,
  Official,
  RebellionTier,
} from '../types/game';
import { SeededRng } from './rng';
import { getDifficultyConfig } from './difficulty';
import { addTaggedChronicle } from './eventTag';

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

export const REBELLION_CRISIS_ID = 'rebellion_crisis';
export const REBELLION_CRISIS_COOLDOWN = 3;

export const REBELLION_TIER_LABEL: Record<RebellionTier, string> = {
  calm: '平静',
  unrest: '骚动',
  boiling: '沸腾',
  critical: '将变',
};

export interface RebellionOutcomeResult {
  tier: 'great' | 'mixed' | 'bad';
  note: string;
  chronicle?: string;
  notable?: boolean;
}

export interface RebellionHotspot {
  daoId: DaoId;
  daoName: string;
  countyId?: string;
  countyName?: string;
  score: number;
}

/** 压力分档：50 骚动 / 70 沸腾 / 亡国线前 8 点将变 */
export function getRebellionPressureTier(pressure: number, doom = 98): RebellionTier {
  if (pressure >= Math.max(70, doom - 8)) return 'critical';
  if (pressure >= 70) return 'boiling';
  if (pressure >= 50) return 'unrest';
  return 'calm';
}

export function getRebellionTier(state: GameState): RebellionTier {
  return getRebellionPressureTier(
    state.rebellionPressure,
    getDifficultyConfig(state).rebellionDoom,
  );
}

/** 用现有县域数据派生最可能因民变出事的地方；不暴露精确概率 */
export function getRebellionHotspot(state: GameState): RebellionHotspot {
  const fallbackDao = state.daos.jingji;
  let best: RebellionHotspot = {
    daoId: 'jingji',
    daoName: fallbackDao?.name ?? '京兆',
    score: 0,
  };

  for (const county of Object.values(state.counties)) {
    const dao = state.daos[county.daoId as DaoId];
    if (!dao) continue;
    const score =
      (100 - clamp(county.morale ?? 60, 0, 100)) * 0.35 +
      (100 - clamp(county.security ?? 60, 0, 100)) * 0.35 +
      Math.min(40, Math.max(0, county.refugees ?? 0) / 250) +
      Math.min(15, Math.max(0, county.taxArrears ?? 0) / 2000) +
      (dao.disaster ? 10 : 0) +
      (state.activeAdditionalTaxes?.length ? 6 : 0);
    if (score > best.score) {
      best = {
        daoId: dao.id,
        daoName: dao.name,
        countyId: county.id,
        countyName: county.name,
        score,
      };
    }
  }
  return best;
}

export function hasPendingRebellionCrisis(state: GameState): boolean {
  return state.memorials.some((m) => !m.resolved && m.eventTemplateId === REBELLION_CRISIS_ID);
}

function tierNotice(tier: RebellionTier, spot: RebellionHotspot): string {
  const where = spot.countyName ? `${spot.daoName}${spot.countyName}` : spot.daoName;
  if (tier === 'critical') return `急递：${where}民情将变，啸聚已成，再不处置恐成燎原。`;
  if (tier === 'boiling') return `急递：${where}民情沸腾，流民啸聚，宜早戡抚。`;
  if (tier === 'unrest') return `风闻：${where}民情骚动，抗租逃亡之事渐多。`;
  return `枢密院报：${where}民情尚安，暂备戡抚之策。`;
}

function syncAlertAfterResolution(state: GameState): void {
  const tier = getRebellionTier(state);
  if (tier === 'calm') {
    delete state.rebellionAlert;
    return;
  }
  const prev = state.rebellionAlert;
  const spot = getRebellionHotspot(state);
  state.rebellionAlert = {
    tier,
    turn: prev?.turn ?? state.turn,
    daoId: prev?.daoId ?? spot.daoId,
    countyId: prev?.countyId ?? spot.countyId,
  };
}

function badResult(
  state: GameState,
  note: string,
  chronicle: string,
  tier: RebellionOutcomeResult['tier'] = 'bad',
): RebellionOutcomeResult {
  addTaggedChronicle(state, '军务', chronicle, 'indiscretion');
  syncAlertAfterResolution(state);
  return { tier, note };
}

function guardCost(state: GameState, moraleLoss: number, securityLoss: number): void {
  if (state.imperialGuard) {
    state.imperialGuard.morale = clamp(state.imperialGuard.morale - moraleLoss, 0, 100);
  }
  state.palaceSecurity = clamp((state.palaceSecurity ?? 60) - securityLoss, 0, 100);
  state.seasonNotices = [
    ...(state.seasonNotices ?? []),
    `禁军奉旨出京戡乱，京畿守备暂虚，宫城安全稍损。`,
  ].slice(-8);
}

/** 急折裁决：赈抚 / 禁军 / 本道镇军 / 侦伺，四途各有代价与后遗症 */
export function resolveRebellionCrisis(
  state: GameState,
  rng: SeededRng,
  choiceId: string,
  daoId: DaoId,
  minister: Official | undefined,
): RebellionOutcomeResult {
  const dao = state.daos[daoId] ?? state.daos.jingji;
  const daoName = dao?.name ?? '本道';
  const tier = getRebellionTier(state);
  const severity = tier === 'critical' ? 0.12 : tier === 'boiling' ? 0.06 : 0;
  const admin = minister?.admin ?? 64;
  const military = minister?.military ?? 62;
  const corrupt = minister?.corruption ?? 35;
  const quell = () => {
    state.legacy.rebellionsQuelled += 1;
  };

  if (choiceId === 'relief') {
    const grainCost = 180000;
    if (state.grain < grainCost) {
      state.rebellionPressure = clamp(state.rebellionPressure + 9, 0, 100);
      return badResult(state, `【受挫】仓粮不足 ${grainCost.toLocaleString()} 石，粥厂未开而饥民已散，民变压力反增。`, `议赈${daoName}无粮而止，饥民啸聚。`);
    }
    state.grain -= grainCost;
    const chance = clamp(0.6 + (admin - 70) * 0.002 - (corrupt - 35) * 0.001 - severity, 0.35, 0.85);
    if (rng.chance(chance)) {
      state.rebellionPressure = Math.max(0, state.rebellionPressure - 14);
      quell();
      for (const c of Object.values(state.counties)) {
        if (c.daoId !== daoId) continue;
        c.morale = clamp(c.morale + 6, 5, 100);
        c.security = clamp(c.security + 4, 10, 100);
        c.refugees = Math.max(0, Math.round(c.refugees * 0.65));
      }
      syncAlertAfterResolution(state);
      return {
        tier: 'great',
        note: `【上佳】${daoName}开仓设粥，胁从归农，民变压力骤减。`,
        chronicle: `开仓赈抚${daoName}，流民散归田里，地方稍安。`,
        notable: true,
      };
    }
    state.rebellionPressure = clamp(state.rebellionPressure + 5, 0, 100);
    return badResult(state, `【受挫】赈粮经手克扣，${daoName}饥民未沾实惠，怨气稍长。`, `赈${daoName}粮米克扣，民怨复起。`);
  }

  if (choiceId === 'military_guard') {
    const chance = clamp(0.74 + (military - 70) * 0.002 - (corrupt - 35) * 0.001 - severity, 0.45, 0.9);
    if (rng.chance(chance)) {
      state.rebellionPressure = Math.max(0, state.rebellionPressure - 16);
      quell();
      guardCost(state, 3, 3);
      for (const c of Object.values(state.counties)) {
        if (c.daoId !== daoId) continue;
        c.security = clamp(c.security + 8, 10, 100);
        c.morale = clamp(c.morale - 3, 5, 100);
      }
      syncAlertAfterResolution(state);
      return {
        tier: 'great',
        note: `【上佳】禁军一战而定${daoName}，渠魁就擒，京畿虽虚而地方震慑。`,
        chronicle: `遣殿前司禁军戡平${daoName}民变，不数旬而捷。`,
        notable: true,
      };
    }
    state.rebellionPressure = clamp(state.rebellionPressure + 12, 0, 100);
    for (const c of Object.values(state.counties)) {
      if (c.daoId !== daoId) continue;
      c.morale = clamp(c.morale - 8, 5, 100);
      c.refugees += 45;
    }
    guardCost(state, 6, 3);
    return badResult(state, `【受挫】禁军搜捕过激，滥及良善，${daoName}数县骚动，民变压力暴涨。`, `禁军戡${daoName}滥杀乡民，激成数县骚动。`);
  }

  if (choiceId === 'military_local') {
    const chance = clamp(0.58 + (military - 70) * 0.002 - (corrupt - 35) * 0.001 - severity, 0.35, 0.82);
    if (rng.chance(chance)) {
      state.rebellionPressure = Math.max(0, state.rebellionPressure - 10);
      quell();
      dao.armyMorale = clamp(dao.armyMorale - 4, 0, 100);
      for (const c of Object.values(state.counties)) {
        if (c.daoId === daoId) c.security = clamp(c.security + 5, 10, 100);
      }
      syncAlertAfterResolution(state);
      return {
        tier: 'mixed',
        note: `【平妥】本道镇军击散${daoName}啸聚之众，地方稍安，军士亦疲。`,
        chronicle: `调${daoName}镇军戡乱，击散流民啸聚。`,
      };
    }
    state.rebellionPressure = clamp(state.rebellionPressure + 9, 0, 100);
    dao.armyMorale = clamp(dao.armyMorale - 7, 0, 100);
    for (const c of Object.values(state.counties)) {
      if (c.daoId === daoId) c.morale = clamp(c.morale - 5, 5, 100);
    }
    return badResult(state, `【受挫】${daoName}镇军战不力，啸聚不散，民心愈离。`, `${daoName}镇军戡乱失利，民势愈张。`);
  }

  // watch：按甲不动，密探侦伺
  const chance = clamp(0.46 + (admin - 70) * 0.002 - severity, 0.3, 0.7);
  if (rng.chance(chance)) {
    state.rebellionPressure = Math.max(0, state.rebellionPressure - 4);
    for (const c of Object.values(state.counties)) {
      if (c.daoId === daoId) c.security = clamp(c.security + 2, 10, 100);
    }
    syncAlertAfterResolution(state);
    return {
      tier: 'mixed',
      note: `【平妥】密探探得首谋数人，${daoName}啸聚暂散，然根株未绝。`,
      chronicle: `密侦${daoName}会党，暂得首领名籍。`,
    };
  }
  state.rebellionPressure = clamp(state.rebellionPressure + 7, 0, 100);
  return badResult(state, `【受挫】按甲不动坐失先机，${daoName}会党裹胁日众。`, `按甲侦伺${daoName}，会党坐大。`);
}

/** 供 courtEvents.allEventTemplates 收录，保证 resolveCourtEventMemorial 能找到 */
export const REBELLION_CRISIS_TEMPLATE = {
  id: REBELLION_CRISIS_ID,
  category: '军务' as const,
  officeId: 'shumishi' as const,
  fallbackSender: '枢密院都承旨',
  fallbackOffice: '枢密院',
  defaultFaction: 'xungui' as const,
  periodicOnly: true,
  build: (
    state: GameState,
    _rng: SeededRng,
    _sender: Official | undefined,
    daoId: DaoId,
  ): { title: string; body: string; choices: MemorialChoice[] } => {
    const tier = getRebellionTier(state);
    const spot = getRebellionHotspot(state);
    const targetDao = state.daos[daoId] ?? state.daos[spot.daoId];
    const daoName = targetDao?.name ?? spot.daoName;
    const where = spot.countyName ? `${daoName}（${spot.countyName}）` : daoName;
    return {
      title: `${daoName}民情戡抚急折`,
      body:
        `臣谨奏：${where}近来民心离散、流民啸聚，乡约保甲渐不能制。` +
        `若專事姑息，恐滋蔓难图；若遽发兵捕治，又恐株连激变。` +
        `今民情${REBELLION_TIER_LABEL[tier]}，伏请圣裁：开仓赈抚、调禁军戡乱、调本道镇军，或按甲侦伺。`,
      choices: [
        {
          id: 'relief',
          label: `开仓赈抚${daoName}（粮 18 万石）`,
          costEnergy: 1,
          costSilver: 36000,
          hint: '仁威并施，胁从可散；仓粮不足则反噬',
          style: 'primary',
        },
        {
          id: 'military_guard',
          label: '调殿前司禁军戡乱',
          costEnergy: 1,
          costSilver: 72000,
          hint: '胜算最高，但禁军离京、京畿守备暂虚',
          style: 'danger',
        },
        {
          id: 'military_local',
          label: `调${daoName}本道镇军戡乱`,
          costEnergy: 1,
          costSilver: 36000,
          hint: '不虚京畿，然胜算稍低且耗本道士气',
          style: 'secondary',
        },
        {
          id: 'watch',
          label: '按甲不动，令密探侦伺',
          costEnergy: 0,
          hint: '不耗钱粮，然有坐大失控之虞',
          style: 'secondary',
        },
      ],
    };
  },
  resolve: resolveRebellionCrisis,
};

/** 季末/枢密院共用：生成一封戡抚急折；不掷新 rng，固定种子可复现 */
export function maybeGenerateRebellionCrisis(
  state: GameState,
  force = false,
): { memorial: Memorial; notice: string } | null {
  const tier = getRebellionTier(state);
  if (tier === 'calm') return null;
  if (hasPendingRebellionCrisis(state)) return null;
  const lastTurn = state.rebellionCrisisLastTurn ?? -999;
  if (!force && state.turn - lastTurn < REBELLION_CRISIS_COOLDOWN) return null;

  const spot = getRebellionHotspot(state);
  state.rebellionAlert = {
    tier,
    turn: state.turn,
    daoId: spot.daoId,
    countyId: spot.countyId,
  };
  state.rebellionCrisisLastTurn = state.turn;

  const built = REBELLION_CRISIS_TEMPLATE.build(
    state,
    new SeededRng(state.rngSeed),
    undefined,
    spot.daoId,
  );
  const memorial: Memorial = {
    id: `mem_rebellion_${state.turn}_${spot.daoId}`,
    turn: state.turn,
    kind: 'court_event',
    title: built.title,
    senderName: REBELLION_CRISIS_TEMPLATE.fallbackSender,
    senderOffice: REBELLION_CRISIS_TEMPLATE.fallbackOffice,
    senderFaction: REBELLION_CRISIS_TEMPLATE.defaultFaction,
    body: built.body,
    resolved: false,
    urgent: tier === 'boiling' || tier === 'critical',
    countyId: spot.countyId,
    countyName: spot.countyName,
    daoId: spot.daoId,
    eventTemplateId: REBELLION_CRISIS_ID,
    choices: built.choices,
  };
  return { memorial, notice: tierNotice(tier, spot) };
}
