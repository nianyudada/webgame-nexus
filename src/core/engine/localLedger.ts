/**
 * 地方台账汇总口径（v0.35）：
 * 供澄闻殿述职官「查看本县县况 / 查看本府台账 / 查看本道台账」共用。
 * - 府州军台账：直接汇总下辖县／寨／堡的全部县况；
 * - 道台账：汇总全部辖区（含府一级小计与县一级明细），并附本道军政。
 * 只呈现县况台账已公开的定性档位与在册人丁、流民，不触碰隐田隐丁、税基、公式与内部权重；
 * 纯展示函数，零 RNG、不改存档、旧档无感。
 */
import { CountyData, DaoData, GameState, PrefectureData } from '../types/game';
import {
  getQualitativeArmyMorale,
  getQualitativeFortification,
  getQualitativeMorale,
  getQualitativeSecurity,
} from '../data/staticData';
import { countyAttachmentLine, countyGentryInclination } from './countyAttachment';
import { countyCaseBacklogLine } from './localCaseBacklog';
import { gentryPatternLine } from './gentryPattern';

export interface LocalLedgerRow {
  id: string;
  name: string;
  type: '县' | '寨' | '堡';
  magistrateName: string | null;
  magistrateTitle: string;
  moraleLabel: string;
  securityLabel: string;
  registeredPop: number;
  refugees: number;
  gentryLine: string;
  attachmentLine: string;
  inclinationLine: string;
  backlogLine: string;
  underInvestigation: boolean;
}

export interface LocalLedgerSummary {
  countyCount: number;
  registeredPop: number;
  refugees: number;
  moraleAvg: number;
  securityAvg: number;
  underInvestigationCount: number;
  vacantCount: number;
}

export function countyLedgerRow(c: CountyData): LocalLedgerRow {
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    magistrateName: c.magistrateName,
    magistrateTitle: c.type === '寨' ? '寨主' : c.type === '堡' ? '堡监押' : '知县',
    moraleLabel: getQualitativeMorale(c.morale),
    securityLabel: getQualitativeSecurity(c.security ?? 50),
    registeredPop: c.registeredPop ?? 0,
    refugees: c.refugees,
    gentryLine: gentryPatternLine(c),
    attachmentLine: countyAttachmentLine(c),
    inclinationLine: countyGentryInclination(c),
    backlogLine: countyCaseBacklogLine(c),
    underInvestigation: c.underInvestigation,
  };
}

export function summarizeCounties(counties: readonly CountyData[]): LocalLedgerSummary {
  const n = counties.length;
  return {
    countyCount: n,
    registeredPop: counties.reduce((s, c) => s + (c.registeredPop ?? 0), 0),
    refugees: counties.reduce((s, c) => s + (c.refugees ?? 0), 0),
    moraleAvg: n ? counties.reduce((s, c) => s + (c.morale ?? 50), 0) / n : 50,
    securityAvg: n ? counties.reduce((s, c) => s + (c.security ?? 50), 0) / n : 50,
    underInvestigationCount: counties.filter((c) => c.underInvestigation).length,
    vacantCount: counties.filter((c) => !c.magistrateName).length,
  };
}

/** 取某府州军下辖的县／寨／堡（按县名稳定排序，纯查询） */
export function countiesOfPrefecture(state: GameState, pfId: string): CountyData[] {
  return Object.values(state.counties)
    .filter((c) => c.prefectureId === pfId)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

/** 取某道下辖的府州军（按名称稳定排序，纯查询） */
export function prefecturesOfDao(state: GameState, daoId: string): PrefectureData[] {
  return Object.values(state.prefectures)
    .filter((p) => p.daoId === daoId)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

/** 取某道下辖的全部县／寨／堡（按所属府州军、县名稳定排序） */
export function countiesOfDao(state: GameState, daoId: string): CountyData[] {
  return Object.values(state.counties)
    .filter((c) => c.daoId === daoId)
    .sort((a, b) => a.prefectureId.localeCompare(b.prefectureId) || a.name.localeCompare(b.name, 'zh'));
}

/** 本道军政定性概览（仅取已公开口径，不涉未奏报/未勘实灾情与内部权重） */
export function daoMilitaryLine(dao: DaoData): string {
  return `驻军 ${dao.troops.toLocaleString()} · 军心 ${getQualitativeArmyMorale(dao.armyMorale)} · 城防 ${getQualitativeFortification(dao.fortification)}`;
}

/** 从述职官反查所属府州军 id（道/府级官员的 officeId 形如 pf:xxx:gov / pf:xxx:mil） */
export function prefectureIdForAudit(state: GameState, officialId: string | undefined): string | undefined {
  if (!officialId) return undefined;
  const officeId = state.officials[officialId]?.officeId;
  if (!officeId) return undefined;
  const match = /^pf:([^:]+):/.exec(officeId);
  return match && state.prefectures[match[1]] ? match[1] : undefined;
}
