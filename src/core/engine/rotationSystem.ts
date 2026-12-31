/**
 * 地方官全员轮转系统
 *
 * 目标：地方官不得久任一地。每届三载考课同期，所有秩满地方官全部入池
 * 按考等与任地权重排出「两两对调优先、≤5 人短链兜底、空阙单补最后」的整组方案
 * 由玩家对整道折子裁决，不在折上逐人拆批。
 *
 * 设计（用户 拍板）：
 * 全员：取消旧 40 员单折上限，本届秩满官全数入池；战事暂缓仍按祖制单列。
 * 配对：两两对调为主，三至五人短链兜底，最后才用真实空阙单补。
 * 考等：上上/上中优先得同秩迁重；中档平调；中下/下下不享优先但照常轮转。
 * 地缘：平调与迁重均优先本道；本道无合例人选则全国范围查找。
 * 约束：本道已平调过一次仍无升官/迁重者，下届强制跨道（Official.rotationDaoLateralStreak）。
 * 红线：配对落地前由 simulation 注入的 appoint 回调做克隆态预检，复用全部祖制门槛。
 *
 * 本模块只做确定性规划与裁决统计。
 */
import type {
  AppraisalGrade,
  GameState,
  Memorial,
  Official,
  RotationMoveEntry,
  RotationPlanGroup,
} from '../types/game';
import { classifyForRetirement } from './officialRelations';
import { isStationInWar } from './retirementRules';
import { gradeOfOffice, postWeight } from './promotionRules';
import { getPostLocationLabel, isSlotIdLabel, tuituiOfficeLabel } from './officeLabel';
import { appraisalRank, isAppraisalTenureEligible } from './governanceAppraisal';

export const ROTATION_BASE_SEASONS = 12;
export const ROTATION_EXEMPT_SEASONS = 3;
/** 短链上限：三员起、五员止；超过五员不再连环，改走空阙或留任待阙。 */
export const ROTATION_MAX_CHAIN = 5;

/** 由 officeId 派生的微小错峰偏移（0~2 季），确定性、不耗 RNG；避免同一考课周期精确扎堆。 */
export function staggerOffset(officeId: string): number {
  let h = 0;
  for (let i = 0; i < officeId.length; i++) h = (h * 31 + officeId.charCodeAt(i)) >>> 0;
  return h % 3;
}

/**
 * 京畿道官员不设常驻留任：京畿道与边境道同为同阶最重阙，
 * 京畿诸官与诸道一体照常参与轮转；唯考列上上、上中而无合例升迁者，方得留任
 * （对齐官制总叙「同阶最重阙位判定」与「留任」规则）。
 */

/** 该官员是否属可轮转的地方实职 */
export function isRotationEligible(state: GameState, off: Official): boolean {
  if (off.status !== 'active' || !off.officeId) return false;
  const oid = off.officeId;
  if (!/^(dao:|pf:|county:)/.test(oid)) return false;
  return true;
}

/** 文/武/监察分轨 */
export function rotationLine(officeId: string, state?: GameState): 'civil' | 'military' | 'censor' {
  if (/^(dao|pf):[^:]+:censor$/.test(officeId)) return 'censor';
  const militaryPattern = new RegExp(':expedition$|^dao:[^:]+:defense$|:mil$|^county:[^:]+:marshal$');
  if (militaryPattern.test(officeId)) return 'military';
  // 县级主官 officeId 形如 county:ct_xxx：寨主/堡监押为武职、知县为文职
  // 须按 county.type 判定。无 state 时保守退回 civil（不误伤知县）。
  const cm = /^county:([^:]+)$/.exec(officeId);
  if (cm && state) {
    const c = state.counties[cm[1]];
    if (c && c.type !== '县') return 'military';
  }
  return 'civil';
}

/** 任期是否已满（含错峰偏移） */
export function isTenureDue(state: GameState, off: Official): boolean {
  if (!isRotationEligible(state, off) || !off.officeId) return false;
  return (off.tenureSeasons ?? 0) >= ROTATION_BASE_SEASONS + staggerOffset(off.officeId);
}

/** 从槽位 ID 反查所属道；兼容 dao / 府州 / 县（含县尉）以及旧档按官员反查。 */
export function rotationDaoIdOfOffice(officeId: string, state: GameState): string | undefined {
  const dm = /^dao:([^:]+):/.exec(officeId);
  if (dm) return dm[1];
  const pm = /^pf:([^:]+):/.exec(officeId);
  if (pm) return state.prefectures[pm[1]]?.daoId;
  const cm = /^county:([^:]+?)(?::marshal)?$/.exec(officeId);
  if (cm) return state.counties[cm[1]]?.daoId;
  const off = state.officials[officeId];
  return off ? classifyForRetirement(off, state).daoId : undefined;
}

