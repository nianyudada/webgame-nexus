/**
 * 廷议随机事件池（200 件，九类）——文案来自《御衡_廷议事件总稿200条》。
 * 每个事件：完整版/精简版简述、按官职席位绑定的发言（两种版本）、立场、2-3 个选项。
 * 发言严格按席位：三公荣誉虚衔仅献言（有人在任才触发）；内廷事件才纳入内廷官
 * 皇后/太子/亲王/宗室等席位由 state.consorts / state.royals 解析，无人则跳过。
 * 标签（仁政/苛政/重武/崇文/强中央/宽宗藩）已在生成时配平成真实数值，不在 UI 展示。
 * 分批解锁：unlockYear=1/8/16/26/36；加权抽取：宗室×0.45、新解锁×1.4、重复惩罚、局势×1.5。
 */
import { GameState, FactionId, FrontierFactionId, Official, CourtDebate, DebateOpinion, AdditionalTaxId, DaoId } from '../types/game';
import { SeededRng } from './rng';
import { isTreasuryDeficit } from './economyScale';
import { RAW_DEBATE_EVENTS, RawEvent, RawSpeech, RawChoice } from '../data/debateEventsData';
import { judgeAllStances, stanceSpeechLines } from './factionStanceAI';
import { noteDebateStanceTrend } from './factionStanceTrend';
import { mentorDebateNote } from './mentorNetwork';
import { noteHostageFromDebate } from './diplomaticRumor';
import { displayOfficialLabel, tuituiOfficeLabel } from './officeLabel';
import { choiceBehaviorTags, debateFavorDelta, initializeDebateMeta } from './debateStanceResolver';
import { applyTuntianDelta } from './powerSystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export type DebateEventCategory =
  | '边事军政' | '财赋民生' | '吏治监察' | '礼制宗藩' | '灾异舆情' | '宫闱内廷'
  | '皇后相关' | '太子相关' | '亲王相关';

/** 宗室相关分类（触发降权 ×0.45：朝议以军国大事为主，不为宗室琐事牵绊） */
const CLAN_CATEGORIES: DebateEventCategory[] = ['礼制宗藩', '皇后相关', '太子相关', '亲王相关'];

/** 席位标识：映射到具体官职 seat id，或特殊席位（sangong/皇城司/皇室） */
export type DebateSeat =
  | 'shangshuling' | 'zhongshuling' | 'shizhong' | 'shumishi' | 'shumi_fushi'
  | 'libu_personnel' | 'hubu' | 'libu_rites' | 'bingbu' | 'xingbu' | 'gongbu'
  | 'yushi_zhongcheng' | 'dali_qing' | 'dianqiansi' | 'guanfeng' | 'sangong'
  | 'bingbi_taijian' | 'chenghuangsi' | 'jianjun_dugong' | 'suwei_taijian' | 'xuncha_zhongshi'
  | 'zongshi' | 'huanghou' | 'taizi' | 'qinwang' | 'hanlin' | 'taizi_taifu';

export interface DebateSpeech {
  seat: DebateSeat;
  /** 席位显示名（文案用，可能是合并席位如"中书令、御史中丞"） */
  seatLabel: string;
  full: string;
  short: string;
  stance: 'support' | 'oppose' | 'neutral';
}

/** 选项效果（中等力度，落到真实字段） */
export interface DebateChoiceEffect {
  silver?: number;                       // 国库变动（正=收入，负=支出）
  grain?: number;                        // 仓粮变动
  morale?: number;                       // 全国民心
  authority?: number;                    // 皇权
  favor?: Partial<Record<FactionId, number>>;
  /** 边患：压力增减（负=缓解）与威胁档位增减 */
  frontier?: Partial<Record<FrontierFactionId, { pressure?: number; threat?: number }>>;
  /** 目标道字段调整（未指定则作用于相关道，由事件 context 决定） */
  dao?: {
    taxBasePct?: number;                 // 税基百分比（0.03=+3%）
    commerce?: number;                   // 商业发展度
    troops?: number;                     // 驻军
    armyMorale?: number;                 // 士气
    fortification?: number;              // 城防
    tuntianRatio?: number;               // 屯田比例
    relieveDisaster?: boolean;           // 解除灾情
  };
  /**  county 层：流民、隐田、贪腐、治安、民心 */
  county?: {
    refugees?: number;
    hiddenLandRate?: number;
    corruption?: number;
    security?: number;
    morale?: number;
  };
  note: string;                          // 结果文案（起居注/toast）
  /** 廷议授权主动启衅宣战（和战之议"决意主战"选项），附带威望代价 */
  warDeclare?: { factionId: FrontierFactionId; authorityCost?: number };
  /** 主动廷议：选项的理念标签（仁政/苛政/崇文/重武/强中央/宽宗藩），结算为派系好感 */
  ideologyTags?: string[];
  /** 主动廷议：接真实税制动作（加税/蠲免），与通用 effect 并存 */
  taxAction?: {
    kind: 'levy' | 'remit' | 'remission';
    taxId?: AdditionalTaxId;
    daoId?: DaoId;
    pretext?: string;
    years?: number | null;
    seasons?: number;
    forced?: boolean;
  };
}

