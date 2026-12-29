/**
 * 皇城司 · 内帑系统
 *
 * 设计（用户确认）：
 * - 皇城司归属皇权，设三级：风闻/密档/洞察，投资逐级升级，用内帑而非国库。
 * - 内帑（皇帝私库）五项来源：夏税拨付5% + 皇庄皇店 + 罚赎籍没20% + 地方土贡 + 捐纳抽成30%
 *   由内侍都知每季拨付并奏报。支出：皇城司经费 + 秘密赏赐拉拢官员。
 * - 开局皇城司已置提举，惟属官密探未备（level 0）：满八季（第三年春）起、内帑攒至60,000两后
 *   提举奏请于本司名下别置「察微局」募密探；未准四季度内不再奏。
 * - 主动耳目：设司后每季自动产出官员动向/地方灾情/异族情报，随等级细化。
 * - 五命令：察朝局/刺百官/探派系/监边境/反间，按内帑余额百分比扣费（设下限与上限）。
 * - 皇城司直属皇权、为天子耳目，不受百官猜忌。
 */
import { FactionId, GameState, GouDangOfficer, GouDangReliability, IntelLogEntry, PersonalityType } from '../types/game';
import { GIVEN_NAMES, SURNAMES, getQualitativeFavorDelta } from '../data/staticData';
import { SeededRng } from './rng';
import { getDifficultyConfig } from './difficulty';
import { ECONOMY_SCALE } from './economyScale';
import { eunuchIntelBonus } from './officeDutySystem';
import { rollGentryTip, gentryTipText } from './gentryPattern';
import { factionStanceTrendSentence } from './factionStanceTrend';
import {
  applyFabricationReliability, counterIntelReliabilityModifier, fabricatedIntelDetail,
  maybeBurnEvidence, maybeFabricateOfficialIntel, markContradictionsFromCounterintelligence,
  secretNoteThreshold,
} from './evidenceIntegrity';
import {
  writeFrontierReport, markFrontierReportContradictions,
} from './frontierReport';
import { maybeGeneratePalaceLiaisonIntel } from './palaceLiaison';
import { maybeGenerateDiplomaticRumorIntel } from './diplomaticRumor';
import { factionPopulation } from './frontierPopulationSystem';
import { enemyTroopsOf } from './frontierBattleSystem';
import { enemyTroopsEstimate, factionStrengthBrief } from './frontierIntelView';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 密赐在任官员的内帑费用 */
export const BRIBE_OFFICIAL_COST = 1500 * ECONOMY_SCALE;

/**
 * 各等级升级费用（内帑银两，绝对额）。
 * 澄清：内帑收入按 ECONOMY_SCALE 缩放，但置察微局门槛为叙事口径的"六万两"绝对数
 * 故此处不乘 ECONOMY_SCALE；若乘 20 则开局数十年内绝无可能攒足，与"内帑足六万两奏请置局"矛盾。
 */
export const INTEL_UPGRADE_COST: Record<1 | 2 | 3, number> = {
  1: 60000, // 设司（风闻）
  2: 180000, // 密档
  3: 480000, // 洞察
};

/** 各等级每季经费（内帑支出） */
export const INTEL_UPKEEP: Record<1 | 2 | 3, number> = {
  1: 400 * ECONOMY_SCALE,
  2: 1200 * ECONOMY_SCALE,
  3: 3200 * ECONOMY_SCALE,
};

export type IntelCommand = 'observe_court' | 'spy_officials' | 'probe_factions' | 'watch_frontier' | 'counterintelligence';

/** 差遣计费：按内帑现银百分比，设下限与上限，避免内帑少时过苛、巨富时一次探访吃掉天价 */
const COMMAND_COST_POLICY: Record<IntelCommand, { percent: number; min: number; max: number }> = {
  observe_court:      { percent: 0.03, min: 4000, max: 16000 },
  spy_officials:      { percent: 0.05, min: 6000, max: 24000 },
  probe_factions:     { percent: 0.05, min: 6000, max: 24000 },
  watch_frontier:     { percent: 0.07, min: 8000, max: 32000 },
  counterintelligence:{ percent: 0.10, min: 10000, max: 40000 },
};

/** 本季该命令实际扣费（供 UI 显示与引擎扣费共用，保证所见即所扣） */
export function intelCommandCost(balance: number, command: IntelCommand): number {
  const p = COMMAND_COST_POLICY[command];
  return clamp(Math.round(balance * p.percent), p.min, p.max);
}

/** 定向目标类型：刺百官→官员、探派系→五派、监边境→外族；其余命令无须定向 */
export type IntelTargetKind = 'official' | 'faction' | 'frontier' | 'none';

export const INTEL_TARGET_KIND: Record<IntelCommand, IntelTargetKind> = {
  observe_court: 'none',
  spy_officials: 'official',
  probe_factions: 'faction',
  watch_frontier: 'frontier',
  counterintelligence: 'none',
};

/** 线人深度目标键：同一对象反复差遣，线人渐深、密档渐详 */
export function intelTargetKey(command: IntelCommand, targetId?: string): string | undefined {
  const kind = INTEL_TARGET_KIND[command];
  if (!kind || !targetId) return undefined;
  return `${kind}:${targetId}`;
}

/** 季末提示台账：内廷细报写入此数组，由结算框统一展示，不再被换季总提示覆盖 */
export function pushSeasonNotice(state: GameState, text: string): void {
  if (!text) return;
  state.seasonNotices = [...(state.seasonNotices ?? []), text].slice(-8);
}

/** 密档时间戳：记成文当季（季末结算时 turn 尚未推进），不写换季后的时间 */
function intelStamp(state: GameState): { year: number; season: GameState['season'] } {
  return { year: state.year, season: state.season };
}

/**
 * 提举皇城司主官才具对密查的加成（-1~+2）：
 * 治才/声望高且操守尚可则线人网络经营有方；贪鄙或忠诚不足则虚报、误报渐多。
 */
function chiefIntelAbility(state: GameState): number {
  const id = state.intelligence?.chiefId;
  const chief = id ? state.officials[id] : undefined;
  if (!chief || chief.status !== 'active') return 0;
  if (chief.corruption >= 60 || chief.loyalty < 35) return -1;
  const ability = (chief.admin + chief.prestige) / 2;
  return ability >= 78 ? 2 : ability >= 58 ? 1 : 0;
}

/**
 * 署名勾当官可靠度修正：只改密档可信度，不改国库/清丈硬结果。
 * 以 reporterName 反查在册勾当官；find/reliability 均缺省时不修正。
 */
const GOUDANG_RELIABILITY_MOD: Record<GouDangReliability, number> = {
  unreliable: -12,
  normal: 0,
  reliable: 6,
};

/**
 * 诬告查实后降低对应署名勾当官可靠度。
 * unreliable 已是下限；reliable→normal→unreliable，防止无限拿密档钓鱼。
 * 按 reporterName 反查，命中多条只降最高档的一条（署名者唯一）。
 */
export function demoteReporterReliability(state: GameState, reporterName: string): boolean {
  const roster = state.intelligence?.gouDangOfficers ?? [];
  const officer = roster.find((o) => o.name === reporterName);
  if (!officer) return false;
  const cur = officer.reliability ?? 'normal';
  if (cur === 'unreliable') return false;
  officer.reliability = cur === 'reliable' ? 'normal' : 'unreliable';
  return true;
}

/**
 * 对已成文的密档可靠度施加署名勾当官修正。
 * 差遣前的 intelReliability 不含此修正（彼时署名者未定）；成文时写入条目 reliability。
 */
export function applyReporterReliability(state: GameState, base: number, reporterName?: string): number {
  if (!reporterName) return base;
  const roster = state.intelligence?.gouDangOfficers ?? [];
  const officer = roster.find((o) => o.name === reporterName);
  if (!officer) return base;
  return clamp(base + GOUDANG_RELIABILITY_MOD[officer.reliability ?? 'normal'], 20, 95);
}

/** 密档可靠度：等级 + 线人深度 + 主官才具 + 内廷协理 - 经费拖欠；20~95 */
export function intelReliability(state: GameState, command: IntelCommand, targetId?: string): number {
  const intel = state.intelligence;
  if (!intel || intel.level === 0) return 0;
  const key = intelTargetKey(command, targetId);
  const depth = (key && intel.informantDepth?.[key]) || 0;
  const probe = command === 'watch_frontier' ? 'frontier' : 'investigate';
  return clamp(
    30 + intel.level * 14 + depth * 7 + chiefIntelAbility(state) + eunuchIntelBonus(state, probe)
      - Math.min(15, (intel.upkeepSeasons ?? 0) * 5),
    20, 95
  );
}

/** 可靠度定性档位（不出精确数值，供密档页与差遣提示） */
export function reliabilityLabel(v: number | undefined): string {
  const n = v ?? 0;
  if (n >= 80) return '确凿';
  if (n >= 62) return '可信';
  if (n >= 45) return '未确';
  return '风闻';
}

/** 线人深度定性档位 */
export function informantDepthLabel(depth: number | undefined): string {
  const n = depth ?? 0;
  if (n >= 4) return '根深';
  if (n >= 2) return '渐熟';
  if (n >= 1) return '初布';
  return '未布';
}

function ensurePurser(state: GameState): void {
  if (!state.imperialPurser) {
    state.imperialPurser = { balance: 0, lastIncome: [], lastUpkeep: 0, totalBribes: 0 };
  }
  if (!state.intelligence) {
    state.intelligence = { level: 0, surveillanceLog: [], upkeepSeasons: 0 };
  }
  if (!state.intelligence.surveillanceLog) state.intelligence.surveillanceLog = [];
  if (state.intelligence.zhongshiDispatchesThisTurn === undefined) state.intelligence.zhongshiDispatchesThisTurn = 0;
}

