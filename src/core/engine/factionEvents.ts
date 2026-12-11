/**
 * 派系专属随机事件（2026-11-21，用户随机事件文档①）
 *
 * 五派（清流/勋贵/世家/豪强/宦官）× 良/中/恶三性 × 4 变体 = 60 条。
 * 制衡原则（用户确认"后者"）：大部分事件零和——一派得利必有另一派受损，
 * 杜绝完美收益；仅少数真正善政允许"小幅正和"（民心/财政极微增长）。
 *
 * 数值仅表影响方向，量级由本文件统一控制（不照搬用户文档数值）。
 * 模板遵循 courtEvents.ts 的 CourtEventTemplate 接口，并入同一事件池抽取。
 */
import {
  CentralOfficeId,
  DaoId,
  FactionId,
  GameState,
  MemorialChoice,
  Official,
} from '../types/game';
import { SeededRng } from './rng';
import { CourtEventTemplate, OutcomeTier } from './courtEvents';
import { adjustFavor } from './favorSystem';
import { noteFactionEventStanceTrend } from './factionStanceTrend';
import { applyGroupEffect, GroupMetricEffect } from './groupAttitude';
import {
  DisputeLevel, judgeAllStances, applyStanceFavor as applyStanceFavorByTags,
  stanceSpeechLines, stanceReactionNote,
} from './factionStanceAI';

type Nature = 'good' | 'neutral' | 'evil';

interface FactionProfile {
  id: FactionId;
  office: CentralOfficeId;
  fallback: string;
  fallbackOffice: string;
  rival: FactionId; // 零和受损方
  label: string;
}

