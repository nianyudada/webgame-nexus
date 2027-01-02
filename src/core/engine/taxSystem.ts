import { formatYear, formatEraYear } from '../utils/chrono';
import { formatSilver } from './economyScale';
import { adjustFavor } from './favorSystem';
import { noteEunuchAppeasement } from './eunuchSuppression';
import { anfuAdminFactor } from './officeDutySystem';
import { clampP2Modifier } from './p2Modifiers';
import { nationalPolicyModifierSource } from './nationalPolicy';
import { clerkLocalUnrestSource } from './clerkReliability';
import {
  forceGentryPatternRefresh, gentryLocalUnrestSource,
} from './gentryPattern';
import { countyAttachmentUnrestSource } from './countyAttachment';
import { localCaseBacklogUnrestSource } from './localCaseBacklog';
import { addTaggedChronicle } from './eventTag';
/**
 * 《御衡》V1.2 税制系统：六种加税、廷议阻力、苛敛值、积欠追征、蠲免。
 * 设计依据：架构书税赋与财政制度第九至十四节。
 *
 * 核心约束（来自用户）：
 * 同时在征的加税不得超过两项（硬上限）；同一税目不得叠加加征。
 * 每开一项加税累加一层苛敛值；苛敛值不显示为数字，只以民情奏报/御史弹章/州县抗税透出。
 * 苛敛值随蠲免逐年回落；蠲除当季即少一笔收入，已收不退。
 * 反复开关同一税目记为"朝令夕改"，实收递减。
 * 捐纳留"鬻爵"污点，反复使用者终局难入上谥。
 *
 * 配平口径：常规岁入低于常态岁出属有意设计，结构性偏紧正是加税/杂征/青苗/转运等
 * 理财操作的张力来源；本轮白盒核查不调整田赋与商税基准，仅在此留痕避免后人误判为算错。
 */
import {
  AdditionalTaxId,
  ActiveAdditionalTax,
  DaoId,
  FactionId,
  GameState,
  TaxRemission,
} from '../types/game';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** 六税种定义 */
export interface AdditionalTaxDef {
  id: AdditionalTaxId;
  name: string;
  summary: string;
  /** 收益基调（两/季），实际按当季人口、田亩、商业等动态缩放 */
  baseYield: number;
  /** 此税随哪些因子缩放 */
  scaleBy: 'pop' | 'land' | 'commerce' | 'flat';
  /** 强烈反对的派系 */
  opposes: FactionId[];
  /** 支持的派系 */
  supports: FactionId[];
  /** 开征即时民心冲击 */
  moraleHit: number;
  /** 每季持续民心损耗（隐税更缓慢） */
  moraleDrainPerSeason: number;
  /** 苛敛值权重 */
  austerityWeight: number;
  /** 是否需要由头（灾/战/河工/大丧/登基），null 表示任意可开 */
  pretextRequired: boolean;
  /** 长期代价说明（UI提示） */
  longTermCost: string;
  /** 是否属鬻爵污点 */
  stain?: 'juanna';
}