/** 折面/日志用中文官名；槽位 ID 兜底译中文，绝不把内部 ID 暴露给玩家。 */
export function rotationOfficeLabel(state: GameState, officeId: string): string {
  const holder = state.officials[officeId];
  if (holder?.officeLabel && !isSlotIdLabel(holder.officeLabel)) return holder.officeLabel;
  const translated = tuituiOfficeLabel(state, officeId);
  if (translated && translated !== officeId && !isSlotIdLabel(translated)) return translated;
  const cm = /^county:([^:]+?)(?::marshal)?$/.exec(officeId);
  if (cm) {
    const county = state.counties[cm[1]];
    if (county) {
      if (officeId.endsWith(':marshal')) return `${county.name}县尉`;
      const title = county.type === '寨' ? '寨主' : county.type === '堡' ? '堡监押' : '知县';
      return `${county.name}${title}`;
    }
  }
  const dm = /^dao:([^:]+):(civil|defense|expedition|transport|censor)$/.exec(officeId);
  if (dm) {
    const dao = state.daos[dm[1] as keyof typeof state.daos];
    if (dao) {
      const suffix = dm[2] === 'defense' ? '防御使' : dm[2] === 'expedition' ? '经略使'
        : dm[2] === 'transport' ? '转运使' : dm[2] === 'censor' ? '监察御史'
        : dao.isFrontier ? '安抚使' : '观察使';
      return `${dao.name}${suffix}`;
    }
  }
  const pm = /^pf:([^:]+):(gov|mil|censor)$/.exec(officeId);
  if (pm) {
    const pf = state.prefectures[pm[1]];
    if (pf) {
      if (pm[2] === 'censor') return `${pf.name}按察御史`;
      if (pm[2] === 'gov') return `${pf.name}${pf.type === '府' ? '知府' : pf.type === '军' ? '知军' : '知州'}`;
      return `${pf.name}${pf.type === '府' ? '兵马钤辖' : pf.type === '军' ? '知军' : '兵马都监'}`;
    }
  }
  return translated || '该职';
}

/**
 * 道 → 边族的映射（与 simulation、summonDialogue 同口径）。
 * 仅朔方/瀚宁/天宁对应北狄/西戎/南蛮；用于警告级边患暂缓轮转。
 */
function frontierOfDao(daoId: string): 'beidi' | 'xirong' | 'nanman' | undefined {
  if (!['shuofang', 'hanning', 'taining'].includes(daoId)) return undefined;
  return daoId === 'shuofang' ? 'beidi' : daoId === 'hanning' ? 'xirong' : 'nanman';
}

/** 战事暂缓判定：在册豁免期内、或本道有战事/被占/警告级边患 */
export function isRotationWarExempt(state: GameState, off: Official): boolean {
  if ((off.rotationExemptUntil ?? 0) > state.turn) return true;
  if (isStationInWar(state, off)) return true;
  const info = classifyForRetirement(off, state);
  if (info.daoId) {
    const fid = frontierOfDao(info.daoId);
    if (fid && (state.frontiers[fid]?.threatLevel ?? 0) >= 3) return true;
  }
  return false;
}

/** 生成「秩满当迁」折的名单条目 */
export interface RotationDueEntry {
  officialId: string;
  name: string;
  officeId: string;
  officeLabel: string;
  line: 'civil' | 'military' | 'censor';
  tenureSeasons: number;
  postWeight: number;
  warExempt: boolean;
  /** 旧档兼容：京畿常驻字段不再写入，仅保留可选读取 */
  jingjiResident?: boolean;
  lastAppraisal?: AppraisalGrade;
  /** 本届参与评定的实际考等；本任不满一年者视同「中」参与轮转，不写回其真实考等 */
  effectiveGrade?: AppraisalGrade;
  /** 本任不满一年（视同「中」，只随同阶同轨平调、不得升官迁重） */
  treatedAsMid?: boolean;
}

/**
 * 全员入池：凡本届在任地方官（含本任不满一年、视同「中」者）一律纳入轮转，
 * 取消旧「秩满十二季＋错峰偏移」门槛。战事锁定者照常考课、赏罚核算，但豁免本轮调动轮转。
 * 等第优先级：上上 > 上中 > 中 > 中下 > 下下；未满一年者按「中」对待，只在同阶同轨平调。
 */
