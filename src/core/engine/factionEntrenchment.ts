/**
 * 派系坐大硬后果收口
 *
 * 触发口径：
 * - `overLineSeasons` 是历史累计越线季数，只增不减，继续服务终局评分
 * - `factionEntrenchedSeasons` 是连续越线季数，退出越线即清零
 * - 连续第 3 季起触发「坐大实祸」，第 5 季起触发「质变结局折」。
 *
 * 硬约束：
 * - 所有新增影响都是确定性修正；构陷线报仍用独立派生种子
 * - 修正只接入已有 P2 / 战事 / 宫城安全通道，不改考课、升迁、弹劾触发条件与危机阈值
 * - 锁派职位不计势力，因此「断然削夺」只挑可竞争职位，保证罢免后 power 真的下降
 * - 旧档新字段缺省为 0 / false，不升存档 schema。
 */
import { CENTRAL_OFFICES, FACTION_META } from '../data/staticData';
import { FactionId, FactionState, GameState, MemorialChoice, Official } from '../types/game';
import { calculateAllFactionPowers } from './initGame';
import { lockedFactionOfOffice } from './factionOfficeLock';
import { P2_FLAGS } from './p2Modifiers';
import { closeCareer, registerVacancy } from './nominationSystem';
import { vacateCountySeat } from './countySeatSync';
import { tuituiOfficeLabel } from './officeLabel';
import { chargeTreasury } from './economyScale';

export const ENTRENCH_HARDSHIP_FROM = 3;
export const ENTRENCH_CULMINATION_FROM = 5;

export type EntrenchmentLevel = 0 | 1 | 2;

export interface EntrenchmentEffect {
  /** 0=未坐大；1=第3季起坐大实祸；2=第5季起质变档 */
  level: EntrenchmentLevel;
  /** 清流：弹劾目标热度与判决分 */
  impeachmentHeat: number;
  /** 勋贵/世家：军议封驳（边镇要挟亦走此通道） */
  vetoChance: number;
  /** 世家：清丈隐田阻力 */
  clearLandResistance: number;
  /** 豪强：地方抗税/流民压力 */
  localUnrest: number;
  /** 宦官：宫城安全分修正 */
  guardSecurity: number;
  /** 宦官：构陷密报概率加成 */
  fabricateChance: number;
  /** 勋贵：军械成色乘数（<1） */
  armoryFactor: number;
  /** 勋贵：每季军费乘数（>1） */
  supplyCostFactor: number;
  /** 豪强：每季叛乱压力增量 */
  rebellionPressure: number;
}

const NEUTRAL_EFFECT: EntrenchmentEffect = {
  level: 0,
  impeachmentHeat: 0,
  vetoChance: 0,
  clearLandResistance: 0,
  localUnrest: 0,
  guardSecurity: 0,
  fabricateChance: 0,
  armoryFactor: 1,
  supplyCostFactor: 1,
  rebellionPressure: 0,
};

const HARDSHIP_EFFECT: EntrenchmentEffect = {
  level: 1,
  impeachmentHeat: 2,
  vetoChance: 0.02,
  clearLandResistance: 0.04,
  localUnrest: 1,
  guardSecurity: -2,
  fabricateChance: 0.02,
  armoryFactor: 0.94,
  supplyCostFactor: 1.08,
  rebellionPressure: 1,
};

const CULMINATION_EFFECT: EntrenchmentEffect = {
  level: 2,
  impeachmentHeat: 3,
  vetoChance: 0.04,
  clearLandResistance: 0.07,
  localUnrest: 2,
  guardSecurity: -3,
  fabricateChance: 0.04,
  armoryFactor: 0.9,
  supplyCostFactor: 1.16,
  rebellionPressure: 2,
};

/** 旧档缺省 0；只认五派，皇权不参与坐大。 */
export function entrenchmentLevel(state: GameState, fid: FactionId): EntrenchmentLevel {
  if (!P2_FLAGS.factionEntrenchment) return 0;
  if (fid === 'imperial') return 0;
  const seasons = state.factions[fid]?.factionEntrenchedSeasons ?? 0;
  if (seasons >= ENTRENCH_CULMINATION_FROM) return 2;
  if (seasons >= ENTRENCH_HARDSHIP_FROM) return 1;
  return 0;
}

/**
 * 坐大修正总表。调用方只取自己通道所需字段，避免各模块重写阈值。
 * 五派互不串味：每个字段只由对应派系的连续越线季数驱动。
 */
