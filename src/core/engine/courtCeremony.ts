/**
 * 朝仪系统
 *  1) 年度财政账：每季结算后累积收入/支出构成，年末大朝会汇总展示（真实值来自平时结算，非反推）。
 *  2) 年末大朝会：turn%4===0（冬季）季末生成，玩家必须处理；六部述职 + 一件待定夺事 + 尚书令总结。
 *  3) 常驻廷议：每季一件必须裁决的议事，可延至下季；连续2季不裁决触发怠政弹劾。
 *  4) 宣召面圣：本季降旨、下季到京，不占述职名额。
 *  5) 奏折发三省议处：下季返回建议，玩家再批准/另有安排。
 */
import {
  AnnualLedger, AnnualRecord, AudienceSummon, CourtDebate, CourtQaEntry, CourtQuestionId,
  CultureDeed, DaoId, DISASTER_SEVERITY, FactionId, FinanceDeed, GameState, GrandCourt,
} from '../types/game';
import { formatSilver } from './economyScale';
import { getRitualPolicy, scholarMoodLabel } from './cultureSystem';
import { populationTrendLine } from './frontierPopulationSystem';
import { royalPowerScore } from './royalPeerageSystem';
import { SeededRng } from './rng';
import { CENTRAL_OFFICES, FACTION_META, getQualitativeFortification, getQualitativeRoyalPower } from '../data/staticData';
import { pickDebateEvent, pickDebateEvents, buildEventDebate, DEBATE_EVENTS, getDebateEvent, resolveSeat } from './debateEvents';
import { buildNationalDebate } from './nationalPolicy';
import { P2_FLAGS } from './p2Modifiers';
import { displayOfficialLabel } from './officeLabel';
import { EXTERNAL_COURT_EXCLUDED_OFFICE_IDS } from './directAppointmentOffices';
import type { DebateEventDef } from './debateEvents';
import { confidantStanceFor } from './confidantSystem';

/** 城防分布只给定性大势，不报道数 */
function strongFortificationLine(state: GameState): string {
  const strong = Object.values(state.daos).filter((d) => getQualitativeFortification(d.fortification) === '坚厚').length;
  if (strong >= 5) return '诸道城防多已坚厚';
  if (strong >= 2) return '数道城防尚称坚厚';
  if (strong > 0) return '间有城防坚厚之处';
  return '诸道城防未称坚厚';
}

/** 确保年度账存在，并写入本季收入/支出（由 advanceSeason 结算后调用） */
export interface LedgerExpenseParts {
  military: number;          // 军饷粮饷（三军朝廷承担部分）
  officialSalary: number;    // 官员俸禄（折色现银）
  salaryGrainSilver: number; // 禄米折俸（本色禄米按 3 石=1 两折银呈现，非现金支出）
  sangongSalary: number;      // 三公荣养（国库现银）
  adminMisc: number;         // 行政杂费
  royalStipend: number;      // 宗室俸禄
  bonus: number;             // 绩优加俸
  campaign: number;          // 远征追加补给
  retirementPension?: number; // 致仕半俸养老支出
  reserveStipend?: number;    // 候缺廪给（候补三成薄俸，旧档缺省）
}

export function accumulateAnnualLedger(
  state: GameState,
  parts: {
    seasonRevenue: number; seasonExpense: number; taxRevenue: number; commercial: number; tribute: number;
    expenseParts?: LedgerExpenseParts;
  },
): void {
  const year = state.year;
  if (!state.annualLedger || state.annualLedger.year !== year) {
    // 归档旧账、开新账（taxBase 起点取当前）
    state.annualLedger = { year, income: [], expense: [], taxBaseStart: currentTaxBase(state), taxBaseEnd: currentTaxBase(state), grainStart: state.grain, grainEnd: state.grain };
  }
  const led = state.annualLedger;
  const addPart = (arr: { label: string; amount: number }[], label: string, amount: number) => {
    if (amount <= 0) return;
    const found = arr.find((x) => x.label === label);
    if (found) found.amount += amount;
    else arr.push({ label, amount });
  };
  addPart(led.income, '夏秋田赋', parts.taxRevenue);
  addPart(led.income, '商税杂课', parts.commercial);
  addPart(led.income, '羁縻岁贡', parts.tribute);
  addPart(led.income, '其他入项', Math.max(0, parts.seasonRevenue - parts.taxRevenue - parts.commercial - parts.tribute));
  if (parts.expenseParts) {
    // 账本单列：现银支出分项 + 禄米折俸（折算值，供占比呈现）
    const e = parts.expenseParts;
    addPart(led.expense, '官员俸禄', e.officialSalary);
    addPart(led.expense, '禄米折俸', e.salaryGrainSilver);
    addPart(led.expense, '三公荣养', e.sangongSalary);
    addPart(led.expense, '行政杂费', e.adminMisc);
    addPart(led.expense, '军饷粮饷', e.military);
    addPart(led.expense, '宗室俸禄', e.royalStipend);
    addPart(led.expense, '绩优加俸', e.bonus);
    addPart(led.expense, '远征补给', e.campaign);
    addPart(led.expense, '致仕半俸', e.retirementPension ?? 0);
    addPart(led.expense, '候缺廪给', e.reserveStipend ?? 0);
  } else {
    addPart(led.expense, '军饷与行政', parts.seasonExpense);
  }
  led.taxBaseEnd = currentTaxBase(state);
  led.grainEnd = state.grain;
}

function currentTaxBase(state: GameState): number {
  return Object.values(state.counties).reduce((s, c) => s + (c.taxBase ?? 0), 0);
}

/**
 * 现金口径支出合计：账本里「禄米折俸」是按 3 石=1 两折算的呈现值
 * 本色禄米已直接从仓廪扣除、国库并未支银，故不计入"支银/赤字"。
 * 账本分项仍保留该项供占比呈现，仅收支相抵时剔除，避免赤字虚高。
 */
export function cashExpenseSum(led: AnnualLedger): number {
  return led.expense.reduce((s, x) => s + (x.label === '禄米折俸' ? 0 : x.amount), 0);
}

/** 禄米折俸的折算值（非现金），供奏报单独说明仓粮折支 */
export function grainFoldSilver(led: AnnualLedger): number {
  return led.expense.find((x) => x.label === '禄米折俸')?.amount ?? 0;
}

/** 年度军务统计：枢密使奏报与尚书令总奏共用同一口径，避免两处数字打架（纯读取） */
export function annualWarStats(state: GameState, year: number) {
  const yearArchive = (state.annualArchive ?? []).find((r) => r.year === year);
  const events = (yearArchive?.events ?? []).filter((e) => e.category === '军务').map((e) => e.summary);
  const countWar = (re: RegExp) => events.filter((s) => re.test(s)).length;
  return {
    events,
    campaigns: countWar(/发兵出征|远征|中旨所遣之师/),
    victories: countWar(/大破|攻克|克复|犁庭扫穴|凯旋/),
    defeats: countWar(/溃退|败|失利|师老无功|未能克竟全功/),
    settlement: countWar(/改土归流|羁縻|纳入版图/),
    threatUp: countWar(/边患升级|举国来犯/),
    threatDown: countWar(/边患降至|塞外慑服/),
  };
}

/** 年度灾情统计：户部奏报与尚书令总奏共用同一口径；known 只计已奏报或已勘实，不泄露瞒报黑箱 */
export function annualDisasterStats(state: GameState, year: number) {
  const entries = (state.disasterYearLog ?? []).filter((d) => d.year === year);
  const countSev = (s: 'small' | 'medium' | 'large') => entries.filter((d) => d.severity === s).length;
  const countFlag = (k: 'reported' | 'concealed' | 'verified' | 'relieved') => entries.filter((d) => d[k]).length;
  return {
    entries,
    total: entries.length,
    small: countSev('small'),
    medium: countSev('medium'),
    large: countSev('large'),
    reported: countFlag('reported'),
    concealed: countFlag('concealed'),
    verified: countFlag('verified'),
    relieved: countFlag('relieved'),
    known: entries.filter((d) => d.reported || d.verified).length,
  };
}

/**
 * 年度刑狱统计：御史台（弹劾）与大理寺（覆核）述职共用口径，避免两份奏报数字打架（纯读取、零新增字段）。
 * 弹劾按结案季归年、覆核折按落折季归年；turn↔year 换算与 archiveAnnualRecord 一致（(year-1)*4+1 ~ year*4）。
 */
export function annualJusticeStats(state: GameState, year: number) {
  const startTurn = (year - 1) * 4 + 1;
  const endTurn = year * 4;
  const cases = (state.impeachments ?? []).filter((c) => {
    const t = c.closedTurn ?? c.startTurn;
    return t >= startTurn && t <= endTurn;
  });
  const reviewCount = (state.memorials ?? []).filter(
    (m) => m.kind === 'dali_review' && m.turn >= startTurn && m.turn <= endTurn,
  ).length;
  const yrArchive = (state.annualArchive ?? []).find((r) => r.year === year);
  const executions = yrArchive?.personnel?.executions?.length ?? 0;
  return {
    cases: cases.length,
    substantiated: cases.filter((c) => c.result === 'substantiated').length,
    withDali: cases.filter((c) => Boolean(c.daliName) && c.daliName !== '大理寺卿（缺员）').length,
    reviewCount,
    executions,
  };
}

/**
 * 大朝会补充述职统计（中书/门下 + 刑狱/军备/民生三类分项）。
 * 全部纯读现有按年档案与当季折类：零主 RNG、零新增存档字段、旧档缺省走定性兜底
 * 不报 0 也不造数。只读 history/当年归档，不读跨年已翻新的 current。
 * - 中书：诏敕拟颁与建言采纳，取当年「政事」编年中涉诏敕/建言者为据
 * - 门下：封驳与门下异议，取当年编年涉封驳/涂归者为据，另有径发中旨仅作定性
 * - 刑狱 B：立案/查实/论决/覆核/特旨刑（复用 annualJusticeStats，不另立口径）
 * - 军备 C：出征胜负、边患升降（annualWarStats）、军报折的战死/斩获/缴获净耗
 * - 民生 D：灾异奏报/勘实/赈济（annualDisasterStats）、流民归农、隐田清丈、加征榷课。
 */
