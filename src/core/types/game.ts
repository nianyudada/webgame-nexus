export type Season = '春' | '夏' | '秋' | '冬';

export type FactionId =
  | 'imperial'  // 皇权 / 亲信宗室
  | 'qingliu'   // 清流
  | 'xungui'    // 勋贵
  | 'shijia'    // 世家
  | 'haoqiang'  // 豪强
  | 'eunuch';   // 宦官

// 孤臣：不属于任何派系的中低层官员，占约15%
export const IS_LONE_OFFICIAL_RATE = 0.15;

export type EntryPath = '科举' | '荫补' | '举荐' | '吏员迁转' | '内廷选入' | '宗室授爵' | '军功';

// ==== 官员六性格（外在行事风格，后台分类，终身固定，不设探查） ====
export type PersonalityType =
  | 'strong'      // 强硬（骨鲠）—— 激烈谏言、可抗旨、易弹劾、难游说
  | 'steady'      // 持重（稳重）—— 折中守旧、不抗旨、游说中等
  | 'weak'        // 软弱（随众）—— 附和主流、不抗旨、易游说
  | 'adaptable'   // 机变（圆滑）—— 观望留余地、不硬抗、利动
  | 'upright'     // 刚直（忠谨）—— 礼法为先、检举不法、反复上书、不抗旨、极难游说
  | 'greedy';     // 贪鄙（私念）—— 逐私利、易贪腐、极易游说

/** 情报可信度补丁：内部反侦察特质，不在官员面板直接展示 */
export type CounterIntelTrait = 'evasive' | 'careless' | 'destroyer';

/** 互证定性标签：只给文字，不输出内部分数 */
export type IntelCorroborationLabel = '孤证未足' | '另有旁证' | '互证相合' | '互见抵牾';

/** 性格生成权重（合计100）：持重35 软弱20 机变20 强硬12 刚直8 贪鄙5 */
export const PERSONALITY_WEIGHTS: Record<PersonalityType, number> = {
  steady: 35, weak: 20, adaptable: 20, strong: 12, upright: 8, greedy: 5,
};

export interface PersonalityMeta {
  id: PersonalityType;
  name: string;
  alias: string;       // 括号别名，如"骨鲠"
  /** 游说难度 0-100：越高越难被说动 */
  persuasionResistance: number;
  /** 抗旨倾向：仅强硬>0，分档浮动的基准 */
  defiance: number;
  /** 主动发言倾向 0-100 */
  outspoken: number;
  /** 弹劾倾向 0-100 */
  impeachBias: number;
  summary: string;
}

export const PERSONALITY_META: Record<PersonalityType, PersonalityMeta> = {
  strong: {
    id: 'strong', name: '强硬', alias: '骨鲠', persuasionResistance: 82, defiance: 26, outspoken: 82, impeachBias: 78,
    summary: '本派利益受损则激烈谏言，有概率拒诏；易弹劾对立派系，极难游说。',
  },
  steady: {
    id: 'steady', name: '持重', alias: '稳重', persuasionResistance: 50, defiance: 0, outspoken: 28, impeachBias: 22,
    summary: '不涉根本利益不主动发言，折中保守、多循旧制，几乎不抗旨。',
  },
  weak: {
    id: 'weak', name: '软弱', alias: '随众', persuasionResistance: 20, defiance: 0, outspoken: 12, impeachBias: 8,
    summary: '极少率先开口，主流意见既明则附和；不会抗旨，最易游说。',
  },
  adaptable: {
    id: 'adaptable', name: '机变', alias: '圆滑', persuasionResistance: 38, defiance: 0, outspoken: 34, impeachBias: 30,
    summary: '形势不明则观望，发言留余地，不硬抗圣旨，有利可图时动摇。',
  },
  upright: {
    id: 'upright', name: '刚直', alias: '忠谨', persuasionResistance: 92, defiance: 0, outspoken: 62, impeachBias: 68,
    summary: '以礼法公义为先，虽涉同党亦检举不法；反复上书但奉诏而行，极难游说。',
  },
  greedy: {
    id: 'greedy', name: '贪鄙', alias: '私念', persuasionResistance: 12, defiance: 0, outspoken: 30, impeachBias: 18,
    summary: '有利则奔走，无利则敷衍；更易触发贪腐事件，最易被游说。',
  },
};

export type AgeStage = '襁褓' | '童子' | '少年' | '壮年' | '中年' | '老年' | '耄耋';

export type AppraisalGrade = '上上' | '上中' | '中' | '中下' | '下下';

/** 中下等诫勉清单的一届存档，只入台账不占批折队列 */
export interface AppraisalAdmonitionRecord {
  turn: number;
  year: number;
  entries: Array<{
    officialId: string;
    name: string;
    officeLabel: string;
    score: number;
  }>;
  notes?: string[];
}

export type OfficialStatus =
  | 'active'      // 在任
  | 'reserve'     // 候缺/待选
  | 'mourning'    // 丁忧（27月=9回合）
  | 'suspended'   // 停职待勘
  | 'retired'     // 致仕
  | 'demoted'     // 贬谪待起复
  | 'imprisoned'  // 下狱
  | 'exiled'      // 流放
  | 'dismissed'   // 削职为民
  | 'sinecure'    // v2.5 候补冗员外放县佐：不支俸、不参与铨选考课、不占官缺，仍计入生命周期
  | 'halted'      // 停铨：文武待铨官年满五十五仍未补实缺，退出铨选序列、停发候缺廪给，仍计入生命周期
  | 'dead';       // 身故

export type IntelLevel = 0 | 1 | 2; // 0=未知底细, 1=御史粗查/日常略知, 2=中使详查/深知底细

export type HallId =
  | 'home'       // 宫城主页（宫城俯瞰大图）
  | 'xuanzheng'  // 宣政殿（正衙·临朝议政：朝会廷议、拟谥奏事）
  | 'zichen'     // 紫宸殿（内廷·独断：批阅奏章、密折召见）
  | 'chengwen'   // 澄闻殿（西列前列·考问：回京述职官员问询）
  | 'huangchengsi' // 皇城司（西列后列·缉察：宫城宿卫、官员卷宗）
  | 'zongzheng'  // 宗正寺
  | 'shumi'      // 枢密院
  | 'wenhua'     // 崇文殿
  | 'dasinong'   // 司农寺
  | 'yuqin'      // 清宁殿
  | 'zongmiao';  // 崇元庙（列祖本纪 + 先帝本纪 + 祭祀）

export type GamePhase =
  | 'TITLE_MENU'
  | 'SETUP'
  | 'PLAYING'
  | 'ENDGAME';

export type OfficeTier = 'central' | 'dao' | 'prefecture' | 'county';

/** 六部堂上：尚书省六部 */
export type MinistryId = 'libu_personnel' | 'hubu' | 'libu_rites' | 'bingbu' | 'xingbu' | 'gongbu' | 'dali_qing';

/** 部务指令 id（每部一条） */
export type MinistryOrderId =
  | 'rectify_staff' | 'audit_ledgers' | 'exam_supervise'
  | 'check_rolls' | 'review_cases' | 'build_works' | 'record_prisoners';

/** 六部某部的本季部务状态 */
export interface MinistryAffair {
  order?: MinistryOrderId;
  orderTurn?: number;
  lastOrderTurn?: number;
  effectNote?: string;
  cooldownUntil?: number;
}

/** 岁务题目：每部每年按局势择一，不在玩家侧展示内部标识 */
export type MinistryAgendaTopicId =
  | 'rectify_staff' | 'strict_appraisal'
  | 'audit_ledgers' | 'commerce_audit'
  | 'exam_supervise'
  | 'check_rolls' | 'frontier_reward'
  | 'review_cases' | 'clear_backlog'
  | 'river_defense' | 'disaster_repair'
  | 'record_prisoners' | 'review_capital_cases';

export interface MinistryAgendaProposal {
  ministry: MinistryId;
  topic: MinistryAgendaTopicId;
  name: string;
  summary: string;
  riskNote: string;
  costSilver: number;
  /** 由本部尚书派系与对口能力推得的定性档，不暴露系数 */
  suitability: '相宜' | '平平' | '相碍';
  vacant: boolean;
}

/** 差遣使成色：按才守与派系合态确定性判定，不向玩家暴露系数 */
export type MinistryEnvoyQuality = '得力' | '称职' | '勉强' | '偾事';
/** 差遣使来源：在任重臣兼领 / 两院待制复出 */
export type MinistryEnvoySource = '在任' | '待制';

/** 候选差遣使：只在春季择使时列出，不落盘 */
export interface MinistryEnvoyCandidate {
  officialId: string;
  name: string;
  source: MinistryEnvoySource;
  /** 玩家可见品级（正一品 / 从二品 / 正三品 …），旧档可能为一级/二级半等旧标签，展示层兜底转换 */
  rankLabel: string;
  /** 现职或待制原职 */
  officeLabel: string;
  factionLabel: string;
  suitability: '相宜' | '平平' | '相碍';
  note: string;
}

/** 已委任的差遣使：随项目落盘，旧档缺省无使臣 */
export interface MinistryEnvoyRecord {
  officialId: string;
  name: string;
  source: MinistryEnvoySource;
  rankLabel: string;
  officeLabel: string;
  quality: MinistryEnvoyQuality;
  note: string;
  costSilver: number;
  /** 委任回合，仅用于卷宗叙述 */
  assignedTurn: number;
}

export interface MinistryAgendaProject {
  ministry: MinistryId;
  topic: MinistryAgendaTopicId;
  name: string;
  holderId: string | null;
  holderName: string;
  stageNotes: string[];
  /** 已经督责的季节序号（春=0 不督，夏=1、秋=2 可督） */
  oversightTurns: number[];
  /** 立项时锁定的部务成效系数，岁终课报用；不向玩家展示 */
  baseFactor: number;
  /** 差遣使：春季可选，改派不重复收费；旧档缺省无使臣 */
  envoy?: MinistryEnvoyRecord;
  /** 录囚平反累计进度：只记录未满一整案的余数，凑足整案才扣减整数案数 */
  prisonClearProgress?: number;
}

export type MinistryAgendaGrade = '超额' | '如式' | '失举';

export interface MinistryAgendaReport {
  year: number;
  ministry: MinistryId;
  topic: MinistryAgendaTopicId;
  name: string;
  holderName: string;
  grade: MinistryAgendaGrade;
  effectNote: string;
  consequenceNote: string;
  /** 差遣使课报 */
  envoyName?: string;
  envoyQuality?: MinistryEnvoyQuality;
  envoyNote?: string;
}

export interface MinistryAgendaYear {
  year: number;
  proposals: MinistryAgendaProposal[];
  selected: MinistryId[];
  projects: MinistryAgendaProject[];
  reports: MinistryAgendaReport[];
}

export interface MinistryAgendaState {
  current?: MinistryAgendaYear;
  history: MinistryAgendaReport[];
}

export type CentralOfficeId =
  | 'shangshuling'    // 尚书令
  | 'zhongshuling'    // 中书令
  | 'shizhong'        // 侍中
  | 'libu_personnel'  // 吏部尚书
  | 'hubu'            // 户部尚书
  | 'libu_rites'      // 礼部尚书
  | 'bingbu'          // 兵部尚书
  | 'xingbu'          // 刑部尚书
  | 'gongbu'          // 工部尚书
  | 'yushi_zhongcheng'// 御史中丞
  | 'dali_qing'       // 大理寺卿（三品，三法司复核，掌刑名覆核与平反冤滞）
  | 'hanlin_xueshi'   // 翰林院学士
  | 'zongzheng_qing'  // 宗正寺卿
  | 'dasinong_qing'   // 司农寺卿
  | 'shumishi'        // 枢密使（二品）
  | 'shumi_fushi'     // 同知枢密院事（2.5 品，文臣佐枢，禁升枢密使）
  | 'shumi_qianshu'   // 佥书枢密院事（三品，武官入枢正途：经略使/京畿防御使→佥书→枢密使）
  | 'dianqiansi'      // 殿前司都指挥使
  | 'guanfeng_1'      // 观风参议（一）
  | 'guanfeng_2'      // 观风参议（二）
  | 'guanfeng_3'      // 观风参议（三）
  | 'bingbi_taijian'  // 入内内侍省都知
  | 'jianjun_dugong'  // 监军督公
  | 'suwei_taijian'   // 宿卫太监
  | 'xuncha_zhongshi';// 巡察中使

export interface OfficeDefinition {
  id: string;
  name: string;
  department: string;
  tier: OfficeTier;
  preferredFactions: FactionId[];
  contestedBy?: FactionId[];
  lockedFaction?: FactionId; // e.g., xungui for frontier military, eunuch for inner court, haoqiang for guanfeng
  weight: number;
  summary: string;
  riskNote: string;
  isMilitary?: boolean;
  isFrontierMilitary?: boolean;
  /** 荐举路由：高层空缺由谁主荐 */
  nominationRoute?: 'civil_local' | 'six_minister' | 'military' | 'san_sheng' | 'other_civil' | 'none';
  /** 是否禁止从本官升任枢密使（同知枢密院事专用） */
  cannotPromoteToShumishi?: boolean;
  /** 祖制红线：在册皇太子不得担任本实兵权职 */
  forbiddenHeir?: boolean;
}

/** 官员履历条目：每次任免、去职时写入，供三省长官资历门槛判定 */
export interface CareerRecord {
  officeId: string;
  officeLabel: string;
  startTurn: number;
  endTurn?: number;
  seasons: number;
  acting?: boolean; // 权字暂代期间的履历
}

/** 高层荐举折中的一位候选人及推荐人意见 */
export interface OfficeNominee {
  candidateId: string;
  candidateName: string;
  candidateFaction: FactionId;
  nominatorName: string;      // 主荐人姓名
  nominatorOffice: string;    // 主荐人职务
  nominatorFaction: FactionId;
  note: string;               // 推荐理由或附议意见
  endorsements?: { name: string; office: string; faction: FactionId; note: string }[]; // 联名/附议
  lacksSeniorExperience?: boolean; // 候选人不满足6季高级经历（只用于三省长官）
  isActingFallback?: boolean;      // 全部不合资格时的权署人选
  /** 同知枢密院事对枢密使人选的附议立场 */
  deputyStance?: 'agree' | 'disagree';
  deputyName?: string;
  deputyReason?: string;     // 反对原因 / 赞成理由
  deputyCounterCandidateId?: string; // 反对时另推的人选
  deputyCounterName?: string;
  deputyCounterReason?: string;      // 另推原因
  /** 三级官员低概率附议/异议的意见（叠入荐举折正文，不影响选项与忠诚） */
  peerOpinions?: { name: string; office: string; faction: FactionId; stance: 'agree' | 'disagree'; note: string }[];
}

/** 中央官部务实绩单条：只记可观测事实，不记定性评语 */
export interface DutyDeed {
  turn: number;
  kind: 'memorial' | 'relief' | 'project' | 'battle' | 'defeat';
  officeId: string;
  detail: string;
  /** 该笔对部务分的贡献（正功负过） */
  weight: number;
}

export interface Official {
  id: string;
  name: string;
  faction: FactionId;
  entryPath: EntryPath;
  age: number;
  lifespan: number;
  // Hidden 4D stats (0-100)
  admin: number;      // 治才
  military: number;   // 武略
  prestige: number;   // 声望
  ambition: number;   // 野心
  loyalty: number;    // 对皇帝个人忠诚度 (0-100)
  corruption: number; // 贪腐隐患 (0-100)
  intelLevel: IntelLevel;
  status: OfficialStatus;
  officeId: string | null;       // CentralOfficeId or local office key e.g. `dao:shuofang:anfushi`
  officeLabel: string;
  tenureSeasons: number;         // 本任已历季数
  /** 本任已历考课届数（按察御史晋升内地监察御史须满二考）；旧档缺省 0 */
  tenureAppraisalCount?: number;
  /** 历任官职履历（含本任），三省长官6季资历门槛据此判定 */
  careerHistory?: CareerRecord[];
  lastAppraisal?: AppraisalGrade;
  /** 终身标记：曾在三载考课中得下下，供辅臣录入录劣迹判定；旧档缺省 false。 */
  everLowestAppraisal?: boolean;
  /** 记名待擢——考课优等但无空阙留任者标记，日后有阙时铨选优先。旧档缺省 undefined。实授后清除。 */
  appraisalPending?: AppraisalGrade;
  /** 澄闻殿问对据实评语，年度考课时纳入分档 */
  auditNote?: string;
  mourningRemaining?: number;    // 丁忧剩余回合
  previousOfficeId?: string | null;
  dismissedCooldown?: number;    // 削职/贬官复起冷却
  neverReuse?: boolean;          // 永不叙用
  honoraryTitle?: string;        // 明升暗降虚衔（如“加同平章事”“太师”）
  /** 散官荣养虚衔（在册散官，厚禄不预政）；与 honoraryTitle 并存互不干扰 */
  honoraryRank?: HonoraryRank;
  /** 长期监视标记：弹劾/贪腐案留任密监的起始回合；密监期间贪迹可由皇城司加速查实。旧档缺省无。 */
  underLongTermWatchSince?: number;
  /** 翰林院／武英院待制：无过被顶替、暂未转任者记原职，遇同级阙优先起补 */
  displacedFromOfficeId?: string;
  /** 入两院待制录的回合（满 12 季自动改授低一级职） */
  displacedTurn?: number;
  /** 致仕计龄品级（1~6，含半级）：入两院待制录时记原任官职品级，在录候缺及自此起补后仍按原官品级计致仕年岁（免补阙后旋即致仕复增新阙）；旧档缺省无 */
  retirementRefGrade?: number;
  /** 三公危难起复后所任实职的 officeId；用于致仕线按三公 +2 年计 */
  restoredFromSangongTurn?: number;
  /** 一生只起复一次：已起复过则不可再起复 */
  sangongRestoredOnce?: boolean;
  retainedPastRetirement?: number; // 挽留超龄年数（隐性降效）
  salaryDockSeasons?: number;    // 夺俸剩余季数
  /** 致仕半俸：致仕时按原职名义季俸冻结的每季额（两），status='retired' 期间按季发放，转 dead 即停；旧档缺省 0 */
  retiredHalfSalary?: number;
  /** 考课绩优而无阙：加俸 20%/次，至多 2 次；有阙时优先擢官（旧档存量只读兼容，新档由本届俸禄增减档取代） */
  salaryBonusTimes?: number;     // 0~2
  /** 本届考课俸禄增减档：-1 减两成、0 不变、+1 加两成；每届重算、废除累计封顶，效力仅至本次考课周期结束；旧档缺省按存量只读兼容 */
  appraisalSalaryDelta?: -1 | 0 | 0.5 | 1;
  /** 曾削职为民：即便起复也只能从县级重新起；卷宗原官经历已取出，此标记保留 */
  wasCommoner?: boolean;
  /** 犯罪削职待入佞臣录标记（削职前官职+罪名），死后立恶谥折用；旧档缺省无 */
  pendingShame?: { officeLabel: string; crime: string; officeId?: string | null; martial?: boolean; grade?: number };
  /** 贬官前原品级（1~6，含半级），供"荐折只授原职降1~2级"限定 */
  demotedFromGrade?: number;
  /** 秩满轮转战事暂缓截止回合（≤3季）；到期后下一考课周期补判 */
  rotationExemptUntil?: number;
  /** 秩满「留任再一考」已用标记（限一次），旧档缺省 false；全员轮转后不再新写，留作旧档兼容 */
  rotationRetainedOnce?: boolean;
  /** 全员轮转：本道连续平调次数。满 1 且仍未升官/迁重者，下届强制外道调任；升官、同秩迁重或跨道即清零。 */
  rotationDaoLateralStreak?: number;
  /** 全员轮转：连续入池却留任原地的届数。满 2（连续两任 6 年未换地）者下届配对最高优先，确保第三次考课调任；实际迁转即清零。 */
  rotationStayedRounds?: number;
  /** 连续考得上上的届数；满 2 且无阙时触发优等腾阙折，非上上清零 */
  consecutiveTopAppraisals?: number;
  /** 连续考列上等（上上或上中）的届数；满 2 为荫叙及吏员出身特旨入中央的前提，跨任不清零，非上等清零；旧档缺省 0 */
  consecutiveHighAppraisals?: number;
  /** 连续考列中下的届数；满 2 视为最近一次考课为下、依例贬官，跨任不清零，非中下清零；旧档缺省 0 */
  consecutiveLowMiddleAppraisals?: number;
  /** 荫叙出身类别（恩荫/难荫）；与 entryPath='荫补' 并用，旧档缺省按「荫补出身」显示 */
  yinKind?: '恩荫' | '难荫';
  /** 荫叙子弟按治才/武略高低固化的分轨（文=翰林院、武=武英院）；旧档缺省按旧口径推断 */
  yinTrack?: '文' | '武';
  /** 中下降等留任累计降等数（0~2，旧档缺省 0）；上上/上中实授或擢补时复一等 */
  demeritGradePenalty?: number;
  /** 下下贬入县级候补或削职为民的起复就绪回合；到期前不入候选池 */
  degradedUntilTurn?: number;
  /** 本届考课黜陟已落实的回合；防止跨折重复处置下下官 */
  appraisalSettledTurn?: number;
  patronId?: string;             // 举荐人/座师（P2-① 举荐信用挂载点；荫补走 patronOfficialId 父祖链）
  /** 举荐信用：绑定举荐人本人，褒扬/失察增减、每季向 0 慢衰减；旧档缺省 0。仅内部数值 */
  recommendationCredit?: number;
  /** 第3项：科举同年批次（内部派生值，不向玩家展示数值；非科举者为空） */
  examCohort?: number;
  hometownDaoId?: string;
  hasHeir: boolean;
  bio: string;
  scandalFlag?: boolean;         // 是否存在未发隐案
  cliqueTag?: string;            // 同乡/姻亲/门生标签
  // ==== V1.2 新增：官员档案与情报探查细化 ====
  isLoneOfficial?: boolean;      // 孤臣：不属于任何派系，占中低层15%
  probeTurn?: number;            // 最近一次被探查的回合（标记按年淡化，20回合后消失）
  personality?: PersonalityType;  // 六性格：终身固定，后台分类，不设探查、不显示标签
  /** 翰林院待诏：科举进士入馆后须经拔擢才进入候选池（不凭空上任） */
  hanlinWaiting?: boolean;
  /** 翰林待诏已教习次数（上限2次） */
  hanlinTeachCount?: number;
  /** 客观行为史实记录（谏言/抗命/弹劾/贪腐），逐条存档供翻查判断风格；不写"性格：强硬"之类定性文字 */
  conductLog?: ConductRecord[];
  /**
   * 中央官部务实绩台账：奏章办结/赈济到账/工程竣工/战事处置。
   * 仅中央官（无辖区）写入，供三载考课的部务证据线使用；旧档缺省不影响现有分数。
   */
  dutyDeeds?: DutyDeed[];
  /** 恩荫子弟的父祖官员ID（恩荫入仕者专属，用于"父祖派系鸣冤"与派系继承） */
  patronOfficialId?: string;
  /** 恩荫子弟的家族/父祖说明（写进卷宗，如"太尉李崇之孙"） */
  familyNote?: string;
  /** 对应玉牒宗室ID（皇弟等宗室官员专属，用于储君禁任实兵权职判定） */
  royalMemberId?: string;
  /** 皇权势力身份分层（血亲/远支/外戚）；旧档缺省者非宗室身份，不追溯重判。远支/外戚亦复用 royalMemberId 关联玉牒 */
  kinClass?: 'blood' | 'clan' | 'consort';
  /** 皇帝心腹近臣标记：由来、本出派系、入列回合；与宗室身份分列，心腹终究是臣僚、不享宗室权限。旧档缺省无 */
  confidant?: {
    sinceTurn: number;
    originFaction: FactionId;
    reason: '天子门生' | '战功亲拔' | '破格亲擢';
  };
  /** 本朝经实授非权署实职的次数（心腹门槛用 */
  courtAppointCount?: number;
  // ==== 家族图谱（按姓氏建族；父子/兄弟关系据实登记，不随机生成） ====
  /** 所属家族ID（对应 GameState.clans） */
  clanId?: string;
  /** 父亲官员ID（生父，可能不在官员表则省略） */
  fatherId?: string;
  /** 同族兄弟官员ID列表 */
  siblingIds?: string[];
  /** 子嗣官员ID列表（在朝为官者） */
  childrenIds?: string[];
  stanceSignals?: StanceSignal[]; // 被动表态记录：连续三次同方向才解锁派系标签
  dossierUnlocked?: boolean;     // 密档是否解锁（解锁后永久生效）
  hiddenSecrets?: string[];      // 密档隐秘记录：受贿、私蓄部曲、夺嫡站队等
  hiddenTrait?: string;          // 隐秘特质：清廉/贪墨/畏战/好大喜功/热衷结党
  dossierNotes?: string[];       // 外朝可见旧案卷：三法司会审、御史明查、族诛连坐等（可作弹劾证据）
  /** 御前私藏密查笔记（皇城司刺百官、中使暗查）。须经公文移交法司方为证据 */
  secretNotes?: string[];
  /** 钱粮承办官可靠度，与勾当官可靠度独立 */
  clerkReliability?: 'unreliable' | 'normal' | 'reliable';
  /** 情报可信度补丁·反侦察特质（内部字段，旧档缺省无特质） */
  counterIntel?: CounterIntelTrait;
  /** 先帝顾命老臣：到该季由引擎强制病逝，触发谥议玩法（仅开局预设一人） */
  fatedDeathTurn?: number;
  /** 预设生平事迹（开局随机生成，死时写入谥议档案） */
  presetDeeds?: string[];
  /** 县尉实体化：标识县级官实体身份（知县/县尉），供死亡回写平铺字段与关系判定 */
  countyRole?: 'magistrate' | 'marshal';
  /** 科举当榜出身：人物固有标记，外放县佐后仍随人留存；非科举者缺省 */
  kejuTier?: '一甲' | '二甲' | '三甲';
  /** 武科举当榜甲第：武科独有、与文科 kejuTier 分列；非武科者缺省 */
  wukeTier?: '一甲' | '二甲' | '三甲';
  /** 武科待诏：武一甲直接入池、二三甲入武英院待教习，散馆后方入候选 */
  wukeWaiting?: boolean;
  /** 武科散馆教习次数：二甲一次、三甲两次 */
  wukeTeachCount?: number;
  /** 冗员外放：所挂名县份ID，起复时据此销去县佐名录 */
  sinecureCountyId?: string;
  /** 一甲外放特旨起复已用标记（一生一次，驳回即作废）；旧档缺省 false */
  sinecureRecallUsed?: boolean;
  /** 武官入池时固化的功绩档位（入池定档、此后不随滚动榜重排） */
  meritTier?: '首功' | '次功' | '积功';
  /** 亲历克捷所录战功；武荫补据此可特旨升道级武职并入枢密院武职链；旧档缺省 false */
  warMerit?: boolean;
  /** 吏员迁转分轨（文=县署权署知县、武=武英院权署初级武职）；旧档按 military≥55 兜底推为武 */
  clerkTrack?: '文' | '武';
  /** 吏员权署考课合格后就地转正标记；转正后按常格铨选仍守出身天花板；旧档缺省 false */
  convertedFromClerk?: boolean;
}