// ==================== 勾当皇城司公事（提举皇城司副手，密折署名） ====================
// 用户确认：
// 开局 4 员，姓名从官员姓名库 scholar/martial 混用抽取；不入朝班、无立绘，只作密折署名。
// 六性格全备，但情报官偏持重：steady/upright/adaptable 权重提高。
// 任期错峰（约每 8~14 季退一人），另有低概率病故；离任时提举皇城司单独上奏告知原委与新补人名
//   此后密折署名自动换为新人。旧存档无此字段时懒初始化。

/** 情报官性格权重（合计 100）：持重/刚直/机变 偏重，强硬/懦弱/贪鄙 仍可出现 */
const GOUDANG_PERSONALITY_WEIGHTS: Record<PersonalityType, number> = {
  steady: 30, upright: 22, adaptable: 20, strong: 12, weak: 8, greedy: 8,
};

/** 任期限（季）：错峰，保证不会同季全换 */
const GOUDANG_TERM_MIN = 32;
const GOUDANG_TERM_MAX = 52;
/** 每季病故概率（0.15%，罕见意外）；开局前 8 季不判，避免刚立司就换人 */
const GOUDANG_DEATH_CHANCE = 0.0015;
const GOUDANG_DEATH_GRACE_TURNS = 8;

function pickGouDangPersonality(rng: SeededRng): PersonalityType {
  const order: PersonalityType[] = ['steady', 'upright', 'adaptable', 'strong', 'weak', 'greedy'];
  const roll = rng.int(1, 100);
  let acc = 0;
  for (const p of order) {
    acc += GOUDANG_PERSONALITY_WEIGHTS[p];
    if (roll <= acc) return p;
  }
  return 'steady';
}

/** 从 scholar/martial 混用姓名池抽一个不与在册官员重复的名字 */
function pickGouDangName(rng: SeededRng, usedNames: Set<string>): string {
  const useMartialGiven = rng.chance(0.5);
  const surnamePool = rng.pick([SURNAMES.qingliu, SURNAMES.xungui, SURNAMES.shijia, SURNAMES.haoqiang]);
  const givenPool = useMartialGiven ? GIVEN_NAMES.martial : GIVEN_NAMES.scholar;
  for (let i = 0; i < 90; i++) {
    const full = `${rng.pick(surnamePool)}${rng.pick(givenPool)}`;
    if (!usedNames.has(full)) { usedNames.add(full); return full; }
  }
  // 兜底：交叉两个池穷举
  for (const sn of surnamePool) {
    for (const gn of givenPool) {
      const full = `${sn}${gn}`;
      if (!usedNames.has(full)) { usedNames.add(full); return full; }
    }
  }
  const fallback = `${rng.pick(surnamePool)}${rng.pick(givenPool)}${rng.pick(givenPool)}`;
  usedNames.add(fallback);
  return fallback;
}

/**
 * 勾当官可靠度基线（按性格）。
 * 贪鄙易虚报、刚直持重较可信；其余居中。旧档缺省 normal，不回填。
 */
export function gouDangReliabilityFor(p: PersonalityType): GouDangReliability {
  if (p === 'greedy') return 'unreliable';
  if (p === 'upright' || p === 'steady') return 'reliable';
  return 'normal';
}

/** 开局生成 4 名勾当皇城司公事 */
export function createGouDangOfficers(rng: SeededRng, usedNames: Set<string>, turn = 1): GouDangOfficer[] {
  const out: GouDangOfficer[] = [];
  for (let i = 0; i < 4; i++) {
    const personality = pickGouDangPersonality(rng);
    out.push({
      id: `gd_${i + 1}`,
      name: pickGouDangName(rng, usedNames),
      personality,
      reliability: gouDangReliabilityFor(personality),
      appointedTurn: turn,
      // 任期错峰：第一位较早退，之后依次，避免同季全换
      retireTurn: turn + GOUDANG_TERM_MIN + Math.round(((GOUDANG_TERM_MAX - GOUDANG_TERM_MIN) * i) / 4) + rng.int(0, 3),
    });
  }
  return out;
}

/** 旧存档兼容：无勾当官字段时按当前在册姓名懒初始化 */
export function ensureGouDangOfficers(state: GameState): GouDangOfficer[] {
  if (!state.intelligence) return [];
  if (state.intelligence.gouDangOfficers && state.intelligence.gouDangOfficers.length > 0) {
    return state.intelligence.gouDangOfficers;
  }
  const used = new Set(Object.values(state.officials).map((o) => o.name));
  used.add(state.emperor?.emperorName ?? '');
  used.add(state.tutorial?.eunuchName ?? '');
  const rng = new SeededRng(state.rngSeed ^ 0x5a17);
  const fresh = createGouDangOfficers(rng, used, state.turn);
  state.intelligence.gouDangOfficers = fresh;
  return fresh;
}

/**
 * 清洗密档事实句：剥掉旧文案前缀（风闻／皇城司各色报／密档）与标签
 * 使嵌入"近日探得：…"后不再重复"风闻："；取首句作为展开前的"核心一句"。
 */
export function cleanIntelCore(raw: string): string {
  return raw
    .replace(/^【[^】]*】\s*/, '')
    .replace(/^臣勾当皇城司公事[^，。]*，恭问陛下圣安。近日探得：\s*/, '')
    .replace(/^(?:皇城司(?:密档|密报|耳目报|外报|边报|急报|民报)|外州风闻|风闻|边报)[：:]\s*/, '')
    .replace(/^(?:此为平时耳目所得)[^\s]*/, '')
    .trim();
}

/** 核心一句：清洗后的首句（截止第一个句号/叹号/问号），供 UI 默认显示 */
export function briefIntelCore(raw: string): string {
  const cleaned = cleanIntelCore(raw);
  const m = cleaned.match(/^[^。！？]+[。！？]?/);
  return (m ? m[0] : cleaned).trim();
}

/** 折子内只列事实首句；恭问候语、性格套语与署名全文仍留在皇城司卷宗 */
export function memorialIntelLine(text: string): string {
  const m = cleanIntelCore(text).match(/近日探得：\s*([^。！？]+[。！？]?)/);
  return m ? m[1].trim() : briefIntelCore(text);
}

/** 密折行文：按署名者性格改写套语，探得之事（core）原样嵌入 */
export function gouDangReportText(officer: GouDangOfficer, core: string): string {
  const fact = cleanIntelCore(core).replace(/[。！？；]+$/, '');
  const head = `臣勾当皇城司公事${officer.name}，恭问陛下圣安。近日探得：${fact}`;
  switch (officer.personality) {
    case 'strong':
      return `${head}。此事宜断不宜疑，臣愿以身任其责，若陛下犹豫，恐失先机。事关机密，谨以奏闻。`;
    case 'steady':
      return `${head}。臣再四核实，方敢上闻，愿陛下从容察之，勿轻生变。事关机密，谨以奏闻。`;
    case 'weak':
      return `${head}。臣识见浅薄，未敢臆断，惟陛下圣鉴裁之。事关机密，谨以奏闻。`;
    case 'adaptable':
      return `${head}。情形或有反复，臣当续探动静，随时再密奏以闻。事关机密，谨以奏闻。`;
    case 'upright':
      return `${head}。臣不敢以风闻诬人，亦不敢因避嫌而隐，据实直陈，唯公义是守。事关机密，谨以奏闻。`;
    case 'greedy':
      return `${head}。此中利弊非小，若陛下早作区处，于公家用度亦不无小补。事关机密，谨以奏闻。`;
  }
}

/** 本季从在任勾当官中轮值取一名署名 */
function pickReportingOfficer(state: GameState, rng: SeededRng): GouDangOfficer {
  const roster = ensureGouDangOfficers(state);
  return rng.pick(roster);
}

/**
 * 季末轮换：任期届满依次退休 / 低概率病故 → 提举皇城司单独上奏 → 补授新人。
 * 奏章走"court_event"归紫宸殿（内廷密折，不列朝班），choices 仅知会一项。
 */
