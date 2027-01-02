/**
 * 六部一寺岁务
 * - 一次决策：春季从七项岁务中钦定两项，不再是每部按冷却点按钮。
 * - 差遣专使：钦定后可为每项岁务择一名重臣兼领，夏秋佐成、冬终并课；改派不重复收费。
 * - 两段奉行：夏、秋各入账一次，玩家可择机督责；阶段回报入部务面板与编年。
 * - 岁终课报：冬季成课，按主官成色并参照差遣使成色分超额/如式/失举，记入考课行为史实与派系好感。
 * - 零主 RNG：提案按局势确定性择取，课绩只读在册属性与督责次数。
 */
import {
  FactionId,
  GameState,
  MinistryAgendaGrade,
  MinistryAgendaProject,
  MinistryAgendaProposal,
  MinistryAgendaReport,
  MinistryAgendaTopicId,
  MinistryId,
  MinistryOrderId,
} from '../types/game';
import { ECONOMY_SCALE } from './economyScale';
import { getMinistryEfficiency, MINISTRY_NAMES, SIX_MINISTRIES } from './ministrySystem';
import {
  buildEnvoyCandidates,
  envoyCostFor,
  envoyFactorOf,
  envoyGradeAdjustment,
  makeEnvoyRecord,
} from './ministryEnvoySystem';
import { recordConduct } from './personalitySystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const AGENDA_MINISTRIES: MinistryId[] = [...SIX_MINISTRIES, 'dali_qing'];
const OVERSIGHT_COST = 400 * ECONOMY_SCALE;