/** 单个变体：{dao} 会替换为实际道名 */
interface Variant {
  title: string;
  body: string;
  choices: { id: string; label: string; hint: string; style: 'primary' | 'secondary' | 'danger' }[];
  /** 三个选项对应的结果叙述（tier 由制衡规则决定） */
  outcomes: [string, string, string];
  /** 善政正和标记：仅少数真正利民事件可小幅正和 */
  positiveSum?: boolean;
  /** 方向：1=选项0助本派（默认）；-1=选项0为惩治本派（恶事件及个别中性事件） */
  direction?: 1 | -1;
  /** 受损派系覆盖：默认取 PROFILES 的 rival；文案点名其他派系时逐条指定 */
  rival?: FactionId;
  /**
   * 群体态度事件：言官/转运司/禁军/边军/世家/寒门/宦官/军户等主体不绑定五派系。
   * 结算只改七维指标与钱粮民心，不走 applyChoiceBalance。
   */
  group?: {
    effects: GroupMetricEffect[];
    /** 随机核查：命中指定选项时按概率二选一（如风闻讦告的查实/查无实据） */
    random?: {
      choiceIndex: number;
      chance: number;
      hit: { effect: GroupMetricEffect; note: string };
      miss: { effect: GroupMetricEffect; note: string };
    };
  };
  /**
   * 政见标签 AI：群体态度事件叠加五派按标签推导的立场与好感。
   * choices 顺序与 options 一致；dispute 决定台词长度与好感减半。
   */
  stance?: {
    dispute: DisputeLevel;
    choices: string[][];
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const PROFILES: FactionProfile[] = [
  { id: 'qingliu', office: 'yushi_zhongcheng', fallback: '御史中丞', fallbackOffice: '御史台', rival: 'shijia', label: '清流' },
  { id: 'xungui', office: 'bingbu', fallback: '兵部署官', fallbackOffice: '尚书省兵部', rival: 'qingliu', label: '勋贵' },
  { id: 'shijia', office: 'libu_rites', fallback: '礼部署官', fallbackOffice: '尚书省礼部', rival: 'qingliu', label: '世家' },
  { id: 'haoqiang', office: 'hubu', fallback: '户部署官', fallbackOffice: '尚书省户部', rival: 'qingliu', label: '豪强' },
  { id: 'eunuch', office: 'bingbi_taijian', fallback: '内侍都知', fallbackOffice: '入内内侍省', rival: 'qingliu', label: '宦官' },
];

/** 制衡：受益派 ±、对立派反向 ±；宦官走忠诚缓冲入口 */
function shiftFavor(state: GameState, fid: FactionId, delta: number): void {
  adjustFavor(state, fid, delta);
  // P2-④ 白名单埋点：派系事件好感损益带出士风倾向；不劫持 adjustFavor 本身
  noteFactionEventStanceTrend(state, fid, delta);
}

// ==================== 60 条事件种子：五派 × 良/中/恶 × 4 变体 ====================
// 说明：choice[0]=助本派，choice[1]=助对立派/抑制本派，choice[2]=折中。
// outcomes 依次对应三个选项的结果叙述。

type EventFaction = Exclude<FactionId, 'imperial'>;
const SEEDS: Record<EventFaction, Record<Nature, Variant[]>> = {
  qingliu: {
    good: [
      {
        title: '御史纠劾盐铁使侵民',
        body: `臣闻{dao}盐铁使近以官价强售、抑配民间，闾阎愁苦。言官职在纠察，谨列其状，请陛下下御史台按问，勿使苛政病民。`,
        choices: [
          { id: 'investigate', label: '敕御史台按问盐铁使', hint: '清流称善、豪强财路受阻', style: 'primary' },
          { id: 'shield', label: '谓风闻无据，慰留盐铁使', hint: '国库盐利得保，清流失望', style: 'secondary' },
          { id: 'audit', label: '令户部会同核查账目', hint: '各派折中，真相渐明', style: 'secondary' },
        ],
        rival: 'haoqiang',
        outcomes: ['御史得行其志，贪吏落职，然盐课暂减、豪强侧目。', '盐铁如故，国用无缺，言官暗叹圣意不在清明。', '账目一出，侵冒者退赃了案，朝野各安。'],
        positiveSum: true,
      },
      {
        title: '清流请复寒门取士额',
        body: `{dao}今岁贡院榜出，寒门寥寥、世家子弟占据大半。御史请增寒门取士名额，以广朝廷取才之路，杜门禁之讥。`,
        choices: [
          { id: 'expand', label: '增寒门名额，裁世家荫补', hint: '清流振奋、世家怨望', style: 'primary' },
          { id: 'keep', label: '仍循旧额，勿扰成法', hint: '世家安、寒门失望', style: 'secondary' },
          { id: 'partial', label: '略增寒门二三名以示公', hint: '两派折中', style: 'secondary' },
        ],
        outcomes: ['寒门得进，清流称圣明，世家私叹子弟失路。', '旧额不变，世家感恩，寒门才士沉沦草野。', '微增数名，各派无大喜恶，取士稍广。'],
      },
      {
        title: '言官劾边镇虚报首级',
        body: `{dao}边将报斩获甚众，御史巡边却发现首级多为冒领、实乃平民。此风若长，军功尽伪，边政日坏。`,
        choices: [
          { id: 'punish', label: '严查冒功，按军法问罪', hint: '军纪一肃、勋贵衔恨', style: 'primary' },
          { id: 'ignore', label: '边情紧急，功名姑且勿究', hint: '勋贵感恩、清流愤懑', style: 'secondary' },
          { id: 'verify', label: '遣中使复核再定', hint: '耗日费银，真相待查', style: 'secondary' },
        ],
        rival: 'xungui',
        outcomes: ['冒功者伏法，军伍震肃，勋贵切齿言官多事。', '冒功得保，边将效命而军功日伪，清流空叹。', '复核迁延，功过未定，两派各持一说。'],
      },
      {
        title: '清流请减宫中用度',
        body: `岁歉民艰，御史请自宫廷减膳撤乐、停不急之役，以示与民休息。此议一出，内廷与外朝各有争执。`,
        choices: [
          { id: 'cut', label: '允减宫费，躬行节俭', hint: '清流称颂、内廷不悦', style: 'primary' },
          { id: 'reject', label: '礼制不可废，宫费仍旧', hint: '内廷安、清流失望', style: 'secondary' },
          { id: 'symbolic', label: '略减浮费以塞言路', hint: '象征性折中', style: 'secondary' },
        ],
        rival: 'eunuch',
        outcomes: ['宫费稍减，清流颂圣德，内廷怨形于色。', '宫费如旧，内廷感恩，言官谓君不与民同苦。', '略裁浮费，各派皆无大得失。'],
        positiveSum: true,
      },
    ],
    neutral: [
      {
        title: '御史与户部转运司互劾',
        body: `{dao}御史弹户部转运司苛征，转运司反劾御史受豪强请托。二臣各执一词；转运司只是户部职官，并非独立派系，请陛下就事论事。`,
        choices: [
          { id: 'back_yushi', label: '偏信御史，查办转运司', hint: '吏治小升、财用小跌；户部官吏群体心生忌惮', style: 'primary' },
          { id: 'back_zhuan', label: '保转运司，斥责御史多事', hint: '财用稳住、吏治下跌；御史言官群体不满', style: 'secondary' },
          { id: 'both_probe', label: '遣使核查，暂缓处置', hint: '朝局小升，消耗银两', style: 'secondary' },
        ],
        outcomes: [
          '朱批偏信御史：转运司官吏噤声，言路稍张，户部财赋调度却为之一滞。',
          '朱批慰留转运司：财赋如常，御史言官谓圣意厌闻民瘼，吏治稍弛。',
          '遣使核查：两造暂息争辩，朝局稍安，然差旅耗银不赀。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['肃吏治', '严控财弊', '扰动漕运'],
            ['保障漕运', '宽宥财官', '姑息弊情'],
            ['审慎核查', '耗费经费', '平息争端']
          ],
        },
        group: {
          effects: [
            { metrics: { lizhi: 1, caizheng: -1 }, treasury: -1000 },
            { metrics: { lizhi: -1 } },
            { metrics: { court: 1 }, treasury: -1500 },
          ],
        },
      },
      {
        title: '清流议赦流民还是严捕',
        body: `{dao}岁歉流民聚集成群，地方请严捕，御史请开仓招抚。宽严之间，关系民生与治安。`,
        choices: [
          { id: 'lenient', label: '从御史议，招抚流民', hint: '民心安、豪强畏田赋追夺', style: 'primary' },
          { id: 'strict', label: '从严捕治，解散流众', hint: '地方安、清流谓失仁', style: 'secondary' },
          { id: 'mixed', label: '剿抚兼施，分别首从', hint: '折中但耗银粮', style: 'secondary' },
        ],
        rival: 'haoqiang',
        outcomes: ['流民就抚，民怨稍纾，田主豪强怨其夺佃。', '流民散去，地方靖而清流讥其不仁。', '首恶就擒、胁从归农，两派各有一得。'],
      },
      {
        title: '言官请立起居注详录',
        body: `御史请整肃起居注、凡事皆录，使君臣言行有考、史官得以考订。此议约束君权，近侍宦官多以为不便，然不涉宦官派系好感。`,
        choices: [
          { id: 'record', label: '准奏，立详录事事可考', hint: '文官群体赞许、朝局小升；近侍宦官不悦（仅台词）', style: 'primary' },
          { id: 'limit', label: '驳回，机务不必尽录', hint: '朝局小跌；言官接连上疏，短期持续承压', style: 'secondary' },
          { id: 'partial', label: '常朝录、内廷从简', hint: '折中，朝局略稳', style: 'secondary' },
        ],
        outcomes: [
          '准立详录：文官称颂，朝局稍肃；近侍私叹举手投足皆书于简策。',
          '机务免录：言官接连上疏，朝局短期承压，史笔终留缺漏。',
          '常朝有考、内廷从简：各安其便，朝局无大起伏。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['彰史法', '受史官监督', '约束内廷'],
            ['独断自主', '不受史官拘束', '压制言路'],
            ['复古制', '规范言责', '折中息争']
          ],
        },
        group: {
          effects: [
            { metrics: { court: 1 } },
            { metrics: { court: -1 }, courtPressureTurns: 2 },
            { metrics: { court: 0.5 } },
          ],
        },
      },
      {
        title: '清流弹劾观风参议尸位',
        body: `{dao}观风参议久无建白，御史劾其尸位素餐、虚耗俸禄。然此职多为安置豪强显贵，去留牵扯派系。`,
        choices: [
          { id: 'remove', label: '准劾，罢黜失职参议', hint: '清流称快、豪强失位', style: 'primary' },
          { id: 'retain', label: '参议乃优礼旧臣，勿轻罢', hint: '豪强安、清流不平', style: 'secondary' },
          { id: 'warn', label: '申饬警戒，留任观后效', hint: '折中观望', style: 'secondary' },
        ],
        rival: 'haoqiang',
        outcomes: ['失职者罢，清流称快，豪强怨朝廷寡情。', '参议留任，豪强感恩，言官谓纪纲不振。', '申饬一番，参议稍敛，两派无大得失。'],
      },
    ],
    evil: [
      {
        title: '御史受豪强请托构陷县令',
        body: `密报：{dao}某御史屡受豪强宴请，近复上疏弹劾清正县令，状多虚构。此乃言官挟私、卖直沽名之弊。`,
        choices: [
          { id: 'expose', label: '查实构陷，按律黜御史', hint: '县令得雪、清流蒙羞', style: 'primary' },
          { id: 'uphold', label: '言官风闻奏事，不必深究', hint: '清流护短、豪强得逞', style: 'secondary' },
          { id: 'recheck', label: '发回原审复核', hint: '迁延，真相未白', style: 'secondary' },
        ],
        rival: 'haoqiang',
        outcomes: ['御史伏罪，县令复职，清流因己中人构陷而气短。', '构陷得逞，清正县令去职，豪强暗中称庆。', '复核无期，县令悬念，两派互相推诿。'],
      },
      {
        title: '清流结党把持铨选',
        body: `吏部近除授多出一门，寒士谓清流相互标榜、把持铨政，非其党者不得进，言路渐成门户。`,
        choices: [
          { id: 'break', label: '下旨破其门户，另简人才', hint: '寒士得进、清流受挫', style: 'primary' },
          { id: 'allow', label: '清流主铨乃公论所归', hint: '清流固权、他派怨', style: 'secondary' },
          { id: 'balance', label: '铨选各派参用', hint: '分权折中', style: 'secondary' },
        ],
        outcomes: ['门户稍破，寒士得进，清流怨圣上疑己。', '清流固位，他派叹铨政为一家之私。', '各派参用，铨政稍均，清流不无微词。'],
      },
      {
        title: '御史以风闻讦告大臣',
        body: `{dao}御史不待实据，连上数疏讦告大臣阴私。大臣只是身份，不预设派系；准奏查办须以实据为准，核查结果随机。`,
        choices: [
          { id: 'investigate', label: '准奏查办，遣使核验', hint: '吏治小升；查实有罪收益更高，查无实据则朝局下跌', style: 'primary' },
          { id: 'suppress', label: '压下奏疏，戒其风闻', hint: '吏治下跌，助长贪瞒之风', style: 'secondary' },
          { id: 'caution', label: '存言路而切责妄言', hint: '折中，吏治略稳', style: 'secondary' },
        ],
        outcomes: [
          '遣使核验：风闻之狱付之有司，真相待报。',
          '奏疏留中：讦告之风稍息，贪瞒者亦得以安枕。',
          '切责妄言而言路尚存：朝堂浮言稍敛。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['严治贪腐', '风闻追责', '易造冤狱'],
            ['保全大臣', '杜绝诬告', '纵容贪邪'],
            ['平衡纠察', '规范言官', '不妄兴大狱']
          ],
        },
        group: {
          effects: [{}, { metrics: { lizhi: -1 } }, { metrics: { lizhi: 0.5 } }],
          random: {
            choiceIndex: 0,
            chance: 0.45,
            hit: {
              effect: { metrics: { lizhi: 1, court: 0.5 } },
              note: '【查实有罪】讦告得实，罪臣伏法，吏治一肃而朝局称快。',
            },
            miss: {
              effect: { metrics: { lizhi: 0.5, court: -1 } },
              note: '【查无实据】被讦者无辜，风吹浮议扰及朝局，御史言官气焰稍挫。',
            },
          },
        },
      },
      {
        title: '清流借讲学结社议政',
        body: `闻{dao}文官诸臣聚徒讲学、结社评政，动辄品藻朝臣、遥执清议。执政者谓其"处士横议"，请禁之。此为文官群体倾向，朝局与吏治随之变动。`,
        choices: [
          { id: 'allow', label: '默许讲学结社', hint: '文官声望提升、朝局小升；埋结党隐患', style: 'primary' },
          { id: 'ban', label: '禁毁、勒令解散', hint: '朝局下跌，大量文官心生隔阂（不加派系好感）', style: 'secondary' },
          { id: 'regulate', label: '许讲学而禁评政', hint: '折中，朝局略稳', style: 'secondary' },
        ],
        outcomes: [
          '默许讲学：士林称盛，文官声望提升，朝局稍振；然结党隐患已伏于下。',
          '勒令解散：会社星散，朝局为之一抑，文官多怀隔阂而不敢言。',
          '讲学存而评政禁：士林稍敛锋芒，朝局无大起伏。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['兴教化', '励士风', '暗藏结党风险'],
            ['杜绝朋党', '压制士林', '挫伤士心'],
            ['兴教化', '杜绝朋党', '折中息争']
          ],
        },
        group: {
          effects: [
            {
              metrics: { court: 1 },
              flags: { lecturePermitted: true },
              chain: { templateId: 'chain_faction_school', chance: 0.35, delayMin: 3, delayMax: 6 },
            },
            { metrics: { court: -1 } },
            { metrics: { court: 0.5 } },
          ],
        },
      },
    ],
  },
  xungui: {
    good: [
      {
        title: '勋将献马请编入边骑',
        body: `{dao}勋贵将领愿献私马若干编入边骑，以充边防。此乃忠勇之举，然私马入官须议价、亦防日后邀功。`,
        choices: [
          { id: 'accept', label: '纳其马、厚赐而旌其忠', hint: '勋贵感恩、国库稍费', style: 'primary' },
          { id: 'decline', label: '边骑已有定额，婉拒', hint: '省费、勋贵微失望', style: 'secondary' },
          { id: 'record', label: '纳马而不厚赐，记功于册', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['勋将得旌，边骑增实，国库费银而人情得。', '献马被拒，勋将怏怏，边骑仍旧。', '纳马记功，赏赉从简，勋贵知足。'],
      },
      {
        title: '勋贵请修边堡以固防',
        body: `{dao}边堡年久失修，勋贵主将请拨银修筑，愿亲自督工。工成则边防固，然费用不菲。`,
        choices: [
          { id: 'grant', label: '拨银准修，委其督工', hint: '边防固、勋贵得权', style: 'primary' },
          { id: 'defer', label: '国库不足，缓修', hint: '省银、边防虚', style: 'secondary' },
          { id: 'supervised', label: '拨银但遣官监工', hint: '防侵冒、将帅不悦', style: 'secondary' },
        ],
        outcomes: ['边堡修缮完备，勋将声望增，国库耗银。', '边堡仍旧，敌情叵测，勋将叹无用武之地。', '工成而账目清，将帅虽不悦亦无可议。'],
      },
      {
        title: '宿将为国请缨出塞',
        body: `{dao}老宿将自请率锐卒出塞巡边、扬威绝域。此志可嘉，然深入有风险，粮饷亦需预备。`,
        choices: [
          { id: 'approve', label: '准其出塞，许便宜行事', hint: '勋贵奋、风险自负', style: 'primary' },
          { id: 'recall', label: '边情未明，勿轻深入', hint: '稳妥、勋将怏怏', style: 'secondary' },
          { id: 'limited', label: '许近塞巡弋，不得远深入', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['宿将出塞扬威，斩获而归，勋贵气盛。', '出塞作罢，老将扼腕，边情暂安。', '近塞巡弋，小有斩获而无大险。'],
      },
      {
        title: '军户请免徭以专战守',
        body: `{dao}军户本已承担兵役，诉言地方杂徭繁重、荒废操练，勋将请免其杂徭使专意战守。此于军政有益，然民户负担转移。`,
        choices: [
          { id: 'exempt', label: '应允，免军户杂徭', hint: '军政小升；民间百姓不平，民生小降', style: 'primary' },
          { id: 'deny', label: '驳回，军户与民一体当差', hint: '民生稳住；军心稍懈，军政小降', style: 'secondary' },
          { id: 'reduce', label: '量减其徭，不全免', hint: '折中，军民各安其半', style: 'secondary' },
        ],
        outcomes: [
          '军户得免徭，操练精进；民户怨赋役不均，民生稍损。',
          '徭役如旧，民间无怨，军户分心而操练稍弛。',
          '徭役量减，军民各安其半。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['优恤军士', '稳固军心', '加重民户负担'],
            ['徭役均平', '安抚百姓', '冷却军心'],
            ['徭役均平', '优恤军士', '折中息争']
          ],
        },
        group: {
          effects: [
            { metrics: { junzheng: 1, minsheng: -1 } },
            { metrics: { junzheng: -1 } },
            { metrics: { junzheng: 0.5, minsheng: -0.5 } },
          ],
        },
      },
    ],
    neutral: [
      {
        title: '勋将请增饷以养死士',
        body: `{dao}勋将请增军饷以养敢死之士，谓重赏之下必有勇夫。然国库支绌，增饷将挤占他用。`,
        choices: [
          { id: 'grant', label: '增饷以励将士', hint: '军心振、国库紧', style: 'primary' },
          { id: 'deny', label: '饷有定制，不可骤增', hint: '国库安、军心微怨', style: 'secondary' },
          { id: 'bonus', label: '立战功赏格，不普增', hint: '奖勤罚懒，折中', style: 'secondary' },
        ],
        outcomes: ['饷增，死士效命，国库支出骤增。', '增饷未准，将士微怨，国库得守。', '赏格立，勇士争功，费用可控。'],
      },
      {
        title: '禁军与边军争军械',
        body: `殿前司与{dao}边军争领新造军械，各言己部紧要。禁军、边军只是军队编制，非五派系，不得以军心好恶绑定派系好感。`,
        choices: [
          { id: 'capital', label: '优先供给禁军', hint: '禁军战力稳定、边军怨言，军政小幅波动', style: 'primary' },
          { id: 'border', label: '优先供给边军', hint: '边防稳固、禁军不满，军政小幅波动', style: 'secondary' },
          { id: 'split', label: '均分调配', hint: '多耗钱粮，军政小升、财用下跌', style: 'secondary' },
        ],
        outcomes: [
          '禁军得精械，京畿战力稳定；边军怨言渐起，军政略有波动。',
          '边军得精械，边防稳固；禁军不平，军政略有波动。',
          '军械均分、钱粮多耗，两军无大怨，军政稍振而财用稍减。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['重内轻外', '拱卫京师', '边军军备不足'],
            ['外重内轻', '巩固边防', '京师防卫偏弱'],
            ['均分兼顾', '公平分配', '耗损国库']
          ],
        },
        group: {
          effects: [
            { metrics: { junzheng: -0.5 } },
            { metrics: { junzheng: 0.5 } },
            { metrics: { junzheng: 1, caizheng: -1 }, treasury: -2000, grain: -300 },
          ],
        },
      },
      {
        title: '勋贵获罪议功议亲',
        body: `{dao}一勋贵坐法当诛，朝议以其先世有功、且系皇亲，请援"议功议亲"之条减罪。法与情相冲突。`,
        choices: [
          { id: 'pardon', label: '援议功议亲，免死贬爵', hint: '勋贵感恩、清流执法之论受阻', style: 'primary' },
          { id: 'punish', label: '功不抵过，依法论罪', hint: '法纪明、勋贵寒心', style: 'secondary' },
          { id: 'commute', label: '免死而夺爵远戍', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['勋贵免死，感恩效命，清流谓法屈于情。', '依法论罪，法纪得伸，勋贵人人自危。', '免死夺爵，情法两全，各派无大喜恶。'],
      },
      {
        title: '武将请自募兵以补缺额',
        body: `{dao}镇军缺额，勋将请自行招募、不限祖制兵籍。自募可得勇力，然易成私兵、尾大不掉。`,
        choices: [
          { id: 'allow', label: '许其自募，以补战力', hint: '边军强、中央疑虑', style: 'primary' },
          { id: 'forbid', label: '兵籍乃祖制，不得私募', hint: '中央安、边将不便', style: 'secondary' },
          { id: 'supervised', label: '许募而由兵部核籍', hint: '折中监控', style: 'secondary' },
        ],
        outcomes: ['自募得勇卒，边军强，朝廷忌其私兵。', '自募被禁，边将掣肘，缺额难补。', '募兵经核籍，兵员得补而名籍在官。'],
      },
    ],
    evil: [
      {
        title: '勋将冒领战功荫子',
        body: `密报：{dao}某勋将所报大捷多有夸饰，且以阵亡士卒名额荫其子侄。军功造假、冒滥恩荫，军纪败坏。`,
        choices: [
          { id: 'punish', label: '查实冒功，削爵问罪', hint: '军纪肃、勋贵怨', style: 'primary' },
          { id: 'overlook', label: '将帅用命，小节勿较', hint: '勋贵安、军功益伪', style: 'secondary' },
          { id: 'audit', label: '命兵部复核军籍', hint: '迁延待查', style: 'secondary' },
        ],
        outcomes: ['冒功者削爵，军纪一振，勋贵切齿。', '冒功得保，勋贵感恩，军功日滥。', '复核未决，功过悬置，两派相持。'],
      },
      {
        title: '勋贵占民田为牧场',
        body: `{dao}勋贵强占民田充作私牧，百姓流离。地方官畏其势不敢问，御史奏闻请治。`,
        choices: [
          { id: 'return', label: '令退田还民，按律惩治', hint: '民心安、勋贵失地', style: 'primary' },
          { id: 'allow', label: '牧场乃军需，勿轻夺', hint: '勋贵得利、民怨沸腾', style: 'secondary' },
          { id: 'compensate', label: '令给价赎田，不治罪', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['民田得还，百姓安，勋贵怨朝廷夺产。', '占田如故，勋贵得利，流民怨气冲天。', '给价赎田，民得银、勋贵保面，两下折中。'],
      },
      {
        title: '边将纵兵劫掠边民',
        body: `{dao}边军纪律败坏，纵兵劫掠所属边民、强买强卖。此等行径失人心、启边衅，不可不惩。`,
        choices: [
          { id: 'crack', label: '严惩首恶，整肃军纪', hint: '民心得、军中怨', style: 'primary' },
          { id: 'cover', label: '边军辛苦，曲予优容', hint: '军心安、民怨深', style: 'secondary' },
          { id: 'fine', label: '罚俸了事，余事不深究', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['首恶伏法，军纪稍肃，边民称快、军中怨怼。', '劫掠得纵，军心骄横，边民怨毒。', '罚俸了案，军纪未整、民怨未平。'],
      },
      {
        title: '勋贵私通异族市马',
        body: `密报：{dao}勋贵与北狄私市战马、牟取暴利，虽有互市之利却绕开官府抽税，且资敌以马。`,
        choices: [
          { id: 'investigate', label: '按问私市，通敌者论罪', hint: '国法明、勋贵震恐', style: 'primary' },
          { id: 'ignore', label: '市马利边，不必深究', hint: '勋贵得利、边患隐患', style: 'secondary' },
          { id: 'legalize', label: '纳入官市、补税了事', hint: '利归国库、稍抑私牟', style: 'secondary' },
        ],
        outcomes: ['私市伏法，国法得伸，勋贵人人自危。', '私市如故，勋贵牟利，战马资敌隐患深。', '纳入官市，税入国库，私牟稍抑。'],
      },
    ],
  },
  shijia: {
    good: [
      {
        title: '世家献田助赈',
        body: `{dao}大族感念朝廷优礼，愿献出部分田庄赈济灾民、充作义仓。此乃体面善举，然献田须防虚报与邀名。`,
        choices: [
          { id: 'accept', label: '纳其献田，旌表其门', hint: '灾民得济、世家得名', style: 'primary' },
          { id: 'decline', label: '不受私献，官自赈济', hint: '官府任事、世家无色', style: 'secondary' },
          { id: 'record', label: '纳田而不旌表，入义仓', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['献田入赈，灾民得食，世家得旌表之美名。', '献田被却，官府自赈，世家怏怏。', '献田入义仓，世家不获虚名，实惠及民。'],
        positiveSum: true,
      },
      {
        title: '世家校勘古籍进呈',
        body: `{dao}世家藏书丰富，愿校勘散佚典籍进呈秘府，以存文脉。此雅事也，然须防借机夸大、虚领赏赐。`,
        choices: [
          { id: 'accept', label: '纳其典籍，赐书褒奖', hint: '文教兴、世家得誉', style: 'primary' },
          { id: 'decline', label: '秘府自有校勘，勿烦', hint: '省费、世家微怏', style: 'secondary' },
          { id: 'modest', label: '纳书而薄赏', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['典籍入府，文脉得存，世家声望增。', '进书被却，世家雅意落空，秘府自校。', '纳书薄赏，文教稍补而费用不糜。'],
      },
      {
        title: '世家荐贤不避亲',
        body: `{dao}世家为朝廷荐举数名贤才，其中或有其族中子弟。荐贤固佳，然须防任人唯亲、朋比为奸。`,
        choices: [
          { id: 'accept', label: '择其贤者授官，不因其族', hint: '才得其用、世家得恩', style: 'primary' },
          { id: 'scrutinize', label: '凡世家所荐一律覆核', hint: '防私、世家不悦', style: 'secondary' },
          { id: 'mixed', label: '参用所荐与他途之人', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['贤才得用，世家引荐有功，清流疑其植党。', '所荐皆覆核，任官慎重，世家怨见疑。', '参用各途，铨选稍均，世家不无微词。'],
      },
      {
        title: '世家务农兴水利',
        body: `{dao}世家率佃户兴修陂塘、改良田亩，岁入增加、佃农亦得灌溉之利。此乃地方之福，宜加劝掖。`,
        choices: [
          { id: 'praise', label: '旌表其兴修之利', hint: '农利兴、世家得名', style: 'primary' },
          { id: 'tax', label: '田既增产，照亩加赋', hint: '国库增、世家不悦', style: 'secondary' },
          { id: 'both', label: '旌表而量增其赋', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['水利兴而田赋增，世家得旌表，地方称善。', '加赋虽增国库，世家怨朝廷夺利。', '旌表与加赋并行，官民世家各得其半。'],
        positiveSum: true,
      },
    ],
    neutral: [
      {
        title: '世家与寒门争祭田',
        body: `{dao}世家与寒门士子争一古祠祭田，双方各执谱牒为据。两类文官群体各持一说，不再另立寒门派系。`,
        choices: [
          { id: 'shijia', label: '偏向世家，田归其族', hint: '朝局微跌；寒门出身文官口有怨言', style: 'primary' },
          { id: 'scholar', label: '偏向寒门，田归公祠', hint: '世家大族心生不满，朝局微跌', style: 'secondary' },
          { id: 'divide', label: '另择公田折中', hint: '消耗少量钱粮，朝局平稳', style: 'secondary' },
        ],
        outcomes: [
          '祭田归世家，寒门出身文官私议朝廷偏私，朝局微跌。',
          '祭田归公祠，寒门称直，世家大族怏怏，朝局微跌。',
          '另择公田以息争，钱粮稍耗，朝局得以平稳。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['尊旧契', '护大族', '寒族失意'],
            ['体恤寒族', '抑豪强', '世家不满'],
            ['折中息争', '耗费公田', '调和矛盾']
          ],
        },
        group: {
          effects: [
            { metrics: { court: -0.5 } },
            { metrics: { court: -0.5 } },
            { treasury: -800, grain: -200 },
          ],
        },
      },
      {
        title: '世家长房与旁支争爵',
        body: `{dao}一世家长房与旁支争袭爵位、家产，各遣使入京陈情。朝廷介入则开干涉家门之例，不介入则内斗不休。`,
        choices: [
          { id: 'eldest', label: '依长幼，归长房', hint: '礼法立、旁支怨', style: 'primary' },
          { id: 'merit', label: '择贤能者，不限长幼', hint: '贤者得、长房怨', style: 'secondary' },
          { id: 'arbitrate', label: '命地方官调停，勿轻断', hint: '迁延、两造不满', style: 'secondary' },
        ],
        outcomes: ['爵归长房，礼法得守，旁支怨。', '爵归贤者，长房不服，家门不和。', '调停未决，两房相持不下。'],
      },
      {
        title: '世家女入宫与否之议',
        body: `礼部议选{dao}世家女入宫，世家或以为荣、或恐外戚坐大。此事关乎宫闱与朝局，需慎处。`,
        choices: [
          { id: 'select', label: '择世家女入宫', hint: '世家得势、清流警惕外戚', style: 'primary' },
          { id: 'skip', label: '不取世家，另选良家', hint: '外戚之患消、世家微怏', style: 'secondary' },
          { id: 'limit', label: '可入宫而不授实权外戚', hint: '折中防范', style: 'secondary' },
        ],
        outcomes: ['世家女入宫，外戚之势渐起，清流忧。', '不取世家女，外戚之患未形，世家无色。', '入宫而抑外戚，宫闱与朝局两安。'],
      },
      {
        title: '世家请复旧礼服色',
        body: `{dao}世家请恢复旧制车马服色之别，以辨等威。此议看似礼制，实则关世家体面与僭越之嫌。`,
        choices: [
          { id: 'restore', label: '准复旧制服色', hint: '世家得体面、清流讥奢僭', style: 'primary' },
          { id: 'deny', label: '服色仍旧，勿启奢风', hint: '俭风存、世家不悦', style: 'secondary' },
          { id: 'partial', label: '略复其制而不逾矩', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['旧服色复，世家体面增，清流讥其尚奢。', '服色仍旧，俭风得存，世家怏怏。', '略复古制而不过分，各派无大得失。'],
      },
    ],
    evil: [
      {
        title: '世家隐田逃赋',
        body: `清丈发现{dao}世家隐匿大量田亩、诡寄赋役于佃户。国赋流失、小民代累，世家却坐享其利。`,
        choices: [
          { id: 'survey', label: '严清隐田，按亩追赋', hint: '国赋增、世家切齿', style: 'primary' },
          { id: 'overlook', label: '世家体面所关，勿深究', hint: '世家感恩、国赋仍漏', style: 'secondary' },
          { id: 'partial', label: '只清其太甚者', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['隐田清出，国赋增，世家怨毒。', '隐田如故，世家得利，小民代赋怨深。', '清其太甚，赋入稍增而世家不全失颜面。'],
      },
      {
        title: '世家把持乡评操纵铨选',
        body: `{dao}世家以乡评月旦操纵地方舆论，凡不附己者皆被贬抑，附己者虽不肖亦得美评。铨选为其所困。`,
        choices: [
          { id: 'break', label: '禁私家月旦，乡评归公', hint: '铨选清、世家失势', style: 'primary' },
          { id: 'allow', label: '乡评乃士林公议，勿禁', hint: '世家得便、寒门难进', style: 'secondary' },
          { id: 'regulate', label: '乡评须实名具状', hint: '折中约束', style: 'secondary' },
        ],
        outcomes: ['私评得禁，铨选稍公，世家怨失操纵之柄。', '乡评操纵如故，寒门沉沦，世家固势。', '实名具状，月旦稍敛，铨选渐清。'],
      },
      {
        title: '世家庇荫逃犯',
        body: `{dao}世家窝藏朝廷缉捕的重犯于庄园，官府不敢入境搜捕。此乃蔑视国法、地方治安之患。`,
        choices: [
          { id: 'raid', label: '敕官军围捕，世家连坐', hint: '国法伸、世家大怨', style: 'primary' },
          { id: 'let', label: '投鼠忌器，暂勿深究', hint: '世家安、法纪弛', style: 'secondary' },
          { id: 'negotiate', label: '令其交出人犯，不连坐', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['官军围捕，重犯伏法，世家受连坐而切齿。', '逃犯得庇，国法不行，地方盗风滋长。', '世家交人，法纪稍伸而体面得保。'],
      },
      {
        title: '世家联名抗税',
        body: `{dao}数家大族联名抗缴夏税，鼓动佃户一同拖欠，地方官不能制。此风若长，国赋无从谈起。`,
        choices: [
          { id: 'crack', label: '按律追比，首倡者严惩', hint: '国赋保、世家怨', style: 'primary' },
          { id: 'concede', label: '暂缓其赋以安地方', hint: '世家得利、国库损', style: 'secondary' },
          { id: 'installment', label: '许分期缴纳，免惩', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['抗税得遏，国赋追回，世家怨。', '抗税得逞，赋额亏空，他户效尤。', '分期缴纳，赋入稍缓而地方安。'],
      },
    ],
  },
  haoqiang: {
    good: [
      {
        title: '豪强输粟助边',
        body: `{dao}豪强闻边粮紧急，愿输粟数万石以助军需，请朝廷给价或旌表。输粟实边有益，然须防其借机抬价。`,
        choices: [
          { id: 'accept', label: '纳粟给价，旌其义举', hint: '边粮充、豪强得利名', style: 'primary' },
          { id: 'buy', label: '按市价和籴，不旌表', hint: '省钱、豪强无色', style: 'secondary' },
          { id: 'record', label: '纳粟记账，后议赏格', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['边粮得充，豪强得利兼得名，国库稍费。', '和籴按价，边粮亦充，豪强无虚名。', '纳粟记账，赏后议，豪强所知未足。'],
        positiveSum: true,
      },
      {
        title: '豪强修桥利商',
        body: `{dao}豪强出资修桥铺路，便利商旅往来，市面交易的兴。此于地方商业有益，然亦增其乡里威望。`,
        choices: [
          { id: 'praise', label: '旌表其功，免其杂徭', hint: '商路通、豪强得势', style: 'primary' },
          { id: 'tax', label: '桥成利商，照例榷税', hint: '国库增、豪强不悦', style: 'secondary' },
          { id: 'both', label: '旌表而榷税', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['桥梁利商，豪强得旌，商旅称便。', '桥成榷税，国用稍增，豪强怨夺其利。', '旌表与榷税并行，地方与国家各得其利。'],
      },
      {
        title: '豪强献铁器助军',
        body: `{dao}豪强献出私藏铁器、农具改铸军械，以助边防。军械得补，然民间铁器减少恐碍农作。`,
        choices: [
          { id: 'accept', label: '纳铁铸械，厚其值', hint: '军械充、豪强得价', style: 'primary' },
          { id: 'limit', label: '仅取官需之数，勿尽括', hint: '农作不失、军械稍补', style: 'secondary' },
          { id: 'buy', label: '市价收买，不旌表', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['铁器入官，军械得铸，豪强获利，农具稍乏。', '酌量取铁，军农两便，豪强无所怨。', '市价收铁，军械得补而费用明白。'],
      },
      {
        title: '豪强开仓平粜',
        body: `{dao}米价腾贵，豪强开私仓平价粜米、稳定市面。此举利民，然豪强借此收买人心、扩大影响。`,
        choices: [
          { id: 'support', label: '官给贴补，劝其平粜', hint: '米价稳、豪强得势', style: 'primary' },
          { id: 'regulate', label: '官府自开官仓平粜', hint: '民利归官、豪强无色', style: 'secondary' },
          { id: 'monitor', label: '许其平粜而核其账', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['平粜见效，米价回稳，豪强收人心而势涨。', '官仓平粜，民得实惠，豪强谋利受阻。', '许粜核账，米价稍稳而豪强不能居奇。'],
        positiveSum: true,
      },
    ],
    neutral: [
      {
        title: '豪强与官府争市利',
        body: `{dao}豪强把持行市、垄断买卖，官府欲设官市分其利。商税之争，关乎国库与地方势力。`,
        choices: [
          { id: 'official', label: '设官市，夺豪强垄断', hint: '国库增、豪强怨', style: 'primary' },
          { id: 'let', label: '市利归民，官勿与争', hint: '豪强得利、国库少入', style: 'secondary' },
          { id: 'tax', label: '不设官市，但严征商税', hint: '折中', style: 'secondary' },
        ],
        direction: -1,
        outcomes: ['官市既设，商税归公，豪强怨垄断被夺。', '市利归豪强，国用受损，官府坐视。', '商税严征，豪强仍营生而国库得入。'],
      },
      {
        title: '豪强请承包盐井',
        body: `{dao}豪强请承包官盐井、认缴包税银。包税可立即得银，然豪强垄断盐利，后有私售偷税之隐患。`,
        choices: [
          { id: 'grant', label: '准许承包', hint: '财用小升、国库增收；埋私盐隐患', style: 'primary' },
          { id: 'deny', label: '官营收回', hint: '财用短期减少、吏治提升，杜绝私盐', style: 'secondary' },
          { id: 'limit', label: '限期承包、严稽核', hint: '折中，略增库银', style: 'secondary' },
        ],
        outcomes: [
          '包税银入国库，财用稍充；豪强专盐井之利，私售偷税之根已埋。',
          '盐铁官营如故，国库短少而吏治一清，私盐乱象暂绝。',
          '限期承包、严加稽核，库银微增而盐利未全旁落。',
        ],
        stance: {
          dispute: 'high',
          choices: [
            ['短期增收', '放宽管控', '豪强垄断隐患'],
            ['官营专卖', '肃整盐政', '短期收入下滑'],
            ['兼顾财利', '设限约束', '管控风险']
          ],
        },
        group: {
          effects: [
            {
              metrics: { caizheng: 1 },
              treasury: 2000,
              flags: { saltContracted: true },
              chain: { templateId: 'chain_salt_smuggling', chance: 0.35, delayMin: 3, delayMax: 6 },
            },
            { metrics: { caizheng: -1, lizhi: 1 }, treasury: -1000 },
            { metrics: { caizheng: 0.5, lizhi: 0.5 }, treasury: 500 },
          ],
        },
      },
      {
        title: '豪强佃客逃亡争讼',
        body: `{dao}豪强佃客大批逃亡，豪强控告地方官纵容、地方官反劾其苛待佃户。双方各执一词。`,
        choices: [
          { id: 'back_land', label: '令追回佃客，申田主之权', hint: '豪强得利、佃民怨', style: 'primary' },
          { id: 'back_people', label: '护逃亡佃户，禁苛索', hint: '民心得、豪强怨', style: 'secondary' },
          { id: 'mediate', label: '令地方调停，减租安佃', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['佃客追回，豪强得利，逃民怨。', '佃户得护，豪强失佃，地方民心安。', '减租安佃，逃者渐归，两造各让一步。'],
      },
      {
        title: '豪强囤粮待价',
        body: `{dao}豪强囤积粮食、待价而沽，市面粮价渐涨。官府欲平抑，然强令开仓恐扰商本。`,
        choices: [
          { id: 'seize', label: '强令开仓平粜，违者罚', hint: '粮价稳、豪强怨', style: 'primary' },
          { id: 'let', label: '粮价随市，官勿强干预', hint: '豪强得利、民艰', style: 'secondary' },
          { id: 'guide', label: '劝谕开仓，给以微利', hint: '折中', style: 'secondary' },
        ],
        direction: -1,
        outcomes: ['开仓平粜，粮价回稳，豪强怨利失。', '囤粮如故，粮价高企，百姓艰食。', '劝谕见效，粮价稍平而豪强不亏本。'],
      },
    ],
    evil: [
      {
        title: '豪强放高利贷盘剥',
        body: `{dao}豪强以高利贷盘剥小民，利滚利致多家破人亡、田产入其手。此乃为民蠹，怨声载道。`,
        choices: [
          { id: 'ban', label: '禁高利、限利率、退超额利', hint: '民困纾、豪强失财', style: 'primary' },
          { id: 'allow', label: '债市自由，官勿干涉', hint: '豪强得利、民怨深', style: 'secondary' },
          { id: 'cap', label: '只定利率上限', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['高利得禁，小民稍苏，豪强怨财路断。', '盘剥如故，破户日多，怨气冲天。', '利率有上限，盘剥稍敛而债市尚存。'],
      },
      {
        title: '豪强勾结胥吏逃役',
        body: `{dao}豪强勾结胥吏，将自家徭役诡寄贫户，自己优游、贫户代役。此法不公，怨声四起。`,
        choices: [
          { id: 'clean', label: '清查诡寄，按户均役', hint: '役均、豪强与胥吏怨', style: 'primary' },
          { id: 'ignore', label: '因循旧例，勿生枝节', hint: '豪强得便、贫户代役', style: 'secondary' },
          { id: 'partial', label: '只清其太甚', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['诡寄清出，徭役稍均，豪强怨。', '诡寄如故，贫户代役，怨气日深。', '清其太甚，役稍均而豪强不全失。'],
      },
      {
        title: '豪强私铸铜钱',
        body: `密报：{dao}豪强私铸铜钱、掺杂铅锡，充斥市面，物价腾贵、官钱信誉受损。此乃乱政之源。`,
        choices: [
          { id: 'crack', label: '严缉私铸，按律论罪', hint: '钱法肃、豪强切齿', style: 'primary' },
          { id: 'ignore', label: '市面流通，勿深究', hint: '豪强得利、钱法日坏', style: 'secondary' },
          { id: 'buy', label: '官收私钱、改铸足钱', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['私铸伏法，钱法稍肃，豪强怨。', '私钱充斥，物价腾涌，百姓受害。', '官收改铸，钱法稍稳而费用增加。'],
      },
      {
        title: '豪强养寇邀功',
        body: `密报：{dao}豪强暗中接济盗匪、纵其为患，复以"平盗"为名向官府请功请赏。养寇自重，居心叵测。`,
        choices: [
          { id: 'punish', label: '查实通匪，按谋逆论', hint: '地方靖、豪强震恐', style: 'primary' },
          { id: 'trust', label: '豪强保境有功，勿疑', hint: '豪强得功、盗患实纵', style: 'secondary' },
          { id: 'probe', label: '密遣人探其虚实', hint: '迁延待查', style: 'secondary' },
        ],
        outcomes: ['通匪者伏法，盗患稍息，豪强人人自危。', '豪强得赏，盗匪益纵，地方苦之。', '密探未归，真伪未明，豪强暂时安。'],
      },
    ],
  },
  eunuch: {
    good: [
      {
        title: '内侍都知献内帑助军',
        body: `入内内侍省都知奏：宫中内帑略有积余，愿拨银助{dao}边防军需，以纾国库之急。此乃内廷体国之举，然须防邀功干政。`,
        choices: [
          { id: 'accept', label: '纳内帑助军，嘉其忠', hint: '军需充、宦官得宠', style: 'primary' },
          { id: 'decline', label: '内帑留作宫用，勿扰', hint: '内廷安、军需仍紧', style: 'secondary' },
          { id: 'account', label: '纳银而命登记账目', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['内帑助军，边备稍充，内侍都知得圣眷。', '内帑未动，宫用无忧，军需仍绌。', '内帑入军而账目明，宦官得功而不专。'],
        positiveSum: true,
      },
      {
        title: '中使察灾还报请赈',
        body: `遣往{dao}的中使还报灾情详尽，言饥民甚众、请速赈济。中使察访得实，外朝亦无言，然赈济须筹银粮。`,
        choices: [
          { id: 'relieve', label: '从所奏开仓赈济', hint: '灾民得救、宦官得功', style: 'primary' },
          { id: 'verify', label: '再命外官复核', hint: '慎重、中使微怏', style: 'secondary' },
          { id: 'partial', label: '先拨少赈以应急', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['赈济得行，灾民安，中使以察访得功。', '外官复核迁延，中使所奏暂搁，灾情仍急。', '先拨急赈，灾民稍苏，费用可控。'],
        positiveSum: true,
      },
      {
        title: '内使纠举宫中浪费',
        body: `内侍都知自查宫中用度，裁撤冗费若干，岁可省银。内廷宫人近侍或生不悦，然此事只关财用，不涉宦官派系好感。`,
        choices: [
          { id: 'support', label: '采纳、裁减用度', hint: '财用上升；内廷宫人近侍不悦（仅叙事）', style: 'primary' },
          { id: 'soft', label: '略裁其太甚', hint: '财用小升，内廷稍安', style: 'secondary' },
          { id: 'ignore', label: '搁置不问', hint: '财用无增益，埋奢靡隐患', style: 'secondary' },
        ],
        outcomes: [
          '宫费裁省，国库稍纾；内廷宫人近侍怨其多事，然于五派朝议，节俭省财之举众议佥同。',
          '略裁浮费，国库微增，内廷尚无大怨。',
          '细故不必深核：宫费如旧，奢靡之根未去，异日灾异必耗财用。',
        ],
        stance: {
          dispute: 'low',
          choices: [
            ['省财崇俭', '约束内廷', '举国同利'],
            ['省财崇俭', '折中息争'],
            ['维持规制', '不省浮费', '暗藏奢靡隐患', '举国同损']
          ],
        },
        group: {
          effects: [
            { metrics: { caizheng: 1 }, treasury: 1200 },
            { metrics: { caizheng: 0.5 }, treasury: 500 },
            { flags: { luxuryRisk: true } },
          ],
        },
      },
      {
        title: '中使传旨安抚军心',
        body: `{dao}边军久戍生怨，中使亲往传旨慰劳、颁赐酒肉，军心稍安。此乃内廷代天子巡边之效。`,
        choices: [
          { id: 'praise', label: '嘉其慰军之功', hint: '军心安、宦官得势', style: 'primary' },
          { id: 'recall', label: '边军自有将帅慰抚，中使勿扰', hint: '将帅安、宦官无功', style: 'secondary' },
          { id: 'record', label: '记录其劳，不滥赏', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['中使慰军，军心稍安，宦官声势增。', '中使被召回，将帅慰军，宦官无功而返。', '记录其劳而不滥赏，军安而宦官知止。'],
      },
    ],
    neutral: [
      {
        title: '中使与外官争礼',
        body: `{dao}中使奉旨公干，与地方官争坐次礼仪，各言体制。内廷体面与地方衙门威信相冲突。`,
        choices: [
          { id: 'eunuch', label: '中使衔命，礼宜从优', hint: '宦官得体面、外官怨', style: 'primary' },
          { id: 'official', label: '外官朝廷命吏，礼不可屈', hint: '外官得直、宦官微怏', style: 'secondary' },
          { id: 'equal', label: '各依品秩，勿相让', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['中使礼优，宦官体面增，外官怨。', '外官礼得直，宦官怏怏，内廷不悦。', '各依品秩，礼仪稍定，两下无亏。'],
      },
      {
        title: '宦官请兼领市舶',
        body: `入内内侍省请派中使兼领{dao}市舶榷税，谓内臣廉谨、可杜官吏侵冒。然市舶肥缺，外朝多不欲内廷染指。`,
        choices: [
          { id: 'grant', label: '准中使领市舶', hint: '宦官得利、外朝怨', style: 'primary' },
          { id: 'deny', label: '市舶归有司，勿遣内臣', hint: '外朝安、宦官失望', style: 'secondary' },
          { id: 'supervised', label: '中使与外官同理', hint: '折中牵制', style: 'secondary' },
        ],
        outcomes: ['中使领市舶，税入稍增，宦官得利而外朝怨。', '市舶归有司，宦官不得染指，外朝称便。', '内外同理，互相牵制，税入明白。'],
      },
      {
        title: '内廷请增宫监名额',
        body: `入内内侍省奏宫中事务日繁，请增宫监名额、广纳新人。增员可舒内廷之劳，然冗员耗饷、内廷势涨。`,
        choices: [
          { id: 'grant', label: '准增宫监', hint: '内廷便、宫费增', style: 'primary' },
          { id: 'limit', label: '宫监已有定额，勿增', hint: '省费、内廷不足', style: 'secondary' },
          { id: 'few', label: '量增少数紧要之职', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['宫监增员，内廷办事便，宫费加增。', '增员未准，宫费得守，内廷用人不足。', '量增数员，内廷稍舒而费用可控。'],
      },
      {
        title: '中使密报外官阴事',
        body: `中使密报{dao}某外官阴事、私生活失检，请陛下裁处。密报或实或诬，若据以罪人，恐开内臣构陷外朝之端。`,
        choices: [
          { id: 'act', label: '据密报按问外官', hint: '宦官得势、外朝自危', style: 'primary' },
          { id: 'ignore', label: '密报未有实据，勿轻信', hint: '外朝安、宦官微怏', style: 'secondary' },
          { id: 'verify', label: '密遣御史察实', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['据密报问罪，宦官权重，外朝人人自危。', '密报搁置，外朝安，中使所奏不见用。', '遣御史察实，若实则罪之，宦官不能构陷。'],
      },
    ],
    evil: [
      {
        title: '中使索贿卖官',
        body: `密报：{dao}某中使借传旨之便，向求官者索贿、暗卖差遣。内臣鬻权，败坏铨政，怨声载道。`,
        choices: [
          { id: 'punish', label: '查实卖官，按律严惩', hint: '铨政清、宦官怨', style: 'primary' },
          { id: 'overlook', label: '内臣勤劳，小节勿较', hint: '宦官得利、铨政益坏', style: 'secondary' },
          { id: 'transfer', label: '调离其职，不深究', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['卖官者伏法，铨政稍清，宦官切齿。', '索贿得纵，卖官益盛，求官者怨。', '调离其职，索贿稍止而未正法。'],
      },
      {
        title: '内廷侵占国库银两',
        body: `查入内内侍省以"宫中用度"为名，多次从国库支取银两入内帑，账目不清。内廷侵国库，法所不容。`,
        choices: [
          { id: 'audit', label: '彻查追回，立内帑规矩', hint: '国库保、宦官怨', style: 'primary' },
          { id: 'allow', label: '宫用一体，不必细分', hint: '内廷得利、国库漏', style: 'secondary' },
          { id: 'cap', label: '定内廷支取上限', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['侵占追回，内帑有制，宦官怨。', '支取如故，国库暗耗，外朝怒。', '立上限，内廷支取有度，国库稍安。'],
      },
      {
        title: '中使监军掣肘前线',
        body: `{dao}随军中使屡屡干预将帅指挥、扣压军报，致前线调度失灵。监军越权，祖制本意尽失。`,
        choices: [
          { id: 'curb', label: '申明监军不得预军事，召还', hint: '将帅得专、宦官怨', style: 'primary' },
          { id: 'uphold', label: '中使代天子监察，将帅宜听', hint: '宦官得势、军心怨', style: 'secondary' },
          { id: 'warn', label: '申饬中使，仍留军中', hint: '折中', style: 'secondary' },
        ],
        outcomes: ['中使召还，将帅得专军令，宦官怨。', '中使权重，将帅掣肘，军心怨。', '申饬之后中使稍敛，军令渐顺。'],
      },
      {
        title: '宦官构陷忠良',
        body: `密报：{dao}中使忌某清正地方官，罗织罪名、进谗言欲去之。内臣构陷忠良，最为祸国。`,
        choices: [
          { id: 'vindicate', label: '察其诬，反坐中使', hint: '忠良得保、宦官震恐', style: 'primary' },
          { id: 'believe', label: '中使言事，必有依据', hint: '忠良蒙冤、宦官得志', style: 'secondary' },
          { id: 'recheck', label: '发外官重审', hint: '折中待查', style: 'secondary' },
        ],
        outcomes: ['诬陷反坐，忠良得保，宦官敛迹。', '忠良蒙冤去职，宦官得志，清议哗然。', '重审未决，忠良暂时得留，中使未惩。'],
      },
    ],
  },
};

// ==================== 生成器：把种子转成 60 个 CourtEventTemplate ====================

const DAO_IDS: DaoId[] = ['jingji', 'shuofang', 'hanning', 'qinglan', 'xuanhe', 'taining', 'chengping'];

/** 把一条变体结果转成带 tier 的判定（零和事件不设 great 全额收益） */
function tierFor(choiceIndex: number, positiveSum: boolean): OutcomeTier {
  if (positiveSum && choiceIndex === 0) return 'great';
  if (choiceIndex === 0) return 'mixed'; // 助本派得利但对方受损，判为平妥
  return 'mixed';
}

/** 应用一次选择的三派好感变动（零和制衡） */
function applyChoiceBalance(
  state: GameState,
  profile: FactionProfile,
  choiceIndex: number,
  positiveSum: boolean,
  direction: 1 | -1 = 1
): void {
  const gain = 4;
  const loss = 4;
  // direction=1：选项0助本派；direction=-1：选项0惩治本派（恶事件文案即此方向）。
  const primary = direction === 1 ? profile.id : profile.rival;
  const secondary = direction === 1 ? profile.rival : profile.id;
  if (choiceIndex === 0) {
    shiftFavor(state, primary, gain);
    shiftFavor(state, secondary, -loss);
  } else if (choiceIndex === 1) {
    shiftFavor(state, secondary, gain);
    shiftFavor(state, primary, -loss);
  } else {
    // 折中：双方各微动
    shiftFavor(state, primary, 1);
    shiftFavor(state, secondary, -1);
  }
  if (positiveSum && choiceIndex === 0 && direction === 1) {
    // 少数善政：民心/财政极微正和
    Object.values(state.counties).forEach((c) => {
      c.morale = clamp(c.morale + 1, 5, 100);
    });
  }
}

/** 生成全部 60 条模板 */
export function buildFactionEventTemplates(): CourtEventTemplate[] {
  const out: CourtEventTemplate[] = [];
  (Object.keys(SEEDS) as EventFaction[]).forEach((fid) => {
    const profile = PROFILES.find((p) => p.id === fid)!;
    (['good', 'neutral', 'evil'] as Nature[]).forEach((nature) => {
      SEEDS[fid][nature].forEach((variant, vi) => {
        const templateId = `fac_${fid}_${nature}_${vi}`;
        // 恶事件的选项0一律是"惩治本派"，方向与善/中性相反；个别事件显式覆盖。
        const direction = variant.direction ?? (nature === 'evil' ? -1 : 1);
        const effectiveProfile: FactionProfile = variant.rival
          ? { ...profile, rival: variant.rival }
          : profile;
        out.push({
          id: templateId,
          category: nature === 'evil' ? '密奏' : nature === 'good' ? '政事' : '人事',
          officeId: profile.office,
          fallbackSender: profile.fallback,
          fallbackOffice: profile.fallbackOffice,
          defaultFaction: variant.group ? 'imperial' : fid,
          groupAttitude: !!variant.group,
          build: (state, rng, sender, daoId) => {
            const daoName = state.daos[daoId]?.name ?? '本道';
            const body = variant.body.replace(/\{dao\}/g, daoName);
            const choices: MemorialChoice[] = variant.choices.map((c) => ({ ...c }));
            // 群体态度事件的“群体叙事”只做氛围；五派政见谏言作为独立一层，附上朝议台词。
            // 台词取该事件所有选项标签的并集（即事件层面的主标签），体现本议题的争议面。
            let bodyText = `臣${sender?.name ?? profile.fallback}谨奏：${body} 伏候圣裁。`;
            if (variant.stance) {
              const eventTags = Array.from(new Set(variant.stance.choices.flat()));
              bodyText += stanceSpeechLines(judgeAllStances(eventTags), variant.title, variant.stance.dispute);
            }
            return {
              title: `${daoName}·${variant.title}`,
              body: bodyText,
              choices,
            };
          },
          resolve: (state, rng, choiceId, _daoId, _minister) => {
            const idx = Math.max(0, variant.choices.findIndex((c) => c.id === choiceId));
            if (variant.group) {
              let effect = variant.group.effects[idx] ?? {};
              let note = variant.outcomes[idx] ?? variant.outcomes[0];
              const rnd = variant.group.random;
              if (rnd && idx === rnd.choiceIndex) {
                const hit = rng.chance(rnd.chance);
                effect = hit ? rnd.hit.effect : rnd.miss.effect;
                note = hit ? rnd.hit.note : rnd.miss.note;
              }
              const applied = applyGroupEffect(state, effect, rng);
              if (applied.length > 0) note += `（${applied.join('；')}）`;
              // 政见标签 AI：按被选项行为标签推导五派立场，叠加好感（不改七维数值）。
              if (variant.stance) {
                const chosenTags = variant.stance.choices[idx] ?? [];
                const stances = judgeAllStances(chosenTags);
                applyStanceFavorByTags(state, stances, variant.stance.dispute);
                const reaction = stanceReactionNote(chosenTags, variant.stance.dispute);
                if (reaction) note += `；${reaction}`;
              }
              return { tier: 'mixed' as OutcomeTier, note };
            }
            applyChoiceBalance(state, effectiveProfile, idx, !!variant.positiveSum, direction);
            const tier = tierFor(idx, !!variant.positiveSum);
            return { tier, note: variant.outcomes[idx] ?? variant.outcomes[0] };
          },
        });
      });
    });
  });
  return out;
}
