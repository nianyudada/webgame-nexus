/**
 * 情报可信度补丁
 *
 * 三件事共用一套隔离开关 INTEL_INTEGRITY_FLAGS.corroboration：
 * A. 证据补强：四类独立旁证源，只输出定性标签，不暴露内部分数
 * B. 构陷密档：皇城司低概率夹带假线报，外观与普通密档一致
 * C. 反侦察官员：内部特质影响留痕难度，善毁案卷只做焚帐标记，不删历史密档。
 *
 * 硬边界：
 * - 关闭开关时全部旁路，不掷骰、不写字段、不改判定
 * - 不改弹劾判定的 45/18 硬阈值，只在进入阈值前做证据分修正与封顶
 * - 构陷密档不能作为旁证补强别的案子
 * - 矛盾标记按 dossierKey 落点，只影响本条证据链，不扩散到该官员全部密档
 * - 新随机一律用独立派生种子，不消费 GameState.rngSeed。
 */
import {
  CounterIntelTrait, FactionId, GameState, ImpeachmentCase, ImpeachmentDossierEntry,
  IntelCorroborationLabel, IntelLogEntry, Official, PersonalityType,
} from '../types/game';
import { SeededRng } from './rng';
import { getOfficialQuestionDoubts, getDossierStatus, isIntelStale } from './dossierView';
import { eunuchFabricateChanceSource } from './factionEntrenchment';

export const INTEL_INTEGRITY_FLAGS = {
  /** 总开关：关闭时 A/B/C 全部短路，诊断基线保持原样。 */
  corroboration: true,
} as const;

export type IntelIntegrityFlag = keyof typeof INTEL_INTEGRITY_FLAGS;

export function setIntelIntegrityFlag(flag: IntelIntegrityFlag, enabled: boolean): void {
  (INTEL_INTEGRITY_FLAGS as Record<IntelIntegrityFlag, boolean>)[flag] = enabled;
}

export const INTEL_STALE_LIMIT = 8;
const FABRICATE_CAP = 0.12;
const BURN_COOLDOWN = 3;
const BURN_EFFECT_TURNS = 4;
const CONTRADICTION_TURNS = 8;

const dossierKey = (d: Pick<IntelLogEntry | ImpeachmentDossierEntry, 'turn' | 'text'>): string => `${d.turn}|${d.text}`;

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function localRng(state: GameState, salt: string, key: string): SeededRng {
  return new SeededRng((state.rngSeed ^ hashString(salt) ^ hashString(key) ^ state.turn) | 0);
}

function keyAge(state: GameState, turn: number | undefined): number {
  return typeof turn === 'number' && Number.isFinite(turn) ? state.turn - turn : 999;
}

/** 固定 id 派生内部反侦察特质；覆盖率约 12%，旧档不回填。 */
export function deriveCounterIntelTrait(
  id: string,
  personality: PersonalityType | undefined,
  corruption: number,
  faction: FactionId,
): CounterIntelTrait | undefined {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return undefined;
  const roll = hashString(`counterIntel:${id}`) % 100;
  if (roll >= 12) return undefined;
  if (personality === 'adaptable' || personality === 'greedy') return roll < 7 ? 'evasive' : 'destroyer';
  if (personality === 'upright' || personality === 'steady') return 'careless';
  if (corruption >= 55) return roll % 2 === 0 ? 'evasive' : 'destroyer';
  return faction === 'haoqiang' || faction === 'eunuch' ? 'evasive' : 'careless';
}

/**
 * 澄闻殿信息增益：黑箱档案的确定性派生（id hash，不消耗 rngSeed，旧档自然缺省）。
 * - hiddenTrait：由 corruption/admin/military/personality 派生的隐秘特质
 * - hiddenSecrets：贪墨/隐案/野心过盛者带 1~2 条只有御前问对才披露的隐秘。
 * 这两个字段此前全项目只读无写（空壳），派生后皇城司密档与澄闻殿问对才真正有独家信息可披露。
 */
const HIDDEN_TRAIT_POOL = ['贪墨', '清廉', '畏战', '好大喜功', '热衷结党'] as const;
const HIDDEN_SECRET_POOL = [
  '曾私受贿赂、为人消弭讼案',
  '私下蓄养部曲、结纳死士',
  '姻亲故旧请托，挠法徇私',
  '暗与某派往来、押注储位',
  '隐田漏赋、家产另立私册',
  '虚报边情，或邀功或掩败',
] as const;

