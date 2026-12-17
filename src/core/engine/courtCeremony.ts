/**
 * 朝仪系统（2026-11-21 新增）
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
import { CENTRAL_OFFICES, FACTION_META, getQualitativeRoyalPower } from '../data/staticData';
import { pickDebateEvent, pickDebateEvents, buildEventDebate, DEBATE_EVENTS, getDebateEvent, resolveSeat } from './debateEvents';
import { buildNationalDebate } from './nationalPolicy';
import { P2_FLAGS } from './p2Modifiers';
import { displayOfficialLabel } from './officeLabel';
import { EXTERNAL_COURT_EXCLUDED_EUNUCH_IDS } from './directAppointmentOffices';
import type { DebateEventDef } from './debateEvents';

/** 确保年度账存在，并写入本季收入/支出（由 advanceSeason 结算后调用） */
export interface LedgerExpenseParts {
  military: number;          // 军饷粮饷（三军朝廷承担部分）
  officialSalary: number;    // 官员俸禄（折色现银）
  salaryGrainSilver: number; // 禄米折俸（本色禄米按 3 石=1 两折银呈现，非现金支出）
  sanshiSalary: number;      // 三师荣养（国库现银）
  adminMisc: number;         // 行政杂费
  royalStipend: number;      // 宗室俸禄
  bonus: number;             // 绩优加俸
  campaign: number;          // 远征追加补给
  retirementPension?: number; // v2.5 致仕半俸养老支出（旧档缺省）
  reserveStipend?: number;    // v2.5 候缺廪给（候补三成薄俸，旧档缺省）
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
    // v2.1 账本单列：现银支出分项 + 禄米折俸（折算值，供占比呈现）
    const e = parts.expenseParts;
    addPart(led.expense, '官员俸禄', e.officialSalary);
    addPart(led.expense, '禄米折俸', e.salaryGrainSilver);
    addPart(led.expense, '三师荣养', e.sanshiSalary);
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
 * v2.2.2 现金口径支出合计：账本里「禄米折俸」是按 3 石=1 两折算的呈现值，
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
 * 跨年归档账本：冬季结算完成后调用。旧账原样留档供春季大朝会读完整四季，
 * 新账从下一年度起重新累积，税基起点取归档时的实际值。
 */
export function archiveAnnualLedger(state: GameState, nextYear: number): void {
  if (state.annualLedger) state.lastAnnualLedger = state.annualLedger;
  const base = currentTaxBase(state);
  state.annualLedger = { year: nextYear, income: [], expense: [], taxBaseStart: base, taxBaseEnd: base, grainStart: state.grain, grainEnd: state.grain };
}

/**
 * 历代年度总录归档：跨年时在 archiveAnnualLedger 之前调用。
 * 不只留上一年的财赋账，而是将每年的官员出入、派系消长、皇嗣宗室变动与编年大事一并留档，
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
      // P2-④ 归档定性来源；开关关闭时留 undefined，不写入新字段
      ...(P2_FLAGS.stanceTrend ? { stanceTrend: f.stanceTrend ?? 0 } : {}),
    };
  });

  const bornThisYear = (state.royals ?? []).filter(
    (r) => r.birthTurn !== undefined && r.birthTurn >= startTurn && r.birthTurn <= endTurn
  ).map((r) => `${r.name}（${r.relation}）`);

  const record: AnnualRecord = {
    year,
    ledger,
    personnel: {
      appointments: pick(/授|拜|除授|补授|擢|任命|荐授|起复/),
      deaths: pick(/薨|病故|卒|殁/),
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

/** 六部/尚书令年度述职文案（按职权取真实账目，数据来自 annualLedger 与 state） */
function buildGrandCourtReports(state: GameState, led: AnnualLedger): GrandCourt['reports'] {
  const offName = (oid: string) => {
    const slot = state.centralOffices[oid as keyof typeof state.centralOffices];
    const id = slot?.holderId;
    return id ? state.officials[id] : undefined;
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
    return { officeId: oid, name: off?.name ?? '（空缺）', officeLabel: label(oid), text: `${off?.name ?? '某官'}谨对：${text}` };
  };

  const reports: GrandCourt['reports'][number][] = [];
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
  // 户部并报上年灾情：数据取灾情年度台账，含档位、奏报/瞒报、勘实与赈济
  const disasterStats = annualDisasterStats(state, led.year);
  const yearWord = led.year < state.year ? '去岁' : '今岁';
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
    `${yearWord}榷课${instantDeeds('commercial_tax').length}季、据实查抄${instantDeeds('confiscate_corruption').length}案。` +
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
    `京畿禁军${capitalDaoTroops.toLocaleString()}、殿前司禁军${guardTroops.toLocaleString()}。城防坚厚者${Object.values(state.daos).filter((d) => d.fortification >= 78).length}道，` +
    `军饷${formatSilver((led.expense.find((x) => x.label === '军饷粮饷') ?? led.expense.find((x) => x.label === '军饷与行政'))?.amount ?? 0)}按籍支给。` +
    (bingbu?.faction === 'xungui' ? '臣请益兵备、实边伍。' : '兵贵精不贵多，臣请以训练为先。')
  ));
  // 枢密使报战事：读上一年度军务台账；枢密使缺员时由同知枢密院事代署
  const shumishiOff = offName('shumishi');
  const fushiOff = offName('shumi_fushi');
  const warReporter = shumishiOff ?? fushiOff;
  const warStats = annualWarStats(state, led.year);
  const { events: warEvents, campaigns, victories, defeats, settlement, threatUp, threatDown } = warStats;
  const newAttached = Object.values(state.prefectures).filter((p) => p.isNewTerritory).length;
  const populationLines = (['beidi', 'xirong', 'nanman'] as const)
    .map((fid) => populationTrendLine(state, fid)).join('；');
  const populationReport = `塞外生齿：${populationLines}。`;
  const warLine = warEvents.length === 0
    ? `${yearWord}诸路无大战事，边备以守为主。${newAttached ? `新附之州县${newAttached}处，抚辑未遑。` : ''}${populationReport}`
    : `${yearWord}出征${campaigns}次，大捷${victories}、失利${defeats}；克地处置${settlement}处，新附州县${newAttached}处，边患升级${threatUp}起、弭平${threatDown}起。${populationReport}`;
  const warReportLabel = shumishiOff ? 'shumishi' : 'shumi_fushi';
  reports.push({
    officeId: warReportLabel,
    name: warReporter?.name ?? '（空缺）',
    officeLabel: shumishiOff ? label('shumishi') : `${label('shumi_fushi')}（代署）`,
    text: `${warReporter?.name ?? '某官'}谨对：${warLine}${warReporter ? '' : '（枢密使缺员，臣暂署院事。）'}`,
  });
  const ritual = getRitualPolicy(state);
  const ritualDeeds = yearCulture.filter((d) => d.action === 'ritual_policy');
  reports.push(report('libu_rites',
    `${yearWord}祭祀规格${ritual.sacrifice}、朝会仪轨${ritual.courtRitual}、服色车舆${ritual.dressCode}，` +
    `更定礼制${ritualDeeds.length}次；崇元庙岁时致祭、册封赐名如仪，宗室安宁。士林风向：${scholarMoodLabel(state)}。`
  ));
  const classicsDone = cultureDone('publish_classics');
  const schoolsDone = cultureDone('found_school');
  const historyDone = cultureDone('compile_history');
  reports.push(report('hanlin_xueshi',
    `${yearWord}刊经史颁学告成${classicsDone.length}处（${deedSummary(classicsDone)}），` +
    `兴州县学告成${schoolsDone.length}处（${deedSummary(schoolsDone)}），` +
    `修国史实录${historyDone.length}部。诸事据实录奏报，士林风向：${scholarMoodLabel(state)}。`
  ));
  const xingbu = offName('xingbu');
  reports.push(report('xingbu',
    `去岁刑狱以州县速审为主，重案会审${Math.round(Object.values(state.counties).length * 0.3)}宗。律令持平，民少冤滥。` +
    (xingbu?.faction === 'qingliu' ? '臣愿陛下慎刑恤狱。' : '乱世用重典，臣请严惩奸宄。')
  ));
  const waterDone = doneDeeds('water_works');
  const fortDone = doneDeeds('fortify_border');
  reports.push(report('gongbu',
    `${yearWord}水利屯田告成${waterDone.length}处（${deedSummary(waterDone)}），城防马场修缮告成${fortDone.length}处（${deedSummary(fortDone)}）；` +
    `今各道城防坚厚者${Object.values(state.daos).filter((d) => d.fortification >= 78).length}道，余道缮治未竟。工费皆由司农寺核发。`
  ));
  const sinong = offName('dasinong_qing');
  const surveyDone = doneDeeds('land_survey');
  // 2026-12-10：编审改跨季工程，只以竣工为准；兼容旧档中尚存的即时台账。
  const registrationDone = [...doneDeeds('register_population'), ...instantDeeds('register_population')];
  reports.push(report('dasinong_qing',
    `${yearWord}清丈告成${surveyDone.length}道（${deedSummary(surveyDone)}），编审人丁告成${registrationDone.length}道（${deedSummary(registrationDone)}），` +
    `招抚流民${instantDeeds('settle_refugees').length}道、奉旨开仓赈济${instantDeeds('relieve_disaster').length}道。` +
    `常平仓出入按册核发，臣不敢稍逾。` +
    (sinong ? `（寺卿由${FACTION_META[sinong.faction].name}掌，${sinong.faction === 'shijia' || sinong.faction === 'haoqiang' ? '隐田隐丁多所回护，臣谨守成例。' : '稽核钱粮，不敢稍懈。'}）` : '（寺卿缺员，钱粮诸务暂由六部代署。）')
  ));
  const royalPower = royalPowerScore(state);
  const livingRoyals = (state.royals ?? []).filter((r) => r.alive);
  const heir = livingRoyals.find((r) => r.isCrownPrince);
  reports.push(report('zongzheng_qing',
    `${yearWord}玉牒在册${livingRoyals.length}位：亲王${royalPower.princes}、郡王${royalPower.fiefs}、` +
    `食邑若干，宗室${getQualitativeRoyalPower(royalPower.total)}；王府本季得${formatSilver(royalPower.fiefIncome)}，` +
    `国库支禄已按食邑扣抵。圈禁${royalPower.confined}人。` +
    (heir
      ? `皇太子${heir.name}东宫${heir.tutorFaction ? `师出${FACTION_META[heir.tutorFaction].name}` : '尚未择师'}，` +
        `${heir.lastRegencyTurn === state.turn ? '本季奉敕监国' : '未预监国'}。`
      : '储位尚虚，国本未安。')
  ));
  return reports;
}

