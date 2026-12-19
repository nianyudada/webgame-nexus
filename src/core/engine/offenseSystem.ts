/**
 * v2.7 犯罪系统统一真源
 *
 * 三件事在此收口：
 * 1) 罪名统一：事件型弊案一律映射到 ImpeachmentCase 既有六种罪名，不新增玩家可见罪名；
 * 2) 证据统一：所有建案入口共用 buildOffenseEvidence，区分风闻、外朝硬据、已附卷密档；
 * 3) 事件接入：县案、灾情瞒报、河工/科场/盐井/军需等剧情按同一口径给出罪名与案卷证据。
 *
 * 约束：纯读为主，不消费主 RNG、不新增存档字段；旧案沿用原 evidence 字符串。
 */
import { GameState, ImpeachmentCase } from '../types/game';
import { getDossierStatus, isIntelStale } from './dossierView';

export type OffenseKind = ImpeachmentCase['crime'];

export type OffenseEventKind =
  | 'auto'
  | 'manual'
  | 'county_corruption'
  | 'county_hidden_land'
  | 'county_incompetent'
  | 'disaster_concealment'
  | 'disaster_misreport'
  | 'exam_fraud'
  | 'river_embezzle'
  | 'salt_private_sale'
  | 'military_graft'
  | 'bribery'
  | 'nepotism'
  | 'false_accusation'
  | 'frontier_fraud';

const OFFENSE_CRIME: Record<OffenseEventKind, OffenseKind> = {
  auto: '贪墨',
  manual: '贪墨',
  county_corruption: '贪墨',
  county_hidden_land: '枉法',
  county_incompetent: '失职',
  disaster_concealment: '欺罔',
  disaster_misreport: '失职',
  exam_fraud: '枉法',
  river_embezzle: '贪墨',
  salt_private_sale: '贪墨',
  military_graft: '贪墨',
  bribery: '贪墨',
  nepotism: '结党',
  false_accusation: '枉法',
  frontier_fraud: '欺罔',
};

/** 事件型弊案到正式罪名的唯一映射入口。 */
export function crimeForOffense(kind: OffenseEventKind): OffenseKind {
  return OFFENSE_CRIME[kind] ?? '失职';
}

/** 县案三种起事缘由到正式罪名的统一口径。 */
export function countyCrimeForCause(cause: 'corruption' | 'hidden_land' | 'incompetent'): OffenseKind {
  return crimeForOffense(
    cause === 'incompetent' ? 'county_incompetent'
      : cause === 'hidden_land' ? 'county_hidden_land'
      : 'county_corruption',
  );
}

/** 灾情瞒报：大灾欺罔，小中灾失职。 */
export function disasterCrimeForConcealment(isLarge: boolean, concealed: boolean): OffenseKind {
  return crimeForOffense(concealed && isLarge ? 'disaster_concealment' : 'disaster_misreport');
}

export interface OffenseEvidenceBundle {
  /** 写入案卷的外朝证据文案，保留原折文风，不追加内部字段。 */
  text: string;
  /** 是否已有外朝硬据（密折、旧案卷、账册、勘灾折、铁证等）。 */
  hasHardEvidence: boolean;
  /** 已附卷且未过期的皇城司密档条数；孤证仍不足以单凭重刑。 */
  transferredCount: number;
  /** 面向玩家的中文定性；不含概率与内部 ID。 */
  note: string;
}

export const HARD_EVIDENCE_PATTERN = /密折|旧案卷|勘灾|折：|账册|铁证|验状|奏报不实|出库与灾状|书信往来|按验得实|查获/;

/** 案卷证据文案是否含外朝硬据；供量刑建议复用，不消费 RNG。 */
export function evidenceTextIsHard(text: string): boolean {
  return HARD_EVIDENCE_PATTERN.test(text);
}

/**
 * 统一证据入口：保留建案折自带 evidence，补记“已移交法司且未过期”的密档数量。
 * 注意：未移交的御前密档不作为证据；构陷密档由 transferDossiersToCase/evidenceIntegrity 另行排除。
 */
export function buildOffenseEvidence(
  state: GameState,
  targetOfficialId: string,
  rawEvidence: string,
): OffenseEvidenceBundle {
  const refKey = `official:${targetOfficialId}`;
  const transferredCount = (state.intelligence?.surveillanceLog ?? []).filter((entry) =>
    (entry.refKeys ?? []).includes(refKey) && !entry.fabricated && !isIntelStale(state, entry)
    && getDossierStatus(state, entry) === '已移交法司',
  ).length;
  const hasHardEvidence = HARD_EVIDENCE_PATTERN.test(rawEvidence);
  const note = hasHardEvidence
    ? transferredCount > 0 ? '外朝已有实据，并有移交密档相参' : '外朝已有实据，仍须防孤证偏断'
    : transferredCount > 0 ? '风闻之外有密档在卷，宜再访旁证' : '仅据风闻，未得法司可凭之实据';
  return { text: rawEvidence, hasHardEvidence, transferredCount, note };
}

/** 量刑使用的硬据判定：外朝硬据或至少两条未过期移交密档。 */
export function hasOffenseHardEvidence(bundle: Pick<OffenseEvidenceBundle, 'hasHardEvidence' | 'transferredCount'>): boolean {
  return bundle.hasHardEvidence || bundle.transferredCount >= 2;
}