/** 派生隐秘特质：以真实四维与性格为据，id hash 选档，纯读无副作用。 */
export function deriveHiddenTrait(
  id: string,
  corruption: number,
  admin: number,
  military: number,
  personality: PersonalityType | undefined,
): string | undefined {
  const pick = hashString(`hiddenTrait:${id}`) % 100;
  // 覆盖约 55% 的官员；其余"性情未详"，避免人人皆有标签。
  if (pick >= 55) return undefined;
  if (corruption >= 55) return '贪墨';
  if (corruption <= 18 && admin >= 60) return '清廉';
  if (military <= 35 && (personality === 'weak' || pick < 18)) return '畏战';
  if (personality === 'strong' || personality === 'greedy') return '好大喜功';
  if (pick < 44) return '热衷结党';
  return HIDDEN_TRAIT_POOL[pick % HIDDEN_TRAIT_POOL.length];
}

/** 派生隐秘记录：贪墨/隐案/野心过盛者 1~2 条，纯读无副作用。 */
export function deriveHiddenSecrets(
  id: string,
  corruption: number,
  scandalFlag: boolean | undefined,
  ambition: number,
): string[] | undefined {
  const roll = hashString(`hiddenSecrets:${id}`);
  const prone = corruption >= 45 || Boolean(scandalFlag) || ambition >= 70;
  if (!prone) return undefined;
  const out: string[] = [HIDDEN_SECRET_POOL[roll % HIDDEN_SECRET_POOL.length]];
  if (corruption >= 60 && scandalFlag) out.push(HIDDEN_SECRET_POOL[(roll >>> 8) % HIDDEN_SECRET_POOL.length]);
  return out;
}

export function counterIntelReliabilityModifier(off: Official | undefined): number {
  if (!INTEL_INTEGRITY_FLAGS.corroboration || !off) return 0;
  if (off.counterIntel === 'evasive') return -8;
  if (off.counterIntel === 'careless') return 5;
  return 0;
}

/** 写入御前私藏笔记的可靠度门槛：善避祸者更难留实据，行事疏阔者更易成文。 */
export function secretNoteThreshold(off: Official | undefined): number {
  if (!INTEL_INTEGRITY_FLAGS.corroboration || !off) return 62;
  if (off.counterIntel === 'evasive') return 72;
  if (off.counterIntel === 'careless') return 58;
  return 62;
}

export function isEvidenceBurned(state: GameState, officialId: string): boolean {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return false;
  const last = state.intelligence?.evidenceBurns?.[`official:${officialId}`];
  return keyAge(state, last) <= BURN_EFFECT_TURNS;
}

/** 善毁案卷触发焚帐：同目标 3 季冷却，只写标记，不删任何历史密档。 */
export function maybeBurnEvidence(state: GameState, officialId: string): boolean {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return false;
  const off = state.officials[officialId];
  if (!off || off.counterIntel !== 'destroyer') return false;
  const key = `official:${officialId}`;
  const last = state.intelligence?.evidenceBurns?.[key];
  if (typeof last === 'number' && Number.isFinite(last) && state.turn - last < BURN_COOLDOWN) return false;
  const rng = localRng(state, 'burnEvidence', key);
  if (!rng.chance(0.18)) return false;
  state.intelligence = state.intelligence ?? { level: 0, surveillanceLog: [], upkeepSeasons: 0 };
  state.intelligence.evidenceBurns = { ...(state.intelligence.evidenceBurns ?? {}), [key]: state.turn };
  return true;
}

function findIntelEntry(state: GameState, d: Pick<ImpeachmentDossierEntry | IntelLogEntry, 'turn' | 'text'>): IntelLogEntry | undefined {
  const key = dossierKey(d);
  return (state.intelligence?.surveillanceLog ?? []).find((l) => dossierKey(l) === key);
}

export function isFabricatedDossier(state: GameState, d: ImpeachmentDossierEntry | IntelLogEntry): boolean {
  return Boolean(findIntelEntry(state, d)?.fabricated);
}

