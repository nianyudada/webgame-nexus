/**
 * 南蛮镇抚（用户确认设定）：
 * - 南蛮为山地少数民族，无攻城能力，只能劫掠，永不攻占州府（不写 occupiedBy）
 * - 本道镇军平日即可镇压小股山寇（劫掠结算里就有镇军截击），不必惊动朝廷
 * - 势力较大（压力≥60 或威胁≥3阶）才上镇抚折请旨：本道镇军清剿/筑寨守御/招抚/跨道调兵
 * - 不升 schemaVersion；新增字段均为 optional
 * - 劫掠在 advanceOccupation 里掷一次 rng（与原攻城判定同次数），固定种子 AB 零漂移
 * - 镇抚折确定性生成（不掷新 rng），冷却 3 季。
 */
import type { DaoId, GameState, HistoricalRecord, Memorial, MemorialChoice, Official, PrefectureData } from '../types/game';
import { formatYear } from '../utils/chrono';
import { SeededRng } from './rng';
import { deriveNewTerritoryProfile } from './newTerritorySystem';

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/** 军情编年：即时可见，不依赖 P2 开关 */
function pushChronicle(state: GameState, category: HistoricalRecord['category'], summary: string, notable = false): void {
  state.chronicle.unshift({ turn: state.turn, year: state.year, season: state.season, category, summary, notable });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

export const NANMAN_CRISIS_ID = 'nanman_pacification';
export const NANMAN_CRISIS_COOLDOWN = 3;
/** 势力够大才需要跨道调兵、才上折请旨 */
export const NANMAN_CRISIS_PRESSURE = 60;
export const NANMAN_CRISIS_THREAT = 3;

/** 南疆四峒：四峒全部编户入籍才算「南疆悉平」（招抚归顺不算永绝） */
export const NANMAN_ZONE_IDS = ['nm_heishui', 'nm_leigong', 'nm_panhu', 'nm_baiyi'] as const;

/**
 * 南疆是否彻底平定。字段与动态判定双轨：
 * - 已置位（新档）直接返回 true，终局锁死不再复起
 * - 旧档缺字段时按四峒实际状态现算，保证兼容。
 */
export function isNanmanPacified(state: GameState): boolean {
  if (state.nanmanPacified === true) return true;
  return NANMAN_ZONE_IDS.every((id) => state.frontierZones[id]?.status === 'annexed');
}

/** 改流成功后调用：四峒尽归版图则置位并记一条显要编年。返回本次是否新达成。 */
export function markNanmanPacifiedIfReady(state: GameState): boolean {
  if (state.nanmanPacified) return false;
  if (!NANMAN_ZONE_IDS.every((id) => state.frontierZones[id]?.status === 'annexed')) return false;
  state.nanmanPacified = true;
  pushChronicle(state, '军务', '南疆悉平：四峒尽废、峒民编户入籍，边患永绝。', true);
  return true;
}

/**
 * 南蛮峒寨按据点规模推导编户增益。
 * 用户口径：峒民多居山地，改流后田亩只小幅增加，主要增加在册人丁。
 * 复用北狄/西戎的 deriveNewTerritoryProfile，再按南疆山地口径压低田赋、保留人丁增益。
 */
export function deriveGaituguiliuProfile(
  zone: GameState['frontierZones'][string],
): { taxBase: number; registeredPop: number } {
  const base = deriveNewTerritoryProfile(zone);
  return {
    taxBase: clamp(Math.round(base.taxBase * 0.28), 60, 170),
    registeredPop: clamp(Math.round(base.registeredPop * 0.6), 2500, 36000),
  };
}

/**
 * 单峒改土归流（凯旋裁定 / 镇抚折编户共用）：
 * 峒民编入现有县户籍、不新设州县；威胁 −1、压力 −35；记一次改流成功并检查南疆悉平。
 * 抽出共享函数避免两处逻辑漂移（此前凯旋路径在 simulation.ts、镇抚折路径需复用）。
 */
export function gaituguiliuZone(
  state: GameState,
  zone: GameState['frontierZones'][string],
): { countyName: string; pacifiedNow: boolean } {
  // 已归流峒寨不重复编户、不重复记功与编年（幂等）
  if (zone.status === 'annexed') {
    const linked = zone.linkedCountyId ? state.counties[zone.linkedCountyId] : undefined;
    return { countyName: linked?.name ?? '附近州县', pacifiedNow: false };
  }
  zone.status = 'annexed';
  const frontier = state.frontiers.nanman;
  if (frontier) {
    frontier.threatLevel = Math.max(1, frontier.threatLevel - 1) as 1 | 2 | 3 | 4 | 5;
    frontier.pressure = Math.max(0, frontier.pressure - 35);
  }
  // 南蛮无独立领地：峒民直接编入现有县户籍，由该县知县安辑；只加田赋与峒民怨恨。
  const targetCounty = (zone.linkedCountyId && state.counties[zone.linkedCountyId])
    ? state.counties[zone.linkedCountyId]
    : Object.values(state.counties).find((c) => c.daoId === zone.linkedDaoId && !c.isFrontierFort);
  if (targetCounty) {
    const gain = deriveGaituguiliuProfile(zone);
    targetCounty.taxBase += gain.taxBase;
    targetCounty.registeredPop = Math.max(0, targetCounty.registeredPop ?? 0) + gain.registeredPop;
    targetCounty.manUnrest = Math.min(100, (targetCounty.manUnrest ?? 0) + 30);
    targetCounty.morale = Math.max(0, targetCounty.morale - 5);
    targetCounty.security = Math.max(0, targetCounty.security - 4);
    targetCounty.hiddenLandRate = Math.min(0.55, targetCounty.hiddenLandRate + 0.02);
  }
  const countyName = targetCounty?.name ?? '附近州县';
  state.legacy.gaituguiliuSuccesses += 1;
  state.legacy.notableAchievements.push(
    `${state.emperor.eraName}${formatYear(state.year)}平${zone.name}，峒民编入${countyName}户籍`,
  );
  pushChronicle(
    state, '军务',
    `平定${zone.name}并推行改土归流，废峒酋、编户入${countyName}，由本县知县安辑。峒民初附，怨恨未消，入籍人丁增益较著、田赋略增而治安稍降。`,
    true,
  );
  const pacifiedNow = markNanmanPacifiedIfReady(state);
  return { countyName, pacifiedNow };
}

/** 选一处最可能被南蛮出劫的南方前沿州府（不暴露精确概率）。 */
export function getNanmanRaidTarget(state: GameState): { pf: PrefectureData; daoId: DaoId } | null {
  const nanman = state.frontiers.nanman;
  if (!nanman) return null;
  let best: { pf: PrefectureData; daoId: DaoId; score: number } | null = null;
  for (const pf of Object.values(state.prefectures)) {
    if (pf.occupiedBy) continue;
    // 只取南方诸道（与 invasionAllowedDao 的 nanman 集合一致）
    if (!['taining', 'chengping', 'xuanhe', 'qinglan'].includes(pf.daoId)) continue;
    const dao = state.daos[pf.daoId as DaoId];
    if (!dao) continue;
    const score = (dao.fortification ?? 60) * -0.3 + (dao.armyMorale ?? 60) * -0.2 + (pf.stationedTroops ?? 0) / 2000;
    if (!best || score > best.score) best = { pf, daoId: pf.daoId as DaoId, score };
  }
  return best ? { pf: best.pf, daoId: best.daoId } : null;
}

/**
 * 南蛮出劫（替代攻城）：不写 occupiedBy、不撤官、不停税。
 * 损数县民心治安、增流民隐田、本道兵士气略损、边民丁口小损；记仇值涨。
 * 调用方保证每季只掷一次 rng（与原 fallChance 判定同次数）。
 */
export function raidByNanman(state: GameState, pfId: string, success: boolean, rng: SeededRng): { severe: boolean; note: string } {
  const pf = state.prefectures[pfId];
  if (!pf) return { severe: false, note: '' };
  const dao = state.daos[pf.daoId as DaoId];
  const nanman = state.frontiers.nanman;

  if (!success) {
    // 镇军截击：本道镇军平日即可御小股山寇，不惊动朝廷
    if (dao) dao.armyMorale = clamp(dao.armyMorale + 2, 10, 100);
    return { severe: false, note: `${pf.name}山峒出劫，被本道镇军截回，边民惊扰有限。` };
  }

  // 劫掠得逞：数县受祸，但不失地
  const severity = nanman && (nanman.pressure >= NANMAN_CRISIS_PRESSURE || nanman.threatLevel >= NANMAN_CRISIS_THREAT);
  Object.values(state.counties).forEach((c) => {
    if (c.prefectureId !== pfId) return;
    c.morale = clamp(c.morale - 7, 5, 100);
    c.security = clamp(c.security - 9, 5, 100);
    c.refugees += 12;
    c.hiddenLandRate = clamp(c.hiddenLandRate + 0.02, 0, 0.6);
    const pop = c.registeredPop ?? Math.round(c.taxBase * 12);
    c.registeredPop = Math.max(0, Math.round(pop * 0.985));
  });
  if (dao) dao.armyMorale = clamp(dao.armyMorale - 4, 10, 100);
  if (nanman) nanman.pressure = clamp(nanman.pressure + (severity ? 4 : 2), 0, 100);
  if (state.diplomacy?.nanman) {
    state.diplomacy.nanman.grudge = clamp(state.diplomacy.nanman.grudge + 3, 0, 100);
  }
  const note = severity
    ? `南蛮大股出劫${pf.name}，掠财伤民、寨堡戒严（未失地）。`
    : `南蛮小股出劫${pf.name}边境，本道镇军截击不及，边民被掠（未失地）。`;
  pushChronicle(state, '军务', note);
  return { severe: Boolean(severity), note };
}

export function hasPendingNanmanCrisis(state: GameState): boolean {
  return state.memorials.some((m) => !m.resolved && m.eventTemplateId === NANMAN_CRISIS_ID);
}

/** 势力够大才需跨道调兵、才上折；平时本道镇军自行镇压，不惊动圣听 */
export function nanmanCrisisNeeded(state: GameState): boolean {
  const nanman = state.frontiers.nanman;
  if (!nanman) return false;
  // 南疆悉平：四峒编户后不再上镇抚折，压力自然回落
  if (isNanmanPacified(state)) return false;
  // 势力够大的两种口径：压力累积≥60，或威胁已≥3阶；任一成立即需跨道调兵请旨。
  return nanman.pressure >= NANMAN_CRISIS_PRESSURE || nanman.threatLevel >= NANMAN_CRISIS_THREAT;
}

/** 季末/枢密院共用：生成一封南蛮镇抚折；不掷新 rng，固定种子可复现。 */
export function maybeGenerateNanmanCrisis(state: GameState, force = false): { memorial: Memorial; notice: string } | null {
  if (!nanmanCrisisNeeded(state)) return null;
  if (hasPendingNanmanCrisis(state)) return null;
  const lastTurn = state.nanmanPacificationLastTurn ?? -999;
  if (!force && state.turn - lastTurn < NANMAN_CRISIS_COOLDOWN) return null;

  const target = getNanmanRaidTarget(state);
  const daoId = target?.daoId ?? 'taining';
  const dao = state.daos[daoId];
  const daoName = dao?.name ?? '南方诸道';
  const pfName = target?.pf.name ?? '边地';
  const nanman = state.frontiers.nanman;

  state.nanmanRaidAlert = { daoId, prefId: target?.pf.id, turn: state.turn, severe: true };
  state.nanmanPacificationLastTurn = state.turn;

  const built = NANMAN_CRISIS_TEMPLATE.build(state, new SeededRng(state.rngSeed), undefined, daoId);
  const memorial: Memorial = {
    id: `mem_nanman_${state.turn}_${daoId}`,
    turn: state.turn,
    kind: 'court_event',
    title: built.title,
    senderName: NANMAN_CRISIS_TEMPLATE.fallbackSender,
    senderOffice: NANMAN_CRISIS_TEMPLATE.fallbackOffice,
    senderFaction: NANMAN_CRISIS_TEMPLATE.defaultFaction,
    body: built.body,
    resolved: false,
    urgent: true,
    daoId,
    eventTemplateId: NANMAN_CRISIS_ID,
    choices: built.choices,
  };
  const notice = `急递：南蛮${nanman?.name ?? ''}势张，${daoName}${pfName}连遭出劫，请旨镇抚。`;
  return { memorial, notice };
}

export interface NanmanOutcomeResult {
  tier: 'great' | 'mixed' | 'bad';
  note: string;
  chronicle?: string;
  notable?: boolean;
}

/** 镇抚四途：本道镇军清剿 / 筑寨守御 / 招抚 / 跨道调兵（仅大势时给出）。 */
export function resolveNanmanCrisis(
  state: GameState,
  rng: SeededRng,
  choiceId: string,
  daoId: DaoId,
  minister: Official | undefined,
): NanmanOutcomeResult {
  const dao = state.daos[daoId] ?? state.daos.taining;
  const daoName = dao?.name ?? '南方诸道';
  const nanman = state.frontiers.nanman;
  const military = minister?.military ?? 62;
  const admin = minister?.admin ?? 64;
  const corrupt = minister?.corruption ?? 35;
  const pressure = nanman?.pressure ?? 50;
  const reduce = (n: number) => { if (nanman) nanman.pressure = clamp(nanman.pressure - n, 0, 100); };

  const finish = (tier: NanmanOutcomeResult['tier'], note: string, chronicle: string, notable = false): NanmanOutcomeResult => {
    if (isNanmanPacified(state) || (nanman && nanman.pressure < NANMAN_CRISIS_PRESSURE && nanman.threatLevel < NANMAN_CRISIS_THREAT)) {
      delete state.nanmanRaidAlert;
    }
    // 编年由上层按返回的 chronicle 统一记一次，此处不再重复推入
    return { tier, note, chronicle, notable };
  };

  if (choiceId === 'local_quell') {
    // 本道镇军清剿：镇军本职，不虚京畿，胜算受士气与主官影响
    const chance = clamp(0.6 + (military - 70) * 0.002 - (corrupt - 35) * 0.001 - (pressure >= 70 ? 0.1 : 0), 0.35, 0.85);
    if (rng.chance(chance)) {
      reduce(14);
      if (dao) dao.armyMorale = clamp(dao.armyMorale - 4, 10, 100);
      return finish('mixed', `【平妥】${daoName}镇军入山清剿，焚其峒寨，南蛮势稍挫。`, `调${daoName}镇军清剿南蛮山峒，斩获颇众。`);
    }
    if (nanman) nanman.pressure = clamp(nanman.pressure + 6, 0, 100);
    if (dao) dao.armyMorale = clamp(dao.armyMorale - 7, 10, 100);
    return finish('bad', `【受挫】${daoName}镇军不谙山战，为蛮众所挫，出劫愈频。`, `${daoName}镇军剿蛮失利，山峒势张。`);
  }

  if (choiceId === 'fortify') {
    // 筑寨守御：本道工程，耗银由选项 costSilver 扣；稳守但缓
    reduce(8);
    if (dao) dao.fortification = clamp((dao.fortification ?? 60) + 6, 0, 100);
    return finish('mixed', `【平妥】${daoName}增筑寨堡、严守望帮，南蛮无隙可乘，势渐衰。`, `${daoName}筑寨守御，边民稍安。`);
  }

  if (choiceId === 'pacify') {
    // 招抚：给予土贡互市，降记仇但势力回落慢
    const chance = clamp(0.55 + (admin - 70) * 0.002 - (corrupt - 35) * 0.001, 0.32, 0.82);
    if (rng.chance(chance)) {
      reduce(11);
      if (state.diplomacy?.nanman) {
        state.diplomacy.nanman.grudge = clamp(state.diplomacy.nanman.grudge - 12, 0, 100);
        state.diplomacy.nanman.covenant = clamp(state.diplomacy.nanman.covenant + 10, 0, state.diplomacy.nanman.covenantCeiling);
      }
      return finish('great', `【上佳】遣使招抚诸峒，谕以土贡互市之利，蛮酋敛众归峒。`, `招抚南蛮诸峒，边衅暂息。`);
    }
    if (nanman) nanman.pressure = clamp(nanman.pressure + 5, 0, 100);
    return finish('bad', `【受挫】蛮酋不受抚，反以我示弱，劫掠转甚。`, `招抚南蛮不成，诸峒益骄。`);
  }

  if (choiceId === 'gaituguiliu') {
    // 编户入籍：按折子所属道优先定位一处未平峒寨，一次一峒；道内无峒则退回全局。
    const zones = NANMAN_ZONE_IDS
      .map((id) => state.frontierZones[id])
      .filter((z) => Boolean(z && z.factionId === 'nanman' && z.status === 'hostile'));
    const zone = zones.find((z) => z.linkedDaoId === daoId) ?? zones[0];
    if (!zone) {
      return finish('mixed', '【无峒可改】南疆诸峒皆已编户入籍，无复可改。', '南疆诸峒已尽归版图。');
    }
    const chance = clamp(0.62 + (admin - 70) * 0.002 - (corrupt - 35) * 0.001 - (pressure >= 80 ? 0.08 : 0), 0.35, 0.85);
    if (rng.chance(chance)) {
      const { countyName, pacifiedNow } = gaituguiliuZone(state, zone);
      // 编年已由 gaituguiliuZone（含南疆悉平）统一记入，此处不再另记一条
      return finish(
        'great',
        `【上佳】废${zone.name}峒酋、峒民编入${countyName}户籍${pacifiedNow ? '，南疆四峒悉平' : ''}。`,
        '',
        true,
      );
    }
    if (nanman) nanman.pressure = clamp(nanman.pressure + 8, 0, 100);
    if (state.diplomacy?.nanman) state.diplomacy.nanman.grudge = clamp(state.diplomacy.nanman.grudge + 5, 0, 100);
    return finish('bad', `【受挫】${zone.name}峒酋不服改编，聚众抗拒，只得暂缓。`, `编户${zone.name}受阻，峒酋聚众抗拒。`);
  }

  // cross_dao：跨道调兵大举镇压——势力大时才给出，代价高、胜算高
  const chance = clamp(0.75 + (military - 70) * 0.002 - (corrupt - 35) * 0.001 - (pressure >= 80 ? 0.08 : 0), 0.5, 0.92);
  if (rng.chance(chance)) {
    reduce(24);
    if (state.diplomacy?.nanman) state.diplomacy.nanman.grudge = clamp(state.diplomacy.nanman.grudge + 15, 0, 100);
    return finish('great', `【上佳】奉旨跨道调兵，诸军合击破其连峒，南蛮远遁，边地肃清。`, `跨道调兵大举镇压南蛮，连峒尽破。`, true);
  }
  if (nanman) nanman.pressure = clamp(nanman.pressure + 8, 0, 100);
  if (dao) dao.armyMorale = clamp(dao.armyMorale - 6, 10, 100);
  return finish('bad', `【受挫】跨道远征不利，山路艰险、粮运不继，蛮势愈炽。`, `跨道征蛮失利，诸峒势大。`);
}

/** 供 courtEvents.allEventTemplates 收录，走 resolveCourtEventMemorial 通用分发 */
export const NANMAN_CRISIS_TEMPLATE = {
  id: NANMAN_CRISIS_ID,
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
    const dao = state.daos[daoId] ?? state.daos.taining;
    const daoName = dao?.name ?? '南方诸道';
    const nanman = state.frontiers.nanman;
    const big = Boolean(nanman && (nanman.pressure >= 80 || nanman.threatLevel >= 4));
    // 大势时追加「废峒酋编户」选项，不打开枢密院出征也能一峒一峒根治
    const hasHostileZones = NANMAN_ZONE_IDS.some((id) => {
      const z = state.frontierZones[id];
      return Boolean(z && z.factionId === 'nanman' && z.status === 'hostile');
    });
    const choices: MemorialChoice[] = [
      { id: 'local_quell', label: `调${daoName}本道镇军入山清剿`, costEnergy: 1, costSilver: 36000, hint: '镇军本职、不虚京畿；山战胜算稍低', style: 'secondary' },
      { id: 'fortify', label: '增筑寨堡、严守观望', costEnergy: 1, costSilver: 24000, hint: '耗银稳守，敌势渐衰而不结深仇', style: 'primary' },
      { id: 'pacify', label: '招抚诸峒、许土贡互市', costEnergy: 1, costSilver: 18000, hint: '结好诸峒、减其怨，然见效缓', style: 'secondary' },
    ];
    if (big) {
      choices.push({ id: 'cross_dao', label: '跨道调兵大举镇压', costEnergy: 1, costSilver: 96000, hint: '势大非一道可制，诸军合击胜算高、耗银巨且结怨深', style: 'danger' });
      if (hasHostileZones) {
        choices.push({ id: 'gaituguiliu', label: '废峒酋、编户入籍（根治一峒）', costEnergy: 1, costSilver: 80000, hint: '一次改编一峒、见效慢，可永绝后患，不结新怨', style: 'primary' });
      }
    }
    return {
      title: `${daoName}南蛮镇抚急折`,
      body:
        `臣谨奏：南蛮诸峒连岁出劫${daoName}边地，掠财伤民、寨堡戒严。蛮为山居之众，` +
        `无攻城拔邑之能，然散入溪峒，逐捕为难。今其势${big ? '大，非一道镇军可制' : '渐张'}，` +
        `本道镇军尚能截击小股，若势大则需邻道协剿。伏请圣裁：调本道镇军清剿、筑寨固守、招抚诸峒` +
        `${big ? '，或跨道调兵大举镇压' : ''}${big && hasHostileZones ? '，或废峒酋、编户入籍以绝后患' : ''}。`,
      choices,
    };
  },
  resolve: resolveNanmanCrisis,
};