function rotateGouDangOfficers(state: GameState, rng: SeededRng): void {
  if (!state.intelligence || state.intelligence.level === 0) return;
  const roster = ensureGouDangOfficers(state);
  if (roster.length === 0) return;
  const used = new Set(Object.values(state.officials).map((o) => o.name));
  used.add(state.emperor?.emperorName ?? '');
  used.add(state.tutorial?.eunuchName ?? '');
  roster.forEach((o) => used.add(o.name));

  const departures: { officer: GouDangOfficer; cause: 'retire' | 'death' }[] = [];
  for (const o of roster) {
    if (state.turn >= o.retireTurn) departures.push({ officer: o, cause: 'retire' });
    else if (state.turn - o.appointedTurn >= GOUDANG_DEATH_GRACE_TURNS && rng.chance(GOUDANG_DEATH_CHANCE)) {
      departures.push({ officer: o, cause: 'death' });
    }
  }
  if (departures.length === 0) return;

  const replacements: GouDangOfficer[] = [];
  for (const dep of departures) {
    const idx = roster.findIndex((o) => o.id === dep.officer.id);
    if (idx < 0) continue;
    const newcomerPersonality = pickGouDangPersonality(rng);
    const newcomer: GouDangOfficer = {
      id: `gd_${state.turn}_${dep.officer.id}`,
      name: pickGouDangName(rng, used),
      personality: newcomerPersonality,
      reliability: gouDangReliabilityFor(newcomerPersonality),
      appointedTurn: state.turn,
      retireTurn: state.turn + rng.int(GOUDANG_TERM_MIN, GOUDANG_TERM_MAX),
    };
    roster[idx] = newcomer;
    replacements.push(newcomer);
  }
  state.intelligence.gouDangOfficers = [...roster];

  // 提举皇城司单独上奏：告知离任原委与新补人名
  const chief = state.officials[state.intelligence.chiefId ?? '']?.name ?? '提举皇城司';
  const parts = departures.map((d, i) => {
    const r = replacements[i];
    const why = d.cause === 'death' ? '昨夜暴疾而亡' : '年高乞休，臣再三慰留不获';
    return `勾当皇城司公事${d.officer.name}${why}，遗下探察之任。臣谨于本司属吏中择${r?.name ?? '干员'}补授勾当皇城司公事，其人缜密寡言，堪胜密探之役。`;
  });
  const body = `臣${chief}顿首谨奏：${parts.join('')} 此后各处密探奏报，即令新补诸员轮次署名，直呈御前，不经外朝。事关机密，谨以奏闻。`;
  state.memorials.unshift({
    id: `mem_goudang_rotation_${state.turn}`,
    turn: state.turn,
    kind: 'court_event',
    eventTemplateId: `goudang_rotation_${state.turn}`,
    title: '提举皇城司奏勾当公事更替折',
    senderName: chief,
    senderOffice: '提举皇城司',
    senderFaction: 'imperial',
    body,
    resolved: false,
    choices: [{ id: 'ack', label: '知道了，照旧密探以闻', costEnergy: 0, hint: '知会折', style: 'secondary' }],
  });
  addRumorInternal(state, '宦官密报', `${chief}密奏：勾当皇城司公事${departures.map((d) => d.officer.name).join('、')}去任，已另补${replacements.map((r) => r.name).join('、')}，密折署名自此更易。`);
  // 季末内廷奏报写入结算框提示台账，不被统一换季提示覆盖
  pushSeasonNotice(state, `提举皇城司${chief}上《勾当公事更替折》，请至紫宸殿阅知。`);
}

/**
 * 中使差遣的宦官势力增幅：派遣本身 +2，查实（贪墨/结党）再 +3。
 * 同季第 n 次递减，避免缺额高时反复遣使令宦官一夜越线：
 *   第1次 2+3=5（查实）/ 2（未实） → 第2次 1+2=3 / 1 → 第3次 1+1=2 / 1 → 第4次起 0+1=1 / 0
 *
 * 可选 profile 来自 officeDutySystem.zhongshiFieldworkProfile——贪鄙者增幅减半、
 * 忠诚低者借案邀功额外 +1。不传 profile 的旧调用（荐举/恩荫/弹劾折）行为完全不变。
 */
export function chargeZhongshiEunuchPower(
  state: GameState,
  substantiated: boolean,
  profile?: { powerFactor?: number; extraPower?: number }
): number {
  ensurePurser(state);
  const intel = state.intelligence!;
  const n = (intel.zhongshiDispatchesThisTurn ?? 0) + 1;
  intel.zhongshiDispatchesThisTurn = n;
  const dispatch = n === 1 ? 2 : n <= 3 ? 1 : 0;
  const proof = substantiated ? (n === 1 ? 3 : n === 2 ? 2 : 1) : 0;
  const raw = dispatch + proof;
  const total = Math.max(0, Math.round(raw * (profile?.powerFactor ?? 1)) + (profile?.extraPower ?? 0));
  state.factions.eunuch.eventModifier = (state.factions.eunuch.eventModifier ?? 0) + total;
  return total;
}

/** 季末重置中使差遣计数（由 processIntelligenceSeason 调用） */
function resetZhongshiDispatchCount(state: GameState): void {
  if (state.intelligence) state.intelligence.zhongshiDispatchesThisTurn = 0;
}

/**
 * 紫宸殿定向密查（巡察中使）所得回灌皇城司卷宗。
 * 兑现宫城文档承诺"紫宸殿派出密查所得归入卷宗；卷宗旧账又是下次探查起点"：
 * 带 refKeys 供奏折界面匹配"相关密档"，并可作为后续弹劾强证的真实在案条目。
 * 注意：写入卷宗 ≠ 设司；未设司时密档仍不作强证（见 impeachmentSystem.evidenceOf）。
 */
export function noteZhongshiDossier(
  state: GameState,
  opts: { target: string; text: string; refKeys: string[] }
): void {
  ensurePurser(state);
  const intel = state.intelligence!;
  const reporter = pickReportingOfficer(state, new SeededRng(state.rngSeed + state.turn * 31 + 7));
  intel.surveillanceLog = [
    ...(intel.surveillanceLog ?? []),
    {
      turn: state.turn,
      ...intelStamp(state),
      target: opts.target,
      text: gouDangReportText(reporter, opts.text),
      core: opts.text,
      reporterName: reporter.name,
      category: 'command' as const,
      refKeys: opts.refKeys,
      reliability: applyReporterReliability(state, 55 + (intel.level || 1) * 8, reporter.name),
      intelLevel: (intel.level || 1) as 1 | 2 | 3,
    },
  ].slice(-60);
}

/**
 * 举荐折生成时，依皇城司等级写入一条"事前广域密档"关联风闻。
 * 该风闻仅凭平时耳目所得，未必针对本次举荐；present 为false 表示本季未探到此人风闻
 * 由调用方按等级概率决定，体现"情报未必与当前决策相关、须玩家自判"。
 */
export function noteRecommendationIntel(
  state: GameState,
  opts: {
    present: boolean;
    candId: string;
    candName: string;
    countyId: string;
    countyName: string;
    entryPath: string;
    factionName: string;
    corruption: number;
    isNepotism: boolean;
    recommendsName: string;
    /** 举主 ID，用于把疑点归集到举主卷宗；缺省不挂载 */
    recommendId?: string;
  }
): void {
  if (!state.intelligence || state.intelligence.level === 0 || !opts.present) return;
  const level = state.intelligence.level;
  let text: string;
  // 折中口径（弱相关+噪声）：常态按操守分档，掺约四分之一跨档噪声行迹
  // 玩家不得单凭一条见闻断定操守。噪声用独立派生种子判定。
  const noisy = new SeededRng(state.rngSeed ^ (state.turn * 97 + opts.candId.length * 13)).chance(0.25);
  if (level === 1) {
    text = `风闻：${opts.candName}乡里稍有议论，未详其故。`;
  } else if (opts.corruption >= 60 && !noisy) {
    text = level >= 3
      ? `密档：有人见${opts.candName}广置田产、数与本地富户往来，账房出入频仍（出${opts.entryPath}）。`
      : `密档：近闻${opts.candName}置产颇多，与富户往来。`;
  } else if (opts.corruption >= 60 && noisy) {
    // 跨档噪声：贪者亦有勤谨之时，密探只撞见片段
    text = `密档：有人见${opts.candName}连日坐堂理事、亲批案牍，未见异客（出${opts.entryPath}）。`;
  } else if (opts.isNepotism) {
    text = level >= 3
      ? `密档：有人见${opts.candName}与${opts.recommendsName}数度同席，两家往还见于乡里。`
      : `密档：近闻${opts.candName}与举荐之家往还，未详其故。`;
  } else if (noisy) {
    // 跨档噪声：廉者亦有宴饮往来，密探只撞见片段
    text = `密档：有人见${opts.candName}数与本地富户宴饮往来，宾主未详（出${opts.entryPath}）。`;
  } else {
    text = `密档：${opts.candName}（${opts.entryPath}出身，${opts.factionName}）平日履历如常，未见异闻。`;
  }
  const reporter = pickReportingOfficer(state, new SeededRng(state.rngSeed ^ (state.turn * 31 + opts.candId.length)));
  const coreText = `${text} 此为平时耳目所得，未必针对本次举荐，亦未必属实。`;
  const entry: IntelLogEntry = {
    turn: state.turn,
    ...intelStamp(state),
    target: opts.candName,
    text: gouDangReportText(reporter, coreText),
    core: coreText,
    reporterName: reporter.name,
    category: 'local_official',
    // 署名勾当官可靠度修正（平时耳目密档）
    reliability: applyReporterReliability(state, 45 + (state.intelligence.level || 1) * 10, reporter.name),
    refKeys: [
      `candidate:${opts.candId}`,
      `county:${opts.countyId}`,
      ...(opts.recommendId ? [`official:${opts.recommendId}`] : []),
    ],
  };
  state.intelligence.surveillanceLog = [...(state.intelligence.surveillanceLog ?? []), entry].slice(-60);
}

/** 投资升级皇城司（0→1→2→3）。返回是否成功。 */
export function upgradeIntelligence(prev: GameState): GameState {
  const state: GameState = structuredClone(prev);
  ensurePurser(state);
  const cur = state.intelligence!.level;
  if (cur === 0) {
    // 玩家自建察微局：只受内帑银两限制（足六万两即可拨银立局），不待满八季、不待提举奏请
    const cost = INTEL_UPGRADE_COST[1];
    ensurePurser(state);
    if (state.imperialPurser!.balance < cost) {
      state.toastMessage = `内帑不足。自建察微局需银 ${cost} 两，今内帑仅 ${state.imperialPurser!.balance} 两。`;
      return state;
    }
    approveIntelEstablishment(state);
    if ((state.intelligence!.level ?? 0) <= cur) {
      state.toastMessage = `内帑不足。自建察微局需银 ${cost} 两。`;
      return state;
    }
    // 若已有未决奏请折，一并销案，避免两入口重复裁决
    for (const m of state.memorials) {
      if (!m.resolved && m.kind === 'intel_establishment') {
        m.resolved = true;
        m.resolutionNote = '朱批：朕已自拨内帑建察微局，此请不必再议。';
      }
    }
    const eunuch = state.tutorial?.eunuchName ?? '王谨';
    state.toastMessage = `${eunuch}叩首：「奉旨拨内帑 ${cost} 两，于皇城司置察微局、募密探，勾当公事四员轮值密奏，直达御前。」`;
    return state;
  }
  if (cur >= 3) {
    state.toastMessage = '皇城司已臻洞察之境，无再升之阶。';
    return state;
  }
  const next = (cur + 1) as 1 | 2 | 3;
  const cost = INTEL_UPGRADE_COST[next];
  if (state.imperialPurser!.balance < cost) {
    state.toastMessage = `内帑不足。升至${['', '风闻', '密档', '洞察'][next]}需银 ${cost} 两，今内帑仅 ${state.imperialPurser!.balance} 两。`;
    return state;
  }
  state.imperialPurser!.balance -= cost;
  state.intelligence!.level = next;
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  state.toastMessage = `${eunuch}叩首：「皇城司已立，规模晋至${['', '风闻', '密档', '洞察'][next]}。此后天子耳目，无远弗届。」（耗内帑 ${cost} 两）`;
  return state;
}

