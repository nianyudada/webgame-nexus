// ===== 2026-11-21：宗室出生赐名仪式 =====
// 宗正寺卿奏请皇帝赐名，三选一；皇子共用字辈，皇女不设字辈但亦由皇帝定名。
import { GIVEN_NAMES } from '../data/staticData';
import { GameState, Memorial, RoyalMember } from '../types/game';
import { SeededRng } from './rng';
import { recordPersonageEvent } from './personageArchive';
import { namedOfficeSender } from './officeLabel';

/** 新人名的候选字库（独立于官员名，突出宗室气质） */
const PRINCE_SECOND_CHARS = [
  '珩', '瑜', '琮', '璜', '璋', '瑾', '琪', '瑞', '琛', '璟',
  '仁', '义', '礼', '智', '信', '温', '良', '恭', '俭', '让',
  '熙', '宁', '靖', '穆', '昭', '景', '宣', '恒', '悫', '肇',
];
const PRINCESS_NAMES = [
  '昭阳', '宁华', '瑞玉', '清婉', '和宁', '嘉淑', '安仪', '柔顺',
  '明端庄', '静宜', '婉贞', '蕙兰', '瑶光', '令仪', '徽音', '含章',
];

/** 从字库补充名（去英文化兜底） */
function cleanPrinceChars(): string[] {
  return PRINCE_SECOND_CHARS.filter((c) => /^[一-龥]$/.test(c));
}

/**
 * 全局已占用宗室名：玉牒在世宗室、已选御名、同批待命名候选与旧奏章候选都算占用。
 * 宗正寺取名字必须避开这些，不能只在本次三候选之间去重。
 */
function collectUsedRoyalNames(state: GameState): Set<string> {
  const used = new Set<string>();
  used.add(`${state.emperor.surname}${state.emperor.emperorName ?? ''}`);
  for (const r of state.royals ?? []) if (r.name) used.add(r.name);
  for (const p of state.pendingRoyalNaming ?? []) for (const n of p.candidates ?? []) used.add(n);
  for (const m of state.memorials ?? []) for (const n of m.namingCandidates ?? []) used.add(n);
  // 与在册官员、县令、勾当公事共用姓名池，避免宗室与朝臣重名。
  for (const o of Object.values(state.officials ?? {})) if (o.name) used.add(o.name);
  for (const c of Object.values(state.counties ?? {})) if (c.magistrateName) used.add(c.magistrateName);
  for (const g of state.intelligence?.gouDangOfficers ?? []) if (g.name) used.add(g.name);
  // 2026-12-04：后妃、外戚、后族台账亦纳入全局去重，避免宗室与内廷/外戚重名。
  for (const c of state.consorts ?? []) if (c.name) used.add(c.name);
  for (const r of state.externalRelatives ?? []) if (r.name) used.add(r.name);
  for (const cl of Object.values(state.consortClans ?? {})) if (cl.name) used.add(cl.name);
  return used;
}

/** 择定字辈（皇帝即位时一次），从 GIVEN_NAMES.generationNames 中取 */
export function chooseGenerationChar(rng: SeededRng): string {
  const pool = GIVEN_NAMES.generationNames;
  return rng.pick(pool);
}

/** 生成皇子三候选名（同字辈：姓 + 字辈 + 候选字） */
export function generatePrinceNameCandidates(
  state: GameState,
  rng: SeededRng,
): string[] {
  const generation = state.generationName?.heirGenerationChar ?? '承';
  const pool = cleanPrinceChars();
  const result: string[] = [];
  const used = collectUsedRoyalNames(state);
  let guard = 0;
  while (result.length < 3 && guard++ < 120) {
    // 字辈字库用尽时，宗正寺以两字名续拟，保证始终给出三候选而不重名。
    const second = guard <= 80 ? rng.pick(pool) : `${rng.pick(pool)}${rng.pick(pool)}`;
    const full = `${state.emperor.surname}${generation}${second}`;
    if (!used.has(full)) {
      used.add(full);
      result.push(full);
    }
  }
  return result;
}