export function collectRotationDue(
  state: GameState,
  excludeOfficialIds?: ReadonlySet<string> | readonly string[],
): RotationDueEntry[] {
  const excluded = excludeOfficialIds instanceof Set
    ? excludeOfficialIds
    : new Set(excludeOfficialIds ?? []);
  const out: RotationDueEntry[] = [];
  for (const off of Object.values(state.officials)) {
    if (excluded.has(off.id)) continue;
    if (!isRotationEligible(state, off) || !off.officeId) continue;
    const treatedAsMid = !isAppraisalTenureEligible(off);
    const effectiveGrade: AppraisalGrade = treatedAsMid ? '中' : (off.lastAppraisal ?? '中');
    out.push({
      officialId: off.id,
      name: off.name,
      officeId: off.officeId,
      officeLabel: rotationOfficeLabel(state, off.officeId),
      line: rotationLine(off.officeId, state),
      tenureSeasons: off.tenureSeasons ?? 0,
      postWeight: postWeight(off.officeId, state),
      warExempt: isRotationWarExempt(state, off),
      ...(off.lastAppraisal ? { lastAppraisal: off.lastAppraisal } : {}),
      effectiveGrade,
      ...(treatedAsMid ? { treatedAsMid: true } : {}),
    });
  }
  const order = { civil: 0, censor: 1, military: 2 } as const;
  out.sort((a, b) => order[a.line] - order[b.line] || b.postWeight - a.postWeight || a.officialId.localeCompare(b.officialId));
  return out;
}

// ==== 全员轮转配对规划 ====

interface RotationNode {
  entry: RotationDueEntry;
  grade: number;
  weight: number;
  daoId?: string;
  rank: number;
  /** 本道已平调过一次且未迁重/升官：本届必须跨道 */
  mustCrossDao: boolean;
  /** 连续入池却留任的届数；满 2 者下届配对最高优先，确保第三次考课调任 */
  stayedRounds: number;
}

interface RotationTarget {
  node?: RotationNode;
  officeId: string;
  label: string;
  daoId?: string;
  weight: number;
}

export type RotationAppointProbe = (officeId: string, candidateId: string) => boolean;

export interface RotationPlanResult {
  groups: RotationPlanGroup[];
  /** 入池但无合例对调/空阙，只能暂留原任待下届 */
  retainedIds: string[];
  exemptIds: string[];
}

function compareNodes(a: RotationNode, b: RotationNode): number {
  // 久任优先：连续两任(6年)未换地者最高优先配对，保证第三次考课必调。
  const aOverdue = a.stayedRounds >= 2 ? 1 : 0;
  const bOverdue = b.stayedRounds >= 2 ? 1 : 0;
  return bOverdue - aOverdue
    || b.rank - a.rank
    || b.entry.tenureSeasons - a.entry.tenureSeasons
    || b.weight - a.weight
    || a.entry.officialId.localeCompare(b.entry.officialId);
}

/** 目标是否允许：本道优先；已在本道平调过一次者强制外道。 */
function daoAllowed(node: RotationNode, targetDaoId?: string): boolean {
  if (!node.daoId || !targetDaoId) return true;
  if (node.mustCrossDao) return targetDaoId !== node.daoId;
  return true;
}

function targetScore(node: RotationNode, target: RotationTarget): number {
  const sameDao = Boolean(node.daoId && target.daoId && node.daoId === target.daoId);
  let score = 0;
  if (node.mustCrossDao) {
    if (sameDao) return Number.NEGATIVE_INFINITY;
    score += 400;
  } else if (sameDao) {
    // 本道优先是硬排序偏好；全国兜底只在本道确实无合例人选时发生。
    score += 1000;
  }
  const delta = target.weight - node.weight;
  if (delta > 0) {
    // 考等第一关键字：上等优先拿重任地；中下/下下只是照章动，不抢迁重。
    score += node.rank >= 3 ? 600 + delta * 10 : delta * 4;
  } else if (delta < 0) {
    score -= Math.abs(delta) * 3;
  }
  return score;
}

function buildAdjacency(
  nodes: RotationNode[],
  vacancyIds: string[],
  state: GameState,
): Map<string, RotationTarget[]> {
  const adj = new Map<string, RotationTarget[]>();
  // 京畿四类长官与其余同级席位一视同仁，照常轮转、不设常驻：按考等排序、两两对调优先、短链兜底。
  // 上等者（rank>=3）优先挑更重阙（京畿权重最高），其余一律照常轮转；唯上上/上中而无合例升迁者留任。
  for (const node of nodes) {
    const targets: RotationTarget[] = [];
    for (const other of nodes) {
      if (other.entry.officialId === node.entry.officialId) continue;
      if (other.grade !== node.grade || other.entry.line !== node.entry.line) continue;
      if (!daoAllowed(node, other.daoId)) continue;
      targets.push({
        node: other,
        officeId: other.entry.officeId,
        label: other.entry.officeLabel,
        daoId: other.daoId,
        weight: other.weight,
      });
    }
    for (const oid of vacancyIds) {
      if (gradeOfOffice(oid, state) !== node.grade) continue;
      if (rotationLine(oid, state) !== node.entry.line) continue;
      const daoId = rotationDaoIdOfOffice(oid, state);
      if (!daoAllowed(node, daoId)) continue;
      targets.push({ officeId: oid, label: rotationOfficeLabel(state, oid), daoId, weight: postWeight(oid, state) });
    }
    targets.sort((a, b) => targetScore(node, b) - targetScore(node, a) || a.officeId.localeCompare(b.officeId));
    adj.set(node.entry.officialId, targets);
  }
  return adj;
}

