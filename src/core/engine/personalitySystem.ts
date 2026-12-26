/**
 * 六性格核心引擎（2026-11-21）
 *
 * 设计原则（用户确认版）：
 * - 每名官员生成时绑定1种性格，终身固定；派系=内在立场（隐藏、需探查），性格=外在行事风格（不探查、不显示标签）。
 * - 档案只记客观行为史实（conductLog），不写"性格：强硬"类定性文字；玩家靠言行自行判断。
 * - 优先级：派系立场 > 性格。性格只改变表达立场的方式，不跳出派系核心利益。
 *   · 例外（用户确认）：刚直性格在"违法/贪腐/破坏礼法"类事件上可越过派系检举同党；政策立场（加税/战争/用兵）仍随本派。
 * - 生效范围：中央、道、府、军级高阶官员独立表现；县级后台计算，主动发言概率低，但单独召见可发言。
 * - 与 hiddenTrait（密档查出的隐秘特质）并存，互不覆盖。
 */

import {
  ConductRecord,
  FactionId,
  GameState,
  Memorial,
  Official,
  PersonalityType,
  PERSONALITY_META,
  PERSONALITY_WEIGHTS,
} from '../types/game';
import { SeededRng } from './rng';
import { FACTION_META } from '../data/staticData';
import { courtEdictCautionBonus } from './ministrySystem';
import { menxiaEdictAcceptanceFactor } from './officeDutySystem';

/** 按权重随机生成一种性格（合计100） */
export function generatePersonality(rng: SeededRng): PersonalityType {
  const roll = rng.int(1, 100);
  let acc = 0;
  // 固定顺序确保确定性
  const order: PersonalityType[] = ['steady', 'weak', 'adaptable', 'strong', 'upright', 'greedy'];
  for (const p of order) {
    acc += PERSONALITY_WEIGHTS[p];
    if (roll <= acc) return p;
  }
  return 'steady';
}

/** 是否高阶官员（会独立表现性格）；县级不在其列 */
export function isHighRankOfficial(off: Official): boolean {
  if (off.status !== 'active' || !off.officeId) return false;
  if (off.officeId.startsWith('county:')) return false; // 县级不独立朝会发言
  return true;
}

/** 官员是否为县级（人微言轻，主动发言概率低，但单独召见可发言） */
export function isCountyOfficial(off: Official): boolean {
  return Boolean(off.officeId?.startsWith('county:'));
}

/**
 * 该官员在某议题上是否主动发言。
 * 性格决定基础倾向，县级大幅压低，派系核心利益相关时提高。
 */
export function willSpeakUp(
  off: Official,
  topicFactionInterest: FactionId | null,
  rng: SeededRng
): boolean {
  const personality = off.personality ?? 'steady';
  let chance = PERSONALITY_META[personality].outspoken / 100;
  if (isCountyOfficial(off)) chance *= 0.18; // 人微言轻：主动发言概率低
  // 派系核心利益相关，提高发言意愿（强硬尤甚）
  if (topicFactionInterest && topicFactionInterest === off.faction) {
    chance += personality === 'strong' ? 0.35 : 0.2;
  }
  // 心系本派利益受损，软弱/持重也可能被推动
  if (topicFactionInterest && topicFactionInterest !== off.faction && personality === 'strong') {
    chance += 0.15;
  }
  return rng.chance(Math.min(0.95, Math.max(0.02, chance)));
}

/**
 * 性格对游说难度的修正：返回被说动的概率（越高越易游说）。
 * 用于召见安抚、密折游说等场合；派系立场仍是硬边界。
 */
export function persuasionSuccessRate(off: Official, baseRate: number): number {
  const resistance = PERSONALITY_META[off.personality ?? 'steady'].persuasionResistance;
  // resistance 0-100 映射到 0.3-1.3 的系数
  const factor = 1.3 - (resistance / 100) * 1.0;
  return Math.min(0.95, Math.max(0.05, baseRate * factor));
}