/** 派系态势叙述（按情报等级细化，不出精确数字） */
function factionIntelText(state: GameState, faction: FactionId, power: number, favor: number, level: number): string {
  const powerDesc = power >= 180 ? '势焰熏天' : power >= 120 ? '枝叶繁茂' : power >= 70 ? '根基尚稳' : '气象萎缩';
  const favorDesc = favor >= 80 ? '感戴圣恩' : favor >= 60 ? '恭顺' : favor >= 40 ? '观望' : '怨望渐生';
  const meta: Record<FactionId, string> = {
    qingliu: '清流', xungui: '勋贵', shijia: '世家', haoqiang: '豪强', eunuch: '宦官', imperial: '皇权',
  };
  const name = meta[faction];
  // 密探等级 ≥2 才补一句定性士风；开关关闭时返回空串，文案与基线一致
  const stance = level >= 2 ? factionStanceTrendSentence(state, faction) : '';
  const tail = stance ? `；${stance}` : '';
  if (level <= 1) return `${name}：${powerDesc}，${favorDesc}。`;
  if (level === 2) return `${name}：${powerDesc}，${favorDesc}${tail}；近闻其党羽有所动作，动向尚可追踪。`;
  return `${name}：${powerDesc}，${favorDesc}${tail}；其部曲往来、私下表态与谋划，密档皆有脉络可循。`;
}

/**
 * 解析一条差遣命令的叙述式结果（供季末结算复用；state 为已克隆的实时状态）。
 * 支持定向目标；回报带可靠度与线人深度，低可靠度明写"未确"，不可作实据。
 */
function resolveIntelCommandContent(
  state: GameState,
  command: IntelCommand,
  rng: SeededRng,
  targetId?: string
): { text: string; target: string; refOfficialId?: string; depthKey?: string; reliability: number; depth: number; fabricated: boolean; claimKey?: string } {
  const intel = state.intelligence!;
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  // 宿卫太监/巡察中使协理密查、监军督公参详边报：在任且操守尚可则探访更详，贪鄙则反致误报
  const probeLevel = (intel.level ?? 0) + eunuchIntelBonus(state, 'investigate') + chiefIntelAbility(state);
  const frontierLevel = (intel.level ?? 0) + eunuchIntelBonus(state, 'frontier') + chiefIntelAbility(state);
  let effectiveTargetId = targetId; // 定向失效（离任/不存在）时回退实际探得对象，线人深度记在实际对象上
  let target = '朝局';
  let text = '';
  let refOfficialId: string | undefined;
  let fabricated = false;
  let claimKey: string | undefined;
  let reliabilityMod = 0;

  switch (command) {
    case 'observe_court': {
      const factions: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'];
      const reports = factions.map((f) => factionIntelText(state, f, state.factions[f].power, state.factions[f].favor, intel.level));
      intel.factionReports = Object.fromEntries(factions.map((f) => [f, factionIntelText(state, f, state.factions[f].power, state.factions[f].favor, intel.level)]));
      text = `${eunuch}密奏朝局：${reports.join(' ')}`;
      break;
    }
    case 'spy_officials': {
      const pool = Object.values(state.officials).filter((o) => o.status === 'active');
      // 定向：下拉选定官员则只察此人；目标已离任/不存在则退回随机，并在回报中说明
      const directed = targetId ? state.officials[targetId] : undefined;
      const off = directed && directed.status === 'active' ? directed : (pool.length ? rng.pick(pool) : undefined);
      effectiveTargetId = off?.id;
      target = off?.name ?? '某臣';
      if (!off) {
        text = '无在京官员可察。';
      } else {
        fabricated = maybeFabricateOfficialIntel(state, command, off.id);
        const burned = maybeBurnEvidence(state, off.id);
        reliabilityMod = counterIntelReliabilityModifier(off) + (burned ? -12 : 0);
        claimKey = fabricated ? `fabricated:${off.id}` : `spy_officials:${off.id}`;
        // 密探只报可观察行迹，不下贪/廉的臆断结论，由玩家自行研判。
        // 折中口径（弱相关+噪声）：每档 4 项恒长，主档 3 项 + 跨档噪声 1 项——
        // 贪者可能撞见其勤谨一面、廉者也可能被见与富户往来，玩家不得单凭一条见闻断定操守。
        // 噪声靠「替换数组内某项」实现，数组长度与 rng.pick 次数均不变，零主 RNG 漂移。
        const observedEvents = off.corruption >= 70
          ? ['数与辖内盐商宴饮，赠遗往来不绝', '遣人赴举主宅第，往还频仍', '私置田产，账目不令外人过目', '近日有人见其亲批案牍']
          : off.corruption >= 45
          ? ['与本地富户数度往来', '赴举主宅第议事', '近置田宅一处', '近日有人见其坐堂理事']
          : ['亲赴乡间踏勘田契', '案牍多亲自批阅', '连日坐堂理事', '数与本地富户宴饮'];
        const detail = probeLevel >= 2
          ? `密档记其${off.hiddenTrait ?? '性情未详'}，近日有人见其${rng.pick(observedEvents)}。`
          : probeLevel >= 1 ? '风闻其近日颇有往来，细情未明。' : '仅得风闻，难辨虚实。';
        // 构陷密档外观与普通密档一致，只在内部标记并略降可靠度。
        text = fabricated
          ? `皇城司密报${off.name}（${off.officeLabel}）：${fabricatedIntelDetail(off.id)}`
          : `皇城司密报${off.name}（${off.officeLabel}）：${detail}`;
        if (burned) text += '（其人近日遣人焚帐，形迹可疑。）';
        // 刺百官不再只是文本——提升掌握度并写入可引用的密档备注
        if (probeLevel >= 1) {
          off.intelLevel = (Math.max(off.intelLevel ?? 0, 1)) as typeof off.intelLevel;
        }
        // 密档引用键始终登记，供三法司函询/主动移文按人扫描
        // 反侦察特质改变写入御前私藏笔记的门槛，但构陷条仍可被移文。
        if (probeLevel >= 2) {
          refOfficialId = off.id;
          const noteReliability = intelReliability(state, command, off.id) + reliabilityMod;
          if (noteReliability >= secretNoteThreshold(off)) {
            // 皇城司密查属御前私藏，写入 secretNotes 而非外朝旧案卷 dossierNotes
            // 只有经三法司函询/主动移文（transferredDossiers）后方可作弹劾证据。
            off.secretNotes = [...(off.secretNotes ?? []), text.replace(/^皇城司密报/, '')].slice(-8);
          }
        }
      }
      break;
    }
    case 'probe_factions': {
      const factions: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'];
      const directedF = factions.find((fid) => fid === targetId);
      const f = directedF ?? (rng.pick(factions) ?? 'qingliu');
      effectiveTargetId = f;
      const factionNames: Record<FactionId, string> = { qingliu: '清流', xungui: '勋贵', shijia: '世家', haoqiang: '豪强', eunuch: '宦官', imperial: '皇权' };
      target = factionNames[f] ?? '某派';
      text = intel.level >= 2
        ? `探得${target}近日私下聚议，意在${rng.pick(['朝中人事', '田赋改制', '边镇粮饷', '储位之事'])}，已有端倪可查。`
        : `${target}似有异动，风闻未确，尚须再探。`;
      // 探派系更新 factionReports（此前只写不读的死数据），供 UI 派系态势面板消费
      intel.factionReports = {
        ...(intel.factionReports ?? {}),
        [f]: factionIntelText(state, f, state.factions[f].power, state.factions[f].favor, intel.level),
      };
      break;
    }
    case 'watch_frontier': {
      const frontierKeys: ('beidi' | 'xirong' | 'nanman')[] = ['beidi', 'xirong', 'nanman'];
      const directedFk = frontierKeys.find((fk) => fk === targetId);
      const fk = directedFk ?? rng.pick(frontierKeys);
      effectiveTargetId = fk;
      const fr = state.frontiers[fk];
      const frontier = fr?.name ?? '沿边';
      target = frontier;
      const level = rng.int(1, 4);
      // 专项监边境仅列人口/部众/据点守军与攻前调动迹象，详尽程度随级别与探报强度递进。
      const detail = Math.max(2, frontierLevel) + (level >= 3 ? 1 : 0);
      text = foreignIntelText(state, fk, detail, (fr?.threatLevel ?? 1) >= 4 || (fr?.pressure ?? 0) >= 60);
      if (state.frontiers[fk]) state.frontiers[fk].lastIntelTurn = state.turn;
      break;
    }
    case 'counterintelligence': {
      target = '反间';
      const exposed = probeLevel >= 3;
      const contradictions = markContradictionsFromCounterintelligence(state);
      const borderContradictions = markFrontierReportContradictions(state);
      text = exposed
        ? `反间奏效：已察出${rng.pick(['某臣', '某宦', '某镇将'])}暗通外敌之迹象，密档在案，陛下可早图之。`
        : `反间初施：捕获一二奸细口供，然牵连未广，尚待深挖。`;
      if (contradictions > 0) {
        text += `（反间勘疑：近有${contradictions}条密档词气相类而互见抵牾，宜再勘虚实。）`;
      }
      if (borderContradictions > 0) {
        text += `（边报勘疑：近有${borderContradictions}条边报互见抵牾，所报斩获或边情未可尽信。）`;
      }
      // 反间不再只是文本——瓦解奸细网络，微降叛乱压力；功深则宦官势力稍抑（内廷自查）
      state.rebellionPressure = clamp(state.rebellionPressure - (exposed ? 3 : 1), 0, 100);
      if (exposed) state.factions.eunuch.eventModifier = (state.factions.eunuch.eventModifier ?? 0) - 1;
      break;
    }
  }

  // 修正风闻档里混入的英文
  text = text.replace('recently', '近日');
  const reliability = clamp(intelReliability(state, command, effectiveTargetId) + reliabilityMod, 20, 95);
  const depthKey = intelTargetKey(command, effectiveTargetId);
  const depth = (depthKey && intel.informantDepth?.[depthKey]) || 0;
  // 可靠度低则明写未确；线人深则额外补一句"已布线人"之类实感描述
  const hedge = reliability < 45 ? '（风闻未确，未可据以定罪，宜再察。）'
    : reliability < 62 ? '（所探尚有疑隙，宜再核实。）' : '';
  const depthNote = depth >= 2 ? `（此目标线人${informantDepthLabel(depth)}，所报较前详实。）` : '';
  return { text: `${text}${hedge}${depthNote}`, target, refOfficialId, depthKey, reliability, depth, fabricated, claimKey };
}

