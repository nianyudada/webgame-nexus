/**
 * 派系政见标签 AI（2026-11-23，用户确认设定）
 *
 * 对外身份派系仍为清流/勋贵/世家/豪强/宦官（UI、存档、任免全部不动）；
 * 本模块给每个身份派系绑定一套【政见权重】（财利/礼法/安民/武备/持重五维），
 * 事件与选项只打【事件主标签】【选项行为标签】，AI 用标签推导各派立场，
 * 无需为每个事件写死派系绑定表。
 *
 * 两层叙事互相独立：
 * - 政见谏言（本模块）：五派朝堂大臣发言，参与好感结算；
 * - 群体叙事（groupAttitude.ts）：言官/转运司/世家/寒门/禁军/边军/宦官等群体情绪，只做氛围文案。
 *
 * 立场梯度：强烈支持 +8 / 支持 +4 / 中立 0 / 反对 -4 / 强烈反对 -8；
 * 低争议事件整体 ×0.5；宦官沿用 adjustFavor 的忠诚衰减，不绕过。
 */
import { FactionId, GameState } from '../types/game';
import { adjustFavor } from './favorSystem';
import { noteDebateStanceTrend } from './factionStanceTrend';
import { FACTION_META } from '../data/staticData';

// ============ 政见五维 ============
export type StanceDim = 'caili' | 'lifa' | 'anmin' | 'wubei' | 'chizhong';

export const STANCE_DIM_LABEL: Record<StanceDim, string> = {
  caili: '财利', lifa: '礼法', anmin: '安民', wubei: '武备', chizhong: '持重',
};

// ============ 立场五级 ============
export type StanceLevel = 'strong_support' | 'support' | 'neutral' | 'oppose' | 'strong_oppose';

const LEVEL_FAVOR: Record<StanceLevel, number> = {
  strong_support: 8, support: 4, neutral: 0, oppose: -4, strong_oppose: -8,
};

/** 廷议甲：内部五档强度（力主/力斥 ±2、附议/异议 ±1），供势头与翻档共用 */
export const LEVEL_VALUE: Record<StanceLevel, number> = {
  strong_support: 2, support: 1, neutral: 0, oppose: -1, strong_oppose: -2,
};

export const LEVEL_LABEL: Record<StanceLevel, string> = {
  strong_support: '力主', support: '附议', neutral: '中立', oppose: '异议', strong_oppose: '力斥',
};

export const LEVEL_TONE: Record<StanceLevel, string> = {
  strong_support: '言之凿凿，力请施行',
  support: '称善附和，愿襄其事',
  neutral: '持平而论，不置可否',
  oppose: '面有异议，请再斟酌',
  strong_oppose: '抗言力争，深以为不可',
};

// ============ 身份派系 × 政见权重（用户「简化定稿版」） ============
// 正=该派偏重此政见；负=抵触；0=无感。数值域 -2~2。
export const FACTION_STANCE_WEIGHTS: Record<Exclude<FactionId, 'imperial'>, Partial<Record<StanceDim, number>>> = {
  qingliu:  { lifa: 2,  anmin: 2,  chizhong: 1,  caili: -1,  wubei: 0 },    // 偏重礼法安民，兼顾持重，抵触逐利
  xungui:   { wubei: 2, caili: 1,  lifa: -1,    anmin: -0.5, chizhong: 0 }, // 偏重武备，兼顾财利，抵触礼法束军、激进安民
  shijia:   { lifa: 2,  chizhong: 1, caili: 0.5, anmin: -1,  wubei: 0 },    // 偏重礼法，兼顾持重，抵触激进安民
  haoqiang: { caili: 2, lifa: -0.5, anmin: -1,  wubei: 0,    chizhong: 0 },  // 偏重财利，抵触严苛管控/官营
  eunuch:   { chizhong: 2, caili: 0.5, lifa: 0, anmin: 0,   wubei: 0 },    // 持重自保，只关心内廷开支
};

const STANCE_FACTIONS = Object.keys(FACTION_STANCE_WEIGHTS) as Exclude<FactionId, 'imperial'>[];