function makeMove(node: RotationNode, target: RotationTarget): RotationMoveEntry {
  const heavier = target.weight > node.weight;
  const scope: RotationMoveEntry['scope'] = !target.daoId
    ? 'vacancy'
    : node.daoId === target.daoId ? 'same_dao' : 'cross_dao';
  return {
    officialId: node.entry.officialId,
    name: node.entry.name,
    fromOfficeId: node.entry.officeId,
    fromOfficeLabel: node.entry.officeLabel,
    toOfficeId: target.officeId,
    toOfficeLabel: target.label,
    line: node.entry.line,
    fromDaoId: node.daoId,
    toDaoId: target.daoId,
    moveKind: heavier ? 'heavier' : 'lateral',
    scope,
    ...(node.entry.lastAppraisal ? { appraisal: node.entry.lastAppraisal } : {}),
  };
}

function groupLabel(type: RotationPlanGroup['type'], moves: RotationMoveEntry[]): string {
  if (type === 'swap' && moves.length === 2) return `${moves[0].name} ↔ ${moves[1].name}`;
  if (type === 'chain') return `${moves.length}员连环调任`;
  return `${moves[0].name} → ${moves[0].toOfficeLabel}`;
}

function groupNote(type: RotationPlanGroup['type'], moves: RotationMoveEntry[], state?: GameState): string {
  const heavier = moves.filter((m) => m.moveKind === 'heavier').length;
  const cross = moves.filter((m) => m.scope === 'cross_dao').length;
  const scopeNote = cross > 0 ? `其中${cross}员外道调任` : '本道内互易';
  // 迁重组补一处任地示例（品级照旧、任地由轻移重），让玩家看懂为何同品也要调。
  const heavierMove = state ? moves.find((m) => m.moveKind === 'heavier') : undefined;
  const hFrom = heavierMove && state ? getPostLocationLabel(state, heavierMove.fromOfficeId) : '';
  const hTo = heavierMove && state ? getPostLocationLabel(state, heavierMove.toOfficeId) : '';
  const heavierExample = heavierMove && hFrom && hTo && hFrom !== hTo
    ? `（如${heavierMove.name}：${hFrom}→${hTo}，品级照旧）`
    : '';
  if (type === 'swap') return heavier > 0 ? `上考者同秩迁重${heavierExample}，另一员平调；${scopeNote}。` : `同级平调、互易任地；${scopeNote}。`;
  if (type === 'chain') return `${moves.length}员链式更调（首尾相衔），上考者优先得同阶重阙；${scopeNote}。`;
  return moves[0].scope === 'vacancy' ? '赴同级空阙，原任登记为更调出缺。' : scopeNote;
}

function makeGroup(
  id: string,
  type: RotationPlanGroup['type'],
  moves: RotationMoveEntry[],
  state: GameState,
): RotationPlanGroup {
  return {
    id,
    type,
    label: groupLabel(type, moves),
    note: groupNote(type, moves, state),
    moves,
    hasHeavier: moves.some((m) => m.moveKind === 'heavier'),
  };
}

function validateMoves(moves: RotationMoveEntry[], probe?: RotationAppointProbe): boolean {
  // 禁止原地迁转：起止职位相同一律不立组（旧档县令/县尉撞号时曾出现此类空转）。
  if (moves.some((m) => m.toOfficeId === m.fromOfficeId)) return false;
  if (!probe) return true;
  return moves.every((m) => probe(m.toOfficeId, m.officialId));
}

/** 找一条从 start 出发、回到 start 的三至五员短链；节点不重复。 */
function findCycle(start: RotationNode, adj: Map<string, RotationTarget[]>, used: Set<string>): RotationNode[] | null {
  const path: RotationNode[] = [start];
  const seen = new Set<string>([start.entry.officialId]);
  let visited = 0;
  const walk = (curr: RotationNode): RotationNode[] | null => {
    if (visited++ > 4000) return null;
    for (const target of adj.get(curr.entry.officialId) ?? []) {
      const next = target.node;
      if (!next || used.has(next.entry.officialId)) continue;
      if (next.entry.officialId === start.entry.officialId) {
        if (path.length >= 3 && path.length <= ROTATION_MAX_CHAIN) return [...path];
        continue;
      }
      // 短链上限硬性生效：超过五员不再继续递归，改走空阙或留任待阙。
      if (path.length >= ROTATION_MAX_CHAIN) continue;
      if (seen.has(next.entry.officialId)) continue;
      seen.add(next.entry.officialId);
      path.push(next);
      const found = walk(next);
      if (found) return found;
      path.pop();
      seen.delete(next.entry.officialId);
    }
    return null;
  };
  return walk(start);
}

