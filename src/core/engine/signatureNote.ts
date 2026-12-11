import { OfficeNominee } from '../types/game';

/** 单个署名条目：文本必须保留，name 仅用于 UI 反查卷宗，不参与计数。 */
export interface SignatureEntry {
  name?: string;
  text: string;
}

/** 内侍省录要：只记人数、不作可否判断的中性朱批 */
export interface SignatureSummary {
  agree: string[];      // 附议条目（含枢密副使附议）
  neutral: string[];    // 中立条目：同列附署、六部/三师元老署名（无立场字段）
  disagree: string[];   // 驳议条目（含枢密副使异议与另荐）
  /** 2026-12-04：与上面三组逐条对应的姓名引用，供名录点击卷宗。 */
  entries: {
    agree: SignatureEntry[];
    neutral: SignatureEntry[];
    disagree: SignatureEntry[];
  };
  agreeCount: number;
  neutralCount: number;
  disagreeCount: number;
  /** 朱批正文：此奏附议X臣，中立Y臣，驳议Z臣。 */
  note: string;
  /** 落款：入内内侍省都知 臣XX谨注 */
  eunuchNote: string;
}

/** 整数转中文数字（覆盖奏折人数区间 0-99） */
export function numberToChinese(n: number): string {
  if (n <= 0) return '零';
  const digits = '一二三四五六七八九';
  if (n < 10) return digits[n - 1];
  if (n < 20) return '十' + (n % 10 ? digits[n % 10 - 1] : '');
  if (n < 100) {
    const ten = Math.floor(n / 10);
    return digits[ten - 1] + '十' + (n % 10 ? digits[n % 10 - 1] : '');
  }
  return String(n);
}

/**
 * 汇总一位候选人身后的签字人，分附议/中立/驳议三组。
 * 统计口径（与展开明细严格一致）：
 *  - 附议：peerOpinions 中 stance=agree + 枢密副使 deputyStance=agree
 *  - 驳议：peerOpinions 中 stance=disagree + 枢密副使 deputyStance=disagree（副使只计一人，另荐附其后）
 *  - 中立：endorsements（同列附署）+ coSignatures（六部尚书/三师元老署名），二者皆无立场字段
 */
export function buildSignatureSummary(
  nominee: Partial<OfficeNominee>,
  coSignatures: Array<string | SignatureEntry> = [],
  eunuchName = '王谨',
): SignatureSummary {
  const agree: string[] = [];
  const neutral: string[] = [];
  const disagree: string[] = [];
  const agreeEntries: SignatureEntry[] = [];
  const neutralEntries: SignatureEntry[] = [];
  const disagreeEntries: SignatureEntry[] = [];

  for (const p of nominee.peerOpinions ?? []) {
    const entry: SignatureEntry = { name: p.name, text: p.note };
    (p.stance === 'agree' ? agree : disagree).push(p.note);
    (p.stance === 'agree' ? agreeEntries : disagreeEntries).push(entry);
  }
  if (nominee.deputyName) {
    let text = nominee.deputyReason ?? (nominee.deputyStance === 'agree' ? '附议。' : '有异议。');
    if (nominee.deputyCounterReason) text += '\n' + nominee.deputyCounterReason;
    const entry: SignatureEntry = { name: nominee.deputyName, text };
    (nominee.deputyStance === 'agree' ? agree : disagree).push(text);
    (nominee.deputyStance === 'agree' ? agreeEntries : disagreeEntries).push(entry);
  }
  for (const note of nominee.endorsements ?? []) {
    neutral.push(note.note);
    neutralEntries.push({ name: note.name, text: note.note });
  }
  for (const sig of coSignatures) {
    const entry: SignatureEntry = typeof sig === 'string' ? { text: sig } : sig;
    neutral.push(entry.text);
    neutralEntries.push(entry);
  }

  const agreeCount = agree.length;
  const neutralCount = neutral.length;
  const disagreeCount = disagree.length;
  return {
    agree, neutral, disagree,
    entries: { agree: agreeEntries, neutral: neutralEntries, disagree: disagreeEntries },
    agreeCount, neutralCount, disagreeCount,
    // 无任何署名时直陈"无同列附署"，不写"附议零臣、中立零臣、驳议零臣"这种生硬计数
    note: (agreeCount + neutralCount + disagreeCount) === 0
      ? '此奏无同列附署，乃主官一人独奏。'
      : `此奏附议${numberToChinese(agreeCount)}臣，中立${numberToChinese(neutralCount)}臣，驳议${numberToChinese(disagreeCount)}臣。`,
    eunuchNote: `入内内侍省都知 臣${eunuchName}谨注`,
  };
}
