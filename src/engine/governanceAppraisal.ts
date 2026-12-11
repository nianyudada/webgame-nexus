/**
 * 三载考绩与辖区实绩（2026-12-07）
 *
 * 设计基线（用户拍板 1-4 项一起改，后改三年一考）：
 * - 考课由"每 4 季抽 1 名在任官"改为"每 12 季（三年）对全部在任官内部评定"，只有上上/下下两极端上折呈报；
 *   三年周期与知县秩满、科举正科对齐，三年实绩较一年更能反映真实治理。
 * - 评分接入辖区实绩（治安/民心/赋税积欠/流民/狱讼），使奏报文案"核赋税完欠、盗贼多寡、户口增减"与实现一致。
 * - 考等(lastAppraisal)从"几乎恒为 undefined"变为全员普及，并作为荐举折与廷推的评分权重。
 * - 中央官无辖区，回退到原本的 admin/corruption 口径；县级无实体时同样回退。
 *
 * 本模块只做纯计算与文案，不修改 state；写回 lastAppraisal 由 simulation 的三载考绩循环负责。
 */
import {
  AppraisalGrade,
  CountyData,
  DaoId,
  GameState,
  Official,
} from '../types/game';
import {
  getQualitativeMorale,
  getQualitativeSecurity,
  getQualitativeArmyMorale,
  getQualitativeFrontierPressure,
} from '../data/staticData';
import { isStationInWar } from './retirementRules';
import { resolveLevel } from './officialRelations';
import { isGuardBloodExemptFromDismissal } from './royalPeerageSystem';
import {
  centralDutyEvidence, centralDutyEvidenceText, CentralDutyEvidence,
} from './dutyDeeds';
import { displayOfficialLabel } from './officeLabel';

/** 考等对铨选评分的加减分：优等加分、下等减分，未考课者中性 */
export function appraisalScoreBonus(off: Official): number {
  switch (off.lastAppraisal) {
    case '上上': return 12;
    case '上中': return 6;
    case '中下': return -3;
    case '下下': return -12;
    default: return 0;
  }
}

/** 归一化：把越大越差的存量值映射到 0-100 的"越好越高"分 */
function inverseScore(value: number, perUnit: number): number {
  return Math.max(0, 100 - Math.min(100, value * perUnit));
}

/** 取某官员辖下的县；中央官/无辖区返回空数组 */
function countiesOf(state: GameState, off: Official): CountyData[] {
  const oid = off.officeId;
  if (!oid) return [];
  if (oid.startsWith('county:')) {
    const c = state.counties[oid.slice('county:'.length)];
    return c ? [c] : [];
  }
  if (oid.startsWith('pf:')) {
    const pfId = oid.slice('pf:'.length).replace(/:(gov|mil)$/, '');
    return Object.values(state.counties).filter((c) => c.prefectureId === pfId);
  }
  if (oid.startsWith('dao:')) {
    const daoId = oid.slice('dao:'.length).split(':')[0];
    return Object.values(state.counties).filter((c) => c.daoId === daoId);
  }
  return [];
}

export interface GovernanceEvidence {
  score: number;
  security: number;
  morale: number;
  taxArrears: number;
  refugees: number;
  caseBacklog: number;
  counties: number;
  relief: 'none' | 'relieved' | 'concealed';
}

/**
 * 辖区实绩分（0-100）。无辖区时返回 null，调用方回退到 admin/corruption 口径。
 * 权重：治安 30%、民心 30%、赋税积欠 20%、流民 12%、狱讼 8%。赈济另作 ±修正。
 */