export interface DebateEventChoice {
  id: string;                            // 事件内唯一，如 'a' 'b' 'c'
  label: string;
  hint: string;
  style?: 'primary' | 'secondary' | 'danger';
  effect: DebateChoiceEffect;
}

export interface DebateEventDef {
  id: string;                            // 'evt_001' ...
  no: number;
  orig?: string;                         // 原稿编号
  unlockYear: number;                    // 解锁年份（1/8/16/26/36）
  batch: number;                         // 解锁批次 1-5
  category: DebateEventCategory;
  title: string;
  briefFull: string;
  briefShort: string;
  proposerSeat: DebateSeat;              // 上奏席位
  /** 仅内廷事件为真：发言限于内廷官 + 被点名的外廷官 */
  inner?: boolean;
  /** 地名锚点原文与对应道 id（结算落点优先用之） */
  anchor?: string;
  anchorDaoIds?: string[];
  speeches: DebateSpeech[];
  choices: DebateEventChoice[];
}

/** 由原始文案数据转换为运行时事件定义（标签已配平进 effect，不在此暴露） */
function convertRaw(r: RawEvent): DebateEventDef {
  return {
    id: r.id, no: r.no, orig: r.orig, unlockYear: r.unlockYear, batch: r.batch,
    category: r.category as DebateEventCategory,
    title: r.title, briefFull: r.briefFull, briefShort: r.briefShort,
    proposerSeat: r.proposerSeat as DebateSeat, inner: r.inner,
    anchor: r.anchor, anchorDaoIds: r.anchorDaoIds,
    speeches: r.speeches.map((s: RawSpeech) => ({
      seat: s.seat as DebateSeat, seatLabel: s.seatLabel,
      stance: s.stance as DebateSpeech['stance'], full: s.full, short: s.short,
    })),
    choices: r.choices.map((c: RawChoice, i: number) => ({
      id: c.id, label: c.label, hint: c.hint,
      style: c.style as DebateEventChoice['style'],
      effect: c.effect as unknown as DebateChoiceEffect,
    })),
  };
}

export const DEBATE_EVENTS: DebateEventDef[] = RAW_DEBATE_EVENTS.map(convertRaw);

/** 按 id 取事件 */
export function getDebateEvent(id: string): DebateEventDef | undefined {
  return DEBATE_EVENTS.find((e) => e.id === id);
}

/** 事件类别标签配色 */
export const CATEGORY_CLASS: Record<DebateEventCategory, string> = {
  边事军政: 'text-[var(--color-cinnabar)] border-[var(--color-cinnabar)]',
  财赋民生: 'text-[#2B5B4E] border-[#2B5B4E]',
  吏治监察: 'text-[#3B5A82] border-[#3B5A82]',
  礼制宗藩: 'text-[#6B4E8A] border-[#6B4E8A]',
  灾异舆情: 'text-[#8A6A2F] border-[#8A6A2F]',
  宫闱内廷: 'text-[#7A3B5A] border-[#7A3B5A]',
  皇后相关: 'text-[#9B4E72] border-[#9B4E72]',
  太子相关: 'text-[#8A6A2F] border-[#8A6A2F]',
  亲王相关: 'text-[#6B4E8A] border-[#6B4E8A]',
};

// ==================== 席位解析 ====================

