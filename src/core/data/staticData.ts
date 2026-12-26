import {
  AgeStage,
  CentralOfficeId,
  DaoId,
  FactionId,
  FrontierFactionId,
  FrontierZone,
  HallId,
  OfficeDefinition,
  Season,
} from '../types/game';

export const SEASONS: Season[] = ['春', '夏', '秋', '冬'];

export const FACTION_META: Record<
  FactionId,
  {
    name: string;
    shortDesc: string;
    powerBase: string;
    coreDemand: string;
    crisisName: string;
    crisisDesc: string;
    warningThreshold: number;
  }
> = {
  imperial: {
    name: '皇权',
    shortDesc: '帝王亲信与宗室本支',
    powerBase: '任免权、最终决策权、禁军名义统帅',
    coreDemand: '维持各派均势，延续帝系',
    crisisName: '孤君寡助',
    crisisDesc: '皇权自身不设越线危机，然若为他派架空，则沦为橡皮印章。',
    warningThreshold: 999,
  },
  qingliu: {
    name: '清流',
    shortDesc: '科举正途与中枢文官集团',
    powerBase: '行政实权、科举通道、监察权',
    coreDemand: '依法治政，抑制军功与门阀',
    crisisName: '党同伐异',
    crisisDesc: '清流越线结党自重，以清议胁迫皇权、排斥异己，弹章满天。',
    warningThreshold: 600,
  },
  xungui: {
    name: '勋贵',
    shortDesc: '世袭军功与边镇武将集团',
    powerBase: '边军兵权、世袭军功、战功威望',
    coreDemand: '扩兵、立功、荫补子弟',
    crisisName: '边将坐大',
    crisisDesc: '勋贵越线拥兵自重，坐大成藩镇，逼迫朝廷在军费与人事让步。',
    warningThreshold: 245,
  },
  shijia: {
    name: '世家',
    shortDesc: '门第联姻与清议阀阅集团',
    powerBase: '门第、婚姻网络、地方田产、清议',
    coreDemand: '守住封驳权与仕途垄断',
    crisisName: '封驳擅权',
    crisisDesc: '世家越线垄断封驳与清议，包庇隐田、阻挠改制，架空诏令。',
    warningThreshold: 260,
  },
  haoqiang: {
    name: '豪强',
    shortDesc: '地方乡绅与宗族大户',
    powerBase: '基层土地、乡兵、宗族动员力',
    coreDemand: '抵制清丈与加税',
    crisisName: '聚众抗官',
    crisisDesc: '豪强越线勾结基层县吏，抵制赋税清丈，动辄聚众抗官诱发民变。',
    warningThreshold: 118,
  },
  eunuch: {
    name: '宦官',
    shortDesc: '内廷近侍与密折耳目',
    powerBase: '近侍之便、密折直达、宫禁人事',
    coreDemand: '固宠、扩权、揽财',
    crisisName: '内外隔绝',
    crisisDesc: '宦官越线欺上瞒下、隔绝君臣，外朝文武随时可能联合逼宫。',
    warningThreshold: 70,
  },
};

export const HALL_META: Record<
  HallId,
  { name: string; subtitle: string; summary: string }
> = {
  home: {
    name: '宫城',
    subtitle: '宫阙总览 · 銮舆所至',
    summary: '宫城全景俯瞰，点击殿宇即往处理朝政、军务、崇元庙与内廷事务',
  },
  xuanzheng: {
    name: '宣政殿',
    subtitle: '正衙临朝 · 廷议奏事',
    summary: '大朝会、廷议、听取百官意见；先帝拟谥等须当面奏事之政，皆于此处议定',
  },
  zichen: {
    name: '紫宸殿',
    subtitle: '内廷独断 · 批阅奏章',
    summary: '批阅奏章、裁决准驳赏罚、密折核查、单独召见朝臣、掌管内廷宦官',
  },
  chengwen: {
    name: '澄闻殿',
    subtitle: '西列·考问地方',
    summary: '接见回京述职的道府军长官，就钱粮盗贼民情边情逐条追问；疑点转紫宸殿遣使核查',
  },
  huangchengsi: {
    name: '皇城司',
    subtitle: '西列·宫禁缉察',
    summary: '宫城宿卫轮值查阅、官员卷宗调阅与缉察；紫宸殿遣使密查所得归入卷宗，为下一次探查之起点',
  },
  zongzheng: {
    name: '宗正寺',
    subtitle: '皇室玉牒 · 立储册封',
    summary: '管理宗室谱牒、皇子立储册封择师、皇女赐婚联姻；皇弟禁军交权须至宣政殿圣裁',
  },
  shumi: {
    name: '枢密院',
    subtitle: '九州舆图 · 三军战事',
    summary: '调兵文书与三军粮饷、边境勋贵任免、跨季北伐西征与南蛮改土归流',
  },
  wenhua: {
    name: '崇文殿',
    subtitle: '科举文教 · 礼乐典仪',
    summary: '三年开科取士、刊经史修实录兴州县学、更定礼乐典仪、士林风向',
  },
  dasinong: {
    name: '司农寺',
    subtitle: '东列·钱粮账册',
    summary: '赋税漕运仓储工程、按道下钻穿透查核县级钱粮实收，以发现瞒报与派系侵蚀税源',
  },
  yuqin: {
    name: '清宁殿',
    subtitle: '太医脉案 · 后宫抚育',
    summary: '静养调理圣体、查看太医脉案、后宫起居与皇嗣诞育（皇子择师在宗正寺）',
  },
  zongmiao: {
    name: '崇元庙',
    subtitle: '列祖本纪 · 岁时祭祀',
    summary: '供奉历代先君本纪与先帝谥号，岁时致祭以安皇权',
  },
};

