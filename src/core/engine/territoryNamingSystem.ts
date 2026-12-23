import { DaoId, FactionId, FrontierZone, GameState, HistoricalRecord, Memorial, MemorialChoice, PrefectureType } from '../types/game';
import { formatYear } from '../utils/chrono';
import { SeededRng } from './rng';
import { createOfficial } from './initGame';
import { registerVacancy } from './nominationSystem';
import { deriveNewTerritoryProfile, newTerritoryProfileNote, resolveAnnexDaoId } from './newTerritorySystem';
import { namedOfficeSender } from './officeLabel';

/** 编年记录（与 simulation.addChronicle 同构，避免循环依赖） */
function addChronicle(state: GameState, category: HistoricalRecord['category'], summary: string, notable = false): void {
  state.chronicle.unshift({
    turn: state.turn, year: state.year, season: state.season, category, summary, notable,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/** 已占用地名：州府、县、据点、旧奏章候选皆计入 */
function collectUsedPlaceNames(state: GameState): Set<string> {
  const used = new Set<string>();
  Object.values(state.prefectures ?? {}).forEach((p) => used.add(p.name));
  Object.values(state.counties ?? {}).forEach((c) => used.add(c.name));
  Object.values(state.frontierZones ?? {}).forEach((z) => used.add(z.name));
  for (const m of state.memorials ?? []) for (const n of m.namingCandidates ?? []) used.add(n);
  return used;
}

/**
 * 新附之地赐名与建置（2026-11-26）
 *
 * 凯旋裁定选"犁庭扫穴"后，不立即命名建府：据点置为 pendingNaming，
 * 由主帅续奏《新附之地请赐名折》，礼部拟三名，陛下钦定其一。
 * 钦定后一次建成府/县、官位槽、空缺登记，并即上铨官折请除首任。
 *
 * 等级：王庭/盟城 → 新府（二字专名 + 新府）；普通据点 → 新州（双字专名 + 州）。
 * 县名取州府名一字 + 川/源/谷/泽 + 县，以别旧县单字专名。
 */

interface NameCandidate {
  name: string;
  meaning: string;
  morale: number;
  grudge: number;
  favor?: Partial<Record<FactionId, number>>;
}

const PACIFY_CHARS = ['安', '宁', '绥', '靖', '怀', '辑', '定', '服'];
const DIRECTION_CHARS = ['北', '朔', '西', '瀚', '荒', '远', '边', '塞'];
const MARTIAL_CHARS = ['威', '振', '扬', '平', '定', '破', '灭', '征'];
const COUNTY_TAIL = ['川', '源', '谷', '泽', '陵', '浦'];

function pickUnused(pool: readonly string[], used: Set<string>, rng: SeededRng, fallback: string): string {
  for (let i = 0; i < 60; i++) {
    const c = rng.pick([...pool]);
    if (!used.has(c)) { used.add(c); return c; }
  }
  const c = `${fallback}${rng.int(1, 99)}`;
  used.add(c);
  return c;
}

/** 礼部拟三名：绥靖（民心）、怀旧（旧部）、扬威（勋贵/异族仇恨）三种取向 */
export function generateTerritoryNameCandidates(
  state: GameState,
  zone: FrontierZone,
  rng: SeededRng
): NameCandidate[] {
  const used = collectUsedPlaceNames(state);
  const isHighTier = zone.tierLabel === '王庭' || zone.tierLabel === '盟城';
  const suffix = isHighTier ? '新府' : '州';
  const oldChar = zone.name.charAt(0);
  const oldTwo = zone.name.slice(0, 2);

  const pacify = `${pickUnused(PACIFY_CHARS, used, rng, '安')}${pickUnused(DIRECTION_CHARS, used, rng, '朔')}`;
  const heritage = `${pickUnused([oldChar, ...DIRECTION_CHARS], used, rng, oldChar)}${pickUnused(['朔', '河', '岭', '荒', '旧', '服'], used, rng, '朔')}`;
  const martial = `${pickUnused(MARTIAL_CHARS, used, rng, '威')}${pickUnused(DIRECTION_CHARS, used, rng, '远')}`;

  return [
    {
      name: `${pacify}${suffix}`,
      meaning: '绥靖新附，取安辑生民之义。百姓易安，清流称许。',
      morale: 8, grudge: 0, favor: { qingliu: 2 },
    },
    {
      name: `${heritage}${suffix}`,
      meaning: '沿用旧地山川之名，示不夺其俗。旧部归心，然世家或讥其不雅。',
      morale: 12, grudge: -6, favor: { shijia: -1 },
    },
    {
      name: `${martial}${suffix}`,
      meaning: '扬天子威武，震慑塞外。勋贵称快，然异族衔恨、新附之民畏威不怀德。',
      morale: -6, grudge: 10, favor: { xungui: 3 },
    },
  ];
}

/** 生成《新附之地请赐名折》：凯旋裁定犁庭扫穴后由主帅续奏 */
export function buildTerritoryNamingMemorial(
  state: GameState,
  zone: FrontierZone,
  commanderName: string,
  candidates: NameCandidate[],
  strategy?: '强攻' | '长围'
): Memorial {
  const isHighTier = zone.tierLabel === '王庭' || zone.tierLabel === '盟城';
  const daoId = resolveAnnexDaoId(zone);
  const choices: MemorialChoice[] = candidates.map((c, i) => ({
    id: `name_${i}`,
    label: `钦定「${c.name}」`,
    hint: `${['上', '中', '下'][i] ?? '次'}拟 · ${c.meaning}`,
    style: 'primary',
  }));
  return {
    id: `terr_naming_${state.turn}_${zone.id}`,
    kind: 'territory_naming_request',
    turn: state.turn,
    title: `捷后续奏：新得${zone.name}之地，伏请赐名`,
    senderName: commanderName || '征讨主帅',
    senderOffice: state.daos[daoId]?.name ? `${state.daos[daoId]!.name}经略使司` : '边道经略使司',
    senderFaction: 'xungui',
    body:
      `臣某言：仰赖天威，克定${zone.name}。其地${zone.nature}，今部众离散、旧政已废，` +
      `新得${isHighTier ? '一府' : '一州'}之地，不可无名。礼部谨依山川形胜与绥靖之宜拟三名上进，` +
      `伏请陛下钦定其一，然后建官置守、编户定赋，垂之永久。${newTerritoryProfileNote(zone, strategy)}`,
    resolved: false,
    urgent: true,
    zoneId: zone.id,
    newTerritoryStrategy: strategy,
    namingCandidates: candidates.map((c) => c.name),
    namingMeanings: candidates.map((c) => c.meaning),
    namingRelation: '新附州县',
    namingGenerationNote: isHighTier
      ? '王庭/盟城之尊，依旧制新设之府例，称"新府"。'
      : '普通部族/营地，视如大靖一州，双字专名以别旧州。',
    territoryNameEffects: candidates.map((c) => ({ morale: c.morale, grudge: c.grudge, favor: c.favor })),
    choices,
  };
}

/** 钦定赐名：落实为府、县、官位槽、空缺登记，并生成铨官折 */
export function applyTerritoryNaming(
  state: GameState,
  zone: FrontierZone,
  chosenName: string,
  rng: SeededRng,
  strategy?: '强攻' | '长围'
): { pfId: string; countyId: string; note: string } | null {
  if (!chosenName) return null;
  const isHighTier = zone.tierLabel === '王庭' || zone.tierLabel === '盟城';
  const type: PrefectureType = isHighTier ? '府' : '州';
  const pfId = `pf_new_${zone.id}`;
  const countyId = `ct_annex_${zone.id}`;
  const daoId = resolveAnnexDaoId(zone);
  const dao = state.daos[daoId];
  const profile = deriveNewTerritoryProfile(zone, strategy);
  const used = collectUsedPlaceNames(state);
  const countyTail = pickUnused(COUNTY_TAIL, used, rng, '川');
  const countyName = `${chosenName.charAt(0)}${countyTail}县`;

  state.prefectures[pfId] = {
    id: pfId,
    name: chosenName,
    type,
    daoId,
    isMilitaryZone: false,
    isNewTerritory: true,
    annexedTurn: state.turn,
    governorOfficeId: `pf:${pfId}:gov`,
    militaryOfficeId: `pf:${pfId}:mil`,
  };

  const candFaction: FactionId = 'qingliu';
  const usedNames = new Set<string>(Object.values(state.officials).map((o) => o.name));
  const mag = createOfficial(rng, `off_nx_${zone.id}`, candFaction, usedNames, state.emperor.surname, {
    officeId: `county:${countyId}`,
    officeLabel: `${countyName}知县`,
    minAdmin: 60,
    hometownDaoId: daoId,
  });
  state.officials[mag.id] = mag;

  // v2.3：田亩、在册丁、商税与民怨按据点人口/层级/难度推导；强攻怨重、长围户口较全。
  state.counties[countyId] = {
    id: countyId,
    name: countyName,
    type: '县',
    prefectureId: pfId,
    daoId,
    isFrontierFort: false,
    taxBase: profile.taxBase,
    hiddenLandRate: 0.06,
    registeredPop: profile.registeredPop,
    hiddenPopRate: 0.12,
    commerce: profile.commerce,
    security: profile.security,
    morale: profile.morale,
    refugees: profile.refugees,
    magistrateId: mag.id,
    magistrateFaction: mag.faction,
    magistrateAdmin: mag.admin,
    magistrateCorruption: mag.corruption,
    magistrateName: mag.name,
    magistrateTenure: 0,
    magistrateOfficialId: mag.id,
    vacantSeasons: 0,
    underInvestigation: false,
    manUnrest: profile.manUnrest,
  };

  // 府文官与武官两槽皆空，登记进铨选体系；县级知县已权署，待下季考课转正
  state.localOffices[`pf:${pfId}:gov`] = {
    officeId: `pf:${pfId}:gov`,
    holderId: null,
    vacantSeasons: 0,
    vacancyReason: 'transfer',
  };
  state.localOffices[`pf:${pfId}:mil`] = {
    officeId: `pf:${pfId}:mil`,
    holderId: null,
    vacantSeasons: 0,
    vacancyReason: 'transfer',
  };
  registerVacancy(state, `pf:${pfId}:gov`, 'transfer');
  registerVacancy(state, `pf:${pfId}:mil`, 'transfer');

  // v2.3：常驻兵额随新县规模派生，不再固定 6000；归属道按分族真相源锁定。
  if (dao) dao.troops += profile.stationedTroops;
  zone.linkedDaoId = daoId;

  zone.status = 'annexed';
  zone.pendingNaming = false;

  // v2.3：一处只计一次——胜利裁定只标 pendingNaming，赐名建置完成时才正式计入拓地/实土。
  state.legacy.territoriesExpanded += 1;
  state.legacy.territoriesAnnexed = (state.legacy.territoriesAnnexed ?? 0) + 1;
  state.legacy.notableAchievements.push(
    `${state.emperor.eraName}${formatYear(state.year)}平${zone.name}，赐名${chosenName}，新置${chosenName}及${countyName}`
  );
  addChronicle(
    state,
    '政事',
    `帝钦定新附之地名曰"${chosenName}"，于${dao?.name ?? '该道'}下新置${chosenName}（${type}）及${countyName}。吏部奏请铨官，府中文武二职俱缺。${newTerritoryProfileNote(zone, strategy)}`,
    true
  );

  return {
    pfId,
    countyId,
    note: `钦定"${chosenName}"，新置${chosenName}与${countyName}；知府、兵官二缺已下吏部铨选。`,
  };
}

/** 新附州县铨官折：候选由本道荐举，皇帝钦点首任知府/知军 */
export function buildNewTerritoryOfficialMemorial(
  state: GameState,
  zone: FrontierZone,
  pfId: string,
  chosenName: string,
  rng: SeededRng
): Memorial | null {
  const pf = state.prefectures[pfId];
  if (!pf) return null;
  const daoId = pf.daoId as DaoId;
  const usedNames = new Set<string>(Object.values(state.officials).map((o) => o.name));
  const factions: FactionId[] = ['qingliu', 'xungui', 'shijia'];
  const candidates = factions.map((f, i) =>
    createOfficial(rng, `off_nt_${zone.id}_${i}`, f, usedNames, state.emperor.surname, {
      officeId: `pf:${pfId}:gov`,
      officeLabel: `${chosenName}知${pf.type === '府' ? '府' : '州'}`,
      minAdmin: 62,
      hometownDaoId: daoId,
    })
  );
  candidates.forEach((c) => { state.officials[c.id] = c; });
  const choices: MemorialChoice[] = candidates.map((c, i) => ({
    id: `off_${i}`,
    label: `${c.name}（${c.faction === 'qingliu' ? '清流' : c.faction === 'xungui' ? '勋贵' : '世家'} · ${c.admin >= 75 ? '善治之臣' : '稳重之臣'}）`,
    hint: `年${c.age} · ${c.entryPath}。新附之地，宜以${c.admin >= 75 ? '善治' : '稳重'}之臣镇抚。`,
    style: 'primary',
  }));
  return {
    id: `terr_officials_${state.turn}_${zone.id}`,
    kind: 'new_territory_officials',
    turn: state.turn,
    title: `新附${chosenName}请铨首任${pf.type === '府' ? '知府' : '知州'}`,
    ...namedOfficeSender(state, 'libu_personnel', {
      senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu',
    }),
    body:
      `吏部奏：新置${chosenName}隶${state.daos[daoId]?.name ?? '该道'}，` +
      `文官、兵官二缺俱未除授。新附之地民情未洽，须择晓畅边务、宽猛相济之臣前往镇抚。` +
      `谨拟三人，伏请陛下钦点其一，余者注册听用。`,
    resolved: false,
    urgent: false,
    zoneId: zone.id,
    newPrefectureId: pfId,
    newCountyId: `ct_annex_${zone.id}`,
    choices,
  };
}