/**
 * 大朝会待定夺事（v2.2 重构）：
 * - 殿最年（本次考课完结、下次考课开始的那次大朝会）：固定「殿最宽严」题，其政策窗口覆盖下一次三载考课期；
 * - 其它年份：从外朝事件池确定性去重轮换（近 3 年不重复），灾情/边备局势题亦入池候选，杜绝"年年问考课"。
 *
 * RNG 零漂移：保留改版前的 `chance(0.25)`（及命中时的一次 `next()`）消费骨架，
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
  const shangshu = state.centralOffices.shangshuling?.holderId ? state.officials[state.centralOffices.shangshuling.holderId] : undefined;
  const hubu = state.centralOffices.hubu?.holderId ? state.officials[state.centralOffices.hubu.holderId] : undefined;
  // 与吏部述职同一口径：只数地方实缺，避免"缺员尚多"与六部奏报打架；纯读取，不消费 RNG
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
        detail: `尚书令奏：${vacancyWord}，${appraisalQuestion}所定宽严，自本届考课起行于下一三载之考。`,
        proposerName: shangshu?.name ?? '尚书令', proposerOffice: '尚书令',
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
      return {
        eventId: ev.id,
        decision: {
          title: ev.title,
          detail: `[${ev.category}] ${ev.briefFull}`,
          proposerName: proposer?.name ?? '主管堂官',
          proposerOffice: proposer?.officeLabel ?? '该堂官',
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
          detail: `${disaster.name}今岁遭${disaster.disaster}，地方请赈。户部估需银两，然国库亦须兼顾边备与俸禄。`,
          proposerName: hubu?.name ?? '户部', proposerOffice: '户部尚书',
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
            detail: `${fName}近塞不靖，边将请增兵缮城。枢密院与户部就军费多寡争议未决。`,
            proposerName: shangshu?.name ?? '尚书令', proposerOffice: '尚书令',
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
        detail: `尚书令奏：${vacancyWord}。诸司循旧，无甚更张，惟圣裁是听。`,
        proposerName: shangshu?.name ?? '尚书令', proposerOffice: '尚书令',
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
 * 在派系+性格基础上，叠加身份（三师/枢密/台阁/述职官）、辖区实况（灾情/边患）、与玩家忠诚，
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

  // 1) 派系立场
  const stanceWord = faction === 'qingliu' ? '当核实情、恤民隐，不可徒事苛敛'
    : faction === 'xungui' ? '以边备军心为本，宜宽其约束、厚其赏'
    : faction === 'haoqiang' ? '乡民负担已重，兴事宜宽、勿扰生业'
    : faction === 'eunuch' ? '宜严察隐情、防奸杜渐，以安圣心'
    : '愿陛下权衡利弊，持其中道';

  // 2) 身份口吻：三公优礼不预政、枢密主兵、台阁主铨、述职官陈地方
  const isSanshi = a.group === 'central' && (state.sanshi ?? []).some((r) => r.officialId === a.refId);
  const identityWord = isSanshi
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

/** 朝班公问六题：玩家先选题再点官员，答案按题折叠对照（2026-12-10） */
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
  return { incomeSum, expenseSum, balance, financeLine, grainLine, warLine, disasterLine, warStats, disasterStats, vacancies };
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
  const isSanshi = a.group === 'central' && (state.sanshi ?? []).some((r) => r.officialId === a.refId);
  if (isSanshi) return { scope: '朝仪', access: qid === 'decision' ? '闻见' : '不预闻' };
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
  const isSanshi = a.group === 'central' && (state.sanshi ?? []).some((r) => r.officialId === a.refId);
  if (isSanshi) return '臣备位三公，优礼不预庶政';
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

