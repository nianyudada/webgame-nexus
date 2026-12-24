/**
 * v0.34 官员动态子嗣与后台生育（方案甲＋Y 完整）。
 *
 * 设计要点：
 * - 不设妻子、不设母亲实体：适龄官员按后台口径参照玩家生育规则（年龄窗口、6 季冷却、
 *   胎次上限、概率随年龄递减、性别比）添丁，名册挂在 state.offspring（全 optional，旧档无感）；
 * - 子随父姓、挂父 clanId 与 fatherId，成年男丁经科举/恩荫转正入仕，未仕子弟亦入族谱；
 * - 全程派生 RNG（rngSeed + turn + 稳定盐），主 RNG 零消耗、旧档零迁移负担；
 * - 玩家侧只给定性中文（档案「诞育」、卷宗家族区「某（未仕）」），不露概率/公式/数值。
 */
import { GameState, Official, OffspringRecord } from '../types/game';
import { SeededRng } from './rng';
import { collectAllUsedNames, generateExternalName } from './namePool';
import { addChronicle } from './simulation';
import { recordPersonageEvent } from './personageArchive';

/** 稳定字符串散列：让每个生父有独立派生序列，与名册遍历顺序无关 */
function stableSalt(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 生育窗口：参照玩家后妃（6 季冷却、胎次上限、概率随年龄递减、男丁约 52%） */
const BIRTH_MIN_AGE = 22;
const BIRTH_MAX_AGE = 50;
const BIRTH_COOLDOWN_TURNS = 6;
const BIRTH_MAX_CHILDREN = 4;
const ADULT_AGE = 18;
/** 年长未仕淘汰线：防名册无限膨胀（已转正者不入名册） */
const UNMARRIED_RETIRE_AGE = 45;

function birthChanceForAge(age: number): number {
  if (age < 30) return 0.34;
  if (age < 38) return 0.28;
  if (age < 45) return 0.18;
  return 0.08;
}

/** 取某父在册最近一次生育季次（转正者已移出名册，6 季内不会转正，冷却判定可靠） */
function lastBirthTurn(state: GameState, fatherId: string): number {
  let last = -999;
  (state.offspring ?? []).forEach((o) => {
    if (o.fatherId === fatherId && o.birthTurn > last) last = o.birthTurn;
  });
  return last;
}

/** 某父已有子女数（在朝官员中挂其 fatherId 者 + 名册在世者） */
function childrenCountOf(state: GameState, fatherId: string): number {
  let n = 0;
  Object.values(state.officials ?? {}).forEach((o) => {
    if (o.fatherId === fatherId) n += 1;
  });
  (state.offspring ?? []).forEach((o) => {
    if (o.fatherId === fatherId && o.alive) n += 1;
  });
  return n;
}

/** 从官员姓名提取姓氏（优先复姓，与 clanSystem 口径一致） */
function surnameOf(off: Official, state: GameState): string {
  const clan = off.clanId ? state.clans?.[off.clanId] : undefined;
  if (clan?.surname) return clan.surname;
  return off.name.slice(0, 1);
}

/**
 * 年度推进：先在册子嗣增岁、淘汰超龄未仕者，再为适龄官员后台添丁。
 * 每年∈isNewYear 调用一次，与 advanceLineageBirths 同处；全程派生 RNG、主 RNG 零消耗。
 */
export function advanceOfficialBirths(state: GameState): void {
  const list = state.offspring ?? (state.offspring = []);

  // 1. 增岁与年长未仕淘汰（已转正者不入名册）
  for (let i = list.length - 1; i >= 0; i--) {
    const o = list[i];
    if (!o.alive || o.admittedOfficialId) {
      list.splice(i, 1);
      continue;
    }
    o.age += 1;
    if (o.age >= UNMARRIED_RETIRE_AGE) list.splice(i, 1);
  }

  // 2. 适龄官员后台添丁：每人独立派生 RNG，主 RNG 零消耗
  const usedNames = collectAllUsedNames(state);
  let born = 0;
  const fathers = Object.values(state.officials).filter((o) => {
    if (o.status === 'dead' || o.faction === 'eunuch') return false;
    if (o.age < BIRTH_MIN_AGE || o.age > BIRTH_MAX_AGE) return false;
    if (state.turn - lastBirthTurn(state, o.id) < BIRTH_COOLDOWN_TURNS) return false;
    if (childrenCountOf(state, o.id) >= BIRTH_MAX_CHILDREN) return false;
    return true;
  });
  // 按 id 稳定排序，确保派生序列与对象枚举顺序无关
  fathers.sort((a, b) => a.id.localeCompare(b.id));

  fathers.forEach((father) => {
    const r = new SeededRng((state.rngSeed + state.turn * 6197 + stableSalt(father.id)) | 0);
    if (!r.chance(birthChanceForAge(father.age))) return;
    const isBoy = r.chance(0.52);
    const surname = surnameOf(father, state);
    const name = generateExternalName(r, surname, isBoy, usedNames);
    const child: OffspringRecord = {
      id: `offspring_${state.turn}_${stableSalt(father.id)}_${r.int(100, 999)}`,
      name,
      surname,
      gender: isBoy ? '男' : '女',
      fatherId: father.id,
      fatherName: father.name,
      clanId: father.clanId,
      birthTurn: state.turn,
      age: 0,
      alive: true,
      talent: r.int(42, 88),
    };
    list.push(child);
    born += 1;
    recordPersonageEvent(state, father.id, `添丁${isBoy ? '一子' : '一女'}，名${name}，载于家谱。`, '诞育');
  });

  // 一年一条定性汇总编年，不逐条刷屏、不露人数与数值
  if (born > 0) {
    addChronicle(state, '政事', '今岁在朝诸臣之家多有添丁，各门支系渐衍。');
  }
}

/** 适龄成年未仕男丁：供科举应举与恩荫结转，按父系与家族可追溯 */
export function eligibleAdultOffspring(state: GameState): OffspringRecord[] {
  return (state.offspring ?? []).filter(
    (o) => o.alive && o.gender === '男' && o.age >= ADULT_AGE && !o.admittedOfficialId && state.officials[o.fatherId],
  );
}
