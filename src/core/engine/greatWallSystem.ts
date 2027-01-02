import { GREAT_WALL_PASS_ZONE_TEMPLATE } from '../data/staticData';
import type {
  GameState,
  GreatWallSegmentId,
  GreatWallSegmentState,
  GreatWallState,
  FrontierZone,
} from '../types/game';

/**
 * 北境玄朔关长城工程（纯状态层，不掷骰、不扣银）。
 * 枢密院军事工程：四段须按东→中→西→关依次兴筑，同时只开一役，不占用司农寺工程名额
 * 在建期遭北狄袭扰则顺延并追加工费（掷骰由 simulation 的独立散列负责，本模块只记账）。
 */
export interface GreatWallSegmentSpec {
  id: GreatWallSegmentId;
  name: string;
  short: string;
  cost: number;
  seasons: number;
  repairCost: number;
  repairSeasons: number;
  delayFee: number;
  note: string;
}

export const GREAT_WALL_SEGMENTS: Record<GreatWallSegmentId, GreatWallSegmentSpec> = {
  east: {
    id: 'east', name: '东段·怀朔塞', short: '东段',
    cost: 400000, seasons: 6, repairCost: 270000, repairSeasons: 4, delayFee: 40000,
    note: '接怀朔军北界，成则阻断铁鹞川敌骑接壤南犯。',
  },
  middle: {
    id: 'middle', name: '中段·安朔障', short: '中段',
    cost: 470000, seasons: 7, repairCost: 330000, repairSeasons: 5, delayFee: 48000,
    note: '横亘安朔军正面，成则屏蔽白草原铁骑南侵。',
  },
  west: {
    id: 'west', name: '西段·瀚宁垣', short: '西段',
    cost: 530000, seasons: 8, repairCost: 390000, repairSeasons: 6, delayFee: 56000,
    note: '依山连绵宣威、靖瀚北缘，成则玄河源不得接壤犯边。',
  },
  gate: {
    id: 'gate', name: '关城·玄朔关', short: '关城',
    cost: 670000, seasons: 10, repairCost: 450000, repairSeasons: 7, delayFee: 80000,
    note: '镇戎军北口筑关，关成则北狄不得径犯镇戎，只余玄朔一门。',
  },
};

/** 北疆府州军 ↔ 对应长城段的一一映射（与舆图北疆实界完全对齐） */
export const GREAT_WALL_PREFECTURE_SEGMENT: Readonly<Record<string, GreatWallSegmentId>> = {
  pf_huaishuo: 'east',
  pf_anshuo: 'middle',
  pf_zhenrong: 'gate',
  pf_xuanwei: 'west',
  pf_jinghan: 'west',
};

/** 某长城段对应的正面北狄领地（与舆图北疆共边一一对应） */
export const GREAT_WALL_SEGMENT_ENEMY_ZONE: Readonly<Record<GreatWallSegmentId, string>> = {
  east: 'bd_tieyaochuan',
  middle: 'bd_baicaoyuan',
  west: 'bd_xuanheyuan',
  gate: 'bd_dongying',
};

export const GREAT_WALL_SEGMENT_ORDER: readonly GreatWallSegmentId[] = ['east', 'middle', 'west', 'gate'];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function emptySegment(): GreatWallSegmentState {
  return { status: 'unbuilt' };
}

/** 只读取得完整四段状态；旧档缺字段一律按未建处理。 */
export function getGreatWallState(state: GameState): GreatWallState {
  const existing = state.greatWall;
  const segments = {} as Record<GreatWallSegmentId, GreatWallSegmentState>;
  GREAT_WALL_SEGMENT_ORDER.forEach((id) => {
    segments[id] = existing?.segments?.[id] ? { ...existing.segments[id] } : emptySegment();
  });
  return {
    segments,
    completedTurn: existing?.completedTurn,
    passLostTurn: existing?.passLostTurn,
    breachedTurn: existing?.breachedTurn,
    restoredTurn: existing?.restoredTurn,
  };
}