function isContradictedEntry(state: GameState, entry: IntelLogEntry): boolean {
  const flags = state.intelligence?.contradictionFlags ?? {};
  const marked = flags[dossierKey(entry)];
  return typeof marked === 'number' && Number.isFinite(marked) && keyAge(state, marked) <= CONTRADICTION_TURNS;
}

function isValidSupportEntry(state: GameState, entry: IntelLogEntry): boolean {
  if (entry.fabricated) return false;
  if (isIntelStale(state, entry)) return false;
  if (getDossierStatus(state, entry) === '核验不符作废') return false;
  return true;
}

/** 四类独立旁证源：皇城司、巡按/中使、旧案卷、问对疑点。同一机构多条只算一源。 */
export function corroborationSources(state: GameState, officialId: string): number {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return 0;
  const official = state.officials[officialId];
  if (!official) return 0;
  let sources = 0;

  // 皇城司／中使密查源：须有勾当皇城司公事署名（reporterName），与澄闻殿问对自产日志区分。
  // 问对自产日志无署名，只在「问对疑点」源计一次，避免同一次问对的日志与其疑点重复计源凑出「另有旁证」。
  const hasValidIntel = (state.intelligence?.surveillanceLog ?? []).some((l) =>
    Boolean(l.reporterName) && isValidSupportEntry(state, l) && (l.refKeys ?? []).includes(`official:${officialId}`)
  );
  if (hasValidIntel) sources += 1;

  const hasInvestigation = (state.investigations ?? []).some((i) =>
    i.targetOfficialId === officialId
    && (i.status === 'reported' || i.status === 'closed')
    && (i.resultType === 'corrupt' || i.resultType === 'nepotism')
  );
  if (hasInvestigation) sources += 1;

  if ((official.dossierNotes ?? []).length > 0) sources += 1;

  const hasQuestionDoubt = getOfficialQuestionDoubts(state, officialId)
    .some((q) => keyAge(state, q.turn) <= INTEL_STALE_LIMIT);
  if (hasQuestionDoubt) sources += 1;

  if (isEvidenceBurned(state, officialId)) sources = Math.max(0, sources - 1);
  return sources;
}

function officialIdOf(entry: IntelLogEntry): string | undefined {
  const ref = (entry.refKeys ?? []).find((k) => k.startsWith('official:'));
  return ref ? ref.slice('official:'.length) : undefined;
}

/** 卷宗与朱批界面显示的互证定性；开关关闭或非官员密档返回 undefined。 */
export function getDossierCorroborationLabel(state: GameState, entry: IntelLogEntry): IntelCorroborationLabel | undefined {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return undefined;
  const officialId = officialIdOf(entry);
  if (!officialId) return undefined;
  if (isContradictedEntry(state, entry)) return '互见抵牾';
  const sources = corroborationSources(state, officialId);
  if (sources >= 3) return '互证相合';
  if (sources >= 2) return '另有旁证';
  return '孤证未足';
}

/** 由移文条目回查密档的互证定性，避免在折子正文里泄漏内部字段。 */
export function getDossierCorroborationLabelFor(
  state: GameState, d: Pick<ImpeachmentDossierEntry | IntelLogEntry, 'turn' | 'text'>,
): IntelCorroborationLabel | undefined {
  const entry = findIntelEntry(state, d);
  return entry ? getDossierCorroborationLabel(state, entry) : undefined;
}

export interface EvidenceScoreModifier {
  bonus: number;
  cap?: number;
  label: IntelCorroborationLabel;
  fabricatedCount: number;
  contradictedCount: number;
}

