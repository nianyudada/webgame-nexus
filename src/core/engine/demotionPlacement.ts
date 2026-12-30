/**
 * 贬官择阙（口径统一）：弹劾贬官 `punishOfficial('demote')` 与考课下下
 * `applyAppraisalConsequence('下下')` 共用本函数，杜绝两条链条各写一套降幅规则。
 *
 * 规则基线（用户拍板）：
 * - 贬官 = 降 1~2 级使用，从 `pendingVacancies` 找原职低 1~2 级的真实空阙直接降补、留官身
 *   无合例下位阙才清实职入候选池待复。
 * - 只有「削职为民」才写 `wasCommoner=true`、起复须自县职始；普通贬官不起用该限制。
 * - 排除县/三公/皇城司/内廷等专门通路与禁军祖制限制、不改传入 state。
 */
import { CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { gradeOfOffice } from './promotionRules';
import { guardCommanderRestrictions } from './royalPeerageSystem';
import { DIRECT_APPOINT_OFFICE_IDS } from './directAppointmentOffices';
import { isMilitaryOffice } from './promotionRules';

/** 贬官降补不碰的空阙 prefix（县级/三公/皇城司/内廷等专门通路） */
const DEMOTION_EXCLUDED_PREFIXES = ['county:', 'ct:', 'sangong:', 'chenghuangsi', 'palace:', 'eunuch:'];

/**
 * 找原职低 1~2 级的真实空阙。品级数字越大越低，故区间为 (originGrade, originGrade+2]。
 * 返回 null 表示无合例下位阙，调用方应清槽入候选池待复（而非自县职起复）。
 */
export function findDemotionVacancy(
  state: GameState,
  off: Official,
  originGrade: number,
  /**
   * 降幅上限（品级数字差）：默认 2（弹劾贬官降 1~2 级，沿用旧制）；
   * 考课下下「固定贬一级」传 1，仅找原职低一级的实阙。
   */
  maxStep = 2,
  /** 分轨校验基准职：有值时降补只取与其同文武轨的实阙，禁止跨文武轨补阙 */
  sameTrackAs?: string | null,
): string | null {
  const fromMilitary = sameTrackAs ? isMilitaryOffice(sameTrackAs, state) : undefined;
  for (const v of state.pendingVacancies ?? []) {
    if (DEMOTION_EXCLUDED_PREFIXES.some((p) => v.officeId.startsWith(p))) continue;
    if (fromMilitary !== undefined && isMilitaryOffice(v.officeId, state) !== fromMilitary) continue;
    // 修「二品官贬成太监/观风参议」：内廷近臣、观风参议、殿前司、宗正寺卿等皇帝直授职
    // 只由卷宗钦点/祖制安置，不进常规铨选；贬官同样不得降补入此列，否则二品长官降 1~2 级
    // 正好命中三品直授职，出现「贬为宦官/豪强代表」的荒诞结果。与考课择阙共用单一真相源。
    if (DIRECT_APPOINT_OFFICE_IDS.has(v.officeId)) continue;
    if ((state.appointedOfficesThisTurn ?? []).includes(v.officeId)) continue;
    const g = gradeOfOffice(v.officeId, state);
    if (g <= originGrade || g > originGrade + maxStep) continue;
    const isCentral = v.officeId in CENTRAL_OFFICES;
    const isLocal = Boolean(state.localOffices?.[v.officeId]);
    if (!isCentral && !isLocal) continue;
    // 派系锁职位（内侍锁宦官、观风锁豪强、边武锁勋贵等）即便未在直授表，也不作贬官择阙。
    if (isCentral && CENTRAL_OFFICES[v.officeId as CentralOfficeId]?.lockedFaction) continue;
    if (guardCommanderRestrictions(state, v.officeId, off)) continue;
    return v.officeId;
  }
  return null;
}
