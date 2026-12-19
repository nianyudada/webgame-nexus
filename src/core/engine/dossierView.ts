/**
 * 卷宗展示派生层（2026-12-03）
 *
 * 这里只从既有状态推导“证据链四态”和“已问出的疑点”，不改存档结构、不改判定数值。
 * 皇城司密档、三法司在案密档、移文折与问对疑点均以 turn|text 复合键互认。
 */
import { ConductRecord, GameState, ImpeachmentCase, ImpeachmentDossierEntry, IntelLogEntry } from '../types/game';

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
    // 御旨付勘失实只作“所劾无实”，不把相关密档判成构陷作废。
    if (c.result === 'false_charge' && c.source === 'manual') continue;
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

/** 三法司结果的玩家可见口径：御旨付勘无实不得写作御史诬告。 */
export type ImpeachmentResultLabel = '查实' | '所劾无实' | '诬告' | '证据不足' | '在审' | '案结未详';

export function impeachmentResultLabel(
  c: Pick<ImpeachmentCase, 'result' | 'source' | 'status'>,
): ImpeachmentResultLabel {
  if (c.result === 'substantiated') return '查实';
  if (c.result === 'false_charge') return c.source === 'manual' ? '所劾无实' : '诬告';
  if (c.result === 'insufficient') return '证据不足';
  return c.status === 'closed' ? '案结未详' : '在审';
}

export function impeachmentSourceLabel(c: Pick<ImpeachmentCase, 'source'>): string {
  if (c.source === 'manual') return '御旨纠劾';
  if (c.source === 'intel_transfer') return '密档移文';
  return '御史风闻';
}

function dispositionFallback(c: ImpeachmentCase): string {
  if (c.result === 'substantiated') return '已依律发落';
  if (c.result === 'false_charge' && c.source === 'manual') return '寝议结案';
  if (c.result === 'false_charge') return '诬告案结';
  if (c.result === 'insufficient') return '结案不问';
  return '案结未详';
}

export function impeachmentDispositionLabel(c: ImpeachmentCase): string {
  return c.disposition?.trim() || dispositionFallback(c);
}

/** 已结案一句话纪要：供宣政殿台账与卷宗嫌迹稽核复用。 */
export function describeImpeachmentOutcome(c: ImpeachmentCase): string {
  const turn = c.closedTurn ?? c.startTurn;
  const opening = c.source === 'manual'
    ? `御旨纠劾${c.targetName}（${c.crime}）`
    : c.source === 'intel_transfer'
    ? `据内廷密记纠劾${c.targetName}（${c.crime}）`
    : `${c.accuserName || '御史台'}以${c.crime}劾${c.targetName}`;
  const verdict = c.result === 'substantiated'
    ? '按验查实'
    : c.result === 'false_charge' && c.source === 'manual'
    ? '按验无实'
    : c.result === 'false_charge'
    ? '按验坐诬告'
    : c.result === 'insufficient'
    ? '证据不足'
    : '按验未竟';
  return `第${turn}季，${opening}；${verdict}，${impeachmentDispositionLabel(c)}。`;
}

export interface DerivedCaseRow {
  label: string;
  text: string;
}

/** 案情详情派生行：不读取内部字段，不新增存档结构。 */
export function getImpeachmentCaseRows(c: ImpeachmentCase, state: GameState): DerivedCaseRow[] {
  const rows: DerivedCaseRow[] = [
    { label: '案情纪要', text: describeImpeachmentOutcome(c) },
    { label: '罪名与严重程度', text: `${c.crime}${c.severity ? `（罪${c.severity}）` : '（旧档未分档）'}` },
    { label: '弹劾来源', text: impeachmentSourceLabel(c) },
    { label: '外朝证据', text: c.evidence?.trim() || '未见外朝硬据' },
    { label: '按验结论', text: impeachmentResultLabel(c) },
    { label: '最终处置', text: impeachmentDispositionLabel(c) },
  ];
  if (c.reportText?.trim()) rows.push({ label: '法司回报', text: c.reportText.trim() });
  if ((c.transferredDossiers?.length ?? 0) > 0) {
    const statuses = [...new Set((c.transferredDossiers ?? []).map((d) =>
      isIntelStale(state, d) ? '旧闻·不可为凭' : getDossierStatus(state, d),
    ))].join('、');
    rows.push({ label: '已移交密档', text: `已有密档入卷，案内状态：${statuses}。` });
  } else {
    rows.push({ label: '已移交密档', text: '未见移交密档。' });
  }
  return rows;
}

export type DossierScrutinyKind = '内廷密记' | '问对短评' | '御史纠劾' | '其他劣迹';