/**
 * 抗旨概率分档（2026-12-05 修订：政事「封还诏书疏」专用，不污染全局 defiance）。
 *
 * 触发资格（用户确认版）：
 * - 岗位白名单：侍中 / 枢密使 / 同知枢密院事 / 六部尚书（有封驳权的实职）；
 * - 忠诚偏低：loyalty < 45；
 * - 性格：强硬（strong）可高概率；刚直（upright）/ 持重（steady）局部放宽到中低档；
 *   贪鄙（greedy）/ 软弱（weak）硬排除；机变（adaptable）不主动抗旨。
 *
 * 注意：这里不改 PERSONALITY_META.defiance，只在封还折判定时开局部例外，
 * 避免影响廷议发言、游说等其它使用 defiance 的场合。
 */
const DISOBEY_OFFICE_IDS: ReadonlySet<string> = new Set([
  'shizhong', 'shumishi', 'shumi_fushi',
  'libu_personnel', 'hubu', 'libu_rites',
  'bingbu', 'xingbu', 'gongbu',
]);
const DISOBEY_LOYALTY_MAX = 45;

function hasDisobeyOffice(off: Official): boolean {
  const id = off.officeId ?? '';
  return DISOBEY_OFFICE_IDS.has(id);
}

function canDisobeyDecree(off: Official): 'strong' | 'soft' | null {
  const p = off.personality ?? 'steady';
  if (p === 'greedy' || p === 'weak' || p === 'adaptable') return null;
  if ((off.loyalty ?? 100) >= DISOBEY_LOYALTY_MAX) return null;
  if (!hasDisobeyOffice(off)) return null;
  // v0.35 心腹近臣拱卫圣意，虽居枢密使／侍中等封驳要职亦不封还诏书
  if (off.confidant) return null;
  return p === 'strong' ? 'strong' : 'soft'; // upright / steady 局部放宽
}

export function defianceTierFor(off: Official): 'low' | 'mid' | 'high' {
  if (!canDisobeyDecree(off)) return 'low';
  if ((off.personality ?? 'steady') === 'upright' || (off.personality ?? 'steady') === 'steady') return 'low';
  if (off.ambition >= 72) return 'high';
  if (off.ambition >= 50) return 'mid';
  return 'low';
}

export function defianceProbability(tier: 'low' | 'mid' | 'high'): number {
  return tier === 'high' ? 0.22 : tier === 'mid' ? 0.14 : 0.08;
}

/** 记录一条客观行为史实（不写性格标签） */
export function recordConduct(
  state: GameState,
  officialId: string,
  type: ConductRecord['type'],
  text: string
): void {
  const off = state.officials[officialId];
  if (!off) return;
  if (!off.conductLog) off.conductLog = [];
  off.conductLog.push({ turn: state.turn, year: state.year, type, text });
  // 只保留最近40条，避免存档膨胀
  if (off.conductLog.length > 40) off.conductLog = off.conductLog.slice(-40);
}

/**
 * 判断某议题是否触及官员所属派系的核心利益。
 * 核心利益清单（与现有 factionEvents/coreDemand 呼应）：
 * - 清流：科举取士、寒门入仕、裁汰荫补、肃贪
 * - 勋贵：扩兵、边防军费、军功封赏、荫补子弟
 * - 世家：门第仕途、荫补、联姻、宽政
 * - 豪强：隐田、商税减轻、地方自治
 * - 宦官：内帑、皇城司、监军权、免于裁撤
 * - 皇权：加强集权、中旨、削弱权臣
 */
export function hitsCoreFactionInterest(topic: string, faction: FactionId): boolean {
  const map: Record<FactionId, string[]> = {
    qingliu: ['裁荫', '裁汰荫补', '恩荫', '科举', '寒门', '肃贪', '反腐', '查贪', '科场'],
    xungui: ['扩兵', '边军', '军费', '战事', '出兵', '加兵', '荫补', '军功', '边备'],
    shijia: ['荫补', '恩荫', '门第', '联姻', '裁荫', '考课', '世家'],
    haoqiang: ['隐田', '商税', '加税', '搜刮', '查田', '地方'],
    eunuch: ['内帑', '皇城司', '监军', '裁撤宦官', '宦官', '中使'],
    imperial: ['削藩', '集权', '中旨', '夺权', '宗室', '削权臣'],
  };
  const keys = map[faction] ?? [];
  return keys.some((k) => topic.includes(k));
}

