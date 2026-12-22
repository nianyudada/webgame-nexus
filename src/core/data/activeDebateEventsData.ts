/**
 * 《御衡》玩家主动廷议事件池（18 篇，五大模块）
 * 文案来源：用户提供的《主动发起・宣政殿廷议清单》，2026-11-23 交付。
 *
 * 与 200 条随机廷议（debateEventsData.ts）完全独立：
 * - 随机池由引擎按权重抽取；本池只由玩家在宣政殿「发起廷议」页签主动点选。
 * - 每篇含完整版简述、UI 精简标题、11 席位发言、3 选项与六理念标签。
 * - 席位 id 复用 DebateSeat（三师→sanshi，界面已统一称「三公」）。
 * - 解锁分三档：早期 year>=1、中期 year>=16、晚期 year>=36。
 * - 第 3 篇「议增减赋税」接真实 levyTax；第 4 篇「诏蠲免赋税」接真实 grantTaxRemission。
 * - 2026-12-03：3/4 篇税目、由头、期限、监税、蠲免之道与季数由玩家在廷议页定制（courtDebate.taxPlan），
 *   裁决时按定制执行；此前的「廷议·加税」独立页签已并入本页，财税动作统一走本廷议流程。
 *
 * 理念标签（仁政/苛政/崇文/重武/强中央/宽宗藩）经 ideologyTagFavor 结算为派系好感，
 * 不直接进 UI；选项 effect 的 note 为起居注/toast 文案。
 */

/** 主动廷议选项（effect 结构与随机池一致，额外带 ideologyTags / taxAction） */
export interface ActiveChoice {
  id: string;
  label: string;
  hint: string;
  style?: 'primary' | 'secondary' | 'danger';
  effect: {
    silver?: number;
    grain?: number;
    morale?: number;
    authority?: number;
    favor?: Record<string, number>;
    /** 枢密封驳倾向增减（封驳权规制廷议专用，2026-12-01） */
    shumishiVetoBias?: number;
    /** 约束封驳范围：true=仅倾巢/自定义规模可封驳（2026-12-01） */
    restrictShumishiVeto?: boolean;
    ideologyTags?: string[];
    taxAction?: {
      kind: 'levy' | 'remit' | 'remission';
      taxId?: string;
      daoId?: string;
      pretext?: string;
      years?: number | null;
      seasons?: number;
      forced?: boolean;
    };
    note: string;
  };
}

export interface ActiveSpeech {
  seat: string;
  seatLabel: string;
  stance: 'support' | 'oppose' | 'neutral';
  full: string;
  short: string;
}

export interface ActiveDebateDef {
  id: string;
  no: number;
  group: 'early' | 'mid' | 'late';
  unlockYear: number;
  groupLabel: string;
  /** 吏治铨选 / 财政国策 / 礼制宗藩 / 民生政令 / 制度改革 */
  module: string;
  title: string;
  briefFull: string;
  briefShort: string;
  proposerSeat: string;
  speeches: ActiveSpeech[];
  choices: ActiveChoice[];
}

/** 11 席位的标准发言模板简写，减少重复；sp[0]=席位id, [1]=显示名, [2]=立场, [3]=完整, [4]=精简 */
type Sp = [string, string, ActiveSpeech['stance'], string, string];
const s = (rows: Sp[]): ActiveSpeech[] => rows.map(([seat, seatLabel, stance, full, short]) => ({ seat, seatLabel, stance, full, short }));

