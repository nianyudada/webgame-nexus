// ===== 待办事项统一来源=====
// 宫城主页热点、顶栏导航、顶栏待办面板共用此处口径，避免各算各的、出现遗漏或短路遮蔽。
// 注意：宗室赐名不走待办，改为太监报喜弹窗（见 NamingPopup）。
import { GameState, HallId } from '../types/game';
import { isXuanzhengMemorial } from '../data/memorialRouting';
import { HALL_META } from '../data/staticData';
import { daizhiList, daizhiVacantOffices } from './daizhiSystem';
import { canPerformSacrifice, SACRIFICE_COST_SILVER, SACRIFICE_COST_GRAIN } from './templeSystem';
import { buildSeasonChecklist } from './seasonChecklist';

export interface PendingTodo {
  id: string;
  label: string;
  detail: string;
  hall: HallId;
  /** 可选：进入殿宇后直达的二级视图（纯 UI，不落存档） */
  subView?: string;
  /** 角标文字（短）。计数类返回纯数字，状态类返回短标签。 */
  badge: string;
  order: number;
}

export type TodoCategory = '急奏' | '时序任务' | '长期隐患';

/**
 * 待办分栏口径：只按事项性质归类，不改变原有 order 排序与角标计数。
 * 新增长期风险项也在此统一归类，便于诊断与界面共用。
 */
export function classifyTodo(todo: Pick<PendingTodo, 'id' | 'order'>): TodoCategory {
  if (TODO_CATEGORY_BY_ID[todo.id]) return TODO_CATEGORY_BY_ID[todo.id];
  if (todo.id.startsWith('long')) return '长期隐患';
  if (todo.order <= 2.5) return '急奏';
  return '时序任务';
}

const TODO_CATEGORY_BY_ID: Record<string, TodoCategory> = {
  urgentIntel: '急奏',
  shumiEmergency: '急奏',
  hcTransfer: '急奏',
  memorials: '急奏',
  xuanzhengMemorials: '急奏',
  courtDebate: '急奏',
  warCouncil: '急奏',
  campaigns: '急奏',
  shiyi: '时序任务',
  cases: '时序任务',
  disasterInquiries: '时序任务',
  audiences: '时序任务',
  audits: '时序任务',
  harem: '时序任务',
  grandCourt: '时序任务',
  ministryAgenda: '时序任务',
  sinongOutline: '时序任务',
  hanlinDaizhiReady: '时序任务',
  wuyingDaizhiReady: '时序任务',
  royalMarriage: '时序任务',
  sacrificeReady: '时序任务',
  longDeficit: '长期隐患',
  longVacancy: '长期隐患',
  longStipendArrears: '长期隐患',
  longRoyalResentment: '长期隐患',
};

/** 未读急报：当季新增且晚于进殿已读回合（灾情/重大边情） */
export function getUnreadUrgentIntel(state: GameState) {
  const lastRead = state.intelligence?.lastReadUrgentTurn ?? -1;
  return (state.intelligence?.surveillanceLog ?? []).filter(
    (l) => l.urgent && l.turn > lastRead
  );
}

