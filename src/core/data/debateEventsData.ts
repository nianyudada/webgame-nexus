/** 自动生成：廷议事件总稿 200 条（源：御衡_廷议事件总稿200条.docx，勿手改） */
export interface RawSpeech { seat: string; seatLabel: string; stance: string; full: string; short: string }
export interface RawChoice { id: string; label: string; hint: string; style: string; effect: Record<string, unknown> }
export interface RawEvent { id: string; no: number; orig: string; unlockYear: number; batch: number; category: string; title: string; briefFull: string; briefShort: string; proposerSeat: string; inner: boolean; anchor: string; anchorDaoIds: string[]; speeches: RawSpeech[]; choices: RawChoice[] }
export const RAW_DEBATE_EVENTS: RawEvent[] = [
{
  id:"evt_001",no:1,orig:"01",unlockYear:1,batch:1,
  category:"边事军政",title:"北狄求互市，请岁币",briefFull:"北狄遣使入朝，北狄自有疆土，愿罢兵休战、开通互市，同时向朝廷索求岁币，朝堂就此商议对策。",briefShort:"北狄遣使，愿停战通商，索求岁币。",
  proposerSeat:"shangshuling",inner:false,anchor:"朔方道 · 定朔府·镇戎军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"若许互市、赐予岁币，可息北境干戈，省连年用兵之饷，安稳边陲。",short:"息兵省饷，许互市安边。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"oppose",full:"北狄心性难测，盟约不足凭信，不宜轻易议和，当整饬兵马，严阵以待。",short:"北狄难信，宜整兵备战。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"oppose",full:"通商之议可纳，但岁币不可轻予；边防武备一刻不可松懈，以策万全。",short:"通商而不轻易予币，边备不松。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"接待外使、定立盟约，礼典规制需审慎拟定，不可失大国体面。",short:"外使盟约，礼典不可轻忽。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"当谨守京畿重地，严加戒备，提防对方假借和谈之名，行偷袭之事。",short:"谨守京畿，防其诈和偷袭。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"边境互市可通商惠民，利于沿路商贾生业，管束宜宽，不必苛责。",short:"通商利于边境商贸，宜宽其约束。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"和战皆关乎国本，当徐徐图之，毋急决断",short:"和战事关国本，不可仓促决断"}
  ],choices:[
    {id:"a",label:"许互市，予岁币",hint:"因势利导，影响有限",style:"primary",effect:{"note": "廷议定「许互市，予岁币」：因势利导，影响有限。"}},
    {id:"b",label:"拒和，增兵戍边",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「拒和，增兵戍边」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"c",label:"通商，不予岁币，加固边防",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「通商，不予岁币，加固边防」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_002",no:2,orig:"02",unlockYear:1,batch:1,
  category:"边事军政",title:"西戎入贡，请开边关互市",briefFull:"西戎遣使入朝向本朝纳贡，西戎居于域外，自有疆土，使臣奏请开放边关互市，互通有无，朝堂商议可否应允。",briefShort:"西戎入贡，请开边关互市。",
  proposerSeat:"shangshuling",inner:false,anchor:"瀚宁道 · 靖瀚府",anchorDaoIds:["hanning"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"西戎远来朝贡，许开互市可怀柔远人，安定西疆。",short:"怀柔远人，开市安西疆。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"oppose",full:"西戎虽称臣入贡，戎人狡诈难测，开市之后需重兵戍守边关，不可松懈。",short:"西戎难测，开市亦需重兵戍边。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"support",full:"可许通商互市，划定关市范围，订立规约，严禁私越边关。",short:"准许通商，划定关市，严立规约。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"贡使朝见、赏赐答礼，需依蕃邦礼制，区分等差。",short:"贡使礼数，当依蕃邦典制。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"西疆增防需统筹调度，严防借通商之名窥探虚实。",short:"谨防借通商窥探边防虚实。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"support",full:"边关互市利于沿路商贾，能增地方货利，宜准其请求。",short:"通商利商贾，可准其所请。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"怀柔远人贵在长久，不可图一时之利",short:"怀远贵在长久，勿贪近利"}
  ],choices:[
    {id:"a",label:"应允开市，优待贡使",hint:"因势利导，影响有限",style:"primary",effect:{"note": "廷议定「应允开市，优待贡使」：因势利导，影响有限。"}},
    {id:"b",label:"回绝请求，闭关守御",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"xirong": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「回绝请求，闭关守御」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"有限开市，立约设限",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"xirong": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「有限开市，立约设限」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_003",no:3,orig:"03",unlockYear:1,batch:1,
  category:"边事军政",title:"边将请募乡勇，自筹粮饷",briefFull:"经略使上奏，提议于边境就地征募乡勇守御，粮草物资由当地自行筹措供给。",briefShort:"经略使请募乡勇戍边，粮草地方自筹。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 / 瀚宁道 · 定朔府、威远军",anchorDaoIds:["shuofang", "hanning"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"乡勇久居本土，熟稔山川地形，遇有警情可即刻响应，应急之用甚便。",short:"乡勇熟地利，应急可用。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"粮草由地方自筹，极易催生苛捐杂税，官吏借机盘剥，苦害百姓。",short:"自筹易生苛捐，盘剥百姓。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"此策可择地试行，同时令御史中丞安排属官稽查钱粮出入，杜绝贪私。",short:"可试点，御史核查钱粮。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"粮饷自有国库调度，地方自筹，赋税簿籍难以管控。",short:"粮饷归国库，地方自筹难管控。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"乡勇员额必须严加管控，不可无限制扩编，谨防地方私兵日渐坐大。",short:"严控员额，谨防私兵坐大。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"就地筹粮，负担终究落在乡族身上，于民不利，此议应当驳回。",short:"加重乡族负担，宜驳回。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"募兵筹饷，最忌法度崩坏，需慎之又慎",short:"法度为重，不可轻易放宽"}
  ],choices:[
    {id:"a",label:"准奏施行",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「准奏施行」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"驳回此议",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「驳回此议」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"小范围试点，御史监察",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「小范围试点，御史监察」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_004",no:4,orig:"04",unlockYear:1,batch:1,
  category:"边事军政",title:"枢密请撤边地监军",briefFull:"枢密使上书，称边地监军常掣肘将帅用兵，贻误战机，请求裁撤边地监军之职。",briefShort:"枢密使上书，请裁撤边地监军。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 定朔府·镇戎军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"撤去监军，将帅方能临机决断，不受牵制，用兵方可灵活。",short:"去监军，将帅可临机自主。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"不必裁撤监军，限定其权责，只核查钱粮、军纪，不得干预战场战事谋划。",short:"不撤监军，只核钱粮军纪，不预战事。"},
    {seat:"zhongshuling",seatLabel:"中书令、御史中丞",stance:"oppose",full:"将帅掌兵，监军监责，二者相互制衡，乃是旧制，缺一不可。",short:"将帅监军相制，旧制不可废。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"oppose",full:"军中制衡之法，维系百年，轻易改动恐生变数。",short:"军制相衡，改动易生变故。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"朝堂贵在多方制衡，不可让一人独掌重兵，生出隐患。",short:"需多方制衡，忌独掌重兵。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"旧制行之已久，边境赖以安定，不宜轻易改动。",short:"旧制久安，不宜轻动。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"制衡之道，是祖宗安邦之法，不宜轻废",short:"制衡为安邦之本，慎改"}
  ],choices:[
    {id:"a",label:"撤去边地监军",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「撤去边地监军」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"保留监军旧制",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「保留监军旧制」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"限定监军权责",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「限定监军权责」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_005",no:5,orig:"06",unlockYear:1,batch:1,
  category:"边事军政",title:"南蛮山居部族，请求安置",briefFull:"境内南蛮山居部族，因灾乱避祸，请求归附安置。南蛮散居于本朝深山，无固定疆土。",briefShort:"境内南蛮部族避祸求归附，请示安置之策。",
  proposerSeat:"shangshuling",inner:false,anchor:"泰宁道 · 丰靖府·昌宁县",anchorDaoIds:["taining"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"support",full:"准许其落籍定居，分给田土，劝其农耕，化为编户。",short:"就地落籍，劝农耕垦。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"部族习性殊异，应当分隔安置，严加管束，防止私下串联生变。",short:"分置隔离，防其串联生变。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"分散安置于周边州县，逐一登记造册，方便管控。",short:"分散安置，登记造册。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"归化部族，需拟定教化之礼，慢慢训导。",short:"渐施教化，导以礼俗。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"部族之人不得进入京畿范围，避免滋生变数。",short:"部族之人不得入京畿。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"部族入境开垦，会侵占本土百姓田产生计，应当遣返回山。",short:"恐夺本土田产，宜遣返回山。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"招抚归化，重在恩德，不可一味强压",short:"招抚以德，勿专任威压"}
  ],choices:[
    {id:"a",label:"接纳安置，编入户籍",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「接纳安置，编入户籍」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"遣返回山",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「遣返回山」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"分散安置，定期核验",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「分散安置，定期核验」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_006",no:6,orig:"07",unlockYear:1,batch:1,
  category:"边事军政",title:"同知枢密提议清核边军兵籍",briefFull:"边军长期存在虚列兵额、吃空饷的积弊，同知枢密院事提议全面清查兵籍。",briefShort:"同知枢密请清核边军兵籍，革除空饷积弊。",
  proposerSeat:"shumi_fushi",inner:false,anchor:"朔方道 + 瀚宁道 · 定朔府、靖瀚府两处边军",anchorDaoIds:["shuofang", "hanning"],
  speeches:[
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"由文臣主持清查，剔除空额，整顿军中贪腐积弊。",short:"文臣主查，清汰空额积弊。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"清查手段若是操之过急，容易惊扰军心，引发动荡。",short:"清查过急，恐动摇军心。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"oppose",full:"兵籍关乎军务，清查需有章法，不可仓促行事。",short:"核查兵籍，章法为先。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"贪冒军饷触犯律法，应当全力支持，依律纠查。",short:"贪冒当查，全力支持。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京师禁军同步自查，以示公允，不偏不倚。",short:"禁军同步自检，以示公允。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"清查牵动地方，扰及乡闾，暂缓为宜。",short:"扰动乡闾，暂缓为宜。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"革除积弊固然是好事，切忌操切生乱",short:"除弊宜缓，勿激生变乱"}
  ],choices:[
    {id:"a",label:"全力清查整治",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「全力清查整治」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"暂缓整顿",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓整顿」：因势利导，影响有限。"}},
    {id:"c",label:"御史联合提举皇城司暗访核查",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「御史联合提举皇城司暗访核查」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_007",no:7,orig:"26",unlockYear:1,batch:1,
  category:"边事军政",title:"边地请开马市，以茶易马",briefFull:"边镇将帅上奏，请求开设茶马互市，以内地茶叶换取蕃地战马，充实军马储备。",briefShort:"边镇请开茶马互市，以茶换马。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 镇戎军·安边堡",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"茶马互市易得良马，充实骑兵，利于边防。",short:"易得良马，强边骑兵。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"需划定互市地点，派驻官吏监管，严防兵器、铁器流入蕃部。",short:"设官监管，禁铁器外流。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"茶叶为官府专卖，大规模开市会牵动茶利收入。",short:"牵动官茶专卖之利。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"战马是军国重资，稳定马源可缓牧马监压力。",short:"稳定马源，减牧监压力。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"与蕃部通商，当定下往来礼规。",short:"通商先定往来礼规。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"互市兴盛，边境百姓可获生计。",short:"通商惠及边民。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"茶马固是良策，贵在管束有度，不启隐患",short:"策虽有益，管束不可松弛"}
  ],choices:[
    {id:"a",label:"准奏开设茶马市",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「准奏开设茶马市」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"驳回，维持官牧采买",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「驳回，维持官牧采买」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"限时开市，禁铁器外流",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「限时开市，禁铁器外流」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_008",no:8,orig:"27",unlockYear:1,batch:1,
  category:"边事军政",title:"禁军久居京畿，提议轮戍边州",briefFull:"兵部尚书上奏，京师禁军久不历战，军备松弛，提议禁军分批轮戍边地，习练边防。",briefShort:"兵部请禁军轮戍边州，习练战事。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 镇戎军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"禁军久安则怠，轮戍可以熟习战阵，不忘武备。",short:"久安易怠，轮戍以练武备。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"禁军护卫宫城，轮戍会削弱京师守备力量。",short:"轮戍削弱京畿防卫。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"oppose",full:"轮戍可行，但轮换周期不宜过长，避免军心离散。",short:"可行，轮换周期宜短。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"轮戍沿途粮饷、转运开销大增，国库负担加重。",short:"转运粮饷耗费甚巨。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"可择部分精锐轮戍，老弱留守京师。",short:"精锐出戍，老弱守京。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"军士常年离家，久戍容易滋生逃兵。",short:"久戍易生逃卒。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"居安思危是常理，亦不可轻撤根本之防",short:"不忘武备，勿轻动摇根本"}
  ],choices:[
    {id:"a",label:"推行禁军轮戍",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「推行禁军轮戍」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"驳回，只在京操练",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「驳回，只在京操练」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"拣选精锐分批轮换",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「拣选精锐分批轮换」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_009",no:9,orig:"30",unlockYear:1,batch:1,
  category:"边事军政",title:"驿传荒废，兵部请增驿卒、修驿路",briefFull:"各地驿馆残破，驿马损耗，兵部奏请增置驿卒，修整全国驿路，保障军情传递。",briefShort:"驿馆驿路残破，兵部请增驿卒修路。",
  proposerSeat:"bingbu",inner:false,anchor:"跨道 · 京畿道—朔方道驿路",anchorDaoIds:["jingji", "shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"驿传是军情文报命脉，阻滞则消息迟误。",short:"驿传通军情，不可迟滞。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"修路建馆，征调民夫，耗资费力。",short:"修路征夫，耗费浩大。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"常年供养驿卒驿马，持续消耗钱粮。",short:"养驿人马，常年耗财。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"要严查驿官借驿传盘剥过往行旅。",short:"严防驿官盘剥商旅。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"军情驿道优先修缮，普通州县驿道暂缓。",short:"先修军情要道。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"驿役摊派地方，容易加重乡里负担。",short:"驿役摊派，苦累乡邻。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"驿传为国之血脉，兴役宜避农时",short:"驿传为重，兴工避农忙"}
  ],choices:[
    {id:"a",label:"全面修缮驿传",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「全面修缮驿传」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"仅优先整修军情要道",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「仅优先整修军情要道」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"暂缓兴修，精简驿卒",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓兴修，精简驿卒」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_010",no:10,orig:"E01",unlockYear:1,batch:1,
  category:"边事军政",title:"北狄游骑越境劫掠",briefFull:"北狄小股游骑越境劫掠边村，杀伤民户，边将请旨处置。",briefShort:"北狄游骑越境劫掠，边将请旨处置。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 定朔府·镇戎军（安边堡以北村舍）",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"游骑只是试探，当以轻骑逐之，示以武威。",short:"游骑试探，当以轻骑逐之。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"oppose",full:"边衅初起，不宜大动干戈，先抚恤被掠民户。",short:"边衅初起，先抚被掠民户。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"增斥候、修烽燧，先固边备，再议征讨。",short:"增斥候、修烽燧，先固边备。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"可遣使责问其王庭，先礼后兵。",short:"遣使责问王庭，先礼后兵。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京畿戒严，防其乘势深入。",short:"京畿戒严，防其深入。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"边村民户已流散，久则生内乱。",short:"边民流散，久必生乱。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"新君初立，兵事宜慎，勿轻启大衅",short:"新君初立，兵事宜慎"}
  ],choices:[
    {id:"a",label:"出兵逐剿",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「出兵逐剿」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"遣使责问，增修边备",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「遣使责问，增修边备」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"抚恤边民，暂不追究",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「抚恤边民，暂不追究」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}}
  ]},
{
  id:"evt_011",no:11,orig:"E02",unlockYear:1,batch:1,
  category:"边事军政",title:"边堡粮道屡遭截掠",briefFull:"边堡粮道屡被劫掠，转运不继，请增护卫。",briefShort:"边堡粮道屡被劫掠，请增护卫。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 定朔府—镇戎军粮道",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"粮道为军之血脉，当设巡道兵。",short:"粮道为血脉，当设巡道兵。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"增护卫又增开支，须核减别项。",short:"增护卫又增开支，须核减别项。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"改道近堡，缩短粮程，减其可劫之处。",short:"改道近堡，缩短粮程。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"征夫护粮，苦累边民。",short:"征夫护粮，苦累边民。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"粮道不靖，则边堡难守",short:"粮道不靖，边堡难守"}
  ],choices:[
    {id:"a",label:"增设护粮兵",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「增设护粮兵」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"改移粮道，就近转运",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「改移粮道，就近转运」：因势利导，影响有限。"}},
    {id:"c",label:"令边堡就近屯田自给",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「令边堡就近屯田自给」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_012",no:12,orig:"E03",unlockYear:1,batch:1,
  category:"边事军政",title:"新附堡寨请赐军号",briefFull:"新筑数堡，请赐军号、颁印信，以正名分。",briefShort:"新筑数堡，请赐军号、颁印信。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 安朔军、怀朔军诸堡",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"堡寨有名有印，方成军制。",short:"有印有名，方成军制。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"军号颁赐须依制度，不可滥予。",short:"军号颁赐，须依制度。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"新堡粮饷须编入常额。",short:"新堡粮饷，编入常额。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"新堡当归枢密节制，不入私门。",short:"新堡当归枢密节制。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"名正，则军心定",short:"名正，则军心定"}
  ],choices:[
    {id:"a",label:"依制赐号颁印",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「依制赐号颁印」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"暂缓，待堡寨稳固",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓，待堡寨稳固」：因势利导，影响有限。"}},
    {id:"c",label:"赐号并划归枢密直辖",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「赐号并划归枢密直辖」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_013",no:13,orig:"E35",unlockYear:1,batch:1,
  category:"边事军政",title:"军屯之议",briefFull:"边地旷土，请募军民屯田。",briefShort:"边地旷土，请募军民屯田。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 镇戎军、安朔军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"边地屯田，可省转输。",short:"边地屯田，可省转输。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"屯田须给牛种，费先出。",short:"屯田须给牛种。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"屯兵且耕且守，边费可减半。",short:"且耕且守，边费可减半。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京畿禁军亦可分屯近畿",short:"京畿禁军亦可分屯"}
  ],choices:[
    {id:"a",label:"大兴军屯，且耕且守",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「大兴军屯，且耕且守」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"只屯近边，不涉远塞",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只屯近边，不涉远塞」：因势利导，影响有限。"}},
    {id:"c",label:"募民屯田，军不预农",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「募民屯田，军不预农」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}}
  ]},
{
  id:"evt_014",no:14,orig:"E36",unlockYear:1,batch:1,
  category:"边事军政",title:"天子巡边",briefFull:"边衅初起，天子欲亲巡边镇。",briefShort:"边衅初起，天子欲亲巡边镇。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 定朔府",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"陛下亲巡，可振边军之气。",short:"亲巡可振边军之气。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"巡边须禁军扈从，京师空虚可虑。",short:"巡边则京师空虚可虑。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"巡幸之费，恐扰沿途州县。",short:"巡幸之费，恐扰州县。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"天子守国，不轻出",short:"天子守国，不轻出"}
  ],choices:[
    {id:"a",label:"亲巡边镇，劳军振威",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「亲巡边镇，劳军振威」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"遣使劳军，不亲出",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「遣使劳军，不亲出」：因势利导，影响有限。"}},
    {id:"c",label:"巡视京畿，示不忘武备",hint:"库银有耗、民心稍升、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -32800, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1, "xungui": 1.4}, "dao": {"troops": 420, "armyMorale": 2.1}, "frontier": {"beidi": {"pressure": -4.2}}, "note": "廷议定「巡视京畿，示不忘武备」：库银有耗、民心稍升、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_015",no:15,orig:"E41",unlockYear:1,batch:1,
  category:"边事军政",title:"修驰道驿路",briefFull:"驿路失修，诏书迟滞，请修驰道。",briefShort:"驿路失修，诏书迟滞，请修驰道。",
  proposerSeat:"gongbu",inner:false,anchor:"京畿道 · 临州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"驰道不修，诏令不能旦夕达。",short:"驰道不修，诏令不能旦夕达。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"驿马不足，急报难通。",short:"驿马不足，急报难通。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"修路之费，须议所出",short:"修路之费，须议所出"}
  ],choices:[
    {id:"a",label:"大修驰道驿路",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「大修驰道驿路」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只修紧要驿路，余从旧",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只修紧要驿路，余从旧」：因势利导，影响有限。"}},
    {id:"c",label:"征发民夫修路，不支工钱",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「征发民夫修路，不支工钱」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_016",no:16,orig:"E43",unlockYear:1,batch:1,
  category:"边事军政",title:"卫士番上",briefFull:"宿卫之士番上无法，久役者怨。",briefShort:"宿卫之士番上无法，久役者怨。",
  proposerSeat:"dianqiansi",inner:false,anchor:"京畿道 · 京兆府禁军",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"卫士久役不代，怨气已生。",short:"卫士久役不代，怨气已生。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"番上之制，须明定其期。",short:"番上之制，须明定其期。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"代者须给行装，费不赀",short:"代者须给行装，费不赀"}
  ],choices:[
    {id:"a",label:"明定番期，按期更代",hint:"库银有耗、民心稍升、边备增强、士气稍振、流民稍安等",style:"primary",effect:{"silver": -32800, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1, "xungui": 1.4}, "dao": {"troops": 420, "armyMorale": 2.1}, "note": "廷议定「明定番期，按期更代」：库银有耗、民心稍升、边备增强、士气稍振、流民稍安等。"}},
    {id:"b",label:"延长役期，以省行装之费",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「延长役期，以省行装之费」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"募长役之士，罢番上",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「募长役之士，罢番上」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}}
  ]},
{
  id:"evt_017",no:17,orig:"E46",unlockYear:1,batch:1,
  category:"边事军政",title:"抚慰新附",briefFull:"新附州县未服，请遣使抚慰。",briefShort:"新附州县未服，请遣使抚慰。",
  proposerSeat:"shizhong",inner:false,anchor:"宣和道 · 怀川府",anchorDaoIds:["xuanhe"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"新附之地，宜先抚而后治。",short:"新附之地，先抚后治。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"可择良吏往守。",short:"可择良吏往守。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"抚慰须免其旧欠。",short:"抚慰须免其旧欠。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"新附之民，只畏征敛",short:"新附之民，只畏征敛"}
  ],choices:[
    {id:"a",label:"遣使抚慰，免其旧欠",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「遣使抚慰，免其旧欠」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"遣兵镇守，以威服之",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"nanman": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「遣兵镇守，以威服之」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"迁其豪右入京，就地设官",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「迁其豪右入京，就地设官」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_018",no:18,orig:"E47",unlockYear:1,batch:1,
  category:"边事军政",title:"烽燧之制",briefFull:"边塞烽燧废弛，敌至而不闻。",briefShort:"边塞烽燧废弛，敌至而不闻。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 安朔军、怀朔军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"烽燧不举，边警无从先知。",short:"烽燧不举，边警无从先知。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"请修复烽燧，置守卒。",short:"修复烽燧，置守卒。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京畿亦可置烽，通边报",short:"京畿亦可置烽，通边报"}
  ],choices:[
    {id:"a",label:"修复烽燧，遍置守卒",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「修复烽燧，遍置守卒」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"只修紧要数处",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只修紧要数处」：因势利导，影响有限。"}},
    {id:"c",label:"募边民守烽，免其赋",hint:"库银有耗、民心稍升、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -32800, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1, "xungui": 1.4}, "dao": {"troops": 420, "armyMorale": 2.1}, "frontier": {"beidi": {"pressure": -4.2}}, "note": "廷议定「募边民守烽，免其赋」：库银有耗、民心稍升、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_019",no:19,orig:"05",unlockYear:1,batch:1,
  category:"边事军政",title:"边关大捷，将士求破格授赏",briefFull:"边关大捷，统兵将领上表，为麾下立功将士求取破格授官、厚加封赏。",briefShort:"边关大捷，将士求破格授赏。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 镇戎军·扼风寨",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"将士舍命破敌，有功便该重赏，以此激励全军军心。",short:"有功当赏，激励军心。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"官吏铨选自有恒定法度，若是随意破格授官，纲纪容易紊乱。",short:"铨选有定规，不可滥授官职。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"财帛赏赐可以优厚，但若授官职，必须经由吏部核验，循规而行。",short:"厚赏财帛，授官必经吏部核验。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"铨选有格，若随意破格，日后升迁秩序难以维系。",short:"升迁有格，破格易乱秩序。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"应当仔细核验军功册籍，严防有人虚报战功、冒领封赏。",short:"严查虚报军功，冒领封赏。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"边军声势不可过盛，需与京师禁军维持平衡。",short:"边军声势，当与禁军平衡。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"边境乡舍子弟奋勇杀敌，厚赏可以安抚边地民心。",short:"厚赏可安边地民心。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"赏以酬功，亦不可乱朝堂铨选之规",short:"赏功亦不可乱铨选法度"}
  ],choices:[
    {id:"a",label:"破格授官厚赏",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「破格授官厚赏」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"只赏财帛，不升官职",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「只赏财帛，不升官职」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"复核军功，再定封赏",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「复核军功，再定封赏」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_020",no:20,orig:"28",unlockYear:1,batch:1,
  category:"边事军政",title:"蕃部内乱，边将请出兵助其一部",briefFull:"境外蕃部分裂内乱，边将上书，请求出兵扶持其中一支亲附我朝的部族。",briefShort:"境外蕃部内乱，边将请出兵相助亲附一支。",
  proposerSeat:"shumishi",inner:false,anchor:"西戎 · 玄河源",anchorDaoIds:[],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"扶持亲善部族，可树外援，稳固西境。",short:"扶持亲蕃，立境外外援。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"贸然出兵，恐引来其余蕃部联手敌视，引火烧身。",short:"出兵或招致群蕃敌视。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"可先遣使晓谕，以诏命调停，不必急着动兵。",short:"遣使调停，以礼晓谕。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"oppose",full:"若出兵，需预先筹算粮草退路，不可孤军深入。",short:"若出兵，必筹退路粮饷。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"不可轻易调动重兵远出，防备别处生变。",short:"重兵不可轻易远调。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"兴兵远伐，耗费财力，于国内百姓无益。",short:"远战耗财，无益民生。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"远邦内乱，能抚则抚，慎于兴师",short:"外邦纷争，抚而不妄战"}
  ],choices:[
    {id:"a",label:"出兵扶持亲附部族",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"xirong": {"pressure": -6}}, "note": "廷议定「出兵扶持亲附部族」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"遣使调停，不发兵马",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「遣使调停，不发兵马」：因势利导，影响有限。"}},
    {id:"c",label:"静观其变，不予干涉",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「静观其变，不予干涉」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_021",no:21,orig:"29",unlockYear:1,batch:1,
  category:"边事军政",title:"边地堡寨，提议改募世袭土兵",briefFull:"经略使上奏，沿边堡寨招募本地土兵，世代驻守，不用年年轮换。",briefShort:"边堡请募世袭土兵，世代守御。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 安朔军、怀朔军诸堡寨",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"土兵熟习山川乡土，守堡用心，省转运之费。",short:"土兵熟地利，省转运开销。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"世代驻守，久后容易形成地方私势，难以节制。",short:"久则自成势力，难以节制。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"土兵无轮换之苦，利于长期戍守。",short:"利于长期守堡。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"要定时核查名册，防止土官借机兼并土地。",short:"定期核查，防兼并土地。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"土兵授田抵饷，可减少国库粮饷支出。",short:"授田抵饷，减国库负担。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"土兵世代扎根，与乡族盘根错节，难管束。",short:"乡族盘结，管束为难。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"土兵利在持久，隐患亦在世代相袭",short:"利在长久，戒其尾大不掉"}
  ],choices:[
    {id:"a",label:"准许设立世袭土兵",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「准许设立世袭土兵」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"依旧轮换戍守",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「依旧轮换戍守」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"土兵授田，三年一考，不许世袭",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「土兵授田，三年一考，不许世袭」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_022",no:22,orig:"08",unlockYear:1,batch:1,
  category:"财赋民生",title:"数州洪涝，地方奏请减赋",briefFull:"多个州县遭遇洪涝灾害，田亩受损，地方官吏上书，请求减免当年田赋。",briefShort:"数州遭洪，地方奏请减免田赋。",
  proposerSeat:"shangshuling",inner:false,anchor:"青澜道 · 淳州",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"尽数免征受灾州县田赋，安抚受灾百姓。",short:"免征田赋，安抚灾民。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"oppose",full:"边防军饷、京师禁军供给不可中断，财力有限，建议减半征收。",short:"边饷禁军需保障，建议减半。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"灾后容易滋生盗案，需叮嘱地方官吏维持治安。",short:"灾后多盗，当严地方治安。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"先派遣官吏前往实地勘验灾情，防止地方谎报灾情，从中牟利。",short:"先勘灾情，防谎报牟利。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"禁军粮饷供给为根本，不可断绝。",short:"禁军粮饷不可断。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡族历经水患，生计艰难，应当全部免除赋税。",short:"民生艰难，宜尽数免除。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"灾年恤民，乃是仁政，也要兼顾国库根本",short:"恤民与国库，二者当权衡"}
  ],choices:[
    {id:"a",label:"全免当年田赋",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「全免当年田赋」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"减半征收",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「减半征收」：因势利导，影响有限。"}},
    {id:"c",label:"御史勘灾之后再定减免",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「御史勘灾之后再定减免」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}}
  ]},
{
  id:"evt_023",no:23,orig:"11",unlockYear:1,batch:1,
  category:"财赋民生",title:"运河淤塞，工部请拨款修漕",briefFull:"运河河道淤塞，漕运阻滞，工部尚书上奏，请求拨付重金疏浚河道。",briefShort:"运河淤塞，工部请拨款疏浚漕河。",
  proposerSeat:"gongbu",inner:false,anchor:"京畿道 · 临州·通洛县",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"oppose",full:"漕运承载京师粮储供给，事关根本，不可不修。",short:"漕运关乎京师粮储，不可不修。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"工程耗资巨大，国库储备难以支撑。",short:"耗资甚巨，国库难支。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"先核验工程预算，防止工部虚报开支，从中贪墨。",short:"先核预算，防虚报贪墨。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"征调民役会耽误农时，只需小规模修缮，暂缓大举动工。",short:"征役误农，宜小修缓办。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"漕运为命脉，兴工当择农闲之时",short:"漕运为重，兴工避农忙"}
  ],choices:[
    {id:"a",label:"全额拨款兴修",hint:"因势利导，影响有限",style:"primary",effect:{"note": "廷议定「全额拨款兴修」：因势利导，影响有限。"}},
    {id:"b",label:"小修缓办",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「小修缓办」：因势利导，影响有限。"}},
    {id:"c",label:"核验预算后再拨付",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「核验预算后再拨付」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_024",no:24,orig:"33",unlockYear:1,batch:1,
  category:"财赋民生",title:"提议设立常平仓，丰年收粮、荒年平粜",briefFull:"朝臣上奏，请求在各州县设立常平仓，丰年收购粮食储备，灾年低价放粮，稳定粮价。",briefShort:"朝臣请设常平仓，丰年储粮，荒年平粮价。",
  proposerSeat:"hubu",inner:false,anchor:"泰宁道 / 宣和道 · 丰靖府、宁州",anchorDaoIds:["xuanhe", "taining"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"常平仓可以平抑粮价，防备荒年，是长久善政。",short:"平抑粮价，以备灾荒。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"仓廒修建，需要征地、取材，耗费不小。",short:"修仓造廒，耗费财力。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"必须派官监管，防止仓官挪用、克扣仓粮。",short:"严管仓官，防挪用克扣。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"优先在多灾州县先行设立，逐步推广。",short:"灾地优先，逐步推行。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"仓粮收储，会抬高丰年粮价，损害农户。",short:"收粮抬价，有损农户。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"储粮安民，是固本之政，重在守管得人",short:"储粮安民，关键在用人"}
  ],choices:[
    {id:"a",label:"全国普设常平仓",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「全国普设常平仓」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"小范围试点，观察成效",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「小范围试点，观察成效」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"搁置，不增仓廪",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「搁置，不增仓廪」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_025",no:25,orig:"37",unlockYear:1,batch:1,
  category:"财赋民生",title:"钱法轻重，请改铸新钱",briefFull:"市面铜钱轻重不一、私铸混杂，户部请改铸新钱、统一钱式，以通商旅。",briefShort:"铜钱轻重不一，户部请改铸新钱。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"钱式不一，商旅换算烦难，改铸新钱可通有无、省转运。",short:"钱式不一，改铸新钱以便商旅。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"新钱易招私铸，伪钱泛滥则市面大乱。",short:"新钱易私铸，乱市面。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"须设专官核验钱式，严定铸额。",short:"专官核验钱式，严定铸额。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"oppose",full:"铸钱须有铜本，不可虚增钱数。",short:"铸钱须有铜本。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"百姓习惯旧钱，新钱初行未必即信。",short:"百姓惯用旧钱，新钱难即信。"},
    {seat:"sangong",seatLabel:"三公",stance:"support",full:"钱法便民，最怕私铸滥恶",short:"钱法便民，患在私铸"}
  ],choices:[
    {id:"a",label:"改铸新钱，新旧钱并行",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「改铸新钱，新旧钱并行」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"驳回，只用旧钱",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「驳回，只用旧钱」：因势利导，影响有限。"}},
    {id:"c",label:"小范围试铸新钱",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「小范围试铸新钱」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_026",no:26,orig:"E10",unlockYear:1,batch:1,
  category:"财赋民生",title:"登基之初，田赋则例请重定",briefFull:"登基之初，天下田赋轻重不一，户部请重定则例，以均民困、足国用。",briefShort:"田赋轻重不一，请重定则例。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府（户部），首行京畿道",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"田赋不一，则民困而国耗，请定三等则例。",short:"田赋不一，请定三等则例。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"oppose",full:"定则不可骤改，宜循旧额渐进。",short:"定则不可骤改，宜循旧额。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"定则须遣官核实田亩，防吏胥舞弊。",short:"遣官核实田亩，防舞弊。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡族田产各有肥瘠，一概加赋必生怨。",short:"田有肥瘠，一概加赋必怨。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"赋有常经，民乃安业",short:"赋有常经，民乃安业"}
  ],choices:[
    {id:"a",label:"重定三等田则",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「重定三等田则」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"循旧额，逐年微调",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「循旧额，逐年微调」：因势利导，影响有限。"}},
    {id:"c",label:"先核田亩，再定新则",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「先核田亩，再定新则」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}}
  ]},
{
  id:"evt_027",no:27,orig:"E11",unlockYear:1,batch:1,
  category:"财赋民生",title:"先朝积欠，州县钱粮亏空",briefFull:"州县奏报，先朝积欠钱粮，簿籍亏空，无从弥补。",briefShort:"先朝积欠钱粮，簿籍亏空。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 临州、元州（亏空州县）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"oppose",full:"亏空须核明，不可一概豁免。",short:"亏空须核明，不可尽免。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"亏空多由侵蚀，当追责经手官吏。",short:"亏空多由侵蚀，当追责。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"派员清查旧账，分年追补。",short:"清查旧账，分年追补。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"追补旧欠，恐累及现任良吏。",short:"追补旧欠，恐累良吏。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"旧账不清，新政难立",short:"旧账不清，新政难立"}
  ],choices:[
    {id:"a",label:"严追旧欠，不足则加赋补足",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严追旧欠，不足则加赋补足」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"豁免积欠，另立新账",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「豁免积欠，另立新账」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"分年缓追，先清大部",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「分年缓追，先清大部」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_028",no:28,orig:"E31",unlockYear:1,batch:1,
  category:"财赋民生",title:"统一度量衡",briefFull:"天下度量衡不一，商旅苦之，请统一。",briefShort:"天下度量衡不一，商旅苦之。",
  proposerSeat:"gongbu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"斗斛权衡，宜依古制重铸。",short:"斗斛权衡，依古制重铸。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"统一须换天下之器，费不赀。",short:"换天下之器，费不赀。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"州县旧器皆豪家所制，一换则怨。",short:"旧器皆豪家所制，一换则怨。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"私器不合者，当禁",short:"私器不合者，当禁"}
  ],choices:[
    {id:"a",label:"依古制重铸，颁行天下",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「依古制重铸，颁行天下」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只统一官仓之器，民间从便",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只统一官仓之器，民间从便」：因势利导，影响有限。"}},
    {id:"c",label:"各道仍旧，不强行统一",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「各道仍旧，不强行统一」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_029",no:29,orig:"E33",unlockYear:1,batch:1,
  category:"财赋民生",title:"编户齐民",briefFull:"天下隐户众多，请括户入籍。",briefShort:"天下隐户众多，请括户入籍。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 元州、熙州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"隐户不籍，赋役无所出。",short:"隐户不籍，赋役无所出。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"匿户者，依律论罪。",short:"匿户者，依律论罪。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"括户则大族之佃尽出，必生怨。",short:"括户则大族之佃尽出，必生怨。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"括户之吏，须防扰民",short:"括户之吏，须防扰民"}
  ],choices:[
    {id:"a",label:"遣使括户，尽入版籍",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣使括户，尽入版籍」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"许其自首入籍，免其旧罪",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「许其自首入籍，免其旧罪」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"暂缓括户，先安人心",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓括户，先安人心」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_030",no:30,orig:"E39",unlockYear:1,batch:1,
  category:"财赋民生",title:"铸钱之议",briefFull:"旧钱轻重不一，请铸新钱。",briefShort:"旧钱轻重不一，请铸新钱。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"新钱须有定重，方可通行。",short:"新钱须有定重。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"铸钱须铜，铜不足则钱轻。",short:"铜不足则钱轻。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"私铸者当以重罪论。",short:"私铸当以重罪论。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"新钱一出，旧钱即贱，民间必扰",short:"新旧并行，民间必扰"}
  ],choices:[
    {id:"a",label:"铸新钱，定其轻重",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「铸新钱，定其轻重」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"新旧并行，渐次收兑",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「新旧并行，渐次收兑」：因势利导，影响有限。"}},
    {id:"c",label:"严禁私铸，暂不铸新",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「严禁私铸，暂不铸新」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_031",no:31,orig:"E40",unlockYear:1,batch:1,
  category:"财赋民生",title:"关市之征",briefFull:"新设关市之税，商旅怨之。",briefShort:"新设关市之税，商旅怨之。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 临州、昭州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"关市之征，可补国用。",short:"关市之征，可补国用。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"关卡一多，商旅裹足，市面即衰。",short:"关卡一多，商旅裹足。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"关税须明榜，禁吏胥勒索。",short:"关税须明榜，禁吏胥勒索。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"取商之利，不可竭商之力",short:"取商之利，不可竭商之力"}
  ],choices:[
    {id:"a",label:"遍设关卡，重征商税",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「遍设关卡，重征商税」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"b",label:"只征大宗，免其细碎",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「只征大宗，免其细碎」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"罢关税，仍其旧",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「罢关税，仍其旧」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_032",no:32,orig:"E42",unlockYear:1,batch:1,
  category:"财赋民生",title:"盐铁之利",briefFull:"盐铁之利尽归私门，请收归官营。",briefShort:"盐铁之利尽归私门，请收归官营。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 · 云州、淳州",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"盐铁官营，可益国用。",short:"盐铁官营，可益国用。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"盐铁在民间久矣，一旦收之，必致纷扰。",short:"一旦收之，必致纷扰。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"私煮私冶者，当禁。",short:"私煮私冶者，当禁。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"与民争利，非善政也",short:"与民争利，非善政也"}
  ],choices:[
    {id:"a",label:"盐铁尽收官营",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「盐铁尽收官营」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"只榷盐，铁冶仍许民营",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「只榷盐，铁冶仍许民营」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"不榷，只征其税",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「不榷，只征其税」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_033",no:33,orig:"09",unlockYear:1,batch:1,
  category:"财赋民生",title:"私盐泛滥，盐法争议",briefFull:"官盐定价高昂，民间私盐大肆流通，地方乡绅上书，请求放宽盐禁。",briefShort:"私盐横行，乡绅上书请宽盐禁。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 · 明澜府·安浦县",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"严格整顿盐引制度，从重惩处私盐贩运之人。",short:"严整盐引，重惩私盐。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"oppose",full:"私盐触犯律法，依律断罪，不可姑息。",short:"私盐触法，依律惩治。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"严查官员与盐商勾结，贪赃牟利的勾当。",short:"严查官商勾结贪腐。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"现行盐法过于严苛，民生困苦，恳请放宽禁令。",short:"盐法苛酷，恳请放宽。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"盐利为国之财本，宽严之间，需仔细斟酌",short:"盐利关国库，宽严慎择"}
  ],choices:[
    {id:"a",label:"严刑整肃盐政",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严刑整肃盐政」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"弛禁适度通商",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「弛禁适度通商」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"御史常态化巡查盐务",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「御史常态化巡查盐务」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_034",no:34,orig:"10",unlockYear:1,batch:1,
  category:"财赋民生",title:"提议清丈天下田亩",briefFull:"尚书令上奏，请求在全国清丈田土，清查隐匿不报、逃避赋税的田产。",briefShort:"尚书令请清丈天下田亩，清查隐田逃税。",
  proposerSeat:"shangshuling",inner:false,anchor:"京畿道为主 · 京兆府 + 元州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"清丈隐田，把逃税田土纳入户籍，充实国库收入。",short:"清丈隐田，充实国库。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"清丈田亩，簿籍重新修订，耗力甚巨。",short:"重造田籍，耗费浩大。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"support",full:"此法本意可行，但是必须约束官吏，不许借机苛虐百姓。",short:"法度可行，约束官吏勿虐民。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"禁军名下庄田，一同纳入核验，不搞特殊优待。",short:"禁军庄田一并核验。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"清丈会侵夺乡族田产，阻力甚大，不宜推行。",short:"侵夺乡族田产，阻力深重。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"清丈意在固本，最怕官吏借机扰民",short:"善政，最怕吏胥滋扰百姓"}
  ],choices:[
    {id:"a",label:"全国推行清丈",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「全国推行清丈」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"搁置此议",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「搁置此议」：因势利导，影响有限。"}},
    {id:"c",label:"分州试点，御史全程监督",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「分州试点，御史全程监督」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_035",no:35,orig:"14",unlockYear:1,batch:1,
  category:"吏治监察",title:"请增巡察官员，下沉县乡",briefFull:"朝臣提议增设巡察官员，深入县乡，体察民情、纠察地方弊病。",briefShort:"朝臣请增巡察，深入县乡察民情。",
  proposerSeat:"shangshuling",inner:false,anchor:"全道 · 随机取一道",anchorDaoIds:[],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令、御史中丞",stance:"neutral",full:"可以补足基层管控的疏漏，及时知晓民间实情。",short:"补基层疏漏，知民间实情。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"oppose",full:"新增官吏，俸禄、员额都要纳入铨册，不可随意增设。",short:"增官需入铨册，不可随意。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"oppose",full:"可以增设，但必须严格划定职权，不可越权行事。",short:"可增设，严限职权。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"巡察官员不得擅自调动地方武装。",short:"巡察不得擅调地方武备。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"官吏频繁下乡，滋扰乡族，劳扰百姓。",short:"官吏下乡，滋扰乡族。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"多设耳目，固然可知民情，最怕骚扰民间",short:"察民情，勿扰民生"}
  ],choices:[
    {id:"a",label:"增设巡察下沉县乡",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「增设巡察下沉县乡」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"驳回提议",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「驳回提议」：因势利导，影响有限。"}},
    {id:"c",label:"少量增设，划定权责边界",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「少量增设，划定权责边界」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_036",no:36,orig:"39",unlockYear:1,batch:1,
  category:"吏治监察",title:"地方学官怠政，生员学风涣散",briefFull:"御史巡学，发现多地府县学官疏于教导，生员游荡不学，学风败坏。",briefShort:"府县学官怠政，生员学风涣散。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 / 宣和道 · 京兆府学、怀川府学",anchorDaoIds:["jingji", "xuanhe"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"弹劾怠惰学官，裁汰不称职者。",short:"弹劾怠学官员。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"重申学规，定期考核生员课业。",short:"重申学规，定期考课。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"学官考核纳入考课，不合格者降调。",short:"学官优劣计入考课。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"学官俸禄微薄，难以安心治学，宜增俸。",short:"俸薄难安，宜增俸禄。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"择德望士人为学官，教化为先。",short:"选有德望者掌教。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"教化是长久之功，不可急于求成",short:"教化贵在长久，不宜操切"}
  ],choices:[
    {id:"a",label:"严劾怠官，整肃学风",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严劾怠官，整肃学风」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"增俸优待，徐徐教化",hint:"库银有耗、民心稍升、流民稍安、吏治稍清、清流称善等",style:"secondary",effect:{"silver": -24400, "morale": 3.7, "county": {"refugees": -8, "corruption": -2.8}, "favor": {"qingliu": 3.4, "imperial": 1, "shijia": 0.7}, "note": "廷议定「增俸优待，徐徐教化」：库银有耗、民心稍升、流民稍安、吏治稍清、清流称善等。"}},
    {id:"c",label:"新旧并行，考核学官与生员",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「新旧并行，考核学官与生员」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}}
  ]},
{
  id:"evt_037",no:37,orig:"E16",unlockYear:1,batch:1,
  category:"吏治监察",title:"先朝旧臣考绩去留",briefFull:"新君初政，先朝旧臣众多，请定考绩去留之法。",briefShort:"先朝旧臣众多，请定考绩去留。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 京兆府（吏部）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"旧臣熟于案牍，尽去则政废。",short:"旧臣熟案牍，尽去则政废。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"先朝贪墨之吏，不可留用。",short:"先朝贪臣，不可留用。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"留其能者，黜其贪者。",short:"留其能者，黜其贪者。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"旧臣多通乡情，尽黜恐失民心。",short:"旧臣通乡情，尽黜失民心。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"用人唯贤，不问新旧",short:"用人唯贤，不问新旧"}
  ],choices:[
    {id:"a",label:"考核留用，黜退贪墨",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「考核留用，黜退贪墨」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"尽罢旧臣，加赋以给新员俸禄",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「尽罢旧臣，加赋以给新员俸禄」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"一概留任，渐次甄别",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「一概留任，渐次甄别」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_038",no:38,orig:"E30",unlockYear:1,batch:1,
  category:"吏治监察",title:"颁行新律",briefFull:"新律初成，宽严之间，朝议未决。",briefShort:"新律初成，宽严之间，朝议未决。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"新律当宽简，以示新政。",short:"新律当宽简，以示新政。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"乱世宜用重典，法不严则奸不止。",short:"乱世宜用重典。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"律须明示天下，使民知所避。",short:"律须明示天下。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"法者公共之器，不可偏重",short:"法者公共之器，不可偏重"}
  ],choices:[
    {id:"a",label:"颁宽简之律，削去苛细之条",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「颁宽简之律，削去苛细之条」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"颁严律，重惩奸盗",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「颁严律，重惩奸盗」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"先试行于京畿，再行天下",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「先试行于京畿，再行天下」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_039",no:39,orig:"E34",unlockYear:1,batch:1,
  category:"吏治监察",title:"取士之制",briefFull:"取士旧用察举，请立科举。",briefShort:"取士旧用察举，请立科举。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"科举以考取士，可抑请托。",short:"科举取士，可抑请托。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"察举久行，骤改恐失士心。",short:"察举久行，骤改恐失士心。"},
    {seat:"hanlin",seatLabel:"翰林院学士",stance:"neutral",full:"科举须有定式，方可公信。",short:"科举须有定式。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"科举一开，寒门争进，大族之势自削。",short:"科举一开，大族之势自削。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"取士之法，贵在得人，不在其名",short:"取士贵在得人，不在其名"}
  ],choices:[
    {id:"a",label:"立科举，考试取士",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「立科举，考试取士」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"b",label:"科举与察举并行",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「科举与察举并行」：因势利导，影响有限。"}},
    {id:"c",label:"仍行察举，只严核举主",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「仍行察举，只严核举主」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_040",no:40,orig:"E44",unlockYear:1,batch:1,
  category:"吏治监察",title:"战乱流民放归复业",briefFull:"战乱所掠良民久陷私家，请放归复业、编入户籍。",briefShort:"战乱被掠良民，请放归复业。",
  proposerSeat:"xingbu",inner:false,anchor:"京畿道 · 昭州、元州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"掠良为奴，法所不容，宜放归复业。",short:"掠良为奴，法所不容。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"放归则田产谁属，须随田入籍，不可悬空。",short:"放归须随田入籍。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"放良复业，可彰仁德，亦正名分。",short:"放良复业，以彰仁德。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"大族蓄役以千计，骤放恐生怨，宜分年核实。",short:"骤放恐怨，宜分年核实。"}
  ],choices:[
    {id:"a",label:"尽放被掠良民复业",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「尽放被掠良民复业」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"只放确被掠者，余者分年核实",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「只放确被掠者，余者分年核实」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"不放归，编入流户定额征赋",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「不放归，编入流户定额征赋」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_041",no:41,orig:"E45",unlockYear:1,batch:1,
  category:"吏治监察",title:"州县并省",briefFull:"州县过多，官吏冗费，请并省。",briefShort:"州县过多，官吏冗费，请并省。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 熙州、元州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"州县太密，官多民少。",short:"州县太密，官多民少。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"并省可省俸禄。",short:"并省可省俸禄。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"州县一省，士绅失所依，必有怨言。",short:"州县一省，士绅失所依。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"疆理之制，宜因山川，不可尽以省费为准",short:"疆理宜因山川，不可以省费为准"}
  ],choices:[
    {id:"a",label:"大并州县，省官省费",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「大并州县，省官省费」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只并小县，存其大者",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只并小县，存其大者」：因势利导，影响有限。"}},
    {id:"c",label:"仍其旧贯，不并省",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「仍其旧贯，不并省」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_042",no:42,orig:"12",unlockYear:1,batch:1,
  category:"吏治监察",title:"贪墨知州素有军功，遭御史弹劾",briefFull:"御史中丞弹劾一名知州贪赃纳贿，而这名知州曾经立下边功，朝堂争论处置方式。",briefShort:"有军功知州贪腐，遭御史弹劾，议处置之法。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 / 元州 · 元州或熙州知州任所",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"功劳与罪过不能相互抵消，应当依法查办。",short:"功过不能相抵，依法查办。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"support",full:"此人是难得的边地人才，应当从轻处置，留其效用。",short:"边才难得，从轻处置。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"削去俸禄、降其官职，保全性命。",short:"削俸降职，保全其身。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"国法有定，徇功宽纵，律法便失去威信。",short:"宽纵则律法无威。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"该官平日善待乡邻，恳请朝廷宽宥。",short:"善待乡邻，恳请宽宥。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"功是功，过是过，国法不可偏废，亦不必过苛",short:"功过两分，处置贵在持平"}
  ],choices:[
    {id:"a",label:"下狱严惩",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「下狱严惩」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"宽宥降职",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「宽宥降职」：因势利导，影响有限。"}},
    {id:"c",label:"赴当地复核证据",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「赴当地复核证据」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_043",no:43,orig:"13",unlockYear:1,batch:1,
  category:"吏治监察",title:"地方虚报垦田户口，粉饰政绩",briefFull:"御史中丞巡访州县，查出不少地方官吏虚报开垦田地、户籍人口，美化政绩以求升迁。",briefShort:"地方官虚报田亩户口，粉饰政绩。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 昭州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"严惩涉事官吏，修订地方考课的法度。",short:"严惩官吏，修订考课。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"oppose",full:"考课制度牵一发而动全身，不宜轻易改动。",short:"考课牵系甚广，不宜轻改。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"考课标准太过严苛，官吏才不得不粉饰，应当放宽标准。",short:"考课过严，方致粉饰，宜放宽。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"考课为用人之绳，宽严皆要适度",short:"考课驭吏，贵在适中"}
  ],choices:[
    {id:"a",label:"重罚涉案官吏",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「重罚涉案官吏」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"修改地方考课制度",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「修改地方考课制度」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"维持旧制，强化巡察",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「维持旧制，强化巡察」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_044",no:44,orig:"17",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"奏请修订崇元庙祭祀仪轨",briefFull:"侍中上奏，认为现行崇元庙祭祀典章存有疏漏，请求重新厘定祭祀礼仪。",briefShort:"侍中上奏，请修订崇元庙祭祀仪轨。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"修订祭祀典章，肃正崇元庙礼制，彰显敬祖之心。",short:"修订典章，肃正礼制。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"崇元庙国礼，改动一字都要审慎考据。",short:"崇元庙大典，考据为先。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"崇元庙国礼至为庄重，应当广泛商议之后再定。",short:"国礼庄重，广议而后定。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"同步修订祭祀之时，禁军护卫的相关规制。",short:"同步修订祭祀护卫规制。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"崇元庙为根本，旧礼不轻改，改则务求周全",short:"祖庙为重，改礼务求周全"}
  ],choices:[
    {id:"a",label:"准奏修订礼制",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「准奏修订礼制」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"维持旧礼不变",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「维持旧礼不变」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"c",label:"文武宗室合议定稿",hint:"库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等",style:"secondary",effect:{"silver": -12000, "morale": 1.7, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4}, "authority": -0.7, "note": "廷议定「文武宗室合议定稿」：库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等。"}}
  ]},
{
  id:"evt_045",no:45,orig:"18",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"公主府第仪从，请定规制",briefFull:"皇女上表，请以亲王例增置府第仪从、护卫人数，礼官议其规制。",briefShort:"公主请增府第仪从，礼官议规制。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"本朝规制，公主不设立府署、不配置僚佐。",short:"本朝规制，公主不置府第仪从。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"公主仪制，与亲王有别，无增置府署之典。",short:"公主典制，无增置府署之例。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"若优仪从过隆，易生私势，宜限以定制。",short:"仪从过隆易生私势。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"提防公主府私蓄护卫力量。",short:"提防私蓄护卫。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"公主贤德，特许增置府署并无不妥。",short:"公主贤明，可以特许。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"恩赏可以丰厚，制度不宜破例",short:"厚赏无妨，制度莫轻破"}
  ],choices:[
    {id:"a",label:"优给仪从，不置僚属",hint:"民心稍升、皇权稍损、内廷称善",style:"primary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「优给仪从，不置僚属」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"b",label:"驳回，增岁俸优待",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「驳回，增岁俸优待」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}}
  ]},
{
  id:"evt_046",no:46,orig:"19",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"东宫讲读与属官仪制之争",briefFull:"太子将行冠礼，东宫讲读与属官仪制该如何裁定，朝臣争议不一。",briefShort:"东宫讲读、属官仪制，朝臣争议。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"仪制应当斟酌分寸，贴合储君身份。",short:"仪制斟酌分寸，合储君之位。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"东宫讲读之礼，为天下重典，等差分毫不可乱。",short:"东宫讲读之礼，等差严谨。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"仪制事关国本，不可轻率，当审慎议定。",short:"事关国本，审慎议定。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"护卫仪仗的规格，严守分寸，不越礼制。",short:"讲读侍从严守分寸。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"储君之礼，尊而不僭，方为稳妥",short:"礼尊而不僭，最为妥当"}
  ],choices:[
    {id:"a",label:"讲读仪制从隆",hint:"库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等",style:"primary",effect:{"silver": -12000, "morale": 1.7, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4}, "authority": -0.7, "note": "廷议定「讲读仪制从隆」：库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等。"}},
    {id:"b",label:"讲读仪制从简",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「讲读仪制从简」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"群臣合议折中仪制",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「群臣合议折中仪制」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_047",no:47,orig:"E21",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"朝正大典仪注之争",briefFull:"朝正大典仪注，礼官各有异说，请裁定。",briefShort:"朝正大典仪注，礼官各有异说。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"仪注须合古礼，兼适时宜。",short:"仪注合古礼，兼适时宜。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"大典为天下观瞻，一字不可苟。",short:"大典为天下观瞻，不可苟。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"仪注既定，当载之典册。",short:"仪注既定，载之典册。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"礼者，国之干也",short:"礼者，国之干也"}
  ],choices:[
    {id:"a",label:"参酌古今，重定仪注",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「参酌古今，重定仪注」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"一循先朝旧仪",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「一循先朝旧仪」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"c",label:"从简行礼，以其费赈恤流民",hint:"库银有耗、民心稍升、流民稍安、吏治稍清、清流称善等",style:"secondary",effect:{"silver": -24400, "morale": 3.7, "county": {"refugees": -8, "corruption": -2.8}, "favor": {"qingliu": 3.4, "imperial": 1, "shijia": 0.7}, "note": "廷议定「从简行礼，以其费赈恤流民」：库银有耗、民心稍升、流民稍安、吏治稍清、清流称善等。"}}
  ]},
{
  id:"evt_048",no:48,orig:"E22",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"追尊先帝、议定庙号",briefFull:"请追尊先帝，议定庙号、陵号。",briefShort:"请追尊先帝，议定庙号、陵号。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府崇元庙",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"庙号须称其功德，不可虚美。",short:"庙号须称功德，不可虚美。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"七庙之制，昭穆有序。",short:"七庙之制，昭穆有序。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"庙号既定，载于国史，不可轻改。",short:"庙号载于国史，不可轻改。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"尊祖敬宗，礼之大者",short:"尊祖敬宗，礼之大者"}
  ],choices:[
    {id:"a",label:"依功德定美号",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「依功德定美号」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"从谦，用平实之号",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「从谦，用平实之号」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"c",label:"广集众议再定",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「广集众议再定」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_049",no:49,orig:"E29",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"京畿仓场与官署修葺之议",briefFull:"京兆府仓场、官署年久失修，工部请择要修葺，以固京畿储备与治事之所。",briefShort:"京畿仓场官署失修，工部请择要修葺。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府仓场、官署",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"京兆为根本，仓场先固，官署次之，不可糜费。",short:"仓场当先，官署次之。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"临州转运仓亦须修，然不可与京仓并急。",short:"临州转运仓可缓修。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"修仓署工役不小，宜核物料、避农时。",short:"工役浩大，须核料避农。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"修葺之费，先以库银支给，勿扰州县。",short:"费用出库银，勿摊州县。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"仓场为国本，修葺宜慎，不可因陋就简。",short:"仓固国本，修葺宜慎。"}
  ],choices:[
    {id:"a",label:"修京仓与官署，工部核料",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「修京仓与官署，工部核料」：皇权稍张、吏治稍清、治安稍靖、内廷称善。"}},
    {id:"b",label:"暂缓修葺，只补漏",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓修葺，只补漏」：因势利导，影响有限。"}},
    {id:"c",label:"以工代赈，募饥民修仓",hint:"库银有耗、民心稍升、流民稍安、清流称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「以工代赈，募饥民修仓」：库银有耗、民心稍升、流民稍安、清流称善。"}}
  ]},
{
  id:"evt_050",no:50,orig:"E32",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"军功叙赏与恩荫之议",briefFull:"边功将士求叙赏，侍中请定军功转官、赐赉与恩荫之制，勿使赏滥。",briefShort:"边功将士求叙赏，请定转官赐赉之制。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"军功可赏，然以爵禄酬之，须限以名次。",short:"叙赏须限功次。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"可转官给禄，不裂土，则无割据之患。",short:"转官给禄，不裂土。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"赏功之等，宜依军功高下，不可躐等。",short:"赏功依等，不可躐等。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"功臣多出大族，优赏过厚则其势愈盛。",short:"优赏过厚，大族势盛。"}
  ],choices:[
    {id:"a",label:"转官给禄，不授土地",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「转官给禄，不授土地」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"优给金帛，另赐虚衔",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「优给金帛，另赐虚衔」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"只赏金帛，不授官爵",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只赏金帛，不授官爵」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_051",no:51,orig:"E37",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"整理先帝起居注与遗诏档案",briefFull:"翰林院请汇录先帝起居注、遗诏与朝臣奏对，藏之秘阁，以备修国史。",briefShort:"请汇录先帝起居注、遗诏，藏阁备用。",
  proposerSeat:"hanlin",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hanlin",seatLabel:"翰林院学士",stance:"neutral",full:"先帝起居注散在诸司，宜汇集校勘，勿使遗失。",short:"起居注散佚，宜汇录校勘。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"遗诏与奏对，关系国本，宜速成编。",short:"遗诏奏对，宜速编次。"},
    {seat:"zhongshuling",seatLabel:"中书令",stance:"oppose",full:"史笔须公，不可尽归罪先朝。",short:"史笔须公，不可尽归罪先朝。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"史者，后世之镜",short:"史者，后世之镜"}
  ],choices:[
    {id:"a",label:"设局汇录，直书其事",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「设局汇录，直书其事」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"汇录而曲笔，以彰本朝",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「汇录而曲笔，以彰本朝」：因势利导，影响有限。"}},
    {id:"c",label:"先修当朝起居注，缓录先帝旧档",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「先修当朝起居注，缓录先帝旧档」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_052",no:52,orig:"E38",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"郊祀经费与加赋之议",briefFull:"礼部请举郊祀大典，户部以国用未充，议加赋以供其费，朝臣争其可否。",briefShort:"礼部请郊祀，户部议加赋供费。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府郊坛",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"郊祀告成，不可废，然须量力而行。",short:"郊祀不可废，须量力。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"加赋以供大典，库银可裕，然民力堪忧。",short:"加赋供祀，民力堪忧。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"国用未充而加赋，恐招物议，宜从省。",short:"加赋招议，宜从省。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"祀典贵诚，不在糜费",short:"祀贵在诚，不在糜费"}
  ],choices:[
    {id:"a",label:"加赋以供郊祀",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善",style:"primary",effect:{"silver": 27600, "morale": -2.3, "county": {"refugees": 6, "corruption": -2.8}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": 0.4, "shijia": 0.7}, "note": "廷议定「加赋以供郊祀」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善。"}},
    {id:"b",label:"罢郊祀，行藉田赈恤",hint:"库银有耗、民心稍升、流民稍安、清流称善",style:"secondary",effect:{"silver": -24400, "morale": 3.7, "county": {"refugees": -8, "corruption": -2.8}, "favor": {"qingliu": 3.4, "imperial": 1, "shijia": 0.7}, "note": "廷议定「罢郊祀，行藉田赈恤」：库银有耗、民心稍升、流民稍安、清流称善。"}},
    {id:"c",label:"遣使祭岳，不亲行",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「遣使祭岳，不亲行」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_053",no:53,orig:"E48",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"朝会奏对仪制，请定班次",briefFull:"朝会奏对班次、称谓纷杂，礼部请酌定仪制，使殿上议政有章可循。",briefShort:"朝会奏对班次纷杂，请定仪制。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"朝会仪制，不可无序。",short:"朝会仪制，不可无序。"},
    {seat:"hanlin",seatLabel:"翰林院学士",stance:"neutral",full:"请考旧仪，重定班次。",short:"考旧仪，重定班次。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"仪者，肃朝班之器，不可废",short:"乐者，和人心之器"}
  ],choices:[
    {id:"a",label:"考订旧仪，重定班次",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「考订旧仪，重定班次」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"因旧制而略正其失",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「因旧制而略正其失」：因势利导，影响有限。"}},
    {id:"c",label:"省繁文，以充国用",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「省繁文，以充国用」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_054",no:54,orig:"16",unlockYear:1,batch:1,
  category:"礼制宗藩",title:"亲王求增食邑、赐田庄",briefFull:"亲王上表，请求朝廷加封食邑，扩充王府名下田庄。",briefShort:"亲王上表，请增食邑、赐田庄。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府·永丰县",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"宗室礼制自有定例，逾越规制的请求不可应允。",short:"礼制有定例，逾制不可许。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"宗室爵禄田邑，典章记载分明，不可逾制。",short:"宗室爵邑，依典章而行。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"宗室大量占有田土，会挤压普通百姓的生计。",short:"宗室占田，挤压民生。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"需要严加防范王府私蓄护卫，滋生私兵。",short:"防王府私蓄护卫。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"王府增田，容易和地方乡族引发田产诉讼。",short:"易生田产讼争。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"尊养宗室是本分，不可使其侵夺民业",short:"厚待宗室，勿侵百姓田产"}
  ],choices:[
    {id:"a",label:"应允增封田邑",hint:"民心稍升、皇权稍损、内廷称善",style:"primary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「应允增封田邑」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"b",label:"依礼制驳回",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「依礼制驳回」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"赏金银财货，不加田土",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「赏金银财货，不加田土」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}}
  ]},
{
  id:"evt_055",no:55,orig:"21",unlockYear:1,batch:1,
  category:"灾异舆情",title:"南方瘟疫蔓延，请求支援",briefFull:"南方多个州府瘟疫流行，地方官上奏，请求朝廷调拨药材、派遣医官前往赈灾。",briefShort:"南方瘟疫蔓延，地方奏请朝廷支援。",
  proposerSeat:"shangshuling",inner:false,anchor:"泰宁道 · 丰靖府·沐阳县",anchorDaoIds:["taining"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"调拨药材物资，派遣医官南下救治灾民。",short:"调拨物资，遣医官赈灾。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"物资优先供给禁军与边军，赈灾物资只能量力拨付。",short:"物资先供禁军边军，量力赈灾。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"可开仓赈恤、省刑安众，以定民心。",short:"开仓赈恤，安民心。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"派遣官吏随行，核查物资流向，防止中途截留。",short:"派员核查，防物资截留。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"封锁道路，隔绝疫区，防止瘟疫传入京师。",short:"隔绝疫区，防疫入京师。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"官府官吏下乡容易惊扰百姓，交由地方自行救治。",short:"官差下乡扰民，令地方自救。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"救民为急，防疫亦不可松懈",short:"救民为先，严防疫祸扩散"}
  ],choices:[
    {id:"a",label:"全力调拨物资赈灾",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「全力调拨物资赈灾」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"少量拨付，地方自救",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「少量拨付，地方自救」：因势利导，影响有限。"}},
    {id:"c",label:"发放物资，御史随行监察",hint:"库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "dao": {"relieveDisaster": true}, "note": "廷议定「发放物资，御史随行监察」：库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等。"}}
  ]},
{
  id:"evt_056",no:56,orig:"20",unlockYear:1,batch:1,
  category:"灾异舆情",title:"市井流言，谣传宫中变故",briefFull:"京城市井谣言四起，妄传宫中有变，人心浮动不安。",briefShort:"京城流言四起，妄传宫变，人心浮动。",
  proposerSeat:"shangshuling",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"张贴告示澄清谣言，温和安抚民众。",short:"张榜澄清，安抚民众。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"严刑抓捕传谣之人容易激起民怨，不可大肆株连。",short:"重捕易激民怨，不可株连。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"oppose",full:"流言虽惑众，无实害便不宜重刑惩治。",short:"无实害，不宜重刑。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"当严拿散播谣言之人，彻底禁绝流言。",short:"严拿传谣，禁绝流言。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"城门、宫城加派巡逻兵力，戒备防范。",short:"城门宫城增兵戒备。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"传令乡里长老，劝导乡民，安定人心。",short:"令乡老劝导，安定乡里。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"止谣重在安民，而非一味用刑",short:"安民为先，刑罚次之"}
  ],choices:[
    {id:"a",label:"严查抓捕传谣者",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严查抓捕传谣者」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"出榜安抚，不事株连",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「出榜安抚，不事株连」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}}
  ]},
{
  id:"evt_057",no:57,orig:"50",unlockYear:1,batch:1,
  category:"宫闱内廷",title:"宫中用度请裁不急之费",briefFull:"内侍都知奏宫中器用、陈设岁费渐增，请裁不急之费，户部议定额。",briefShort:"宫中器用岁费渐增，请裁不急之费。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宫中器用够用即可，增造则耗财力。",short:"器用够用，勿增靡费。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"御用器用规制有定，不可增造奢物。",short:"御用有制，不增奢物。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"工匠薪料出自国库，须立定额。",short:"工匠物料出库银，须定额。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"工匠出入宫禁，门禁须严加查验。",short:"工匠出入，门禁宜严。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"奢靡一开，风气难收。",short:"奢靡不可启。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"奉养宫闱，贵在简约",short:"宫闱宜简，戒奢省费"}
  ],choices:[
    {id:"a",label:"准其增造，令户部加赋供费",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「准其增造，令户部加赋供费」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"b",label:"驳回增造，罢不急之费",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「驳回增造，罢不急之费」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"只造礼器，罢造奢玩",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「只造礼器，罢造奢玩」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}}
  ]},
{
  id:"evt_058",no:58,orig:"25",unlockYear:1,batch:1,
  category:"宫闱内廷",title:"四妃仪制俸禄，礼制模糊起争执",briefFull:"礼官上奏，贵妃、淑妃、德妃、贤妃的仪仗、俸禄规制没有明确细则，引发争执。",briefShort:"礼官上奏，四妃仪仗俸禄规制未定，引发争执。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"厘定清晰等级，尊卑有序，遵循礼制。",short:"厘定等级，尊卑有序。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"四妃等差，需依典制划定仪仗俸禄，杜绝纷争。",short:"依典定等差，消弭争端。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"礼制条文明晰，才能避免日后后宫争竞。",short:"礼制分明，防日后争竞。"},
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"适度调和等级差距，免得后宫生出嫌隙。",short:"调和等差，免后宫生隙。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"同步拟定后宫朝见之时的护卫礼仪。",short:"同步拟定朝见护卫之礼。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"后宫等差重在分明，亦不宜悬殊过甚",short:"等差分明，勿令悬殊太过"}
  ],choices:[
    {id:"a",label:"严格厘定等级仪制",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「严格厘定等级仪制」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"适度缩小等级差异",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「适度缩小等级差异」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_059",no:59,orig:"S01",unlockYear:1,batch:1,
  category:"皇后相关",title:"外戚请托，求授地方美官",briefFull:"皇后父族有子弟，托人向宫中递话，恳请朝廷授予富庶州县官职，皇后左右为难，此事传入朝堂。",briefShort:"皇后外戚子弟托请，求富庶州县实缺。",
  proposerSeat:"huanghou",inner:false,anchor:"青澜道 · 望州·允湖县",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"huanghou",seatLabel:"皇后",stance:"neutral",full:"父族恳请，若直接应允，恐落外戚干政之讥；一味回绝，又伤亲情。",short:"应允则涉干政，回绝有伤亲情。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"外戚授官，当循常选，不可凭中宫私恩特授。",short:"授官须循铨选旧制。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"一旦开此先例，后续外戚请托将络绎不绝。",short:"开例则请托不绝。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"可授闲散清职，不可掌州县钱粮刑狱实权。",short:"可授清散闲职，不与实权。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"外戚无功得官，士民非议四起。",short:"无功授官，招朝野非议。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"中宫贵戚，恩宜厚，权不可轻予",short:"厚恩外戚，慎予权柄"}
  ],choices:[
    {id:"a",label:"严词回绝，不许特授官职",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严词回绝，不许特授官职」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"授予清闲无实权文散官",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「授予清闲无实权文散官」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"准许参选，和普通士子一同铨选",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「准许参选，和普通士子一同铨选」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_060",no:60,orig:"S05",unlockYear:1,batch:1,
  category:"皇后相关",title:"皇后请拨宫中钱粮抚恤宗室孤寡",briefFull:"皇后闻宗室寡居命妇、孤女衣食难继，请拨宫中钱粮遣使抚恤，不烦出宫。",briefShort:"皇后请拨宫中钱粮，遣使抚恤宗室孤寡。",
  proposerSeat:"huanghou",inner:false,anchor:"京畿道 · 京兆府宗室宅第",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"huanghou",seatLabel:"皇后",stance:"neutral",full:"同为宗眷，孤寡无依，于心不忍，想亲自抚慰。",short:"怜其孤苦，意欲亲往抚慰。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"中宫不必出宫，仪制所限。",short:"中宫出宫，仪制繁复。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"遣使慰抚，护卫简便，不烦中宫涉险。",short:"出行安保压力巨大。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"可由内廷拨付抚恤钱粮，不必亲自出行。",short:"遣内侍送钱粮即可。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"中宫遣使抚恤，亦彰仁厚。",short:"亲往可显仁厚。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"仁心可嘉，当兼顾礼法安危",short:"仁心可贵，礼法为先"}
  ],choices:[
    {id:"a",label:"增拨宫中钱粮，遣使抚恤",hint:"库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3.7, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 2.4}, "authority": -0.7, "note": "廷议定「增拨宫中钱粮，遣使抚恤」：库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等。"}},
    {id:"b",label:"于岁供内支给，遣内侍慰问",hint:"库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3.7, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 2.4}, "authority": -0.7, "note": "廷议定「于岁供内支给，遣内侍慰问」：库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等。"}},
    {id:"c",label:"驳回，宗室孤寡由有司赈济",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「驳回，宗室孤寡由有司赈济」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_061",no:61,orig:"E04",unlockYear:8,batch:2,
  category:"边事军政",title:"河湟部遣使请内附",briefFull:"西戎河湟部遣使，请举部内附，求赐官爵、给粮。",briefShort:"西戎河湟部请举部内附，求官爵粮米。",
  proposerSeat:"shangshuling",inner:false,anchor:"瀚宁道 · 靖瀚府（河湟部东境，近瀚宁道）",anchorDaoIds:["hanning"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"support",full:"纳其内附，可拓西疆，然安置须得法。",short:"纳其内附，可拓西疆。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"半农半牧之部，最易收服，亦最易复叛，须驻军。",short:"半农半牧，最易复叛，须驻军。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"可授其酋长虚职，留质子，分散部众。",short:"授酋长虚职，留质子。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"内附之礼，当备册封仪注。",short:"内附之礼，当备册封。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"部众入境，恐与边民争地。",short:"部众入境，恐争边地。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"招徕远人，恩威并施",short:"招徕远人，恩威并施"}
  ],choices:[
    {id:"a",label:"接纳册封，分散安置",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「接纳册封，分散安置」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"拒其内附，严守边关",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"xirong": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「拒其内附，严守边关」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"只受其质子，不纳部众",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「只受其质子，不纳部众」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_062",no:62,orig:"E05",unlockYear:8,batch:2,
  category:"边事军政",title:"请修烽燧、置斥候",briefFull:"边地烽燧年久失修，斥候不足，请增置。",briefShort:"边地烽燧失修、斥候不足，请增置。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 镇戎军诸堡",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"烽燧不举，则敌至而不知。",short:"烽燧不举，敌至而不知。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"修筑烽燧须征夫取材。",short:"修筑烽燧，须征夫取材。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"常年养斥候，开支不轻。",short:"常年养斥候，开支不轻。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"先修要道烽燧，次要者缓。",short:"先修要道，次要者缓。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"耳目不广，兵家大忌",short:"耳目不广，兵家大忌"}
  ],choices:[
    {id:"a",label:"全面修烽燧、增斥候",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「全面修烽燧、增斥候」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"只修要道烽燧",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「只修要道烽燧」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"c",label:"暂缓，节省财用",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓，节省财用」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_063",no:63,orig:"E06",unlockYear:8,batch:2,
  category:"边事军政",title:"军器朽坏，请整顿打造",briefFull:"军器监奏，边军弓弩刀甲多朽坏，请拨款整顿。",briefShort:"边军弓弩刀甲多朽坏，请拨款整顿。",
  proposerSeat:"bingbu",inner:false,anchor:"京畿道 · 京兆府军器监",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"器不利则士不勇，须急修。",short:"器不利则士不勇。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"打造军器，耗费甚巨。",short:"打造军器，耗费甚巨。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"可征匠户定额打造，岁课验收。",short:"征匠户定额打造，岁课验收。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"严防匠官虚报数目、以劣充良。",short:"严防虚报数目、以劣充良。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"兵者凶器，不可不备",short:"兵者凶器，不可不备"}
  ],choices:[
    {id:"a",label:"全额拨款整顿",hint:"库银有耗、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "note": "廷议定「全额拨款整顿」：库银有耗、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"定额逐年更换",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「定额逐年更换」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}},
    {id:"c",label:"暂缓，先修紧要",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓，先修紧要」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_064",no:64,orig:"E07",unlockYear:8,batch:2,
  category:"边事军政",title:"边市初开，商旅遭劫",briefFull:"边市初开，商队遭马贼劫掠，商贾请官府护市。",briefShort:"边市初开，商队遭马贼劫掠。",
  proposerSeat:"hubu",inner:false,anchor:"朔方道 · 镇戎军·安边堡边市",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"边市初兴，商旅不安则市废。",short:"商旅不安，则边市废。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"须设市监兵，护市兼察奸细。",short:"设市监兵，护市兼察奸细。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"oppose",full:"劫掠者依律处断，不可纵。",short:"劫掠者依律处断。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"商贾裹足，边民失其生计。",short:"商贾裹足，边民失业。"},
    {seat:"sangong",seatLabel:"三公",stance:"support",full:"通商以安边，护市以安商",short:"通商安边，护市安商"}
  ],choices:[
    {id:"a",label:"设市监兵护市",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「设市监兵护市」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"严缉马贼，悬赏捕拿",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严缉马贼，悬赏捕拿」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"暂闭边市，待边靖再开",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂闭边市，待边靖再开」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_065",no:65,orig:"E08",unlockYear:8,batch:2,
  category:"边事军政",title:"逃卒聚谷为盗",briefFull:"边军逃卒聚于山谷为盗，劫掠行旅，请旨剿抚。",briefShort:"边军逃卒聚谷为盗，请旨剿抚。",
  proposerSeat:"bingbu",inner:false,anchor:"承平道 · 嵩州山区",anchorDaoIds:["chengping"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"逃卒为盗，军法当严。",short:"逃卒为盗，军法当严。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"首恶必办，胁从可赦。",short:"首恶必办，胁从可赦。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"清核军籍，断其根源。",short:"清核军籍，断其根源。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"山中饥民附之，一味剿杀恐激变。",short:"饥民附之，剿杀恐激变。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"剿抚并用，方不失民心",short:"剿抚并用，不失民心"}
  ],choices:[
    {id:"a",label:"发兵进剿",hint:"库银稍裕、民心受压、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": 19200, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02, "troops": 420, "armyMorale": 2.1}, "favor": {"haoqiang": 1, "qingliu": -1, "xungui": 1.4}, "frontier": {"nanman": {"pressure": -4.2}}, "note": "廷议定「发兵进剿」：库银稍裕、民心受压、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"招抚为首，赦其胁从",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「招抚为首，赦其胁从」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"清核军籍，断逃之源",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「清核军籍，断逃之源」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_066",no:66,orig:"E09",unlockYear:8,batch:2,
  category:"边事军政",title:"请设水寨，防海盗内犯",briefFull:"海盗渐炽，沿海州县请设水寨、练水军。",briefShort:"海盗渐炽，沿海请设水寨、练水军。",
  proposerSeat:"bingbu",inner:false,anchor:"青澜道 · 明澜府·安浦县水寨",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"水寨一成，海盗难以内犯。",short:"水寨一成，海盗难犯。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"造船募水军，耗费不赀。",short:"造船募军，耗费不赀。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"可修旧船，先备其半。",short:"先修旧船，备其半。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"渔户可募为水手，兼给口粮。",short:"募渔户为水手，给口粮。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"海防不立，则沿海无宁岁",short:"海防不立，沿海无宁岁"}
  ],choices:[
    {id:"a",label:"设立水寨，编练水军",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「设立水寨，编练水军」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}},
    {id:"b",label:"修缮旧船，量力设防",hint:"库银有耗、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "note": "廷议定「修缮旧船，量力设防」：库银有耗、边备增强、士气稍振、勋贵称善。"}},
    {id:"c",label:"暂缓，令沿海自守",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂缓，令沿海自守」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_067",no:67,orig:"31",unlockYear:8,batch:2,
  category:"边事军政",title:"海商请开近海通商口岸",briefFull:"沿海海商联名上书，请求开放一处近海口岸，准许民间近海贸易，官府抽税。",briefShort:"海商请开近海口岸，通商抽税。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 · 明澜府·安浦县",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"开海抽税，可添国库新财源。",short:"市舶税可充实国库。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"海贸混杂，容易藏匿逃犯、走私禁物。",short:"易藏走私逃犯。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"海外蕃商入境，需定接待礼则。",short:"外商入境，立定礼规。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"近海港口要设海防，防备海盗。",short:"配套海防，防备海盗。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"设立市舶官吏，防止官吏贪墨税银。",short:"设官监税，杜绝贪腐。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"海贸兴盛，沿海百姓可依海为生。",short:"沿海百姓可赖海谋生。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"开海有利财货，海防不可松懈",short:"通商取利，海防为先"}
  ],choices:[
    {id:"a",label:"准设口岸，开放近海贸易",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「准设口岸，开放近海贸易」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"严海禁，不许民间出海",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严海禁，不许民间出海」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"设临时口岸，限时管控",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「设临时口岸，限时管控」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_068",no:68,orig:"32",unlockYear:8,batch:2,
  category:"边事军政",title:"海盗袭扰沿海，地方请募乡勇巡海",briefFull:"海盗屡次劫掠沿海村镇，地方官请求招募沿海渔民为乡勇，自备船只巡海捕盗。",briefShort:"海盗扰海，地方请募渔勇巡海捕盗。",
  proposerSeat:"shumishi",inner:false,anchor:"青澜道 · 明澜府·通济县沿海村镇",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"渔民熟悉海道，巡海捕盗事半功倍。",short:"渔民熟海道，捕盗便利。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"渔民掌船聚于海上，日久恐难管束。",short:"海上聚人，管束为难。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"可配发少量兵器，由武官统一统领。",short:"配兵器，归武官统辖。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"自筹船只，不用国库出钱，减轻负担。",short:"民船自备，不耗国库。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"御史定期巡查，防止借捕盗之名劫掠商船。",short:"严查借捕盗劫掠商船。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"渔户本以捕鱼为生，巡海会耽误本业。",short:"耽误渔户本业生计。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"以民御盗固是权宜，法度不可缺失",short:"权宜之策，法度不可松弛"}
  ],choices:[
    {id:"a",label:"准许招募渔勇巡海",hint:"库银有耗、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "note": "廷议定「准许招募渔勇巡海」：库银有耗、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"驳回，由水师专职剿盗",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「驳回，由水师专职剿盗」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}},
    {id:"c",label:"水师为主，渔勇辅助，严加管束",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「水师为主，渔勇辅助，严加管束」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}}
  ]},
{
  id:"evt_069",no:69,orig:"M30",unlockYear:8,batch:2,
  category:"边事军政",title:"军器增造",briefFull:"军器朽坏，请增造新械。",briefShort:"军器朽坏，请增造新械。",
  proposerSeat:"bingbu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"军器朽钝，请增造新械。",short:"军器朽钝，请增造新械。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"造械须铁须匠，非旦夕可就。",short:"造械须铁须匠，非旦夕可就。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"增造之费，须议所出。",short:"增造之费，须议所出。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"器不利，则兵虽众无益",short:"器不利，兵虽众无益"}
  ],choices:[
    {id:"a",label:"广设作坊，增造军器",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「广设作坊，增造军器」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}},
    {id:"b",label:"只修旧械，不造新器",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只修旧械，不造新器」：因势利导，影响有限。"}},
    {id:"c",label:"令边军自造，朝廷给料",hint:"库银有耗、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "note": "廷议定「令边军自造，朝廷给料」：库银有耗、边备增强、士气稍振、勋贵称善。"}}
  ]},
{
  id:"evt_070",no:70,orig:"M33",unlockYear:8,batch:2,
  category:"边事军政",title:"马价之争",briefFull:"边市马价腾贵，请定其价。",briefShort:"边市马价腾贵，请定其价。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 镇戎军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"马价太贵，边军不能充。",short:"马价太贵，边军不能充。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"定价则马不至，边市即空。",short:"定价则马不至，边市即空。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"马价由马户把持，非官所能定",short:"马价由马户把持"}
  ],choices:[
    {id:"a",label:"官定马价，平价和买",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「官定马价，平价和买」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"听其市价，只抽其税",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「听其市价，只抽其税」：因势利导，影响有限。"}},
    {id:"c",label:"以茶盐易马，不付钱",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「以茶盐易马，不付钱」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_071",no:71,orig:"E12",unlockYear:8,batch:2,
  category:"财赋民生",title:"青黄不接，请开仓平粜",briefFull:"春夏青黄不接，粮价腾贵，请开官仓平粜。",briefShort:"青黄不接，粮价腾贵，请开仓平粜。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府—元州（丰稷县）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"开仓平粜，可抑粮价。",short:"开仓平粜，可抑粮价。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"仓储已旧，须修廒防霉。",short:"仓储已旧，须修廒防霉。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"派员监粜，防豪强囤积。",short:"派员监粜，防豪强囤积。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"平粜只及城市，乡野未沾其惠。",short:"平粜只及城市，乡野未沾。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"粮价稳，则人心安",short:"粮价稳，则人心安"}
  ],choices:[
    {id:"a",label:"开仓平粜，遍及城乡",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「开仓平粜，遍及城乡」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"只粜京师，余者缓议",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只粜京师，余者缓议」：因势利导，影响有限。"}},
    {id:"c",label:"暂不开仓，留备军需",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「暂不开仓，留备军需」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_072",no:72,orig:"E13",unlockYear:8,batch:2,
  category:"财赋民生",title:"铸新钱，旧钱纷杂",briefFull:"民间钱币轻重不一，私铸盛行，请铸新钱统一。",briefShort:"民间钱币轻重不一、私铸盛行，请铸新钱。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府钱监",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"钱法不一，则物价难平。",short:"钱法不一，物价难平。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"私铸之罪，当重惩。",short:"私铸之罪，当重惩。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"铸钱须开炉置局，费工甚巨。",short:"开炉置局，费工甚巨。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"新钱一出，旧钱折价，小民先受其损。",short:"新钱一出，小民先损。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"钱者，民之命脉，不可轻变",short:"钱者民命，不可轻变"}
  ],choices:[
    {id:"a",label:"开炉铸新钱，禁用旧钱",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「开炉铸新钱，禁用旧钱」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"新旧并行，渐次收兑",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「新旧并行，渐次收兑」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"暂不铸，只严禁私铸",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「暂不铸，只严禁私铸」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_073",no:73,orig:"E14",unlockYear:8,batch:2,
  category:"财赋民生",title:"请定盐铁茶三课额",briefFull:"盐、铁、茶三税课额不明，课吏任意增损，请定常额。",briefShort:"盐铁茶三税课额不明，课吏任意增损。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 / 承平道 / 宣和道 · 明澜府（盐）、嵩州（铁）、怀川府（茶）",anchorDaoIds:["qinglan", "xuanhe", "chengping"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"三课有常额，则吏不能私增。",short:"三课有常额，吏不能私增。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"课额既定，违者以贪论。",short:"课额既定，违者以贪论。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"立课额于州县，使民知数。",short:"立课额于州县，使民知数。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"山泽之利多归豪家，课额须核。",short:"山泽之利，多归豪家。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"取之有度，用之有节",short:"取之有度，用之有节"}
  ],choices:[
    {id:"a",label:"定三课常额，明示于民",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「定三课常额，明示于民」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"仍旧例，由地方酌定",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「仍旧例，由地方酌定」：因势利导，影响有限。"}},
    {id:"c",label:"增课以充国用",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「增课以充国用」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_074",no:74,orig:"E15",unlockYear:8,batch:2,
  category:"财赋民生",title:"流民复业，请给种牛",briefFull:"战乱之后流民渐归，田荒无种，请给种子耕牛。",briefShort:"流民渐归而田荒无种，请给种子耕牛。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 昭州（云溪、崇善一带）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"给种给牛，可促复业。",short:"给种给牛，可促复业。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"耕牛须购于牧地，耗费不轻。",short:"耕牛须购，耗费不轻。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"严防胥吏冒领，转卖种牛。",short:"严防冒领、转卖种牛。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡族愿助佃户，官府不必尽给。",short:"乡族愿助佃户，不必尽给。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"民归田，则赋有出",short:"民归田，则赋有出"}
  ],choices:[
    {id:"a",label:"官给种牛，三年还本",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「官给种牛，三年还本」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"劝乡族相助，官给其半",hint:"库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3.7, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 2.4}, "authority": -0.7, "note": "廷议定「劝乡族相助，官给其半」：库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等。"}},
    {id:"c",label:"不给，听民自复",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「不给，听民自复」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_075",no:75,orig:"35",unlockYear:8,batch:2,
  category:"财赋民生",title:"矿冶户请愿，放宽铁矿开采禁令",briefFull:"铁矿冶户上书，山地铁矿封禁严苛，农具、铁器原料不足，请求适度放宽开采限制。",briefShort:"冶户请放宽铁矿开采禁令，补足铁器原料。",
  proposerSeat:"hubu",inner:false,anchor:"承平道 · 嵩州·绥源县",anchorDaoIds:["chengping"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"铁矿开采征税，可增财利。",short:"矿税可增益国库。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"铁矿亦为军器原料，放任开采恐流入私造兵器之手。",short:"铁可铸兵，不可放任。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"私铁造甲、铸兵器，是重罪，巡查要跟上。",short:"严查私铸兵器。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"农具铁器依赖铁矿，封禁过严，民生不便。",short:"铁供农具，封禁过严不便民生。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"划定官矿、民矿边界，造册登记。",short:"划定矿界，登记在册。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"开矿容易破坏山林，引发矿民聚集生事。",short:"矿民聚集，易生事端。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"铁利便民，亦不可忘武备之防",short:"便民取利，不忘兵器之戒"}
  ],choices:[
    {id:"a",label:"放宽矿禁，登记开采",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「放宽矿禁，登记开采」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"维持封禁，官矿专营",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「维持封禁，官矿专营」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"限定区域，定额开采",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「限定区域，定额开采」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_076",no:76,orig:"38",unlockYear:8,batch:2,
  category:"财赋民生",title:"江南桑蚕兴盛，提议改桑税为丝帛实物",briefFull:"江南桑蚕之地，户部提议，当地赋税不再征钱，改为直接征收丝帛，供给宫廷、官用。",briefShort:"户部请江南桑乡赋税改征丝帛。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 · 望州·绥禾县",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"就地收丝帛，省去花钱采购的环节。",short:"就地收丝，省去采买。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"礼服、祭祀礼器用料，可直接取自贡丝。",short:"可供礼用、宫廷织物。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"官吏验收丝帛，容易挑剔品级，盘剥蚕户。",short:"验收易生苛索盘剥。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"定丝帛品级标准，御史定期查验。",short:"立定品级，定期核查。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"蚕户收成有丰歉，强征丝帛，歉年难支。",short:"蚕收有歉，强征为难。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"因地制宜固善，不可困小民于歉岁",short:"因地制宜，勿忘歉岁恤民"}
  ],choices:[
    {id:"a",label:"江南改征丝帛实物",hint:"因势利导，影响有限",style:"primary",effect:{"note": "廷议定「江南改征丝帛实物」：因势利导，影响有限。"}},
    {id:"b",label:"依旧征钱，官府自行采买",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「依旧征钱，官府自行采买」：因势利导，影响有限。"}},
    {id:"c",label:"丰年征丝，歉岁折钱",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「丰年征丝，歉岁折钱」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}}
  ]},
{
  id:"evt_077",no:77,orig:"M29",unlockYear:8,batch:2,
  category:"财赋民生",title:"漕粮改折",briefFull:"漕粮转输耗费，请改折银。",briefShort:"漕粮转输耗费，请改折银。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 临州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"漕粮折银，可省转运之费。",short:"折银可省转运之费。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"漕渠岁修，仍需人力。",short:"漕渠岁修，仍需人力。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"折银则粮价操于商贾。",short:"折银则粮价操于商贾。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"折银之数，须防州县加派",short:"折银之数，须防加派"}
  ],choices:[
    {id:"a",label:"尽改折银，岁解京师",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「尽改折银，岁解京师」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"半折半运，以稳粮价",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「半折半运，以稳粮价」：因势利导，影响有限。"}},
    {id:"c",label:"仍运本色，不改旧制",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「仍运本色，不改旧制」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_078",no:78,orig:"M31",unlockYear:8,batch:2,
  category:"财赋民生",title:"招抚流民",briefFull:"流民载道，请招抚复业。",briefShort:"流民载道，请招抚复业。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 · 淳州、望州",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"流民不归田，赋无所出。",short:"流民不归田，赋无所出。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"可令州县给牛种，招之复业。",short:"给牛种，招之复业。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"流民多聚于城，恐生事端",short:"流民聚于城，恐生事端"}
  ],choices:[
    {id:"a",label:"给牛种，招抚复业",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「给牛种，招抚复业」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"募流民为兵",hint:"库银稍裕、民心受压、边备增强、士气稍振、赋基稍增等",style:"danger",effect:{"silver": 19200, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02, "troops": 420, "armyMorale": 2.1}, "favor": {"haoqiang": 1, "qingliu": -1, "xungui": 1.4}, "note": "廷议定「募流民为兵」：库银稍裕、民心受压、边备增强、士气稍振、赋基稍增等。"}},
    {id:"c",label:"驱还本籍，不给他给",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「驱还本籍，不给他给」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_079",no:79,orig:"M34",unlockYear:8,batch:2,
  category:"财赋民生",title:"仓廪亏空",briefFull:"州县仓廪亏空，请追补。",briefShort:"州县仓廪亏空，请追补。",
  proposerSeat:"hubu",inner:false,anchor:"宣和道 · 宁州、泰州",anchorDaoIds:["xuanhe"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"仓廪账实不符，亏空甚巨。",short:"账实不符，亏空甚巨。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"当遣使核仓，追其侵盗。",short:"遣使核仓，追其侵盗。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"侵盗仓粮，依律论罪。",short:"侵盗仓粮，依律论罪。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"州县亏空多是上官挪用，追之则牵连甚广",short:"亏空多由上官挪用"}
  ],choices:[
    {id:"a",label:"遣使核仓，追补亏空",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣使核仓，追补亏空」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只追新亏，旧者宽免",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「只追新亏，旧者宽免」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"责州县自补，不问其由",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「责州县自补，不问其由」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_080",no:80,orig:"E17",unlockYear:8,batch:2,
  category:"吏治监察",title:"新科取士，请定名额",briefFull:"首开科试，请定取士名额、分道定额。",briefShort:"首开科试，请定名额、分道定额。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 京兆府贡院",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"名额太多则滥，太少则遗才。",short:"名额太多则滥，太少遗才。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"分道定额，可兼顾边远。",short:"分道定额，兼顾边远。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"严防考官徇私、举子挟书。",short:"严防徇私、挟书。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"寒门路远，赴京艰难，宜宽其限。",short:"寒门路远，宜宽其限。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"取士以公，天下乃服",short:"取士以公，天下乃服"}
  ],choices:[
    {id:"a",label:"分道定额，稍宽边远",hint:"库银有耗、民心稍升、流民稍安、吏治稍清、清流称善等",style:"primary",effect:{"silver": -24400, "morale": 3.7, "county": {"refugees": -8, "corruption": -2.8}, "favor": {"qingliu": 3.4, "imperial": 1, "shijia": 0.7}, "note": "廷议定「分道定额，稍宽边远」：库银有耗、民心稍升、流民稍安、吏治稍清、清流称善等。"}},
    {id:"b",label:"定额从严，宁缺毋滥",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「定额从严，宁缺毋滥」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"不定额，视才而取",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「不定额，视才而取」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_081",no:81,orig:"E18",unlockYear:8,batch:2,
  category:"吏治监察",title:"地方官缺员过半",briefFull:"州县缺员甚多，政务废弛，请速铨补。",briefShort:"州县缺员甚多，政务废弛，请速铨补。",
  proposerSeat:"libu_personnel",inner:false,anchor:"承平道 · 嵩州、良州（偏远缺员州县）",anchorDaoIds:["chengping"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"缺员过众，政令难行。",short:"缺员过众，政令难行。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"可选士人暂摄，待铨选补实。",short:"选士暂摄，待铨选补实。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"暂摄者亦须考绩，不可久任。",short:"暂摄者亦须考绩。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"补官即增俸禄，须备其费。",short:"补官增俸，须备其费。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"官不缺，则民不扰",short:"官不缺，则民不扰"}
  ],choices:[
    {id:"a",label:"速行铨选，尽数补实",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「速行铨选，尽数补实」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"择士人暂摄，候补",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「择士人暂摄，候补」：因势利导，影响有限。"}},
    {id:"c",label:"并省州县，减官省费",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「并省州县，减官省费」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}}
  ]},
{
  id:"evt_082",no:82,orig:"E19",unlockYear:8,batch:2,
  category:"吏治监察",title:"请立巡察新规",briefFull:"御史中丞请立巡察新规，明定巡察官权责与期限。",briefShort:"请立巡察新规，明定权责与期限。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 京兆府（御史台）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"巡察无规，则或扰民，或废职。",short:"巡察无规，或扰民或废职。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"巡察结果须入考课，方有实效。",short:"巡察结果入考课。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"期限宜短，久则生弊。",short:"期限宜短，久则生弊。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"巡察频下，州县疲于迎送。",short:"巡察频下，州县疲于迎送。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"法立而后行，事乃有章",short:"法立而后行"}
  ],choices:[
    {id:"a",label:"立巡察新规，限期一年",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「立巡察新规，限期一年」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"宽其期限，重实效",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「宽其期限，重实效」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"暂不立规，循旧而行",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂不立规，循旧而行」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_083",no:83,orig:"E20",unlockYear:8,batch:2,
  category:"吏治监察",title:"新旧两派初相攻讦",briefFull:"新进之士与先朝旧臣各结一党，朝堂渐分两派。",briefShort:"新进与旧臣各结一党，朝堂渐分两派。",
  proposerSeat:"shangshuling",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"两派相攻，政事必滞。",short:"两派相攻，政事必滞。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"结党营私，当察其迹。",short:"结党营私，当察其迹。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"调和众议，使各尽其才。",short:"调和众议，各尽其才。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"朝中党争，波及地方用人。",short:"朝中党争，波及地方。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"党同伐异，国之蠹也",short:"党同伐异，国之蠹也"}
  ],choices:[
    {id:"a",label:"严察结党，调离挑事者",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严察结党，调离挑事者」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"两派并用，各授其职",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「两派并用，各授其职」：因势利导，影响有限。"}},
    {id:"c",label:"独任新进，尽罢旧臣",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「独任新进，尽罢旧臣」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}}
  ]},
{
  id:"evt_084",no:84,orig:"40",unlockYear:8,batch:2,
  category:"吏治监察",title:"乡绅把持地方讼事，私设私堂审案",briefFull:"地方豪强乡绅私设公堂，自行决断邻里纠纷，不赴县衙告状，侵夺官府刑权。",briefShort:"乡绅私设堂所，私自裁断民间讼事。",
  proposerSeat:"xingbu",inner:false,anchor:"承平道 · 熙和府·清谷县",anchorDaoIds:["chengping"],
  speeches:[
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"刑狱是朝廷专属权，私审讼事，当严加禁绝。",short:"刑狱属朝廷，私审当禁。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"严查纵容乡绅的地方知县，一并追责。",short:"追责纵容的地方官。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"oppose",full:"乡绅多掌地方田产，一味强压，恐生抵触。",short:"强压大族，易生抵触。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡绅调处小事，可补县衙不及，不必全禁。",short:"小事调停，补县衙不足。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"小事许其调处，刑罪大案必须归官。",short:"小事可劝，刑案必归官府。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"权柄在官府，乡绅只可调停，不可断狱",short:"断狱之权在公，乡绅只可调停"}
  ],choices:[
    {id:"a",label:"严令禁止，查办私堂",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严令禁止，查办私堂」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"小事听其调处，重案归官",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「小事听其调处，重案归官」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"放任不管，以乡治乡",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「放任不管，以乡治乡」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_085",no:85,orig:"41",unlockYear:8,batch:2,
  category:"吏治监察",title:"举荐制弊端丛生，多有请托徇私",briefFull:"吏部上奏，现行举荐入仕的路子，人情请托泛滥，很多无才之人被举荐为官。",briefShort:"举荐入仕多有请托徇私，吏部请议新规。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"收紧举荐名额，举荐人要连带担责。",short:"限名额，举荐者连坐。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"每一次举荐，都要御史复核才生效。",short:"举荐必经御史复核。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"减少举荐，加重科举取士比重。",short:"减举荐，重科举。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"寒门无科举门路，举荐是上升通道，不宜过严。",short:"举荐是寒门出路，不宜过苛。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"取士求贤，不可堵寒门之路，亦不可开徇私之门",short:"广纳贤才，防人情徇私"}
  ],choices:[
    {id:"a",label:"收紧举荐，连带追责",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「收紧举荐，连带追责」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"削减举荐，偏重科举",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「削减举荐，偏重科举」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"维持举荐，加御史复核",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「维持举荐，加御史复核」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_086",no:86,orig:"42",unlockYear:8,batch:2,
  category:"吏治监察",title:"地方佐官缺位，主官独揽一县之权",briefFull:"多地县丞、主簿长期空缺，县令一人独掌钱粮刑狱，缺少制衡。",briefShort:"县佐官长期空缺，县令独掌县政。",
  proposerSeat:"libu_personnel",inner:false,anchor:"承平道 / 泰宁道 · 嵩州、丰州偏远小县",anchorDaoIds:["taining", "chengping"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"尽快铨选补授佐官，完善县署建制。",short:"尽快铨选补授佐官。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"无佐贰制衡，县令极易贪腐专断，御史重点巡察。",short:"无制衡，易专断贪腐。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"缺官则俸禄开支少，省国库支出。",short:"缺官可省俸禄开销。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"小县事简，不必强设佐官。",short:"小县事简，不必添官。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"紧要大县优先补官，偏远小县可酌情简省。",short:"繁剧大县优先补员。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"官制贵在相维，独权最易生弊",short:"官贵相制，独权多弊"}
  ],choices:[
    {id:"a",label:"一律补齐佐贰官员",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「一律补齐佐贰官员」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"大县补官，小县简省",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「大县补官，小县简省」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"暂不补官，加强御史巡察",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「暂不补官，加强御史巡察」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_087",no:87,orig:"M35",unlockYear:8,batch:2,
  category:"吏治监察",title:"监司互劾",briefFull:"诸道监司互相弹劾，是非难辨。",briefShort:"诸道监司互相弹劾，是非难辨。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"青澜道 / 宣和道 · 明澜府、怀川府",anchorDaoIds:["qinglan", "xuanhe"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"两道监司互劾，请遣使核之。",short:"两道互劾，请遣使核之。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"监司相攻，非国之福。",short:"监司相攻，非国之福。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"可调其一，以息争端",short:"调其一，以息争端"}
  ],choices:[
    {id:"a",label:"遣使核之，各正其罪",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣使核之，各正其罪」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"两皆调任，不深究",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「两皆调任，不深究」：因势利导，影响有限。"}},
    {id:"c",label:"各贬其职，以儆效尤",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「各贬其职，以儆效尤」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}}
  ]},
{
  id:"evt_088",no:88,orig:"M36",unlockYear:8,batch:2,
  category:"吏治监察",title:"科举舞弊",briefFull:"科举榜发，物议沸腾，谓有请托。",briefShort:"科举榜发，物议沸腾，谓有请托。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"榜发物议，请复试。",short:"榜发物议，请复试。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"考官受赇，宜付狱。",short:"考官受赇，宜付狱。"},
    {seat:"hanlin",seatLabel:"翰林院学士",stance:"neutral",full:"复试以文，可服众心。",short:"复试以文，可服众心。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"应试者多出大族，复试未必能尽革",short:"应试多出大族，复试难尽革"}
  ],choices:[
    {id:"a",label:"复试重考，黜落滥进",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「复试重考，黜落滥进」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"b",label:"只罪考官，榜仍其旧",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只罪考官，榜仍其旧」：因势利导，影响有限。"}},
    {id:"c",label:"尽罢此科，另期再举",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「尽罢此科，另期再举」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_089",no:89,orig:"E23",unlockYear:8,batch:2,
  category:"礼制宗藩",title:"册立储君",briefFull:"国本未定，朝臣请早立储君，以安天下。",briefShort:"国本未定，朝臣请早立储君。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"储位早定，人心乃安。",short:"储位早定，人心乃安。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"册立之礼，当备其仪。",short:"册立之礼，当备其仪。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"择贤而立，不必拘长幼。",short:"择贤而立，不拘长幼。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"立长则名正，免诸王觊觎。",short:"立长则名正。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"国本一定，则社稷稳",short:"国本一定，社稷乃稳"}
  ],choices:[
    {id:"a",label:"立长，以定名分",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「立长，以定名分」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"择贤而立",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「择贤而立」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"暂缓，待诸王长成",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「暂缓，待诸王长成」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_090",no:90,orig:"46",unlockYear:8,batch:2,
  category:"礼制宗藩",title:"名士大儒，请赐文庙从祀",briefFull:"地方士人联名上书，为当代大儒请奏，请求将其牌位入文庙从祀。",briefShort:"士人为大儒请文庙从祀。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府文庙",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"文庙从祀事关道统，要考据其学说，群臣合议。",short:"事关道统，合议考据。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"从祀为千古荣典，不可轻易应允。",short:"荣典重大，不宜轻许。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"核查此人品行，有无私议、非议朝政之言。",short:"核查品行言论。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"大儒教化世人，应当旌表从祀。",short:"教化有功，宜入文庙。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"从祀关乎千秋道统，不可仓促定论",short:"千秋典制，慎之又慎"}
  ],choices:[
    {id:"a",label:"准予从祀文庙",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「准予从祀文庙」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"驳回，只给旌表、赐匾额",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「驳回，只给旌表、赐匾额」：因势利导，影响有限。"}},
    {id:"c",label:"群臣合议，待后世再议",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「群臣合议，待后世再议」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_091",no:91,orig:"M32",unlockYear:8,batch:2,
  category:"礼制宗藩",title:"豪强田庄隐漏，请核田定赋",briefFull:"青澜道豪强田庄隐漏田亩、规避赋役，礼部与户部请核田定赋，勿使小民独困。",briefShort:"豪强田庄隐漏，请核田定赋。",
  proposerSeat:"libu_rites",inner:false,anchor:"青澜道 · 明澜府、云州",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"豪强隐田之多，恐亏国赋。",short:"豪强隐田之多，恐亏国赋。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"隐田不税，国用受损。",short:"隐田不税，国用受损。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"诡寄田产者，当禁。",short:"诡寄田产者，当禁。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡民倚田为生，骤核隐田，恐激民怨。",short:"骤核隐田，恐激民怨。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"隐田之事，宜渐核，不可骤扰",short:"隐田之事，宜渐核"}
  ],choices:[
    {id:"a",label:"清查隐田，括其诡寄",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「清查隐田，括其诡寄」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只禁诡寄，不骤清丈",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只禁诡寄，不骤清丈」：因势利导，影响有限。"}},
    {id:"c",label:"改行加赋，隐田一概勿问",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「改行加赋，隐田一概勿问」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_092",no:92,orig:"E24",unlockYear:8,batch:2,
  category:"灾异舆情",title:"春旱，请开仓平粜",briefFull:"春旱不雨，麦禾将枯，户部请开仓平粜、遣官勘灾，毋徒事祷祈。",briefShort:"春旱伤麦，请开仓平粜、勘灾。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府社稷坛",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"开仓平粜，以济春荒。",short:"开仓平粜，以济春荒。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"平粜之外，须遣官勘灾。",short:"平粜之外，须遣官勘灾。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"查地方有无匿灾不报。",short:"查地方匿灾不报。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡民已掘井自救，官须助之。",short:"乡民掘井自救，官须助之。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"备荒恤民，不可徒事虚文",short:"备荒恤民，不可徒事虚文"}
  ],choices:[
    {id:"a",label:"开仓平粜，遣官勘灾",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -24400, "morale": 3.7, "county": {"refugees": -8, "corruption": -2.8}, "favor": {"qingliu": 3.4, "imperial": 1, "shijia": 0.7}, "dao": {"relieveDisaster": true}, "note": "廷议定「开仓平粜，遣官勘灾」：库银有耗、民心稍升、灾情得纾、流民稍安、吏治稍清等。"}},
    {id:"b",label:"修省庶政，量给赈粮",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「修省庶政，量给赈粮」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"c",label:"调邻道粮平粜，不重虚礼",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「调邻道粮平粜，不重虚礼」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}}
  ]},
{
  id:"evt_093",no:93,orig:"E25",unlockYear:8,batch:2,
  category:"灾异舆情",title:"京畿地震，宫室倾颓",briefFull:"京畿地震，宫室民庐倾颓，请议修葺与抚恤。",briefShort:"京畿地震，宫室民庐倾颓，请议修葺抚恤。",
  proposerSeat:"gongbu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"宫室民庐俱损，须分急缓修葺。",short:"宫室民庐俱损，分急缓修葺。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"抚恤与修葺并举，费出不赀。",short:"抚恤与修葺并举，费出不赀。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"严防奸人趁乱劫掠。",short:"严防奸人趁乱劫掠。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"宫城受损，宿卫须加严。",short:"宫城受损，宿卫加严。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"天变之后，当修政以应",short:"天变之后，当修政以应"}
  ],choices:[
    {id:"a",label:"先修民庐，缓修宫室",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「先修民庐，缓修宫室」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"宫室民庐并修",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「宫室民庐并修」：因势利导，影响有限。"}},
    {id:"c",label:"只修宫室，民庐自葺",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「只修宫室，民庐自葺」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_094",no:94,orig:"E26",unlockYear:8,batch:2,
  category:"宫闱内廷",title:"宫中用度将绌，请立簿稽查",briefFull:"宫中用度渐增，内侍都知请裁不急之费，御史请立簿稽查，户部议岁拨定额。",briefShort:"宫中用度将绌，请裁费立簿。",
  proposerSeat:"bingbi_taijian",inner:false,anchor:"京畿道 · 宫城内帑",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"宫中用度将绌，请裁不急之费。",short:"宫中用度将绌，请裁不急之费。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"若拨国库，须有定额。",short:"拨国库须有定额。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"内廷开支，宜有簿籍可查。",short:"内廷开支，宜有簿籍。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"宫用有节，则国用有余",short:"宫用有节，国用有余"}
  ],choices:[
    {id:"a",label:"裁减宫中用度，立簿稽查",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「裁减宫中用度，立簿稽查」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"由国库岁拨定额",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「由国库岁拨定额」：因势利导，影响有限。"}},
    {id:"c",label:"增宫中岁供，不失体面",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「增宫中岁供，不失体面」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_095",no:95,orig:"E27",unlockYear:8,batch:2,
  category:"宫闱内廷",title:"先帝宫人安置",briefFull:"先帝宫人众多，无所归依，请议遣归或官养。",briefShort:"先帝宫人无所归依，请议安置。",
  proposerSeat:"bingbi_taijian",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"宫人无归，久必生怨。",short:"宫人无归，久必生怨。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"愿归家者听之，无家者官为赡养。",short:"愿归者听之，无家者赡养。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"赡养之费，须有限额。",short:"赡养之费，须有限额。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"恤其孤弱，亦所以安宫闱",short:"恤其孤弱，以安宫闱"}
  ],choices:[
    {id:"a",label:"愿归者遣归，余者官养",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「愿归者遣归，余者官养」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"尽数遣散，各给路费",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「尽数遣散，各给路费」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"留用宫中，充其役使",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「留用宫中，充其役使」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_096",no:96,orig:"E28",unlockYear:8,batch:2,
  category:"宫闱内廷",title:"内侍冗滥，请裁汰",briefFull:"内侍员额冗滥，请裁汰冗员。",briefShort:"内侍员额冗滥，请裁汰冗员。",
  proposerSeat:"bingbi_taijian",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"员多事少，宜裁其半。",short:"员多事少，宜裁其半。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"裁汰可省禄米。",short:"裁汰可省禄米。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"裁汰须防其挟怨生事。",short:"防其挟怨生事。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"内侍出入宫禁，员额宜清。",short:"内侍出入宫禁，员额宜清。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"宫禁之内，人少则事简",short:"宫禁之内，人少则事简"}
  ],choices:[
    {id:"a",label:"裁汰冗员，明定员额",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「裁汰冗员，明定员额」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"渐次裁减，不使生怨",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「渐次裁减，不使生怨」：因势利导，影响有限。"}},
    {id:"c",label:"仍其旧额，免生纷扰",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「仍其旧额，免生纷扰」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_097",no:97,orig:"S02",unlockYear:8,batch:2,
  category:"皇后相关",title:"皇后请设宗女讲读，勿立女学",briefFull:"皇后请于宫中为宗室诸女、公主设讲读，择女师教诗书礼仪，不别立学署。",briefShort:"皇后请设宗女讲读，不立学署。",
  proposerSeat:"huanghou",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"huanghou",seatLabel:"皇后",stance:"neutral",full:"宗女、公主居于深宫，若无教习，不知礼度，设立讲读，可正闺范。",short:"立闺范，教宗室女子。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"闺教属于内廷，典章无定制，需拟定课程与仪规。",short:"需订立课程仪制。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"讲读供给、女师薪资，由国库支给。",short:"经费由国库支给。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"内廷之事，不宜向外过度铺张扬厉。",short:"内廷教化，不宜张扬。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"女子不必广学经籍，守礼即可。",short:"重在守礼，不必广学。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"闺范教化，是固本之风，贵在简约不奢",short:"教化宜简，不可铺张"}
  ],choices:[
    {id:"a",label:"准奏，设宗女讲读",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「准奏，设宗女讲读」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"准许小规模讲习，不立学署",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「准许小规模讲习，不立学署」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"c",label:"驳回，宗女教习由礼部暂管",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「驳回，宗女教习由礼部暂管」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_098",no:98,orig:"S06",unlockYear:8,batch:2,
  category:"太子相关",title:"东宫讲读增入边防时务",briefFull:"太子太傅请于东宫讲读中增入边防图籍、军务要略，令太子知戍守之难，不须远赴边镇。",briefShort:"东宫讲读增入边防时务。",
  proposerSeat:"taizi",inner:false,anchor:"朔方道 · 定朔府、镇戎军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"taizi",seatLabel:"太子",stance:"neutral",full:"愿于讲读中知边防之难，习军务要略。",short:"愿讲边防，知戍守之难。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密院事",stance:"oppose",full:"讲读知兵固好，边图军务不可轻泄。",short:"讲边可，图籍宜慎。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"可择近镇军务列为讲题，不须亲履险地。",short:"讲近镇军务，不须亲往。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"储君身系国本，讲读可也，远涉非宜。",short:"国本所系，讲读为宜。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"增讲图籍，费用有限，可省随行供亿。",short:"增讲省费，不烦供亿。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"储君知兵是好事，安稳为先",short:"宜知兵，首重安稳"}
  ],choices:[
    {id:"a",label:"增讲边防图籍，枢密院辅导",hint:"库银有耗、民心稍升、皇权稍损、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2, "imperial": 1.4}, "morale": 0.7, "authority": -0.7, "note": "廷议定「增讲边防图籍，枢密院辅导」：库银有耗、民心稍升、皇权稍损、边备增强、士气稍振等。"}},
    {id:"b",label:"在京讲论边防，不赴边",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「在京讲论边防，不赴边」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"近郊军营观操，循序渐进",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「近郊军营观操，循序渐进」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}}
  ]},
{
  id:"evt_099",no:99,orig:"S08",unlockYear:8,batch:2,
  category:"太子相关",title:"崇文殿刊经史，颁赐州县学",briefFull:"太子请由崇文殿校刊经史，颁赐州县学宫，以惠寒门士子，勿设东宫私坊。",briefShort:"崇文殿请刊经史颁学宫。",
  proposerSeat:"taizi",inner:false,anchor:"京畿道 · 东宫",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"taizi",seatLabel:"太子",stance:"neutral",full:"典籍难得，刊书赠士，助寒门向学。",short:"助寒门读书，广传经籍。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"刊刻典籍，是教化善举，需要校勘严谨。",short:"典籍需严谨校勘。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"雕版、纸墨、工匠，长期耗费不菲。",short:"雕版物料耗费长久。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"崇文殿刊书，容易引来“邀誉”的非议。",short:"易招私收人心的非议。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"书稿需先送礼部审核，不得私刻异端文字。",short:"书稿必经礼部核验。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"储君重教化是本心，避树私恩之嫌",short:"教化可嘉，避私恩之嫌"}
  ],choices:[
    {id:"a",label:"由崇文殿校刊，礼部审核书稿",hint:"库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等",style:"primary",effect:{"silver": -12000, "morale": 1.7, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4}, "authority": -0.7, "note": "廷议定「由崇文殿校刊，礼部审核书稿」：库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等。"}},
    {id:"b",label:"由国子监刊印，不别设书局",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「由国子监刊印，不别设书局」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"驳回，储君不宜邀誉士林",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「驳回，储君不宜邀誉士林」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_100",no:100,orig:"S09",unlockYear:8,batch:2,
  category:"太子相关",title:"水患，太子请捐东宫岁供助赈",briefFull:"南方州县大水，灾情惨重，太子请捐东宫岁供助赈，朝廷遣使勘灾放粮，储君不亲赴灾区。",briefShort:"水患，太子请捐岁供助赈，遣使勘灾。",
  proposerSeat:"taizi",inner:false,anchor:"泰宁道 · 丰靖府·昌宁县",anchorDaoIds:["taining"],
  speeches:[
    {seat:"taizi",seatLabel:"太子",stance:"neutral",full:"愿亲赴灾区，督办放粮，察官吏贪弊。",short:"愿亲临察弊，安抚灾民。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"赈灾钱粮调度，需要户部配合。",short:"钱粮调度需户部配合。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"抢修堤堰，需懂水利官员同行。",short:"需水利官员随同。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"灾区疫病、流民混杂，储君安危为重。",short:"灾区纷乱，恐有不测。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"遣使前往，可震慑贪墨灾粮的官吏。",short:"专使亲临，震慑贪吏。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"恤民之心可贵，随行重臣必须持重",short:"恤民可嘉，护卫重臣必选老成"}
  ],choices:[
    {id:"a",label:"捐东宫岁供，遣使勘灾放粮",hint:"库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3.7, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 2.4}, "authority": -0.7, "note": "廷议定「捐东宫岁供，遣使勘灾放粮」：库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等。"}},
    {id:"b",label:"不准亲往，遣大臣主理赈灾",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「不准亲往，遣大臣主理赈灾」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"太子留守京师，总领赈灾文书调度",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「太子留守京师，总领赈灾文书调度」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}}
  ]},
{
  id:"evt_101",no:101,orig:"M01",unlockYear:16,batch:3,
  category:"边事军政",title:"北狄犯边，边将请出战",briefFull:"北狄数千骑犯边，围逼堡寨，边将请旨出战。",briefShort:"北狄数千骑犯边，围逼堡寨，边将请出战。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 镇戎军·扼风寨",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"敌已深入，当出兵击之。",short:"敌已深入，当出兵击之。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"先固城守，待其粮尽再击。",short:"先固城守，待其粮尽。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"大战一起，耗费浩大，须备三年之粮。",short:"大战一起，须备三年之粮。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京畿戒严，增备禁军。",short:"京畿戒严，增备禁军。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"边民再遭兵祸，恐复流散。",short:"边民再遭兵祸，恐复流散。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"兵凶战危，慎而后动",short:"兵凶战危，慎而后动"}
  ],choices:[
    {id:"a",label:"遣大军出战",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「遣大军出战」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"固守待其疲，再出击",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「固守待其疲，再出击」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"遣使议和，输币罢兵",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「遣使议和，输币罢兵」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_102",no:102,orig:"M02",unlockYear:16,batch:3,
  category:"边事军政",title:"西戎互市纠纷，商队被扣",briefFull:"西戎诸部因互市争利，扣我商队，请旨处置。",briefShort:"西戎诸部争互市之利，扣我商队。",
  proposerSeat:"libu_rites",inner:false,anchor:"瀚宁道 · 靖瀚府关市（近威远军）",anchorDaoIds:["hanning"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"先遣使责其违约，索还商队。",short:"遣使责其违约，索还商队。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"若不还，当绝其互市，陈兵关隘。",short:"若不还，绝市陈兵。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"oppose",full:"只究其一部，勿使诸部合谋。",short:"只究一部，勿使合谋。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"互市一绝，边地货价必踊。",short:"互市一绝，货价必踊。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"商贾被扣，边民失其利。",short:"商贾被扣，边民失利。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"远夷之争，以计不以力",short:"远夷之争，以计不以力"}
  ],choices:[
    {id:"a",label:"遣使索还，严责违约",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣使索还，严责违约」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"绝市陈兵，示威于关隘",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"xirong": {"pressure": -6}}, "note": "廷议定「绝市陈兵，示威于关隘」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"c",label:"只究一部，余者照常互市",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「只究一部，余者照常互市」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_103",no:103,orig:"M03",unlockYear:16,batch:3,
  category:"边事军政",title:"堡寨兵额不足，请募补",briefFull:"堡寨兵额缺员三成，请就地募补。",briefShort:"堡寨兵额缺员三成，请就地募补。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 安朔军、怀朔军堡寨",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"兵额缺则守具虚，宜速募补。",short:"兵额缺则守具虚，宜速募。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"募兵即增饷，须筹其费。",short:"募兵增饷，须筹其费。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"可募边民壮丁，给田免赋。",short:"募边民壮丁，给田免赋。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"壮丁尽入军，田亩谁耕。",short:"壮丁尽入军，田亩谁耕。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"兵贵精，不贵多",short:"兵贵精，不贵多"}
  ],choices:[
    {id:"a",label:"就地募补，给田免赋",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「就地募补，给田免赋」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"由内地调兵填额",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「由内地调兵填额」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"c",label:"减额并堡，省其冗费",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「减额并堡，省其冗费」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_104",no:104,orig:"M04",unlockYear:16,batch:3,
  category:"边事军政",title:"军屯被侵，边饷不继",briefFull:"边地军屯多为豪强侵占，屯粮大减，边饷不继。",briefShort:"边地军屯多为豪强侵占，边饷不继。",
  proposerSeat:"hubu",inner:false,anchor:"朔方道 · 定朔府屯田区",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"军屯被侵，饷源遂竭。",short:"军屯被侵，饷源遂竭。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"军屯不复，边军何以自养。",short:"屯不复，边军何以自养。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"清查侵屯之家，依律追还。",short:"清查侵屯之家，依律追还。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"屯田与民田交错，清查恐扰乡里。",short:"屯田与民田交错，清查扰民。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"屯政坏，则边费倍",short:"屯政坏，则边费倍"}
  ],choices:[
    {id:"a",label:"清查侵屯，追还田土",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「清查侵屯，追还田土」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"招民承佃，官收其租",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「招民承佃，官收其租」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"暂不清理，另拨粮饷",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂不清理，另拨粮饷」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_105",no:105,orig:"M05",unlockYear:16,batch:3,
  category:"边事军政",title:"南蛮峒寨出劫",briefFull:"南蛮数峒出山劫掠州县，杀伤吏民，请兵进剿。",briefShort:"南蛮数峒出山劫掠州县，请兵进剿。",
  proposerSeat:"shumishi",inner:false,anchor:"泰宁道 · 丰靖府·昌宁县（黑水峒）",anchorDaoIds:["taining"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"峒贼出劫，当以兵剿。",short:"峒贼出劫，当以兵剿。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"峒寨险阻，强攻必损，宜剿抚并用。",short:"峒寨险阻，宜剿抚并用。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"oppose",full:"杀吏掠民，法不可赦。",short:"杀吏掠民，法不可赦。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"峒与民杂处，剿之恐激诸峒并叛。",short:"剿之恐诸峒并叛。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"山险之贼，抚之为上",short:"山险之贼，抚之为上"}
  ],choices:[
    {id:"a",label:"发兵进剿诸峒",hint:"库银稍裕、民心受压、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": 19200, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02, "troops": 420, "armyMorale": 2.1}, "favor": {"haoqiang": 1, "qingliu": -1, "xungui": 1.4}, "frontier": {"nanman": {"pressure": -4.2}}, "note": "廷议定「发兵进剿诸峒」：库银稍裕、民心受压、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"剿其首恶，抚其余峒",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「剿其首恶，抚其余峒」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"招其酋长为官，羁縻勿绝",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「招其酋长为官，羁縻勿绝」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_106",no:106,orig:"M41",unlockYear:16,batch:3,
  category:"边事军政",title:"虚报军额",briefFull:"边军兵籍虚冒，请核。",briefShort:"边军兵籍虚冒，请核。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 定朔府",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"兵籍虚冒，饷入私囊。",short:"兵籍虚冒，饷入私囊。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"请遣使点验，按名核饷。",short:"遣使点验，按名核饷。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密院事",stance:"neutral",full:"点验太急，恐边将不安。",short:"点验太急，恐边将不安。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京畿禁军亦有虚冒之弊",short:"京畿禁军亦有虚冒之弊"}
  ],choices:[
    {id:"a",label:"遣使点验，按名核饷",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣使点验，按名核饷」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"先密查，不惊边将",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「先密查，不惊边将」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"只减虚额，不问其人",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只减虚额，不问其人」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_107",no:107,orig:"M08",unlockYear:16,batch:3,
  category:"财赋民生",title:"漕粮沉船亏耗",briefFull:"漕运沉船，损耗过额，漕司请增损耗之额。",briefShort:"漕运沉船亏耗过额，漕司请增损额。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 临州·通洛县漕渠",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"损耗有定，增额则吏必侵蚀。",short:"损耗有定，增额则吏必侵蚀。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"河段淤浅，宜先疏浚。",short:"河段淤浅，宜先疏浚。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"查沉船实数，防虚报冒领。",short:"查沉船实数，防虚报。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"漕卒苦累，亦当恤之。",short:"漕卒苦累，亦当恤之。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"漕事不理，京师必匮",short:"漕事不理，京师必匮"}
  ],choices:[
    {id:"a",label:"疏浚河段，不增损耗额",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「疏浚河段，不增损耗额」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"增损耗额，宽恤漕卒",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「增损耗额，宽恤漕卒」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"改行海运，另辟漕路",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「改行海运，另辟漕路」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_108",no:108,orig:"M09",unlockYear:16,batch:3,
  category:"财赋民生",title:"盐引壅积，商人请改法",briefFull:"盐引壅积，官盐滞销，盐商请改行新法。",briefShort:"盐引壅积，官盐滞销，盐商请改法。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 · 明澜府盐司",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"盐引壅积，课额必亏，宜改法。",short:"盐引壅积，课额必亏，宜改法。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"改法之际私盐必炽，须严缉。",short:"改法之际，私盐必炽。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"查盐司有无与商勾结。",short:"查盐司有无与商勾结。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"商本已竭，再增课则商散。",short:"商本已竭，再增课则商散。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"法久必弊，弊则当更",short:"法久必弊，弊则当更"}
  ],choices:[
    {id:"a",label:"改行新盐法，减引增课",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「改行新盐法，减引增课」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"清理旧引，宽其期限",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「清理旧引，宽其期限」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"依旧法，严缉私盐",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「依旧法，严缉私盐」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_109",no:109,orig:"M38",unlockYear:16,batch:3,
  category:"财赋民生",title:"漕丁逃亡",briefFull:"漕丁苦役逃亡，漕运将废。",briefShort:"漕丁苦役逃亡，漕运将废。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 临州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"漕丁逃亡，漕船无人。",short:"漕丁逃亡，漕船无人。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"可募民代役，给其佣直。",short:"募民代役，给其佣直。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"漕官虐役，是逃之源。",short:"漕官虐役，是逃之源。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"沿河之民，岁应漕役，苦之久矣",short:"沿河之民，苦于漕役"}
  ],choices:[
    {id:"a",label:"募民代役，给其佣直",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「募民代役，给其佣直」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"严缉逃丁，连坐其家",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「严缉逃丁，连坐其家」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"减漕额，以纾漕丁",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「减漕额，以纾漕丁」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}}
  ]},
{
  id:"evt_110",no:110,orig:"M39",unlockYear:16,batch:3,
  category:"财赋民生",title:"私铸泛滥",briefFull:"民间私铸盛行，钱轻物重。",briefShort:"民间私铸盛行，钱轻物重。",
  proposerSeat:"hubu",inner:false,anchor:"宣和道 · 泰州",anchorDaoIds:["xuanhe"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"私铸不止，钱法将坏。",short:"私铸不止，钱法将坏。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"私铸者当弃市，以绝其源。",short:"私铸者当弃市，以绝其源。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"私铸多在山谷，官不能尽捕。",short:"私铸多在山谷，官不能尽捕。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"钱者，天下之信，信失则乱",short:"钱者天下之信，信失则乱"}
  ],choices:[
    {id:"a",label:"严刑禁私铸，籍其炉",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严刑禁私铸，籍其炉」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"收兑私钱，官为改铸",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「收兑私钱，官为改铸」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"弛其禁，听民自铸",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「弛其禁，听民自铸」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_111",no:111,orig:"M42",unlockYear:16,batch:3,
  category:"财赋民生",title:"番商抽解",briefFull:"番商来市，请定抽解之制。",briefShort:"番商来市，请定抽解之制。",
  proposerSeat:"hubu",inner:false,anchor:"青澜道 · 明澜府",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"番商日众，宜抽解以益国用。",short:"番商日众，宜抽解以益国用。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"番商远来，宜厚待以怀远人。",short:"远来宜厚待，以怀远人。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"抽解太重，则番商不复来。",short:"抽解太重，则番商不复来。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"商旅之来，为我所用，不可虐取",short:"商旅之来，不可虐取"}
  ],choices:[
    {id:"a",label:"重抽番货，以益国用",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「重抽番货，以益国用」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"b",label:"轻抽以怀远人",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「轻抽以怀远人」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"官为和买，尽收其货",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「官为和买，尽收其货」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_112",no:112,orig:"34",unlockYear:16,batch:3,
  category:"财赋民生",title:"商贾请愿，请求减免关卡商税",briefFull:"各地行商联名上书，关卡层层征税，成本太高，请求削减商税、裁撤冗余税卡。",briefShort:"商贾请愿，关卡税重，请求减税裁卡。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 临州、元州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"oppose",full:"商税是国库重要收入，不可轻易减免。",short:"商税为国库所赖，不可轻减。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"关卡繁多，容易滋生税吏敲诈勒索。",short:"关卡多，易生敲诈。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"清查冗余税卡，严惩苛索商民的税吏。",short:"清裁冗卡，惩治贪吏。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"商税过重，商旅不行，市面萧条。",short:"税重商旅绝迹，市面凋敝。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"oppose",full:"可裁并关卡，税率不宜骤降。",short:"合并关卡，税率不宜骤降。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"通商方能富民，税苛则商旅断绝",short:"通商富民，戒苛税困商"}
  ],choices:[
    {id:"a",label:"削减商税，裁撤税卡",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「削减商税，裁撤税卡」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"维持旧税，只严查税吏贪索",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「维持旧税，只严查税吏贪索」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"合并关卡，税率微调",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「合并关卡，税率微调」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}}
  ]},
{
  id:"evt_113",no:113,orig:"36",unlockYear:16,batch:3,
  category:"财赋民生",title:"地方水碾泛滥，豪强占水阻农",briefFull:"御史巡查发现，地方豪强私设水碾，拦截溪流，下游农田缺水灌溉。",briefShort:"豪强私设水碾拦水，下游农田缺水。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"青澜道 / 宣和道 · 云州·溪安县、宁州·望溪县",anchorDaoIds:["qinglan", "xuanhe"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"豪强垄断水源，妨害农耕，应当拆毁私碾。",short:"害农，当拆私碾。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"水碾可以舂米磨面，流通货利，也是生计。",short:"水碾利货物流通。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"勘定水道，区分灌溉优先、碾磨次之。",short:"先农灌，后碾磨。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"豪强恃势侵水，依律惩戒。",short:"恃势侵水，依法惩戒。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"贫民也赖水碾营生，不宜一概拆毁。",short:"贫民赖此为生，不宜全拆。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"农为根本，水利当先惠及田亩",short:"农耕为本，分水优先农田"}
  ],choices:[
    {id:"a",label:"尽数拆毁私碾，保农用水",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「尽数拆毁私碾，保农用水」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"准许保留，立规约分水",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「准许保留，立规约分水」：因势利导，影响有限。"}},
    {id:"c",label:"豪强私碾拆毁，贫民小碾存留",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「豪强私碾拆毁，贫民小碾存留」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}}
  ]},
{
  id:"evt_114",no:114,orig:"M14",unlockYear:16,batch:3,
  category:"吏治监察",title:"科场舞弊案",briefFull:"科场查出举子挟书、考官漏题，请严办。",briefShort:"科场查出挟书、漏题，请严办。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 京兆府贡院",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"科场不肃，士心尽失。",short:"科场不肃，士心尽失。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"重考复试，黜落舞弊者。",short:"重考复试，黜落舞弊。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"考官漏题，须从严论罪。",short:"漏题考官，从严论罪。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"一案尽办，恐牵累士林。",short:"一案尽办，恐累士林。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"取士之公，系于天下观听",short:"取士之公，系天下观听"}
  ],choices:[
    {id:"a",label:"严办考官，重考复试",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严办考官，重考复试」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"b",label:"只黜举子，宽宥考官",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只黜举子，宽宥考官」：因势利导，影响有限。"}},
    {id:"c",label:"全部覆试，另定名次",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「全部覆试，另定名次」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_115",no:115,orig:"M43",unlockYear:16,batch:3,
  category:"吏治监察",title:"狱讼积压",briefFull:"州县狱讼积压，囚多瘐死。",briefShort:"州县狱讼积压，囚多瘐死。",
  proposerSeat:"xingbu",inner:false,anchor:"宣和道 · 怀川府",anchorDaoIds:["xuanhe"],
  speeches:[
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"狱讼积压，囚多瘐死。",short:"狱讼积压，囚多瘐死。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"当遣使虑囚，平其冤滞。",short:"遣使虑囚，平其冤滞。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"州县缺官，狱讼无人决。",short:"州县缺官，狱讼无人决。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"狱者，人命所系，不可久滞",short:"狱者人命所系，不可久滞"}
  ],choices:[
    {id:"a",label:"遣使虑囚，平冤决滞",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「遣使虑囚，平冤决滞」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"增置州县佐官，专理狱讼",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「增置州县佐官，专理狱讼」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"严限审期，逾期论罪",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「严限审期，逾期论罪」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_116",no:116,orig:"15",unlockYear:16,batch:3,
  category:"吏治监察",title:"皇城司查获私书，疑朝臣结党",briefFull:"提举皇城司截获私人书信，怀疑朝中大臣私下结党，但是证据尚不充分。",briefShort:"皇城司截获私书，疑朝臣结党，证据不足。",
  proposerSeat:"shangshuling",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"当安抚群臣，避免人心惶惶，引发朝堂动荡。",short:"安抚群臣，免朝堂动荡。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"没有确凿证据，不可罗织罪名，株连他人。",short:"无实据，不可罗织株连。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"无实证而兴大狱，会寒朝臣之心。",short:"无据兴狱，寒群臣之心。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"oppose",full:"当深挖追查，广泛侦捕相关人员，杜绝朋党隐患。",short:"深挖侦捕，绝朋党隐患。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"重点防范朝臣和外镇将帅私下勾结。",short:"慎防朝臣勾结外镇将帅。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"大肆株连追查，会扰动地方安定。",short:"大肆株连，扰动地方。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"朋党为祸，但是无据而查，恐伤朝堂和气",short:"防朋党，亦不可妄兴狱案"}
  ],choices:[
    {id:"a",label:"彻查此案",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「彻查此案」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"搁置不查",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「搁置不查」：因势利导，影响有限。"}},
    {id:"c",label:"御史、提举皇城司联合会审",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「御史、提举皇城司联合会审」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_117",no:117,orig:"43",unlockYear:16,batch:3,
  category:"吏治监察",title:"官吏赴任，沿途馈送成风",briefFull:"御史访查，新官赴任，沿途州县竞相馈赠财物，成为官场陋习。",briefShort:"新官赴任，沿途州县馈送成风。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"跨道 · 京畿道—青澜道赴任路线",anchorDaoIds:["jingji", "qinglan"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"颁令严禁馈送，违者弹劾治罪。",short:"严令禁止，弹劾违令者。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"馈送虽非重金，积习成风即是贪腐源头。",short:"积习渐起贪腐。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"由朝廷统一供给赴任路费，断绝借口。",short:"朝廷发路费，断其借口。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"地方人情往来，难以完全禁绝。",short:"人情难一刀禁绝。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"小节不防，渐成贪墨之习",short:"小恶不遏，终成大弊"}
  ],choices:[
    {id:"a",label:"严令禁绝馈送，违者弹劾",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严令禁绝馈送，违者弹劾」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"供给官费，默许薄礼往来",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「供给官费，默许薄礼往来」：因势利导，影响有限。"}},
    {id:"c",label:"口头劝诫，不立重法",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「口头劝诫，不立重法」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_118",no:118,orig:"44",unlockYear:16,batch:3,
  category:"吏治监察",title:"退休官员返乡，干预地方政务",briefFull:"不少致仕高官回乡之后，插手地方官司、赋税，挟旧势压制地方官。",briefShort:"致仕高官返乡，插手地方政务讼事。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"青澜道 · 望州",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"致仕官不得干预公务，违者上奏弹劾。",short:"禁干预公务，违则弹劾。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"致仕官员尊养优待，当顾惜体面。",short:"元老当优礼存体面。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"致仕官虽无实职，声望足以动摇地方。",short:"旧臣声望足以扰政。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"乡中德高老者，可以建言，不可主事。",short:"可建言，不可主事。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"优礼元老，亦不可侵有司之权",short:"尊养元老，不侵官府职权"}
  ],choices:[
    {id:"a",label:"严禁致仕官干预地方公务",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严禁致仕官干预地方公务」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"允许建言，不许决断公事",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「允许建言，不许决断公事」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}},
    {id:"c",label:"不加约束，听之任之",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「不加约束，听之任之」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_119",no:119,orig:"M20",unlockYear:16,batch:3,
  category:"礼制宗藩",title:"皇子封王，择师",briefFull:"皇子渐长，请封王、择师教之。",briefShort:"皇子渐长，请封王、择师教之。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府诸王府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"封王宜早，择师尤重。",short:"封王宜早，择师尤重。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"封王之礼，须备册命仪注。",short:"封王之礼，须备册命。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"师宜择端方老成之士。",short:"师宜择端方老成之士。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"诸王并封，恐难约束。",short:"诸王并封，恐难约束。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"教之于早，则德成于后",short:"教之于早，德成于后"}
  ],choices:[
    {id:"a",label:"依制封王，慎择师保",hint:"库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等",style:"primary",effect:{"silver": -12000, "morale": 1.7, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4}, "authority": -0.7, "note": "廷议定「依制封王，慎择师保」：库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等。"}},
    {id:"b",label:"暂缓封王，先令就学",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「暂缓封王，先令就学」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"并封诸王，各置府僚",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「并封诸王，各置府僚」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_120",no:120,orig:"M21",unlockYear:16,batch:3,
  category:"礼制宗藩",title:"公主及笄择婿",briefFull:"皇女及笄，请议择婿，宗室与礼官各有主张。",briefShort:"皇女及笄，请议择婿。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"择婿宜取世族端良者。",short:"择婿宜取世族端良。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"公主下嫁，仪注有别。",short:"公主下嫁，仪注有别。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"外戚因嫁而骤贵，须察其家。",short:"外戚因嫁骤贵，须察其家。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"婚配当择旧族，以固宗盟。",short:"婚配择旧族，以固宗盟。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"婚姻之选，德为先，贵次之",short:"婚姻之选，德为先"}
  ],choices:[
    {id:"a",label:"择世族端良者下嫁",hint:"库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等",style:"primary",effect:{"silver": -12000, "morale": 1.7, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4}, "authority": -0.7, "note": "廷议定「择世族端良者下嫁」：库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等。"}},
    {id:"b",label:"择寒门才俊，示不私亲",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「择寒门才俊，示不私亲」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"缓其婚期，再择良配",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「缓其婚期，再择良配」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_121",no:121,orig:"M37",unlockYear:16,batch:3,
  category:"礼制宗藩",title:"宗室应举",briefFull:"宗室子弟请应科举，礼官争议。",briefShort:"宗室子弟请应科举，礼官争议。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"宗室应举，与寒士争途，礼所未有。",short:"宗室应举，与寒士争途。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宗室入仕，宜别立其途。",short:"宗室入仕，宜别立其途。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"宗人读书已久，何独不许一试。",short:"宗人读书已久，何不许一试。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"用人唯才，何分宗庶",short:"用人唯才，何分宗庶"}
  ],choices:[
    {id:"a",label:"许宗室应举，与士同试",hint:"库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等",style:"primary",effect:{"silver": -12000, "morale": 1.7, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4}, "authority": -0.7, "note": "廷议定「许宗室应举，与士同试」：库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等。"}},
    {id:"b",label:"别立宗室科，另榜取之",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「别立宗室科，另榜取之」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"不许宗室应举，只授宗职",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「不许宗室应举，只授宗职」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_122",no:122,orig:"45",unlockYear:16,batch:3,
  category:"礼制宗藩",title:"宗室旁支日渐贫困，请求接济",briefFull:"远支宗室世代繁衍，无俸无田，生计艰难，宗室族长上表请求朝廷接济。",briefShort:"远支宗室贫困，族长奏请朝廷接济。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宗室同出一脉，应当酌情抚恤，保全宗室体面。",short:"同属宗支，宜抚恤存体面。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"拟定等次，区分亲疏，不可一概厚给。",short:"定亲疏等差，分别供给。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"宗室人数众多，常年接济，国库负担沉重。",short:"人多日久，耗损国库。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"防止有人冒认宗室身份，骗取抚恤。",short:"严查冒认宗室骗赏。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"远支早已无异于民，不必由朝廷供养。",short:"远支如平民，不必供养。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"厚待本宗，亦要有节制之规",short:"优恤宗亲，法度不可无节"}
  ],choices:[
    {id:"a",label:"按亲疏等次发放抚恤",hint:"库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3.7, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 2.4}, "authority": -0.7, "note": "廷议定「按亲疏等次发放抚恤」：库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等。"}},
    {id:"b",label:"驳回，令其自谋生计",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「驳回，令其自谋生计」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"划拨闲田，令其耕种自给",hint:"库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3.7, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 2.4}, "authority": -0.7, "note": "廷议定「划拨闲田，令其耕种自给」：库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等。"}}
  ]},
{
  id:"evt_123",no:123,orig:"47",unlockYear:16,batch:3,
  category:"礼制宗藩",title:"藩王入朝，随行仪仗逾制",briefFull:"藩王入京朝觐，随行仪仗器物、侍从人数超出礼制规定，被礼官弹劾。",briefShort:"藩王入朝朝觐，仪仗侍从逾礼。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"藩王逾制，当下诏训诫，收回逾制器物。",short:"下诏训诫，收逾制器物。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"藩王仪制写在典章，等差不可僭越。",short:"典章等差，不可僭越。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"若纵容，其余宗室争相效仿，礼制崩坏。",short:"纵容则宗室竞相效仿。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"藩王远道来朝，不必苛责小节。",short:"远道来朝，不必苛责。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"礼制是尊卑之纲，宽纵则纲纪渐弛",short:"礼制为纲，不可宽纵"}
  ],choices:[
    {id:"a",label:"下诏训诫，收回逾制仪仗",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「下诏训诫，收回逾制仪仗」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"口头提醒，不予追究",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「口头提醒，不予追究」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"降旨削减其食邑作为惩戒",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「降旨削减其食邑作为惩戒」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_124",no:124,orig:"M24",unlockYear:16,batch:3,
  category:"灾异舆情",title:"蝗灾",briefFull:"蝗虫大起，食禾遍野，地方请赈并捕蝗。",briefShort:"蝗虫大起，食禾遍野，请赈并捕蝗。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 元州、昭州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"oppose",full:"捕蝗并赈，事不可缓。",short:"捕蝗并赈，事不可缓。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"掘沟焚蝗，须征民夫。",short:"掘沟焚蝗，须征民夫。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"古人以蝗为天谴，宜修省。",short:"蝗为天谴，宜修省。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"查地方有无匿灾。",short:"查地方匿灾。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"民力已竭，征夫捕蝗恐生怨。",short:"民力已竭，征夫恐生怨。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"救灾如救火，不可迟疑",short:"救灾如救火，不可迟疑"}
  ],choices:[
    {id:"a",label:"征夫捕蝗，开仓赈济",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「征夫捕蝗，开仓赈济」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"只赈不捕，听其自消",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只赈不捕，听其自消」：因势利导，影响有限。"}},
    {id:"c",label:"修省祷禳，以应天谴",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「修省祷禳，以应天谴」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_125",no:125,orig:"M25",unlockYear:16,batch:3,
  category:"灾异舆情",title:"河决，请修堤",briefFull:"大河决口，漂没田庐，请拨帑修堤。",briefShort:"大河决口，漂没田庐，请拨帑修堤。",
  proposerSeat:"gongbu",inner:false,anchor:"青澜道 / 宣和道 · 淳州沿河、宁州",anchorDaoIds:["qinglan", "xuanhe"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"决口不塞，来岁更甚。",short:"决口不塞，来岁更甚。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"修堤之费，须另筹。",short:"修堤之费，须另筹。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"严防河工官吏侵冒工料。",short:"严防河工侵冒工料。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"征夫修堤，正值农时。",short:"征夫修堤，正值农时。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"河防之事，当为百年计",short:"河防之事，当为百年计"}
  ],choices:[
    {id:"a",label:"拨帑大修堤防",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「拨帑大修堤防」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"先塞决口，后图全堤",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「先塞决口，后图全堤」：因势利导，影响有限。"}},
    {id:"c",label:"迁民避水，弃其故地",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「迁民避水，弃其故地」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_126",no:126,orig:"M40",unlockYear:16,batch:3,
  category:"灾异舆情",title:"河工岁修",briefFull:"河堤岁修无款，请定经费。",briefShort:"河堤岁修无款，请定经费。",
  proposerSeat:"gongbu",inner:false,anchor:"青澜道 · 淳州、望州",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"河工岁修，无款则堤必溃。",short:"岁修无款，堤必溃。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"岁修之费，须有定制。",short:"岁修之费，须有定制。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"沿河之民，岁出夫役，苦甚",short:"沿河之民，岁出夫役，苦甚"}
  ],choices:[
    {id:"a",label:"定岁修之费，专款专用",hint:"库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "dao": {"relieveDisaster": true}, "note": "廷议定「定岁修之费，专款专用」：库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等。"}},
    {id:"b",label:"按田摊派，以充河工",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「按田摊派，以充河工」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"只修险工，余从缓",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只修险工，余从缓」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_127",no:127,orig:"22",unlockYear:16,batch:3,
  category:"灾异舆情",title:"市井流言再起，民心惶惶",briefFull:"坊间再起流言，多有揣测朝局变动之言，京师人心不安。",briefShort:"坊间流言四起，人心惶惶。",
  proposerSeat:"shangshuling",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"广布告示，陈明实情，安抚百姓。",short:"张榜明告，安抚百姓。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"不宜大肆搜捕，恐激生民变。",short:"不宜大肆搜捕，恐生民变。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"穷追捕拿，容易牵连无辜。",short:"穷追易牵无辜。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"应当暗中追查源头，掐断流言。",short:"暗查源头，断绝流言。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"增派巡兵，维持京师秩序。",short:"增巡维持京师秩序。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"晓谕乡族，安定民间心绪。",short:"晓谕乡族，安定民心。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"流言止于明晓实情，不在严刑",short:"明实情，则流言自息。"}
  ],choices:[
    {id:"a",label:"暗中追查源头",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「暗中追查源头」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"公开安抚，不事追索",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「公开安抚，不事追索」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}}
  ]},
{
  id:"evt_128",no:128,orig:"48",unlockYear:16,batch:3,
  category:"灾异舆情",title:"灾歉之后，请省刑减膳赈恤",briefFull:"连岁灾歉，流民稍众，朝臣上书请省刑减膳、核实灾情、赈恤流民，以答人望。",briefShort:"灾歉之后，请省刑减膳赈恤。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"灾歉示警，当自省政务，行仁政。",short:"灾歉示警，自省政务。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"开仓赈恤，勿徒事祭祀。",short:"开仓赈恤，勿事虚祭。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"清理积压旧案，从轻处置轻罪囚犯。",short:"清狱减刑，宽宥轻囚。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"不必过度惊惧，重在务实恤民。",short:"戒惧在实务，不必惶然。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"借机减免民间赋税，安抚百姓。",short:"趁时减免赋税安民。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"灾歉当警，戒在人事，不在虚仪",short:"戒惧在于人事，而非虚仪"}
  ],choices:[
    {id:"a",label:"省刑减膳，开仓赈恤",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -24400, "morale": 3.7, "county": {"refugees": -8, "corruption": -2.8}, "favor": {"qingliu": 3.4, "imperial": 1, "shijia": 0.7}, "dao": {"relieveDisaster": true}, "note": "廷议定「省刑减膳，开仓赈恤」：库银有耗、民心稍升、灾情得纾、流民稍安、吏治稍清等。"}},
    {id:"b",label:"务实恤民，不重虚礼",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「务实恤民，不重虚礼」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"c",label:"置之不理，照常理政",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「置之不理，照常理政」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_129",no:129,orig:"49",unlockYear:16,batch:3,
  category:"灾异舆情",title:"山崩堵塞河道，堰水将淹下游州县",briefFull:"山体崩塌，土石堵塞河道，积水成堰，下游多个州县面临洪水威胁。",briefShort:"山崩堵河，堰水将淹下游州县。",
  proposerSeat:"gongbu",inner:false,anchor:"承平道 · 嵩州·绥源县",anchorDaoIds:["chengping"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"征夫开挖泄洪通道，疏通堰塞。",short:"征夫开挖泄洪通道。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"调拨钱粮，预先转移下游百姓。",short:"拨钱粮，提前转移灾民。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"派员维持秩序，防止灾民哄抢。",short:"维持秩序，防哄抢。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"派员监察钱粮，防止救灾物资被截留。",short:"监察救灾物资去向。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"征夫太多，耽误农时，量力而行。",short:"征夫过多，耽误农时。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"救险为先，安抚百姓，勿使流离",short:"救险安民为第一要务。"}
  ],choices:[
    {id:"a",label:"全力征夫疏通，转移百姓",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「全力征夫疏通，转移百姓」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"暂不挖堰，加高下游堤防",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂不挖堰，加高下游堤防」：因势利导，影响有限。"}},
    {id:"c",label:"先转移百姓，缓图疏通",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「先转移百姓，缓图疏通」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}}
  ]},
{
  id:"evt_130",no:130,orig:"M27",unlockYear:16,batch:3,
  category:"宫闱内廷",title:"内侍请增员额",briefFull:"内侍都知请增内侍员额，以奉宫中诸务。",briefShort:"内侍都知请增内侍员额，以奉宫中诸务。",
  proposerSeat:"bingbi_taijian",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"宫中事务日繁，员额不敷。",short:"宫中事务日繁，员额不敷。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"增员即增禄米，须核其数。",short:"增员增禄米，须核其数。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"内侍日增，恐启干政之渐。",short:"内侍日增，恐启干政之渐。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"宫禁之制，宜简不宜繁",short:"宫禁之制，宜简不宜繁"}
  ],choices:[
    {id:"a",label:"酌增员额，明定其数",hint:"因势利导，影响有限",style:"primary",effect:{"note": "廷议定「酌增员额，明定其数」：因势利导，影响有限。"}},
    {id:"b",label:"驳回，裁并诸务",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「驳回，裁并诸务」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"大增员额，以充使令",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「大增员额，以充使令」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_131",no:131,orig:"23",unlockYear:16,batch:3,
  category:"宫闱内廷",title:"贵妃为外戚子弟求州府官职",briefFull:"贵妃向皇帝进言，为自家外戚子弟求取外放州府的实职。",briefShort:"贵妃为外戚子弟求州府实职。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"青澜道 · 望州·允湖县",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞、尚书令",stance:"oppose",full:"外戚不可出任地方长官牧守州县，避专权之嫌。",short:"外戚不牧州县，避专权之嫌。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"外戚授外任，容易滋生地方依附势力。",short:"外戚外任，易结地方势力。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"外戚不得插手禁军军务。",short:"外戚不得干预禁军。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"外戚到地方任职，会侵害乡族利益。",short:"外戚赴任，侵害乡族利益。"},
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"此人若确有才干，不妨授官试用。",short:"有才可用，不妨授官试用。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"外戚恩养可以丰厚，外任牧守，终究要避嫌",short:"厚赏外戚，宜避地方实职"}
  ],choices:[
    {id:"a",label:"授官外放",hint:"民心稍升、皇权稍损、内廷称善",style:"primary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「授官外放」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"b",label:"只给虚衔俸禄",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「只给虚衔俸禄」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}},
    {id:"c",label:"直接驳回",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「直接驳回」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_132",no:132,orig:"24",unlockYear:16,batch:3,
  category:"宫闱内廷",title:"请扩大皇城司侦缉至州县",briefFull:"入内内侍省都知上书，请求允许皇城司的侦缉范围拓展到各州县。",briefShort:"入内内侍省都知上书，请皇城司侦缉扩至州县。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞、尚书令",stance:"neutral",full:"巡察地方是外朝职责，皇城司介入会权责冲突。",short:"地方巡察属外朝，权责相冲。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"oppose",full:"内廷、外朝权责有界，不可互相侵夺。",short:"内外有界，不可相侵。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"州县刑案，自有地方有司审理，不由内廷侦办。",short:"州县刑狱，归地方有司。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"皇城司为天子耳目，可探查地方隐秘情弊。",short:"皇城司为天子耳目，可察地方隐弊。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"皇城司不得干涉禁军内部事务。",short:"皇城司不得干涉禁军事务。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"内廷侦缉下乡，地方乡绅人人自危。",short:"侦缉下乡，乡绅自危。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"内外各司其职，不可混淆边界",short:"内外分野，不可紊乱"}
  ],choices:[
    {id:"a",label:"准许巡察地方",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「准许巡察地方」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"申明内外分际，侦缉不得扰民",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「申明内外分际，侦缉不得扰民」：皇城司仍察外州风闻，但不得越俎代庖干预州县刑狱，内外权责稍清。"}},
    {id:"c",label:"划定权责边界，互不越界",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「划定权责边界，互不越界」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_133",no:133,orig:"S03",unlockYear:16,batch:3,
  category:"皇后相关",title:"皇后生辰，地方官联名上表，请行大庆贺礼",briefFull:"皇后生辰将至，多地地方官联名上奏，请朝廷下旨，举国庆贺、减免部分地方赋税为中宫祈福。",briefShort:"皇后生辰，地方官奏请举国庆贺、减税祈福。",
  proposerSeat:"huanghou",inner:false,anchor:"京畿道 · 宫城 + 各道官署",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"huanghou",seatLabel:"皇后",stance:"neutral",full:"生辰本是私庆，若大肆庆贺，恐有奢靡、越礼之嫌。",short:"恐涉奢靡越礼，不愿铺张。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"皇后生辰有固定礼制，本无大赦、减税之典。",short:"本无减税贺寿典制。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"可宫中行家礼，外朝不宜大肆铺张。",short:"庆贺止于内廷家礼。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"地方官借机逢迎，此风不可助长。",short:"杜绝地方逢迎之风。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"借生辰减税，百姓可得实惠。",short:"减税可惠及百姓。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"中宫之庆，重在家礼，勿以庆贺劳天下",short:"家礼为本，勿劳万民"}
  ],choices:[
    {id:"a",label:"只行内宫家礼，外朝不贺",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「只行内宫家礼，外朝不贺」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"准许简化朝贺，不减免赋税",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「准许简化朝贺，不减免赋税」：因势利导，影响有限。"}},
    {id:"c",label:"依所请，庆贺并减免赋税",hint:"库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3.7, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 2.4}, "authority": -0.7, "note": "廷议定「依所请，庆贺并减免赋税」：库银有耗、民心稍升、皇权稍损、流民稍安、清流称善等。"}}
  ]},
{
  id:"evt_134",no:134,orig:"S04",unlockYear:16,batch:3,
  category:"皇后相关",title:"后宫妃嫔之间生出嫌隙，传闻互相构陷",briefFull:"宫中传言贵妃与淑妃因琐事不和，各自有近侍暗中散播流言，内廷人心浮动，内侍都知密报皇后。",briefShort:"妃嫔生隙，内侍散播流言，宫闱不宁。",
  proposerSeat:"huanghou",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"huanghou",seatLabel:"皇后",stance:"neutral",full:"后宫当以和为贵，由我居中调停，平息纷争。",short:"愿居中调停，以和为先。"},
    {seat:"bingbi_taijian",seatLabel:"内侍都知",stance:"neutral",full:"可拘传传话内侍，审问流言源头。",short:"可审问造谣内侍。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"后宫争竞，有伤宫闱雅化。",short:"争竞有伤宫闱教化。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"帝王之家，不宜深究细查，激化矛盾。",short:"深究容易矛盾激化。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"留心探查，防止滋生祸事。",short:"暗中留意防生变。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"闺内嫌隙，劝和为先，勿兴大狱",short:"劝和为主，不兴刑狱"}
  ],choices:[
    {id:"a",label:"皇后出面调停，劝和二妃，不追责",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「皇后出面调停，劝和二妃，不追责」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"严查传谣内侍，惩戒警示",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严查传谣内侍，惩戒警示」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"禀明陛下，降旨训诫众妃",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「禀明陛下，降旨训诫众妃」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_135",no:135,orig:"S07",unlockYear:16,batch:3,
  category:"太子相关",title:"太子东宫属官互相结党，分为两派争论政见",briefFull:"御史密奏，东宫詹事、洗马等属官分成两党，常在太子面前互相攻讦，引导太子偏向不同政见。",briefShort:"东宫属官结党纷争，在太子面前互相攻讦。",
  proposerSeat:"taizi",inner:false,anchor:"京畿道 · 东宫",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"taizi",seatLabel:"太子",stance:"neutral",full:"属官各持己见，争执不休，我难以决断。",short:"两派争执，难以决断。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"oppose",full:"择用东宫官属，本当持正，不可结党。",short:"东宫官属不可结党。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"当弹劾挑事官员，调离东宫。",short:"弹劾挑事者，调离东宫。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"太子正宜学习辨别是非，不必直接干预。",short:"可借此事历练太子识断。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"两派相争，容易误导储君。",short:"恐误导储君判断。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"东宫宜静，朋党之习不可入储贰之地",short:"储宫清净，不容朋党"}
  ],choices:[
    {id:"a",label:"调离争竞属官，更换东宫僚属",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「调离争竞属官，更换东宫僚属」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"下诏训诫，令其和衷共事，不换人",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「下诏训诫，令其和衷共事，不换人」：因势利导，影响有限。"}},
    {id:"c",label:"暂不干预，看太子如何处置",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「暂不干预，看太子如何处置」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_136",no:136,orig:"M06",unlockYear:26,batch:4,
  category:"边事军政",title:"边将久任，请调防",briefFull:"边将久任一地，根植太深，朝臣请行调防。",briefShort:"边将久任一地，根植太深，请行调防。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 / 瀚宁道 · 镇戎军、威远军",anchorDaoIds:["shuofang", "hanning"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"边将久任，熟地利，未可轻调。",short:"边将久任，熟地利，未可轻调。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"久任则易成私势，宜三年一调。",short:"久任易成私势，宜三年一调。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"调防则将不知兵，兵不知将。",short:"调防则将不知兵。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"久任者多贪，调防可察其迹。",short:"久任多贪，调防可察。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"用人不疑，亦不可不防",short:"用人不疑，亦不可不防"}
  ],choices:[
    {id:"a",label:"三年一调，著为定制",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「三年一调，著为定制」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"久任不调，专其责成",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「久任不调，专其责成」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"c",label:"察其贪廉，分别去留",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「察其贪廉，分别去留」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_137",no:137,orig:"M07",unlockYear:26,batch:4,
  category:"边事军政",title:"水师请造战船",briefFull:"水师请造大战船数艘，以御海盗。",briefShort:"水师请造大战船，以御海盗。",
  proposerSeat:"bingbu",inner:false,anchor:"青澜道 · 明澜府·安浦县船场",anchorDaoIds:["qinglan"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"无大战船，则海盗横行海上。",short:"无大战船，海盗横行。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"造船须大木良匠，历时一年。",short:"造船须大木良匠，历时一年。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"一船之费，可养千兵。",short:"一船之费，可养千兵。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"沿海渔户已有小船，可募为辅助。",short:"募沿海渔户为辅。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"海防之器，不可苟简",short:"海防之器，不可苟简"}
  ],choices:[
    {id:"a",label:"拨款造大战船",hint:"库银有耗、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "note": "廷议定「拨款造大战船」：库银有耗、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"修旧船，募渔户为辅",hint:"库银有耗、民心稍升、边备增强、士气稍振、流民稍安等",style:"secondary",effect:{"silver": -32800, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1, "xungui": 1.4}, "dao": {"troops": 420, "armyMorale": 2.1}, "note": "廷议定「修旧船，募渔户为辅」：库银有耗、民心稍升、边备增强、士气稍振、流民稍安等。"}},
    {id:"c",label:"暂缓，增岸防",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「暂缓，增岸防」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_138",no:138,orig:"L30",unlockYear:26,batch:4,
  category:"边事军政",title:"岁币加重",briefFull:"北狄增索岁币，国用益窘。",briefShort:"北狄增索岁币，国用益窘。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 定朔府",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"岁币又增，边费与岁币并困。",short:"边费与岁币并困。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"再加则民不堪。",short:"再加则民不堪。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密院事",stance:"neutral",full:"可减岁币，增边备，以战促和。",short:"减币增备，以战促和。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"岁币皆出于民，民已怨矣",short:"岁币皆出于民，民已怨"}
  ],choices:[
    {id:"a",label:"如数输币，暂纾边患",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「如数输币，暂纾边患」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"b",label:"减币增备，以战促和",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「减币增备，以战促和」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"c",label:"遣使力争，减其半",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「遣使力争，减其半」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_139",no:139,orig:"L31",unlockYear:26,batch:4,
  category:"边事军政",title:"军户逃亡",briefFull:"边镇军户逃亡，屯田荒废。",briefShort:"边镇军户逃亡，屯田荒废。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 怀朔军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"军户逃亡，边屯尽荒。",short:"军户逃亡，边屯尽荒。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"逃亡者之田赋，仍责邻里。",short:"逃户田赋，仍责邻里。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"军户苦役，不逃即死。",short:"军户苦役，不逃即死。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"军户世守其役，子孙无出头之日",short:"军户世守其役，无出头之日"}
  ],choices:[
    {id:"a",label:"免其欠负，招之复业",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「免其欠负，招之复业」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"严缉逃户，连坐邻里",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「严缉逃户，连坐邻里」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"以募兵代军户",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「以募兵代军户」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}}
  ]},
{
  id:"evt_140",no:140,orig:"L41",unlockYear:26,batch:4,
  category:"边事军政",title:"边将通敌",briefFull:"边将私通北狄，事泄。",briefShort:"边将私通北狄，事泄。",
  proposerSeat:"shumi_fushi",inner:false,anchor:"朔方道 · 定朔府",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumi_fushi",seatLabel:"同知枢密院事",stance:"neutral",full:"边将与北狄私通，事已有迹。",short:"边将与北狄私通，事已有迹。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"若遽发之，恐其引敌为援。",short:"遽发之，恐引敌为援。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"宜先密调禁军，备其变。",short:"先密调禁军，备其变。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"通敌之罪，法在不赦",short:"通敌之罪，法在不赦"}
  ],choices:[
    {id:"a",label:"密捕其人，另遣将代之",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「密捕其人，另遣将代之」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"密查其迹，待机而发",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「密查其迹，待机而发」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"佯不知，只削其权",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「佯不知，只削其权」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_141",no:141,orig:"M10",unlockYear:26,batch:4,
  category:"财赋民生",title:"田赋不均，请均定",briefFull:"田赋轻重不均，富户轻而贫户重，请均定。",briefShort:"田赋轻重不均，富户轻而贫户重。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 元州、熙州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"赋不均则民逃，宜均定。",short:"赋不均则民逃，宜均定。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"均定必触豪家，须有决心。",short:"均定必触豪家，须有决心。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"均定须遣官核实，防吏胥舞弊。",short:"遣官核实，防吏胥舞弊。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡族田产世代相传，骤改必生讼。",short:"田产世代相传，骤改生讼。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"赋平，则民安",short:"赋平，则民安"}
  ],choices:[
    {id:"a",label:"全面均定田赋",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「全面均定田赋」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"只均定重困州县",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「只均定重困州县」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"仍旧贯，禁额外加派",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「仍旧贯，禁额外加派」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_142",no:142,orig:"M11",unlockYear:26,batch:4,
  category:"财赋民生",title:"钱重物轻，请平物价",briefFull:"钱重物轻，谷贱伤农，请平其物价。",briefShort:"钱重物轻，谷贱伤农，请平物价。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 元州（丰稷县）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"谷贱伤农，宜官为收籴。",short:"谷贱伤农，宜官为收籴。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"官籴须有仓廪。",short:"官籴须有仓廪。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"防豪商趁势压价收囤。",short:"防豪商压价收囤。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"农家无钱纳税，苦于钱重。",short:"农家无钱纳税，苦于钱重。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"物价平，则农末俱安",short:"物价平，则农商俱安"}
  ],choices:[
    {id:"a",label:"官为收籴，平抑谷价",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「官为收籴，平抑谷价」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"以物折钱纳税，宽其扰",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「以物折钱纳税，宽其扰」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"听其自平，不加干预",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「听其自平，不加干预」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_143",no:143,orig:"M12",unlockYear:26,batch:4,
  category:"财赋民生",title:"京师物价，请设平准之法",briefFull:"京师物价腾踊，豪商囤积，户部请设平准之法，官为收放以抑兼并。",briefShort:"京师物价腾踊，请设平准之法。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"设平准法，可平物价、抑豪商。",short:"设平准法，平物价、抑豪商。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"官营一开，易生侵夺商利之讼。",short:"官营一开，易生侵商之讼。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"平准官吏，最易贪墨。",short:"平准官吏，最易贪墨。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"官与商争利，小商先困。",short:"官与商争利，小商先困。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"与民争利，非王道之政",short:"与民争利，非王道之政"}
  ],choices:[
    {id:"a",label:"行平准法，官为收放",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「行平准法，官为收放」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只在京师小试",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只在京师小试」：因势利导，影响有限。"}},
    {id:"c",label:"不设，听商自平",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「不设，听商自平」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_144",no:144,orig:"M13",unlockYear:26,batch:4,
  category:"财赋民生",title:"宗室禄米压库",briefFull:"宗室人口日繁，禄米支出压库，户部请议减。",briefShort:"宗室人口日繁，禄米压库，请议减。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府（宗正寺）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"宗禄岁增，国用难支。",short:"宗禄岁增，国用难支。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"宗禄有定制，减之则伤亲亲之义。",short:"减禄则伤亲亲之义。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"可减远支，优近支。",short:"减远支，优近支。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"减禄则宗人不堪。",short:"减禄则宗人不堪。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"亲亲有节，乃能久远",short:"亲亲有节，乃能久远"}
  ],choices:[
    {id:"a",label:"减远支宗禄，优近支",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"primary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「减远支宗禄，优近支」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}},
    {id:"b",label:"全依旧额，另筹其费",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「全依旧额，另筹其费」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"尽减宗禄，令其自谋",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「尽减宗禄，令其自谋」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_145",no:145,orig:"L38",unlockYear:26,batch:4,
  category:"财赋民生",title:"州县截留赋税",briefFull:"州县截留赋税，解京者日少。",briefShort:"州县截留赋税，解京者日少。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 昭州、熙州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"州县截留，岁解京师者十无二三。",short:"州县截留，岁解十无二三。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"截留之由，多为上司需索。",short:"截留之由，多为上司需索。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"州县亦苦于供亿，非尽贪也。",short:"州县苦于供亿，非尽贪也。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"州县无钱，则一切取之于民",short:"州县无钱，取之于民"}
  ],choices:[
    {id:"a",label:"严追截留，岁解如额",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严追截留，岁解如额」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"许留其半，以充地方",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「许留其半，以充地方」：因势利导，影响有限。"}},
    {id:"c",label:"遣使监解，逐州核账",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣使监解，逐州核账」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_146",no:146,orig:"L43",unlockYear:26,batch:4,
  category:"财赋民生",title:"国用不足，议增榷额",briefFull:"国用不足，户部请增盐茶榷额、核隐田以补足岁入，勿滥赏名器。",briefShort:"国用不足，请增榷额、核隐田。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"国用不足，可增盐茶榷额、核隐田。",short:"增榷额、核隐田以足用。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"取财有道，不可滥赏名器。",short:"名器不可滥，取财须有道。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"榷额一增，商民负担益重，宜有节。",short:"榷额宜有节。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"此门一开，后不能闭，须立限制。",short:"增榷须立限。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"名器者，国之根本，不可滥也",short:"名器不可滥"}
  ],choices:[
    {id:"a",label:"增榷额、核隐田以充国用",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「增榷额、核隐田以充国用」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"b",label:"只增税额，不滥赏名器",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只增税额，不滥赏名器」：因势利导，影响有限。"}},
    {id:"c",label:"不增榷，另议节用",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「不增榷，另议节用」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}}
  ]},
{
  id:"evt_147",no:147,orig:"M15",unlockYear:26,batch:4,
  category:"吏治监察",title:"胥吏把持案牍",briefFull:"州县胥吏世代相传，把持案牍，长官受制。",briefShort:"州县胥吏世代相传，把持案牍。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 昭州、临州诸州县衙",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"胥吏久据，官不能行其政。",short:"胥吏久据，官不能行其政。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"把持案牍，多以舞文弄法取利。",short:"舞文弄法，取利其间。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"当立胥吏考核、迁转之法。",short:"立胥吏考核迁转之法。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"吏去则政废，不能尽逐。",short:"吏去则政废，不可尽逐。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"官弱吏强，政之蠹也",short:"官弱吏强，政之蠹也"}
  ],choices:[
    {id:"a",label:"立胥吏考课，逐年迁换",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「立胥吏考课，逐年迁换」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"裁汰冗吏，募士人代之",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「裁汰冗吏，募士人代之」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"仍旧，限其权责",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「仍旧，限其权责」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_148",no:148,orig:"M16",unlockYear:26,batch:4,
  category:"吏治监察",title:"监察官受贿",briefFull:"御史巡按收受地方馈赠，被同僚纠弹。",briefShort:"御史巡按收受地方馈赠，被同僚纠弹。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 京兆府御史台",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"御史犯赃，罪加一等。",short:"御史犯赃，罪加一等。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"oppose",full:"依律论罪，不可宽纵。",short:"依律论罪，不可宽纵。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"一经查实，立黜其职。",short:"一经查实，立黜其职。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"御史下州，迎送本厚，须明其界。",short:"御史下州，迎送宜明其界。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"正人先正己",short:"正人先正己"}
  ],choices:[
    {id:"a",label:"严办受贿御史，通令禁馈",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严办受贿御史，通令禁馈」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"黜职不究，以全体面",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「黜职不究，以全体面」：因势利导，影响有限。"}},
    {id:"c",label:"明定巡按供给之制",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「明定巡按供给之制」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_149",no:149,orig:"M17",unlockYear:26,batch:4,
  category:"吏治监察",title:"请立迁转年限",briefFull:"官员久任不迁，请立三年一迁之制。",briefShort:"官员久任不迁，请立三年一迁之制。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 京兆府吏部",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"迁转有期，则人才流通。",short:"迁转有期，人才流通。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"迁转过频，则政无久计。",short:"迁转过频，政无久计。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"迁转须以考绩为准。",short:"迁转须以考绩为准。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"地方官数易，民不知其令。",short:"官数易，民不知其令。"},
    {seat:"sangong",seatLabel:"三公",stance:"support",full:"久任与迁转，各有利弊",short:"久任与迁转，各有利弊"}
  ],choices:[
    {id:"a",label:"立三年一迁之制",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「立三年一迁之制」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"依考绩迁转，不拘年限",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「依考绩迁转，不拘年限」：因势利导，影响有限。"}},
    {id:"c",label:"边远州县久任，余者迁转",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「边远州县久任，余者迁转」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_150",no:150,orig:"M18",unlockYear:26,batch:4,
  category:"吏治监察",title:"州县狱案积压",briefFull:"州县狱案积压，囚徒久系，请派官清理。",briefShort:"州县狱案积压，囚徒久系，请派官清理。",
  proposerSeat:"xingbu",inner:false,anchor:"承平道 · 熙和府、嵩州诸狱",anchorDaoIds:["chengping"],
  speeches:[
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"狱案久积，冤滥必多。",short:"狱案久积，冤滥必多。"},
    {seat:"dali_qing",seatLabel:"大理寺卿",stance:"neutral",full:"臣掌覆核，冤滞之狱当先录囚，情法不符者即与平反。",short:"录囚平反，先雪冤滞。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"派员分道清狱，纠其冤滞。",short:"派员分道清狱。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"清狱之外，须增置推官。",short:"清狱之外，须增置推官。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"狱吏拖延，多索贿赂。",short:"狱吏拖延，多索贿赂。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"刑狱冤滥，伤天地之和",short:"刑狱冤滥，伤天地之和"}
  ],choices:[
    {id:"a",label:"分道清狱，平反冤滞",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「分道清狱，平反冤滞」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"增置推官，专理积案",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「增置推官，专理积案」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"限其审结之期，逾期论罪",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「限其审结之期，逾期论罪」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}}
  ]},
{
  id:"evt_151",no:151,orig:"M19",unlockYear:26,batch:4,
  category:"吏治监察",title:"地方官虚报祥瑞",briefFull:"州县争报嘉禾、甘露等祥瑞，御史请禁。",briefShort:"州县争报嘉禾、甘露等祥瑞，御史请禁。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 昭州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"祥瑞多伪，徒乱观听。",short:"祥瑞多伪，徒乱观听。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"祥瑞亦昭教化，不宜尽禁。",short:"祥瑞亦昭教化，不宜尽禁。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"报瑞者多求迁赏，宜入考课惩戒。",short:"报瑞求迁赏，宜入考课惩戒。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"地方报瑞，亦是敬上之意。",short:"地方报瑞，亦是敬上。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"务实为政，祥瑞何足恃",short:"务实为政，祥瑞何恃"}
  ],choices:[
    {id:"a",label:"严禁虚报祥瑞",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严禁虚报祥瑞」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只许实有，不许粉饰",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只许实有，不许粉饰」：因势利导，影响有限。"}},
    {id:"c",label:"不禁，听其自然",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「不禁，听其自然」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_152",no:152,orig:"L32",unlockYear:26,batch:4,
  category:"吏治监察",title:"诸道请权",briefFull:"诸道观察使联名请增权，许以便宜行事。",briefShort:"诸道观察使联名请增权，许以便宜行事。",
  proposerSeat:"shumi_fushi",inner:false,anchor:"青澜道 / 宣和道 · 明澜府、怀川府",anchorDaoIds:["qinglan", "xuanhe"],
  speeches:[
    {seat:"shumi_fushi",seatLabel:"同知枢密院事",stance:"neutral",full:"诸道联名请权，其势可疑。",short:"诸道联名请权，其势可疑。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"便宜行事，则朝廷之令不行。",short:"便宜行事，则朝令不行。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"诸道苦于文移往返，请权亦有其理。",short:"诸道苦于文移往返。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"权不可轻假，假而不还，遂成尾大",short:"权不可轻假，假则成尾大"}
  ],choices:[
    {id:"a",label:"不许，诸道皆依常制",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「不许，诸道皆依常制」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"许其便宜，事后奏闻",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「许其便宜，事后奏闻」：因势利导，影响有限。"}},
    {id:"c",label:"分置副贰，以分其权",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「分置副贰，以分其权」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_153",no:153,orig:"M22",unlockYear:26,batch:4,
  category:"礼制宗藩",title:"宗室犯罪，请议处置",briefFull:"亲王之子犯法伤人，宗正寺与刑部争执处置之法。",briefShort:"亲王之子犯法伤人，宗正寺与刑部争执。",
  proposerSeat:"xingbu",inner:false,anchor:"京畿道 · 京兆府（宗正寺）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"宗室犯法，当与民同罪。",short:"宗室犯法，当与民同罪。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宗亲之罪，宜先训诫，再议刑名。",short:"宗亲之罪，先训诫再议刑。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"议亲之典，古有八议。",short:"议亲之典，古有八议。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"八议不可为纵罪之借口。",short:"八议不可为纵罪之借口。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"法行自贵始，乃能服众",short:"法行自贵始，乃能服众"}
  ],choices:[
    {id:"a",label:"依律论罪，不避宗亲",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「依律论罪，不避宗亲」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"依八议减等，罚而不刑",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「依八议减等，罚而不刑」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"训诫罚俸，不坐其罪",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「训诫罚俸，不坐其罪」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_154",no:154,orig:"M23",unlockYear:26,batch:4,
  category:"礼制宗藩",title:"祫祭配享之争",briefFull:"崇元庙祫祭，功臣配享名单有争议，请裁定。",briefShort:"崇元庙祫祭，功臣配享名单有争议。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府崇元庙",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"配享之典，须论功业。",short:"配享之典，须论功业。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"配享名额有定，不可滥入。",short:"配享名额有定，不可滥。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"防有子孙为其祖请托。",short:"防子孙为其祖请托。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"配食崇元庙，千秋之荣，不可苟",short:"配食崇元庙，千秋之荣"}
  ],choices:[
    {id:"a",label:"依功业定配享",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「依功业定配享」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"只取开国元勋",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「只取开国元勋」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"广其额，以慰功臣",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「广其额，以慰功臣」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_155",no:155,orig:"L34",unlockYear:26,batch:4,
  category:"礼制宗藩",title:"宗禄拖欠",briefFull:"宗禄积欠数年，宗人聚诉。",briefShort:"宗禄积欠数年，宗人聚诉。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"宗禄积欠，库中无以为给。",short:"宗禄积欠，库中无以为给。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"宗人聚诉，有失体统。",short:"宗人聚诉，有失体统。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"禄米不给，宗人何以自存。",short:"禄米不给，宗人何以自存。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"宗禄者，祖制也，不可轻废",short:"宗禄者，祖制也，不可轻废"}
  ],choices:[
    {id:"a",label:"折支宗禄，减其半而给",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"primary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「折支宗禄，减其半而给」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}},
    {id:"b",label:"尽数补发，以安宗人",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「尽数补发，以安宗人」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"削其疏属之禄，专给近支",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「削其疏属之禄，专给近支」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_156",no:156,orig:"L35",unlockYear:26,batch:4,
  category:"礼制宗藩",title:"太子与宰辅相左",briefFull:"太子与宰辅政见相左，政令屡更。",briefShort:"太子与宰辅政见相左，政令屡更。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"太子与宰辅异议，政令屡更。",short:"政见相左，政令屡更。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"政出多门，臣下无所适从。",short:"政出多门，臣下无所适从。"},
    {seat:"taizi_taifu",seatLabel:"太子太傅",stance:"neutral",full:"太子所言，亦为国事。",short:"太子所言，亦为国事。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"两相争执，宜付廷议公决。",short:"两相争执，宜付廷议。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"政之得失，不在其位之高下",short:"政之得失，不在其位"}
  ],choices:[
    {id:"a",label:"从太子之议，更张新政",hint:"民心稍升、皇权稍损、内廷称善",style:"primary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「从太子之议，更张新政」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"b",label:"从宰辅之议，仍循旧贯",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「从宰辅之议，仍循旧贯」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"付廷议公决，择善而从",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「付廷议公决，择善而从」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_157",no:157,orig:"L42",unlockYear:26,batch:4,
  category:"礼制宗藩",title:"贡使滞留",briefFull:"外邦贡使滞留京师，费用不赀。",briefShort:"外邦贡使滞留京师，费用不赀。",
  proposerSeat:"libu_rites",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"贡使留京逾岁，供亿不赀。",short:"贡使留京逾岁，供亿不赀。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"贡使日给，皆出州县。",short:"贡使日给，皆出州县。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"贡使实为商，留而不去，以图市利。",short:"贡使实为商，留图市利。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"怀远之道，在礼不在费",short:"怀远在礼不在费"}
  ],choices:[
    {id:"a",label:"遣还贡使，限其留期",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣还贡使，限其留期」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"厚赐遣归，以示怀远",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「厚赐遣归，以示怀远」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"留其人，市其货",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「留其人，市其货」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_158",no:158,orig:"M26",unlockYear:26,batch:4,
  category:"灾异舆情",title:"饥民啸聚山林",briefFull:"饥民数百啸聚山林，劫掠乡里，州县请兵。",briefShort:"饥民数百啸聚山林，劫掠乡里。",
  proposerSeat:"xingbu",inner:false,anchor:"承平道 · 嵩州、良州山区",anchorDaoIds:["chengping"],
  speeches:[
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"啸聚为盗，当以兵捕。",short:"啸聚为盗，当以兵捕。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"根源在饥，赈之则散。",short:"根源在饥，赈之则散。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"可剿可抚，宜先抚。",short:"可剿可抚，宜先抚。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"饥民本非盗，赈之即民。",short:"饥民本非盗，赈之即民。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"民饥而为盗，罪在政不在民",short:"民饥为盗，罪在政不在民"}
  ],choices:[
    {id:"a",label:"开仓赈济，招其归农",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「开仓赈济，招其归农」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"发兵进剿，以儆效尤",hint:"库银稍裕、民心受压、边备增强、士气稍振、赋基稍增等",style:"danger",effect:{"silver": 19200, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02, "troops": 420, "armyMorale": 2.1}, "favor": {"haoqiang": 1, "qingliu": -1, "xungui": 1.4}, "note": "廷议定「发兵进剿，以儆效尤」：库银稍裕、民心受压、边备增强、士气稍振、赋基稍增等。"}},
    {id:"c",label:"招其首，散其众",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「招其首，散其众」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_159",no:159,orig:"L33",unlockYear:26,batch:4,
  category:"灾异舆情",title:"太仓失火",briefFull:"京师太仓失火，焚粮无数。",briefShort:"京师太仓失火，焚粮无数。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"太仓失火，京师之粮去其三。",short:"太仓失火，京粮去其三。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"火起可疑，请察其由。",short:"火起可疑，请察其由。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"仓场守卒，皆在稽查之内。",short:"仓场守卒，皆在稽查。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"仓场积弊，恐非一朝之火",short:"仓场积弊，恐非一朝之火"}
  ],choices:[
    {id:"a",label:"彻查火由，严办失职",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「彻查火由，严办失职」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"先补仓储，后察其由",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「先补仓储，后察其由」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"c",label:"责仓官赔偿，不问火由",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「责仓官赔偿，不问火由」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_160",no:160,orig:"L39",unlockYear:26,batch:4,
  category:"灾异舆情",title:"乡里私社聚众敛财，请禁约",briefFull:"民间私社假祀典之名聚众敛财，礼部请禁约，勿概毁祠宇。",briefShort:"私社聚众敛财，请禁约。",
  proposerSeat:"libu_rites",inner:false,anchor:"宣和道 · 泰州、宁州",anchorDaoIds:["xuanhe"],
  speeches:[
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"私社敛财，宜禁约。",short:"私社敛财，宜禁约。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"借社敛财者，当以法治。",short:"借祠为奸者，以妖言论。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"乡民习之久，禁之宜缓。",short:"乡民习之久，禁之宜缓。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"祀典之外，皆当禁，然不可急",short:"祀典之外皆当禁，然不可急"}
  ],choices:[
    {id:"a",label:"严禁私社敛财，立约禁约",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严禁私社敛财，立约禁约」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只禁敛财，祠宇不毁",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「只禁敛财，祠宇不毁」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"c",label:"因其俗而正其祀，收于祀典",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「因其俗而正其祀，收于祀典」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_161",no:161,orig:"L40",unlockYear:26,batch:4,
  category:"灾异舆情",title:"流民聚于京畿",briefFull:"流民入京乞食，聚于城外。",briefShort:"流民入京乞食，聚于城外。",
  proposerSeat:"dianqiansi",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"流民聚于城外，恐生事端。",short:"流民聚于城外，恐生事端。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"京师粮不敷，难以尽赈。",short:"京师粮不敷，难以尽赈。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"流民之源，在州县不能抚。",short:"流民之源，在州县不能抚。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"流民本有田，因赋重而弃之。",short:"流民有田，因赋重而弃之。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"民之流，非民之罪",short:"民之流，非民之罪"}
  ],choices:[
    {id:"a",label:"开仓赈济，遣还本籍",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「开仓赈济，遣还本籍」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"驱之出城，禁其入",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「驱之出城，禁其入」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"募其壮者为役，余者赈之",hint:"库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "dao": {"relieveDisaster": true}, "note": "廷议定「募其壮者为役，余者赈之」：库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等。"}}
  ]},
{
  id:"evt_162",no:162,orig:"M28",unlockYear:26,batch:4,
  category:"宫闱内廷",title:"宫中失火，整肃禁卫",briefFull:"宫中失火，延烧数殿，内侍都知请整肃禁卫、严门禁。",briefShort:"宫中失火，延烧数殿，请整肃禁卫。",
  proposerSeat:"bingbi_taijian",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"火起仓促，恐有奸人纵火。",short:"火起仓促，恐有奸人纵火。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"当彻查出入人等，严门禁。",short:"彻查出入，严门禁。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"禁军宿卫不严，请增巡。",short:"宿卫不严，请增巡。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"修复宫殿，须核工料。",short:"修复宫殿，须核工料。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"宫禁不严，祸起萧墙",short:"宫禁不严，祸起萧墙"}
  ],choices:[
    {id:"a",label:"彻查纵火，严门禁",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「彻查纵火，严门禁」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"只修宫殿，整饬宿卫",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「只修宫殿，整饬宿卫」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"宽查，免生惊扰",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「宽查，免生惊扰」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_163",no:163,orig:"L36",unlockYear:26,batch:4,
  category:"宫闱内廷",title:"后族势盛",briefFull:"皇后家族布列朝野，权倾一时。",briefShort:"皇后家族布列朝野，权倾一时。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"后族布列朝野，宜加裁抑。",short:"后族布列朝野，宜加裁抑。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"外戚之盛，前代之祸可鉴。",short:"外戚之盛，前代之祸可鉴。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"后族之封，礼有所限。",short:"后族之封，礼有所限。"},
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"oppose",full:"中宫之意，亦不可尽拂。",short:"中宫之意，不可尽拂。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"外戚之患，在予之权，不在其亲",short:"外戚之患，在予之权"}
  ],choices:[
    {id:"a",label:"裁抑后族，散其职任",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「裁抑后族，散其职任」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"外示优礼，内削其权",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「外示优礼，内削其权」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"因其势而用之",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「因其势而用之」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_164",no:164,orig:"L37",unlockYear:26,batch:4,
  category:"宫闱内廷",title:"禁军私蓄部曲",briefFull:"禁军将领私蓄部曲，兵籍之外另有私兵。",briefShort:"禁军将领私蓄部曲，兵籍之外另有私兵。",
  proposerSeat:"dianqiansi",inner:false,anchor:"京畿道 · 京兆府禁军",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"将领私蓄部曲，禁军之制坏矣。",short:"将领私蓄部曲，禁军之制坏。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"私兵不籍，是国中之国。",short:"私兵不籍，是国中之国。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密院事",stance:"neutral",full:"若骤夺之，恐激其变。",short:"骤夺之，恐激其变。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"其部曲出入，已在稽查之列",short:"部曲出入，已在稽查之列"}
  ],choices:[
    {id:"a",label:"尽罢私兵，归籍于官",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「尽罢私兵，归籍于官」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"先夺其权，后散其众",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「先夺其权，后散其众」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"暂抚其心，渐次裁抑",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂抚其心，渐次裁抑」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_165",no:165,orig:"S10",unlockYear:26,batch:4,
  category:"太子相关",title:"有人匿名上书，非议太子性情软弱，不堪储位",briefFull:"一封匿名封事送入宫中，言说太子性情仁柔，缺少决断，难以承担社稷重任，朝野暗中议论。",briefShort:"匿名封事非议太子仁柔寡断，难承社稷。",
  proposerSeat:"taizi",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"taizi",seatLabel:"太子",stance:"neutral",full:"听闻流言，心中惶恐，恳请陛下考察。",short:"闻流言惶恐，请陛下核验。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"匿名上书，本是诬告风习，不可采信。",short:"匿名之言，不可轻信。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"追查匿名上书之人，杜绝谗言。",short:"可追查造谣之人。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"储君以仁为本，仁柔未必是短处。",short:"仁本是储君之德。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"也需历练决断，不可一味宽柔。",short:"亦需历练决断魄力。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"国本不可轻摇，流言不可助长",short:"国本宜稳，勿滋谗言"}
  ],choices:[
    {id:"a",label:"不予追查，流言置之不理",hint:"民心稍升、皇权稍损、内廷称善",style:"primary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「不予追查，流言置之不理」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"b",label:"派人追查上书者，加以惩戒",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「派人追查上书者，加以惩戒」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"增加太子实务历练，磨练决断",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「增加太子实务历练，磨练决断」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_166",no:166,orig:"S11",unlockYear:26,batch:4,
  category:"亲王相关",title:"宗室武才，请入禁军效力",briefFull:"宗室子弟自陈熟习武略，请入禁军宿卫、讲习军务，不预军政。",briefShort:"宗室武才，请入禁军宿卫讲武。",
  proposerSeat:"qinwang",inner:false,anchor:"朔方道 / 瀚宁道 · 镇戎军、威远军",anchorDaoIds:["shuofang", "hanning"],
  speeches:[
    {seat:"qinwang",seatLabel:"亲王",stance:"neutral",full:"愿守北疆，为国御敌，不居京师享安荣。",short:"愿守边疆，为国御寇。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"宗室入卫，若久典禁军，亦恐权重。",short:"宗王久典禁军，隐患深重。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密院事",stance:"neutral",full:"宗室典禁军，威望足压宿将，亦易生嫌。",short:"宗室典禁军，威望足压宿将，亦易生嫌。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"若用宗室，需限其员额、别设统制。",short:"若用，必设监军副帅。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宗室典禁军，亦须避嫌。",short:"宗藩典禁军，亦须避嫌。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"其志可嘉，禁军不可轻易付宗藩",short:"忠心可嘉，禁军慎予宗室"}
  ],choices:[
    {id:"a",label:"准入禁军，限员额、别设统制",hint:"库银有耗、民心稍升、皇权稍张、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 2.8}, "authority": 1.4, "county": {"corruption": -1.4, "security": 2.1}, "morale": 0.7, "note": "廷议定「准入禁军，限员额、别设统制」：库银有耗、民心稍升、皇权稍张、边备增强、士气稍振等。"}},
    {id:"b",label:"驳回，不许宗室典禁军",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「驳回，不许宗室典禁军」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"授京营虚衔，只在京讲武",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「授京营虚衔，只在京讲武」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}}
  ]},
{
  id:"evt_167",no:167,orig:"S12",unlockYear:26,batch:4,
  category:"亲王相关",title:"宗室岁禄，请增给钱帛",briefFull:"皇子亲王请以亲王例增岁禄，户部议加钱帛、不增田土，以恤宗藩而存民产。",briefShort:"宗室请增岁禄，议加钱帛不增田。",
  proposerSeat:"qinwang",inner:false,anchor:"青澜道 / 承平道 · 云州、良州",anchorDaoIds:["qinglan", "chengping"],
  speeches:[
    {seat:"qinwang",seatLabel:"亲王",stance:"neutral",full:"王府人口众多，原有岁禄不足以支用。",short:"王府人众，岁禄不足支用。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"岁禄钱帛有定额，增赐会挤占民田。",short:"增田会侵占民间田土。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"宗藩岁禄，典章有定数，不可逾制。",short:"岁禄有典，不可逾额。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"藩王广占田土，地方百姓失地。",short:"广占田地，损害小民。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"可增加宫中岁赐，不增封田。",short:"可加钱帛，不加田亩。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"优养宗藩，不可侵夺民产",short:"厚待藩王，勿夺民产"}
  ],choices:[
    {id:"a",label:"依奏增给钱帛岁禄",hint:"民心稍升、皇权稍损、内廷称善",style:"primary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「依奏增给钱帛岁禄」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"b",label:"维持原额，增宫中岁赐",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「维持原额，增宫中岁赐」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}},
    {id:"c",label:"驳回，一切按典章旧制",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「驳回，一切按典章旧制」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_168",no:168,orig:"S13",unlockYear:26,batch:4,
  category:"亲王相关",title:"数名亲王一同入朝，私下频繁互相往来聚宴",briefFull:"多位在外藩王依制入朝觐见，抵达京师之后，连日互相赴府宴饮，聚会密谈，皇城司探查上报。",briefShort:"多位藩王入朝，连日互相赴府聚宴密谈。",
  proposerSeat:"qinwang",inner:false,anchor:"京畿道 · 京兆府藩邸",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"qinwang",seatLabel:"亲王",stance:"neutral",full:"兄弟久别，只是叙旧宴饮，并无他意。",short:"兄弟久别，只为叙旧。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"oppose",full:"宗藩频繁私聚，不可不防。",short:"宗藩频聚，需加留意。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"藩王入朝，本当各居府邸，不宜频繁往来。",short:"藩王宜各守府邸，不宜密会。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"朝觐自有礼制，私聚过多，不合规矩。",short:"朝觐自有仪制。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"下诏告诫，减少私下会面。",short:"下诏告诫节制。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"骨肉叙情是本分，亦要避结聚之嫌",short:"骨肉有情，当避嫌疑"}
  ],choices:[
    {id:"a",label:"下诏劝诫，约束私会频次",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「下诏劝诫，约束私会频次」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"不加干预，听任亲王叙旧",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「不加干预，听任亲王叙旧」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"缩短藩王在京停留期限，尽早遣返就国",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「缩短藩王在京停留期限，尽早遣返就国」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_169",no:169,orig:"S14",unlockYear:26,batch:4,
  category:"亲王相关",title:"亲王举荐自己的王府属官，请求入朝担任要职",briefFull:"某亲王举荐自己王府长史，称其才干出众，恳请朝廷召入中枢，授予清要官职。",briefShort:"亲王举荐王府长史，请求入朝授要职。",
  proposerSeat:"qinwang",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"qinwang",seatLabel:"亲王",stance:"neutral",full:"王府长史才德兼备，埋没藩府可惜。",short:"属官有才，望朝廷擢用。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"外官入朝，当依常规考选，不因藩王举荐破格。",short:"迁转需循铨选常制。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"藩王举荐府臣，容易形成宗藩私党。",short:"恐形成宗藩私党。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"可以纳入铨选，不得超次提拔。",short:"可参选，不可超次拔擢。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"有才干之人，不必因举荐身份而弃用。",short:"有才之人，不宜弃置。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"取士为公，不可由藩王私引近人入朝堂",short:"朝堂用人，当出于公"}
  ],choices:[
    {id:"a",label:"准许正常参选，不破格提拔",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「准许正常参选，不破格提拔」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"破格提拔，应允亲王举荐",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「破格提拔，应允亲王举荐」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"驳回，王府属官不得由藩王举荐内迁",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「驳回，王府属官不得由藩王举荐内迁」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_170",no:170,orig:"S15",unlockYear:26,batch:4,
  category:"亲王相关",title:"远支宗室子弟勇武，请求入禁军效力",briefFull:"远支宗室子弟，弓马娴熟，上书请求入禁军从军，建功立业，不愿只坐食宗禄。",briefShort:"远支宗室子弟善弓马，请求入禁军从军立功。",
  proposerSeat:"qinwang",inner:false,anchor:"京畿道 · 殿前司禁军",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"qinwang",seatLabel:"宗室子弟（亲王代为陈情）",stance:"neutral",full:"愿入禁军效力，凭军功立身，不做闲散宗室。",short:"愿入禁军效力，凭军功立身，不做闲散宗室。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"宗室入禁军，身份特殊，难与普通将士同等约束。",short:"宗室身份特殊，管束为难。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"若立军功，升迁过快，军心难服。",short:"骤得军功高位，难服军心。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"可以入军，但军功、升迁和旁人同例，不享优待。",short:"准入军，不得特殊优待。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宗室从军，也是激励宗人自立的办法。",short:"可激励宗室自立。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"许其自立，不可给宗室军中特权",short:"许其建功，不授特权"}
  ],choices:[
    {id:"a",label:"准许入禁军，军功升迁与士卒同例",hint:"库银有耗、民心稍升、皇权稍张、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 2.8}, "authority": 1.4, "county": {"corruption": -1.4, "security": 2.1}, "morale": 0.7, "note": "廷议定「准许入禁军，军功升迁与士卒同例」：库银有耗、民心稍升、皇权稍张、边备增强、士气稍振等。"}},
    {id:"b",label:"准许入军，但只安排仪仗、宿卫闲职",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「准许入军，但只安排仪仗、宿卫闲职」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}},
    {id:"c",label:"驳回，宗室不可入禁军行伍",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「驳回，宗室不可入禁军行伍」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_171",no:171,orig:"L01",unlockYear:36,batch:5,
  category:"边事军政",title:"北狄大举南侵",briefFull:"北狄倾部南侵，连破数堡，兵锋直指定朔府。",briefShort:"北狄倾部南侵，连破数堡，兵锋直指定朔府。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 定朔府、镇戎军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"敌势甚大，请调诸道兵御之。",short:"敌势甚大，请调诸道兵。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"弃外堡，聚兵守府城，以存实力。",short:"弃外堡，聚守府城。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京畿禁军可拨一半北上。",short:"京畿禁军可拨一半北上。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"大军一动，粮饷亿万。",short:"大军一动，粮饷亿万。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"边民南逃，州县已不能纳。",short:"边民南逃，州县难纳。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"大敌当前，宜弃小忿，共御外侮",short:"大敌当前，宜共御外侮"}
  ],choices:[
    {id:"a",label:"调诸道兵决战",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "note": "廷议定「调诸道兵决战」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善。"}},
    {id:"b",label:"弃外堡，聚守府城",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"secondary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"beidi": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「弃外堡，聚守府城」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"c",label:"遣使议和，输币求安",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「遣使议和，输币求安」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_172",no:172,orig:"L02",unlockYear:36,batch:5,
  category:"边事军政",title:"赤岭石城动摇",briefFull:"西戎盟城赤岭石城内部离散，诸部有叛盟之意。",briefShort:"西戎盟城赤岭石城内部离散，诸部有叛盟之意。",
  proposerSeat:"shumishi",inner:false,anchor:"瀚宁道 / 西戎 · 赤岭石城、赤岭部",anchorDaoIds:["hanning"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"石城若失，诸部必散，宜先驻军。",short:"石城若失，诸部必散。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"可遣间使，离其诸部。",short:"遣间使，离其诸部。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"遣使修好，厚赐其盟主。",short:"修好厚赐，固其盟主。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"厚赐与驻军，二者皆费。",short:"厚赐与驻军，二者皆费。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"远夷之事，以计不以力",short:"远夷之事，以计不以力"}
  ],choices:[
    {id:"a",label:"增兵石城，驻军震慑",hint:"库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "frontier": {"xirong": {"pressure": -6}}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「增兵石城，驻军震慑」：库银有耗、皇权稍张、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"遣间使离其诸部",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「遣间使离其诸部」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"厚赐盟主，固其盟约",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「厚赐盟主，固其盟约」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_173",no:173,orig:"L03",unlockYear:36,batch:5,
  category:"边事军政",title:"数峒并叛",briefFull:"黑水、雷公、盘瓠诸峒同时举事，州县告急。",briefShort:"黑水、雷公、盘瓠诸峒同时举事，州县告急。",
  proposerSeat:"shumishi",inner:false,anchor:"泰宁道 / 承平道 · 黑水峒、雷公峒、盘瓠峒",anchorDaoIds:["taining", "chengping"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"诸峒并叛，非一处之兵可平。",short:"诸峒并叛，非一处之兵可平。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"峒寨险阻，宜分道进讨，先破其首。",short:"分道进讨，先破其首。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"oppose",full:"叛者当诛，不可招抚了事。",short:"叛者当诛，不可招抚。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"峒与民杂处，剿之则民亦受害。",short:"剿之则民亦受害。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"众怒难犯，宜先抚其胁从",short:"众怒难犯，先抚胁从"}
  ],choices:[
    {id:"a",label:"分道进剿诸峒",hint:"库银稍裕、民心受压、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": 19200, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02, "troops": 420, "armyMorale": 2.1}, "favor": {"haoqiang": 1, "qingliu": -1, "xungui": 1.4}, "frontier": {"nanman": {"pressure": -4.2}}, "note": "廷议定「分道进剿诸峒」：库银稍裕、民心受压、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"招抚胁从，专讨首恶",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「招抚胁从，专讨首恶」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"c",label:"弃其岩险，迁民内地",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「弃其岩险，迁民内地」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_174",no:174,orig:"L04",unlockYear:36,batch:5,
  category:"边事军政",title:"边军欠饷鼓噪",briefFull:"边军欠饷数月，士卒鼓噪，几至哗变。",briefShort:"边军欠饷数月，士卒鼓噪，几至哗变。",
  proposerSeat:"bingbu",inner:false,anchor:"朔方道 · 定朔府边军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"欠饷鼓噪，急宜补发。",short:"欠饷鼓噪，急宜补发。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"国库空虚，无从骤发。",short:"国库空虚，无从骤发。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"可先发一半，余以盐引抵。",short:"先发一半，余以盐引抵。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"军心已动，迟则生变。",short:"军心已动，迟则生变。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"军无信则不战，饷不可失信",short:"饷不可失信"}
  ],choices:[
    {id:"a",label:"尽发欠饷，以安军心",hint:"库银有耗、民心稍升、边患稍缓、边备增强、士气稍振等",style:"primary",effect:{"silver": -32800, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1, "xungui": 1.4}, "dao": {"troops": 420, "armyMorale": 2.1}, "frontier": {"beidi": {"pressure": -4.2}}, "note": "廷议定「尽发欠饷，以安军心」：库银有耗、民心稍升、边患稍缓、边备增强、士气稍振等。"}},
    {id:"b",label:"先发半数，余以盐引抵",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「先发半数，余以盐引抵」：因势利导，影响有限。"}},
    {id:"c",label:"严办鼓噪首恶，以儆全军",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「严办鼓噪首恶，以儆全军」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}}
  ]},
{
  id:"evt_175",no:175,orig:"L05",unlockYear:8,batch:2,
  category:"边事军政",title:"和战之议",briefFull:"北狄势盛，朝中主和主战两派相持，请决大计。",briefShort:"北狄势盛，朝中主和主战两派相持。",
  proposerSeat:"shumishi",inner:false,anchor:"朔方道 · 定朔府",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"战则国力尽，和则失地。",short:"战则国力尽，和则失地。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"support",full:"可许岁币，暂纾其锋。",short:"许岁币，暂纾其锋。"},
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"和而备战，两不相废。",short:"和而备战，两不相废。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"和议须有体面，不可称臣。",short:"和议须有体面。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"京师不可空虚，战守须兼顾。",short:"京师不可空虚。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"和战关乎社稷，宜审时度势",short:"和战关乎社稷，宜审时度势"}
  ],choices:[
    {id:"a",label:"决意主战，倾国御敌",hint:"库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善；廷议授权此后可主动宣战，威望稍损",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 2}, "frontier": {"beidi": {"pressure": -6}}, "warDeclare": {"factionId": "beidi", "authorityCost": 5}, "note": "廷议定「决意主战，倾国御敌」：库银有耗、边患稍缓、边备增强、士气稍振、勋贵称善；授权朝廷可主动宣讨北狄，威望稍损。"}},
    {id:"b",label:"许岁币议和，暗中备战",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「许岁币议和，暗中备战」：因势利导，影响有限。"}},
    {id:"c",label:"和而不称臣，划界而守",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「和而不称臣，划界而守」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_176",no:176,orig:"L06",unlockYear:36,batch:5,
  category:"边事军政",title:"边将拥兵自重",briefFull:"边将久握重兵，朝命多有不行，御史请裁其权。",briefShort:"边将久握重兵，朝命多有不行。",
  proposerSeat:"shumi_fushi",inner:false,anchor:"朔方道 · 镇戎军",anchorDaoIds:["shuofang"],
  speeches:[
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"边将跋扈，宜分其兵柄。",short:"边将跋扈，宜分兵柄。"},
    {seat:"shumishi",seatLabel:"枢密使",stance:"neutral",full:"临敌易将，兵家大忌。",short:"临敌易将，兵家大忌。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"朝命不行，是尾大不掉。",short:"朝命不行，尾大不掉。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"若其举兵内向，京畿难御。",short:"若举兵内向，京畿难御。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"将不可专，兵不可久假",short:"将不可专，兵不可久假"}
  ],choices:[
    {id:"a",label:"分其兵柄，另置副帅",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「分其兵柄，另置副帅」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"暂不裁抑，待战事毕",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「暂不裁抑，待战事毕」：因势利导，影响有限。"}},
    {id:"c",label:"召其入朝，夺其兵",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「召其入朝，夺其兵」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}}
  ]},
{
  id:"evt_177",no:177,orig:"L07",unlockYear:36,batch:5,
  category:"财赋民生",title:"国库空虚，请加赋",briefFull:"国库空虚，边费浩大，户部请加天下赋。",briefShort:"国库空虚，边费浩大，户部请加天下赋。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府（户部）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"不加赋，则无以待边费。",short:"不加赋，无以待边费。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"加赋则民怨，宜先节用。",short:"加赋则民怨，宜先节用。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"加赋须明其数，禁吏胥加派。",short:"加赋须明其数，禁加派。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"民力已竭，再加必生乱。",short:"民力已竭，再加必乱。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"财竭而加赋，是竭泽而渔",short:"财竭加赋，是竭泽而渔"}
  ],choices:[
    {id:"a",label:"加赋以充军费",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「加赋以充军费」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"b",label:"先裁冗费，再加其半",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「先裁冗费，再加其半」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"不加赋，借商税、官产",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「不加赋，借商税、官产」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_178",no:178,orig:"L08",unlockYear:36,batch:5,
  category:"财赋民生",title:"钱法纷乱，请整顿铸钱",briefFull:"市面旧钱、私钱纷杂，物价腾踊，户部请整顿铸钱、严禁私铸。",briefShort:"钱法纷乱，请整顿铸钱。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"钱法已坏，须收兑私钱、重定钱式。",short:"钱法已坏，须收兑私钱、重定钱式。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"私铸遍市，当严刑。",short:"伪造遍市，当严刑。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"铸钱无制，故钱轻物重。",short:"铸钱无制，钱轻物重。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"私钱不行，交易复归以物易物。",short:"私钱不行，复归物物相易。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"钱无制则轻，轻则民不信",short:"钱无制则轻"}
  ],choices:[
    {id:"a",label:"收兑私钱，重定钱式",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「收兑私钱，重定钱式」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"废私钱，专用官铸",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「废私钱，专用官铸」：因势利导，影响有限。"}},
    {id:"c",label:"严刑禁私铸，强令通行",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「严刑禁私铸，强令通行」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_179",no:179,orig:"L09",unlockYear:36,batch:5,
  category:"财赋民生",title:"军费浩大，请借商税",briefFull:"军费浩大，请预借商税、括富户之财。",briefShort:"军费浩大，请预借商税、括富户之财。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 京兆府、临州商路",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"预借商税，可应急需。",short:"预借商税，可应急需。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"括富户之财，近于劫夺。",short:"括富户之财，近于劫夺。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"借税须有偿还之约。",short:"借税须有偿还之约。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"商贾一散，市面即空。",short:"商贾一散，市面即空。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"取财有道，乃能久行",short:"取财有道，乃能久行"}
  ],choices:[
    {id:"a",label:"预借商税，许以偿还",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「预借商税，许以偿还」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"括富户之财，以充军费",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「括富户之财，以充军费」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}},
    {id:"c",label:"减宫中用度，以补军费",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「减宫中用度，以补军费」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}}
  ]},
{
  id:"evt_180",no:180,orig:"L10",unlockYear:36,batch:5,
  category:"财赋民生",title:"大户逃税，请严追",briefFull:"豪强大户隐匿田产、逃避赋税，请严追。",briefShort:"豪强大户隐匿田产、逃避赋税。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 元州、熙州",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"大户逃税，赋尽归小民。",short:"大户逃税，赋尽归小民。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"当清查隐田，追补旧欠。",short:"清查隐田，追补旧欠。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"大族世代盘踞，骤追恐激变。",short:"骤追恐激变。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"抗税不纳，依律论罪。",short:"抗税不纳，依律论罪。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"赋出于田，田隐则国贫",short:"田隐则国贫"}
  ],choices:[
    {id:"a",label:"清查隐田，严追旧欠",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「清查隐田，严追旧欠」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只追新欠，旧者宽免",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「只追新欠，旧者宽免」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"加重小民之赋，以补其缺",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「加重小民之赋，以补其缺」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_181",no:181,orig:"L11",unlockYear:36,batch:5,
  category:"财赋民生",title:"漕运断绝，京师粮荒",briefFull:"漕渠淤塞、盗匪截掠，漕运断绝，京师粮荒。",briefShort:"漕渠淤塞、盗匪截掠，漕运断绝，京师粮荒。",
  proposerSeat:"hubu",inner:false,anchor:"京畿道 · 临州·通洛县漕渠",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"京师粮尽，事最急。",short:"京师粮尽，事最急。"},
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"急浚漕渠，昼夜兴工。",short:"急浚漕渠，昼夜兴工。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"严缉截漕之盗。",short:"严缉截漕之盗。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"oppose",full:"京师粮荒，恐生民变，须增巡。",short:"粮荒恐生民变，须增巡。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"京师无粮，社稷之危",short:"京师无粮，社稷之危"}
  ],choices:[
    {id:"a",label:"急浚漕渠，并缉截漕之盗",hint:"库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等",style:"primary",effect:{"silver": -24000, "dao": {"troops": 600, "armyMorale": 3}, "favor": {"xungui": 1.3, "imperial": 1.4}, "authority": 2.1, "county": {"corruption": -1.4, "security": 2.1}, "note": "廷议定「急浚漕渠，并缉截漕之盗」：库银有耗、皇权稍张、边备增强、士气稍振、吏治稍清等。"}},
    {id:"b",label:"改行海运，别辟粮道",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「改行海运，别辟粮道」：因势利导，影响有限。"}},
    {id:"c",label:"减京师人口，遣散流寓",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「减京师人口，遣散流寓」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_182",no:182,orig:"L12",unlockYear:36,batch:5,
  category:"吏治监察",title:"朝臣分党互攻",briefFull:"朝臣分为两党，互相攻讦，政事尽废。",briefShort:"朝臣分为两党，互相攻讦，政事尽废。",
  proposerSeat:"shangshuling",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"党争不止，政事无成。",short:"党争不止，政事无成。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"两党皆有赃迹，宜并察之。",short:"两党皆有赃迹，宜并察。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宜调停两党，各退一步。",short:"调停两党，各退一步。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"朝党相攻，地方用人亦分彼此。",short:"地方用人，亦分彼此。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"党争之祸，甚于外患",short:"党争之祸，甚于外患"}
  ],choices:[
    {id:"a",label:"并察两党，择罪重者黜之",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「并察两党，择罪重者黜之」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"调停两党，各授其职",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「调停两党，各授其职」：因势利导，影响有限。"}},
    {id:"c",label:"尽逐一党，独任一方",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「尽逐一党，独任一方」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}}
  ]},
{
  id:"evt_183",no:183,orig:"L13",unlockYear:36,batch:5,
  category:"吏治监察",title:"台谏被逐，言路闭塞",briefFull:"御史中丞因言事被贬，台谏噤声，言路几绝。",briefShort:"御史中丞因言事被贬，台谏噤声。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 京兆府御史台",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"言官获罪，谁复敢言。",short:"言官获罪，谁复敢言。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"宜复其职，以开言路。",short:"复其职，以开言路。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"言路一开，恐群议纷然。",short:"言路一开，恐群议纷然。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"民间已不敢言政。",short:"民间已不敢言政。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"防民之口，甚于防川",short:"防民之口，甚于防川"}
  ],choices:[
    {id:"a",label:"复御史之职，广开言路",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「复御史之职，广开言路」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"不复议，另选言官",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「不复议，另选言官」：因势利导，影响有限。"}},
    {id:"c",label:"严禁妄言，以靖朝议",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「严禁妄言，以靖朝议」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_184",no:184,orig:"L14",unlockYear:36,batch:5,
  category:"吏治监察",title:"地方大吏跋扈",briefFull:"一道观察使兼领军民，政令自出，朝廷难制。",briefShort:"一道观察使兼领军民，政令自出。",
  proposerSeat:"shumi_fushi",inner:false,anchor:"青澜道 / 宣和道 · 明澜府、怀川府",anchorDaoIds:["qinglan", "xuanhe"],
  speeches:[
    {seat:"shumi_fushi",seatLabel:"同知枢密",stance:"neutral",full:"一道兼军民，权柄太重。",short:"一道兼军民，权柄太重。"},
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"可析其权，分置副贰。",short:"可析其权，分置副贰。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"其贪迹已著，宜先察。",short:"其贪迹已著，宜先察。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"大吏虽跋扈，亦能安一方。",short:"大吏虽跋扈，亦能安一方。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"尾大不掉，宜早为之所",short:"尾大不掉，宜早为之所"}
  ],choices:[
    {id:"a",label:"分其权柄，另置副贰",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「分其权柄，另置副贰」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"召其入朝，别授他职",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「召其入朝，别授他职」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"c",label:"因其能，委以重任",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「因其能，委以重任」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_185",no:185,orig:"L15",unlockYear:36,batch:5,
  category:"吏治监察",title:"老臣乞骸骨",briefFull:"数位老臣同时乞骸骨归乡，朝中一时无人。",briefShort:"数位老臣同时乞骸骨归乡。",
  proposerSeat:"libu_personnel",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"libu_personnel",seatLabel:"吏部尚书",stance:"neutral",full:"老臣尽去，新政无人承。",short:"老臣尽去，新政无人承。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"可留其半，许其半归。",short:"留其半，许其半归。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"老者当优礼，不可强留。",short:"老者当优礼，不可强留。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"老臣归乡，亦能安地方。",short:"老臣归乡，亦能安地方。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"用贤不限年，亦当恤老",short:"用贤不限年，亦当恤老"}
  ],choices:[
    {id:"a",label:"优礼许归，另选新进",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「优礼许归，另选新进」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"b",label:"留其半，许其半归",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「留其半，许其半归」：因势利导，影响有限。"}},
    {id:"c",label:"一概不许，强留其任",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「一概不许，强留其任」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_186",no:186,orig:"L16",unlockYear:36,batch:5,
  category:"吏治监察",title:"权臣请封王",briefFull:"有功之臣请封异姓王，朝议沸然。",briefShort:"有功之臣请封异姓王，朝议沸然。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"异姓封王，非祖宗之制。",short:"异姓封王，非祖宗之制。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"其功虽大，封公足矣。",short:"其功虽大，封公足矣。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"封王之礼，不可轻议。",short:"封王之礼，不可轻议。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"异姓为王，宗室不服。",short:"异姓为王，宗室不服。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"赏不失制，乃能长久",short:"赏不失制，乃能长久"}
  ],choices:[
    {id:"a",label:"依制驳回，改封国公",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「依制驳回，改封国公」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"准其封王，以酬大功",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「准其封王，以酬大功」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"封王而不予兵权",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"secondary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「封王而不予兵权」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}}
  ]},
{
  id:"evt_187",no:187,orig:"L17",unlockYear:36,batch:5,
  category:"礼制宗藩",title:"东宫参议政务权责之争",briefFull:"太子于东宫讲读之外参议庶政，与宰辅权责相混，政令两出。",briefShort:"东宫参议庶政，与宰辅权责相混。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 宫城东宫",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"东宫参议，须明其权责。",short:"东宫参议，须明权责。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"政令两出，臣下无所适从。",short:"政令两出，臣下无所适从。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"当立东宫参议条例，不得侵宰辅之权。",short:"当立参议条例。"},
    {seat:"taizi_taifu",seatLabel:"太子太傅",stance:"neutral",full:"参议政事，方能历练。",short:"参议政事，方能历练。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"权责分明，则上下安",short:"权责分明，则上下安"}
  ],choices:[
    {id:"a",label:"立参议条例，明其权责",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「立参议条例，明其权责」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"太子专决庶务，宰辅总其大",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「太子专决庶务，宰辅总其大」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"收参议之权，仍由宰辅主政",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「收参议之权，仍由宰辅主政」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_188",no:188,orig:"L18",unlockYear:36,batch:5,
  category:"礼制宗藩",title:"国本之争",briefFull:"太子失爱，诸王窥伺，朝臣各拥一王，国本动摇。",briefShort:"太子失爱，诸王窥伺，朝臣各拥一王。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"国本一动，天下不安。",short:"国本一动，天下不安。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"oppose",full:"储位已定，不可轻易。",short:"储位已定，不可轻易。"},
    {seat:"zhongshuling",seatLabel:"中书令、御史中丞",stance:"neutral",full:"诸王私结朝臣，宜察。",short:"诸王私结朝臣，宜察。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"诸王皆帝子，何独厚一。",short:"诸王皆帝子，何独厚一。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"储贰之位，定则不可摇",short:"储贰之位，定则不可摇"}
  ],choices:[
    {id:"a",label:"固守储位，禁诸王交通朝臣",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「固守储位，禁诸王交通朝臣」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"择贤更立，以安社稷",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「择贤更立，以安社稷」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"c",label:"并封诸王，各予其分",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「并封诸王，各予其分」：民心稍升、皇权稍损、内廷称善。"}}
  ]},
{
  id:"evt_189",no:189,orig:"L19",unlockYear:36,batch:5,
  category:"礼制宗藩",title:"先帝祔庙之议",briefFull:"先帝将祔庙，昭穆当迁，礼官争议。",briefShort:"先帝将祔庙，昭穆当迁，礼官争议。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府崇元庙",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"祔庙迁昭穆，礼有明文。",short:"祔庙迁昭穆，礼有明文。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"当依七庙之制，迁其远祖。",short:"依七庙之制，迁其远祖。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"oppose",full:"迁庙大事，不可苟简。",short:"迁庙大事，不可苟简。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"礼有因革，不失其序",short:"礼有因革，不失其序"}
  ],choices:[
    {id:"a",label:"依七庙制迁祧",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「依七庙制迁祧」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}},
    {id:"b",label:"别建一庙，不迁昭穆",hint:"库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等",style:"secondary",effect:{"silver": -12000, "morale": 1.7, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4}, "authority": -0.7, "note": "廷议定「别建一庙，不迁昭穆」：库银有耗、民心稍升、皇权稍损、吏治稍清、清流称善等。"}},
    {id:"c",label:"简其仪注，从速祔庙",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「简其仪注，从速祔庙」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_190",no:190,orig:"L20",unlockYear:36,batch:5,
  category:"礼制宗藩",title:"宗室请复封爵",briefFull:"先朝削夺之宗室封爵，其后人请复。",briefShort:"先朝削夺之宗室封爵，其后人请复。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府（宗正寺）",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"削爵有故，不可尽复。",short:"削爵有故，不可尽复。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"复爵须核其世系。",short:"复爵须核其世系。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"宗人失爵久矣，宜复其旧。",short:"宗人失爵久矣，宜复其旧。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"复爵即复禄，国用难支。",short:"复爵即复禄，国用难支。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"恩不滥施，亦不永绝",short:"恩不滥施，亦不永绝"}
  ],choices:[
    {id:"a",label:"核其世系，分别复爵",hint:"民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等",style:"primary",effect:{"authority": 2.3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 3.4, "xungui": -1}, "morale": 0.7, "note": "廷议定「核其世系，分别复爵」：民心稍升、皇权稍张、吏治稍清、治安稍靖、内廷称善等。"}},
    {id:"b",label:"尽复旧爵，以安宗人",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「尽复旧爵，以安宗人」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"一概不复，仍其旧籍",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「一概不复，仍其旧籍」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_191",no:191,orig:"L44",unlockYear:36,batch:5,
  category:"礼制宗藩",title:"顾命之议",briefFull:"天子渐老，储位已定而顾命之臣未定。",briefShort:"天子渐老，储位已定而顾命之臣未定。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"储位已定，而顾命之臣未定，宜早议。",short:"顾命之臣未定，宜早议。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"顾命之臣，宜择重望者。",short:"宜择重望者。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"oppose",full:"顾命之臣权太重，恐生他变。",short:"顾命权太重，恐生他变。"},
    {seat:"zongshi",seatLabel:"宗室",stance:"neutral",full:"宗室亦当预闻后事。",short:"宗室亦当预闻后事。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"后事之定，宜早不宜迟",short:"后事之定，宜早不宜迟"}
  ],choices:[
    {id:"a",label:"预定顾命之臣，托以大事",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「预定顾命之臣，托以大事」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"顾命以宗室、宰辅共之",hint:"民心稍升、皇权稍损、内廷称善",style:"secondary",effect:{"morale": 1, "authority": -1, "favor": {"imperial": 2}, "note": "廷议定「顾命以宗室、宰辅共之」：民心稍升、皇权稍损、内廷称善。"}},
    {id:"c",label:"不预立，临时择贤",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「不预立，临时择贤」：因势利导，影响有限。"}}
  ]},
{
  id:"evt_192",no:192,orig:"L21",unlockYear:36,batch:5,
  category:"灾异舆情",title:"大疫",briefFull:"大疫流行，死者相枕，州县请药请医。",briefShort:"大疫流行，死者相枕，州县请药请医。",
  proposerSeat:"hubu",inner:false,anchor:"泰宁道 / 宣和道 · 丰靖府、宁州",anchorDaoIds:["xuanhe", "taining"],
  speeches:[
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"疫势甚急，宜速发药。",short:"疫势甚急，宜速发药。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"可禳于社稷，以安民心。",short:"可禳于社稷，以安民心。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"疫死者众，须禁弃尸于野。",short:"禁弃尸于野。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"防疫物资，须防截留。",short:"防疫物资，须防截留。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京师门禁，须察疫气。",short:"京师门禁，须察疫气。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"疫者天灾，救之在人",short:"疫者天灾，救之在人"}
  ],choices:[
    {id:"a",label:"遣医发药，遍及州县",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「遣医发药，遍及州县」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"封锁疫区，禁其出入",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「封锁疫区，禁其出入」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"c",label:"禳祭安民，量力施药",hint:"库银有耗、民心稍升、吏治稍清、清流称善、世家称善",style:"secondary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -4}, "favor": {"qingliu": 2, "shijia": 1}, "note": "廷议定「禳祭安民，量力施药」：库银有耗、民心稍升、吏治稍清、清流称善、世家称善。"}}
  ]},
{
  id:"evt_193",no:193,orig:"L22",unlockYear:36,batch:5,
  category:"灾异舆情",title:"大水",briefFull:"大水漫溢，漂没数州，流民载道。",briefShort:"大水漫溢，漂没数州，流民载道。",
  proposerSeat:"gongbu",inner:false,anchor:"青澜道 / 宣和道 · 淳州、宁州",anchorDaoIds:["qinglan", "xuanhe"],
  speeches:[
    {seat:"gongbu",seatLabel:"工部尚书",stance:"neutral",full:"堤防尽溃，须大修。",short:"堤防尽溃，须大修。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"赈济与修堤，费出浩大。",short:"赈济与修堤，费出浩大。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"察地方匿灾与侵冒赈粮。",short:"察匿灾与侵冒赈粮。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"oppose",full:"流民入城，恐生事端。",short:"流民入城，恐生事端。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"水患之后，必有饥疫",short:"水患之后，必有饥疫"}
  ],choices:[
    {id:"a",label:"大修堤防，广赈流民",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「大修堤防，广赈流民」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"只赈不修，暂安目前",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只赈不修，暂安目前」：因势利导，影响有限。"}},
    {id:"c",label:"迁民高地，弃其故田",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「迁民高地，弃其故田」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_194",no:194,orig:"L23",unlockYear:36,batch:5,
  category:"灾异舆情",title:"边报沓至，请预储军粮",briefFull:"边镇报急、流民渐众，朝野惊惧，侍中请预储军粮、整饬边备，勿惑于谣传。",briefShort:"边报沓至，请预储军粮、整边备。",
  proposerSeat:"shizhong",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"shizhong",seatLabel:"侍中",stance:"neutral",full:"边报沓至，宜修武备、预储军粮。",short:"边报沓至，宜修武备、预储军粮。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"谣传多过其实，然边备不可弛。",short:"谣传多过其实，然边备不可弛。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"可借此察边镇弊政、开言路。",short:"借边报开言路、察弊政。"},
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"京师人心浮动，宜增巡守。",short:"京师人心浮动，宜增巡守。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"谣传不足畏，边备不可废",short:"谣传不足畏，边备不可废"}
  ],choices:[
    {id:"a",label:"预储军粮、整饬边备",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -24400, "morale": 3.7, "county": {"refugees": -8, "corruption": -2.8}, "favor": {"qingliu": 3.4, "imperial": 1, "shijia": 0.7}, "dao": {"relieveDisaster": true}, "note": "廷议定「预储军粮、整饬边备」：库银有耗、民心稍升、灾情得纾、流民稍安、吏治稍清等。"}},
    {id:"b",label:"置之不理，照常视朝",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「置之不理，照常视朝」：因势利导，影响有限。"}},
    {id:"c",label:"严查妖言，并科商税以充边备",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「严查妖言，并科商税以充边备」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_195",no:195,orig:"L24",unlockYear:36,batch:5,
  category:"灾异舆情",title:"京畿民变",briefFull:"京师米价腾踊，市民聚众围官署，几至大乱。",briefShort:"京师米价腾踊，市民聚众围官署。",
  proposerSeat:"dianqiansi",inner:false,anchor:"京畿道 · 京兆府",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"民聚围署，恐成大变，请发兵。",short:"民聚围署，恐成大变。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"oppose",full:"聚众犯上，法不可纵。",short:"聚众犯上，法不可纵。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"根源在米价，开仓即散。",short:"根源在米价，开仓即散。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"宜察激变之由，惩其贪吏。",short:"察激变之由，惩其贪吏。"},
    {seat:"guanfeng",seatLabel:"观风参议",stance:"neutral",full:"民本非乱，饥耳。",short:"民本非乱，饥耳。"},
    {seat:"sangong",seatLabel:"三公",stance:"oppose",full:"民可安，不可激",short:"民可安，不可激"}
  ],choices:[
    {id:"a",label:"开仓平粜，宣谕散众",hint:"库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "dao": {"relieveDisaster": true}, "note": "廷议定「开仓平粜，宣谕散众」：库银有耗、民心稍升、灾情得纾、流民稍安、清流称善等。"}},
    {id:"b",label:"发兵弹压，严办首恶",hint:"库银稍裕、民心受压、边备增强、士气稍振、赋基稍增等",style:"danger",effect:{"silver": 19200, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02, "troops": 420, "armyMorale": 2.1}, "favor": {"haoqiang": 1, "qingliu": -1, "xungui": 1.4}, "note": "廷议定「发兵弹压，严办首恶」：库银稍裕、民心受压、边备增强、士气稍振、赋基稍增等。"}},
    {id:"c",label:"惩贪吏、减商税，以平民怨",hint:"库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "dao": {"relieveDisaster": true}, "note": "廷议定「惩贪吏、减商税，以平民怨」：库银有耗、民心稍升、皇权稍张、灾情得纾、流民稍安等。"}}
  ]},
{
  id:"evt_196",no:196,orig:"L25",unlockYear:36,batch:5,
  category:"宫闱内廷",title:"宫中用度不继，请立券借库",briefFull:"宫中用度不继，内侍都知请借国库，御史请立券限期归还，三公请裁减宫费。",briefShort:"宫中用度不继，请借库或裁费。",
  proposerSeat:"bingbi_taijian",inner:false,anchor:"京畿道 · 宫城内帑",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"宫中岁供已竭，请借支国库。",short:"宫中岁供已竭，请借支国库。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"国库亦空，无可借支。",short:"国库亦空，无可借支。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"宫中借库，须立券、限期归还。",short:"借库须立券、限期归还。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"宫用当节，不当取之国用",short:"宫用当节，不当取之国用"}
  ],choices:[
    {id:"a",label:"裁减宫中用度，不借国库",hint:"库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等",style:"primary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8, "corruption": -1.4, "security": 2.1}, "favor": {"qingliu": 2, "imperial": 2.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「裁减宫中用度，不借国库」：库银有耗、民心稍升、皇权稍张、流民稍安、吏治稍清等。"}},
    {id:"b",label:"借支国库，立券限期归还",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「借支国库，立券限期归还」：因势利导，影响有限。"}},
    {id:"c",label:"由国库岁给，不立券",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「由国库岁给，不立券」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_197",no:197,orig:"L26",unlockYear:36,batch:5,
  category:"宫闱内廷",title:"内侍交通外朝，请裁抑",briefFull:"内侍交通外朝、干预政事，御史请裁抑，皇城司稽查出入。",briefShort:"内侍交通外朝，御史请裁抑。",
  proposerSeat:"yushi_zhongcheng",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"内侍交通外朝，宜严加裁抑。",short:"内侍交通外朝，宜严加裁抑。"},
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"内侍只供使令，何曾预政。",short:"内侍只供使令，何曾预政。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"内外之界，须明定。",short:"内外之界，须明定。"},
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"内侍出入，皆在稽查之内。",short:"内侍出入，皆在稽查之内。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"内侍预政，历代之祸可鉴",short:"内侍预政，历代之祸可鉴"}
  ],choices:[
    {id:"a",label:"严禁内侍交通外朝",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严禁内侍交通外朝」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"只罪其尤者，余不深究",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只罪其尤者，余不深究」：因势利导，影响有限。"}},
    {id:"c",label:"纵内侍营求财利，以献纳充国用",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「纵内侍营求财利，以献纳充国用」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_198",no:198,orig:"L27",unlockYear:36,batch:5,
  category:"宫闱内廷",title:"后宫争位",briefFull:"太子生母与宠妃争位，后宫分立，波及朝局。",briefShort:"太子生母与宠妃争位，后宫分立。",
  proposerSeat:"bingbi_taijian",inner:false,anchor:"京畿道 · 宫城",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"后宫不宁，恐及国本。",short:"后宫不宁，恐及国本。"},
    {seat:"shizhong",seatLabel:"侍中",stance:"oppose",full:"中宫之位，礼有定分，不可摇。",short:"中宫之位，礼有定分。"},
    {seat:"libu_rites",seatLabel:"礼部尚书",stance:"neutral",full:"位号既定，宜正其仪。",short:"位号既定，宜正其仪。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"外朝不得附后宫，宜察交通。",short:"外朝不得附后宫。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"内乱不弭，必及于外",short:"内乱不弭，必及于外"}
  ],choices:[
    {id:"a",label:"正位号，明定尊卑",hint:"库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等",style:"primary",effect:{"silver": -12000, "morale": 1, "county": {"corruption": -5.4, "security": 2.1}, "favor": {"qingliu": 2, "shijia": 1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「正位号，明定尊卑」：库银有耗、民心稍升、皇权稍张、吏治稍清、治安稍靖等。"}},
    {id:"b",label:"调和两宫，各安其分",hint:"库银有耗、民心稍升、流民稍安、清流称善、内廷称善",style:"secondary",effect:{"silver": -16000, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1}, "note": "廷议定「调和两宫，各安其分」：库银有耗、民心稍升、流民稍安、清流称善、内廷称善。"}},
    {id:"c",label:"废其位号，以绝争端",hint:"库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等",style:"danger",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1}, "note": "廷议定「废其位号，以绝争端」：库银稍裕、民心受压、赋基稍增、流民略增、豪强称善等。"}}
  ]},
{
  id:"evt_199",no:199,orig:"L28",unlockYear:36,batch:5,
  category:"宫闱内廷",title:"禁军骄横，请整肃",briefFull:"禁军久无战事，骄横不法，市井苦之，请整肃。",briefShort:"禁军久无战事，骄横不法，市井苦之。",
  proposerSeat:"dianqiansi",inner:false,anchor:"京畿道 · 京兆府禁军",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"dianqiansi",seatLabel:"殿前司都指挥使",stance:"neutral",full:"禁军不法，臣请自劾。",short:"禁军不法，臣请自劾。"},
    {seat:"bingbu",seatLabel:"兵部尚书",stance:"neutral",full:"当立军法，明其赏罚。",short:"当立军法，明其赏罚。"},
    {seat:"xingbu",seatLabel:"刑部尚书",stance:"neutral",full:"犯法者与民同罪。",short:"犯法者与民同罪。"},
    {seat:"hubu",seatLabel:"户部尚书",stance:"neutral",full:"整肃须增饷，以安其心。",short:"整肃须增饷，以安其心。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"兵骄则难制，制之在法",short:"兵骄难制，制之在法"}
  ],choices:[
    {id:"a",label:"严立军法，整肃禁军",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"primary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「严立军法，整肃禁军」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}},
    {id:"b",label:"增饷慰劳，渐次整肃",hint:"库银有耗、民心稍升、边备增强、士气稍振、流民稍安等",style:"secondary",effect:{"silver": -32800, "morale": 3, "county": {"refugees": -8}, "favor": {"qingliu": 2, "imperial": 1, "xungui": 1.4}, "dao": {"troops": 420, "armyMorale": 2.1}, "note": "廷议定「增饷慰劳，渐次整肃」：库银有耗、民心稍升、边备增强、士气稍振、流民稍安等。"}},
    {id:"c",label:"调其出京，分屯诸道",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「调其出京，分屯诸道」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]},
{
  id:"evt_200",no:200,orig:"L29",unlockYear:36,batch:5,
  category:"宫闱内廷",title:"内侍与外朝勾结",briefFull:"皇城司查获内侍与外朝大员私相往来，事涉宫禁，御史请并察。",briefShort:"皇城司查获内侍与外朝往来。",
  proposerSeat:"chenghuangsi",inner:false,anchor:"京畿道 · 宫城皇城司",anchorDaoIds:["jingji"],
  speeches:[
    {seat:"chenghuangsi",seatLabel:"提举皇城司",stance:"neutral",full:"内侍与外臣交通，迹已彰。",short:"内侍与外臣交通，迹已彰。"},
    {seat:"yushi_zhongcheng",seatLabel:"御史中丞",stance:"neutral",full:"内外勾结，宜并察之。",short:"内外勾结，宜并察之。"},
    {seat:"bingbi_taijian",seatLabel:"入内内侍省都知",stance:"neutral",full:"往来者多因公事，未可尽疑。",short:"往来多因公事，未可尽疑。"},
    {seat:"shangshuling",seatLabel:"尚书令",stance:"neutral",full:"若深究，恐牵连太广。",short:"若深究，恐牵连太广。"},
    {seat:"sangong",seatLabel:"三公",stance:"neutral",full:"内外之交，国之隙也",short:"内外之交，国之隙也"}
  ],choices:[
    {id:"a",label:"借彻查之名，籍没其赀以充国用",hint:"库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等",style:"primary",effect:{"silver": 36000, "morale": -3, "county": {"refugees": 6, "corruption": -1.4, "security": 2.1}, "dao": {"taxBasePct": 0.02}, "favor": {"haoqiang": 1, "qingliu": -1, "imperial": 1.4, "xungui": -0.7}, "authority": 2.1, "note": "廷议定「借彻查之名，籍没其赀以充国用」：库银稍裕、民心受压、皇权稍张、赋基稍增、流民略增等。"}},
    {id:"b",label:"只罪内侍，宽其外臣",hint:"因势利导，影响有限",style:"secondary",effect:{"note": "廷议定「只罪内侍，宽其外臣」：因势利导，影响有限。"}},
    {id:"c",label:"明定内外交通之禁",hint:"皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望",style:"secondary",effect:{"authority": 3, "county": {"corruption": -2, "security": 3}, "favor": {"imperial": 2, "xungui": -1}, "note": "廷议定「明定内外交通之禁」：皇权稍张、吏治稍清、治安稍靖、内廷称善、勋贵怨望。"}}
  ]}
];
