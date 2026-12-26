/**
 * 择阙四道关单一真相源（2026-12-26）
 *
 * 背景：考课择阙、荐举候选池、廷推、待制起复、荫补特旨拔擢各自筛人，
 * 口径分裂会出现「折上拟补却越级／文武串轨／触祖制红线」或「折上列出、准奏被打回」。
 * 本模块统一收口四道关，与任命链同口径：
 *   一、逐级擢升：晋职须落在下一迁窗口（含枢密使只收佥书、佥书收边境经略使或京畿防御使、
 *       边境防御使升本道经略使副手转正等专门阶梯）；同秩迁重、同级复职与降补不升品级，不受此限。
 *   二、出身与文武分轨：同知系文臣佐枢、武臣不改文资、文官不入武职、荫补天花板等统一判定。
 *   三、祖制红线：储君不任兵柄、禁军血亲、同知不得转武职、后族不得典兵、边镇兵权须勋贵等。
 *   四、派系锁与内廷限制。
 *
 * 纯判定：只读 state、不修改状态、不消费 RNG。返回中文拒绝缘由；null 表示合例。
 */
import type { CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES, FACTION_META } from '../data/staticData';
import { guardCommanderRestrictions, isClanKinOfficial, isForbiddenHeirAppointment } from './royalPeerageSystem';
import { isConsortClanMember } from './clanSystem';
import { isConsortBarredFromOffice, isFrontierCommandOffice } from './appointmentRedlines';
import { originAppointmentCheck } from './officialOrigin';
import { classifyMove, isDeputyShumishiTransferForbidden, isNextCareerStepOffice, type PromotionKind } from './promotionRules';

/** 候选「原职」：在任取 officeId，待制／候补取被顶替前原职，供逐级判定与品级比较共用。 */
export function careerOriginOfficeId(off: Pick<Official, 'officeId' | 'displacedFromOfficeId'>): string | null | undefined {
  return off.officeId || off.displacedFromOfficeId;
}

/**
 * 择阙四道关。move 可显式传入（与考课折面解释共用，避免漂移）；
 * 缺省时按候选原职推算迁转性质，因此待制／候补亦以「被顶替前原职」为逐级起点，
 * 同级复职、降补放行，越级擢升一律受下一迁窗口约束。
 */
export function vacancyEligibility(
  state: GameState,
  candidate: Official,
  officeId: string,
  opts?: { move?: PromotionKind; fromOfficeId?: string | null },
): string | null {
  const fromId = opts?.fromOfficeId !== undefined ? opts.fromOfficeId : careerOriginOfficeId(candidate);
  const move: PromotionKind = opts?.move
    ?? (fromId ? classifyMove({ ...candidate, officeId: fromId } as Official, officeId, state) : 'promotion');
  // 一、逐级擢升
  if (move === 'promotion' && fromId && !isNextCareerStepOffice(fromId, officeId, state)) {
    return '非下一迁之职，须逐级擢升';
  }
  // 二、出身与文武分轨
  const origin = originAppointmentCheck(candidate, officeId, state);
  if (!origin.allowed) return '出身或文武资序不合此职铨选之制';
  // 三、祖制红线
  if (isForbiddenHeirAppointment(state, officeId, candidate)) return '祖制所格，储君不任兵柄之职';
  if (guardCommanderRestrictions(state, officeId, candidate)) return '禁军血亲祖制限制';
  if (isDeputyShumishiTransferForbidden(candidate, officeId, state)) return '同知系文臣佐枢，不得转武职';
  if (isConsortBarredFromOffice(state, officeId, isConsortClanMember(state, candidate))) return '后族不得典兵';
  const def = officeId in CENTRAL_OFFICES ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  if (isFrontierCommandOffice(state, officeId) && candidate.faction !== 'xungui'
      && !isClanKinOfficial(candidate)) return '边镇兵权按制须勋贵出任';
  // 四、派系锁与内廷限制
  if (def?.lockedFaction && candidate.faction !== def.lockedFaction
      && !(isClanKinOfficial(candidate) && def.lockedFaction === 'xungui')) {
    return `按制仅限${FACTION_META[def.lockedFaction].name}出任`;
  }
  if (candidate.faction === 'eunuch' && def?.lockedFaction !== 'eunuch') return '内廷不预外朝铨选';
  return null;
}