export function governanceEvidence(state: GameState, off: Official): GovernanceEvidence | null {
  const cs = countiesOf(state, off);
  if (cs.length === 0) return null;
  const avg = (f: (c: CountyData) => number) => cs.reduce((s, c) => s + f(c), 0) / cs.length;
  const security = avg((c) => c.security ?? 50);
  const morale = avg((c) => c.morale ?? 50);
  const taxArrears = avg((c) => c.taxArrears ?? 0);
  const refugees = avg((c) => c.refugees ?? 0);
  const caseBacklog = avg((c) => c.caseBacklog ?? 0);

  let relief: GovernanceEvidence['relief'] = 'none';
  const oid = off.officeId ?? '';
  if (oid.startsWith('dao:')) {
    const daoId = oid.slice('dao:'.length).split(':')[0];
    const dao = state.daos?.[daoId as keyof typeof state.daos];
    if (dao?.disasterConcealerId === off.id) relief = 'concealed';
    else if (dao?.disasterRelieved) relief = 'relieved';
  }

  // taxArrears 量级参考 taxSystem.ts 的 120/450/1200 两档位，每 12 两扣 1 分。
  const base = security * 0.30 + morale * 0.30
    + inverseScore(taxArrears, 1 / 12) * 0.20
    + inverseScore(refugees, 2) * 0.12
    + inverseScore(caseBacklog, 8) * 0.08;
  const adjusted = relief === 'relieved' ? base + 6 : relief === 'concealed' ? base - 18 : base;
  return {
    score: Math.round(Math.max(0, Math.min(100, adjusted))),
    security: Math.round(security),
    morale: Math.round(morale),
    taxArrears: Math.round(taxArrears),
    refugees: Math.round(refugees),
    caseBacklog: Math.round(caseBacklog),
    counties: cs.length,
    relief,
  };
}

/** 武官实绩：城防耐久、军心、盗贼（治安反相）、边患压力反相；按任职道取数 */
export interface MilitaryEvidence {
  score: number;
  fortification: number;
  armyMorale: number;
  security: number;
  frontierPressure: number;
  daoName: string;
}

/**
 * 武官实绩分（0-100）。无任职道（如中央殿前司/枢密）返回 null，回退到兵略+贪腐口径。
 * 权重：城防 35%、军心 25%、盗贼（治安）25%、边患压力反相 15%。
 * 与文官的赋税/狱讼口径彻底分开，武官不再因"辖区积欠"被误判。
 */
export function militaryEvidence(state: GameState, off: Official): MilitaryEvidence | null {
  const info = resolveLevel(off, state);
  const daoId = info.daoId as DaoId | undefined;
  if (!daoId || !state.daos?.[daoId]) return null;
  const dao = state.daos[daoId];
  const cs = Object.values(state.counties).filter((c) => c.daoId === daoId);
  const security = cs.length
    ? Math.round(cs.reduce((s, c) => s + (c.security ?? 50), 0) / cs.length)
    : 50;
  // 边患压力取与该道相连的异族中最高者（多族接壤按最吃紧一处核）
  const linkedFactions = Object.values(state.frontierZones)
    .filter((z) => z.linkedDaoId === daoId)
    .map((z) => z.factionId);
  const pressure = linkedFactions.length
    ? Math.max(...linkedFactions.map((f) => state.frontiers[f]?.pressure ?? 0))
    : 0;
  const score = clamp(dao.fortification * 0.35 + dao.armyMorale * 0.25
    + security * 0.25 + inverseScore(pressure, 1) * 0.15, 0, 100);
  return {
    score: Math.round(score),
    fortification: Math.round(dao.fortification),
    armyMorale: Math.round(dao.armyMorale),
    security,
    frontierPressure: Math.round(pressure),
    daoName: dao.name,
  };
}

/** 该官是否走武官考课轨（按官职文武线，不以属性高低猜测） */
export function isMilitaryLine(state: GameState, off: Official): boolean {
  return resolveLevel(off, state).line === 'military';
}

