// ===== 《御衡》V1.4：州府级失守 / 治所迁移 / 收复 拉锯系统 =====
// 规则（用户 确认）：
// 所有州府按“府一级”逐步失守，不按道；只有京兆府失守才触发异族灭国。
// 异族只能沿地图接壤逐府推进，不得越过接壤州府直取腹地。
// 治所府失守但本道仍有未失守州府 → 治所临时迁移，发急递奏折（advisory，仅告知）
//   收复原治府后治所回归初始府。
// 威胁≥2阶起，每季对前沿州府做一次攻防判定；守不住才失守。
// 收复：主动出兵收复 + 击溃至低阶时失地逐季自动回归。
// 失守州府：停税、兵权失、官员撤离；收复后恢复。

import {
  CountyData,
  DaoId,
  FactionId,
  FrontierFactionId,
  FrontierZone,
  FrontierSiege,
  GameState,
  Memorial,
  SiegeWear,
} from '../types/game';
import {
  INVASION_ENTRY_PREFECTURES,
  NANMAN_FORBIDDEN_PREFECTURES,
  PREFECTURE_ADJACENCY,
} from '../data/prefectureAdjacency';
import { SeededRng } from './rng';
import { ECONOMY_SCALE } from './economyScale';
import { getDifficultyConfig } from './difficulty';
import { GUARD_MIN_TROOPS } from './imperialGuardSystem';
import { addTaggedChronicle } from './eventTag';
import { addWarFallow, warFallowLabel, WAR_FALLOW_ON_FALL, WAR_FALLOW_SIEGE } from './warFallowSystem';
import { isNanmanPacified, raidByNanman } from './nanmanResponse';
import {
  fortWardenDaoBonus, prefectureMilitaryDaoFactor,
} from './officeDutySystem';
import { registerVacancy } from './nominationSystem';
import { vacateCountySeat } from './countySeatSync';
import { applySiegeCasualty } from './siegeCasualty';
import {
  isGreatWallGateOpen,
  isGreatWallPassHeld,
  isGreatWallStructurallyComplete,
  isPrefectureShieldedByGreatWall,
  greatWallDefenseBonus,
  loseGreatWallPass,
  recoverGreatWallPass,
} from './greatWallSystem';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// ===== 平衡补丁 A2：京兆围城缓冲 =====
// A档（杠杆三）：缓冲 3→5 季，给玩家更充分的决战/缓兵/死守窗口。
// 复用已有 doomTurns 作围城倒计时：京兆成为前沿后每季 +1，未达 5 季不得失守
// 首次围城发一封急折让玩家决断。围城解除则清零；京兆已失时保留计数供三公危难起复。
export const CAPITAL_SIEGE_TURNS_REQUIRED = 5;

// ===== 难度曲线 A 档（杠杆二）：每道失守冷却 =====
// 同一道 3 季内最多失守一府，截断「失守→本道兵损士气崩→更易失守」的螺旋。
// 冷却判定放在攻城掷骰成功之后，仍消耗同一颗随机数，保持 RNG 序列零漂移。
export const DAO_FALL_COOLDOWN_TURNS = 3;

/** 该道是否处于失守冷却（最近一次失守在 3 季内） */
export function isDaoInFallCooldown(state: GameState, daoId: string): boolean {
  const last = state.lastPrefectureFallTurnByDao?.[daoId];
  return last !== undefined && state.turn - last < DAO_FALL_COOLDOWN_TURNS;
}