export function factionEntrenchmentEffect(state: GameState, fid: FactionId): EntrenchmentEffect {
  const level = entrenchmentLevel(state, fid);
  if (level === 0) return NEUTRAL_EFFECT;
  const base = level === 2 ? CULMINATION_EFFECT : HARDSHIP_EFFECT;
  // 只让对应派系的输出生效，其余字段归零/中性。
  const isolated: EntrenchmentEffect = { ...NEUTRAL_EFFECT, level };
  switch (fid) {
    case 'qingliu':
      isolated.impeachmentHeat = base.impeachmentHeat;
      break;
    case 'xungui':
      isolated.vetoChance = base.vetoChance;
      isolated.armoryFactor = base.armoryFactor;
      isolated.supplyCostFactor = base.supplyCostFactor;
      break;
    case 'shijia':
      isolated.vetoChance = base.vetoChance;
      isolated.clearLandResistance = base.clearLandResistance;
      break;
    case 'haoqiang':
      isolated.localUnrest = base.localUnrest;
      isolated.rebellionPressure = base.rebellionPressure;
      break;
    case 'eunuch':
      isolated.guardSecurity = base.guardSecurity;
      isolated.fabricateChance = base.fabricateChance;
      break;
    default:
      break;
  }
  return isolated;
}

/** 各调用点的单一来源；P2 开关关闭或旧档一律返回中性。 */
export function qingliuImpeachmentHeatSource(state: GameState): number {
  return factionEntrenchmentEffect(state, 'qingliu').impeachmentHeat;
}
export function xunguiVetoChanceSource(state: GameState): number {
  return factionEntrenchmentEffect(state, 'xungui').vetoChance;
}
export function shijiaVetoChanceSource(state: GameState): number {
  return factionEntrenchmentEffect(state, 'shijia').vetoChance;
}
export function shijiaClearLandResistanceSource(state: GameState): number {
  return factionEntrenchmentEffect(state, 'shijia').clearLandResistance;
}
export function haoqiangUnrestSource(state: GameState): number {
  return factionEntrenchmentEffect(state, 'haoqiang').localUnrest;
}
export function eunuchGuardSecuritySource(state: GameState): number {
  return factionEntrenchmentEffect(state, 'eunuch').guardSecurity;
}
export function eunuchFabricateChanceSource(state: GameState): number {
  return factionEntrenchmentEffect(state, 'eunuch').fabricateChance;
}
export function xunguiArmoryFactor(state: GameState): number {
  return factionEntrenchmentEffect(state, 'xungui').armoryFactor;
}
export function xunguiSupplyCostFactor(state: GameState): number {
  return factionEntrenchmentEffect(state, 'xungui').supplyCostFactor;
}

/** 每季一次性落点：豪强坐大直接抬叛乱压力，其余派系走各自判定通道。 */
export function applyEntrenchmentSeasonalPressure(state: GameState): void {
  const pressure = factionEntrenchmentEffect(state, 'haoqiang').rebellionPressure;
  if (pressure <= 0) return;
  state.rebellionPressure = Math.max(0, Math.min(100, (state.rebellionPressure ?? 0) + pressure));
}

/** 连续越线计数：越线累加，退出清零；与只增不减的 overLineSeasons 分开。 */
export function advanceEntrenchmentStreak(state: GameState, fid: FactionId, overLine: boolean): void {
  if (fid === 'imperial') return;
  const f: FactionState | undefined = state.factions[fid];
  if (!f) return;
  if (overLine) {
    f.factionEntrenchedSeasons = (f.factionEntrenchedSeasons ?? 0) + 1;
    return;
  }
  f.factionEntrenchedSeasons = 0;
  f.factionEntrenchmentCulminationIssued = false;
}

interface PowerSeat {
  officeId: string;
  label: string;
  weight: number;
  officialId: string;
}

/** 只挑会计入势力的可竞争职位：锁派职位罢免后仍补同派，不计入削夺名单。 */
export function findCompetitiveFactionSeats(state: GameState, fid: FactionId): PowerSeat[] {
  if (fid === 'imperial') return [];
  const seats: PowerSeat[] = [];

  (Object.keys(state.centralOffices) as Array<keyof typeof state.centralOffices>).forEach((oid) => {
    const slot = state.centralOffices[oid];
    if (!slot.holderId) return;
    const off = state.officials[slot.holderId];
    if (!off || off.status !== 'active' || off.faction !== fid) return;
    if (lockedFactionOfOffice(String(oid), state)) return;
    const def = CENTRAL_OFFICES[oid as keyof typeof CENTRAL_OFFICES];
    seats.push({
      officeId: String(oid),
      label: tuituiOfficeLabel(state, String(oid)),
      weight: (def?.weight ?? 1) + Math.round((off.prestige ?? 50) * 0.1) + 20,
      officialId: off.id,
    });
  });

  Object.entries(state.localOffices).forEach(([oid, slot]) => {
    if (!slot.holderId) return;
    const off = state.officials[slot.holderId];
    if (!off || off.status !== 'active' || off.faction !== fid) return;
    if (lockedFactionOfOffice(oid, state)) return;
    seats.push({
      officeId: oid,
      label: tuituiOfficeLabel(state, oid),
      weight: (oid.startsWith('dao:') ? 4.5 : 1.8) + (off.prestige ?? 50) * 0.025,
      officialId: off.id,
    });
  });

  return seats.sort((a, b) => b.weight - a.weight);
}