export function annualBriefingStats(state: GameState, year: number) {
  const yrArchive = (state.annualArchive ?? []).find((r) => r.year === year);
  const events = yrArchive?.events ?? [];
  const countText = (re: RegExp) => events.filter((e) => e.summary && re.test(e.summary)).length;
  const warReports = (state.memorials ?? []).filter(
    (m) => m.kind === 'war_report' && m.turn >= (year - 1) * 4 + 1 && m.turn <= year * 4,
  );
  const sumWarNumber = (re: RegExp): number => warReports.reduce((sum, m) => {
    const hit = re.exec(m.body ?? '');
    return sum + (hit ? Number(hit[1].replace(/,/g, '')) || 0 : 0);
  }, 0);
  const cabinet = {
    edicts: countText(/诏|敕|中旨|制诰/),
    counsel: countText(/建言|献议|条陈|议政/),
    remonstrance: countText(/封驳|封还|涂归|门下/),
    // 只用当年编年文本判断有无径发中旨，不读累计内部计数字段，避免跨年旧事混入本年述职
    bypassed: countText(/中旨|径发|不经门下/),
  };
  const war = {
    deaths: sumWarNumber(/战死：约([\d,]+)人/),
    enemyKills: sumWarNumber(/斩获：约([\d,]+)人/),
    lootSilver: sumWarNumber(/缴获：折银([\d,]+)两/),
    lootGrain: sumWarNumber(/缴获：折银[\d,]+两、粮([\d,]+)石/),
    netSilver: sumWarNumber(/净耗：银([\d,]+)两/),
    netGrain: sumWarNumber(/净耗：银[\d,]+两、粮([\d,]+)石/),
  };
  const justice = annualJusticeStats(state, year);
  const yearDeeds = (state.financeDeeds ?? []).filter((d) => d.year === year);
  const livelihoods = {
    disasters: annualDisasterStats(state, year),
    refugees: yearDeeds.filter((d) => d.action === 'settle_refugees').length,
    landSurvey: yearDeeds.filter((d) => d.action === 'land_survey' && d.phase === 'done').length,
    extraLevy: yearDeeds.filter((d) => d.action === 'extra_levy').length,
    commercialTax: yearDeeds.filter((d) => d.action === 'commercial_tax').length,
  };
  // 散官荣养：按授衔/起复回合归年纯读在册记录，旧档无册兜底为 0
  const roster = state.honoraryRoster ?? [];
  const honorary = {
    promoted: roster.filter((r) => Math.floor((r.promotedTurn - 1) / 4) + 1 === year).length,
    restored: roster.filter((r) => r.restoredTurn !== undefined && Math.floor((r.restoredTurn - 1) / 4) + 1 === year).length,
  };
  return { cabinet, war, justice, livelihoods, honorary };
}

/**
 * 年度补充统计：科举、岁务钦定课报、司农岁计、派系消长、天家年报、
 * 钱粮细项与宣召次数。全部从现有按年归档纯读取、零新增字段、旧档缺省兜底。
 * 口径：只读 history 不读 current（跨年 current 已翻新）；金额嵌在 detail 文本中，只数条数不解析。
 */
export function annualExtraStats(state: GameState, year: number) {
  const startTurn = (year - 1) * 4 + 1;
  const endTurn = year * 4;
  const yrArchive = (state.annualArchive ?? []).find((r) => r.year === year);

  const keju = (state.kejuRecords ?? []).filter((r) => r.year === year);
  const admitted = keju.flatMap((r) => r.admitted ?? []);
  // 武科举按年归档（与文举分列，旧档 ?? [] 兜底）；武科不设寒门/士林字段
  const wukeju = (state.wukejuRecords ?? []).filter((r) => r.year === year);
  const wuAdmitted = wukeju.flatMap((r) => r.admitted ?? []);
  const agendaReports = (state.ministryAgenda?.history ?? []).filter((r) => r.year === year);
  const sinongYear = (state.sinongOutline?.history ?? []).find((r) => r.year === year);
  const deeds = (state.financeDeeds ?? []).filter((d) => d.year === year);
  const personage = Object.values(state.personageArchives ?? {}).flat().filter((p) => p.year === year);

  return {
    keju: {
      total: admitted.length,
      regular: keju.filter((r) => r.kind === '正科').length,
      special: keju.filter((r) => r.kind === '恩科').length,
      first: admitted.filter((a) => a.tier === '一甲').length,
      second: admitted.filter((a) => a.tier === '二甲').length,
      third: admitted.filter((a) => a.tier === '三甲').length,
      commoner: admitted.filter((a) => a.isCommoner).length,
    },
    wukeju: {
      total: wuAdmitted.length,
      regular: wukeju.filter((r) => r.kind === '武正科').length,
      special: wukeju.filter((r) => r.kind === '武恩科').length,
      first: wuAdmitted.filter((a) => a.tier === '一甲').length,
      second: wuAdmitted.filter((a) => a.tier === '二甲').length,
      third: wuAdmitted.filter((a) => a.tier === '三甲').length,
    },
    agenda: {
      total: agendaReports.length,
      excellent: agendaReports.filter((r) => r.grade === '超额').length,
      normal: agendaReports.filter((r) => r.grade === '如式').length,
      failed: agendaReports.filter((r) => r.grade === '失举').length,
      goodEnvoy: agendaReports.filter((r) => r.envoyQuality === '得力' || r.envoyQuality === '称职').length,
      badEnvoy: agendaReports.filter((r) => r.envoyQuality === '勉强' || r.envoyQuality === '偾事').length,
    },
    sinong: {
      record: sinongYear,
      main: sinongYear?.main?.name,
      support: sinongYear?.support?.name,
      grades: sinongYear?.reports ?? [],
    },
    factions: yrArchive?.factionTrends ?? [],
    royalsArchive: yrArchive?.royals,
    personage: {
      births: personage.filter((p) => p.kind === '诞育').length,
      marriages: personage.filter((p) => p.kind === '婚配' || p.kind === '和亲').length,
      deaths: personage.filter((p) => p.kind === '薨逝').length,
      enfeoffments: personage.filter((p) => p.kind === '册封' || p.kind === '封爵' || p.kind === '进封' || p.kind === '立储').length,
    },
    finance: {
      extraLevy: deeds.filter((d) => d.action === 'extra_levy').length,
      greenSprout: deeds.filter((d) => d.action === 'green_sprout').length,
      buyGrain: deeds.filter((d) => d.action === 'buy_grain').length,
      sellGrain: deeds.filter((d) => d.action === 'sell_grain').length,
    },
    summons: (state.summonedAudiences ?? []).filter((s) => s.orderedTurn >= startTurn && s.orderedTurn <= endTurn).length,
  };
}

/**
 * 跨年归档账本：冬季结算完成后调用。旧账原样留档供春季大朝会读完整四季
 * 新账从下一年度起重新累积，税基起点取归档时的实际值。
 */
export function archiveAnnualLedger(state: GameState, nextYear: number): void {
  if (state.annualLedger) state.lastAnnualLedger = state.annualLedger;
  const base = currentTaxBase(state);
  state.annualLedger = { year: nextYear, income: [], expense: [], taxBaseStart: base, taxBaseEnd: base, grainStart: state.grain, grainEnd: state.grain };
}

/**
 * 历代年度总录归档：跨年时在 archiveAnnualLedger 之前调用。
 * 不只留上一年的财赋账，而是将每年的官员出入、派系消长、皇嗣宗室变动与编年大事一并留档
 * 玩家换季后仍可在宣政殿「大朝会」页签逐年回看。
 */
export function archiveAnnualRecord(state: GameState): void {
  const year = state.annualLedger?.year ?? state.year;
  if (!state.annualArchive) state.annualArchive = [];
  if (state.annualArchive.some((r) => r.year === year)) return;

  const source = state.annualLedger?.year === year
    ? state.annualLedger
    : state.lastAnnualLedger?.year === year
      ? state.lastAnnualLedger
      : undefined;
  const base = currentTaxBase(state);
  const ledger: AnnualLedger = source
    ? { ...source, income: source.income.map((x) => ({ ...x })), expense: source.expense.map((x) => ({ ...x })) }
    : { year, income: [], expense: [], taxBaseStart: base, taxBaseEnd: base };

  const startTurn = (year - 1) * 4 + 1;
  const endTurn = year * 4;
  const yearEvents = (state.chronicle ?? []).filter((h) => h.turn >= startTurn && h.turn <= endTurn);
  const events = yearEvents.map((h) => ({ season: h.season, category: h.category, summary: h.summary, notable: h.notable }));
  const pick = (re: RegExp, category?: string): string[] =>
    Array.from(new Set(yearEvents.filter((h) => re.test(h.summary) && (!category || h.category === category)).map((h) => h.summary)));

  // 灾情年度台账：按发生年归档，查实/赈济虽在灾后数季，仍归原发生年
  const yearDisasters = (state.disasterYearLog ?? []).filter((d) => d.year === year);
  const disasterStats = {
    total: yearDisasters.length,
    small: yearDisasters.filter((d) => d.severity === 'small').length,
    medium: yearDisasters.filter((d) => d.severity === 'medium').length,
    large: yearDisasters.filter((d) => d.severity === 'large').length,
    reported: yearDisasters.filter((d) => d.reported).length,
    concealed: yearDisasters.filter((d) => d.concealed).length,
    verified: yearDisasters.filter((d) => d.verified).length,
    relieved: yearDisasters.filter((d) => d.relieved).length,
    details: yearDisasters.map((d) =>
      `${d.daoName}${d.type}（${DISASTER_SEVERITY[d.severity].label}）·${d.concealed ? '初报隐瞒' : '据实奏闻'}` +
      `${d.verified ? '，已勘实' : ''}${d.relieved ? '，已赈济' : '，未赈'}`),
  };

  const prev = state.annualArchive.find((r) => r.year === year - 1);
  const prevFactions = new Map(prev?.factionTrends.map((f) => [f.id, f]) ?? []);
  const factionTrends = (Object.keys(state.factions) as (keyof typeof state.factions)[]).map((id) => {
    const f = state.factions[id];
    const before = prevFactions.get(id);
    return {
      id,
      name: FACTION_META[id]?.name ?? '该派',
      power: f.power ?? 0,
      favor: f.favor ?? 0,
      powerDelta: before ? (f.power ?? 0) - before.power : 0,
      favorDelta: before ? (f.favor ?? 0) - before.favor : 0,
      // 归档定性来源；开关关闭时留 undefined，不写入新字段
      ...(P2_FLAGS.stanceTrend ? { stanceTrend: f.stanceTrend ?? 0 } : {}),
    };
  });

  const bornThisYear = (state.royals ?? []).filter(
    (r) => r.birthTurn !== undefined && r.birthTurn >= startTurn && r.birthTurn <= endTurn
  ).map((r) => `${r.name}（${r.relation}）`);

  // 战死/殉国编年单列，病故列表排除战死条目，避免同一条既入「薨逝·病故」又入「战死·殉国」
  const battleDeaths = pick(/殉国|阵亡|战死|战殁/);
  const deathKey = /薨|病故|病逝|卒|殁/;
  const naturalDeaths = pick(deathKey).filter((s) => !battleDeaths.includes(s));

  const record: AnnualRecord = {
    year,
    ledger,
    personnel: {
      appointments: pick(/授|拜|除授|补授|擢|任命|荐授|起复/),
      deaths: naturalDeaths,
      battleDeaths,
      retirements: pick(/致仕|乞休|归第|荣养/),
      executions: pick(/伏诛|赐死|族诛|诛杀|弃市/),
      vacancies: [
        ...Object.values(state.centralOffices).filter((s) => !s.holderId).map(() => 'central'),
        ...Object.values(state.localOffices).filter((s) => !s.holderId).map(() => 'local'),
      ].length,
    },
    factionTrends,
    royals: {
      births: bornThisYear,
      deaths: pick(/薨|殁|卒|鸩|赐死/, '宗室'),
      marriages: pick(/赐婚|婚配|纳妃|成婚|大婚/, '宗室'),
      total: (state.royals ?? []).filter((r) => r.alive && r.relation !== '外戚').length,
    },
    disasters: disasterStats,
    events,
  };
  state.annualArchive.push(record);
  state.annualArchive.sort((a, b) => a.year - b.year);
}

