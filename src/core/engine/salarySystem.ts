/**
 * 官员俸禄系统
 * 标准档品级季俸表：品级 × 任地权重，逐人在任发放（取代原 5 万两固定行政池）。
 * 本折兼支：一部分折色现银、一部分本色禄米；本色禄米按抵支价「3 石 = 1 两」折银入账
 *    粮自常平仓扣除——即「粮可以直接折银」，与 paySilver 的折粮口径完全一致。
 * 本色比例差异化：品级越低本色占比越高（低级官吏近民、以粮为生），高级以折色为主。
 * 三条安全阀：亏空折支（缓发三成记欠俸）、夺俸做实（夺俸季不发本俸）、账本单列。
 * 纯规则计算。
 */
import { GameState } from '../types/game';
import { getOfficialGrade } from './officialRelations';
import { isDaizhi, daizhiEffectiveGrade } from './daizhiSystem';

/** 抵支价：3 石粮 = 1 两银（与 simulation.ts 的 GRAIN_PER_SILVER 同口径） */
export const SILVER_PER_GRAIN_UNIT = 3;

/**
 * 标准档名义季俸（两），一级三公走荣养、不在此表。
 * 口径说明：本表为刻意保留的「名义小尺度」，不随 ECONOMY_SCALE 放大
 * 钱粮收入与军费/工程按经济尺度计，若俸禄同倍放大，后期冗官会压垮财政。
 * 三公荣养俸与部分行政杂费属例外，已单独乘经济尺度；候缺廪给按县级六品三成另计。
 */
export const OFFICIAL_SALARY_BY_GRADE: Readonly<Record<number, number>> = {
  2: 2200,
  2.5: 1800,
  3: 1200,
  4: 700,
  4.5: 550,
  5: 380,
  6: 150,
};

/** 差异化本色（禄米）比例：品级越低本色占比越高 */
export const SALARY_GRAIN_RATIO: Readonly<Record<number, number>> = {
  2: 0.30,
  2.5: 0.30,
  3: 0.35,
  4: 0.40,
  4.5: 0.40,
  5: 0.45,
  6: 0.50,
};

/** 任地权重：京畿＝边境 1.25 / 内地 1.00；无任地（中枢）按 1.00（与迁重权重「京畿＝边境＞内地」同口径） */
export function salaryPostFactor(state: GameState, officeId: string | null): number {
  if (!officeId) return 1;
  const dm = /^dao:([^:]+):/.exec(officeId);
  const pm = /^pf:([^:]+):/.exec(officeId);
  const cm = /^county:([^:]+)/.exec(officeId);
  let daoId: string | null = null;
  if (dm) daoId = dm[1];
  else if (pm) daoId = state.prefectures[pm[1]]?.daoId ?? null;
  else if (cm) daoId = state.counties[cm[1]]?.daoId ?? null;
  if (!daoId) return 1;
  const dao = state.daos[daoId as keyof typeof state.daos];
  return dao?.id === 'jingji' || dao?.isFrontier ? 1.25 : 1;
}

export interface SalaryLine {
  officialId: string;
  name: string;
  grade: number;
  nominal: number;   // 名义季俸（两）
  silver: number;    // 折色现银（两）
  grain: number;     // 本色禄米（石）
  docked: boolean;   // 夺俸中，当季不发
}

export interface SalaryBatch {
  lines: SalaryLine[];
  nominalTotal: number;   // 应发名义总额（两）
  silverTotal: number;    // 折色现银（两）
  grainTotal: number;     // 本色禄米（石）
  grainAsSilver: number;  // 禄米折银入账（两）
  dockedCount: number;    // 夺俸人数
}

/**
 * 计算本季全体在任官俸禄明细。纯计算，不改 state。
 * 夺俸中的官员本俸清零（安全阀②），但名义额仍计入 nominalTotal 供账本呈现。
 */
export function calculateOfficialSalaries(state: GameState): SalaryBatch {
  const lines: SalaryLine[] = [];
  let nominalTotal = 0, silverTotal = 0, grainTotal = 0, dockedCount = 0;
  for (const [officialId, off] of Object.entries(state.officials)) {
    if (off.status !== 'active' || !off.officeId) continue;
    const grade = getOfficialGrade(off as any, state);
    // 本届考课俸禄增减档并入名义季俸后再拆银米，使加俸、减俸在折色银与本色禄米两处同口径体现；
    // 新制 appraisalSalaryDelta 为 -1/0/+0.5/+1（减两成/不变/加一成/加两成，每届重算），
    // 上上 +1 加两成、上中 +0.5 加一成，旧档无此字段时按存量 salaryBonusTimes 只读兼容。
    const baseNominal = (OFFICIAL_SALARY_BY_GRADE[grade] ?? 150) * salaryPostFactor(state, off.officeId);
    const docked = (off.salaryDockSeasons ?? 0) > 0;
    const delta = docked ? 0 : (off.appraisalSalaryDelta ?? off.salaryBonusTimes ?? 0);
    const nominal = Math.round(baseNominal * (1 + 0.2 * delta));
    nominalTotal += nominal;
    if ((off.salaryDockSeasons ?? 0) > 0) {
      lines.push({ officialId, name: off.name, grade, nominal, silver: 0, grain: 0, docked: true });
      dockedCount++;
      continue;
    }
    const ratio = SALARY_GRAIN_RATIO[grade] ?? 0.5;
    const grain = Math.round(nominal * ratio * SILVER_PER_GRAIN_UNIT);
    const silver = nominal - Math.round(grain / SILVER_PER_GRAIN_UNIT);
    silverTotal += silver;
    grainTotal += grain;
    lines.push({ officialId, name: off.name, grade, nominal, silver, grain, docked: false });
  }
  return {
    lines,
    nominalTotal,
    silverTotal,
    grainTotal,
    grainAsSilver: Math.floor(grainTotal / SILVER_PER_GRAIN_UNIT),
    dockedCount,
  };
}

