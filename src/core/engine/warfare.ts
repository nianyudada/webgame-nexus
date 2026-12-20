import { formatYear, formatEraYear } from '../utils/chrono';
// ===== 《御衡》V1.2 新增：战争、围城与野战结算细化 =====
// 第十三章：战力五项相乘、野战五档、围城两策、战后三选一、战败连锁、监军将帅不和、兵力恢复与残部复起
import { ActiveCampaign, GameState, FrontierFactionId, Official } from '../types/game';
import { SeededRng } from './rng';
import { getDifficultyConfig } from './difficulty';
import { ensureImperialGuard, GUARD_MAX_TROOPS, GUARD_MIN_TROOPS } from './imperialGuardSystem';
import { clampedBarrackCombat } from './barrackMood';
import { armyTerrainFactor, getArmyTrait } from './armyTypeSystem';
import { enemyBattleFactor, enemyTerrainFactor, enemyTroopFactor } from './frontierBattleSystem';
import { populationOf } from './frontierPopulationSystem';
import { ECONOMY_SCALE, isTreasuryDeficit, treasuryDeficitAmount } from './economyScale';
import { isNanmanPacified } from './nanmanResponse';
import { getMinistryEfficiency } from './ministrySystem';
import { qianshuArmoryAuditFactor, shumishiStrategyFactor } from './officeDutySystem';
import { xunguiArmoryFactor } from './factionEntrenchment';
import { fieldSupervisorBenefits } from './supervisorEffect';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * v2.6 战役胜利线：开局战局分 50、僵持每季 +2，旧线 52 使一季拉锯即胜。
 * 抬到 58 后纯僵持须至少四季；胜势档位（大胜 +22 / 小胜 +13）仍可一战而定。
 */
export const CAMPAIGN_VICTORY_SCORE = 58;

export type BattleTier = '大胜' | '小胜' | '僵持' | '小败' | '大败';

/** 战力五项相乘：兵力、主将兵略、军械、士气、地形天时；敌方另加部族特长 */
export interface CombatPower {
  troopFactor: number;
  commanderFactor: number;
  armoryFactor: number;
  moraleFactor: number;
  terrainFactor: number;
  total: number;
}

/**
 * 出征时扫描本道境内随军武职并锁定名单（纯派生、零 RNG）。
 * 条件同 campaignSubordinates：pf:*:mil、县尉（countyRole='marshal'）、寨堡（县 type 非'县'），
 * 排除主帅本人、只取在任实职。禁军出征不抽调道兵武官，返回空名单。
 */
export function collectCampaignSubordinateIds(
  state: GameState,
  daoId: string,
  commanderId: string,
  armySource?: 'dao' | 'guard',
): string[] {
  if (armySource === 'guard') return [];
  const ids: string[] = [];
  for (const off of Object.values(state.officials)) {
    if (off.id === commanderId || off.status !== 'active' || !off.officeId) continue;
    const pm = /^pf:([^:]+):mil$/.exec(off.officeId);
    if (pm) {
      if (state.prefectures[pm[1]]?.daoId === daoId) ids.push(off.id);
      continue;
    }
    const cm = /^county:([^:]+)/.exec(off.officeId);
    if (cm) {
      const county = state.counties[cm[1]];
      if (county?.daoId === daoId && (off.countyRole === 'marshal' || county.type !== '县')) ids.push(off.id);
    }
  }
  return ids;
}

/**
 * v2.7 第17批：随军武官（纯派生、零 RNG、零新增存档字段除参战名单本身）。
 * 从出征时锁定的 campaignOfficerIds 读取当前仍在任的武职；旧档无名单时返回空数组。
 */
export function campaignSubordinates(state: GameState, cmp: ActiveCampaign): Official[] {
  const ids = cmp.campaignOfficerIds ?? [];
  const out: Official[] = [];
  for (const id of ids) {
    if (id === cmp.commanderId) continue;
    const off = state.officials[id];
    if (!off || off.status !== 'active' || !off.officeId) continue;
    // 只认本道境内武职：府州军 mil / 县尉 / 寨堡
    let isMartial = false;
    const pm = /^pf:([^:]+):mil$/.exec(off.officeId);
    if (pm) isMartial = state.prefectures[pm[1]]?.daoId === cmp.daoId;
    const cm = /^county:([^:]+)/.exec(off.officeId);
    if (cm) {
      const county = state.counties[cm[1]];
      if (county?.daoId === cmp.daoId) {
        isMartial = off.countyRole === 'marshal' || county.type !== '县';
      }
    }
    if (isMartial) out.push(off);
  }
  return out;
}