/** 三载考绩总分：基础才守 + 实绩修正 + 问对加分；武官改用兵略与边防实绩 */
export function appraisalScore(state: GameState, off: Official): number {
  const auditBonus = off.auditNote && /从优叙/.test(off.auditNote) ? 10 : 0;
  const military = isMilitaryLine(state, off);
  const base = (military ? off.military : off.admin) + (100 - off.corruption) * 0.4;
  // 无辖区/无任职道者维持原口径，不因"无实绩可查"被系统性压低。
  // 2026-12-08：中央官无辖区时，改看近三年部务实绩（奏章/赈济/工程/战事）；
  // 无台账者仍返回 0 修正，与旧档逐分一致。
  const delta = military
    ? (() => {
        const ev = militaryEvidence(state, off);
        if (ev) return (ev.score - 50) * 0.4;
        const duty = centralDutyEvidence(state, off);
        return duty ? (duty.score - 50) * 0.32 : 0;
      })()
    : (() => {
        const ev = governanceEvidence(state, off);
        if (ev) return (ev.score - 50) * 0.4;
        const duty = centralDutyEvidence(state, off);
        return duty ? (duty.score - 50) * 0.32 : 0;
      })();
  return base + delta + auditBonus;
}

export type AppraisalStrictness = 'strict' | 'lenient' | 'maintain';

/**
 * 大朝会殿最宽严裁决对考课阈值的温和修正（2026-12-10）：
 * - 严考课：上上门槛抬高、下下门槛抬高（好评更难、差评更易）；
 * - 从宽殿最：上上门槛降低、下下门槛降低（差评更少）；
 * - 仍旧贯/旧档缺省：阈值不变。
 * 偏移量 ±5 分，避免两极分布崩坏；只影响上下两端，中段不动。
 */
export function strictnessShift(strictness: AppraisalStrictness | undefined): number {
  if (strictness === 'strict') return 5;
  if (strictness === 'lenient') return -5;
  return 0;
}