export interface DossierScrutinyEntry {
  id: string;
  turn: number;
  kind: DossierScrutinyKind;
  title: string;
  text: string;
  status?: string;
  detail?: DerivedCaseRow[];
}

export interface DossierScrutinyGroup {
  kind: DossierScrutinyKind;
  entries: DossierScrutinyEntry[];
}

const SCRUTINY_KIND_ORDER: readonly DossierScrutinyKind[] = [
  '内廷密记',
  '问对短评',
  '御史纠劾',
  '其他劣迹',
];

const CONDUCT_NEGATIVE = /贪|枉法|酷虐|失职|欺罔|抗旨|封还|怼而奉诏|不力|记过|虚耗|无状|失举|稽留|积压|拖欠|空额|有亏|不谨|株连|伏诛|庇纵|请托|隐田|不靖|构陷/;
const CONDUCT_EXCULPATORY = /鸣冤|申辩|直言获贬|收回成命|雪其诬|据实以对|应对详明|记功|有成|如式/;

function firstClause(text: string, max = 64): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const clause = clean.split(/[。；;]/)[0] || clean;
  return clause.length > max ? `${clause.slice(0, max)}…` : clause;
}

function conductToScrutiny(rec: ConductRecord): DossierScrutinyEntry | null {
  const text = rec.text.trim();
  if (!text) return null;
  const id = `conduct_${rec.turn}_${text}`;
  if (/于召对中论及/.test(text)) {
    return {
      id,
      turn: rec.turn,
      kind: '问对短评',
      title: `${rec.year}年 · ${rec.type}`,
      text: firstClause(text),
      status: '召对评骘',
      detail: [{ label: '问对原文', text }],
    };
  }
  const worthKeeping = rec.type === '贪腐'
    || rec.type === '抗旨'
    || (CONDUCT_NEGATIVE.test(text) && !CONDUCT_EXCULPATORY.test(text));
  if (!worthKeeping) return null;
  return {
    id,
    turn: rec.turn,
    kind: '其他劣迹',
    title: `${rec.year}年 · ${rec.type}`,
    text: firstClause(text),
    status: '客观留档',
    detail: [{ label: '言行原文', text }],
  };
}

/**
 * 嫌迹稽核派生层：只从既有 conductLog、皇城司密档与弹劾案抽取可处理线索。
 * 言行实录仍保留全量客观记录；此处不回写、不新增污点字段、不消费 RNG。
 */
export function getOfficialDossierScrutiny(
  state: GameState,
  officialId: string,
  officialName: string,
): DossierScrutinyGroup[] {
  const refKey = `official:${officialId}`;
  const entries: DossierScrutinyEntry[] = [];

  for (const rec of state.officials[officialId]?.conductLog ?? []) {
    const entry = conductToScrutiny(rec);
    if (entry) entries.push(entry);
  }

  for (const intel of state.intelligence?.surveillanceLog ?? []) {
    if (!(intel.refKeys ?? []).includes(refKey) || intel.fabricated) continue;
    const status = isIntelStale(state, intel)
      ? '旧闻·不可为凭'
      : getDossierStatus(state, intel);
    entries.push({
      id: `intel_${intel.turn}_${intel.text}`,
      turn: intel.turn,
      kind: '内廷密记',
      title: `第${intel.turn}季 · 内廷密记`,
      text: firstClause(intel.core?.trim() || intel.text),
      status,
      detail: [{ label: '密记全文', text: intel.text.trim() }],
    });
  }

  for (const c of state.impeachments ?? []) {
    if (c.targetOfficialId !== officialId && !((!c.targetOfficialId || c.targetOfficialId === '') && c.targetName === officialName)) continue;
    const turn = c.status === 'closed' ? (c.closedTurn ?? c.startTurn) : c.startTurn;
    const status = c.status === 'closed'
      ? impeachmentResultLabel(c)
      : c.status === 'reported'
      ? '待圣裁'
      : '在审';
    entries.push({
      id: `case_${c.id}`,
      turn,
      kind: '御史纠劾',
      title: `第${turn}季 · ${impeachmentSourceLabel(c)}`,
      text: `${c.crime}案；${status}；${impeachmentDispositionLabel(c)}。`,
      status,
      detail: getImpeachmentCaseRows(c, state),
    });
  }

  entries.sort((a, b) => b.turn - a.turn);
  return SCRUTINY_KIND_ORDER
    .map((kind) => ({ kind, entries: entries.filter((e) => e.kind === kind) }))
    .filter((group) => group.entries.length > 0);
}