export const ADDITIONAL_TAX_DEFS: Record<AdditionalTaxId, AdditionalTaxDef> = {
  dingkou: {
    id: 'dingkou',
    name: '丁口钱',
    summary: '按在册丁口，四季按季摊征。见钱快且数额稳，然清流御史激烈反对，豪强暗喜（隐户不在册）。',
    baseYield: 124000,
    scaleBy: 'pop',
    opposes: ['qingliu'],
    supports: ['haoqiang'],
    moraleHit: 5,
    moraleDrainPerSeason: 0.9,
    austerityWeight: 1,
    pretextRequired: false,
    longTermCost: '民心直跌，流民增多，招抚变难；丁册失真时收上来的钱与激起的怨不相称。',
  },
  tianmu: {
    id: 'tianmu',
    name: '田亩附加',
    summary: '按清丈亩数，随夏秋两税并收。与清丈互为因果——丈得越清，附加越实；世家豪强死抗，清流反多支持。',
    baseYield: 156000,
    scaleBy: 'land',
    opposes: ['shijia', 'haoqiang'],
    supports: ['qingliu'],
    moraleHit: 3,
    moraleDrainPerSeason: 0.55,
    austerityWeight: 1,
    pretextRequired: false,
    longTermCost: '清丈未完而先加派，负担多落于自耕小民，等于以贫补豪；豪强反抗烈度上升。',
  },
  yantie: {
    id: 'yantie',
    name: '盐铁加榷',
    summary: '官价加码，四季常收。阻力最小、收益最大且最稳，然为隐税，民心缓慢下滑且不可逆。',
    baseYield: 230000,
    scaleBy: 'flat',
    opposes: [],
    supports: ['imperial', 'eunuch'],
    moraleHit: 1,
    moraleDrainPerSeason: 0.75,
    austerityWeight: 1,
    pretextRequired: false,
    longTermCost: '隐税，民心缓慢下滑且不可逆；私盐私铁兴起，中期转为治安问题，须镇军进剿。',
  },
  jiuqu: {
    id: 'jiuqu',
    name: '酒榷与曲引',
    summary: '酒税与酒曲专卖，四季常收。中等且稳定、征收成本低；豪强反对（酒坊多在其手），州县经征者易中饱。',
    baseYield: 108000,
    scaleBy: 'commerce',
    opposes: ['haoqiang'],
    supports: [],
    moraleHit: 2,
    moraleDrainPerSeason: 0.4,
    austerityWeight: 1,
    pretextRequired: false,
    longTermCost: '私酿遍地，税吏借查私酿勒索，吏治受损。',
  },
  guanjin: {
    id: 'guanjin',
    name: '关津过税',
    summary: '要津漕路设卡抽分。见钱极快且不碰田亩人丁；行商漕运者反对，地方官多愿设卡分润。',
    baseYield: 136000,
    scaleBy: 'commerce',
    opposes: ['xungui'],
    supports: ['eunuch'],
    moraleHit: 2,
    moraleDrainPerSeason: 0.3,
    austerityWeight: 1,
    pretextRequired: false,
    longTermCost: '关卡林立，商路变慢，商税本体被自家关卡吃掉，春冬现银反薄——此税自相抵消。',
  },
  juanna: {
    id: 'juanna',
    name: '捐纳与市籍钱',
    summary: '捐纳出银得虚衔监生、市籍钱按坐商收取。捐纳可得一次性巨款，市籍钱稳定中等；清流最激烈直斥鬻爵，世家乐见。',
    baseYield: 196000,
    scaleBy: 'flat',
    opposes: ['qingliu'],
    supports: ['shijia'],
    moraleHit: 4,
    moraleDrainPerSeason: 0.5,
    austerityWeight: 1,
    pretextRequired: true,
    longTermCost: '官场质量下降，买来出身者吏治低、易贪、易附派系；终局吏治重扣，史评留"鬻爵"之讥。',
    stain: 'juanna',
  },
};

/** 加税由头选项（登基/灾/战/河工/大丧） */
export const TAX_PRETEXTS = ['登基大典', '灾荒赈济', '边战军需', '河工营造', '大丧典礼'] as const;

/** 廷议阻力定性：数值只在引擎内部判定，玩家侧只见档位 */
export function taxResistanceLabel(resistance: number): string {
  if (resistance >= 70) return '阻力甚大';
  if (resistance >= 45) return '阻力不小';
  if (resistance >= 25) return '稍有阻力';
  return '阻力不大';
}

