/**
 * 奏章分流
 *
 * 宣政殿：军国大事、急递、不办有后果者。朝臣在侧，以备咨询。
 * 紫宸殿：常规折子、密折与内廷私事。人不在殿，直接落笔。
 *
 * 本模块只做「归类」，两殿各自按归类过滤 state.memorials
 * 避免在任何一处写死白名单导致两边遗漏或重复。
 */
import { Memorial } from '../types/game';

/** 归宣政殿面议的奏章类型（其余全部归紫宸殿） */
export const XUANZHENG_MEMORIAL_KINDS: ReadonlySet<Memorial['kind']> = new Set<Memorial['kind']>([
  'accession_shiyi',              // 先帝拟谥
  // 皇后册立折回归宣政殿（两殿现共用 MemorialDesk，分组册立 UI 已可用）
  // 具体按位号在 isXuanzhengMemorial 中区分：仅皇后档走此殿，贵妃/淑妃等补选仍留紫宸殿。
  'accession_guards',             // 皇弟典禁军
  'minister_shiyi',               // 辅臣谥议
  'campaign_settlement',          // 战争凯旋裁定
  'war_report',                   // 战后军报知会：出兵/钱粮/战死/战果，御览存档
  'royal_peerage',                // 宗室封爵：皇子成年定封，国本大事面议
  'territory_naming_request',     // 新附之地请赐名：军国拓土，御前钦定
  'new_territory_officials',      // 新附州县首任铨官
  'new_territory_grace',          // 新附善后：钦定休养生息年限
  'crisis_event',                 // 派系越线 / 皇弟交权
  'royal_coup_warning',           // v2.5 宗藩异动：宫变前预警，军国大事面议
  'imperial_disobedience',        // 封还诏书疏（政事抗旨；军议另有恕不奉诏叙事）
  'supervisor_dispute',           // 监军争端
  'mutual_impeachment',           // 边境文武互劾
  'high_office_recommendation',   // 高层官职荐举
  'central_nomination_request',   // 中枢阙奏请廷推折：吏部/兵部奏请廷推，无合例先权署
  'long_vacancy_recommendation',  // 久缺兜底折：吏部催荐，御前钦点或留中
  'paired_vacancy_emergency',     // 道/州府文武并缺急递：御前逐职钦补
  'sangong_promotion',             // 三公荣养
  'honorary_promotion',           // v2.7 散官荣养：从二品/正三品/正四品官优礼虚衔、夺实权
  'sangong_restore',               // 危难起复
  'acting_review',                // 权署暂代复奏
  'top_rank_direct_appoint',      // 鼎甲/军功首功有阙直授折：放榜有对应县阙，奏请钦定
  'yin_special_promotion',        // 恩荫/难荫/府佐/戎佐四类正四品任上连续两考上等、由吏部/兵部奏报的特旨拔擢折
  'routine_ministry',             // 六部奏报与灾异请赈
  'lazy_governance',              // 怠政弹劾
  'purser_grant',                 // 户部请拨内帑济国用：国用大事，朝臣在侧面议
  'shumi_emergency',              // 枢密院两使并缺军国急递（宣政殿有专用处置席）
  'shumi_resign',                 // 枢密使乞休：军国中枢去留，宣政殿面议
  // 治所迁移与州府失守急递，虽为 advisory 仅告知，仍属边防军国动态，归宣政殿面议
  'seat_relocation',              // 治所迁移急递
  'prefecture_lost',              // 州府失守急递
  'disaster_urgent',              // 地方急递·灾异请赈折：灾情不办立酿流民民变，归宣政殿面议
]);