export interface StanceSignal {
  turn: number;
  direction: FactionId | 'neutral';
  context: string;
}

/** 客观行为史实：只记发生了什么，不写性格标签；玩家据此自行推断官员风格 */
export interface ConductRecord {
  turn: number;
  year: number;
  type: '谏言' | '抗旨' | '弹劾' | '贪腐' | '附议' | '观望' | '述职' | '其他';
  text: string; // 客观话术，如"廷议加税事，上书力谏，言辞切直"
}

// ==== V1.2 新增：异族外交三项状态 ====
export interface DiplomacyState {
  factionId: FrontierFactionId;
  covenant: number;        // 盟约值 0-100
  covenantCeiling: number; // 盟约上限（背盟一次下降10）
  grudge: number;          // 记仇值：被击败/劫掠/背盟累积
  hawkPower: number;       // 主战派威望/兵力（隐藏，只由事件透露）
  dovePower: number;       // 主和派威望/兵力
  rulingFaction: 'hawk' | 'dove' | 'contested';
  yearlyTribute: boolean;  // 本年是否收到回赐/朝贡
  noTributeYears: number;  // 连续未回赐年数
  breachCount: number;     // 累计背盟次数
  internalFeudTurn?: number; // 内讧窗口开启回合
  marriageAlliance?: {      // 和亲记录
    type: '真公主' | '宗室女';
    memberName: string;
    turn: number;
    duration: number;       // 维持太平年数
  };
  /** V1.2：边境互市（常设第二收入渠道，开设后逐季抽税，亦可因背盟中断） */
  market?: {
    openTurn: number;
    duration: number;
    revenuePerSeason: number;
  };
  /** 第5项③ 亲我倾向 0-100（50 中性），与战和维度正交；隐藏，不直接展示；旧档缺省中性 */
  proOurInclination?: number;
  /** 战争状态。peace=未宣战（只能惩创）；war=已宣战（可羁縻/占领）。旧档缺省按"已在战争"豁免 */
  warState?: 'peace' | 'war';
  /** 本轮宣战起始季（满6季后或议和结束） */
  warStartTurn?: number;
  /** 第6项③ 质子/和亲风闻源（与联姻盟约并列，只进情报池，不改外交硬数值） */
  hostage?: {
    source: 'marriage' | 'court_debate';
    factionId: FrontierFactionId;
    memberName: string;
    type?: '真公主' | '宗室女';
    startTurn: number;
    duration?: number;
  };
}

// ==== V1.2 新增：外交事件数据 ====
export interface DiplomaticEventChoice {
  id: string;
  label: string;
  hint: string;
  costSilver?: number;
  costEnergy?: number;
  style?: 'primary' | 'secondary' | 'danger';
}

// ==== V1.2 新增：行为标签（列祖本纪复盘用） ====
export interface BehaviorTags {
 重用宦官: number;
 偏爱世家: number;
 疏远清流: number;
 从不兴兵: number;
 好遣使探查: number;
 屡兴大狱: number;
 长于理财: number;
 怠于临朝: number;
}

// ==== V1.2 新增：列祖本纪条目 ====
export interface AnnalsEntry {
  id: string;
  recordedAt: string;
  /** 同一局终局的稳定指纹（旧条目缺省）；用于防止同一终局重复录入崇元庙 */
  sourceKey?: string;
  // 题头
  dynastyName: string;
  eraName: string;
  emperorName: string;
  templeName: string | null;
  posthumousChar: string;
  fullTitle: string;
  reignYears: number;
  reignTurns: number;
  eraStart: number;
  eraEnd: number;
  difficultyLabel: string;
  recorded: boolean;
  // 在位概要
  dimensions: LegacyScores;
  totalScore: number;
  endingTags: string[];
  // 大事纪略
  /** category 可选，旧本纪条目缺字段时归为「旧纪」 */
  notableChronicles: { year: number; season: Season; text: string; category?: string }[];
  // 国史评断
  historyParagraphs: [string, string, string, string];
  /** 第7项②：后朝史官评价（第五段，三类亡国/宫变结局） */
  successorComment?: string;
  /** 第7项①：得失之鉴摘录 */
  eventTagReview?: string[];
  posthumousMeaning: string;
  // 本局得失
  behaviorTags: string[];
  // 玩家手记
  note: string;
}

// ==== V1.2 新增：后妃影响力（补强后宫系统） ====
// 注：Consort 接口中的 favor 保留，另加影响力与怨望

/** 高层官职空缺待荐举队列 */
export interface VacancyRecord {
  officeId: string;
  reason: NonNullable<OfficeSlot['vacancyReason']>;
  turn: number;
}

export interface OfficeSlot {
  officeId: string;
  holderId: string | null;
  vacantSeasons: number;
  /** 权字暂代：该员未满足高级任职资历，职务前加“权” */
  acting?: boolean;
  /** 空缺原因（战死/病故/致仕/丁忧/贬官/罢免/迁转/秩满），用于触发荐举 */
  vacancyReason?: 'battle_death' | 'death' | 'retirement' | 'mourning' | 'demotion' | 'dismissal' | 'transfer' | 'rotation';
}

export type DaoId =
  | 'jingji'
  | 'shuofang'
  | 'hanning'
  | 'qinglan'
  | 'xuanhe'
  | 'taining'
  | 'chengping';

export type PrefectureType = '府' | '州' | '军' | '羁縻州';
export type CountyType = '县' | '寨' | '堡';

export interface CountyData {
  id: string;
  name: string;
  type: CountyType;
  prefectureId: string;
  daoId: string;
  isFrontierFort: boolean;
  taxBase: number;          // 额定夏秋每季基础赋税（两）
  hiddenLandRate: number;   // 豪强/世家隐田比例 (0 - 0.55)
  /** 兵燹荒芜率 (0 - 0.4)；失守/围城抛荒、收复后逐年复垦，田赋按 (1−此率) 折算。旧档缺省 0 */
  warFallowRate?: number;
  /** V1.2：在册人丁（口）与隐漏人丁；清查人丁可把隐丁转为在册丁，直接增税 */
  registeredPop?: number;
  hiddenPopRate?: number;   // 隐漏人丁比例 (0 - 0.5)
  /** V1.2：商业发展度（0-100），由商埠、互市、市舶与治安推动，决定杂课与商税 */
  commerce?: number;
  security: number;         // 治安 (0-100)
  morale: number;           // 民心 (0-100)
  refugees: number;         // 流民数
  magistrateId: string | null; // 知县 / 寨主 / 堡监押
  magistrateFaction: FactionId | null;
  magistrateAdmin: number;
  magistrateCorruption: number;
  magistrateName: string | null;
  /** 教学缺额县的前任县令姓名，仅供 UI 显示，不参与实体化/缺额判定 */
  formerMagistrateName?: string;
  magistrateTenure: number;
  /** 郡王食邑：该县部分田赋与杂课划归王府，不再入国库 */
  fiefOwnerRoyalId?: string;
  fiefLeakRate?: number;
  /** 知县性格（县级后台计算，人微言轻：主动发言概率低，单独召见可发言） */
  magistratePersonality?: PersonalityType;
  /** 知县卷宗档案ID（纳入 officials 池以便述职/召见时发言，平铺字段仍保留兼容） */
  magistrateOfficialId?: string;
  /** 冗员外放挂名县佐：无实体、不支俸、不占官缺，仅作候补去处与一甲特旨起复来源 */
  sinecureAssignees?: { id: string; name: string; source: string; year: number }[];
  /** 县尉：县级武官，主一县捕盗、治安与弓手，与知县同理（寨/堡为武职，不另设） */
  marshalId?: string | null;
  /** 县尉实体档案ID（纳入 officials 池以便卷宗可查，平铺字段保留兼容） */
  marshalOfficialId?: string;
  marshalName?: string | null;
  marshalFaction?: FactionId | null;
  marshalMilitary?: number;
  marshalCorruption?: number;
  marshalTenure?: number;
  marshalPersonality?: PersonalityType;
  vacantSeasons: number;
  underInvestigation: boolean;
  monitoredByEunuch?: boolean;
  manUnrest?: number;       // 改土归流新县的峒民怨恨 (0-100)
  /** 新附善后：休养生息年数（1/2/3）与结束季；期内不纳田赋商税、不入考课 */
  newTerritoryGraceYears?: 1 | 2 | 3;
  newTerritoryGraceEndTurn?: number;
  /** 税制：积欠银两（实收不足额累积，下季连本带欠追征） */
  taxArrears?: number;
  /** 税制：连续抗税季数 */
  taxResistance?: number;
  /** 青苗法：本县在贷青苗本银（秋税季连本带息收回，灾年豁免） */
  greenSproutLoan?: number;
  greenSproutTurn?: number;
  /** 乡评分层：当前展示标签 */
  gentryPattern?: GentryPattern;
  /** 乡评分层：本轮计算出的候选标签，连续两季一致才替换当前标签 */
  gentryPatternCandidate?: GentryPattern;
  /** 乡评分层：候选连续季数（内部滞回计数，不对玩家展示） */
  gentryPatternStreak?: number;
  /** 乡评分层：本县最近一次乡绅互检风闻出现的回合，用于连续两季防重复 */
  gentryTipLastTurn?: number;
  /** 第4项：本任县令对地方士绅/乡里的依附程度（0-100，旧档缺省派生） */
  magistrateAttachment?: number;
  /** 第4项：依附度当前归属的县令 id，用于识别换人；不是独立官职槽位 */
  attachmentHolderId?: string | null;
  /** 第4项：异地转任一次性扰动的回合；只在该季经 localUnrest 生效，季末清除 */
  attachmentTransferShockTurn?: number;
  /** 第4项：地方积案轻变量（0-12），只作为 localUnrest 修正源，不另开压力值 */
  caseBacklog?: number;
  /** 第4项：本县最近一次积案发酵的回合，用于同县至少隔三季 */
  caseBacklogLastFlareTurn?: number;
}

/** 乡评分层：不新增乡绅对象，只给现有县打定性标签 */
export type GentryPattern = 'single' | 'contested' | 'weak';

export interface PrefectureData {
  id: string;
  name: string;
  type: PrefectureType;
  daoId: string;
  isMilitaryZone: boolean; // 边地“军”不设文官
  isJimi?: boolean;        // 羁縻州不入夏秋两税正册，只纳年贡
  annualTribute?: number;
  governorOfficeId: string | null; // 知府/知州 (军为null)
  militaryOfficeId: string;        // 兵马钤辖/兵马都监/知军
  /** 按察御史（州府军级监察官，正五品）；新档建置，旧档缺省不补建 */
  censorOfficeId?: string;
  /** 新附之地：由域外据点改名建置，非旧版图；用于图例、奏报与新政抚恤 */
  isNewTerritory?: boolean;
  annexedTurn?: number;
  /** 异族占领：null/缺省为未失守；否则为占领方与失守季 */
  occupiedBy?: FrontierFactionId | null;
  occupiedTurn?: number;
  /** 本州府分防驻军（道兵额按州府分级配置；缺省时按道兵额公式兜底） */
  stationedTroops?: number;
}

export interface DaoData {
  id: DaoId;
  name: string;
  regionLabel: string;
  isFrontier: boolean;
  civilOfficeId: string;        // 观察使 / 安抚使
  militaryOfficeId: string;     // 防御使（内地）/ 防御使（边境守御）
  expeditionOfficeId?: string;  // 经略使（仅边境道）
  transportOfficeId?: string;   // 转运使（户部属官、驻道办事）；旧档缺失时由读档迁移补建
  /** 监察御史：每道一员，行政直属御史中丞，监察本道官员；旧档缺失时由读档迁移补建 */
  censorOfficeId?: string;
  troops: number;               // 驻军规模（边军/禁军/镇军）
  armyType: '禁军' | '边军' | '镇军';
  armyMorale: number;           // 士气 (0-100)
  grainStock: number;           // 本道仓储粮草
  fortification: number;        // 城防耐久 (0-100)
  /** V1.2：屯田——本道镇军用于屯田的比例（0-0.6），扩田亩增秋税但损战力 */
  tuntianRatio?: number;
  tuntianProposed?: number;     // 道里自报、待朝廷奏准的比例
  /** 已实际施加到田亩税基的屯田比例锚点，供减半/驳回按净额回退 */
  tuntianAppliedRatio?: number;
  /** 屯田已发的本道仓储粮，回退时按净额扣回 */
  tuntianGrainApplied?: number;
  /** 新募流民占本道兵额的比例（0-0.5），战力按 drafteeRatio×0.35 折减，每季×0.82 约4季转正 */
  drafteeRatio?: number;
  disaster: null | '旱灾' | '水患' | '蝗灾' | '疫病';
  disasterRelieved?: boolean;
  /** 灾情三档：小灾/中灾/大灾（影响田赋、流民、民心与持续季数） */
  disasterSeverity?: 'small' | 'medium' | 'large';
  /** 灾情剩余持续季数（小中新灾1季、大灾2季） */
  disasterTurnsLeft?: number;
  /** 本季灾情是否被本道长官瞒报（未发急递奏报） */
  disasterConcealed?: boolean;
  /** 瞒报者官员ID（该道观察使/安抚使） */
  disasterConcealerId?: string;
  /** 是否已由地方急递奏报到朝廷 */
  disasterReported?: boolean;
  /** 勘灾已得实据：皇城司密档/御史勘灾折/中使密查 */
  disasterVerified?: boolean;
  /** 灾情被隐瞒的累计季数（连续2季未被发现触发御史台风闻保底） */
  disasterHiddenTurns?: number;
  /** 本次灾情的唯一标识（用于台账精确回填，避免同地新灾覆盖旧灾记录） */
  disasterOccurrenceId?: string;
  /** 已兴修水利的到期季（该季之前水患减免流民） */
  waterWorksUntilTurn?: number;
  stallSeasons: number;         // 中使震恐导致短期政务停摆
  /** 当前治所所在州府 id；缺省=初始治所（本道第一个“府”）。治所府失守时临时迁移，收复后回归 */
  seatPfId?: string;
  /** 初始治所州府 id（不随战事改变，用于收复后回归） */
  originalSeatPfId?: string;
}

/** 征兵来源：stream=本道流民，cross_stream=跨道流民（仅镇军），civilian=本道良民（边军/禁军） */
export type RecruitSource = 'stream' | 'cross_stream' | 'civilian';

export type FrontierFactionId = 'beidi' | 'xirong' | 'nanman';

/** 异族战场特性：兵少而野战强，攻坚为短；用于敌情展示与战力结算 */
export interface FrontierBattleTrait {
  label: string;
  /** 野战特长倍率（草原、营地、部族游骑） */
  field: number;
  /** 攻坚/长围时被我军克制的倍率（越低越易围垮） */
  siege: number;
  /** 山地、林瘴等本地地形额外倍率 */
  terrain: number;
  feature: string;
  weakness: string;
}

export interface FrontierZone {
  id: string;
  factionId: FrontierFactionId;
  name: string;
  tierLabel: string; // 王庭/直属部/左部/右部/冬营地/夏营地/盟城/东境部/隘口/大峒...
  locationNote: string;
  nature: string;
  valueRisk: string;
  minSeasons: number;
  maxSeasons: number;
  difficulty: number; // 1-10
  status: 'hostile' | 'raided' | 'jimi' | 'annexed' | 'pacified';
  linkedDaoId: DaoId;
  /** 境内峒寨所系现有县（南蛮无独立领地，改土归流直接编入此县） */
  linkedCountyId?: string;
  /** 该据点敌兵额（人少之实，缺省按 difficulty 推算；新档由丁口×征兵率派生） */
  enemyTroops?: number;
  /** 异族丁口（人）。缺省旧档按 enemyTroops ÷ 征兵率反推，新档由 initGame 预置 */
  population?: number;
  /** 初始丁口，作为繁衍封顶（初始 ×2.2）基准；缺省按 population */
  initialPopulation?: number;
  /** 征兵率：北狄 0.20、西戎 0.18、南蛮 0.16；羁縻/互市时下调 */
  conscriptionRate?: number;
  /** 西戎三隘口：是否仍在我手（status 非 hostile 即为在手；此字段供 UI/文案同步 */
  passDefended?: boolean;
  /** 三隘失守季。失守当季不立刻暴露宣威/威远，下一季起才成为西戎前沿 */
  passLostTurn?: number;
  seasonalType?: 'winter_camp' | 'summer_camp';
  garrisonRequired?: boolean;
  /** 新附待名：凯旋裁定犁庭扫穴后、赐名折钦定前的中间态 */
  pendingNaming?: boolean;
  /** 北境长城玄朔关所属工段（仅竣工插入的据点使用） */
  greatWallSegmentId?: GreatWallSegmentId;
}

/** 北境玄朔关长城四段工程。旧档缺省=四段未建、关隘不存在。 */
export type GreatWallSegmentId = 'east' | 'middle' | 'west' | 'gate';
export type GreatWallSegmentStatus = 'unbuilt' | 'building' | 'built' | 'damaged';