/** 随军武官战力加成：每人武略折算后按人数递减缩放（边际递减），合计封顶 +20%，避免全道武官顶格。 */
const SUBORDINATE_POWER_CAP = 0.20;
export function subordinateCommanderFactor(staff: Official[]): number {
  let raw = 0;
  for (const off of staff) {
    raw += clamp(((off.military ?? 50) - 50) / 500, -0.04, 0.04);
  }
  // 人数越多每员贡献越稀释，避免一道十余县尉把加成瞬间顶满。
  const scaled = raw / (1 + staff.length / 6);
  return 1 + clamp(scaled, -SUBORDINATE_POWER_CAP, SUBORDINATE_POWER_CAP);
}

/**
 * 随军武官本季战死基数：级别越低、亲冒矢石越深，风险越高——府州军中级将佐 < 县尉/寨堡低级武官，
 * 且均高于主帅同级战况基数（主帅有精锐护帅、善兵知进退，级别越高越不易死）。随战况档位浮动。
 */
const SUBORDINATE_TIER_MULT: Record<BattleTier, number> = {
  大胜: 0.25, 小胜: 0.5, 僵持: 1, 小败: 1.8, 大败: 3,
};
export function subordinateDeathChance(off: Official, tier: BattleTier): number {
  // 府州军武职（pf:*）为中级将佐、随帅运筹，基数较低；县尉/寨堡低级武官亲冒矢石，基数较高。
  const base = /^pf:/.test(off.officeId ?? '') ? 0.018 : 0.028;
  const mil = off.military ?? 50;
  const byMilitary = mil >= 75 ? 0.7 : mil < 40 ? 1.4 : 1;
  return clamp(base * SUBORDINATE_TIER_MULT[tier] * byMilitary, 0.001, 0.05);
}

