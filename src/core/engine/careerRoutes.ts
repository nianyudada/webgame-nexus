/**
 * 显式迁转路线图（单一真相源，用户《官制总叙》定）
 *
 * 四条有向路线严格循次第，不得跳过任意一阶：
 *   文官：知县→知州→知府→转运使→内地观察使→京畿观察使/边境安抚使
 *         →六部尚书/司农寺卿/翰林院学士→同知枢密院事/尚书令/中书令/侍中→司徒、司空(特旨)
 *   监察：知县→按察御史(升内地监察御史须本任满二考)→内地监察御史
 *         →京畿道/边境道监察御史→御史中丞/大理寺卿
 *         →同知枢密院事/尚书令/中书令/侍中→司徒、司空(特旨)
 *   武将·内地：县尉→兵马都监→兵马钤辖→内地道/边境道防御使
 *         →京畿道防御使/边境道经略使→佥书枢密院事→枢密使→太尉(特旨)
 *   武将·边地：寨主、堡监押→兵马都监/知军→兵马钤辖→内地道/边境道防御使
 *         →京畿道防御使/边境道经略使→佥书枢密院事→枢密使→太尉(特旨)
 *
 * 规制要点：
 *   - 同知枢密院事为从二品，并非晋升正二品的必由之阶：正三品文官/御史中丞/大理寺卿
 *     既可迁同知，亦可直接晋尚书令/中书令/侍中；同知满足升迁条件可晋正二品。
 *   - 边境道防御使为经略使副贰，升经略使优先本道；本道无经略使阙时，可跨道升补
 *     其余边境道经略使，不因本道无阙堵死升迁路线；内地防御使须先同秩迁重至
 *     边境道防御使，方可升经略使。
 *   - 监察序列未设从四品阶，按察御史晋升内地监察御史硬性要求本任至少历经两次考课。
 *   - 正一品三公（司徒/司空/太尉）为虚职，不依考课自动升迁，仍走原有玩家特旨拔擢，
 *     故不列入下方常规升迁边表。
 *
 * 纯判定：只读 state、不修改状态、不消费随机数。
 */
import type { GameState } from '../types/game';

/** 路线节点：把具体 officeId 归并到《官制总叙》的迁转阶位 */
export type CareerNodeKind =
  | 'county_magistrate'   // 知县
  | 'county_marshal'      // 县尉
  | 'county_fort'         // 寨主/堡监押
  | 'pf_gov_zhou'         // 知州
  | 'pf_gov_fu'           // 知府
  | 'pf_mil_dujian'       // 兵马都监
  | 'pf_mil_qianxia'      // 兵马钤辖
  | 'pf_mil_zhijun'       // 知军
  | 'pf_censor'           // 按察御史
  | 'dao_transport'       // 转运使
  | 'dao_civil_inland'    // 内地观察使
  | 'dao_civil_jingji_frontier'    // 京畿道观察使 / 边境道安抚使
  | 'dao_defense_inland_frontier'  // 内地道/边境道防御使
  | 'dao_defense_jingji'           // 京畿道防御使
  | 'dao_expedition'               // 边境道经略使
  | 'dao_censor_inland'            // 内地监察御史
  | 'dao_censor_jingji_frontier'   // 京畿道/边境道监察御史
  | 'central_civil_3'              // 六部尚书/司农寺卿/翰林院学士
  | 'yushi_zhongcheng'             // 御史中丞
  | 'dali_qing'                    // 大理寺卿
  | 'shumi_qianshu'                // 佥书枢密院事
  | 'shumi_fushi'                  // 同知枢密院事
  | 'shumishi'                     // 枢密使
  | 'central_zheng2_civil';        // 尚书令/中书令/侍中

