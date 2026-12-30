/**
 * 特召廷议 · 廷推补缺 / 驳罢举荐
 *
 * - 与常规荐举折并存：玩家可对「州府及以上空阙（未收到荐举折）」发起廷推
 *   也可对「已有荐举折但不惬人意」发起驳罢廷议，另求众议。
 * - 推荐人范围：非大朝会 = 14 席（原 11 席 + 中书令、侍中、御史中丞）
 *   大朝会期间 = 全体朝班列席（含京畿道与本季述职官）。
 * - 得荐按荐者官位高下折计：三公/三省 4，枢密与六部等 3，道级 2，府州及以下 1。
 * - 并列全列，但候圣择者最多 3 人；其余合格者列入「另择他人」。
 * - 在任官可被推举：调任后原阙走正常举荐链（由 simulation 层补登记）。
 */
import {
  CourtDebate, CourtNomination, CourtNominee, FactionId, GameState, Memorial, Official, TuituiTarget,
} from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { guardCommanderRestrictions, GUARD_COMMANDER_OFFICE_ID, isClanKinOfficial, isForbiddenHeirAppointment } from './royalPeerageSystem';
import { isConsortClanMember } from './clanSystem';
import { FORBIDDEN_EUNUCH_OFFICES } from './v12Systems';
import { resolveSeat } from './debateEvents';
import { SeededRng } from './rng';
import { appraisalScoreBonus } from './governanceAppraisal';
import { tuituiOfficeLabel } from './officeLabel';
import { vacancyEligibility } from './vacancyEligibility';
// 官职显示名口径上移至 officeLabel.ts 统一维护，此处 re-export 保持既有调用点不变。
export { tuituiOfficeLabel } from './officeLabel';

/**
 * 廷推候选的高野心风险提示（纯 UI 文案，不自动否决、不参与计票）。
 * 阈值 72 与 personalitySystem 的 high 野心档一致；野心 + 声望同高者尤须留意。
 */
function ambitionRiskNoteOf(state: GameState, candidateId: string): string | undefined {
  const off = state.officials[candidateId];
  if (!off || (off.ambition ?? 0) < 72) return undefined;
  const prestige = off.prestige ?? 50;
  return prestige >= 70
    ? '野心甚高且声望素著：恐结党揽权，授任后宜加防范。'
    : '野心甚高：居重位恐生觊觎，宜择谨重者辅之。';
}

/** 原 11 席 + 三省长官中的中书令、侍中 + 御史中丞 = 14 席（尚书令本在 11 席内） */
export const TUITUI_SEATS = [
  'sangong', 'shangshuling', 'zhongshuling', 'shizhong',
  'libu_personnel', 'hubu', 'bingbu', 'libu_rites', 'xingbu', 'gongbu',
  'yushi_zhongcheng', 'shumi_fushi', 'dianqiansi', 'guanfeng',
] as const;

/** 可进入廷推的折子类型（县级荐举折明确排除） */
const RECOMMEND_MEMORIAL_KINDS = new Set<Memorial['kind']>([
  'high_office_recommendation', 'prefecture_recommendation',
  'long_vacancy_recommendation',
  'guanfeng_recommendation', 'shumi_emergency', 'acting_review',
]);

const REASON_LABEL: Record<string, string> = {
  battle_death: '战死出缺', death: '病故出缺', retirement: '致仕出缺', mourning: '丁忧去官',
  demotion: '贬谪出缺', dismissal: '罢免出缺', transfer: '调任出缺',
  rotation: '秩满出缺',
};

const EUNUCH_OFFICE_IDS = new Set([
  'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi', 'chenghuangsi',
]);

/** 是否属于州府及以上官职（县级与皇城司密档系统不进廷推池；按察御史、监察御史、转运使纳入） */
export function isTuituiOffice(officeId: string): boolean {
  return officeId in CENTRAL_OFFICES
    || /^dao:[^:]+:(civil|defense|expedition|transport|censor)$/.test(officeId)
    || /^pf:[^:]+:(gov|mil|censor)$/.test(officeId);
}

/** 槽位实占双保险：旧档或漏销账时 pendingVacancies 可能残留已复职条目 */
function isOfficeActuallyVacant(state: GameState, officeId: string): boolean {
  if (officeId in state.centralOffices) return !state.centralOffices[officeId as keyof typeof state.centralOffices]?.holderId;
  if (state.localOffices[officeId]) return !state.localOffices[officeId]?.holderId;
  if (officeId === 'chenghuangsi') return !state.intelligence?.chiefId;
  return true;
}