function pushChronicle(state: GameState, summary: string): void {
  state.chronicle.unshift({
    turn: state.turn, year: state.year, season: state.season, category: '政事', summary, notable: false,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/** 季末提示统一进结算框，不用单一 toast 覆盖其他奏报。 */
function pushNotice(state: GameState, text: string): void {
  state.seasonNotices = [...(state.seasonNotices ?? []), text].slice(-8);
}

function favor(state: GameState, fid: FactionId, delta: number): void {
  state.factions[fid].favor = clamp(state.factions[fid].favor + Math.round(delta), 0, 100);
}

function paySilver(state: GameState, cost: number): boolean {
  if (cost <= 0) return true;
  if (state.treasury < cost) return false;
  state.treasury -= cost;
  state.lastSeasonExpense = (state.lastSeasonExpense ?? 0) + cost;
  return true;
}

interface TopicDef {
  topic: MinistryAgendaTopicId;
  name: string;
  summary: string;
  riskNote: string;
  cost: number;
}

/** 依当前局势为各部择定一项岁务：同一部不同局面会换题，避免永远同一个按钮。 */
function topicFor(state: GameState, ministry: MinistryId): TopicDef {
  const counties = Object.values(state.counties ?? {});
  const hiddenHigh = counties.some((c) => (c.hiddenLandRate ?? 0) > 0.12);
  const disasterActive = Object.values(state.daos ?? {}).some((d) => Boolean(d.disaster) && !d.disasterRelieved && (d.disasterTurnsLeft ?? 0) > 0);
  const frontierHot = Object.values(state.frontiers ?? {}).some((f) => f.threatLevel >= 4);
  const unjust = state.emperor.unjustExecutions ?? 0;
  // 修正：候补身份记在官员实体上，talentPool 条目本身没有 status 字段
  // 与枢密院候补名录同口径，避免「寒门擢补」永远不触发。
  const reserveMany = Object.values(state.talentPool ?? {}).filter((t) => state.officials[t.id]?.status === 'reserve').length >= 6;

  switch (ministry) {
    case 'libu_personnel':
      return reserveMany
        ? {
          topic: 'rectify_staff', name: '寒门擢补',
          summary: '候补积滞，敕吏部先拔寒门才俊，考课优者得进。',
          riskNote: '清流称善，世家怨其夺荫。', cost: 0,
        }
        : {
          topic: 'strict_appraisal', name: '考课核兼',
          summary: '在任文官治才与操守并核，贪惰者稍见收敛。',
          riskNote: '百官怨其苛，世家尤不便。', cost: 300 * ECONOMY_SCALE,
        };
    case 'hubu':
      return hiddenHigh
        ? {
          topic: 'audit_ledgers', name: '清丈隐田',
          summary: '择隐田最甚诸县复核账册，隐田入册、商贾稍振。',
          riskNote: '豪强受阻，怨言渐起。', cost: 600 * ECONOMY_SCALE,
        }
        : {
          topic: 'commerce_audit', name: '商税稽核',
          summary: '市舶关津一体稽核，商路渐兴而漏课稍补。',
          riskNote: '榷税骚扰，民力稍劳。', cost: 400 * ECONOMY_SCALE,
        };
    case 'libu_rites':
      return {
        topic: 'exam_supervise', name: '贡院监临',
        summary: '贡院严监临之制；开科之年舞弊稍息，闲岁则敦士风。',
        riskNote: '寒士称公，请托者失望。', cost: 500 * ECONOMY_SCALE,
      };
    case 'bingbu':
      return frontierHot
        ? {
          topic: 'frontier_reward', name: '边军犒赏',
          summary: '边患正急，犒赏沿边军伍，士气与守备可振。',
          riskNote: '耗银颇多，勋贵喜其厚赏。', cost: 1600 * ECONOMY_SCALE,
        }
        : {
          topic: 'check_rolls', name: '核兵籍',
          summary: '钩考军伍虚冒，边军士气与城防渐实。',
          riskNote: '勋贵怨其核军。', cost: 500 * ECONOMY_SCALE,
        };
    case 'xingbu':
      return unjust > 0
        ? {
          topic: 'review_cases', name: '大案覆核',
          summary: '刑部覆核在案，冤滞得疏，民心稍安。',
          riskNote: '酷吏不悦，清流称允。', cost: 400 * ECONOMY_SCALE,
        }
        : {
          topic: 'clear_backlog', name: '狱案清滞',
          summary: '分道清理州县积案，囚徒久系者得速断。',
          riskNote: '狱吏烦其繁核，百姓稍安。', cost: 500 * ECONOMY_SCALE,
        };
    case 'gongbu':
      return disasterActive
        ? {
          topic: 'disaster_repair', name: '灾后缮治',
          summary: '水旱之后修堤防、赈灾民，荒田渐复、流民稍安。',
          riskNote: '工费浩繁，国库吃紧。', cost: 1800 * ECONOMY_SCALE,
        }
        : {
          topic: 'river_defense', name: '河工城防',
          summary: '各道河工城防以次缮治，守备增固、民力稍劳。',
          riskNote: '支银有数，怨在劳民。', cost: 1500 * ECONOMY_SCALE,
        };
    case 'dali_qing':
      return unjust > 0
        ? {
          topic: 'record_prisoners', name: '录囚清狱',
          summary: '覆核案牍、平反冤滞，与刑部主审分司。',
          riskNote: '清流称善，酷吏侧目。', cost: 300 * ECONOMY_SCALE,
        }
        : {
          topic: 'review_capital_cases', name: '覆核成案',
          summary: '狱案虽平，仍逐卷覆核成案，防情法不符。',
          riskNote: '案牍繁苛，清流称慎。', cost: 200 * ECONOMY_SCALE,
        };
  }
}

function legacyOrderFor(topic: MinistryAgendaTopicId): MinistryOrderId {
  switch (topic) {
    case 'rectify_staff': case 'strict_appraisal': return 'rectify_staff';
    case 'audit_ledgers': case 'commerce_audit': return 'audit_ledgers';
    case 'exam_supervise': return 'exam_supervise';
    case 'check_rolls': case 'frontier_reward': return 'check_rolls';
    case 'review_cases': case 'clear_backlog': return 'review_cases';
    case 'river_defense': case 'disaster_repair': return 'build_works';
    case 'record_prisoners': case 'review_capital_cases': return 'record_prisoners';
  }
}

export function suitabilityFor(state: GameState, ministry: MinistryId, vacant: boolean): MinistryAgendaProposal['suitability'] {
  if (vacant) return '相碍';
  const factor = getMinistryEfficiency(state, ministry).factor;
  return factor >= 1.05 ? '相宜' : factor >= 0.9 ? '平平' : '相碍';
}

/** 春季开局或旧档读入时补建本年岁务；已有本年记录则原样保留。 */
export function prepareMinistryAgenda(state: GameState): void {
  if (state.ministryAgenda?.current?.year === state.year) return;
  const proposals: MinistryAgendaProposal[] = AGENDA_MINISTRIES.map((mid) => {
    const def = topicFor(state, mid);
    const eff = getMinistryEfficiency(state, mid);
    return {
      ministry: mid,
      topic: def.topic,
      name: def.name,
      summary: def.summary,
      riskNote: def.riskNote,
      costSilver: def.cost,
      suitability: suitabilityFor(state, mid, eff.vacant),
      vacant: eff.vacant,
    };
  });
  state.ministryAgenda = {
    current: { year: state.year, proposals, selected: [], projects: [], reports: [] },
    history: state.ministryAgenda?.history ?? [],
  };
}

/** 岁务阶段：春议、夏秋奉行、冬课报。 */
export function ministryAgendaPhase(state: GameState): 'proposal' | 'execution' | 'report' {
  if (state.season === '春') return 'proposal';
  if (state.season === '冬') return 'report';
  return 'execution';
}

/** 钦定本年两项岁务；银两在此一次付清，夏秋只付督责之费。 */
export function confirmMinistryAgendaAction(prevState: GameState, picked: MinistryId[]): GameState {
  const state: GameState = structuredClone(prevState);
  prepareMinistryAgenda(state);
  const agenda = state.ministryAgenda!;
  if (state.season !== '春') {
    state.toastMessage = '岁务须于春季钦定，余季只可奉行与督责。';
    return state;
  }
  if (agenda.current!.projects.length) {
    state.toastMessage = '今岁岁务已定，须待来春再议。';
    return state;
  }
  // 缺员判定用实时在任状态，不读建表快照：开局/年中补官后当年即可钦定该部岁务。
  const unique = Array.from(new Set(picked)).filter((m) => agenda.current!.proposals.some((p) => p.ministry === m) && !getMinistryEfficiency(state, m).vacant);
  if (unique.length !== 2) {
    state.toastMessage = '须择两项在任部务，缺员之部不可钦定。';
    return state;
  }
  const chosen = agenda.current!.proposals.filter((p) => unique.includes(p.ministry));
  const total = chosen.reduce((sum, p) => sum + p.costSilver, 0);
  if (!paySilver(state, total)) {
    state.toastMessage = '国库不足，所议岁务工费无着，暂难钦定。';
    return state;
  }

  agenda.current!.selected = unique;
  agenda.current!.projects = chosen.map((p) => {
    const eff = getMinistryEfficiency(state, p.ministry);
    const holderId = state.centralOffices[p.ministry]?.holderId ?? null;
    return {
      ministry: p.ministry,
      topic: p.topic,
      name: p.name,
      holderId,
      holderName: holderId ? state.officials[holderId]?.name ?? '' : '',
      stageNotes: [],
      oversightTurns: [],
      baseFactor: eff.factor,
    } satisfies MinistryAgendaProject;
  });
  state.ministryAffairs = state.ministryAffairs ?? {};
  chosen.forEach((p) => {
    state.ministryAffairs![p.ministry] = {
      order: legacyOrderFor(p.topic),
      orderTurn: state.turn,
      lastOrderTurn: state.turn,
      effectNote: `${p.name}已钦定，夏秋奉行、冬终课报。`,
      cooldownUntil: state.turn + 4,
    };
  });
  const names = chosen.map((p) => `${MINISTRY_NAMES[p.ministry]}「${p.name}」`).join('、');
  pushChronicle(state, `钦定今岁部务：${names}，夏秋奉行，冬终课报。`);
  state.toastMessage = `已钦定${names}。部务自夏起奉行，冬终课报。`;
  return state;
}

/**
 * 春季为已钦定岁务委任/改派/撤回差遣使。
 * 候选只认当岁资格名单，不占官缺、不造人、不掷主 RNG；首次委任支公费，同项改派不重复支给。
 */
export function assignMinistryEnvoyAction(
  prevState: GameState,
  ministry: MinistryId,
  officialId: string | null,
): GameState {
  const state: GameState = structuredClone(prevState);
  prepareMinistryAgenda(state);
  if (state.season !== '春') {
    state.toastMessage = '差遣使须于春议时委派，余季只可奉行与督责。';
    return state;
  }
  const project = state.ministryAgenda?.current?.projects.find((p) => p.ministry === ministry);
  if (!project) {
    state.toastMessage = '此部今岁未钦定岁务，无可差遣。';
    return state;
  }
  const label = `${MINISTRY_NAMES[ministry]}「${project.name}」`;

  if (officialId === null) {
    if (!project.envoy) {
      state.toastMessage = `${label}今岁未遣使，无须撤回。`;
      return state;
    }
    const name = project.envoy.name;
    delete project.envoy;
    pushChronicle(state, `罢${label}差遣使${name}，岁务仍由本部堂官奉行。`);
    state.toastMessage = `已罢${label}差遣使${name}。`;
    return state;
  }

  const candidate = buildEnvoyCandidates(state, project).find((c) => c.officialId === officialId);
  if (!candidate) {
    state.toastMessage = '此人不合差遣资格，或已佐理他项岁务。';
    return state;
  }
  if (project.envoy?.officialId === officialId) {
    state.toastMessage = `${candidate.name}已佐理${label}，无须再遣。`;
    return state;
  }
  const isReassignment = Boolean(project.envoy);
  const cost = envoyCostFor(candidate.source);
  if (!isReassignment && !paySilver(state, cost)) {
    state.toastMessage = '国库不足，差遣公费无着，暂难遣使。';
    return state;
  }
  const record = makeEnvoyRecord(state, project, officialId);
  if (!record) {
    state.toastMessage = '差遣未成，请另择一人。';
    return state;
  }
  project.envoy = record;
  pushChronicle(
    state,
    `${isReassignment ? '改派' : '差遣'}${record.source}${record.rankLabel}${record.name}（${record.quality}）佐理${label}，夏秋奉行、冬终一并课报。`,
  );
  state.toastMessage = `${isReassignment ? '已改派' : '已差遣'}${record.name}佐理${label}（${record.quality}）${isReassignment ? '，改派不另支银' : `，支银 ${cost.toLocaleString()} 两`}。`;
  return state;
}

/** 夏秋可有可无的一次督责：补银即见效，兼入岁终课绩。 */
export function overseeMinistryAgendaAction(prevState: GameState, ministry: MinistryId): GameState {
  const state: GameState = structuredClone(prevState);
  const agenda = state.ministryAgenda?.current;
  if (!agenda || (state.season !== '夏' && state.season !== '秋')) {
    state.toastMessage = '督责只在夏秋两季奉行时可行。';
    return state;
  }
  const project = agenda.projects.find((p) => p.ministry === ministry);
  if (!project) {
    state.toastMessage = '此部今岁未奉钦定岁务，无可督责。';
    return state;
  }
  if (!state.centralOffices[ministry]?.holderId) {
    state.toastMessage = `${MINISTRY_NAMES[ministry]}现无主官，岁务无人奉行，督责作罢。`;
    return state;
  }
  if (project.oversightTurns.includes(state.turn)) {
    state.toastMessage = '本季已经督过此务，须待下季。';
    return state;
  }
  if (!paySilver(state, OVERSIGHT_COST)) {
    state.toastMessage = '库银不足，督责之费无着。';
    return state;
  }
  project.oversightTurns.push(state.turn);
  const note = applyTopicStageEffect(state, project.topic, project.baseFactor * envoyFactorOf(project), 0.25, project);
  const envoyPart = project.envoy ? `差遣使${project.envoy.name}（${project.envoy.quality}）佐理，` : '';
  project.stageNotes.push(`${state.season}·督责：${envoyPart}${note}`);
  pushChronicle(state, `上亲督${MINISTRY_NAMES[ministry]}${project.name}，${envoyPart}${note}`);
  state.toastMessage = `已督${MINISTRY_NAMES[ministry]}${project.name}：${envoyPart}${note}`;
  return state;
}

/** 单一入账真源：stageScale 为 1 时是旧式一次性效果，0.5 为夏/秋各半，0.25 为督责加成。 */
function applyTopicStageEffect(
  state: GameState,
  topic: MinistryAgendaTopicId,
  factor: number,
  stageScale: number,
  project?: MinistryAgendaProject,
): string {
  const amount = (base: number) => Math.max(1, Math.round(base * factor * stageScale));
  const favor = (fid: FactionId, base: number) => {
    state.factions[fid].favor = clamp(state.factions[fid].favor + Math.round(base * factor * stageScale), 0, 100);
  };
  // 录囚/覆核平反按整案结算：未满一案先记在项目进度里，凑足整案才扣减，避免出现小数案数
  const clearUnjustCases = (raw: number): void => {
    if (raw <= 0) return;
    const total = (project?.prisonClearProgress ?? 0) + raw;
    const whole = Math.floor(total + 1e-9);
    if (whole <= 0) {
      if (project) project.prisonClearProgress = total;
      return;
    }
    const before = Math.max(0, state.emperor.unjustExecutions ?? 0);
    const clearable = Math.min(whole, Math.floor(before + 1e-9));
    if (clearable <= 0) {
      if (project) project.prisonClearProgress = total;
      return;
    }
    state.emperor.unjustExecutions = before - clearable;
    if (project) project.prisonClearProgress = Math.max(0, total - clearable);
  };
  let note = '';

  switch (topic) {
    case 'rectify_staff':
      favor('qingliu', 3); favor('shijia', -3);
      Object.values(state.talentPool ?? {}).forEach((c: any) => {
        if (c.faction === 'qingliu' && typeof c.admin === 'number') c.admin = clamp(c.admin + amount(2), 0, 100);
      });
      note = '寒门候补才具稍进，清流称善、世家怨望。';
      break;
    case 'strict_appraisal':
      favor('qingliu', 2); favor('shijia', -1);
      Object.values(state.officials).forEach((o) => {
        if (o.status === 'active' && typeof o.corruption === 'number') o.corruption = clamp(o.corruption - amount(1), 0, 100);
      });
      note = '文官贪惰稍敛，考课风气为之一振。';
      break;
    case 'audit_ledgers': {
      const targets = Object.values(state.counties)
        .filter((c) => !c.isFrontierFort && (c.hiddenLandRate ?? 0) > 0.06)
        .sort((a, b) => (b.hiddenLandRate ?? 0) - (a.hiddenLandRate ?? 0))
        .slice(0, Math.max(1, Math.round(4 * stageScale)));
      targets.forEach((c) => {
        c.hiddenLandRate = clamp((c.hiddenLandRate ?? 0) - 0.02 * factor * stageScale, 0.02, 0.55);
        c.commerce = clamp((c.commerce ?? 30) + amount(1), 0, 100);
      });
      favor('haoqiang', -2);
      note = targets.length ? `复核${targets.length}县账册，隐田稍敛、商路微振。` : '州县账册已无大隐，勾稽转向细目。';
      break;
    }
    case 'commerce_audit':
      Object.values(state.counties).forEach((c) => {
        c.commerce = clamp((c.commerce ?? 30) + amount(2), 0, 100);
      });
      favor('haoqiang', -2);
      state.nationalMorale = clamp(state.nationalMorale - amount(1), 0, 100);
      note = '关津市舶稽核稍密，商路渐兴而民力微劳。';
      break;
    case 'exam_supervise':
      favor('qingliu', 2);
      state.ministryAffairs = state.ministryAffairs ?? {};
      state.ministryAffairs.libu_rites = {
        order: 'exam_supervise', orderTurn: state.turn, lastOrderTurn: state.turn,
        effectNote: '贡院监临奉行中，科场舞弊之风稍息。', cooldownUntil: state.turn + 4,
      };
      note = '贡院监临得人，舞弊之风稍息，寒士称公。';
      break;
    case 'check_rolls':
      Object.values(state.daos).forEach((d) => {
        if (!d.isFrontier) return;
        d.armyMorale = clamp(d.armyMorale + amount(4), 5, 100);
        d.fortification = clamp(d.fortification + amount(2), 15, 100);
      });
      favor('xungui', -2);
      note = '军伍虚冒稍清，边军士气与守备转实。';
      break;
    case 'frontier_reward':
      Object.values(state.daos).forEach((d) => {
        if (!d.isFrontier) return;
        d.armyMorale = clamp(d.armyMorale + amount(6), 5, 100);
        d.fortification = clamp(d.fortification + amount(1), 15, 100);
      });
      favor('xungui', 1);
      note = '边军得犒，士气奋扬，沿边守备稍固。';
      break;
    case 'review_cases':
      state.nationalMorale = clamp(state.nationalMorale + amount(2), 0, 100);
      favor('qingliu', 2);
      favor('haoqiang', -1);
      note = '在案覆核稍平，冤滞得疏、民心稍安。';
      break;
    case 'clear_backlog': {
      let touched = 0;
      Object.values(state.counties).forEach((c: any) => {
        const before = c.caseBacklog ?? 0;
        if (before <= 0) return;
        c.caseBacklog = Math.max(0, before - amount(2));
        touched += 1;
      });
      favor('qingliu', 1);
      state.nationalMorale = clamp(state.nationalMorale + amount(1), 0, 100);
      note = touched ? `${touched}县积案稍疏，久系之囚得速断。` : '州县积案已清，覆核转向细案。';
      break;
    }
    case 'river_defense':
      Object.values(state.daos).forEach((d) => {
        d.fortification = clamp(d.fortification + amount(3), 15, 100);
      });
      state.nationalMorale = clamp(state.nationalMorale + amount(1), 0, 100);
      note = '河工城防以次缮治，守备增固、民力稍劳。';
      break;
    case 'disaster_repair': {
      let touched = 0;
      Object.values(state.daos).forEach((d) => {
        if (!d.disaster || d.disasterRelieved || (d.disasterTurnsLeft ?? 0) <= 0) return;
        d.disasterTurnsLeft = Math.max(0, (d.disasterTurnsLeft ?? 0) - Math.max(1, Math.round(stageScale)));
        touched += 1;
      });
      Object.values(state.counties).forEach((c) => {
        c.refugees = Math.max(0, (c.refugees ?? 0) - amount(3));
      });
      state.nationalMorale = clamp(state.nationalMorale + amount(2), 0, 100);
      note = touched ? `${touched}道灾后缮治，堤防渐复、流民稍安。` : '灾情已平，缮治转入常修。';
      break;
    }
    case 'record_prisoners':
      clearUnjustCases(0.5 * factor * stageScale);
      state.nationalMorale = clamp(state.nationalMorale + amount(3), 0, 100);
      favor('qingliu', 3); favor('haoqiang', -1);
      note = '录囚覆核，冤滞平反，民心稍安。';
      break;
    case 'review_capital_cases':
      clearUnjustCases(0.25 * factor * stageScale);
      favor('qingliu', 2);
      note = '成案逐卷覆核，疑狱情节渐明。';
      break;
  }
  return note;
}

/** 夏、秋两次奉行入账；写阶段回报，不生成课报。 */
export function settleMinistryAgendaStage(state: GameState): void {
  const agenda = state.ministryAgenda?.current;
  if (!agenda || !agenda.projects.length || agenda.reports.length) return;
  const label = state.season;
  agenda.projects.forEach((p) => {
    const note = applyTopicStageEffect(state, p.topic, p.baseFactor * envoyFactorOf(p), 0.5, p);
    const envoyPart = p.envoy ? `差遣使${p.envoy.name}（${p.envoy.quality}）佐理，` : '';
    p.stageNotes.push(`${label}：${envoyPart}${note}`);
  });
  const summary = `${label}季部务奉行：${agenda.projects.map((p) => `${MINISTRY_NAMES[p.ministry]}${p.name}`).join('、')}各有回报，详见宣政殿岁务。`;
  pushChronicle(state, summary);
  pushNotice(state, summary);
}

function gradeFor(state: GameState, p: MinistryAgendaProject): MinistryAgendaGrade {
  const current = p.holderId ? state.officials[p.holderId] : undefined;
  const holder = current && current.status === 'active' ? current : undefined;
  const corruptionDrag = holder && (holder.corruption ?? 0) > 60 ? 12 : 0;
  const score = p.baseFactor * 100 + p.oversightTurns.length * 10 - corruptionDrag + envoyGradeAdjustment(p.envoy?.quality);
  return score >= 112 ? '超额' : score >= 88 ? '如式' : '失举';
}

function primaryFaction(topic: MinistryAgendaTopicId): FactionId {
  if (topic === 'check_rolls' || topic === 'frontier_reward') return 'xungui';
  if (topic === 'audit_ledgers' || topic === 'commerce_audit' || topic === 'river_defense' || topic === 'disaster_repair') return 'haoqiang';
  return 'qingliu';
}

/** 冬季成课：只在冬末结算时调用一次，结果留存本年面板与历史。 */
export function settleMinistryAgendaReport(state: GameState): void {
  const agenda = state.ministryAgenda?.current;
  if (!agenda || !agenda.projects.length || agenda.reports.length) return;
  const grades: string[] = [];
  agenda.projects.forEach((p) => {
    const grade = gradeFor(state, p);
    const faction = primaryFaction(p.topic);
    const current = p.holderId ? state.officials[p.holderId] : undefined;
    const holder = current && current.status === 'active' ? current : undefined;
    const envoy = p.envoy ? state.officials[p.envoy.officialId] : undefined;
    const envoyBriefText = p.envoy ? `差遣使${p.envoy.name}（${p.envoy.quality}）佐理，` : '';
    let consequenceNote = '';
    if (grade === '超额') {
      favor(state, faction, 2);
      state.nationalMorale = clamp(state.nationalMorale + 1, 0, 100);
      if (holder) {
        holder.prestige = clamp(holder.prestige + 2, 0, 100);
        holder.loyalty = clamp(holder.loyalty + 1, 0, 100);
        recordConduct(state, holder.id, '述职', `岁终课报：${p.name}办得出色，记功一次。`);
      }
      if (envoy) recordConduct(state, envoy.id, '述职', `岁终课报：奉差佐理${p.name}得力，记功一次。`);
      consequenceNote = `${envoyBriefText}${holder ? '主官记功，朝议称其办得出力。' : '主官已离任，功归本部而无人叙录。'}`;
    } else if (grade === '失举') {
      favor(state, faction, -2);
      state.nationalMorale = clamp(state.nationalMorale - 1, 0, 100);
      if (holder) {
        holder.loyalty = clamp(holder.loyalty - 2, 0, 100);
        recordConduct(state, holder.id, '述职', `岁终课报：${p.name}奉行不力，记过一次。`);
      }
      if (envoy) recordConduct(state, envoy.id, '述职', `岁终课报：奉差佐理${p.name}无状，记过一次。`);
      consequenceNote = `${envoyBriefText}${holder ? '主官记过，朝议责其奉行不力。' : '主官已离任，责归本部而无人叙录。'}`;
    } else {
      if (holder) recordConduct(state, holder.id, '述职', `岁终课报：${p.name}如式办结。`);
      if (envoy) recordConduct(state, envoy.id, '述职', `岁终课报：奉差佐理${p.name}如式办结。`);
      consequenceNote = `${envoyBriefText}如式办结，功过相抵。`;
    }
    // 刑部大案覆核一年计一案，岁终统一入账；奉行阶段只写定性回报，不重复计数。
    if (p.topic === 'review_cases') state.legacy.impeachmentsHandled = (state.legacy.impeachmentsHandled ?? 0) + 1;
    const report: MinistryAgendaReport = {
      year: state.year,
      ministry: p.ministry,
      topic: p.topic,
      name: p.name,
      holderName: p.holderName || '本部堂官',
      grade,
      effectNote: p.stageNotes.slice(-2).join('；'),
      consequenceNote,
      envoyName: p.envoy?.name,
      envoyQuality: p.envoy?.quality,
      envoyNote: p.envoy ? `${p.envoy.source}·${p.envoy.quality}：${p.envoy.note}` : undefined,
    };
    agenda.reports.push(report);
    state.ministryAgenda!.history.push(report);
    if (state.ministryAgenda!.history.length > 12) state.ministryAgenda!.history = state.ministryAgenda!.history.slice(-12);
    grades.push(`${MINISTRY_NAMES[p.ministry]}「${p.name}」${grade}`);
    pushChronicle(state, `岁终课报：${MINISTRY_NAMES[p.ministry]}「${p.name}」${grade}，${consequenceNote}`);
  });
  pushNotice(state, `今岁部务课报已成：${grades.join('、')}。宣政殿部寺岁务可阅。`);
}
