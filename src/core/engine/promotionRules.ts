/**
 * 升迁规则（用户定）
 *
 * 两条路线：
 * - 晋职擢官：品级本身往上走（知县→知州…），仅考课「上上」可；无上级阙则先同秩迁重。
 * - 同秩迁重：品级不变、任地更重（内地→边境→京畿；军/州→府），考课「上」等（上中）即可。
 * 已知同秩迁重路线：州都监/军知军 → 府钤辖（钤辖是府的武官，五级最重）
 *   内地知县 → 边境知县 → 京畿知县；边境防御使 → 边境经略使（副手转正）。
 *
 * 三处关口必须先"同秩迁重到位"才能"晋职擢官"（否则加「权」字过渡）：
 *   1) 府州武官 → 道级武官（防御/经略），须先任府钤辖（最重府级武职）
 *   2) 内地防御使 → 经略使 / 京畿防御使（边境防御使升经略使为副手转正，不越关口）
 *   3) 内地观察使 → 安抚使 / 京畿观察使
 * 不在关口上的跨级擢官照常（有阙即擢），仅关口跨级才加「权」。
 *
 * 武官入枢链（用户 定加层）：
 *   边境经略使 / 京畿防御使(4) → 佥书枢密院事(3) → 枢密使(2)。
 * 加佥书一层是为了避免武官四品直升二品、比文官少一道三品筛选。
 * 内地道防御使须先迁重为边境道经略使或京畿道防御使，边境道防御使须先升经略使
 * 方可入佥书候选；再历佥书一考方入枢密使。同知系文臣佐枢，禁升枢密使、不得转武职。
 * 京畿道不设经略使，故京畿一路只有防御使。
 *
 * 本模块只做纯判定，不修改状态。
 */
import { CentralOfficeId, GameState, Official } from '../types/game';
import { CENTRAL_OFFICES } from '../data/staticData';
import { getOfficialGrade } from './officialRelations';