export function computeCombatPower(
  state: GameState,
  cmp: ActiveCampaign,
  rng: SeededRng
): CombatPower {
  const dao = state.daos[cmp.daoId];
  const cmd = state.officials[cmp.commanderId];
  // 殿前司直属禁军独立出征：兵额与士气取自禁军籍，不借京畿道兵额
  const guard = cmp.armySource === 'guard' ? ensureImperialGuard(state) : undefined;
  const baseTroops = guard ? guard.troops : (dao?.troops ?? 20000);
  // 屯田之兵且耕且守，不能尽数出征：禁军无屯田，按本道屯田比例扣除可战之兵
  const tuntianRatio = guard ? 0 : (dao?.tuntianRatio ?? 0);
  const troops = Math.round(baseTroops * (1 - tuntianRatio * 0.85));
  // 作战议事：玩家亲定出兵人数（个位数统计）时，按实到兵力打折；中旨执行折扣已在 committedTroops 中体现
  let effectiveTroops = cmp.committedTroops && cmp.committedTroops > 0
    ? Math.min(troops, cmp.committedTroops)
    : troops;
  // 2026-12-10：新募流民"人多但弱"——按 drafteeRatio 折减可战之兵（35% 满折），每季 ×0.82 训练转正
  // 只折战力、不折兵额，体现流民兵虚耗粮饷而难当大用；禁军为精锐不募流民，无此折减
  const drafteeRatio = guard ? 0 : (dao?.drafteeRatio ?? 0);
  if (drafteeRatio > 0) effectiveTroops = Math.round(effectiveTroops * (1 - Math.min(0.5, drafteeRatio) * 0.35));
  // 禁军为京畿精锐：同等人数按更低的折算基准计战力（15000 即达满系数）
  const troopFactor = clamp(effectiveTroops / (guard ? 15000 : 20000), 0.5, 1.6);

  // 主将兵略：60 为基准，每高10分战力+1成，每低10分-1成；空缺或文官遥制按50计
  const military = cmd?.military ?? 50;
  const commanderFactor = clamp(0.5 + (military / 10) * 0.1, 0.5, 1.5);

  // 军械：兵部军械储备（以国库银两近似），缺口三成以上战力减两成；
  // 2026-12-10：兵部尚书兵略/操守经部务效率再作 ±15% 成色修正（军粮军饷固定公式不动）
  // v2.2 枢密使军议方略：兵略高的枢密使调度军械更有方，军械成色再作微调；
  // 只改军械/士气、不碰 commanderFactor（主将兵略），枢密使仍无统兵权（调兵统兵分离）。
  const baseArmory = isTreasuryDeficit(state) || state.treasury <= 0 ? 0.7 : state.treasury < 160000 ? 0.85 : 1;
  const strategy = shumishiStrategyFactor(state).factor;
  // v2.2 佥书兵籍稽核/军械采办：吏治高则军械账清、操守差则虚冒成色下降（旧档无此职返回 1）
  const armoryFactor = baseArmory * clamp(getMinistryEfficiency(state, 'bingbu').factor, 0.85, 1.15)
    * strategy * xunguiArmoryFactor(state) * qianshuArmoryAuditFactor(state);

  // 士气：低于40减三成，低于20溃散；禁军军心较稳，镇军遇挫更易溃
  const morale = guard ? guard.morale : (dao?.armyMorale ?? 60);
  const trait = getArmyTrait(cmp);
  let moraleFactor = 1;
  if (morale < 20) moraleFactor = 0.5;
  else if (morale < 40) moraleFactor = 0.7;
  moraleFactor = clamp(moraleFactor + (morale < 40 ? trait.lowMoraleBonus : 0), 0.4, 1.1);
  // v2.2 枢密使军议方略：提出有利方略有助出师士气（同样不改主将兵略系数）
  moraleFactor = clamp(moraleFactor * strategy, 0.4, 1.1);

  // 地形与天时：草原利骑、山地利步、城寨利守；冬季粮道损耗加倍
  let terrainFactor = 1;
  const zone = state.frontierZones[cmp.zoneId];
  if (zone?.seasonalType) terrainFactor -= 0.1; // 草原深入
  if (cmp.factionId === 'xirong') terrainFactor -= 0.12; // 高原山地
  if (cmp.factionId === 'nanman' && zone?.linkedCountyId) terrainFactor -= 0.15; // 山林
  if (state.season === '冬' || state.season === '春') terrainFactor -= 0.08;
  if (cmp.siegeStrategy === '长围' && zone?.nature?.includes('城')) terrainFactor += 0.15;
  // 兵种×地形适配：边军利野战、镇军利攻城、禁军器械精而远地稍钝
  const armyFit = armyTerrainFactor(cmp, zone as { seasonalType?: string; nature?: string } | undefined, cmp.factionId);
  terrainFactor *= armyFit.factor;

  // v2.7 第17批：随军武官战力并入主将项（每名武略折算、合计封顶 ±20%），零新增 rng；
  // 旧档无参战名单时 staff 为空、系数为 1，既有战力基线不变。
  const staff = campaignSubordinates(state, cmp);
  const staffFactor = subordinateCommanderFactor(staff);
  const total =
    troopFactor * commanderFactor * staffFactor * armoryFactor * moraleFactor * clamp(terrainFactor, 0.5, 1.4) *
    (0.92 + rng.next() * 0.16);
  // 第5项②：营伍风气只修正禁军出征的战力总分，不动任何阈值常量或兵额
  const finalTotal = guard ? total * (1 + clampedBarrackCombat(state)) : total;

  return { troopFactor, commanderFactor, armoryFactor, moraleFactor, terrainFactor, total: finalTotal };
}

/** 野战胜负五档：战力比两成内势均力敌，两成至五成小胜小败，五成以上大胜大败 */
export function judgeBattleTier(powerRatio: number): BattleTier {
  if (powerRatio >= 1.5) return '大胜';
  if (powerRatio >= 1.2) return '小胜';
  if (powerRatio > 0.8) return '僵持';
  if (powerRatio > 0.5) return '小败';
  return '大败';
}

/**
 * 2026-12-08 通用野战伤亡率：每季无论战法/胜负皆按兵籍计基础折损。
 * 旧制只有强攻/补给崩溃/战败才扣兵，"野战为正"大捷可全季零伤亡，与"歼敌主力"严重不符。
 * 数值保守：大捷也有约 1.5% 折损，体现"杀敌一千自损八百"，不撼动难度曲线。
 */
const TIER_BASE_LOSS_RATE: Record<BattleTier, number> = {
  大胜: 0.015, 小胜: 0.03, 僵持: 0.05, 小败: 0.08, 大败: 0.14,
};
/** 兵种伤亡系数：边军善野战损轻、镇军野战偏弱损重、禁军居中 */
const ARMY_LOSS_FACTOR = { 边军: 0.8, 镇军: 1.3, 禁军: 1 } as const;
export function seasonLossRate(tier: BattleTier, armyKind: '边军' | '镇军' | '禁军'): number {
  return TIER_BASE_LOSS_RATE[tier] * (ARMY_LOSS_FACTOR[armyKind] ?? 1);
}