export interface GreatWallSegmentState {
  status: GreatWallSegmentStatus;
  orderedTurn?: number;
  dueTurn?: number;
  silverSpent?: number;
  /** 遭袭顺延次数；不掷骰，供 UI 明示「工费追增」 */
  delayedSeasons?: number;
  extraSilverDue?: number;
  lastRaidTurn?: number;
}

export interface GreatWallState {
  segments: Record<GreatWallSegmentId, GreatWallSegmentState>;
  completedTurn?: number;
  /** 玄朔关失守季；失守当季为反应窗口，下一季三寨复开放 */
  passLostTurn?: number;
  /** 长城体系曾崩溃，收复后仍留残破余波 */
  breachedTurn?: number;
  restoredTurn?: number;
}

/** 殿前司直属禁军：独立于京畿道兵额，可单独出征、校阅与调拨 */
export interface ImperialGuardState {
  troops: number;
  morale: number;
  /** 第5项② 营伍风气：重军纪/尚游嬉/勋贵子弟充斥；旧档缺字段按士气派生 */
  barrackMood?: 'disciplined' | 'idle' | 'nobleCrowded';
  /** 第5项② 内部漂移分 -6~6；不展示，只驱动档位缓慢迁移 */
  barrackDrift?: number;
}

/** 战后军报台账（玩家侧成本/战损公开，不涉敌方黑箱；optional 旧档兼容） */
export interface WarLedger {
  committedTroops: number;   // 实际出兵人数
  silverSpent: number;       // 耗银（开拔费 + 每季补给 + 长围费）
  grainSpent: number;        // 耗粮（开拔粮饷 + 每季军粮）
  deaths: number;            // 累计战死（按兵籍前后差精确埋点）
  /** 打扫战场、核验军功后可知的歼敌数；旧档缺省不显示 */
  enemyKills?: number;
  /** 缴获折银与粮，按本役实耗封顶，只补军资不成盈利 */
  lootSilver?: number;
  lootGrain?: number;
  seasons: Array<{ turn: number; tier?: string; deaths: number; note: string }>;
}

export interface ActiveCampaign {
  id: string;
  factionId: FrontierFactionId;
  zoneId: string;
  zoneName: string;
  daoId: DaoId;
  /** 兵源：缺省为道兵；guard 为殿前司直属禁军 */
  armySource?: 'dao' | 'guard';
  commanderId: string;
  commanderName: string;
  /** 随主帅出征的本道武官名单（府州军武职、县尉、寨堡），出征时锁定。 */
  campaignOfficerIds?: string[];
  armyType: '边军' | '镇军' | '禁军';
  /** 战役性质。punitive=惩创（逐季削敌丁口，裁定只给击溃/招抚）；缺省/ conquest=征伐 */
  purpose?: 'punitive' | 'conquest';
  eunuchSupervisor: boolean;
  viaEdict?: boolean;                   // 是否经内侍都知中旨越过枢密使发起（触发中旨奖惩）
  /** 被中旨越过的主事者ID：跨季换帅后奖惩仍归原主事者 */
  edictChiefId?: string;
  /** 被越过时的职衔快照（避免换帅后按当前 holder 反推错标权署） */
  edictChiefLabel?: string;
  committedTroops?: number;             // 实际下令出兵人数（个位数统计）
  totalSeasons: number;
  elapsedSeasons: number;
  supplyHealth: number;    // 补给线健康度 (0-100)
  progressScore: number;   // 战局优势分
  extraSupplyCostPerSeason: number;
  commanderKilled?: boolean;
  /** 主帅阵亡的定性死因（战况/战法/补给等），供军报列明，不写概率 */
  commanderDeathCause?: string;
  eunuchInterfered?: boolean;
  /** 监军争端裁决为申斥/换人后中使收敛，本战役补给损耗再减 */
  supervisorChastened?: boolean;
  victoryTier?: '大胜' | '小胜' | '僵持' | '小败' | '大败'; // 野战五档（V1.2）
  siegeStrategy?: '强攻' | '长围';   // 围城两策（V1.2）
  commanderMismatch?: boolean;       // 将帅不和（监军冲突）
  reinforcementsArriving?: boolean;  // 援军解围中
  breachTurn?: number;               // 城破回合
  /** 战后军报台账（出征时初始化，逐季累计，战役结束转军报折） */
  warLedger?: WarLedger;
  /** 收复战役的目标失守州府；胜利时据此落地收复 */
  prefectureId?: string;
  logs: string[];
}

/**
 * 围城战乱损耗台账（玩家侧已发生成本，可在军报/编年中列明）。
 * 丁口之损进入原有人丁动态基数，此后照常按年初公式缓慢恢复，并非永久不补。
 */
export interface SiegeWear {
  populationLost: number;
  troopsLost: number;
  silverSpent: number;
  grainSpent: number;
}

/**
 * 异族跨季围城。攻方（异族）与玩家出征对称，逐季推进攻防分，满阈值城破、回落解围。
 * 与 ActiveCampaign（玩家出征）镜像：progressScore 为攻方优势分，0 解围 / 100 城破。
 */
export interface FrontierSiege {
  id: string;
  factionId: FrontierFactionId;
  prefId: string;
  prefName: string;
  daoId: DaoId;
  /** 围城开始季 */
  startTurn: number;
  /** 已围季数 */
  elapsedSeasons: number;
  /** 攻方优势分 0-100；≥100 城破，≤0 解围 */
  progressScore: number;
  /** 本季攻防定性档（定性文案用，不暴露精确概率） */
  lastTier?: '猛攻' | '相持' | '挫退';
  /** 是否已发过围城急折（每城仅首季发一次，危急再发一次） */
  siegeMemorialIssued?: boolean;
  criticalMemorialIssued?: boolean;
  /** 协防：已调赴此城的援兵（道ID→人数），城破/解围时按去留结算 */
  reinforcements?: { fromDaoId: DaoId; troops: number }[];
  /** 围城战乱逐季累计损耗 */
  wear?: SiegeWear;
  /** 本城守御裁决对损耗的修正系数 */
  wearFactor?: number;
  /** 守城战殁累积风险：官员ID→逐季累加的风险分，越围越险。 */
  casualtyRisk?: Record<string, number>;
  logs: string[];
}

/**
 * 镇军移屯实边：无战事镇军道调兵赴缺粮边道屯田。
 * 奏准即自兵源道 troops 扣减、边道登记屯田兵；每季产粮入边道仓储，满期归还兵源。
 */
export interface TuntianDeployment {
  id: string;
  /** 兵源：内地镇军道 */
  fromDaoId: DaoId;
  /** 屯田地：边境道 */
  toDaoId: DaoId;
  /** 移屯兵力（人），自兵源道 troops 扣除，不参与作战 */
  troops: number;
  /** 奏准当季 */
  startTurn: number;
  /** 满期归还当季（startTurn + seasons） */
  endTurn: number;
  /** 屯田季数 */
  seasons: number;
  /** 每季产粮（石，入边道 grainStock） */
  grainPerSeason: number;
}

export interface FrontierThreatState {
  factionId: FrontierFactionId;
  name: string;
  threatLevel: 1 | 2 | 3 | 4 | 5;
  threatLabels: [string, string, string, string, string];
  pressure: number; // 0-100 internal accumulator toward next threat level
  /** 本季是否遭大败：大败当季不再享征讨牵制减压，避免威胁净下降 */
  bigDefeatTurn?: number;
  /** 皇城司"监边境"最近密查回合：供边报口径与保底去重参考 */
  lastIntelTurn?: number;
  /** 去年此时全族丁口合计，用于大朝会奏报人口增减 */
  lastYearPopulation?: number;
}

/**
 * V1.3 胡虏相制：北狄与西戎互为世仇，一方对大靖用兵过猛时另一方可能相攻/分心。
 * 以二元组 key（如 'beidi_xirong'）索引，便于将来扩展到南蛮。
 */
export interface FactionRelationState {
  a: FrontierFactionId;
  b: FrontierFactionId;
  rivalry: number;    // 世仇度 0-100，越高越可能相攻；每次相攻后回落
  cooldown: number;   // 相攻冷却季数，>0 时不再触发
  lastDiscordTurn?: number; // 上次玩家离间的回合（离间冷却 12 季）
}

export type MemorialKind =
  | 'county_recommendation' // 县官/寨堡举荐奏章（皇权不下县）
  | 'mutual_impeachment'    // 边境文武互劾（安抚使 vs 经略使）
  | 'faction_protest'       // 破格任免/违制抗议
  | 'guanfeng_petition'     // 观风参议陈情
  | 'guanfeng_recommendation' // 观风参议出缺/三年届满荐举折（本道观察使/安抚使举荐，皇帝钦点）
  | 'crisis_event'          // 派系越线危机 / 边将乏人 / 违例监军 / 皇弟交权
  | 'royal_coup_warning'    // v2.5 宗藩异动：皇权低落+怨望宗室时先给一季处置窗口，未处置才可能宫变
  | 'appraisal_report'      // v2.2 优叙折：上上/上中有阙可迁者（决策驱动）
  | 'appraisal_censure'     // v2.2 劾处折：下下等听候圣裁（申饬或削职）
  | 'courtier_appraisal'    // v2.2 近臣考课小折：殿前司/皇城司/宗正/内侍等直领官
  | 'rotation_report'       // v2.1 地方官秩满当迁折（三年轮转，与考课同期另出）
  | 'contested_slot_choice' // 同分争阙钦定折：多处同分争阙各成一折，独立钦定（选甲）
  | 'merit_displacement'    // v2.1 优等腾阙折：连续两考上上而无阙，请圣裁降调/致仕腾位
  | 'retirement_request'    // 老臣请致仕
  | 'mourning_notice'       // 官员丁忧请辞（可夺情）
  | 'campaign_settlement'   // 跨季战事凯旋裁定（击溃/羁縻/改边道/改土归流）
  | 'war_report'            // 2026-12-07：战后军报知会（出兵/耗银/耗粮/战死/战果，single ack 归档）
  | 'royal_peerage'         // 宗室封爵：皇子成年必封亲王，留京参政/出镇食邑二选一（旧档暂缓兼容）
  | 'royal_residence'       // 第6项② 出镇就藩居地：按道钦点具体县（旧档三档兼容）
  | 'royal_recall'          // 回京补阙：留京亲王尽殁且储位或都指挥使有缺时，调出镇食邑亲王回京参政
  | 'guard_replacement'     // 禁军血亲考课下下且有合格血亲可替换时，请圣裁换掌禁军（被替换者保留亲王爵位）
  | 'zongzheng_replacement' // 宗正寺卿考课下下且有合格未仕远支宗室可替换时，请圣裁改任（被替换者回宗室候选）
  | 'residence_plan'        // 2026-12-05：皇子二十岁定就藩/留京/暂缓，留京后仍可从宗正寺补办
  | 'heir_succession'       // 2026-12-05：太子薨逝后宗正寺重奏立储，列候选嫡子/庶子钦点
  | 'territory_naming_request' // 新附之地请赐名：凯旋裁定犁庭扫穴后，主帅续奏三名三选一
  | 'new_territory_officials'  // 新附州县铨官折：知州/知府与武官候选，皇帝钦点首任
  | 'new_territory_grace'   // 新附善后折：玩家钦定休养生息 1/2/3 年
  | 'routine_ministry'      // 六部例行奏报与灾异请赈
  | 'tuntian_report'        // 各道自报镇军屯田比例，奏请朝廷准驳
  | 'tuntian_deploy'        // 2026-12-10：无战事镇军道移屯赴缺粮边道，奏请朝廷准驳
  | 'court_event'           // 季常朝政/边务/民生/密奏议事事件
  // ==== 登基首朝三事（礼部拟谥 / 吏部禁军 / 宗正立后妃）与后续补选 ====
  | 'accession_shiyi'       // 礼部尚书奏请为先帝拟谥（登基首朝，必须事）
  | 'accession_guards'      // 吏部尚书奏请皇弟暂领殿前司禁军（登基首朝）
  | 'accession_consorts'    // 宗正寺卿奏请立后妃（登基首朝 + 后妃死后补选）
  | 'heir_primary'          // 宗正寺奏请立嫡长子为皇太子（嫡长成年）
  | 'harem_expansion'       // 三十岁宗正寺奏请广选德妃贤妃（后宫扩至五人）
  | 'sacrifice_reminder'   // 三年祭祀 advisory（礼部上奏提醒，非待办）
  // ==== 三公 / 辅臣谥议 / 宗室赐名 ====
  | 'sangong_promotion'     // 三公荣养：吏部奏请升任不听话的重臣为太尉/司徒/司空
  | 'sangong_restore'       // 危难起复：三公起复实职奏章
  | 'honorary_promotion'   // v2.7 散官荣养：从二品/正三品/正四品官优礼虚衔、夺实权、厚禄
  | 'honorary_restore'     // v2.7 散官起复：有阙时玩家主动起复在册散官（代价逐次递增）
  | 'elder_return'         // 国难平息：起复老臣请归荣养折
  | 'minister_shiyi'       // 辅臣/佞臣谥议：礼部拟谥三选一（复用拟谥流程）
  | 'royal_naming'         // 宗室赐名：宗正寺卿奏请皇帝为新生皇子/皇女赐名（三选一）
  | 'supervisor_dispute'  // 监军争端：监军过分掣肘，由将领先上奏，玩家裁决后将领反馈好恶
  | 'seat_relocation'     // 治所迁移急递：治所府失守后经略使/防御使上奏迁治所（advisory，仅告知不裁决）
  | 'prefecture_lost'     // 州府失守急递：仅告知失守，不占待办
  // ==== 高层官职主动荐举 / 权字暂代复奏 ====
  | 'high_office_recommendation' // 高层空缺荐举折（三级及以上，多派争荐，皇帝裁决）
  | 'central_nomination_request' // 中枢阙奏请廷推折（三省长官/枢密使/同知单缺，吏部或兵部奏请廷推，无合例先权署）
  | 'prefecture_recommendation'  // 四级府州官荐举折（道级主荐+同级署名，皇帝裁决）
  | 'shumi_emergency'            // 枢密院两使并缺军国急递：三省联名荐补枢密使/同知
  | 'paired_vacancy_emergency'   // 道/州府文武主官并缺急递：逐职钦点补授
  | 'shumi_resign'               // 枢密使请辞：中旨屡越、威望扫地，自陈乞休（慰留/允准）
  | 'acting_review'              // 权署暂代复奏：有合格人选后奏请改授或留任
  | 'long_vacancy_recommendation' // 久缺兜底折：空缺积压逾季仍无荐举折，吏部上折请钦点（绝不自动任命）
  | 'vacancy_notice'             // 直授官/宦官/皇城司出阙纯提醒折（只上奏提醒，不生成待办、不入补阙队列）
  | 'county_impeachment'         // 知县贪腐/不称职弹劾折（接御史/中使核查链）
  | 'recommendation_neglect'     // 御史风闻：道府怠于荐才，县缺久悬（紫宸殿）
  // ==== 六性格与恩荫体系 ====
  | 'imperial_disobedience'      // 封还诏书疏：有封驳权岗位+忠诚偏低的高官抗旨（军议「恕不奉诏」走枢密中旨叙事）
  | 'yin_petition'               // 恩荫奏请：臣下上表请荫子弟，玩家只能准/驳或遣使查家风
  | 'yin_investigation'          // 恩荫家风核查回报（御史/中使查明后再定准驳）
  | 'nanyin_petition'            // 难荫奏请：为国事殉国者特旨荫一名成年未仕子弟入翰林院或武英院
  | 'eunuch_supplement'          // v2.9 内廷选补：内廷候补不足时岁首出折，朱批后补足候补
  | 'wukeju_record'              // v2.9 武科登科录折（三年一届武举放榜结果）
  | 'top_rank_direct_appoint'    // 鼎甲/军功首功有阙直授折：放榜时有对应县级实阙，奏请玩家钦定直授
  | 'yin_special_promotion'      // v2.6 第13批：荫补出身两考上上/立有战功，吏部奏请特旨越出身天花板
  | 'sinecure_recall'            // v2.5 特旨起复：鼎甲久沉县佐，请准起复还朝
  | 'dali_review'                // v2.6 大理寺覆核：特旨极刑后，清廉大理寺卿请追雪冤狱或维持原判
  | 'lazy_governance'            // 御史弹劾陛下怠政（廷议积压两季不决）
  | 'official_impeachment'       // 御史纠劾在任高官折（付三法司会审 → 回报定罪）
  | 'huangchengsi_transfer'      // 皇城司主动移文：密档罪证积累，请付三法司按验（玩家朱批）
  | 'wedding_request'            // 宗正寺卿/礼部尚书奏请为年二十未婚皇弟/皇子选妃
  | 'marriage_shortlist'        // 宗正寺卿呈赐婚候选名单（各派系1名+可选指定，皇帝钦点其一/再选）
  | 'goudang_rotation'          // 提举皇城司奏勾当公事 retirement/病故与补授（知会折，紫宸殿阅）
  | 'intel_establishment'       // 提举皇城司奏请置察微局募密探折（满八季、内帑足六万两后奏请，紫宸殿密折）
  | 'purser_grant'              // 户部尚书请拨内帑以济国用折（可御笔改额，宣政殿面议）
  // ==== 灾情瞒报链 / 勘灾 / 科举登科录 ====
  | 'disaster_urgent'           // 地方急递·灾异请赈折（道长官奏报灾情）
  | 'disaster_investigation'    // 遣使勘灾回报折（御史/中使查明灾情与瞒报）
  | 'disaster_concealment'      // 御史台风闻折：某道疑似隐瞒灾情（保底线索）
  | 'transport_relief'          // 转运使请拨折：本道仓储不敷下季军粮，请中央调拨/邻道协济
  | 'keju_record';              // 登科录折（正科/恩科放榜结果）

/** 赐婚候选：宗正寺海选出的适龄未婚官员（各派系一名，宦官除外） */
export interface MarriageCandidate {
  officialId: string;
  name: string;
  faction: FactionId;
  officeLabel: string;
  age: number;
  admin: number;
  military: number;
  prestige: number;
  familyNote: string;   // 门第说明（家族/父祖）
  clanName: string;     // 家族名（如有）
}

/** 赐婚海选：本季下诏、下季上报名单，复用 InvestigationCase 的跨季骨架 */
export interface MarriageSearch {
  id: string;
  /** 对象ID：皇女/皇妹（赐婚）或皇弟（选妃） */
  princessId: string;
  princessName: string;
  startedTurn: number;
  dueTurn: number;
  status: 'in_progress' | 'reported' | 'closed';
  candidates: MarriageCandidate[];
  /** 'princess'=皇女赐婚（驸马为官员）/ 'prince'=皇弟选妃（王妃为世家女眷） */
  subjectType?: 'princess' | 'prince';
  /** 皇弟选妃候选（女眷），赐婚时为空 */
  ladyCandidates?: LadyCandidate[];
}

/** 家族：同姓同族，成员可互见父子/兄弟关系 */
export interface Clan {
  id: string;
  name: string;         // 如"太原王氏"，按姓氏+郡望生成
  surname: string;
  faction: FactionId;   // 主派系（多数成员的派系）
  memberIds: string[];
}

/**
 * 动态子嗣名册：适龄官员按后台参照玩家生育规则添丁，不设妻子、不设母亲实体。
 * 子随父姓、挂父 clanId 与 fatherId，成年后经科举/恩荫转正入仕；未仕子弟亦入族谱展示。
 * 才具 talent 仅作科举应举时的教育托底底子，玩家侧一律定性呈现、不露数值。
 */
export interface OffspringRecord {
  id: string;
  name: string;
  surname: string;
  gender: '男' | '女';
  fatherId: string;
  fatherName: string;
  clanId?: string;
  birthTurn: number;
  age: number;
  alive: boolean;
  talent: number;
  /** 转正入仕后的官员 id；一旦写入即不再作为未仕子弟参与应举 */
  admittedOfficialId?: string;
}

export interface RecommendedCandidate {
  id: string;
  name: string;
  faction: FactionId;
  entryPath: EntryPath;
  age: number;
  admin: number;
  military: number;
  corruption: number;
  isNepotism: boolean; // 结党请托
  hasHiddenCrime: boolean; // 贪墨劣迹
  hometownNote: string;
  reputationNote: string;
  // Revealed fields after investigation
  revealedSummary?: string;
  /** 考课优等优先举荐时指向候补名录中的既存官档案；准奏后复用该实体实授。旧档折子无此字段，走原新建路径。 */
  sourceOfficialId?: string;
  /** 被举荐既存官的考等（上上/上中），仅作折面展示与诊断 */
  sourceGrade?: AppraisalGrade;
  /** 恩荫折候选对应官员动态子嗣名册中的真实子嗣 id；准奏后据此结转 admittedOfficialId */
  yinOffspringId?: string;
}

/** 内廷选补候选：折中预置的内廷候补，准奏后以派生 RNG 实体化入候补名录。 */
export interface EunuchSupplementCandidate {
  id: string;
  name: string;
  age: number;
  admin: number;
  military: number;
  corruption: number;
  note: string;
}

export interface MemorialChoice {
  id: string;
  label: string;
  costEnergy?: number;
  costSilver?: number;
  hint?: string;
  style?: 'primary' | 'secondary' | 'danger';
  requiresEdictBypass?: boolean; // 绕开侍中发中旨
  /** 费用出处。imperial=内帑（宦官差遣），缺省 treasury=国库 */
  payFrom?: 'treasury' | 'imperial';
}

/** 全员轮转：单名官员的一次迁动（原文案只读中文官名，不向玩家泄露槽位 ID） */
export interface RotationMoveEntry {
  officialId: string;
  name: string;
  fromOfficeId: string;
  fromOfficeLabel: string;
  toOfficeId: string;
  toOfficeLabel: string;
  line: 'civil' | 'military' | 'censor';
  fromDaoId?: string;
  toDaoId?: string;
  /** 同秩迁重 / 同级平调；品级不变，故不写 promotion */
  moveKind: 'heavier' | 'lateral';
  scope: 'same_dao' | 'cross_dao' | 'vacancy';
  appraisal?: AppraisalGrade;
  /** 「中」特例迁入重阙所加「权」字（受祖制红线与派系锁约束） */
  provisional?: boolean;
  /** 连续两考上上强制拔擢引发的腾位/补入（本届缓行时一并暂停） */
  forced?: boolean;
}

