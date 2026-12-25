/**
 * v2.9 内廷选补：内廷候补不足时岁首出折，玩家朱批后补足候补名录。
 *
 * 边界：
 * - 只补 reserve 宦官，不直接上任；宦官四职仍由玩家在紫宸殿钦点；
 * - 折中候选与准奏造人均走派生 RNG，零主 RNG 消耗；
 * - 开局与旧档读档的静默补足在 initGame.ensureEunuchReserve，本模块只管岁首出折与朱批落池；
 * - 玩家可见文案只写「内廷缺员、选补入侍」等定性，不露阈值、名额与内部 ID。
 */
import {
  EunuchSupplementCandidate,
  GameState,
  Memorial,
  Official,
} from '../types/game';
import { SeededRng } from './rng';
import {
  createOfficial,
  generateOfficialName,
  ensureEunuchReserve,
  EUNUCH_RESERVE_THRESHOLD,
} from './initGame';

/** 在册内廷候补数，与紫宸殿「内廷宦官官职任免」候选池同一口径。 */
export function countEunuchReserve(state: GameState): number {
  return Object.values(state.officials).filter(
    (o) => o.faction === 'eunuch' && o.status === 'reserve',
  ).length;
}

/** 岁首检查：候补不足且无未决选补折时出折，预置三名候选供御览。 */
export function generateEunuchSupplementMemorial(state: GameState): Memorial | null {
  if (countEunuchReserve(state) >= EUNUCH_RESERVE_THRESHOLD) return null;
  if ((state.memorials ?? []).some((m) => !m.resolved && m.kind === 'eunuch_supplement')) return null;

  const rng = new SeededRng(state.rngSeed + state.turn * 7919 + 13);
  const usedNames = new Set(Object.values(state.officials).map((o) => o.name));
  const candidates: EunuchSupplementCandidate[] = [];
  for (let i = 0; i < 3; i++) {
    const name = generateOfficialName(rng, 'eunuch', usedNames, state.emperor.surname);
    usedNames.add(name);
    candidates.push({
      id: `eunuch_supp_${state.turn}_${i + 1}`,
      name,
      age: rng.int(22, 40),
      admin: rng.int(55, 80),
      military: rng.int(28, 52),
      corruption: rng.int(24, 62),
      note: rng.pick([
        '内廷供事多年，小心谨慎',
        '粗通文墨，应对称旨',
        '干力勤敏，办事可靠',
        '性情谨饬，不预外事',
      ]),
    });
  }

  const holderId = state.centralOffices?.bingbi_taijian?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  const roster = candidates.map((c) => `${c.name}（${c.note}）`).join('、');

  return {
    id: `mem_eunuch_supp_${state.turn}`,
    turn: state.turn,
    kind: 'eunuch_supplement',
    title: '内廷选补入侍疏',
    senderName: holder?.name ?? '入内内侍省都知',
    senderOffice: holder?.officeLabel ?? '入内内侍省',
    senderFaction: 'eunuch',
    senderId: holder?.id,
    body: `臣等谨奏：内廷四职各有所司，比来供事之人或物故、或告退，候补渐稀，恐误宫禁传旨、宿卫稽察之任。今选得${roster}数人，堪备内廷驱策。伏乞圣裁，收录候补，仍听紫宸殿简授，不敢躐等。`,
    resolved: false,
    choices: [
      { id: 'approve', label: '准奏，选补入侍', costEnergy: 1, hint: '内廷候补充实，宫禁传旨有备', style: 'primary' },
      { id: 'reject', label: '驳回，暂缓选补', costEnergy: 1, hint: '内廷仍缺人，日后补缺为难', style: 'secondary' },
    ],
    eunuchCandidates: candidates,
  };
}

/**
 * 准奏：折中候选先入候补名录，仍不足下限时由 ensureEunuchReserve 派生补足。
 * 全部派生 RNG，不碰主 RNG；不新增必填字段。
 */
export function approveEunuchSupplement(state: GameState, candidates: EunuchSupplementCandidate[]): Official[] {
  const rng = new SeededRng(state.rngSeed + state.turn * 6151 + 17);
  const usedNames = new Set(Object.values(state.officials).map((o) => o.name));
  const created: Official[] = [];
  for (const cand of candidates) {
    let seq = 1;
    while (state.officials[`off_res_eunuch_supp_${state.turn}_${seq}`]) seq++;
    const id = `off_res_eunuch_supp_${state.turn}_${seq}`;
    const off = createOfficial(rng, id, 'eunuch', usedNames, state.emperor.surname, {
      officeId: null,
      officeLabel: '内廷选补·候补',
      entryPath: '内廷选入',
      overrideName: cand.name,
      age: cand.age,
    });
    // 选补口径直接覆盖：治才 55–80（高于开局宦官 48–76，仍低于清流 64–90）
    off.admin = cand.admin;
    off.military = cand.military;
    off.corruption = cand.corruption;
    state.officials[id] = off;
    usedNames.add(off.name);
    created.push(off);
  }
  created.push(...ensureEunuchReserve(state, usedNames, state.emperor.surname));
  return created;
}
