/**
 * 皇帝直授官职口径（v2.2）
 *
 * 这些职「只参与考课、不参与常规升迁链路」——出缺由皇帝从官员池直接钦点，
 * 不走考课擢补择阙、也不生成常规荐举折。三处共用本表，避免各写一份 ID 清单：
 *   1) governanceAppraisal.appraisalStreamOf：近臣/观风参议考课分流；
 *   2) appraisalPlacement.findAppraisalVacancy：考课择阙排除（修偏差 B：
 *      此前四宦官用具体 ID、宗正寺卿用 zongzheng_qing，未落在旧前缀排除表里，
 *      出缺时会被误判为可擢升、进优叙折，落地又被派系锁/祖制拒绝，形成"准奏却落不了地"）；
 *   3) 荐举路由口径说明（见 staticData 的 nominationRoute='none'）。
 *
 * 补人兜底仍在、不受本表影响：
 *   - 殿前司走 guardCommanderRules 的皇子/皇弟/宿卫太监暂署独立安置链；
 *   - 宗正寺卿、四宦官、观风参议走卷宗钦点，候选池由 eligibleCandidatesForOffice 提供。
 */

/** 近臣：殿前司、提举皇城司、宗正寺与内侍四职（考课入 courtier 折） */
export const COURTIER_OFFICE_IDS: ReadonlySet<string> = new Set([
  'dianqiansi',
  'chenghuangsi',
  'zongzheng_qing',
  'bingbi_taijian',
  'jianjun_dugong',
  'suwei_taijian',
  'xuncha_zhongshi',
]);

/** 观风参议：地方乡绅代表，皇帝直授、三年一任（考课入 guanfeng 折） */
export const GUANFENG_OFFICE_IDS: ReadonlySet<string> = new Set([
  'guanfeng_1',
  'guanfeng_2',
  'guanfeng_3',
]);

/** 全部皇帝直授职：考课擢补择阙一律排除，不得从优等折补入 */
export const DIRECT_APPOINT_OFFICE_IDS: ReadonlySet<string> = new Set([
  ...COURTIER_OFFICE_IDS,
  ...GUANFENG_OFFICE_IDS,
]);

/**
 * 外朝列席排除：内侍四职属内廷，只随近臣考课折进呈，不列宣政殿大朝会朝班。
 * 口径仅这四个宦官职——殿前司都指挥使、提举皇城司、宗正寺卿虽同属近臣考课，
 * 但为外朝可列席/可奏事之职，不在排除之列；观风参议为地方乡绅代表，亦不受影响。
 * 此处为单一真相源：大朝会列席、朝班公问、定性意见、辖区陈情候选共用，勿在 courtCeremony 里另写清单。
 */
export const EXTERNAL_COURT_EXCLUDED_EUNUCH_IDS: ReadonlySet<string> = new Set([
  'bingbi_taijian',
  'jianjun_dugong',
  'suwei_taijian',
  'xuncha_zhongshi',
]);
