/**
 * 玩家主动廷议引擎
 *
 * - 与 200 条随机廷议独立：本模块只处理玩家在宣政殿「发起廷议」页签点选的 18 篇。
 * - 每季限发起一次，与随机廷议并存。
 * - 席位发言直接复用 debateEvents.resolveSeat 的席位映射（无人在任则跳过）。
 * - 六理念标签（仁政/苛政/崇文/重武/强中央/宽宗藩）结算为五派好感；无倾向不结算。
 * - 第 3/4 篇选项接真实税制动作（levyTax / grantTaxRemission）。
 */
import {
  GameState, CourtDebate, DebateOpinion, FactionId, DaoId, AdditionalTaxId, TuituiTarget,
} from '../types/game';
import {
  ACTIVE_DEBATE_EVENTS, ActiveDebateDef, ActiveChoice, getActiveDebateEvent,
} from '../data/activeDebateEventsData';
import { resolveSeat } from './debateEvents';
import { tuituiOfficeLabel } from './officeLabel';
import { judgeAllStances, stanceSpeechLines } from './factionStanceAI';
import { noteIdeologyTagStanceTrend } from './factionStanceTrend';
import { mentorDebateNote } from './mentorNetwork';
import { levyTax, remitTax, grantTaxRemission, ADDITIONAL_TAX_DEFS, assessTaxResistance, taxResistanceLabel } from './taxSystem';
import { buildCourtNomination, getTuituiTargets, tuituiChoices } from './courtNominationSystem';
import { choiceBehaviorTags, debateFavorDelta, initializeDebateMeta } from './debateStanceResolver';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 六理念标签 → 五派好感（无倾向为空；一个选项可多标签累加） */
const IDEOLOGY_FAVOR: Record<string, Partial<Record<FactionId, number>>> = {
  仁政: { qingliu: 2, xungui: -1, shijia: -1, haoqiang: -1 },
  苛政: { qingliu: -2, haoqiang: 2, imperial: 1 },
  崇文: { qingliu: 2, shijia: 2, xungui: -1 },
  重武: { xungui: 2, qingliu: -1, shijia: -1 },
  强中央: { imperial: 2, qingliu: -1, xungui: -1, shijia: -1, haoqiang: -1 },
  宽宗藩: { shijia: 2, imperial: -1, qingliu: -1 },
};

/** 标签好感结算（与派系立场表态叠加，量级更轻） */
export function applyIdeologyTags(state: GameState, tags: string[] | undefined): void {
  if (!tags) return;
  const trendDeltas: Partial<Record<FactionId, number>> = {};
  for (const tag of tags) {
    const delta = IDEOLOGY_FAVOR[tag];
    if (!delta) continue;
    (Object.keys(delta) as FactionId[]).forEach((fid) => {
      if (!state.factions[fid]) return;
      const v = delta[fid] ?? 0;
      state.factions[fid].favor = clamp(state.factions[fid].favor + v, 0, 100);
      trendDeltas[fid] = (trendDeltas[fid] ?? 0) + v;
    });
  }
  // 白名单埋点：理念标签按净方向记一次倾向；不劫持 favor
  noteIdeologyTagStanceTrend(state, trendDeltas, 'high');
}

/** 本季是否用过主动廷议（换季由 advanceSeason 清零） */
export function activeDebateUsedThisSeason(state: GameState): boolean {
  return state.activeDebateUsedTurn === state.turn;
}

/** 某主动廷议是否已解锁 */
export function isActiveDebateUnlocked(state: GameState, ev: ActiveDebateDef): boolean {
  return state.year >= ev.unlockYear;
}

/** 当前可发起的主动廷议（已解锁，按模块与编号排序） */
export function availableActiveDebates(state: GameState): ActiveDebateDef[] {
  return ACTIVE_DEBATE_EVENTS.filter((e) => isActiveDebateUnlocked(state, e));
}

/**
 * 构造主动廷议的 CourtDebate。
 * 席位解析复用 resolveSeat：无人在任的席位自动跳过（与随机池一致）。
 */