/**
 * 生成本届全员轮转方案。纯确定性，不修改传入 state。
 * probe 由 simulation 注入，做祖制红线预检；返回 false 的组整组跳过、换下一组候选。
 */
export function buildRotationPlans(
  state: GameState,
  entries: RotationDueEntry[],
  probe?: RotationAppointProbe,
): RotationPlanResult {
  const nodes: RotationNode[] = [];
  const exemptIds: string[] = [];
  for (const entry of entries) {
    if (entry.warExempt) {
      exemptIds.push(entry.officialId);
      continue;
    }
    const off = state.officials[entry.officialId];
    if (!off || off.status !== 'active' || off.officeId !== entry.officeId) continue;
    nodes.push({
      entry,
      grade: gradeOfOffice(entry.officeId, state),
      weight: postWeight(entry.officeId, state),
      daoId: rotationDaoIdOfOffice(entry.officeId, state),
      rank: appraisalRank({ lastAppraisal: entry.effectiveGrade ?? off.lastAppraisal }),
      mustCrossDao: (off.rotationDaoLateralStreak ?? 0) >= 1,
      stayedRounds: off.rotationStayedRounds ?? 0,
    });
  }
  nodes.sort(compareNodes);

  const vacancyIds = Array.from(new Set((state.pendingVacancies ?? []).map((v) => v.officeId)))
    .filter((oid) => !nodes.some((n) => n.entry.officeId === oid));
  const adj = buildAdjacency(nodes, vacancyIds, state);
  const used = new Set<string>();
  const usedVacancies = new Set<string>();
  // 已承诺给前组的目标席位：同季不得再指向同一席位，避免裁决时前组落地、后组"目标已改授"整组暂缓。
  // （旧档中存在县令/县尉 officeId 字符串撞车的情况，仅按 officialId 去重不足以防止目标冲突。）
  const committedTargets = new Set<string>();
  const groups: RotationPlanGroup[] = [];

  // 第一优先：本道优先的链式轮转（A→B→C→D→E→A，3~5 员短链）。
  // 新制不以两两对调为主，凡能成链者一律整链一次裁决，上考者按等第优先得同阶重阙。
  for (const node of nodes) {
    if (used.has(node.entry.officialId)) continue;
    const cycle = findCycle(node, adj, used);
    if (!cycle) continue;
    const cycleTargets = cycle.map((curr, i) => cycle[(i + 1) % cycle.length].entry.officeId);
    if (cycleTargets.some((oid) => committedTargets.has(oid))) continue;
    const moves: RotationMoveEntry[] = cycle.map((curr, i) => {
      const next = cycle[(i + 1) % cycle.length];
      return makeMove(curr, {
        officeId: next.entry.officeId,
        label: next.entry.officeLabel,
        daoId: next.daoId,
        weight: next.weight,
      });
    });
    if (!validateMoves(moves, probe)) continue;
    groups.push(makeGroup(`chain_${cycle.map((n) => n.entry.officialId).join('_')}`, 'chain', moves, state));
    cycle.forEach((n) => used.add(n.entry.officialId));
    cycleTargets.forEach((oid) => committedTargets.add(oid));
  }

  // 第二优先：两两对调兜底（仅剩两员、无法成三员以上链时）。
  for (const node of nodes) {
    if (used.has(node.entry.officialId)) continue;
    let paired = false;
    for (const target of adj.get(node.entry.officialId) ?? []) {
      const other = target.node;
      if (!other || used.has(other.entry.officialId)) continue;
      // 对调的两个目标席位都不得已被前组承诺。
      if (committedTargets.has(target.officeId) || committedTargets.has(node.entry.officeId)) continue;
      // 对调须双方互认：对方也要能把 node 的原任地作为合法目标。
      const mutual = (adj.get(other.entry.officialId) ?? []).some((t) => t.node?.entry.officialId === node.entry.officialId);
      if (!mutual) continue;
      const moves = [makeMove(node, target), makeMove(other, {
        officeId: node.entry.officeId,
        label: node.entry.officeLabel,
        daoId: node.daoId,
        weight: node.weight,
      })];
      if (!validateMoves(moves, probe)) continue;
      groups.push(makeGroup(`swap_${node.entry.officialId}_${other.entry.officialId}`, 'swap', moves, state));
      used.add(node.entry.officialId);
      used.add(other.entry.officialId);
      committedTargets.add(target.officeId);
      committedTargets.add(node.entry.officeId);
      paired = true;
      break;
    }
    void paired;
  }

  // 最后兜底：真实空阙单补。空阙不足时才会出现「暂留待阙」。
  for (const node of nodes) {
    if (used.has(node.entry.officialId)) continue;
    for (const target of adj.get(node.entry.officialId) ?? []) {
      if (target.node || usedVacancies.has(target.officeId)) continue;
      if (committedTargets.has(target.officeId)) continue;
      const moves = [makeMove(node, target)];
      if (!validateMoves(moves, probe)) continue;
      groups.push(makeGroup(`vacancy_${node.entry.officialId}_${target.officeId}`, 'vacancy', moves, state));
      used.add(node.entry.officialId);
      usedVacancies.add(target.officeId);
      committedTargets.add(target.officeId);
      break;
    }
  }

  const retainedIds = nodes.filter((n) => !used.has(n.entry.officialId)).map((n) => n.entry.officialId);
  return { groups, retainedIds, exemptIds };
}