/** 席位 → 在任官。三公取第一位在任者，皇城司取 intelligence.chiefId，观风取第一位。 */
export interface SeatedOfficial {
  officialId: string;
  name: string;
  officeLabel: string;
  officeId?: string;
  faction: FactionId;
  portraitOfficeId?: string;
}

export function resolveSeat(state: GameState, seat: DebateSeat): SeatedOfficial | undefined {
  const fromCentral = (id: string): SeatedOfficial | undefined => {
    const holderId = state.centralOffices[id as keyof typeof state.centralOffices]?.holderId;
    const off = holderId ? state.officials[holderId] : undefined;
    if (!off || off.status !== 'active') return undefined;
    return { officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(state, off) || '该职', officeId: off.officeId ?? undefined, faction: off.faction };
  };
  if (seat === 'sangong') {
    const r = (state.sangong ?? []).find((x) => !x.restoredTurn);
    if (!r) return undefined;
    const off = state.officials[r.officialId];
    return { officialId: r.officialId, name: r.name, officeLabel: r.title, faction: r.faction ?? off?.faction ?? 'qingliu', portraitOfficeId: 'shangshuling' };
  }
  if (seat === 'chenghuangsi') {
    const cid = state.intelligence?.chiefId;
    const off = cid ? state.officials[cid] : undefined;
    if (!off) return undefined;
    return { officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(state, off) || '提举皇城司', officeId: off.officeId ?? undefined, faction: off.faction, portraitOfficeId: 'chenghuangsi' };
  }
  if (seat === 'guanfeng') {
    return fromCentral('guanfeng_1') ?? fromCentral('guanfeng_2') ?? fromCentral('guanfeng_3');
  }
  // 皇后：state.consorts 中在世皇后；无人则跳过（登基首朝未立后时）
  if (seat === 'huanghou') {
    const empress = (state.consorts ?? []).find((c) => c.rank === '皇后' && c.alive);
    if (!empress) return undefined;
    return { officialId: `consort_${empress.id}`, name: empress.name, officeLabel: '皇后', faction: 'imperial', portraitOfficeId: 'consort_empress' };
  }
  // 太子：在世且在册的皇太子；未立储则跳过
  if (seat === 'taizi') {
    const heir = (state.royals ?? []).find((r) => r.isCrownPrince && r.alive);
    if (!heir) return undefined;
    return { officialId: `royal_${heir.id}`, name: heir.name, officeLabel: '皇太子', faction: 'imperial', portraitOfficeId: 'heir' };
  }
  // 亲王：在世成年亲王（含皇弟）；无则跳过
  if (seat === 'qinwang') {
    const prince = (state.royals ?? []).find((r) => r.alive && r.title.includes('亲王'));
    if (!prince) return undefined;
    return { officialId: `royal_${prince.id}`, name: prince.name, officeLabel: prince.title, faction: 'imperial', portraitOfficeId: 'prince' };
  }
  // 宗室：在世成年宗室（皇弟优先，其次皇子）；无则跳过
  if (seat === 'zongshi') {
    const kin = (state.royals ?? []).find((r) => r.alive && r.gender === '男' && r.age >= 16)
      ?? (state.royals ?? []).find((r) => r.alive);
    if (!kin) return undefined;
    return { officialId: `royal_${kin.id}`, name: kin.name, officeLabel: kin.title, faction: 'imperial', portraitOfficeId: 'prince' };
  }
  // 太子太傅：取东宫属官（若有），否则由三公首位兼任
  if (seat === 'taizi_taifu') {
    const tutor = fromCentral('taizi_taifu');
    if (tutor) return tutor;
    return resolveSeat(state, 'sangong');
  }
  // 翰林院学士：取第一位在任翰林
  if (seat === 'hanlin') {
    return fromCentral('hanlin_1') ?? fromCentral('hanlin_xueshi') ?? resolveSeat(state, 'sangong');
  }
  const map: Partial<Record<DebateSeat, string>> = {
    shangshuling: 'shangshuling', zhongshuling: 'zhongshuling', shizhong: 'shizhong',
    shumishi: 'shumishi', shumi_fushi: 'shumi_fushi', libu_personnel: 'libu_personnel',
    hubu: 'hubu', libu_rites: 'libu_rites', bingbu: 'bingbu', xingbu: 'xingbu', gongbu: 'gongbu',
    yushi_zhongcheng: 'yushi_zhongcheng', dianqiansi: 'dianqiansi',
    bingbi_taijian: 'bingbi_taijian', jianjun_dugong: 'jianjun_dugong',
    suwei_taijian: 'suwei_taijian', xuncha_zhongshi: 'xuncha_zhongshi',
  };
  return fromCentral(map[seat] ?? seat);
}