function dismissSeat(state: GameState, seat: PowerSeat): string {
  const off: Official | undefined = state.officials[seat.officialId];
  if (!off || off.status !== 'active') return '';
  const oid = off.officeId ?? seat.officeId;
  if (oid in state.centralOffices) {
    state.centralOffices[oid as keyof typeof state.centralOffices].holderId = null;
    registerVacancy(state, oid, 'dismissal');
  } else if (state.localOffices[oid]) {
    state.localOffices[oid].holderId = null;
    registerVacancy(state, oid, 'dismissal');
  }
  vacateCountySeat(state, off, 'dismissal');
  closeCareer(off, state.turn);
  off.officeId = null;
  off.status = 'dismissed';
  off.dismissedCooldown = 12;
  off.appraisalPending = undefined;
  off.officeLabel = `${seat.label}·坐大削夺`;
  off.prestige = Math.max(0, off.prestige - 12);
  off.loyalty = Math.max(0, off.loyalty - 8);
  return `${off.name}（${seat.label}）`;
}

/** 断然削夺：罢 1~2 名可竞争要职，末尾重算势力，确保 power 真下降。 */
export function stripFactionPowerSeats(state: GameState, fid: FactionId, count: number): { removed: string[]; note: string } {
  const seats = findCompetitiveFactionSeats(state, fid).slice(0, Math.max(1, Math.min(2, count)));
  const removed = seats.map((seat) => dismissSeat(state, seat)).filter(Boolean);
  const fac = state.factions[fid];
  if (fac) {
    fac.favor = Math.max(0, fac.favor - (removed.length > 1 ? 14 : 9));
    fac.eventModifier -= removed.length > 1 ? 18 : 12;
  }
  calculateAllFactionPowers(state);
  const name = FACTION_META[fid]?.name ?? '该派';
  return {
    removed,
    note: removed.length
      ? `罢免${name}可竞争要职：${removed.join('、')}；该派势力已重算下降。`
      : `${name}无可削夺的可竞争要职，仅压低其近期气焰；锁派职位无法靠人事削夺改变。`,
  };
}

const CULMINATION_LABELS: Record<
  FactionId,
  { crackdown: string; concede: string; gamble: string; body: string }
> = {
  imperial: { crackdown: '', concede: '', gamble: '', body: '' },
  qingliu: {
    crackdown: '大兴案牍，尽夺言路',
    concede: '许以清议之柄，暂行姑息',
    gamble: '孤注一掷，纵台谏一网打尽',
    body: '台谏连章交攻，几乎所有弹章皆出清流门户；言路已成党争之器，外朝不敢异论。',
  },
  xungui: {
    crackdown: '夺边镇兵柄，按军法问罪',
    concede: '允其增饷增兵，暂安抚边将',
    gamble: '孤注一掷，倾国与边镇争胜负',
    body: '边将拥兵自重，军费岁增而军械日窳，边镇文书渐有不奉朝廷调度之迹。',
  },
  shijia: {
    crackdown: '收封驳之权，重典清丈',
    concede: '复其门第旧例，暂缓清丈',
    gamble: '孤注一掷，强推一次全国清丈',
    body: '高门把持封驳、隐匿田产，诏令出自枢府亦多被格回，州县田册一仍其旧。',
  },
  haoqiang: {
    crackdown: '按问首倡，解散乡兵',
    concede: '停清丈减加征，以安乡里',
    gamble: '孤注一掷，尽发县兵压境',
    body: '乡绅与县吏表里为奸，抗税聚众之事频发，隐田追征几同具文。',
  },
  eunuch: {
    crackdown: '尽撤内廷耳目，严鞫欺罔',
    concede: '厚赏内侍，暂许密折专达',
    gamble: '孤注一掷，以中旨尽易外朝',
    body: '密报多出其手而真伪难辨，外朝奏章先经内廷过滤，宫禁宿卫亦惟内侍之命是从。',
  },
};