/** 全员轮转：一组整体裁决的配对方案 */
export interface RotationPlanGroup {
  id: string;
  type: 'swap' | 'chain' | 'vacancy';
  label: string;
  note: string;
  moves: RotationMoveEntry[];
  /** 组内至少一人同秩迁重；「只准迁重对」按整组准驳 */
  hasHeavier: boolean;
}

/**
 * 考课折个人奖惩结论（随第一批本轨考课折落位）。
 * 生成阶段一次算好整盘后，把每员本届考等与奖惩结论冻结于折上；
 * 裁决时按快照落位，不依赖另一道折是否已批、不重读对方改动。
 */
/** 阶段0腾空清单条目：随本轨折下发，裁决态执行本折时优先清槽并入本轨阙池 */
export interface VacatedSlot {
  officialId: string;
  /** 腾空前的原任席位 ID */
  officeId: string;
  /** 原职品级，供后续安置/待制判定 */
  originGrade: number;
  /** 腾空缘由：待贬原职 / 中·中下居最重阙强制腾阙 */
  reason: 'demote' | 'forced_vacate';
}

export interface AppraisalDecision {
  officialId: string;
  name: string;
  officeLabel: string;
  grade: AppraisalGrade;
  score: number;
  /** 本届俸禄增减档：-1 减两成、0 不变、+1 加两成 */
  salaryDelta: -1 | 0 | 0.5 | 1;
  /** 处置类别 */
  action: 'promote' | 'lateral_heavier' | 'provisional_heavier'
    | 'stay_bonus' | 'stay' | 'rotate_bonus' | 'admonish' | 'demote' | 'dismiss' | 'exempt'
    | 'daizhi_wait'; // 强制腾阙者原岗已被占用、无同阶实阙时转待制候缺（防一岗两占）
  /** 拟补/拟迁之阙（升官、迁重或中特例加权迁重时填；仅展示/诊断用，裁决时以快照落位） */
  targetOfficeId?: string;
  targetOfficeLabel?: string;
  /** 特例迁重加「权」字（中迁入重阙） */
  provisional?: boolean;
  /** 阶段0腾空清槽后，官员原职品级（供贬黜安置与待制品级判定，清槽后 officeId 已空） */
  originGrade?: number;
  /** 阶段0腾空清槽前，官员原任席位 ID（供待制录文武归线与落位，清槽后 officeId 已空） */
  fromOfficeId?: string;
  /** 连续两考中下视同下等贬官：折上点名「连续两考中下」，处置仍按贬官 */
  consecutiveLowMiddle?: boolean;
  /** 战事豁免贬官 / 宗室血亲免议 */
  warExempt?: boolean;
  guardExempt?: boolean;
  /** 中文处置说明，不含内部代号 */
  note: string;
}

/** 连续两考上上强制拔擢条目（随第一批本轨考课折落位） */
export interface ForcedPromotion {
  officialId: string;
  name: string;
  fromOfficeId: string;
  fromOfficeLabel: string;
  toOfficeId: string;
  toOfficeLabel: string;
  /** 阙位不足时替换该下一迁之职本届最劣者（先降一级实授，无阙入待制录） */
  replacedOfficialId?: string;
  replacedName?: string;
  replacedOfficeLabel?: string;
}

/** 同分争阙钦定选项：多名同等第者争同一重阙且分数相同，出折由君主钦定 */
export interface ContestedSlot {
  officeId: string;
  officeLabel: string;
  grade: AppraisalGrade;
  candidates: Array<{ officialId: string; name: string; score: number }>;
}

export interface Memorial {
  id: string;
  turn: number;
  kind: MemorialKind;
  title: string;
  senderName: string;
  senderOffice: string;
  senderFaction: FactionId;
  senderId?: string;
  body: string;
  resolved: boolean;
  resolutionNote?: string;
  urgent?: boolean;
  // For county recommendation
  countyId?: string;
  countyName?: string;
  daoId?: DaoId;
  recommenderId?: string;
  reviewerName?: string;
  candidate?: RecommendedCandidate;
  /** 县尉实体化：县级荐举折补任席位（缺省=知县；marshal=县尉） */
  countySeat?: 'magistrate' | 'marshal';
  // For mutual impeachment / mourning / retirement / crisis / campaign
  targetOfficialId?: string;
  /** 考课折的决策名单（优叙/劾处/近臣分流）；下下削职与否由玩家另择，不自动执行 */
  appraisalEntries?: Array<{
    officialId: string;
    name: string;
    officeLabel: string;
    grade: AppraisalGrade;
    score: number;
    /** 文武分轨标记 */
    line?: 'civil' | 'military';
    /** 预判可补的空阙（仅展示/诊断用，裁决时仍以空阙实况为准） */
    vacancyOfficeId?: string;
    /** 分流类别，近臣自带标记（观风参议不参与考课） */
    stream?: 'local' | 'courtier';
    /** 下下任职地有战事/被占领：削职议处暂缓，留任申饬 */
    warExempt?: boolean;
    /** 宗室血亲掌殿前司，按祖制硬性免削议 */
    guardExempt?: boolean;
  }>;
  /** 秩满当迁折：本任届满、可裁决迁转的地方官名单（文/武/监察分列于正文） */
  rotationEntries?: Array<{
    officialId: string;
    name: string;
    officeId: string;
    officeLabel: string;
    line: 'civil' | 'military' | 'censor';
    tenureSeasons: number;
    /** 任地权重：内地/边境/京畿，供同秩迁重判定 */
    postWeight: number;
    /** 本轮是否战事暂缓（最多豁免 3 季） */
    warExempt: boolean;
    /** 旧档兼容：京畿常驻字段已废止，不再写入；京畿与边境并为最重阙、不设常驻照常轮转，唯上上/上中无缺可升者留任 */
    jingjiResident?: boolean;
    /** 上届考等，供审批显示与迁重排序 */
    lastAppraisal?: AppraisalGrade;
  }>;
  /** 全员轮转：一组两两对调 / 短链 / 单员补阙方案。整组裁决，不在折上逐人拆批。 */
  rotationPlans?: RotationPlanGroup[];
  /** 考课／轮转折文武分轨标记：文官考课折/文官轮转折为 civil，武官考课折/武官轮转折为 military；旧档缺省为合折 */
  appraisalTrack?: 'civil' | 'military';
  /** 联名上奏人中文姓名（如「吏部尚书李某、尚书令王某」）；旧档缺省按 senderName 单署 */
  coSigners?: string[];
  /** 考课折个人奖惩结论快照（随第一批本轨考课折落位） */
  appraisalDecisions?: AppraisalDecision[];
  /** 随第一批本轨考课折落位的连续两考上上强制拔擢清单 */
  forcedPromotions?: ForcedPromotion[];
  /** 同分争阙钦定选项（轮转折整体选项已剥离；每处争阙改出独立 contested_slot_choice 折，各携一处） */
  contestedSlots?: ContestedSlot[];
  /** 阶段0腾空清单（随本轨折下发，裁决态执行本折时优先清槽、并入本轨阙池） */
  vacatedSlots?: VacatedSlot[];
  /** 优等腾阙折：连续两考上上者及其升迁路线上拟腾位的在任官 */
  displacementEntries?: Array<{
    /** 连续两考上上的优等官 */
    meritOfficialId: string;
    meritName: string;
    meritOfficeId: string;
    meritOfficeLabel: string;
    /** 拟腾位的在任官（考课≤中、同轨、任期最长） */
    targetOfficialId: string;
    targetName: string;
    targetOfficeId: string;
    targetOfficeLabel: string;
    targetAge: number;
    targetTenure: number;
    targetGrade?: AppraisalGrade;
    /** 满 55 岁可加「提前致仕」选项 */
    canRetireEarly: boolean;
  }>;
  secondaryOfficialId?: string;
  campaignId?: string;
  zoneId?: string;
  crisisFaction?: FactionId;
  eventTemplateId?: string;
  /** 朝臣/群体态度折：只影响七维指标，不绑定五派系好感 */
  groupAttitude?: boolean;
  /** 拨内帑济国用折：官员所拟数额（官员不知内帑实数，仅为风闻估计） */
  proposedSilver?: number;
  /** 转运请拨折：本道下季军粮缺口（石），供朱批后重算报价 */
  transportShortfall?: number;
  /** 转运请拨折：折上三途报价（中央调拨 + 至多两条邻道协济） */
  transportQuotes?: import('../engine/supplyTransfer').TransportQuote[];
  /** 转运请拨折：转运使缺员或当季述职时，由本道安抚/观察使代署上奏 */
  transportActing?: boolean;
  /** 镇军移屯折：兵源镇军道（调出兵力、不参与作战） */
  deployFromDaoId?: DaoId;
  /** 镇军移屯折：接收屯田的边道（每季产粮） */
  deployToDaoId?: DaoId;
  /** 镇军移屯折：拟调屯田兵力（人） */
  deployTroops?: number;
  /** 镇军移屯折：屯田季数（满期归还） */
  deploySeasons?: number;
  /** 澄闻殿臧否同僚折所评同僚身份（遣使覆核据此按被评者立案核查；旧档缺省） */
  peerTargetOfficialId?: string;
  peerTargetName?: string;
  /** 是否在该折的"改金额"选项上显示御笔酌定输入框 */
  customAmountField?: boolean;
  /** 宗室封爵折：对应玉牒宗室ID与已拟封号（用于全局去重） */
  targetRoyalId?: string;
  peerageCandidates?: string[];
  /** 可钦点就藩县ID（县级封地，折内按道分组点选） */
  residenceCountyIds?: string[];
  choices: MemorialChoice[];
  // ==== 登基首朝三事扩展 ====
  /** 先帝拟谥：礼部给出的候选谥号（随机生成先帝结局后附会） */
  shiyiCandidates?: { char: string; tier: '上谥' | '平谥' | '下谥'; meaning: string }[];
  /** 先帝虚拟结局概要（供拟谥展示，非玩家本局结局） */
  predecessorEndingSummary?: string;
  /** 先帝虚拟结局完整数据（生成先帝本纪用） */
  predecessorEnding?: { triggerLabel: string; totalScore: number; summary: string; notableDeeds: string[] };
  /** 后妃候选名单（立后妃/补选） */
  consortCandidates?: ConsortCandidate[];
  /** 分组册立——皇后/贵妃/淑妃各若干候选，玩家逐组钦定 */
  consortSelectionGroups?: { title: string; rank: Consort['rank']; candidates: ConsortCandidate[] }[];
  /** 请立太子折标记（嫡长子成年触发，准奏/再观察） */
  heirProposal?: boolean;
  /** 三省议处：季末未批奏折转三省推演出的议处结果（按职务派系立场） */
  councilProposal?: {
    text: string;              // 议处结论文本
    proposerName: string;      // 主议长官（尚书令/中书令/侍中）
    stanceFaction: FactionId;  // 主导派系立场
    stanceNote: string;        // 立场倾向说明（如"偏袒世家"）
    proposedChoiceId: string;  // 建议的处置，用于"照准"快捷批复
  };
  /** 是否已由三省议处过（避免重复推演） */
  councilHandled?: boolean;
  // ==== 三公 / 辅臣谥议 / 宗室赐名 ====
  /** 三公荣养：拟升任的虚衔、原职、收益说明 */
  sangongTitle?: SangongTitle;
  formerOfficeLabel?: string;
  /** 散官荣养：拟授虚衔与其档位/文武系 */
  honoraryRank?: HonoraryRank;
  honoraryTier?: HonoraryTier;
  honoraryLine?: HonoraryLine;
  /** 危难起复：可指定官职列表（含现任者提示），选项 id 形如 restore:<officeId> */
  restoreOfficeOptions?: Array<{ officeId: string; label: string; incumbentName?: string; note?: string }>;
  /** 辅臣谥议：礼部拟谥三选一 + 生平档案ID + 入录类别 */
  ministerShiyiCandidates?: { char: string; meaning: string; tier: MinisterShiyiTier }[];
  dossierOfficialId?: string;
  /** 宗室赐名：候选名三选一 + 字辈说明 */
  namingCandidates?: string[];
  namingRelation?: '皇子' | '皇女' | '新附州县';
  namingGenerationNote?: string;
  /** 新附之地赐名：候选名的字义与政治效果 */
  namingMeanings?: string[];
  territoryNameEffects?: Array<{ morale: number; grudge: number; favor?: Partial<Record<FactionId, number>> }>;
  /** 赐名落实后建立的新府与新县 id（供铨官折与奏报回查） */
  newPrefectureId?: string;
  newCountyId?: string;
  /** 新附战役的攻城方略（强攻/长围），供新县民怨等差推导 */
  newTerritoryStrategy?: '强攻' | '长围';
  // ==== 监军争端（将领上奏 → 玩家裁决 → 将领反馈） ====
  /** 监军姓名（入内内侍省所遣随军中使） */
  supervisorName?: string;
  /** 监军越权的具体事由（由将领在奏章中陈述） */
  supervisorOffense?: string;
  /** 情节轻重：轻/中/重，影响可选处置与将领反馈强度 */
  supervisorSeverity?: '轻' | '中' | '重';
  /** 上奏将领ID（裁决后据此反馈好感） */
  reportingGeneralId?: string;
  // ==== 高层荐举 ====
  /** 荐举折：空缺官职ID（中央官职或 `dao:xxx:civil` 等） */
  targetOfficeId?: string;
  /** 荐举折：空缺原因 */
  vacancyReason?: OfficeSlot['vacancyReason'];
  /** 荐举折：多位候选人及主荐/附议意见 */
  nominees?: OfficeNominee[];
  /** 荐举折：吏部尚书附意见（铨选职责） */
  clerkNote?: string;
  /** 权署复奏：现任权署者姓名与官职 */
  actingHolderName?: string;
  actingHolderId?: string;
  /** 枢密院两使并缺急递：三省联名推荐的枢密使/同知人选分表 */
  shumiEmergency?: {
    shumishi: OfficeNominee[];
    fushi: OfficeNominee[];
    proposers: string[];
  };
  /** 文武并缺急折：成对空阙逐职钦点，choiceId → 目标官职与候选人 */
  pairedVacancyOfficeIds?: string[];
  pairedVacancyChoices?: Record<string, { officeId: string; candidateId: string }>;
  /** 中枢阙奏请廷推折／急递：coveredOfficeIds 记录本折覆盖的中枢阙；choiceId → 目标官职与候选人（权署直授或急递） */
  coveredOfficeIds?: string[];
  centralChoices?: Record<string, { officeId: string; candidateId: string; acting: boolean }>;
  /** 考课季后置急递：只作权署占任、不得实授（考课未补阙即无合例实授人选） */
  actingOnly?: boolean;
  /** 中枢阙奏请廷推折：某阙本季是否有合例可廷推人选，无则折内改列权署人选 */
  centralNoEligible?: Record<string, boolean>;
  /** 鼎甲/军功首功有阙直授折：choiceId → 目标县席与候选人（一人可对应多阙，玩家指定担任哪个官职） */
  topRankDirectChoices?: Record<string, { officeId: string; candidateId: string }>;
  /** 枢密使请辞折：乞休者ID与其实际职衔（枢密使/同知权署） */
  resigningChiefId?: string;
  resigningChiefLabel?: string;
  /** 战后裁定折：枢密院录案建议（只读附议，裁定权仍在宣政殿） */
  shumiDossierNote?: string;
  /** 凯旋裁定折：军报所载歼敌数，战后削丁口不得低于此数，杜绝虚报战功 */
  populationLossFloor?: number;
  /** 荐举折：在任六部尚书/三公/在任二级官员的联名附署意见（二级三省长官出缺用） */
  coSignatures?: { name: string; office: string; faction: FactionId; note: string }[];
  /** 荐举折：是否世家自荐折（侍中出缺，世家主动推举本派） */
  selfNominationByShijia?: boolean;
  /** 荐举折：被违议时受罚的主荐派系（连续不听意见的惩罚对象） */
  defiedFaction?: FactionId;
  /** 荐举折：本折所有"算听从"的候选ID（主荐+附议另荐+异议另荐+世家自荐） */
  acceptedCandidateIds?: string[];
  /** 知县升迁/弹劾折：事由档位（优等/贪腐/不称职），用于文案与核查判定 */
  countyCause?: 'merit' | 'corruption' | 'incompetent' | 'hidden_land';
  // ==== 三法司会审：御史纠劾高官折 ====
  /** 关联弹劾案ID（付法司后据以回报定罪） */
  impeachmentCaseId?: string;
  /** 弹劾对象官职名（折中列罪状用） */
  impeachmentTargetLabel?: string;
  /** 弹劾罪状与证据来源 */
  impeachmentCrime?: string;
  impeachmentEvidence?: string;
  // ==== 皇城司主动移文折（huangchengsi_transfer）====
  /** 皇城司请付法司的官员ID（移文折专用；targetOfficialId 一并填写以便密档匹配） */
  transferTargetOfficialId?: string;
  /** 随折移送的密档条目（御前已阅，朱批付法司后转为公文在案） */
  transferDossiers?: ImpeachmentDossierEntry[];
  // ==== 六性格与恩荫 ====
  /** 恕不奉诏：抗旨官员ID、被拒诏令描述、强硬程度分档 */
  defiantOfficialId?: string;
  defiedOrder?: string;
  defianceTier?: 'low' | 'mid' | 'high';
  /** 恩荫/难荫奏请：请荫之臣（父祖）ID、被荫子弟候选、家风核查结论 */
  yinPatronId?: string;
  yinCandidate?: RecommendedCandidate;
  yinFamilyNote?: string;
  yinQuotaNote?: string;      // 名额与剩余说明
  yinStanceFaction?: FactionId; // 被荫子弟继承派系
  yinInvestigated?: boolean;
  /** 难荫折专属：殉国者姓名与出身分流去向（按子弟治才/武略判定入翰林院或武英院） */
  nanyinFallenName?: string;
  nanyinAcademy?: '翰林院' | '武英院';
  /** 内廷选补候选：折中预置的三名内廷候补，准奏后入候补名录 */
  eunuchCandidates?: EunuchSupplementCandidate[];
  /** 特旨起复候选：鼎甲外放县佐者，选项 id 为 recall:<officialId> */
  sinecureRecallCandidates?: { id: string; name: string; countyName: string }[];
  // ==== 宗正寺赐婚海选名单 ====
  /** 本次赐婚对象（皇女/皇妹）的宗室ID */
  marriagePrincessId?: string;
  marriagePrincessName?: string;
  /** 海选出的候选官员名单（各派系一名 + 指定通道） */
  marriageCandidates?: MarriageCandidate[];
  /** 对应的海选对象ID（用于标记 closed） */
  marriageSearchId?: string;
  /** 选妃/赐婚类型，'prince'=皇弟选妃 */
  marriageSubjectType?: 'princess' | 'prince';
  /** 皇弟选妃的女眷候选（赐婚时为空） */
  marriageLadyCandidates?: LadyCandidate[];
}

export type InvestigationResultType =
  | 'clean'        // 查无实据
  | 'corrupt'      // 有贪墨劣迹
  | 'nepotism'     // 结党请托
  | 'obstructed'   // 查无结果或地方抗查
  | 'public_only'  // 御史当季快线：只得乡评家世，不涉隐案实据
  | 'false_charge'; // 诬告：查无实据、系御史构陷（V1.2新增贪腐链结局）

// ==== V1.2 新增：贪腐核查连锁链阶段 ====
export type CorruptionChainStage = 'pending' | 'investigating' | 'reported' | 'closed';
export interface CorruptionChain {
  id: string;
  targetOfficialId: string;
  targetName: string;
  accuserId: string;        // 御史中丞/弹劾者
  startTurn: number;
  dueTurn: number;
  channel: 'yushi' | 'zhongshi';
  result?: 'substantiated' | 'false_charge' | 'insufficient'; // 查实/诬告/证据不足
  disposition?: string;     // 最终处置
  closedTurn?: number;
  sequelaeTriggered?: boolean; // 是否已触发次生事件（窝案/分裂/外逃）
}

/** 三法司会审案：御史纠劾 → 刑部主持/御史台会签 → 回报定罪 */
/** 皇城司移交三法司的密档条目（公文在案，非御前私藏） */
export interface ImpeachmentDossierEntry {
  turn: number;
  target: string;
  text: string;
  reporterName?: string;
  category: IntelLogEntry['category'];
}

/** 第3项：弹劾中的师门/同年联动（只作定性展示与极轻微好感扰动，不新增奏章） */
export interface MentorLink {
  officialId: string;
  name: string;
  relation: '座师' | '门生' | '同年';
  stance: 'protect' | 'defect';
  note: string;
}