/**
 * 大朝会缺员代署文案：仅用于述职/总奏/提案展示，不新增实体官、不参与铨选、不改存档。
 * 六部统一称「侍郎」，寺卿统一称「少卿」；枢密三职另走使→同知→佥书的实体代署链路。
 */
const GRAND_COURT_ACTING: Record<string, { label: string; note: string }> = {
  shangshuling: { label: '尚书左仆射（代署）', note: '（尚书令缺员，臣暂署省事。）' },
  libu_personnel: { label: '吏部侍郎（代署）', note: '（吏部尚书缺员，臣暂署铨政。）' },
  hubu: { label: '户部侍郎（代署）', note: '（户部尚书缺员，臣暂署部事。）' },
  libu_rites: { label: '礼部侍郎（代署）', note: '（礼部尚书缺员，臣暂署礼部事。）' },
  bingbu: { label: '兵部侍郎（代署）', note: '（兵部尚书缺员，臣暂署兵部事。）' },
  xingbu: { label: '刑部侍郎（代署）', note: '（刑部尚书缺员，臣暂署刑部事。）' },
  gongbu: { label: '工部侍郎（代署）', note: '（工部尚书缺员，臣暂署工部事。）' },
  hanlin_xueshi: { label: '翰林直学士（代署）', note: '（翰林院学士缺员，臣暂署院事。）' },
  dali_qing: { label: '大理寺少卿（代署）', note: '（大理寺卿缺员，臣暂署寺事。）' },
  yushi_zhongcheng: { label: '侍御史（代署）', note: '（御史中丞缺员，臣暂署台事。）' },
  dasinong_qing: { label: '司农寺少卿（代署）', note: '（司农寺卿缺员，臣暂署寺事。）' },
  zongzheng_qing: { label: '宗正寺少卿（代署）', note: '（宗正寺卿缺员，臣暂署寺事。）' },
  // 中书侍郎/门下侍郎只用于述职缺员代署文案，与六部侍郎、寺卿少卿同例，不新增实体官槽
  zhongshuling: { label: '中书侍郎（代署）', note: '（中书令缺员，臣暂署草诏事。）' },
  shizhong: { label: '门下侍郎（代署）', note: '（侍中缺员，臣暂署封驳事。）' },
};

