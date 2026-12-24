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
  (state.offspring ?? []).forEach((o) => { if (o.name) s.add(o.name); });
  Object.values(state.consortClans ?? {}).forEach((c) => { if (c.name) s.add(c.name); });
  // 未决折中的候选也要占位，避免同一批候选之间撞名
  (state.memorials ?? []).forEach((m) => {
    m.consortCandidates?.forEach((c) => { if (c.name) s.add(c.name); });
    m.consortSelectionGroups?.forEach((g) => g.candidates.forEach((c) => { if (c.name) s.add(c.name); }));
  });
  return s;
}

/** 名池占用缓存：按「全名集合 × 名池」记录已扫过的全名与已占用的名，避免每次全量重扫。 */
interface GivenNameCache {
  seenFullNames: Set<string>;
  usedGivenNames: Set<string>;
}
const givenNameCache = new WeakMap<Set<string>, WeakMap<object, GivenNameCache>>();

/**
 * 读取当前名池里已占用的「名」。
 * 全名可能为「姓+单名」或「姓+双名」，凡以池内某个名结尾即视为该名已用；
 * 这是保守口径（宁可少用一个名，也不让两名官员同名），只影响展示，不改存档字段。
 */
export function getUsedGivenNames(
  usedNames: Set<string>,
  givenNames: readonly string[],
): Set<string> {
  let byPool = givenNameCache.get(usedNames);
  if (!byPool) {
    byPool = new WeakMap<object, GivenNameCache>();
    givenNameCache.set(usedNames, byPool);
  }
  const key = givenNames as object;
  let cache = byPool.get(key);
  if (!cache) {
    cache = { seenFullNames: new Set<string>(), usedGivenNames: new Set<string>() };
    byPool.set(key, cache);
  }
  for (const full of usedNames) {
    if (cache.seenFullNames.has(full)) continue;
    cache.seenFullNames.add(full);
    for (const given of givenNames) {
      if (full.endsWith(given)) cache.usedGivenNames.add(given);
    }
  }
  return cache.usedGivenNames;
}

/** 名优先：抽到的名已占用时，顺名池取最近一个未占用的名；名池用尽才回退同名。 */
export function pickUnusedGiven(
  picked: string,
  givenNames: readonly string[],
  usedGivenNames: Set<string>,
): string | undefined {
  if (!usedGivenNames.has(picked)) return picked;
  const start = Math.max(0, givenNames.indexOf(picked));
  for (let step = 1; step <= givenNames.length; step++) {
    const candidate = givenNames[(start + step) % givenNames.length];
    if (!usedGivenNames.has(candidate)) return candidate;
  }
  return undefined;
}

function commitGeneratedName(
  usedNames: Set<string>,
  givenNames: readonly string[],
  full: string,
): void {
  usedNames.add(full);
  // 同步缓存：新增全名可能带来新的已占名（兜底三字名尤其如此）
  getUsedGivenNames(usedNames, givenNames);
}

/**
 * 尝试按「名优先」取名；随机阶段严格照旧消耗主 RNG（先到先得，不额外掷骰）。
 * 名池尚有未用名时必返回新名；名池用尽时回退旧的全名唯一口径。
 */
export function tryPickUniqueFullname(
  rng: SeededRng,
  surnames: readonly string[],
  givenNames: readonly string[],
  usedNames: Set<string>,
  attempts = 80,
): string | undefined {
  const usedGivenNames = getUsedGivenNames(usedNames, givenNames);
  let firstSurname = '';
  let firstGiven = '';
  let originalFreeFull = '';
  // 与旧实现同样的抽取次数：先完整跑一遍旧随机链，确保主 RNG 序列零漂移。
  for (let i = 0; i < attempts; i++) {
    const surname = rng.pick(surnames);
    const given = rng.pick(givenNames);
    if (i === 0) {
      firstSurname = surname;
      firstGiven = given;
    }
    const full = `${surname}${given}`;
    if (!usedNames.has(full)) {
      originalFreeFull = full;
      break;
    }
  }
  const preferred = pickUnusedGiven(firstGiven, givenNames, usedGivenNames);
  const preferredFull = `${firstSurname}${preferred ?? firstGiven}`;
  const result = !usedNames.has(preferredFull) ? preferredFull : originalFreeFull;
  if (!result) return undefined;
  commitGeneratedName(usedNames, givenNames, result);
  return result;
}

/** 固定国姓/父姓场景（宗室、皇女）：旧链只掷「名」，不掷姓，须保持同次数。 */
export function tryPickFixedSurnameName(
  rng: SeededRng,
  surname: string,
  givenNames: readonly string[],
  usedNames: Set<string>,
  attempts = 80,
): string | undefined {
  const usedGivenNames = getUsedGivenNames(usedNames, givenNames);
  let firstGiven = '';
  let originalFreeFull = '';
  for (let i = 0; i < attempts; i++) {
    const given = rng.pick(givenNames);
    if (i === 0) firstGiven = given;
    const full = `${surname}${given}`;
    if (!usedNames.has(full)) {
      originalFreeFull = full;
      break;
    }
  }
  const preferred = pickUnusedGiven(firstGiven, givenNames, usedGivenNames);
  const preferredFull = `${surname}${preferred ?? firstGiven}`;
  const result = !usedNames.has(preferredFull) ? preferredFull : originalFreeFull;
  if (!result) return undefined;
  commitGeneratedName(usedNames, givenNames, result);
  return result;
}

/**
 * 姓按父族派系取（SURNAMES[faction]，与官员命名同源），名取古风池，
 * 名优先：先把不同名用完，名池用尽后才允许同名不同姓；随机+穷举兜底保证全名唯一。
 */
export function pickUniqueFullname(
  rng: SeededRng,
  surnames: readonly string[],
  givenNames: readonly string[],
  usedNames: Set<string>,
): string {
  const tried = tryPickUniqueFullname(rng, surnames, givenNames, usedNames, 80);
  if (tried) return tried;
  for (const sn of surnames) {
    for (const gn of givenNames) {
      const full = `${sn}${gn}`;
      if (!usedNames.has(full)) {
        commitGeneratedName(usedNames, givenNames, full);
        return full;
      }
    }
  }
  // 理论不可达：三字名兜底，仍保持古风
  const full = `${rng.pick(surnames)}${rng.pick(givenNames)}${rng.pick(givenNames)}`;
  commitGeneratedName(usedNames, givenNames, full);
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
