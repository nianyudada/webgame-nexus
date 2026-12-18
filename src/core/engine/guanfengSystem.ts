/**
 * 观风参议制度（2026-11-23 用户定版）
 *
 * 原设计（架构书）：各州顶级乡绅/大族族长轮流入京列席，三年一任；
 *   由各道观察使、安抚使举荐，皇帝确认任命，皇帝亦可随时罢免。
 * 用户拍板：补举荐折 + 三年换届；观风参议不触发致仕，离任仅"任上死亡 / 到期换届 / 玩家罢免"。
 *
 * 实现：
 * - 每位观风参议有 12 季（三年）任期，届满生成换届荐举折；
 * - 出缺（死亡/罢免）亦生成荐举折（隔 1 季，与高层折同节奏）；
 * - 主荐人：本道观察使/安抚使（haoqiang 倾向优先），候选人为该主荐人本籍道的地方乡绅大族（haoqiang）；
 * - 玩家从名单钦点其一；名单外任命算违议（沿用 defiedFaction 机制）；
 * - v2.3：开局三席来自不同道；后续换届可能同道，来源道博弈由 officeDutySystem.guanfengSurveyScope 承接。
 */
import {
  CentralOfficeId, DaoId, FactionId, GameState, Memorial, MemorialChoice,
  OfficeNominee, Official,
} from '../types/game';
import { SeededRng } from './rng';
import { CENTRAL_OFFICES, FACTION_META } from '../data/staticData';
import { createOfficial } from './initGame';
import { openCareer } from './nominationSystem';

const GUANFENG_IDS = ['guanfeng_1', 'guanfeng_2', 'guanfeng_3'] as const;
export const GUANFENG_TERM_SEASONS = 12; // 三年一任

/** 该职位是否在任有人 */
function holderOf(state: GameState, officeId: string): Official | undefined {
  const hid = state.centralOffices[officeId as CentralOfficeId]?.holderId;
  return hid ? state.officials[hid] : undefined;
}

/** 本官的任期起始季（无履历则回退到当前季，视为刚开始） */
function tenureStartTurn(off: Official, state: GameState): number {
  const open = [...(off.careerHistory ?? [])].reverse().find((r) => r.officeId === off.officeId);
  return open?.startTurn ?? state.turn;
}

/** 是否已有未结的该职位荐举折（避免重复生成） */
function hasOpenRecommendation(state: GameState, officeId: string): boolean {
  return state.memorials.some(
    (m) => !m.resolved && m.kind === 'guanfeng_recommendation' && m.targetOfficeId === officeId
  );
}

/** 生成候选乡绅（haoqiang，来自人才池或新造，年龄偏长、无实权资历） */
function buildGuanfengCandidate(
  state: GameState,
  rng: SeededRng,
  index: number,
  usedNames: Set<string>,
  hometownDaoIds?: readonly DaoId[],
): Official {
  const id = `off_gf_${state.turn}_${index}_${rng.int(100, 999)}`;
  const off = createOfficial(rng, id, 'haoqiang', usedNames, state.emperor.surname, {
    age: rng.int(42, 62),
    entryPath: '荫补', // v2.6 第13批：举荐只作授官动作，乡绅入仕按荫补出身记
    forcedHometownDaoIds: hometownDaoIds,
  });
  off.officeLabel = '观风参议候选·地方乡绅';
  state.officials[id] = off;
  return off;
}

/**
 * 生成一份观风参议荐举折（出缺或三年届满时调用）。
 * 主荐人取在任的道级观察使/安抚使（若无则吏部尚书代奏），候选为地方乡绅大族 haoqiang。
 */