export function getPendingTodos(state: GameState): PendingTodo[] {
  const todos: PendingTodo[] = [];
  const unresolved = state.memorials.filter((m) => !m.resolved);

  const urgentIntel = getUnreadUrgentIntel(state);
  if (urgentIntel.length > 0) {
    const latest = urgentIntel[urgentIntel.length - 1];
    const cat = latest.category === 'disaster' ? '灾情' : '边情';
    todos.push({
      id: 'urgentIntel', label: `皇城司急报 ${urgentIntel.length} 条`,
      detail: `最新：${latest.text.replace(/^皇城司急报：/, '').slice(0, 36)}…`,
      hall: 'huangchengsi', badge: `急${urgentIntel.length}`, order: -1,
    });
    void cat;
  }

  const shumiEmergency = unresolved.filter((m) => m.kind === 'shumi_emergency').length;
  if (shumiEmergency > 0) {
    todos.push({ id: 'shumiEmergency', label: '枢密院军国急递', detail: '两使并缺、枢密院停摆，三省联荐待补授', hall: 'xuanzheng', badge: '急', order: 0 });
  }

  const shiyi = unresolved.filter((m) => m.kind === 'accession_shiyi').length;
  if (shiyi > 0) {
    todos.push({ id: 'shiyi', label: '先帝谥议待定', detail: `议谥奏章 ${shiyi} 封待批`, hall: 'xuanzheng', badge: `谥${shiyi}`, order: 1 });
  }

  // 皇城司移文：密档积案请付法司，单独提醒
  const hcTransfer = unresolved.filter((m) => m.kind === 'huangchengsi_transfer').length;
  if (hcTransfer > 0) {
    todos.push({
      id: 'hcTransfer', label: '皇城司移文待批',
      detail: `${hcTransfer} 封移文折请朱批付法司或封存原档（赴紫宸殿）`,
      hall: 'zichen', badge: '移', order: 1.5,
    });
  }

  // 两殿角标必须与奏章分流一致：宣政殿折子不再误挂到紫宸殿。
  const zichenMemorials = unresolved.filter(
    (m) => !isXuanzhengMemorial(m) && m.kind !== 'accession_shiyi' && m.kind !== 'royal_naming'
  ).length;
  if (zichenMemorials > 0) {
    todos.push({ id: 'memorials', label: '奏章待批', detail: `尚有 ${zichenMemorials} 封奏章未批阅`, hall: 'zichen', badge: `${zichenMemorials}`, order: 2 });
  }

  // 宣政殿面议折：谥议/枢密院急递已有专项待办，此处只计其余未批军国折。
  const xuanzhengMemorials = unresolved.filter(
    (m) => isXuanzhengMemorial(m) && m.kind !== 'accession_shiyi' && m.kind !== 'shumi_emergency'
  ).length;
  if (xuanzhengMemorials > 0) {
    todos.push({ id: 'xuanzhengMemorials', label: '军国折待议', detail: `宣政殿尚有 ${xuanzhengMemorials} 封军国奏折待面议`, hall: 'xuanzheng', badge: `${xuanzhengMemorials}`, order: 2.5 });
  }

  // 核查案由御史台与巡察中使分办，不属皇城司；按来源分列，避免误挂"皇城司代办"。
  const activeCases = state.investigations.filter((i) => i.status !== 'closed');
  const cases = activeCases.length;
  if (cases > 0) {
    const yushi = activeCases.filter((i) => i.type === 'yushi').length;
    const zhongshi = cases - yushi;
    const parts: string[] = [];
    if (yushi) parts.push(`御史 ${yushi} 案`);
    if (zhongshi) parts.push(`中使 ${zhongshi} 案`);
    todos.push({ id: 'cases', label: '在办核查', detail: `${parts.join('、')}未结`, hall: 'zichen', badge: `${cases}`, order: 3 });
  }

  // 在办勘灾：御史下季回报、中使当季回报，回报折出现前给一条追踪项。
  const activeInquiries = (state.disasterInquiries ?? []).filter((q) => q.status === 'in_progress');
  if (activeInquiries.length > 0) {
    const soonest = Math.min(...activeInquiries.map((q) => q.dueTurn));
    const when = soonest <= state.turn ? '本季' : '下季';
    todos.push({
      id: 'disasterInquiries', label: '在办勘灾',
      detail: `${activeInquiries.length} 道灾情勘验待回报，${when}呈勘灾折`,
      hall: 'dasinong', badge: `${activeInquiries.length}`, order: 3.5,
    });
  }

  const audiences = (state.summonedAudiences ?? []).filter((a) => a.arriveTurn === state.turn && a.arriveTurn > a.orderedTurn).length;
  if (audiences > 0) {
    todos.push({ id: 'audiences', label: '外臣到京', detail: `${audiences} 名宣召之臣已抵京，可召见`, hall: 'zichen', badge: `${audiences}`, order: 4 });
  }

  const audits = (state.currentAudits ?? []).filter((a) => !a.questioned).length;
  if (audits > 0) {
    todos.push({ id: 'audits', label: '述职未问', detail: `${audits} 名地方官候于澄闻殿`, hall: 'chengwen', badge: `${audits}`, order: 5 });
  }

  const harem = (state.pendingHaremEvents ?? []).filter((e) => !e.resolved).length;
  if (harem > 0) {
    todos.push({ id: 'harem', label: '内廷待裁', detail: `后宫/外戚 ${harem} 事待处置`, hall: 'yuqin', badge: `${harem}`, order: 6 });
  }

  if (state.grandCourt && !state.grandCourt.resolved) {
    todos.push({ id: 'grandCourt', label: '大朝会未决', detail: '春季大朝会待定夺事未裁决', hall: 'xuanzheng', badge: '朝', order: 7 });
  }
  const agenda = state.ministryAgenda?.current;
  if (state.season === '春' && (agenda?.year !== state.year || agenda.projects.length === 0)) {
    todos.push({
      id: 'ministryAgenda', label: '岁务待钦定',
      detail: '春议已开：六部一寺各陈岁务，须择二钦定并可差遣重臣佐理',
      hall: 'xuanzheng', subView: 'ministries', badge: '岁', order: 7.2,
    });
  }
  const sinongOutline = state.sinongOutline?.current;
  if ((state.season === '春' || state.season === '夏') && (!sinongOutline || sinongOutline.year !== state.year || !sinongOutline.main)) {
    todos.push({
      id: 'sinongOutline', label: '司农岁计未立',
      detail: state.season === '春'
        ? '春正可立本寺岁计：择一主纲、一协纲，全年钱粮诸务依此课报'
        : '春季错过岁计者，夏月尚可补立；秋冬只可奉行与回看',
      hall: 'dasinong', badge: '纲', order: 7.3,
    });
  }
  if (state.courtDebate && !state.courtDebate.resolved) {
    const remain = (state.pendingDebates?.length ?? 0) + 1;
    todos.push({
      id: 'courtDebate', label: remain > 1 ? `廷议待决 ${remain} 件` : '廷议未决',
      detail: remain > 1 ? `本季尚有 ${remain} 件廷议待圣裁` : '本季廷议待圣裁',
      hall: 'xuanzheng', badge: '议', order: 8,
    });
  }

  if (state.warCouncil && state.warCouncil.status === 'consulting') {
    todos.push({ id: 'warCouncil', label: '作战议事', detail: `${state.warCouncil.zoneName}军情待枢密院定夺`, hall: 'shumi', badge: '战', order: 9 });
  }
  const campaigns = state.campaigns.length;
  if (campaigns > 0) {
    todos.push({ id: 'campaigns', label: '边战在行', detail: `${campaigns} 路战事进行中`, hall: 'shumi', badge: `${campaigns}`, order: 10 });
  }

  // 翰林院／武英院：两院待制有可起补的空缺，分别在文华殿、枢密殿提示。
  const readyHanlin = daizhiList(state, 'civil').filter((off) => daizhiVacantOffices(state, off).length > 0).length;
  if (readyHanlin > 0) {
    todos.push({
      id: 'hanlinDaizhiReady', label: '翰林院待制可起补',
      detail: `翰林院待制 ${readyHanlin} 员有合例空缺可起补视事`,
      hall: 'wenhua', badge: `${readyHanlin}`, order: 11,
    });
  }
  const readyWuying = daizhiList(state, 'military').filter((off) => daizhiVacantOffices(state, off).length > 0).length;
  if (readyWuying > 0) {
    todos.push({
      id: 'wuyingDaizhiReady', label: '武英院待制可起补',
      detail: `武英院待制 ${readyWuying} 员有合例空缺可起补视事`,
      hall: 'shumi', badge: `${readyWuying}`, order: 11,
    });
  }

  // 宗正寺：选妃名册/婚事待圣裁（折在紫宸殿批，此处仅提醒宗室事务有待裁）。
  const royalMarriage = unresolved.filter((m) => m.kind === 'marriage_shortlist' || m.kind === 'wedding_request').length;
  if (royalMarriage > 0) {
    todos.push({
      id: 'royalMarriage', label: '宗室婚事待裁',
      detail: `${royalMarriage} 封选妃名册/赐婚折待圣裁（赴紫宸殿批阅）`,
      hall: 'zongzheng', badge: `${royalMarriage}`, order: 12,
    });
  }

  // 崇元庙：祭期已至且钱粮足，可亲祀（此前该殿永无角标）。
  if (canPerformSacrifice(state) && state.treasury >= SACRIFICE_COST_SILVER && state.grain >= SACRIFICE_COST_GRAIN) {
    todos.push({
      id: 'sacrificeReady', label: '祭期已至',
      detail: '崇元庙祭期已届，可亲祀历代先君，钱粮已足',
      hall: 'zongmiao', badge: '祭', order: 13,
    });
  }

  // 长期隐患：只作定性预警，不把累积数值直接摆到台面上。
  if ((state.legacy?.deficitSeasons ?? 0) >= 3) {
    todos.push({
      id: 'longDeficit', label: '帑藏久空',
      detail: '国用连年不敷，军心与边备皆受牵连',
      hall: 'dasinong', badge: '危', order: 14,
    });
  }
  const longVacantCount = Object.values(state.counties).filter((c) => c.vacantSeasons > 4).length;
  if (longVacantCount > 0) {
    todos.push({
      id: 'longVacancy', label: '县缺久悬',
      detail: '数县久无正官，钱粮与乡评皆恐失察',
      hall: 'zichen', badge: '缺', order: 15,
    });
  }
  if ((state.stipendArrears ?? 0) > 0) {
    todos.push({
      id: 'longStipendArrears', label: '宗禄积欠',
      detail: '宗室禄米缓发未清，怨望恐渐滋长',
      hall: 'zongzheng', badge: '禄', order: 16,
    });
  }
  const resentfulRoyalCount = state.royals.filter(
    (r) => r.alive && !r.isExternal && (r.resentment ?? 0) >= 60
  ).length;
  if (resentfulRoyalCount > 0) {
    todos.push({
      id: 'longRoyalResentment', label: '宗藩怨望',
      detail: '宗室积有怨望，恐与流民之乱另成一支',
      hall: 'zongzheng', badge: '怨', order: 17,
    });
  }

  // 都知条陈「危」档联动——慢变量隐患直达对应殿（只给定性，不露确数）
  const checklist = buildSeasonChecklist(state);
  const crisisItems = checklist.filter((it) => it.tone === '危');
  const crisisHall: Record<string, HallId> = {
    people: 'dasinong', faction: 'xuanzheng', frontier: 'shumi', disaster: 'dasinong', finance: 'dasinong',
  };
  crisisItems.forEach((it, idx) => {
    if (it.id === 'finance') return; // 财已有 longDeficit 覆盖，避免重复
    todos.push({
      id: `longChecklist_${it.id}`,
      label: `条陈·${it.label}事告警`,
      detail: it.current + (it.forecast ? ` ${it.forecast}` : ''),
      hall: crisisHall[it.id] ?? 'home',
      badge: '危',
      order: 18 + idx,
    });
  });

  return todos.sort((a, b) => a.order - b.order);
}