/**
 * 生成某官员对某事件的"差异化进言"话术。
 * 派系立场决定说什么（立场句由事件提供），性格决定怎么说（语气与取舍）。
 * 事件模板提供 baseLine（该派系立场的基准句），这里按性格改写表达风格。
 */
export function personalitySpeech(
  off: Official,
  baseLine: string,
  context: 'court' | 'debate' | 'county' | 'summon'
): string {
  const p = off.personality ?? 'steady';
  const name = off.name;
  // 从基准句剥离可能的"臣"前缀，保留核心诉求
  const core = baseLine.replace(/^臣[^：:，,。]*[,，]?/, '').trim() || baseLine;
  const prefix = context === 'county' ? `县臣${name}浅见：` : `臣${name}奏：`;
  switch (p) {
    case 'strong':
      return `${prefix}${core}。此事关乎国本，臣敢以此身任之，若陛下不许，臣不敢奉诏！`;
    case 'steady':
      return `${prefix}臣以为${core}，然须循旧制、核虚实，徐徐图之，不可仓促。`;
    case 'weak':
      return `${prefix}诸公所论甚是，臣附议${core}。`;
    case 'adaptable':
      return `${prefix}${core}固为一策，然局势未明，宜两手兼顾，权衡利弊而后行。`;
    case 'upright':
      return `${prefix}揆诸礼法，${core}。臣守正不阿，虽触权贵亦当直言，愿陛下裁以公义。`;
    case 'greedy':
      return `${prefix}若${core}于公库有补、于边商有利，臣以为可行；无利之事，恐难久持。`;
  }
}

/**
 * 恕不奉诏触发检查（用户确认版：封驳先判、性格为次）。
 *
 * - 只对【非军事命令】生效：军事命令走枢密使封驳/中旨现有流程，若已被封驳则本机制不介入。
 * - 前置：强硬性格、高阶官员（中央/道/府/军级，县级不触发），且诏令严重损害其派系核心利益。
 * - 概率：按强硬程度分档（low8%/mid14%/high22%），明显压低，避免骚扰与不合史实。
 * - 节流：同一官员同季不重复触发；全局每季最多一份抗旨折。
 *
 * @returns 若触发，返回一份 imperial_disobedience 奏章供调用方 unshift 入 memorials；否则 null。
 */