/** 文官阈值（已按文官 admin 分布校准） */
export function scoreToGrade(score: number): AppraisalGrade;
/** 文武分轨阈值：武官兵略均值比文官吏治低约 15 分，另立一档避免系统性吃亏 */
export function scoreToGrade(score: number, military: boolean): AppraisalGrade;
/** 带殿最宽严修正的阈值（第三参为 strictness，旧档/缺省传 undefined 即原口径） */
export function scoreToGrade(score: number, military: boolean, strictness: AppraisalStrictness | undefined): AppraisalGrade;
export function scoreToGrade(score: number, military = false, strictness?: AppraisalStrictness): AppraisalGrade {
  const shift = strictnessShift(strictness);
  if (military) {
    // 实测量化（种子 4001/4021/4099，武官约 125 人）：中位数 94、90 分位 122、5 分位 68。
    // 取上上≥125（约 5%）、下下<70（约 5%），两极各 6-8 人，与文官两极折规模相当。
    const upper = 125 + shift;
    const lower = 70 + shift;
    return score >= upper ? '上上' : score >= 105 ? '上中' : score >= lower ? '中下' : '下下';
  }
  const upper = 125 + shift;
  const lower = 75 + shift;
  return score >= upper ? '上上' : score >= 105 ? '上中' : score >= lower ? '中下' : '下下';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** 两极名单条目，供奏报正文逐人列述 */
export interface AppraisalEntry {
  officialId: string;
  name: string;
  officeLabel: string;
  grade: AppraisalGrade;
  score: number;
  evidence: GovernanceEvidence | null;
  /** 2026-12-07：武官分轨条目，文官条目为空 */
  militaryEvidence?: MilitaryEvidence | null;
  line?: 'civil' | 'military';
  /** 下下官员任职地正有战事/被占领：削职议处暂缓（与致仕战争豁免同口径） */
  warExempt?: boolean;
  /** 2026-12-07：宗室血亲掌殿前司，按祖制硬性免削议 */
  guardExempt?: boolean;
  /** 2026-12-08：中央官部务实绩，辖区证据为 null 时以此说明考分 */
  dutyEvidence?: CentralDutyEvidence | null;
}

export interface AnnualAppraisal {
  entries: AppraisalEntry[];
  promoted: AppraisalEntry[];
  demoted: AppraisalEntry[];
  allGrades: Array<{ officialId: string; grade: AppraisalGrade }>;
}

/** 全员三载考绩：写回每个在任官的 lastAppraisal，返回两极名单与全员考等 */
export function runAnnualAppraisal(state: GameState): AnnualAppraisal {
  const active = Object.values(state.officials).filter((o) => o.status === 'active' && o.officeId);
  const entries: AppraisalEntry[] = [];
  const allGrades: AnnualAppraisal['allGrades'] = [];
  for (const off of active) {
    const military = isMilitaryLine(state, off);
    const score = appraisalScore(state, off);
    // 文武分轨：武官兵略均值系统性低于文官吏治，用各自阈值，避免武官永无上上、动辄下下。
    // 2026-12-10：叠加殿最宽严裁决（strict/lenient）对上下档阈值的温和修正。
    const grade = scoreToGrade(score, military, state.appraisalStrictness);
    off.lastAppraisal = grade;
    allGrades.push({ officialId: off.id, grade });
    if (grade === '上上' || grade === '下下') {
      entries.push({
        officialId: off.id,
        name: off.name,
        officeLabel: displayOfficialLabel(state, off) || off.officeId || '',
        grade,
        score: Math.round(score),
        evidence: military ? null : governanceEvidence(state, off),
        militaryEvidence: military ? militaryEvidence(state, off) : null,
        dutyEvidence: (military ? militaryEvidence(state, off) : governanceEvidence(state, off))
          ? null : centralDutyEvidence(state, off),
        line: military ? 'military' : 'civil',
        ...(grade === '下下'
          ? {
              warExempt: isStationInWar(state, off),
              guardExempt: isGuardBloodExemptFromDismissal(state, off),
            }
          : {}),
      });
    }
  }
  return {
    entries,
    promoted: entries.filter((e) => e.grade === '上上'),
    demoted: entries.filter((e) => e.grade === '下下'),
    allGrades,
  };
}

/** 逐人实绩依据：文官核钱粮狱讼，武官核城防军心盗贼边患 */
function entryEvidenceText(e: AppraisalEntry): string {
  if (e.line === 'military') {
    const m = e.militaryEvidence;
    return m
      ? `（${m.daoName}城防${m.fortification}、军心${getQualitativeArmyMorale(m.armyMorale)}、治安${getQualitativeSecurity(m.security)}、边患${getQualitativeFrontierPressure(m.frontierPressure)}）`
      : centralDutyEvidenceText(e.dutyEvidence ?? null) ?? '（京营无辖区，核兵略操守）';
  }
  return e.evidence
    ? `（治安${getQualitativeSecurity(e.evidence.security)}、民心${getQualitativeMorale(e.evidence.morale)}、积欠${e.evidence.taxArrears}两、流民${e.evidence.refugees}）`
    : centralDutyEvidenceText(e.dutyEvidence ?? null) ?? '（京朝无辖区，核才守）';
}

/** 奏报正文：逐人列述考等与实绩依据，文武分轨各核其职 */
export function appraisalReportBody(result: AnnualAppraisal): string {
  const lines: string[] = [];
  lines.push(`三载考绩已毕，在任诸臣${result.allGrades.length}员一体评定。文臣核赋税完欠、盗贼多寡、狱讼平冤、户口流亡与赈济；武臣另核城防、军心、盗贼与边患，各从其职，不相混淆。`);
  if (result.promoted.length) {
    lines.push('');
    lines.push('【上上·应擢】');
    for (const e of result.promoted) {
      lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}。`);
    }
  }
  if (result.demoted.length) {
    lines.push('');
    lines.push('【下下·听候圣裁】');
    for (const e of result.demoted) {
      lines.push(`· ${e.officeLabel}${e.name}${entryEvidenceText(e)}${e.guardExempt ? '；宗室世掌禁军，按祖制免削议' : e.warExempt ? '；现任战地，暂缓削议' : ''}。`);
    }
  }
  if (!result.promoted.length && !result.demoted.length) {
    lines.push('');
    lines.push('本届无上上、下下之等，余皆中平，吏部请循旧贯，毋庸更张。');
  }
  lines.push('');
  lines.push('优等遇阙则擢补；下下诸臣，或削职为民（十二季后可起复）、或留任申饬，战地任所与宗室世掌禁军者按祖制免议。削职与否，悉听圣裁。');
  return lines.join('\n');
}