/** 事件的目标道：锚点道优先（事件发生在哪、效果落在哪），无锚点则按分类兜底 */
export function resolveEventTargetDaos(state: GameState, event: DebateEventDef): string[] {
  // 地名锚点优先：只取游戏中真实存在的道
  if (event.anchorDaoIds && event.anchorDaoIds.length > 0) {
    const valid = event.anchorDaoIds.filter((id) => Object.values(state.daos).some((d) => d.id === id));
    if (valid.length > 0) return valid;
  }
  if (event.category === '边事军政') {
    const fs = state.frontiers;
    const worst = (['beidi', 'xirong', 'nanman'] as const)
      .filter((f) => fs[f])
      .sort((a, b) => (fs[b].pressure + fs[b].threatLevel * 15) - (fs[a].pressure + fs[a].threatLevel * 15))[0];
    const frontierDao = worst ? Object.values(state.daos).find((d) => d.isFrontier) : undefined;
    return frontierDao ? [frontierDao.id] : Object.values(state.daos).slice(0, 1).map((d) => d.id);
  }
  if (event.category === '灾异舆情') {
    const d = Object.values(state.daos).find((x) => x.disaster && !x.disasterRelieved);
    return d ? [d.id] : Object.values(state.daos).slice(0, 1).map((x) => x.id);
  }
  if (event.category === '财赋民生') {
    const sorted = Object.values(state.daos).slice().sort((a, b) => {
      const ta = Object.values(state.counties).filter((c) => c.daoId === a.id).reduce((s, c) => s + c.taxBase, 0);
      const tb = Object.values(state.counties).filter((c) => c.daoId === b.id).reduce((s, c) => s + c.taxBase, 0);
      return tb - ta;
    });
    return sorted.slice(0, 2).map((d) => d.id);
  }
  return [];
}