export const CENTRAL_OFFICES: Record<CentralOfficeId, OfficeDefinition> = {
  shangshuling: {
    id: 'shangshuling',
    nominationRoute: 'san_sheng',
    requiresSeniorExperience: true,
    name: '尚书令',
    department: '尚书省',
    tier: 'central',
    preferredFactions: ['qingliu', 'shijia'],
    weight: 28,
    summary: '执行机构首脑，总领全国行政，统辖六部，参决朝政。',
    riskNote: '祖制：尚书令总领六部，不兼枢密、不典禁军，权不得归一处。',
  },
  zhongshuling: {
    id: 'zhongshuling',
    nominationRoute: 'san_sheng',
    requiresSeniorExperience: true,
    name: '中书令',
    department: '中书省',
    tier: 'central',
    preferredFactions: ['qingliu', 'shijia'],
    weight: 28,
    summary: '掌草拟诏敕，参议军国大政，专司诏令撰制。',
    riskNote: '祖制：制诏须中书起草、门下审署方行；军机调发之令，别由枢密廷议，不循此制。',
  },
  shizhong: {
    id: 'shizhong',
    nominationRoute: 'san_sheng',
    requiresSeniorExperience: true,
    name: '侍中',
    department: '门下省',
    tier: 'central',
    preferredFactions: ['shijia', 'qingliu'],
    contestedBy: ['qingliu'],
    weight: 28,
    summary: '主行政诏敕封驳审覆，行政制敕必经门下审署方可颁行，掌审察政令、匡正朝议。',
    riskNote: '祖制：门下专司行政诏敕封驳；军机出师之议，归枢密院廷议，不在门下审覆之列。',
  },
  libu_personnel: {
    id: 'libu_personnel',
    nominationRoute: 'six_minister',
    name: '吏部尚书',
    department: '尚书省吏部',
    tier: 'central',
    preferredFactions: ['qingliu'],
    contestedBy: ['shijia'],
    weight: 28,
    summary: '掌官吏铨选、任免、考课，甄别吏治，抑世家荫袭、拔寒门才俊。',
    riskNote: '祖制：吏部掌铨选，宰执不得自除亲故；荫补有定额，逾额者许台谏执奏。',
  },
  hubu: {
    id: 'hubu',
    nominationRoute: 'six_minister',
    name: '户部尚书',
    department: '尚书省户部',
    tier: 'central',
    preferredFactions: ['qingliu'],
    contestedBy: ['shijia'],
    weight: 22,
    summary: '掌国库出纳、田赋商税与财赋调度，总领天下经费收支。',
    riskNote: '祖制：户部掌出纳，岁计四季奏报，非奉旨不得擅支；田亩清丈归司农寺，户部不得侵其权。',
  },
  libu_rites: {
    id: 'libu_rites',
    nominationRoute: 'six_minister',
    name: '礼部尚书',
    department: '尚书省礼部',
    tier: 'central',
    preferredFactions: ['qingliu'],
    contestedBy: ['shijia'],
    weight: 18,
    summary: '掌科举取士、教化礼制、谥议、郊庙仪典及藩属朝贡事务，为士子入仕之途。',
    riskNote: '祖制：贡举糊名誊录，考官亲属别试；谥议须礼部拟议、翰林参驳，不得一人专断。',
  },
  bingbu: {
    id: 'bingbu',
    nominationRoute: 'six_minister',
    name: '兵部尚书',
    department: '尚书省兵部',
    tier: 'central',
    preferredFactions: ['qingliu'],
    contestedBy: ['xungui'],
    weight: 22,
    summary: '掌军政规制、兵籍簿册、军饷核销，简核军功，约束勋武。',
    riskNote: '祖制：兵籍岁一核，虚冒者坐；军功须勘覆无伪方许叙赏。',
    forbiddenHeir: true,
  },
  xingbu: {
    id: 'xingbu',
    nominationRoute: 'six_minister',
    name: '刑部尚书',
    department: '尚书省刑部',
    tier: 'central',
    preferredFactions: ['qingliu'],
    weight: 18,
    summary: '掌律令刑狱、吏治纠察，主理重案，按问贪墨豪强。',
    riskNote: '祖制：死刑须三法司会审、奏取旨裁；刑部拟罪、大理寺驳正、御史台纠劾，三者不得相兼。',
  },
  gongbu: {
    id: 'gongbu',
    nominationRoute: 'six_minister',
    name: '工部尚书',
    department: '尚书省工部',
    tier: 'central',
    preferredFactions: ['qingliu'],
    weight: 16,
    summary: '掌营造工程、河防水利、屯田城防、马场修造，事关民生储积与边防守备。',
    riskNote: '祖制：大役先奏工料后兴作，岁终核销；河防失守者，工部与转运使同坐。',
  },
  yushi_zhongcheng: {
    id: 'yushi_zhongcheng',
    nominationRoute: 'other_civil',
    name: '御史中丞',
    department: '御史台',
    tier: 'central',
    preferredFactions: ['qingliu', 'shijia'],
    weight: 20,
    summary: '掌纠察弹劾百官，监察勋贵、世家、内侍，遣巡按巡察地方。',
    riskNote: '祖制：御史得风闻奏事、独立纠劾，宰执不得荐举台官；巡按回道须具实核。',
  },
  dali_qing: {
    id: 'dali_qing',
    nominationRoute: 'other_civil',
    name: '大理寺卿',
    department: '大理寺',
    tier: 'central',
    preferredFactions: ['qingliu'],
    contestedBy: ['shijia'],
    weight: 19,
    summary: '三法司大理寺之长，掌刑名覆核、录囚平冤，为台臣迁转清要之阶。',
    riskNote: '祖制：大理寺专掌覆核驳正，不预缉捕勘问；所驳之狱，刑部须复勘奏闻。',
  },
  hanlin_xueshi: {
    id: 'hanlin_xueshi',
    nominationRoute: 'other_civil',
    name: '翰林院学士',
    department: '翰林院',
    tier: 'central',
    preferredFactions: ['shijia', 'qingliu'],
    contestedBy: ['qingliu'],
    weight: 18,
    summary: '掌文史典章、国子文教、制诰参订，参议谥议，领东宫讲读。',
    riskNote: '祖制：翰林备顾问、掌文翰，不预政务差遣；非奉旨不得径通中书、枢密。',
  },
  zongzheng_qing: {
    id: 'zongzheng_qing',
    // v2.2：宗正寺卿为皇帝直授的近臣职，只参与近臣考课、不生成常规荐举折；出缺由卷宗钦点。
    nominationRoute: 'none',
    name: '宗正寺卿',
    department: '宗正寺',
    tier: 'central',
    preferredFactions: ['shijia', 'imperial'],
    weight: 16,
    summary: '掌宗室玉牒、谱系、爵秩、婚嫁登记，厘定宗藩等差。',
    riskNote: '祖制：玉牒十年一修，宗室婚嫁须报寺登籍；裁抑虚冒者，宗室不得私讼，须奏裁。',
  },
  dasinong_qing: {
    id: 'dasinong_qing',
    nominationRoute: 'other_civil',
    name: '司农寺卿',
    department: '司农寺',
    tier: 'central',
    preferredFactions: ['qingliu'],
    contestedBy: ['shijia', 'haoqiang'],
    weight: 17,
    summary: '掌常平仓、荒政赈济、土地清丈、地方籍账，与户部、工部协同分掌仓庾田政。',
    riskNote: '祖制：常平仓岁核出入，赈济须奏准后散；清丈田亩须乡耆具结、州县勘覆，不得独任一人。',
  },
  shumishi: {
    id: 'shumishi',
    name: '枢密使',
    department: '枢密院',
    tier: 'central',
    preferredFactions: ['xungui'],
    weight: 28,
    isMilitary: true,
    summary: '本朝最高军府长官，掌兵制政令、军檄调度，主持军国兵议。',
    riskNote: '祖制：出师由枢密院廷议定夺，枢密使得封驳兵令；军事之命不送门下审署。',
    forbiddenHeir: true,
    nominationRoute: 'military',
  },
  shumi_fushi: {
    id: 'shumi_fushi',
    name: '同知枢密院事',
    department: '枢密院',
    tier: 'central',
    preferredFactions: ['qingliu'],
    weight: 18,
    isMilitary: true,
    cannotPromoteToShumishi: true,
    summary: '枢密院副贰，文臣佐贰，参议军务、典理军籍文书，武臣荐举须附署参核。',
    riskNote: '祖制：同知以文臣充，武臣荐举须其附署；枢密使在，不得专断府议。',
    nominationRoute: 'military',
  },
  // v2.2：佥书枢密院事——武官入枢正途的必经台阶（三品，与六部尚书同品、低于同知 2.5 品）。
  // 升迁链：边境经略使/京畿防御使(4) → 佥书(3) → 枢密使(2)；同知系文臣佐枢，禁升枢密使、不得转武职。
  shumi_qianshu: {
    id: 'shumi_qianshu',
    name: '佥书枢密院事',
    department: '枢密院',
    tier: 'central',
    preferredFactions: ['xungui'],
    weight: 16,
    isMilitary: true,
    summary: '枢密院武臣副贰，参议方略、稽核军械、汇总边报，为武臣入枢迁转正途。',
    riskNote: '祖制：佥书以武臣充，止预谋议、不与调发；军械采办须转运司覆核，不得自市。',
    nominationRoute: 'military',
  },
  dianqiansi: {
    id: 'dianqiansi',
    // v2.2：殿前司为皇室世掌的禁军职，只参与近臣考课、不生成常规荐举折；
    // 出缺走 guardCommanderRules 的皇子/皇弟/宿卫太监暂署独立安置链。
    nominationRoute: 'none',
    name: '殿前司都指挥使',
    department: '殿前司',
    tier: 'central',
    preferredFactions: ['imperial'],
    weight: 24,
    isMilitary: true,
    summary: '统领京畿禁军，主京城宿卫防务，与宿卫太监、监军督公分掌宫禁，相互制衡。',
    riskNote: '祖制：殿前司掌宿卫，禁军出京须枢密调符；皇室血亲世掌禁军。',
    forbiddenHeir: true,
  },
  guanfeng_1: {
    id: 'guanfeng_1',
    nominationRoute: 'none',
    name: '观风左参议',
    department: '朝堂列席',
    tier: 'central',
    preferredFactions: ['haoqiang'],
    lockedFaction: 'haoqiang',
    weight: 10,
    summary: '遴选地方乡望大族充任，按期赴阙廷奏民情，不掌军政民政。',
    riskNote: '祖制：参议得列朝班陈情，不得干预有司决事；奏事须具名，诬奏者罢黜。',
  },
  guanfeng_2: {
    id: 'guanfeng_2',
    nominationRoute: 'none',
    name: '观风中参议',
    department: '朝堂列席',
    tier: 'central',
    preferredFactions: ['haoqiang'],
    lockedFaction: 'haoqiang',
    weight: 10,
    summary: '遴选地方乡望大族充任，按期赴阙廷奏民情，不掌军政民政。',
    riskNote: '祖制：参议得列朝班陈情，不得干预有司决事；奏事须具名，诬奏者罢黜。',
  },
  guanfeng_3: {
    id: 'guanfeng_3',
    nominationRoute: 'none',
    name: '观风右参议',
    department: '朝堂列席',
    tier: 'central',
    preferredFactions: ['haoqiang'],
    lockedFaction: 'haoqiang',
    weight: 10,
    summary: '遴选地方乡望大族充任，按期赴阙廷奏民情，不掌军政民政。',
    riskNote: '祖制：参议得列朝班陈情，不得干预有司决事；奏事须具名，诬奏者罢黜。',
  },
  bingbi_taijian: {
    id: 'bingbi_taijian',
    nominationRoute: 'none',
    name: '入内内侍省都知',
    department: '入内内侍省',
    tier: 'central',
    preferredFactions: ['eunuch'],
    lockedFaction: 'eunuch',
    weight: 22,
    summary: '入内内侍省之长，掌传宣宸旨、进呈章奏草稿，可径下中旨，绕门下封驳。',
    riskNote: '祖制：内侍不得预外朝除授；中旨须录送门下备察，违者台谏得执奏。',
  },
  jianjun_dugong: {
    id: 'jianjun_dugong',
    nominationRoute: 'none',
    name: '监军督公',
    department: '内廷监军',
    tier: 'central',
    preferredFactions: ['eunuch'],
    lockedFaction: 'eunuch',
    weight: 18,
    summary: '随军监临，察核边镇勋武，密奏军中情状，不掌兵柄。',
    riskNote: '祖制：监军止司察奏，不得干预号令、不得预军资；与将帅交结者以赃论。',
  },
  suwei_taijian: {
    id: 'suwei_taijian',
    nominationRoute: 'none',
    name: '宿卫太监',
    department: '宫禁宿卫',
    tier: 'central',
    preferredFactions: ['eunuch'],
    lockedFaction: 'eunuch',
    weight: 16,
    summary: '掌宫门禁卫人员调度、出入稽察，协理内廷密访。',
    riskNote: '祖制：宫门启闭有籍，宿卫不得私放外臣入禁；失察者与犯者同罪。',
  },
  xuncha_zhongshi: {
    id: 'xuncha_zhongshi',
    nominationRoute: 'none',
    name: '巡察中使',
    department: '内廷外派',
    tier: 'central',
    preferredFactions: ['eunuch'],
    lockedFaction: 'eunuch',
    weight: 16,
    summary: '奉使分道巡访，绕开外朝有司，密劾地方豪强隐事。',
    riskNote: '祖制：中使外出事毕即还，不得久驻、不得受地方供馈；还奏须具事状。',
  },
};