/** 送入 judgeImpeachment 前的证据分修正；45/18 判定阈值本身不变。 */
export function evidenceScoreModifier(state: GameState, c: ImpeachmentCase): EvidenceScoreModifier {
  const fallback: EvidenceScoreModifier = {
    bonus: 0, label: '孤证未足', fabricatedCount: 0, contradictedCount: 0,
  };
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return fallback;

  const active = (c.transferredDossiers ?? []).filter((d) => !isIntelStale(state, d));
  // 未正式移交的御前密档不参与法司证据分；补强链条只在公文入卷后生效。
  if (active.length === 0) return fallback;
  const entries = active.map((d) => findIntelEntry(state, d)).filter((l): l is IntelLogEntry => Boolean(l));
  const fabricatedCount = entries.filter((l) => l.fabricated).length;
  const contradictedCount = entries.filter((l) => isContradictedEntry(state, l)).length;
  const sources = corroborationSources(state, c.targetOfficialId);

  let label: IntelCorroborationLabel = '孤证未足';
  if (contradictedCount > 0) label = '互见抵牾';
  else if (sources >= 3) label = '互证相合';
  else if (sources >= 2) label = '另有旁证';

  let bonus = 0;
  if (fabricatedCount === 0 && contradictedCount === 0) {
    if (sources >= 3) bonus = 12;
    else if (sources === 2) bonus = 6;
  }
  const penalty = Math.min(24, fabricatedCount * 10) + Math.min(12, contradictedCount * 6);
  bonus -= penalty;

  const externalEvidence = c.evidence.includes('密折') || c.evidence.includes('旧案卷');
  const cap = active.length === 1 && sources <= 1 && !externalEvidence ? 40 : undefined;
  return { bonus, cap, label, fabricatedCount, contradictedCount };
}

/** 建案/移文时写入定性备注，不写数字。 */
export function refreshCaseIntegrityNote(state: GameState, c: ImpeachmentCase): void {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return;
  const info = evidenceScoreModifier(state, c);
  c.corroborationNote = info.label;
  c.frameSuspected = info.fabricatedCount > 0 || info.contradictedCount > 0;
}

/** 皇城司等级 ≥2 的低概率构陷线报；基础 5%~7%，上限 12%，独立派生种子。 */
export function maybeFabricateOfficialIntel(state: GameState, command: string, officialId: string): boolean {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return false;
  if (command !== 'spy_officials') return false;
  const level = state.intelligence?.level ?? 0;
  if (level < 2) return false;
  const off = state.officials[officialId];
  if (!off || off.status !== 'active') return false;

  let chance = level >= 3 ? 0.07 : 0.05;
  const fac = state.factions[off.faction];
  if (fac && (fac.favor <= 35 || (fac.eventModifier ?? 0) <= -3)) chance += 0.03;
  if (off.corruption >= 55) chance += 0.02;
  // 宦官坐大：密报更易夹带构陷，仍用独立派生种子与 12% 硬上限。
  chance += eunuchFabricateChanceSource(state);
  chance = Math.min(FABRICATE_CAP, chance);

  const rng = localRng(state, 'fabricateIntel', officialId);
  return rng.chance(chance);
}

/** 构陷线报的可靠度略低，但仍落在“像真密档”的区间。 */
export function applyFabricationReliability(value: number, fabricated: boolean): number {
  if (!INTEL_INTEGRITY_FLAGS.corroboration || !fabricated) return value;
  return Math.max(20, Math.min(95, value - 6));
}

export function fabricatedIntelDetail(officialId: string): string {
  const pick = hashString(`fabricatedDetail:${officialId}`) % 3;
  if (pick === 0) return '据一名漏籍吏员私称，其近月有银钱往来，账页残页可证；访之外朝，尚无明文。';
  if (pick === 1) return '有商贾名字屡见私簿，然原本散佚，仅凭传抄数语，未可据以定谳。';
  return '近日有投书揭其受赂，词气凿凿而旁无佐证，宜再勘验。';
}

/** 反间勘疑：命中后只给“互见抵牾”提示，不揭开构陷布尔值。 */
export function markContradictionsFromCounterintelligence(state: GameState): number {
  if (!INTEL_INTEGRITY_FLAGS.corroboration) return 0;
  const intel = state.intelligence;
  if (!intel || intel.level < 2) return 0;
  const flags = intel.contradictionFlags ?? {};
  const candidates = (intel.surveillanceLog ?? []).filter((l) =>
    l.fabricated
    && !isIntelStale(state, l)
    && getDossierStatus(state, l) !== '核验不符作废'
    && typeof flags[dossierKey(l)] !== 'number'
  );
  if (!candidates.length) return 0;
  const rng = localRng(state, 'counterIntelCheck', `${state.turn}`);
  if (!rng.chance(0.45)) return 0;
  const take = intel.level >= 3 ? 2 : 1;
  const chosen = candidates.slice(0, take);
  const next = { ...flags };
  chosen.forEach((l) => { next[dossierKey(l)] = state.turn; });
  intel.contradictionFlags = next;
  return chosen.length;
}