export interface ImpeachmentCase {
  id: string;
  targetOfficialId: string;
  targetName: string;
  targetLabel: string;
  /** 弹劾人（御史中丞在任者，缺则用"御史台"） */
  accuserName: string;
  accuserId?: string;
  /** 罪状：贪墨 / 结党 / 失职 / 酷虐 / 枉法 / 欺罔（大灾瞒报查实） */
  crime: '贪墨' | '结党' | '失职' | '酷虐' | '枉法' | '欺罔';
  /** 罪名分档（轻/中/重）——建案时按罪名+贪墨+证据派生，驱动回报折默认处罚与三省建议 */
  severity?: '轻' | '中' | '重';
  /** 外朝证据来源简述（御史风闻／中使密折／旧案卷；不含皇城司密档） */
  evidence: string;
  /** 发起来源：auto=御史风闻自动 / manual=卷宗付御史台纠劾 / intel_transfer=皇城司密档主动移文 */
  source: 'auto' | 'manual' | 'intel_transfer';
  /** 皇城司以公文正式移交三法司的密档条目（经皇帝许可，可作按验之据） */
  transferredDossiers?: ImpeachmentDossierEntry[];
  /** 移交方式：inquiry=三法司函询后移交 / proactive=皇城司主动移文 */
  transferKind?: 'inquiry' | 'proactive';
  /** 情报可信度补丁——互证定性与是否夹带构陷线索 */
  corroborationNote?: IntelCorroborationLabel;
  frameSuspected?: boolean;
  /** 第3项：师门/同年联动，至多两条，旧档缺省无 */
  mentorLinks?: MentorLink[];
  startTurn: number;
  dueTurn: number;
  status: 'in_progress' | 'reported' | 'closed';
  /** 刑部尚书/御史中丞署名与表态 */
  xingbuName: string;
  xingbuStance: 'severe' | 'lenient' | 'neutral';
  xingbuNote: string;
  yushiName: string;
  yushiStance: 'severe' | 'lenient' | 'neutral';
  yushiNote: string;
  /** 大理寺卿署名与表态（三法司会审第三司：刑部主审、御史台纠劾、大理寺复核） */
  daliName?: string;
  daliStance?: 'severe' | 'lenient' | 'neutral';
  daliNote?: string;
  /** 地方官弹劾：该道监察御史署名（与中丞或按察御史联名）；中央官案留空 */
  censorName?: string;
  censorId?: string;
  /** 州府军及辖区官弹劾：对应按察御史署名（与所属本道监察御史联名）；其余档位留空 */
  pfCensorName?: string;
  pfCensorId?: string;
  /** 目标所属层级：local=地方官 / central=中央官（保留旧语义） */
  jurisdiction?: 'central' | 'local';
  /** 弹劾署名档位：central=中央官（中丞单署）/ dao=道级文武主官（监察御史+中丞）/ prefecture=州府军及辖区（按察御史+本道监察御史）；旧档缺省按 jurisdiction 推导 */
  signerTier?: 'central' | 'dao' | 'prefecture';
  /** 会审结论：查实 / 诬告 / 证据不足 */
  result?: 'substantiated' | 'false_charge' | 'insufficient';
  reportText?: string;
  disposition?: string;
  closedTurn?: number;
}

/** 灾情档位定义（数值集中于此，供税收/流民/密报/弹劾共用） */
export const DISASTER_SEVERITY: Record<'small' | 'medium' | 'large', {
  label: string;
  taxMultiplier: number;   // 田赋实收系数
  refugeePerCounty: number;// 每县每季流民增量（已乘难度前基数）
  moraleLoss: number;      // 每县每季民心损失
  commerceLoss: number;    // 商业发育每季扣减
  seasons: number;         // 持续季数
  concealBase: number;     // 地方官瞒报基础概率
  onsetRebellion: number;  // 大灾落地一次性叛乱压力（小/中灾为0，只有大灾有冲击）
  impeachCrime: '失职' | '欺罔';
}> = {
  small:  { label: '小灾', taxMultiplier: 0.82, refugeePerCounty: 30, moraleLoss: 4,  commerceLoss: 1,   seasons: 1, concealBase: 0.20, onsetRebellion: 0,  impeachCrime: '失职' },
  medium: { label: '中灾', taxMultiplier: 0.60, refugeePerCounty: 80, moraleLoss: 8,  commerceLoss: 2.5, seasons: 1, concealBase: 0.35, onsetRebellion: 0,  impeachCrime: '失职' },
  large:  { label: '大灾', taxMultiplier: 0.40, refugeePerCounty: 150, moraleLoss: 12, commerceLoss: 5,   seasons: 2, concealBase: 0.50, onsetRebellion: 10, impeachCrime: '欺罔' },
};

/**
 * 灾情年度台账：灾情落地即记一笔，查实/赈济随处置回填。
 * 供历代总录按年统计（档位、奏报、瞒报、勘实、赈济），不依赖当季道状态。
 */
export interface DisasterYearEntry {
  /** 灾次唯一标识：与 DaoData.disasterOccurrenceId 对应 */
  occurrenceId?: string;
  year: number;
  turn: number;
  daoId: DaoId;
  daoName: string;
  type: '旱灾' | '水患' | '蝗灾' | '疫病';
  severity: 'small' | 'medium' | 'large';
  concealed: boolean;
  reported: boolean;
  verified?: boolean;
  relieved?: boolean;
}

/** 勘灾差遣：御史（下季回报，可能被地方口径遮掩） vs 中使（当季硬证据，抬宦官势力） */
export interface DisasterInquiry {
  id: string;
  daoId: DaoId;
  method: 'yushi' | 'zhongshi';
  orderedTurn: number;
  dueTurn: number;
  status: 'in_progress' | 'reported';
  reporterName: string;
  resultText?: string;
}

/** 登科录：每次正科/恩科的放榜结果 */
export interface KejuRecord {
  id: string;
  turn: number;
  year: number;
  kind: '正科' | '恩科';
  quota: number;
  /** 当榜名次与等第；rank 从 1 起，tier 为一/二/三甲 */
  admitted: { name: string; faction: FactionId; isCommoner: boolean; rank?: number; tier?: string }[];
  commonerRatio: number;
  factionSummary: string;
  moodNote: string; // 士林风向
  policyNote: string;
}

/** 武科登科录：三年一届武举放榜结果，与文科举分列 */
export interface WukejuRecord {
  id: string;
  turn: number;
  year: number;
  kind: '武正科' | '武恩科';
  quota: number;
  admitted: { name: string; faction: FactionId; rank?: number; tier?: string }[];
  factionSummary: string;
  policyNote: string;
}

/** 崇文殿取士国策：影响下一科的录取人数、分布与进士属性 */
export interface KejuPolicy {
  /** 正科名额：6/8/10 */
  quota: 6 | 8 | 10;
  restrictYin: boolean;      // 限荫补
  regionalQuota: boolean;    // 分道定额
  examFocus: '经义' | '策论' | '实务';
  /** 恩科独立名额 3/4/6（缺省 4） */
  enQuota?: 3 | 4 | 6;
  changedTurn?: number;
}

/** 文教工程 type：刊经史颁学、修国史实录、兴州县学 */
export type CultureProjectType = 'publish_classics' | 'compile_history' | 'found_school';

/** 在办工程：按事项与距京兆府远近分期，届期季末统一结算成效 */
export interface PendingProject {
  id: string;
  daoId: DaoId;
  type: 'land_survey' | 'register_population' | 'water_works' | 'fortify_border' | CultureProjectType;
  orderedTurn: number;
  dueTurn: number;
  silverSpent: number;
  /** 约定工期（季）；旧档缺省时按 dueTurn-orderedTurn 推得 */
  seasons?: number;
  /** 道里远近档：京畿/近畿/中道/远道；旧档缺省不显示 */
  distanceTier?: string;
  status?: 'in_progress' | 'done';
}

/** 钱粮实绩台账：按年记录清丈、水利、赈济等真实办理事项，供大朝会奏报 */
export interface FinanceDeed {
  year: number;
  turn: number;
  action: string;
  daoId?: DaoId;
  daoName?: string;
  detail: string;
  /** 兴工/告成：跨季工程下令与竣工各记一条；即时事项只记"即时" */
  phase: 'ordered' | 'done' | 'instant';
}

/** 司农寺岁计纲目：一年一主纲一协纲，作为本寺钱粮工程的年度执行导向 */
export type SinongOutlineId =
  | 'grain_reserve'
  | 'land_register'
  | 'water_land'
  | 'refugee_reclaim'
  | 'transport_relief'
  | 'green_sprout_care';

export type SinongOutlineRole = 'main' | 'support';
export type SinongOutlineGrade = '有成' | '粗就' | '虚耗';

export interface SinongOutlineSelection {
  id: SinongOutlineId;
  role: SinongOutlineRole;
  name: string;
  note: string;
}

export interface SinongOutlineReport {
  id: SinongOutlineId;
  role: SinongOutlineRole;
  name: string;
  grade: SinongOutlineGrade;
  note: string;
  /** 当年相关实绩条数，仅用于判档，不向玩家暴露分数 */
  evidenceCount: number;
}

export interface SinongOutlineYear {
  year: number;
  status: 'pending' | 'supplemented' | 'settled' | 'skipped';
  main?: SinongOutlineSelection;
  support?: SinongOutlineSelection;
  reports?: SinongOutlineReport[];
  summary?: string;
}

export interface SinongOutlineState {
  current?: SinongOutlineYear;
  /** 最近若干年的岁计课报，旧档缺省为空 */
  history: SinongOutlineYear[];
}

/** 文教实绩台账：按年记录刊经史、修国史、兴学与礼制更定，供大朝会奏报 */
export interface CultureDeed {
  year: number;
  turn: number;
  action: CultureProjectType | 'ritual_policy' | 'expand_keju' | 'keju_policy' | 'scholar_mood';
  daoId?: DaoId;
  daoName?: string;
  detail: string;
  phase: 'ordered' | 'done' | 'instant';
}

/** 礼乐典仪国策：祭祀规格、朝会仪轨、服色车舆，各分朴素/旧制/隆盛三档 */
export interface RitualPolicy {
  sacrifice: '简' | '中' | '隆';
  courtRitual: '简' | '中' | '隆';
  dressCode: '简' | '中' | '隆';
  changedTurn?: number;
}

/** 国是方针：全局同时最多一条生效，直到下一次国是大议 */
export type NationalPolicyId = 'strict_admin' | 'rest' | 'military' | 'culture' | 'clan';

export interface NationalPolicyState {
  id: NationalPolicyId;
  sinceYear: number;
  sinceTurn: number;
  changeCount: number;
  lastChangeYear: number;
  /** 上一次国是大议是否实际改策；"暂仍其旧"记为 false，用于朝令夕改判定 */
  lastDebateChanged?: boolean;
}

/** 五年节点大朝会内的独立国是大议区块，不与待定夺事混在一起 */
export interface NationalDebateBlock {
  candidates: NationalPolicyId[];
  summary: string;
  resolved?: boolean;
  choiceId?: NationalPolicyId | null;
  note?: string;
}

export interface InvestigationCase {
  id: string;
  type: 'yushi' | 'zhongshi'; // 巡按御史（0银、下季） vs 巡察中使（耗银、当季）
  targetKind: 'candidate' | 'county_incumbent' | 'official' | 'faction_wind' | 'dao_border';
  title: string;
  daoId?: DaoId;
  countyId?: string;
  memorialId?: string;
  targetOfficialId?: string;
  recommenderId?: string;
  candidateSnapshot?: RecommendedCandidate;
  startedTurn: number;
  dueTurn: number;
  silverSpent: number;
  status: 'in_progress' | 'reported' | 'closed';
  resultType?: InvestigationResultType;
  reportText?: string;
  /** 已结核查卷宗的最终处置结果（玩家可见）；旧档缺省不显示 */
  resolutionLabel?: string;
}

export interface Consort {
  id: string;
  name: string;
  rank: '皇后' | '贵妃' | '淑妃' | '德妃' | '贤妃';
  familyFaction: FactionId;
  age: number;
  health: number; // 0-100
  births: number;
  maxBirths: number; // 皇后5，妃嫔4
  cooldownSeasons: number; // 每产一胎须6回合调养
  pregnantSeasons?: number; // 怀胎进度 (1-3季分娩)
  alive: boolean;
  deathCause?: string; // 死因（难产/病逝/巫蛊被废等），用于讣告文案
  favor: number;
  // ==== V1.2 新增：后妃影响力与怨望 ====
  influence?: number;    // 影响力（位分+得宠+所出子女+外戚官位累积）
  resentment?: number;   // 怨望：冷落过久累积，过高卷入宫闱阴谋
  rankChanged?: boolean; // 是否被变动位分（废/降）
  /** 最近一次临幸/探视的回合，每季仅一次（防一季刷满好感） */
  lastVisitTurn?: number;
  /** 立绘：册封时从本品级立绘池随机取一，当局固定 */
  portrait?: string;
}

/** 后妃候选（宗正寺卿奏请立后妃/补选时给出的名单） */
export interface ConsortCandidate {
  id: string;
  name: string;
  rank: Consort['rank'];
  familyFaction: FactionId;
  age: number;
  talent: number;      // 才貌/资质 0-100
  familyNote: string;  // 门第说明
  trait: string;       // 性格/才艺标签
}

/**
 * 外戚轻量实体化——后族台账。
 * 册立后妃时按其父族派系生成，势力/官职/田产由后宫外戚事件裁决实际增减。
 */
export interface ConsortClan {
  /** 对应后妃 ID（一后一族，同族不同后妃各自独立台账） */
  consortId: string;
  name: string;           // 后族称谓，如「崔氏」
  faction: FactionId;     // 父族派系
  power: number;          // 势力 0-100，>70 触发外戚专权事件
  offices: number;        // 在朝任职人数
  estates: number;        // 田产处数
  /** 本族是否因专权被裁抑过（避免重复触发同一事件） */
  curbed?: boolean;
  /** 后妃之父：册立时从在册官员中确定的一位同姓者（确定性选取，不消费 RNG）。
   *  后族典兵禁任以此人之家族（clanId 同族）为限，而非整个派系/泛同姓。旧档缺省 undefined。 */
  fatherOfficialId?: string;
}

/** 后妃/宗室个人档案条目：记录与此人相关的重大事件 */
export interface PersonageArchiveEntry {
  season: number;   // state.turn
  year: number;
  seasonName: string; // '春'|'夏'|'秋'|'冬'
  kind: '册封' | '诞育' | '婚配' | '和亲' | '封爵' | '立储' | '赐名' | '进封' | '薨逝' | '宫闱' | '其他';
  text: string;
}

export interface RoyalMember {
  id: string;
  name: string;
  relation: '皇弟' | '皇妹' | '皇子' | '皇女' | '远支宗室' | '外戚';
  gender: '男' | '女';
  age: number;
  health: number;
  talent: number;       // 资质 (0-100)
  personality?: PersonalityType; // 宗室共用六性格：强硬亲王更易滋生异动
  tutorFaction?: FactionId;
  title: string;        // 亲王/太子/公主/郡王...
  isCrownPrince: boolean;
  marriedFaction?: FactionId;
  /** 赐婚所嫁官员ID（区别于和亲只记派系）；用于"未婚"校验与家族档案 */
  marriedOfficialId?: string;
  /** 已与边藩联姻（和亲）所嫁边藩：防同一宗室女重复和亲，与赐婚的 marriedFaction/marriedOfficialId 分列 */
  marriedFrontier?: FrontierFactionId;
  childrenCount: number;
  alive: boolean;
  /** 立绘：入玉牒时按身份随机取一，立储改太子池，当局固定 */
  portrait?: string;
  deathCause?: string;
  commandsGuards?: boolean; // 皇弟开局掌禁军
  confined?: boolean;       // 圈禁
  /** 宗室怨望——圈禁/禄米缓发累积，过高则增叛乱压力（可经复禄、恩眷消解） */
  resentment?: number;
  motherId?: string;        // 生母（后妃）ID，用于影响力计算
  /** 嫡出标记——出生当季按生母位号固化，继后入宫或生母改封不再追溯 */
  isLegitimate?: boolean;
  /** 生母入宫时位号快照（供嫡庶档案说明，缺省按 motherId 反查） */
  birthMotherRank?: Consort['rank'];
  // ==== 谱牒树关系字段 ====
  /** 谱系父节点：'predecessor'=先帝 / 'emperor'=今上 / 具体宗室ID（如皇弟） */
  parentId?: string;
  parentName?: string;
  /** 配偶：驸马为官员ID，王妃为非官员时记 spouseName */
  spouseId?: string;
  spouseName?: string;
  /** 配偶姓氏（外戚子女随驸马姓；皇弟子女随国姓） */
  spouseSurname?: string;
  /** 本支姓氏：帝系/皇弟支为国姓，外戚随驸马姓 */
  surname?: string;
  /** 诞育季次，谱牒排序用 */
  birthTurn?: number;
  /** 是否外戚（另册，不入宗室谱牒树） */
  isExternal?: boolean;
  /** 封爵：亲王/郡王、封号、食邑县与授爵季 */
  peerage?: {
    rank: '亲王' | '郡王';
    title: string;
    fiefCountyId?: string;
    grantedTurn: number;
    /** 第6项② 藩王居地：旧档所居州府ID；新档填县所属州府，县另记 residenceCountyId */
    residencePrefectureId?: string;
    /** 钦点就藩县（同时为食邑） */
    residenceCountyId?: string;
    residenceKind?: 'near' | 'inland' | 'frontier';
    /** 二十岁择居结果；留京/暂缓后仍可从宗正寺补办就藩 */
    residencePlan?: 'go' | 'stay' | 'defer';
  };
  /** 最近一次监国的季次，同一季不得重复监国 */
  lastRegencyTurn?: number;
  /** 皇子潜邸定性（在世皇子 ≥16 才参与；旧档缺省为“未显”） */
  princelyHouse?: {
    pattern?: 'quiet' | 'active' | 'resentful';
    candidate?: 'quiet' | 'active' | 'resentful';
    streak?: number;
    sinceTurn?: number;
  };
}

/** 皇弟选妃候选：宗正寺按派系推举的世家女眷（非在册官员） */
export interface LadyCandidate {
  id: string;
  name: string;
  surname: string;
  faction: FactionId;
  age: number;
  talent: number;
  familyNote: string;
}

export interface EmperorState {
  dynastyName: string;
  eraName: string;
  emperorName: string;
  surname: string;
  age: number;            // 20登基，上限70
  health: number;         // 隐蔽数值 0-100
  energy: number;         // 当季剩余精力
  maxEnergy: number;      // 按年龄与健康折算
  consecutiveOverwork: number;
  pulseNote: string;      // 太医脉案文本
  bypassedShizhongCount: number;    // 绕过侍中发中旨次数
  appraisalInterveneStreak: number; // 连续干预考课次数
  frontierRuleViolations: number;   // 违制以非勋贵任边将次数
  unjustExecutions: number;         // 无故诛戮宗室/朝臣次数
  excessiveTaxCount: number;        // 滥征杂税次数
  abandonedFrontierCount: number;   // 弃守边镇次数
  predecessorPosthumous?: string;   // 先帝谥号（开局教学/改谥）
  predecessorTemple?: string;       // 先帝庙号
  /** 精力软节奏：当季劳顿值（0-100），叙述为精神/稍倦/疲惫三档，取代硬卡式精力数字 */
  toil?: number;
  /** 本季是否已触发过"夜已深"太监提醒 */
  nightReminderShown?: boolean;
  /** 最近一次静养的回合，每季仅一次（防一季刷满龙体、抹平驾崩风险） */
  lastRestTurn?: number;
  /** 累计通宵强撑次数（无视夜已深提醒继续处理，损耗圣体） */
  overworkNights?: number;
  /** 开局立后所选方案序号（0/1/2，供追溯） */
  consortPackageChoice?: number;
  /** 是否已办过三十岁广选（避免重复奏请） */
  haremExpanded?: boolean;
  /** 嫡长未立的上次扣好感回合（每4季一次） */
  lastHeirPressureTurn?: number;
  /** 已奏请过立储的嫡子ID（避免"再观察"后反复上奏） */
  heirProposedIds?: string[];
}

export interface FactionState {
  id: FactionId;
  name: string;
  power: number;           // 隐藏数值，不设上限
  warningThreshold: number;// 警戒线
  favor: number;           // 对皇帝好感 (0-100)
  eventModifier: number;   // 近期事件积累
  crisisStage: number;     // 0=平稳, 1=逼近, 2=越线危机激活
  overLineSeasons: number; // 累计越线季数
  atrophySeasons: number;  // 彻底萎缩季数
  /** 派系倾向 [-2,2]，一位小数；皇权不生成、不计算。旧档缺省 0。 */
  stanceTrend?: number;
  /** 本季埋点累计增量；季末结算后清零。 */
  stanceTrendQuarterDelta?: number;
  /** 配额所属回合，换季未结算时按 0 起算。 */
  stanceTrendQuarter?: number;
  /** 第3项：连年裁抑累积的长期积怨 [0,12]，只影响安抚/裁抑收益系数。旧档缺省 0。 */
  factionGrudge?: number;
  /** 第3项：连续安抚形成的姑息惯性 [0,3]，只抬高下次裁抑反弹。旧档缺省 0。 */
  appeaseStreak?: number;
  /** 第3项：最近一次危机处置类别，用于判断搁置期是否开始自然回落。 */
  factionMemoryAction?: 'suppress' | 'appease';
  /** 第3项：最近一次危机处置回合。 */
  factionMemoryTurn?: number;
  /** 第3项：连续无处置季数，搁置期才衰减积怨。 */
  factionIdleSeasons?: number;
  /** 坐大实祸：连续越线季数（退出越线即清零）；旧档缺省 0。与只增不减的 overLineSeasons 分开。 */
  factionEntrenchedSeasons?: number;
  /** 坐大实祸：本轮连续越线是否已发过质变折；清零或裁决后复位。旧档缺省 false。 */
  factionEntrenchmentCulminationIssued?: boolean;
}

/** 第7项：事件定性标签（纯叙事，不改七维计分、不与污点/功绩计数叠分） */
export type EventTag = 'compelled' | 'indiscretion';

export interface HistoricalRecord {
  turn: number;
  year: number;
  season: Season;
  category: '政事' | '人事' | '军务' | '灾异' | '宗室' | '密奏' | '谥议' | '外交';
  summary: string;
  dimension?: keyof LegacyScores;
  notable?: boolean; // 供终局国史引用
  /** 第7项①：不得已 / 失策定性标签；旧档缺省无标签 */
  eventTag?: EventTag;
}

export interface LegacyScores {
  minsheng: number;  // 民生 (15)
  caizheng: number;  // 财用 (15)
  lizhi: number;     // 吏治 (15)
  /** 朝局 (15)：内置键名沿用 paixi，显示为朝局；由派系均衡底分与群体态度修正合成 */
  paixi: number;
  zongshi: number;   // 宗室稳定 (15)
  junzheng: number;  // 军政 (15)
  zaiyi: number;     // 灾异应对 (10)
}

/** 群体态度事件可影响的七项核心指标（内部键名，朝局沿用 paixi 的历史键） */
export type GroupMetricKey = 'minsheng' | 'caizheng' | 'lizhi' | 'court' | 'zongshi' | 'junzheng' | 'zaiyi';