// ============ 行为标签 → 政见影响（通用，新增事件只需打标签） ============
// 值域 -2~2：正=该标签促进此政见，负=损害此政见。
export const BEHAVIOR_TAG_IMPACT: Record<string, Partial<Record<StanceDim, number>>> = {
  // —— 用户总表标签 ——
  肃吏治:     { lifa: 2,    chizhong: 0.5, anmin: 0.5 },
  姑息弊情:   { lifa: -2,   chizhong: -1,  anmin: -0.5 },
  保障漕运:   { caili: 2,   anmin: 0.5 },
  扰动漕运:   { caili: -2,  anmin: -0.5 },
  彰史法:     { lifa: 2,    chizhong: 0.5 },
  复古制:     { lifa: 2,    chizhong: 0.5 },
  压制言路:   { lifa: -2,   anmin: -1,    chizhong: -1 },
  风闻追责:   { lifa: -1,   chizhong: -2 },
  规范言责:   { lifa: 1,    chizhong: 1.5 },
  兴教化:     { lifa: 1.5,  anmin: 0.5 },
  杜绝朋党:   { chizhong: 2, lifa: 0.5 },
  优恤军士:   { wubei: 2,   chizhong: 0.5 },
  徭役均平:   { anmin: 2,   caili: 0.5 },
  重内轻外:   { wubei: -1.5, chizhong: -0.5 },
  外重内轻:   { wubei: 1.5, chizhong: -0.5 },
  均分兼顾:   { chizhong: 2, lifa: 0.5, anmin: 0.5 },
  短期增收:   { caili: 2,   chizhong: -0.5 },
  官营专卖:   { lifa: 0.5,  caili: -0.5 },
  折中息争:   { chizhong: 2, lifa: 0.5 },
  省财崇俭:   { caili: 1,   lifa: 0.5,  chizhong: 0.5 },
  维持规制:   { chizhong: 1, lifa: 0.5 },
  // —— 9 条事件细化标签 ——
  严控财弊:     { lifa: 1 },
  宽宥财官:     { caili: 1, lifa: -1 },
  审慎核查:     { chizhong: 2, lifa: 0.5 },
  耗费经费:     { caili: -1.5 },
  平息争端:     { chizhong: 1.5, anmin: 0.5 },
  受史官监督:   { lifa: 1.5, chizhong: 0.5 },
  约束内廷:     { chizhong: 0.5, lifa: 0.5, caili: 0.5 },
  独断自主:     { lifa: -2, chizhong: -1 },
  不受史官拘束: { lifa: -1.5 },
  严治贪腐:     { lifa: 1.5, anmin: 0.5 },
  易造冤狱:     { lifa: -1.5, chizhong: -1, anmin: -1 },
  保全大臣:     { chizhong: 0.5, lifa: 0.5 },
  杜绝诬告:     { lifa: 1, chizhong: 1 },
  纵容贪邪:     { lifa: -1.5, chizhong: -1 },
  平衡纠察:     { lifa: 0.5, chizhong: 1.5 },
  规范言官:     { lifa: 0.5, chizhong: 1 },
  不妄兴大狱:   { chizhong: 1.5 },
  励士风:       { lifa: 1 },
  暗藏结党风险: { chizhong: -2 },
  压制士林:     { lifa: -2, anmin: -1 },
  挫伤士心:     { lifa: -1, anmin: -1 },
  稳固军心:     { wubei: 1.5 },
  加重民户负担: { anmin: -2, caili: 0.5 },
  安抚百姓:     { anmin: 1.5 },
  冷却军心:     { wubei: -2 },
  拱卫京师:     { wubei: 0.5, chizhong: 0.5 },
  边军军备不足: { wubei: -1 },
  巩固边防:     { wubei: 2, anmin: 0.5 },
  京师防卫偏弱: { chizhong: -0.5, wubei: -0.5 },
  公平分配:     { anmin: 1, lifa: 0.5 },
  耗损国库:     { caili: -1.5 },
  尊旧契:       { lifa: 1.5, chizhong: 0.5 },
  护大族:       { lifa: 0.5, caili: 0.5 },
  寒族失意:     { anmin: -1, chizhong: -0.5 },
  体恤寒族:     { anmin: 1.5 },
  抑豪强:       { anmin: 1.5, caili: -1, lifa: 0.5 },
  世家不满:     { chizhong: -0.5, lifa: -0.5 },
  耗费公田:     { caili: -1 },
  调和矛盾:     { anmin: 1, chizhong: 1 },
  放宽管控:     { caili: 1.5, lifa: -1 },
  豪强垄断隐患: { chizhong: -1.5, anmin: -1 },
  肃整盐政:     { lifa: 2, chizhong: 0.5 },
  短期收入下滑: { caili: -1.5 },
  兼顾财利:     { caili: 1 },
  设限约束:     { chizhong: 1.5, lifa: 0.5 },
  管控风险:     { chizhong: 1.5 },
  不省浮费:     { caili: -0.5, chizhong: -0.5 },
  暗藏奢靡隐患: { chizhong: -1 },
  // —— 主动廷议六理念标签：只用于政见立场推导/展示，好感仍由 IDEOLOGY_FAVOR 单独结算 ——
  仁政:       { anmin: 2, lifa: 0.5 },
  苛政:       { caili: 1.5, anmin: -2, lifa: -1 },
  崇文:       { lifa: 2, chizhong: 0.5 },
  重武:       { wubei: 2, chizhong: -0.5 },
  强中央:     { chizhong: 2, lifa: 0.5 },
  宽宗藩:     { lifa: 0.5, chizhong: -1, anmin: 0.5 },
  // —— 举国同利/同损：不依赖政见偏好，五派一致（用于宫中靡费等低争议事件）——
  举国同利:     { caili: 0.8, lifa: 0.8, anmin: 0.8, wubei: 0.8, chizhong: 0.8 },
  举国同损:     { caili: -0.8, lifa: -0.8, anmin: -0.8, wubei: -0.8, chizhong: -0.8 },
};