/** 廷议阻力评估：按当前朝局判定某税种通过难度（0易—100难） */
export function assessTaxResistance(state: GameState, taxId: AdditionalTaxId): number {
  const def = ADDITIONAL_TAX_DEFS[taxId];
  let resistance = 28;
  // 反对派系权重越大，阻力越高；支持派系可抵消
  def.opposes.forEach((fid) => {
    const f = state.factions[fid];
    resistance += (f.power / Math.max(20, f.warningThreshold)) * 9;
    resistance += (100 - f.favor) * 0.08;
  });
  def.supports.forEach((fid) => {
    const f = state.factions[fid];
    resistance -= (f.power / Math.max(20, f.warningThreshold)) * 5;
  });
  // 清流/世家占优时特定税更难，已在 opposes 中体现
  return Math.round(clamp(resistance, 5, 100));
}

/** 是否可开此税（硬上限两项、同税目不叠加；须由头之税须带合例由头） */
export function canLevyTax(state: GameState, taxId: AdditionalTaxId, pretext?: string): { ok: boolean; reason: string } {
  const active = state.activeAdditionalTaxes ?? [];
  if (active.length >= 2) return { ok: false, reason: '同时在征的加税不得超过两项，此为祖制硬限。' };
  if (active.some((t) => t.taxId === taxId)) return { ok: false, reason: '该税目正在征收，不得叠加加征。' };
  const def = ADDITIONAL_TAX_DEFS[taxId];
  if (def.pretextRequired && !(pretext && TAX_PRETEXTS.some((p) => pretext.includes(p)))) {
    return { ok: false, reason: '此税须以登基、灾荒赈济、边战军需、河工营造或大丧典礼为由头，方可开征。' };
  }
  return { ok: true, reason: '' };
}

/**
 * 开征一项加税。
 * @param forced 是否强行下旨（不顾廷议阻力）
 * @param pretext 由头
 * @param years 期限（年）；null 表示无期限
 * @param eunuchSupervised 是否派中使监税
 */
export function levyTax(
  state: GameState,
  taxId: AdditionalTaxId,
  forced: boolean,
  pretext: string,
  years: number | null,
  eunuchSupervised: boolean
): { ok: boolean; note: string } {
  const check = canLevyTax(state, taxId, pretext);
  if (!check.ok) return { ok: false, note: check.reason };
  const def = ADDITIONAL_TAX_DEFS[taxId];
  const resistance = assessTaxResistance(state, taxId);
  if (!forced && resistance >= 70) {
    return { ok: false, note: `廷议阻力甚大，照准无望；可改择他税，或强行下旨（留不顺朝议把柄）。` };
  }

  const active = state.activeAdditionalTaxes ?? [];
  const prev = active.find((t) => t.taxId === taxId);
  // 朝令夕改：跨蠲除/重开累计历次开征次数（旧档无台账时以在征记录为底）
  const priorLevies = Math.max(state.taxLevyCounts?.[taxId] ?? 0, prev ? prev.reconsiderCount + 1 : 0);
  const reconsiderCount = priorLevies;
  state.taxLevyCounts = { ...(state.taxLevyCounts ?? {}), [taxId]: priorLevies + 1 };
  const withoutOld = active.filter((t) => t.taxId !== taxId);
  withoutOld.push({
    taxId,
    startTurn: state.turn,
    expiryTurn: years === null ? null : state.turn + years * 4,
    pretext,
    forced,
    eunuchSupervised,
    reconsiderCount,
  });
  state.activeAdditionalTaxes = withoutOld;

  // 苛敛值累加
  state.austerityValue = (state.austerityValue ?? 0) + def.austerityWeight;
  if (forced) state.arbitraryTaxOrders = (state.arbitraryTaxOrders ?? 0) + 1;

  // 开征即时民心冲击
  state.nationalMorale = clamp(state.nationalMorale - def.moraleHit, 0, 100);

  // 派系好感变动
  def.opposes.forEach((fid) => {
    state.factions[fid].favor = clamp(state.factions[fid].favor - (forced ? 12 : 8), 0, 100);
    state.factions[fid].eventModifier -= 5;
  });
  def.supports.forEach((fid) => {
    state.factions[fid].favor = clamp(state.factions[fid].favor + 5, 0, 100);
  });
  if (eunuchSupervised) {
    // 白名单反向——复用宦官督税
    noteEunuchAppeasement(state, 'reuse');
    adjustFavor(state, 'eunuch', 6);
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 10, 0, 100);
  }
  // 捐纳污点：多出买来出身之人，吏治潜损
  if (def.stain === 'juanna') {
    state.legacy.juannaOfficesSold = (state.legacy.juannaOfficesSold ?? 0) + 1;
    state.legacy.notableFaults.push(`${state.emperor.eraName}${formatYear(state.year)}开捐纳，鬻爵污滥朝班`);
  }

  // 第7项① compelled：带赈济/军需理由的捐纳、赈灾临时加赋——只写定性标签，不改污点计数与七维
  if (pretext.includes('灾荒赈济') || pretext.includes('边战军需')) {
    addTaggedChronicle(
      state, '政事',
      `以「${pretext}」为由开征${def.name}，事出仓卒，时论虽讥其鬻爵，亦知其势有不得已。`,
      'compelled',
    );
  }

  const label = reconsiderCount > 0 ? '（朝令夕改，商民观望，实收递减）' : '';
  return {
    ok: true,
    note: `以「${pretext}」为由，开征${def.name}${forced ? '（强行下旨，群议汹汹）' : ''}${eunuchSupervised ? '，遣中使监税' : ''}。${label}`,
  };
}