interface OfficeRules {
  preferredFactions: FactionId[];
  lockedFaction?: FactionId;
  isFrontierMilitary: boolean;
  isCentral: boolean;
}

function officeRules(state: GameState, officeId: string): OfficeRules {
  if (officeId in CENTRAL_OFFICES) {
    const def = CENTRAL_OFFICES[officeId as keyof typeof CENTRAL_OFFICES];
    return { preferredFactions: def.preferredFactions, lockedFaction: def.lockedFaction, isFrontierMilitary: false, isCentral: true };
  }
  if (officeId === 'chenghuangsi') {
    return { preferredFactions: ['imperial'], lockedFaction: 'imperial', isFrontierMilitary: false, isCentral: true };
  }
  const parts = officeId.split(':');
  if (parts[0] === 'dao') {
    const dao = state.daos[parts[1] as keyof typeof state.daos];
    if (parts[2] === 'expedition') return { preferredFactions: ['xungui'], lockedFaction: 'xungui', isFrontierMilitary: true, isCentral: false };
    // 转运使：户部差遣驻道，理财之臣，不属军系
    if (parts[2] === 'transport') return { preferredFactions: ['qingliu', 'shijia'], isFrontierMilitary: false, isCentral: false };
    // 监察御史：监察序列文官，不因边境道锁勋贵
    if (parts[2] === 'censor') return { preferredFactions: ['qingliu', 'shijia'], isFrontierMilitary: false, isCentral: false };
    if (parts[2] === 'defense') return { preferredFactions: dao?.isFrontier ? ['xungui'] : ['imperial', 'xungui'], lockedFaction: dao?.isFrontier ? 'xungui' : undefined, isFrontierMilitary: Boolean(dao?.isFrontier), isCentral: false };
    return { preferredFactions: ['qingliu', 'shijia'], isFrontierMilitary: false, isCentral: false };
  }
  if (parts[0] === 'pf') {
    const pf = state.prefectures[parts[1]];
    const dao = pf ? state.daos[pf.daoId as keyof typeof state.daos] : undefined;
    const frontier = Boolean(dao?.isFrontier);
    if (parts[2] === 'gov') return { preferredFactions: ['qingliu', 'shijia'], isFrontierMilitary: false, isCentral: false };
    // 按察御史：监察序列文官，不因边境道锁勋贵
    if (parts[2] === 'censor') return { preferredFactions: ['qingliu', 'shijia'], isFrontierMilitary: false, isCentral: false };
    return { preferredFactions: frontier ? ['xungui'] : ['imperial', 'xungui'], lockedFaction: frontier ? 'xungui' : undefined, isFrontierMilitary: frontier, isCentral: false };
  }
  return { preferredFactions: [], isFrontierMilitary: false, isCentral: false };
}

/** 推荐人权重：官职越高，一言越重 */
function voterWeight(state: GameState, officialId: string, officeId?: string, officeLabel?: string): number {
  if (state.sangong?.some((r) => r.officialId === officialId && !r.restoredTurn)) return 4;
  if (officeId === 'sangong') return 4;
  if (officeId && ['shangshuling', 'zhongshuling', 'shizhong'].includes(officeId)) return 4;
  if (officeId && ['shumishi', 'shumi_fushi', 'yushi_zhongcheng', 'libu_personnel', 'hubu', 'bingbu', 'libu_rites', 'xingbu', 'gongbu', 'dianqiansi', 'hanlin_xueshi'].includes(officeId)) return 3;
  if (officeId?.startsWith('dao:')) return 2;
  if (officeId?.startsWith('pf:')) return 1;
  const label = officeLabel ?? '';
  if (/尚书令|中书令|侍中|太尉|司徒|司空/.test(label)) return 4;
  if (/尚书|御史中丞|都指挥使|枢密/.test(label)) return 3;
  if (/观察使|安抚使|经略使|防御使/.test(label)) return 2;
  return 1;
}

interface Voter {
  officialId: string;
  name: string;
  officeLabel: string;
  officeId?: string;
  faction: FactionId;
  weight: number;
}