/**
 * 折子正文：只给总数与方案摘要，逐对详情由批阅台结构化区块展开。
 * 数字闭合契约：本届参与 X 员 ＝ 列入更调 M 员 ＋ 战事暂缓 E 员 ＋ 暂留待阙 R 员；
 * 暂留与暂缓明细见折面名单，全程中文定性、不泄露内部字段与判定权重。
 */
export function rotationReportBody(
  entries: RotationDueEntry[],
  plans: RotationPlanGroup[],
  retainedIds?: readonly string[],
  exemptIds?: readonly string[],
): string {
  const movedIds = new Set(plans.flatMap((g) => g.moves.map((m) => m.officialId)));
  const heavier = plans.flatMap((g) => g.moves).filter((m) => m.moveKind === 'heavier').length;
  const cross = plans.flatMap((g) => g.moves).filter((m) => m.scope === 'cross_dao').length;
  const exempt = exemptIds ? exemptIds.length : entries.filter((e) => e.warExempt).length;
  const retained = retainedIds ? retainedIds.length : Math.max(0, entries.length - movedIds.size - exempt);
  const lines: string[] = [];
  lines.push('吏部奏：诸道府州县在任官员，久居一地易与豪强相结。今凡本届在任地方官尽数入池，不以名额与秩满为限，按考等与任地轻重编排链式更调，以杜其渐。');
  lines.push('');
  lines.push(`本届参与更调 ${entries.length} 员：列入更调 ${movedIds.size} 员（同秩迁重 ${heavier} 员、外道调任 ${cross} 员），战事暂缓 ${exempt} 员，无合例对调暂留待阙 ${retained} 员。`);
  lines.push('列入更调者依下方整组方案逐组迁徙；战事暂缓者本轮不动，暂留待阙者或因无同阶合例对调与空阙、或因祖制红线未能成组，仍留原任、来届再议。三项相加即本届参与全数，名单见下。');
  lines.push('同秩迁重者品级照旧，只把任地由轻移重（内地→京畿或边境、州军→府，京畿与边境并为最重阙），任地愈重、俸禄愈优；平调则品级、轻重皆仍旧。');
  lines.push('京畿道与边境道并为同阶最重阙，京畿诸官不设常驻、照常更调：唯考列上上、上中而合例无缺可升者，方得留任原任，其余一律腾阙与同阶更调。');
  lines.push('本任未满一年者不预本届考课，视同「中」，只随同阶同轨平调，不得升迁、不得迁重；居同阶最重阙者腾阙入更调。');
  lines.push('');
  lines.push('裁决例：依议全准（整折诸组皆行）／只准含迁重的链式与对调／本届缓行（强制拔擢一并暂停）。诸组按组准驳，不在折上逐人拆改。');
  if (plans.length > 0) {
    lines.push('');
    lines.push('⟦FOLD:链式更调方案⟧');
    plans.forEach((g, i) => lines.push(`${i + 1}. ${g.label}｜${g.note}`));
    lines.push('⟦/FOLD⟧');
  }
  return lines.join('\n');
}