/**
 * 皇城司五命令。点击当次按比例扣内帑并入待结算队列；叙述式结果改为下季季末统一结算写入 surveillanceLog。
 * 这样"差遣"与"结果"分离：本季下令，换季方见回报，不再即时出结果。
 * 皇城司直属皇权，差遣不产生"朝野疑忌"。
 */
export function intelligenceCommand(prev: GameState, command: IntelCommand, targetId?: string): GameState {
  const state: GameState = structuredClone(prev);
  ensurePurser(state);
  const intel = state.intelligence!;
  if (intel.level === 0) {
    state.toastMessage = '察微局尚未置备，无从差遣。可拨内帑六万两自建察微局，或俟提举皇城司奏请置局募密探，御批准奏后差遣。';
    return state;
  }
  const kind = INTEL_TARGET_KIND[command];
  if (kind !== 'none' && !targetId) {
    state.toastMessage = '请先择定差遣目标（官员／派系／外族），再行下令。';
    return state;
  }
  const cost = intelCommandCost(state.imperialPurser!.balance, command);
  if (state.imperialPurser!.balance < cost) {
    state.toastMessage = `内帑不足，此项差遣需 ${cost} 两。`;
    return state;
  }
  state.imperialPurser!.balance -= cost;
  intel.pendingCommands = [
    ...(intel.pendingCommands ?? []),
    { command, orderedTurn: state.turn, targetId },
  ];
  const label: Record<IntelCommand, string> = {
    observe_court: '察朝局', spy_officials: '刺百官', probe_factions: '探派系', watch_frontier: '监边境', counterintelligence: '反间',
  };
  const targetName = targetId
    ? (kind === 'official' ? state.officials[targetId]?.name
      : kind === 'faction' ? ({ qingliu: '清流', xungui: '勋贵', shijia: '世家', haoqiang: '豪强', eunuch: '宦官' } as Record<string, string>)[targetId]
      : state.frontiers[targetId as 'beidi' | 'xirong' | 'nanman']?.name) ?? '该处'
    : '';
  state.toastMessage = `已差遣「${label[command]}${targetName ? `·${targetName}` : ''}」，按内帑抽${Math.round(COMMAND_COST_POLICY[command].percent * 100)}%耗银 ${cost} 两；密报将于下季季末呈报。`;
  return state;
}

/** 季末结算本季之前下令的差遣，生成叙述式密报（由 processIntelligenceSeason 调用） */
function settlePendingCommands(state: GameState, rng: SeededRng): void {
  const intel = state.intelligence;
  if (!intel || !intel.pendingCommands?.length) return;
  const orders = intel.pendingCommands;
  intel.pendingCommands = [];
  for (const order of orders) {
    const { text, target, refOfficialId, depthKey, reliability, depth, fabricated, claimKey } = resolveIntelCommandContent(state, order.command, rng, order.targetId);
    const reporter = pickReportingOfficer(state, rng);
    // 构陷条自身可靠度略低；署名勾当官可靠度再影响成文密档可信度（不改变判定阈值）
    const baseReliability = applyFabricationReliability(reliability, fabricated);
    const filedReliability = applyReporterReliability(state, baseReliability, reporter.name);
    // 同目标每次差遣加深线人经营（上限5）；可靠度缓存供 UI 提示"再察可核实"
    const newDepth = depthKey ? Math.min(5, depth + 1) : 0;
    if (depthKey) {
      intel.informantDepth = { ...(intel.informantDepth ?? {}), [depthKey]: newDepth };
      intel.reliabilityByTarget = { ...(intel.reliabilityByTarget ?? {}), [depthKey]: filedReliability };
    }
    intel.surveillanceLog = [
      ...(intel.surveillanceLog ?? []),
      {
        turn: state.turn,
        ...intelStamp(state),
        target,
        text: gouDangReportText(reporter, text),
        core: text,
        reporterName: reporter.name,
        category: 'command' as const,
        // 刺百官的密档带 official:xxx 键，方能被三法司函询/主动移文扫描到
        refKeys: refOfficialId ? [order.command, `official:${refOfficialId}`] : [order.command],
        reliability: filedReliability,
        informantDepth: newDepth,
        fabricated,
        claimKey,
      },
    ].slice(-60);
  }
}

/**
 * 秘密赏赐拉拢官员：耗内帑提升其忠诚度（不经过外朝）。
 * 同一对象边际递减——第 n 次增益 = 12×0.65^(n-1)，下限 2
 * 内帑花费不变，故反复密赐同一人渐不划算，须另择对象或改用其他手段。
 */
export function bribeLoyaltyGain(priorCount: number): number {
  return Math.max(2, Math.round(12 * Math.pow(0.65, Math.max(0, priorCount))));
}

export function bribeOfficial(prev: GameState, officialId: string): GameState {
  const state: GameState = structuredClone(prev);
  ensurePurser(state);
  const off = state.officials[officialId];
  if (!off || off.status !== 'active') {
    state.toastMessage = '此人非在任官员，无从赏赐。';
    return state;
  }
  const cost = BRIBE_OFFICIAL_COST;
  if (state.imperialPurser!.balance < cost) {
    state.toastMessage = `内帑不足，秘密赏赐需 ${cost} 两。`;
    return state;
  }
  const purser = state.imperialPurser!;
  const prior = purser.bribeCounts?.[officialId] ?? 0;
  const gain = bribeLoyaltyGain(prior);
  purser.bribeCounts = { ...(purser.bribeCounts ?? {}), [officialId]: prior + 1 };
  state.imperialPurser!.balance -= cost;
  state.imperialPurser!.totalBribes = (state.imperialPurser!.totalBribes ?? 0) + cost;
  off.loyalty = clamp(off.loyalty + gain, 0, 100);
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  // 兑现"频赐招风议"——第3次起清流好感递减，并留风闻；内帑私赏终究瞒不过外朝
  const count = (state.imperialPurser!.bribeCount ?? 0) + 1;
  state.imperialPurser!.bribeCount = count;
  let windfall = '';
  if (count >= 3) {
    const outrage = Math.min(6, count - 2);
    state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - outrage, 0, 100);
    windfall = `然内廷私赏屡见，清流渐有非议（第${count}次）。`;
    addRumorInternal(state, '朝野风闻', `近闻内帑频有密赐，第${count}次赏及${off.name}，清流窃议天子以私恩笼络，恐非朝廷之福。`);
  }
  state.toastMessage = `${eunuch}密奏：已从内帑拨银 ${cost} 两密赐${off.name}，忠心${getQualitativeFavorDelta(gain)}${prior > 0 ? `（此前已赐${prior}次，恩宠渐腻）` : ''}。${windfall || '此事不经外朝。'}`;
  return state;
}

/** 情报条目类型（权重抽取用） */
type IntelCategory = IntelLogEntry['category'];

/** 候选情报：含目标去重键、展示文本与类别 */
interface IntelCandidate {
  key: string;
  target: string;
  text: string;
  category: IntelCategory;
  refKeys?: string[];
  priority: number; // 数字越大越优先（紧急插队用高值）
  urgent?: boolean; // 急报标记：灾情/重大边情，供密档页置顶
}

/** 判定目标是否处于 2 季冷却期内（同一对象 2 季内不重复上报） */
function isCoolingDown(state: GameState, key: string): boolean {
  const last = state.intelligence?.recentIntelTargets?.[key];
  return last !== undefined && state.turn - last < 2;
}

/** 记录本季上报目标的回合，供冷却判定 */
function markIntelTarget(state: GameState, key: string): void {
  if (!state.intelligence) return;
  if (!state.intelligence.recentIntelTargets) state.intelligence.recentIntelTargets = {};
  state.intelligence.recentIntelTargets[key] = state.turn;
}

/** 取冷却池外的候选；全在冷却则返回空数组（该类别本季跳过） */
function freshCandidates(state: GameState, list: IntelCandidate[]): IntelCandidate[] {
  return list.filter((c) => !isCoolingDown(state, c.key));
}