/** 推荐人名单：大朝会期间全体朝班，否则 14 席（缺官跳过、同人不重复） */
export function tuituiVoters(state: GameState, fromGrandCourt: boolean): Voter[] {
  const seen = new Set<string>();
  const voters: Voter[] = [];
  const push = (v: Voter) => {
    if (!v.name || seen.has(v.officialId)) return;
    seen.add(v.officialId);
    voters.push(v);
  };

  if (fromGrandCourt && state.grandCourt?.attendees?.length) {
    state.grandCourt.attendees.forEach((a) => {
      const id = a.refId ?? `${a.group}_${a.name}`;
      const off = a.refId ? state.officials[a.refId] : undefined;
      push({
        officialId: id,
        name: a.name,
        officeLabel: a.officeLabel,
        officeId: a.officeId ?? off?.officeId ?? undefined,
        faction: a.faction ?? off?.faction ?? 'qingliu',
        weight: voterWeight(state, id, a.officeId ?? off?.officeId ?? undefined, a.officeLabel),
      });
    });
    return voters;
  }

  (TUITUI_SEATS as readonly string[]).forEach((seat) => {
    const s = resolveSeat(state, seat as never);
    if (!s) return;
    push({
      officialId: s.officialId,
      name: s.name,
      officeLabel: s.officeLabel,
      officeId: s.officeId,
      faction: s.faction,
      weight: voterWeight(state, s.officialId, s.officeId, s.officeLabel),
    });
  });
  return voters;
}

/** 合格候选：候补/致仕/贬谪 + 可调任的在任官；县级官、内廷宦官、已故者不入池。
 *  资格须与 appointToOffice 的授任白名单一致（active/reserve/retired/demoted）：
 * 丁忧、停职、削职、下狱、流放者 officeId 为空、UI 显示"候补在籍"
 *  但实则不可授任——若放进候选池，会出现"高票当选却圣裁告失败"的死局。 */
export function tuituiCandidates(state: GameState, officeId: string): Official[] {
  const rules = officeRules(state, officeId);
  const targetIsEunuch = EUNUCH_OFFICE_IDS.has(officeId);
  const holderId = state.centralOffices[officeId as keyof typeof state.centralOffices]?.holderId
    ?? state.localOffices[officeId]?.holderId
    ?? null;
  return Object.values(state.officials).filter((off) => {
    if (!off || !['active', 'reserve', 'retired', 'demoted'].includes(off.status)) return false;
    if (off.hanlinWaiting || off.wukeWaiting || off.neverReuse) return false;
    if (off.id === holderId) return false;
    const cur = off.officeId;
    if (cur && (cur.startsWith('county:') || EUNUCH_OFFICE_IDS.has(cur))) return false;
    if (rules.lockedFaction && off.faction !== rules.lockedFaction
      && !(isClanKinOfficial(off) && rules.lockedFaction === 'xungui')) return false;
    if (rules.isFrontierMilitary && off.faction !== 'xungui' && !isClanKinOfficial(off)) return false;
    if (!targetIsEunuch && EUNUCH_OFFICE_IDS.has(officeId)) return false;
    if (isForbiddenHeirAppointment(state, officeId, off)) return false;
    // 禁军祖制红线——外臣不进殿前司廷推池，宗室血亲亦不进其他官职池。
    // 宦官暂署只在无血亲可用时由系统兜底安置，不列廷推候选。
    if (officeId === GUARD_COMMANDER_OFFICE_ID && off.faction === 'eunuch') return false;
    if (guardCommanderRestrictions(state, officeId, off)) return false;
    // 后妃之父同族不得入枢密/兵部/殿前司廷推名单，避免准奏撞外戚典兵红线。
    if (FORBIDDEN_EUNUCH_OFFICES.includes(officeId) && isConsortClanMember(state, off)) return false;
    // 统一接入择阙四道关（逐级擢升／出身文武分轨／祖制红线／派系锁）
    // 杜绝五品知府进二品三省／枢密使廷推，或「折上列出、准奏被任命链打回」。
    if (vacancyEligibility(state, off, officeId)) return false;
    return true;
  });
}