/** 蠲除一项加税（当季即少一笔收入，已收不退；苛敛值回落一层） */
export function remitTax(state: GameState, taxId: AdditionalTaxId): { ok: boolean; note: string } {
  const active = state.activeAdditionalTaxes ?? [];
  if (!active.some((t) => t.taxId === taxId)) return { ok: false, note: '该税目未在征收，无从蠲除。' };
  state.activeAdditionalTaxes = active.filter((t) => t.taxId !== taxId);
  state.austerityValue = Math.max(0, (state.austerityValue ?? 0) - 1);
  state.legacy.remissionCount = (state.legacy.remissionCount ?? 0) + 1;
  state.nationalMorale = clamp(state.nationalMorale + 3, 0, 100);
  return { ok: true, note: `下诏蠲除${ADDITIONAL_TAX_DEFS[taxId].name}，民心稍安；然当年财政即少此一项，须从别处补。` };
}

/** 下诏蠲免一地道一季之赋（收买民心、制造缺口） */
export function grantTaxRemission(
  state: GameState,
  daoId: DaoId,
  seasons: number,
  reason: string
): { ok: boolean; note: string } {
  const remissions = state.taxRemissions ?? [];
  if (remissions.some((r) => r.daoId === daoId && r.startTurn + r.seasons > state.turn)) {
    return { ok: false, note: '该道已有蠲免在生效期内，无需重复。' };
  }
  remissions.push({
    id: `rem_${state.turn}_${daoId}`,
    daoId,
    startTurn: state.turn,
    seasons,
    reason,
  });
  state.taxRemissions = remissions;
  state.legacy.remissionCount = (state.legacy.remissionCount ?? 0) + 1;
  // 蠲免收买民心最快
  state.nationalMorale = clamp(state.nationalMorale + 4, 0, 100);
  state.rebellionPressure = clamp(state.rebellionPressure - 5, 0, 100);
  state.austerityValue = Math.max(0, (state.austerityValue ?? 0) - 0.5);
  return { ok: true, note: `${reason}，诏蠲${state.daos[daoId].name}赋${seasons}季，民心大悦，然本道赋税少入约${formatSilver(seasons * 60000)}。` };
}

/** 某道当前是否处于蠲免期 */
export function isDaoRemitted(state: GameState, daoId: DaoId): boolean {
  return (state.taxRemissions ?? []).some(
    (r) => r.daoId === daoId && state.turn >= r.startTurn && state.turn < r.startTurn + r.seasons
  );
}