export interface LegacyTracker {
  moraleSamples: number[];
  famineCount: number;
  taxCollectionRates: number[];
  deficitSeasons: number;
  corruptionCasesHandled: number;
  landSurveySuccesses: number;
  impeachmentsHandled: number;
  consecutiveNoCrisisSeasons: number;
  maxNoCrisisStreak: number;
  battlesWon: number;
  battlesLost: number;
  territoriesExpanded: number;
  /** 其中真正纳入版图的实土处数（羁縻/册封不计），旧档缺省 0 按羁縻保守计分 */
  territoriesAnnexed?: number;
  /** 州府失守/收复拉锯统计（V1.4 州府级失守系统） */
  prefecturesLostTimes?: number;     // 累计失守次数（同一府可反复）
  prefecturesRecoveredTimes?: number;// 累计收复次数
  capitalEverFell?: boolean;         // 京兆府是否曾失守（亡国触发）
  gaituguiliuSuccesses: number;
  rebellionsQuelled: number;
  disastersTotal: number;
  disastersRelieved: number;
  royalStrifeOccurred: boolean;
  guardsLostControl: boolean;
  eunuchIsolatedCourt: boolean;
  notableAchievements: string[];
  notableFaults: string[];
  /** V1.2：常设第二收入渠道统计 */
  commercialTaxSeasons?: number;   // 累计榷课季数（连征递减）
  /** 最近四次榷课的回合，疲劳只按近四季计，停征可恢复 */
  commercialTaxTurns?: number[];
  commercialTaxTotal?: number;     // 商税累计入库
  confiscationTotal?: number;      // 查抄追赃累计入库
  marketRevenueTotal?: number;     // 边境互市累计入库
  populationRegistrations?: number;// 编审人丁次数
  /** V1.2税制统计 */
  additionalTaxTotal?: number;      // 加税累计入库
  remissionCount?: number;          // 蠲免次数
  arrearsCollected?: number;        // 追征积欠累计
  taxResistanceEvents?: number;     // 抗税事件次数
  juannaOfficesSold?: number;       // 捐纳售出官职数（鬻爵污点）
  /** 第7项③：鬻爵收入确实定向用于赈灾/边备的有效笔数；仅 relieveDisaster / war_prep 且当季在征捐纳、事由匹配才记 */
  juannaEarmarked?: number;
  /** 朝臣/群体态度事件累计修正（每项钳制在 -4~4，终局折算入七维） */
  groupMetrics?: Partial<Record<GroupMetricKey, number>>;
  /** 群体事件埋下的隐患标记（连锁事件、灾异压力） */
  groupFlags?: {
    saltContracted?: boolean;       // 曾准许豪强承包盐井
    lecturePermitted?: boolean;     // 曾默许清流讲学结社
    luxuryRisk?: boolean;           // 宫中奢靡未革，灾异时加剧财用压力
  };
}

export type EndingTrigger =
  | 'foreign_conquest'   // 异族攻破京师，亡国结局
  | 'rebellion_fall'     // 地方叛乱攻破京师，亡国结局
  | 'royal_coup'         // 宗室亲王宫变篡位，篡位结局
  | 'sudden_death'       // 皇帝突发死亡（刺杀、重病、意外），中道崩殂
  | 'natural_end';       // 年满七十，正常善终

export interface EndgameResult {
  trigger: EndingTrigger;
  triggerLabel: string;
  difficulty?: GameDifficulty; // 本局治世难度
  upperTier?: '顶级' | '中档' | '普通'; // 上谥细分（仅 tier=上谥时有值）
  reignYears: number;
  finalAge: number;
  dimensions: LegacyScores;
  bonusPoints: { label: string; points: number }[];
  penaltyPoints: { label: string; points: number }[];
  totalScore: number;
  tier: '上谥' | '平谥' | '下谥';
  posthumousChar: string;
  posthumousMeaning: string;
  templeName: string | null;
  fullTitle: string;
  libuProposal: string;    // 礼部拟谥文本
  hanlinDebate: string;    // 翰林院驳议文本
  menxiaReview: string;    // 门下省复核文本
  historyParagraphs: [string, string, string, string]; // 四段式国史评价（第四段本朝史臣曰不动）
  /** 第7项②：亡国/宫变后的后朝史官评价，追加为第五段，仅三类结局有值 */
  successorComment?: string;
  /** 第7项①：得失之鉴——带 compelled/indiscretion 标签的编年摘录（不参与计分） */
  eventTagReview?: string[];
}

export interface RumorItem {
  id: string;
  turn: number;
  source: '御史风闻' | '宦官密报' | '市井清议' | '边塞急递' | '太医院脉案';
  text: string;
  relatedFaction?: FactionId;
}

// ==== V1.2 税制：六种加税、苛敛值、廷议 ====
export type AdditionalTaxId =
  | 'dingkou'      // 丁口钱：按在册丁口四季摊
  | 'tianmu'       // 田亩附加：按清丈亩数随夏秋并收
  | 'yantie'       // 盐铁加榷：官价加码，四季常收
  | 'jiuqu'        // 酒榷与曲引：酒税与酒曲专卖
  | 'guanjin'      // 关津过税：要津漕路设卡抽分
  | 'juanna';      // 捐纳与市籍钱：鬻爵与坐商税

export interface ActiveAdditionalTax {
  taxId: AdditionalTaxId;
  startTurn: number;
  expiryTurn: number | null;   // 明定年限；null 表示无期限（视为常制，代价更重）
  pretext: string;              // 加税由头（灾/战/河工/大丧/登基）
  forced: boolean;              // 是否强行下旨（不顺朝议把柄）
  eunuchSupervised: boolean;    // 是否派中使监税
  reconsiderCount: number;      // 开关次数，>1 记"朝令夕改"，实收递减
}

export interface TaxRemission {
  id: string;
  daoId: DaoId;
  startTurn: number;
  seasons: number;              // 蠲免延续季数
  reason: string;               // 遇灾/遇战/登基大典
}

// ==== 紫宸殿召见 / 澄闻殿问对（不直接显示四维，按次数收窄区间） ====
export type SummonQuestionId = 'duty' | 'advice' | 'peer'
  | 'grain' | 'bandits' | 'people' | 'border'
  | 'treasury' | 'personnel' | 'justice'
  | 'doubt';

/** 澄闻殿问答处置：留中（只入皇城司密档，皇帝独知）/ 宣付外朝（进朝议，影响派系与声望） */
export type DialogueDisposition = 'retained' | 'published';

/** 互证对质记录：被评者当殿自陈，与提问官评价比对 */
export interface DialogueConfrontation {
  targetName: string;
  targetAuditId?: string;
  challengerAnswer: string;
  verdict: 'confirmed' | 'disputed';
  summary: string;
}

export interface SummonDialogueExchange {
  questionId: SummonQuestionId;
  questionLabel: string;
  targetName?: string;   // 问上下级/同僚时的对象
  answer: string;        // 官员回答
  /** 对答中凝练出的可查考情报，由澄闻殿/紫宸殿问对后写入皇城司卷宗 */
  intel?: {
    text: string;
    category: import('./game').IntelLogEntry['category'];
    refKeys?: string[];
    /** 这条情报的可靠度定性（确凿/可信/未确/风闻），供问对卡展示；旧档缺省不显示 */
    reliability?: '确凿' | '可信' | '未确' | '风闻';
  };
  /** 留中/宣付处置，缺省视为留中 */
  disposition?: DialogueDisposition;
  /** 宣付回合（防重复结算好感） */
  publishedTurn?: number;
  /** 互证对质结果（仅 peer 问答可有） */
  confrontation?: DialogueConfrontation;
}

export interface SummonRecord {
  officialId: string;
  count: number;                 // 累计召见次数（决定区间精度）
  lastTurn: number;
  lastDialogue?: SummonDialogueExchange[]; // 上一次召见对话内容，供界面回看
  /** 历次召见所见的派系立场（用于"连观三次立场一致方锁定派系倾向"） */
  stanceHistory?: string[];
}

// ==== 每季地方官回京述职（道/府/县各一人，来自不同的道） ====
export interface AuditVisit {
  id: string;
  level: '道' | '府' | '县';
  officialId: string;
  /** 防重复述职用的稳定标识：中央官取 official.id，县级官取 mag_xxx（县级官不在 officials 字典中） */
  stableKey?: string;
  officialName: string;
  officeLabel: string;
  daoId: DaoId;
  daoName: string;
  isFrontier: boolean;   // 是否边境道（触发太监提醒）
  borderNote?: string;   // 边境兵事提醒文案
  questioned: boolean;   // 是否已问完三问（职掌/施政/同僚，全部问过才锁定，不可再问）
  /** 已问过的问题；未满三问时可继续勾选未问之题追问，累积对话 */
  askedQuestions?: SummonQuestionId[];
  /** 立绘用：县级述职的县类型（县/寨/堡），寨主、堡监押为武职勋贵 */
  countyType?: '县' | '寨' | '堡';
  /** 县级述职席位（知县/县尉），用于问对时反查真实体与差异化卷宗 */
  countySeat?: 'magistrate' | 'marshal';
  /** 县级述职卷宗：对应的 county id（县级官实体化后据此打开卷宗/反查真实体） */
  countyId?: string;
  /** 述职问询对话（累积保留，可多次问对逐题补充） */
  dialogue?: SummonDialogueExchange[];
  /** 由降旨宣召抵京者生成：不占每季三名轮番述职名额，但同在澄闻殿接见 */
  isSummoned?: boolean;
  /** 问对据实评语，供年度考课参考（不示精确数值） */
  auditNote?: string;
  /** 已对质过的对象名（防重复传人对质） */
  confrontedTargets?: string[];
}

// ==== 先帝本纪（虚拟先帝，单条覆盖；不计入玩家自己结局评价） ====
export interface PredecessorAnnalsEntry {
  id: 'predecessor';
  recordedAt: string;
  dynastyName: string;
  emperorName: string;   // 先帝御名（随机生成，或"先帝"）
  eraName: string;       // 先帝年号
  reignYears: number;
  endingTriggerLabel: string;  // 虚拟结局
  totalScore: number;
  posthumousChar: string;
  posthumousTemple: string;
  posthumousMeaning: string;
  summary: string;       // 一生概要
  notableDeeds: string[];
}

// ==== 崇元庙祭祀记录 ====
export interface TempleSacrificeRecord {
  lastSacrificeYear: number;
  lastSacrificeTurn: number;
  totalSacrifices: number;
  /** 先帝遗范庇佑——祭祀后若干季内民心/宗室稳定的小幅增益 */
  blessingUntilTurn?: number;
  blessingMerit?: number;
}

export interface GameSettings {
  enablePredecessorTutorial: boolean;
  muted: boolean;
  /** 精力软节奏模式（默认true）：核心事务免费、杂务可委托、软提醒替代硬卡 */
  softEnergyMode?: boolean;
  /** 召见推荐列表隐藏无疑点官员；缺省 false，保留轮询策略 */
  hideNoDoubtSummon?: boolean;
}

// ==== 新手引导流程阶段 ====
export type TutorialStage =
  | 'entry'       // 登基过场待播放（强制，文本可跳过）
  | 'greeting'    // 入场问候待播放（引导，不锁死）：都知指向紫宸殿遗诏
  | 'letter'      // 先帝遗诏展阅中（紫宸殿/浮标）
  | 'tour-offer'  // 遗诏读毕，都知请旨是否随行巡殿
  | 'tour'        // 十殿巡览：宫城高亮当前殿，点击只禀报不实际入殿
  | 'finale'      // 巡殿毕，都知收尾，请前往宣政殿听朝
  | 'return'      // 旧档兼容：归朝提示待播放
  | 'done';       // 引导结束

export interface TutorialState {
  stage: TutorialStage;
  eunuchName: string;        // 本局内侍都知姓名（王谨为示例名，实际随机）
  letterReadIds: string[];   // 已展阅的遗诏段落
  letterArchived: boolean;   // 整卷是否已收入御案旧档
  letterSkipped: boolean;    // 是否速览跳过全文
  tourIndex?: number;        // 十殿巡览进度（已禀报的殿数，0-10）
  tourSkipped?: boolean;     // 是否跳过巡殿引导
  /** 已完成「东宫习政」新手剧本（独立演练档），正式局免季末条陈强制打勾 */
  scenarioDone?: boolean;
  /** 演练档标记——为真时所有自动/手动落盘一律跳过，演练数据不污染正式存档 */
  scenarioActive?: boolean;
  /** 季末「都知条陈」必看清单阅记录 */
  seasonChecklist?: { turn: number; readIds: string[] };
}

// ==== 三公（太尉/司徒/司空）荣养虚衔 ====
export type SangongTitle = '太尉' | '司徒' | '司空';

/** 三公在册记录：只拿俸禄、可议政、无实权；不听其言不影响派系 */
export interface SangongRecord {
  officialId: string;
  name: string;
  title: SangongTitle;
  promotedTurn: number;
  formerOfficeLabel: string;
  /** 原实职 officeId（荣养时记录，供起复指定官职时反查） */
  formerOfficeId?: string;
  faction: FactionId;
  /** 危难起复计数（起复后离册） */
  restoredTurn?: number;
  /** 起复时所授实职 officeId */
  restoredToOfficeId?: string;
}

/** 三公起复资格所需的"国难"标记由引擎按危机局面判定 */

// ==== 散官荣养（从二品/正三品/正四品明升暗降，文武分治）====
/** 散官虚衔：上散官（从二品，只文系）、中散官（正三品，文武）、下散官（正四品，文武） */
export type HonoraryRank =
  | '光禄大夫'                       // 上散官·文（从二品；从二品无武系实缺，不设武衔）
  | '金紫光禄大夫' | '冠军大将军'   // 中散官·文 / 武（正三品）
  | '中散大夫' | '折冲都尉';        // 下散官·文 / 武（正四品）
export type HonoraryTier = 'senior' | 'upper' | 'middle';
export type HonoraryLine = 'civil' | 'military';

/** 散官在册记录：只拿厚禄、不预实政；有阙可主动起复，代价逐次递增 */
export interface HonoraryRankRecord {
  officialId: string;
  name: string;
  rank: HonoraryRank;
  tier: HonoraryTier;
  line: HonoraryLine;
  promotedTurn: number;
  formerOfficeLabel: string;
  formerOfficeId?: string;
  faction: FactionId;
  /** 起复次数（含已起复离册者，按 officialId 累计），用于代价递增 */
  restoreCount: number;
  /** 起复后自册中移除，此处留痕供查询 */
  restoredTurn?: number;
  restoredToOfficeId?: string;
}

// ==== 辅臣录 / 佞臣录 与臣子谥法 ====
export type MinisterShiyiTier = '文臣' | '武臣' | '通谥' | '恶谥';

/** 生平档案：官员任内可追溯的功过数据，作为谥号与传记依据 */
export interface MinisterDossier {
  officialId: string;
  name: string;
  /** 最高实职（三省长官/枢密使/三公/边帅等） */
  peakOfficeLabel: string;
  faction: FactionId;
  isMartial: boolean;
  /** 是否战死（不限级别） */
  diedInBattle: boolean;
  deathTurn: number;
  deathCause: string;
  /** 累计战功（战役胜场，武将） */
  battlesWon: number;
  /** 治绩评分 0-100（由任内四维/考课/民生事件累计） */
  governanceScore: number;
  /** 忠诚 0-100 */
  loyalty: number;
  /** 贪腐 0-100（越高越可能恶谥） */
  corruption: number;
  /** 重大事迹（传记正文条目） */
  notableDeeds: string[];
  /** 卒年用词对应的品级（在任取现任官职、致仕取最后实职；死亡当场写入）。旧档缺省按卒年用词兜底。 */
  shiyiGrade?: number;
  /** 战事名（出征「征X之役」用敌方据点、守城「守X之役」用我方府州军），供薨终卒/战殁后用。 */
  deathCampaignLabel?: string;
  /** 削职待入佞臣录标记：犯罪削职当刻存削职前官职，死后立恶谥折入录。旧档缺省无。 */
  pendingShame?: { officeLabel: string; crime: string; officeId?: string | null; martial?: boolean; grade?: number };
  /** 拟谥三候选 */
  shiyiCandidates?: { char: string; meaning: string; tier: MinisterShiyiTier }[];
  /** 玩家选定的谥号 */
  finalShiyi?: string;
  finalMeaning?: string;
  finalTier?: MinisterShiyiTier;
  /** 礼部/翰林/门下三步拟谥叙述 */
  libuProposal?: string;
  hanlinReview?: string;
  menxiaReview?: string;
}

/** 已入录的谥号档案（善入辅臣录，恶入佞臣录） */
export interface MinisterShiyiEntry extends MinisterDossier {
  recordedTurn: number;
  eraYearLabel: string;
  /** 玩家评价 */
  playerComment?: string;
}

// ==== 宗室字辈赐名 ====
export interface GenerationNameState {
  /** 皇子共用字辈（皇帝即位时择定，终身不变） */
  heirGenerationChar: string;
}

/** 地方近事定性快照：每季末各道一份，供召对时报“较前季”趋势（不出示数值） */
export interface LocalBriefSnapshot {
  turn: number;
  tax: 0 | 1 | 2 | 3;
  morale: 0 | 1 | 2 | 3;
  security: 0 | 1 | 2 | 3;
  refugees: 0 | 1 | 2 | 3;
  defense: 0 | 1 | 2 | 3;
  commerce: 0 | 1 | 2 | 3;
  disaster: string;
  goodOfficial?: string;
  badOfficial?: string;
  mainIssue: string;
}

/** 皇城司密档条目：无所不查无所不报（官/民/灾/边/派），标签供决策界面匹配 */
export interface IntelLogEntry {
  turn: number;
  target: string;                  // 展示用对象名
  text: string;                    // 叙述式正文，不出示精确数值
  /** 展开全文前的"核心一句"（不含署名套语）；旧密档无此字段时回退取 text */
  core?: string;
  /** 署名：勾当皇城司公事之名；旧密档/太监奏报无此字段 */
  reporterName?: string;
  category: 'capital_official' | 'local_official' | 'border' | 'civil' | 'disaster' | 'foreign' | 'faction' | 'command';
  /** 关联对象键（如 candidate:xxx / county:xxx / official:xxx），供相关密档匹配 */
  refKeys?: string[];
  /** 急报标记：灾情/重大边情，密档页置顶并触发跨页提醒 */
  urgent?: boolean;
  /** 情报等级：决定详略（L1风闻/L2密档/L3洞察） */
  intelLevel?: 1 | 2 | 3;
  /** 密档可靠度（0~100），由情报等级、线人深度、主官才具与经费状况决定；越高越可作实据 */
  reliability?: number;
  /** 该对象线人经营深度（0~5），同目标反复差遣可加深，新增密档更详 */
  informantDepth?: number;
  /** 密档时间戳（记为成文当季，非换季后） */
  year?: number;
  season?: Season;
  /** 情报可信度补丁——构陷密档内部标记；玩家界面不得直接展示 */
  fabricated?: boolean;
  /** 同一件事的线索键；矛盾标记只在本条证据链生效，不扩散到该官员全部密档 */
  claimKey?: string;
  /** 第5项① 边报三分类：急报/探报/邀功报；只 border/foreign 条目有，旧档/关闭态缺省 */
  reportKind?: 'urgent' | 'scout' | 'merit';
  /** 第5项① 边报内部注水档 0-3；只压低本条情报可靠度，不展示数值、不碰真实战场数值 */
  reportInflation?: 0 | 1 | 2 | 3;
}

/** 勾当官可靠度定性档：影响署名密档的可信度，旧档缺省 normal */
export type GouDangReliability = 'unreliable' | 'normal' | 'reliable';

/** 勾当皇城司公事：提举皇城司副手，多员，只作密折署名不入朝班、无立绘 */
export interface GouDangOfficer {
  id: string;                      // 存档用 id（gd_序号）
  name: string;                    // 开局从官员姓名库抽调
  personality: PersonalityType;    // 决定密折行文风格
  appointedTurn: number;           // 补授回合
  retireTurn: number;              // 到任满若干季依次换人（错峰）
  /** 署名可靠度，由性格基线生成，诬告查实后降档；旧档缺省 normal */
  reliability?: GouDangReliability;
  // 离任缘由仅在更替奏章中叙述，不留档（清理未使用的 cause 字段）
}

/** 治世难度：常制（默认） / 难制（常制得一上谥后解锁） */
export type GameDifficulty = 'normal' | 'hard';

/** 民变预警档位：平静 / 骚动 / 沸腾 / 将变（纯展示，不改亡国阈值） */
export type RebellionTier = 'calm' | 'unrest' | 'boiling' | 'critical';

/** 御览备忘：玩家自写批注，纯 UI 辅助，绝不参与任何模拟判定 */
export type MemoCategory = 'official' | 'personage' | 'emperor' | 'faction' | 'county' | 'prefecture' | 'misc';

export interface MemoEntry {
  text: string;
  /** 存笔当季（state.turn），回看时可知批注新旧 */
  season: number;
  /** 毫秒时间戳，供备忘册按最近改动排序 */
  updatedAt: number;
  /** 存笔时的条目名；原实体亡故或被移除后仍可辨认 */
  label?: string;
}

/** 流民流向账：只记官府安置、豪右荫附、避役隐附与啸聚为乱的大势，不入派系势力结算。 */
export interface RefugeeCurrentEntry {
  court?: number;
  private?: number;
  hidden?: number;
  rebel?: number;
  lastTurn?: number;
}