/** 构建一道秩满当迁折（由 simulation 在三载考课同期调用） */
export function buildRotationMemorial(
  state: GameState,
  senderName: string,
  probe?: RotationAppointProbe,
): Memorial | null {
  const entries = collectRotationDue(state);
  if (!entries.length) return null;
  const planResult = buildRotationPlans(state, entries, probe);
  const moved = new Set(planResult.groups.flatMap((g) => g.moves.map((m) => m.officialId))).size;
  return {
    id: `mem_rotation_${state.turn}`,
    turn: state.turn,
    kind: 'rotation_report',
    title: `${state.emperor.eraName}全员更调奏报`,
    senderName,
    senderOffice: '尚书省吏部',
    senderFaction: 'qingliu',
    rotationEntries: entries.map((e) => ({
      officialId: e.officialId, name: e.name, officeId: e.officeId, officeLabel: e.officeLabel,
      line: e.line, tenureSeasons: e.tenureSeasons, postWeight: e.postWeight,
      warExempt: e.warExempt,
      ...(e.lastAppraisal ? { lastAppraisal: e.lastAppraisal } : {}),
    })),
    rotationPlans: planResult.groups,
    body: rotationReportBody(entries, planResult.groups, planResult.retainedIds, planResult.exemptIds),
    resolved: false,
    choices: [
      { id: 'rotate_all', label: `依议全员更调（${moved}员实迁）`, costEnergy: 1,
        hint: '整折准行：对调、短链与空阙补授一律照办；战地暂缓与暂留待阙者本轮不动', style: 'primary' },
      { id: 'rotate_heavier_only', label: '只准含迁重的对调与短链', costEnergy: 1,
        hint: '纯平调组本届缓行；含同秩迁重的整组照准（品级照旧、任地由轻移重，组内平调为配套）', style: 'secondary' },
      { id: 'hold_all', label: '本届缓行，尽留原任', costEnergy: 1,
        hint: '所有秩满官暂不迁转，久任之弊渐积，来届仍须更调', style: 'danger' },
    ],
  };
}

/** 裁决结果统计 */
export interface RotationResolution {
  moved: number;
  retained: number;
  exempt: number;
  failed: number;
  notes: string[];
}

type RotationAppoint = (cur: GameState, officeId: string, candidateId: string) => { state: GameState; ok: boolean };

/**
 * 整组预清：由 simulation 注入，先把同组官员原任全部腾空，再逐个任命。
 * 两两对调若按单人顺序落地，第一人会顶替第二人使其变候补，第二人便无法按原任赴新阙
 * 故裁决必须整组准备、整组成功才落库。
 */
export type RotationPrepare = (cur: GameState, officialIds: string[]) => GameState;

/** 当前席位实占人；县令/县尉须读平铺字段，其余读 localOffices。 */
function rotationSeatHolder(state: GameState, officeId: string): string | null | undefined {
  if (officeId.startsWith('county:')) {
    const m = /^county:([^:]+?)(:marshal)?$/.exec(officeId);
    if (!m) return undefined;
    const county = state.counties[m[1]];
    if (!county) return undefined;
    return m[2]
      ? (county.marshalOfficialId ?? county.marshalId ?? null)
      : (county.magistrateOfficialId ?? county.magistrateId ?? null);
  }
  return state.localOffices[officeId]?.holderId;
}

/** 组后收尾：只给真正空下来的源任登记轮转出缺，清掉已被本组填满的旧空阙。 */
function finalizeRotationVacancies(state: GameState, sourceIds: string[], targetIds: string[]): void {
  const targets = new Set(targetIds);
  state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => !targets.has(v.officeId));
  for (const officeId of targets) {
    const slot = state.localOffices[officeId];
    if (slot?.holderId) slot.vacancyReason = undefined;
  }
  for (const officeId of new Set(sourceIds)) {
    if (targets.has(officeId)) continue;
    const isLocalSeat = officeId.startsWith('dao:') || officeId.startsWith('pf:') || officeId.startsWith('county:');
    if (!isLocalSeat) continue;
    const slot = state.localOffices[officeId];
    if (slot && slot.holderId !== null) continue;
    if (slot) slot.vacancyReason = 'rotation';
    if (!state.pendingVacancies) state.pendingVacancies = [];
    const vac = state.pendingVacancies.find((v) => v.officeId === officeId);
    if (vac) vac.reason = 'rotation';
    else state.pendingVacancies.push({ officeId, reason: 'rotation', turn: state.turn });
  }
}

/**
 * 执行整折裁决。对调与短链是「整组」：先在克隆态腾空全组原任，再逐人赴新阙
 * 任一步失败则整组回退，避免第一人顶替第二人造成半组落地。appoint/prepare 均由 simulation 注入。
 */
