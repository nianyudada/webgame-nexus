/**
 * 崇文殿待制（2026-11-30 用户定版）
 *
 * 无过被顶替、暂未转任的官员单列一录，授"崇文殿待制"虚衔以备顾问。
 * - 入录者原职与入录季记入档案，同级空缺优先起补。
 * - 员额上限 5 人，超额者按入录先后清退最久者（转普通候补，履历保留）。
 * - 候缺满 12 季按才具改授低一级职；无相当阙则转普通候补。
 * - 三师起复占任者同样入录；老臣归老时优先令原任复职。
 *
 * 本文件只放纯查询与标记函数，不依赖 simulation/nomination，避免循环引用。
 */
import { GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { gradeOfOffice } from './promotionRules';
import { originAppointmentCheck } from './officialOrigin';

export const DAIZHI_TITLE = '崇文殿待制';
export const DAIZHI_CAP = 5;
export const DAIZHI_WAIT_SEASONS = 12;

/** 是否崇文殿待制（在册候缺） */
export function isDaizhi(off: Official | undefined): boolean {
  return !!off && off.status === 'reserve'
    && off.displacedFromOfficeId !== undefined
    && off.honoraryTitle === DAIZHI_TITLE;
}

/** 是否贬后降品待制（考课下下/议罪贬官无合例下位阙而入录）；旧档无降等标记者按无过待制处理 */
export function isDemotedDaizhi(off: Official | undefined): boolean {
  return isDaizhi(off) && typeof off?.demotedFromGrade === 'number' && (off?.demeritGradePenalty ?? 0) > 0;
}

/**
 * v2.7 第18批：待制有效品级。待制无固定品级，随原任官；贬后入录者按原品再降 demeritGradePenalty 一等。
 * 供品级展示与起授资格共用，避免"三品贬四品待制"被误当三品合例候选。
 */
export function daizhiEffectiveGrade(off: Official, state: GameState): number | undefined {
  if (!isDaizhi(off) || !off.displacedFromOfficeId) return undefined;
  const base = gradeOfOffice(off.displacedFromOfficeId, state);
  if (isDemotedDaizhi(off)) return base + (off.demeritGradePenalty ?? 0);
  return base;
}

/** 当前待制录名录（按入录先后） */
export function daizhiList(state: GameState): Official[] {
  return Object.values(state.officials)
    .filter((o) => isDaizhi(o))
    .sort((a, b) => (a.displacedTurn ?? 0) - (b.displacedTurn ?? 0));
}

/** 职位权重：中央职取预设 weight，地方职无权重 */
export function getOfficeWeight(officeId: string): number | undefined {
  if (officeId in CENTRAL_OFFICES) {
    return CENTRAL_OFFICES[officeId as keyof typeof CENTRAL_OFFICES].weight;
  }
  return undefined;
}

/** 同级优先加权：原职与拟任阙 weight 越接近加分越高；同为道级同类亦视为同级 */
export function daizhiPriorityBonus(off: Official, targetOfficeId: string): number {
  if (!isDaizhi(off) || !off.displacedFromOfficeId) return 0;
  const fromId = off.displacedFromOfficeId;
  const from = getOfficeWeight(fromId);
  const to = getOfficeWeight(targetOfficeId);
  if (from !== undefined && to !== undefined) {
    const diff = Math.abs(from - to);
    if (diff === 0) return 20;
    if (diff <= 4) return 16;
    if (diff <= 9) return 8;
    return 0;
  }
  if (fromId.startsWith('dao:') && targetOfficeId.startsWith('dao:')) {
    return fromId.split(':')[2] === targetOfficeId.split(':')[2] ? 16 : 6;
  }
  return 0;
}

/** 标记入录：授虚衔、记原职与入录季 */
export function markDaizhi(off: Official, officeId: string, turn: number): void {
  off.honoraryTitle = DAIZHI_TITLE;
  off.officeLabel = `${DAIZHI_TITLE}（候缺）`;
  off.status = 'reserve';
  off.officeId = null;
  off.displacedFromOfficeId = officeId;
  off.displacedTurn = turn;
}

/**
 * v2.7 第18批：贬后降品入录。复用现有 demotedFromGrade（原品）与 demeritGradePenalty（降等），
 * 不新增字段。status 仍为 reserve 入待制录，但品级按原品降等计，起授资格同贬官口径。
 * 调用前须由调用方清槽并关闭当前履历（与 markDaizhi 一致）。
 */
export function markDemotedDaizhi(off: Official, officeId: string, originalGrade: number, turn: number): void {
  off.honoraryTitle = DAIZHI_TITLE;
  off.officeLabel = `${DAIZHI_TITLE}（贬后候缺）`;
  off.status = 'reserve';
  off.officeId = null;
  off.displacedFromOfficeId = officeId;
  off.displacedTurn = turn;
  off.demotedFromGrade = originalGrade;
  off.demeritGradePenalty = Math.max(1, off.demeritGradePenalty ?? 0);
  // 贬后入录不按"无过"回补忠诚，且保留官身可起复（非削职为民）
  off.dismissedCooldown = off.dismissedCooldown ?? 4;
}

/** 清录：起补/改授/超额清退时调用，履历不动 */
export function clearDaizhi(off: Official): void {
  off.displacedFromOfficeId = undefined;
  off.displacedTurn = undefined;
  if (off.honoraryTitle === DAIZHI_TITLE) off.honoraryTitle = undefined;
  if (off.officeLabel === `${DAIZHI_TITLE}（候缺）`) off.officeLabel = '待缺候补';
}

/** 超额清退：入录最久者转普通候补，返回被清退者 */
export function retireOldestDaizhi(state: GameState): Official | undefined {
  const victim = daizhiList(state)[0];
  if (!victim) return undefined;
  clearDaizhi(victim);
  victim.officeLabel = '待缺候补';
  return victim;
}

/** 可起补的空缺：同级优先，附职位名与是否同级，供崇文殿界面列出 */
export function daizhiVacantOffices(
  state: GameState,
  off: Official,
): Array<{ officeId: string; label: string; sameTier: boolean }> {
  const out: Array<{ officeId: string; label: string; sameTier: boolean }> = [];
  const fromId = off.displacedFromOfficeId ?? '';
  const fromW = getOfficeWeight(fromId);
  Object.entries(CENTRAL_OFFICES).forEach(([oid, def]) => {
    const slot = state.centralOffices[oid as keyof typeof state.centralOffices];
    if (!slot || slot.holderId) return;
    if (def.lockedFaction && def.lockedFaction !== off.faction) return;
    // 出身资格预筛：杜绝"列得出、点了被打回"（如武职荫补被列出中央文职）
    if (!originAppointmentCheck(off, oid, state).allowed) return;
    const diff = fromW === undefined ? 99 : Math.abs(def.weight - fromW);
    out.push({ officeId: oid, label: def.name, sameTier: diff <= 4 });
  });
  Object.values(state.daos).forEach((dao) => {
    const oid = `dao:${dao.id}:civil`;
    const slot = state.localOffices[oid];
    if (!slot || slot.holderId) return;
    if (!originAppointmentCheck(off, oid, state).allowed) return;
    out.push({
      officeId: oid,
      label: `${dao.name}观察使`,
      sameTier: fromId.startsWith('dao:') && fromId.split(':')[2] === 'civil',
    });
  });
  return out.sort((a, b) => Number(b.sameTier) - Number(a.sameTier));
}