/** 查询单个官员的名义季俸（供 UI/诊断调用） */
export function quarterlySalaryOf(state: GameState, officialId: string): SalaryLine | null {
  return calculateOfficialSalaries(state).lines.find((l) => l.officialId === officialId) ?? null;
}

/**
 * 普通候缺廪给基准：候补（status='reserve'）无实缺者按县级六品名义季俸的三成发廪给。
 * - 锁死县级档：150 × 0.3 = 45 两/季，不吃任地权重、不按个人品级（无实缺者品级为占位值）
 * - 文候补、武候补按此基准，翰林院／武英院待制另按原任品级五成给（见 reserveStipendFor）；
 *   外放县佐（sinecure）已停发、致仕者走半俸、停铨（halted）已停廪给，均不在此列
 * - 纯计算；旧档直接按状态派生，无新增字段。
 */
export const RESERVE_STIPEND_PER_QUARTER = Math.round((OFFICIAL_SALARY_BY_GRADE[6] ?? 150) * 0.3); // 45 两

/**
 * 候补廪给按身份分档（起点俸，任实缺即按品级发俸、不再适用本表）：
 * 翰林院／武英院待制：按原任（贬后按有效）品级名义季俸五成给廪给，与低阶候补区分；
 * 普通待铨按出身——一甲翰林 150 两/季 = 县官全俸、二三甲庶吉士 75 两/季 = 县官五成、
 *   荫补／军功／吏员／内廷候补 45 两/季 = 县官三成。
 * 均不吃任地权重；纯派生自出身与原任品级，不新增字段；旧档无甲第者按庶吉士档（75）从严。
 */
export function reserveStipendFor(off: import('../types/game').Official, state?: GameState): number {
  if (state && isDaizhi(off)) {
    const grade = daizhiEffectiveGrade(off, state);
    if (grade !== undefined) {
      return Math.round((OFFICIAL_SALARY_BY_GRADE[grade] ?? 150) * 0.5);
    }
  }
  const base = OFFICIAL_SALARY_BY_GRADE[6] ?? 150;
  if (off.entryPath === '科举') {
    return off.kejuTier === '一甲' ? base : Math.round(base * 0.5);
  }
  return RESERVE_STIPEND_PER_QUARTER;
}

export function calculateReserveStipends(state: GameState): { silverTotal: number; count: number } {
  let count = 0;
  let silverTotal = 0;
  for (const off of Object.values(state.officials ?? {})) {
    if (off.status !== 'reserve') continue;
    count += 1;
    silverTotal += reserveStipendFor(off, state);
  }
  return { silverTotal, count };
}

/**
 * 致仕半俸：以「致仕前原职名义季俸 × 0.5」冻结该员每季养老银。
 * 必须在致仕裁决清 officeId 之前调用（需要原职品级与任地权重）。纯计算。
 * 旧档没有冻结值则不补发。玩家侧只呈现定性「赐半俸终老」，不露数值。
 */
export function freezeRetirementHalfSalary(state: GameState, off: import('../types/game').Official): number {
  if (!off || off.status !== 'active' || !off.officeId) return 0;
  const grade = getOfficialGrade(off as any, state);
  const nominal = Math.round((OFFICIAL_SALARY_BY_GRADE[grade] ?? 150) * salaryPostFactor(state, off.officeId));
  const half = Math.max(0, Math.round(nominal * 0.5));
  off.retiredHalfSalary = half;
  return half;
}

/**
 * 本季应发致仕半俸总额（按季随俸禄批次发放）。
 * 只计入 status='retired' 且已冻结半俸者：死亡转 'dead' 即自动停发。
 */
export function calculateRetirementPensions(state: GameState): { silverTotal: number; count: number } {
  let silverTotal = 0;
  let count = 0;
  for (const off of Object.values(state.officials ?? {})) {
    if (off.status !== 'retired') continue;
    const half = off.retiredHalfSalary ?? 0;
    if (half <= 0) continue;
    silverTotal += half;
    count += 1;
  }
  return { silverTotal, count };
}