/** 写操作前补齐旧档字段。 */
export function ensureGreatWallState(state: GameState): GreatWallState {
  if (!state.greatWall) state.greatWall = getGreatWallState(state);
  if (!state.greatWall.segments) state.greatWall.segments = {} as GreatWallState['segments'];
  GREAT_WALL_SEGMENT_ORDER.forEach((id) => {
    if (!state.greatWall!.segments[id]) state.greatWall!.segments[id] = emptySegment();
  });
  return state.greatWall!;
}

/** 四段墙体本身已成或虽受损但仍在；不要求玄朔关据点已插入，供竣工合拢判定使用。 */
function areGreatWallSegmentsStructurallyComplete(state: GameState): boolean {
  const wall = getGreatWallState(state);
  return GREAT_WALL_SEGMENT_ORDER.every((id) => {
    const status = wall.segments[id].status;
    return status === 'built' || status === 'damaged';
  });
}

/** 结构合拢：四段已成或虽受损但仍在，且玄朔关据点已插入。 */
export function isGreatWallStructurallyComplete(state: GameState): boolean {
  return areGreatWallSegmentsStructurallyComplete(state) && !!state.frontierZones.bd_wall_pass;
}

/** 四段全为完好，用于判断「残段是否已修复」。 */
export function isGreatWallFullyRestored(state: GameState): boolean {
  const wall = getGreatWallState(state);
  return GREAT_WALL_SEGMENT_ORDER.every((id) => wall.segments[id].status === 'built')
    && !!state.frontierZones.bd_wall_pass;
}

/** 玄朔关是否仍在我手（无据点按在手，避免异常旧档误开三寨）。 */
export function isGreatWallPassHeld(state: GameState): boolean {
  const z = state.frontierZones.bd_wall_pass;
  return !z || z.status !== 'hostile';
}

/** 关隘失守且已过反应窗口：旧档缺 passLostTurn 时按已过窗口处理。 */
export function isGreatWallGateOpen(state: GameState): boolean {
  if (!isGreatWallStructurallyComplete(state)) return false;
  const z = state.frontierZones.bd_wall_pass;
  if (!z || z.status !== 'hostile') return false;
  const wall = getGreatWallState(state);
  const lost = wall.passLostTurn ?? z.passLostTurn;
  if (lost === undefined) return true;
  return state.turn > lost;
}

/** 单段长城是否已修成（含战损仍立） */
export function isGreatWallSegmentBuilt(state: GameState, segId: GreatWallSegmentId): boolean {
  const status = getGreatWallState(state).segments[segId]?.status;
  return status === 'built' || status === 'damaged';
}

/**
 * 某北疆州府正面是否已被对应段长城屏蔽（玄朔关若失守并过反应窗口则全线洞开）。
 * 只要对应段长城建成且未破口，敌方即不可沿该段北疆接壤南犯。
 */
export function isPrefectureShieldedByGreatWall(state: GameState, pfId: string): boolean {
  const segId = GREAT_WALL_PREFECTURE_SEGMENT[pfId];
  if (!segId) return false;
  if (isGreatWallGateOpen(state)) return false;
  // 墙段残破（damaged）已不足以阻断通行，须复修完好（built）方恢复屏蔽
  const segStatus = getGreatWallState(state).segments[segId]?.status;
  if (segStatus !== 'built') return false;
  if (segId === 'gate' && !isGreatWallPassHeld(state)) return false;
  return true;
}

/**
 * 查询某北疆州府 ↔ 北狄域外领地的跨界攻势是否被已建长城阻断
 * 若阻断返回对应长城段 ID，否则返回 null。
 */