export interface RawDaoSpec {
  id: DaoId;
  name: string;
  regionLabel: string;
  isFrontier: boolean;
  armyType: '禁军' | '边军' | '镇军';
  initialTroops: number;
  mapX: number;
  mapY: number;
  prefectures: {
    id: string;
    name: string;
    type: '府' | '州' | '军';
    counties: { name: string; type: '县' | '寨' | '堡'; baseTax: number }[];
  }[];
}

// 完整还原《御衡》架构书 V1.0 表7：7道、25府/州/军、103县/寨/堡
export const RAW_GEO_TABLE: RawDaoSpec[] = [
  {
    id: 'jingji',
    name: '京畿道',
    regionLabel: '中部',
    isFrontier: false,
    armyType: '禁军',
    initialTroops: 50000,
    mapX: 430,
    mapY: 255,
    prefectures: [
      {
        id: 'pf_jingzhao',
        name: '京兆府',
        type: '府',
        counties: [
          { name: '永安县', type: '县', baseTax: 700 },
          { name: '景和县', type: '县', baseTax: 650 },
          { name: '瑞宁县', type: '县', baseTax: 600 },
          { name: '承平县', type: '县', baseTax: 560 },
          { name: '永丰县', type: '县', baseTax: 490 },
        ],
      },
      {
        id: 'pf_linzhou',
        name: '临州',
        type: '州',
        counties: [
          { name: '清禾县', type: '县', baseTax: 310 },
          { name: '望安县', type: '县', baseTax: 280 },
          { name: '绥昌县', type: '县', baseTax: 260 },
          { name: '允吉县', type: '县', baseTax: 270 },
          { name: '通洛县', type: '县', baseTax: 330 },
        ],
      },
      {
        id: 'pf_zhaozhou',
        name: '昭州',
        type: '州',
        counties: [
          { name: '云溪县', type: '县', baseTax: 280 },
          { name: '崇善县', type: '县', baseTax: 250 },
          { name: '怀泽县', type: '县', baseTax: 270 },
          { name: '平陆县', type: '县', baseTax: 240 },
          { name: '乐宜县', type: '县', baseTax: 260 },
        ],
      },
      {
        id: 'pf_yuanzhou',
        name: '元州',
        type: '州',
        counties: [
          { name: '丰稷县', type: '县', baseTax: 300 },
          { name: '明浦县', type: '县', baseTax: 270 },
          { name: '淳安县', type: '县', baseTax: 260 },
          { name: '静宁县', type: '县', baseTax: 240 },
          { name: '昌源县', type: '县', baseTax: 280 },
        ],
      },
      {
        id: 'pf_xizhou',
        name: '熙州',
        type: '州',
        counties: [
          { name: '顺和县', type: '县', baseTax: 280 },
          { name: '安邑县', type: '县', baseTax: 290 },
          { name: '松陵县', type: '县', baseTax: 250 },
          { name: '绥乐县', type: '县', baseTax: 220 },
          { name: '启阳县', type: '县', baseTax: 260 },
        ],
      },
    ],
  },
  {
    id: 'shuofang',
    name: '朔方道',
    regionLabel: '北部边境',
    isFrontier: true,
    armyType: '边军',
    initialTroops: 57000,
    mapX: 445,
    mapY: 145,
    prefectures: [
      {
        id: 'pf_dingshuo',
        name: '定朔府',
        type: '府',
        counties: [
          { name: '保宁县', type: '县', baseTax: 180 },
          { name: '归安县', type: '县', baseTax: 165 },
          { name: '绥固县', type: '县', baseTax: 150 },
          { name: '平远县', type: '县', baseTax: 135 },
        ],
      },
      {
        id: 'pf_zhenrong',
        name: '镇戎军',
        type: '军',
        counties: [
          { name: '安边堡', type: '堡', baseTax: 0 },
          { name: '扼风寨', type: '寨', baseTax: 0 },
          { name: '靖川堡', type: '堡', baseTax: 0 },
          { name: '望朔寨', type: '寨', baseTax: 0 },
        ],
      },
      {
        id: 'pf_anshuo',
        name: '安朔军',
        type: '军',
        counties: [
          { name: '振垣堡', type: '堡', baseTax: 0 },
          { name: '宁岗寨', type: '寨', baseTax: 0 },
          { name: '临沙堡', type: '堡', baseTax: 0 },
        ],
      },
      {
        id: 'pf_huaishuo',
        name: '怀朔军',
        type: '军',
        counties: [
          { name: '宣固堡', type: '堡', baseTax: 0 },
          { name: '横烽寨', type: '寨', baseTax: 0 },
          { name: '清隘堡', type: '堡', baseTax: 0 },
          { name: '怀关寨', type: '寨', baseTax: 0 },
        ],
      },
    ],
  },
  {
    id: 'hanning',
    name: '瀚宁道',
    regionLabel: '西北边境',
    isFrontier: true,
    armyType: '边军',
    initialTroops: 51000,
    mapX: 245,
    mapY: 185,
    prefectures: [
      {
        id: 'pf_jinghan',
        name: '靖瀚府',
        type: '府',
        counties: [
          { name: '绥边县', type: '县', baseTax: 170 },
          { name: '平洛县', type: '县', baseTax: 145 },
          { name: '通荒县', type: '县', baseTax: 105 },
        ],
      },
      {
        id: 'pf_xuanwei',
        name: '宣威军',
        type: '军',
        counties: [
          { name: '静沙堡', type: '堡', baseTax: 0 },
          { name: '断云寨', type: '寨', baseTax: 0 },
          { name: '安碛堡', type: '堡', baseTax: 0 },
        ],
      },
      {
        id: 'pf_weiyuan',
        name: '威远军',
        type: '军',
        counties: [
          { name: '镇泉堡', type: '堡', baseTax: 0 },
          { name: '临隘寨', type: '寨', baseTax: 0 },
          { name: '归屯堡', type: '堡', baseTax: 0 },
          { name: '望烽寨', type: '寨', baseTax: 0 },
        ],
      },
    ],
  },
  {
    id: 'qinglan',
    name: '青澜道',
    regionLabel: '东部沿海',
    isFrontier: false,
    armyType: '镇军',
    initialTroops: 17000,
    mapX: 625,
    mapY: 255,
    prefectures: [
      {
        id: 'pf_minglan',
        name: '明澜府',
        type: '府',
        counties: [
          { name: '通济县', type: '县', baseTax: 560 },
          { name: '望和县', type: '县', baseTax: 520 },
          { name: '安浦县', type: '县', baseTax: 480 },
          { name: '清泽县', type: '县', baseTax: 440 },
        ],
      },
      {
        id: 'pf_wangzhou',
        name: '望州',
        type: '州',
        counties: [
          { name: '绥禾县', type: '县', baseTax: 380 },
          { name: '乐平县', type: '县', baseTax: 350 },
          { name: '允湖县', type: '县', baseTax: 370 },
        ],
      },
      {
        id: 'pf_yunzhou',
        name: '云州',
        type: '州',
        counties: [
          { name: '溪安县', type: '县', baseTax: 360 },
          { name: '嘉禾县', type: '县', baseTax: 400 },
          { name: '顺渠县', type: '县', baseTax: 340 },
        ],
      },
      {
        id: 'pf_chunzhou',
        name: '淳州',
        type: '州',
        counties: [
          { name: '丰乐县', type: '县', baseTax: 370 },
          { name: '昭宁县', type: '县', baseTax: 330 },
          { name: '怀津县', type: '县', baseTax: 360 },
        ],
      },
    ],
  },
  {
    id: 'xuanhe',
    name: '宣和道',
    regionLabel: '东南方',
    isFrontier: false,
    armyType: '镇军',
    initialTroops: 18000,
    mapX: 585,
    mapY: 365,
    prefectures: [
      {
        id: 'pf_huaichuan',
        name: '怀川府',
        type: '府',
        counties: [
          { name: '永吉县', type: '县', baseTax: 400 },
          { name: '丰安县', type: '县', baseTax: 370 },
          { name: '绥河县', type: '县', baseTax: 330 },
          { name: '云谷县', type: '县', baseTax: 340 },
        ],
      },
      {
        id: 'pf_ningzhou',
        name: '宁州',
        type: '州',
        counties: [
          { name: '安稷县', type: '县', baseTax: 240 },
          { name: '清渠县', type: '县', baseTax: 230 },
          { name: '望溪县', type: '县', baseTax: 220 },
        ],
      },
      {
        id: 'pf_taizhou',
        name: '泰州',
        type: '州',
        counties: [
          { name: '承和县', type: '县', baseTax: 230 },
          { name: '崇浦县', type: '县', baseTax: 210 },
          { name: '乐洇县', type: '县', baseTax: 200 },
        ],
      },
    ],
  },
  {
    id: 'taining',
    name: '泰宁道',
    regionLabel: '南方',
    isFrontier: false,
    armyType: '镇军',
    initialTroops: 31000,
    mapX: 435,
    mapY: 395,
    prefectures: [
      {
        id: 'pf_fengjing',
        name: '丰靖府',
        type: '府',
        counties: [
          { name: '昌宁县', type: '县', baseTax: 240 },
          { name: '沐阳县', type: '县', baseTax: 230 },
          { name: '怀禾县', type: '县', baseTax: 235 },
        ],
      },
      {
        id: 'pf_fengzhou',
        name: '丰州',
        type: '州',
        counties: [
          { name: '绥吉县', type: '县', baseTax: 215 },
          { name: '平宜县', type: '县', baseTax: 205 },
          { name: '安皋县', type: '县', baseTax: 200 },
        ],
      },
      {
        id: 'pf_suizhou',
        name: '绥州',
        type: '州',
        counties: [
          { name: '云稷县', type: '县', baseTax: 210 },
          { name: '允安县', type: '县', baseTax: 200 },
          { name: '清丰县', type: '县', baseTax: 215 },
        ],
      },
    ],
  },
  {
    id: 'chengping',
    name: '承平道',
    regionLabel: '西南方',
    isFrontier: false,
    armyType: '镇军',
    initialTroops: 28000,
    mapX: 275,
    mapY: 365,
    prefectures: [
      {
        id: 'pf_xihe',
        name: '熙和府',
        type: '府',
        counties: [
          { name: '清谷县', type: '县', baseTax: 230 },
          { name: '平峦县', type: '县', baseTax: 220 },
          { name: '乐安县', type: '县', baseTax: 225 },
        ],
      },
      {
        id: 'pf_liangzhou',
        name: '良州',
        type: '州',
        counties: [
          { name: '云涧县', type: '县', baseTax: 205 },
          { name: '崇和县', type: '县', baseTax: 195 },
          { name: '望松县', type: '县', baseTax: 190 },
        ],
      },
      {
        id: 'pf_songzhou',
        name: '嵩州',
        type: '州',
        counties: [
          { name: '承稷县', type: '县', baseTax: 200 },
          { name: '静溪县', type: '县', baseTax: 195 },
          { name: '绥源县', type: '县', baseTax: 190 },
        ],
      },
    ],
  },
];

