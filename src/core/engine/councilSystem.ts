/**
 * 三省议处系统
 * 季末未批的可委托奏折（县官举荐/退休补缺/考课等），自动转尚书令/中书令/侍中按各自派系立场推演
 * 得出一个"议处结果"附在奏章上，下季呈报。
 */
import { FactionId, GameState, Memorial } from '../types/game';
import { FACTION_META } from '../data/staticData';
import { SeededRng } from './rng';
import { recommendSentence, SENTENCE_LABEL } from './punishmentSystem';

/** 可委托给三省议处的奏章类型 */
const DELEGABLE_KINDS = new Set(['county_recommendation', 'routine_ministry', 'appraisal_report', 'retirement_request']);

/** 折子类别 → 议处主官与会签官（按职权分工，不再固定取第一个在任长官） */
type CouncilLeader = { name: string; faction: FactionId; coNames: string[] };

function officeLeader(state: GameState, oid: keyof GameState['centralOffices']): { name: string; faction: FactionId } | null {
  const hid = state.centralOffices[oid]?.holderId;
  const off = hid ? state.officials[hid] : undefined;
  return off ? { name: off.name, faction: off.faction } : null;
}

function getCouncilLeader(state: GameState, mem?: Memorial): CouncilLeader {
  const pick = (ids: (keyof GameState['centralOffices'])[]) =>
    ids.map((oid) => officeLeader(state, oid)).filter(Boolean) as { name: string; faction: FactionId }[];

  let primary: { name: string; faction: FactionId } | null = null;
  let cos: { name: string; faction: FactionId }[] = [];

  if (!mem) {
    // 汇总文案用：仍以尚书省主导
    const list = pick(['shangshuling', 'zhongshuling', 'shizhong']);
    primary = list[0] ?? null;
    cos = list.slice(1);
  } else {
    const kind = mem.kind;
    const title = mem.title ?? '';
    const isPenal = /刑|狱|劾|赃|罪|法司/.test(title);
    const isRitual = /礼|谥|庙|祀|赐名|册|科举/.test(title);
    if (kind === 'county_recommendation' || kind === 'appraisal_report' || kind === 'merit_displacement' || kind === 'retirement_request' || /荐|铨|考课|致仕/.test(title)) {
      // 人事 → 吏部尚书 + 尚书令
      const list = pick(['libu_personnel', 'shangshuling']);
      primary = list[0] ?? null; cos = list.slice(1);
    } else if (isPenal) {
      // 刑狱 → 刑部尚书 + 御史中丞
      const list = pick(['xingbu', 'yushi_zhongcheng']);
      primary = list[0] ?? null; cos = list.slice(1);
    } else if (isRitual || /诏|制|仪/.test(title)) {
      // 诏令礼制 → 侍中（门下审核）+ 中书令（草诏）
      const list = pick(['shizhong', 'zhongshuling']);
      primary = list[0] ?? null; cos = list.slice(1);
    } else {
      // 财赋庶政（routine_ministry 等）→ 户部尚书 + 中书令
      const list = pick(['hubu', 'zhongshuling']);
      primary = list[0] ?? null; cos = list.slice(1);
    }
  }

  if (!primary) {
    const fallback = pick(['shangshuling', 'zhongshuling', 'shizhong'])[0];
    primary = fallback ?? { name: '三省长官', faction: 'qingliu' };
  }
  return { name: primary.name, faction: primary.faction, coNames: cos.map((c) => c.name) };
}

/** 议处联名：主导官 + 会签官 */
function leaderNames(leader: CouncilLeader): string {
  return leader.coNames.length ? `${leader.name}、${leader.coNames.join('、')}` : leader.name;
}

/** 依主导派系给出议处倾向说明 */
function factionStanceNote(faction: FactionId): string {
  const map: Record<FactionId, string> = {
    qingliu: '偏重法度与考课成例',
    shijia: '偏袒门第与旧臣',
    xungui: '偏重边功与军需',
    haoqiang: '偏重乡里安定与轻徭',
    eunuch: '偏重内廷耳目与密察',
    imperial: '一秉圣意，无所偏倚',
  };
  return map[faction] ?? '持平而论';
}

