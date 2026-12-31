/**
 * 考课后果
 *
 * 规则基线（用户拍板）：
 * - 考课折「依吏部考课照章施行」不再只是好感/忠诚文本，按 lastAppraisal 四等真正升降官。
 * - 升迁只走 pendingVacancies 里已登记的真实空阙（出缺驱动主线不变），不凭空造官位
 *   三公虚衔、皇城司、县级官仍走各自专门通路，本模块不碰。
 * - 下下不随「照章施行」自动贬官，削职与否由玩家在考课折上裁定
 *   另择「削职腾阙」才执行；照章只对下下申饬留任。
 * - 削职复用「清槽 + status=dismissed + 12 季冷却 + 出缺登记」的既有语义，非永不叙用。
 * - 本模块全部对传入 state 原地修改（调用方 resolveMemorial 已 clone），不二次 clone。
 */
import { AppraisalGrade, CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { tuituiOfficeLabel } from './courtNominationSystem';
import { getPostLocationLabel } from './officeLabel';
import { actingLabel, closeCareer, openCareer, registerVacancy } from './nominationSystem';
import { vacateCountySeat } from './countySeatSync';
import { isGuardBloodExemptFromDismissal } from './royalPeerageSystem';
import { isStationInWar } from './retirementRules';
import { gradeOfOffice } from './promotionRules';
import { isSameOfficeKindForTenure } from './careerRoutes';
import { getOfficialGrade, gradeToPinLabel } from './officialRelations';
import { diagnoseVacancyRejection, findAppraisalVacancy, grantAppraisalSalaryBonus, setAppraisalSalaryDelta } from './appraisalPlacement';
import { markDemotedDaizhi, daizhiLineOf, daizhiGradeEligible, enforceDaizhiCap, daizhiTitleForOffice } from './daizhiSystem';
import { findDemotionVacancy } from './demotionPlacement';
import { adjustRecommendationCredit, findRecommender } from './recommendationCredit';
import { COURTIER_OFFICE_IDS } from './directAppointmentOffices';

export function clearCurrentSlot(state: GameState, off: Official): void {
  if (!off.officeId) return;
  const oid = off.officeId;
  if (oid in state.centralOffices) {
    state.centralOffices[oid as CentralOfficeId].holderId = null;
    registerVacancy(state, oid, 'transfer');
  } else if (state.localOffices[oid]) {
    state.localOffices[oid].holderId = null;
    registerVacancy(state, oid, 'transfer');
  }
  // 县级官考课削职同步清平铺字段
  vacateCountySeat(state, off, 'dismissal');
  closeCareer(off, state.turn);
  off.officeId = null;
}

/**
 * 直授官考课「下下」分档处置（《官制总叙》）：
 * - 内廷四职（入内内侍省都知、宿卫太监、监军督公、巡察中使）：罢官出缺，君主另择宦官补授。
 * - 提举皇城司：罢官腾阙，君主于外戚内另择人选，无合格外戚时方许宗室递补。
 * - 殿前司都指挥使、宗正寺卿：不自动罢黜，君主视在世合格血亲／宗室储备定夺去留。
 * 均纯写字段、零 RNG 消费；仅对在任直授官生效，其余交既有贬谪链。
 */
function applyDirectAppointmentCensure(state: GameState, off: Official): AppraisalOutcome | null {
  const oid = off.officeId;
  if (!oid || !COURTIER_OFFICE_IDS.has(oid)) return null;
  if (oid === 'dianqiansi' || oid === 'zongzheng_qing') {
    return {
      kind: 'reprimanded',
      note: `考课下下：${off.name}以祖制专任，不自动罢黜，留任申饬，由陛下视在世合格${oid === 'dianqiansi' ? '血亲' : '宗室'}储备定夺去留。`,
    };
  }
  const vacated = oid;
  clearCurrentSlot(state, off);
  if (oid === 'chenghuangsi' && state.intelligence) state.intelligence.chiefId = undefined;
  off.status = 'dismissed';
  off.officeLabel = '考课下下·罢官出缺';
  off.appraisalSettledTurn = state.turn;
  off.appraisalPending = undefined;
  const note = oid === 'chenghuangsi'
    ? `考课下下：${off.name}罢提举皇城司之职腾阙，由陛下于外戚内另择人选补授，无合格外戚时方许宗室递补。`
    : `考课下下：${off.name}罢内廷之职出缺，由陛下另择宦官补授。`;
  return { kind: 'dismissed', officeId: vacated, note };
}

/**
 * 中下申斥：只减俸两成（本届有效、下届重算），不再降个人品级；
 * 废除旧「降等留任累计至多二等」口径，旧档存量 demeritGradePenalty 只读兼容。
 */
function applyDemeritGrade(off: Official): string {
  setAppraisalSalaryDelta(off, -1);
  off.appraisalPending = undefined; // 方案B：本届中下，旧待擢资格失效
  return '申斥、俸禄减两成';
}

/**
 * 下下照章后果：与弹劾贬官同制——降 1~2 级使用，留官身
 * 无合例下位阙才清实职入候选池待复。只有「削职为民」才写 wasCommoner、自县职起复。
 * 战地任所与宗室世掌禁军者按既有祖制免议，留任申饬。
 * appraisalSettledTurn 防止同届跨折（优叙折先贬、劾处折再处置）重复落实。
 */
function degradeToCountyReserve(state: GameState, off: Official): AppraisalOutcome {
  if (off.appraisalSettledTurn === state.turn) {
    return { kind: 'unchanged', note: `考课下下：${off.name}本届黜陟已随优叙折同届落实，不再重复议处。` };
  }
  off.appraisalSettledTurn = state.turn;
  off.appraisalPending = undefined;
  off.loyalty = Math.max(0, off.loyalty - 6);
  off.prestige = Math.max(0, off.prestige - 4);
  if (isGuardBloodExemptFromDismissal(state, off)) {
    return {
      kind: 'reprimanded',
      note: `考课下下：${off.name}以宗室血亲世掌禁军，按祖制免贬议、留任申饬。`,
    };
  }
  if (isStationInWar(state, off)) {
    return {
      kind: 'reprimanded',
      note: `考课下下：${off.name}现任战地，暂缓贬议、留任申饬。`,
    };
  }
  const originGrade = off.officeId ? gradeOfOffice(off.officeId, state) : 6;
  // 考课下下固定贬官一级（弹劾贬官仍降 1~2 级，两条链各守其制）
  const demoteTarget = off.officeId ? findDemotionVacancy(state, off, originGrade, 1) : null;
  const vacated = off.officeId ?? undefined;
  clearCurrentSlot(state, off);
  off.demotedFromGrade = originGrade;
  off.dismissedCooldown = 4;
  if (demoteTarget) {
    const dLabel = tuituiOfficeLabel(state, demoteTarget);
    const demoteGradeLabel = gradeToPinLabel(gradeOfOffice(demoteTarget, state));
    off.officeId = demoteTarget;
    off.officeLabel = dLabel;
    off.status = 'active';
    if (demoteTarget in CENTRAL_OFFICES) state.centralOffices[demoteTarget as CentralOfficeId].holderId = off.id;
    else if (state.localOffices[demoteTarget]) state.localOffices[demoteTarget].holderId = off.id;
    openCareer(off, demoteTarget, dLabel, state.turn);
    state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== demoteTarget);
    if (!(state.appointedOfficesThisTurn ?? []).includes(demoteTarget)) {
      state.appointedOfficesThisTurn = [...(state.appointedOfficesThisTurn ?? []), demoteTarget];
    }
    return {
      kind: 'demoted',
      officeId: vacated,
      note: `考课下下：${off.name}自${gradeToPinLabel(originGrade)}降补${dLabel}（${demoteGradeLabel}），留官身以观后效；削职为民仍候圣裁。`,
    };
  }
  // 原任至少从四品、无合例下位阙者，降一等入对应院待制录（名实相符：降品而非留在原品候补）。
  // 复用 demotedFromGrade（原品）与 demeritGradePenalty（降等），零新字段。
  if (daizhiGradeEligible(originGrade) && off.faction !== 'eunuch' && vacated) {
    markDemotedDaizhi(off, vacated, originGrade, state.turn);
    enforceDaizhiCap(state, daizhiLineOf(off));
    const title = daizhiTitleForOffice(vacated);
    return {
      kind: 'demoted',
      officeId: vacated,
      note: `考课下下：${off.name}自${gradeToPinLabel(originGrade)}降一等，无合例下位阙，入${title}录候缺（品级随降后计，非削职）；削职为民仍候圣裁。`,
    };
  }
  off.status = 'demoted';
  off.officeLabel = '考课下下·贬谪待复';
  // 普通贬官不写 wasCommoner/degradedUntilTurn，起复不受「自县职始」限制。
  return {
    kind: 'demoted',
    officeId: vacated,
    note: `考课下下：${off.name}解任外放，无合例下位阙，入候选池待复（非削职，起复不必自县职始）；削职为民仍候圣裁。`,
  };
}

