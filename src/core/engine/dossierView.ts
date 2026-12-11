/**
 * 卷宗展示派生层（2026-12-03）
 *
 * 这里只从既有状态推导“证据链四态”和“已问出的疑点”，不改存档结构、不改判定数值。
 * 皇城司密档、三法司在案密档、移文折与问对疑点均以 turn|text 复合键互认。
 */
import { GameState, ImpeachmentDossierEntry, IntelLogEntry } from '../types/game';

export type DossierStatus = '风闻存疑' | '密档待移' | '已移交法司' | '核验不符作废';

/** 密档可定罪时限：超过八季转旧闻，只可作品性参考，不得再移文或作按验之据。 */
export const INTEL_STALE_TURNS = 8;

export function isIntelStale(state: GameState, entry: Pick<IntelLogEntry, 'turn'>): boolean {
  return state.turn - entry.turn > INTEL_STALE_TURNS;
}


export interface QuestionDoubt {
  turn: number;
  text: string;
  tier: '互证疑点' | '问对线索';
}

const dossierKey = (d: Pick<ImpeachmentDossierEntry, 'turn' | 'text'>): string => `${d.turn}|${d.text}`;

/** 由案卷或折子中携带的密档条目建索引。 */
function collectKeys(dossiers: ImpeachmentDossierEntry[] | undefined): Set<string> {
  const out = new Set<string>();
  for (const d of dossiers ?? []) out.add(dossierKey(d));
  return out;
}

/**
 * 单条御前密档的证据链状态。
 * 先判作废，再判在案，再判待移；其余按可靠度/等级归为风闻存疑。
 */
export function getDossierStatus(state: GameState, entry: IntelLogEntry): DossierStatus {
  const key = dossierKey(entry);

  for (const c of state.impeachments ?? []) {
    if (c.result !== 'false_charge' && c.result !== 'insufficient') continue;
    if (collectKeys(c.transferredDossiers).has(key)) return '核验不符作废';
    // 诬告案若未逐条带档，则同案目标的相关旧档一并视作废，避免继续拿旧线钓鱼。
    if (c.targetName === entry.target && (c.result === 'false_charge')) return '核验不符作废';
  }

  for (const c of state.impeachments ?? []) {
    if (collectKeys(c.transferredDossiers).has(key)) return '已移交法司';
  }

  for (const m of state.memorials ?? []) {
    if (m.resolved || m.kind !== 'huangchengsi_transfer') continue;
    if (collectKeys(m.transferDossiers).has(key)) return '密档待移';
  }

  return '风闻存疑';
}

/** 是否值得作为“已问出的疑点”汇总到卷宗首页。 */
function isQuestionDoubt(entry: IntelLogEntry, refKey: string): boolean {
  return (entry.refKeys ?? []).includes(refKey) && !entry.reporterName;
}

function collectQuestionDoubts(state: GameState, refKey: string): QuestionDoubt[] {
  const seen = new Set<string>();
  const out: QuestionDoubt[] = [];
  const entries = [...(state.intelligence?.surveillanceLog ?? [])].sort((a, b) => b.turn - a.turn);
  for (const entry of entries) {
    if (!isQuestionDoubt(entry, refKey)) continue;
    const text = entry.text.trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push({
      turn: entry.turn,
      text,
      tier: (entry.intelLevel ?? 1) >= 3 ? '互证疑点' : '问对线索',
    });
  }
  return out.slice(0, 8);
}

/** 卷宗首页汇总：同一官员的问对疑点自动归集，免去玩家逐季翻对话。 */
export function getOfficialQuestionDoubts(state: GameState, officialId: string): QuestionDoubt[] {
  return collectQuestionDoubts(state, `official:${officialId}`);
}

/** 县级官不在 officials 字典中，按 county:xxx 归集其问对疑点。 */
export function getCountyQuestionDoubts(state: GameState, countyId: string): QuestionDoubt[] {
  return collectQuestionDoubts(state, `county:${countyId}`);
}

/** 召见推荐过滤用：是否已有问对疑点；只依据卷宗派生，不新增字段。 */
export function hasOfficialQuestionDoubt(state: GameState, officialId: string): boolean {
  return getOfficialQuestionDoubts(state, officialId).length > 0;
}