/** 为一份奏章生成议处结果 */
function proposeForMemorial(state: GameState, mem: Memorial, leader: CouncilLeader, rng: SeededRng): void {
  if (mem.councilHandled) return;
  const stance = factionStanceNote(leader.faction);
  const names = leaderNames(leader);

  if (mem.kind === 'county_recommendation' && mem.candidate) {
    const cand = mem.candidate;
    // 同派举荐则倾向照准，异派则倾向驳回/核查
    const sameFaction = cand.faction === leader.faction;
    const approve = sameFaction || rng.chance(0.5);
    mem.councilProposal = {
      text: approve
        ? `三省议处：${names}等以为${cand.name}（${FACTION_META[cand.faction].name}）资历可堪，拟照准授任。`
        : `三省议处：${names}等以为${cand.name}底细未明、乡评未洽，拟驳回另举。`,
      proposerName: leader.name,
      stanceFaction: leader.faction,
      stanceNote: stance,
      proposedChoiceId: approve ? 'approve' : 'reject',
    };
  } else if (mem.kind === 'appraisal_report' || mem.kind === 'retirement_request') {
    mem.councilProposal = {
      text: `三省议处：${names}等议曰，依考课成例，宜从所请，无庸圣虑。`,
      proposerName: leader.name,
      stanceFaction: leader.faction,
      stanceNote: stance,
      proposedChoiceId: mem.choices.find((c) => c.id === 'approve')?.id ?? mem.choices[0]?.id ?? 'approve',
    };
  } else if (mem.kind === 'official_impeachment' && mem.choices.some((c) => c.id === 'sentence_recommended')) {
    // 刑狱定罪折：以法司建议量刑为基准，不再机械取首项「免罚申诫」，
    // 避免「法司议罪：依律赐死」与「宜免罚申诫」自相矛盾。
    const c = mem.impeachmentCaseId
      ? state.impeachments?.find((x) => x.id === mem.impeachmentCaseId)
      : undefined;
    const target = c ? state.officials[c.targetOfficialId] : undefined;
    const recommended = c ? recommendSentence(c, target, state) : undefined;
    const recLabel = recommended
      ? SENTENCE_LABEL[recommended]
      : (mem.choices.find((ch) => ch.id === 'sentence_recommended')?.label ?? '');
    // 主导官偏重法度者请依法定拟，其余可陈乞宽之议，但须明示为有司异议，不冒充法司议罪。
    const favorLaw = leader.faction === 'qingliu' || leader.faction === 'imperial' || leader.faction === 'eunuch';
    const proposedChoiceId = favorLaw ? 'sentence_recommended' : 'sentence_reduce';
    const text = favorLaw
      ? `有司覆奏：${names}等以为罪状既明，宜从法司议罪，${recLabel}，无庸曲宥。`
      : `有司覆奏：${names}等念其旧劳，乞减等发落（法司议罪为${recLabel}）；此系有司乞宽之议，非改法司定拟，伏候圣裁。`;
    mem.councilProposal = {
      text,
      proposerName: leader.name,
      stanceFaction: leader.faction,
      stanceNote: stance,
      proposedChoiceId,
    };
  } else {
    const choice = mem.choices[0];
    mem.councilProposal = {
      text: `三省议处：${names}等以为此事宜${choice?.label ?? '照例施行'}。`,
      proposerName: leader.name,
      stanceFaction: leader.faction,
      stanceNote: stance,
      proposedChoiceId: choice?.id ?? 'approve',
    };
  }
  mem.councilHandled = true;
}

/**
 * 季末批处理：把未处理的可委托奏折转三省议处。
 * 返回本次议处的奏章数（供太监季末禀报）。
 */
export function delegatePendingMemorials(state: GameState, rng: SeededRng): number {
  let count = 0;
  for (const mem of state.memorials) {
    if (mem.resolved || mem.councilHandled) continue;
    if (!DELEGABLE_KINDS.has(mem.kind)) continue;
    proposeForMemorial(state, mem, getCouncilLeader(state, mem), rng);
    count += 1;
  }
  if (count > 0) {
    state.councilResolvedThisTurn = (state.councilResolvedThisTurn ?? 0) + count;
  }
  return count;
}

/**
 * 玩家主动把某一封奏折发三省议处（紫宸殿内侍都知"发三省议处"）。
 * 复用与自动委托相同的推演逻辑：立即写入 councilProposal，奏折仍留在待批列表
 * 玩家可在奏章页看到"三省议曰……"后照准或改判（后续处理逻辑不变）。
 */
export function referMemorialToCouncil(prevState: GameState, memorialId: string): GameState {
  const state = prevState;
  const mem = state.memorials.find((m) => m.id === memorialId);
  if (!mem || mem.resolved || mem.councilHandled) return state;
  const leader = getCouncilLeader(state, mem);
  const rng = new SeededRng(state.rngSeed + state.turn * 31 + memorialId.length);
  proposeForMemorial(state, mem, leader, rng);
  state.rngSeed = rng.seed;
  state.councilResolvedThisTurn = (state.councilResolvedThisTurn ?? 0) + 1;
  state.toastMessage = `已命内侍都知发《${mem.title}》于三省，${leaderNames(leader)}等议处覆上，可在奏章页照准或改判。`;
  return state;
}

/** 太监季末禀报文案（三省议处结果） */
export function buildCouncilReport(state: GameState, count: number): string {
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  const leader = getCouncilLeader(state);
  if (count <= 0) return '';
  return `${eunuch}禀道：「本季有${count}份折子陛下未及朱批，已由${leaderNames(leader)}等三省长官议处停当，下季呈请陛下照准。若陛下要改判，再降旨不迟。」`;
}