// 表8、表9、表10 异族疆域区划
export const INITIAL_FRONTIER_ZONES: FrontierZone[] = [
  // 北狄
  {
    id: 'bd_wangting',
    factionId: 'beidi',
    name: '狼胥山单于庭',
    tierLabel: '王庭',
    locationNote: '草原腹心',
    nature: '唯一固定大据点，圣山所在',
    valueRisk: '攻破则举国震动，威胁阶段强制降两级；然纵深最远，补给线最长。',
    minSeasons: 5,
    maxSeasons: 7,
    difficulty: 9,
    enemyTroops: 22000,
    status: 'hostile',
    linkedDaoId: 'shuofang',
  },
  {
    id: 'bd_baicaoyuan',
    factionId: 'beidi',
    name: '白草原',
    tierLabel: '直属部',
    locationNote: '王庭之侧',
    nature: '精锐骑兵集结地',
    valueRisk: '主力所在，正面决战伤亡最重；击溃此处方可谓大胜。',
    minSeasons: 4,
    maxSeasons: 6,
    difficulty: 8,
    enemyTroops: 18000,
    status: 'hostile',
    linkedDaoId: 'shuofang',
  },
  {
    id: 'bd_tieyaochuan',
    factionId: 'beidi',
    name: '铁鹞川',
    tierLabel: '左部',
    locationNote: '东部草原',
    nature: '牧马地，良马所出',
    valueRisk: '取之可获大量战马；然骑兵回旋空间大，难以围歼。',
    minSeasons: 3,
    maxSeasons: 5,
    difficulty: 6,
    enemyTroops: 14000,
    status: 'hostile',
    linkedDaoId: 'shuofang',
  },
  {
    id: 'bd_xuanheyuan',
    factionId: 'beidi',
    name: '玄河源',
    tierLabel: '右部',
    locationNote: '西部草原',
    nature: '牧地，与西戎接壤',
    valueRisk: '常与西戎摩擦，可挑拨两族相争，坐收其利。',
    minSeasons: 3,
    maxSeasons: 5,
    difficulty: 6,
    enemyTroops: 13000,
    status: 'hostile',
    linkedDaoId: 'shuofang',
  },
  {
    id: 'bd_dongying',
    factionId: 'beidi',
    name: '近塞牧地',
    tierLabel: '冬营地',
    locationNote: '贴近朔方道边堡',
    nature: '季节性营地，四散分布',
    valueRisk: '南下出发地，冬春可袭可焚；难以全歼，来年仍会重聚。',
    minSeasons: 1,
    maxSeasons: 2,
    difficulty: 3,
    enemyTroops: 8000,
    status: 'hostile',
    linkedDaoId: 'shuofang',
    seasonalType: 'winter_camp',
  },
  {
    id: 'bd_xiaying',
    factionId: 'beidi',
    name: '远牧三处',
    tierLabel: '夏营地',
    locationNote: '草原深处',
    nature: '季节性营地，随水草北迁',
    valueRisk: '远征补给崩溃风险最高，非国力充裕不可轻入。',
    minSeasons: 3,
    maxSeasons: 4,
    difficulty: 7,
    enemyTroops: 12000,
    status: 'hostile',
    linkedDaoId: 'shuofang',
    seasonalType: 'summer_camp',
  },
  // 西戎
  {
    id: 'xr_chiling_city',
    factionId: 'xirong',
    name: '赤岭石城',
    tierLabel: '盟城',
    locationNote: '高原腹心',
    nature: '诸部盟约之所，石城险固',
    valueRisk: '攻破则诸部离散；然攻坚代价最重，且占后须长驻方能守。',
    minSeasons: 6,
    maxSeasons: 8,
    difficulty: 10,
    enemyTroops: 20000,
    status: 'hostile',
    linkedDaoId: 'hanning',
    garrisonRequired: true,
  },
  {
    id: 'xr_hehuang',
    factionId: 'xirong',
    name: '河湟部',
    tierLabel: '东境部',
    locationNote: '近瀚宁道',
    nature: '半农半牧，城寨与河谷相间',
    valueRisk: '最易收服，亦最易复叛；反复叛附是本区常态。',
    minSeasons: 3,
    maxSeasons: 5,
    difficulty: 5,
    enemyTroops: 11000,
    status: 'hostile',
    linkedDaoId: 'hanning',
  },
  {
    id: 'xr_chiling_tribe',
    factionId: 'xirong',
    name: '赤岭部',
    tierLabel: '中境部',
    locationNote: '高原中部',
    nature: '盟主本部，步骑混合',
    valueRisk: '主力所在，山地伏击最烈，行军须防两侧高坡。',
    minSeasons: 5,
    maxSeasons: 7,
    difficulty: 8,
    enemyTroops: 15000,
    status: 'hostile',
    linkedDaoId: 'hanning',
  },
  {
    id: 'xr_shazhou',
    factionId: 'xirong',
    name: '沙州部',
    tierLabel: '西境部',
    locationNote: '极西',
    nature: '部众寡弱，产玉石',
    valueRisk: '远征后勤地狱，收益与风险不成比例，宜以互市羁縻代征。',
    minSeasons: 6,
    maxSeasons: 8,
    difficulty: 7,
    enemyTroops: 8000,
    status: 'hostile',
    linkedDaoId: 'hanning',
  },
  {
    id: 'xr_passes',
    factionId: 'xirong',
    name: '石门隘·赤岭口·断云口',
    tierLabel: '三隘口',
    locationNote: '通向瀚宁道',
    nature: '三条入塞通道（屏蔽宣威军、威远军防线）',
    valueRisk: '隘口在手，西戎不得径犯宣威、威远，边镇守备得助；一旦失守，两军同时暴露，须分兵扼守。',
    minSeasons: 1,
    maxSeasons: 2,
    difficulty: 4,
    enemyTroops: 6000,
    status: 'pacified',
    passDefended: true,
    linkedDaoId: 'hanning',
  },
  // 南蛮（四大峒）
  {
    id: 'nm_heishui',
    factionId: 'nanman',
    name: '黑水峒',
    tierLabel: '大峒',
    locationNote: '泰宁道 · 丰靖府 · 昌宁县',
    nature: '据西山林核心，连峒叛乱多发于此',
    valueRisk: '破此大峒可招抚下属中峒三处；改土归流可扩南方税基，短期怨恨极高。',
    minSeasons: 3,
    maxSeasons: 5,
    difficulty: 6,
    enemyTroops: 9000,
    status: 'hostile',
    linkedDaoId: 'taining',
    linkedCountyId: 'ct_pf_fengjing_1',
  },
  {
    id: 'nm_leigong',
    factionId: 'nanman',
    name: '雷公峒',
    tierLabel: '大峒',
    locationNote: '泰宁道 · 绥州 · 云稷县',
    nature: '南岭深处，瘴气最重，行军减员最甚',
    valueRisk: '夏秋瘴疠最烈，宜秋冬进剿；改流后可设流官编户。',
    minSeasons: 4,
    maxSeasons: 5,
    difficulty: 7,
    enemyTroops: 10000,
    status: 'hostile',
    linkedDaoId: 'taining',
    linkedCountyId: 'ct_pf_suizhou_1',
  },
  {
    id: 'nm_panhu',
    factionId: 'nanman',
    name: '盘瓠峒',
    tierLabel: '大峒',
    locationNote: '承平道 · 熙和府 · 清谷县',
    nature: '南谷诸峒之首，素与豪强勾连',
    valueRisk: '平定可切断西南豪强私兵暗流，然豪强必百般阻挠。',
    minSeasons: 3,
    maxSeasons: 5,
    difficulty: 6,
    enemyTroops: 8000,
    status: 'hostile',
    linkedDaoId: 'chengping',
    linkedCountyId: 'ct_pf_xihe_1',
  },
  {
    id: 'nm_baiyi',
    factionId: 'nanman',
    name: '白夷峒',
    tierLabel: '大峒',
    locationNote: '宣和道 · 泰州 · 乐洇县',
    nature: '北山散峒，地与州县交错，最难清剿',
    valueRisk: '山林犬牙交错，需跨季围剿方能彻底编户入册。',
    minSeasons: 4,
    maxSeasons: 5,
    difficulty: 6,
    enemyTroops: 7000,
    status: 'hostile',
    linkedDaoId: 'xuanhe',
    linkedCountyId: 'ct_pf_taizhou_3',
  },
];

