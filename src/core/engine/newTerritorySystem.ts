import { CountyData, DaoId, FrontierZone, GameState, Memorial, MemorialChoice } from '../types/game';
import { ECONOMY_SCALE } from './economyScale';
import { populationOf } from './frontierPopulationSystem';

/**
 * 新附之地真相源（v2.3，2026-12-16）
 *
 * 用户口径：西戎新地归瀚宁道，北狄新地归朔方道；新县田亩、丁口按据点人口推导，
 * 王庭高、盟城中、普通据点低；新附之民须休养生息 1/2/3 年，期间不纳田赋商税、
 * 不入考课，国库供军饷俸禄口粮，年数越长民怨越低、国库代价越大。
 *
 * 本文件只放纯函数与奏章构造（除 applyNewTerritoryGrace 明确写 county 字段），
 * 不抽主 RNG，不向玩家暴露内部系数与字段名。
 */

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

const GRACE_LABEL: Record<1 | 2 | 3, string> = {
  1: '一年',
  2: '二年',
  3: '三年',
};

/** 归属道：按用户设定分族归道，其余沿用据点既有连线（南蛮本就编入现有县） */
export function resolveAnnexDaoId(zone: FrontierZone): DaoId {
  if (zone.factionId === 'beidi') return 'shuofang';
  if (zone.factionId === 'xirong') return 'hanning';
  return zone.linkedDaoId;
}

/** 据点层级：王庭高、盟城中、其余普通据点低 */
function tierRank(zone: FrontierZone): 3 | 2 | 1 {
  if (zone.tierLabel === '王庭') return 3;
  if (zone.tierLabel === '盟城') return 2;
  return 1;
}

export interface NewTerritoryProfile {
  taxBase: number;
  registeredPop: number;
  commerce: number;
  security: number;
  morale: number;
  refugees: number;
  manUnrest: number;
  stationedTroops: number;
}

/**
 * 新县规模推导：以据点战后丁口为根，叠层级与难度，再按作战方式给民怨/民心定性修正。
 * 全程零 RNG，旧档无 population 时由 frontierPopulationSystem 按敌兵额反推。
 */
export function deriveNewTerritoryProfile(
  zone: FrontierZone,
  strategy?: '强攻' | '长围'
): NewTerritoryProfile {
  const rank = tierRank(zone);
  const tierFactor = rank === 3 ? 1.35 : rank === 2 ? 1.05 : 0.85;
  const tierCap = rank === 3 ? 3.2 : rank === 2 ? 2.4 : 1.5;
  const difficultyFactor = 0.88 + zone.difficulty * 0.025;
  const settled = /河谷|半农|玉石|川|谷/.test(zone.nature);
  const rough = /营地|隘|瘴|山林|散/.test(zone.nature);
  const natureFactor = settled ? 1.06 : rough ? 0.9 : 1;
  const scale = clamp((populationOf(zone) / 42000) * tierFactor * difficultyFactor * natureFactor, 0.45, tierCap);

  const moraleAdj = strategy === '长围' ? 4 : strategy === '强攻' ? -4 : 0;
  const unrestAdj = strategy === '强攻' ? 12 : strategy === '长围' ? -6 : 0;

  return {
    taxBase: clamp(Math.round(250 * scale), 160, 820),
    registeredPop: clamp(Math.round(28000 * scale), 6000, 90000),
    commerce: clamp(Math.round(10 + zone.difficulty * 1.4 + (settled ? 5 : 0)), 8, 38),
    security: clamp(Math.round(54 - zone.difficulty * 1.6 + (rank === 3 ? 4 : 0)), 30, 72),
    morale: clamp(Math.round(50 - zone.difficulty * 1.3 + moraleAdj), 28, 68),
    refugees: clamp(Math.round(80 * scale), 40, 420),
    manUnrest: clamp(Math.round(28 + zone.difficulty * 2.4 + unrestAdj), 18, 85),
    stationedTroops: clamp(Math.round(4800 * scale), 2200, 16000),
  };
}

/** 玩家可见的定性说明：只说等差，不露数值与内部字段名 */
export function newTerritoryProfileNote(zone: FrontierZone, strategy?: '强攻' | '长围'): string {
  const rank = tierRank(zone);
  const tierText = rank === 3 ? '王庭根柢最深，户口田亩最众' : rank === 2 ? '盟城次之，部众与田畴略逊' : '寻常部众营地，编户规模较薄';
  const strategyText = strategy === '强攻'
    ? '强攻拔栅虽速，新附之民怨气较重。'
    : strategy === '长围'
      ? '长围缓取，闾阎较全，然耗时糜费。'
      : '野战惩创不建州县，此折不及田赋。';
  return `${tierText}；按战后遗民多寡定编户等差。${strategyText}`;
}