/** 本地编年写入：与 simulation.addChronicle 同形，避免反向依赖造成循环引用 */
function pushChronicle(
  state: GameState,
  category: import('../types/game').HistoricalRecord['category'],
  summary: string,
  notable = false,
): void {
  state.chronicle.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category,
    summary,
    notable,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/** 京兆当前被哪一支异族围困（前沿且未失守）；北狄/西戎可犯京畿，南蛮不可 */
export function capitalSiegeFaction(state: GameState): FrontierFactionId | null {
  if (state.prefectures.pf_jingzhao?.occupiedBy) return null;
  for (const fid of ['beidi', 'xirong'] as FrontierFactionId[]) {
    if (isFrontlineFor(state, 'pf_jingzhao', fid)) return fid;
  }
  return null;
}

/** 围城倒计时是否已满，满后才允许京兆失守 */
export function canCapitalFall(state: GameState): boolean {
  return (state.doomTurns ?? 0) >= CAPITAL_SIEGE_TURNS_REQUIRED;
}

/** 京兆被围时的紧急急折：三选一，全部在 resolveMemorial 的 crisis_event 分支结算 */
function issueCapitalSiegeMemorial(state: GameState, fid: FrontierFactionId): void {
  if (state.memorials.some((m) => !m.resolved && m.eventTemplateId === 'capital_siege')) return;
  const front = state.frontiers[fid];
  state.memorials.unshift({
    id: `mem_capital_siege_${state.turn}`,
    turn: state.turn,
    kind: 'crisis_event',
    title: '【京兆被围】急请决胜之策',
    senderName: '京兆留守',
    senderOffice: '京兆府',
    senderFaction: fid === 'beidi' ? 'xungui' : 'shijia',
    crisisFaction: fid === 'beidi' ? 'xungui' : 'shijia',
    eventTemplateId: 'capital_siege',
    zoneId: fid,
    urgent: true,
    body: `${front?.name ?? '敌骑'}已进逼京兆府，四郊烽火，城中粮储仅支数月。京兆为宗庙社稷所在，围城期间尚能凭城固守，然久困必危。请即定调兵、缓兵或死守之策。`,
    resolved: false,
    choices: [
      { id: 'capital_rally_guard', label: '调殿前司禁军入京守御', costEnergy: 1, costSilver: 40000, hint: '禁军北上，京畿城防与士气大振，敌势稍挫', style: 'primary' },
      { id: 'capital_appease_envoy', label: '遣使赍金吊缓兵', costEnergy: 1, costSilver: 60000, hint: '敌势显著回落，邦交稍睦，但金帛资敌', style: 'secondary' },
      { id: 'capital_hold_firm', label: '谕令死守，不动禁军', costEnergy: 1, hint: '不耗库银，城防略固，民间转输致怨望微升', style: 'danger' },
    ],
  });
}

/** 每季围城推进：首次围城发急折，满 3 季后允许失守；解围则清零 */
export function advanceCapitalSiege(state: GameState, fid: FrontierFactionId | null): void {
  if (capitalHasFallen(state)) {
    state.doomTurns = Math.max(state.doomTurns ?? 0, CAPITAL_SIEGE_TURNS_REQUIRED);
    return;
  }
  if (!fid) {
    if ((state.doomTurns ?? 0) > 0) {
      const total = state.capitalSiegeWear;
      state.doomTurns = 0;
      state.capitalSiegeWearFactor = 1;
      pushChronicle(state, '军务', `京兆之围已解，城守转危为安${total ? `；围城期间${formatSiegeWear(total)}，丁口须数年乃复` : ''}。`);
    }
    return;
  }
  const before = state.doomTurns ?? 0;
  state.doomTurns = before + 1;
  const tier: SiegeWearTier = state.doomTurns >= 3 ? '猛攻' : '相持';
  const wearDelta = applySiegeWear(state, {
    prefIds: ['pf_jingzhao'],
    daoId: 'jingji',
    tier,
    factor: state.capitalSiegeWearFactor,
    wear: state.capitalSiegeWear ?? (state.capitalSiegeWear = emptySiegeWear()),
  });
  // 京兆围城同样累积守城战殁风险；京兆无 FrontierSiege 对象，用 state 专用台账。
  applySiegeCasualty(state, {
    prefId: 'pf_jingzhao', prefName: '京兆府', tier,
    ledger: state.capitalCasualtyRisk ?? (state.capitalCasualtyRisk = {}),
    siegeId: 'capital_jingzhao',
  });
  if (before === 0) {
    pushChronicle(state, '军务', `${state.frontiers[fid]?.name ?? '敌'}进逼京兆府，京师戒严，围城开始；本季战乱：${formatSiegeWear(wearDelta)}。`, true);
    issueCapitalSiegeMemorial(state, fid);
  } else {
    pushChronicle(state, '军务', `京兆围城第 ${state.doomTurns} 季（${tier}）：${formatSiegeWear(wearDelta)}。`);
  }
}

/** 京兆急折三途裁决；由 simulation.ts 的 crisis_event 分支调用 */
export function resolveCapitalSiegeChoice(state: GameState, choiceId: string, fid: FrontierFactionId): string {
  const dao = state.daos.jingji;
  const front = state.frontiers[fid];
  if (choiceId === 'capital_rally_guard') {
    const guard = state.imperialGuard;
    if (guard) guard.troops = Math.max(GUARD_MIN_TROOPS, guard.troops - 800);
    if (dao) {
      // A档（杠杆三）：急折守御效果增强（城防+10、士气+12、敌势-16）
      dao.fortification = clamp(dao.fortification + 10, 0, 100);
      dao.armyMorale = clamp(dao.armyMorale + 12, 0, 100);
    }
    if (front) front.pressure = clamp(front.pressure - 16, 0, 100);
    state.capitalSiegeWearFactor = Math.min(state.capitalSiegeWearFactor ?? 1, 0.9);
    const note = '朱批：殿前司禁军星夜入京，京兆城守大固，敌锋稍挫。';
    pushChronicle(state, '军务', note, true);
    return note;
  }
  if (choiceId === 'capital_appease_envoy') {
    // A档：缓兵敌势压制 -20→-26，邦交 +8→+10
    if (front) front.pressure = clamp(front.pressure - 26, 0, 100);
    const dip = state.diplomacy?.[fid];
    if (dip) dip.covenant = clamp(dip.covenant + 10, 0, 100);
    state.capitalSiegeWearFactor = Math.min(state.capitalSiegeWearFactor ?? 1, 0.75);
    const note = '朱批：遣使赍金帛赴营缓兵，敌势暂抑，邦交稍睦。';
    pushChronicle(state, '外交', note);
    return note;
  }
  const note = '朱批：谕京兆固守待援，不动禁军；民间转输稍苦，怨望微升。';
  state.capitalSiegeWearFactor = 1.25;
  if (dao) {
    // A档：死守城防 +5→+8、士气 +6→+9（代价叛乱 +2 不变）
    dao.fortification = clamp(dao.fortification + 8, 0, 100);
    dao.armyMorale = clamp(dao.armyMorale + 9, 0, 100);
  }
  state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
  pushChronicle(state, '军务', note);
  return note;
}

// --------- 查询帮助 ----------

export function isPrefectureOccupied(state: GameState, pfId: string): boolean {
  const pf = state.prefectures[pfId];
  return !!pf && !!pf.occupiedBy;
}

/** 该县所属州府是否失守（税赋/兵权判定用） */
export function isCountyInOccupiedPrefecture(state: GameState, countyId: string): boolean {
  const c = state.counties[countyId];
  if (!c) return false;
  return isPrefectureOccupied(state, c.prefectureId);
}

/**
 * 西戎夺隘：三隘横亘于宣威军、威远军之前，西戎不与二军直接接壤。
 * 三隘失守当季为反应窗口，下一季起二军才暴露为西戎前沿。
 */
export const XIRONG_PASS_GATE_PREFECTURES: readonly string[] = ['pf_xuanwei', 'pf_weiyuan'];

/** 三隘失守且已过反应窗口（旧档无 passLostTurn 时按已过窗口处理，避免永久卡死） */
export function isXirongPassGateOpen(state: GameState): boolean {
  const z = state.frontierZones.xr_passes;
  if (!z || z.status !== 'hostile') return false;
  if (z.passLostTurn === undefined) return true;
  return state.turn > z.passLostTurn;
}

/** 三隘是否仍在我手：pacified（原始防线）/ raided（击溃暂安）/ jimi / annexed 皆算在手 */
export function isXirongPassHeld(state: GameState): boolean {
  const z = state.frontierZones.xr_passes;
  // 异常旧档无此据点：按在手处理，绝不因此误开西戎前沿
  return !z || z.status !== 'hostile';
}

/**
 * 北境玄朔关：四段长城合拢前，镇戎/安朔/怀朔三寨照旧当敌
 * 合拢且关隘在手时三寨退出前沿，北狄只剩玄朔关一路；关陷过反应窗口后三寨复开放。
 */
export const BEIDI_WALL_GATE_PREFECTURES: readonly string[] = ['pf_zhenrong', 'pf_anshuo', 'pf_huaishuo'];

export function isBeidiWallGateClosed(state: GameState): boolean {
  return isGreatWallStructurallyComplete(state) && isGreatWallPassHeld(state) && !isGreatWallGateOpen(state);
}

/** 某州府当前是否为异族可进攻的前沿：与任一“敌控州府/据点”接壤，且自身未失守 */
export function isFrontlineFor(state: GameState, pfId: string, faction: FrontierFactionId): boolean {
  const pf = state.prefectures[pfId];
  if (!pf || pf.occupiedBy) return false;
  if (faction === 'nanman' && NANMAN_FORBIDDEN_PREFECTURES.includes(pfId)) return false;
  // 战区收窄：北狄自朔方南下只入京畿北缘，西戎自瀚宁东进只入京畿西缘
  // 南蛮限于四峒所在的泰宁/承平/宣和（宣和仅泰州开放）；不得跨战区旁溢到内地或他族入口道。
  const allowedDao = invasionAllowedDao(faction, pf.daoId as DaoId);
  if (!allowedDao) return false;

  // B：西戎不直接接壤宣威/威远；须三隘失守并过反应窗口后才暴露二军。
  if (faction === 'xirong' && XIRONG_PASS_GATE_PREFECTURES.includes(pfId)) {
    return isXirongPassGateOpen(state);
  }
  // 北狄三寨：对应段长城未筑时直当敌锋；该段长城建成且未破口后阻断正面接壤南犯（仅若邻府失陷敌已入塞方从侧翼受攻）。
  if (faction === 'beidi' && BEIDI_WALL_GATE_PREFECTURES.includes(pfId)) {
    if (!isPrefectureShieldedByGreatWall(state, pfId)) return true;
    const neighbors = PREFECTURE_ADJACENCY[pfId] ?? [];
    return neighbors.some((n) => state.prefectures[n]?.occupiedBy === faction);
  }

  const entry = INVASION_ENTRY_PREFECTURES[faction];
  if (entry.includes(pfId)) return true; // 登陆点常为前沿

  // 与任一已被该异族占领的州府接壤 → 前沿
  const neighbors = PREFECTURE_ADJACENCY[pfId] ?? [];
  return neighbors.some((n) => state.prefectures[n]?.occupiedBy === faction);
}

/**
 * 异族可进犯的道（防止跨战区乱打）。
 * 收窄：仅保留「起兵道 + 正面推进方向的一道路廊」
 * 北狄不再越界打瀚宁/青澜/承平，西戎不再越界打朔方/承平/宣和
 * 南蛮保留泰宁/承平，并因白夷峒在宣和道泰州而开放宣和（怀川/宁州仍由禁犯名单拦住）。
 */
function invasionAllowedDao(faction: FrontierFactionId, daoId: DaoId): boolean {
  if (faction === 'beidi') {
    return ['shuofang', 'jingji'].includes(daoId);
  }
  if (faction === 'xirong') {
    return ['hanning', 'jingji'].includes(daoId);
  }
  // 南蛮：四峒所在的泰宁、承平、宣和三道；不含京畿及北方诸道
  return ['taining', 'chengping', 'xuanhe'].includes(daoId);
}

export function occupiedPrefectures(state: GameState, faction?: FrontierFactionId): string[] {
  return Object.values(state.prefectures)
    .filter((p) => p.occupiedBy && (!faction || p.occupiedBy === faction))
    .map((p) => p.id);
}

// --------- 失守结算 ----------

/** 州府失守：标记占领、停税已由税赋层读取本字段实现，裁撤守官、损兵、移民心，视情况迁治所 */
function fallPrefecture(state: GameState, pfId: string, faction: FrontierFactionId): void {
  const pf = state.prefectures[pfId];
  if (!pf || pf.occupiedBy) return;
  pf.occupiedBy = faction;
  pf.occupiedTurn = state.turn;

  // 失地即事实交战——异族攻陷州府，朝廷自动进入 war 状态
  // 玩家可径征伐收复失地，不受"主动启衅须廷议"门槛限制（自卫，非启衅）。
  // 同时记仇 +12、压迫 +8：挨打累积后续背盟/宣战的理由与边患压力
  // 避免"敌能占地、我只能被动挨打且永无宣战理由"的单向锁死。
  const warRel = state.diplomacy?.[faction];
  if (warRel) {
    if (warRel.warState !== 'war') {
      warRel.warState = 'war';
      warRel.warStartTurn = state.turn;
    }
    // B：挨打累积宣战理由保留，但增量按失守次数递减——初犯 +12，累次失守逐级减半（最低 +3）
    // 截断「越失守越激怒→越被攻」的正反馈；宣战理由仍可累积，只是不再雪崩。
    const lostSoFar = state.legacy.prefecturesLostTimes ?? 0;
    const escalate = Math.max(3, Math.round(12 / (1 + lostSoFar * 0.5)));
    warRel.grudge = clamp((warRel.grudge ?? 0) + escalate, 0, 100);
  }
  const warFront = state.frontiers[faction];
  if (warFront) {
    const lostSoFar = state.legacy.prefecturesLostTimes ?? 0;
    const pressureBump = Math.max(2, Math.round(8 / (1 + lostSoFar * 0.5)));
    warFront.pressure = clamp(warFront.pressure + pressureBump, 0, 100);
  }

  const dao = state.daos[pf.daoId as DaoId];
  if (dao) {
    // 兵权失：该府驻军折损、士气受挫（A档：衰减减半，截断失守螺旋）
    dao.troops = Math.max(4000, Math.round(dao.troops * 0.93));
    dao.armyMorale = clamp(dao.armyMorale - 4, 10, 100);
  }

  // A档：记录本道失守季，供「同道 3 季内最多失守一府」冷却判定
  if (!state.lastPrefectureFallTurnByDao) state.lastPrefectureFallTurnByDao = {};
  state.lastPrefectureFallTurnByDao[pf.daoId] = state.turn;

  // 所属县：民心重挫、流民四散、在册丁口折损（赋税在税赋层按 occupiedBy 停收）
  Object.values(state.counties).forEach((c) => {
    if (c.prefectureId !== pfId) return;
    c.morale = clamp(c.morale - 14, 5, 100);
    c.security = clamp(c.security - 16, 5, 100);
    c.refugees += 24;
    c.hiddenLandRate = clamp(c.hiddenLandRate + 0.05, 0, 0.6);
    // 田册不骤减，但兵燹抛荒——荒芜率上升，收复后逐年复垦（田赋按 1−荒芜率 折算）
    addWarFallow(c, WAR_FALLOW_ON_FALL);
    // 失守减丁 5%：田册不因兵祸骤减，损失的是在册丁口与当期收不成赋的田亩
    const pop = c.registeredPop ?? Math.round(c.taxBase * 12);
    c.registeredPop = Math.max(0, Math.round(pop * 0.95));
  });

  // 官员撤离：知府/知州、兵马官去任（后由吏部补选另行处理）
  if (pf.governorOfficeId && state.localOffices[pf.governorOfficeId]) {
    const govId = state.localOffices[pf.governorOfficeId].holderId;
    state.localOffices[pf.governorOfficeId].holderId = null;
    if (govId && state.officials[govId]) {
      state.officials[govId].officeId = null;
      state.officials[govId].officeLabel = '避乱离职';
    }
  }
  if (state.localOffices[pf.militaryOfficeId]) {
    const milId = state.localOffices[pf.militaryOfficeId].holderId;
    state.localOffices[pf.militaryOfficeId].holderId = null;
    if (milId && state.officials[milId]) {
      state.officials[milId].officeId = null;
      state.officials[milId].officeLabel = '失守解任';
    }
  }
  // 按察御史随府州失守一并离任，避免敌占期间仍挂名监察本府
  const censorOfficeId = pf.censorOfficeId ?? `pf:${pfId}:censor`;
  if (state.localOffices[censorOfficeId]) {
    const censorId = state.localOffices[censorOfficeId].holderId;
    state.localOffices[censorOfficeId].holderId = null;
    if (censorId && state.officials[censorId]) {
      state.officials[censorId].officeId = null;
      state.officials[censorId].officeLabel = '避乱离职';
    }
  }
  // 属县官（知县/寨主/堡监押、县尉）随府州失守一律撤任，并清县署平铺字段，防敌占期间出现僵尸官
  const pfCountyIds = new Set(
    Object.values(state.counties).filter((c) => c.prefectureId === pfId).map((c) => c.id),
  );
  Object.values(state.officials).forEach((off) => {
    const oid = off.officeId;
    if (!oid || !oid.startsWith('county:')) return;
    const cid = oid.slice(7).split(':')[0];
    if (!pfCountyIds.has(cid)) return;
    vacateCountySeat(state, off, 'transfer');
    off.officeId = null;
    off.officeLabel = oid.endsWith(':marshal') ? '失守解任' : '避乱离职';
  });
  Object.values(state.counties).forEach((c) => {
    if (c.prefectureId !== pfId) return;
    // 兜底清平铺字段：旧档县官无实体档案时同样不留幽灵在任；敌占期不计县缺，收复后重新登记
    c.magistrateId = null;
    c.magistrateOfficialId = undefined;
    c.magistrateName = null;
    c.magistrateFaction = null;
    c.magistrateTenure = 0;
    c.magistratePersonality = undefined;
    c.marshalId = null;
    c.marshalOfficialId = undefined;
    c.marshalName = null;
    c.marshalFaction = null;
    c.marshalMilitary = 0;
    c.marshalCorruption = 0;
    c.marshalTenure = 0;
    c.vacantSeasons = 0;
  });

  state.legacy.prefecturesLostTimes = (state.legacy.prefecturesLostTimes ?? 0) + 1;

  const factionName = state.frontiers[faction]?.name ?? '异族';
  addInfoMemorial(
    state,
    'prefecture_lost',
    `【边报】${pf.name}失守`,
    '边关守臣',
    `${factionName}攻陷${pf.name}。守将弃城，官吏避乱四散，赋税钱粮自此不复入朝廷之册。`,
    `${pf.name}已失守，钱粮不入朝廷之册；可自接壤州府出兵收复。`,
  );

  // 京兆府失守 → 记录亡国触发标记（结局判定在 STEP J 读取）
  if (pfId === 'pf_jingzhao') {
    state.legacy.capitalEverFell = true;
  }

  // 第7项① indiscretion：边镇失守留失策史笔。
  // 注意：abandonedFrontierCount 是历史死字段（无写入点），本批不碰计数与七维，只留叙事标签。
  if (pfId !== 'pf_jingzhao') {
    addTaggedChronicle(
      state, '军务',
      `${pf.name}失守，守将弃城，边镇不保，史笔以失策记。`,
      'indiscretion',
    );
  }

  maybeRelocateSeat(state, pfId, faction);
}

/** 若失守的是治所府，且本道仍有未失守州府，则迁治所并出急递奏折 */
function maybeRelocateSeat(state: GameState, lostPfId: string, faction: FrontierFactionId): void {
  const dao = state.daos[state.prefectures[lostPfId].daoId as DaoId];
  if (!dao) return;
  const currentSeat = dao.seatPfId ?? dao.originalSeatPfId;
  if (currentSeat !== lostPfId) return;

  const candidates = Object.values(state.prefectures).filter(
    (p) => p.daoId === dao.id && !p.occupiedBy && p.id !== lostPfId,
  );
  if (candidates.length === 0) {
    // 本道全失：治所无处可迁，仅记流亡
    return;
  }
  // 迁往尚未失守、优先级：府 > 州 > 军，再取名最长者（较稳）
  const rank = (t: string) => (t === '府' ? 3 : t === '州' ? 2 : 1);
  candidates.sort((a, b) => rank(b.type) - rank(a.type) || b.name.length - a.name.length);
  const newSeat = candidates[0];
  const oldName = state.prefectures[lostPfId].name;
  dao.seatPfId = newSeat.id;

  const senderName =
    dao.expeditionOfficeId && state.localOffices[dao.expeditionOfficeId]?.holderId
      ? state.officials[state.localOffices[dao.expeditionOfficeId].holderId!]?.name ?? '经略使'
      : state.localOffices[dao.militaryOfficeId]?.holderId
      ? state.officials[state.localOffices[dao.militaryOfficeId].holderId!]?.name ?? '防御使'
      : `${dao.name}守臣`;

  addInfoMemorial(
    state,
    'seat_relocation',
    `【急递】${oldName}失守，${dao.name}治所迁移`,
    senderName,
    `${senderName}奏：${oldName}已陷于${state.frontiers[faction]?.name ?? '敌'}，原治所不可复守。今本道尚存${candidates.length}州府未失，权移治所于${newSeat.name}，收复${oldName}之后即还旧治。臣先飞章驰奏，伏乞圣鉴。`,
    `治所由${oldName}移至${newSeat.name}；收复后可迁回原治所。`,
  );
}

/** 收复州府（跨季战役胜利时亦由此落地） */
export function recoverPrefecture(state: GameState, pfId: string, byFaction?: FrontierFactionId): void {
  const pf = state.prefectures[pfId];
  if (!pf || !pf.occupiedBy) return;
  const oldFaction = pf.occupiedBy;
  pf.occupiedBy = null;
  pf.occupiedTurn = undefined;
  state.legacy.prefecturesRecoveredTimes = (state.legacy.prefecturesRecoveredTimes ?? 0) + 1;

  const dao = state.daos[pf.daoId as DaoId];
  if (dao) dao.armyMorale = clamp(dao.armyMorale + 5, 10, 100);
  let worstFallow: CountyData | undefined;
  Object.values(state.counties).forEach((c) => {
    if (c.prefectureId !== pfId) return;
    c.morale = clamp(c.morale + 8, 5, 100);
    c.refugees = Math.max(0, c.refugees - 8);
    // 兵燹荒芜率不因收复清零——田册虽归，抛荒之田须逐年招垦复业，田赋渐复。
    if ((c.warFallowRate ?? 0) > 0 && (!worstFallow || (c.warFallowRate ?? 0) > (worstFallow.warFallowRate ?? 0))) {
      worstFallow = c;
    }
  });
  if (worstFallow) {
    pushChronicle(state, '政事', `${pf.name}收复，然${warFallowLabel(worstFallow)}，田赋须待招垦渐复。`, true);
  }

  // 收复初始治所 → 治所回归
  if (dao && dao.originalSeatPfId === pfId && dao.seatPfId !== pfId) {
    dao.seatPfId = pfId;
    addInfoMemorial(
      state,
      'seat_relocation',
      `【捷报】${pf.name}收复，${dao.name}治所还旧`,
      `${dao.name}守臣`,
      `王师克复${pf.name}，本道治所自权移之所迁回${pf.name}，一切复旧制。`,
      `治所已迁回${pf.name}。`,
    );
  }
  // 失守时官员已撤离、槽位已空；不得在敌占期间补官，收复后此处把府州主官、按察御史与属县官重新登记入阙。
  const govOfficeId = pf.governorOfficeId;
  const milOfficeId = pf.militaryOfficeId;
  if (govOfficeId && state.localOffices[govOfficeId] && !state.localOffices[govOfficeId].holderId) {
    registerVacancy(state, govOfficeId, 'transfer');
  }
  if (milOfficeId && state.localOffices[milOfficeId] && !state.localOffices[milOfficeId].holderId) {
    registerVacancy(state, milOfficeId, 'transfer');
  }
  const censorOfficeId = pf.censorOfficeId ?? `pf:${pfId}:censor`;
  if (state.localOffices[censorOfficeId] && !state.localOffices[censorOfficeId].holderId) {
    registerVacancy(state, censorOfficeId, 'transfer');
  }
  // 属县：知县席重新登记缺额供县职举荐；县尉席由县尉举荐路径按空名自动识别，无须另记
  Object.values(state.counties).forEach((c) => {
    if (c.prefectureId !== pfId) return;
    if (!c.magistrateOfficialId && !c.magistrateId) {
      c.vacantSeasons = Math.max(1, c.vacantSeasons ?? 0);
    }
  });
  void oldFaction;
  void byFaction;
}

/**
 * advisory 奏折：州府失守改为未决急折——过去 resolved=true 直接归档
 * 导致顶栏红点不闪、季末不列，玩家不进奏折箱根本发现不了失守。现给一条明确处置
 * 失守必达圣听；治所迁移仍为知会折（resolved=true）。
 */
function addInfoMemorial(
  state: GameState,
  kind: 'prefecture_lost' | 'seat_relocation',
  title: string,
  senderName: string,
  body: string,
  resolutionNote: string,
): void {
  const isLoss = kind === 'prefecture_lost';
  const mem: Memorial = {
    id: `mem_${kind}_${state.turn}_${state.memorials.length + 1}`,
    turn: state.turn,
    kind,
    title,
    senderName,
    senderOffice: kind === 'seat_relocation' ? '本道守臣飞章' : '边关急递',
    senderFaction: 'xungui',
    body,
    resolved: !isLoss,
    resolutionNote,
    urgent: isLoss,
    choices: isLoss
      ? [{ id: 'ack_lost', label: '已知悉，敕沿边戒备并图收复', costEnergy: 0, hint: '朱批存档，失守之责交有司议处', style: 'primary' }]
      : [],
  };
  state.memorials.unshift(mem);
}

// --------- 每季推进 ----------

export interface OccupationSeasonReport {
  fell: string[];
  recovered: string[];
  notes: string[];
  /** A2：本季京兆是否处于围城状态（北狄/西戎） */
  capitalSiege?: FrontierFactionId;
  /** 本季各围城推进摘要 */
  sieges?: string[];
}

/** 围城攻防分阈值：≥100 城破，≤0 解围（镜像玩家出征 progressScore 0-100） */
export const SIEGE_BREACH_SCORE = 100;
export const SIEGE_ROUTE_SCORE = 0;

/**
 * 判断某州府是否为异族的"故地"——即玩家从该族占领、改名建置的新附府。
 * 新附府 id 为 `pf_new_${zoneId}`，对应 zone.status==='annexed' 且带 factionId。
 * 用于异族反攻目标优先级：先收复故地，再犯玩家本土。
 */
export function annexedOriginFaction(state: GameState, pfId: string): FrontierFactionId | null {
  if (!pfId.startsWith('pf_new_')) return null;
  const zoneId = pfId.slice('pf_new_'.length);
  const zone = state.frontierZones[zoneId];
  if (!zone || zone.status !== 'annexed') return null;
  return zone.factionId;
}

/**
 * A3：单府失守概率。上限由 0.72 下调至 0.55
 * 抽出供诊断直接断言，避免只能靠长局统计间接验证。
 */
/**
 * A：守城综合战力分（纯函数，不消耗 RNG）。
 * 守军城防战力评估公式：
 * ① 兵力项 3.06 万即触顶 34，边军 5.7 万与 3 万守城力相同
 * ② 无守将武略、无兵种——换帅/兵种对守城毫无反馈
 *   ③ 开局防御分~99 被 4% 下限全吃掉，修城练兵看不到回报。
 * 新制：兵力项 `/700` 上限 60（6.6 万兵方触顶），引入守将武略系数（防御使/经略使 military）
 * 与兵种系数（边军/禁军善守），并下调城防士气权重，使攻防同量级、边际可见。
 */
/**
 * 三隘防线折算（把「守隘省兵省饷、失守须分兵扼守」落到可计算的守备上）。
 * 宣威、威远同属瀚宁道、共用 dao.troops，无法真实拆作两处驻军
 * 故以守备增减抽象表达：隘口在手等于多一层纵深（≈多屯一万余兵的守备量）
 * 隘口失守则两军同时暴露、守备转薄，须补足兵额方能维持原防线。
 * 仅作用于瀚宁道。
 */
export function passDefenseModifier(state: GameState, daoId: DaoId): number {
  if (daoId === 'hanning') return isXirongPassHeld(state) ? 8 : -6;
  if (daoId === 'shuofang') return greatWallDefenseBonus(state);
  return 0;
}

export function garrisonDefenseScore(state: GameState, daoId: DaoId): number {
  const dao = state.daos[daoId];
  if (!dao) return 40;
  // 守将武略：优先经略使，其次防御使；空缺或文官遥制按 50 基准
  let military = 50;
  const officeIds = [dao.expeditionOfficeId, dao.militaryOfficeId].filter(Boolean) as string[];
  for (const oid of officeIds) {
    const holderId = state.localOffices[oid]?.holderId;
    const off = holderId ? state.officials[holderId] : undefined;
    if (off) { military = off.military ?? 50; break; }
  }
  const commanderFactor = clamp(1 + (military - 50) / 10 * 0.06, 0.75, 1.25);
  const armyFactor = dao.armyType === '边军' ? 1.1 : dao.armyType === '禁军' ? 1.12 : 1.0;
  // 兵力项 /1500 上限 35：6 万兵方触顶；城防/士气/兵力三项量级与攻方（满攻≈145）相当
  // 满编边军守备≈100，常态攻方≈55 打不破、满状态能压制，避免失守率常年触底导致永不围城。
  const troopScore = clamp(dao.troops / 1500, 6, 35);
  const passBonus = passDefenseModifier(state, daoId);
  // 第2–3批：府州武职守备系数（按分防兵额加权，外层只乘一次）
  // 以及边寨主/堡监押的独立守御小项；二者都不改兵籍归道、长城可达与攻方强度。
  const pfMilitaryFactor = prefectureMilitaryDaoFactor(state, daoId).factor;
  const fortBonus = fortWardenDaoBonus(state, daoId);
  return ((dao.fortification ?? 60) * 0.35 + (dao.armyMorale ?? 60) * 0.25 + troopScore + passBonus + fortBonus)
    * commanderFactor * armyFactor * pfMilitaryFactor
}

/** 攻方强度分（纯函数，攻城判定与围城推进共用同一口径）。常态 2 阶≈55，满状态 5 阶≈145。 */
export function siegeAttackScore(state: GameState, fid: FrontierFactionId): number {
  const front = state.frontiers[fid];
  const diffCfg = getDifficultyConfig(state);
  return front.threatLevel * 18 + front.pressure * 0.4 + front.threatLevel * diffCfg.threatGrowth * 3;
}

export function fallChanceFor(
  state: GameState,
  fid: FrontierFactionId,
  target: { id: string; daoId: string },
): number {
  const front = state.frontiers[fid];
  const dao = state.daos[target.daoId as DaoId];
  const diffCfg = getDifficultyConfig(state);
  const defense = garrisonDefenseScore(state, target.daoId as DaoId);
  const attack = siegeAttackScore(state, fid);
  // 下限 4%→2%：满防御仍有区分度；上限维持 55%。攻防同量级（满攻≈140 vs 满守≈116）。
  let chance = clamp(0.10 + (attack - defense) / 65, 0.02, 0.55);
  if (state.campaigns.some((c) => c.factionId === fid)) chance *= 0.55;
  const dip = state.diplomacy?.[fid];
  if (dip && dip.covenant >= 60) chance *= 0.6;
  return chance;
}

// ===== 异族跨季围城（与玩家出征对称）=====
    // 开围后逐季推进攻防分，满 100 城破、回落 0 解围
// 围城期间玩家可裁决急折（调兵协防/遣使缓兵/死守）或从枢密院主动调拨镇军。
// RNG 零漂移：围城推进用 stableHash(siegeId:turn) 派生独立种子，不消费主 rng。

/** 围城推进用的稳定散列（与 simulation.ts 同形，避免跨模块依赖） */
function siegeHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ===== 围城战乱损耗（未失地也有代价）=====
// 丁口折损直接改 registeredPop，此后进入既有年初增长公式（战事压力抑制）
// 故为「恢复慢」而非「永久不补」。银粮按 ECONOMY_SCALE=20 的基数计算
// 不随兵力规模线性放大；兵损设 4000 下限，避免围城把一道打空。
type SiegeWearTier = '猛攻' | '相持' | '挫退';
const SIEGE_WEAR_TABLE: Record<SiegeWearTier, {
  popRate: number; troopRate: number; silverBase: number; grainBase: number;
  morale: number; security: number; hiddenLand: number;
}> = {
  猛攻: { popRate: 0.012, troopRate: 0.012, silverBase: 1500, grainBase: 1750, morale: 3, security: 2, hiddenLand: 0.006 },
  相持: { popRate: 0.007, troopRate: 0.007, silverBase: 900, grainBase: 1000, morale: 2, security: 1, hiddenLand: 0.003 },
  挫退: { popRate: 0.003, troopRate: 0.003, silverBase: 400, grainBase: 400, morale: 1, security: 1, hiddenLand: 0.001 },
};

function emptySiegeWear(): SiegeWear {
  return { populationLost: 0, troopsLost: 0, silverSpent: 0, grainSpent: 0 };
}

function formatSiegeWear(w: SiegeWear): string {
  return `丁损 ${w.populationLost.toLocaleString()}、战死 ${w.troopsLost.toLocaleString()}、耗银 ${w.silverSpent.toLocaleString()} 两、耗粮 ${w.grainSpent.toLocaleString()} 石`;
}

/**
 * 每季围城损耗：丁口、兵员、援兵、国库银、本道仓粮同步结算。
 * 强度全由攻防档位与守御裁决决定，刻意不掷骰，完全不消费主 rng。
 */
function applySiegeWear(
  state: GameState,
  args: {
    prefIds: string[];
    daoId: DaoId;
    tier: SiegeWearTier;
    factor?: number;
    wear?: SiegeWear;
    reinforcements?: { fromDaoId: DaoId; troops: number }[];
  },
): SiegeWear {
  const cfg = SIEGE_WEAR_TABLE[args.tier];
  const factor = clamp(args.factor ?? 1, 0.5, 1.5);
  const delta = emptySiegeWear();
  const prefSet = new Set(args.prefIds);

  // 丁口：被围府所属县（含寨堡）按档位折损，损失进入动态人口基数。
  Object.values(state.counties).forEach((c) => {
    if (!prefSet.has(c.prefectureId ?? '')) return;
    const pop = c.registeredPop ?? 0;
    if (pop <= 0) return;
    const lost = Math.max(1, Math.round(pop * cfg.popRate * factor));
    c.registeredPop = Math.max(0, pop - lost);
    delta.populationLost += lost;
    c.morale = clamp((c.morale ?? 60) - Math.max(1, Math.round(cfg.morale * factor)), 5, 100);
    c.security = clamp((c.security ?? 60) - Math.max(1, Math.round(cfg.security * factor)), 5, 100);
    c.hiddenLandRate = clamp((c.hiddenLandRate ?? 0.02) + cfg.hiddenLand * factor, 0.02, 0.55);
    // 围城战乱抛荒，按攻防档位累加荒芜率，复垦在年初结算逐年进行
    addWarFallow(c, WAR_FALLOW_SIEGE[args.tier] * factor);
    c.taxArrears = Math.round((c.taxArrears ?? 0) + lost * 0.12);
  });

  // 兵员：受围道按档位战损，设 4000 下限；协防援兵按同率折损，解围只退还剩余数。
  const dao = state.daos[args.daoId];
  if (dao) {
    const before = dao.troops ?? 0;
    const loss = Math.max(1, Math.round(before * cfg.troopRate * factor));
    const after = Math.max(4000, before - loss);
    dao.troops = after;
    delta.troopsLost += Math.max(0, before - after);
  }
  (args.reinforcements ?? []).forEach((r) => {
    if (r.troops <= 0) return;
    const loss = Math.min(r.troops, Math.max(1, Math.round(r.troops * cfg.troopRate * factor)));
    r.troops -= loss;
    delta.troopsLost += loss;
  });

  // 银：国库支应转输守御之费，不足则记入亏空；粮：就地取本道仓储，不直接动中央常平仓。
  const silverDue = Math.round(cfg.silverBase * factor * ECONOMY_SCALE);
  const treasuryBefore = Math.max(0, state.treasury ?? 0);
  const silverPaid = Math.min(treasuryBefore, silverDue);
  state.treasury = treasuryBefore - silverPaid;
  delta.silverSpent += silverPaid;
  if (silverDue > silverPaid) state.deficit = (state.deficit ?? 0) + (silverDue - silverPaid);

  if (dao) {
    const grainDue = Math.round(cfg.grainBase * factor * ECONOMY_SCALE);
    const grainBefore = Math.max(0, dao.grainStock ?? 0);
    const grainPaid = Math.min(grainBefore, grainDue);
    dao.grainStock = grainBefore - grainPaid;
    delta.grainSpent += grainPaid;
  }

  const total = args.wear ?? emptySiegeWear();
  total.populationLost += delta.populationLost;
  total.troopsLost += delta.troopsLost;
  total.silverSpent += delta.silverSpent;
  total.grainSpent += delta.grainSpent;
  if (!args.wear) {
    if (args.prefIds.includes('pf_jingzhao')) state.capitalSiegeWear = total;
  }
  return delta;
}

/**
 * 距异族兵源的接壤跳数：与敌直接接壤的我方入口（北狄三军寨/西戎二军寨/南蛮四峒州）
 * 与本族已占领州府视为 0，逐边 BFS。治所府城不再算 0 跳，须等外围军寨/峒州失守才上位。
 * 跳数越小越靠外层：必须先啃完外层军寨，才轮到内层府州，避免"前沿未失、腹地先破"。
 * 纯图遍历，不读也不消费主 rng。
 */
function siegeSourceDistance(state: GameState, fid: FrontierFactionId): Record<string, number> {
  const dist: Record<string, number> = {};
  const queue: string[] = [];
  const seed = (id: string) => {
    if (dist[id] !== undefined || !state.prefectures[id]) return;
    dist[id] = 0;
    queue.push(id);
  };
  Object.values(state.prefectures).forEach((pf) => {
    if (pf.occupiedBy === fid) seed(pf.id);
  });
  const entries = INVASION_ENTRY_PREFECTURES[fid].filter((id) => {
    if (fid !== 'beidi' || !BEIDI_WALL_GATE_PREFECTURES.includes(id)) return true;
    return !isPrefectureShieldedByGreatWall(state, id);
  });
  entries.forEach(seed);
  // 三隘失守后，宣威/威远才成为西戎的 0 跳兵源；隘口在手时二军不参与排序。
  if (fid === 'xirong' && isXirongPassGateOpen(state)) {
    XIRONG_PASS_GATE_PREFECTURES.forEach(seed);
  }
  // 玄朔关失守后，三寨重新成为北狄 0 跳兵源；关在手时不参与排序。
  if (fid === 'beidi' && isGreatWallGateOpen(state)) {
    BEIDI_WALL_GATE_PREFECTURES.forEach(seed);
  }
  for (let i = 0; i < queue.length; i += 1) {
    const cur = queue[i];
    const next = (dist[cur] ?? 0) + 1;
    for (const n of PREFECTURE_ADJACENCY[cur] ?? []) {
      if (dist[n] !== undefined || !state.prefectures[n]) continue;
      dist[n] = next;
      queue.push(n);
    }
  }
  return dist;
}

/**
 * 异族围城目标排序：故地（异族曾占领、玩家改名建置的新附府）优先 → 距兵源接壤跳数小者（外层）优先
 * → 府州军等级 → 防御薄弱优先。
 * 把"外层优先"置于等级之前，修复定朔失守后昭州/靖瀚府先于镇戎军等外层军寨被相中的问题
 * 同跳数仍按防御薄弱优先，保留「声东击西」机制（调走镇军 → 该道先被相中）。
 */
export function sortSiegeTargets(
  state: GameState,
  fid: FrontierFactionId,
  candidates: { id: string; daoId: string; type: string }[],
): { id: string; daoId: string; type: string }[] {
  const rank = (t: string) => (t === '府' ? 3 : t === '州' ? 2 : 1);
  const dist = siegeSourceDistance(state, fid);
  return [...candidates].sort((a, b) => {
    const originA = annexedOriginFaction(state, a.id) === fid ? 1 : 0;
    const originB = annexedOriginFaction(state, b.id) === fid ? 1 : 0;
    if (originA !== originB) return originB - originA; // 故地优先
    // 外层优先：入口/敌控州府本身 0 跳，其邻 1 跳，越往外越先打
    const dA = dist[a.id] ?? 99;
    const dB = dist[b.id] ?? 99;
    if (dA !== dB) return dA - dB;
    if (rank(a.type) !== rank(b.type)) return rank(b.type) - rank(a.type); // 府→州→军
    // 同档按防御薄弱优先（声东击西），用稳定散列破平局避免 RNG 漂移
    const defA = garrisonDefenseScore(state, a.daoId as DaoId);
    const defB = garrisonDefenseScore(state, b.daoId as DaoId);
    if (defA !== defB) return defA - defB;
    return siegeHash(a.id) - siegeHash(b.id) > 0 ? 1 : -1;
  });
}

/** 围城首季急折：一次围城只发一封（危急时另发一封），三选一 */
function issueSiegeMemorial(state: GameState, siege: FrontierSiege): void {
  if (state.memorials.some((m) => !m.resolved && m.eventTemplateId === `siege:${siege.id}`)) return;
  const pf = state.prefectures[siege.prefId];
  const front = state.frontiers[siege.factionId];
  const dao = state.daos[siege.daoId];
  // 推荐最近的可调镇军道：非本道、兵力宽裕（>1.5万）的镇军道，优先相邻同战区
  const donor = Object.values(state.daos)
    .filter((d) => d.id !== siege.daoId && d.armyType === '镇军' && d.troops >= 15000)
    .sort((a, b) => b.troops - a.troops)[0];
  const donorLabel = donor ? `${donor.name}（可调 ${Math.round(donor.troops * 0.15 / 100) * 100}）` : '邻道（暂无宽裕镇军）';
  state.memorials.unshift({
    id: `mem_siege_${siege.id}`,
    turn: state.turn,
    kind: 'crisis_event',
    title: `【${pf?.name ?? '边城'}被围】急请守御之策`,
    senderName: `${pf?.name ?? '边城'}守将`,
    senderOffice: '边关守臣',
    senderFaction: siege.factionId === 'beidi' ? 'xungui' : 'shijia',
    crisisFaction: siege.factionId === 'beidi' ? 'xungui' : 'shijia',
    eventTemplateId: `siege:${siege.id}`,
    zoneId: siege.factionId,
    urgent: true,
    body: `${front?.name ?? '敌'}围攻${pf?.name ?? '边城'}，昼夜不息。城中兵微粮寡，守将飞章告急。现围城已历 ${siege.elapsedSeasons} 季，若久无援手，城恐不守。请即定调兵、缓兵或死守之策。`,
    resolved: false,
    choices: [
      { id: 'siege_reinforce', label: `调镇军赴援（${donorLabel}）`, costEnergy: 1, costSilver: 30000,
        hint: '受围城防与士气大振、围势挫退；然调出道守备转薄，敌或他图', style: 'primary' },
      { id: 'siege_envoy', label: '遣使赍金缓兵', costEnergy: 1, costSilver: 50000,
        hint: '敌势显著回落、围城松动；邦交稍睦，然金帛资敌', style: 'secondary' },
      { id: 'siege_hold', label: '谕令固守，不动兵', costEnergy: 1,
        hint: '不耗库银，城防略固；士民转输致怨', style: 'danger' },
    ],
  });
}

/** 开围：新围城入列并发首季急折。不立即扣城，给玩家反应窗口。 */
function beginSiege(state: GameState, fid: FrontierFactionId, target: { id: string; daoId: string }): FrontierSiege {
  const pf = state.prefectures[target.id];
  const front = state.frontiers[fid];
  const siege: FrontierSiege = {
    id: `sg_${fid}_${target.id}_${state.turn}`,
    factionId: fid,
    prefId: target.id,
    prefName: pf?.name ?? '该州府',
    daoId: target.daoId as DaoId,
    startTurn: state.turn,
    elapsedSeasons: 0,
    progressScore: 35, // 开围即有初势，不等于城破
    lastTier: '相持',
    wear: emptySiegeWear(),
    wearFactor: 1,
    logs: [],
  };
  if (!state.sieges) state.sieges = [];
  state.sieges.push(siege);
  siege.siegeMemorialIssued = true;
  issueSiegeMemorial(state, siege);
  pushChronicle(state, '军务', `${front?.name ?? '敌'}围攻${siege.prefName}，城中飞章告急，朝廷开议守御。`, true);
  return siege;
}

/**
 * 围城逐季推进（纯数值 + 独立 RNG，不消费主 rng）。
 * 攻方分 = 异族威胁阶×压力；守方分 = 本道守备 + 已调援兵；比值映射为攻防五档 delta。
 */
function advanceSiegeSeason(state: GameState, siege: FrontierSiege): { tier: string; note: string } {
  siege.elapsedSeasons += 1;
  const attack = siegeAttackScore(state, siege.factionId);
  let defense = garrisonDefenseScore(state, siege.daoId);
  // 协防援兵折算守备：每千人约 +0.67 分（与 troops/1500 同量纲）
  const aid = (siege.reinforcements ?? []).reduce((sum, r) => sum + r.troops, 0);
  defense += aid / 1500;
  const rng = new SeededRng(siegeHash(`${siege.id}:${state.turn}`) >>> 0);
  const diff = (attack - defense) * (0.9 + rng.next() * 0.2);
  let tier: FrontierSiege['lastTier'];
  let delta: number;
  if (diff >= 25) { tier = '猛攻'; delta = 32; }
  else if (diff >= 10) { tier = '猛攻'; delta = 22; }
  else if (diff >= -8) { tier = '相持'; delta = 9; }  // 势均力敌亦稳步推进，避免围城无限拖沓
  else if (diff >= -30) { tier = '挫退'; delta = -12; }
  else { tier = '挫退'; delta = -24; }
  siege.lastTier = tier;
  siege.progressScore = clamp(siege.progressScore + delta, SIEGE_ROUTE_SCORE, SIEGE_BREACH_SCORE);
  const wearDelta = applySiegeWear(state, {
    prefIds: [siege.prefId],
    daoId: siege.daoId,
    tier,
    factor: siege.wearFactor,
    wear: siege.wear ?? (siege.wear = emptySiegeWear()),
    reinforcements: siege.reinforcements,
  });
  // 守城文武逐季累积战殁风险（派生 RNG，主 RNG 零消耗）。
  const fallen = applySiegeCasualty(state, {
    prefId: siege.prefId, prefName: siege.prefName, tier,
    ledger: siege.casualtyRisk ?? (siege.casualtyRisk = {}),
    siegeId: siege.id,
  });
  const note = `${siege.prefName}围城第 ${siege.elapsedSeasons} 季：${tier}，攻防分 ${Math.round(siege.progressScore)}/100；本季战乱：${formatSiegeWear(wearDelta)}${fallen.length ? `；${fallen.join('、')}守城殉国` : ''}。`;
  siege.logs.push(note);
  // 危急折：攻防分≥70 且未发过，再发一封（同样三选一，措辞更急）
  if (siege.progressScore >= 70 && !siege.criticalMemorialIssued) {
    siege.criticalMemorialIssued = true;
    issueSiegeMemorial(state, siege);
    pushChronicle(state, '军务', `${siege.prefName}危在旦夕，守将再发急折。`, true);
  }
  return { tier, note };
}

/** 围城结算：攻防分满 100 城破 / 回落 0 解围。返回结算结果供 report 汇总。 */
function settleSiege(
  state: GameState,
  siege: FrontierSiege,
  fid: FrontierFactionId,
): { fell: boolean; routed: boolean; note: string } {
  const idx = (state.sieges ?? []).findIndex((s) => s.id === siege.id);
  if (siege.progressScore >= SIEGE_BREACH_SCORE) {
    // 城破：京兆仍须满足围城倒计时；未满足则回落到 85 再僵持一季
    if (siege.prefId === 'pf_jingzhao' && !canCapitalFall(state)) {
      siege.progressScore = 85;
      siege.criticalMemorialIssued = true;
      return { fell: false, routed: false, note: `${siege.prefName}围城已满，然京兆凭宗庙之重死守未下，攻势暂挫。` };
    }
    // 城破当季终判——在 fallPrefecture 清职前对尚在任者再判一次守城殉国。
    const finalFallen = applySiegeCasualty(state, {
      prefId: siege.prefId, prefName: siege.prefName, tier: '猛攻',
      ledger: siege.casualtyRisk ?? (siege.casualtyRisk = {}),
      siegeId: siege.id, final: true,
    });
    if (idx >= 0) state.sieges!.splice(idx, 1);
    fallPrefecture(state, siege.prefId, fid);
    // 协防援兵：城破时随守军溃散折损（不退还兵源道）
    const aid = (siege.reinforcements ?? []).reduce((s, r) => s + r.troops, 0);
    const wearLine = siege.wear ? `；累计${formatSiegeWear(siege.wear)}` : '';
    const fallenLine = finalFallen.length ? `；${finalFallen.join('、')}城破殉国` : '';
    return { fell: true, routed: false, note: `${siege.prefName}围城 ${siege.elapsedSeasons} 季后陷落${aid > 0 ? `，赴援 ${aid.toLocaleString()} 人散佚` : ''}${wearLine}${fallenLine}。` };
  }
  if (siege.progressScore <= SIEGE_ROUTE_SCORE) {
    if (idx >= 0) state.sieges!.splice(idx, 1);
    // 解围：协防援兵携械归本道（退还兵源道 troops，体现"调拨有去有回"）
    (siege.reinforcements ?? []).forEach((r) => {
      const dao = state.daos[r.fromDaoId];
      if (dao) dao.troops += r.troops;
    });
    const dao = state.daos[siege.daoId];
    if (dao) {
      dao.fortification = clamp((dao.fortification ?? 60) + 2, 0, 100);
      dao.armyMorale = clamp((dao.armyMorale ?? 60) + 4, 0, 100);
    }
    const wearLine = siege.wear ? `；围城期间${formatSiegeWear(siege.wear)}，丁口须数年乃复` : '';
    pushChronicle(state, '军务', `${state.frontiers[fid]?.name ?? '敌'}攻${siege.prefName}不克，解围退去，城守士气稍振。`, true);
    return { fell: false, routed: true, note: `${siege.prefName}之围已解，援兵归还本道${wearLine}。` };
  }
  return { fell: false, routed: false, note: '' };
}

/**
 * 围城急折三途裁决。由 simulation.ts 的 crisis_event 分支按 eventTemplateId=`siege:<id>` 调用。
 * 主动调拨的钱/能量已由通用扣费处理；此处只落地军事效果。
 */
export function resolveSiegeChoice(state: GameState, siegeId: string, choiceId: string): string {
  const siege = (state.sieges ?? []).find((s) => s.id === siegeId);
  if (!siege) return '该围城已结束，此议作罢。';
  const dao = state.daos[siege.daoId];
  const front = state.frontiers[siege.factionId];
  if (choiceId === 'siege_reinforce') {
    // 找可调镇军道：非受围道、镇军、兵力≥1.5万，取最宽裕者
    const donor = Object.values(state.daos)
      .filter((d) => d.id !== siege.daoId && d.armyType === '镇军' && d.troops >= 15000)
      .sort((a, b) => b.troops - a.troops)[0];
    if (!donor) {
      return '邻道无可抽调之宽裕镇军，此议作罢；可改遣使缓兵或谕令固守。';
    }
    const sent = Math.round(donor.troops * 0.15 / 100) * 100;
    donor.troops -= sent;
    if (!siege.reinforcements) siege.reinforcements = [];
    siege.reinforcements.push({ fromDaoId: donor.id, troops: sent });
    if (dao) {
      dao.fortification = clamp((dao.fortification ?? 60) + 8, 0, 100);
      dao.armyMorale = clamp((dao.armyMorale ?? 60) + 10, 0, 100);
    }
    siege.progressScore = clamp(siege.progressScore - 20, SIEGE_ROUTE_SCORE, SIEGE_BREACH_SCORE);
    siege.wearFactor = Math.min(siege.wearFactor ?? 1, 0.9); // 援兵分担守御，民间转输稍轻
    const note = `朱批：调${donor.name}镇军 ${sent.toLocaleString()} 人赴援${siege.prefName}，城守大振、围势挫退；然${donor.name}守备转薄，敌或他图。`;
    pushChronicle(state, '军务', note, true);
    return note;
  }
  if (choiceId === 'siege_envoy') {
    if (front) front.pressure = clamp(front.pressure - 18, 0, 100);
    const dip = state.diplomacy?.[siege.factionId];
    if (dip) dip.covenant = clamp(dip.covenant + 6, 0, 100);
    siege.progressScore = clamp(siege.progressScore - 18, SIEGE_ROUTE_SCORE, SIEGE_BREACH_SCORE);
    siege.wearFactor = Math.min(siege.wearFactor ?? 1, 0.75); // 金帛缓兵，本季民间供役稍减
    const note = `朱批：遣使赍金帛赴${siege.prefName}敌营缓兵，敌势回落、围城稍松，邦交微睦。`;
    pushChronicle(state, '外交', note);
    return note;
  }
  // siege_hold
  if (dao) {
    dao.fortification = clamp((dao.fortification ?? 60) + 6, 0, 100);
    dao.armyMorale = clamp((dao.armyMorale ?? 60) + 3, 0, 100);
  }
  state.rebellionPressure = clamp((state.rebellionPressure ?? 0) + 2, 0, 100);
  siege.progressScore = clamp(siege.progressScore - 8, SIEGE_ROUTE_SCORE, SIEGE_BREACH_SCORE);
  siege.wearFactor = 1.25; // 不动兵、不遣使，民间转输独重
  const note = `朱批：谕${siege.prefName}固守待援，不动他道兵；城防略固，民间转输稍苦，怨望微升。`;
  pushChronicle(state, '军务', note);
  return note;
}

// ===== 西戎三隘夺隘／收复 =====
// 三隘原是死字段 passDefended，此处兑现「失守则边镇直危、守住则省兵省饷」。
// 夺隘与重聚皆由 simulation.ts 用独立散列掷骰，本模块只做状态与结算，不消费主 rng。

/** 夺隘急折：与围城三途同类（分兵扼守／遣使缓兵／凭险自固） */
function issuePassLostMemorial(state: GameState): void {
  if (state.memorials.some((m) => !m.resolved && m.eventTemplateId === 'pass_lost')) return;
  const dao = state.daos.hanning;
  const donor = Object.values(state.daos)
    .filter((d) => d.id !== 'hanning' && d.armyType === '镇军' && d.troops >= 15000)
    .sort((a, b) => b.troops - a.troops)[0];
  const donorLabel = donor ? `${donor.name}（可调 ${Math.round(donor.troops * 0.15 / 100) * 100}）` : '邻道（暂无宽裕镇军）';
  state.memorials.unshift({
    id: `mem_pass_lost_${state.turn}`,
    turn: state.turn,
    kind: 'crisis_event',
    title: '【三隘失守】急请边备之策',
    senderName: '瀚宁经略使',
    senderOffice: '瀚宁道经略使',
    senderFaction: 'xungui',
    crisisFaction: 'xungui',
    eventTemplateId: 'pass_lost',
    zoneId: 'xirong',
    urgent: true,
    body: `石门隘、赤岭口、断云口相继失守。三隘一失，西戎可径犯宣威、威远，两军同时当敌，未知其所向。瀚宁现存 ${(dao?.troops ?? 0).toLocaleString()} 人，分守两军则处处单薄。请即定调兵、缓兵或凭险固守之策。`,
    resolved: false,
    choices: [
      { id: 'pass_reinforce', label: `调镇军分屯宣威、威远（${donorLabel}）`, costEnergy: 1, costSilver: 50000,
        hint: '瀚宁兵额与城防大振，敌锋稍挫；调出道守备转薄', style: 'primary' },
      { id: 'pass_envoy', label: '遣使赍金，暂缓其锋', costEnergy: 1, costSilver: 40000,
        hint: '敌势显著回落、邦交稍睦；金帛资敌', style: 'secondary' },
      { id: 'pass_hold', label: '按兵不动，凭险自固', costEnergy: 1,
        hint: '不耗库银，城防略固；民间转输致怨', style: 'danger' },
    ],
  });
}

/** 夺隘成功：转敌占、记失守季、削瀚宁兵额与敌势，并发三选一急折。掷骰由调用方负责。 */
export function loseXirongPass(state: GameState): string {
  const z = state.frontierZones.xr_passes;
  if (!z || z.status === 'hostile') return '';
  z.status = 'hostile';
  z.passDefended = false;
  z.passLostTurn = state.turn;
  const front = state.frontiers.xirong;
  if (front) front.pressure = clamp(front.pressure - 12, 0, 100);
  const dao = state.daos.hanning;
  let troopLoss = 0;
  if (dao) {
    const before = dao.troops ?? 0;
    dao.troops = Math.max(4000, Math.round(before * 0.95));
    troopLoss = Math.max(0, before - dao.troops);
    dao.armyMorale = clamp((dao.armyMorale ?? 60) - 6, 5, 100);
  }
  issuePassLostMemorial(state);
  const note = `${front?.name ?? '西戎'}袭取石门三隘，宣威、威远两军失去屏蔽；瀚宁折兵 ${troopLoss.toLocaleString()} 人。守将飞章告急，朝廷开议边备。`;
  pushChronicle(state, '军务', note, true);
  return note;
}

/** 夺隘急折三途裁决（费用已由通用扣费处理，此处只落地军事／外交效果） */
export function resolvePassDefenseChoice(state: GameState, choiceId: string): string {
  const dao = state.daos.hanning;
  const front = state.frontiers.xirong;
  if (choiceId === 'pass_reinforce') {
    const donor = Object.values(state.daos)
      .filter((d) => d.id !== 'hanning' && d.armyType === '镇军' && d.troops >= 15000)
      .sort((a, b) => b.troops - a.troops)[0];
    if (!donor) return '邻道无可抽调之宽裕镇军，此议作罢；可改遣使缓兵或凭险固守。';
    const sent = Math.round(donor.troops * 0.15 / 100) * 100;
    donor.troops -= sent;
    if (dao) {
      dao.troops += sent;
      dao.fortification = clamp((dao.fortification ?? 60) + 8, 0, 100);
      dao.armyMorale = clamp((dao.armyMorale ?? 60) + 8, 0, 100);
    }
    if (front) front.pressure = clamp(front.pressure - 10, 0, 100);
    const note = `朱批：调${donor.name}镇军 ${sent.toLocaleString()} 人分屯宣威、威远，瀚宁守备大振；然${donor.name}守备转薄，敌或他图。`;
    pushChronicle(state, '军务', note, true);
    return note;
  }
  if (choiceId === 'pass_envoy') {
    if (front) front.pressure = clamp(front.pressure - 22, 0, 100);
    const dip = state.diplomacy?.xirong;
    if (dip) dip.covenant = clamp(dip.covenant + 8, 0, 100);
    if (dao) dao.armyMorale = clamp((dao.armyMorale ?? 60) + 4, 0, 100);
    const note = '朱批：遣使赍金帛赴西戎营缓兵，敌锋暂敛、邦交微睦；然金帛资敌，边人窃议。';
    pushChronicle(state, '外交', note);
    return note;
  }
  // pass_hold
  if (dao) {
    dao.fortification = clamp((dao.fortification ?? 60) + 5, 0, 100);
    dao.armyMorale = clamp((dao.armyMorale ?? 60) + 2, 0, 100);
  }
  state.rebellionPressure = clamp((state.rebellionPressure ?? 0) + 2, 0, 100);
  const note = '朱批：按兵不动，凭险自固；城防略固，民间转输稍苦，怨望微升。';
  pushChronicle(state, '军务', note);
  return note;
}

/** 三隘复归：瀚宁方向围城尽解、协防援兵归还，城防士气稍振。 */
export function collapseSiegesForPassRecovery(state: GameState): string[] {
  const notes: string[] = [];
  const remain: FrontierSiege[] = [];
  (state.sieges ?? []).forEach((s) => {
    if (s.factionId === 'xirong' && s.daoId === 'hanning') {
      (s.reinforcements ?? []).forEach((r) => {
        const d = state.daos[r.fromDaoId];
        if (d) d.troops += r.troops;
      });
      const d = state.daos[s.daoId];
      if (d) {
        d.fortification = clamp((d.fortification ?? 60) + 3, 0, 100);
        d.armyMorale = clamp((d.armyMorale ?? 60) + 5, 0, 100);
      }
      notes.push(`${s.prefName}之围因三隘复归、西戎粮道断绝而自解。`);
    } else {
      remain.push(s);
    }
  });
  state.sieges = remain;
  return notes;
}

/** 收复结算：清失守季、恢复 passDefended、敌势回落、瀚宁解围。由 applyCampaignOutcome 调用。 */
export function onXirongPassRecovered(state: GameState): string[] {
  const z = state.frontierZones.xr_passes;
  if (!z) return [];
  z.passDefended = true;
  z.passLostTurn = undefined;
  const front = state.frontiers.xirong;
  if (front) front.pressure = clamp(front.pressure - 20, 0, 100);
  const notes = collapseSiegesForPassRecovery(state);
  const head = '石门三隘复归朝廷，宣威、威远复得屏蔽，西戎不得径犯。';
  pushChronicle(state, '军务', head, true);
  notes.forEach((n) => pushChronicle(state, '军务', n));
  return [head, ...notes];
}

// ===== 北境玄朔关失守／收复 =====
// 与西戎三隘对称，但触发点在长城合拢后的唯一入口。掷骰由 simulation 独立散列负责，本模块只做状态与结算。

/** 玄朔关失守急折：三途——分兵扼三寨／遣使缓兵／凭墙固守 */
function issueWallPassLostMemorial(state: GameState): void {
  if (state.memorials.some((m) => !m.resolved && m.eventTemplateId === 'wall_pass_lost')) return;
  const dao = state.daos.shuofang;
  const donor = Object.values(state.daos)
    .filter((d) => d.id !== 'shuofang' && d.armyType === '镇军' && d.troops >= 15000)
    .sort((a, b) => b.troops - a.troops)[0];
  const donorLabel = donor ? `${donor.name}（可调 ${Math.round(donor.troops * 0.15 / 100) * 100}）` : '邻道（暂无宽裕镇军）';
  state.memorials.unshift({
    id: `mem_wall_pass_lost_${state.turn}`,
    turn: state.turn,
    kind: 'crisis_event',
    title: '【玄朔关失守】北门洞开急请边备',
    senderName: '朔方经略使',
    senderOffice: '朔方道经略使',
    senderFaction: 'xungui',
    crisisFaction: 'xungui',
    eventTemplateId: 'wall_pass_lost',
    zoneId: 'beidi',
    urgent: true,
    body: `玄朔关已为北狄所陷。长城门户一失，镇戎、安朔、怀朔三寨自下季起重当敌锋，未知其所向。朔方现存 ${(dao?.troops ?? 0).toLocaleString()} 人，分扼三道则处处单薄。请即定调兵、缓兵或凭墙固守之策。`,
    resolved: false,
    choices: [
      { id: 'wall_reinforce', label: `调镇军分屯三寨（${donorLabel}）`, costEnergy: 1, costSilver: 60000,
        hint: '朔方兵额与城防大振，敌锋稍挫；调出道守备转薄', style: 'primary' },
      { id: 'wall_envoy', label: '遣使赍金，暂缓其锋', costEnergy: 1, costSilver: 50000,
        hint: '敌势显著回落、邦交稍睦；金帛资敌', style: 'secondary' },
      { id: 'wall_hold', label: '按兵不动，凭墙自固', costEnergy: 1,
        hint: '不耗库银，城防略固；民间转输致怨', style: 'danger' },
    ],
  });
}

/** 玄朔关失守：转敌占、关城残破、发三选一急折。掷骰由调用方负责，不消费主 rng。 */
export function loseBeidiWallPass(state: GameState): string {
  const note = loseGreatWallPass(state);
  if (!note) return '';
  issueWallPassLostMemorial(state);
  pushChronicle(state, '军务', note, true);
  return note;
}

/** 失守急折三途裁决（费用已由通用扣费处理，此处只落地军事／外交效果） */
export function resolveWallDefenseChoice(state: GameState, choiceId: string): string {
  const dao = state.daos.shuofang;
  const front = state.frontiers.beidi;
  if (choiceId === 'wall_reinforce') {
    const donor = Object.values(state.daos)
      .filter((d) => d.id !== 'shuofang' && d.armyType === '镇军' && d.troops >= 15000)
      .sort((a, b) => b.troops - a.troops)[0];
    if (!donor) return '邻道无可抽调之宽裕镇军，此议作罢；可改遣使缓兵或凭墙固守。';
    const sent = Math.round(donor.troops * 0.15 / 100) * 100;
    donor.troops -= sent;
    if (dao) {
      dao.troops += sent;
      dao.fortification = clamp((dao.fortification ?? 60) + 8, 0, 100);
      dao.armyMorale = clamp((dao.armyMorale ?? 60) + 8, 0, 100);
    }
    if (front) front.pressure = clamp(front.pressure - 10, 0, 100);
    const note = `朱批：调${donor.name}镇军 ${sent.toLocaleString()} 人分屯镇戎、安朔、怀朔，北门守备稍振；然${donor.name}守备转薄。`;
    pushChronicle(state, '军务', note, true);
    return note;
  }
  if (choiceId === 'wall_envoy') {
    if (front) front.pressure = clamp(front.pressure - 22, 0, 100);
    const dip = state.diplomacy?.beidi;
    if (dip) dip.covenant = clamp(dip.covenant + 8, 0, 100);
    if (dao) dao.armyMorale = clamp((dao.armyMorale ?? 60) + 4, 0, 100);
    const note = '朱批：遣使赍金帛赴北狄营缓兵，敌锋暂敛、邦交微睦；然金帛资敌，边人窃议。';
    pushChronicle(state, '外交', note);
    return note;
  }
  // wall_hold
  if (dao) {
    dao.fortification = clamp((dao.fortification ?? 60) + 6, 0, 100);
    dao.armyMorale = clamp((dao.armyMorale ?? 60) + 3, 0, 100);
  }
  state.rebellionPressure = clamp((state.rebellionPressure ?? 0) + 2, 0, 100);
  const note = '朱批：按兵不动，凭残墙自固；城防略固，民间转输稍苦，怨望微升。';
  pushChronicle(state, '军务', note);
  return note;
}

/** 玄朔关复归：朔方方向围城尽解、协防援兵归还。 */
export function collapseSiegesForBeidiWallRecovery(state: GameState): string[] {
  const notes: string[] = [];
  const remain: FrontierSiege[] = [];
  (state.sieges ?? []).forEach((s) => {
    if (s.factionId === 'beidi' && s.daoId === 'shuofang') {
      (s.reinforcements ?? []).forEach((r) => {
        const d = state.daos[r.fromDaoId];
        if (d) d.troops += r.troops;
      });
      const d = state.daos[s.daoId];
      if (d) {
        d.fortification = clamp((d.fortification ?? 60) + 3, 0, 100);
        d.armyMorale = clamp((d.armyMorale ?? 60) + 5, 0, 100);
      }
      notes.push(`${s.prefName}之围因玄朔关复归、北狄粮道断绝而自解。`);
    } else {
      remain.push(s);
    }
  });
  state.sieges = remain;
  return notes;
}

/** 收复结算：由 applyCampaignOutcome 调用；关城留残破，不一键回满。 */
export function onBeidiWallPassRecovered(state: GameState): string[] {
  const head = recoverGreatWallPass(state);
  if (!head) return [];
  const notes = collapseSiegesForBeidiWallRecovery(state);
  pushChronicle(state, '军务', head, true);
  notes.forEach((n) => pushChronicle(state, '军务', n));
  return [head, ...notes];
}

/**
 * 玩家从枢密院主动调拨镇军赴围城协防（不经急折）。
 * 校验：受围城存在、兵源道为镇军且兵力足额、同季一道只调一次（turnScoped）。
 */
export function dispatchReinforcement(
  state: GameState,
  siegeId: string,
  fromDaoId: DaoId,
): { ok: boolean; note: string } {
  const siege = (state.sieges ?? []).find((s) => s.id === siegeId);
  if (!siege) return { ok: false, note: '该围城已结束，无可赴援。' };
  const donor = state.daos[fromDaoId];
  if (!donor || donor.armyType !== '镇军') return { ok: false, note: '只有镇军道可抽调赴援。' };
  if (fromDaoId === siege.daoId) return { ok: false, note: '受围道自身无兵可援。' };
  if (donor.troops < 15000) return { ok: false, note: `${donor.name}兵力不足，难以抽调。` };
  const sent = Math.round(donor.troops * 0.15 / 100) * 100;
  donor.troops -= sent;
  if (!siege.reinforcements) siege.reinforcements = [];
  siege.reinforcements.push({ fromDaoId, troops: sent });
  const dao = state.daos[siege.daoId];
  if (dao) dao.armyMorale = clamp((dao.armyMorale ?? 60) + 6, 0, 100);
  siege.progressScore = clamp(siege.progressScore - 14, SIEGE_ROUTE_SCORE, SIEGE_BREACH_SCORE);
  siege.wearFactor = Math.min(siege.wearFactor ?? 1, 0.9);
  const note = `枢密院调${donor.name}镇军 ${sent.toLocaleString()} 人赴援${siege.prefName}，围势稍挫；${donor.name}守备转薄。`;
  pushChronicle(state, '军务', note, true);
  return { ok: true, note };
}

/**
 * 每季调用一次（在异族自然演化之后）。
 * 失守：对每个威胁≥2阶的异族，从前沿候选中按概率判定一府失守（每族每季至多一府）。
 * 收复：异族威胁降至1阶时，其占领州府逐季按概率自动回归。
 * 北狄/西戎攻城改为跨季围城；南蛮仍为即时劫掠（无攻城能力）。
 */
export function advanceOccupation(state: GameState, rng: SeededRng): OccupationSeasonReport {
  const report: OccupationSeasonReport = { fell: [], recovered: [], notes: [], capitalSiege: capitalSiegeFaction(state) ?? undefined };
  const diffCfg = getDifficultyConfig(state);

  (['beidi', 'xirong', 'nanman'] as FrontierFactionId[]).forEach((fid) => {
    const front = state.frontiers[fid];
    if (!front) return;

    // — 自动收复：威胁降至1阶、压力低位时，失地逐季回归 ——
    if (front.threatLevel <= 1) {
      const held = occupiedPrefectures(state, fid);
      held.forEach((pfId) => {
        const base = 0.18 + (60 - front.pressure) / 400; // 压力越低收复越快
        if (rng.chance(clamp(base * diffCfg.threatGrowth, 0.1, 0.4))) {
          recoverPrefecture(state, pfId, fid);
          report.recovered.push(pfId);
          report.notes.push(`${state.prefectures[pfId].name}乘敌势衰而复归朝廷。`);
        }
      });
      return; // 低阶时不新攻城
    }

    // — 失守判定：威胁≥2阶，每季一次主 rng（保持零漂移）——
    if (front.threatLevel < 2) return;
    const candidates = Object.values(state.prefectures).filter((pf) => isFrontlineFor(state, pf.id, fid));
    if (candidates.length === 0) {
      // 无前沿也掷一颗（旧制本就无消耗，此处仅对南蛮/北狄西戎统一在下方处理，不额外掷）
      return;
    }

    // 目标排序：故地优先 → 外层接壤（距兵源跳数）→ 府州军 → 防御薄弱（声东击西）
    const sorted = sortSiegeTargets(state, fid, candidates);
    const target = sorted[0];
    const fallChance = fallChanceFor(state, fid, target);

    // 南蛮无攻城能力，只劫掠——保持原逻辑与 RNG 序列完全不变
    if (fid === 'nanman') {
      const raided = rng.chance(fallChance);
      if (isNanmanPacified(state)) return;
      const result = raidByNanman(state, target.id, raided, rng);
      report.notes.push(result.note);
      state.nanmanRaidAlert = {
        daoId: target.daoId as DaoId,
        prefId: target.id,
        turn: state.turn,
        severe: result.severe,
      };
      return;
    }

    // ===== 北狄/西戎跨季围城 =====
  // 每族每季消耗一次主 rng.chance。
    const attackRoll = rng.chance(fallChance);
    const active = (state.sieges ?? []).filter((s) => s.factionId === fid && !state.prefectures[s.prefId]?.occupiedBy);

    if (active.length > 0) {
      // 已有围城：本季推进该围城；若推进后城破/解围则结算，然后本季不再新开围城。
      const siege = active[0];
      const { note } = advanceSiegeSeason(state, siege);
      report.notes.push(note);
      report.sieges = report.sieges ?? [];
      report.sieges.push(`${siege.prefName}：${siege.lastTier}（${Math.round(siege.progressScore)}/100）`);
      const settled = settleSiege(state, siege, fid);
      if (settled.fell) { report.fell.push(siege.prefId); report.notes.push(settled.note); }
      else if (settled.routed) report.notes.push(settled.note);
      return;
    }

    // 无围城：攻城骰成功则开围（不再即时占领）。
    // 京兆仍走成熟的 capitalSiege 倒计时体系（5 季缓冲+专属急折+亡国判定），不纳入新围城，避免双急折。
    if (attackRoll) {
      if (target.id === 'pf_jingzhao' && !canCapitalFall(state)) {
        report.notes.push(`${front.name}猛攻京兆府，城中死守未下（围城第 ${(state.doomTurns ?? 0) + 1} 季）。`);
      } else if (target.id === 'pf_jingzhao') {
        // 倒计时已满：京兆走旧制直接陷落，触发亡国判定
        // 城破前终判京兆守城殉国。
        applySiegeCasualty(state, {
          prefId: 'pf_jingzhao', prefName: '京兆府', tier: '猛攻',
          ledger: state.capitalCasualtyRisk ?? (state.capitalCasualtyRisk = {}),
          siegeId: 'capital_jingzhao', final: true,
        });
        fallPrefecture(state, target.id, fid);
        report.fell.push(target.id);
        report.notes.push(`${front.name}攻陷京兆府！`);
      } else if (isDaoInFallCooldown(state, target.daoId)) {
        report.notes.push(`${front.name}再攻${state.prefectures[target.id]?.name ?? '该州府'}，${state.daos[target.daoId as DaoId]?.name ?? '本道'}新遭兵燹、援师甫至，未克。`);
      } else {
        beginSiege(state, fid, target);
        report.sieges = report.sieges ?? [];
        report.sieges.push(`${state.prefectures[target.id]?.name ?? '该州府'}：敌始围城`);
        report.notes.push(`${front.name}进围${state.prefectures[target.id]?.name ?? '该州府'}，筑垒久攻；守将飞章告急。`);
      }
    }
  });

  advanceCapitalSiege(state, report.capitalSiege ?? null);
  return report;
}

/** 胜算定性档：与枢密院出征规模一致的措辞，不暴露精确到百分数的黑箱 */
export function recoverChanceLabel(chance: number): string {
  if (chance < 0.3) return '胜算渺茫';
  if (chance < 0.5) return '胜负难料';
  if (chance < 0.7) return '略占上风';
  return '十拿九稳';
}

export interface RecoverAssessment {
  canAttack: boolean;
  chance: number;
  label: string;
  basePfId?: string;
  baseName?: string;
}

/**
 * 收复评估：供 UI 预先灰显"四面皆敌"的州府并给出胜算档位。
 * 与实际出兵共用同一判定式，避免所见非所得。
 */
export function assessRecoverPrefecture(state: GameState, pfId: string): RecoverAssessment {
  const pf = state.prefectures[pfId];
  if (!pf || !pf.occupiedBy) return { canAttack: false, chance: 0, label: '未失守' };

  const neighbors = PREFECTURE_ADJACENCY[pfId] ?? [];
  const bases = neighbors.map((n) => state.prefectures[n]).filter((p) => p && !p.occupiedBy);
  if (bases.length === 0) return { canAttack: false, chance: 0, label: '四面皆敌' };

  const baseDao = state.daos[bases[0].daoId as DaoId];
  const front = state.frontiers[pf.occupiedBy];
  const attack = (baseDao?.troops ?? 20000) * 0.4 + (baseDao?.armyMorale ?? 60) * 120;
  const defense = (front?.threatLevel ?? 3) * 5200 + (front?.pressure ?? 50) * 60;
  const chance = clamp(0.35 + (attack - defense) / 22000, 0.15, 0.85);
  return {
    canAttack: true,
    chance,
    label: recoverChanceLabel(chance),
    basePfId: bases[0].id,
    baseName: bases[0].name,
  };
}

/**
 * 为失守州府造代理战场，复用跨季 campaign 议事/选兵/补给/战报全流程。
 * zoneId 固定为 recover_<pfId>；每府仅一份，随收复成功自然失效（不主动清除，避免旧档战役引用悬空）。
 */
export function ensureRecoveryZone(state: GameState, pfId: string): string | null {
  const pf = state.prefectures[pfId];
  if (!pf?.occupiedBy) return null;
  const zoneId = `recover_${pfId}`;
  if (state.frontierZones[zoneId]) return zoneId;
  const assess = assessRecoverPrefecture(state, pfId);
  const front = state.frontiers[pf.occupiedBy];
  const enemy = Math.max(3000, Math.round((front?.threatLevel ?? 3) * 3200 + (front?.pressure ?? 50) * 30));
  const difficulty = clamp(Math.round((1 - assess.chance) * 10), 3, 9);
  const dao = state.daos[pf.daoId as DaoId];
  const zone: FrontierZone = {
    id: zoneId,
    factionId: pf.occupiedBy,
    name: pf.name,
    tierLabel: '失守州府',
    locationNote: `${dao?.name ?? ''}·${pf.name}`,
    nature: '城寨为敌所据，周边县邑尚可联络',
    valueRisk: '克复则本道治所与税赋复旧；败则边民再遭兵燹',
    minSeasons: assess.chance >= 0.55 ? 2 : 3,
    maxSeasons: assess.chance >= 0.55 ? 3 : 5,
    difficulty,
    status: 'hostile',
    linkedDaoId: pf.daoId as DaoId,
    enemyTroops: enemy,
    population: enemy * 5,
    initialPopulation: enemy * 5,
    conscriptionRate: 0.18,
  };
  state.frontierZones[zoneId] = zone;
  return zoneId;
}

/** 主动收复出兵：玩家从接壤的我方州府发兵，直接判定夺回目标府。 */
export function attemptRecoverPrefecture(state: GameState, pfId: string, rng: SeededRng): { ok: boolean; note: string } {
  const pf = state.prefectures[pfId];
  if (!pf || !pf.occupiedBy) return { ok: false, note: '该州府并未失守。' };
  const faction = pf.occupiedBy;
  const assess = assessRecoverPrefecture(state, pfId);
  if (!assess.canAttack) return { ok: false, note: `${pf.name}四面皆敌，无可进兵之基，须先收复邻近州府。` };

  const baseDao = state.daos[state.prefectures[assess.basePfId!].daoId as DaoId];
  const front = state.frontiers[faction];
  if (rng.chance(assess.chance)) {
    recoverPrefecture(state, pfId, faction);
    return { ok: true, note: `王师克复${pf.name}，失地复归，治所随制而定。` };
  }
  // 失利：损兵、敌势略涨
  if (baseDao) {
    baseDao.troops = Math.max(4000, Math.round(baseDao.troops * 0.92));
    baseDao.armyMorale = clamp(baseDao.armyMorale - 6, 10, 100);
  }
  if (front) front.pressure = clamp(front.pressure + 6, 0, 100);
  return { ok: false, note: `收复${pf.name}失利，损兵折将，敌势稍张。` };
}

// --------- 殿前司禁军远征：京兆府未失时，越邻接直接反攻任一失地 ----------

export interface GuardRallyAssessment {
  available: boolean;
  chance: number;
  label: string;
  reason?: string;
}

/** 禁军远征评估：边境尽失而腹地尚存时的兜底反攻路径 */
export function assessGuardRally(state: GameState, pfId: string): GuardRallyAssessment {
  const pf = state.prefectures[pfId];
  if (!pf?.occupiedBy) return { available: false, chance: 0, label: '未失守' };
  if (capitalHasFallen(state)) {
    return { available: false, chance: 0, label: '京兆已失', reason: '京兆府已陷，禁军无从集结，只能逐府打回。' };
  }
  const guard = state.imperialGuard;
  if (!guard || guard.troops < GUARD_MIN_TROOPS) {
    return { available: false, chance: 0, label: '禁军不足', reason: '殿前司禁军不足六千，无法成军远征。' };
  }
  const front = state.frontiers[pf.occupiedBy];
  const attack = guard.troops * 0.42 + guard.morale * 110;
  const defense = (front?.threatLevel ?? 3) * 4800 + (front?.pressure ?? 50) * 55;
  const chance = clamp(0.3 + (attack - defense) / 20000, 0.15, 0.8);
  return { available: true, chance, label: recoverChanceLabel(chance) };
}

/** 禁军远征收复：跳过接壤基地限制，但粮饷代价更高，失败折兵损锐 */
export function attemptGuardRally(state: GameState, pfId: string, rng: SeededRng): { ok: boolean; note: string } {
  const pf = state.prefectures[pfId];
  if (!pf?.occupiedBy) return { ok: false, note: '该州府并未失守。' };
  const assess = assessGuardRally(state, pfId);
  if (!assess.available) return { ok: false, note: assess.reason ?? '此刻无法发禁军远征。' };

  const faction = pf.occupiedBy;
  const guard = state.imperialGuard!;
  const front = state.frontiers[faction];
  if (rng.chance(assess.chance)) {
    recoverPrefecture(state, pfId, faction);
    return { ok: true, note: `殿前司禁军远袭克复${pf.name}，失地复归朝廷。` };
  }
  guard.troops = Math.max(GUARD_MIN_TROOPS, Math.round(guard.troops * 0.9));
  guard.morale = clamp(guard.morale - 6, 10, 100);
  if (front) front.pressure = clamp(front.pressure + 6, 0, 100);
  return { ok: false, note: `禁军远袭${pf.name}失利，折兵损锐，敌势稍张。` };
}

/** 测试专用：直接触发一府失守，用于验证失守减丁等规则 */
export function fallPrefectureForTest(state: GameState, pfId: string, faction: FrontierFactionId): void {
  fallPrefecture(state, pfId, faction);
}

/** 京兆府是否失守（亡国判定） */
export function capitalHasFallen(state: GameState): boolean {
  return !!state.prefectures.pf_jingzhao?.occupiedBy;
}
