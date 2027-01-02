/**
 * 升迁规则（用户《官制总叙》定）
 *
 * 四条显式迁转路线以 careerRoutes.ts 为单一真相源，严格循次第、不得跳过任意一阶：
 *   文官 / 监察 / 武将·内地 / 武将·边地。晋职擢官须落在显式路线图的下一迁之职。
 * 同秩迁重：品级不变、任地更重，依 postWeight 比较。
 *   任地权重：京畿道＝边境道 > 内地道；府 > 州 = 军；京畿县 = 边境县 > 内地县。
 *
 * 武官入枢链：边境经略使 / 京畿防御使(4) → 佥书枢密院事(3) → 枢密使(2)。
 * 同知系文臣佐枢，禁升枢密使、不得转武职。京畿道不设经略使，故京畿一路只有防御使。
 * 正一品三公为虚职，不依考课自动升迁，仍走原有玩家特旨拔擢。
 *
 * 本模块只做纯判定，不修改状态。
 */
import { CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { getOfficialGrade } from './officialRelations';
import { isRouteNextCareerStep } from './careerRoutes';

/** 任地权重：京畿道＝边境道 > 内地道；府 > 州 = 军；京畿县 = 边境县 > 内地县。用于同秩迁重比较。 */
export function postWeight(officeId: string, state: GameState): number {
  let w = 0;
  // 道级：京畿道＝边境道 > 内地道
  const dm = officeId.match(/^dao:([^:]+):/);
  if (dm) {
    const dao = state.daos?.[dm[1] as keyof typeof state.daos];
    if (dao) w += (dao.id === 'jingji' || dao.isFrontier) ? 20 : 6;
    // 转运使/监察御史为差遣，权重略低于本道正官
    if (/:transport$/.test(officeId) || /:censor$/.test(officeId)) w -= 4;
    return w;
  }
  // 府州军：府 > 州 = 军，文武同秩（知州与兵马都监、知府与兵马钤辖、知军同权重）；
  // 按察御史为州府军级监察官，权重随本府州。
  const pm = officeId.match(/^pf:([^:]+):/);
  if (pm) {
    const pf = state.prefectures?.[pm[1]];
    if (pf) w += pf.type === '府' ? 8 : 5;
    return w;
  }
  // 县级：普通县 > 寨/堡；叠加所属道任地轻重，京畿县＝边境县 > 内地县。
  // 基础 2/1 + 京畿 4 / 边境 4 / 内地 0，故京畿县 6 = 边境县 6 > 内地县 2。
  if (officeId.startsWith('county:')) {
    const cm = /^county:([^:]+)/.exec(officeId);
    const c = cm ? state.counties?.[cm[1]] : undefined;
    if (!c) return 0;
    const dao = state.daos?.[c.daoId as keyof typeof state.daos];
    const region = (dao?.id === 'jingji' || dao?.isFrontier) ? 4 : 0;
    return (c.type === '县' ? 2 : 1) + region;
  }
  // 中央官用权重表（归一化到 0~20）
  const def = officeId in CENTRAL_OFFICES ? CENTRAL_OFFICES[officeId as CentralOfficeId] : undefined;
  return def ? Math.round(def.weight / 2) : 0;
}

/** 官员现任的品级（数值，含半级）；无实职者按最低六级计。 */
export function currentGrade(off: Official, state: GameState): number {
  if (!off.officeId) return 6;
  return getOfficialGrade(off, state);
}

/** 目标空缺相对某候选的升迁性质。 */
export type PromotionKind = 'promotion' | 'lateral_heavier' | 'lateral_other' | 'demotion';
export function classifyMove(off: Official, targetOfficeId: string, state: GameState): PromotionKind {
  const fromGrade = currentGrade(off, state);
  const toGrade = gradeOfOffice(targetOfficeId, state);
  if (toGrade < fromGrade) return 'promotion';   // 品级数字越小越高
  if (toGrade > fromGrade) return 'demotion';
  // 同品级：比较任地权重
  const fromWeight = off.officeId ? postWeight(off.officeId, state) : 0;
  const toWeight = postWeight(targetOfficeId, state);
  return toWeight > fromWeight ? 'lateral_heavier' : 'lateral_other';
}

/** 从槽位 ID 取所属道 ID（仅 dao: 前缀有效）。 */
function daoIdOf(officeId: string): string | null {
  const m = /^dao:([^:]+):/.exec(officeId);
  return m ? m[1] : null;
}

/** 依据 officeId 推导目标品级（不依赖在任实体）。 */
export function gradeOfOffice(officeId: string, state: GameState): number {
  if (/^dao:[^:]+:censor$/.test(officeId)) return 4;
  if (/^dao:[^:]+:transport$/.test(officeId)) return 4.5;
  if (/^dao:[^:]+:(civil|defense|expedition)$/.test(officeId)) return 4;
  // 府州军级：知府/知州/知军、兵马钤辖/都监、按察御史皆正五品
  if (/^pf:/.test(officeId)) return 5;
  if (/^county:/.test(officeId)) return 6;
  // 开局履历阶梯伪 ID 归位。四级及以下补齐前资后会写入这两类占位 ID
  // 若继续兜底为三品会把 hasGradeCredential 的门槛误抬到二品；其余伪 ID 仍走原兜底
  // 三品以上按正途品级判定与铨选。
  if (officeId === 'ladder:county') return 6;
  if (officeId === 'ladder:transport') return 4.5;
  if (officeId === 'ladder:censor' || officeId === 'ladder:observe'
      || officeId === 'ladder:defense' || officeId === 'ladder:defense_inland'
      || officeId === 'ladder:defense_jingji' || officeId === 'ladder:expedition') return 4;
  if (officeId === 'ladder:qianshu' || officeId === 'ladder:minister') return 3;
  if (officeId === 'shumi_fushi' || officeId === 'dianqiansi') return 2.5;
  if (officeId === 'shumishi' || ['shangshuling', 'zhongshuling', 'shizhong'].includes(officeId)) return 2;
  // 佥书枢密院事：三品，与六部尚书同品，低于同知（2.5 品）
  if (officeId === 'shumi_qianshu') return 3;
  // 提举皇城司：秩同正三品，不上外朝
  if (officeId === 'chenghuangsi') return 3;
  // 内廷宦官四职：秩同正五品，不上外朝
  if (['bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi'].includes(officeId)) return 5;
  if (officeId in CENTRAL_OFFICES) return 3;
  // 兜底：尝试按在任实体反查（三公等荣誉衔由 getOfficialGrade 处理，这里保守取 3）
  return 3;
}

/**
 * 目标官职是否武职轨（供同知转官红线与铨选文武分轨共用）。
 * 县尉席位为 county:<id>:marshal（武职），知县为 county:<id>（文职/寨堡武职）；
 * 旧档曾出现知县与县尉撞号 county:<id>，读档已归一化，此处 off.countyRole==='marshal' 兜底仅防存量残留。
 */
export function isMilitaryOffice(
  officeId: string,
  state?: GameState,
  off?: Pick<Official, 'countyRole'>,
): boolean {
  if (officeId in CENTRAL_OFFICES) return Boolean(CENTRAL_OFFICES[officeId as CentralOfficeId]?.isMilitary);
  if (/^dao:[^:]+:(defense|expedition)$/.test(officeId)) return true;
  if (/^pf:[^:]+:mil$/.test(officeId)) return true;
  if (/^county:[^:]+:marshal$/.test(officeId)) return true; // 县尉席位 ID 为武职
  // 县级主官 officeId 形如 county:ct_xxx：寨主/堡监押、县尉为武职，知县为文职。
  const cm = /^county:([^:]+)$/.exec(officeId);
  if (cm && state) {
    const c = state.counties[cm[1]];
    if (c) return off?.countyRole === 'marshal' || c.type !== '县';
  }
  return officeId === 'dianqiansi' || officeId === 'chenghuangsi';
}

/**
 * 祖制：同知枢密院事系文臣佐枢，只可转文资，禁转一切武职。
 * 架构书原文：「同知不可升枢密使、不得转武职」。本函数为纯判定，供候选源头与任命校验共用
 * 避免"折子推荐了却准奏不落地"的假成功。
 */
export function isDeputyShumishiTransferForbidden(
  off: Pick<Official, 'officeId'>,
  targetOfficeId: string,
  state?: GameState,
): boolean {
  return off.officeId === 'shumi_fushi' && isMilitaryOffice(targetOfficeId, state);
}

/**
 * 是否构成「下一迁职」：统一查显式迁转路线图（careerRoutes.ts），严格循次第、不跳阶。
 * 替代旧「品级窗口＋三处关口」运行时推导，四条路线（文官/监察/武将·内地/武将·边地）
 * 的有向边为唯一真相源。
 */
export function isNextCareerStepOffice(
  fromOfficeId: string | null | undefined,
  targetOfficeId: string,
  state: GameState,
): boolean {
  return isRouteNextCareerStep(fromOfficeId, targetOfficeId, state);
}

/**
 * 同一考等档内的升迁线次序。
 * - 枢密使：只收佥书，无需分档
 * - 佥书：边境经略使为正途、京畿防御使次之（原枢密使正次途下移）
 * - 其余职位同档。
 */
export function nextCareerStepOrder(fromOfficeId: string | null | undefined, targetOfficeId: string, state: GameState): number {
  if (!fromOfficeId) return 0;
  const fromDaoId = fromOfficeId.split(':')[1];
  const fromDao = state.daos[fromDaoId as keyof typeof state.daos];
  if (targetOfficeId === 'shumi_qianshu') {
    if (/^dao:[^:]+:expedition$/.test(fromOfficeId) && fromDao?.isFrontier) return 0;
    if (/^dao:[^:]+:defense$/.test(fromOfficeId) && fromDaoId === 'jingji') return 1;
  }
  return 0;
}

/**
 * 关口判定：按《官制总叙》改为全官职统一依考课确认是否加「权」，
 * 取消旧「三处关口跨级过渡」的加权口径。严格逐级已由 careerRoutes.ts 保证，
 * 凡越级拟补一律不予擢升，不以「权」字绕过资序。此函数保留供调用点兼容，恒返回 false。
 */
export function crossesGate(_fromOfficeId: string | null, _toOfficeId: string, _state: GameState): boolean {
  return false;
}

/**
 * 开局履历逆推：返回到达某官职前依次担任的"阶梯"职位。
 * 用于开局卷宗补全，不改引擎链路；用占位 officeId 表达层级，标签据实生成。
 * frontier=true 时武官前资改走边地军寨线（寨主/堡监押、知军），与内地县尉/都监线区分
 *   由 initGame.fortLadderEligible 传入，仅当本任道实际设有军/寨/堡区划且本官为勋贵时为真（泰宁道无军寨堡，不适用）。
 */
export function careerLadderFor(
  officeId: string,
  state: GameState,
  frontier?: boolean,
): Array<{ officeId: string; officeLabel: string }> {
  const chain: Array<{ officeId: string; officeLabel: string }> = [];
  const grade = gradeOfOffice(officeId, state);
  // 监察线：知县→按察御史→内地监察御史→京畿道/边境道监察御史→御史中丞/大理寺卿
  // 大理寺卿为监察线升迁的另一顶缺，与御史中丞同品级。
  if (officeId === 'yushi_zhongcheng' || officeId === 'dali_qing' || /:censor$/.test(officeId)) {
    chain.push({ officeId: 'ladder:county', officeLabel: '知县' });
    if (/^pf:/.test(officeId) || /^dao:/.test(officeId) || officeId === 'yushi_zhongcheng' || officeId === 'dali_qing') {
      chain.push({ officeId: 'ladder:censor_pf', officeLabel: '按察御史' });
    }
    if (/^dao:/.test(officeId) || officeId === 'yushi_zhongcheng' || officeId === 'dali_qing') {
      chain.push({ officeId: 'ladder:censor', officeLabel: '内地监察御史' });
    }
    if (officeId === 'yushi_zhongcheng' || officeId === 'dali_qing') {
      chain.push({ officeId: 'ladder:censor_jingji', officeLabel: '京畿道监察御史' });
    }
    return chain;
  }
  // 武官线：内地 县尉→都监→钤辖→防御→经略→佥书→枢密
  //   边地武官起于军寨（寨主/堡监押）→知军→钤辖→防御→经略，与边地军管体制相合。
  const isMilitary = /defense|expedition|shumi_qianshu|shumishi|dianqiansi|pf:.*:mil$/.test(officeId);
  if (isMilitary) {
    // 边地第一阶按 officeId 整串确定性择「寨主」或「堡监押」。
    let fortHash = 0;
    for (let i = 0; i < officeId.length; i++) fortHash = (fortHash * 31 + officeId.charCodeAt(i)) >>> 0;
    const fortLabel = frontier ? (fortHash % 2 === 0 ? '寨主' : '堡监押') : '县尉';
    chain.push(
      { officeId: 'ladder:county', officeLabel: fortLabel },
      { officeId: 'pf:ladder:mil', officeLabel: frontier ? '知军' : '兵马都监' },
      { officeId: 'pf:ladder:mil', officeLabel: '兵马钤辖' },
    );
    if (grade <= 4) chain.push({ officeId: 'ladder:defense', officeLabel: '防御使' });
    // 防御使→经略使是武官升迁线通往枢密院的必经阶梯；经略使本身及更高职均须补齐。
    if (/expedition|shumi_qianshu|shumishi/.test(officeId)) chain.push({ officeId: 'ladder:expedition', officeLabel: '经略使' });
    // 佥书是武官入枢必经三品台阶，佥书本身及枢密使均补此履历。
    if (/shumi_qianshu|shumishi/.test(officeId)) chain.push({ officeId: 'ladder:qianshu', officeLabel: '佥书枢密院事' });
    return chain;
  }
  // 文官主线：县→州→府→转运→观察→安抚/尚书→三省
  chain.push(
    { officeId: 'ladder:county', officeLabel: '知县' },
    { officeId: 'pf:ladder:gov', officeLabel: '知州' },
    { officeId: 'pf:ladder:gov', officeLabel: '知府' },
  );
  if (/transport/.test(officeId)) return chain;
  chain.push({ officeId: 'ladder:transport', officeLabel: '转运使' });
  if (/^dao:.*:civil$/.test(officeId) || grade <= 3) chain.push({ officeId: 'ladder:observe', officeLabel: '观察使' });
  if (grade <= 3 && /^(hubu|libu|bingbu|xingbu|gongbu|libu_personnel|libu_rites|dasinong_qing|hanlin_xueshi|shumi_fushi|shangshuling|zhongshuling|shizhong)$/.test(officeId)) {
    chain.push({ officeId: 'ladder:minister', officeLabel: '六部尚书' });
  }
  return chain;
}

/**
 * 候选是否具备目标官职的起授资格。
 * - 科举/恩科、文职荫补、军功候补：只能从六级起授（careerHistory 无高级履历）。
 * - 有履历者：以 careerHistory 中已任最高品级为准，不得越过太多。
 * 返回 true 表示合例。
 */
export function hasGradeCredential(off: Official, targetOfficeId: string, state: GameState): boolean {
  const toGrade = gradeOfOffice(targetOfficeId, state);
  // 削职为民者须自六级起复；已再仕有实职/待调者则按现职（而非削职前旧履历）逐级核计
  if (off.wasCommoner) {
    if (off.officeId) return toGrade >= gradeOfOffice(off.officeId, state) - 1;
    if (off.status === 'active' && off.officeLabel === '待调' && off.careerHistory?.length) {
      const lastId = off.careerHistory[off.careerHistory.length - 1]?.officeId;
      if (lastId) return toGrade >= gradeOfOffice(lastId, state) - 1;
    }
    return toGrade >= 6;
  }
  // 贬官者只能授原职降 1~2 级以内的岗位：既不得升回原品以上，也不得降得过低。
  if (off.status === 'demoted' && typeof off.demotedFromGrade === 'number') {
    return toGrade >= off.demotedFromGrade && toGrade <= off.demotedFromGrade + 2;
  }
  // 贬后降品待制按「原品+降等」作有效品级，同贬官限 1~2 级内起授
  // 无过待制仍走下方履历最高品级口径（按原任官品级）。用字段直判避免与 daizhiSystem 循环引用。
  if (off.status === 'reserve' && off.displacedFromOfficeId && typeof off.demotedFromGrade === 'number'
      && (off.demeritGradePenalty ?? 0) > 0) {
    const effective = off.demotedFromGrade + (off.demeritGradePenalty ?? 0);
    return toGrade >= effective && toGrade <= effective + 2;
  }
  const history = off.careerHistory ?? [];
  if (!history.length) {
    // 无履历（新科/荫补/军功）：只能六级起授
    return toGrade >= 6;
  }
  // 已任最高品级（数字最小）；只允许擢一档（含半级过渡）
  const bestGrade = Math.min(...history.map((r) => gradeOfOffice(r.officeId, state)));
  return toGrade >= bestGrade - 1;
}

/**
 * 高品降补下限（拟补池专用）：有实任履历者补缺时，拟补职品不得低于其最高履历品级两档以上。
 * 避免一二品大员被随意降补至低阶官职；只堵下行深度，上行仍由 hasGradeCredential 与逐级擢升把关。
 * 贬官（已按原职降 1~2 级授任）、待制（无过待制按原任原品，贬后降品待制按降后品+降等）、
 * 致仕起复与削职为民起复各有既有特例，不重复套用此下限；无履历的新科／荫补候补亦不受此限。
 */
export function exceedsDemotionFloor(off: Official, targetOfficeId: string, state: GameState): boolean {
  if (off.status === 'demoted' || off.status === 'reserve' || off.status === 'retired') return false;
  if (off.wasCommoner) return false;
  if (typeof off.demotedFromGrade === 'number' && (off.demeritGradePenalty ?? 0) > 0) return false;
  const history = off.careerHistory ?? [];
  if (!history.length) return false;
  const toGrade = gradeOfOffice(targetOfficeId, state);
  const bestGrade = Math.min(...history.map((r) => gradeOfOffice(r.officeId, state)));
  return toGrade > bestGrade + 2;
}