export function resolveRotation(
  state: GameState,
  entries: RotationDueEntry[],
  plans: RotationPlanGroup[],
  choiceId: string,
  appoint: RotationAppoint,
  prepare?: RotationPrepare,
): { state: GameState; resolution: RotationResolution } {
  const cloneGame = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const res: RotationResolution = { moved: 0, retained: 0, exempt: 0, failed: 0, notes: [] };
  let cur = cloneGame(state);

  // 造折后若有人已离原任（荐举/廷推补缺、弹劾、去世等），整组提前撤出规划。
      // 预先剔除必然冲突的调动组，仅作本届免调，不记失败。
  const activePlans = plans.filter((plan) => {
    const stale = plan.moves.some((m) => {
      const off = cur.officials[m.officialId];
      return !off || off.status !== 'active' || off.officeId !== m.fromOfficeId;
    });
    return !stale;
  });

  // 战事暂缓：旧豁免期照写，最多三季；不计入本届动迁。
  for (const e of entries.filter((x) => x.warExempt)) {
    const off = cur.officials[e.officialId];
    if (!off || off.status !== 'active' || off.officeId !== e.officeId) continue;
    off.rotationExemptUntil = cur.turn + ROTATION_EXEMPT_SEASONS;
    res.exempt += 1;
    res.notes.push(`${e.name}战事暂缓，展限三季。`);
  }

  if (choiceId !== 'hold_all') {
    const selected = choiceId === 'rotate_heavier_only' ? activePlans.filter((p) => p.hasHeavier) : activePlans;
    for (const plan of selected) {
      const stale = plan.moves.find((m) => {
        const off = cur.officials[m.officialId];
        return !off || off.status !== 'active' || off.officeId !== m.fromOfficeId;
      });
      if (stale) {
        // 兜底：理论上已在 activePlans 过滤，真遇到也只免调，不产生失败组。
        continue;
      }

      // 造折后可能有荐举/廷推先落同一阙；目标已被组外人占据或本季已下敕，整组暂缓，绝不顶替外人。
      // 组内互易的目标席位由 prepareRotationGroup 统一腾空，不属于"被外人占据"：
      // 若目标正是本组某人的原任，则无论当前 holder 读数如何都放行。
      // （县级 holder 读平铺 magistrateOfficialId=mag_xxx，与本组 officialId=mar_xxx 分属两套 ID
      //   旧判定用不相等误判为外人占位，砍掉约半数对调组——此处按"组内目标"豁免。）
      const groupSourceOfficeIds = new Set(plan.moves.map((m) => m.fromOfficeId));
      const groupSourceOfficialIds = new Set(plan.moves.map((m) => m.officialId));
      const targetBlocked = plan.moves.some((m) => {
        if ((cur.appointedOfficesThisTurn ?? []).includes(m.toOfficeId)) return true;
        if (groupSourceOfficeIds.has(m.toOfficeId)) return false; // 组内互易，腾空后可控
        const holder = rotationSeatHolder(cur, m.toOfficeId);
        return Boolean(holder && !groupSourceOfficialIds.has(holder)); // 组外人才算占位
      });
      if (targetBlocked) {
        // 整组暂缓属内部回退，不向玩家展示失败明细；仅留在统计里，摘要只报实迁/暂留/暂缓。
        continue;
      }

      const sourceIds = plan.moves.map((m) => m.officialId);
      const targetIds = plan.moves.map((m) => m.toOfficeId);
      let groupState = prepare ? prepare(cur, sourceIds) : cur;
      let groupFailed = 0;

      for (const move of plan.moves) {
        const off = groupState.officials[move.officialId];
        if (!off || off.status !== 'active') {
          groupFailed += 1;
          continue;
        }
        const outcome = appoint(groupState, move.toOfficeId, move.officialId);
        if (!outcome.ok) {
          groupFailed += 1;
          continue;
        }
        const next = outcome.state;
        const moved = next.officials[move.officialId];
        if (!moved || moved.officeId !== move.toOfficeId) {
          groupFailed += 1;
          continue;
        }
        // 本道平调累计一次；同秩迁重、跨道或升官即清零。
        const isCross = Boolean(move.fromDaoId && move.toDaoId && move.fromDaoId !== move.toDaoId);
        if (isCross || move.moveKind === 'heavier') moved.rotationDaoLateralStreak = 0;
        else moved.rotationDaoLateralStreak = (moved.rotationDaoLateralStreak ?? 0) + 1;
        groupState = next;
      }

      if (groupFailed > 0) {
        res.failed += groupFailed;
        continue;
      }
      finalizeRotationVacancies(groupState, plan.moves.map((m) => m.fromOfficeId), targetIds);
      cur = groupState;
      res.moved += plan.moves.length;
    }
  }

  const movedIds = new Set(
    plans.flatMap((p) => p.moves)
      .filter((m) => cur.officials[m.officialId]?.officeId === m.toOfficeId)
      .map((m) => m.officialId),
  );
  for (const e of entries) {
    if (e.warExempt) continue;
    const off = cur.officials[e.officialId];
    if (!off || off.status !== 'active') continue;
    if (movedIds.has(e.officialId)) {
      // 本届实际迁转：久任计数清零（含同秩迁重/升官/平调）。
      if (off.rotationStayedRounds) off.rotationStayedRounds = 0;
      continue;
    }
    if (off.officeId !== e.officeId) continue;
    // 入池却留任原地：累加久任届数，满 2 者下届最高优先调任。
    off.rotationStayedRounds = (off.rotationStayedRounds ?? 0) + 1;
    res.retained += 1;
  }
  if (choiceId === 'hold_all') res.notes.push('奉旨本届尽留原任，来届仍须更调。');
  return { state: cur, resolution: res };
}