/** 可选廷推目标：空阙（无荐举折）与未决荐举折，均限州府及以上 */
export function getTuituiTargets(state: GameState, kind: 'vacancy' | 'rejected'): TuituiTarget[] {
  if (kind === 'vacancy') {
    const seen = new Set<string>();
    // 中枢阙单缺已有「奏请廷推折」专属入口，不再于主动廷议「廷推补缺」页签重复列出
    const centralPending = new Set(
      (state.memorials ?? []).filter((m) => !m.resolved && m.kind === 'central_nomination_request')
        .flatMap((m) => m.coveredOfficeIds ?? []),
    );
    return (state.pendingVacancies ?? []).filter((v) => isTuituiOffice(v.officeId) && isOfficeActuallyVacant(state, v.officeId) && !seen.has(v.officeId) && seen.add(v.officeId))
      .filter((v) => !centralPending.has(v.officeId))
      .filter((v) => !(state.memorials ?? []).some((m) => !m.resolved && m.targetOfficeId === v.officeId && RECOMMEND_MEMORIAL_KINDS.has(m.kind)))
      .map((v) => ({
        officeId: v.officeId,
        officeLabel: tuituiOfficeLabel(state, v.officeId),
        reason: REASON_LABEL[v.reason] ?? '官职出缺',
      }));
  }
  return (state.memorials ?? [])
    .filter((m) => !m.resolved && m.targetOfficeId && isTuituiOffice(m.targetOfficeId) && RECOMMEND_MEMORIAL_KINDS.has(m.kind))
    .map((m) => ({
      officeId: m.targetOfficeId!,
      officeLabel: tuituiOfficeLabel(state, m.targetOfficeId!),
      memorialId: m.id,
      recommendedNames: m.nominees?.map((n) => n.candidateName).join('、') || m.candidate?.name || '',
    }));
}

/** 折内「发起廷推商议」按钮是否可用：限州府及以上未决荐举折 */
export function canConveneRejectedDebate(state: GameState, memorialId: string): boolean {
  return getTuituiTargets(state, 'rejected').some((t) => t.memorialId === memorialId);
}

/** 生成得荐推荐名单 */
export function buildCourtNomination(
  state: GameState,
  kind: CourtNomination['kind'],
  target: TuituiTarget,
): CourtNomination | null {
  const officeId = target.officeId;
  if (!isTuituiOffice(officeId)) return null;
  const fromGrandCourt = Boolean(state.grandCourt && !state.grandCourt.resolved && (state.grandCourt.attendees?.length ?? 0) > 0);
  const voters = tuituiVoters(state, fromGrandCourt);
  const pool = tuituiCandidates(state, officeId);
  if (!voters.length || !pool.length) return null;

  const rules = officeRules(state, officeId);
  const officeLabel = tuituiOfficeLabel(state, officeId);
  const rng = new SeededRng((state.rngSeed || 1) + state.turn * 7919 + officeId.length * 131 + (target.memorialId?.length ?? 0) * 17);
  const tally = new Map<string, CourtNominee>();

  voters.forEach((v) => {
    const ranked = pool.map((c) => {
      const affinity = v.faction === c.faction ? 2.5 : 0;
      const preference = rules.preferredFactions.includes(c.faction) ? 3 : 0;
      // 考等主导廷推排序（上上与下下分差 72），兼顾亲和与派系偏好。
      const quality = ((c.prestige ?? 50) + (c.loyalty ?? 50)) / 70 + appraisalScoreBonus(c) * 3;
      return { candidate: c, rank: affinity + preference + quality + rng.next() * 3 };
    });
    ranked.sort((a, b) => b.rank - a.rank);
    const chosen = ranked[0].candidate;
    const currentLabel = chosen.officeId ? (chosen.officeLabel || tuituiOfficeLabel(state, chosen.officeId)) : undefined;
    const fromLocal = Boolean(chosen.officeId && /^(dao|pf|county):/.test(chosen.officeId));
    const moveWord = !currentLabel ? '出补' : rules.isCentral && fromLocal ? '升任' : '改任';
    const note = chosen.faction === v.faction
      ? `臣${v.name}荐同列${chosen.name}${currentLabel ? `（现任${currentLabel}）` : ''}${moveWord}${officeLabel}`
      : `臣${v.name}荐${currentLabel ? `现任${currentLabel}的` : ''}${chosen.name}${moveWord}${officeLabel}`;

    const rec = tally.get(chosen.id) ?? {
      candidateId: chosen.id,
      candidateName: chosen.name,
      candidateFaction: chosen.faction,
      currentOfficeLabel: currentLabel,
      score: 0,
      voters: [],
    };
    rec.score += v.weight;
    rec.voters.push({ name: v.name, officeLabel: v.officeLabel, weight: v.weight, note });
    tally.set(chosen.id, rec);
  });

  const sorted = Array.from(tally.values()).sort((a, b) => b.score - a.score || a.candidateName.localeCompare(b.candidateName));
  // 未被推举者亦须可「另择」：尤其是可调任的在任地方官，否则调任通道形同虚设
  const voted = new Set(sorted.map((n) => n.candidateId));
  const unvotedPool = pool.filter((o) => !voted.has(o.id));
  const toEntry = (o: Official): CourtNominee => ({
    candidateId: o.id,
    candidateName: o.name,
    candidateFaction: o.faction,
    currentOfficeLabel: o.officeId ? (o.officeLabel || tuituiOfficeLabel(state, o.officeId)) : undefined,
    score: 0,
    voters: [],
  });
  const unvotedLocal = unvotedPool.filter((o) => o.officeId && /^(dao|pf):/.test(o.officeId)).slice(0, 8);
  const unvotedOther = unvotedPool.filter((o) => !(o.officeId && /^(dao|pf):/.test(o.officeId))).slice(0, 24);
  // 在任地方官排在前，确保「另择他人」里必有可钦点调任之人
  const rest = [...unvotedLocal.map(toEntry), ...sorted.slice(3), ...unvotedOther.map(toEntry)];
  // 另择名单须保证在任官（调任候选）有位：先取在任者，再补候补，合计至多十人
  const others = [
    ...rest.filter((n) => n.currentOfficeLabel).slice(0, 6),
    ...rest.filter((n) => !n.currentOfficeLabel).slice(0, 6),
  ].slice(0, 10);
  return {
    kind,
    officeId,
    officeLabel,
    fromGrandCourt,
    sourceMemorialId: target.memorialId,
    candidates: sorted.slice(0, 3).map((n) => {
      const ambitionRiskNote = ambitionRiskNoteOf(state, n.candidateId);
      return ambitionRiskNote ? { ...n, ambitionRiskNote } : { ...n };
    }),
    otherCandidates: others.map((n) => ({
      candidateId: n.candidateId,
      candidateName: n.candidateName,
      candidateFaction: n.candidateFaction,
      currentOfficeLabel: n.currentOfficeLabel,
    })),
  };
}