/** 计算加税当季实收（按税基缩放、朝令夕改递减、中使监税加成） */
function computeTaxYield(state: GameState, tax: ActiveAdditionalTax): number {
  const def = ADDITIONAL_TAX_DEFS[tax.taxId];
  let factor = 1;
  const counties = Object.values(state.counties).filter((c) => !c.isFrontierFort);
  const totalPop = counties.reduce((s, c) => s + (c.registeredPop ?? 0), 0);
  const totalLandBase = counties.reduce((s, c) => s + c.taxBase, 0);
  const totalCommerce = counties.reduce((s, c) => s + (c.commerce ?? 30), 0);
  switch (def.scaleBy) {
    case 'pop':
      // 方案B：普通县在册丁 ×8，加税锚点同比放大，维持原加税基线
      factor = totalPop / 1740000;
      break;
    case 'land':
      factor = totalLandBase / 9000;
      break;
    case 'commerce':
      factor = totalCommerce / 4500;
      break;
    case 'flat':
    default:
      factor = 1;
  }
  factor = clamp(factor, 0.5, 1.8);
  // 朝令夕改：每反复一次实收递减 20%
  const reconsiderPenalty = Math.max(0.35, 1 - tax.reconsiderCount * 0.2);
  // 中使监税：实收 +25%，但清流怨望已在开征时结算
  const eunuchBonus = tax.eunuchSupervised ? 1.25 : 1;
  // 苛敛值高时，民情逃税使实收略降
  const austerityDrag = 1 - Math.min(0.25, (state.austerityValue ?? 0) * 0.03);
  // V1.5 平衡：原收益过猛（单开一项即年盈余数百万，一税通关），整体下调 35%
  const BALANCE_YIELD_RATE = 0.65;
  return Math.round(def.baseYield * factor * reconsiderPenalty * eunuchBonus * austerityDrag * BALANCE_YIELD_RATE);
}

