/**
 * 2026-12-04：人员真名与全局去重。
 * 后妃/宗室/外戚一律显示真名（不再"某氏""X某"），姓按父族派系取、名取古风池，
 * 全集合统一收口，确保全局不重名。
 */
import type { FactionId, GameState } from '../types/game';
import { GIVEN_NAMES, SURNAMES } from '../data/staticData';
import { SeededRng } from './rng';

/** 全游戏姓名占用集合：皇帝、官员、县令、宗室、后妃、外戚、后族台账一并纳入。 */
export function collectAllUsedNames(state: GameState): Set<string> {
  const s = new Set<string>();
  if (state.emperor?.surname && state.emperor?.emperorName) {
    s.add(`${state.emperor.surname}${state.emperor.emperorName}`);
  }
  Object.values(state.officials ?? {}).forEach((o) => { if (o.name) s.add(o.name); });
  Object.values(state.counties ?? {}).forEach((c) => {
    if (c.magistrateName) s.add(c.magistrateName);
    if (c.marshalName) s.add(c.marshalName);
  });
  (state.royals ?? []).forEach((r) => { if (r.name) s.add(r.name); });
  (state.consorts ?? []).forEach((c) => { if (c.name) s.add(c.name); });
  (state.externalRelatives ?? []).forEach((r) => { if (r.name) s.add(r.name); });
  Object.values(state.consortClans ?? {}).forEach((c) => { if (c.name) s.add(c.name); });
  // 未决折中的候选也要占位，避免同一批候选之间撞名
  (state.memorials ?? []).forEach((m) => {
    m.consortCandidates?.forEach((c) => { if (c.name) s.add(c.name); });
    m.consortSelectionGroups?.forEach((g) => g.candidates.forEach((c) => { if (c.name) s.add(c.name); }));
  });
  return s;
}

/**
 * 姓按父族派系取（SURNAMES[faction]，与官员命名同源），名取古风池，
 * 随机+穷举兜底保证在 usedNames 中唯一。
 */
export function pickUniqueFullname(
  rng: SeededRng,
  surnames: readonly string[],
  givenNames: readonly string[],
  usedNames: Set<string>,
): string {
  for (let i = 0; i < 80; i++) {
    const full = `${rng.pick(surnames)}${rng.pick(givenNames)}`;
    if (!usedNames.has(full)) { usedNames.add(full); return full; }
  }
  for (const sn of surnames) {
    for (const gn of givenNames) {
      const full = `${sn}${gn}`;
      if (!usedNames.has(full)) { usedNames.add(full); return full; }
    }
  }
  // 理论不可达：三字名兜底，仍保持古风
  const full = `${rng.pick(surnames)}${rng.pick(givenNames)}${rng.pick(givenNames)}`;
  usedNames.add(full);
  return full;
}

/** 后妃真名：姓按父族派系取，取女性名池。 */
export function generateConsortName(rng: SeededRng, faction: FactionId, usedNames: Set<string>): string {
  // imperial（皇权派）无独立姓池，按世家取姓，避免误用国姓标成宗室。
  const key = faction === 'imperial' ? 'shijia' : faction;
  const surnames = SURNAMES[key] ?? SURNAMES.shijia;
  return pickUniqueFullname(rng, surnames, GIVEN_NAMES.consortGivenNames, usedNames);
}

/** 外戚真名：沿用父姓（驸马姓），男女分池。 */
export function generateExternalName(rng: SeededRng, surname: string, isBoy: boolean, usedNames: Set<string>): string {
  const given = isBoy ? GIVEN_NAMES.externalMaleNames : GIVEN_NAMES.consortGivenNames;
  return pickUniqueFullname(rng, [surname], given, usedNames);
}

/** 判断是否为旧档占位名（"某氏"/"X某"/"X氏"，单字姓+占位字）。 */
export function isPlaceholderName(name: string | undefined): boolean {
  if (!name) return true;
  return /^(.{1,2})(某|氏)$/.test(name) && name.length <= 3;
}