/** 生成全朝班六题公问：纯字符串、零 RNG、不写卷宗，旧档缺字段时回退 opinions */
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
      let effAccess = access;
      if (ref?.loyalty !== undefined && ref.loyalty <= 40 && h >= 65) effAccess = '套话';
      const stance: CourtQaEntry['stance'] = effAccess === '套话'
        ? 'evasive' : pick === 0 ? 'support' : pick === 1 ? 'oppose' : 'neutral';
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
        body = `${prefix}${courtQaIdentity(state, a)}，${factWord}${words[pick]}`;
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
  // 殿最年判定：考课在 turn - lastAppraisalTurn >= 12 的冬季触发并即时写 lastAppraisalTurn；
  // 紧随其后的春季大朝会即"本次考课完结、下次考课开始"那次，差值恒为 1（跨季 1 季）。
  const isAppraisalCourt = state.turn - state.lastAppraisalTurn === 1;
  const { decision, eventId, agendaKey } = buildDecision(state, rng, { year, isAppraisalCourt });
  const shangshu = state.centralOffices.shangshuling?.holderId ? state.officials[state.centralOffices.shangshuling.holderId] : undefined;
  const lines = annualSummaryLines(state, year, led);
  const summary = `${shangshu?.name ?? '尚书令'}伏奏：${lines.financeLine}；${lines.grainLine}；${lines.warLine}；${lines.disasterLine}；铨政各处缺员${lines.vacancies}处。` +
    `刑狱、工役各具六部奏牍。来年之计，一在清丈田亩以广税源，二在饬边备以固封疆，三在慎刑狱以安黎庶。臣等谨当恪恭职守，以副圣望。`;

  // 朝堂列席：中央官 + 三师（在任荣誉列席）+ 京畿道文武 + 京兆府知府钤辖 + 本季述职官
  type Att = import('../types/game').GrandCourtAttendee;
  const attendees: Att[] = [];
  Object.values(state.centralOffices).forEach((slot) => {
    const off = slot.holderId ? state.officials[slot.holderId] : undefined;
    // 内侍四职属内廷，不上宣政殿外朝；殿前司/皇城司/宗正寺卿仍照常列席
    if (off && off.status === 'active' && !EXTERNAL_COURT_EXCLUDED_EUNUCH_IDS.has(off.officeId ?? '')) {
      attendees.push({ name: off.name, officeLabel: displayOfficialLabel(state, off), officeId: off.officeId ?? undefined, group: 'central', refId: off.id, faction: off.faction, personality: off.personality });
    }
  });
  (state.sanshi ?? []).filter((r) => !r.restoredTurn).forEach((r) => {
    attendees.push({ name: r.name, officeLabel: r.title, officeId: 'shangshuling', group: 'central', refId: r.officialId, faction: r.faction, personality: state.officials[r.officialId]?.personality });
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