export function buildActiveDebate(state: GameState, ev: ActiveDebateDef): CourtDebate | null {
  const proposer = resolveSeat(state, ev.proposerSeat as never);
  const opinions: DebateOpinion[] = [];
  const used = new Set<string>();
  for (const sp of ev.speeches) {
    const seat = resolveSeat(state, sp.seat as never);
    if (!seat || used.has(seat.officialId)) continue;
    used.add(seat.officialId);
    opinions.push({
      officialId: seat.officialId,
      officeId: seat.portraitOfficeId ?? seat.officeId,
      name: seat.name,
      officeLabel: sp.seatLabel,
      faction: seat.faction,
      stance: sp.stance,
      publicText: sp.short,
      privateText: sp.full,
      seat: sp.seatLabel,
    });
  }
  if (!proposer && opinions.length === 0) return null;
  const stanceTags = ev.choices.map((c) => c.effect.ideologyTags ?? []).flat();
  const baseOverlay = stanceSpeechLines(judgeAllStances(stanceTags), ev.title, 'high');
  const mentorNote = mentorDebateNote(state, opinions.map((o) => o.officialId));
  const debate: CourtDebate = {
    id: `active_${ev.id}_${state.turn}`,
    turn: state.turn,
    topic: ev.title,
    topicTitle: ev.title,
    proposalFull: ev.briefFull,
    proposal: ev.briefShort,
    proposerName: proposer?.name ?? '主议官',
    proposerOffice: proposer?.officeLabel ?? tuituiOfficeLabel(state, ev.proposerSeat),
    requestedSilver: 0,
    stanceTag: ev.module,
    stanceOverlay: mentorNote ? `${baseOverlay}${mentorNote}` : baseOverlay,
    mentorNote,
    debate: opinions,
    questionedIds: [],
    choices: ev.choices.map((c) => ({ id: c.id, label: c.label, hint: c.hint, style: c.style })),
    resolved: false,
    activeEventId: ev.id,
  };
  initializeDebateMeta(state, debate, ev.choices.map((c) => choiceBehaviorTags(c.effect)));
  return debate;
}

