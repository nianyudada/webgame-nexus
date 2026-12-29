// ===== 散官荣养体系（从二品/正三品/正四品明升暗降，文武分治）=====
// 尊其位而夺其权：授虚衔、厚禄、无实权，避免直接贬官造成的好感流失。
// 与三公（二品）并列但独立：不入 CENTRAL_OFFICES、不参与铨选考课差遣监军、不计入缺员。
// 固定季俸、纯规则计算、不使用 Math.random。
import {
  GameState, Memorial, Official, HonoraryRank, HonoraryTier, HonoraryLine,
  HonoraryRankRecord, FactionId,
} from '../types/game';
import { FACTION_META } from '../data/staticData';
import { getOfficialGrade, resolveLevel } from './officialRelations';
import { registerVacancy } from './nominationSystem';
import { isRoyalBloodOfficial } from './royalPeerageSystem';
import { gradeOfOffice } from './promotionRules';
import { CENTRAL_OFFICES } from '../data/staticData';
import { namedOfficeSender, tuituiOfficeLabel } from './officeLabel';
import { vacancyEligibility } from './vacancyEligibility';

/** 散官定义：档位、文武系、虚衔名、名额、固定季俸、荣养恩礼 */
export interface HonoraryRankDef {
  rank: HonoraryRank;
  tier: HonoraryTier;
  line: HonoraryLine;
  cap: number;
  quarterlySalary: number;
  loyaltyBonus: number;
  favorBonus: number;
}

// 三档：上散（从二品，只文系）、中散（正三品，文武）、下散（正四品，文武）。
// 从四品仅转运使一职、不设散官；殿前司皇族世掌、排除；从二品无武系实缺、不设武衔。
export const HONORARY_RANKS: HonoraryRankDef[] = [
  { rank: '光禄大夫', tier: 'senior', line: 'civil', cap: 1, quarterlySalary: 5000, loyaltyBonus: 14, favorBonus: 5 },
  { rank: '金紫光禄大夫', tier: 'upper', line: 'civil', cap: 2, quarterlySalary: 4000, loyaltyBonus: 12, favorBonus: 4 },
  { rank: '冠军大将军', tier: 'upper', line: 'military', cap: 2, quarterlySalary: 4000, loyaltyBonus: 12, favorBonus: 4 },
  { rank: '中散大夫', tier: 'middle', line: 'civil', cap: 3, quarterlySalary: 2000, loyaltyBonus: 8, favorBonus: 3 },
  { rank: '折冲都尉', tier: 'middle', line: 'military', cap: 3, quarterlySalary: 2000, loyaltyBonus: 8, favorBonus: 3 },
];

export const HONORARY_RANK_BY_NAME: Record<HonoraryRank, HonoraryRankDef> =
  Object.fromEntries(HONORARY_RANKS.map((d) => [d.rank, d])) as Record<HonoraryRank, HonoraryRankDef>;

/** 已占某衔的在册人数（起复离册者不再占额） */
function holdersOf(state: GameState, rank: HonoraryRank): number {
  return (state.honoraryRoster ?? []).filter((r) => r.rank === rank && r.restoredTurn === undefined).length;
}

/** 起复第 n 次的代价（第 1 次 n=1）：国库 8000×n，忠诚 −8×n、派系好感 −3×n（封顶 100/0） */
export function honoraryRestoreCost(n: number): { silver: number; loyalty: number; favor: number } {
  const times = Math.max(1, Math.floor(n));
  return { silver: 8000 * times, loyalty: 8 * times, favor: 3 * times };
}

/** 当前某官下次起复的序号（= 已起复次数 + 1） */
export function nextHonoraryRestoreTimes(state: GameState, officialId: string): number {
  return (state.honoraryRestoreCounts?.[officialId] ?? 0) + 1;
}

/** 在册散官（未起复离册） */
export function honoraryRosterActive(state: GameState): HonoraryRankRecord[] {
  return (state.honoraryRoster ?? []).filter((r) => r.restoredTurn === undefined);
}

/** 某官当前是否在散官册中（未起复） */
export function isHonoraryRetired(state: GameState, officialId: string): boolean {
  return honoraryRosterActive(state).some((r) => r.officialId === officialId);
}

/**
 * 官员可授的散官虚衔（单一真相源）。
 * 资格：在任、status=active、从二品/正三品/正四品（getOfficialGrade 2.5/3/4）、
 *   非宦官/皇城司/观风/宗室/三公/殿前司/已荣养；从四品（仅转运使）不设散官。
 * 品级决定档位（2.5→上散、3→中散、4→下散），文武由 resolveLevel.line 决定
 * 从二品只有文系（无武系实缺）；同名衔满额则回退同档另一系（若亦满则 null）。
 */