/** court_event 中归宣政殿的模板：急递、灾异、军国边务、封驳争议 */
export const XUANZHENG_COURT_EVENT_IDS: ReadonlySet<string> = new Set([
  'grain_hoarding',            // 粮价骤涨囤积
  'arsenal_fire',              // 军器监失火
  'border_defectors',          // 边将乏人 / 塞外部落归附
  'coastal_pirates',           // 倭寇骚扰
  'nanman_caravan_raid',       // 南蛮劫掠
  'bumper_or_drought_omen',    // 岁星异象 / 祥瑞灾眚求言
  'border_skirmish_alert',     // 边衅急报
  'river_fund_embezzle',       // 河渠侵盗
  'refugee_migration',         // 流民迁徙
  'tax_transport_bandits',     // 边饷转运遇盗
  'iron_mine_discovery',       // 矿冶
  'mint_coinage',              // 钱法
  'shizhong_veto_reform',      // 封驳诏书争议
  'secret_sect',               // 秘密教门，不办易酿民变
  'canal_silt',                // 漕渠淤塞，军国转输
  'border_horse_market',       // 边贸马市，关涉边防战马
  // 叛乱/南蛮平定为军国戡乱大事，边饷转运/边谍/空饷/科场舞弊涉边防与铨政，归宣政殿面议
  'rebellion_crisis',          // 叛乱戡乱危机
  'nanman_pacification',       // 南蛮平定
  'border_supply_convoy',      // 边饷转运
  'frontier_spy_network',      // 边谍网络
  'ghost_soldiers',            // 军中吃空饷
  'exam_scandal',              // 科场舞弊
]);

/**
 * 立后妃折按位号分流：皇后册立是国本大事，归宣政殿面议
 * 贵妃、淑妃、德妃、贤妃等妃嫔补选与三十岁广选仍属内廷私事，留紫宸殿。
 * 判位号优先看候选/分组的 rank；旧档迁移可能给补选折补上三档分组
 * 故有 consortCandidates 时以其 rank 为准，避免妃嫔补选被误判成皇后。
 */
function consortsMemorialInvolvesEmpress(m: Memorial): boolean {
  const cands = m.consortCandidates;
  if (Array.isArray(cands) && cands.length > 0) {
    return cands.some((c) => c.rank === '皇后');
  }
  const groups = m.consortSelectionGroups;
  if (Array.isArray(groups) && groups.length > 0) {
    return groups.some((g) => g.rank === '皇后');
  }
  return false;
}

/** 外交折一律视为军国大事，归宣政殿 */
export function isXuanzhengMemorial(m: Memorial): boolean {
  if (m.kind === 'court_event') {
    const tid = m.eventTemplateId ?? '';
    if (tid.startsWith('diplomacy_')) return true;
    // 贪腐链属密查回报，留紫宸殿
    if (tid.startsWith('corruption_chain:')) return false;
    return XUANZHENG_COURT_EVENT_IDS.has(tid);
  }
  if (m.kind === 'accession_consorts') {
    return consortsMemorialInvolvesEmpress(m);
  }
  return XUANZHENG_MEMORIAL_KINDS.has(m.kind);
}

/** 折子归属的可读标签，用于两殿提示文案 */
export function getMemorialVenue(m: Memorial): '宣政殿' | '紫宸殿' {
  return isXuanzhengMemorial(m) ? '宣政殿' : '紫宸殿';
}

/**
 * 奏章排序优先级（单一数据源）。
 * 此前宣政殿 XuanzhengHall 与批阅台 MemorialDesk 各存一张、口径分叉：
 * 后者多列 guanfeng_recommendation / marriage_shortlist / wedding_request
 * 致同类折在两殿排序不同。现统一于此，急递置顶、礼仪例行在后。
 */