/** 应用事件选项效果（中等力度），直接改动 state；返回记账文本。 */
export function applyDebateEventEffect(
  state: GameState,
  event: DebateEventDef,
  choiceId: string,
  targetDaoIds: string[],
  /** 廷议甲：逆势强推时收益类系数（0.7）；代价类与布尔授权不吃折扣 */
  gainScale = 1
): { note: string; favorChanges: Partial<Record<FactionId, number>> } {
  const choice = event.choices.find((c) => c.id === choiceId) ?? event.choices[0];
  const fx = choice.effect;
  const note = fx.note;
  // 收益打折、代价照付：正值收益乘系数；负向变动中「减流民/减贪腐/减边患」亦属收益
  const gain = (v: number) => v > 0 ? Math.round(v * gainScale * 100) / 100 : v;
  const relief = (v: number) => v < 0 ? Math.round(v * gainScale * 100) / 100 : v;

  // 负银效应穿底时转记亏空台账，国库不为负且亏空口径不变
  if (fx.silver) {
    const nextSilver = Math.round((state.treasury + gain(fx.silver)) * 100) / 100;
    if (nextSilver < 0) {
      state.deficit = (state.deficit ?? 0) - nextSilver;
      state.treasury = 0;
    } else {
      state.treasury = nextSilver;
    }
  }
  if (fx.grain) state.grain = Math.round((state.grain + gain(fx.grain)) * 100) / 100;
  if (fx.morale) state.nationalMorale = clamp(state.nationalMorale + gain(fx.morale), 0, 100);
  if (fx.authority) state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + gain(fx.authority), 0, 100);
  // 廷议"和战之议"授权主动启衅，并扣威望（主动开战的政治代价）
  if (fx.warDeclare) {
    const fid = fx.warDeclare.factionId;
    const list = state.warDebateAuthorization ?? [];
    if (!list.includes(fid)) state.warDebateAuthorization = [...list, fid];
    if (fx.warDeclare.authorityCost) {
      state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - fx.warDeclare.authorityCost, 0, 100);
    }
  }

  if (fx.frontier) {
    (Object.keys(fx.frontier) as FrontierFactionId[]).forEach((fid) => {
      const f = state.frontiers[fid];
      if (!f) return;
      const ch = fx.frontier![fid]!;
      if (ch.pressure) f.pressure = clamp(f.pressure + relief(ch.pressure), 0, 100);
      if (ch.threat) f.threatLevel = clamp((f.threatLevel as number) + relief(ch.threat), 1, 5) as typeof f.threatLevel;
    });
  }

  if (fx.dao && targetDaoIds.length > 0) {
    targetDaoIds.forEach((did) => {
      const dao = Object.values(state.daos).find((d) => d.id === did);
      if (!dao) return;
      const d = fx.dao!;
      if (d.taxBasePct) {
        Object.values(state.counties).filter((c) => c.daoId === did).forEach((c) => {
          c.taxBase = Math.round(c.taxBase * (1 + gain(d.taxBasePct!)) * 100) / 100;
        });
      }
      if (d.commerce) {
        Object.values(state.counties).filter((c) => c.daoId === did).forEach((c) => {
          c.commerce = clamp((c.commerce ?? 30) + gain(d.commerce!), 0, 100);
        });
      }
      if (d.troops) dao.troops = Math.max(0, dao.troops + gain(d.troops));
      if (d.armyMorale) dao.armyMorale = clamp(dao.armyMorale + gain(d.armyMorale), 0, 100);
      if (d.fortification) dao.fortification = clamp(dao.fortification + gain(d.fortification), 0, 100);
      if (d.tuntianRatio) applyTuntianDelta(state, dao, clamp((dao.tuntianRatio ?? 0) + gain(d.tuntianRatio), 0, 0.6));
      if (d.relieveDisaster && dao.disaster) { dao.disaster = null; dao.disasterRelieved = true; }
    });
  }

  if (fx.county) {
    Object.values(state.counties).forEach((c) => {
      const x = fx.county!;
      if (x.refugees) c.refugees = Math.max(0, c.refugees + relief(x.refugees));
      if (x.hiddenLandRate) c.hiddenLandRate = clamp(c.hiddenLandRate + relief(x.hiddenLandRate), 0, 0.55);
      if (x.corruption) c.magistrateCorruption = clamp(c.magistrateCorruption + relief(x.corruption), 0, 100);
      if (x.security) c.security = clamp(c.security + gain(x.security), 0, 100);
      if (x.morale) c.morale = clamp(c.morale + gain(x.morale), 0, 100);
    });
  }

  if (fx.favor) {
    (Object.keys(fx.favor) as FactionId[]).forEach((fid) => {
      const d = gain(fx.favor![fid]!);
      if (state.factions[fid]) state.factions[fid].favor = clamp(state.factions[fid].favor + d, 0, 100);
    });
  }
  // 第6项③：廷议「留质子」一次性文案挂结构化风闻源；关闭开关时全旁路
  // 原有 note/效果一字不改。
  noteHostageFromDebate(state, note);
  return { note, favorChanges: fx.favor ?? {} };
}

/**
 * 按表态给派系好感：廷议甲起跟随席位最终五档（力主/力斥 ±2、附议/异议 ±1）
 * 暂缓（最后一个选项）反转。
 */
export function applyStanceFavor(state: GameState, event: DebateEventDef, choiceId: string, debate?: CourtDebate): void {
  const isLast = event.choices[event.choices.length - 1]?.id === choiceId;
  const trendEntries: { faction: FactionId; favorDelta: number }[] = [];
  event.speeches.forEach((s) => {
    const seat = resolveSeat(state, s.seat);
    if (!seat) return;
    const f = seat.faction;
    if (!state.factions[f]) return;
    const dynamic = debate ? debateFavorDelta(debate, seat.officialId, isLast) : null;
    const dir = dynamic && dynamic.faction === f
      ? dynamic.delta
      : isLast
        ? (s.stance === 'support' ? -1 : s.stance === 'oppose' ? 1 : 0)
        : (s.stance === 'support' ? 1 : s.stance === 'oppose' ? -1 : 0);
    if (dir) {
      state.factions[f].favor = clamp(state.factions[f].favor + dir, 0, 100);
      trendEntries.push({ faction: f, favorDelta: dir });
    }
  });
  // 白名单埋点：廷议席位表态按净方向记倾向
  noteDebateStanceTrend(state, trendEntries, 'high');
}