export function buildGuanfengRecommendation(
  state: GameState,
  rng: SeededRng,
  officeId: string,
  reason: 'vacancy' | 'term_end',
): Memorial | null {
  if (hasOpenRecommendation(state, officeId)) return null;
  const def = CENTRAL_OFFICES[officeId as CentralOfficeId];
  if (!def) return null;

  // 主荐人：在任的观察使/安抚使（label 含此二者），优先 haoqiang 派系
  const observers = Object.values(state.officials).filter(
    (o) => o.status === 'active' && /观察使|安抚使/.test(o.officeLabel ?? '')
  );
  const lead = observers.find((o) => o.faction === 'haoqiang') ?? observers[0];
  const coSigners = observers.filter((o) => o.id !== lead?.id).slice(0, 2);
  const senderName = lead?.name ?? '吏部尚书';
  const senderOffice = lead?.officeLabel ?? '吏部';
  const senderFaction: FactionId = lead?.faction ?? 'qingliu';

  const usedNames = new Set(Object.values(state.officials).map((o) => o.name));
  // v2.3：候选籍贯取主荐人本籍道——本地大族举荐本地乡绅，换届来源由此成为玩家取舍。
  // 旧档主荐人无籍贯时回退原随机池，仍保持 createOfficial 内一次 rng.pick 不漂移。
  const leadDaoId = lead?.hometownDaoId && lead.hometownDaoId in state.daos
    ? (lead.hometownDaoId as DaoId)
    : undefined;
  const candidates = [0, 1].map((i) => buildGuanfengCandidate(
    state, rng, i, usedNames, leadDaoId ? [leadDaoId] : undefined,
  ));

  const daoNameById: Record<string, string> = {};
  Object.values(state.daos).forEach((d) => { daoNameById[d.id] = d.name; });
  // 同列附署须同时写入结构化字段，供两殿朱批汇总计数；正文 coText 与此处同源。
  // 2026-12-09 补 #324：此前只写正文，朱批却按 nominees 计数，导致"正文有附署、朱批称无"。
  const endorsementList = coSigners.map((s) => ({
    name: s.name,
    office: s.officeLabel,
    faction: s.faction,
    note: `${s.officeLabel ?? '同列'}${s.name}（${FACTION_META[s.faction].name}）同列附署：此人久历地方，堪备采择。`,
  }));
  const nominees: OfficeNominee[] = candidates.map((c) => {
    // 原三掷（道名/身份/乡评）保留为三掷：道名改读真实籍贯，掷数只换中性出身辞，主 RNG 次数不变。
    const homeName = daoNameById[c.hometownDaoId ?? ''] ?? '本道';
    const lineage = ['累世', '数代', '乡里久著'][rng.int(0, 2)];
    const role = rng.pick(['族长', '乡绅领袖', '致仕乡官']);
    const reputation = rng.pick(['素孚乡望，熟谙地方利弊', '家资殷厚，乐输将而恤乡邻', '久为乡里排难解纷，民望所归']);
    return {
      candidateId: c.id,
      candidateName: c.name,
      candidateFaction: c.faction,
      nominatorName: senderName,
      nominatorOffice: senderOffice,
      nominatorFaction: senderFaction,
      note: `${homeName}${lineage}大族${role}，${reputation}。`,
      endorsements: endorsementList,
    };
  });

  const reasonText = reason === 'term_end'
    ? `三年任满，例当换届`
    : `原任去职，席位悬缺`;
  const nomineeText = nominees.map((n, i) => `${i + 1}. ${n.candidateName}（${FACTION_META[n.candidateFaction].name}）：${n.note}`).join('\n');
  const coText = coSigners.length ? `\n　　同列${coSigners.map((s) => `${s.officeLabel}${s.name}`).join('、')}附署。` : '';

  const choices: MemorialChoice[] = nominees.map((n) => ({
    id: `nominate_${n.candidateId}`,
    label: `钦点${n.candidateName}为${def.name}`,
    hint: '从荐举名单钦点，不伤派系好感',
    costEnergy: 1,
    style: 'primary',
  }));

  return {
    id: `mem_gf_rec_${state.turn}_${officeId}`,
    turn: state.turn,
    kind: 'guanfeng_recommendation',
    title: `${def.name}${reason === 'term_end' ? '三年届满' : '出缺'}·本道举荐疏`,
    senderName,
    senderOffice,
    senderFaction,
    body: `臣${senderName}谨奏：${def.name}${reasonText}。此职代表地方乡绅大族列席朝议，例由各道观察使、安抚使举荐本籍大族，陛下钦定。臣等谨荐二人，伏惟圣裁。\n　　${nomineeText}${coText}`,
    resolved: false,
    choices,
    targetOfficeId: officeId,
    nominees,
    acceptedCandidateIds: nominees.map((n) => n.candidateId),
    defiedFaction: senderFaction === 'haoqiang' ? 'haoqiang' : senderFaction,
  };
}

/** 季末推进：检查三年届满的观风参议，生成换届荐举折（每季至多一份） */
export function generateGuanfengRotation(state: GameState, rng: SeededRng): Memorial | null {
  for (const officeId of GUANFENG_IDS) {
    const off = holderOf(state, officeId);
    if (!off) continue;
    const start = tenureStartTurn(off, state);
    if (state.turn - start < GUANFENG_TERM_SEASONS) continue;
    // 届满：置空席位并登记出缺（原任转为候补，待玩家钦点新人）
    const slot = state.centralOffices[officeId as CentralOfficeId];
    slot.holderId = '';
    off.officeId = null;
    off.officeLabel = '三年任满·候补乡绅';
    if (!state.pendingVacancies) state.pendingVacancies = [];
    state.pendingVacancies.push({ officeId, reason: 'transfer', turn: state.turn });
    return buildGuanfengRecommendation(state, rng, officeId, 'term_end');
  }
  return null;
}

/** 出缺荐举：观风参议死亡/罢免后由季末调用（隔1季） */
export function generateGuanfengVacancyRecommendation(state: GameState, rng: SeededRng): Memorial | null {
  for (const officeId of GUANFENG_IDS) {
    const slot = state.centralOffices[officeId as CentralOfficeId];
    if (slot?.holderId) continue;
    const rec = (state.pendingVacancies ?? []).find((v) => v.officeId === officeId);
    if (!rec || rec.turn >= state.turn) continue;
    if (hasOpenRecommendation(state, officeId)) continue;
    return buildGuanfengRecommendation(state, rng, officeId, 'vacancy');
  }
  return null;
}

/** 玩家钦点后执行任命（供 simulation 的折子裁决调用） */
export function appointGuanfeng(state: GameState, officeId: string, candidateId: string, turn: number): void {
  const candidate = state.officials[candidateId];
  if (!candidate) return;
  const slot = state.centralOffices[officeId as CentralOfficeId];
  if (!slot) return;
  const def = CENTRAL_OFFICES[officeId as CentralOfficeId];
  slot.holderId = candidateId;
  candidate.officeId = officeId;
  candidate.officeLabel = def.name;
  openCareer(candidate, officeId, def.name, turn);
  state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== officeId);
}
