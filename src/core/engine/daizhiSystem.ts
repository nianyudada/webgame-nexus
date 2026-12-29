/**
 * 翰林院待制（文）／武英院待制（武）双录（用户定）
 *
 * 取消原「崇文殿待制」单一名录与入口，按待制原任官职文武分隶两院：
 * - 原任文职 → 翰林院待制；原任武职 → 武英院待制；各录上限 5 人。
 * - 分两类入录：
 *   ① 无过腾阙：未考课即被玩家主动任免、被上上腾阙且无合例实阙、三公起复占任者；
 *   ② 贬后降品：考课下下／连续两考中下／议罪贬官固定贬一级后无合例下位阙者，降一等入录。
 * - 入录品级门槛：原任官至少从四品（grade <= 4.5）；非宦官。
 * - 俸禄：无过按原任品级名义季俸五成，贬后按降一等品级五成（见 salarySystem.reserveStipendFor）。
 * - 起补优先级：无过腾阙待制高于贬后降品待制。
 * - 超额清退：优先清退贬后降品待制（不看入录时间）；同录多名贬后者按入录最久→品级最低→属性低
 *   （文看治才、武看武略）清退；无贬后者才清退无过者。
 * - 候缺满 12 季按才具改授低一级职；无相当阙则转普通候补。
 *
 * 本文件只放纯查询与标记函数，不依赖 simulation/nomination，避免循环引用。
 */
import { GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { gradeOfOffice } from './promotionRules';
import { vacancyEligibility } from './vacancyEligibility';
import { isMilitaryTrackOffice } from './officialOrigin';

export const HANLIN_DAIZHI_TITLE = '翰林院待制';
export const WUYING_DAIZHI_TITLE = '武英院待制';
/** 旧档遗留虚衔，读时按原任官职文武派生到对应新录，无感迁移 */
const LEGACY_DAIZHI_TITLE = '崇文殿待制';
const DAIZHI_TITLES: readonly string[] = [HANLIN_DAIZHI_TITLE, WUYING_DAIZHI_TITLE, LEGACY_DAIZHI_TITLE];

export const DAIZHI_CAP = 5;
export const DAIZHI_WAIT_SEASONS = 12;
/** 入录品级门槛：至少从四品（含正四品 4、从四品 4.5 及更高，数字越小越高） */
export const DAIZHI_MIN_GRADE = 4.5;

export type DaizhiLine = 'civil' | 'military';

/** 原任官职所属文武轨（同知枢密院事按文轨、县尉/寨主/堡监押按武轨） */
export function daizhiLineOfOffice(officeId: string | null | undefined): DaizhiLine {
  return officeId && isMilitaryTrackOffice(officeId) ? 'military' : 'civil';
}

/** 待制所属文武录 */
export function daizhiLineOf(off: Official | undefined): DaizhiLine {
  return daizhiLineOfOffice(off?.displacedFromOfficeId);
}

/** 原任官职对应的待制虚衔 */
export function daizhiTitleForOffice(officeId: string | null | undefined): string {
  return daizhiLineOfOffice(officeId) === 'military' ? WUYING_DAIZHI_TITLE : HANLIN_DAIZHI_TITLE;
}

/** 是否在任两院待制之一（在册候缺）；兼容旧档崇文殿待制 */
export function isDaizhi(off: Official | undefined): boolean {
  return !!off && off.status === 'reserve'
    && off.displacedFromOfficeId !== undefined
    && DAIZHI_TITLES.includes(off.honoraryTitle ?? '');
}

/** 是否贬后降品待制（考课下下/议罪贬官无合例下位阙而入录）；旧档无降等标记者按无过待制处理 */
export function isDemotedDaizhi(off: Official | undefined): boolean {
  return isDaizhi(off) && typeof off?.demotedFromGrade === 'number' && (off?.demeritGradePenalty ?? 0) > 0;
}

/**
 * 待制有效品级。待制无固定品级，随原任官；贬后入录者按原品再降 demeritGradePenalty 一等。
 * 供品级展示与起授资格共用，避免「三品贬四品待制」被误当三品合例候选。
 */
export function daizhiEffectiveGrade(off: Official, state: GameState): number | undefined {
  if (!isDaizhi(off) || !off.displacedFromOfficeId) return undefined;
  const base = gradeOfOffice(off.displacedFromOfficeId, state);
  if (isDemotedDaizhi(off)) return base + (off.demeritGradePenalty ?? 0);
  return base;
}

/** 待制录名录（可按文武分录过滤，默认全部；无过在前、贬后在后，同类按入录先后） */
export function daizhiList(state: GameState, line?: DaizhiLine): Official[] {
  return Object.values(state.officials)
    .filter((o) => isDaizhi(o) && (line === undefined || daizhiLineOf(o) === line))
    .sort((a, b) => (isDemotedDaizhi(a) ? 1 : 0) - (isDemotedDaizhi(b) ? 1 : 0)
      || (a.displacedTurn ?? 0) - (b.displacedTurn ?? 0));
}

/** 入录品级门槛：原任至少从四品 */
export function daizhiGradeEligible(grade: number): boolean {
  return grade <= DAIZHI_MIN_GRADE;
}

/** 职位权重：中央职取预设 weight，地方职无权重 */
export function getOfficeWeight(officeId: string): number | undefined {
  if (officeId in CENTRAL_OFFICES) {
    return CENTRAL_OFFICES[officeId as keyof typeof CENTRAL_OFFICES].weight;
  }
  return undefined;
}

/**
 * 同级优先加权：无过腾阙者按原职与拟任阙 weight 接近度加分；
 * 贬后降品待制授官优先级低于无过腾阙者，一律不给高加权（返回 0，不触发同级优先名单）。
 */
export function daizhiPriorityBonus(off: Official, targetOfficeId: string): number {
  if (!isDaizhi(off) || !off.displacedFromOfficeId || isDemotedDaizhi(off)) return 0;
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

/** 标记入录（无过腾阙）：授对应院虚衔、记原职与入录季 */
export function markDaizhi(off: Official, officeId: string, turn: number): void {
  const title = daizhiTitleForOffice(officeId);
  off.honoraryTitle = title;
  off.officeLabel = `${title}（候缺）`;
  off.status = 'reserve';
  off.officeId = null;
  off.displacedFromOfficeId = officeId;
  off.displacedTurn = turn;
}

/**
 * 贬后降品入录。复用现有 demotedFromGrade（原品）与 demeritGradePenalty（降等）
 * 不新增字段。status 仍为 reserve 入对应院待制录，但品级按原品降等计，起授资格同贬官口径。
 * 调用前须由调用方清槽并关闭当前履历（与 markDaizhi 一致）。
 */
export function markDemotedDaizhi(off: Official, officeId: string, originalGrade: number, turn: number): void {
  const title = daizhiTitleForOffice(officeId);
  off.honoraryTitle = title;
  off.officeLabel = `${title}（贬后候缺）`;
  off.status = 'reserve';
  off.officeId = null;
  off.displacedFromOfficeId = officeId;
  off.displacedTurn = turn;
  off.demotedFromGrade = originalGrade;
  off.demeritGradePenalty = Math.max(1, off.demeritGradePenalty ?? 0);
  // 贬后入录不按「无过」回补忠诚，且保留官身可起复（非削职为民）
  off.dismissedCooldown = off.dismissedCooldown ?? 4;
}

/** 清录：起补/改授/超额清退时调用，履历不动 */
export function clearDaizhi(off: Official): void {
  off.displacedFromOfficeId = undefined;
  off.displacedTurn = undefined;
  if (DAIZHI_TITLES.includes(off.honoraryTitle ?? '')) off.honoraryTitle = undefined;
  if (DAIZHI_TITLES.some((t) => off.officeLabel === `${t}（候缺）` || off.officeLabel === `${t}（贬后候缺）`)) {
    off.officeLabel = '待缺候补';
  }
}

/**
 * 超额清退排序：优先贬后降品待制（不看入录时间）；同类内按入录最久→品级最低→属性低
 * （文看治才 admin、武看武略 military）取首位清退。
 */
function daizhiRetireOrder(a: Official, b: Official, state: GameState): number {
  const da = isDemotedDaizhi(a) ? 0 : 1;
  const db = isDemotedDaizhi(b) ? 0 : 1;
  if (da !== db) return da - db;
  if ((a.displacedTurn ?? 0) !== (b.displacedTurn ?? 0)) {
    return (a.displacedTurn ?? 0) - (b.displacedTurn ?? 0);
  }
  const ga = daizhiEffectiveGrade(a, state) ?? 6;
  const gb = daizhiEffectiveGrade(b, state) ?? 6;
  if (ga !== gb) return gb - ga; // 品级数字大者（品级低）优先清退
  const statA = daizhiLineOf(a) === 'military' ? (a.military ?? 0) : (a.admin ?? 0);
  const statB = daizhiLineOf(b) === 'military' ? (b.military ?? 0) : (b.admin ?? 0);
  if (statA !== statB) return statA - statB; // 属性低者优先清退
  return a.name.localeCompare(b.name);
}

/**
 * 按录检查超额并清退 1 人（某录 > DAIZHI_CAP 时），返回被清退者。
 * 清退顺序见 daizhiRetireOrder；转普通候补、履历保留。
 */
export function enforceDaizhiCap(state: GameState, line: DaizhiLine): Official | undefined {
  const list = daizhiList(state, line);
  if (list.length <= DAIZHI_CAP) return undefined;
  const victim = [...list].sort((a, b) => daizhiRetireOrder(a, b, state))[0];
  if (!victim) return undefined;
  clearDaizhi(victim);
  victim.officeLabel = '待缺候补';
  return victim;
}

/** 兼容旧签名：遍历两录分别执行超额清退，返回清退者之一 */
export function retireOldestDaizhi(state: GameState): Official | undefined {
  return enforceDaizhiCap(state, 'civil') ?? enforceDaizhiCap(state, 'military');
}

/** 可起补的空缺：同级优先，附职位名与是否同级，供两院待制界面列出 */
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
    // 择阙四道关预筛（逐级擢升／出身文武分轨／祖制红线／派系锁）：杜绝越级二品空缺与「列得出、点了被打回」
    if (vacancyEligibility(state, off, oid)) return;
    const diff = fromW === undefined ? 99 : Math.abs(def.weight - fromW);
    out.push({ officeId: oid, label: def.name, sameTier: diff <= 4 });
  });
  // 道级空缺按待制文武分录：文隶翰林院列民政/监察，武隶武英院列防御/经略
  const line = daizhiLineOf(off);
  const daoKinds: Array<{ kind: string; label: (daoName: string, isFrontier: boolean) => string }> =
    line === 'military'
      ? [
          { kind: 'defense', label: (n) => `${n}防御使` },
          { kind: 'expedition', label: (n) => `${n}经略使` },
        ]
      : [
          { kind: 'civil', label: (n, f) => `${n}${f ? '安抚使' : '观察使'}` },
          { kind: 'censor', label: (n) => `${n}监察御史` },
        ];
  Object.values(state.daos).forEach((dao) => {
    for (const { kind, label } of daoKinds) {
      const oid = `dao:${dao.id}:${kind}`;
      const slot = state.localOffices[oid];
      if (!slot || slot.holderId) continue;
      if (vacancyEligibility(state, off, oid)) continue;
      out.push({
        officeId: oid,
        label: label(dao.name, dao.isFrontier),
        sameTier: fromId.startsWith('dao:') && fromId.split(':')[2] === kind,
      });
    }
  });
  return out.sort((a, b) => Number(b.sameTier) - Number(a.sameTier));
}
