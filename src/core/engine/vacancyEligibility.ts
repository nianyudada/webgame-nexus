/**
 * 择阙四道关单一真相源
 *
 * 背景：考课择阙、荐举候选池、廷推、待制起复、荫补特旨拔擢各自筛人
 * 口径分裂会出现「折上拟补却越级／文武串轨／触祖制红线」或「折上列出、准奏被打回」。
 * 本模块统一收口四道关，与任命链同口径：
 *   一、逐级擢升：晋职须落在下一迁窗口（含枢密使只收佥书、佥书收边境经略使或京畿防御使、
 *       边境防御使升经略使优先本道、本道无阙可跨道等专门阶梯）；同秩迁重、同级复职与降补不升品级，不受此限。
 *   二、出身与文武分轨：同知系文臣佐枢、武臣不改文资、文官不入武职、荫补天花板等统一判定。
 *   三、祖制红线：储君不任兵柄、禁军血亲、同知不得转武职、后族不得典兵、边镇兵权须勋贵等。
 *   四、派系锁与内廷限制。
 *
 * 纯判定：只读 state、不修改状态。返回中文拒绝缘由；null 表示合例。
 */
import type { CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES, FACTION_META } from '../data/staticData';
import { guardCommanderRestrictions, isClanKinOfficial, isForbiddenHeirAppointment } from './royalPeerageSystem';
import { isConsortClanMember } from './clanSystem';
import { isConsortBarredFromOffice, isFrontierCommandOffice } from './appointmentRedlines';
import { isMeritOrigin, originAppointmentCheck } from './officialOrigin';
import { isPastMandatoryRetirementAge } from './retirementRules';
import { DIRECT_APPOINT_OFFICE_IDS } from './directAppointmentOffices';
import { requiresTwoAppraisalsForPromotion } from './careerRoutes';
import {
  classifyMove,
  exceedsDemotionFloor,
  gradeOfOffice,
  hasGradeCredential,
  isDeputyShumishiTransferForbidden,
  isNextCareerStepOffice,
  type PromotionKind,
} from './promotionRules';

/** 候选「原职」：在任取 officeId，待制／候补取被顶替前原职，供逐级判定与品级比较共用。 */
export function careerOriginOfficeId(off: Pick<Official, 'officeId' | 'displacedFromOfficeId'>): string | null | undefined {
  return off.officeId || off.displacedFromOfficeId;
}

/**
 * 逐级升迁统一红线（纯判定、零 RNG）：
 * - 皇帝直授职（宗正寺卿、提举皇城司、殿前司、四宦官、观风参议）不走常规升迁阶梯，直接放行
 * - 贬后降品待制按「原品+降等」有效品级核验，不得直接按被顶替原职回弹或升迁
 * - 有现职或普通待制原职（含轮转互易「待调」取最近实任履历）者，凡品级上行必落于下一迁窗口
 * - 无现职且无原职的候补／致仕／贬官，授六品以上职须通过品级凭证，且入枢密使／佥书须具相应武官阶梯履历。
 */