/** 将帅不和：监军与主将性情不合，战力减一至两成 */
export function checkCommanderEunuchConflict(
  state: GameState,
  cmp: ActiveCampaign,
  rng: SeededRng
): boolean {
  if (!cmp.eunuchSupervisor || cmp.commanderMismatch) return cmp.commanderMismatch ?? false;
  const cmd = state.officials[cmp.commanderId];
  // 野性强（野心高）的主将更易与监军不和
  const risk = cmd ? 0.12 + (cmd.ambition / 100) * 0.22 : 0.1;
  if (rng.chance(risk)) {
    cmp.commanderMismatch = true;
    cmp.logs.push(
      `${state.emperor.eraName}${formatYear(state.year)}${state.season}：【将帅不和】主将${cmp.commanderName}与监军积不相能，号令不一，战力受损。`
    );
    return true;
  }
  return false;
}

/** 每季野战结算：返回本季档位并更新 campaign 战局分与日志 */
export function resolveSeasonBattle(
  state: GameState,
  cmp: ActiveCampaign,
  rng: SeededRng
): { tier: BattleTier; delta: number; note: string } {
  const mine = computeCombatPower(state, cmp, rng);
  const trait = getArmyTrait(cmp);
  const zoneForFit = state.frontierZones[cmp.zoneId];
  const armyFit = armyTerrainFactor(cmp, zoneForFit as { seasonalType?: string; nature?: string } | undefined, cmp.factionId);
  // 敌方战力：兵少（低基数）× 野战/攻坚特长 × 地利；长围可克其野战之长
  const zone = state.frontierZones[cmp.zoneId];
  const troopsFactor = zone ? enemyTroopFactor(zone, state) : 0.55;
  const battleFactor = enemyBattleFactor(cmp.factionId, cmp.siegeStrategy, zone);
  const terrainBonus = zone ? enemyTerrainFactor(zone) : 1;
  // v2.3 监军探报：有监军（督公清正/循职）时敌方扰动半幅收窄，体现「敌情更明」；
  //  rng.next() 仍在原位原次数，主 RNG 零漂移，仅以真相源系数替换 0.16。
  const enemyNoiseSpan = fieldSupervisorBenefits(state, cmp).enemyNoiseSpan;
  const enemy = troopsFactor * battleFactor.factor * terrainBonus * (0.92 + rng.next() * enemyNoiseSpan);

  const ratio = mine.total / enemy;
  let tier = judgeBattleTier(ratio);

  // 将帅不和：战力减一到两成 → 按降档处理
  if (checkCommanderEunuchConflict(state, cmp, rng)) {
    const downgraded = ratio * 0.85;
    tier = judgeBattleTier(downgraded);
  }

  // 围城两策影响进度节奏
  let delta = 0;
  switch (tier) {
    case '大胜': delta = 22; break;
    case '小胜': delta = 13; break;
    case '僵持': delta = 2; break;
    case '小败': delta = -9; break;
    case '大败': delta = -18; break;
  }
  // 2026-12-08：通用野战伤亡——每季按档位×兵种计基础折损，野战为正的大捷亦不免伤亡。
  // 与下方强攻追加伤亡共用同一兵籍写入，先后相承、各自只扣自己的差额，不重复计。
  const guard = cmp.armySource === 'guard' ? ensureImperialGuard(state) : undefined;
  const dao = guard ? undefined : state.daos[cmp.daoId];
  const applyLoss = (rate: number) => {
    const before = guard ? guard.troops : (dao?.troops ?? 0);
    const after = Math.max(guard ? GUARD_MIN_TROOPS : 8000, Math.round(before * (1 - rate)));
    if (guard) guard.troops = after;
    else if (dao) dao.troops = after;
    if (cmp.warLedger) cmp.warLedger.deaths += Math.max(0, before - after);
  };
  applyLoss(clamp(seasonLossRate(tier, trait.kind), 0, 0.25));

  if (cmp.siegeStrategy === '强攻') {
    delta = Math.round(delta * 1.3) - 3; // 快但伤亡大
    // 兵种伤亡差异：边军善野战损轻、镇军攻坚损重、禁军居中——在通用伤亡之上追加攻坚折损
    applyLoss(clamp(1 - trait.casualtyRate, 0, 0.25));
  } else if (cmp.siegeStrategy === '长围') {
    delta = Math.round(delta * 0.8) + 2; // 慢但伤亡小
    // 2026-12-03：长围旷日费饷，银耗按财政尺度计；库银不足则记入亏空、补给恶化。
    // v2.3：长围费随据点难度上浮（9000+难度*1500），硬骨头长围更费钱，与"稳而贵"定位相称。
    const upkeep = (9000 + (zone?.difficulty ?? 5) * 1500) * ECONOMY_SCALE;
    if (state.treasury >= upkeep) {
      state.treasury -= upkeep;
    } else {
      const short = upkeep - Math.max(0, state.treasury);
      state.treasury = 0;
      state.deficit = treasuryDeficitAmount(state) + short;
      cmp.supplyHealth = clamp(cmp.supplyHealth - 8, 0, 100);
      cmp.logs.push('长围粮饷不继，士心稍懈，补给线受损。');
    }
    // 2026-12-07：长围费计入军报耗银（实际支出，含转入亏空部分）
    if (cmp.warLedger) cmp.warLedger.silverSpent += upkeep;
  }

  cmp.progressScore = clamp(cmp.progressScore + delta, 0, 100);
  cmp.victoryTier = tier;
  const tierNote: Record<BattleTier, string> = {
    大胜: '大胜，歼敌主力、俘获辎重',
    小胜: '小胜，击退敌军未歼主力',
    僵持: '僵持，双方伤亡相当、战线不动',
    小败: '小败，退守堡寨、损兵折将',
    大败: '大败，防线出现缺口、边民被掠',
  };
  const note = `${state.emperor.eraName}${formatYear(state.year)}${state.season}：${cmp.zoneName}野战【${tier}】——${tierNote[tier]}。`;
  cmp.logs.push(note + `（${armyFit.note}；敌${battleFactor.note}，战局${cmp.progressScore >= 75 ? '将成' : cmp.progressScore >= 45 ? '相持' : '未稳'}）`);

  // 战败连锁：威胁上升、该道赋税折损、流民增加
  if (tier === '大败') {
    const f = state.frontiers[cmp.factionId];
    f.pressure = clamp(f.pressure + 14, 0, 100);
    f.bigDefeatTurn = state.turn;  // 大败当季取消征讨牵制抵扣，避免威胁净降
    state.rebellionPressure = clamp(state.rebellionPressure + 4, 0, 100);
    state.legacy.battlesLost += 1;
    const dao = state.daos[cmp.daoId];
    if (dao) {
      Object.values(state.counties).forEach((c) => {
        if (c.daoId === cmp.daoId) c.refugees += Math.round(4 * getDifficultyConfig(state).refugeeGrowth); // V1.3：原6降为4，难制×1.25
      });
    }
  }

  return { tier, delta, note };
}