/** 未登记的标签按中性处理（避免新增标签导致运行时错误） */
function impactOf(tag: string): Partial<Record<StanceDim, number>> {
  return BEHAVIOR_TAG_IMPACT[tag] ?? {};
}

// ============ 事件争议等级 ============
export type DisputeLevel = 'high' | 'low';

// ============ 立场推导 ============

/** 合并一组行为标签为政见影响向量 */
export function mergeTagImpacts(tags: string[]): Record<StanceDim, number> {
  const acc: Record<StanceDim, number> = { caili: 0, lifa: 0, anmin: 0, wubei: 0, chizhong: 0 };
  tags.forEach((tag) => {
    const imp = impactOf(tag);
    (Object.keys(imp) as StanceDim[]).forEach((dim) => { acc[dim] += imp[dim] ?? 0; });
  });
  return acc;
}

/** 某派对一组标签的立场分（点积） */
export function stanceScore(fid: Exclude<FactionId, 'imperial'>, tags: string[]): number {
  const impact = mergeTagImpacts(tags);
  const weight = FACTION_STANCE_WEIGHTS[fid];
  let score = 0;
  (Object.keys(impact) as StanceDim[]).forEach((dim) => {
    score += impact[dim] * (weight[dim] ?? 0);
  });
  // 举国同利/同损在权重为 0 的维度也会失效；此处补足通用分。
  if (tags.includes('举国同利') || tags.includes('举国同损')) {
    score += tags.includes('举国同利') ? 1.6 : -1.6;
  }
  return score;
}

/** 立场分 → 五级立场（阈值可按整体强度需求微调） */
export function scoreToLevel(score: number): StanceLevel {
  if (score >= 5.5) return 'strong_support';
  if (score >= 2) return 'support';
  if (score <= -5.5) return 'strong_oppose';
  if (score <= -2) return 'oppose';
  return 'neutral';
}

export interface FactionStance {
  faction: Exclude<FactionId, 'imperial'>;
  level: StanceLevel;
  score: number;
}