export interface TodoViewItem extends PendingTodo {
  /** 聚合前实际事项数；单项为 1 */
  groupedCount: number;
}

/**
 * 待办面板视图去重：急奏与长期隐患保持逐条展示
 * 时序任务按殿聚合，同殿多条只占一行，避免玩家反复点开同一殿处理零散事项。
 * 只影响面板展示，不改角标计数、不改 getPendingTodos 口径。
 */
export function buildTodoViewItems(todos: PendingTodo[]): TodoViewItem[] {
  const out: TodoViewItem[] = [];
  const sequentialByHall = new Map<HallId, PendingTodo[]>();

  for (const t of todos) {
    if (classifyTodo(t) !== '时序任务') {
      out.push({ ...t, groupedCount: 1 });
      continue;
    }
    const group = sequentialByHall.get(t.hall) ?? [];
    group.push(t);
    sequentialByHall.set(t.hall, group);
  }

  for (const [hall, items] of sequentialByHall.entries()) {
    if (items.length === 1) {
      out.push({ ...items[0], groupedCount: 1 });
      continue;
    }
    const hallName = HALL_META[hall]?.name ?? '对应殿宇';
    const sample = items.slice(0, 2).map((i) => i.label).join('、');
    out.push({
      ...items[0],
      id: `group:${hall}`,
      label: `${hallName}时序事务 ${items.length} 项`,
      detail: `${sample}等；点击径赴${hallName}处理`,
      subView: items.find((i) => i.subView)?.subView,
      badge: String(items.length),
      groupedCount: items.length,
    });
  }

  return out.sort((a, b) => a.order - b.order);
}

/** 按殿聚合角标：同一殿多条待办，计数类相加、状态类取优先级最高的一条文字。 */
export function getHallBadges(state: GameState): Record<string, string> {
  const todos = getPendingTodos(state);
  const badges: Record<string, { numeric: number; tags: string[] }> = {};
  for (const t of todos) {
    if (!badges[t.hall]) badges[t.hall] = { numeric: 0, tags: [] };
    if (/^\d+$/.test(t.badge)) badges[t.hall].numeric += Number(t.badge);
    else badges[t.hall].tags.push(t.badge);
  }
  const out: Record<string, string> = {};
  for (const [hall, v] of Object.entries(badges)) {
    out[hall] = v.numeric > 0 ? String(v.numeric) : v.tags[0] ?? '';
  }
  return out;
}

export function getPendingCount(state: GameState): number {
  return getPendingTodos(state).length;
}