/** 发起主动廷议：写 state.courtDebate，登记台账，本季标记已用 */
export function conveneActiveDebate(
  state: GameState,
  eventId: string,
  target?: TuituiTarget,
  plan?: CourtDebate['taxPlan'],
  opts?: { exemptQuota?: boolean; strictEligibleOnly?: boolean },
): { ok: boolean; note: string } {
  // 中枢阙奏请廷推折（甲方案）：豁免每季主动廷议额度，且不占用玩家本季那一次额度
  if (!opts?.exemptQuota && activeDebateUsedThisSeason(state)) {
    return { ok: false, note: '本季已发起过廷议，请待换季后再举。' };
  }
  const ev = getActiveDebateEvent(eventId);
  if (!ev) return { ok: false, note: '无此廷议题。' };
  if (!isActiveDebateUnlocked(state, ev)) {
    return { ok: false, note: `「${ev.title}」尚未到解锁年份。` };
  }
  const debate = buildActiveDebate(state, ev);
  if (!debate) return { ok: false, note: '朝中无可用列席官员，廷议作罢。' };

  // 财税廷议定制：税目/由头/期限/监税/强行（act_03）或蠲免之道与季数（act_04）。
  // 原「廷议·加税」页签并入本流程后，财税动作一律由这里写入 taxPlan，裁决时按定制执行。
  if (plan && (ev.id === 'act_03' || ev.id === 'act_04')) {
    debate.taxPlan = plan;
    if (ev.id === 'act_03' && plan.kind === 'levy' && plan.taxId) {
      const def = ADDITIONAL_TAX_DEFS[plan.taxId];
      const resistance = assessTaxResistance(state, plan.taxId);
      const term = plan.years == null ? '永为常制' : `以${plan.years}年为限`;
      debate.proposal = `以「${plan.pretext ?? '国用不足'}」为由开征${def.name}，${term}${plan.eunuchSupervised ? '，遣中使监税' : ''}${plan.forced ? '，强行下旨' : ''}。`;
      debate.proposalFull = `${ev.briefFull}\n\n本议所系：${def.name}（廷议${taxResistanceLabel(resistance)}）。`;
      debate.choices = debate.choices.map((c) => ({
        ...c,
        hint: c.id === 'a'
          ? `按定制开征${def.name}，廷议${taxResistanceLabel(resistance)}${resistance >= 70 && !plan.forced ? '（须勾强行下旨）' : ''}`
          : c.hint,
      }));
    } else if (ev.id === 'act_04' && plan.kind === 'remission' && plan.daoId) {
      const dao = state.daos[plan.daoId];
      debate.proposal = `蠲免${dao?.name ?? '该道'}田赋${plan.seasons ?? 1}季，以昭天子体恤。`;
      debate.proposalFull = `${ev.briefFull}\n\n本议所系：${dao?.name ?? '该道'}，${plan.seasons ?? 1}季。`;
      debate.choices = debate.choices.map((c) => ({
        ...c,
        hint: c.id === 'a' || c.id === 'b'
          ? `按定制蠲${dao?.name ?? '该道'}田赋${plan.seasons ?? 1}季`
          : c.hint,
      }));
    }
  }

  // 廷推补缺 / 驳罢举荐：必须绑定真实空阙或荐举折，生成得荐名单后动态改写选项
  // 中枢阙奏请廷推（exemptQuota）：直接以传入 target 为准，走严格合例名单（去名单外钦点与暂缓）
  if (ev.id === 'act_01' || ev.id === 'act_02') {
    const kind = ev.id === 'act_01' ? 'vacancy' : 'rejected';
    let chosen: TuituiTarget | undefined;
    if (opts?.exemptQuota && target) {
      chosen = { ...target, officeLabel: target.officeLabel || tuituiOfficeLabel(state, target.officeId) };
    } else {
      const valid = getTuituiTargets(state, kind);
      chosen = target && valid.find((t) => (
        t.officeId === target.officeId && (kind === 'vacancy' || t.memorialId === target.memorialId)
      ));
    }
    if (!chosen) {
      return {
        ok: false,
        note: kind === 'vacancy'
          ? '当前无州府及以上空阙可廷推；若有未决荐举折，可用「驳罢举荐」另求众议。'
          : '当前无州府及以上荐举折可驳；若无荐举折，可用「廷推补缺」公举人选。',
      };
    }
    const nomination = buildCourtNomination(state, kind, chosen);
    if (!nomination) return { ok: false, note: '朝中无可用推荐人或合格候选，廷推作罢。' };
    debate.nomination = nomination;
    debate.choices = tuituiChoices(nomination, opts?.strictEligibleOnly ? { strictEligibleOnly: true } : undefined);
    const scope = nomination.fromGrandCourt ? '大朝会全体列席' : '朝班十四席';
    if (kind === 'vacancy') {
      debate.proposal = opts?.strictEligibleOnly
        ? `廷推${nomination.officeLabel}补缺：${scope}各举所知，只就合例众议推重者候圣择。`
        : `廷推${nomination.officeLabel}补缺：${scope}各举所知，得荐多者三人候圣择，亦可另择他人。`;
    } else {
      debate.proposal = `所荐${chosen.recommendedNames || '之人'}不惬圣意，令${scope}别举：得荐多者三人候圣择，亦可另择他人。`;
    }
    // 名单已在下方独立展示，此处只交代议题与原荐，不再赘述"具列于下"。
    debate.proposalFull = `${ev.briefFull}\n\n本议所系：${nomination.officeLabel}${kind === 'rejected' && chosen.recommendedNames ? `（原荐：${chosen.recommendedNames}）` : ''}。`;
  }
  // 廷议甲：财税/廷推定制会改写选项，势头须按最终选项重算一次（拉拢次数按进场重锁）
  const baseTags = ev.choices.map((c) => choiceBehaviorTags(c.effect));
  initializeDebateMeta(state, debate, debate.choices.map((c, i) => baseTags[i] ?? ['维持规制']));

  // 与常朝廷议真正并行——若当前有未决廷议，特召排入待议队尾而非覆盖。
    // 保留本季尚未裁决的随机廷议与怠政计数。
  const pending = [...(state.pendingDebates ?? [])];
  const unresolved = state.courtDebate && !state.courtDebate.resolved ? state.courtDebate : null;
  let queueNote = '';
  if (unresolved) {
    pending.push(debate);
    state.pendingDebates = pending;
    queueNote = `常朝廷议「${unresolved.topicTitle ?? unresolved.topic}」未结，此议已排入待议，裁决后依次呈上。`;
  } else if (pending.length > 0) {
    state.courtDebate = pending.shift()!;
    state.pendingDebates = [...pending, debate];
    queueNote = '本季尚有常朝廷议待裁，此议已排入待议，裁决后依次呈上。';
  } else {
    state.courtDebate = debate;
    state.pendingDebates = [];
  }
  // 中枢阙奏请廷推折豁免额度且不占用玩家本季那一次主动廷议额度
  if (!opts?.exemptQuota) state.activeDebateUsedTurn = state.turn;
  if (!state.activeDebateStats) state.activeDebateStats = {};
  const prev = state.activeDebateStats[ev.id];
  state.activeDebateStats[ev.id] = { count: (prev?.count ?? 0) + 1, lastTurn: state.turn };
  const seat = resolveSeat(state, ev.proposerSeat as never);
  const extra = debate.nomination ? `所议${debate.nomination.officeLabel}，` : '';
  return { ok: true, note: `诏开廷议「${ev.title}」，${extra}` + (seat ? `${seat.name}等列席议之。` : '百官列席议之。') + queueNote };
}