/** 常规升迁有向边（from → to 表示依法可循次第升入的下一阶） */
const CAREER_EDGES: ReadonlyArray<readonly [CareerNodeKind, CareerNodeKind]> = [
  // 文官线
  ['county_magistrate', 'pf_gov_zhou'],
  ['pf_gov_zhou', 'pf_gov_fu'],
  ['pf_gov_fu', 'dao_transport'],
  ['dao_transport', 'dao_civil_inland'],
  ['dao_civil_inland', 'dao_civil_jingji_frontier'],
  ['dao_civil_jingji_frontier', 'central_civil_3'],
  ['central_civil_3', 'shumi_fushi'],
  ['central_civil_3', 'central_zheng2_civil'],
  ['shumi_fushi', 'central_zheng2_civil'],
  // 监察线
  ['county_magistrate', 'pf_censor'],
  ['pf_censor', 'dao_censor_inland'],
  ['dao_censor_inland', 'dao_censor_jingji_frontier'],
  ['dao_censor_jingji_frontier', 'yushi_zhongcheng'],
  ['dao_censor_jingji_frontier', 'dali_qing'],
  ['yushi_zhongcheng', 'shumi_fushi'],
  ['yushi_zhongcheng', 'central_zheng2_civil'],
  ['dali_qing', 'shumi_fushi'],
  ['dali_qing', 'central_zheng2_civil'],
  // 武将线（内地县尉与边地寨堡主于兵马钤辖之后合流）
  ['county_marshal', 'pf_mil_dujian'],
  ['county_fort', 'pf_mil_dujian'],
  ['county_fort', 'pf_mil_zhijun'],
  ['pf_mil_dujian', 'pf_mil_qianxia'],
  ['pf_mil_zhijun', 'pf_mil_qianxia'],
  ['pf_mil_qianxia', 'dao_defense_inland_frontier'],
  ['dao_defense_inland_frontier', 'dao_defense_jingji'],
  ['dao_defense_inland_frontier', 'dao_expedition'],
  ['dao_defense_jingji', 'shumi_qianshu'],
  ['dao_expedition', 'shumi_qianshu'],
  ['shumi_qianshu', 'shumishi'],
];

const CAREER_EDGE_SET: ReadonlySet<string> = new Set(CAREER_EDGES.map(([a, b]) => `${a}>${b}`));

/**
 * 路线节点静态品级（与 promotionRules.gradeOfOffice 口径一致，独立成表以避免循环依赖）。
 * 供「目标升迁品级静态预估」分组排序使用，数字越小品级越高。
 */
const CAREER_NODE_GRADE: Readonly<Record<CareerNodeKind, number>> = {
  county_magistrate: 6,
  county_marshal: 6,
  county_fort: 6,
  pf_gov_zhou: 5,
  pf_gov_fu: 5,
  pf_mil_dujian: 5,
  pf_mil_qianxia: 5,
  pf_mil_zhijun: 5,
  pf_censor: 5,
  dao_transport: 4.5,
  dao_civil_inland: 4,
  dao_civil_jingji_frontier: 4,
  dao_defense_inland_frontier: 4,
  dao_defense_jingji: 4,
  dao_expedition: 4,
  dao_censor_inland: 4,
  dao_censor_jingji_frontier: 4,
  central_civil_3: 3,
  yushi_zhongcheng: 3,
  dali_qing: 3,
  shumi_qianshu: 3,
  shumi_fushi: 2.5,
  shumishi: 2,
  central_zheng2_civil: 2,
};

/**
 * 目标升迁品级静态预估：取该官在迁转路线图上所有下一迁节点的静态品级中最高者（数字最小）。
 * 多可选路线取最高目标品级，纯静态、不依赖实际补到哪个阙，消除循环依赖；无下一迁者返回 null。
 */
export function nextCareerStepGrade(
  officeId: string | null | undefined,
  state: GameState,
): number | null {
  const from = resolveCareerNode(officeId, state);
  if (!from) return null;
  let best: number | null = null;
  for (const [a, b] of CAREER_EDGES) {
    if (a !== from) continue;
    const g = CAREER_NODE_GRADE[b];
    if (best === null || g < best) best = g;
  }
  return best;
}

/** 履历阶梯伪 ID 与府州阶梯伪 ID 的归位（供候选历史履历判定，不依赖具体 state） */
const LADDER_NODE_MAP: Readonly<Record<string, CareerNodeKind>> = {
  'ladder:county': 'county_magistrate',
  'ladder:transport': 'dao_transport',
  'ladder:censor_pf': 'pf_censor',
  'ladder:censor': 'dao_censor_inland',
  'ladder:censor_jingji': 'dao_censor_jingji_frontier',
  'ladder:observe': 'dao_civil_inland',
  'ladder:defense': 'dao_defense_inland_frontier',
  'ladder:defense_inland': 'dao_defense_inland_frontier',
  'ladder:defense_jingji': 'dao_defense_jingji',
  'ladder:expedition': 'dao_expedition',
  'ladder:qianshu': 'shumi_qianshu',
  'ladder:minister': 'central_civil_3',
  'pf:ladder:gov': 'pf_gov_zhou',
  'pf:ladder:mil': 'pf_mil_dujian',
};

/** 道的地缘档：京畿 / 边境 / 内地（空壳 state 时安全兜底内地） */
function daoRegion(state: GameState, daoId: string): 'jingji' | 'frontier' | 'inland' {
  const dao = state?.daos?.[daoId as keyof typeof state.daos];
  if (!dao) return daoId === 'jingji' ? 'jingji' : 'inland';
  if (dao.id === 'jingji' || daoId === 'jingji') return 'jingji';
  return dao.isFrontier ? 'frontier' : 'inland';
}