/**
 * 2026-12-11 北境玄朔关：开局不存在，四段长城合拢后才插入 state.frontierZones。
 * 未建时期仅作为地图上的「规划关址」；失守后北狄三寨复开放。
 */
export const GREAT_WALL_PASS_ZONE_TEMPLATE: FrontierZone = {
  id: 'bd_wall_pass',
  factionId: 'beidi',
  name: '玄朔关',
  tierLabel: '长城关隘',
  locationNote: '朔方北缘 · 长城合拢处',
  nature: '四段长城合拢后新置的北门要塞，控扼镇戎、安朔、怀朔三道。',
  valueRisk: '关在手，北狄不得径犯三寨；关一失，三寨全面接壤，北境压力骤增。收复后关城残破，须拨款复修。',
  minSeasons: 2,
  maxSeasons: 3,
  difficulty: 6,
  enemyTroops: 12000,
  population: 60000,
  initialPopulation: 60000,
  conscriptionRate: 0.2,
  status: 'pacified',
  passDefended: true,
  linkedDaoId: 'shuofang',
  greatWallSegmentId: 'gate',
};

// 表12 三档谥字表（上谥10、平谥10、下谥8，严格不跨档借用）
export interface PosthumousEntry {
  char: string;
  tier: '上谥' | '平谥' | '下谥';
  meaning: string;
  trigger: string;
}