export const MEMORIAL_PRIORITY: Partial<Record<Memorial['kind'], number>> = {
  imperial_disobedience: 0,
  royal_coup_warning: 0.5, // 宗藩异动急折：紧随抗旨之后，宫变前的处置窗口
  crisis_event: 1,
  disaster_urgent: 1.2, // 灾异请赈急递：紧随朝堂急变，须速决免生流民民变
  disaster_concealment: 1.8, // 灾情风闻急折：听言即须遣使按验
  disaster_investigation: 2.15, // 勘灾回报折：紧接着处置赈济或按问
  campaign_settlement: 2,
  war_report: 2.1, // 战后军报：紧随凯旋裁定之后
  royal_peerage: 2.2,
  royal_recall: 2.25, // 回京补阙：紧随封爵折，留京亲王尽殁且储位或禁军有缺时调藩王还京
  guard_replacement: 2.26, // 禁军血亲替换：紧随回京补阙，考课下下且有合格血亲可换时才出折
  zongzheng_replacement: 2.265, // 宗正寺卿替换：紧随禁军血亲替换，考课下下且有合格远支宗室可换时才出折
  territory_naming_request: 2.5,
  new_territory_officials: 2.7,
  new_territory_grace: 2.8, // 新附善后：紧随铨官折，定休养年限
  supervisor_dispute: 3,
  mutual_impeachment: 4,
  huangchengsi_transfer: 4.5, // 皇城司移文请付法司：密档在案，急递
  accession_shiyi: -1, // 登基首朝议谥为军国大事，急递组内绝对置顶
  accession_guards: 5,
  accession_consorts: 6,
  marriage_shortlist: 6,
  wedding_request: 6,
  paired_vacancy_emergency: 1.5, // 文武主官并缺：急递置顶，先于常规荐举折
  central_nomination_request: 6.9, // 中枢阙奏请廷推折：紧随急递、先于常规高层荐举折
  high_office_recommendation: 7,
  long_vacancy_recommendation: 7.2, // 久缺兜底：常规荐举之后、府州折之前
  prefecture_recommendation: 7.5,
  guanfeng_recommendation: 7.8,
  shumi_emergency: 7,
  acting_review: 8,
  top_rank_direct_appoint: 7.9, // 鼎甲/首功有阙直授：紧随文武并缺急递、先于常规荐举折
  yin_special_promotion: 8.2, // 出身特旨：紧随权署复奏
  sangong_promotion: 9,
  honorary_promotion: 9,   // 散官荣养：紧随三公荣养
  sangong_restore: 9,
  elder_return: 9.5,
  minister_shiyi: 10,
  yin_investigation: 11,
  eunuch_supplement: 11.9, // 内廷选补：紧随恩荫折
  wukeju_record: 12.15, // 武科登科录：知会折，随人事折之后
  yin_petition: 12,
  nanyin_petition: 12.05, // 难荫奏请：紧随常例恩荫折
  sinecure_recall: 12.1, // 鼎甲特旨起复：人事折，先于县级荐举
  dali_review: 12.2, // 大理寺覆核追雪：紧随起复折之后
  county_recommendation: 13,
  county_impeachment: 12.5,
  recommendation_neglect: 12.2, // 道府怠于荐才风闻折：紫宸殿优先于县级弹劾
  court_event: 14,
  routine_ministry: 15,
  tuntian_report: 15,
  tuntian_deploy: 15.2, // 镇军移屯实边折：紧随屯田比例折之后
  appraisal_report: 16,      // 第一批：文／武考课折（单一「依议施行」；旧档优叙折同类）
  appraisal_censure: 16.1,   // 第一批：旧档劾处折兼容
  courtier_appraisal: 16.2,  // 第一批：近臣考课折（入内内侍省都知署名）
  contested_slot_choice: 16.25, // 第一批：同分争阙钦定折，随考课折一并上奏、逐折钦定
  merit_displacement: 16.3,  // 第一批：旧档优等腾阙折兼容
  rotation_report: 16.4,     // 第二批：文／武轮转折（第一批批复落位后基于真实存档生成；旧档秩满折同类）
  retirement_request: 17,
  mourning_notice: 17,
  royal_naming: 18,
  faction_protest: 19,
  guanfeng_petition: 19,
  sacrifice_reminder: 20,
};

/** 两殿共用的折子排序：急递在前，同级按编号，再同级按季次倒序 */
export function compareMemorialPriority(a: Memorial, b: Memorial): number {
  const pa = MEMORIAL_PRIORITY[a.kind] ?? 14;
  const pb = MEMORIAL_PRIORITY[b.kind] ?? 14;
  if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
  if (pa !== pb) return pa - pb;
  // 同批折子：文官在前、武官在后，保证批阅顺序稳定可预期
  if (a.appraisalTrack !== b.appraisalTrack) {
    const rank = (t?: 'civil' | 'military') => (t === 'civil' ? 0 : t === 'military' ? 1 : 2);
    return rank(a.appraisalTrack) - rank(b.appraisalTrack);
  }
  return b.turn - a.turn;
}

