/**
 * v2.7 统一量刑真源
 *
 * 主刑七阶：免罚 → 罚俸 → 贬官 → 削职 → 流放 → 赐死 → 株连。
 * 流放重于削职且永不复用；下狱改作程序，流放/抄没为附加处置；旧档 law_* 选择继续兼容。
 * 纯读推导，不消费 RNG、不新增存档字段。
 */
import type { GameState, ImpeachmentCase, Official } from '../types/game';
import type { PunishmentType } from './simulation';
import { isIntelStale } from './dossierView';
import { evidenceTextIsHard, hasOffenseHardEvidence } from './offenseSystem';

export type SentenceTier =
  | 'exempt'
  | 'fine'
  | 'demote'
  | 'dismiss'
  | 'exile'
  | 'execute'
  | 'implicate';

export const SENTENCE_LADDER: readonly SentenceTier[] = [
  'exempt', 'fine', 'demote', 'dismiss', 'exile', 'execute', 'implicate',
];

export const SENTENCE_LABEL: Record<SentenceTier, string> = {
  exempt: '免罚申诫',
  fine: '罚俸留任',
  demote: '贬官外放',
  dismiss: '削职为民',
  exile: '流放远恶之地',
  execute: '依律赐死',
  implicate: '依律株连',
};

const TIER_INDEX: Record<SentenceTier, number> = {
  exempt: 0, fine: 1, demote: 2, dismiss: 3, exile: 4, execute: 5, implicate: 6,
};

export function tierAt(index: number): SentenceTier {
  return SENTENCE_LADDER[Math.max(0, Math.min(SENTENCE_LADDER.length - 1, Math.round(index)))] ?? 'exempt';
}

export function shiftTier(tier: SentenceTier, delta: number): SentenceTier {
  return tierAt(TIER_INDEX[tier] + delta);
}

export function sentencePunishment(tier: SentenceTier): PunishmentType | null {
  switch (tier) {
    case 'fine': return 'dock_salary';
    case 'demote': return 'demote';
    case 'dismiss': return 'dismiss';
    case 'exile': return 'exile';
    case 'execute': return 'execute';
    case 'implicate': return 'implicate';
    default: return null;
  }
}

function activeTransferredCount(c: ImpeachmentCase, state?: GameState): number {
  if (!state) return c.transferredDossiers?.length ?? 0;
  return (c.transferredDossiers ?? []).filter((d) => !isIntelStale(state, d)).length;
}

/**
 * 三法司建议量刑：轻罚俸、中贬官、重削职；极重罪才升赐死，株连只给结党大逆硬据。
 * 法司立场只作从严信号，不掷骰；旧案无 severity 按中档。
 */
export function recommendSentence(
  c: ImpeachmentCase,
  target: Official | undefined,
  state?: GameState,
): SentenceTier {
  if (c.result === 'false_charge' || c.result === 'insufficient') return 'exempt';
  const base = c.severity === '轻' ? 1 : c.severity === '重' ? 3 : 2;
  const corruption = target?.corruption ?? 0;
  const transferred = activeTransferredCount(c, state);
  const hard = hasOffenseHardEvidence({
    hasHardEvidence: evidenceTextIsHard(c.evidence ?? ''),
    transferredCount: transferred,
  });
  if (base < 3 || !(hard || corruption >= 75)) return tierAt(base);

  const severeStance = c.xingbuStance === 'severe' || c.yushiStance === 'severe';
  if (c.crime === '结党' && corruption >= 75 && transferred >= 3 && severeStance) {
    return 'implicate';
  }
  return 'execute';
}

export type SentenceChoiceId =
  | 'sentence_exempt'
  | 'sentence_reduce'
  | 'sentence_recommended'
  | 'sentence_aggravate'
  | 'special_execute'
  | 'special_implicate'
  | 'law_dock'
  | 'law_demote'
  | 'law_dismiss'
  | 'law_execute'
  | 'law_implicate';

const LEGACY_TIER: Partial<Record<SentenceChoiceId, SentenceTier>> = {
  law_dock: 'fine',
  law_demote: 'demote',
  law_dismiss: 'dismiss',
  law_execute: 'execute',
  law_implicate: 'implicate',
  special_execute: 'execute',
  special_implicate: 'implicate',
};

/** 旧档 law_* 保持原路径；新折按“建议量刑 + 加等/减等/免罚”解释。 */
export function sentenceTierForChoice(
  c: ImpeachmentCase,
  choiceId: string,
  target: Official | undefined,
  state?: GameState,
): SentenceTier {
  const id = choiceId as SentenceChoiceId;
  if (LEGACY_TIER[id]) return LEGACY_TIER[id]!;
  const recommended = recommendSentence(c, target, state);
  if (id === 'sentence_exempt') return 'exempt';
  if (id === 'sentence_reduce') return shiftTier(recommended, -1);
  if (id === 'sentence_aggravate') return shiftTier(recommended, 1);
  return recommended;
}

export function sentenceChoiceHint(
  c: ImpeachmentCase,
  choiceId: 'sentence_exempt' | 'sentence_reduce' | 'sentence_recommended' | 'sentence_aggravate',
  target: Official | undefined,
  state?: GameState,
): string {
  const tier = sentenceTierForChoice(c, choiceId, target, state);
  const lead = choiceId === 'sentence_exempt' ? '法司虽有议罪，特沛宽典'
    : choiceId === 'sentence_reduce' ? '减等拟'
    : choiceId === 'sentence_aggravate' ? '加等拟'
    : '法司议';
  return `${lead}${SENTENCE_LABEL[tier]}`;
}

export function isSentenceChoice(choiceId: string): boolean {
  return choiceId === 'sentence_exempt' || choiceId === 'sentence_reduce'
    || choiceId === 'sentence_recommended' || choiceId === 'sentence_aggravate';
}