/** 上谥10字按难度细分为三档：顶级仅难制、中档两制皆可、普通仅常制 */
export type UpperPosthumousSubtier = '顶级' | '中档' | '普通';
export const UPPER_POSTHUMOUS_SUBTIER: Record<string, UpperPosthumousSubtier> = {
  武: '顶级', 明: '顶级', 宣: '顶级', 成: '顶级',
  昭: '中档', 孝: '中档', 仁: '中档', 景: '中档',
  康: '普通', 文: '普通',
};

export const POSTHUMOUS_TABLE: PosthumousEntry[] = [
  // 上谥 (85+)
  { char: '文', tier: '上谥', meaning: '经纬天地，慈惠爱民', trigger: '文治鼎盛，科举、礼制、教化有大成' },
  { char: '武', tier: '上谥', meaning: '克定祸乱，辟土斥境', trigger: '北伐西征大胜，边疆大定' },
  { char: '宣', tier: '上谥', meaning: '圣善周闻，施而不私', trigger: '吏治清明，赈灾得力，民心极高' },
  { char: '昭', tier: '上谥', meaning: '明德有功，昭德有劳', trigger: '平定内乱，中兴社稷' },
  { char: '明', tier: '上谥', meaning: '照临四方，思虑果远', trigger: '朝局清明，朝野无党祸' },
  { char: '成', tier: '上谥', meaning: '安民立政，立政安民', trigger: '赋税充盈，仓廪充实，无大役' },
  { char: '景', tier: '上谥', meaning: '布义行刚，由义而济', trigger: '内外皆安，边患压至低阶' },
  { char: '康', tier: '上谥', meaning: '温柔好乐，安乐抚民', trigger: '长期无战事，民生富足' },
  { char: '仁', tier: '上谥', meaning: '慈惠爱民，惠政及物', trigger: '轻徭薄赋，赈济遍及灾年' },
  { char: '孝', tier: '上谥', meaning: '慈惠爱亲，继志述事', trigger: '宗室和睦，储君早定，无夺嫡之乱' },
  // 平谥 (60-84)
  { char: '平', tier: '平谥', meaning: '布纲治纪，执事有制', trigger: '守成之主，无大功亦无大过' },
  { char: '简', tier: '平谥', meaning: '宽大平和，平易不訾', trigger: '政尚宽简，但失于松弛' },
  { char: '宪', tier: '平谥', meaning: '博闻多能，行善可纪', trigger: '才具可称而功业未竟' },
  { char: '穆', tier: '平谥', meaning: '布德执义，中情见貌', trigger: '循规蹈矩，无甚建树' },
  { char: '德', tier: '平谥', meaning: '绥柔士民，谏争不威', trigger: '待下宽厚，然失于纵容' },
  { char: '悼', tier: '平谥', meaning: '中年早夭，恐惧从处', trigger: '中道崩殂，功业中断' },
  { char: '哀', tier: '平谥', meaning: '恭仁短折，早孤短折', trigger: '中道崩殂且国势下坠' },
  { char: '愍', tier: '平谥', meaning: '使民悲伤，在国逢难', trigger: '遭大乱、大灾、大丧而崩' },
  { char: '怀', tier: '平谥', meaning: '慈仁短折，执义扬善', trigger: '有善政而未及施行' },
  { char: '殇', tier: '平谥', meaning: '短折不成', trigger: '在位极短即崩，少于四年' },
  // 下谥 (<60)
  { char: '厉', tier: '下谥', meaning: '杀戮无辜，暴虐无亲', trigger: '滥杀宗室朝臣，暴政累积' },
  { char: '灵', tier: '下谥', meaning: '乱而不损，好祭鬼神', trigger: '荒嬉政事，任宦官乱政' },
  { char: '炀', tier: '下谥', meaning: '好内远礼，去礼远众', trigger: '奢靡无度，违礼乱制' },
  { char: '荒', tier: '下谥', meaning: '凶年无谷，外内从乱', trigger: '灾年不赈，流民遍地' },
  { char: '刺', tier: '下谥', meaning: '不思忘爱，暴戾无亲', trigger: '猜忌诛戮过甚，人人自危' },
  { char: '幽', tier: '下谥', meaning: '壅遏不通，动静乱常', trigger: '被宦官或权臣隔绝，政令不出' },
  { char: '缪', tier: '下谥', meaning: '名与实爽', trigger: '名实相违，粉饰太平' },
  { char: '丑', tier: '下谥', meaning: '怙威肆行', trigger: '倚威肆行，朝野侧目' },
];