export function maybeTriggerDisobedience(
  state: GameState,
  decreeTopic: string,
  harmedFaction: FactionId,
  decreeText: string,
  rng: SeededRng
): Memorial | null {
  // 封驳优先：军事命令由枢密使封驳处理，本机制不介入
  if (/出兵|军令|战|征讨|发兵|中旨/.test(decreeTopic)) return null;
  // 节流：本季已有抗旨折则不再生成
  if (state.lastDisobedienceTurn === state.turn) return null;
  // 必须命中该派系核心利益
  if (!hitsCoreFactionInterest(decreeTopic, harmedFaction)) return null;

  // 2026-12-05：候选改为岗位白名单 + 忠诚偏低 + 性格例外（不再只看 strong + 高阶）
  const candidates = Object.values(state.officials).filter(
    (o) =>
      o.faction === harmedFaction &&
      o.status === 'active' &&
      canDisobeyDecree(o) !== null &&
      isHighRankOfficial(o)
  );
  if (candidates.length === 0) return null;

  for (const off of candidates) {
    const tier = defianceTierFor(off);
    if (!rng.chance(defianceProbability(tier))) continue;
    // 已被强压多次者更易抗旨（提升一档概率后再判一次由 coercionPressure 体现为 +6%）
    const pressure = state.coercionPressure?.[off.id] ?? 0;
    // 中书草诏失当积累的朝中观望，使后续诏令更易被强硬之臣封还
    // v2.2 侍中门下认可度：声望高的侍中主审核，朝臣对制敕认可度高、无故抵制少（抵减 extra）。
    // 只改概率值、不改 rng.chance 调用次数与顺序（RNG 零漂移），不参与军事命令封驳（上方已排除）。
    const menxiaRelief = menxiaEdictAcceptanceFactor(state).relief;
    const extra = Math.max(0, Math.min(0.18, pressure * 0.02 + courtEdictCautionBonus(state)) - menxiaRelief);
    if ((pressure > 0 || (state.courtEdictCaution ?? 0) > 0) && !rng.chance(defianceProbability(tier) + extra)) continue;

    state.lastDisobedienceTurn = state.turn;
    recordConduct(state, off.id, '抗旨', `诏下「${decreeTopic}」，${off.name}封还诏书，不肯奉诏。`,);
    return {
      id: `mem_disobey_${state.turn}_${off.id}`,
      turn: state.turn,
      kind: 'imperial_disobedience',
      title: `${off.name}封还诏书疏`,
      senderName: off.name,
      senderOffice: off.officeLabel,
      senderFaction: off.faction,
      senderId: off.id,
      body: `臣${off.name}谨奏：前奉圣谕「${decreeText}」。此事关系${FACTION_META[harmedFaction].name}根本与朝局安危，臣反复思量，实有未安。谨将诏书封还，伏愿陛下收回成命；若必欲行之，臣不敢奉诏，甘待罪戾。`,
      resolved: false,
      urgent: true,
      choices: [
        {
          id: 'force_execute',
          label: '强令执行，抗旨者论罪',
          costEnergy: 1,
          hint: `${off.name}声望下跌、对您好感暴跌；${FACTION_META[harmedFaction].name}好感下降，日后更易弹劾`,
          style: 'danger',
        },
        {
          id: 'withdraw_order',
          label: '收回成命，温言慰勉',
          costEnergy: 1,
          hint: `${off.name}声望上升、${FACTION_META[harmedFaction].name}好感小涨；君主威望小幅下降`,
          style: 'primary',
        },
      ],
      defiantOfficialId: off.id,
      defiedOrder: decreeText,
      defianceTier: tier,
    };
  }
  return null;
}

/**
 * 从一道裁决推断：它是否严重损害某派系的核心利益（用于判定是否触发强硬官员抗旨）。
 * 只识别"严重损害核心利益"的高压诏令，避免动辄抗旨骚扰玩家。
 * 返回 { topic, faction } 或 null。
 */
export function inferDecreeImpact(
  title: string,
  choiceLabel: string,
  choiceId: string
): { topic: string; faction: FactionId } | null {
  const text = `${title} ${choiceLabel} ${choiceId}`;
  // 裁汰荫补 / 严查恩荫 → 世家、勋贵核心利益
  if (/裁荫|裁汰荫补|严查荫|禁荫|削荫|裁恩荫/.test(text)) {
    return { topic: '裁汰荫补', faction: /勋|边/.test(text) ? 'xungui' : 'shijia' };
  }
  // 加税 / 搜刮商税 / 清丈加赋 → 豪强
  if (/加税|加征|重征|搜刮|聚敛|清丈加赋|增税/.test(text)) {
    return { topic: '加税', faction: 'haoqiang' };
  }
  // 严缉私盐/私茶、查抄囤积、抄没家产 → 豪强
  if (/严缉|严查|查抄|抄没|追赃|籍没|抄家/.test(text)) {
    return { topic: '查抄', faction: 'haoqiang' };
  }
  // 裁撤宦官 / 抑制内廷 / 夺监军权 → 宦官
  if (/裁撤宦官|抑宦|夺监军|裁内廷|削宦|禁中使/.test(text)) {
    return { topic: '裁撤宦官', faction: 'eunuch' };
  }
  // 削藩 / 夺宗室 / 强令皇弟交权 → 皇权派（宗室）
  if (/削藩|夺宗室|削爵|强令.*交权/.test(text)) {
    return { topic: '削藩', faction: 'imperial' };
  }
  return null;
}