/** 从候选池按权重抽 count 条，抽后标记冷却；同季同 key 不重复 */
function drawIntel(
  state: GameState,
  rng: SeededRng,
  pool: IntelCandidate[],
  count: number
): IntelCandidate[] {
  const drawn: IntelCandidate[] = [];
  const usedKeys = new Set<string>();
  const available = freshCandidates(state, pool).filter((c) => !usedKeys.has(c.key));
  for (let i = 0; i < count && available.length > 0; i++) {
    const pick = rng.pick(available);
    drawn.push(pick);
    usedKeys.add(pick.key);
    // 从候选池移除已抽中的同 key 项
    for (let j = available.length - 1; j >= 0; j--) {
      if (available[j].key === pick.key) available.splice(j, 1);
    }
  }
  return drawn;
}

/**
 * 折中口径（弱相关+噪声）：常态密报行迹按操守分档，贪者多行迹可疑、廉者多行迹清白
 * 但每档掺 1 项跨档噪声行迹，玩家不得单凭一条见闻断定操守。
 * 实现：按 corruption 确定性选数组（不掷 RNG），各档恒 4 项 → 调用处 rng.pick 次数与索引计算不变，零漂移。
 */
function observedCapitalEvents(corruption: number): string[] {
  if (corruption >= 60) return ['数度赴某第私会', '于值房与人低语移时', '遣人于近郊看验田宅', '连日入直，未见他客'];
  if (corruption >= 40) return ['于值房与人低语移时', '遣人于近郊看验田宅', '连日入直，未见他客', '赴某第议事，宾主未详'];
  return ['连日入直，未见他客', '案牍多亲自批阅', '循例巡察直房', '于值房与人低语移时'];
}

function observedLocalEvents(corruption: number): string[] {
  if (corruption >= 60) return ['数与本地豪右宴饮', '连日遣人催征积欠', '有人见其遣人赴富户宅第', '有人见其赴乡间踏勘田契'];
  if (corruption >= 40) return ['数与本地豪右宴饮', '连日遣人催征积欠', '有人见其赴乡间踏勘田契', '常见其亲坐堂前理事'];
  return ['有人见其赴乡间踏勘田契', '常见其亲坐堂前理事', '案牍多亲自批阅', '数与本地豪右宴饮'];
}

/**
 * 异族三族秘报——只列可观察事实并标注「据边臣密报」来源，详尽程度随情报级别递进。
 * 依托引擎既有的丁口同比、部众规模、据点守军规模、威胁阶与压力累积纯派生
 * 攻前（压力升高／威胁将升阶）补「斥候频繁出动、沿边巡骑增多、边市商旅骤减、控弦之众增多」等调动迹象
 * 便于玩家预见进犯方向、提前部署；不露内部数值。
 */
function foreignIntelText(
  state: GameState,
  fk: 'beidi' | 'xirong' | 'nanman',
  level: number,
  urgent: boolean,
): string {
  const fr = state.frontiers[fk];
  const name = fr.name;
  const pop = factionPopulation(state, fk);
  const strength = factionStrengthBrief(pop);
  const cur = pop;
  const last = fr.lastYearPopulation ?? cur;
  const diff = cur - last;
  const trend = diff > cur * 0.02 ? '生齿渐蕃' : diff < -cur * 0.02 ? '生齿稍耗' : '生齿持平';
  const zones = Object.values(state.frontierZones).filter(
    (z) => z.factionId === fk && z.status !== 'annexed',
  );
  const maxTroops = zones.reduce((m, z) => Math.max(m, enemyTroopsOf(z, state)), 0);
  const garrison = enemyTroopsEstimate(maxTroops);
  // 接壤道名取自该族未并版图据点的 linkedDaoId（去重、动态取名，兼容旧档，不硬编码）
  const linkedDaoNames = Array.from(
    new Set(zones.map((z) => z.linkedDaoId).filter(Boolean)),
  )
    .map((id) => state.daos[id]?.name)
    .filter((n): n is string => Boolean(n));
  const direction = linkedDaoNames.length ? `，恐指向${linkedDaoNames.join('、')}` : '';
  // 攻前迹象：威胁达高阶，或压力已积至将升阶（纯读，不外露数值）
  const stirring = urgent || fr.pressure >= 60;
  const source = '据边臣密报';

  if (level <= 1) {
    return stirring
      ? `皇城司急报：${source}，${name}近塞斥候往来频仍、沿边巡骑增多${direction}，边情吃紧。`
      : `边报：${source}，${name}${strength}，斥候巡边如旧、边市交易平稳。`;
  }
  if (level === 2) {
    return stirring
      ? `皇城司急报：${source}，${name}${strength}，${trend}；近塞斥候频繁出动、沿边巡骑较常时增多、边市商旅骤减，其控弦之众近来增多${direction}，边情吃紧。`
      : `皇城司边报：${source}，${name}${strength}，${trend}；沿边诸栅守军${garrison}，斥候巡边如旧、边市交易平稳，未见增兵迹象。`;
  }
  return stirring
    ? `皇城司急报：${source}，${name}${strength}，${trend}；沿边诸栅守军${garrison}，近塞斥候频繁出动、沿边巡骑较常时增多、边市商旅骤减，其控弦之众近来增多${direction}，边情吃紧，宜早为边备。`
    : `皇城司边报：${source}，${name}${strength}，${trend}；沿边诸栅守军${garrison}，斥候巡边如旧、边市交易平稳，未见增兵迹象。`;
}

/** 按类别收集本季全部候选情报（无所不查：官/民/灾/边/派） */
function collectIntelCandidates(state: GameState, rng: SeededRng): IntelCandidate[] {
  const out: IntelCandidate[] = [];
  const level = state.intelligence!.level;
  const capDetail = level >= 3;

  // — 在京官员（中枢各职 + 翰林待诏，权重3，保底1条）——
  const capitalOfficeIds = new Set(Object.values(state.centralOffices).map((s) => s.holderId).filter(Boolean));
  const capitalOffs = Object.values(state.officials).filter(
    (o) => o.status === 'active' && (capitalOfficeIds.has(o.id) || o.hanlinWaiting)
  );
  for (const o of capitalOffs.slice(0, 12)) {
    // 折中：行迹按操守弱相关分档并掺跨档噪声；各档恒 4 项，rng.pick 次数与索引不变。
    const behavior = rng.pick(observedCapitalEvents(o.corruption));
    out.push({
      key: `capital:${o.id}`,
      target: o.name,
      category: 'capital_official',
      refKeys: [`official:${o.id}`],
      priority: 2,
      text: level >= 2
        ? `皇城司耳目报：${o.name}近日${behavior}，${capDetail ? `密档记其${o.hiddenTrait ?? '性情未详'}。` : '尚在留意。'}`
        : `风闻：${o.name}略有动静，未详。`,
    });
  }

  // — 地方官（道府县级，权重1，频率低于京官）——
  const localOffs = Object.values(state.officials).filter(
    (o) => o.status === 'active' && !capitalOfficeIds.has(o.id) && o.officeId
  );
  for (const o of localOffs.slice(0, 20)) {
    // 折中：行迹按操守弱相关分档并掺跨档噪声；各档恒 4 项，rng.pick 次数与索引不变。
    const behavior = rng.pick(observedLocalEvents(o.corruption));
    out.push({
      key: `local:${o.id}`,
      target: o.name,
      category: 'local_official',
      refKeys: [`official:${o.id}`, o.officeId ? `office:${o.officeId}` : ''].filter(Boolean),
      priority: 1,
      text: level >= 2
        ? `皇城司外报：${o.name}（${o.officeLabel}）${behavior}，${capDetail ? `卷宗附其${o.hiddenTrait ?? '性情未详'}。` : '道路辽远，尚在续报。'}`
        : `外州风闻：${o.name}近况未详。`,
    });
  }

  // — 边境（边境道/堡寨官 + 异族边情，权重2）——
  const atWarNow = state.campaigns.length > 0;
  const frontierDaos = Object.values(state.daos).filter((d) => d.isFrontier);
  for (const d of frontierDaos) {
    const beaconUp = rng.chance(0.25);
    const borderUrgent = atWarNow || beaconUp;
    out.push({
      key: `border:${d.id}`,
      target: d.name,
      category: 'border',
      refKeys: [`dao:${d.id}`],
      priority: borderUrgent ? 5 : 2,
      urgent: borderUrgent,
      // 改列探报可见迹象，不写「对面举烽燧/大军调动」这类我方无从直见之语。
      text: borderUrgent
        ? `皇城司急报：${d.name}${atWarNow ? '沿边巡逻骑马骤增、斥候往来频仍、边市商旅稀绝，恐有大股异动' : '斥候见沿边巡骑较常时增多，边情吃紧'}，边将已增哨探。`
        : level >= 2
        ? `皇城司边报：${d.name}${capDetail ? `斥候巡边如常、城防${rng.pick(['修整', '仍旧'])}。` : '边情尚在监察。'}`
        : `边报：${d.name}略有风闻。`,
    });
  }
  const frontierKeys: ('beidi' | 'xirong' | 'nanman')[] = ['beidi', 'xirong', 'nanman'];
  for (const fk of frontierKeys) {
    const fr = state.frontiers[fk];
    const name = fr.name;
    const urgent = fr.threatLevel >= 4;
    out.push({
      key: `foreign:${fk}`,
      target: name,
      category: 'foreign',
      refKeys: [`frontier:${fk}`],
      priority: urgent ? 5 : 2,
      urgent,
      // 异族秘报按级别列人口/部众/据点守军与攻前调动迹象，一律标来源、不露数值。
      text: foreignIntelText(state, fk, level, urgent),
    });
  }
  const fortCounties = Object.values(state.counties).filter((c) => c.isFrontierFort).slice(0, 6);
  for (const c of fortCounties) {
    out.push({
      key: `fort:${c.id}`,
      target: c.name,
      category: 'border',
      refKeys: [`county:${c.id}`],
      priority: 2,
      text: level >= 2
        ? `皇城司边报：${c.name}堡寨${rng.pick(['守备严整', '兵员稍缺', '互市平稳'])}。`
        : `边报：${c.name}略有动静。`,
    });
  }

  // — 灾情密报由 disasterSystem.reportDisasterIntel 统一产出（核验式/风闻级，全部标急报），此处不再重复 ——

  // — 民情（民心低/流民多/峒民怨恨/抗税，权重1）——
  const unrestCounties = Object.values(state.counties)
    .filter((c) => c.morale < 45 || c.refugees > 40 || (c.manUnrest ?? 0) > 30 || (c.taxResistance ?? 0) > 0)
    .slice(0, 10);
  for (const c of unrestCounties) {
    const signal = c.refugees > 40 ? '流民渐聚' : (c.manUnrest ?? 0) > 30 ? '峒民怨望' : (c.taxResistance ?? 0) > 0 ? '抗税之议渐起' : '乡间嗟怨';
    out.push({
      key: `civil:${c.id}`,
      target: c.name,
      category: 'civil',
      refKeys: [`county:${c.id}`],
      priority: level >= 2 ? 2 : 1,
      text: level >= 2 ? `皇城司民报：${c.name}${signal}，${capDetail ? '已有端倪可查。' : '尚在留意。'}` : `风闻：${c.name}民情略有不安。`,
    });
  }

  // — 派系动向（权重1）——
  const factions: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang', 'eunuch'];
  for (const f of factions) {
    out.push({
      key: `faction:${f}`,
      target: f,
      category: 'faction',
      refKeys: [`faction:${f}`],
      priority: 1,
      text: level >= 2 ? factionIntelText(state, f, state.factions[f].power, state.factions[f].favor, level) : `风闻：朝中有所动作，未详。`,
    });
  }
  return out;
}