/** 六部/尚书令年度述职文案（按职权取真实账目，数据来自 annualLedger 与 state） */
function buildGrandCourtReports(state: GameState, led: AnnualLedger): GrandCourt['reports'] {
  // 阙员口径：holderId 存在但人已非在任（致仕/贬谪/丁忧未清槽）同样按缺员处理，不以真名述职
  const offName = (oid: string) => {
    const slot = state.centralOffices[oid as keyof typeof state.centralOffices];
    const id = slot?.holderId;
    const off = id ? state.officials[id] : undefined;
    return off && off.status === 'active' ? off : undefined;
  };
  const label = (oid: string) => CENTRAL_OFFICES[oid as keyof typeof CENTRAL_OFFICES]?.name ?? '该官署';
  const incomeSum = led.income.reduce((s, x) => s + x.amount, 0);
  const expenseSum = cashExpenseSum(led);
  const balance = incomeSum - expenseSum;
  const foldSilver = grainFoldSilver(led);
  const incomeDetail = led.income.map((x) => `${x.label}${formatSilver(x.amount)}`).join('、') || '无';
  const expenseDetail = led.expense.map((x) => `${x.label}${formatSilver(x.amount)}`).join('、') || '无';
  const taxDelta = led.taxBaseEnd - led.taxBaseStart;

  const report = (oid: string, text: string): GrandCourt['reports'][number] => {
    const off = offName(oid);
    const acting = off ? undefined : GRAND_COURT_ACTING[oid];
    return {
      officeId: oid,
      name: off?.name ?? (acting ? '某官' : '（空缺）'),
      officeLabel: acting?.label ?? label(oid),
      text: `${off?.name ?? '某官'}谨对：${text}${acting?.note ?? ''}`,
    };
  };

  const yearWord = led.year < state.year ? '去岁' : '今岁';
  const reports: GrandCourt['reports'][number][] = [];
  // 中书令/侍中述职：只据当年编年与折牍作定性陈述，缺档则用「未见…奏牍」兜底，不报 0、不造数
  const briefing = annualBriefingStats(state, led.year);
  const cabinetLine = briefing.cabinet.edicts + briefing.cabinet.counsel > 0
    ? `${yearWord}中书参议军国、草拟诏敕${briefing.cabinet.edicts + briefing.cabinet.counsel}事，一依圣裁损益。`
    : `${yearWord}军国少事，未见诏敕建言奏牍，臣谨守草诏之职。`;
  const zhongshu = offName('zhongshuling');
  reports.push(report('zhongshuling',
    cabinetLine + (zhongshu?.faction === 'qingliu' ? '臣掌丝纶，当以正道格君心。' : '臣谨拟诏令，务期明白可行。')
  ));
  const menxiaLine = briefing.cabinet.remonstrance > 0
    ? `${yearWord}门下核议诏敕，封驳涂归${briefing.cabinet.remonstrance}事；凡未允者，缴还中书再议。`
    : `${yearWord}未见封驳奏牍，诏敕一循成例；臣备员门下，不敢以无过为功。`;
  const shizhong = offName('shizhong');
  reports.push(report('shizhong',
    menxiaLine + (briefing.cabinet.bypassed > 0 ? '其间有径发中旨不经门下者，臣谨记其事而不敢论。' : '') +
    (shizhong?.faction === 'shijia'
      ? '臣守门下封驳之权，以存朝廷礼法。'
      : '臣预闻财赋礼刑营造任免诸议，遇未安者请行裁抑，不敢阿从。')
  ));
  // 去岁钱粮实绩：从按年台账读取真实办理事项，不套空泛虚词
  const yearDeeds = (state.financeDeeds ?? []).filter((d) => d.year === led.year);
  const doneDeeds = (a: string) => yearDeeds.filter((d) => d.action === a && d.phase === 'done');
  const instantDeeds = (a: string) => yearDeeds.filter((d) => d.action === a && d.phase === 'instant');
  const deedSummary = (list: FinanceDeed[] | CultureDeed[]): string => {
    if (!list.length) return '无';
    const byDao = new Map<string, number>();
    list.forEach((d) => {
      const k = d.daoName ?? '诸道';
      byDao.set(k, (byDao.get(k) ?? 0) + 1);
    });
    return [...byDao.entries()].map(([k, n]) => `${k}${n > 1 ? `${n}处` : ''}`).join('、');
  };
  // 去岁文教实绩：从按年台账读取真实办理事项
  const yearCulture = (state.cultureDeeds ?? []).filter((d) => d.year === led.year);
  const cultureDone = (a: string) => yearCulture.filter((d) => d.action === a && d.phase === 'done');
  const hubu = offName('hubu');
  // 刑狱年度统计：刑部、御史中丞、大理寺三份述职共用同一口径，避免数字打架
  const justiceStats = annualJusticeStats(state, led.year);
  // A 类年度补充统计：科举/岁务/司农纲目/派系/天家/钱粮细项/宣召，全部按年只读
  const extra = annualExtraStats(state, led.year);
  // 在册武职候补：与枢密院「积功候补录」同一口径（三军战功+武英院武吏、status=reserve）
  const militaryReserveCount = (state.talentPool ?? []).filter((t) => {
    if (state.officials[t.id]?.status !== 'reserve') return false;
    if (t.inWukeWaiting) return false;
    if (t.source === '三军战功') return true;
    return t.source === '吏员迁转' && t.clerkTrack === '武';
  }).length;
  // 户部并报上年灾情：数据取灾情年度台账，含档位、奏报/瞒报、勘实与赈济
  const disasterStats = annualDisasterStats(state, led.year);
  const disasterLine = disasterStats.total === 0
    ? `${yearWord}各道并无灾异奏报。`
    : `${yearWord}各道灾异${disasterStats.total}起（小灾${disasterStats.small}、中灾${disasterStats.medium}、大灾${disasterStats.large}），` +
      `据实奏报${disasterStats.reported}起、匿不以闻${disasterStats.concealed}起，遣使勘实${disasterStats.verified}起，已发银米赈济${disasterStats.relieved}起。`;
  reports.push(report('hubu',
    `去岁国库进项总计${formatSilver(incomeSum)}，其中${incomeDetail}；支银${formatSilver(expenseSum)}，${expenseDetail}。` +
    `收支相抵，${balance >= 0 ? `结余${formatSilver(balance)}` : `赤字${formatSilver(-balance)}`}。` +
    (foldSilver > 0 ? `另本色禄米折银${formatSilver(foldSilver)}自仓廪支给，不入现银出纳。` : '') +
    `天下田亩税基${taxDelta >= 0 ? `增益${taxDelta.toLocaleString()}` : `减损${(-taxDelta).toLocaleString()}`}。` +
    disasterLine +
    `${yearWord}榷课${instantDeeds('commercial_tax').length}季、据实查抄${instantDeeds('confiscate_corruption').length}案` +
    (extra.finance.extraLevy ? `、加征杂税${extra.finance.extraLevy}次` : '') + '。' +
    `民生分项：灾异据报${briefing.livelihoods.disasters.known}起、勘实${briefing.livelihoods.disasters.verified}起、` +
    `已赈${briefing.livelihoods.disasters.relieved}起；榷课${briefing.livelihoods.commercialTax}次、加征${briefing.livelihoods.extraLevy}次。` +
    (hubu ? `（户部由${FACTION_META[hubu.faction].name}掌，${hubu.faction === 'shijia' ? '清丈之议多为所格。' : '催科清丈，不敢稍懈。'}）` : '')
  ));
  const libuPersonnel = offName('libu_personnel');
  const activeOff = Object.values(state.officials).filter((o) => o.status === 'active').length;
  const newTerritories = Object.values(state.prefectures).filter((p) => p.isNewTerritory);
  const newTerritoryVacancies = newTerritories.reduce(
    (n, p) => n + [p.governorOfficeId, p.militaryOfficeId].filter((id) => id && !state.localOffices[id]?.holderId).length, 0
  );
  reports.push(report('libu_personnel',
    `去岁在任文武${activeOff}员，考课黜陟皆按成例。各处缺员${Object.values(state.localOffices).filter((s) => !s.holderId).length}处` +
    `（新附州县占${newTerritoryVacancies}处），已行文铨补。` +
    (newTerritories.length ? `新附之州县${newTerritories.length}处，铨官皆从新籍。　` : '') +
    (extra.summons ? `今岁奉旨宣召地方官${extra.summons}员面圣，陆续到京。　` : '') +
    ((briefing.honorary.promoted || briefing.honorary.restored)
      ? `${yearWord}优礼荣养大臣${briefing.honorary.promoted}人、有阙起复${briefing.honorary.restored}人，进退皆存恩礼。　` : '') +
    (libuPersonnel?.faction === 'shijia' ? '铨政当重门第德行，臣谨守之。' : '臣唯才是举，不敢以私恩挠铨法。')
  ));
  const bingbu = offName('bingbu');
  const troopsByType = (t: string) => Object.values(state.daos).filter((d) => d.armyType === t).reduce((s, d) => s + d.troops, 0);
  const frontierTroops = troopsByType('边军');
  const garrisonTroops = troopsByType('镇军');
  const capitalDaoTroops = troopsByType('禁军');
  const guardTroops = state.imperialGuard?.troops ?? 0;
  const totalTroops = frontierTroops + garrisonTroops + capitalDaoTroops + guardTroops;
  // 兵部只报兵力、军饷与武备，战事归枢密使，避免两份奏报口径重叠
  reports.push(report('bingbu',
    `去岁三军在籍${totalTroops.toLocaleString()}人：边军${frontierTroops.toLocaleString()}、镇军${garrisonTroops.toLocaleString()}、` +
    `京畿禁军${capitalDaoTroops.toLocaleString()}、殿前司禁军${guardTroops.toLocaleString()}。${strongFortificationLine(state)}，` +
    `军饷${formatSilver((led.expense.find((x) => x.label === '军饷粮饷') ?? led.expense.find((x) => x.label === '军饷与行政'))?.amount ?? 0)}按籍支给。` +
    (bingbu?.faction === 'xungui' ? '臣请益兵备、实边伍。' : '兵贵精不贵多，臣请以训练为先。')
  ));
  // 枢密使报战事：使阙→同知代署，同知亦阙→佥书代署；三级皆阙则按常例标空缺
  const shumishiOff = offName('shumishi');
  const fushiOff = offName('shumi_fushi');
  const qianshuOff = offName('shumi_qianshu');
  const warReporter = shumishiOff ?? fushiOff ?? qianshuOff;
  const warStats = annualWarStats(state, led.year);
  const { events: warEvents, campaigns, victories, defeats, settlement, threatUp, threatDown } = warStats;
  const newAttached = Object.values(state.prefectures).filter((p) => p.isNewTerritory).length;
  const populationLines = (['beidi', 'xirong', 'nanman'] as const)
    .map((fid) => populationTrendLine(state, fid)).join('；');
  const populationReport = `塞外生齿：${populationLines}。`;
  const warLine = warEvents.length === 0
    ? `${yearWord}诸路无大战事，边备以守为主。${newAttached ? `新附之州县${newAttached}处，抚辑未遑。` : ''}${populationReport}`
    : `${yearWord}出征${campaigns}次，大捷${victories}、失利${defeats}；克地处置${settlement}处，新附州县${newAttached}处，边患升级${threatUp}起、弭平${threatDown}起。${populationReport}`;
  const warReportLabel = shumishiOff ? 'shumishi' : fushiOff ? 'shumi_fushi' : 'shumi_qianshu';
  const reserveLine = militaryReserveCount === 0
    ? '武职候补无人在册，边将出缺唯临时奏补。'
    : `在册武职候补${militaryReserveCount}人，积功者候缺有序，足备缓急。`;
  // 军备分项：军报折只有带斩获/缴获字段者才列出，旧档无明细不杜撰；0 起战役只报边患升降
  const warLedger = briefing.war;
  const spoilsLine = warLedger.enemyKills > 0 || warLedger.lootSilver > 0 || warLedger.lootGrain > 0
    ? `军报分项：战死约${warLedger.deaths.toLocaleString()}人、斩获约${warLedger.enemyKills.toLocaleString()}人，` +
      `缴获折银${warLedger.lootSilver.toLocaleString()}两、粮${warLedger.lootGrain.toLocaleString()}石，` +
      `净耗银${warLedger.netSilver.toLocaleString()}两、粮${warLedger.netGrain.toLocaleString()}石（缴获只补军资，不充赢利）。`
    : (warLedger.deaths > 0 ? `军报分项：战死约${warLedger.deaths.toLocaleString()}人，逐季军报存档可核。` : '');
  reports.push({
    officeId: warReportLabel,
    name: warReporter?.name ?? '（空缺）',
    officeLabel: shumishiOff ? label('shumishi') : warReporter ? `${label(warReportLabel)}（代署）` : label('shumishi'),
    text: `${warReporter?.name ?? '某官'}谨对：${warLine}${spoilsLine}${reserveLine}${warReporter && !shumishiOff ? '（枢密使缺员，臣暂署院事。）' : ''}`,
  });
  const ritual = getRitualPolicy(state);
  const ritualDeeds = yearCulture.filter((d) => d.action === 'ritual_policy');
  reports.push(report('libu_rites',
    `${yearWord}祭祀规格${ritual.sacrifice}、朝会仪轨${ritual.courtRitual}、服色车舆${ritual.dressCode}，` +
    `更定礼制${ritualDeeds.length}次；崇元庙岁时致祭、册封赐名如仪，宗室安宁。士林风向：${scholarMoodLabel(state)}。`
  ));
  // 文武科举各占一条独立述职子项。礼部主持开科取士；文举由礼部评定三甲，武举由枢密院评定三甲。
  const kejuTierKnown = extra.keju.first + extra.keju.second + extra.keju.third > 0;
  const kejuLine = extra.keju.total === 0
    ? `${yearWord}未开科取士。`
    : `${yearWord}取士${extra.keju.total}人（正科${extra.keju.regular}榜${extra.keju.special ? `、恩科${extra.keju.special}榜` : ''}）` +
      (kejuTierKnown ? `：一甲${extra.keju.first}人、二甲${extra.keju.second}人、三甲${extra.keju.third}人` : '') +
      `，寒门出身${extra.keju.commoner}人。`;
  const wukeTierKnown = extra.wukeju.first + extra.wukeju.second + extra.wukeju.third > 0;
  const wukeLine = extra.wukeju.total === 0
    ? `${yearWord}未开武科取士。`
    : `${yearWord}取武进士${extra.wukeju.total}人（武正科${extra.wukeju.regular}榜${extra.wukeju.special ? `、武恩科${extra.wukeju.special}榜` : ''}）` +
      (wukeTierKnown ? `：武一甲${extra.wukeju.first}人、武二甲${extra.wukeju.second}人、武三甲${extra.wukeju.third}人` : '') + '。';
  const libuReport = report('libu_rites', `${kejuLine}文闱由臣礼部主考，三甲次序亦由臣核定。`);
  const wukeReport = report('libu_rites', `${wukeLine}武闱由臣礼部主持，三甲次序由枢密院评定。`);
  reports.push(
    { ...libuReport, id: 'keju_report', officeLabel: '礼部 · 文举取士' },
    { ...wukeReport, id: 'wukeju_report', officeLabel: '礼部 · 武举取士' },
  );
  const classicsDone = cultureDone('publish_classics');
  const schoolsDone = cultureDone('found_school');
  const historyDone = cultureDone('compile_history');
  reports.push(report('hanlin_xueshi',
    `${yearWord}刊经史颁学告成${classicsDone.length}处（${deedSummary(classicsDone)}），` +
    `兴州县学告成${schoolsDone.length}处（${deedSummary(schoolsDone)}），` +
    `修国史实录${historyDone.length}部。诸事据实录奏报，士林风向：${scholarMoodLabel(state)}。`
  ));
  const xingbu = offName('xingbu');
  const justiceWord = justiceStats.cases === 0
    ? `${yearWord}各道并无付三法司会审之重案，州县狱牍以速审结。`
    : `${yearWord}付三法司会审${justiceStats.cases}案，其中查实${justiceStats.substantiated}案；岁中论决见编年者${justiceStats.executions}事。`;
  const justiceBLine = `刑狱分项：立案${justiceStats.cases}、查实${justiceStats.substantiated}、` +
    `论决${justiceStats.executions}、覆核${justiceStats.reviewCount}${justiceStats.executions > 0 ? '（特旨极刑皆由大理寺覆核）' : ''}。`;
  reports.push(report('xingbu',
    `${justiceWord}${justiceBLine}律令持平，民少冤滥。` +
    (xingbu?.faction === 'qingliu' ? '臣愿陛下慎刑恤狱。' : '乱世用重典，臣请严惩奸宄。')
  ));
  // 大理寺卿：三法司复核之司，述职取会审署名与覆核折真实台账
  const daliqing = offName('dali_qing');
  const daliWord = justiceStats.withDali === 0 && justiceStats.reviewCount === 0
    ? `${yearWord}会审诸狱臣署理无多，录囚清狱一循成例。`
    : `${yearWord}三法司会审臣预覆核${justiceStats.withDali}案，特旨极刑之狱上覆核折${justiceStats.reviewCount}道；录囚清狱，平反冤滞。`;
  reports.push(report('dali_qing',
    `${daliWord}凡拟议情法未允者，臣得封还覆核，不敢阿从。` +
    (daliqing?.faction === 'qingliu' ? '臣谨守律例，慎刑恤狱。' : '臣惟依法覆核，期于无冤。')
  ));
  // 御史中丞：监察弹劾之司，述职取三法司会审的真实查实案数（旧档以老口径兜底）
  const yushi = offName('yushi_zhongcheng');
  const yushiWord = justiceStats.cases === 0
    ? `${yearWord}台谏清简，无付会审之纠劾。`
    : `${yearWord}台臣纠劾付三法司会审${justiceStats.cases}案，查实${justiceStats.substantiated}案；巡按诸道，言事不避权贵。`;
  reports.push(report('yushi_zhongcheng',
    `${yushiWord}纠劾分项：立案${justiceStats.cases}、查实${justiceStats.substantiated}、` +
    `论决${justiceStats.executions}、覆核${justiceStats.reviewCount}。风闻奏事，皆得实据而后上。` +
    (yushi?.faction === 'xungui' || yushi?.faction === 'haoqiang'
      ? '臣持法弹劾，不问贵贱。'
      : '臣愿廓清言路，以肃百僚。')
  ));
  const waterDone = doneDeeds('water_works');
  const fortDone = doneDeeds('fortify_border');
  reports.push(report('gongbu',
    `${yearWord}水利屯田告成${waterDone.length}处（${deedSummary(waterDone)}），城防马场修缮告成${fortDone.length}处（${deedSummary(fortDone)}）；` +
    `今${strongFortificationLine(state)}，余道缮治未竟。工费皆由司农寺核发。`
  ));
  const sinong = offName('dasinong_qing');
  const surveyDone = doneDeeds('land_survey');
  // 编审改跨季工程，只以竣工为准；兼容旧档中尚存的即时台账。
  const registrationDone = [...doneDeeds('register_population'), ...instantDeeds('register_population')];
  const outline = extra.sinong;
  const outlineLine = !outline.record
    ? `${yearWord}未立岁计纲目。`
    : `${yearWord}岁计以「${outline.main ?? '未立'}」为主${outline.support ? `、「${outline.support}」为协` : ''}，` +
      (outline.grades.length
        ? `冬终课报${outline.grades.map((g) => `${g.role === 'main' ? '主纲' : '协纲'}「${g.name}」${g.grade}`).join('、')}。`
        : '冬终课报未载。');
  const grainDeedLine = (extra.finance.greenSprout || extra.finance.buyGrain || extra.finance.sellGrain)
    ? `青苗放贷${extra.finance.greenSprout}道、常平仓平籴${extra.finance.buyGrain}次平粜${extra.finance.sellGrain}次，` : '';
  reports.push(report('dasinong_qing',
    `${yearWord}清丈告成${surveyDone.length}道（${deedSummary(surveyDone)}），编审人丁告成${registrationDone.length}道（${deedSummary(registrationDone)}），` +
    `招抚流民${instantDeeds('settle_refugees').length}道、奉旨开仓赈济${instantDeeds('relieve_disaster').length}道。` +
    `民生分项：清丈隐田告成${briefing.livelihoods.landSurvey}道、流民归农${briefing.livelihoods.refugees}道、` +
    `灾异勘实${briefing.livelihoods.disasters.verified}起、已赈${briefing.livelihoods.disasters.relieved}起。` +
    `${outlineLine}${grainDeedLine}常平仓出入按册核发，臣不敢稍逾。` +
    (sinong ? `（寺卿由${FACTION_META[sinong.faction].name}掌，${sinong.faction === 'shijia' || sinong.faction === 'haoqiang' ? '隐田隐丁多所回护，臣谨守成例。' : '稽核钱粮，不敢稍懈。'}）` : '')
  ));
  const royalPower = royalPowerScore(state);
  const livingRoyals = (state.royals ?? []).filter((r) => r.alive);
  const heir = livingRoyals.find((r) => r.isCrownPrince);
  reports.push(report('zongzheng_qing',
    `${yearWord}玉牒在册${livingRoyals.length}位：亲王${royalPower.princes}、郡王${royalPower.fiefs}、` +
    `食邑若干，宗室${getQualitativeRoyalPower(royalPower.total)}；王府本季得${formatSilver(royalPower.fiefIncome)}，` +
    `国库支禄已按食邑扣抵。圈禁${royalPower.confined}人。` +
    (extra.royalsArchive
      ? `${yearWord}天家添丁${extra.royalsArchive.births.length}人、婚配${extra.royalsArchive.marriages.length}起、薨逝${extra.royalsArchive.deaths.length}人` +
        `${extra.personage.enfeoffments ? `、册封进封${extra.personage.enfeoffments}事` : ''}。`
      : '') +
    (heir
      ? `皇太子${heir.name}东宫${heir.tutorFaction ? `师出${FACTION_META[heir.tutorFaction].name}` : '尚未择师'}，` +
        `${heir.lastRegencyTurn === state.turn ? '本季奉敕监国' : '未预监国'}。`
      : '储位尚虚，国本未安。')
  ));
  return reports;
}

