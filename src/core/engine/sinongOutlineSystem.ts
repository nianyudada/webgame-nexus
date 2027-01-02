/**
 * 司农寺岁计纲目
 *
 * 司农寺本寺年度执行导向：春季立一主纲一协纲，夏季可补立，冬季按钱粮实绩课报。
 * 单一真相源：纲目定义、阶段、成效修正、课报判档均在此处；行局层只读结果。
 * 零主 RNG：不掷骰、不造人、不改官缺。
 */
import {
  FactionId,
  GameState,
  SinongOutlineGrade,
  SinongOutlineId,
  SinongOutlineRole,
  SinongOutlineSelection,
  SinongOutlineYear,
} from '../types/game';
import type { FinanceActionId } from './sinongSystem';
import { recordConduct } from './personalitySystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface SinongOutlineOption {
  id: SinongOutlineId;
  name: string;
  summary: string;
  caution: string;
  evidenceActions: FinanceActionId[];
}

export const SINONG_OUTLINE_OPTIONS: SinongOutlineOption[] = [
  {
    id: 'grain_reserve',
    name: '积谷备荒',
    summary: '丰年平籴储粮、灾年减费开仓，以常平仓稳民心。',
    caution: '不更官价；平籴平粜仍按官价出入，不得借此牟利。',
    evidenceActions: ['buy_grain', 'sell_grain', 'relieve_disaster'],
  },
  {
    id: 'land_register',
    name: '田籍清核',
    summary: '清丈隐田、编审隐丁，使赋役归于正册。',
    caution: '豪强世家必生怨望，竣工成效仍受地方抗阻。',
    evidenceActions: ['land_survey', 'register_population'],
  },
  {
    id: 'water_land',
    name: '水利屯田',
    summary: '修陂塘、浚沟渠，增粮储而固税基。',
    caution: '工期仍按道里远近，不以纲目缩短。',
    evidenceActions: ['water_works'],
  },
  {
    id: 'refugee_reclaim',
    name: '流民归农',
    summary: '发粮招抚流民，使归农垦荒、荒田复耕。',
    caution: '粮耗仍重，归农比例有上限。',
    evidenceActions: ['settle_refugees'],
  },
  {
    id: 'transport_relief',
    name: '转运纾困',
    summary: '省脚价、减途耗，使缺粮之道实收稍多。',
    caution: '不代转运使本职，只在原定额上酌减。',
    evidenceActions: [],
  },
  {
    id: 'green_sprout_care',
    name: '青苗恤农',
    summary: '减轻青苗息钱，秋后以安民为先。',
    caution: '国库利息随之减少；豪强掌寺仍可得利。',
    evidenceActions: ['green_sprout'],
  },
];

const OPTION_BY_ID = Object.fromEntries(SINONG_OUTLINE_OPTIONS.map((o) => [o.id, o])) as Record<
  SinongOutlineId,
  SinongOutlineOption
>;

function pushNotice(state: GameState, text: string): void {
  state.seasonNotices = [...(state.seasonNotices ?? []), text].slice(-8);
}

