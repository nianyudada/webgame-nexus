/**
 * v2.6 第13批：官员「出身身份」与出身铨选资格单一真相源。
 *
 * 出身在入仕时即固定，玩家授官只是从候选池挑选，不改变出身。
 * 纯派生自 entryPath + kejuTier + faction + 已有经历字段，不新增 RNG，旧档自动兼容。
 *
 * 出身层级：
 *  - 翰林：科举一甲（翰林院翰林），免教习，优先正授知县或留翰林院；
 *  - 庶吉士：科举二三甲（翰林院庶吉士），二甲教习一次、三甲两次，散馆后正授知县；
 *  - 荫补：荫补/宗室授爵（含原「举荐」兜底入仕者），可正授知县但有官职上限；
 *  - 军功：三军战功入仕的武官，配 meritTier 首功/次功/积功；
 *  - 吏员：吏员迁转分两轨——文吏（县署）只可权署知县、武吏（武英院）只可权署初级武职；考课合格后转正入常格；
 *  - 内廷：宦官，独立序列，不走外朝铨选；
 *  - 举荐：仅枚举保留供旧档读取；新口径统一归入荫补或军功，不再作为入仕来源。
 *
 * 注意：特简是「从候选池简授」的任命渠道，不是出身；此处不设特简身份。
 */