/**
 * 大朝会待定夺事：
 * - 殿最年（本次考课完结、下次考课开始的那次大朝会）：固定「殿最宽严」题，其政策窗口覆盖下一次三载考课期
 * - 其它年份：从外朝事件池确定性去重轮换（近 3 年不重复），灾情/边备局势题亦入池候选，杜绝"年年问考课"。
 *
 * RNG 零漂移：保留改版前的 `chance(0.25)`（及命中时的一次 `next`）消费骨架
 * 但结果不再决定选题；选题改用 year 派生的确定性哈希，全程不额外消费主 RNG。
 */
function buildDecision(
  state: GameState,
  rng: SeededRng,
  options: { year: number; isAppraisalCourt: boolean },
): { decision: GrandCourt['decision']; eventId?: string; agendaKey: string } {
  // 瞒报灾情不进入大朝会：只有已奏报或已勘实的灾才为朝议所知，否则等于替地方泄密
  const disaster = Object.values(state.daos).find((d) => d.disaster && !d.disasterRelieved && (d.disasterReported || d.disasterVerified));
  const frontier = state.frontiers;
  const worstFrontier = (['beidi', 'xirong', 'nanman'] as const).slice().sort((a, b) => frontier[b].threatLevel - frontier[a].threatLevel)[0];
  const activeHolder = (oid: string) => {
    const id = state.centralOffices[oid as keyof typeof state.centralOffices]?.holderId;
    const off = id ? state.officials[id] : undefined;
    return off?.status === 'active' ? off : undefined;
  };
  const shangshu = activeHolder('shangshuling');
  const hubu = activeHolder('hubu');
  // 缺员只换述职/提案文案，不造实体官：尚书令由尚书左仆射代署，户部由户部侍郎代署
  const shangshuActing = shangshu ? undefined : GRAND_COURT_ACTING.shangshuling;
  const hubuActing = hubu ? undefined : GRAND_COURT_ACTING.hubu;
  const shangshuSpeaker = shangshu ? '尚书令' : '尚书左仆射';
  const shangshuNote = shangshuActing?.note ?? '';
  const actingForSeat = (seat: string) => seat === 'hanlin' ? GRAND_COURT_ACTING.hanlin_xueshi : GRAND_COURT_ACTING[seat];
  // 与吏部述职同一口径：只数地方实缺，避免"缺员尚多"与六部奏报打架；纯读取
  const localVacancies = Object.values(state.localOffices).filter((slot) => !slot.holderId).length;
  const vacancyWord = localVacancies === 0
    ? '今岁铨补粗毕，诸司无甚悬缺'
    : `今岁各处尚有缺员${localVacancies}处，铨补未竟`;
  const appraisalQuestion = localVacancies === 0
    ? '考课殿最宜从严整肃，抑或从宽安众？'
    : '考课殿最之法是否从宽，以安群臣之心？';

  // RNG 消费骨架（次数与顺序同改版前，结果不参与选题，保证零漂移）
  const wantsEvent = rng.chance(0.25);
  if (wantsEvent) rng.next();

  // 殿最年：考课后紧接的那次大朝会固定问殿最宽严，政策窗口覆盖下一次三载考课期
  if (options.isAppraisalCourt) {
    return {
      agendaKey: 'appraisal',
      decision: {
        title: '来年铨政与殿最',
        detail: `${shangshuSpeaker}奏：${vacancyWord}，${appraisalQuestion}所定宽严，自本届考课起行于下一三载之考。${shangshuNote}`,
        proposerName: shangshu?.name ?? '某官', proposerOffice: shangshu ? '尚书令' : shangshuActing?.label ?? '尚书左仆射（代署）',
        directChoices: [
          { id: 'strict', label: '严考课', hint: '吏治清明，臣下怨望' },
          { id: 'lenient', label: '从宽殿最', hint: '群臣安，吏治或弛' },
          { id: 'maintain', label: '仍旧贯', hint: '不生事端' },
        ],
        agendaSource: 'appraisal',
      },
    };
  }

  // 非殿最年：外朝事件池去重轮换（近 3 年用过的 eventId 排除，池空则放宽）；确定性哈希选题
  const recent = new Set((state.grandCourtAgendaHistory ?? []).slice(-3));
  const externalPool = DEBATE_EVENTS.filter((e) => !e.inner && !recent.has(e.id));
  const usePool = externalPool.length ? externalPool : DEBATE_EVENTS.filter((e) => !e.inner);
  type AgendaCandidate = { key: string; make: () => { decision: GrandCourt['decision']; eventId?: string } };
  const candidates: AgendaCandidate[] = usePool.map((ev) => ({
    key: ev.id,
    make: () => {
      const proposer = resolveSeat(state, ev.proposerSeat);
      const acting = proposer ? undefined : actingForSeat(String(ev.proposerSeat));
      return {
        eventId: ev.id,
        decision: {
          title: ev.title,
          detail: `[${ev.category}] ${ev.briefFull}${acting?.note ?? ''}`,
          proposerName: proposer?.name ?? (acting ? '某官' : '主管堂官'),
          proposerOffice: proposer?.officeLabel ?? acting?.label ?? '该堂官',
          directChoices: ev.choices.map((c) => ({ id: c.id, label: c.label, hint: c.hint })),
          agendaSource: ev.id,
        },
      };
    },
  }));
  // 灾荒/边备局势题也纳入轮换候选（仍按"近 3 年不重复"的 key 去重）
  if (disaster && !recent.has('disaster')) {
    candidates.push({
      key: 'disaster',
      make: () => ({
        decision: {
          title: `${disaster.name}灾情赈济`,
          detail: `${disaster.name}今岁遭${disaster.disaster}，地方请赈。户部估需银两，然国库亦须兼顾边备与俸禄。${hubuActing?.note ?? ''}`,
          proposerName: hubu?.name ?? (hubuActing ? '某官' : '户部'), proposerOffice: hubu ? '户部尚书' : hubuActing?.label ?? '户部侍郎（代署）',
          daoId: disaster.id,
          directChoices: [
            { id: 'relief_full', label: '足额拨赈', hint: '民心大振、流民归农，国库支出增加' },
            { id: 'relief_part', label: '酌量减半', hint: '兼顾国库，赈济稍薄' },
            { id: 'relief_defer', label: '令本道自救', hint: '国库不支，民心与治安或有损' },
          ],
          agendaSource: 'disaster',
        },
      }),
    });
  }
  if (frontier[worstFrontier].threatLevel >= 3 && !recent.has('frontier')) {
    candidates.push({
      key: 'frontier',
      make: () => {
        const fName = worstFrontier === 'beidi' ? '北狄' : worstFrontier === 'xirong' ? '西戎' : '南蛮';
        return {
          decision: {
            title: `${fName}边备方略`,
            detail: `${fName}近塞不靖，边将请增兵缮城。枢密院与户部就军费多寡争议未决。${shangshuNote}`,
            proposerName: shangshu?.name ?? '某官', proposerOffice: shangshu ? '尚书令' : shangshuActing?.label ?? '尚书左仆射（代署）',
            directChoices: [
              { id: 'war_prep', label: '增兵缮城', hint: '边防稳固，军费增加' },
              { id: 'market', label: '开互市羁縻', hint: '以互市和缓边患，支出较省' },
              { id: 'hold', label: '按兵不动', hint: '省费，边患或增长' },
            ],
            agendaSource: 'frontier',
          },
        };
      },
    });
  }
  if (!candidates.length) {
    return {
      agendaKey: 'general',
      decision: {
        title: '岁政总揽',
        detail: `${shangshuSpeaker}奏：${vacancyWord}。诸司循旧，无甚更张，惟圣裁是听。${shangshuNote}`,
        proposerName: shangshu?.name ?? '某官', proposerOffice: shangshu ? '尚书令' : shangshuActing?.label ?? '尚书左仆射（代署）',
        directChoices: [
          { id: 'approve_full', label: '悉如所奏', hint: '循旧贯，诸司照常' },
          { id: 'approve_reduced', label: '饬令核实', hint: '责成所司核实再奏' },
          { id: 'reject', label: '暂缓不行', hint: '留待后议' },
        ],
        agendaSource: 'general',
      },
    };
  }
  const idx = courtQaHash(options.year, 'grand-court-agenda', 'decision') % candidates.length;
  const chosen = candidates[idx] ?? candidates[0];
  const result = chosen.make();
  return { ...result, agendaKey: chosen.key };
}