/** 任地权重：内地 < 边境 < 京畿；军/州 < 府。用于同秩迁重比较。 */
export function postWeight(officeId: string, state: GameState): number {
  let w = 0;
  // 道级：京畿道 > 边境道 > 内地道
  const dm = officeId.match(/^dao:([^:]+):/);
  if (dm) {
    const dao = state.daos[dm[1] as keyof typeof state.daos];
    if (dao) w += dao.id === 'jingji' ? 20 : dao.isFrontier ? 12 : 6;
    // 转运使/监察御史为差遣，权重略低于本道正官
    if (/:transport$/.test(officeId) || /:censor$/.test(officeId)) w -= 4;
    return w;
  }
  // 府州军：府 > 州 > 军
  const pm = officeId.match(/^pf:([^:]+):/);
  if (pm) {
    const pf = state.prefectures[pm[1]];
    if (pf) w += pf.type === '府' ? 8 : pf.type === '州' ? 5 : 2;
    // 同府内文/武同级，武职略低半档以体现"以地为迁"时文职优先
    if (/:mil$/.test(officeId)) w -= 1;
    return w;
  }
  // 县级：普通县 > 寨/堡；并叠加所属道任地轻重，知县同秩迁重空间为「内地 < 边境 < 京畿」。
  // 基础 2/1 + 京畿 4 / 边境 2 / 内地 0，故京畿县 6 > 边境县 4 > 内地县 2。
  if (officeId.startsWith('county:')) {
    const cm = /^county:([^:]+)/.exec(officeId);
    const c = cm ? state.counties[cm[1]] : undefined;
    if (!c) return 0;
    const dao = state.daos[c.daoId as keyof typeof state.daos];
    const region = dao?.id === 'jingji' ? 4 : dao?.isFrontier ? 2 : 0;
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
  if (officeId === 'shumi_fushi') return 2.5;
  if (officeId === 'shumishi' || ['shangshuling', 'zhongshuling', 'shizhong'].includes(officeId)) return 2;
  // 佥书枢密院事：三品，与六部尚书同品，低于同知（2.5 品）
  if (officeId === 'shumi_qianshu') return 3;
  if (officeId in CENTRAL_OFFICES) return 3;
  // 兜底：尝试按在任实体反查（三师等荣誉衔由 getOfficialGrade 处理，这里保守取 3）
  return 3;
}

/**
 * 目标官职是否武职轨（供同知转官红线与铨选文武分轨共用）。
 * 实体化后知县与县尉共用 officeId=county:<id>，须借 off.countyRole 区分：
 * 传入具体官员时县尉（marshal）判武，未传时仅按 county.type 兜底（与旧调用兼容）。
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
 * 是否构成「下一迁职」：默认按品级窗口（target+0.5 ~ target+1.5）。
 * 武官入枢链另设三处特例（四级→三级→二级，均按用户 定）：
 *  1) 枢密使(2)：只收佥书枢密院事(3)。经略使/防御使不得再直升二品，须先历佥书一考。
 *     同知按祖制禁升（文臣佐枢，不得转武职）。
 *  2) 佥书(3)：收边境道经略使（正途）与京畿道防御使（次途）。
 *     内地道/边境道防御使不得直升——须先升经略使或迁重为京畿防御使。
 *  3) 经略使：边境道防御使为本道经略使副手，构成副手转正的下一迁
 *     （二者同为四级，机械品级窗口不成立，故显式放行）。
 */
export function isNextCareerStepOffice(
  fromOfficeId: string | null | undefined,
  targetOfficeId: string,
  state: GameState,
): boolean {
  if (!fromOfficeId) return false;
  const fromDaoId = fromOfficeId.split(':')[1];
  const fromDao = state.daos[fromDaoId as keyof typeof state.daos];

  // 枢密使(2)：唯一正途来源是佥书(3)，杜绝四品直升二品
  if (targetOfficeId === 'shumishi') return fromOfficeId === 'shumi_qianshu';
  // 佥书(3)：边境经略使 / 京畿防御使（原枢密使来源整体下移一级）
  if (targetOfficeId === 'shumi_qianshu') {
    if (/^dao:[^:]+:expedition$/.test(fromOfficeId)) return Boolean(fromDao?.isFrontier);
    if (/^dao:[^:]+:defense$/.test(fromOfficeId)) return fromDaoId === 'jingji';
    return false;
  }
  // 边境道防御使 → 本道经略使：副手转正（同为四级的升迁线特例）
  if (/^dao:[^:]+:expedition$/.test(targetOfficeId) && /^dao:[^:]+:defense$/.test(fromOfficeId)) {
    return Boolean(fromDao?.isFrontier) && targetOfficeId === `dao:${fromDaoId}:expedition`;
  }
  const fromGrade = gradeOfOffice(fromOfficeId, state);
  const toGrade = gradeOfOffice(targetOfficeId, state);
  return fromGrade >= toGrade + 0.5 && fromGrade <= toGrade + 1;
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
 * 关口判定：目标与现任是否构成"必须先同秩迁重到位才能擢官"的关口跨级。
 * 返回 true 表示越过关口，需加「权」字（除非候选已在本级最重任地）。
 */
export function crossesGate(fromOfficeId: string | null, toOfficeId: string, state: GameState): boolean {
  if (!fromOfficeId) return false;
  // 关口 1：府州武官（府钤辖/州都监/军知军，五级）→ 道级武职（防御/经略，四级）
  // 须先任最重的府钤辖，方不越关口；都监/知军直升道级加「权」。
  if (/^pf:.*:mil$/.test(fromOfficeId) && /^dao:.*:(defense|expedition)$/.test(toOfficeId)) {
    return !isHeaviestPrefecturePost(fromOfficeId, state);
  }
  // 关口 2：防御使 → 经略使 / 京畿防御使（同为四级）
  if (/^dao:.*:defense$/.test(fromOfficeId)) {
    const fromDao = state.daos[fromOfficeId.split(':')[1] as keyof typeof state.daos];
    if (/^dao:.*:expedition$/.test(toOfficeId)) {
      // 边境防御使是本道经略使副手，升经略使为副手转正，不越关口
      // 内地防御使须先迁重到边境任防御使，直接升经略才越关口。
      return !fromDao?.isFrontier;
    }
    if (/^dao:jingji:defense$/.test(toOfficeId)) {
      // 京畿防御使是枢密使另一来源；内地/边境防御使直接调京畿须先迁重到位。
      return fromOfficeId !== 'dao:jingji:defense';
    }
  }
  // 关口 3：内地观察使 → 安抚使 / 京畿观察使（同为四级）
  if (/^dao:([^:]+):civil$/.test(fromOfficeId)) {
    const fromDaoId = fromOfficeId.split(':')[1];
    const fromDao = state.daos[fromDaoId as keyof typeof state.daos];
    if (/^dao:.*:civil$/.test(toOfficeId) && /^dao:([^:]+):civil$/.test(toOfficeId)) {
      const toDaoId = toOfficeId.split(':')[1];
      const toDao = state.daos[toDaoId as keyof typeof state.daos];
      // 内地观察 → 边境安抚 或 京畿观察，须先"同秩迁重"；直接从内地跳视为越关口
      if ((toDao?.isFrontier || toDaoId === 'jingji') && !fromDao?.isFrontier && fromDaoId !== 'jingji') return true;
    }
  }
  return false;
}

/** 是否已在府级要冲（同为五级中任地最重者）——用于关口1"先迁重到位"判定 */
function isHeaviestPrefecturePost(officeId: string, state: GameState): boolean {
  const pm = /^pf:([^:]+):/.exec(officeId);
  if (!pm) return false;
  const pf = state.prefectures[pm[1]];
  return pf?.type === '府';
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
  // 监察线：知县→知州→知府→监察御史→御史中丞/大理寺卿
  // 大理寺卿为监察线升迁的另一顶缺，与御史中丞同品级、监察御史可升此职。
  if (officeId === 'yushi_zhongcheng' || officeId === 'dali_qing' || /:censor$/.test(officeId)) {
    chain.push(
      { officeId: 'ladder:county', officeLabel: '知县' },
      { officeId: 'pf:ladder:gov', officeLabel: '知州' },
      { officeId: 'pf:ladder:gov', officeLabel: '知府' },
    );
    if (officeId === 'yushi_zhongcheng' || officeId === 'dali_qing') chain.push({ officeId: 'ladder:censor', officeLabel: '监察御史' });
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