/** 把具体 officeId 解析为迁转路线节点；无法归位者（直授官/内廷/三公等）返回 null */
export function resolveCareerNode(
  officeId: string | null | undefined,
  state: GameState,
): CareerNodeKind | null {
  if (!officeId) return null;
  switch (officeId) {
    case 'yushi_zhongcheng': return 'yushi_zhongcheng';
    case 'dali_qing': return 'dali_qing';
    case 'shumi_qianshu': return 'shumi_qianshu';
    case 'shumi_fushi': return 'shumi_fushi';
    case 'shumishi': return 'shumishi';
    case 'shangshuling':
    case 'zhongshuling':
    case 'shizhong': return 'central_zheng2_civil';
    case 'libu_personnel':
    case 'hubu':
    case 'libu_rites':
    case 'bingbu':
    case 'xingbu':
    case 'gongbu':
    case 'dasinong_qing':
    case 'hanlin_xueshi': return 'central_civil_3';
  }
  if (officeId in LADDER_NODE_MAP) return LADDER_NODE_MAP[officeId];

  const dm = /^dao:([^:]+):(.+)$/.exec(officeId);
  if (dm) {
    const [, daoId, role] = dm;
    const region = daoRegion(state, daoId);
    if (role === 'transport') return 'dao_transport';
    if (role === 'censor') return region === 'inland' ? 'dao_censor_inland' : 'dao_censor_jingji_frontier';
    if (role === 'civil') return region === 'inland' ? 'dao_civil_inland' : 'dao_civil_jingji_frontier';
    if (role === 'defense') return region === 'jingji' ? 'dao_defense_jingji' : 'dao_defense_inland_frontier';
    if (role === 'expedition') return 'dao_expedition';
    return null;
  }

  const pm = /^pf:([^:]+):(.+)$/.exec(officeId);
  if (pm) {
    const [, pfId, role] = pm;
    if (role === 'censor') return 'pf_censor';
    const pf = state?.prefectures?.[pfId];
    if (role === 'gov') return pf?.type === '府' ? 'pf_gov_fu' : 'pf_gov_zhou';
    if (role === 'mil') {
      if (pf?.type === '军') return 'pf_mil_zhijun';
      return pf?.type === '府' ? 'pf_mil_qianxia' : 'pf_mil_dujian';
    }
    return null;
  }

  if (officeId.startsWith('county:')) {
    if (officeId.endsWith(':marshal')) return 'county_marshal';
    const cm = /^county:([^:]+)$/.exec(officeId);
    const c = cm ? state?.counties?.[cm[1]] : undefined;
    if (c && c.type !== '县') return 'county_fort';
    return 'county_magistrate';
  }
  return null;
}

/**
 * 是否构成显式路线图上的「下一迁之职」（严格逐级，不跳阶）。
 * 边境道防御使升经略使优先本道副贰转正，但本道无阙时允许跨道升补其余经略使，
 * 不堵死升迁路线；本道优先由择阙排序保证，此处只判路线合法性。
 */
export function isRouteNextCareerStep(
  fromOfficeId: string | null | undefined,
  targetOfficeId: string,
  state: GameState,
): boolean {
  const from = resolveCareerNode(fromOfficeId, state);
  const to = resolveCareerNode(targetOfficeId, state);
  if (!from || !to) return false;
  return CAREER_EDGE_SET.has(`${from}>${to}`);
}

/** 按察御史晋升内地监察御史：硬性要求本任至少历经两次考课 */
export function requiresTwoAppraisalsForPromotion(
  fromOfficeId: string | null | undefined,
  targetOfficeId: string,
  state: GameState,
): boolean {
  return resolveCareerNode(fromOfficeId, state) === 'pf_censor'
    && resolveCareerNode(targetOfficeId, state) === 'dao_censor_inland';
}

/**
 * 是否属「同一官职的换任地」：按迁转路线节点判定，节点相同即官职不变。
 * 供本任考课届数使用——按察御史换任地仍任按察御史时续算、不清零，
 * 唯有离任该官职（升内地监察御史或改任他职）才清零。
 */
export function isSameOfficeKindForTenure(
  fromOfficeId: string | null | undefined,
  toOfficeId: string | null | undefined,
  state: GameState,
): boolean {
  if (!fromOfficeId || !toOfficeId) return false;
  if (fromOfficeId === toOfficeId) return true;
  const from = resolveCareerNode(fromOfficeId, state);
  const to = resolveCareerNode(toOfficeId, state);
  return Boolean(from && to && from === to);
}