/** 从事件生成廷议表态（按席位，缺席位则跳过；三公无人自动跳过） */
export function buildEventOpinions(
  state: GameState,
  event: DebateEventDef
): { officialId: string; officeId?: string; name: string; officeLabel: string; faction: FactionId; stance: 'support' | 'oppose' | 'neutral'; publicText: string; privateText: string; seat: string }[] {
  const out: ReturnType<typeof buildEventOpinions> = [];
  const used = new Set<string>();
  for (const s of event.speeches) {
    const seat = resolveSeat(state, s.seat);
    if (!seat || used.has(seat.officialId)) continue;
    used.add(seat.officialId);
    out.push({
      officialId: seat.officialId,
      officeId: seat.portraitOfficeId ?? seat.officeId,
      name: seat.name,
      officeLabel: s.seatLabel,
      faction: seat.faction,
      stance: s.stance,
      publicText: s.short,
      privateText: s.full,
      seat: s.seatLabel,
    });
  }
  return out;
}

/** 追加编年（本地轻量实现，避免循环依赖；新近在前，至多 180 条） */
export function recordDebateChronicle(state: GameState, summary: string): void {
  state.chronicle.unshift({
    turn: state.turn, year: state.year, season: state.season,
    category: '政事', summary, notable: false,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/**
 * 由廷议事件类别与选项效果推导政见主标签（供五派立场表态层用，不参与数值结算）。
 * 200 条事件无需逐条写标签：按 category 兜底 + 选项 effect 的财/军/民生/吏治字段加标签。
 */
function inferDebateStanceTags(event: DebateEventDef): string[] {
  const tags = new Set<string>();
  const c = event.category;
  if (c === '边事军政') { tags.add('巩固边防'); tags.add('优恤军士'); }
  else if (c === '财赋民生') { tags.add('短期增收'); tags.add('安抚百姓'); }
  else if (c === '吏治监察') { tags.add('肃吏治'); tags.add('规范言责'); }
  else if (c === '礼制宗藩') { tags.add('复古制'); tags.add('折中息争'); }
  else if (c === '灾异舆情') { tags.add('安抚百姓'); tags.add('省财崇俭'); }
  else if (c === '宫闱内廷') { tags.add('约束内廷'); tags.add('维持规制'); }
  else { tags.add('复古制'); tags.add('折中息争'); }
  // 选项效果反向提炼：多数派选项的实质取向补充到事件主标签
  event.choices.forEach((ch) => {
    const fx = ch.effect;
    if ((fx.silver ?? 0) < -500) tags.add('耗费经费');
    if ((fx.silver ?? 0) > 500) tags.add('短期增收');
    if ((fx.morale ?? 0) < -2) tags.add('加重民户负担');
    if ((fx.county?.corruption ?? 0) < 0) tags.add('肃吏治');
    if (fx.frontier && Object.keys(fx.frontier).length > 0) tags.add('巩固边防');
  });
  return Array.from(tags);
}

/** 按事件构造常驻廷议：上奏人为主管席位在任官，表态按席位文案，选项为事件自定义 */
export function buildEventDebate(state: GameState, event: DebateEventDef): CourtDebate | null {
  const proposer = resolveSeat(state, event.proposerSeat);
  const opinions = buildEventOpinions(state, event);
  if (!proposer && opinions.length === 0) return null;
  const debate: DebateOpinion[] = opinions.map((o) => ({
    officialId: o.officialId, officeId: o.officeId, name: o.name, officeLabel: o.officeLabel,
    faction: o.faction, stance: o.stance, publicText: o.publicText, privateText: o.privateText, seat: o.seat,
  }));
  const silverNeeded = Math.max(0, ...event.choices.map((c) => Math.max(0, -(c.effect.silver ?? 0))));
  const baseOverlay = stanceSpeechLines(judgeAllStances(inferDebateStanceTags(event)), event.title, 'high');
  const mentorNote = mentorDebateNote(state, debate.map((o) => o.officialId));
  const result: CourtDebate = {
    id: `debate_${event.id}_${state.turn}`,
    turn: state.turn,
    topic: event.title,
    topicTitle: event.title,
    proposalFull: event.briefFull,
    stanceOverlay: mentorNote ? `${baseOverlay}${mentorNote}` : baseOverlay,
    mentorNote,
    proposerName: proposer?.name ?? '主管堂官',
    proposerOffice: proposer?.officeLabel ?? tuituiOfficeLabel(state, event.proposerSeat),
    proposal: event.briefShort,
    requestedSilver: silverNeeded,
    stanceTag: event.category,
    debate,
    questionedIds: [],
    choices: event.choices.map((c, i) => ({
      id: c.id, label: c.label, hint: c.hint,
      style: c.style ?? (i === 0 ? 'primary' : 'secondary'),
    })),
    eventId: event.id,
    resolved: false,
  };
  // 廷议甲：五档动态立场 + 每选项势头 + 进场锁定的拉拢次数
  initializeDebateMeta(state, result, event.choices.map((c) => choiceBehaviorTags(c.effect)));
  return result;
}

/**
 * 事件抽取权重（用户设计倾向 → 本实现配平）：
 * - 分类基础：一般 1.0；宫闱内廷 0.6；宗室四类 0.45（朝议以军国大事为主，不为宗室牵绊）
 * - 新解锁：解锁后 5 年内 1.4 线性回落到 1.0（原稿 ×2.0 过猛，200 条大池易刷屏）
 * - 重复：二次 ×0.6，三次及以上 ×0.35
 * - 局势：边衅/灾伤/国库/宗藩四类吃紧时，对应分类 ×1.5
 * - 冷却：近 4 季用过的不抽；池空则放宽冷却
 */
function eventWeight(state: GameState, event: DebateEventDef): number {
  let w = 1.0;
  if (event.category === '宫闱内廷') w *= 0.6;
  if (CLAN_CATEGORIES.includes(event.category)) w *= 0.45;
  // 新解锁衰减：≤5 年从 1.4 线性回落到 1.0
  const age = state.year - event.unlockYear;
  if (age >= 0 && age < 5) w *= 1.4 - (age / 5) * 0.4;
  // 重复惩罚
  const stat = state.debateEventStats?.[event.id];
  if (stat) {
    if (stat.count === 1) w *= 0.6;
    else if (stat.count >= 2) w *= 0.35;
  }
  // 局势加成
  const fs = state.frontiers;
  const frontierHot = (['beidi', 'xirong', 'nanman'] as const).some(
    (f) => fs[f] && (fs[f].threatLevel >= 3 || fs[f].pressure >= 55)
  );
  const disasterHot = Object.values(state.daos).some((d) => d.disaster && !d.disasterRelieved);
  const treasuryTight = state.treasury < 160000 || isTreasuryDeficit(state) || (state.legacy?.deficitSeasons ?? 0) >= 2;
  // 宗藩局势吃紧：仅当宗室被圈禁、或成年皇弟掌禁军时才给宗室事件加成（开局性格强硬不算）
  const clanHot = (state.royals ?? []).some(
    (r) => r.alive && (r.confined || (r.commandsGuards && r.age >= 16))
  );
  if (event.category === '边事军政' && frontierHot) w *= 1.5;
  if (event.category === '灾异舆情' && disasterHot) w *= 1.5;
  if (event.category === '财赋民生' && treasuryTight) w *= 1.5;
  if (CLAN_CATEGORIES.includes(event.category) && clanHot) w *= 1.5;
  return w;
}

/** 廷议身份前提：纯判定、不计入掷骰；缺对应身份者不入事件池，避免未立太子却议东宫事 */
const hasLivingCrownPrince = (state: GameState) => (state.royals ?? []).some((r) => r.isCrownPrince && r.alive);
const hasLivingEmpress = (state: GameState) => (state.consorts ?? []).some((c) => c.rank === '皇后' && c.alive);
const hasLivingPrince = (state: GameState) => (state.royals ?? []).some((r) => r.alive && r.title.includes('亲王'));
const hasLivingImperialSon = (state: GameState) => (state.royals ?? []).some((r) => r.alive && r.relation === '皇子');
const hasLivingPrincess = (state: GameState) =>
  (state.royals ?? []).some((r) => r.alive && (r.relation === '皇女' || r.title.includes('公主')));

/** 事件 id → 身份前提；未列者不设前提 */
const DEBATE_EVENT_PREREQUISITES: Record<string, (state: GameState) => boolean> = {
  // 须已立太子（东宫、储位相关）
  evt_046: hasLivingCrownPrince, evt_098: hasLivingCrownPrince, evt_099: hasLivingCrownPrince,
  evt_100: hasLivingCrownPrince, evt_135: hasLivingCrownPrince, evt_156: hasLivingCrownPrince,
  evt_165: hasLivingCrownPrince, evt_187: hasLivingCrownPrince, evt_188: hasLivingCrownPrince,
  evt_191: hasLivingCrownPrince, evt_198: hasLivingCrownPrince,
  // 须已立皇后（中宫、后族相关）
  evt_059: hasLivingEmpress, evt_060: hasLivingEmpress, evt_097: hasLivingEmpress,
  evt_133: hasLivingEmpress, evt_134: hasLivingEmpress, evt_163: hasLivingEmpress,
  // 须有亲王在册（含藩王、王府与亲王之子）
  evt_054: hasLivingPrince, evt_123: hasLivingPrince, evt_153: hasLivingPrince,
  evt_166: hasLivingPrince, evt_167: hasLivingPrince, evt_168: hasLivingPrince,
  evt_169: hasLivingPrince, evt_170: hasLivingPrince,
  // 须有皇子在册
  evt_119: hasLivingImperialSon,
  // 须有公主／皇女在册
  evt_045: hasLivingPrincess, evt_120: hasLivingPrincess,
  // 反向：未立太子时才有册立储君之议，已立储则不再抽
  evt_089: (state) => !hasLivingCrownPrince(state),
};

function debateEventPrerequisiteMet(state: GameState, event: DebateEventDef): boolean {
  const check = DEBATE_EVENT_PREREQUISITES[event.id];
  return check ? check(state) : true;
}

/** 从池中按权重抽一件，排除冷却与本次已选；写入节流历史与触发台账 */
export function pickDebateEvent(state: GameState, rng: SeededRng, excludeIds: Set<string> = new Set()): DebateEventDef | undefined {
  // 分批解锁：只取已到年份的事件
  const yearPool = DEBATE_EVENTS.filter((e) => state.year >= e.unlockYear);
  // 身份前提过滤：过滤后为空则退回年份池，不使事件抽取断档（抽取掷骰次数不变）
  let pool = yearPool.filter((e) => debateEventPrerequisiteMet(state, e));
  if (pool.length === 0) pool = yearPool;
  if (pool.length === 0) pool = DEBATE_EVENTS.filter((e) => e.unlockYear === 1);
  // 冷却 4 季 + 本次已选
  const recent = new Set(state.recentDebateEventIds ?? []);
  let cand = pool.filter((e) => !recent.has(e.id) && !excludeIds.has(e.id));
  if (cand.length === 0) cand = pool.filter((e) => !excludeIds.has(e.id));
  if (cand.length === 0) cand = pool;
  // 加权轮盘
  const weights = cand.map((e) => eventWeight(state, e));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng.next() * total;
  let pick = cand[cand.length - 1];
  for (let i = 0; i < cand.length; i++) {
    roll -= weights[i];
    if (roll <= 0) { pick = cand[i]; break; }
  }
  // 记账
  state.recentDebateEventIds = [...(state.recentDebateEventIds ?? []), pick.id].slice(-8);
  if (!state.debateEventStats) state.debateEventStats = {};
  const prev = state.debateEventStats[pick.id];
  state.debateEventStats[pick.id] = { count: (prev?.count ?? 0) + 1, lastTurn: state.turn };
  return pick;
}

/** 本季抽取 N 件互不重复的廷议事件（春夏秋 1~3 件；大朝会另走单件） */
export function pickDebateEvents(state: GameState, rng: SeededRng, count: number): DebateEventDef[] {
  const picked: DebateEventDef[] = [];
  const exclude = new Set<string>();
  for (let i = 0; i < count; i++) {
    const e = pickDebateEvent(state, rng, exclude);
    if (!e) break;
    picked.push(e);
    exclude.add(e.id);
  }
  return picked;
}