export interface GameState {
  schemaVersion: number;
  difficulty?: GameDifficulty; // 缺省按常制
  rngSeed: number;
  phase: GamePhase;
  activeHall: HallId;
  turn: number;            // 1 - 200
  year: number;            // 1 - 50
  season: Season;
  emperor: EmperorState;
  treasury: number;        // 国库现银（恒 >=0；不足部分转记 deficit 亏空）
  /** 季末内廷/朝局提示（勾当公事更替、设司奏请、内帑奏报等），在结算框展示，避免被统一换季提示吞掉 */
  seasonNotices?: string[];
  /** 亏空（欠饷台账）：国库穿底时把缺口转记于此，结余先填旧欠 */
  deficit?: number;
  /** 本季亏空变动：正数为新增亏空，负数为填债；供结算框呈现 */
  lastDeficitChange?: number;
  /** 亏空期间缓发的宗室禄米（欠禄台账）：有结余时优先补发 */
  stipendArrears?: number;
  /** 连续欠禄季数：累计深久则宗室怨望另线增长，与流民叛乱压力分离 */
  stipendArrearsSeasons?: number;
  /** 亏空期间缓发的官俸（欠俸台账，两）：有结余时优先补发 */
  officialSalaryArrears?: number;
  /** 本季实发折色俸银（两），供结算框单列 */
  lastSeasonOfficialSalarySilver?: number;
  /** 本季实发本色禄米（石），供结算框单列 */
  lastSeasonOfficialSalaryGrain?: number;
  /** 本季实发候缺廪给（两，候补三成薄俸已扣缓发），供结算框单列 */
  lastSeasonReserveStipend?: number;
  /** 本季领候缺廪给的候补人数，供结算框呈现 */
  lastSeasonReserveStipendCount?: number;
  /** 本季夺俸停发的官员数，供司农寺呈现"夺俸做实" */
  lastSeasonDockedCount?: number;
  grain: number;           // 国家仓廪（石）
  nationalMorale: number;  // 全国民心均值
  totalRefugees: number;   // 全国流民总数
  /** 流民流向账：旧档缺省按空账兼容；仅供内部记账与定性文案，不向玩家展示人数或隐丁确数。 */
  refugeeCurrents?: Partial<Record<DaoId, RefugeeCurrentEntry>>;
  lastSeasonRevenue: number;
  lastSeasonExpense: number;
  /** 本季秋税征粮（石），供结算框单独呈现，避免秋季只见银两进项 */
  lastSeasonGrainRevenue?: number;
  /** 本季加税净入库（两，已扣关津自抵消；不含追征积欠），供季末结算框单列 */
  lastSeasonAdditionalTaxRevenue?: number;
  /** 廷议已授权主动启衅宣战的外族（和战之议通过后置位）；对方挑衅时可径下诏无需此授权 */
  warDebateAuthorization?: FrontierFactionId[];
  factions: Record<FactionId, FactionState>;
  officials: Record<string, Official>;
  centralOffices: Record<CentralOfficeId, OfficeSlot>;
  /** 六部堂上：每部本季部务指令与冷却 */
  ministryAffairs?: Partial<Record<MinistryId, MinistryAffair>>;
  /** 岁务钦定：一年一议、夏秋奉行、冬终课报 */
  ministryAgenda?: MinistryAgendaState;
  /** 司农寺岁计纲目：春立夏补、冬终课报 */
  sinongOutline?: SinongOutlineState;
  localOffices: Record<string, OfficeSlot>; // dao/prefecture offices
  daos: Record<DaoId, DaoData>;
  prefectures: Record<string, PrefectureData>;
  counties: Record<string, CountyData>;
  frontiers: Record<FrontierFactionId, FrontierThreatState>;
  frontierZones: Record<string, FrontierZone>;
  campaigns: ActiveCampaign[];
  /**
   * 异族跨季围城——异族攻城不再一季掷骰即定，改为与玩家出征对称的攻防分推进。
   * 每项对应一个正在围攻的州府；攻防分逐季累积，满阈值则城破、回落则解围。旧档缺省为空（走即时失守兜底）。
   */
  sieges?: FrontierSiege[];
  /** 殿前司直属禁军 */
  imperialGuard?: ImperialGuardState;
  /** 宫城安全 0-100：由禁军兵额士气与宿卫三职在任推演，影响宫变风险与终局军政；旧档按季重算 */
  palaceSecurity?: number;
  /** 钱粮实绩台账：按年记录司农寺/六部真实办理事项 */
  financeDeeds?: FinanceDeed[];
  /** 文教实绩台账：按年记录崇文殿刊书修史兴学与礼制更定 */
  cultureDeeds?: CultureDeed[];
  /** 礼乐典仪国策 */
  ritualPolicy?: RitualPolicy;
  /** 国是方针 */
  nationalPolicy?: NationalPolicyState;
  /** 最近一次国是大议发生的年份，避免同一节点重复刷 */
  lastNationalDebateYear?: number;
  /** 士林风向 0-100：由科场公否、刊书兴学累积，反馈廷议与登科 */
  scholarMood?: number;
  /** 大朝会殿最宽严裁决，影响三载考课上下档阈值 */
  appraisalStrictness?: 'strict' | 'lenient' | 'maintain';
  /**
   * 殿最政策三年生效窗口：大朝会在「本次考课完结、下次考课开始」那年裁决殿最
   * 写入 [startTurn, untilTurn]，仅覆盖下一次三载考课期（untilTurn 即下一次考课季）。
   * 旧档缺这两字段时保持旧行为（appraisalStrictness 永久生效），零回归。
   */
  appraisalStrictnessStartTurn?: number;
  appraisalStrictnessUntilTurn?: number;
  /** 大朝会待定夺事近三年用过的议题 key（事件 id 或 'appraisal'/'disaster'/'frontier'），供事件池去重轮换 */
  grandCourtAgendaHistory?: string[];
  /** 优叙详审：默认关（高分无阙者后台静默加俸）；开启后此类官员也进优叙折供亲裁 */
  detailAppraisalReview?: boolean;
  /** 考课诫勉台账：中下等只记档、不出折；历代总录可读 */
  appraisalAdmonitionLedger?: AppraisalAdmonitionRecord[];
  memorials: Memorial[];
  investigations: InvestigationCase[];
  /** 三法司会审案台账（御史纠劾高官） */
  impeachments: ImpeachmentCase[];
  consorts: Consort[];
  /** 后族台账（key 为 consortId，旧档缺省） */
  consortClans?: Record<string, ConsortClan>;
  royals: RoyalMember[];
  /** 外戚另册：赐婚公主所出子女（随驸马姓，不入玉牒谱牒树） */
  externalRelatives?: RoyalMember[];
  /** 后妃/宗室个人档案卷宗：key 为人物 id */
  personageArchives?: Record<string, PersonageArchiveEntry[]>;
  /** 世家大族图谱：key 为 clanId */
  clans?: Record<string, Clan>;
  /** 官员动态子嗣名册（全 optional；不设妻子/母亲实体） */
  offspring?: OffspringRecord[];
  /** 赐婚海选跨季台账（本季下诏、下季呈报名单） */
  marriageSearches?: MarriageSearch[];
  /** 已就年二十未婚奏请过选妃的宗室ID（避免重复上奏） */
  weddingPromptedIds?: string[];
  /** 已上过"二十岁定就藩/留京/暂缓"折的皇子ID（每人一次） */
  residencePlanPromptedIds?: string[];
  /** 太子薨逝后已上过继储折的季次（避免重复刷；立储成功后清空） */
  successionProposedTurn?: number;
  /** 最近一位太子薨逝季次；用于判定"储位因薨逝空悬"而非正常未立 */
  lastHeirLossTurn?: number;
  /** 郡王食邑本季划归王府的银粮（按宗室ID汇总，旧档缺省） */
  royalFiefIncome?: Record<string, number>;
  /** 已用过的封号（含已故宗室，全局不重复，旧档缺省） */
  grantedPeerageTitles?: string[];
  rumors: RumorItem[];
  chronicle: HistoricalRecord[];
  /** 起居注笔削：按回合标记 notable 条目为直书/讳书，影响士林与史评 */
  chronicleAnnals?: Record<number, '直书' | '讳书'>;
  legacy: LegacyTracker;
  settings: GameSettings;
  /** 御览备忘：key 为「分类:id」的稳定实体键，纯玩家手记 */
  memo?: Record<string, MemoEntry>;
  brotherHandoverTriggered: boolean;
  predecessorTutorialDone: boolean;
  lastKejuTurn: number;
  /** 上次武科回合：三年一届、第11季放榜（文举之后、考课之前）；旧档缺省设为当前回合避免读档即开科 */
  lastWukejuTurn?: number;
  lastAppraisalTurn: number;
  rebellionPressure: number; // 地方大规模民变/叛乱压力 (0-100)
  /** 民变镇压/预警：最近一次民情预警档位与回合 */
  rebellionAlert?: { tier: RebellionTier; turn: number; daoId: DaoId; countyId?: string };
  /** 最近一次戡抚急折生成回合（3 季冷却，旧档缺省） */
  rebellionCrisisLastTurn?: number;
  /** 宫变预警：最近一次「宗藩异动」折的回合与目标宗室（一季处置窗口，旧档缺省） */
  /** ignoredTurn?：玩家「姑置之」的回合，宽限数季内不重掷宫变骰 */
  royalCoupAlert?: { turn: number; royalId: string; ignoredTurn?: number };
  /** 南蛮劫掠预警：最近一次山峒出劫的档位与方位 */
  nanmanRaidAlert?: { daoId: DaoId; prefId?: string; turn: number; severe: boolean };
  /** 最近一次南蛮镇抚急折生成回合（3 季冷却，旧档缺省） */
  nanmanPacificationLastTurn?: number;
  /** 南疆悉平：四峒全部改土归流后置位 */
  nanmanPacified?: boolean;
  endgame?: EndgameResult;
  toastMessage?: string | null;
  // ==== V1.2 新增系统状态 ====
  diplomacy: Record<FrontierFactionId, DiplomacyState>; // 异族外交三项状态
  /** V1.3 胡虏相制：北狄↔西戎世仇关系（旧存档缺此字段时按默认60初始化） */
  factionRelations?: Record<string, FactionRelationState>;
  corruptionChains: CorruptionChain[];                   // 贪腐核查连锁链
  behaviorTags: BehaviorTags;                            // 行为标签统计
  pendingHaremEvents: HaremEvent[];                      // 后宫/外戚待处理事件
  autoRecordAnnals: boolean;                             // 终局是否录入崇元庙（默认开）
  lastHaremEventTurn: number;                            // 上次后宫事件回合（节流）
  lastDiplomacyTurn?: number;                            // 上次外交事件回合（节流）
  lastCorruptionTurn?: number;                           // 上次贪腐链触发回合（节流）
  doomTurns?: number;                                    // 亡国危机持续季数（缓冲：连续3季高压才亡国）
  /** 京兆围城战乱累计损耗（与 FrontierSiege.wear 同口径） */
  capitalSiegeWear?: SiegeWear;
  /** 京兆围城守御裁决损耗修正系数 */
  capitalSiegeWearFactor?: number;
  /** 京兆守城战殁累积风险台账（官员ID→分） */
  capitalCasualtyRisk?: Record<string, number>;
  /** 难度曲线A档：每道最近一次州府失守的季度，用于失守冷却（同道3季内最多失守一府）；旧档缺省视为无冷却 */
  lastPrefectureFallTurnByDao?: Record<string, number>;
  /** V1.2：本季已用粮折银的石数（每季重置，上限为当季支出的40%） */
  grainUsedForSilver?: number;
  // ==== V1.2 税制：加税、苛敛、积欠、蠲免 ====
  activeAdditionalTaxes?: ActiveAdditionalTax[];          // 当前在征的加税（上限两项）
  /** 各加税累计开征次数（蠲除后再开亦累计，用于「朝令夕改」实收递减；旧档缺省按 0） */
  taxLevyCounts?: Partial<Record<AdditionalTaxId, number>>;
  taxRemissions?: TaxRemission[];                         // 生效中的蠲免
  austerityValue?: number;                                // 苛敛值（黑箱，不直接显示数字）
  arbitraryTaxOrders?: number;                            // 不顺朝议强行加税次数
  // ==== 新手引导 ====
  tutorial?: TutorialState;                              // 开局五段引导进度（旧档缺此字段时按 done 处理）
  // ==== 登基首朝与崇元庙 ====
  accessionFirstCourtHandled?: boolean;                  // 登基首朝三事是否已生成处理过
  predecessorAnnals?: PredecessorAnnalsEntry | null;     // 先帝本纪（单条，新开局覆盖）
  templeSacrifice?: TempleSacrificeRecord;               // 祭祀记录
  summons?: Record<string, SummonRecord>;                // 召见对话记录（按官员ID）
  currentAudits?: AuditVisit[];                          // 本季回京述职官员
  /** 述职道序轮转游标：指向 DAO_AUDIT_ORDER 中本季起始道（按距京兆府远近排序） */
  auditRotationCursor?: number;
  /** 述职历史：最近述职过的官员 stableKey，优先挑选从未述职者 */
  auditHistory?: string[];
  /** 边境道最近一次述职的回合（用于"半年保底"插队） */
  auditFrontierLastTurn?: Partial<Record<DaoId, number>>;
  /** 监军督公上次定期密折的回合：有边情每季一封、无事每两季一封 */
  lastJianjunReportTurn?: number;
  yuqinRulesSeen?: boolean;                              // 清宁殿祖制弹窗是否已看过
  /** 精力软节奏：本季经三省议处批复的奏章数（用于太监季末禀报） */
  councilResolvedThisTurn?: number;
  /** 本季已授任过的官职 id 列表：同一官职每季只能授任一次，下季方可再换人 */
  appointedOfficesThisTurn?: string[];
  /** 本季第一批考课已处置官员 id 列表：第二批更调折入池时统一排除，避免刚升迁／迁重／贬黜／留任者再入池；旧档缺省按空集处理 */
  appraisalHandledOfficialIdsThisTurn?: string[];
  /** 连续违议计数：完全不采荐举意见、另择名单外之人时累加；听从即清零。达3次触发惩罚 */
  nominationDefianceStreak?: number;
  /** 违议累计惩罚次数（供累加与 notableFault 去重） */
  nominationDefiancePunished?: number;
  /** 县席违议计数：同席有未决县荐折而自择名单外之人时累加；听从或折已结案清零。旧档缺省为0 */
  countyNominationDefianceStreak?: number;
  /**
   * 留中自择的荐举意见存档：折留中后 resolve，但名单外自择仍算违议，故按职位留存主荐派系与听从名单
   * 直至该职位完成任命。key=officeId。
   */
  nominationWatch?: Record<string, { acceptedCandidateIds: string[]; defiedFaction: FactionId; senderName: string }>;
  // ==== 皇城司情报组织（归属皇权，投资逐级升级；叙述式情报不出示精确数字） ====
  intelligence?: {
    level: 0 | 1 | 2 | 3;           // 0未设 / 1风闻 / 2密档 / 3洞察
    chiefId?: string;                // 提举皇城司（立绘按官职固定）
    /** 勾当皇城司公事：开局4员，退休/病故后依次补授，专司密折署名 */
    gouDangOfficers?: GouDangOfficer[];
    factionReports?: Record<string, string>; // 各派态势叙述（按当前等级细致程度）
    /** 密档线索池：每条带结构化标签，供奏折界面按人/县匹配"相关密档" */
    surveillanceLog?: IntelLogEntry[];
    upkeepSeasons?: number;          // 维护费拖欠季数
    /** 设司折被驳回/暂缓的回合：四季度内不重复奏请 */
    establishDeferTurn?: number;
    /** 拨内帑济国用折上次生成的回合：六季度冷却 */
    purserGrantTurn?: number;
    /** 本季中使差遣累计次数（用于同季递减宦官势力增幅） */
    zhongshiDispatchesThisTurn?: number;
    /** 已下令、待下季季末统一结算的差遣（点击扣费，密报换季呈报）；targetId 为定向目标 */
    pendingCommands?: { command: 'observe_court' | 'spy_officials' | 'probe_factions' | 'watch_frontier' | 'counterintelligence'; orderedTurn: number; targetId?: string }[];
    /** 线人深度：目标键（official:xxx / faction:xxx / frontier:xxx）→ 经营层数（0~5） */
    informantDepth?: Record<string, number>;
    /** 可靠度缓存：目标键 → 最近一次密档可靠度（0~100），供 UI 显示"再察可核实" */
    reliabilityByTarget?: Record<string, number>;
    /** 边境情报保底：上次出现边境/异族情报的回合 */
    lastBorderIntelTurn?: number;
    /** 情报对象冷却：目标标识 -> 上次出现回合（同一对象2季内不重复） */
    recentIntelTargets?: Record<string, number>;
    /** 玩家上次进皇城司已读急报的回合（进殿即已读，下季新急报重新亮起） */
    lastReadUrgentTurn?: number;
    /** 皇城司主动移文冷却：目标官员ID -> 上次移文回合（三季内不重复） */
    proactiveTransferTurns?: Record<string, number>;
    /** 反间勘疑标记的密档键 -> 发现回合；只在本条证据链生效，八季后失效 */
    contradictionFlags?: Record<string, number>;
    /** 善毁案卷官员的焚帐标记：official:xxx -> 最近回合；不删除任何历史密档 */
    evidenceBurns?: Record<string, number>;
    /** 第6项① 宫闱联络：上次产出基础宫闱风闻的回合（低频节流） */
    palaceLiaisonLastTurn?: number;
    /** 第6项① 宫闱联络：后妃ID -> 上次高怨望外泄风闻回合（按人节流） */
    palaceLiaisonLeakLastTurn?: Record<string, number>;
    /** 第6项③ 质子/和亲风闻：异族ID -> 上次风闻回合（低频节流） */
    hostageRumorLastTurn?: Record<string, number>;
  };
  /** 灾情勘灾差遣台账：御史/中使查明灾情与瞒报 */
  disasterInquiries?: DisasterInquiry[];
  /** 灾情年度台账：按发生年逐笔记录，供大朝会汇报与历代总录统计 */
  disasterYearLog?: DisasterYearEntry[];
  /** 科举登科录：正科/恩科放榜结果存档 */
  kejuRecords?: KejuRecord[];
  /** 武科登科录：武正科/武恩科放榜结果存档 */
  wukejuRecords?: WukejuRecord[];
  /** 崇文殿取士国策：影响下一科录取 */
  kejuPolicy?: KejuPolicy;
  /** 在办工程：清丈/水利跨季结算台账 */
  pendingProjects?: PendingProject[];
  /** 北境玄朔关长城四段军事工程（独立于司农寺台账，可同步修） */
  greatWall?: GreatWallState;
  /** 内帑（皇帝私库）：皇城司与秘密赏赐的资金池，独立于国库 */
  imperialPurser?: {
    balance: number;                             // 内帑现银
    lastIncome?: { source: string; amount: number }[]; // 上季各项收入明细
    lastUpkeep?: number;                         // 上季皇城司经费支出
    totalBribes?: number;                        // 累计秘密赏赐支出
    /** 上次结算时的查抄累计额，用于按当季新增抽成 */
    confiscationBase?: number;
    /** 上次结算时的加税累计额，用于按当季新增抽成 */
    additionalTaxBase?: number;
    /** 秘密赏赐次数：频赐招风议，第3次起外朝渐有非议 */
    bribeCount?: number;
    /** 同一官员受密赐次数，用于边际递减（第n次增益 = 12×0.65^(n-1)，下限2） */
    bribeCounts?: Record<string, number>;
  };
  // ==== 三公 / 辅臣录·佞臣录 / 宗室赐名 ====
  sangong?: SangongRecord[];                          // 在册三公（最多3人，各职1人）
  /** 在册散官（上散文1、中散文武各2、下散文武各3），厚禄不预政、有阙可起复 */
  honoraryRoster?: HonoraryRankRecord[];
  /** 散官起复累计次数（按官员ID，离册后仍保留供下次代价递增） */
  honoraryRestoreCounts?: Record<string, number>;
  ministerDossiers?: Record<string, MinisterDossier>; // 重臣生平档案（按官员ID）
  starchives?: MinisterShiyiEntry[];              // 《辅臣录》善谥档案
  shameArchives?: MinisterShiyiEntry[];           // 《佞臣录》恶谥档案（独立存档，不入辅臣录）
  generationName?: GenerationNameState;           // 皇子字辈规则
  pendingRoyalNaming?: {                          // 待皇帝赐名的宗室新生儿（太监报喜弹窗三选一）
    id: string;
    relation: '皇子' | '皇女';
    gender: '男' | '女';
    birthTurn: number;
    candidates: string[];
    motherName?: string;                          // 生母（报喜文案："XX诞下皇子/皇女"）
  }[];
  /** 地方近事上季快照：召见地方官时用于真实趋势对比，旧存档可缺省 */
  localBriefSnapshots?: Record<string, LocalBriefSnapshot>;

  // ==== 权力运行层（命令—封驳—中旨 / 廷议 / 作战议事） ====
  /** 枢密使封驳倾向：每次中旨失败后提高，越高越易封驳皇帝军事命令（0-100，隐藏） */
  shumishiVetoBias?: number;
  /** 封驳权范围受限：true=仅倾巢/自定义规模可封驳（封驳权规制廷议决议） */
  shumishiVetoScopeLimited?: boolean;
  /** 枢密使威望：中旨胜利后下降，过低触发请辞剧情（0-100） */
  shumishiPrestige?: number;
  /** 前线将领对中旨的谨慎度：中旨失败后提高，越高越可能不完全执行中旨（0-100，隐藏） */
  frontierEdictCaution?: number;
  /** 朝中对诏令的观望：中书草诏失当（缺员/异派）后累积，越高越易被封还或阳奉阴违（0-100，隐藏） */
  courtEdictCaution?: number;
  /** 枢密使请辞是否已触发（避免重复） */
  shumishiResignTriggered?: boolean;
  /** 皇帝威权（含中旨胜负累积，终局国史引用；与派系 favor 独立） */
  imperialAuthority?: number;
  /** 连续打压宦官的层数：仅白名单打压动作显式累计；未达阈值时跌幅减缓，达3季全额生效 */
  eunuchPressureStreak?: number;
  /** 最近一次白名单打压所属回合，用于季末断链（连续两季无打压则清零） */
  eunuchSuppressionTurn?: number;
  /** 待拍板的廷议（宣政殿议事环节） */
  courtDebate?: CourtDebate | null;
  /** 作战议事：枢密院发兵前的决策流程 */
  warCouncil?: WarCouncil | null;
  /** 高层官职空缺待荐举队列（每季至多处理一份，避免压垮节奏） */
  pendingVacancies?: VacancyRecord[];
  /** 已生成过荐举折的空缺标记（避免重复推荐） */
  nominatedVacancies?: string[];
  // ==== 人才库 / 翰林待诏 / 恩荫固定制度 ====
  /** 人才库：已考中 yet 未任官的进士、世家勋贵优质子弟、三军积功武官，等待举荐拔擢 */
  talentPool?: TalentPoolEntry[];
  /** 恩荫名额台账：按官位层级配平，每年（4季）结算，每官终身有定限 */
  yinLedger?: YinQuotaRecord[];
  /** 上次恩荫结算年份（按年推进，非写死四季） */
  lastYinSettlementYear?: number;
  /** 难荫待办：为国事殉国或任上正三品以上病故者，待其有成年未仕子弟时生成难荫折 */
  pendingNanyin?: PendingNanyinRecord[];
  /** 强硬官员被强压次数累计（达阈值提升主动求致仕概率），按官员ID计 */
  coercionPressure?: Record<string, number>;
  /** 本季是否已生成抗旨折（节流，避免骚扰） */
  lastDisobedienceTurn?: number;

