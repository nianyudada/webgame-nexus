/**
 * 重刑在案凭据（三公甲 · 2026-12-15）
 *
 * 单一真相源：特旨重/极重处置（流放、抄没、赐死、株连）须有在案凭据之一——
 * 弹劾在案（in_progress/reported）或密档「已移交法司」态（八季内、非构陷）。
 * 轻/中处置（夺俸、贬官、削职、停职、下狱）与弹劾折定罪路径本身即程序，一键放行。
 * 零新增 GameState 字段、零 RNG；教程硬约束「密档不可单凭断罪」在此落实为「已移交法司」态。
 */
import { GameState } from '../types/game';
import { getDossierStatus, isIntelStale } from './dossierView';

/** 需要凭据 + 二次确认的四类重刑 */
export const HEAVY_PUNISHMENTS = ['exile', 'confiscate', 'execute', 'implicate'] as const;
export type HeavyPunishment = (typeof HEAVY_PUNISHMENTS)[number];

export function isHeavyPunishment(action: string): action is HeavyPunishment {
  return (HEAVY_PUNISHMENTS as readonly string[]).includes(action);
}

export interface EvidenceCheck {
  ok: boolean;
  /** 凭据来源（供二次确认行展示）；无凭据时为缺项提示 */
  source: string;
}

/**
 * 重刑凭据判定：弹劾在案 或 已移交法司的密档，二者满足其一即可。
 * - 弹劾在案：state.impeachments 中 targetOfficialId 命中且 status ∈ {in_progress, reported}
 * - 密档在案：surveillanceLog 中 refKeys 含 official:<id>，getDossierStatus==='已移交法司'，未过期且非构陷
 */
export function checkHeavyPunishmentEvidence(state: GameState, officialId: string): EvidenceCheck {
  const inCase = (state.impeachments ?? []).some(
    (c) => c.targetOfficialId === officialId && (c.status === 'in_progress' || c.status === 'reported'),
  );
  if (inCase) return { ok: true, source: '弹劾在案，三法司可按验' };

  const refKey = `official:${officialId}`;
  const dossierInCase = (state.intelligence?.surveillanceLog ?? []).some((entry) => {
    if (!(entry.refKeys ?? []).includes(refKey)) return false;
    if (entry.fabricated) return false;             // 构陷密档不得作凭
    if (isIntelStale(state, entry)) return false;   // 八季外转旧闻，失效
    return getDossierStatus(state, entry) === '已移交法司'; // 教程硬约束：风闻/待移不可单凭断罪
  });
  if (dossierInCase) return { ok: true, source: '密档已由移文折移交三法司' };

  return { ok: false, source: '无在案凭据：须先付御史台纠劾，或将密档移文三法司' };
}