/**
 * 生成某列席者对当前待定夺事的定性看法。
 * 在派系+性格基础上，叠加身份（三公/枢密/台阁/述职官）、辖区实况（灾情/边患）、与玩家忠诚
 * 使每个人回复更贴身。仅定性文案：不报精确数、不改数值、不写卷宗。
 */
function buildCourtOpinion(
  state: GameState,
  a: import('../types/game').GrandCourtAttendee,
  decisionTitle: string,
): string {
  const name = a.name;
  const faction = a.faction ?? 'imperial';
  const personality = a.personality;
  const label = a.officeLabel ?? '';
  const ref = a.refId ? state.officials[a.refId] : undefined;

  // 心腹近臣拱卫圣意、宗室持中：答话取襄赞／中立口径，不对圣意所问之政吐异议
  const imperialRole = confidantStanceFor(ref);
  if (imperialRole === 'support') {
    return `${name}奏对：关于「${decisionTitle}」，臣受国厚恩，敢不竭愚诚，拱卫圣意，唯陛下所向是从。`;
  }
  if (imperialRole === 'neutral') {
    return `${name}奏对：关于「${decisionTitle}」，臣备位宗支，不预外朝短长，唯以宗社安危为念。`;
  }

  // 1) 派系立场
  const stanceWord = faction === 'qingliu' ? '当核实情、恤民隐，不可徒事苛敛'
    : faction === 'xungui' ? '以边备军心为本，宜宽其约束、厚其赏'
    : faction === 'haoqiang' ? '乡民负担已重，兴事宜宽、勿扰生业'
    : faction === 'eunuch' ? '宜严察隐情、防奸杜渐，以安圣心'
    : '愿陛下权衡利弊，持其中道';

  // 2) 身份口吻：三公优礼不预政、枢密主兵、台阁主铨、述职官陈地方
  const isSangong = a.group === 'central' && (state.sangong ?? []).some((r) => r.officialId === a.refId);
  const identityWord = isSangong
    ? '臣备位三公，优礼不预庶政，然国本所系，敢以所见闻备顾问。'
    : /枢密|同知/.test(label)
    ? '臣掌枢筦军，敢以边计民生相参酌。'
    : /尚书|翰林|御史|宗正/.test(label)
    ? '臣备员台阁，谨按成例与舆情参议。'
    : a.group === 'audit' || a.group === 'jingji'
    ? '臣来自州县，得闻闾阎疾苦，敢以地方情实上达。'
    : '臣列朝班，谨抒管见。';

  // 3) 辖区实况：述职/京畿官带本地灾情或边患
  let localeWord = '';
  const daoId = a.daoId;
  if (daoId) {
    const dao = state.daos[daoId as keyof typeof state.daos];
    if (dao?.disaster && !dao.disasterRelieved) {
      localeWord = `臣所部${dao.name}今岁遭${dao.disaster}，民力未复`;
    } else if (dao?.isFrontier) {
      localeWord = `臣所部${dao.name}` + (state.campaigns?.some((c) => c.daoId === daoId) ? '正在交兵，转输供亿尤须体恤' : '逼邻边圉，守备不可稍弛');
    }
  }
  if (localeWord) localeWord = `${localeWord}。${stanceWord}`;
  else localeWord = stanceWord;

  // 4) 忠诚口吻（定性，不给数值）
  const loyalty = ref?.loyalty;
  const loyaltyWord = loyalty === undefined ? ''
    : loyalty >= 75 ? '臣受国厚恩，敢不竭愚诚。'
    : loyalty <= 40 ? '臣虽备位，心有未安，敢吐所疑。'
    : '';

  // 5) 性格语气
  const tone = personality === 'strong' || personality === 'upright'
    ? '臣敢直言，无所回挠。'
    : personality === 'weak' ? '臣愚，愿从众议。'
    : personality === 'adaptable' ? '臣且观其势，徐徐图之。'
    : personality === 'greedy' ? '臣窃计财用出入，务求省费。'
    : '臣谨据实陈愚见。';

  return `${name}奏对：关于「${decisionTitle}」，${identityWord}臣以为${localeWord}。${loyaltyWord}${tone}`;
}

/** 朝班公问六题：玩家先选题再点官员，答案按题折叠对照 */
export const COURT_QUESTIONS: { id: CourtQuestionId; label: string; hint: string }[] = [
  { id: 'decision',  label: '问本议', hint: '当前待定夺事，各人支持哪一边' },
  { id: 'treasury',  label: '问财赋', hint: '国库盈虚、加征或节用' },
  { id: 'grain',     label: '问仓廪', hint: '存粮增减、转运与赈济压力' },
  { id: 'war',       label: '问兵事', hint: '出征胜败、边患与补给' },
  { id: 'disaster',  label: '问灾赈', hint: '灾异勘实与赈济' },
  { id: 'personnel', label: '问铨政', hint: '缺员、考课宽严与黜陟' },
];

/** 年度总奏与朝班公问共用同一口径，避免两份奏报数字打架（纯读取） */
function annualSummaryLines(state: GameState, year: number, led: AnnualLedger) {
  const incomeSum = led.income.reduce((s, x) => s + x.amount, 0);
  const expenseSum = cashExpenseSum(led);
  const balance = incomeSum - expenseSum;
  const foldSilver = grainFoldSilver(led);
  const yearWord = year < state.year ? '去岁' : '今岁';
  const formatGrain = (n: number) => Math.round(n).toLocaleString();
  const financeLine = `${yearWord}国库收银${formatSilver(incomeSum)}、支银${formatSilver(expenseSum)}，相抵${balance >= 0 ? `结余${formatSilver(balance)}` : `赤字${formatSilver(-balance)}`}` +
    (foldSilver > 0 ? `；另本色禄米折银${formatSilver(foldSilver)}自仓廪支给，不入现银出纳` : '');
  const grainStart = led.grainStart;
  const grainEnd = led.grainEnd;
  const grainLine = grainStart === undefined || grainEnd === undefined
    ? '仓廪旧档未载增减，臣等未敢臆度'
    : (() => {
        const delta = grainEnd - grainStart;
        const deltaWord = delta === 0
          ? '与岁初持平'
          : delta > 0 ? `较岁初增${formatGrain(delta)}石` : `较岁初减${formatGrain(-delta)}石`;
        return `仓廪${deltaWord}，现储${formatGrain(grainEnd)}石`;
      })();
  const warStats = annualWarStats(state, year);
  const warLine = warStats.events.length === 0
    ? '军事诸路无大战事'
    : `军事出征${warStats.campaigns}次，大捷${warStats.victories}、失利${warStats.defeats}`;
  const disasterStats = annualDisasterStats(state, year);
  const disasterLine = disasterStats.total === 0
    ? '灾异各道无奏报'
    : `灾异据报${disasterStats.known}起，勘实${disasterStats.verified}起，已赈${disasterStats.relieved}起`;
  const vacancies = Object.values(state.localOffices).filter((slot) => !slot.holderId).length;
  const extra = annualExtraStats(state, year);
  const agenda = extra.agenda;
  const agendaLine = agenda.total === 0
    ? `${yearWord}未有钦定岁务课报`
    : `岁务钦定${agenda.total}项，冬终超额${agenda.excellent}、如式${agenda.normal}、失举${agenda.failed}` +
      `${agenda.goodEnvoy || agenda.badEnvoy ? `，差遣使得力称职${agenda.goodEnvoy}、勉强偾事${agenda.badEnvoy}` : ''}`;
  const trendWord = (d: number) => d > 5 ? '见长' : d > 0 ? '略增' : d < -5 ? '见衰' : d < 0 ? '略减' : '如旧';
  const factionLine = extra.factions.length
    ? `朝局：${[...extra.factions].sort((a, b) => Math.abs(b.powerDelta) - Math.abs(a.powerDelta)).slice(0, 2).map((f) => `${f.name}势力${trendWord(f.powerDelta)}、圣眷${trendWord(f.favorDelta)}`).join('；')}`
    : '';
  return { incomeSum, expenseSum, balance, financeLine, grainLine, warLine, disasterLine, warStats, disasterStats, vacancies, agendaLine, factionLine };
}