export function eligibleHonoraryRank(state: GameState, off: Official): HonoraryRankDef | null {
  if (off.status !== 'active' || !off.officeId) return null;
  if (off.faction === 'eunuch') return null;
  if (isHonoraryRetired(state, off.id)) return null;
  // 已在三公册者不重复荣养
  if ((state.sangong ?? []).some((r) => r.officialId === off.id && r.restoredTurn === undefined)) return null;
  const oid = off.officeId;
  if (oid === 'chenghuangsi' || oid.startsWith('guanfeng') || oid.startsWith('county:')) return null;
  // 宗室血亲（殿前司等皇族职）不纳入散官体系
  if (isRoyalBloodOfficial(off) || oid === 'dianqiansi') return null;

  const grade = getOfficialGrade(off, state);
  const tier: HonoraryTier | null =
    grade === 2.5 ? 'senior' : grade === 3 ? 'upper' : grade === 4 ? 'middle' : null;
  if (!tier) return null;

  const lineInfo = resolveLevel(off, state);
  const preferred: HonoraryLine = lineInfo.line === 'military' ? 'military' : 'civil';
  const candidates = HONORARY_RANKS.filter((d) => d.tier === tier);
  const ordered = [
    ...candidates.filter((d) => d.line === preferred),
    ...candidates.filter((d) => d.line !== preferred),
  ];
  return ordered.find((d) => holdersOf(state, d.rank) < d.cap) ?? null;
}

/** 生成散官荣养奏章（吏部上奏，宣政殿朱批） */
export function buildHonoraryPromotionMemorial(state: GameState, off: Official, def: HonoraryRankDef): Memorial {
  const factionName = FACTION_META[off.faction]?.name ?? '该派';
  const vacated = off.officeLabel;
  return {
    id: `honorary_${off.id}_${state.turn}`,
    kind: 'honorary_promotion',
    turn: state.turn,
    title: `荣养重臣：升${off.name}为${def.rank}`,
    ...namedOfficeSender(state, 'libu_personnel', {
      senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu',
    }),
    body:
      `吏部奏：${factionName}${vacated}${off.name}，政见与圣意多违，去之恐伤国体，留之则掣肘庶政。` +
      `臣等议：宜授${def.rank}虚衔——位望愈尊、禄秩优厚，而不预军国实政；所遗职事，另择贤能。` +
      `如此则恩礼不失，朝纲无扰。伏请陛下裁断。`,
    resolved: false,
    urgent: false,
    targetOfficialId: off.id,
    honoraryRank: def.rank,
    honoraryTier: def.tier,
    honoraryLine: def.line,
    formerOfficeLabel: vacated,
    choices: [
      { id: 'approve', label: `准奏，授${off.name}${def.rank}（荣养）`, style: 'primary', hint: '本人忠诚与派系好感提升；夺其实权；国库每季增一份厚禄' },
      { id: 'reject', label: '不准，仍留原任', style: 'secondary' },
    ],
  };
}

/** 执行授散官：清原实职、入册、加恩礼。成功返回 true。 */
export function promoteToHonoraryRank(
  state: GameState,
  officialId: string,
  rank: HonoraryRank,
): boolean {
  const off = state.officials[officialId];
  if (!off) return false;
  const def = HONORARY_RANK_BY_NAME[rank];
  if (!def) return false;
  if (holdersOf(state, rank) >= def.cap) return false;
  if (isHonoraryRetired(state, officialId)) return false;

  const oid = off.officeId;
  const oldLabel = off.officeLabel;
  // 清原实职槽：中央官与地方官分别清 holderId 并登记缺员
  if (oid && oid in state.centralOffices) {
    const slot = state.centralOffices[oid as keyof typeof state.centralOffices];
    if (slot.holderId === officialId) {
      slot.holderId = '';
      slot.vacantSeasons = 0;
      registerVacancy(state, oid, 'transfer');
    }
  } else if (oid && state.localOffices[oid]) {
    const slot = state.localOffices[oid];
    if (slot.holderId === officialId) {
      slot.holderId = '';
      slot.vacantSeasons = 0;
      registerVacancy(state, oid, 'transfer');
    }
  }
  off.officeId = null;
  off.officeLabel = `${rank}（荣养虚衔）`;
  off.honoraryRank = rank;
  off.tenureSeasons = 0;

  const record: HonoraryRankRecord = {
    officialId,
    name: off.name,
    rank,
    tier: def.tier,
    line: def.line,
    promotedTurn: state.turn,
    formerOfficeLabel: oldLabel,
    formerOfficeId: oid ?? undefined,
    faction: off.faction,
    restoreCount: state.honoraryRestoreCounts?.[officialId] ?? 0,
  };
  if (!state.honoraryRoster) state.honoraryRoster = [];
  state.honoraryRoster.push(record);

  off.loyalty = Math.min(100, off.loyalty + def.loyaltyBonus);
  const fac: FactionId = off.faction;
  if (state.factions[fac]) {
    state.factions[fac].favor = Math.min(100, state.factions[fac].favor + def.favorBonus);
  }
  return true;
}