  // ==== 宣召面圣 / 廷议常驻 / 三省议处 / 大朝会 ====
  /** 宣召面圣：本季降旨宣召的地方官 stableKey（下季到京，同在澄闻殿召见） */
  summonedAudiences?: AudienceSummon[];
  /** 廷议连续未裁决季数（达2触发怠政弹劾） */
  debateNeglectTurns?: number;
  /** 年末大朝会（必须处理，turn%4==0 季末生成） */
  grandCourt?: GrandCourt | null;
  /** 已举行过大朝会的年份（避免重复） */
  grandCourtYears?: number[];
  /** 年度财政账（每季累加，春季大朝会汇总上一年后归档并清零） */
  annualLedger?: AnnualLedger;
  /** 上一年度已归档财政账（供春季大朝会读取完整四季数据） */
  lastAnnualLedger?: AnnualLedger;
  /** 历代年度总录：每年跨年归档一次，供玩家随时查阅往年收支、人事、派系与皇嗣 */
  annualArchive?: AnnualRecord[];
  /** 转运台账：最近若干笔中央调拨/邻道协济的发粮、途耗与脚价 */
  transportLedger?: import('../engine/supplyTransfer').TransportLedgerEntry[];
  /** 镇军移屯实边台账：在办与待归还的移屯记录 */
  tuntianDeployments?: TuntianDeployment[];
  /** 本季因枢密使封驳而收回成命的作战目标（编码 turn:zoneId，旧档缺省为空） */
  warVetoLockedTargets?: string[];
  /** 本季移屯奏请被枢密封驳的兵源/边道组合（编码 turn:from:to，旧档缺省为空） */
  tuntianDeployVetoLockedKeys?: string[];
  /** 玩家动作每季一次通用节流台账（编码 turn:action[:scope]，旧档缺省为空） */
  turnScopedActions?: string[];
  /** 述职历史明细：最近若干次回京述职的官员稳定标识与季度，供"近一年述职"提示 */
  auditHistoryDetail?: { key: string; turn: number }[];
  /** 近期已用过的廷议事件 id（节流，避免短时间内重复）；记录最近若干季 */
  recentDebateEventIds?: string[];
  /** 廷议事件触发台账：id -> { count 触发次数, lastTurn 上次触发季 }，用于重复降权与冷却 */
  debateEventStats?: Record<string, { count: number; lastTurn: number }>;
  /** 本季待议队列（每季抽多件时，除当前 courtDebate 外依次候场） */
  pendingDebates?: CourtDebate[];
  /** 主动廷议：本季是否已发起（每季限一次，换季清零） */
  activeDebateUsedTurn?: number;
  /** 主动廷议台账：事件id -> { count 发起次数, lastTurn 上次发起季 } */
  activeDebateStats?: Record<string, { count: number; lastTurn: number }>;
  /** 群体态度事件的短期朝局压力（每季扣 0.5 朝局分，逐季递减） */
  groupPressures?: { courtTurns?: number };
  /** 待触发的群体事件连锁（到季生成专项奏折） */
  pendingGroupChains?: { templateId: string; dueTurn: number; note?: string }[];
}

/** 宣召面圣：玩家点选地方官，本季降旨、下季进京，不占述职名额 */
export interface AudienceSummon {
  stableKey: string;       // official.id 或 mag_xxx
  name: string;
  officeLabel: string;
  daoId: DaoId;
  daoName: string;
  orderedTurn: number;     // 降旨季
  arriveTurn: number;      // 到京季（orderedTurn+1）
  countyType?: '县' | '寨' | '堡';
}

/** 年度财政账：平时结算累积，年末大朝会汇总展示（真实值，非反推） */
export interface AnnualLedger {
  year: number;
  income: { label: string; amount: number }[];    // 收入构成（夏秋两税/商税/盐铁/土贡/罚赎等）
  expense: { label: string; amount: number }[];   // 支出构成（俸禄/军费/河工/赈济等）
  taxBaseStart: number;   // 年初田亩税基合计
  taxBaseEnd: number;     // 年末田亩税基合计
  /** 年初/年末国家仓廪（石），供大朝会总奏报仓廪增减；旧档缺省不伪造 */
  grainStart?: number;
  grainEnd?: number;
}

/** 历代年度总录中的一年：财赋、官员出入、派系消长、皇嗣宗室与编年大事 */
export interface AnnualRecord {
  year: number;
  ledger: AnnualLedger;
  personnel: {
    appointments: string[];   // 新授/补授
    deaths: string[];         // 薨逝/病故（不含战死）
    battleDeaths?: string[];  // 战死/殉国（旧档缺省）
    retirements: string[];    // 致仕/乞休
    executions: string[];     // 伏诛/赐死/族诛
    vacancies: number;        // 归档时在任官职空缺数
  };
  factionTrends: {
    id: FactionId;
    name: string;
    power: number;
    favor: number;
    powerDelta: number;  // 与上一年终相比
    favorDelta: number;
    /** 归档时的派系士风定性来源 */
    stanceTrend?: number;
  }[];
  royals: {
    births: string[];
    deaths: string[];
    marriages: string[];
    total: number;       // 归档时在世宗室人数（不含外戚）
  };
  disasters: {
    total: number;
    small: number;
    medium: number;
    large: number;
    reported: number;
    concealed: number;
    verified: number;
    relieved: number;
    details: string[];
  };
  events: { season: Season; category: HistoricalRecord['category']; summary: string; notable?: boolean }[];
}

/** 年末大朝会：六部述职 + 一件待定夺事 + 尚书令总结 */
export interface GrandCourt {
  id: string;
  year: number;
  turn: number;
  /** 六部尚书年度述职文本（按职权汇报真实账目）；id 用于科举等专项子项的独立卡片键，缺省按 officeId */
  reports: { id?: string; officeId: string; name: string; officeLabel: string; text: string }[];
  /** 待定夺事项：可直接决定或发起廷议 */
  decision: {
    title: string;
    detail: string;
    proposerName: string;
    proposerOffice: string;
    /** 灾情赈济决议绑定的灾道（供裁决时复用统一赈济结算） */
    daoId?: string;
    directChoices: { id: string; label: string; hint: string }[];
    /**
     * 议程来源：'appraisal' 殿最宽严、'disaster'/'frontier' 直断局势题，或事件池事件 id。
     * 「发起廷议问众臣」据此复用同一议题源与同一结算入口，杜绝廷议选项与所问内容错配。
     */
    agendaSource?: 'appraisal' | string;
  };
  /** 尚书令年度总结与来年计划 */
  summary: string;
  /** 朝堂列席：中央官员 + 京畿道文武二官 + 京兆府知府钤辖 + 三公（在任）+ 本季回京述职官 */
  attendees?: GrandCourtAttendee[];
  /** 本场可询问意见的官员（按席位/辖区生成的定性看法，仅参考不改数值） */
  opinions?: Record<string, string>;
  /** 玩家已询问过的列席者 name+group 键（新公问以 courtQa 为准，旧档保留回退） */
  askedIds?: string[];
  /** 朝班公问：键为 `${attendeeKey}:${questionId}`，旧档缺省回退 opinions */
  courtQa?: Record<string, CourtQaEntry>;
  /** 辖区相关优先奏事：事发辖区恰有述职官在京时，其主动陈情 */
  regionalReports?: { key: string; name: string; officeLabel: string; text: string }[];
  /** 待定夺事若来自事件池，记事件 id（结算按事件效果表） */
  eventId?: string;
  /** 待定夺事的议题 key（'appraisal'/'disaster'/'frontier'/事件 id/'general'），写入 state 做近 3 年去重 */
  agendaKey?: string;
  /** 五年节点的国是大议（独立区块，非强制；旧档缺省） */
  nationalDebate?: NationalDebateBlock;
  resolved?: boolean;
  resolutionNote?: string;
}

/** 大朝会列席官员（宣政殿上朝） */
export interface GrandCourtAttendee {
  name: string;
  officeLabel: string;
  officeId?: string;          // 立绘取用（中央官）
  /** 三公列席：按荣誉虚衔取三公像，不占实职 officeId */
  honoraryTitle?: string;
  countyType?: '县' | '寨' | '堡';  // 立绘取用（地方官）
  group: 'central' | 'jingji' | 'audit';  // 中央 / 京畿道 / 本季述职
  /** 询问用：官员 id（中央可从 officials 取性格派系；述职官为 stableKey） */
  refId?: string;
  faction?: FactionId;
  personality?: PersonalityType;
  /** 该官辖区道 id（辖区相关事件优先奏事用） */
  daoId?: DaoId;
}

/** 大朝会朝班公问的六类公开问题 */
export type CourtQuestionId = 'decision' | 'treasury' | 'grain' | 'war' | 'disaster' | 'personnel';

/** 朝班公问条目：公开口径预览，不写卷宗、不改数值 */
export interface CourtQaEntry {
  questionId: CourtQuestionId;
  attendeeKey: string;
  /** 权限范围：全国 / 本道 / 本职 / 朝仪 */
  scope: '全国' | '本道' | '本职' | '朝仪';
  /** 信息权限：亲掌 / 据册 / 闻见 / 不预闻 / 套话 */
  access: '亲掌' | '据册' | '闻见' | '不预闻' | '套话';
  /** 立场：支持 / 反对 / 中立 / 避责 */
  stance: 'support' | 'oppose' | 'neutral' | 'evasive';
  /** 可信度：确凿 / 风闻 / 未确 / 套话 */
  reliability: '确凿' | '风闻' | '未确' | '套话';
  text: string;
}

/** 人才库条目：入仕来源于开局设定或科举/恩荫/军功，不凭空刷新 */
export interface TalentPoolEntry {
  id: string;                    // 对应 officials 池中的官员ID
  name: string;
  faction: FactionId;
  source: '科举进士' | '世家子弟' | '勋贵子弟' | '三军战功' | '恩荫子弟' | '吏员迁转' | '举荐' | '武科举人';
  /** 是否已在翰林院待诏（进士/高才）——待诏者需经拔擢才可入候选池 */
  inHanlinWaiting: boolean;
  /** 父祖官员ID（恩荫子弟） */
  patronOfficialId?: string;
  familyNote?: string;
  personality?: PersonalityType;
  entryYear: number;
  /** 科举当榜名次与等第（仅 source='科举进士'；旧档缺省不显示） */
  kejuRank?: number;
  kejuTier?: '一甲' | '二甲' | '三甲';
  /** 三军战功候补功绩分（纯计算派生、不向玩家展示；档位在展示时按在册候补滚动重排 */
  meritScore?: number;
  /** 旧档遗留武职候补注记：新档不再产生，仅用于存量候补的取像与外放豁免判读 */
  militaryReserve?: boolean;
  /** 入池固化的功绩档位 */
  meritTier?: '首功' | '次功' | '积功';
  /** 吏员迁转分轨（文=县署、武=武英院）；旧档按 military≥55 兜底推为武 */
  clerkTrack?: '文' | '武';
  /** 武科当榜名次与甲第（仅 source='武科举人'；旧档缺省不显示） */
  wukeRank?: number;
  wukeTier?: '一甲' | '二甲' | '三甲';
  /** 武科待诏：二三甲入武英院待教习，散馆后方入候选 */
  inWukeWaiting?: boolean;
}

/** 难荫待办条目：殉国/任上病故者，待成年未仕子弟生成难荫折 */
export interface PendingNanyinRecord {
  fallenId: string;
  fallenName: string;
  faction: FactionId;
  /** 殉国（战事，不限派系品级）或任上病故（正三品及以上） */
  cause: '殉国' | '病故';
  /** 死者文武轨：文官由吏部、武官由兵部具名上奏难荫折 */
  track: '文' | '武';
  officeLabel: string;
  turn: number;
}

/** 恩荫名额台账条目：按在任高官逐人记录 */
export interface YinQuotaRecord {
  officialId: string;
  officialName: string;
  officeId: string;
  officeLabel: string;
  /** 每年可荫人数（按官位层级配平） */
  annualQuota: number;
  /** 终身已荫人数 */
  lifetimeUsed: number;
  /** 终身上限 */
  lifetimeCap: number;
  /** 本年已荫人数（每年重置） */
  usedThisYear: number;
  lastSettlementYear: number;
}

/** 廷议：主管堂官上奏 → 列席官员依次表态 → 玩家可追问 → 拍板 */
export interface CourtDebate {
  id: string;
  turn: number;
  topic: string;                       // 议事主题（如"修浚漕渠""加征商税"；常驻廷议为英文 id）
  topicTitle?: string;                 // 中文议题名（常驻廷议；优先于 topic 显示）
  proposerName: string;                // 主管堂官（上奏人）
  proposerOffice: string;
  proposal: string;                    // 上奏内容与处理意见
  requestedSilver: number;             // 拟拨付银两
  stanceTag?: string;                  // 事项标签（工程/财政/军事/礼制…）
  debate: DebateOpinion[];             // 列席官员表态
  questionedIds: string[];             // 玩家已追问的官员
  choices: { id: string; label: string; hint: string; style?: 'primary' | 'secondary' | 'danger' }[];
  resolved?: boolean;
  resolutionNote?: string;
  /** 由大朝会待定夺事发起的廷议：裁决后同步结案大朝会（记年份） */
  fromGrandCourtYear?: number;
  /**
   * 廷议来自大朝会的议题来源：殿最/灾赈/边备等直断题与直接圣断共用 applyGrandCourtDirectChoice
   * 事件 id 表示走事件效果表；与 decision.agendaSource 一一对应，避免廷议选项错配。
   */
  grandCourtAgendaSource?: string;
  /** 事件池议题 id（debateEvents.ts） */
  eventId?: string;
  /** 事件简称（完整版简述，供弹窗展开）；topicTitle 为 UI 精简标题 */
  proposalFull?: string;
  /** 政见标签 AI 生成的五派立场表态（只展示，不改本事件的配平好感数值） */
  stanceOverlay?: string;
  /** 第3项：师门/同年同席定性提示（至多一条，不新增奏章） */
  mentorNote?: string;
  /** 主动廷议事件 id（activeDebateEvents.ts）；有值时走主动廷议结算，不进随机池 */
  activeEventId?: string;
  /** 主动廷议选项的理念标签（供结算与卷宗显示） */
  activeIdeologyTags?: string[];
  /** 廷推补缺/驳罢举荐：真实推荐名单（有值时走真实任命结算） */
  nomination?: CourtNomination;
  /** 主动廷议「议增减赋税/诏蠲免赋税」的定制参数，裁决时按此执行而非写死税目 */
  taxPlan?: {
    kind: 'levy' | 'remission';
    taxId?: AdditionalTaxId;
    daoId?: DaoId;
    pretext?: string;
    years?: number | null;
    eunuchSupervised?: boolean;
    forced?: boolean;
    seasons?: number;
  };
  /** 廷议甲：每个选项的势头分（-1~+1，按 choices 顺序）；≥0.25 顺势、≤-0.25 逆势，其余势均。旧档缺字段按势均处理。 */
  choiceMomentum?: number[];
  /** 廷议甲：本场剩余拉拢（翻档）机会，进场按势锁定：逆势 2 / 势均 1 / 顺势 0；旧档缺字段不开放拉拢。 */
  reshapeCount?: number;
}

/** 廷推中一位被推者：得荐数（按荐者官位高下折计）+ 推荐人明细 */
export interface CourtNominee {
  candidateId: string;
  candidateName: string;
  candidateFaction: FactionId;
  /** 在任官的现任官职；有值时为调任候选，推荐文案须写明"现任XX改任/升任" */
  currentOfficeLabel?: string;
  /** 得荐数（按荐者官位高下折计） */
  score: number;
  voters: { name: string; officeLabel: string; weight: number; note: string }[];
  /** 高野心风险提示（纯 UI 提示，不自动否决、不改廷推计算）；旧档缺省无 */
  ambitionRiskNote?: string;
}

/** 廷议中的廷推/驳罢推荐数据 */
export interface CourtNomination {
  kind: 'vacancy' | 'rejected';       // 廷推补缺 / 驳罢举荐
  officeId: string;
  officeLabel: string;
  /** 是否大朝会期间发起（决定推荐人范围：全体朝班 / 朝班十四席） */
  fromGrandCourt: boolean;
  /** 驳罢举荐：来源荐举折 id（裁决时标记已驳） */
  sourceMemorialId?: string;
  /** 推荐票数最高的候选人（至多 3 名） */
  candidates: CourtNominee[];
  /** 另选他人：其余合格候选（含在任官调任） */
  otherCandidates: { candidateId: string; candidateName: string; candidateFaction: FactionId; currentOfficeLabel?: string }[];
}

/** 发起廷推时可选的目标 */
export interface TuituiTarget {
  officeId: string;
  officeLabel: string;
  reason?: string;
  /** 驳罢举荐：来源折 id 与其所荐之人 */
  memorialId?: string;
  recommendedNames?: string;
}

/** 廷议甲：内部五档立场（与 factionStanceAI.StanceLevel 结构一致，类型层不反向依赖引擎层） */
export type DebateStanceLevel = 'strong_support' | 'support' | 'neutral' | 'oppose' | 'strong_oppose';

export interface DebateOpinion {
  officialId: string;
  officeId?: string;   // 取立绘用（官职一致换人不换图）
  name: string;
  officeLabel: string;
  faction: FactionId;
  stance: 'support' | 'oppose' | 'neutral';
  publicText: string;                  // 朝堂公开表态（精简版，与紫宸殿私密问询区分）
  privateText?: string;                // 玩家追问后的补充（完整版发言，公开场合仍能说的分寸内）
  silverSuggestion?: number;           // 对拨款的异议（如户部尚书主张削减）
  /** 席位标识（官名，如"枢密使""三公""提举皇城司"）；文案按席位绑定 */
  seat?: string;
  /** 廷议甲：动态五档立场；旧档缺字段按 stance 映射为 support/oppose/neutral 兜底 */
  stanceLevel?: DebateStanceLevel;
  /** 廷议甲：立场缘由定性（如「素重礼法」「素重武备」），不露数值 */
  motive?: string;
  /** 廷议甲：劝改其议后的定性回执（改口/守正不阿/仍持某论），追问后持久显示于卡片；旧档缺省不显示 */
  reshapeNote?: string;
}

/** 作战议事：枢密使发文 → 问策 → 三档规模+自定义 → 胜率区间 → 玩家下令 → 封驳/中旨 */
export interface WarCouncil {
  id: string;
  turn: number;
  zoneId: string;
  zoneName: string;
  sourceDaoId: DaoId;
  /** 兵源：缺省为道兵；guard 为殿前司直属禁军 */
  armySource?: 'dao' | 'guard';
  /** 议事权威来源。shumi=枢密院签发；palace=皇帝直命殿前司，不受枢密封驳 */
  authority?: 'shumi' | 'palace';
  /** 收复失地的作战议事，胜利后落地州府而非羁縻据点
   *  punitive=边界惩创（不宣战，裁定只给击溃/招抚）；conquest=宣战征伐（可羁縻/占领） */
  purpose?: 'conquest' | 'recover' | 'punitive';
  prefectureId?: string;
  shumishiName: string;
  /** 主事者官员ID：中旨奖惩须落在被越过的那位，而非跨季换帅后的现任 */
  shumishiOfficialId?: string;
  /** 主事者职衔：枢密使 / 同知枢密院事（权枢密使） */
  shumishiLabel?: string;
  shumishiNotice: string;              // 枢密院主事者发文（说明敌情与出兵必要性）
  opinions: WarOpinion[];              // 枢密使与在京武将意见
  scales: WarScaleOption[];            // 系统推荐3档 + 1档自定义
  status: 'consulting' | 'vetoed' | 'directed' | 'resolved';
  vetoedBy?: string;                   // 封驳者（枢密使）
  vetoReason?: string;
  chosenScaleId?: string;
  chosenTroops?: number;
  resolvedNote?: string;
}

export interface WarOpinion {
  officialId: string;
  name: string;
  officeLabel: string;
  role: 'shumishi' | 'shumi_fushi' | 'shumi_qianshu' | 'general' | 'eunuch';
  stance: 'hawk' | 'cautious' | 'neutral';
  text: string;
}

export interface WarScaleOption {
  id: string;
  label: string;                       // 保守/常规/倾巢/自定义
  troops: number;                      // 出兵人数（个位数统计）
  silverCost: number;                  // 开拔费
  grainCost: number;                   // 粮饷
  durationLabel: string;               // 预计历时
  isCustom?: boolean;
}

// ==== V1.2 新增：后宫/外戚事件 ====
export interface HaremEvent {
  id: string;
  turn: number;
  category: '请托' | '相构' | '教养之争' | '皇后求情' | '灾异流言' | '求任' | '兼并' | '结交' | '军功' | '涉案';
  source: '后宫' | '外戚';
  consortId?: string;
  consortName: string;
  relatedFaction: FactionId;
  title: string;
  body: string;
  choices: { id: string; label: string; hint: string; style?: 'primary' | 'secondary' | 'danger' }[];
  resolved: boolean;
  resolutionNote?: string;
}

export interface SaveSummary {
  dynastyName: string;
  eraName: string;
  emperorName: string;
  year: number;
  season: Season;
  turn: number;
  emperorAge: number;
  treasury: number;
  phase: GamePhase;
  savedAt: string;
}

export interface SaveEnvelope {
  app: 'yuheng';
  schemaVersion: number;
  checksum: string;
  exportedAt: string;
  summary: SaveSummary;
  state: GameState;
}