/**
 * 每季内帑收支 + 主动耳目奏报（由 advanceSeason 在季末调用）
 * 内帑五项来源：夏税拨付5% + 皇庄皇店 + 罚赎籍没20% + 地方土贡 + 捐纳抽成30%
 */
export function processIntelligenceSeason(prev: GameState, rng: SeededRng): GameState {
  const state: GameState = structuredClone(prev);
  ensurePurser(state);
  const intel = state.intelligence!;
  const purser = state.imperialPurser!;
  const eunuch = state.tutorial?.eunuchName ?? '王谨';

  // === 内帑收入（五项） ===
  // 罚赎/捐纳按"当季新增额"抽成，与文案的 20%/30% 对齐；旧档缺省以上季末累计为基数，不追溯历史积累。
  const confiscationTotal = state.legacy.confiscationTotal ?? 0;
  const additionalTaxTotal = state.legacy.additionalTaxTotal ?? 0;
  const confDelta = Math.max(0, confiscationTotal - (purser.confiscationBase ?? confiscationTotal));
  const taxDelta = Math.max(0, additionalTaxTotal - (purser.additionalTaxBase ?? additionalTaxTotal));
  purser.confiscationBase = confiscationTotal;
  purser.additionalTaxBase = additionalTaxTotal;
  const summerTax = state.season === '夏' ? Math.max(0, state.lastSeasonRevenue) : 0;
  const income: { source: string; amount: number }[] = [
    { source: '夏税拨付', amount: Math.round(summerTax * 0.05) },
    { source: '皇庄皇店', amount: rng.int(180, 420) * ECONOMY_SCALE },
    { source: '罚赎籍没', amount: Math.round(confDelta * 0.2) + rng.int(0, 160) * ECONOMY_SCALE },
    { source: '地方土贡', amount: rng.int(120, 300) * ECONOMY_SCALE },
    { source: '捐纳抽成', amount: Math.round(taxDelta * 0.3) + rng.int(0, 120) * ECONOMY_SCALE },
  ];
  const totalIncome = income.reduce((s, i) => s + i.amount, 0);
  purser.balance += totalIncome;
  purser.lastIncome = income;

  // === 皇城司经费支出 ===
  let upkeep = 0;
  if (intel.level > 0) {
    upkeep = INTEL_UPKEEP[intel.level as 1 | 2 | 3];
    if (purser.balance >= upkeep) {
      purser.balance -= upkeep;
      intel.upkeepSeasons = 0;
    } else {
      // 内帑不足、经费拖欠：耳目效能打折（因缺钱而非朝野猜忌）
      purser.balance = Math.max(0, purser.balance);
      intel.upkeepSeasons = (intel.upkeepSeasons ?? 0) + 1;
    }
  }
  purser.lastUpkeep = upkeep;
  if (intel.level > 0 && (intel.upkeepSeasons ?? 0) > 0) {
    pushSeasonNotice(state, `内帑不足，皇城司经费已拖欠 ${intel.upkeepSeasons} 季，密档可靠度下降、每季呈报减一条。`);
  }

  // === 差遣密报结算：上季下令的专项差遣，于本季季末统一呈报（不再即时出结果） ===
  settlePendingCommands(state, rng);

  // === 主动耳目奏报（按等级定量 L1/L2/L3 = 2/3/3 条，无所不查，不出精确数字） ===
  // 减负：洞察级由 4 条降为 3 条，避免密档页阅读量过大；经费拖欠只减一条（最低1条）。
  if (intel.level > 0) {
    let quota = intel.level === 1 ? 2 : intel.level === 2 ? 3 : 3; // 每季硬上限
    if ((intel.upkeepSeasons ?? 0) > 0) quota = Math.max(1, quota - 1);
    const candidates = collectIntelCandidates(state, rng);
    const chosen: IntelCandidate[] = [];
    const usedKeys = new Set<string>();

    // 1) 紧急插队：威胁≥4 异族边情（priority5）必占名额；灾情急报由 disasterSystem 直写，不占此名额
    const urgent = candidates.filter((c) => c.priority >= 5 && !isCoolingDown(state, c.key)).slice(0, quota);
    for (const c of urgent) { chosen.push(c); usedKeys.add(c.key); }

    // 2) 京官保底：至少 1 条（若本季还未选入任何京官）
    if (!chosen.some((c) => c.category === 'capital_official')) {
      const cap = candidates.find((c) => c.category === 'capital_official' && !isCoolingDown(state, c.key) && !usedKeys.has(c.key));
      if (cap && chosen.length < quota) { chosen.push(cap); usedKeys.add(cap.key); }
    }

    // 3) 边境保底：上次边境情报距今 ≥2 季则必补 1 条；战争期间每季必报
    const atWar = state.campaigns.length > 0;
    const lastBorder = intel.lastBorderIntelTurn ?? -99;
    const borderDue = atWar || state.turn - lastBorder >= 2;
    if (borderDue && !chosen.some((c) => c.category === 'border' || c.category === 'foreign')) {
      const border = candidates.find((c) => (c.category === 'border' || c.category === 'foreign') && c.priority < 5 && !isCoolingDown(state, c.key) && !usedKeys.has(c.key));
      if (border && chosen.length < quota) { chosen.push(border); usedKeys.add(border.key); }
    }

    // 4) 余下名额按权重抽：capital3 / border2 / local1 / civil1 / faction1 / disaster /
    //    同季同 key 不重复、2 季冷却对象已排除
    const weightOf = (c: IntelCandidate): number => {
      switch (c.category) {
        case 'capital_official': return 3;
        case 'border': case 'foreign': return 2;
        case 'local_official': case 'civil': case 'faction': return 1;
        case 'disaster': return 2;
        default: return 1;
      }
    };
    while (chosen.length < quota) {
      const remaining = candidates.filter((c) => !usedKeys.has(c.key) && !isCoolingDown(state, c.key));
      if (remaining.length === 0) break;
      const totalWeight = remaining.reduce((s, c) => s + weightOf(c), 0);
      let roll = rng.int(1, totalWeight);
      let pick = remaining[remaining.length - 1];
      for (const c of remaining) { roll -= weightOf(c); if (roll <= 0) { pick = c; break; } }
      chosen.push(pick);
      usedKeys.add(pick.key);
    }

    // 写入密档（结构化标签）+ 标记冷却；更新边境保底回合
    for (const c of chosen) {
      const reporter = pickReportingOfficer(state, rng);
      const entry: IntelLogEntry = {
        turn: state.turn,
        ...intelStamp(state),
        target: c.target,
        text: gouDangReportText(reporter, c.text),
        core: c.text,
        reporterName: reporter.name,
        category: c.category,
        refKeys: c.refKeys,
        urgent: c.urgent,
        intelLevel: (intel.level || 1) as 1 | 2 | 3,
        reliability: applyReporterReliability(state, intelReliability(state, 'observe_court'), reporter.name),
      };
      // 第5项①：仅 border/foreign 条目挂三分类与注水；开关关闭时全旁路、不改可靠度。
      writeFrontierReport(state, entry, c.key);
      intel.surveillanceLog = [...(intel.surveillanceLog ?? []), entry].slice(-60);
      markIntelTarget(state, c.key);
      if (c.category === 'border' || c.category === 'foreign') intel.lastBorderIntelTurn = state.turn;
    }
  }

  // === 乡绅互检风闻 ===
  // 独立于原有密报候选池与派系席位：开关关闭时不掷骰、不写字段、不产生任何线索。
  // 同县连续两季不重复；每季最多三条，避免地方线索刷屏。
  const gentryTipCounties = Object.values(state.counties)
    .filter((c) => !c.isFrontierFort)
    .sort((a, b) => a.id.localeCompare(b.id));
  let gentryTipsThisSeason = 0;
  for (const c of gentryTipCounties) {
    if (gentryTipsThisSeason >= 3) break;
    if (rollGentryTip(state, c)) {
      addRumorInternal(state, '市井清议', gentryTipText(c));
      gentryTipsThisSeason += 1;
    }
  }

  // 第6项①：宫闱联络（低频周期风闻 + 高怨望追加），归入同一情报池；开关关闭时全旁路。
  maybeGeneratePalaceLiaisonIntel(state);
  // 第6项③：质子/和亲公主风闻（低频、低等级），归入同一情报池；开关关闭时全旁路。
  maybeGenerateDiplomaticRumorIntel(state);

  // 勾当皇城司公事任期届满/病故 → 提举皇城司上奏更替 → 补授新人（署名自此更易）
  rotateGouDangOfficers(state, rng);

  // 季末重置中使差遣计数（同季递减按自然季结算）
  resetZhongshiDispatchCount(state);

  // === 内侍都知每季奏报（内帑收支） ===
  // 风闻只报总额：五项细目原样存档于内帑账册，不再每季向玩家铺陈。
  addRumorInternal(state, eunuch, `内侍都知${eunuch}奏内帑：本季入银 ${totalIncome} 两，${intel.level > 0 ? `察微局经费支出 ${upkeep} 两` : '察微局未置，无经费支出'}，现内帑存银 ${purser.balance} 两。细目存内廷账册。`);

  // === 置察微局奏请：满八季（第三年春）起、内帑足六万两后提举上奏；未准四季度内不再奏 ===
  maybeProposeEstablishIntel(state);
  // === 拨内帑济国用：国库吃紧或内帑积储过丰时户部上奏（官员只知风闻估计） ===
  maybeProposePurserGrant(state, rng);

  return state;
}