export const ACTIVE_DEBATE_EVENTS: ActiveDebateDef[] = [
  // ==================== 早期解锁（1–15年）====================
  {
    id: 'act_01', no: 1, group: 'early', unlockYear: 1, groupLabel: '早期 · 嗣位之初', module: '吏治铨选',
    title: '廷推补缺',
    briefFull: '州府及以上官职出缺，而未收到举荐奏章。陛下可下诏廷推，择一空阙令百官各举所知；得荐多者三人候圣择，亦可于名单外另点他人。选中在任官则调任，其原阙另走正常举荐。',
    briefShort: '官阙未荐，诏廷推公举，三名人选候圣择。',
    proposerSeat: 'libu_personnel',
    speeches: s([
      ['sanshi', '三公', 'neutral', '选官贵在得人，勿徇私党，宜从容博采众论。', '选官贵在得人，勿徇私党。'],
      ['shangshuling', '尚书令', 'neutral', '铨选自有规制，廷推取众望，朝堂安稳。', '廷推取众望，朝堂安稳。'],
      ['libu_personnel', '吏部尚书', 'support', '空阙久悬有碍政务，臣请诸臣各举所知，择优而用。', '空阙久悬，请各举所知。'],
      ['hubu', '户部尚书', 'neutral', '州县官缺，恐迟滞钱粮刑名，宜速定人选。', '官缺迟滞钱粮，宜速定。'],
      ['bingbu', '兵部尚书', 'neutral', '地方守令关乎治安，所选之人须熟民情。', '守令须熟民情。'],
      ['libu_rites', '礼部尚书', 'neutral', '若无德行名望，难服地方士绅。', '无德望难服士绅。'],
      ['xingbu', '刑部尚书', 'neutral', '长吏掌刑狱，当择持法公允者。', '长吏当择持法公允者。'],
      ['gongbu', '工部尚书', 'neutral', '若为河工、城防相关职缺，需晓实务之才。', '河工城防缺需实务才。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '地方安定，则边隅无内忧。', '地方安则边隅无内忧。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '地方守御有赖长吏，望慎择。', '守御有赖长吏，望慎择。'],
      ['guanfeng', '观风参议', 'oppose', '多有豪强子弟借机求官，陛下当留意。', '豪强子弟借机求官，当留意。'],
    ]),
    choices: [
      { id: 'a', label: '依从廷推，择众臣共举之人', hint: '朝堂稳定，吏部好感上升，无特殊皇权变动', style: 'primary', effect: { favor: { qingliu: 1, shijia: 1 }, ideologyTags: ['无倾向'], note: '廷议定「依从廷推，择众臣共举之人」：朝堂安稳，吏部称善。' } },
      { id: 'b', label: '驳回所有举荐，陛下独授人选', hint: '皇权提升，部分朝臣好感下降', style: 'danger', effect: { authority: 3, favor: { imperial: 2, qingliu: -1, shijia: -1 }, ideologyTags: ['强中央'], note: '廷议定「驳回众议，陛下独授」：皇权提升，朝臣侧目。' } },
      { id: 'c', label: '暂缓补阙，令吏部慢慢寻访', hint: '短期政务略有阻滞，不激化朝堂矛盾', style: 'secondary', effect: { ideologyTags: ['仁政'], note: '廷议定「暂缓补阙，徐徐寻访」：政务稍滞，朝局无波。' } },
    ],
  },
  {
    id: 'act_02', no: 2, group: 'early', unlockYear: 1, groupLabel: '早期 · 嗣位之初', module: '吏治铨选',
    title: '驳罢举荐',
    briefFull: '已收到州府及以上官职的荐举奏章，而所荐之人未惬圣意，又未定继任人选。可下诏驳罢此荐，令百官别举；得荐多者三人候圣择，亦可名单外另点他人。原折即予驳结。',
    briefShort: '所荐不惬，诏百官别举，三人候择或另点。',
    proposerSeat: 'libu_personnel',
    speeches: s([
      ['sanshi', '三公', 'neutral', '用人当察素行，不可仅凭一纸荐书定论。', '用人当察素行，不凭荐书。'],
      ['shangshuling', '尚书令', 'support', '举荐已成成例，当庭驳议，可杜请托之风。', '当庭驳议，可杜请托。'],
      ['libu_personnel', '吏部尚书', 'oppose', '此人乃臣僚联名举荐，若无实据，不宜轻易罢斥。', '联名举荐，无实据不宜罢。'],
      ['hubu', '户部尚书', 'neutral', '若其人贪鄙，入仕必扰地方财赋。', '贪鄙者入仕扰财赋。'],
      ['libu_rites', '礼部尚书', 'neutral', '德行有亏，则难教化乡闾。', '德行有亏难教化。'],
      ['xingbu', '刑部尚书', 'neutral', '若有旧案瑕疵，不可委以刑名之任。', '旧案瑕疵不可委刑名。'],
      ['gongbu', '工部尚书', 'neutral', '若无实操才干，难任营缮差事。', '无实操难任营缮。'],
      ['bingbu', '兵部尚书', 'neutral', '掌地方武备之官，尤忌虚浮之辈。', '武备之官忌虚浮。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '地方吏治不清，久则滋生隐患。', '吏治不清滋隐患。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '地方有变，守吏难辞其咎。', '地方有变守吏有责。'],
      ['guanfeng', '观风参议', 'oppose', '豪强常互相举荐，借机把持地方。', '豪强互荐把持地方。'],
    ]),
    choices: [
      { id: 'a', label: '当庭驳斥，不予录用', hint: '抑制朋党，皇权小幅上涨，举荐官员好感降低', style: 'primary', effect: { authority: 2, favor: { imperial: 2, qingliu: 1, shijia: -1 }, ideologyTags: ['强中央'], note: '廷议定「当庭驳斥，不予录用」：朋党受抑，皇权小涨。' } },
      { id: 'b', label: '姑且试用，待半年后再考绩', hint: '留观察余地，朝臣好感平稳', style: 'secondary', effect: { ideologyTags: ['仁政'], note: '廷议定「姑且试用，后考其绩」：留有余地，众议平稳。' } },
      { id: 'c', label: '准其举荐，照常授官', hint: '吏部、举荐官员好感上升，豪强势力暗中增益', style: 'secondary', effect: { favor: { shijia: 1, haoqiang: 1 }, ideologyTags: ['无倾向'], note: '廷议定「准其举荐，照常授官」：吏部称善，豪强暗长。' } },
    ],
  },
  {
    id: 'act_03', no: 3, group: 'early', unlockYear: 1, groupLabel: '早期 · 嗣位之初', module: '财政国策',
    title: '议增减赋税',
    briefFull: '国库盈亏、民生丰歉，系于税则。陛下可于廷议前定制税目、由头、期限与监税方式，令百官就具体税则公议；裁决后据定制下诏开征。财用吃紧时加征虽快，然阻力高者须强行下旨，留不顺朝议之把柄。',
    briefShort: '诏廷议，议定税则增减。',
    proposerSeat: 'hubu',
    speeches: s([
      ['sanshi', '三公', 'neutral', '赋税取之有度，苛则民困，过宽则国用不足。', '赋税有度，苛则民困。'],
      ['shangshuling', '尚书令', 'neutral', '税改事关天下，当权衡国库与民生。', '税改当权衡国用民生。'],
      ['hubu', '户部尚书', 'support', '国用支用繁多，增税可补仓廪之缺。', '国用繁，增税补缺。'],
      ['libu_personnel', '吏部尚书', 'neutral', '税重则百姓流亡，州县官吏治理愈难。', '税重民流，治理愈难。'],
      ['libu_rites', '礼部尚书', 'neutral', '赋税轻薄，百姓方能兴礼教。', '赋轻方能兴礼教。'],
      ['xingbu', '刑部尚书', 'neutral', '民困则盗讼滋生，刑狱日繁。', '民困则盗讼滋。'],
      ['bingbu', '兵部尚书', 'neutral', '边备、军饷皆仰国库，不可无财。', '边饷仰国库，不可无财。'],
      ['gongbu', '工部尚书', 'neutral', '河防、城垣修缮，皆需钱粮支撑。', '河防城垣需钱粮。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '财足则边备无忧。', '财足边备无忧。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '军资供给，有赖国库充盈。', '军资有赖国库充盈。'],
      ['guanfeng', '观风参议', 'oppose', '商税、农税加征，豪强与小民皆受其扰。', '加征豪强小民皆扰。'],
    ]),
    choices: [
      { id: 'a', label: '酌增税额，严督征收', hint: '接真实税制：开征「田亩附加」，国库增而民心受压；可先经廷议则阻力较低', style: 'primary', effect: { ideologyTags: ['苛政'], note: '廷议定「酌增税额」：诏户部开征田亩附加，严督征收。', taxAction: { kind: 'levy', taxId: 'tianmu', pretext: '廷议定增税以充国用', years: 2, forced: false } } },
      { id: 'b', label: '维持原有税则不变', hint: '一切平稳，无大幅变动', style: 'secondary', effect: { ideologyTags: ['无倾向'], note: '廷议定「维持原税则」：一切如旧，国库民生两无大动。' } },
      { id: 'c', label: '酌减税额，休养生息', hint: '接真实税制：下诏蠲免京畿一道两季田赋，民心上涨而库银有耗', style: 'secondary', effect: { ideologyTags: ['仁政'], note: '廷议定「酌减税额」：下诏蠲免京畿一道田赋两季，民心稍苏。', taxAction: { kind: 'remission', daoId: 'jingji', seasons: 2 } } },
    ],
  },
  {
    id: 'act_04', no: 4, group: 'early', unlockYear: 1, groupLabel: '早期 · 嗣位之初', module: '财政国策',
    title: '诏蠲免赋税',
    briefFull: '无灾无乱之时，陛下亦可主动施恩，择定一道与蠲免季数，廷议是否蠲免其夏秋赋税，以示天子体恤万民。与灾年被迫免税不同，此为主动德政；裁决后据定制下诏蠲免该道田赋。',
    briefShort: '择州县，廷议蠲免赋税。',
    proposerSeat: 'libu_rites',
    speeches: s([
      ['sanshi', '三公', 'neutral', '恩诏不宜轻发，发则使民感念君恩。', '恩诏不轻发，发则民感君恩。'],
      ['shangshuling', '尚书令', 'support', '主动蠲税，为仁政，然需考量国库承受之力。', '蠲税为仁政，当量国库。'],
      ['hubu', '户部尚书', 'oppose', '无故免赋，会亏减岁入，恐国用不继。', '无故免赋，恐国用不继。'],
      ['libu_personnel', '吏部尚书', 'neutral', '免赋之后，地方流民可安心归乡。', '免赋则流民归乡。'],
      ['libu_rites', '礼部尚书', 'support', '德音下传，教化易行。', '德音下传，教化易行。'],
      ['xingbu', '刑部尚书', 'neutral', '民得薄养，讼事自少。', '民得薄养，讼事自少。'],
      ['bingbu', '兵部尚书', 'neutral', '民安，则地方无乱。', '民安则地方无乱。'],
      ['gongbu', '工部尚书', 'neutral', '若此地有河工，免税可安抚百姓。', '有河工处免税可安民。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '民心稳固，是固本之策。', '民心稳固为固本。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '乡闾安定，地方无啸聚之患。', '乡闾安则无啸聚。'],
      ['guanfeng', '观风参议', 'oppose', '豪强或借机隐匿田亩，借恩诏避税。', '豪强或借恩诏隐田避税。'],
    ]),
    choices: [
      { id: 'a', label: '准奏，下诏蠲免', hint: '接真实税制：蠲免京畿一道田赋两季，民心大涨、国库小幅亏空', style: 'primary', effect: { ideologyTags: ['仁政'], note: '廷议定「下诏蠲免」：恩及京畿一道，民心感悦。', taxAction: { kind: 'remission', daoId: 'jingji', seasons: 2 } } },
      { id: 'b', label: '减半蠲免，恩德有度', hint: '接真实税制：蠲免京畿一道田赋一季，民心小升、国库损失较轻', style: 'secondary', effect: { ideologyTags: ['仁政'], note: '廷议定「减半蠲免」：恩德有度，国库少损。', taxAction: { kind: 'remission', daoId: 'jingji', seasons: 1 } } },
      { id: 'c', label: '驳回，不予免税', hint: '国库保全，民心微降', style: 'danger', effect: { morale: -1, ideologyTags: ['苛政'], note: '廷议定「驳回免税」：库储得全，民心微怨。' } },
    ],
  },
  {
    id: 'act_05', no: 5, group: 'early', unlockYear: 1, groupLabel: '早期 · 嗣位之初', module: '礼制宗藩',
    title: '旌表乡贤、文庙从祀',
    briefFull: '有地方大儒、忠义之士，臣僚奏请旌表，或请入文庙从祀。陛下可召廷议，议定是否准许，彰扬文教忠义。',
    briefShort: '廷议旌表乡贤、文庙从祀事宜。',
    proposerSeat: 'libu_rites',
    speeches: s([
      ['sanshi', '三公', 'support', '崇儒旌贤，乃治国之本，风化之源。', '崇儒旌贤为风化之本。'],
      ['shangshuling', '尚书令', 'support', '褒扬贤士，可砥砺天下士风。', '褒贤可砥砺士风。'],
      ['libu_rites', '礼部尚书', 'support', '此事归臣部主理，礼制、位次不可错乱。', '礼制位次不可错乱。'],
      ['libu_personnel', '吏部尚书', 'neutral', '士人见忠义得赏，争相修身向学。', '忠义得赏，士争向学。'],
      ['hubu', '户部尚书', 'oppose', '旌表需拨付赏赐、祠庙修葺之费。', '旌表需拨赏赐修祠之费。'],
      ['bingbu', '兵部尚书', 'neutral', '崇忠义，则国人知守节赴难。', '崇忠义则知赴难。'],
      ['xingbu', '刑部尚书', 'neutral', '教化先行，百姓知礼而少犯刑。', '教化行则民少犯刑。'],
      ['gongbu', '工部尚书', 'neutral', '祠宇修缮，需征工匠物料。', '祠宇修缮需工料。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '士风淳厚，朝堂少朋党纷争。', '士风淳则少朋党。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '忠义之风，亦可激励士卒。', '忠义之风激励士卒。'],
      ['guanfeng', '观风参议', 'oppose', '部分地方大族，借旌表抬高家门声望。', '大族借旌表抬门望。'],
    ]),
    choices: [
      { id: 'a', label: '准其旌表，入祀奉祠', hint: '士林好感上升，教化进度提升', style: 'primary', effect: { silver: -12000, favor: { qingliu: 2, shijia: 2 }, ideologyTags: ['崇文'], note: '廷议定「旌表入祀」：士林荣之，文教益盛。' } },
      { id: 'b', label: '准予旌表，不入文庙', hint: '温和褒扬，开支更少', style: 'secondary', effect: { silver: -6000, favor: { qingliu: 1 }, ideologyTags: ['崇文'], note: '廷议定「准予旌表，不入文庙」：褒扬有度，所费较少。' } },
      { id: 'c', label: '驳回所请，不许旌表', hint: '国库无支出，士林好感微降', style: 'secondary', effect: { favor: { qingliu: -1 }, ideologyTags: ['无倾向'], note: '廷议定「不许旌表」：国库无费，士林稍怼。' } },
    ],
  },

  // ==================== 中期解锁（16–35年）====================
  {
    id: 'act_06', no: 6, group: 'mid', unlockYear: 16, groupLabel: '中期 · 守成更化', module: '吏治铨选',
    title: '吏治大审，勘核贪吏',
    briefFull: '陛下欲整肃吏治，下诏廷议，开启全国账册、官吏考绩大审，清查州县贪墨、亏空、徇私诸事，定清查宽严之度。',
    briefShort: '诏廷议，议定吏治大审章程。',
    proposerSeat: 'yushi_zhongcheng',
    speeches: s([
      ['sanshi', '三公', 'neutral', '肃贪不可过酷，亦不可纵容奸吏。', '肃贪不酷，亦不纵奸。'],
      ['shangshuling', '尚书令', 'neutral', '大审震动州县，需定章程，免官吏人人自危。', '大审需定章程，免自危。'],
      ['libu_personnel', '吏部尚书', 'support', '借此考课百官，分清浊，明黜陟。', '借此考课，明黜陟。'],
      ['hubu', '户部尚书', 'support', '清查钱粮账册，可杜绝府库亏空。', '清查账册可杜亏空。'],
      ['libu_rites', '礼部尚书', 'neutral', '官吏清廉，方能表率百姓。', '官清方表百姓。'],
      ['xingbu', '刑部尚书', 'support', '贪赃有据，便当依律论罪。', '贪赃有据依律论罪。'],
      ['bingbu', '兵部尚书', 'neutral', '地方官吏贪腐，容易激起民变。', '官贪易激民变。'],
      ['gongbu', '工部尚书', 'neutral', '河工、营造款项最易滋生贪弊。', '河工营造易生贪弊。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '吏治清明，边境后方安稳。', '吏治清明后方安。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '若州县积怨，恐生动乱。', '州县积怨恐生乱。'],
      ['guanfeng', '观风参议', 'oppose', '豪强常与贪吏勾连，盘剥乡野。', '豪强与贪吏勾连盘剥。'],
    ]),
    choices: [
      { id: 'a', label: '从严清查，赃吏重惩', hint: '肃清贪腐，民心上涨，地方官吏好感下降', style: 'primary', effect: { morale: 4, authority: 2, favor: { qingliu: 2, haoqiang: -2, shijia: -1 }, ideologyTags: ['强中央', '仁政'], note: '廷议定「从严清查」：赃吏重惩，吏治一肃，州县震动。' } },
      { id: 'b', label: '循常核查，只办大案，不事株连', hint: '平稳肃贪，各方波动不大', style: 'secondary', effect: { morale: 2, ideologyTags: ['仁政'], note: '廷议定「循常核查，不事株连」：肃贪平稳，朝野无惊。' } },
      { id: 'c', label: '从宽，暂缓大规模清查', hint: '朝堂安稳，贪腐隐患留存', style: 'secondary', effect: { favor: { shijia: 1, haoqiang: 1 }, ideologyTags: ['无倾向'], note: '廷议定「暂缓大审」：朝堂安稳，贪弊犹存。' } },
    ],
  },
  {
    id: 'act_07', no: 7, group: 'mid', unlockYear: 16, groupLabel: '中期 · 守成更化', module: '财政国策',
    title: '漕运、榷法改革',
    briefFull: '漕运关乎京师供给，盐茶榷法牵系国课。陛下诏廷议，商议榷禁松紧、漕运官办民办之调整。',
    briefShort: '廷议漕运、官榷新法。',
    proposerSeat: 'hubu',
    speeches: s([
      ['sanshi', '三公', 'neutral', '漕榷为立国财脉，改之不可仓促。', '漕榷财脉，改不可促。'],
      ['shangshuling', '尚书令', 'neutral', '旧法行之已久，变革必有得失。', '旧法久行，变革有得失。'],
      ['hubu', '户部尚书', 'support', '官榷收紧，则国库收益丰厚。', '官榷收紧，国库丰。'],
      ['libu_personnel', '吏部尚书', 'neutral', '漕吏众多，新法一变，人事随之更动。', '新法一变，漕吏更动。'],
      ['libu_rites', '礼部尚书', 'neutral', '商旅通畅，四方货物流通，民生宽裕。', '商旅通畅则民宽裕。'],
      ['xingbu', '刑部尚书', 'oppose', '榷法过严，私贩增多，刑狱滋长。', '榷严私贩多，刑狱滋。'],
      ['bingbu', '兵部尚书', 'neutral', '漕运畅通，京师粮草储备充足。', '漕运通则京师粮足。'],
      ['gongbu', '工部尚书', 'neutral', '漕河疏浚、闸坝修缮，需随新法调配人力。', '漕河闸坝需调配人力。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '漕粮稳固，京师根本无忧。', '漕粮稳则根本无忧。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '漕路是京师生命线，不可轻坏。', '漕路生命线不可轻坏。'],
      ['guanfeng', '观风参议', 'oppose', '榷禁放宽，豪强商贾得利甚多。', '榷禁宽则豪商得利。'],
    ]),
    choices: [
      { id: 'a', label: '收紧官榷，漕运尽归官营', hint: '国库增收，商贾、豪强不满', style: 'primary', effect: { silver: 44000, favor: { imperial: 1, haoqiang: -2 }, ideologyTags: ['强中央'], note: '廷议定「收紧官榷，漕运官营」：国课丰，而商贾豪强侧目。' } },
      { id: 'b', label: '放宽榷禁，官民共办漕运', hint: '商旅活跃，国库收入略减', style: 'secondary', effect: { silver: -12000, morale: 2, favor: { haoqiang: 2 }, ideologyTags: ['仁政'], note: '廷议定「放宽榷禁，官民共办」：商旅活跃，国课稍减。' } },
      { id: 'c', label: '维持旧制不变', hint: '无变动', style: 'secondary', effect: { ideologyTags: ['无倾向'], note: '廷议定「漕榷仍旧」：一切照旧。' } },
    ],
  },
  {
    id: 'act_08', no: 8, group: 'mid', unlockYear: 16, groupLabel: '中期 · 守成更化', module: '民生政令',
    title: '土地限田、开荒新政',
    briefFull: '豪强兼并土地，小民无田可耕。陛下召廷议，议定限田之令，或是鼓励开荒屯田，规制土地占有。',
    briefShort: '廷议限田、开荒屯田之令。',
    proposerSeat: 'hubu',
    speeches: s([
      ['sanshi', '三公', 'support', '土地乃民生根本，抑兼并，扶小农，是长久之道。', '抑兼并扶小农为长久道。'],
      ['shangshuling', '尚书令', 'oppose', '限田触动大族，推行阻力甚大。', '限田触动大族，阻力大。'],
      ['hubu', '户部尚书', 'support', '开荒可增田赋，扩充税源。', '开荒增田赋，扩税源。'],
      ['libu_personnel', '吏部尚书', 'neutral', '地方豪强势力盘根错节，推行新法难度高。', '豪强势大，新法难行。'],
      ['libu_rites', '礼部尚书', 'neutral', '小农安居，乡里秩序安定。', '小农安则乡里定。'],
      ['xingbu', '刑部尚书', 'neutral', '土地相争，历来是讼案之首。', '土地相争为讼案之首。'],
      ['bingbu', '兵部尚书', 'support', '屯田可养民，亦可就近补给边地。', '屯田养民，近补边地。'],
      ['gongbu', '工部尚书', 'support', '开荒需兴水利，引导垦荒。', '开荒需兴水利。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '边地屯田，可减转运之劳。', '边地屯田减转运。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '流民有田，则不会聚众作乱。', '流民有田则不聚乱。'],
      ['guanfeng', '观风参议', 'oppose', '豪强占田极广，限田必遭其抵制。', '豪强占田广，限田必遭抵制。'],
    ]),
    choices: [
      { id: 'a', label: '颁限田令，抑制兼并', hint: '民心上涨，豪强派系好感大跌', style: 'primary', effect: { morale: 4, favor: { haoqiang: -3, qingliu: 2 }, ideologyTags: ['强中央', '仁政'], note: '廷议定「颁限田令」：抑兼并，小民称善，豪强切齿。' } },
      { id: 'b', label: '鼓励开荒，不设限田', hint: '平缓增益耕地，阻力较小', style: 'secondary', effect: { silver: 24000, morale: 2, ideologyTags: ['仁政'], note: '廷议定「鼓励开荒，不设限田」：耕地渐增，阻力较小。' } },
      { id: 'c', label: '不更旧法，放任土地流转', hint: '豪强势力持续壮大', style: 'secondary', effect: { favor: { haoqiang: 2 }, ideologyTags: ['无倾向'], note: '廷议定「不更旧法」：土地自如流转，豪强日盛。' } },
    ],
  },
  {
    id: 'act_09', no: 9, group: 'mid', unlockYear: 16, groupLabel: '中期 · 守成更化', module: '民生政令',
    title: '流民安置新政',
    briefFull: '境内常有流民辗转迁徙，陛下主动廷议，议定安置方略：遣返原籍、附籍就地安置、编入屯田。',
    briefShort: '廷议流民安置之策。',
    proposerSeat: 'hubu',
    speeches: s([
      ['sanshi', '三公', 'neutral', '流民无定所，最易生乱，宜妥善安辑。', '流民无定所易生乱。'],
      ['shangshuling', '尚书令', 'support', '安置流民，耗费钱粮，却可消弭隐患。', '安置虽费，可消隐患。'],
      ['hubu', '户部尚书', 'support', '就地附籍，日后可成为纳税之民。', '就地附籍，后可为税民。'],
      ['libu_personnel', '吏部尚书', 'oppose', '流民聚集一处，地方官吏管控压力大增。', '流民聚集，管控压力大。'],
      ['libu_rites', '礼部尚书', 'neutral', '流民安定，方能教化。', '流民安方能施教化。'],
      ['xingbu', '刑部尚书', 'neutral', '衣食无着，流民易起盗抢。', '流民无食易为盗。'],
      ['bingbu', '兵部尚书', 'neutral', '流民若聚集山野，易成寇盗。', '流民聚山野易成寇。'],
      ['gongbu', '工部尚书', 'support', '安置流民，可令其兴修水利、营筑城寨。', '流民可兴水利营城寨。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '流民安，则内地无寇扰。', '流民安则内地无寇。'],
      ['dianqiansi', '殿前司都指挥使', 'oppose', '流民啸聚，最难弹压。', '流民啸聚最难弹压。'],
      ['guanfeng', '观风参议', 'oppose', '豪强常招募流民，荫为私属，逃避赋税。', '豪强荫流民为私属逃税。'],
    ]),
    choices: [
      { id: 'a', label: '就地附籍，授田安置', hint: '民心上涨，税源扩充', style: 'primary', effect: { morale: 4, silver: 18000, favor: { qingliu: 1, haoqiang: -1 }, ideologyTags: ['仁政', '强中央'], note: '廷议定「就地附籍，授田安置」：流民得田，税源亦扩。' } },
      { id: 'b', label: '遣返原籍，令故土官府安置', hint: '消耗钱粮少，安置效果一般', style: 'secondary', effect: { morale: 1, ideologyTags: ['仁政'], note: '廷议定「遣返原籍」：所费较少，安置平平。' } },
      { id: 'c', label: '不予安置，听其自谋生路', hint: '国库无支出，民心下跌，盗患风险上升', style: 'danger', effect: { morale: -3, favor: { haoqiang: 1 }, ideologyTags: ['苛政'], note: '廷议定「不予安置」：国库省费，流民怨而生盗心。' } },
    ],
  },
  {
    id: 'act_10', no: 10, group: 'mid', unlockYear: 16, groupLabel: '中期 · 守成更化', module: '礼制宗藩',
    title: '宗藩规制调整',
    briefFull: '宗室亲王食邑、入朝、置僚属之制，陛下欲有所调整。诏廷议，议定是优待宽纵，还是严加约束。',
    briefShort: '廷议宗藩规制。',
    proposerSeat: 'zongshi',
    speeches: s([
      ['sanshi', '三公', 'neutral', '宗室为国之枝叶，过宽则尾大不掉，过严则伤亲亲之恩。', '宗藩过宽尾大，过严伤恩。'],
      ['shangshuling', '尚书令', 'support', '宗藩优待耗费岁赐，约束则可减内府开支。', '约束宗藩可减岁赐。'],
      ['libu_rites', '礼部尚书', 'neutral', '宗室礼制，尊卑次序不可紊乱。', '宗室礼制尊卑不可紊。'],
      ['hubu', '户部尚书', 'support', '优待宗藩，每年禄米、赏赐支出不菲。', '宗藩禄赐支出不菲。'],
      ['libu_personnel', '吏部尚书', 'neutral', '宗藩幕僚过多，容易滋生私党。', '宗藩幕僚多易生私党。'],
      ['xingbu', '刑部尚书', 'neutral', '宗藩骄纵，地方官府不敢管束。', '宗藩骄纵，官府难管。'],
      ['bingbu', '兵部尚书', 'oppose', '若藩王私蓄部曲，日久恐生隐患。', '藩王私蓄部曲生隐患。'],
      ['gongbu', '工部尚书', 'neutral', '宗室府第营建，耗费物料人力。', '宗室府第耗工料。'],
      ['shumi_fushi', '同知枢密院事', 'oppose', '宗藩若掌地方势力，于朝廷不利。', '宗藩掌地方势不利于朝。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '宗室势大，于皇权有碍。', '宗室势大有碍皇权。'],
      ['guanfeng', '观风参议', 'neutral', '部分宗室与地方豪强往来勾连。', '宗室与豪强往来勾连。'],
    ]),
    choices: [
      { id: 'a', label: '收紧规制，限制食邑、私属、入朝频次', hint: '降低宗藩威胁，宗室好感下降', style: 'primary', effect: { authority: 3, favor: { imperial: 2, shijia: -1 }, ideologyTags: ['强中央'], note: '廷议定「收紧宗藩规制」：宗藩势抑，宗室有怨色。' } },
      { id: 'b', label: '优待宗藩，增赐禄米食邑', hint: '宗室好感上升，国库支出增加', style: 'secondary', effect: { silver: -30000, favor: { shijia: 2, imperial: -1 }, ideologyTags: ['宽宗藩'], note: '廷议定「优待宗藩」：宗室感恩，国库岁赐益重。' } },
      { id: 'c', label: '维持旧制不变', hint: '平稳无变化', style: 'secondary', effect: { ideologyTags: ['无倾向'], note: '廷议定「宗藩仍旧」：一切如旧。' } },
    ],
  },
  {
    id: 'act_11', no: 11, group: 'mid', unlockYear: 16, groupLabel: '中期 · 守成更化', module: '吏治铨选',
    title: '廷议黜陟官员',
    briefFull: '陛下欲升迁、调任、贬谪、罢免现任在职官员，可当庭发起廷议，公论此人功过，议定处置。',
    briefShort: '诏廷议，议定官员升降黜免。',
    proposerSeat: 'libu_personnel',
    speeches: s([
      ['sanshi', '三公', 'neutral', '黜陟公道，则百官信服，赏罚分明。', '黜陟公道，百官信服。'],
      ['shangshuling', '尚书令', 'support', '黜陟当庭公议，可杜绝私下请托。', '当庭公议可杜请托。'],
      ['libu_personnel', '吏部尚书', 'support', '官员考绩自有制度，当众论其功过，合乎铨选之道。', '当众论功过，合铨选道。'],
      ['hubu', '户部尚书', 'neutral', '能理钱粮者，当升；耗损库藏者，当黜。', '理财者升，耗库者黜。'],
      ['libu_rites', '礼部尚书', 'neutral', '执掌教化礼法之官，德行优先。', '礼法之官德行优先。'],
      ['xingbu', '刑部尚书', 'neutral', '掌刑狱者，枉法则必罢。', '刑官枉法必罢。'],
      ['bingbu', '兵部尚书', 'neutral', '关乎治安、守备之官，才干为重。', '守备之官才干为重。'],
      ['gongbu', '工部尚书', 'neutral', '营缮河工之官，看实务成效。', '营缮之官看实务。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '地方长吏安定一方，宜褒奖。', '安民长吏宜褒奖。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '官吏苛暴，易激民变。', '官吏苛暴易激民变。'],
      ['guanfeng', '观风参议', 'oppose', '不少官员与豪强结好，陛下明察。', '官员与豪强结好，当明察。'],
    ]),
    choices: [
      { id: 'a', label: '依陛下之意，升/贬该员', hint: '皇权提升，该官员及其交好派系好感变动', style: 'primary', effect: { authority: 3, favor: { imperial: 2, qingliu: -1 }, ideologyTags: ['强中央'], note: '廷议定「依圣意黜陟该员」：皇权伸张，朝堂侧目。' } },
      { id: 'b', label: '从众臣之论，折中处置', hint: '朝堂平稳，争议较小', style: 'secondary', effect: { favor: { qingliu: 1 }, ideologyTags: ['仁政'], note: '廷议定「从众议折中处置」：争议平息，朝堂安稳。' } },
      { id: 'c', label: '搁置，暂不处置', hint: '矛盾暂缓，问题留存', style: 'secondary', effect: { ideologyTags: ['无倾向'], note: '廷议定「搁置不议」：矛盾延后。' } },
    ],
  },
  {
    id: 'act_12', no: 12, group: 'mid', unlockYear: 16, groupLabel: '中期 · 守成更化', module: '制度改革',
    title: '裁冗官、节国用',
    briefFull: '朝中、州县闲散冗官渐多，俸禄耗损国库。陛下诏廷议，商议裁汰冗员、削减宗藩岁赐、压缩内府开支。',
    briefShort: '廷议裁冗省费之策。',
    proposerSeat: 'hubu',
    speeches: s([
      ['sanshi', '三公', 'neutral', '省冗官，节浮费，是固本理财之道，不可操之过急。', '省冗节费为理财本，勿操切。'],
      ['shangshuling', '尚书令', 'oppose', '裁官必牵动人情，容易引来怨言。', '裁官牵动人情，易生怨。'],
      ['hubu', '户部尚书', 'support', '冗官俸禄年年耗财，裁汰可省国库支出。', '裁冗可省国库支出。'],
      ['libu_personnel', '吏部尚书', 'oppose', '冗官裁撤，空缺减少，士人入仕之路变窄。', '裁冗则入仕路窄。'],
      ['libu_rites', '礼部尚书', 'neutral', '部分闲散官属，掌礼仪祭祀，不可尽裁。', '礼官不可尽裁。'],
      ['xingbu', '刑部尚书', 'oppose', '官少事繁，恐刑狱积压。', '官少事繁恐刑狱积压。'],
      ['bingbu', '兵部尚书', 'oppose', '州县巡检、治安属官不可轻裁。', '治安属官不可轻裁。'],
      ['gongbu', '工部尚书', 'oppose', '河工属官裁撤，恐贻误堤防。', '裁河工属官恐误堤防。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '边地守备属官，不宜削减。', '边地守备属官不宜削。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '京畿治安官吏，裁撤需谨慎。', '京畿治安官裁撤需慎。'],
      ['guanfeng', '观风参议', 'oppose', '不少冗官是豪强子弟恩荫所得。', '冗官多豪强子弟恩荫。'],
    ]),
    choices: [
      { id: 'a', label: '大举裁汰冗官，削减宗藩禄赐', hint: '国库结余上涨，宗室、士大夫好感下降', style: 'primary', effect: { silver: 52000, authority: 2, favor: { imperial: 1, qingliu: -1, shijia: -2 }, ideologyTags: ['强中央'], note: '廷议定「大举裁冗，削减禄赐」：国库稍充，宗室士夫怨。' } },
      { id: 'b', label: '小幅精简，只裁极闲散之官', hint: '节流有限，阻力较小', style: 'secondary', effect: { silver: 18000, ideologyTags: ['无倾向'], note: '廷议定「小幅精简」：节流有限，朝野无惊。' } },
      { id: 'c', label: '不裁冗官，维持原样', hint: '支出照旧', style: 'secondary', effect: { ideologyTags: ['无倾向'], note: '廷议定「不裁冗官」：支出如旧。' } },
    ],
  },

  // ==================== 晚期解锁（36–50年）====================
  {
    id: 'act_13', no: 13, group: 'late', unlockYear: 36, groupLabel: '晚期 · 定制垂范', module: '礼制宗藩',
    title: '东宫官属、太子教习廷推',
    briefFull: '太子教习、东宫詹事、侍读等官缺，关乎国本教养。陛下发起廷议，公推东宫僚属，择儒臣教导储君。',
    briefShort: '廷推东宫官属，择太子教习。',
    proposerSeat: 'libu_rites',
    speeches: s([
      ['sanshi', '三公', 'support', '东宫官属，须德高望重、学识醇厚之人，为天下根本。', '东宫属官须德高学醇。'],
      ['shangshuling', '尚书令', 'neutral', '东宫属臣，将来多为新朝重臣，不可草率。', '东宫属臣关系新朝，不可草率。'],
      ['libu_rites', '礼部尚书', 'support', '以儒道教化储君，礼教为先。', '以儒教化储君，礼教为先。'],
      ['libu_personnel', '吏部尚书', 'neutral', '东宫僚属，德行重于才干。', '东宫僚属德行重于才。'],
      ['hubu', '户部尚书', 'neutral', '东宫用度固定，人选变动不怎么耗财。', '东宫用度固定，所费不多。'],
      ['xingbu', '刑部尚书', 'neutral', '教储君明法度，知刑律轻重。', '教储君明法度。'],
      ['bingbu', '兵部尚书', 'neutral', '储君亦须知边备、安民之道。', '储君须知边备安民。'],
      ['gongbu', '工部尚书', 'neutral', '可令其知晓水利营造，民生疾苦。', '使储君知水利民艰。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '储君通晓军政，利于日后承平。', '储君通军政利承平。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '东宫近臣，需心性忠谨。', '东宫近臣须忠谨。'],
      ['guanfeng', '观风参议', 'oppose', '各方势力争相举荐子弟入东宫，意在攀附国本。', '各方争荐子弟攀附国本。'],
    ]),
    choices: [
      { id: 'a', label: '选老成儒臣，崇文守礼', hint: '士林好感大涨，储君教化提升', style: 'primary', effect: { favor: { qingliu: 3, shijia: 2 }, ideologyTags: ['崇文'], note: '廷议定「择老成儒臣为东宫师」：士林称善，储教日新。' } },
      { id: 'b', label: '选干练务实之臣，兼顾民政军政', hint: '均衡稳妥', style: 'secondary', effect: { favor: { qingliu: 1 }, ideologyTags: ['无倾向'], note: '廷议定「择务实之臣教导」：兼顾军政民政，稳妥均衡。' } },
      { id: 'c', label: '陛下直接指定亲信', hint: '皇权提升，朝臣疑虑加深', style: 'danger', effect: { authority: 3, favor: { imperial: 2, qingliu: -2, shijia: -2 }, ideologyTags: ['强中央'], note: '廷议定「圣意亲定东宫官」：皇权伸张，朝臣疑虑。' } },
    ],
  },
  {
    id: 'act_14', no: 14, group: 'late', unlockYear: 36, groupLabel: '晚期 · 定制垂范', module: '礼制宗藩',
    title: '外戚恩荫、后宫礼制改制',
    briefFull: '外戚恩荫授官、后宫典制，陛下欲定新规。廷议商议，是限制外戚恩荫，还是维持旧例优待。',
    briefShort: '廷议后宫礼制、外戚恩荫新规。',
    proposerSeat: 'libu_rites',
    speeches: s([
      ['sanshi', '三公', 'oppose', '外戚恩荫最易滋生祸患，宜有节制。', '外戚恩荫易生祸，宜有节。'],
      ['shangshuling', '尚书令', 'neutral', '外戚恩泽，是旧朝常例，骤然裁抑，有伤宫闱体面。', '骤抑外戚伤宫闱体面。'],
      ['libu_rites', '礼部尚书', 'neutral', '后宫尊卑仪制，需合乎礼法。', '后宫仪制须合礼法。'],
      ['libu_personnel', '吏部尚书', 'oppose', '恩荫过滥，挤占寒门入仕之途。', '恩荫滥则寒门路窄。'],
      ['hubu', '户部尚书', 'neutral', '外戚封赏、禄米，消耗国库。', '外戚禄赏耗国库。'],
      ['xingbu', '刑部尚书', 'neutral', '外戚恃宠横行，地方官府难以管束。', '外戚恃宠，官府难管。'],
      ['bingbu', '兵部尚书', 'oppose', '外戚若掌武职，隐患极大。', '外戚掌武职隐患大。'],
      ['gongbu', '工部尚书', 'neutral', '外戚府第营建，耗费工料。', '外戚府第耗工料。'],
      ['shumi_fushi', '同知枢密院事', 'oppose', '外戚不可预军政。', '外戚不可预军政。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '外戚势盛，容易动摇朝堂平衡。', '外戚势盛动朝局。'],
      ['guanfeng', '观风参议', 'neutral', '外戚常和地方豪强互通声气。', '外戚与豪强互通声气。'],
    ]),
    choices: [
      { id: 'a', label: '严限外戚恩荫，不许掌实职', hint: '抑制外戚，寒门士子好感上升，外戚势力不满', style: 'primary', effect: { authority: 2, favor: { qingliu: 2 }, ideologyTags: ['强中央'], note: '廷议定「严限外戚恩荫」：寒门称善，外戚怼望。' } },
      { id: 'b', label: '小幅约束，保留常规恩荫', hint: '折中稳妥', style: 'secondary', effect: { ideologyTags: ['仁政'], note: '廷议定「小幅约束恩荫」：折中稳妥，宫闱无伤。' } },
      { id: 'c', label: '照旧优待，不加限制', hint: '外戚好感上升，埋下隐患', style: 'danger', effect: { favor: { shijia: 1, haoqiang: 1 }, ideologyTags: ['宽宗藩'], note: '廷议定「外戚仍旧优待」：宫闱悦，而隐患潜滋。' } },
    ],
  },
  {
    id: 'act_15', no: 15, group: 'late', unlockYear: 36, groupLabel: '晚期 · 定制垂范', module: '制度改革',
    title: '科举改制',
    briefFull: '陛下欲更定科举之制，增减考试科目、限制恩荫、扩招或是缩减取士名额，下诏廷议。',
    briefShort: '廷议科举改制之法。',
    proposerSeat: 'libu_rites',
    speeches: s([
      ['sanshi', '三公', 'neutral', '科举取士，为国选材，改制当慎，不可轻易更张。', '科举改制当慎。'],
      ['shangshuling', '尚书令', 'oppose', '科举牵动天下士子，新法一变，士林议论纷起。', '科举新法一变，士林议论。'],
      ['libu_rites', '礼部尚书', 'support', '科举归臣部主持，经义、策论之制，关乎文风。', '经义策论关乎文风。'],
      ['libu_personnel', '吏部尚书', 'neutral', '取士多则官吏储备充足，取士少则仕途拥挤。', '取士多则官储足。'],
      ['hubu', '户部尚书', 'oppose', '扩招士子，后续俸禄支出随之增加。', '扩招则俸禄支出增。'],
      ['xingbu', '刑部尚书', 'neutral', '科举公平，则天下人信服国法。', '科场公则民信国法。'],
      ['bingbu', '兵部尚书', 'neutral', '科场可增边防时务策，知边事。', '可增边防时务策。'],
      ['gongbu', '工部尚书', 'neutral', '可增设工程、水利相关时务考题。', '可增工程水利考题。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '士子通晓军政，是朝廷之福。', '士子通军政为朝廷福。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '天下士子之心，系于科举公道。', '士子之心系科场公道。'],
      ['guanfeng', '观风参议', 'oppose', '豪强子弟有家学资源，科举改制往往利于大族。', '改制常利于大族子弟。'],
    ]),
    choices: [
      { id: 'a', label: '扩招、限制恩荫，重策论实务', hint: '寒门好感上升，大族不满', style: 'primary', effect: { favor: { qingliu: 2, haoqiang: -2, shijia: -2 }, ideologyTags: ['崇文', '强中央'], note: '廷议定「扩招限荫，重策论」：寒门得进，大族不悦。' } },
      { id: 'b', label: '小幅调整科目，名额不变', hint: '文风微调，局势平稳', style: 'secondary', effect: { favor: { qingliu: 1 }, ideologyTags: ['崇文'], note: '廷议定「小幅调整科目」：文风微调，局势平稳。' } },
      { id: 'c', label: '缩招，从严取士', hint: '官员晋升放缓，国库压力减轻', style: 'secondary', effect: { silver: 24000, favor: { shijia: 1 }, ideologyTags: ['强中央'], note: '廷议定「缩招从严取士」：仕途稍清，国库少费。' } },
    ],
  },
  {
    id: 'act_16', no: 16, group: 'late', unlockYear: 36, groupLabel: '晚期 · 定制垂范', module: '制度改革',
    title: '巡察制度改革',
    briefFull: '观风巡察、地方勘核之制，陛下欲调整。廷议议定：强化巡察权，或是削弱巡察，减少对地方的干涉。',
    briefShort: '廷议巡察制度改革。',
    proposerSeat: 'guanfeng',
    speeches: s([
      ['sanshi', '三公', 'neutral', '巡察是朝廷耳目，权太重则扰地方，权太轻则奸弊难察。', '巡察权重扰民、轻则难察。'],
      ['shangshuling', '尚书令', 'support', '巡察使臣往来州县，督察官吏，是制衡之道。', '巡察州县为制衡道。'],
      ['libu_personnel', '吏部尚书', 'support', '巡察可核查地方官吏考绩。', '巡察可核地方考绩。'],
      ['hubu', '户部尚书', 'support', '巡察可清查钱粮隐匿、瞒报。', '巡察可查钱粮隐匿。'],
      ['libu_rites', '礼部尚书', 'neutral', '巡察亦可督导地方教化、礼俗。', '巡察可督导教化礼俗。'],
      ['xingbu', '刑部尚书', 'support', '巡察能查地方冤狱、贪赃。', '巡察能查冤狱贪赃。'],
      ['bingbu', '兵部尚书', 'neutral', '巡察可察地方武备、治安虚实。', '巡察可察武备治安。'],
      ['gongbu', '工部尚书', 'neutral', '巡察核查河工、营造款项有无贪弊。', '巡察可核河工款项。'],
      ['shumi_fushi', '同知枢密院事', 'support', '巡察可洞悉地方隐秘动向。', '巡察洞悉地方动向。'],
      ['dianqiansi', '殿前司都指挥使', 'oppose', '巡察使臣权力过重，亦有专断之弊。', '巡察权过重亦专断。'],
      ['guanfeng', '观风参议', 'oppose', '豪强最忌巡察使臣清查田亩私弊。', '豪强最忌巡察查田。'],
    ]),
    choices: [
      { id: 'a', label: '强化巡察权限，增加巡察频次', hint: '中央控制力大涨，豪强、地方官吏抵触', style: 'primary', effect: { authority: 3, favor: { imperial: 2, haoqiang: -2, shijia: -1 }, ideologyTags: ['强中央'], note: '廷议定「强化巡察」：朝廷耳目益广，豪强地方侧目。' } },
      { id: 'b', label: '维持巡察旧制', hint: '一切照旧', style: 'secondary', effect: { ideologyTags: ['无倾向'], note: '廷议定「巡察仍旧」：一切照旧。' } },
      { id: 'c', label: '削减巡察权责，减少出巡', hint: '地方压力减轻，中央耳目弱化', style: 'secondary', effect: { morale: 1, authority: -2, favor: { haoqiang: 2 }, ideologyTags: ['仁政'], note: '廷议定「削减巡察」：地方少扰，朝廷耳目稍弱。' } },
    ],
  },
  {
    id: 'act_17', no: 17, group: 'late', unlockYear: 36, groupLabel: '晚期 · 定制垂范', module: '制度改革',
    title: '封驳权规制大议',
    briefFull: '枢密使得封驳军机出师之令；行政诏敕由门下侍中审署封驳。陛下诏廷议，公论是否约束枢密封驳之权，厘定边界。',
    briefShort: '廷议枢密封驳权限规制。',
    proposerSeat: 'shangshuling',
    speeches: s([
      ['sanshi', '三公', 'neutral', '封驳，本是防君王独断之过，不可尽废，亦不可过重。', '封驳防独断，不可废亦不可重。'],
      ['shangshuling', '尚书令', 'oppose', '封驳为中枢制衡之制，骤然削夺，动摇旧例。', '骤夺封驳动摇旧例。'],
      ['libu_personnel', '吏部尚书', 'neutral', '若无封驳，诏令一出，难有纠偏。', '无封驳则难纠偏。'],
      ['hubu', '户部尚书', 'neutral', '财赋诏令属行政，当由门下审署，不在枢密封驳之列。', '财赋行政归门下审署。'],
      ['libu_rites', '礼部尚书', 'neutral', '礼制诏令属行政，当由门下审署，不在枢密封驳之列。', '礼制行政归门下审署。'],
      ['xingbu', '刑部尚书', 'neutral', '刑狱诏令属行政，当由门下审署，不在枢密封驳之列。', '刑狱行政归门下审署。'],
      ['bingbu', '兵部尚书', 'neutral', '边事出师之令，枢密最知利弊，封驳军令有其道理。', '边事军令枢密知利弊。'],
      ['gongbu', '工部尚书', 'neutral', '河工营造之令属行政，当由门下审署，不在枢密封驳之列。', '营造行政归门下审署。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '封驳是臣本分，为社稷考量，非敢抗旨。', '封驳为本分，非敢抗旨。'],
      ['dianqiansi', '殿前司都指挥使', 'support', '封驳权太重，皇权受制。', '封驳太重则皇权受制。'],
      ['guanfeng', '观风参议', 'support', '封驳若无约束，权臣可借之阻君上政令。', '封驳无束，权臣可阻政令。'],
    ]),
    choices: [
      { id: 'a', label: '约束枢密封驳权，限定可封驳范围', hint: '皇权提升，枢密院派系好感下降；此后唯倾巢/亲定大规模出征可封驳', style: 'primary', effect: { authority: 4, shumishiVetoBias: -8, restrictShumishiVeto: true, favor: { imperial: 2, xungui: -3 }, ideologyTags: ['强中央'], note: '廷议定「约束枢密封驳」：皇权伸张，枢府封驳之权仅限大举，余事不得阻挠。' } },
      { id: 'b', label: '维持原有封驳旧制', hint: '制衡稳定，皇权受限', style: 'secondary', effect: { shumishiVetoBias: 0, restrictShumishiVeto: false, ideologyTags: ['无倾向'], note: '廷议定「封驳仍旧」：中枢制衡如故。' } },
      { id: 'c', label: '扩大枢密封驳权责', hint: '中枢话语权提升，皇权进一步受限；封驳愈频', style: 'danger', effect: { authority: -3, shumishiVetoBias: 8, restrictShumishiVeto: false, favor: { xungui: 2, qingliu: 1 }, ideologyTags: ['仁政'], note: '廷议定「扩大封驳权」：枢府权重，凡军令皆可封还，皇权稍损。' } },
    ],
  },
  {
    id: 'act_18', no: 18, group: 'late', unlockYear: 36, groupLabel: '晚期 · 定制垂范', module: '吏治铨选',
    title: '重臣升黜廷议',
    briefFull: '朝中宰辅、二品重臣，功过难定，陛下召集群臣公廷论罪论功，商议升迁、罢相、追责。',
    briefShort: '廷议重臣功过，定升黜。',
    proposerSeat: 'shangshuling',
    speeches: s([
      ['sanshi', '三公', 'neutral', '重臣系国之支柱，处置宜审慎，不可凭一时喜怒。', '重臣处置宜审，勿凭喜怒。'],
      ['shangshuling', '尚书令', 'support', '重臣进退，牵动朝堂格局，众议宜公允。', '重臣进退，众议宜公允。'],
      ['libu_personnel', '吏部尚书', 'neutral', '宰辅考绩，关乎朝堂风气。', '宰辅考绩关朝风。'],
      ['hubu', '户部尚书', 'neutral', '重臣掌财赋国策，功过看国库民生得失。', '功过看国库民生。'],
      ['libu_rites', '礼部尚书', 'neutral', '重臣表率士林，德行声望为重。', '重臣德望为重。'],
      ['xingbu', '刑部尚书', 'neutral', '重臣若有贪赃枉法，国法不可徇。', '重臣枉法国法不徇。'],
      ['bingbu', '兵部尚书', 'neutral', '重臣主军政，边事成败为凭。', '主军政者以边事为凭。'],
      ['gongbu', '工部尚书', 'neutral', '主持大工程的重臣，看实务成效。', '工程重臣看实务。'],
      ['shumi_fushi', '同知枢密院事', 'neutral', '枢府重臣，边务成败是根本。', '枢府重臣看边务。'],
      ['dianqiansi', '殿前司都指挥使', 'neutral', '重臣若结党，隐患甚大。', '重臣结党隐患大。'],
      ['guanfeng', '观风参议', 'neutral', '重臣多与豪强、地方大族互通声息。', '重臣与豪强大族通声息。'],
    ]),
    choices: [
      { id: 'a', label: '依陛下之意，重处/拔擢', hint: '皇权上升，朝堂派系震动', style: 'primary', effect: { authority: 4, favor: { imperial: 2, qingliu: -2, shijia: -2 }, ideologyTags: ['强中央'], note: '廷议定「依圣意升黜重臣」：皇权上升，朝堂震动。' } },
      { id: 'b', label: '从众臣合议，折中处置', hint: '争议缓和', style: 'secondary', effect: { favor: { qingliu: 1 }, ideologyTags: ['仁政'], note: '廷议定「从众议折中」：争议缓和，朝局稍安。' } },
      { id: 'c', label: '搁置不议，留待后日', hint: '矛盾延后', style: 'secondary', effect: { ideologyTags: ['无倾向'], note: '廷议定「重臣事搁置」：矛盾延后。' } },
    ],
  },
];

/** 按 id 取主动廷议事件 */
export function getActiveDebateEvent(id: string): ActiveDebateDef | undefined {
  return ACTIVE_DEBATE_EVENTS.find((e) => e.id === id);
}