/**
 * 事件折的性格化进言：为【每一条事件模板】按上奏官的性格生成差异化进言，
 * 追加到奏章正文之后。派系决定立场（事件本体的诉求），性格决定表达方式——
 * 同一事件、同一派系，强硬/持重/软弱/机变/刚直/贪鄙六人进言风格完全不同。
 * 这是玩家判断官员性格最直观的渠道（档案同时记客观话术，不写性格标签）。
 */
export function eventPersonalitySpeech(
  off: Official,
  eventTitle: string,
  _eventCore?: string
): { line: string; conduct: string } {
  const p = off.personality ?? 'steady';
  const name = off.name;
  // 再奏只补一句增量立场：正文已完整展示，不再复述折子标题与首句，避免篇幅近乎翻倍。
  // 六性格均为上奏官本人就所奏之事再进一言，不出现"诸公所论""臣附议"等与折中独奏不符的话术。
  switch (p) {
    case 'strong':
      return {
        line: `\n\n〔${name}再奏〕臣前奏已悉，此事宜断不宜疑，臣请以死力争；若陛下犹豫，臣不敢奉诏。`,
        conduct: `上奏「${eventTitle}」，${name}再疏力谏，言辞切直，几至抗旨。`,
      };
    case 'steady':
      return {
        line: `\n\n〔${name}再奏〕臣前奏已悉，臣以为宜核虚实、循旧制而行，不可仓促生变。`,
        conduct: `上奏「${eventTitle}」，${name}再奏稳妥，多循旧例，不倡激进。`,
      };
    case 'weak':
      return {
        line: `\n\n〔${name}再奏〕臣才识浅薄，不敢强执己见，唯愿陛下择善而从。`,
        conduct: `上奏「${eventTitle}」，${name}再奏自谦，不坚持己见，唯候圣裁。`,
      };
    case 'adaptable':
      return {
        line: `\n\n〔${name}再奏〕臣前奏已悉，局势未明，臣愿两手兼顾：一面备非常，一面留转圜，权衡利弊而后定。`,
        conduct: `上奏「${eventTitle}」，${name}再奏委婉，权衡利弊，不轻站队。`,
      };
    case 'upright':
      return {
        line: `\n\n〔${name}再奏〕臣前奏已悉，揆诸礼法，臣所见止于公义，虽触权贵嫌怨，亦不敢缄默。`,
        conduct: `上奏「${eventTitle}」，${name}再奏据理直言，守正不徇私情。`,
      };
    case 'greedy':
      return {
        line: `\n\n〔${name}再奏〕臣前奏已悉，此事若于公库有补、于官民有便，臣以为可行；若无利可图，恐难持久。`,
        conduct: `上奏「${eventTitle}」，${name}再奏先问利弊，有利则积极推动。`,
      };
  }
}

/**
 * 朝堂公开表态的性格化改写：保留派系立场（support/oppose/neutral 不变），只改变表达方式。
 * 用于廷议 DebateOpinion.publicText —— 派系决定立场，性格决定语气。
 */
export function flavorDebateLine(
  off: Official,
  stanceLine: string,
  stance: 'support' | 'oppose' | 'neutral'
): string {
  const p = off.personality ?? 'steady';
  const core = stanceLine.replace(/^臣/, '').trim();
  switch (p) {
    case 'strong':
      return `${stance === 'oppose' ? '臣直言：' : '臣以为：'}${core}此事若涉国本，臣必力争到底。`;
    case 'steady':
      return `臣谨按旧例奏：${core}愿陛下详察。`;
    case 'weak':
      return `臣附众议：${core}诸公高见，臣无异议。`;
    case 'adaptable':
      return `臣权衡再奏：${core}然事有缓急，宜留余地以观其后。`;
    case 'upright':
      return `臣据理直言：${core}臣守公义，不避嫌怨。`;
    case 'greedy':
      return `臣奏：${core}惟愿于公库用度稍加撙节，勿伤财赋。`;
  }
}

/** 获取官员性格的中文显示（仅用于内部/测试，UI 不直接展示标签） */
export function personalityLabel(off: Official): string {
  const p = off.personality ?? 'steady';
  return `${PERSONALITY_META[p].name}（${PERSONALITY_META[p].alias}）`;
}