export function getAgeStage(age: number): AgeStage {
  if (age <= 6) return '襁褓';
  if (age <= 14) return '童子';
  if (age <= 20) return '少年';
  if (age <= 40) return '壮年';
  if (age <= 55) return '中年';
  if (age <= 69) return '老年';
  return '耄耋';
}

/**
 * 2026-12-03：圣体安康统一口径——与太医脉案 getPulseDiagnosis 的四档阈值（85/68/48/28）对齐。
 * 清宁殿与御览卷宗共用，避免同一 health 值三处说法打架。
 */
export function getHealthLabel(health: number): '康泰' | '微有劳损' | '龙体违和' | '龙体告急' {
  if (health >= 68) return '康泰';
  if (health >= 48) return '微有劳损';
  if (health >= 28) return '龙体违和';
  return '龙体告急';
}

export function getPulseDiagnosis(health: number, age: number, overwork: number): string {
  if (health >= 85 && overwork < 2) {
    return age < 40
      ? '脉象沉稳有力，气血充盈，龙体康泰，理政无虞。'
      : '脉息调和，虽年岁渐长，脏腑犹健，宜戒劳顿。';
  }
  if (health >= 68) {
    return overwork >= 2
      ? '脉象微弦带数，乃连季宵衣旰食所致，宜节劳静养。'
      : '脉象平和略缓，偶有倦怠，无大碍，宜谨饮食起居。';
  }
  if (health >= 48) {
    return '脉象细弱兼有虚火，心脾两亏，若再强行批阅重务恐伤元气。';
  }
  if (health >= 28) {
    return '脉象沉细涩滞，旧疾隐发，太医院伏乞陛下暂停劳心、进补参汤。';
  }
  return '脉象微弱欲绝，元气大伤，太医跪请早定国本，以安社稷。';
}

export function getQualitativeStat(value: number, intelLevel: number): string {
  if (intelLevel === 0) return '未详';
  if (intelLevel === 1) {
    if (value >= 78) return '颇著声名';
    if (value >= 55) return '堪任常职';
    return '平平无奇';
  }
  // intelLevel === 2
  if (value >= 85) return '上等栋梁';
  if (value >= 72) return '干练精明';
  if (value >= 56) return '中平守常';
  if (value >= 40) return '才具平庸';
  return '庸碌不堪';
}

export function getQualitativeAmbition(value: number, intelLevel: number): string {
  if (intelLevel === 0) return '未详';
  if (intelLevel === 1) {
    if (value >= 72) return '颇有企图';
    if (value >= 45) return '尚守本分';
    return '恬淡寡欲';
  }
  if (value >= 80) return '野心勃勃';
  if (value >= 65) return '窥伺权柄';
  if (value >= 45) return '志在进取';
  return '安分守己';
}

export function getQualitativeLoyalty(value: number, intelLevel: number): string {
  if (intelLevel === 0) return '难测';
  if (value >= 80) return '忠忱可托';
  if (value >= 60) return '奉公守礼';
  if (value >= 40) return '心存观望';
  return '怨望暗生';
}

/** 民心定性（2026-12-09）：县况台账只给倾向、不露数值，与乡评分层"玩家侧无分值"口径一致。 */
export function getQualitativeMorale(value: number): string {
  if (value >= 80) return '归心向化';
  if (value >= 65) return '民心安堵';
  if (value >= 45) return '民心平顺';
  if (value >= 30) return '民心浮动';
  return '民怨沸腾';
}

/**
 * 隐性状态定性档位（2026-12-09）：民心/治安/军心/民怨这类现实中无从精确统计的
 * "人心向背"，玩家侧一律只给倾向、不露数值。与 getQualitativeMorale 同风格，
 * 供县况台账、战略地图、考课奏报、纪事文案共用，避免各处另造口径。
 * 注意：积欠(两)、流民(人)、银两、兵额等可统计硬数字仍照实显示；城防虽可统计，但玩家侧统一按守御态势定性展示，不露确切数值。
 */
export function getQualitativeSecurity(value: number): string {
  if (value >= 80) return '清靖无盗';
  if (value >= 64) return '地方尚安';
  if (value >= 46) return '时有鼠窃';
  if (value >= 30) return '盗案频仍';
  return '盗匪滋蔓';
}

/** 民心短档（2 字，供战略地图竖排小注用；阈值与 getQualitativeMorale 一致） */
export function getShortMoraleLabel(value: number): string {
  if (value >= 80) return '归心';
  if (value >= 65) return '安堵';
  if (value >= 45) return '平顺';
  if (value >= 30) return '浮动';
  return '怨沸';
}

/** 军心/士气定性（0-100 隐性状态，只给倾向） */
export function getQualitativeArmyMorale(value: number): string {
  if (value >= 80) return '士气振作';
  if (value >= 64) return '军心尚稳';
  if (value >= 46) return '军心思动';
  if (value >= 30) return '军心浮动';
  return '怨咨渐起';
}

/** 城防定性档位（玩家侧统一只给守御态势，不露确切数值） */
export function getQualitativeFortification(value: number): string {
  if (value >= 78) return '坚厚';
  if (value >= 65) return '完固';
  if (value >= 55) return '粗完';
  if (value >= 40) return '薄弱';
  return '残破';
}

/** 城防短档（2 字，供战略地图与台账小注共用） */
export function getShortFortificationLabel(value: number): string {
  return getQualitativeFortification(value);
}

/** 民怨/怨恨定性（0-100 越高越怨，只给倾向；用于归流怨等） */
export function getQualitativeResentment(value: number): string {
  if (value >= 70) return '怨声四起';
  if (value >= 45) return '怨望渐生';
  if (value >= 20) return '略有怨言';
  return '相安无事';
}

/** 边患压力定性（0-100 越高越急，只给倾向；注意与"威胁阶"不同，阶数照常显示） */
export function getQualitativeFrontierPressure(value: number): string {
  if (value >= 80) return '边患猖獗';
  if (value >= 60) return '边患孔亟';
  if (value >= 40) return '边患稍炽';
  if (value >= 20) return '边衅潜伏';
  return '边境安谧';
}

/**
 * 派系好感/忠心的"损益幅度"定性（不露 ±N）。
 * 传入带符号的变化量，返回如"骤损/微损/称善"的倾向词；幅度分大/中/小三档。
 */
export function getQualitativeFavorDelta(delta: number): string {
  const a = Math.abs(delta);
  const tier = a >= 25 ? 0 : a >= 10 ? 1 : 2;
  return delta < 0
    ? ['骤损', '大损', '微损'][tier]
    : ['大喜', '称善', '微悦'][tier];
}

/** 后妃才貌定性（玩家侧不露数值） */
export function getQualitativeLooks(talent: number): string {
  if (talent >= 75) return '才貌出众';
  if (talent >= 55) return '端丽娴静';
  return '姿质平平';
}

/** 皇嗣资质定性（与继储折口径一致） */
export function getQualitativeRoyalTalent(talent: number): string {
  if (talent >= 75) return '聪慧';
  if (talent >= 55) return '中正';
  return '平庸';
}

/** 外戚/后族势力定性 */
export function getQualitativeClanPower(power: number): string {
  if (power >= 70) return '势焰熏天';
  if (power >= 45) return '渐有尾大之势';
  return '安分守礼';
}