/** 对整个五派推导立场（按 score 从高到低排序，便于台词展示） */
export function judgeAllStances(tags: string[]): FactionStance[] {
  return STANCE_FACTIONS.map((fid) => {
    const score = stanceScore(fid, tags);
    return { faction: fid, level: scoreToLevel(score), score };
  }).sort((a, b) => b.score - a.score);
}

/** 立场 → 好感变动，低争议 ×0.5 取整 */
export function stanceFavorDelta(level: StanceLevel, dispute: DisputeLevel): number {
  const base = LEVEL_FAVOR[level];
  if (base === 0) return 0;
  return dispute === 'low' ? Math.sign(base) * Math.max(1, Math.round(Math.abs(base) * 0.5)) : base;
}

/** 按标签推导的五派立场施加好感（宦官走 adjustFavor 保留忠诚衰减） */
export function applyStanceFavor(state: GameState, stances: FactionStance[], dispute: DisputeLevel): void {
  // P2-④ 白名单埋点：先按立场汇总，再写倾向配额；好感仍走原出口，互不劫持
  noteDebateStanceTrend(
    state,
    stances.map((s) => ({ faction: s.faction, favorDelta: s.level === 'strong_support' ? 8 : s.level === 'support' ? 4 : s.level === 'strong_oppose' ? -8 : s.level === 'oppose' ? -4 : 0 })),
    dispute,
  );
  stances.forEach((s) => {
    const delta = stanceFavorDelta(s.level, dispute);
    if (delta) adjustFavor(state, s.faction, delta);
  });
}

/** 生成五派政见谏言台词（高争议全员、低争议简短） */
export function stanceSpeechLines(stances: FactionStance[], eventTitle: string, dispute: DisputeLevel): string {
  const partyName = (f: FactionId) => FACTION_META[f]?.name ?? '朝臣';
  if (dispute === 'low') {
    const parts = stances
      .filter((s) => s.level !== 'neutral')
      .map((s) => `${partyName(s.faction)}${LEVEL_LABEL[s.level]}`);
    return parts.length > 0
      ? `\n\n〔朝议〕${eventTitle}：${parts.join('、')}，众议佥同，无大纷争。`
      : `\n\n〔朝议〕${eventTitle}：众臣寻常视之，未有异论。`;
  }
  // 正文只留一行摘要，五派逐条台词用标记包住，由折子界面折叠展示（全文仍存于折子正文，不丢信息）。
  const key = stances.filter((s) => s.level === 'strong_support' || s.level === 'strong_oppose').slice(0, 2)
    .map((s) => `${partyName(s.faction)}${LEVEL_LABEL[s.level]}`);
  const summary = key.length > 0 ? `${key.join('、')}，余者附和` : '众臣持论平允，未见大争';
  const lines = stances.map((s) => {
    const name = partyName(s.faction);
    const dims = FACTION_STANCE_WEIGHTS[s.faction];
    const top = (Object.keys(dims) as StanceDim[])
      .filter((d) => (dims[d] ?? 0) > 0)
      .sort((a, b) => (dims[b] ?? 0) - (dims[a] ?? 0))[0];
    const motive = top ? `素重${STANCE_DIM_LABEL[top]}` : '持论平允';
    return `〔${name}〕${motive}，${LEVEL_TONE[s.level]}。`;
  });
  return `\n\n〔朝议〕${eventTitle}：${summary}。\n⟦FOLD:五派朝议⟧\n${lines.join('\n')}\n⟦/FOLD⟧`;
}

/** 裁决后按被选项标签追记一派的立场短句（用于结算 note） */
export function stanceReactionNote(tags: string[], dispute: DisputeLevel): string {
  const stances = judgeAllStances(tags);
  const key = stances.filter((s) => s.level === 'strong_support' || s.level === 'strong_oppose').slice(0, 2)
    .map((s) => `${FACTION_META[s.faction]?.name ?? '朝臣'}${LEVEL_LABEL[s.level]}`);
  if (key.length === 0) return '';
  return `${key.join('，')}（${dispute === 'low' ? '争议不大' : '朝议纷然'}）`;
}