export interface AppraisalOutcome {
  kind: 'promoted' | 'demoted' | 'dismissed' | 'reprimanded' | 'unchanged';
  officeId?: string;
  note: string;
}

/**
 * 依考课四等落实升降。只改传入 state，不返回新对象。
 */
export function applyAppraisalConsequence(
  state: GameState,
  officialId: string,
  grade: AppraisalGrade,
  /**
   * 本届考课已判定「无合例空阙」者（上级无阙且皆在中及以上、无人被贬腾位）
   * 照章施行时不再二次择阙——否则详审开关把本无阙者放进折上会让铨选结果随开关漂移。
   * 本届下下腾出的原职已在预判阶段计入「预期可用阙」，有阙者自带 vacancyOfficeId，不受此旗影响。
   */
  skipPromotion = false,
): AppraisalOutcome {
  const off = state.officials[officialId];
  if (!off || off.status === 'dead') return { kind: 'unchanged', note: '考课对象已不在册，照章施行作罢。' };

  if (grade === '上上' || grade === '上中') {
    const pick = skipPromotion ? null : findAppraisalVacancy(state, grade, off);
    if (pick) {
      const target = pick.officeId;
      const isCentral = target in CENTRAL_OFFICES;
      // 统一走官职显示名工具，避免内部 ID 泄漏；关口跨级加「权」字
      const baseLabel = tuituiOfficeLabel(state, target);
      const label = pick.acting ? actingLabel(baseLabel) : baseLabel;
      const fromGrade = getOfficialGrade(off, state);
      const toGrade = gradeOfOffice(target, state);
      // 同秩迁重：品级照旧、任地由轻移重。存原任 officeId 供任地标签派生与届数判定（清槽前）。
      const fromOfficeId = off.officeId;
      const fromPostLabel = getPostLocationLabel(state, off.officeId);
      const toPostLabel = getPostLocationLabel(state, target);
      if (pick.acting && (off.salaryBonusTimes ?? 0) > 0) {
        // 关口跨级先加「权」过渡，此前积攒的加俸额度保留待转正后结算
      }
      clearCurrentSlot(state, off);
      off.officeId = target;
      off.status = 'active';
      // 本任考课届数按官职计：同官职换任地续算不清零，离任该官职才清零
      if (!isSameOfficeKindForTenure(fromOfficeId, target, state)) off.tenureAppraisalCount = 0;
      // 已实授则不再待擢
      off.appraisalPending = undefined;
      // 优等擢补同时复一等（中下累计的降等逐次抵消）
      if ((off.demeritGradePenalty ?? 0) > 0) off.demeritGradePenalty = (off.demeritGradePenalty ?? 0) - 1;
      off.officeLabel = label;
      off.prestige = Math.min(100, off.prestige + 8);
      off.loyalty = Math.min(100, off.loyalty + 5);
      // 加俸次数带入新任（不因迁转而清零）；槽位权署标记与履历、官名一致写入
      if (isCentral) {
        state.centralOffices[target as CentralOfficeId].holderId = off.id;
        state.centralOffices[target as CentralOfficeId].acting = pick.acting || undefined;
      } else if (state.localOffices[target]) {
        state.localOffices[target].holderId = off.id;
        state.localOffices[target].acting = pick.acting || undefined;
      }
      openCareer(off, target, label, state.turn, pick.acting);
      // 所荐官员考课优等获擢，举主信用 +1（只写后台信用，定性文案不露数值）。
      adjustRecommendationCredit(state, findRecommender(state, off)?.id, 1, '所荐考课优等获擢');
      state.pendingVacancies = (state.pendingVacancies ?? []).filter((v) => v.officeId !== target);
      if (!(state.appointedOfficesThisTurn ?? []).includes(target)) {
        state.appointedOfficesThisTurn = [...(state.appointedOfficesThisTurn ?? []), target];
      }
      const relocation = fromPostLabel && toPostLabel && fromPostLabel !== toPostLabel
        ? `（${fromPostLabel}→${toPostLabel}，品级照旧）` : '（品级照旧，任地更重）';
      const what = pick.kind === 'promotion'
        ? `自${gradeToPinLabel(fromGrade)}擢入${gradeToPinLabel(toGrade)}` : `同秩迁重${relocation}`;
      return {
        kind: 'promoted',
        officeId: target,
        note: `吏部考课${grade}：${off.name}${what}补${label}空阙${pick.acting ? '（资序未足，暂加「权」字署理，俟考课上中、上上转正）' : ''}，履历续入新任。`,
      };
    }
    // 无空阙：保留原职。此分支仅旧档无 appraisalDecisions 快照时兜底，
    // 沿用旧档加俸口径（上上按次加俸、至多两次并记名待擢；上中不加俸）；
    // 现行考课一律走规划态 appraisalSalaryDelta（上上两成、上中一成、废除累计封顶）。
    const bonused = grade === '上上' ? grantAppraisalSalaryBonus(off) : false;
    off.prestige = Math.min(100, off.prestige + 4);
    off.loyalty = Math.min(100, off.loyalty + 3);
    // 记名待擢落库——日后有阙时铨选（荐举折/廷推/考课补阙）优先；实授后清除。
    off.appraisalPending = grade;
    const bonusNote = bonused
      ? `，特加俸${((off.salaryBonusTimes ?? 0) * 20)}%以奖其绩（有阙优先擢用）` : '';
    // 折上直接说明「有阙却补不上」的缘由，避免玩家误以为漏补。
    const vacancyCount = (state.pendingVacancies ?? []).length;
    const rejections = diagnoseVacancyRejection(state, off, grade);
    const diagnosis = vacancyCount === 0
      ? '（朝中并无登记空阙）'
      : rejections.length
        ? `（现有空阙 ${vacancyCount} 处：${rejections.join('；')}）`
        : '（空阙已由本届他途占用）';
    return {
      kind: 'unchanged',
      note: `吏部考课${grade}：${off.name}绩优，朝无相应空阙${diagnosis}，记名待擢、暂仍原任${bonusNote}。`,
    };
  }

  if (grade === '下下') {
    // 直授官按《官制总叙》分档处置（内廷/皇城司罢官出缺、殿前司/宗正寺卿不自动罢黜），
    // 优先于常规「降补/入候选池」路径。
    const directOutcome = applyDirectAppointmentCensure(state, off);
    if (directOutcome) return directOutcome;
    // 照章降一二级实职留用，无下位阙则入候选池待复；口径与弹劾贬官一致，削职仍候圣裁。
    return degradeToCountyReserve(state, off);
  }

  // 中：无迁转资格，原地留任，不加俸亦不申饬。
  // 方案B：本届中即撤销旧待擢，避免上届优等压本届考等。
  if (grade === '中') {
    off.appraisalPending = undefined;
    return { kind: 'unchanged', note: `吏部考课中：${off.name}循职留任，无可议迁转。` };
  }

  // 中下：降等留任——原职不动，品级俸禄降一等、清考课优先资格。
  off.loyalty = Math.max(0, off.loyalty - 4);
  off.prestige = Math.max(0, off.prestige - 2);
  const demerit = applyDemeritGrade(off);
  return { kind: 'reprimanded', note: `吏部考课中下：${off.name}留任原职，${demerit}，以观后效。` };
}