/** 确定性哈希：同一场同一人同一题结果稳定，不消费主 rngSeed */
function courtQaHash(year: number, key: string, questionId: CourtQuestionId): number {
  const text = `${year}|${key}|${questionId}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100;
}

type QaAccess = CourtQaEntry['access'];
type QaScope = CourtQaEntry['scope'];
type Attendee = import('../types/game').GrandCourtAttendee;

/** 职权边界：谁能知道什么。不预闻者绝不带出未掌握的实情 */
function attendeeAccess(state: GameState, a: Attendee, qid: CourtQuestionId): { scope: QaScope; access: QaAccess } {
  const oid = a.officeId ?? '';
  const isSangong = a.group === 'central' && (state.sangong ?? []).some((r) => r.officialId === a.refId);
  if (isSangong) return { scope: '朝仪', access: qid === 'decision' ? '闻见' : '不预闻' };
  // 本议是朝堂风向题：无论职权均可表态，只按本道/全国区分范围
  if (qid === 'decision') {
    return (a.group === 'jingji' || a.group === 'audit')
      ? { scope: '本道', access: '闻见' }
      : { scope: '全国', access: '闻见' };
  }
  if (a.group === 'jingji' || a.group === 'audit') {
    return (qid === 'disaster' || qid === 'war') && a.daoId
      ? { scope: '本道', access: '闻见' }
      : { scope: '本道', access: '不预闻' };
  }
  if (oid === 'shangshuling' || oid === 'zhongshuling' || oid === 'shizhong') {
    return { scope: '全国', access: qid === 'personnel' ? '据册' : '闻见' };
  }
  if (oid === 'libu_personnel') {
    if (qid === 'personnel') return { scope: '本职', access: '亲掌' };
    if (qid === 'treasury' || qid === 'grain') return { scope: '全国', access: '闻见' };
    return { scope: '全国', access: '不预闻' };
  }
  if (oid === 'hubu') {
    if (qid === 'treasury') return { scope: '本职', access: '亲掌' };
    if (qid === 'grain' || qid === 'disaster') return { scope: '全国', access: '据册' };
    if (qid === 'war') return { scope: '全国', access: '闻见' };
    return { scope: '全国', access: '不预闻' };
  }
  if (oid === 'dasinong_qing') {
    if (qid === 'grain' || qid === 'disaster') return { scope: '本职', access: '亲掌' };
    if (qid === 'treasury') return { scope: '全国', access: '据册' };
    return { scope: '全国', access: '不预闻' };
  }
  if (oid === 'shumishi' || oid === 'shumi_fushi' || oid === 'bingbu' || oid === 'dianqiansi' || /枢密|都指挥|殿前/.test(a.officeLabel)) {
    if (qid === 'war') return { scope: '本职', access: '亲掌' };
    if (qid === 'treasury' || qid === 'grain') return { scope: '全国', access: '闻见' };
    return { scope: '全国', access: '不预闻' };
  }
  return { scope: '全国', access: '不预闻' };
}

/** 身份口吻：决定谁以什么资格开口 */
function courtQaIdentity(state: GameState, a: Attendee): string {
  const label = a.officeLabel ?? '';
  const isSangong = a.group === 'central' && (state.sangong ?? []).some((r) => r.officialId === a.refId);
  if (isSangong) return '臣备位三公，优礼不预庶政';
  if (/枢密|都指挥|殿前/.test(label)) return '臣掌枢筦';
  if (/吏部/.test(label)) return '臣掌铨政';
  if (/户部/.test(label)) return '臣掌度支';
  if (/司农/.test(label)) return '臣掌常平仓庾';
  if (/兵部/.test(label)) return '臣掌兵籍粮饷';
  if (a.group === 'jingji' || a.group === 'audit') return '臣来自州县';
  if (/尚书|翰林|御史|宗正|中书|侍中/.test(label)) return '臣备员台阁';
  return '臣列朝班';
}

/** 派系偏好：多数随本派取向，少数按确定性哈希自选，避免人人同口 */
const QA_STANCE_PREFERENCE: Record<CourtQuestionId, Partial<Record<FactionId, 0 | 1 | 2>>> = {
  decision: {},
  treasury: { qingliu: 0, xungui: 1, haoqiang: 2, eunuch: 0, shijia: 2 },
  grain: { qingliu: 0, xungui: 1, haoqiang: 2, eunuch: 0 },
  war: { qingliu: 2, xungui: 0, haoqiang: 2, eunuch: 1 },
  disaster: { qingliu: 0, xungui: 1, haoqiang: 2, eunuch: 0 },
  personnel: { qingliu: 0, xungui: 1, haoqiang: 2, eunuch: 0 },
};

/** 三档立场措辞：0 积极整顿 / 1 宽缓节用 / 2 持重折中 */
const QA_STANCE_WORDS: Record<CourtQuestionId, [string, string, string]> = {
  decision: ['臣请从长计议，务求实利。', '臣请宽其约束，以安众心。', '臣请持重勿动，徐观其势。'],
  treasury: ['臣请清丈田亩、严稽隐漏，以广税源而纾加派。', '臣请量入为出、节用养兵，勿轻言加征。', '臣请核实出入而后议损益，不遽更张。'],
  grain: ['臣请广籴常平、预为转运，以备赈济。', '臣请省转运之繁、就近支给，以纾民力。', '臣请按岁计盈虚，徐图积贮。'],
  war: ['臣请增兵扼要、厚赏边将，勿使敌窥我隙。', '臣请通互市、缓师旅，以财帛羁縻之。', '臣请按兵固守、严斥候以待其变。'],
  disaster: ['臣请足赈，先勘实而后发，勿使饥民流散。', '臣请赈恤减半、以工代赈，官民相济。', '臣请令本道自救，朝廷量为补助。'],
  personnel: ['臣请从严殿最，黜庸擢能，以肃吏治。', '臣请从宽殿最，安众心而徐图整饬。', '臣请分别殿最，不为一概之论。'],
};

/** 待定夺事归入哪一题材，使"问本议"也能给出明确倾向 */
function qaDecisionTopic(title: string): CourtQuestionId {
  if (/铨政|殿最|考课|黜陟|缺员/.test(title)) return 'personnel';
  if (/灾|赈|饥|荒/.test(title)) return 'disaster';
  if (/边|兵|战|狄|戎|蛮|寇|征/.test(title)) return 'war';
  if (/财|赋|税|银|加征|度支/.test(title)) return 'treasury';
  if (/粮|仓|转运|漕/.test(title)) return 'grain';
  return 'decision';
}

/** 生成全朝班六题公问：纯字符串、不写卷宗，旧档缺字段时回退 opinions */
export function buildCourtQa(
  state: GameState,
  attendees: Attendee[],
  decision: GrandCourt['decision'],
  year: number,
  led: AnnualLedger,
): Record<string, CourtQaEntry> {
  const lines = annualSummaryLines(state, year, led);
  const topic = qaDecisionTopic(decision.title);
  const result: Record<string, CourtQaEntry> = {};
  attendees.forEach((a) => {
    const attendeeKey = `${a.name}_${a.group}`;
    const ref = a.refId ? state.officials[a.refId] : undefined;
    COURT_QUESTIONS.forEach((q) => {
      const { scope, access } = attendeeAccess(state, a, q.id);
      const h = courtQaHash(year, attendeeKey, q.id);
      const faction = a.faction ?? 'imperial';
      const preferred = QA_STANCE_PREFERENCE[q.id][faction];
      let pick = preferred !== undefined && ((h >> 3) % 10) < 6 ? preferred : (h >> 2) % 3;
      if (a.personality === 'adaptable' || a.personality === 'weak') pick = 2;
      // 心腹近臣恒拱卫圣意，宗室持中不投反对
      const imperialRole = confidantStanceFor(ref);
      if (imperialRole === 'support') pick = 0;
      else if (imperialRole === 'neutral') pick = 2;
      let effAccess = access;
      if (ref?.loyalty !== undefined && ref.loyalty <= 40 && h >= 65 && !imperialRole) effAccess = '套话';
      const stance: CourtQaEntry['stance'] = imperialRole === 'support' ? 'support'
        : imperialRole === 'neutral' ? 'neutral'
        : effAccess === '套话' ? 'evasive' : pick === 0 ? 'support' : pick === 1 ? 'oppose' : 'neutral';
      const reliability: CourtQaEntry['reliability'] = effAccess === '套话' ? '套话'
        : effAccess === '亲掌' || effAccess === '据册' ? '确凿'
        : effAccess === '闻见' ? '风闻' : '未确';
      const words = q.id === 'decision' ? QA_STANCE_WORDS[topic] : QA_STANCE_WORDS[q.id];
      let body: string;
      if (effAccess === '套话') {
        body = '臣备员朝列，唯陛下圣明裁断，臣敢不奉行。';
      } else if (effAccess === '不预闻') {
        if (q.id === 'disaster' || q.id === 'war') {
          const dao = a.daoId ? state.daos[a.daoId as keyof typeof state.daos] : undefined;
          const localWord = dao?.disaster
            ? `臣所部${dao.name}今岁遭${dao.disaster}，民力未复，此臣所亲见；`
            : dao?.isFrontier
              ? `臣所部${dao.name}逼邻边圉，守备不敢稍弛，此臣所亲见；`
              : '';
          body = `${localWord}${q.id === 'disaster' ? '各道赈济总数' : '军中实情'}，臣不预闻，不敢以风闻渎听。`;
        } else {
          const topicWord = q.id === 'treasury' ? '国库盈虚' : q.id === 'grain' ? '仓廪积数'
            : q.id === 'personnel' ? '铨政黜陟' : '此事细末';
          body = `${topicWord}，臣不预闻，不敢妄对。`;
        }
      } else {
        const known = effAccess === '亲掌' || effAccess === '据册';
        const facts: string[] = [];
        if (known) {
          if (q.id === 'treasury') facts.push(lines.financeLine);
          if (q.id === 'grain') facts.push(lines.grainLine);
          if (q.id === 'war') facts.push(lines.warLine);
          if (q.id === 'disaster') facts.push(lines.disasterLine);
          if (q.id === 'personnel') facts.push(`各处缺员${lines.vacancies}处`);
          if (q.id === 'decision') {
            if (topic === 'treasury') facts.push(lines.financeLine);
            if (topic === 'grain') facts.push(lines.grainLine);
            if (topic === 'war') facts.push(lines.warLine);
            if (topic === 'disaster') facts.push(lines.disasterLine);
            if (topic === 'personnel') facts.push(`各处缺员${lines.vacancies}处`);
          }
        }
        const factWord = facts.length ? `${facts.join('；')}。` : '';
        const prefix = q.id === 'decision' ? `关于「${decision.title}」，` : '';
        const stanceWord = imperialRole === 'support' ? '臣受国厚恩，敢不竭愚诚，拱卫圣意，唯陛下所向是从。'
          : imperialRole === 'neutral' ? '臣备位宗支，不预外朝短长，唯以宗社安危为念。' : words[pick];
        body = `${prefix}${courtQaIdentity(state, a)}，${factWord}${stanceWord}`;
      }
      result[`${attendeeKey}:${q.id}`] = {
        questionId: q.id, attendeeKey, scope,
        access: effAccess, stance, reliability, text: `${a.name}奏：${body}`,
      };
    });
  });
  return result;
}

/** 生成年末大朝会 */
export function buildGrandCourt(
  state: GameState,
  rng: SeededRng,
  options?: { year?: number; ledger?: AnnualLedger },
): GrandCourt | null {
  // 春季大朝会总结上一年度：显式传入上一年份与归档账，避免读到新年度的空账
  const year = options?.year ?? state.year;
  if (state.grandCourtYears?.includes(year)) return null;
  // 年度账须与总结年份一致，否则大朝会实绩（工程/钱粮台账）会串到别的年份
  const fallbackLedger: AnnualLedger = { year, income: [], expense: [], taxBaseStart: currentTaxBase(state), taxBaseEnd: currentTaxBase(state) };
  const supplied = options?.ledger ?? state.annualLedger;
  const led = supplied?.year === year ? supplied : fallbackLedger;
  const reports = buildGrandCourtReports(state, led);
  // 殿最年判定：考课在 turn - lastAppraisalTurn >= 12 的冬季触发并即时写 lastAppraisalTurn
  // 紧随其后的春季大朝会即"本次考课完结、下次考课开始"那次，差值恒为 1（跨季 1 季）。
  const isAppraisalCourt = state.turn - state.lastAppraisalTurn === 1;
  const { decision, eventId, agendaKey } = buildDecision(state, rng, { year, isAppraisalCourt });
  const shangshuId = state.centralOffices.shangshuling?.holderId;
  const shangshuCandidate = shangshuId ? state.officials[shangshuId] : undefined;
  const shangshu = shangshuCandidate?.status === 'active' ? shangshuCandidate : undefined;
  const shangshuActing = shangshu ? undefined : GRAND_COURT_ACTING.shangshuling;
  const lines = annualSummaryLines(state, year, led);
  const summary = `${shangshu?.name ?? shangshuActing?.label ?? '尚书令'}伏奏：${lines.financeLine}；${lines.grainLine}；${lines.warLine}；${lines.disasterLine}；铨政各处缺员${lines.vacancies}处；${lines.agendaLine}${lines.factionLine ? `；${lines.factionLine}` : ''}。` +
    `刑狱、工役各具六部奏牍。来年之计，一在清丈田亩以广税源，二在饬边备以固封疆，三在慎刑狱以安黎庶。臣等谨当恪恭职守，以副圣望。${shangshuActing?.note ?? ''}`;

  // 朝堂列席：中央官 + 三公（在任荣誉列席）+ 京畿道文武 + 京兆府知府钤辖 + 本季述职官
  type Att = import('../types/game').GrandCourtAttendee;
  const attendees: Att[] = [];
  Object.values(state.centralOffices).forEach((slot) => {
    const off = slot.holderId ? state.officials[slot.holderId] : undefined;
    // 内侍四职与提举皇城司属内廷，不上宣政殿外朝；殿前司/宗正寺卿仍照常列席
    if (off && off.status === 'active' && !EXTERNAL_COURT_EXCLUDED_OFFICE_IDS.has(off.officeId ?? '')) {
      attendees.push({ name: off.name, officeLabel: displayOfficialLabel(state, off), officeId: off.officeId ?? undefined, group: 'central', refId: off.id, faction: off.faction, personality: off.personality });
    }
  });
  (state.sangong ?? []).filter((r) => !r.restoredTurn).forEach((r) => {
    attendees.push({ name: r.name, officeLabel: r.title, honoraryTitle: r.title, group: 'central', refId: r.officialId, faction: r.faction, personality: state.officials[r.officialId]?.personality });
  });
  const jj = state.daos.jingji;
  if (jj) {
    const civil = state.localOffices[jj.civilOfficeId]?.holderId;
    const mil = state.localOffices[jj.militaryOfficeId]?.holderId;
    const transport = jj.transportOfficeId ? state.localOffices[jj.transportOfficeId]?.holderId : undefined;
    [civil, mil, transport].forEach((hid) => {
      const off = hid ? state.officials[hid] : undefined;
      if (off) attendees.push({ name: off.name, officeLabel: displayOfficialLabel(state, off), officeId: off.officeId ?? undefined, group: 'jingji', refId: off.id, faction: off.faction, personality: off.personality, daoId: 'jingji' });
    });
  }
  // 京兆府知府、钤辖（常驻京兆府，参与大朝会）
  const jzGov = state.localOffices['pf:pf_jingzhao:gov']?.holderId;
  const jzMil = state.localOffices['pf:pf_jingzhao:mil']?.holderId;
  [jzGov, jzMil].forEach((hid) => {
    const off = hid ? state.officials[hid] : undefined;
    if (off) attendees.push({ name: off.name, officeLabel: displayOfficialLabel(state, off), officeId: off.officeId ?? undefined, group: 'jingji', refId: off.id, faction: off.faction, personality: off.personality, daoId: 'jingji' });
  });
  (state.currentAudits ?? []).forEach((a) => {
    const off = state.officials[a.officialId];
    attendees.push({
      name: a.officialName, officeLabel: a.officeLabel, countyType: a.countyType, group: 'audit',
      refId: a.stableKey ?? a.officialId, faction: off?.faction ?? 'imperial', personality: off?.personality, daoId: a.daoId,
    });
  });

  // 询问意见：旧档回退用的定性看法（新档以 courtQa 六题为准）
  const opinions: Record<string, string> = {};
  attendees.forEach((a) => {
    const key = `${a.name}_${a.group}`;
    opinions[key] = buildCourtOpinion(state, a, decision.title);
  });
  // 朝班公问六题：职权矩阵 + 派系立场，仅口头意见，不改数值不写卷宗
  const courtQa = buildCourtQa(state, attendees, decision, year, led);

  // 辖区相关优先奏事：灾情/边患道恰有述职官在京，则其优先陈情
  const regionalReports: { key: string; name: string; officeLabel: string; text: string }[] = [];
  const focusDao = (decision.title.includes('灾') ? Object.values(state.daos).find((d) => d.disaster && !d.disasterRelieved) : undefined)
    ?? (decision.title.includes('边') || decision.title.includes('狄') || decision.title.includes('戎') || decision.title.includes('蛮')
      ? Object.values(state.daos).find((d) => d.isFrontier) : undefined);
  if (focusDao) {
    (state.currentAudits ?? []).filter((a) => a.daoId === focusDao.id).slice(0, 2).forEach((a) => {
      regionalReports.push({
        key: `rr_${a.stableKey ?? a.officialId}`, name: a.officialName, officeLabel: a.officeLabel,
        text: `${a.officialName}奏：臣所辖${focusDao.name}正在圣虑所及之地。${focusDao.disaster ? `今岁遭${focusDao.disaster}，田亩受损、流民未复，臣请朝廷先发赈恤、核实灾分。` : '边情未靖，臣请朝廷早定方略、厚恤边民，勿使边民生心。'}`,
      });
    });
  }

  // 议题去重历史：只保留最近 3 条（buildDecision 取 slice(-3) 排除），旧档缺省自动补全
  state.grandCourtAgendaHistory = [...(state.grandCourtAgendaHistory ?? []), agendaKey].slice(-3);
  return {
    id: `court_${year}`, year, turn: state.turn, reports, decision, summary, attendees,
    opinions, askedIds: [], courtQa, regionalReports, eventId, agendaKey,
    nationalDebate: buildNationalDebate(state), resolved: false,
  };
}

/** 每季常驻廷议：从 200 事件池按权重抽一件（兼容大朝会单件路径） */
export function buildStandingDebate(state: GameState, rng: SeededRng): CourtDebate | null {
  const event = pickDebateEvent(state, rng);
  if (!event) return null;
  return buildEventDebate(state, event);
}

/**
 * 春夏秋常驻廷议：每季抽 1~3 件（用户设定，全年 4~10 件以消耗 200 条池）。
 * 大朝会当季（冬）不调用，由大朝会自带的 1 件事件承担。
 * 返回全部可生成的廷议（无人可列席的事件会被 buildEventDebate 过滤掉）。
 */
export function buildStandingDebates(state: GameState, rng: SeededRng, count: number): CourtDebate[] {
  const events = pickDebateEvents(state, rng, count);
  const out: CourtDebate[] = [];
  for (const ev of events) {
    const debate = buildEventDebate(state, ev);
    if (debate) out.push(debate);
  }
  return out;
}

/** 降旨宣召地方官（本季），下季到京 */
export function orderAudienceAction(prevState: GameState, stableKey: string, name: string, officeLabel: string, daoId: DaoId, daoName: string, countyType?: '县' | '寨' | '堡'): GameState {
  const state = prevState;
  if (!state.summonedAudiences) state.summonedAudiences = [];
  if (state.summonedAudiences.some((a) => a.stableKey === stableKey && a.arriveTurn > state.turn)) return state;
  state.summonedAudiences.push({
    stableKey, name, officeLabel, daoId, daoName,
    orderedTurn: state.turn, arriveTurn: state.turn + 1, countyType,
  });
  state.toastMessage = `已降旨宣召${name}进京面圣，下季抵京，届时可于澄闻殿召见。`;
  return state;
}

/** 季末推进：把到京的宣召转为可召见提示；返回到京名单 */
export function processAudienceArrivals(state: GameState): AudienceSummon[] {
  const arrived = (state.summonedAudiences ?? []).filter((a) => a.arriveTurn === state.turn && a.arriveTurn > a.orderedTurn);
  return arrived;
}