/**
 * 起复：有阙时由玩家主动发起。扣递增代价（国库/忠诚/派系好感），清虚衔、离册。
 * 本函数只处理散官册与个人标记、代价；真正授实职由调用方走 appointToOffice。
 */
export function releaseHonoraryRank(
  state: GameState,
  officialId: string,
  officeId: string,
): boolean {
  const off = state.officials[officialId];
  const idx = (state.honoraryRoster ?? []).findIndex(
    (r) => r.officialId === officialId && r.restoredTurn === undefined,
  );
  if (!off || idx < 0 || !officeId) return false;
  const record = state.honoraryRoster![idx];
  const times = (state.honoraryRestoreCounts?.[officialId] ?? 0) + 1;
  const cost = honoraryRestoreCost(times);
  if (state.treasury < cost.silver) return false;

  state.treasury = Math.max(0, state.treasury - cost.silver);
  state.lastSeasonExpense = (state.lastSeasonExpense ?? 0) + cost.silver;
  off.loyalty = Math.max(0, off.loyalty - cost.loyalty);
  if (state.factions[off.faction]) {
    state.factions[off.faction].favor = Math.max(0, state.factions[off.faction].favor - cost.favor);
  }
  off.honoraryRank = undefined;
  off.officeLabel = '待缺起复';
  record.restoredTurn = state.turn;
  record.restoredToOfficeId = officeId;
  record.restoreCount = times;
  if (!state.honoraryRestoreCounts) state.honoraryRestoreCounts = {};
  state.honoraryRestoreCounts[officialId] = times;
  return true;
}

/** 每季结算散官厚禄（国库支出）：按在册未起复者固定档发放 */
export function settleHonorarySalaries(state: GameState): number {
  let cost = 0;
  for (const r of honoraryRosterActive(state)) {
    cost += HONORARY_RANK_BY_NAME[r.rank]?.quarterlySalary ?? 0;
  }
  if (cost > 0) {
    state.treasury = Math.max(0, state.treasury - cost);
    state.lastSeasonExpense = (state.lastSeasonExpense ?? 0) + cost;
  }
  return cost;
}

/**
 * 在册散官可选起复的实阙：只列当前无人占据、且品级相称的官缺（文/武线匹配）。
 * 上散（原从二品）补二~三品中央职，不补道级（避免连降两级）
 * 中散（原三品）补三~四品并开放道级要职；下散（原四品）补四~五品并开放道级要职。
 * 纯读、不造人；旧档无册返回空。
 */
export function honoraryRestoreVacancies(state: GameState, officialId: string): Array<{ officeId: string; label: string }> {
  const rec = (state.honoraryRoster ?? []).find(
    (r) => r.officialId === officialId && r.restoredTurn === undefined,
  );
  if (!rec) return [];
  const out: Array<{ officeId: string; label: string }> = [];
  const seen = new Set<string>();
  const add = (oid: string, label: string) => {
    if (!oid || seen.has(oid)) return;
    seen.add(oid);
    out.push({ officeId: oid, label });
  };
  const off = state.officials[officialId];
  // 中央空阙：按原品级档位与文武线筛
  Object.entries(CENTRAL_OFFICES).forEach(([oid, def]) => {
    const slot = state.centralOffices[oid as keyof typeof state.centralOffices];
    if (!slot || slot.holderId) return;
    if (def.lockedFaction && def.lockedFaction !== rec.faction) return;
    if (oid === 'dianqiansi') return; // 禁军皇族世掌，散官不入列
    const isMil = Boolean(def.isMilitary);
    if (isMil !== (rec.line === 'military')) return;
    const g = gradeOfOffice(oid, state);
    const fits = rec.tier === 'senior' ? g >= 2 && g <= 3
      : rec.tier === 'upper' ? g >= 3 && g <= 4
      : g >= 4 && g <= 5;
    if (fits && (!off || !vacancyEligibility(state, off, oid))) add(oid, def.name);
  });
  // 道级要职空阙（四级，文武对应）：上散不补道级，避免从二品连降两级
  if (rec.tier !== 'senior') {
    Object.values(state.daos).forEach((dao) => {
      const needMil = rec.line === 'military';
      const suffix = needMil ? 'defense' : 'civil';
      const oid = `dao:${dao.id}:${suffix}`;
      if (state.localOffices[oid] && !state.localOffices[oid].holderId && (!off || !vacancyEligibility(state, off, oid))) {
        add(oid, tuituiOfficeLabel(state, oid));
      }
    });
  }
  return out;
}