/** 生成皇女三候选名（不设字辈：姓 + 双字名） */
export function generatePrincessNameCandidates(
  state: GameState,
  rng: SeededRng,
): string[] {
  const result: string[] = [];
  const used = collectUsedRoyalNames(state);
  let guard = 0;
  while (result.length < 3 && guard++ < 120) {
    // 名库用尽时，宗正寺于第二名后增一字续拟，仍不重名。
    const given = guard <= 80 ? rng.pick(PRINCESS_NAMES) : `${rng.pick(PRINCESS_NAMES)}${rng.pick(['华', '仪', '宁', '婉', '徽', '昭'])}`;
    const full = `${state.emperor.surname}${given}`;
    if (!used.has(full)) {
      used.add(full);
      result.push(full);
    }
  }
  return result;
}

/**
 * 远支宗室（皇弟/封王皇子所出）出生即由宗正寺按字辈随机取名，不进皇帝三选一。
 * 国姓、字辈与皇子同，且对玉牒全员去重；外戚另册随驸马姓，不走此路。
 */
export function generateBranchRoyalName(
  state: GameState,
  rng: SeededRng,
  isBoy: boolean,
  extraUsed?: Set<string>,
): string {
  const generation = state.generationName?.heirGenerationChar ?? '承';
  const pool = cleanPrinceChars();
  const used = collectUsedRoyalNames(state);
  if (extraUsed) extraUsed.forEach((n) => used.add(n));
  for (let i = 0; i < 160; i++) {
    const given = isBoy ? `${generation}${rng.pick(pool)}` : rng.pick(PRINCESS_NAMES);
    const full = `${state.emperor.surname}${given}`;
    if (!used.has(full)) {
      used.add(full);
      return full;
    }
  }
  // 极端兜底：字库耗尽仍须国姓且不重名，取双字名而非数字后缀
  for (const a of pool) {
    for (const b of pool) {
      const full = `${state.emperor.surname}${a}${b}`;
      if (!used.has(full)) return full;
    }
  }
  return `${state.emperor.surname}${generation}${pool[0]}`;
}

/** 生成宗正寺卿奏请赐名奏章 */
export function buildNamingMemorial(state: GameState, royal: RoyalMember, candidates: string[]): Memorial {
  const isPrince = royal.relation === '皇子';
  const generationNote = isPrince
    ? `依宗正寺所定字辈「${state.generationName?.heirGenerationChar ?? '承'}」字，皇子共用，三名皆冠此字。`
    : '皇女不设字辈，然名亦须天子亲定，以别宗支。';
  return {
    id: `royal_naming_${royal.id}`,
    kind: 'royal_naming',
    turn: state.turn,
    title: `宗正奏请：为新生${isPrince ? '皇子' : '皇女'}赐名`,
    ...namedOfficeSender(state, 'zongzheng_qing', {
      senderName: '宗正寺卿', senderOffice: '宗正寺', senderFaction: 'imperial',
    }, true),
    body:
      `宗正寺奏：陛下${isPrince ? '皇子' : '皇女'}诞生，宗牒待名。礼不可无名，名以正体。` +
      `${generationNote}谨拟三名，伏请陛下钦定其一，录入玉牒，昭告崇元庙。`,
    resolved: false,
    urgent: false,
    namingCandidates: candidates,
    namingRelation: isPrince ? '皇子' : '皇女',
    namingGenerationNote: generationNote,
    choices: candidates.map((name, i) => ({
      id: name,
      label: `${['上', '中', '下'][i] ?? '次'}：${name}`,
      style: 'primary',
      hint: '钦定此名，录入玉牒',
    })),
  };
}

/** 落实赐名：更新宗室记录、清理待命名队列 */
export function applyRoyalName(state: GameState, royalId: string, chosenName: string): void {
  const royal = state.royals.find((r) => r.id === royalId);
  if (royal) {
    royal.name = chosenName;
    recordPersonageEvent(state, royalId, `宗正寺奏请，帝钦赐御名「${chosenName}」`, '赐名');
  }
  if (state.pendingRoyalNaming) {
    const entry = state.pendingRoyalNaming.find((p) => p.id === royalId);
    if (entry) state.pendingRoyalNaming = state.pendingRoyalNaming.filter((p) => p.id !== royalId);
  }
}