/** 休养生息奏章：赐名建置后由主帅续奏，玩家三选一定年数 */
export function buildNewTerritoryGraceMemorial(
  state: GameState,
  zone: FrontierZone,
  countyId: string,
  prefectureName: string
): Memorial {
  const choices: MemorialChoice[] = ([1, 2, 3] as const).map((years) => ({
    id: `grace_${years}`,
    label: `休养生息${GRACE_LABEL[years]}`,
    hint: years === 1
      ? '国库所费较省，然新附之民怨气难平，生变之机仍高。'
      : years === 2
        ? '钱粮负担与安抚成效适中，边民渐有归心。'
        : '国库供养最重，然民怨大减，新地最不易再叛。',
    style: 'primary',
  }));

  return {
    id: `terr_grace_${state.turn}_${zone.id}`,
    kind: 'new_territory_grace',
    turn: state.turn,
    title: `新附${prefectureName}善后折：请定休养生息年限`,
    senderName: '征讨主帅',
    senderOffice: state.daos[resolveAnnexDaoId(zone)]?.name ?? '边道经略使司',
    senderFaction: 'xungui',
    body:
      `臣某言：${prefectureName}初入版图，城郭虽下，人心未附。若遽征田赋商税，` +
      `恐逃亡复啸聚；若久养不征，则军饷、俸禄、口粮皆仰给国库。` +
      `谨拟一年、二年、三年三策，伏请陛下钦定。养民愈久，怨气愈平，而国库所负亦愈重。`,
    resolved: false,
    urgent: false,
    zoneId: zone.id,
    newPrefectureId: `pf_new_${zone.id}`,
    newCountyId: countyId,
    choices,
  };
}

/** 新附县判定：标记在州府上、休养字段在县上，避免两处重复存标记 */
export function isNewTerritoryCounty(state: GameState, county: CountyData): boolean {
  return !!state.prefectures[county.prefectureId]?.isNewTerritory;
}

/** 钦定休养年限：写 county 字段，按年数下调民怨、略安民心；零 RNG */
export function applyNewTerritoryGrace(state: GameState, countyId: string, years: 1 | 2 | 3): string {
  const county = state.counties[countyId];
  if (!county || !isNewTerritoryCounty(state, county)) return '新附县册不在，善后之议未施行。';
  county.newTerritoryGraceYears = years;
  county.newTerritoryGraceEndTurn = state.turn + years * 4;
  county.manUnrest = clamp((county.manUnrest ?? 40) - (years - 1) * 12, 12, 75);
  county.morale = clamp((county.morale ?? 50) + years * 2, 0, 100);
  return `准新附之地休养生息${GRACE_LABEL[years]}：期内缓征田赋商税，国库供军饷俸禄口粮；岁久则民怨渐消。`;
}

/** 是否仍在休养期：到期当年即复税（turn 为季序，四季一年） */
export function isNewTerritoryInGrace(state: GameState, county: CountyData): boolean {
  return isNewTerritoryCounty(state, county)
    && typeof county.newTerritoryGraceEndTurn === 'number'
    && state.turn < county.newTerritoryGraceEndTurn;
}

/** 每季国库供养：随新县规模与所定年数上浮，银粮同源，结果取整到百 */
export function newTerritoryGraceUpkeep(county: CountyData): { silver: number; grain: number } {
  if (typeof county.newTerritoryGraceYears !== 'number') return { silver: 0, grain: 0 };
  const years = clamp(county.newTerritoryGraceYears, 1, 3);
  const factor = 1 + (years - 1) * 0.08;
  const taxBase = county.taxBase ?? 250;
  const pop = county.registeredPop ?? 20000;
  return {
    silver: Math.round(((900 + taxBase * 1.6 + pop * 0.02) * ECONOMY_SCALE * factor) / 100) * 100,
    grain: Math.round(((600 + taxBase * 1.2 + pop * 0.015) * ECONOMY_SCALE * factor) / 100) * 100,
  };
}

/** 玩家可见的休养标签；期满字段清除后自然消失 */
export function newTerritoryGraceLabel(county: CountyData): string | null {
  if (!county.newTerritoryGraceYears) return null;
  return `休养${GRACE_LABEL[county.newTerritoryGraceYears]}中`;
}

/** 到期复税的中文定性编年，不露数值与字段 */
export function newTerritoryGraceEndNote(county: CountyData): string {
  const years = county.newTerritoryGraceYears ?? 1;
  return `${county.name}休养生息${GRACE_LABEL[years]}已满，户口稍安，令有司照例起征田赋商税。`;
}