import type { CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { gradeOfOffice, hasGradeCredential } from './promotionRules';
import { gradeToPinLabel } from './officialRelations';

export type OfficialOrigin = '翰林' | '庶吉士' | '武科' | '荫补' | '军功' | '吏员' | '内廷' | '举荐';

export function officialOrigin(off: Pick<Official, 'faction' | 'entryPath' | 'kejuTier' | 'military' | 'wukeTier'>): OfficialOrigin {
  if (off.faction === 'eunuch' || off.entryPath === '内廷选入') return '内廷';
  // v2.9：武科举人以 wukeTier 标记（与文科举同用 entryPath='科举'），优先识别为武科、走武轨
  if (off.wukeTier) return '武科';
  if (off.entryPath === '科举') return off.kejuTier === '一甲' ? '翰林' : '庶吉士';
  if (off.entryPath === '军功') return '军功';
  if (off.entryPath === '荫补' || off.entryPath === '宗室授爵') return '荫补';
  if (off.entryPath === '吏员迁转') return '吏员';
  // 旧档兜底：举荐只是授官动作，旧版以此入池者归根结底归入荫补；
  // 其中武功显著者按军功轨处理，避免文武分轨误伤存量武候补。
  if (off.entryPath === '举荐') return (off.military ?? 0) >= 55 ? '军功' : '荫补';
  return '举荐';
}

/** 吏员迁转分轨：显式 clerkTrack 优先；旧档按 military≥55 兜底推为武吏，与武荫补口径一致。 */
export function clerkTrackOf(off: Pick<Official, 'military' | 'clerkTrack'>): '文' | '武' {
  return off.clerkTrack ?? ((off.military ?? 0) >= 55 ? '武' : '文');
}

/** 玩家可见的出身称谓（不暴露内部字段） */
export function originLabel(off: Pick<Official, 'faction' | 'entryPath' | 'kejuTier' | 'military' | 'clerkTrack' | 'wukeTier'> & { id?: string; royalMemberId?: string; kinClass?: Official['kinClass'] }): string {
  // v2.7 第17批：皇室宗亲非臣僚，不写荫补/科举等出身，只标身份（不改 officialOrigin 内部归类，避免牵动铨选）。
  if (off.kinClass === 'blood') return '皇室宗亲';
  if (off.kinClass === 'consort') return '外戚';
  // v0.35：「宗室远支」是身份（kinClass）而非入仕途径；入仕途径按实——直授官记「宗室授爵」，自行应举者按科举出身记
  if (off.entryPath === '宗室授爵') return '宗室授爵';
  if (off.kinClass !== 'clan' && (off.royalMemberId || off.id === 'off_royal_brother')) return '皇室宗亲';
  const origin = officialOrigin(off);
  switch (origin) {
    case '翰林': return '翰林院翰林出身';
    // v2.9：武科一甲「武英院翊麾郞」、二三甲「武英院宣节郞」，对齐文科翰林/庶吉士；
    // 称谓本身已含甲第，originDetailLabel 不再另缀「（武科X甲）」。
    case '武科': return off.wukeTier === '一甲' ? '武英院翊麾郞出身' : '武英院宣节郞出身';
    case '庶吉士': return '翰林院庶吉士出身';
    case '荫补': return '荫补出身';
    case '军功': return '军功出身';
    case '吏员': return clerkTrackOf(off) === '武' ? '武英院吏员出身' : '县署吏员出身';
    case '内廷': return '内廷出身';
    default: return '举荐出身';
  }
}

/** 军功候选在展示层保留的功绩档位后缀；旧档无固化档位时不显示，由滚动榜派生。 */
export function originDetailLabel(off: Pick<Official, 'faction' | 'entryPath' | 'kejuTier' | 'military' | 'meritTier' | 'clerkTrack' | 'wukeTier'> & { id?: string; royalMemberId?: string; kinClass?: Official['kinClass'] }): string {
  if (off.kinClass === 'blood') return '皇室宗亲';
  if (off.kinClass === 'consort') return '外戚';
  const base = originLabel(off);
  // v2.9：武科称谓（翊麾郞/宣节郞）已按甲第区分，不再另缀甲第，避免与军功后缀口径冲突。
  return off.entryPath === '军功' && off.meritTier ? `${base}（${off.meritTier}）` : base;
}

/** v2.7 第14批：三军战功功绩档→候补品级（与展示档位标签同源，避免旧档滚动派生时错配）。 */
export function meritTierPinLabel(tier?: '首功' | '次功' | '积功'): string {
  if (tier === '首功') return '秩同从六品';
  if (tier === '次功') return '秩同正七品';
  return '秩同从七品'; // 积功 / 旧档无固化档位
}

/**
 * v2.7 第14批：无实职候补/待诏/待复者的玩家可见品级（「秩同X品」）。
 * 场景：卷宗与三个候补名录对无 officeId 的候补改用本函数，避免 classify 兜底误显「正三品」。
 * 判定顺序：
 *  - 待制（displacedFromOfficeId）：原任官品级；
 *  - 贬谪待复（status='demoted'）：贬后品级＝原品降一等（demotedFromGrade+1，封顶六级）；
 *  - 科举一甲/二甲/三甲：从六品/正七品/从七品；
 *  - 三军战功首功/次功/积功：从六品/正七品/从七品；
 *  - 荫补：从七品；吏员：正八品。
 * 有实职（officeId 非空）者返回空串，由 getOfficialPinLabel 按实职派生。纯只读、零 rng。
 */
export function getCandidatePinLabel(off: Official, state: GameState): string {
  if (off.officeId) return '';
  // 待制：原任品级；贬后入录者按原品降一等显示（三品贬四品待制显示「秩同正四品」）
  if (off.displacedFromOfficeId) {
    const base = gradeOfOffice(off.displacedFromOfficeId, state);
    const effective = (off.status === 'reserve' && typeof off.demotedFromGrade === 'number'
      && (off.demeritGradePenalty ?? 0) > 0)
      ? base + (off.demeritGradePenalty ?? 0)
      : base;
    return `秩同${gradeToPinLabel(effective)}`;
  }
  // 贬谪待复：贬后品级（原品降一等，数字越大越低，封顶六级）
  if (off.status === 'demoted' && typeof off.demotedFromGrade === 'number') {
    return `秩同${gradeToPinLabel(Math.min(6, off.demotedFromGrade + 1))}`;
  }
  const origin = officialOrigin(off);
  if (origin === '翰林') return '秩同从六品';
  // v2.9 武科三甲与文举同秩：从六/正七/从七
  if (origin === '武科') {
    if (off.wukeTier === '一甲') return '秩同从六品';
    if (off.wukeTier === '二甲') return '秩同正七品';
    return '秩同从七品';
  }
  if (origin === '庶吉士') {
    if (off.kejuTier === '二甲') return '秩同正七品';
    return '秩同从七品'; // 三甲；旧档无甲第按三甲从严
  }
  if (origin === '军功') {
    return meritTierPinLabel(off.meritTier);
  }
  if (origin === '荫补') return '秩同从七品';
  if (origin === '吏员') return '秩同正八品';
  return '';
}

/** 庶吉士散馆所需教习次数：一甲免、二甲一次、三甲两次；旧档无甲第按两次从严。 */
export function teachingRequiredFor(off: Pick<Official, 'entryPath' | 'kejuTier'>): 0 | 1 | 2 {
  if (off.entryPath !== '科举') return 0;
  if (off.kejuTier === '一甲') return 0;
  if (off.kejuTier === '二甲') return 1;
  return 2;
}

/** 是否已满足散馆教习（一甲与荫补等出身恒满足） */
export function hasCompletedTeaching(off: Pick<Official, 'entryPath' | 'kejuTier' | 'hanlinTeachCount'>): boolean {
  return (off.hanlinTeachCount ?? 0) >= teachingRequiredFor(off);
}

export type MagistrateMode = 'forbidden' | 'waiting' | 'teaching' | 'direct' | 'acting';

/** 知县席位的出身口径：翰林/散馆庶吉士/荫补正授；吏员权署；军功与内廷不补文县。 */
export function magistrateModeFor(
  off: Pick<Official, 'faction' | 'entryPath' | 'kejuTier' | 'military' | 'hanlinWaiting' | 'hanlinTeachCount' | 'clerkTrack' | 'convertedFromClerk' | 'kinClass'>,
): MagistrateMode {
  const origin = officialOrigin(off);
  // 皇权势力：血亲与旧档 imperial 亲信不任文县；远支/外戚按正常出身口径参选
  if (off.faction === 'eunuch' || (off.faction === 'imperial' && (!off.kinClass || off.kinClass === 'blood'))) return 'forbidden';
  if (origin === '翰林' || origin === '荫补') return 'direct';
  if (origin === '庶吉士') {
    if (off.hanlinWaiting) return 'waiting';
    return hasCompletedTeaching(off) ? 'direct' : 'teaching';
  }
  // v2.6 第14批：文吏权署知县，转正后按常格正授；武吏（武英院）不补文县，只走武职序列。
  if (origin === '吏员') {
    if (clerkTrackOf(off) === '武') return 'forbidden';
    return off.convertedFromClerk ? 'direct' : 'acting';
  }
  return 'forbidden';
}

/**
 * 是否文职正途出身（可正授知县）：翰林、散馆庶吉士、荫补（特例）。
 * 吏员虽不能正授，仍以「权署」入县席候选，故单独由 magistrateModeFor 处理。
 */
export function canBeMagistrateByOrigin(
  off: Pick<Official, 'faction' | 'entryPath' | 'kejuTier' | 'military' | 'hanlinWaiting' | 'hanlinTeachCount' | 'clerkTrack' | 'convertedFromClerk' | 'kinClass'>,
): boolean {
  return magistrateModeFor(off) === 'direct';
}

/** 目标是否武职轨。同知枢密院事虽标军籍，实为文臣佐枢，按文轨处理。 */
export function isMilitaryTrackOffice(officeId: string): boolean {
  if (officeId === 'shumi_fushi') return false;
  const def = officeId in CENTRAL_OFFICES
    ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  if (def?.isMilitary || def?.isFrontierMilitary) return true;
  return /^county:[^:]+:marshal$/.test(officeId)
    || /^pf:[^:]+:mil$/.test(officeId)
    || /^dao:[^:]+:(defense|expedition)$/.test(officeId);
}

function isCentralCivilOffice(officeId: string): boolean {
  if (!(officeId in CENTRAL_OFFICES)) return false;
  if (officeId === 'shumi_fushi') return true;
  return !isMilitaryTrackOffice(officeId);
}

/**
 * 初级武职席位：县尉、寨主/堡监押、府州军武职。
 * 武英院吏员只可权署此类；中央武职（含禁军殿前司）、道级经略/防御、内廷一律不在其列。
 */
function isJuniorMilitarySeat(officeId: string, countySeatIsMartial: boolean): boolean {
  if (officeId in CENTRAL_OFFICES) return false;
  if (/^dao:[^:]+:(defense|expedition)$/.test(officeId)) return false;
  if (/^county:[^:]+:marshal$/.test(officeId)) return true;
  if (/^pf:[^:]+:mil$/.test(officeId)) return true;
  return countySeatIsMartial;
}

export interface OriginAppointmentCheck {
  allowed: boolean;
  /** 因条件未足而借用「权」字暂署（不含硬门槛禁止） */
  acting: boolean;
  reason?: string;
}

const ALLOWED: OriginAppointmentCheck = { allowed: true, acting: false };
const ACTING = (reason: string): OriginAppointmentCheck => ({ allowed: true, acting: true, reason });

/**
 * 出身铨选硬门槛与权字判定。硬门槛只在这里集中表达，候选池与任命链共用。
 * 文荫补升中央官、武荫补越府州军、文武互串均为硬禁；
 * 只有「有阙而资历/出身次序不足」才标权署，不绕过硬禁。
 */
export function originAppointmentCheck(
  off: Official,
  officeId: string,
  state: GameState,
  opts?: { specialPromotion?: boolean; isCountySeat?: boolean },
): OriginAppointmentCheck {
  const origin = officialOrigin(off);
  // 寨主/堡监押虽用 county:id 槽位（非 :marshal），实为武职，须按武轨判定。
  const countyMatch = /^county:([^:]+)/.exec(officeId);
  const countySeatIsMartial = Boolean(countyMatch && state.counties[countyMatch[1]]?.type !== '县');
  const isMil = isMilitaryTrackOffice(officeId) || countySeatIsMartial;
  const grade = gradeOfOffice(officeId, state);
  const countyMagistrate = Boolean(opts?.isCountySeat) && Boolean(countyMatch)
    && !officeId.endsWith(':marshal') && !countySeatIsMartial;

  // 皇权势力直授特例：宗正寺卿限远支、提举皇城司限远支/外戚，均系皇帝直授、免文荫补升中央官天花板。
  // 身份与岗位权限仍由 royalPeerageSystem.isDynasticKinAllowed 统一把关；此处仅豁免出身天花板。
  if (officeId === 'zongzheng_qing' && off.kinClass === 'clan') return ALLOWED;
  if (officeId === 'chenghuangsi' && (off.kinClass === 'clan' || off.kinClass === 'consort')) return ALLOWED;

  if (origin === '内廷') {
    // 提举皇城司是虚拟内廷槽位，不在 CENTRAL_OFFICES，单独放行。
    if (officeId === 'chenghuangsi') return ALLOWED;
    const def = officeId in CENTRAL_OFFICES
      ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
    if (def?.lockedFaction === 'eunuch') return ALLOWED;
    return { allowed: false, acting: false, reason: '内廷人员不预外朝铨选。' };
  }

  if (origin === '吏员') {
    const track = clerkTrackOf(off);
    const converted = off.convertedFromClerk === true;
    if (track === '文') {
      // 文吏：仅可权署知县；转正后按常格文官铨选，仍守道级文主官上限。
      if (!countyMagistrate) return { allowed: false, acting: false, reason: '县署吏员只可权署知县。' };
      if (!converted) return ACTING('县署吏员迁转出身，因县缺无人而权署，考课合格后转正。');
      if (isMil) return { allowed: false, acting: false, reason: '文职吏员不得改授武职。' };
      if (grade < 4 && !opts?.specialPromotion) {
        return { allowed: false, acting: false, reason: '文职吏员上限道级文主官。' };
      }
      return hasGradeCredential(off, officeId, state) ? ALLOWED : ACTING('吏员出身资序未足，权署以俟考课。');
    }
    // 武吏（武英院）：只可权署初级武职，一律带「权」，转正后守府州军上限。
    if (!isMil) return { allowed: false, acting: false, reason: '武英院吏员只可授武职，不得改授文职。' };
    if (officeId in CENTRAL_OFFICES || /^dao:[^:]+:(defense|expedition)$/.test(officeId)) {
      return { allowed: false, acting: false, reason: '武英院吏员不得授中央武职、禁军或道级经略防御。' };
    }
    if (officeId === 'chenghuangsi' || (officeId in CENTRAL_OFFICES && CENTRAL_OFFICES[officeId as CentralOfficeId]?.lockedFaction === 'eunuch')) {
      return { allowed: false, acting: false, reason: '武英院吏员不预内廷差遣。' };
    }
    if (!isJuniorMilitarySeat(officeId, countySeatIsMartial)) {
      return { allowed: false, acting: false, reason: '武英院吏员只可权署县尉、寨堡或府州军武职。' };
    }
    if (!converted) return ACTING('武英院吏员出身，因武职缺人而权署，考课合格后转正。');
    // 转正后：府州军武职可正授；升道级仍须战功或特旨（与武荫补同限）。
    if (grade < 5 && !off.warMerit && !opts?.specialPromotion) {
      return { allowed: false, acting: false, reason: '武英院吏员上限府州军武职，须立战功方可升道级。' };
    }
    return hasGradeCredential(off, officeId, state) ? ALLOWED : ACTING('武英院吏员资序未足，权署以俟考课。');
  }

  // v2.9 武科举人：只入武职；待诏未散馆者禁任，散馆后按武科资序铨选（品级不足者权署）
  if (origin === '武科') {
    if (!isMil) return { allowed: false, acting: false, reason: '武科举人不入文职铨选。' };
    if (off.wukeWaiting) return { allowed: false, acting: false, reason: '武进士尚在武英院待诏，未散馆。' };
    return hasGradeCredential(off, officeId, state) ? ALLOWED : ACTING('武科举人资序未足，权署以俟历练。');
  }

  if (origin === '军功') {
    if (!isMil) return { allowed: false, acting: false, reason: '军功出身不入文职铨选。' };
    return hasGradeCredential(off, officeId, state) ? ALLOWED : ACTING('军功候补资序未足，权署以俟积功。');
  }

  if (origin === '荫补') {
    // 皇权势力（宗室血亲/远支/外戚）的「宗室授爵」按文轨荫补论，不因宗室武略下限≥55被误判为武职荫补；
    // 直授近臣的出身天花板另在上方按身份豁免，身份权限与外戚典兵红线仍由 isDynasticKinAllowed 把关。
    const isImperialKin = Boolean(off.kinClass);
    const yinMilitary = !isImperialKin && (off.faction === 'xungui' || (off.military ?? 0) >= 55);
    if (yinMilitary) {
      if (!isMil) return { allowed: false, acting: false, reason: '武职荫补不得改授文职。' };
      // 武荫补本限府州军；立有战功者视为军功出身，可特旨升道级武职并入佥书/枢密使链路。
      if (grade < 5 && !off.warMerit && !opts?.specialPromotion) {
        return { allowed: false, acting: false, reason: '武职荫补上限府州军，须立战功方可升道级武职。' };
      }
      return hasGradeCredential(off, officeId, state) ? ALLOWED : ACTING('荫补武官越级暂署，俟有合例者改授。');
    }
    if (isMil) return { allowed: false, acting: false, reason: '文职荫补不得改授武职。' };
    if (isCentralCivilOffice(officeId) && !opts?.specialPromotion) {
      return { allowed: false, acting: false, reason: '文职荫补不得升中央官；须两考上上由吏部另奏特旨。' };
    }
    if (grade < 4 && !opts?.specialPromotion) {
      return { allowed: false, acting: false, reason: '文职荫补上限道级文主官。' };
    }
    return hasGradeCredential(off, officeId, state) ? ALLOWED : ACTING('荫补文官资序未足，权署以俟考课。');
  }

  // 翰林/庶吉士/旧档举荐：均属文轨，不入武职。
  if (isMil) return { allowed: false, acting: false, reason: '科举出身文官不入武职铨选。' };
  if (countyMagistrate && origin === '庶吉士') {
    if (off.hanlinWaiting) return { allowed: false, acting: false, reason: '庶吉士尚在翰林院待诏，未散馆。' };
    if (!hasCompletedTeaching(off)) return { allowed: false, acting: false, reason: '庶吉士教习未满，须散馆后方得正授知县。' };
  }
  return hasGradeCredential(off, officeId, state) ? ALLOWED : ACTING('科举出身资序未足，权署以俟考课。');
}