export function getBlockingGreatWallSegmentForBorder(
  state: GameState,
  pfId: string,
  zoneId: string
): GreatWallSegmentId | null {
  const segId = GREAT_WALL_PREFECTURE_SEGMENT[pfId];
  if (!segId) return null;
  if (GREAT_WALL_SEGMENT_ENEMY_ZONE[segId] !== zoneId) return null;
  return isPrefectureShieldedByGreatWall(state, pfId) ? segId : null;
}

/**
 * 敌境是否被我方某段已筑长城正面屏蔽（双向阻隔真相源）。
 * 北狄四个前排据点各正对一段长城：玄河源↔西段、近塞牧地↔关城、
 * 白草原↔中段、铁鹞川↔东段。对应段建成且关隘未破口时，该条跨界通道敌我皆不可通行——
 * 敌军不得由此南犯，我军亦不得越墙进讨该敌境；受损/关陷/未筑则通道恢复，双方皆可往来。
 * 只认这段正面关系，不阻断绕经其它据点或收复失地的路线。
 */
export function isZoneFrontallyShieldedByGreatWall(state: GameState, zoneId: string): boolean {
  const shieldedPf = (Object.keys(GREAT_WALL_PREFECTURE_SEGMENT) as string[])
    .find((pfId) => GREAT_WALL_SEGMENT_ENEMY_ZONE[GREAT_WALL_PREFECTURE_SEGMENT[pfId]] === zoneId);
  return shieldedPf ? isPrefectureShieldedByGreatWall(state, shieldedPf) : false;
}

/** 长城对朔方守备的渐进加成：每段建成 +6，受损仅存 +2；关陷则体系反噬 -14。 */
export function greatWallDefenseBonus(state: GameState): number {
  const wall = getGreatWallState(state);
  let bonus = 0;
  GREAT_WALL_SEGMENT_ORDER.forEach((id) => {
    const st = wall.segments[id].status;
    if (st === 'built') bonus += 6;
    else if (st === 'damaged') bonus += 2;
  });
  if (!isGreatWallPassHeld(state)) bonus -= 14;
  return bonus;
}

/** 竣工时插入玄朔关据点；已存在则不覆盖其占领状态。 */
export function insertGreatWallPass(state: GameState): boolean {
  if (state.frontierZones.bd_wall_pass) return false;
  const z: FrontierZone = {
    ...GREAT_WALL_PASS_ZONE_TEMPLATE,
    population: GREAT_WALL_PASS_ZONE_TEMPLATE.population ?? 60000,
    initialPopulation: GREAT_WALL_PASS_ZONE_TEMPLATE.initialPopulation ?? 60000,
    conscriptionRate: GREAT_WALL_PASS_ZONE_TEMPLATE.conscriptionRate ?? 0.2,
  };
  state.frontierZones.bd_wall_pass = z;
  return true;
}

/** 单段竣工：写状态，合拢时插入据点并返回战报注记。 */
export function finishGreatWallSegment(state: GameState, id: GreatWallSegmentId): string {
  const wall = ensureGreatWallState(state);
  const seg = wall.segments[id];
  if (seg.status !== 'building') return '';
  seg.status = 'built';
  seg.dueTurn = undefined;
  seg.lastRaidTurn = undefined;
  const label = GREAT_WALL_SEGMENTS[id].name;
  if (areGreatWallSegmentsStructurallyComplete(state)) {
    const inserted = insertGreatWallPass(state);
    if (wall.completedTurn === undefined) wall.completedTurn = state.turn;
    return inserted
      ? `${label}告成，四段长城合拢；玄朔关新立，北狄南下只剩此一门。`
      : `${label}告成，玄朔关长城体系复完。`;
  }
  return `${label}告成，该段北疆已成墙垣屏蔽，敌骑不可再由此接壤南犯。`;
}

export interface GreatWallDelayRecord {
  id: GreatWallSegmentId;
  fee: number;
  label: string;
}

/**
 * 在建期遭袭：每段每季至多顺延一次，确定性加钱，不掷骰。
 * 返回的 fee 由 simulation 统一扣银；扣款成功后再清 extraSilverDue。
 */