/**
 * v2.5 战后军功与辎配平真相源。
 * - 歼敌数取「据点丁口按胜档折损」为基准，再受我方战死数 1.1~5 倍钳位，杜绝我寡敌惨的荒诞比。
 * - 缴获按本役实耗银粮封顶（银 25%、粮 30%，大胜满额、小胜六成），只补军资，不成盈利。
 * - 返回 populationLossFloor：战后裁定削丁口不得低于军报歼敌数，保证「歼敌不虚报」。
 */
export interface VictorySpoils {
  enemyKills: number;
  lootSilver: number;
  lootGrain: number;
  populationLossFloor: number;
}

const VICTORY_KILL_RATE: Record<BattleTier, number> = {
  大胜: 0.1, 小胜: 0.06, 僵持: 0.04, 小败: 0.025, 大败: 0.015,
};
const VICTORY_LOOT_FACTOR: Record<BattleTier, number> = {
  大胜: 1, 小胜: 0.6, 僵持: 0.4, 小败: 0.25, 大败: 0.15,
};

export function resolveVictorySpoils(
  cmp: ActiveCampaign,
  zone: GameState['frontierZones'][string] | undefined,
  tier: BattleTier
): VictorySpoils {
  const led = cmp.warLedger;
  const deaths = Math.max(0, Math.round(led?.deaths ?? 0));
  const population = zone ? populationOf(zone) : 0;
  // 以丁口为锚：大胜约取一成丁口，小胜约取半成；缺据点时按我方战死的小倍数兜底。
  let enemyKills = Math.round(population * VICTORY_KILL_RATE[tier]);
  if (deaths > 0) {
    enemyKills = Math.max(Math.round(deaths * 1.1), Math.min(Math.round(deaths * 5), enemyKills));
  }
  // 歼敌不得掏空据点（至少留千丁），也不得低于「我死一人敌损数人」的合理下限。
  enemyKills = clamp(enemyKills, 0, Math.max(0, population - 1000));
  const spentSilver = Math.max(0, Math.round(led?.silverSpent ?? 0));
  const spentGrain = Math.max(0, Math.round(led?.grainSpent ?? 0));
  const factor = VICTORY_LOOT_FACTOR[tier];
  const lootSilver = Math.round(spentSilver * 0.25 * factor);
  const lootGrain = Math.round(spentGrain * 0.3 * factor);
  return { enemyKills, lootSilver, lootGrain, populationLossFloor: enemyKills };
}