/** 席位表态给好感：廷议甲起跟随最终五档；最后一个选项（多为暂缓）反转 */
function applySpeechStanceFavor(state: GameState, ev: ActiveDebateDef, choiceId: string, debate: CourtDebate): void {
  const isLast = ev.choices[ev.choices.length - 1]?.id === choiceId;
  const used = new Set<string>();
  ev.speeches.forEach((sp) => {
    const seat = resolveSeat(state, sp.seat as never);
    if (!seat || used.has(seat.officialId)) return;
    used.add(seat.officialId);
    const f = seat.faction;
    if (!state.factions[f]) return;
    const dynamic = debateFavorDelta(debate, seat.officialId, isLast);
    const dir = dynamic && dynamic.faction === f
      ? dynamic.delta
      : isLast
        ? (sp.stance === 'support' ? -1 : sp.stance === 'oppose' ? 1 : 0)
        : (sp.stance === 'support' ? 1 : sp.stance === 'oppose' ? -1 : 0);
    if (dir) state.factions[f].favor = clamp(state.factions[f].favor + dir, 0, 100);
  });
}

/**
 * 裁决主动廷议：通用 effect + 席位表态 + 六标签好感 + 税务动作，返回 note。
 * grantFlatAuthority=false 时不给顺议保底 +1，交由调用方按结果闭环结算（逆势强推路径）。
 */