/** 动态圣裁选项：票高者前三 + 另择他人 + 暂缓；中枢阙奏请廷推（strictEligibleOnly）只留合例票高者，去名单外钦点与暂缓 */
export function tuituiChoices(nomination: CourtNomination, opts?: { strictEligibleOnly?: boolean }): CourtDebate['choices'] {
  const choices: CourtDebate['choices'] = nomination.candidates.map((n, i) => ({
    id: `nom:pick:${n.candidateId}`,
    label: `${i === 0 ? '众望所归' : '参议名单'} · ${n.candidateName}${n.currentOfficeLabel ? `（${n.currentOfficeLabel}）` : ''}`,
    hint: `${i === 0 ? '众议推重' : '得荐有人'} · ${n.voters.slice(0, 2).map((v) => `${v.name}之荐`).join('、')}${n.voters.length > 2 ? '等' : ''}`,
    style: i === 0 ? 'primary' : 'secondary',
  }));
  if (opts?.strictEligibleOnly) return choices;
  nomination.otherCandidates.forEach((n) => {
    choices.push({
      id: `nom:other:${n.candidateId}`,
      label: `另择 · ${n.candidateName}${n.currentOfficeLabel ? `（${n.currentOfficeLabel}）` : ''}`,
      hint: n.currentOfficeLabel ? '钦点调任，原阙另走举荐' : '名单外钦点，众议不服',
      style: 'danger',
    });
  });
  choices.push({ id: 'nom:defer', label: '暂缓补阙，徐徐访求', hint: '本阙仍空，来季可再廷推或候荐举', style: 'secondary' });
  return choices;
}

/** 解析廷推选项 id */
export function parseNominationChoice(choiceId: string): { mode: 'defer' } | { mode: 'pick' | 'other'; candidateId: string } | null {
  if (choiceId === 'nom:defer') return { mode: 'defer' };
  if (choiceId.startsWith('nom:pick:')) return { mode: 'pick', candidateId: choiceId.slice('nom:pick:'.length) };
  if (choiceId.startsWith('nom:other:')) return { mode: 'other', candidateId: choiceId.slice('nom:other:'.length) };
  return null;
}