/** 第3季起：普通危机折加「断然削夺」；第5季起：三选一质变折。 */
export function entrenchmentCrisisChoices(state: GameState, fid: FactionId, level: EntrenchmentLevel): MemorialChoice[] {
  const base: MemorialChoice[] =
    level >= 2
      ? [
          { id: 'entrench_crackdown', label: CULMINATION_LABELS[fid].crackdown, costEnergy: 2, hint: '重创其势力，但积怨极深', style: 'danger' },
          { id: 'entrench_concede', label: CULMINATION_LABELS[fid].concede, costEnergy: 1, costSilver: 80000, hint: '暂纾其锋，代价是国库与权威', style: 'secondary' },
          { id: 'entrench_gamble', label: CULMINATION_LABELS[fid].gamble, costEnergy: 2, hint: '成败在此一举，朝局与民生俱受冲击', style: 'danger' },
        ]
      : [
          { id: 'suppress_crisis', label: '严加裁抑，削夺气焰', costEnergy: 1, hint: '压低其近期事件势力，但招致该派激烈怨望', style: 'danger' },
          { id: 'concede_crisis', label: '暂予安抚，另谋人事制衡', costEnergy: 1, costSilver: 60000, hint: '缓和对抗，须尽快在宣政殿/枢密院调整要职配比', style: 'secondary' },
        ];
  if (level >= 1 && seatsAvailable(state, fid)) {
    base.push({
      id: 'strip_seat',
      label: '断然削夺，罢其要职',
      costEnergy: 2,
      hint: '只罢可竞争要职：锁派职位任谁都同派，削之无益',
      style: 'danger',
    });
  }
  return base;
}

function seatsAvailable(state: GameState, fid: FactionId): boolean {
  return findCompetitiveFactionSeats(state, fid).length > 0;
}

/** 危机折文案；不改 Memorial kind，复用 crisis_event 路由。 */
export function entrenchmentCrisisContent(
  state: GameState,
  fid: FactionId,
  level: EntrenchmentLevel,
): { title: string; body: string; eventTemplateId: string; choices: MemorialChoice[] } {
  const meta = FACTION_META[fid];
  const seasons = state.factions[fid]?.factionEntrenchedSeasons ?? 0;
  const memory = state.factions[fid]?.factionMemoryAction === 'appease' ? '前番姑息已使其得寸进尺。' : '';
  const cumulative = level >= 2
    ? `${CULMINATION_LABELS[fid].body}连续越线已及${seasons}季，质变之局已成，非寻常裁抑可解。`
    : level === 1
      ? `${meta.crisisDesc}连续越线已及${seasons}季，党羽盘踞要津，政令为其所格。`
      : meta.crisisDesc;
  return {
    title: level >= 2
      ? `【派系质变】${meta.crisisName}·大局已成`
      : level === 1
        ? `【派系坐大】${meta.crisisName}·实祸已萌`
        : `【派系越线危机】${meta.crisisName}`,
    body: `${meta.name}势力已越警戒线！${cumulative}${memory} 若不及时制衡，皇权将遭架空！`,
    eventTemplateId: level >= 2 ? 'entrenchment_culmination' : level === 1 ? 'entrenchment_hardship' : 'faction_crisis',
    choices: entrenchmentCrisisChoices(state, fid, level),
  };
}

/** 质变三选一结算：全为即时确定性后果，无自动亡国、无 RNG。 */
export function applyEntrenchmentCulmination(state: GameState, fid: FactionId, choiceId: string): string {
  const fac = state.factions[fid];
  const name = FACTION_META[fid]?.name ?? '该派';
  let note = '';
  if (!fac) return '派系台账缺失，质变折无从落实。';

  if (choiceId === 'entrench_crackdown') {
    const stripped = stripFactionPowerSeats(state, fid, 2);
    fac.eventModifier -= 30;
    fac.favor = Math.max(0, fac.favor - 18);
    if (fid === 'haoqiang') state.rebellionPressure = Math.min(100, (state.rebellionPressure ?? 0) + 6);
    note = `对${name}强力镇压：${stripped.note}该派怨望极深，后续更易激生事端。`;
  } else if (choiceId === 'entrench_concede') {
    fac.favor = Math.min(100, fac.favor + 16);
    fac.eventModifier -= 6;
    if (fid === 'xungui') chargeTreasury(state, 50000);
    if (fid === 'haoqiang') state.rebellionPressure = Math.max(0, (state.rebellionPressure ?? 0) - 6);
    note = `对${name}妥协让步：其气焰稍纾、好感略回，然国库与皇权威信付出代价。`;
  } else if (choiceId === 'entrench_gamble') {
    fac.eventModifier -= 40;
    fac.favor = Math.max(0, fac.favor - 25);
    state.rebellionPressure = Math.min(100, (state.rebellionPressure ?? 0) + 8);
    state.legacy.notableFaults.push(`${name}坐大局成，帝孤注一掷，朝局与生民俱受震荡。`);
    note = `孤注一掷压制${name}：其势大损，然朝局震荡、民怨骤起，后患未可量。`;
  } else {
    note = '质变折未识别朱批，按留中处理。';
  }

  // 质变档已裁决：连续越线计数重起一轮；仍越线者下一季从 1 重新累计。
  fac.factionEntrenchedSeasons = 0;
  fac.factionEntrenchmentCulminationIssued = false;
  return note;
}