export function applyGreatWallRaidDelays(
  state: GameState,
  turn: number,
  raided: boolean,
): GreatWallDelayRecord[] {
  if (!raided) return [];
  const wall = ensureGreatWallState(state);
  const records: GreatWallDelayRecord[] = [];
  GREAT_WALL_SEGMENT_ORDER.forEach((id) => {
    const seg = wall.segments[id];
    if (seg.status !== 'building' || seg.lastRaidTurn === turn) return;
    const spec = GREAT_WALL_SEGMENTS[id];
    seg.dueTurn = (seg.dueTurn ?? turn + spec.seasons) + 1;
    seg.delayedSeasons = (seg.delayedSeasons ?? 0) + 1;
    seg.lastRaidTurn = turn;
    seg.extraSilverDue = (seg.extraSilverDue ?? 0) + spec.delayFee;
    records.push({ id, fee: spec.delayFee, label: spec.name });
  });
  return records;
}

/** 玄朔关失守：关城转残破，北狄三寨自下一季起重开；当季不处理前沿，留反应窗口。 */
export function loseGreatWallPass(state: GameState): string {
  const wall = ensureGreatWallState(state);
  if (!state.frontierZones.bd_wall_pass) return '';
  const z = state.frontierZones.bd_wall_pass;
  if (z.status === 'hostile') return '';
  z.status = 'hostile';
  z.passDefended = false;
  z.passLostTurn = state.turn;
  wall.passLostTurn = state.turn;
  if (wall.breachedTurn === undefined) wall.breachedTurn = state.turn;
  if (wall.segments.gate.status === 'built') wall.segments.gate.status = 'damaged';
  const front = state.frontiers.beidi;
  if (front) front.pressure = clamp(front.pressure - 8, 0, 100);
  const dao = state.daos.shuofang;
  let troopsLost = 0;
  if (dao) {
    const before = dao.troops ?? 0;
    dao.troops = Math.max(4000, Math.round(before * 0.96));
    troopsLost = Math.max(0, before - dao.troops);
    dao.armyMorale = clamp((dao.armyMorale ?? 60) - 5, 5, 100);
  }
  return `北狄攻陷玄朔关，长城门户洞开；镇戎、安朔、怀朔三寨自下季起重当敌锋，朔方折兵 ${troopsLost.toLocaleString()} 人。`;
}

/** 关隘复归：清失守季、标记残破余波；围城自解由 occupationSystem 负责，避免循环依赖。 */
export function recoverGreatWallPass(state: GameState): string {
  const wall = ensureGreatWallState(state);
  const z = state.frontierZones.bd_wall_pass;
  if (!z) return '';
  z.status = 'raided';
  z.passDefended = true;
  z.passLostTurn = undefined;
  wall.passLostTurn = undefined;
  wall.restoredTurn = state.turn;
  if (wall.segments.gate.status === 'built' || wall.segments.gate.status === 'damaged') {
    wall.segments.gate.status = 'damaged';
  }
  const front = state.frontiers.beidi;
  if (front) front.pressure = clamp(front.pressure - 18, 0, 100);
  return '玄朔关复归朝廷，北狄退保塞外；关城与墙垣残破，须另行拨款复修，不可一役而全功。';
}

/** 文案用档位标签：不出具体概率，只给玩家定性。 */
export function greatWallStatusLabel(state: GameState): string {
  if (!state.frontierZones.bd_wall_pass) {
    const wall = getGreatWallState(state);
    const building = GREAT_WALL_SEGMENT_ORDER.filter((id) => wall.segments[id].status === 'building').length;
    if (building > 0) return `修筑中（${building}/4 段在役）`;
    return '未筑';
  }
  if (!isGreatWallPassHeld(state)) return '失守';
  if (!isGreatWallFullyRestored(state)) return '残破';
  return '完固';
}
