/**
 * 季末「都知条陈」必看清单
 * 五项：财 / 民 / 灾 / 党 / 边。只输出定性灯号（安/留意/危）+ 一句现状 + 后果预告 + 去哪看
 * 不暴露民心、治安、派系压力等黑箱确数；不改任何引擎数值。
 */
import { GameState, HallId } from '../types/game';
import {
  getQualitativeMorale,
  getQualitativeFrontierPressure,
} from '../data/staticData';
import { formatSilver, isTreasuryDeficit, treasuryDeficitAmount } from './economyScale';

export type ChecklistTone = '安' | '留意' | '危';
export type ChecklistId = 'finance' | 'people' | 'disaster' | 'faction' | 'frontier';

export interface ChecklistItem {
  id: ChecklistId;
  label: string;
  tone: ChecklistTone;
  /** 现状一句（定性） */
  current: string;
  /** 不管会怎样（后果预告，安档为空） */
  forecast: string;
  /** 去哪看（点击直达殿） */
  hall: HallId;
}

/** 五项条陈的显示顺序 */
export const CHECKLIST_IDS: ChecklistId[] = ['finance', 'people', 'disaster', 'faction', 'frontier'];

const toneRank: Record<ChecklistTone, number> = { 安: 0, 留意: 1, 危: 2 };

/** 财：亏空/积欠为危，府库偏薄为留意，否则安 */
function financeItem(state: GameState): ChecklistItem {
  const deficit = isTreasuryDeficit(state);
  const arrears = state.stipendArrears ?? 0;
  let tone: ChecklistTone = '安';
  let current = '府库稍有结余，钱粮足支。';
  let forecast = '';
  if (deficit || arrears > 0) {
    tone = '危';
    current = `府库${deficit ? `告罄，亏空${formatSilver(treasuryDeficitAmount(state))}` : '支绌'}${arrears > 0 ? `，宗室欠禄${formatSilver(arrears)}` : ''}。`;
    forecast = '俸饷稍欠则士卒生怨，积欠愈久终至哗变。宜往司农寺核账、枢密院核饷。';
  } else if (state.treasury < 20000) {
    tone = '留意';
    current = '府库支大于收，仓储渐薄。';
    forecast = '若长此以往，加派必至，民力先伤。宜往司农寺核账。';
  }
  return { id: 'finance', label: '财', tone, current, forecast, hall: 'dasinong' };
}

/** 民：民心定性（黑箱，只给档位不露数值） */
function peopleItem(state: GameState): ChecklistItem {
  const morale = state.nationalMorale ?? 60;
  const qualitative = getQualitativeMorale(morale);
  let tone: ChecklistTone = '安';
  let current = `民心${qualitative}，闾阎安堵。`;
  let forecast = '';
  if (morale < 30) {
    tone = '危';
    current = `民心${qualitative}。`;
    forecast = '民怨沸腾、盗贼渐起。宜速发粮赈济，并往澄闻殿密问地方官。';
  } else if (morale < 50) {
    tone = '留意';
    current = `民心${qualitative}。`;
    forecast = '若置之不理，税基日蚀，田畴荒芜。宜往司农寺赈抚。';
  }
  return { id: 'people', label: '民', tone, current, forecast, hall: 'dasinong' };
}

/** 灾：未赈之灾为危，有灾勘实未竟为留意，无灾为安 */
function disasterItem(state: GameState): ChecklistItem {
  const daos = Object.values(state.daos ?? {});
  const unreieved = daos.filter((d) => d.disaster && !d.disasterRelieved).length;
  let tone: ChecklistTone = '安';
  let current = '各道无灾异奏报。';
  let forecast = '';
  if (unreieved >= 2) {
    tone = '危';
    current = `各道${unreieved}处灾异未赈。`;
    forecast = '大灾已勘实而赈济未发，延迟一季，民生崩坏、追责随之。';
  } else if (unreieved === 1) {
    tone = '留意';
    current = '某道报灾，勘实未竟。';
    forecast = '赈济若缓，流民立至。宜往司农寺、澄闻殿。';
  }
  return { id: 'disaster', label: '灾', tone, current, forecast, hall: 'dasinong' };
}