/**
 * 后台静默处置：仅旧档无 appraisalDecisions 快照时不进奏折的人在此落实后果。
 * - 上上无阙：沿用旧档按次加俸（至多两次）+ 恩眷，绝不在此择阙（避免与预留阙冲突）；
 *   现行考课统一走规划态 appraisalSalaryDelta，废除累计封顶。
 * - 上中无阙/中：只记考等，原地留任。
 * - 中下：申饬留任（-忠诚/-声望），清单入台账。
 */
export function applySilentAppraisalConsequence(
  state: GameState,
  officialId: string,
  grade: AppraisalGrade,
): AppraisalOutcome {
  const off = state.officials[officialId];
  if (!off || off.status === 'dead') return { kind: 'unchanged', note: '考课对象已不在册，静默处置作罢。' };
  if (grade === '上上') {
    const bonused = grantAppraisalSalaryBonus(off);
    off.prestige = Math.min(100, off.prestige + 4);
    off.loyalty = Math.min(100, off.loyalty + 3);
    off.appraisalPending = '上上'; // v2.3.3：记名待擢落库
    // 静默处置同样给出诊断，口径与折上分支一致。
    const vacancyCount = (state.pendingVacancies ?? []).length;
    const rejections = diagnoseVacancyRejection(state, off, grade);
    const diagnosis = vacancyCount === 0
      ? '（朝中并无登记空阙）'
      : rejections.length
        ? `（现有空阙 ${vacancyCount} 处：${rejections.join('；')}）`
        : '（空阙已由本届他途占用）';
    return {
      kind: 'unchanged',
      note: `吏部考课上上：${off.name}绩优，朝无相应空阙${diagnosis}，记名待擢、暂仍原任${bonused ? `，特加俸${(off.salaryBonusTimes ?? 0) * 20}%以奖其绩` : ''}。`,
    };
  }
  if (grade === '上中' || grade === '中') {
    // 仅上中记名待擢；本届中即清待擢
    off.appraisalPending = grade === '上中' ? '上中' : undefined;
    return { kind: 'unchanged', note: `吏部考课${grade}：${off.name}循职留任，后效可期。` };
  }
  if (grade === '下下') {
    return degradeToCountyReserve(state, off);
  }
  // 中下：后台静默同样降等留任（原职不动、品级俸禄降一等、清优先资格）。
  off.loyalty = Math.max(0, off.loyalty - 4);
  off.prestige = Math.max(0, off.prestige - 2);
  const demerit = applyDemeritGrade(off);
  return { kind: 'reprimanded', note: `吏部考课中下：${off.name}留任原职，${demerit}，以观后效。` };
}