function pushChronicle(state: GameState, summary: string): void {
  state.chronicle.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category: '政事',
    summary,
    notable: false,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

function favor(state: GameState, fid: FactionId, delta: number): void {
  state.factions[fid].favor = clamp(state.factions[fid].favor + Math.round(delta), 0, 100);
}

/** 旧档或缺省时补当前岁计槽；不造人、不掷骰、不回溯旧年。 */
export function prepareSinongOutlineYear(state: GameState): void {
  const outline = state.sinongOutline ?? { history: [] };
  const current = outline.current;
  if (!current || current.year < state.year) {
    if (current && !outline.history.some((h) => h.year === current.year)) {
      outline.history.unshift(current);
    }
    outline.history = outline.history.slice(0, 12);
    outline.current = { year: state.year, status: 'pending' };
  }
  state.sinongOutline = outline;
}

export function currentSinongOutline(state: GameState): SinongOutlineYear | undefined {
  const current = state.sinongOutline?.current;
  return current?.year === state.year ? current : undefined;
}

export type SinongOutlinePhase = 'open' | 'supplement' | 'readonly';

/** 阶段判定为纯读：不建槽、不写 state；岁计槽由开新岁/立纲时统一补备。 */
export function sinongOutlinePhase(state: GameState): SinongOutlinePhase {
  const current = currentSinongOutline(state);
  const status = current?.status ?? 'pending';
  if (state.season === '春' && status === 'pending') return 'open';
  if (state.season === '夏' && status === 'pending') return 'supplement';
  return 'readonly';
}

function roleOf(state: GameState, id: SinongOutlineId): SinongOutlineRole | undefined {
  const current = currentSinongOutline(state);
  if (!current) return undefined;
  if (!current.main && !current.support) return undefined;
  if (current.main?.id === id) return 'main';
  if (current.support?.id === id) return 'support';
  return undefined;
}

function strengthOf(role: SinongOutlineRole | undefined): number {
  if (role === 'main') return 1;
  if (role === 'support') return 0.5;
  return 0;
}

function selectionOf(state: GameState, id: SinongOutlineId): SinongOutlineSelection | undefined {
  const current = currentSinongOutline(state);
  return current?.main?.id === id ? current.main : current?.support?.id === id ? current.support : undefined;
}

/** 立纲动作：春立、夏补；春立后不可改，夏补后只可回看。 */
export function setSinongOutlineAction(
  prevState: GameState,
  mainId: SinongOutlineId,
  supportId: SinongOutlineId,
): GameState {
  const state: GameState = structuredClone(prevState);
  prepareSinongOutlineYear(state);
  const phase = sinongOutlinePhase(state);
  if (phase === 'readonly') {
    state.toastMessage = '岁计纲目春立夏补，秋冬只可奉行与回看。';
    return state;
  }
  if (!OPTION_BY_ID[mainId] || !OPTION_BY_ID[supportId] || mainId === supportId) {
    state.toastMessage = '须择两项不同纲目：一主一协。';
    return state;
  }
  const current = currentSinongOutline(state)!;
  if (current.main) {
    state.toastMessage = '今岁岁计已立，须待来春重立。';
    return state;
  }
  current.main = {
    id: mainId,
    role: 'main',
    name: OPTION_BY_ID[mainId].name,
    note: OPTION_BY_ID[mainId].summary,
  };
  current.support = {
    id: supportId,
    role: 'support',
    name: OPTION_BY_ID[supportId].name,
    note: OPTION_BY_ID[supportId].summary,
  };
  current.status = phase === 'supplement' ? 'supplemented' : 'pending';
  const label = phase === 'supplement' ? '夏月补立' : '订立';
  pushChronicle(state, `司农寺${label}岁计：以「${current.main.name}」为主、「${current.support.name}」为协。`);
  pushNotice(state, `司农岁计已${label}：${current.main.name}、${current.support.name}。`);
  state.toastMessage = `岁计已${label}：主纲「${current.main.name}」，协纲「${current.support.name}」。`;
  return state;
}

/** 工程/即时事项的确定性成效修正；只作用于司农寺对应事项。 */
export function sinongOutlineActionFactor(state: GameState, action: FinanceActionId): number {
  const boostable: FinanceActionId[] = ['land_survey', 'register_population', 'water_works'];
  if (!boostable.includes(action)) return 1;
  return 1 + 0.08 * strengthOf(roleOf(state, action === 'water_works' ? 'water_land' : 'land_register'));
}

/** 流民归农比例的确定性加成，结算处仍受总上限钳制。 */
export function sinongOutlineRefugeeBonus(state: GameState): number {
  return 0.08 * strengthOf(roleOf(state, 'refugee_reclaim'));
}

export interface SinongReliefAdjustment {
  costMultiplier: number;
  moraleBonus: number;
  note: string;
}

export function sinongOutlineReliefAdjustment(state: GameState): SinongReliefAdjustment {
  const role = roleOf(state, 'grain_reserve');
  if (!role) return { costMultiplier: 1, moraleBonus: 0, note: '' };
  return role === 'main'
    ? { costMultiplier: 0.8, moraleBonus: 3, note: '岁计积谷备荒：赈济所费稍省，民心更安。' }
    : { costMultiplier: 0.9, moraleBonus: 1, note: '岁计积谷备荒：赈济略省，民情稍安。' };
}

export interface SinongGreenSproutAdjustment {
  interestRate: number;
  moraleBonus: number;
}

export function sinongOutlineGreenSproutAdjustment(state: GameState): SinongGreenSproutAdjustment {
  const role = roleOf(state, 'green_sprout_care');
  if (!role) return { interestRate: 0.2, moraleBonus: 0 };
  return role === 'main'
    ? { interestRate: 0.14, moraleBonus: 2 }
    : { interestRate: 0.17, moraleBonus: 1 };
}

export interface SinongTransportAdjustment {
  freightMultiplier: number;
  lossDelta: number;
}

export function sinongOutlineTransportAdjustment(state: GameState): SinongTransportAdjustment {
  const role = roleOf(state, 'transport_relief');
  if (!role) return { freightMultiplier: 1, lossDelta: 0 };
  return role === 'main'
    ? { freightMultiplier: 0.85, lossDelta: -0.02 }
    : { freightMultiplier: 0.92, lossDelta: -0.01 };
}

export function sinongOutlineBrief(state: GameState): string {
  const current = currentSinongOutline(state);
  if (!current?.main || !current.support) return '今岁岁计未立：春季可立，夏季可补。';
  const phaseText = current.status === 'supplemented' ? '夏月补立' : '春正订立';
  return `${phaseText}：主纲「${current.main.name}」，协纲「${current.support.name}」。`;
}

function evidenceScore(state: GameState, id: SinongOutlineId): number {
  const option = OPTION_BY_ID[id];
  let score = 0;
  (state.financeDeeds ?? []).forEach((d) => {
    if (d.year !== state.year) return;
    if (!option.evidenceActions.includes(d.action as FinanceActionId)) return;
    score += d.phase === 'done' ? 2 : 1;
  });
  if (id === 'transport_relief') {
    const yearStartTurn = (state.year - 1) * 4 + 1;
    score += (state.transportLedger ?? []).filter((e) => e.turn >= yearStartTurn && e.turn <= state.turn).length;
  }
  return score;
}

function gradeFor(role: SinongOutlineRole, score: number): SinongOutlineGrade {
  if (role === 'main') return score >= 3 ? '有成' : score >= 2 ? '粗就' : '虚耗';
  return score >= 2 ? '有成' : score >= 1 ? '粗就' : '虚耗';
}

function applyReportConsequences(state: GameState, selection: SinongOutlineSelection, grade: SinongOutlineGrade): void {
  const holderId = state.centralOffices.dasinong_qing?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  if (grade === '有成') {
    favor(state, 'qingliu', 2);
    if (selection.id === 'land_register') {
      favor(state, 'haoqiang', -2);
      favor(state, 'shijia', -1);
    } else if (selection.id === 'green_sprout_care' || selection.id === 'refugee_reclaim') {
      favor(state, 'haoqiang', -1);
      state.nationalMorale = clamp(state.nationalMorale + 1, 0, 100);
    } else if (selection.id === 'grain_reserve' || selection.id === 'water_land') {
      state.nationalMorale = clamp(state.nationalMorale + 1, 0, 100);
    }
    if (holder) {
      holder.prestige = clamp(holder.prestige + 1, 0, 100);
      recordConduct(state, holder.id, '述职', `岁计课报：${selection.name}奉行有成。`);
    }
  } else if (grade === '虚耗') {
    favor(state, 'qingliu', -1);
    if (holder) {
      holder.loyalty = clamp(holder.loyalty - 1, 0, 100);
      recordConduct(state, holder.id, '述职', `岁计课报：${selection.name}奉行虚耗。`);
    }
  } else if (holder) {
    recordConduct(state, holder.id, '述职', `岁计课报：${selection.name}粗就办结。`);
  }
}

/** 冬终岁计课报：只读当年实绩；旧档未立纲记「未立岁计」。 */
export function settleSinongOutlineReport(state: GameState): void {
  prepareSinongOutlineYear(state);
  const current = currentSinongOutline(state);
  if (!current || current.status === 'settled' || current.status === 'skipped') return;

  if (!current.main || !current.support) {
    current.status = 'skipped';
    current.summary = '今岁未立司农岁计，钱粮诸务只照常例而行。';
    pushNotice(state, '今岁司农岁计未立，冬终无纲可课。');
    return;
  }

  const selections = [current.main, current.support];
  current.reports = selections.map((selection) => {
    const score = evidenceScore(state, selection.id);
    const rawGrade = gradeFor(selection.role, score);
    // 夏月补立错过春正，冬年终评只到粗就，避免补纲反超春立。
    const grade: SinongOutlineGrade = current.status === 'supplemented' && rawGrade === '有成' ? '粗就' : rawGrade;
    const note = grade === '有成'
      ? `${selection.name}当年奉行有实绩，岁计有成。`
      : grade === '粗就'
        ? `${selection.name}仅见粗就，未竟全功。`
        : `${selection.name}少有实绩，岁计虚耗。`;
    applyReportConsequences(state, selection, grade);
    return {
      id: selection.id,
      role: selection.role,
      name: selection.name,
      grade,
      note,
      evidenceCount: score,
    };
  });
  current.status = 'settled';
  const grades = current.reports.map((r) => `${r.name}${r.grade}`).join('、');
  current.summary = `今岁司农岁计课报：${grades}。`;
  pushChronicle(state, current.summary);
  pushNotice(state, `司农寺岁计课报已成：${grades}。`);
}