/** 战后三选一：羁縻 / 占领 / 劫掠撤兵（在现有裁定选项基础上细化后果） */
export function applyPostWarSettlement(
  state: GameState,
  factionId: FrontierFactionId,
  option: 'jimi' | 'occupy' | 'raid'
): string {
  const d = state.diplomacy[factionId];
  switch (option) {
    case 'jimi':
      d.covenant = clamp(d.covenant + 15, 0, d.covenantCeiling);
      d.grudge = Math.max(0, d.grudge - 5);
      return '羁縻：扶立亲我首领、恢复朝贡，成本最低，然部众记仇，十数年后仍可能再叛。';
    case 'occupy':
      // v2.3：拓地/实土计数只在凯旋裁定 annex_frontier 处记一次（南蛮由 gaituguiliuZone 记）；
      // 本函数只管外交记仇与改流实绩，不再重复 +1，避免一次占领计作两至四处。
      // 南蛮改流不再结怨，切断「越平定越复起」的悖论。
      if (factionId !== 'nanman') {
        state.legacy.gaituguiliuSuccesses += 1;
        d.grudge = clamp(d.grudge + 20, 0, 100);
      }
      return '占领：纳入版图、设官置守、改土归流，前三年年年有叛，成功则为长久之利。';
    case 'raid':
      // v2.5：辎重缴获已在战役胜利时一次性入账；此处只结怨，不再重复发固定横财。
      d.grudge = clamp(d.grudge + 35, 0, 100);
      return '劫掠撤兵：缴获已录军报，然仇恨拉满，报复必至。';
  }
}

/** 兵力恢复与残部复起：战事结束后分季补员，异族残部若干回合后重新爬升 */
export function recoverTroops(state: GameState, rng: SeededRng): void {
  (Object.keys(state.daos) as (keyof typeof state.daos)[]).forEach((daoId) => {
    const dao = state.daos[daoId];
    const cap = dao.armyType === '边军' ? 60000 : dao.armyType === '禁军' ? 50000 : 40000;
    if (dao.troops < cap) {
      const recruitPenalty = isTreasuryDeficit(state) ? 0.4 : 1;
      const gain = Math.round(rng.int(300, 900) * recruitPenalty);
      dao.troops = Math.min(cap, dao.troops + gain);
    }
  });
  // 殿前司禁军独立补员，不再依赖京畿道兵额恢复
  const guard = ensureImperialGuard(state);
  if (guard.troops < GUARD_MAX_TROOPS) {
    const recruitPenalty = isTreasuryDeficit(state) ? 0.4 : 1;
    guard.troops = Math.min(GUARD_MAX_TROOPS, guard.troops + Math.round(rng.int(200, 600) * recruitPenalty));
  }
}

/** 异族残部复起：威胁阶段自低阶重新爬升（避免被彻底消灭） */
export function resurgentRemnants(state: GameState, rng: SeededRng): void {
  (Object.keys(state.frontiers) as FrontierFactionId[]).forEach((fid) => {
    const f = state.frontiers[fid];
    const d = state.diplomacy[fid];
    // 王庭被破/盟城被占后，残部退入远牧，若干回合推举新首领
    if (f.threatLevel === 1 && d.grudge > 25 && rng.chance(0.04)) {
      // 2026-12-09 南疆悉平：骰子照掷（RNG 序列零漂移），但平定后不再复起
      if (fid === 'nanman' && isNanmanPacified(state)) return;
      f.threatLevel = 2;
      d.hawkPower = clamp(d.hawkPower + 10, 5, 95);
      state.chronicle.push({
        turn: state.turn, year: state.year, season: state.season,
        category: '军务',
        summary: `${f.name}残部于远牧推举新首领，威胁重新抬头。`,
        notable: true,
      });
    }
  });
}