/** 宗室整体势力定性 */
export function getQualitativeRoyalPower(total: number): string {
  if (total >= 70) return '尾大不掉';
  if (total >= 40) return '稍见骄横';
  return '宗室安分';
}

/** 邦交盟约定性 */
export function getQualitativeCovenant(covenant: number): string {
  if (covenant >= 65) return '邦交尚睦';
  if (covenant >= 35) return '渐见冷淡';
  return '几近崩坏';
}

export const SURNAMES = {
  qingliu: ['林', '苏', '陆', '顾', '范', '欧阳', '沈', '周', '陈', '程', '韩', '叶', '江', '谢', '秦', '魏', '杜', '宋', '方', '徐', '傅', '吕', '孔', '孟', '姚', '崔', '卢', '殷', '钟', '邵', '汪', '严', '华', '金', '陶', '邹', '喻', '柏', '水', '窦'],
  xungui: ['郭', '岳', '狄', '杨', '曹', '赵', '薛', '高', '李', '戚', '常', '徐', '蓝', '霍', '卫', '马', '罗', '张', '郑', '王', '耿', '秦', '庄', '章', '鲁', '施', '武', '乔', '赖', '龚', '文', '焦', '胡', '朱', '毛', '邱', '万', '段', '郝', '任'],
  shijia: ['王', '崔', '卢', '郑', '谢', '萧', '裴', '韦', '柳', '袁', '庾', '司马', '宇文', '独孤', '长孙', '李', '杜', '沈', '温', '房', '颜', '孔', '孟', '曾', '荀', '钟', '邢', '伍', '皇甫', '尉迟', '公孙', '慕容', '上官', '夏侯', '诸葛', '澹台', '端木', '百里', '呼延', '羊舌'],
  haoqiang: ['胡', '潘', '蔡', '钱', '孙', '吴', '冯', '褚', '蒋', '吕', '施', '何', '严', '华', '金', '陶', '方', '邹', '喻', '柏', '水', '窦', '章', '鲁', '彭', '董', '梁', '阮', '闵', '席', '季', '麻', '强', '贾', '路', '娄', '童', '颜', '龚', '邵'],
  eunuch: ['汪', '刘', '魏', '王', '冯', '高', '陈', '张', '曹', '李', '童', '杨', '安', '瑾', '仇', '鱼', '田', '孙', '赵', '周', '吴', '郑', '钱', '沈', '韩', '梁', '宋', '唐', '许', '邓', '侯', '傅', '焦', '秦', '郝', '孔', '孟', '耿', '屈', '甄'],
};

export const GIVEN_NAMES = {
  scholar: [
    '景明', '彦博', '仲淹', '修文', '清臣', '子瞻', '敬之', '道济', '守仁', '居正',
    '明远', '德舆', '承嗣', '伯温', '允文', '希文', '正卿', '知微', '慎独', '怀瑾',
    '行简', '公权', '廷玉', '宗宪', '秉文', '思齐', '克己', '端明', '致远', '元礼',
    '维桢', '景行', '修远', '云帆', '济川', '若谷', '知白', '守拙', '观澜', '思成',
    '承宇', '景云', '彦臣', '子和', '公明', '元度', '敬亭', '清岚', '书永', '怀安',
    '立诚', '居敬', '存义', '养浩', '致君', '泽民', '时中', '慎言', '敏行', '知新',
    '温故', '秉直', '守正', '希孟', '师孔', '慕颜', '景韩', '宗欧', '仰苏', '法唐',
    '登瀛', '及第', '探花', '传胪', '解元', '经略', '经纬', '燮理', '弼臣', '股肱',
  ],
  martial: [
    '振威', '破虏', '靖边', '定远', '镇岳', '崇义', '世忠', '光弼', '子仪', '青崖',
    '铁衣', '延昭', '继光', '遇春', '长庚', '承勋', '武安', '悍虎', '北望', '克敌',
    '平戎', '安朔', '雄飞', '伯符', '玄策', '重威', '猛', '锋', '烈', '骁',
    '定邦', '安国', '镇远', '威汉', '破阵', '摧锋', '陷坚', '逐北', '扫尘', '清漠',
    '跃马', '弯弓', '射雕', '横槊', '枕戈', '请缨', '投笔', '勒石', '封狼', '燕然',
    '云麾', '龙骧', '虎翼', '鹰扬', '豹韬', '熊罴', '貔虎', '飞骑', '锐士', '死士',
    '绍祖', '承业', '继勋', '延庆', '世昌', '英杰', '豪俊', '枭雄', '飞将', '国士',
  ],
  eunuch: [
    '直', '瑾', '保', '忠', '恩', '安', '顺', '喜', '祥', '贵', '贤', '福', '禄', '诚', '谦', '和',
    '德', '全', '义', '礼', '智', '信', '温', '良', '恭', '俭', '让', '仁', '清', '静',
    '宁', '泰', '通', '达', '明', '哲', '睿', '肃', '庄', '敬', '慎', '勤', '谨', '端',
  ],
  royalMale: [
    '承乾', '弘历', '允禔', '景炎', '元佑', '明德', '佑樘', '瞻基', '炽', '恒', '哲', '徽', '钧', '煊', '朗', '宁',
    '元贞', '继尧', '绍舜', '启禹', '绳武', '振纲', '立纪', '凝道', '毓德', '钟灵', '瑞玉', '昭华',
  ],
  royalFemale: [
    '安乐', '平阳', '永嘉', '太平', '昭宁', '长乐', '清河', '柔嘉', '嘉宁', '瑞安', '文成', '和硕',
    '宁国', '延禧', '寿康', '崇庆', '仁安', '懿德', '明仪', '婉清', '静姝', '雅琴', '若兰', '芷蕙',
  ],
  /** 皇子字辈候选：皇帝即位时择一字辈，所有皇子共用首字 */
  generationNames: [
    '承', '继', '绍', '启', '绳', '振', '立', '凝', '毓', '钟',
    '昭', '景', '永', '延', '弘', '嘉', '靖', '建', '修', '崇',
  ],
  consortSurnames: ['崔', '王', '萧', '谢', '裴', '卢', '郑', '柳', '林', '沈', '周', '郭', '杨'],
  consortTitles: ['淑仪', '婉容', '柔嘉', '清徽', '端静', '明慧', '德昭', '惠安'],
  /** 2026-12-04：妃嫔/外戚女子名池（后妃不再只显示"某氏"）；古风女性双名为主 */
  consortGivenNames: [
    '婉仪', '昭容', '令婉', '清漪', '若蘅', '知微', '静姝', '婉清', '雅琴', '若兰',
    '芷蕙', '明仪', '懿德', '仁安', '崇庆', '寿康', '延禧', '宁国', '嘉宁', '瑞安',
    '柔嘉', '文成', '和硕', '长乐', '清河', '平阳', '安乐', '永嘉', '太平', '昭宁',
    '蕴玉', '怀珠', '素心', '凝霜', '宜室', '令姜', '徽音', '采薇', '静婉', '含章',
  ],
  /** 外戚男子名池 */
  externalMaleNames: [
    '承恩', '绍先', '继宗', '延庆', '世昌', '承业', '振纲', '立纪', '凝道', '毓德',
    '钟灵', '昭华', '景行', '修远', '济川', '知白', '守拙', '观澜', '思成', '承宇',
  ],
};