/** 每季结算：加税入库、持续民心损耗、到期自动结束；积欠按季追征 */
export function settleTaxSystem(state: GameState): { addedRevenue: number; taxNetRevenue: number; notes: string[] } {
  const notes: string[] = [];
  let addedRevenue = 0;
  // 纯加税净入库：只计在征加税产出与其自抵消，不含追征积欠（供季末结算框单列）
  let taxNetRevenue = 0;

  // 1) 加税入库 + 到期处理
  const remain: ActiveAdditionalTax[] = [];
  for (const tax of state.activeAdditionalTaxes ?? []) {
    if (tax.expiryTurn !== null && state.turn >= tax.expiryTurn) {
      state.austerityValue = Math.max(0, (state.austerityValue ?? 0) - 1);
      state.legacy.remissionCount = (state.legacy.remissionCount ?? 0) + 1;
      notes.push(`${ADDITIONAL_TAX_DEFS[tax.taxId].name}期满停征，苛敛少一层。`);
      continue;
    }
    const yieldAmt = computeTaxYield(state, tax);
    addedRevenue += yieldAmt;
    taxNetRevenue += yieldAmt;
    const def = ADDITIONAL_TAX_DEFS[tax.taxId];
    state.nationalMorale = clamp(state.nationalMorale - def.moraleDrainPerSeason, 0, 100);
    remain.push(tax);
  }
  state.activeAdditionalTaxes = remain;
  state.legacy.additionalTaxTotal = (state.legacy.additionalTaxTotal ?? 0) + addedRevenue;

  // 2) 关津过税自相抵消：商税本体受损（春冬商税折损）
  if (remain.some((t) => t.taxId === 'guanjin')) {
    const drag = Math.round(900 * 20 * (1 + remain.filter((t) => t.taxId === 'guanjin').length));
    addedRevenue -= drag;
    taxNetRevenue -= drag;
  }

  // 3) 盐铁加榷的隐性治安成本累积（每4季一次私盐治安事件）
  if (
    remain.some((t) => t.taxId === 'yantie') &&
    state.turn % 4 === 0
  ) {
    state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
    notes.push('盐铁加榷日久，私盐私铁渐起，地方治安隐忧。');
  }

  // 4) 积欠追征：实收不足额（上一季记为 arrears）的本季追征，追急激起抗税
  let arrearsCollected = 0;
  Object.values(state.counties).forEach((c) => {
    if (c.isFrontierFort) return;
    const arrears = c.taxArrears ?? 0;
    if (arrears <= 0) return;
    // 追征比例取决于苛敛值与民心：苛敛越高追得越急，越易激起抗税
    const aggressiveness = clamp(0.45 + (state.austerityValue ?? 0) * 0.08, 0.45, 0.9);
    // 安抚使吏治决定地方追征配合度：缺员或庸懦则积欠难清
    const recovered = Math.round(arrears * clamp(aggressiveness * anfuAdminFactor(state, c.daoId as DaoId), 0.3, 0.95));
    c.taxArrears = arrears - recovered;
    arrearsCollected += recovered;
    // 追急（苛敛>=3）且民心低，激起抗税
    if ((state.austerityValue ?? 0) >= 3 && state.nationalMorale < 55) {
      c.taxResistance = (c.taxResistance ?? 0) + 1;
      if (c.taxResistance >= 2) {
    // 宗族衰弱放大抗税流民压力；叠加承办官可靠度
        const hubuClerk = state.centralOffices.hubu?.holderId ? state.officials[state.centralOffices.hubu.holderId] : undefined;
        c.refugees += 8 + Math.round(clampP2Modifier(
          'localUnrest',
          gentryLocalUnrestSource(c),
          nationalPolicyModifierSource(state, 'localUnrest'),
          clerkLocalUnrestSource(state, hubuClerk),
          countyAttachmentUnrestSource(state, c),
          localCaseBacklogUnrestSource(c),
        ));
        state.legacy.taxResistanceEvents = (state.legacy.taxResistanceEvents ?? 0) + 1;
        state.rebellionPressure = clamp(state.rebellionPressure + 2, 0, 100);
        c.taxResistance = 0;
        // 抗税触发属强冲击，跳过滞回立即重算乡绅格局
        forceGentryPatternRefresh(state, c.id, 'tax_resistance');
        notes.push(`${c.name}因追征积欠过急激起抗税，流民滋长。`);
      }
    }
  });
  addedRevenue += arrearsCollected;
  state.legacy.arrearsCollected = (state.legacy.arrearsCollected ?? 0) + arrearsCollected;

  // 5) 苛敛值透出：不显示数字，只以民情奏报/御史弹章形式偶发
  if ((state.austerityValue ?? 0) >= 3 && state.turn % 6 === 0) {
    notes.push('都察院御史连章论列：近年杂税繁多，民力已疲，恐生他变。');
  }

  return { addedRevenue, taxNetRevenue, notes };
}

/** 约化：给正在结算的州县登记积欠（当季实收不足理论额时调用） */
export function recordTaxArrears(state: GameState, countyId: string, shortfall: number): void {
  const c = state.counties[countyId];
  if (!c || c.isFrontierFort || shortfall <= 0) return;
  // 苛敛值高时积欠更多（民力不支，拖欠成风）
  const scaled = Math.round(shortfall * (0.25 + Math.min(0.35, (state.austerityValue ?? 0) * 0.05)));
  c.taxArrears = (c.taxArrears ?? 0) + scaled;
}

/** 苛敛值对终局谥字取向的贡献（供 endgame 使用） */
export function getAusterityPenalty(state: GameState): { minsheng: number; lizhi: number; note: string } {
  const a = state.austerityValue ?? 0;
  const juanna = state.legacy.juannaOfficesSold ?? 0;
  return {
    minsheng: -Math.min(4, a * 0.6),
    lizhi: -Math.min(4, a * 0.5 + juanna * 0.8),
    note: a >= 3 ? '苛敛累层，民生吏治俱损' : '',
  };
}