/** 奏章类型可读标签（宣政殿 / 紫宸殿共用单一数据源） */
export const MEMORIAL_KIND_LABELS: Partial<Record<Memorial['kind'], string>> = {
  high_office_recommendation: '高层荐举',
  central_nomination_request: '中枢奏请廷推',
  long_vacancy_recommendation: '久缺催荐',
  vacancy_notice: '出阙提醒',
  prefecture_recommendation: '府州荐举',
  guanfeng_recommendation: '观风荐举',
  county_recommendation: '县官举荐',
  county_impeachment: '弹劾知县',
  mutual_impeachment: '文武互劾',
  crisis_event: '朝堂急变',
  royal_coup_warning: '宗藩异动',
  campaign_settlement: '边战凯旋',
  war_report: '战后军报',
  royal_peerage: '宗室封爵',
  royal_recall: '藩王回京补阙',
  guard_replacement: '禁军血亲改掌',
  zongzheng_replacement: '宗正寺卿改任',
  territory_naming_request: '新附赐名',
  new_territory_officials: '新附铨官',
  new_territory_grace: '新附善后',
  paired_vacancy_emergency: '文武并缺急递',
  mourning_notice: '丁忧请辞',
  retirement_request: '乞骸致仕',
  appraisal_report: '考课折',
  appraisal_censure: '吏部劾处',
  courtier_appraisal: '近臣考课',
  rotation_report: '更调折',
  contested_slot_choice: '争阙钦定',
  merit_displacement: '优等腾阙',
  court_event: '朝政议事',
  royal_naming: '宗室赐名',
  minister_shiyi: '辅臣议谥',
  sangong_promotion: '三公荣养',
  honorary_promotion: '散官荣养',
  sangong_restore: '危难起复',
  elder_return: '老臣请归',
  supervisor_dispute: '监军争端',
  shumi_emergency: '枢密院军国急递',
  shumi_resign: '枢密使乞休',
  acting_review: '权署复奏',
  top_rank_direct_appoint: '鼎甲有阙直授',
  imperial_disobedience: '恕不奉诏',
  yin_petition: '恩荫奏请',
  yin_investigation: '恩荫家风核查',
  nanyin_petition: '难荫奏请',
  eunuch_supplement: '内廷选补奏请',
  wukeju_record: '武科登科录',
  yin_special_promotion: '出身特旨拔擢',
  sinecure_recall: '鼎甲起复奏请',
  dali_review: '大理寺覆核',
  marriage_shortlist: '宗正赐婚名册',
  wedding_request: '奏请选妃',
  tuntian_report: '屯田比例奏请',
  tuntian_deploy: '移屯实边',
  routine_ministry: '六部奏报 · 灾异请赈',
  lazy_governance: '御史弹劾怠政',
  recommendation_neglect: '道府怠荐风闻',
  huangchengsi_transfer: '皇城司移文',
  accession_shiyi: '先帝拟谥',
  accession_consorts: '立后册妃',
  accession_guards: '皇弟典禁军',
  sacrifice_reminder: '三年祭祀提醒',
  faction_protest: '派系抗议',
  transport_relief: '转运请拨',
  purser_grant: '请拨内帑',
  guanfeng_petition: '观风参议陈情',
  royal_residence: '宗室出镇就藩',
  residence_plan: '皇子居地定议',
  heir_succession: '续立储位奏请',
  heir_primary: '请立东宫',
  harem_expansion: '广选妃嫔奏请',
  honorary_restore: '散官起复',
  seat_relocation: '治所迁移急递',
  prefecture_lost: '州府失守急递',
  official_impeachment: '御史纠劾',
  goudang_rotation: '勾当公事更替',
  intel_establishment: '请置察微局',
  disaster_urgent: '灾异请赈急递',
  disaster_investigation: '勘灾回报',
  disaster_concealment: '灾情风闻',
  keju_record: '登科录',
};

export function getMemorialKindLabel(kind: Memorial['kind']): string {
  return MEMORIAL_KIND_LABELS[kind] ?? '朝廷奏章';
}