/** 党：任一派 crisisStage≥1 为危，势焰渐张（power/threshold 偏高）为留意 */
function factionItem(state: GameState): ChecklistItem {
  const factions = Object.values(state.factions ?? {});
  const crisis = factions.find((f) => (f.crisisStage ?? 0) >= 1);
  const surging = factions.find((f) => f.power >= f.warningThreshold * 0.85 && (f.crisisStage ?? 0) < 1);
  let tone: ChecklistTone = '安';
  let current = '五方相维，朝议持平。';
  let forecast = '';
  if (crisis) {
    tone = '危';
    current = `${crisis.name}势焰逼近警戒线。`;
    forecast = '一派独盛，则田税难清、耳目失真。宜及早裁抑，勿待其成。';
  } else if (surging) {
    tone = '留意';
    current = `${surging.name}势焰渐张。`;
    forecast = '若任一派独盛，田税难清、耳目失真。宜往大朝会观其公论。';
  }
  return { id: 'faction', label: '党', tone, current, forecast, hall: 'xuanzheng' };
}

/** 边：取边患压力最高者定性；边军欠饷另看 treasury 与战事 */
function frontierItem(state: GameState): ChecklistItem {
  const frontiers = Object.values(state.frontiers ?? {});
  const maxPressure = frontiers.reduce((m, f) => Math.max(m, f.pressure ?? 0), 0);
  const qualitative = getQualitativeFrontierPressure(maxPressure);
  let tone: ChecklistTone = '安';
  let current = '边军足饷，边境安谧。';
  let forecast = '';
  if (maxPressure >= 60) {
    tone = '危';
    current = `边患${qualitative}。`;
    forecast = '边患猖獗、军饷久拖。宜速下补饷之令，并查转运使。';
  } else if (maxPressure >= 40) {
    tone = '留意';
    current = `边患${qualitative}。`;
    forecast = '再一季不补，哗变将至。宜往枢密院。';
  }
  return { id: 'frontier', label: '边', tone, current, forecast, hall: 'shumi' };
}

/** 计算当前季末五项条陈 */
export function buildSeasonChecklist(state: GameState): ChecklistItem[] {
  return [financeItem(state), peopleItem(state), disasterItem(state), factionItem(state), frontierItem(state)];
}

/** 最严重档位（用于三年后一行摘要的亮灯） */
export function checklistWorstTone(items: ChecklistItem[]): ChecklistTone {
  return items.reduce<ChecklistTone>((worst, it) => toneRank[it.tone] > toneRank[worst] ? it.tone : worst, '安');
}

/** 是否处于"前三年强制逐项打勾"窗口：元年=1，每 4 季一年 */
export function isChecklistMandatory(state: GameState): boolean {
  if (state.tutorial?.scenarioDone) return false; // 已习政玩家免强制
  return state.year <= 3;
}

/** 考课与轮转折（含同分争阙钦定折）未批，不允许换季；暂停持续至本季两批折全部批复 */
const APPRAISAL_BLOCKING_KINDS: ReadonlySet<string> = new Set([
  'appraisal_report', 'rotation_report', 'contested_slot_choice',
  'courtier_appraisal', 'appraisal_censure', 'merit_displacement',
]);

/** 两批中任一批尚有未决折，均阻断换季与后置急递 */
export function hasPendingAppraisalMemorials(state: GameState): boolean {
  return (state.memorials ?? []).some((m) => !m.resolved && APPRAISAL_BLOCKING_KINDS.has(m.kind));
}

/** 第一批（考课折、近臣折、争阙钦定折等）是否尚有未决；第一批全部批复后才生成第二批轮转折 */
export function hasPendingFirstBatchAppraisalMemorials(state: GameState): boolean {
  return (state.memorials ?? []).some(
    (m) => !m.resolved && APPRAISAL_BLOCKING_KINDS.has(m.kind) && m.kind !== 'rotation_report',
  );
}

/** 本季是否已存在轮转折（含旧档同批生成者），避免二批重复生成 */
export function hasTurnRotationMemorials(state: GameState, turn: number): boolean {
  return (state.memorials ?? []).some((m) => m.kind === 'rotation_report' && m.turn === turn);
}