export function progressivePromotionCheck(
  state: GameState,
  candidate: Official,
  officeId: string,
  opts?: { move?: PromotionKind; fromOfficeId?: string | null },
): string | null {
  if (DIRECT_APPOINT_OFFICE_IDS.has(officeId)) return null;

  // 贬后降品待制：先按降品后有效品级把关，避免 displacedFromOfficeId 绕过降等约束
  if (
    candidate.status === 'reserve' &&
    candidate.displacedFromOfficeId &&
    typeof candidate.demotedFromGrade === 'number' &&
    (candidate.demeritGradePenalty ?? 0) > 0
  ) {
    if (!hasGradeCredential(candidate, officeId, state)) {
      return '贬后降品待制，须依降后品级起授，不得越级';
    }
    return null;
  }

  let fromId = opts?.fromOfficeId !== undefined ? opts.fromOfficeId : careerOriginOfficeId(candidate);
  // 轮转互易中 prepareRotationGroup 会临时清空 officeId 并置 officeLabel='待调'，取最近一笔履历作原职
  if (!fromId && candidate.status === 'active' && candidate.officeLabel === '待调' && candidate.careerHistory?.length) {
    fromId = candidate.careerHistory[candidate.careerHistory.length - 1]?.officeId;
  }

  if (fromId) {
    const move: PromotionKind = opts?.move ?? classifyMove({ ...candidate, officeId: fromId } as Official, officeId, state);
    if (move === 'promotion' && !isNextCareerStepOffice(fromId, officeId, state)) {
      return '非下一迁之职，须逐级擢升';
    }
    // 监察序列未设从四品阶：按察御史晋升内地监察御史，硬性要求本任至少历经两次考课
    if (requiresTwoAppraisalsForPromotion(fromId, officeId, state)
        && (candidate.tenureAppraisalCount ?? 0) < 2) {
      return '按察御史须历两考，方可升任内地监察御史';
    }
    return null;
  }

  // 无现职、无待制原职的候补／致仕／贬谪官员：授六品以上职位须验履历品级与入枢阶梯
  const toGrade = gradeOfOffice(officeId, state);
  if (toGrade < 6) {
    if (!hasGradeCredential(candidate, officeId, state)) {
      return !(candidate.careerHistory?.length)
        ? '无实任履历，须自六品县职起授'
        : '品级资历未足，须逐级擢升';
    }
    const history = candidate.careerHistory ?? [];
    if (officeId === 'shumishi') {
      const hasQianshuOrHigher = history.some(
        (r) => r.officeId === 'shumishi' || r.officeId === 'shumi_qianshu' || r.officeId === 'ladder:qianshu',
      );
      if (!hasQianshuOrHigher) return '枢密使须曾任佥书枢密院事或枢密使，不得越级授任';
    } else if (officeId === 'shumi_qianshu') {
      const hasEligibleMilStep = history.some(
        (r) =>
          r.officeId === 'shumishi' ||
          r.officeId === 'shumi_qianshu' ||
          r.officeId === 'ladder:qianshu' ||
          r.officeId === 'ladder:expedition' ||
          r.officeId === 'ladder:defense_jingji' ||
          isNextCareerStepOffice(r.officeId, 'shumi_qianshu', state),
      );
      if (!hasEligibleMilStep) return '佥书枢密院事须历边境经略使或京畿防御使，不得越级授任';
    }
  }
  return null;
}

/**
 * 择阙四道关。move 可显式传入（与考课折面解释共用，避免漂移）
 * 缺省时按候选原职推算迁转性质，因此待制／候补亦以「被顶替前原职」为逐级起点
 * 同级复职、降补放行，越级擢升一律受下一迁窗口约束。
 */
export function vacancyEligibility(
  state: GameState,
  candidate: Official,
  officeId: string,
  opts?: { move?: PromotionKind; fromOfficeId?: string | null },
): string | null {
  // 〇、致仕年龄红线：已过本官阶必致年龄者不入候补池、不再起复补缺，
  // 杜绝「授任→跨年又按年龄必致→再入池」的空转（三公起复与战争豁免按原特例保留；
  // 两院待制按原官品级计致仕年岁，不因拟补职品级较低而失效）。
  if (candidate.status !== 'active' && isPastMandatoryRetirementAge(state, candidate, officeId)) {
    return '年岁已及致仕之限，不合起复补缺';
  }
  // 一、逐级擢升（覆盖在任、待调、待制、贬后待制与无现职候补／致仕）
  const progressBlock = progressivePromotionCheck(state, candidate, officeId, opts);
  if (progressBlock) return progressBlock;
  // 一之二、高品降补下限：有履历的在任者入拟补池不得降逾其最高履历两级（贬官／待制／致仕起复按各自特例）
  if (exceedsDemotionFloor(candidate, officeId, state)) {
    return '原品过高，降补不得逾其最高履历两级，须另择合例之职';
  }
  // 二、出身与文武分轨
  const origin = originAppointmentCheck(candidate, officeId, state);
  if (!origin.allowed) return '出身或文武资序不合此职铨选之制';
  // 三、祖制红线
  if (isForbiddenHeirAppointment(state, officeId, candidate)) return '祖制所格，储君不任任何官职';
  if (guardCommanderRestrictions(state, officeId, candidate)) return '禁军血亲祖制限制';
  if (isDeputyShumishiTransferForbidden(candidate, officeId, state)) return '同知系文臣佐枢，不得转武职';
  if (isConsortBarredFromOffice(state, officeId, isConsortClanMember(state, candidate))) return '后族不得典兵';
  const def = officeId in CENTRAL_OFFICES ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  if (isFrontierCommandOffice(state, officeId) && candidate.faction !== 'xungui'
      && !isClanKinOfficial(candidate) && !isMeritOrigin(candidate)) return '边镇兵权按制须勋贵出任';
  // 四、派系锁与内廷限制
  if (def?.lockedFaction && candidate.faction !== def.lockedFaction
      && !((isClanKinOfficial(candidate) || isMeritOrigin(candidate)) && def.lockedFaction === 'xungui')) {
    return `按制仅限${FACTION_META[def.lockedFaction].name}出任`;
  }
  if (candidate.faction === 'eunuch' && def?.lockedFaction !== 'eunuch') return '内廷不预外朝铨选';
  return null;
}