/**
 * 满八季（第三年春）起、内帑攒够置局之资（60,000两）后，提举皇城司奏请于本司名下别置「察微局」募密探。
 * 「满八季且内帑足六万两」仅为奏请前提；玩家自建只受内帑银两限制，若第八季前已自建则 intel.level > 0，此折不再触发。
 * 玩家驳回或暂缓则记 establishDeferTurn 四季度内不再重复提醒；其后内帑仍足则再奏。
 * 置局折属内廷密折，归紫宸殿；准奏时扣银、立察微局、生成四名勾当公事（见 simulation.resolveMemorial）。
 */
export function maybeProposeEstablishIntel(state: GameState): boolean {
  const intel = state.intelligence;
  const purser = state.imperialPurser;
  // 方案甲：满八季（第三年春，turn=9）方准奏请，第二季不再骤增内容
  if (state.turn < 9) return false;
  if (!intel || intel.level !== 0 || !purser || purser.balance < INTEL_UPGRADE_COST[1]) return false;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'intel_establishment')) return false;
  const last = intel.establishDeferTurn;
  if (last !== undefined && state.turn - last < 4) return false;

  const chief = state.officials[intel.chiefId ?? '']?.name ?? '提举皇城司';
  state.memorials.unshift({
    id: `mem_intel_establish_${state.turn}`,
    turn: state.turn,
    kind: 'intel_establishment',
    title: '提举皇城司奏请置察微局募密探折',
    senderName: chief,
    senderOffice: '提举皇城司',
    senderFaction: 'imperial',
    body: `臣${chief}谨奏：皇城司直属御前，掌宫禁缉察，然新朝初定，属官未备，耳目未周。朝野情伪、边镇动静、百官私议，臣虽有案牍可稽，终虑闻见不广。臣请于本司名下别置「察微局」，拨内帑六万两，募充密探、增置勾当公事数员，分遣探访，密奏直达御前，不经外朝。此后岁费亦从内帑支给，不烦户部、不扰州县。伏候圣旨。`,
    resolved: false,
    urgent: true,
    choices: [
      { id: 'approve', label: '准奏（拨内帑六万两，置察微局募密探）', costEnergy: 1, hint: '置察微局·风闻，此后每季呈报密档', style: 'primary' },
      { id: 'defer', label: '时方多事，暂缓', costEnergy: 1, hint: '四季度内不再奏请', style: 'secondary' },
    ],
  });
  pushSeasonNotice(state, `提举皇城司${chief}上《奏请置察微局募密探折》，请至紫宸殿裁决。`);
  return true;
}

/** 准奏置察微局：扣内帑、立局、生成勾当公事（由 resolveMemorial 在 clone 态调用） */
export function approveIntelEstablishment(state: GameState): void {
  ensurePurser(state);
  const cost = INTEL_UPGRADE_COST[1];
  if (state.imperialPurser!.balance < cost) return;
  state.imperialPurser!.balance -= cost;
  state.intelligence!.level = 1;
  const used = new Set(Object.values(state.officials).map((o) => o.name));
  used.add(state.emperor?.emperorName ?? '');
  used.add(state.tutorial?.eunuchName ?? '');
  state.intelligence!.gouDangOfficers = createGouDangOfficers(new SeededRng(state.rngSeed ^ 0x51a7), used, state.turn);
  state.intelligence!.establishDeferTurn = undefined;
}

/**
 * 拨内帑济国用折：国库低于警戒线，或内帑积储过丰而国库未满目标储备时
 * 由户部尚书领衔上奏，请求拨内帑若干两入国库。
 * 内帑不向官员开放，奏中"不下若干万"仅为风闻估计（真实余额 ±30%，取整到千）
 * 拟拨数额 = min(国库缺口×60%, 估计内帑×30%)，取整到百。六季冷却。
 */
export function maybeProposePurserGrant(state: GameState, rng: SeededRng): boolean {
  const intel = state.intelligence;
  const purser = state.imperialPurser;
  if (!intel || !purser) return false;
  const last = intel.purserGrantTurn;
  if (last !== undefined && state.turn - last < 6) return false;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'purser_grant')) return false;

  const targetReserve = Math.round(getDifficultyConfig(state).initialTreasury * 0.6);
  const shortage = Math.max(0, targetReserve - state.treasury);
  const lowTreasury = state.treasury < 240000;
  const richPurser = purser.balance > 15000 * ECONOMY_SCALE && state.treasury < targetReserve;
  if (!lowTreasury && !richPurser) return false;

  // 官员不窥禁中虚实：风闻估计 = 真实内帑 ×(0.7~1.6)，取整到万。
  // 取偏高的扰动区间：内帑空虚时外面仍传"不下银若干万"，符合风闻夸大的常态
  // 也不设固定下限，避免玩家据此反推禁中虚实。
  const estimate = Math.max(1000 * ECONOMY_SCALE, Math.round((purser.balance * rng.int(70, 160)) / 100 / (1000 * ECONOMY_SCALE)) * 1000 * ECONOMY_SCALE);
  const proposed = Math.round(Math.min(shortage * 0.6, estimate * 0.3) / (100 * ECONOMY_SCALE)) * 100 * ECONOMY_SCALE;
  if (proposed <= 0) return false;
  intel.purserGrantTurn = state.turn;

  const hubuId = state.centralOffices?.hubu?.holderId ?? '';
  const hubuOff = hubuId ? state.officials[hubuId] : undefined;
  const senderName = hubuOff?.name ?? '户部尚书';
  const senderFaction = hubuOff?.faction ?? 'qingliu';
  const reason = lowTreasury
    ? '今国库存银无多，边饷、禁军粮赐与河工赈恤皆不可缓'
    : '比闻内帑积储颇丰，而国用犹虞不足';

  state.memorials.unshift({
    id: `mem_purser_grant_${state.turn}`,
    turn: state.turn,
    kind: 'purser_grant',
    title: '户部尚书请拨内帑以济国用折',
    senderName,
    senderOffice: '户部尚书',
    senderFaction,
    body: `臣${senderName}谨奏：${reason}。道路所传，内帑羡余不下银 ${(estimate / 10000).toFixed(1)} 万两——臣等不敢窥测禁中虚实，此特风闻估计耳。伏愿陛下拨发内帑银 ${proposed.toLocaleString()} 两，以补国用之阙；臣等谨当核实支用，岁终奏闻。`,
    resolved: false,
    urgent: lowTreasury,
    proposedSilver: proposed,
    customAmountField: true,
    choices: [
      { id: 'accept', label: `如所请，拨银 ${proposed.toLocaleString()} 两`, costEnergy: 1, hint: '国库得银、内帑照拨；上奏派系称颂', style: 'primary' },
      { id: 'reduce', label: '御笔改额（酌定数目）', costEnergy: 1, hint: '自行拟定数额；少于所请则上奏派系好感稍损', style: 'secondary' },
      { id: 'reject', label: '驳回：内帑自有所需', costEnergy: 1, hint: '国库仍阙，上奏派系好感下降', style: 'danger' },
    ],
  });
  state.toastMessage = `户部尚书${senderName}上《请拨内帑以济国用折》，请至宣政殿裁决。`;
  return true;
}

function addRumorInternal(state: GameState, source: '御史风闻' | '宦官密报' | '市井清议' | '边塞急递' | '太医院脉案' | string, text: string): void {
  if (!state.rumors) state.rumors = [];
  let seq = state.rumors.length;
  let id = `rumor_intel_${state.turn}_${seq}`;
  while (state.rumors.some((r) => r.id === id)) {
    seq += 1;
    id = `rumor_intel_${state.turn}_${seq}`;
  }
  state.rumors.unshift({
    id,
    turn: state.turn,
    source: source as any,
    text,
  });
  if (state.rumors.length > 80) state.rumors.length = 80;
}