export function resolveActiveDebate(
  state: GameState,
  debate: CourtDebate,
  choiceId: string,
  gainScale = 1,
  grantFlatAuthority = true,
): string {
  const ev = debate.activeEventId ? getActiveDebateEvent(debate.activeEventId) : undefined;
  if (!ev) return '';
  const choice: ActiveChoice | undefined = ev.choices.find((c) => c.id === choiceId);
  if (!choice) return '';
  const fx = choice.effect;
  // 廷议甲：白名单打折——只折通用收益正值；税制动作/封驳偏置/科举回写/理念标签整体不折
  const gain = (v: number) => v > 0 ? Math.round(v * gainScale * 100) / 100 : v;

  // 1) 通用数值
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
  // 封驳权规制廷议（act_17）：真实改写枢密封驳倾向与适用范围，而非仅叙事
  if (fx.shumishiVetoBias) {
    state.shumishiVetoBias = clamp((state.shumishiVetoBias ?? 12) + fx.shumishiVetoBias, 0, 100);
  }
  if (fx.restrictShumishiVeto !== undefined) {
    state.shumishiVetoScopeLimited = fx.restrictShumishiVeto;
  }
  if (fx.favor) {
    (Object.keys(fx.favor) as FactionId[]).forEach((fid) => {
      if (!state.factions[fid]) return;
      state.factions[fid].favor = clamp(state.factions[fid].favor + gain(fx.favor![fid] ?? 0), 0, 100);
    });
  }

  // 2) 席位点名表态的派系好感
  applySpeechStanceFavor(state, ev, choiceId, debate);

  // 3) 六理念标签好感
  applyIdeologyTags(state, fx.ideologyTags);

  // 4) 真实税制动作
  let taxNote = '';
  if (fx.taxAction) {
    const a = fx.taxAction;
    const plan = debate.taxPlan;
    if (a.kind === 'levy') {
      // 按廷议定制执行，不再写死田亩附加；阻力不足时明示未果，不伪装成成功
      const use = plan?.kind === 'levy' ? plan : null;
      const res = levyTax(
        state,
        (use?.taxId ?? a.taxId) as AdditionalTaxId,
        use?.forced ?? a.forced ?? false,
        use?.pretext ?? a.pretext ?? '廷议加征',
        use?.years !== undefined ? use.years : (a.years ?? null),
        use?.eunuchSupervised ?? false
      );
      taxNote = res.ok ? res.note : `（廷议虽定，${res.note}）`;
    } else if (a.kind === 'remit') {
      const res = remitTax(state, a.taxId as AdditionalTaxId);
      taxNote = res.ok ? res.note : `（${res.note}）`;
    } else if (a.kind === 'remission') {
      const use = plan?.kind === 'remission' ? plan : null;
      const daoId = (use?.daoId ?? a.daoId ?? 'jingji') as DaoId;
      const seasons = use?.seasons ?? a.seasons ?? 1;
      const res = grantTaxRemission(state, daoId, seasons, '廷议定蠲免');
      taxNote = res.ok ? res.note : `（廷议虽定，${res.note}）`;
    }
  }

  // 5) 科举改制廷议回写崇文殿取士国策，避免两套系统打架
  if (ev.id === 'act_15') {
    state.kejuPolicy = state.kejuPolicy ?? { quota: 8, enQuota: 4, restrictYin: false, regionalQuota: false, examFocus: '经义' };
    state.kejuPolicy.changedTurn = state.turn;
    if (choiceId === 'a') {
      // 旧「扩招6」按位序改新「10」，恩科名额不动
      state.kejuPolicy.quota = 10;
      state.kejuPolicy.restrictYin = true;
      state.kejuPolicy.examFocus = '实务';
    } else if (choiceId === 'c') {
      // 旧「从严3」按位序改新「6」
      state.kejuPolicy.quota = 6;
      state.kejuPolicy.examFocus = '经义';
    } else {
      state.kejuPolicy.examFocus = '策论';
    }
  }

  // 定制加税时让静态措辞跟随定制税目，保证提议／圣裁／税目三者一致（零主 RNG 漂移）
  let staticNote = fx.note;
  if (fx.taxAction?.kind === 'levy' && debate.taxPlan?.kind === 'levy' && debate.taxPlan.taxId) {
    const taxName = ADDITIONAL_TAX_DEFS[debate.taxPlan.taxId]?.name;
    if (taxName) staticNote = staticNote.replace('田亩附加', taxName);
  }
  const note = `${staticNote}${taxNote ? ' ' + taxNote : ''}`;
  debate.activeIdeologyTags = fx.ideologyTags ?? [];
  debate.resolved = true;
  debate.resolutionNote = note;
  if (grantFlatAuthority) {
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 1, 0, 100);
  }
  return note;
}