/**
 * 玩家在考课折亲择「削职腾阙」时，对下下官员削职为民。
 * 与 punishOfficial 的 'dismiss' 同语义（12 季后转 reserve 可复起），但不 clone state、
 * 不掷骰；清出的实职登记入 pendingVacancies，供同折「先罢后擢」的优等补阙。
 */
export function dismissAppraisalOfficial(state: GameState, officialId: string): AppraisalOutcome {
  const off = state.officials[officialId];
  // 优叙折先批时下下官可能已照章降补（status='demoted'），此处仍可追加削职为民。
  if (!off || off.status === 'dead' || off.status === 'dismissed') {
    return { kind: 'unchanged', note: `考课削职对象${off?.name ?? '（已除册）'}已削职或不在册，不再重复削职。` };
  }
  // 直授官按《官制总叙》分档处置，不落「削职为民、自县职起复」常规链
  const directOutcome = applyDirectAppointmentCensure(state, off);
  if (directOutcome) return directOutcome;
  // 方案 A：宗室血亲掌殿前司，祖制硬性免削议（与战地免议同口径）
  if (isGuardBloodExemptFromDismissal(state, off)) {
    return {
      kind: 'unchanged',
      note: `考课下下：${off.name}以宗室血亲世掌皇城禁军，按祖制免削议、留任申饬。`,
    };
  }
  off.appraisalSettledTurn = state.turn;
  off.appraisalPending = undefined;
  const vacated = off.officeId ?? undefined;
  clearCurrentSlot(state, off);
  off.status = 'dismissed';
  off.dismissedCooldown = 12;
  off.officeLabel = '考课下下·削职为民';
  // 唯削职为民才写「自县职起复」标记，普通贬官不写（与弹劾贬官口径一致）
  off.wasCommoner = true;
  off.prestige = Math.max(0, off.prestige - 20);
  const fac = state.factions[off.faction];
  if (fac) {
    fac.favor = Math.max(0, fac.favor - 8);
    fac.eventModifier -= 5;
  }
  return {
    kind: 'dismissed',
    officeId: vacated,
    note: `考课下下：${off.name}削职为民、勒令回籍，十二季后候选复起，起复须自县职始。`,
  };
}
