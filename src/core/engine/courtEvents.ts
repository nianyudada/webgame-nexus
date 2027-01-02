import { FACTION_META } from '../data/staticData';
import {
  CentralOfficeId,
  DaoId,
  FactionId,
  GameState,
  Memorial,
  MemorialChoice,
  Official,
} from '../types/game';
import { SeededRng } from './rng';
import { adjustFavor } from './favorSystem';
import { noteEunuchSuppression, noteEunuchAppeasement } from './eunuchSuppression';
import { buildFactionEventTemplates } from './factionEvents';
import { eventPersonalitySpeech, recordConduct } from './personalitySystem';
import { applyGroupEffect } from './groupAttitude';
import { noteBarrackDrill, noteBarrackIdleness } from './barrackMood';
import { REBELLION_CRISIS_TEMPLATE } from './rebellionResponse';
import { NANMAN_CRISIS_TEMPLATE } from './nanmanResponse';
import { supervisorProfile } from './supervisorEffect';
import { chargeTreasury } from './economyScale';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export type OutcomeTier = 'great' | 'mixed' | 'bad';

interface EventOutcomeResult {
  tier: OutcomeTier;
  note: string;
  chronicle?: string;
  notable?: boolean;
}

export interface CourtEventTemplate {
  id: string;
  category: '政事' | '人事' | '军务' | '灾异' | '宗室' | '密奏';
  urgent?: boolean;
  officeId: CentralOfficeId;
  fallbackSender: string;
  fallbackOffice: string;
  defaultFaction: FactionId;
  /** 朝臣/群体态度折：只影响七维指标，不绑定五派系好感 */
  groupAttitude?: boolean;
  condition?: (state: GameState) => boolean;
  /** 定期密折：由独立调度器按季生成，不进随机事件池 */
  periodicOnly?: boolean;
  build: (
    state: GameState,
    rng: SeededRng,
    sender: Official | undefined,
    targetDaoId: DaoId
  ) => {
    title: string;
    body: string;
    choices: MemorialChoice[];
  };
  resolve: (
    state: GameState,
    rng: SeededRng,
    choiceId: string,
    daoId: DaoId,
    minister: Official | undefined
  ) => EventOutcomeResult;
}

/**
 * 统一三档结果掷骰：
 * 基础“上佳好结果”概率严格锚定在 ~20%（受主官能力与清廉度轻微修正，区间 12% ~ 26%）
 * 平妥折中约 46% ~ 50%，受挫反噬约 28% ~ 38%，杜绝稳赚不赔按钮。
 */
function rollCourtOutcome(
  rng: SeededRng,
  minister: Official | undefined,
  mode: 'admin' | 'military' | 'balanced',
  baseGreat = 0.2,
  baseBad = 0.34,
  /** 监军督公素质额外修正（反间/核勋贵专用）；缺省 0，其余调用零漂移 */
  extraSkillAdj = 0
): OutcomeTier {
  const stat =
    mode === 'military'
      ? minister?.military ?? 62
      : mode === 'admin'
      ? minister?.admin ?? 64
      : ((minister?.admin ?? 64) + (minister?.military ?? 62)) / 2;
  const corrupt = minister?.corruption ?? 35;

  // 主官能力优异且清廉可微幅提升上佳概率，贪庸则拖累；中枢均值锚定 ~20% 上佳率
  const skillAdj = (stat - 73) * 0.0018 - (corrupt - 34) * 0.0014 + extraSkillAdj;
  const greatProb = clamp(baseGreat - 0.01 + skillAdj, 0.12, 0.25);
  const badProb = clamp(baseBad - skillAdj * 1.15, 0.24, 0.46);

  const roll = rng.next();
  if (roll < greatProb) return 'great';
  if (roll < greatProb + badProb) return 'bad';
  return 'mixed';
}

function adjustDaoCounties(
  state: GameState,
  daoId: DaoId,
  fn: (c: GameState['counties'][string]) => void
): void {
  Object.values(state.counties).forEach((c) => {
    if (c.daoId === daoId) fn(c);
  });
}

function adjustAllCivilCounties(
  state: GameState,
  fn: (c: GameState['counties'][string]) => void
): void {
  Object.values(state.counties).forEach((c) => {
    if (!c.isFrontierFort) fn(c);
  });
}

// ==================== 门下折子「派系分流＋一门多题」 ====================
// 仅扩展现有 shizhong_veto_reform 单模板，不新增模板条目（事件池长度不变、主 RNG 零漂移）。
// 五类行政诏令确定性择一；正文与「准门下」后果随在任侍中派系分流：
//   世家侍中 → 护旧制（封驳，旧制照旧）；清流及其他派系 → 请裁抑（准所请，对应数值改善）。
type ShizhongVetoTopicId = '财赋' | '礼制' | '刑狱' | '营造' | '任免';

interface ShizhongVetoTopic {
  id: ShizhongVetoTopicId;
  /** 主管部门，供御前廷议文案 */
  dept: string;
  /** 中书拟下诏令的简述 */
  edict: string;
  /** 世家侍中护旧制的封驳理由 */
  protectReason: string;
  /** 清流及其他侍中请裁抑的理由 */
  curtailReason: string;
  /** 改善的定性描述，供选项与结果注使用，不露数值 */
  effectWord: string;
  /** 按强度施加贴合领域的数值后果（纯数值、不碰 rng、零新字段） */
  apply: (state: GameState, strength: number) => void;
}

const SHIZHONG_VETO_TOPICS: Record<ShizhongVetoTopicId, ShizhongVetoTopic> = {
  财赋: {
    id: '财赋',
    dept: '户部',
    edict: '清核荫免田赋',
    protectReason: '三品以上世家勋贵优礼免田，载在祖制，一旦清核，恐摇动勋旧之心',
    curtailReason: '荫免田额岁岁滋蔓，隐田累积、国计日绌，宜按籍清核以纾民困',
    effectWord: '裁减荫免、清出隐田',
    apply: (state, strength) => {
      adjustAllCivilCounties(state, (c) => {
        c.hiddenLandRate = clamp(c.hiddenLandRate - 0.02 * strength, 0.02, 0.55);
      });
      if (strength >= 1) state.legacy.landSurveySuccesses += 1;
    },
  },
  礼制: {
    id: '礼制',
    dept: '礼部',
    edict: '厘正郊庙仪制与赐爵逾制',
    protectReason: '郊庙仪文、赐爵等差皆先朝旧典，骤议裁革，恐涉轻改祖制',
    curtailReason: '近来赐爵逾制、仪文僭越，宜依典礼厘正以肃朝纲',
    effectWord: '厘正仪制、肃清朝议',
    apply: (state, strength) => {
      state.courtEdictCaution = clamp((state.courtEdictCaution ?? 0) - 4 * strength, 0, 100);
    },
  },
  刑狱: {
    id: '刑狱',
    dept: '刑部',
    edict: '覆核法外诏狱与宽纵贪墨',
    protectReason: '诏狱起于特旨，若尽付有司覆核，恐掣肘朝廷肃贪之权',
    curtailReason: '法外诏狱屡兴、贪墨间有宽纵，宜一归三法司覆核以平狱讼',
    effectWord: '平反冤狱、纾解民怨',
    apply: (state, strength) => {
      state.rebellionPressure = clamp(state.rebellionPressure - 2 * strength, 0, 100);
    },
  },
  营造: {
    id: '营造',
    dept: '工部',
    edict: '停罢宫苑逾制营造',
    protectReason: '宫苑营缮乃朝廷体制所系，遽然停罢，有损威仪',
    curtailReason: '宫苑大兴土木、采办糜费，民力已疲，宜罢不急之役以省国用',
    effectWord: '罢不急之役、撙节国用',
    apply: (state, strength) => {
      state.treasury += Math.round(8000 * strength);
    },
  },
  任免: {
    id: '任免',
    dept: '吏部',
    edict: '核革中旨越级除授',
    protectReason: '除授出自圣心，若一概责回铨部，恐失朝廷破格用人之便',
    curtailReason: '中旨越级除授渐多，铨政紊乱，宜循资格归有司以杜侥幸',
    effectWord: '戢止越授、铨政循轨',
    apply: (state, strength) => {
      state.courtEdictCaution = clamp((state.courtEdictCaution ?? 0) - 5 * strength, 0, 100);
    },
  },
};
const SHIZHONG_VETO_TOPIC_ORDER: ShizhongVetoTopicId[] = ['财赋', '礼制', '刑狱', '营造', '任免'];

/** 按季内恒定的 turn 散列＋在任侍中派系确定性择一；build/resolve 同源、零字段 */
function pickShizhongVetoTopic(state: GameState): ShizhongVetoTopic {
  const holderId = state.centralOffices.shizhong?.holderId;
  const faction = holderId ? state.officials[holderId]?.faction : undefined;
  const offset = faction === 'shijia' ? 0 : 2;
  const len = SHIZHONG_VETO_TOPIC_ORDER.length;
  const idx = (((state.turn + offset) % len) + len) % len;
  return SHIZHONG_VETO_TOPICS[SHIZHONG_VETO_TOPIC_ORDER[idx]];
}

export const COURT_EVENT_TEMPLATES: CourtEventTemplate[] = [
  {
    id: 'canal_silt',
    category: '政事',
    officeId: 'gongbu',
    fallbackSender: '工部署官',
    fallbackOffice: '尚书省工部',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}漕渠淤塞请浚折`,
      body: `臣${sender?.name ?? '工部署官'}谨奏：近季雨水失调，${state.daos[daoId].name}段漕河泥沙淤积，运粮舟楫屡屡搁浅。若不趁早疏浚，恐误夏秋漕粮北运；然兴大役又须筹银征夫，伏候圣裁。`,
      choices: [
        { id: 'dredge', label: '拨银六万两，敕工部大浚漕渠', costEnergy: 1, costSilver: 60000, hint: '若官吏得力可大增粮储与税基，亦防侵冒工程银', style: 'primary' },
        { id: 'corvee', label: '令地方征发民夫协修省费', costEnergy: 1, hint: '省国库开支，但易惊扰乡里、损及民心', style: 'secondary' },
        { id: 'delay', label: '暂行局部清淤，缓办大役', costEnergy: 0, hint: '不动银两，但本道仓储与运道受阻', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      const dao = state.daos[daoId];
      if (choiceId === 'dredge') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.33);
        if (tier === 'great') {
          state.grain += 280000;
          dao.grainStock += 5000;
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale + 4, 5, 100);
            if (!c.isFrontierFort) c.taxBase = Math.round(c.taxBase * 1.03);
          });
          return { tier, note: `【上佳】${dao.name}漕渠如期疏通且未生贪墨，漕运大畅，增仓廪二十八万石！`, chronicle: `${dao.name}漕渠大浚功成，漕粮畅行、田赋稍丰。`, notable: true };
        }
        if (tier === 'bad') {
          state.grain = Math.max(0, state.grain - 80000);
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale - 5, 5, 100);
            c.refugees += 25;
          });
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 4, 0, 100);
          return { tier, note: `【受挫】工役浮冒银两、堤岸未固反致漫溢，损粮八万石，民怨微起。`, chronicle: `${dao.name}修浚漕渠浮冒失职，反损漕粮。` };
        }
        state.grain += 110000;
        dao.grainStock += 2000;
        return { tier, note: `【平妥】漕道勉强通航，补粮十一万石，耗费颇巨而无大功。` };
      }
      if (choiceId === 'corvee') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.18, 0.38);
        if (tier === 'great') {
          state.grain += 160000;
          state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 3, 0, 100);
          return { tier, note: `【上佳】乡里协力抢浚竟未酿民变，省银而得粮十六万石。` };
        }
        if (tier === 'bad') {
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale - 7, 5, 100);
            c.refugees += 45;
          });
          state.rebellionPressure = clamp(state.rebellionPressure + 6, 0, 100);
          return { tier, note: `【受挫】农忙强征民夫激起抗役逃亡，流民陡增、民变压力上升！` };
        }
        state.grain += 60000;
        adjustDaoCounties(state, daoId, (c) => {
          c.morale = clamp(c.morale - 3, 5, 100);
        });
        return { tier, note: `【平妥】民夫怨声载道，仅勉强疏通主航道，民心略损。` };
      }
      dao.grainStock = Math.max(0, dao.grainStock - 2500);
      state.grain = Math.max(0, state.grain - 60000);
      return { tier: 'mixed', note: `【平妥】缓办大役虽省国库，然漕粮折损三千石，隐患犹存。` };
    },
  },
  {
    id: 'salt_smuggling',
    category: '政事',
    urgent: true,
    officeId: 'hubu',
    fallbackSender: '户部署官',
    fallbackOffice: '尚书省户部',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}私盐枭匪横行案`,
      body: `臣${sender?.name ?? '户部署官'}急奏：${state.daos[daoId].name}盐课连季短收，查系地方豪强暗结盐枭私贩官盐，甚至私蓄打手抗拒盐捕。若严缉恐激变地方，若宽纵则盐利尽入私囊。`,
      choices: [
        { id: 'crackdown', label: '敕户部与刑部严缉私盐追缴', costEnergy: 1, costSilver: 30000, hint: '若缉捕顺遂可追巨额盐课，然豪强势必反扑', style: 'primary' },
        { id: 'eunuch_salt', label: '遣入内内侍省中使督理盐务', costEnergy: 1, hint: '雷厉风行收效快，但宦官势焰大涨且外朝非议', style: 'danger' },
        { id: 'compromise', label: '许大商认缴盐引折银赎罪', costEnergy: 1, hint: '稳妥落袋微利，豪强称善，清流讥为纵奸', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'crackdown') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.36);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 7, 0, 100);
        if (tier === 'great') {
          state.treasury += 190000;
          state.legacy.corruptionCasesHandled += 1;
          state.factions.haoqiang.eventModifier -= 6;
          return { tier, note: `【上佳】一举捣毁私盐巨巢，抄获盐银十九万两，豪强气焰受挫！`, chronicle: `破获${state.daos[daoId].name}特大私盐案，追缴盐课十九万两。`, notable: true };
        }
        if (tier === 'bad') {
          state.rebellionPressure = clamp(state.rebellionPressure + 7, 0, 100);
          adjustDaoCounties(state, daoId, (c) => {
            c.security = clamp(c.security - 8, 10, 100);
            c.refugees += 30;
          });
          return { tier, note: `【受挫】盐枭闻风聚众袭杀盐捕，地方治安动荡、民变压力大增！` };
        }
        state.treasury += 64000;
        return { tier, note: `【平妥】仅捕得零散私贩追银六万四千两，大枭早已闻风遁走。` };
      }
      if (choiceId === 'eunuch_salt') {
        const tier = rollCourtOutcome(rng, minister, 'balanced', 0.22, 0.32);
        state.factions.eunuch.eventModifier += 9;
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 6, 0, 100);
        if (tier === 'great') {
          state.treasury += 220000;
          return { tier, note: `【上佳】中使督盐铁腕立威，立收盐课二十二万两，然内廷权柄渐重。` };
        }
        if (tier === 'bad') {
          state.treasury += 40000;
          state.daos[daoId].stallSeasons = Math.max(state.daos[daoId].stallSeasons, 1);
          adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 6, 5, 100); });
          return { tier, note: `【受挫】中使借机苛索商民、大肆中饱，地方商路惊惧停摆！` };
        }
        state.treasury += 104000;
        return { tier, note: `【平妥】中使督催得银十万四千两，外朝言官纷纷上疏弹劾内侍干政。` };
      }
      state.treasury += 52000;
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 5, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
      adjustDaoCounties(state, daoId, (c) => {
        if (!c.isFrontierFort) c.hiddenLandRate = clamp(c.hiddenLandRate + 0.015, 0.02, 0.55);
      });
      return { tier: 'mixed', note: `【平妥】盐商认罚五万二千两了案，地方暂安而私占暗流更深。` };
    },
  },
  {
    id: 'border_horse_market',
    category: '军务',
    officeId: 'shumishi',
    fallbackSender: '枢密使署官',
    fallbackOffice: '枢密院',
    defaultFaction: 'xungui',
    build: (_state, _rng, sender) => ({
      title: '北狄乞开塞下马市易茶帛疏',
      body: `臣${sender?.name ?? '枢密使'}谨奏：北狄诸部遣使至朔方边城，乞于关外重开互市，以胡马易我茶叶布帛。清流主通市羁縻以省军费，边将则虑胡骑借市窥探虚实。`,
      choices: [
        { id: 'open_market', label: '准开官办马市，抽税购战马', costEnergy: 1, costSilver: 30000, hint: '若互市得法可降北狄威胁并补战马，防其乘机袭扰', style: 'primary' },
        { id: 'close_border', label: '严拒通市，饬边军加强戒备', costEnergy: 1, hint: '勋贵称快、城防警备提升，北狄怨愤施压', style: 'secondary' },
        { id: 'tribute_gift', label: '赐茶帛六万两安抚而不开市', costEnergy: 1, costSilver: 60000, hint: '稳降北狄压力，然国库耗费且边将微词', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'open_market') {
        const tier = rollCourtOutcome(rng, minister, 'balanced', 0.2, 0.34);
        if (tier === 'great') {
          state.treasury += 110000;
          state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - 22);
          state.daos.shuofang.armyMorale = clamp(state.daos.shuofang.armyMorale + 6, 10, 100);
          return { tier, note: `【上佳】官市易得良马千匹并抽市税十一万两，北狄诸部渐驯！`, chronicle: `朔方开官办马市大获其利，北狄边患骤缓。`, notable: true };
        }
        if (tier === 'bad') {
          state.frontiers.beidi.pressure = clamp(state.frontiers.beidi.pressure + 16, 0, 100);
          state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification - 6, 15, 100);
          state.factions.xungui.favor = clamp(state.factions.xungui.favor - 6, 0, 100);
          return { tier, note: `【受挫】狄骑借互市之名焚掠关厢，边墙受损，勋贵群起责难主和误国！` };
        }
        state.treasury += 36000;
        state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - 8);
        state.factions.xungui.favor = clamp(state.factions.xungui.favor - 3, 0, 100);
        return { tier, note: `【平妥】互市小有利息，北狄暂缓南侵，边将仍颇存戒心。` };
      }
      if (choiceId === 'close_border') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.2, 0.35);
        state.factions.xungui.favor = clamp(state.factions.xungui.favor + 5, 0, 100);
        if (tier === 'great') {
          state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification + 7, 15, 100);
          state.daos.shuofang.armyMorale = clamp(state.daos.shuofang.armyMorale + 5, 10, 100);
          return { tier, note: `【上佳】严关绝市反令北狄缺茶铁困顿，我军军威大振、城防愈固！` };
        }
        if (tier === 'bad') {
          state.frontiers.beidi.pressure = clamp(state.frontiers.beidi.pressure + 20, 0, 100);
          return { tier, note: `【受挫】绝市激怒狄酋，秋高马肥之际大股游骑频频叩关，北疆压力飙升！` };
        }
        state.frontiers.beidi.pressure = clamp(state.frontiers.beidi.pressure + 8, 0, 100);
        state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification + 3, 15, 100);
        return { tier, note: `【平妥】关防戒备略增，然塞外游骑骚扰渐频。` };
      }
      state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - 14);
      state.factions.xungui.favor = clamp(state.factions.xungui.favor - 4, 0, 100);
      return { tier: 'mixed', note: `【平妥】以岁赐安抚北狄，换得一季暂安，边将颇以为耻。` };
    },
  },
  {
    id: 'xirong_tea_smuggle',
    category: '军务',
    officeId: 'bingbu',
    fallbackSender: '兵部署官',
    fallbackOffice: '尚书省兵部',
    defaultFaction: 'xungui',
    build: (_state, _rng, sender) => ({
      title: '瀚宁道私茶出关资敌密报',
      body: `臣${sender?.name ?? '兵部署官'}奏闻：近查瀚宁道三隘之外，有内地豪商勾结边吏暗运川茶铁器入西戎河湟诸部。若彻底断绝恐生变故，若借机设茶马司官营或可反制西戎。`,
      choices: [
        { id: 'tea_bureau', label: '设官办茶马司严控茶铁', costEnergy: 1, costSilver: 44000, hint: '若成则制西戎命脉兼获马匹，防边吏阳奉阴违', style: 'primary' },
        { id: 'ambush_smuggler', label: '命瀚宁边军伏击私茶商队', costEnergy: 1, hint: '可充军资，但恐牵连世家豪强引发朝议', style: 'secondary' },
        { id: 'turn_blind', label: '仅申明禁令，暂不兴大狱', costEnergy: 0, hint: '暂不兴大狱，然西戎实力暗涨', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'tea_bureau') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.34);
        if (tier === 'great') {
          state.treasury += 124000;
          state.frontiers.xirong.pressure = Math.max(0, state.frontiers.xirong.pressure - 18);
          state.daos.hanning.fortification = clamp(state.daos.hanning.fortification + 5, 15, 100);
          return { tier, note: `【上佳】茶马司运转畅顺，既扼西戎咽喉又增岁入十二万四千两！`, chronicle: `瀚宁新设茶马司大效，西戎受制。`, notable: true };
        }
        if (tier === 'bad') {
          state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 6, 0, 100);
          state.frontiers.xirong.pressure = clamp(state.frontiers.xirong.pressure + 12, 0, 100);
          return { tier, note: `【受挫】边吏与豪商串通倒卖官茶，设司徒耗国帑反助西戎嚣张！` };
        }
        state.treasury += 40000;
        state.frontiers.xirong.pressure = Math.max(0, state.frontiers.xirong.pressure - 6);
        return { tier, note: `【平妥】茶马司仅收回少许茶税，西戎私市仍难禁绝。` };
      }
      if (choiceId === 'ambush_smuggler') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.19, 0.35);
        state.factions.shijia.favor = clamp(state.factions.shijia.favor - 5, 0, 100);
        if (tier === 'great') {
          state.treasury += 136000;
          state.daos.hanning.armyMorale = clamp(state.daos.hanning.armyMorale + 6, 10, 100);
          state.frontiers.xirong.pressure = Math.max(0, state.frontiers.xirong.pressure - 14);
          return { tier, note: `【上佳】边军截获大批私铁茶货折银六千八百两，重挫西戎补给！` };
        }
        if (tier === 'bad') {
          state.daos.hanning.armyMorale = clamp(state.daos.hanning.armyMorale - 6, 10, 100);
          state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 8, 0, 100);
          return { tier, note: `【受挫】误劫世家商帮反放跑铁器走私，朝堂弹章纷至、边军士气受挫！` };
        }
        state.treasury += 50000;
        return { tier, note: `【平妥】截获部分茶担充公，然走私首脑隐匿未获。` };
      }
      state.frontiers.xirong.pressure = clamp(state.frontiers.xirong.pressure + 11, 0, 100);
      return { tier: 'bad', note: `【受挫】禁令流于空文，西戎暗得铁器，陇右边患渐长。` };
    },
  },
  {
    id: 'nanman_caravan_raid',
    category: '军务',
    officeId: 'bingbu',
    fallbackSender: '兵部署官',
    fallbackOffice: '西南急递',
    defaultFaction: 'xungui',
    build: (_state, _rng, sender) => ({
      title: '南蛮溪峒劫掠泰宁商旅急报',
      body: `臣${sender?.name ?? '兵部署官'}急奏：泰宁、承平交界山林近日屡有蛮部出没，截杀行商、焚掠寨村。若不速予弹压，南方茶盐商路将断，流民亦必随之滋长。`,
      choices: [
        { id: 'patrol_sweep', label: '调泰宁镇军入山清剿', costEnergy: 1, costSilver: 36000, hint: '若清剿得手可稳南疆，山林瘴疠亦恐损兵', style: 'primary' },
        { id: 'fort_line', label: '拨银筑寨卡护卫官道', costEnergy: 1, costSilver: 52000, hint: '固守要道保商旅，稳妥耗财', style: 'secondary' },
        { id: 'gift_chief', label: '赐锦帛盐巴遣使招抚峒酋', costEnergy: 1, costSilver: 24000, hint: '省兵省事，但恐助长蛮酋贪索之心', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'patrol_sweep') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.2, 0.36);
        if (tier === 'great') {
          state.frontiers.nanman.pressure = Math.max(0, state.frontiers.nanman.pressure - 22);
          state.daos.taining.armyMorale = clamp(state.daos.taining.armyMorale + 6, 10, 100);
          adjustDaoCounties(state, 'taining', (c) => { c.security = clamp(c.security + 6, 10, 100); });
          return { tier, note: `【上佳】镇军奇袭破贼巢，南疆商路重开，泰宁治安大安！` };
        }
        if (tier === 'bad') {
          state.daos.taining.troops = Math.max(14000, state.daos.taining.troops - 2200);
          state.daos.taining.armyMorale = clamp(state.daos.taining.armyMorale - 8, 10, 100);
          state.frontiers.nanman.pressure = clamp(state.frontiers.nanman.pressure + 12, 0, 100);
          return { tier, note: `【受挫】官军深入密林中伏染瘴，折损两千二百人，蛮势更炽！` };
        }
        state.frontiers.nanman.pressure = Math.max(0, state.frontiers.nanman.pressure - 7);
        state.daos.taining.troops = Math.max(14000, state.daos.taining.troops - 600);
        return { tier, note: `【平妥】驱散袭扰蛮众，官军亦因瘴疠小损六百人。` };
      }
      if (choiceId === 'fort_line') {
        state.daos.taining.fortification = clamp(state.daos.taining.fortification + 6, 15, 100);
        state.frontiers.nanman.pressure = Math.max(0, state.frontiers.nanman.pressure - 10);
        return { tier: 'mixed', note: `【平妥】官道隘卡既成，商旅稍安，然未能根除溪峒之患。` };
      }
      const tier = rollCourtOutcome(rng, minister, 'admin', 0.18, 0.38);
      if (tier === 'great') {
        state.frontiers.nanman.pressure = Math.max(0, state.frontiers.nanman.pressure - 18);
        return { tier, note: `【上佳】峒酋感念皇恩，交还劫掠商货并立誓护路！` };
      }
      if (tier === 'bad') {
        state.frontiers.nanman.pressure = clamp(state.frontiers.nanman.pressure + 14, 0, 100);
        return { tier, note: `【受挫】蛮酋受赏益骄，反以为朝廷怯弱，劫掠变本加厉！` };
      }
      state.frontiers.nanman.pressure = Math.max(0, state.frontiers.nanman.pressure - 5);
      return { tier, note: `【平妥】锦帛暂止劫掠，来季恐复来索赏。` };
    },
  },
  {
    id: 'imperial_academy_petition',
    category: '政事',
    officeId: 'hanlin_xueshi',
    fallbackSender: '翰林学士',
    fallbackOffice: '崇文殿翰林院',
    defaultFaction: 'qingliu',
    build: (_state, _rng, sender) => ({
      title: '太学诸生伏阙上书论时政折',
      body: `臣${sender?.name ?? '翰林学士'}奏闻：国子监太学生数百人聚于宣政门外伏阙上书，痛陈州县隐田、宦戚奢靡与言路渐塞之弊，京师士林围观如堵。如何处置，系于圣誉与清流向背。`,
      choices: [
        { id: 'hear_students', label: '赐见太学代表，择善采纳整肃吏治', costEnergy: 1, hint: '若应对得体可振清议并敛隐田，然清流势焰亦涨', style: 'primary' },
        { id: 'reprimand', label: '严斥诸生越礼干政，敕祭酒管束', costEnergy: 1, hint: '抑清流气焰、稳住世家豪强，但损清流好感与民心', style: 'secondary' },
        { id: 'arrest_leaders', label: '密遣内侍拿问为首闹事者', costEnergy: 1, hint: '强力平息风潮，但激怒士林并增苛刑史笔', style: 'danger', requiresEdictBypass: true },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'hear_students') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.3);
        state.factions.qingliu.eventModifier += 5;
        if (tier === 'great') {
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 9, 0, 100);
          adjustAllCivilCounties(state, (c) => {
            c.morale = clamp(c.morale + 3, 5, 100);
            c.hiddenLandRate = clamp(c.hiddenLandRate - 0.015, 0.02, 0.55);
          });
          return { tier, note: `【上佳】帝虚怀纳谏之名传遍四海，民心振奋、贪墨官绅颇有收敛！`, chronicle: `帝召见伏阙太学生，纳谏肃纪，士民交颂。`, notable: true };
        }
        if (tier === 'bad') {
          state.factions.qingliu.eventModifier += 8;
          state.factions.shijia.favor = clamp(state.factions.shijia.favor - 7, 0, 100);
          state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 6, 0, 100);
          return { tier, note: `【受挫】诸生得势益肆，清议挟众指责朝臣，引发外朝党争剧烈！` };
        }
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 5, 0, 100);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 3, 0, 100);
        return { tier, note: `【平妥】温言安抚诸生散去，清流颇感慰藉，地方旧弊尚未动摇。` };
      }
      if (choiceId === 'reprimand') {
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 8, 0, 100);
        state.factions.qingliu.eventModifier -= 6;
        state.factions.shijia.favor = clamp(state.factions.shijia.favor + 4, 0, 100);
        return { tier: 'mixed', note: `【平妥】风波迅速平息，清流气焰稍敛，然士林私议圣主拒谏。` };
      }
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 15, 0, 100);
      state.factions.qingliu.eventModifier -= 12;
      state.emperor.unjustExecutions += 0.5;
      adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale - 6, 5, 100); });
      return { tier: 'bad', note: `【受挫】下狱惩戒太学生致京畿物议沸腾，清流寒心、史笔直书！` };
    },
  },
  {
    id: 'grain_hoarding',
    category: '政事',
    urgent: true,
    officeId: 'dasinong_qing',
    fallbackSender: '司农寺卿',
    fallbackOffice: '司农寺',
    defaultFaction: 'qingliu',
    build: (_state, _rng, sender) => ({
      title: '京师及近畿粮价骤涨囤积奇货折',
      body: `臣${sender?.name ?? '司农寺卿'}急奏：近旬京师与近畿米价飙升三成，市井传言豪商囤积居奇、坐待高价，小民怨声渐起。请示是否开官仓平粜抑价，或遣吏查抄囤户。`,
      choices: [
        { id: 'open_granary', label: '开官仓平粜二十万石，平抑米价', costEnergy: 1, hint: '消耗仓廪稳住民心，兼可收回平粜银两', style: 'primary' },
        { id: 'seize_hoarders', label: '敕府尹严查囤积大户强令平卖', costEnergy: 1, hint: '若缉获确凿可收粮罚款，防官商勾结反激市慌', style: 'secondary' },
        { id: 'market_free', label: '听凭市价自行回落，不动官仓', costEnergy: 0, hint: '保全仓廪，然京畿民心受挫', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'open_granary') {
        if (state.grain < 180000) {
          adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale - 5, 5, 100); });
          return { tier: 'bad', note: `【受挫】国家仓廪告急不足平粜，京师米价愈昂，市井哗然！` };
        }
        state.grain -= 180000;
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.28);
        if (tier === 'great') {
          state.treasury += 104000;
          adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale + 7, 5, 100); });
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 5);
          return { tier, note: `【上佳】官仓平粜法度森严，米价一日回落，既安京畿又收平粜银十万四千两！` };
        }
        if (tier === 'bad') {
          state.treasury += 28000;
          adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale - 2, 5, 100); });
          return { tier, note: `【受挫】平粜官粮竟被粮商冒名套购，损粮十八万石而市价未见大降！` };
        }
        state.treasury += 56000;
        adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale + 3, 5, 100); });
        return { tier, note: `【平妥】开仓平粜暂压米价，收回银五万六千两，京畿人心渐稳。` };
      }
      if (choiceId === 'seize_hoarders') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.36);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 6, 0, 100);
        if (tier === 'great') {
          state.grain += 200000;
          state.treasury += 90000;
          adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale + 5, 5, 100); });
          return { tier, note: `【上佳】查抄不法粮商充公粮二十万石、罚银九万两，百姓拍手称快！` };
        }
        if (tier === 'bad') {
          adjustDaoCounties(state, 'jingji', (c) => {
            c.morale = clamp(c.morale - 7, 5, 100);
            c.security = clamp(c.security - 6, 10, 100);
          });
          state.rebellionPressure = clamp(state.rebellionPressure + 6, 0, 100);
          return { tier, note: `【受挫】米商闻风闭市罢粜，京畿粮荒反剧，民变隐患抬升！` };
        }
        state.grain += 70000;
        return { tier, note: `【平妥】罚没囤粮七万石，市面价格缓慢回稳。` };
      }
      adjustDaoCounties(state, 'jingji', (c) => {
        c.morale = clamp(c.morale - 6, 5, 100);
        c.refugees += 30;
      });
      state.rebellionPressure = clamp(state.rebellionPressure + 4, 0, 100);
      return { tier: 'bad', note: `【受挫】坐视粮价高企致贫民流离，京畿民心明显下滑。` };
    },
  },
  {
    id: 'ghost_soldiers',
    category: '军务',
    urgent: true,
    officeId: 'yushi_zhongcheng',
    fallbackSender: '御史中丞',
    fallbackOffice: '御史台',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => {
      const targetDao = state.daos[daoId].isFrontier ? daoId : 'shuofang';
      return {
        title: `风闻${state.daos[targetDao].name}营伍虚额吃空饷案`,
        body: `臣${sender?.name ?? '御史中丞'}密呈：风闻${state.daos[targetDao].name}部分卫所将校虚报兵额、冒领季饷，实额恐不及账面八成。若大加清核必震军心勋贵，若置之不理则国帑岁岁空耗。`,
        choices: [
          { id: 'audit_army', label: '遣御史携兵部清点名册追赃', costEnergy: 1, hint: '若核查得当可追巨赃并肃军纪，防激怒勋贵损士气', style: 'primary' },
          { id: 'quiet_warn', label: '密诏主将自行整顿补额', costEnergy: 1, hint: '保全勋贵颜面，成败端赖主将忠忱', style: 'secondary' },
          { id: 'ignore_ghost', label: '边防为重，暂留中不究', costEnergy: 0, hint: '稳住边将好感，然军费暗漏、士气暗损', style: 'secondary' },
        ],
      };
    },
    resolve: (state, rng, choiceId, daoId, minister) => {
      const targetDao = state.daos[daoId].isFrontier ? state.daos[daoId] : state.daos.shuofang;
      if (choiceId === 'audit_army') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.35);
        state.factions.xungui.favor = clamp(state.factions.xungui.favor - 7, 0, 100);
        if (tier === 'great') {
          state.treasury += 170000;
          targetDao.armyMorale = clamp(targetDao.armyMorale + 7, 10, 100);
          state.legacy.corruptionCasesHandled += 1;
          return { tier, note: `【上佳】查清虚额追回冒饷十七万两，实发真兵军心反振！`, chronicle: `清核${targetDao.name}空饷案，追银十七万两，军纪一新。`, notable: true };
        }
        if (tier === 'bad') {
          targetDao.armyMorale = clamp(targetDao.armyMorale - 11, 10, 100);
          targetDao.fortification = clamp(targetDao.fortification - 5, 15, 100);
          return { tier, note: `【受挫】清点苛察激起军营哗噪，边军士气大跌、将校离心！` };
        }
        state.treasury += 60000;
        targetDao.armyMorale = clamp(targetDao.armyMorale - 3, 10, 100);
        return { tier, note: `【平妥】追回部分余饷六万两，营中将校颇有怨言。` };
      }
      if (choiceId === 'quiet_warn') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.2, 0.34);
        if (tier === 'great') {
          state.treasury += 90000;
          targetDao.armyMorale = clamp(targetDao.armyMorale + 4, 10, 100);
          state.factions.xungui.favor = clamp(state.factions.xungui.favor + 4, 0, 100);
          return { tier, note: `【上佳】主将感念圣恩严饬部曲，主动退还余饷九万两！` };
        }
        if (tier === 'bad') {
          chargeTreasury(state, 40000);
          targetDao.armyMorale = clamp(targetDao.armyMorale - 5, 10, 100);
          return { tier, note: `【受挫】主将敷衍塞责、反借整编之名又请加饷四万两！` };
        }
        return { tier, note: `【平妥】主将略补虚额，未生大波澜，然积弊未清。` };
      }
      state.factions.xungui.favor = clamp(state.factions.xungui.favor + 4, 0, 100);
      targetDao.armyMorale = clamp(targetDao.armyMorale - 4, 10, 100);
      return { tier: 'bad', note: `【受挫】姑息吃空饷致前线士卒怨愤，军心暗中滑坡。` };
    },
  },
  {
    id: 'palace_procurement',
    category: '政事',
    officeId: 'bingbi_taijian',
    fallbackSender: '入内内侍省都知',
    fallbackOffice: '内廷入内内侍省',
    defaultFaction: 'eunuch',
    build: (_state, _rng, sender) => ({
      title: '内廷采办岁供物料加拨请旨折',
      body: `奴婢${sender?.name ?? '入内内侍省'}谨奏：宫中四时祭祀、仪仗修缮与六宫衣料日增，旧额岁供已不敷用。乞自国库加拨银三千五百两交内廷采办，或准由地方州县折办上供。`,
      choices: [
        { id: 'cut_palace', label: '崇俭戒奢，裁减内廷用度两成', costEnergy: 1, hint: '清流大赞、省银节流，然宦官怨望、圣体劳顿微增', style: 'primary' },
        { id: 'grant_silver', label: '由国库拨银七万两体恤内廷', costEnergy: 1, costSilver: 70000, hint: '内廷恭顺、圣体安适，耗国库且清流微词', style: 'secondary' },
        { id: 'local_levy', label: '摊派富庶诸道采办上供', costEnergy: 1, hint: '不耗国库，但地方民心受挫、豪强趁机渔利', style: 'danger' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'cut_palace') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.3);
        // 白名单——裁抑宦司（裁减内廷用度）
        noteEunuchSuppression(state, 'curb_bureau');
        adjustFavor(state, 'eunuch', -8);
        state.factions.eunuch.eventModifier -= 5;
        if (tier === 'great') {
          state.treasury += 84000;
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 8, 0, 100);
          adjustAllCivilCounties(state, (c) => { c.morale = clamp(c.morale + 2, 5, 100); });
          return { tier, note: `【上佳】帝躬行节俭节余八万四千两，朝野传颂恭俭圣德！` };
        }
        if (tier === 'bad') {
          state.emperor.health = clamp(state.emperor.health - 4, 10, 100);
          adjustFavor(state, 'eunuch', -6);
          return { tier, note: `【受挫】内侍阳奉阴违怠慢起居，反致圣体微感风寒，仅省微银。` };
        }
        state.treasury += 32000;
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 4, 0, 100);
        return { tier, note: `【平妥】裁省宫费三万二千两，清流称善，内廷微生怨怼。` };
      }
      if (choiceId === 'grant_silver') {
        // 白名单反向：安抚内廷
        noteEunuchAppeasement(state, 'appease');
        adjustFavor(state, 'eunuch', 8);
        state.factions.eunuch.eventModifier += 5;
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 4, 0, 100);
        state.emperor.health = clamp(state.emperor.health + 3, 10, 100);
        return { tier: 'mixed', note: `【平妥】宫廷供奉充裕、起居得宜，然内侍势焰略长。` };
      }
      // 白名单反向：摊派上供交内廷采办，等同复用宦官
      noteEunuchAppeasement(state, 'reuse');
      adjustFavor(state, 'eunuch', 5);
      adjustDaoCounties(state, 'xuanhe', (c) => { c.morale = clamp(c.morale - 6, 5, 100); });
      adjustDaoCounties(state, 'qinglan', (c) => { c.morale = clamp(c.morale - 6, 5, 100); });
      state.rebellionPressure = clamp(state.rebellionPressure + 5, 0, 100);
      return { tier: 'bad', note: `【受挫】采办摊派层层加码，东南州县怨声载道！` };
    },
  },
  {
    id: 'secret_sect',
    category: '密奏',
    urgent: true,
    officeId: 'xingbu',
    fallbackSender: '刑部署官',
    fallbackOffice: '尚书省刑部',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}乡野白莲会党暗聚密报`,
      body: `臣${sender?.name ?? '刑部署官'}密奏：${state.daos[daoId].name}荒僻村社近有妖人托名白莲结社，夜聚晓散、诱集流民。若大举搜捕恐逼其铤而走险，若施粥散众又须破费仓粮。`,
      choices: [
        { id: 'relief_disperse', label: '拨粮十二万石设粥厂瓦解胁从，只诛首恶', costEnergy: 1, hint: '仁威并施，若成可大幅消弭民变隐患', style: 'primary' },
        { id: 'military_raid', label: '调本道镇军连夜围剿会党', costEnergy: 1, costSilver: 24000, hint: '速战速决，但易株连无辜激化民变', style: 'danger' },
        { id: 'spy_watch', label: '令地方密探潜伏监控，暂不打草惊蛇', costEnergy: 1, hint: '稳妥探底，然有坐大失控之虞', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'relief_disperse') {
        if (state.grain < 120000) {
          state.rebellionPressure = clamp(state.rebellionPressure + 9, 0, 100);
          return { tier: 'bad', note: `【受挫】仓粮不足十二万石无以设厂，会党乘机裹挟饥民，民变陡升！` };
        }
        state.grain -= 120000;
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.3);
        if (tier === 'great') {
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 14);
          state.legacy.rebellionsQuelled += 1;
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale + 6, 5, 100);
            c.security = clamp(c.security + 8, 10, 100);
            c.refugees = Math.max(0, Math.round(c.refugees * 0.6));
          });
          return { tier, note: `【上佳】胁从饥民尽散归农，渠魁束手就擒，民变压力大降！`, chronicle: `仁威并施瓦解${state.daos[daoId].name}白莲会党，不血刃而平。`, notable: true };
        }
        if (tier === 'bad') {
          state.rebellionPressure = clamp(state.rebellionPressure + 6, 0, 100);
          return { tier, note: `【受挫】吏胥克扣粥粮，会党首领趁夜焚仓遁逃，隐患反增！` };
        }
        state.rebellionPressure = Math.max(0, state.rebellionPressure - 5);
        return { tier, note: `【平妥】粥厂稳住大半流民，然数名会党头目潜逃他县。` };
      }
      if (choiceId === 'military_raid') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.19, 0.38);
        if (tier === 'great') {
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 12);
          state.legacy.rebellionsQuelled += 1;
          adjustDaoCounties(state, daoId, (c) => { c.security = clamp(c.security + 10, 10, 100); });
          return { tier, note: `【上佳】官军精准合围擒斩渠魁，未伤良善，地方震慑！` };
        }
        if (tier === 'bad') {
          state.rebellionPressure = clamp(state.rebellionPressure + 13, 0, 100);
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale - 9, 5, 100);
            c.refugees += 55;
          });
          return { tier, note: `【受挫】兵丁冒功滥杀乡民，激起数县骚动，民变压力暴涨！` };
        }
        state.rebellionPressure = Math.max(0, state.rebellionPressure - 4);
        adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 4, 5, 100); });
        return { tier, note: `【平妥】会党被击散，然搜捕扰民导致本道民心略损。` };
      }
      const tier = rollCourtOutcome(rng, minister, 'admin', 0.18, 0.36);
      if (tier === 'great') {
        state.rebellionPressure = Math.max(0, state.rebellionPressure - 8);
        return { tier, note: `【上佳】暗探摸清全盘名册，一网打尽未起刀兵！` };
      }
      if (tier === 'bad') {
        state.rebellionPressure = clamp(state.rebellionPressure + 10, 0, 100);
        return { tier, note: `【受挫】姑息养奸，会党串联邻县愈发猖獗，民变压力大涨！` };
      }
      state.rebellionPressure = clamp(state.rebellionPressure + 3, 0, 100);
      return { tier, note: `【平妥】暂未爆发暴动，但暗流仍未消散。` };
    },
  },
  {
    id: 'exam_scandal',
    category: '人事',
    officeId: 'libu_rites',
    fallbackSender: '礼部署官',
    fallbackOffice: '尚书省礼部',
    defaultFaction: 'shijia',
    build: (_state, _rng, sender) => ({
      title: '省试科场关节舞弊风闻折',
      body: `臣${sender?.name ?? '礼部署官'}谨奏：士林风传近科举子中有世家子弟暗通考官、预泄试题，寒门落第士子群情激愤。若严查复试恐牵连多位世家重臣，若掩盖则清流寒心。`,
      choices: [
        { id: 'retest_strict', label: '敕崇文殿严查复试，严惩通关节者', costEnergy: 1, hint: '若肃清舞弊可振清流与吏治，世家必生怨望', style: 'primary' },
        { id: 'add_quota', label: '增录寒门副榜以息士愤，不深究考官', costEnergy: 1, costSilver: 40000, hint: '破费折中两全，然留姑息之议', style: 'secondary' },
        { id: 'suppress_rumor', label: '以查无实据驳回风闻，维护礼部体面', costEnergy: 0, hint: '稳住世家，清流好感大跌', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'retest_strict') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.34);
        state.factions.shijia.favor = clamp(state.factions.shijia.favor - 8, 0, 100);
        if (tier === 'great') {
          state.legacy.corruptionCasesHandled += 1;
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 10, 0, 100);
          state.factions.shijia.eventModifier -= 8;
          return { tier, note: `【上佳】御殿复试查获舞弊铁证并拔擢真才，天下士林交口称赞！`, chronicle: `亲裁科场舞弊案，黜奸拔贤，科举公信大振。`, notable: true };
        }
        if (tier === 'bad') {
          state.factions.shijia.favor = clamp(state.factions.shijia.favor - 6, 0, 100);
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 4, 0, 100);
          return { tier, note: `【受挫】考官互相包庇毁证，复试陷入僵局，清流世家两头不讨好！` };
        }
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 4, 0, 100);
        return { tier, note: `【平妥】黜落两名涉嫌举子，未敢深究幕后座师，风波渐息。` };
      }
      if (choiceId === 'add_quota') {
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
        state.factions.shijia.favor = clamp(state.factions.shijia.favor + 3, 0, 100);
        return { tier: 'mixed', note: `【平妥】增设恩榜安抚寒门，朝堂暂平而科场旧弊未除。` };
      }
      state.factions.shijia.favor = clamp(state.factions.shijia.favor + 6, 0, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 10, 0, 100);
      return { tier: 'bad', note: `【受挫】强压舞弊风闻致寒门士子绝望，清流怨望陡升！` };
    },
  },
  {
    id: 'coastal_pirates',
    category: '军务',
    officeId: 'shumishi',
    fallbackSender: '海防急递',
    fallbackOffice: '青澜宣和海防',
    defaultFaction: 'xungui',
    build: (_state, _rng, sender) => ({
      title: '沧溟东海倭寇私舶骚扰青澜宣和折',
      body: `臣${sender?.name ?? '枢密院'}谨奏：近月东海海寇勾结沿海大户走私番货，屡袭青澜、宣和商港。若开海抽分收市舶税可得巨利，若严厉禁海缉盗又恐伤及商民。`,
      choices: [
        { id: 'maritime_tax', label: '设市舶司开港抽分，招抚商舶', costEnergy: 1, costSilver: 40000, hint: '若规制严明可获丰厚海税，亦防走私勾结海寇', style: 'primary' },
        { id: 'navy_hunt', label: '拨银整饬水师出洋清剿海寇', costEnergy: 1, costSilver: 60000, hint: '扬威海上护沿海，耗费水师军资', style: 'secondary' },
        { id: 'sea_ban', label: '敕令严行海禁，片板不得下海', costEnergy: 1, hint: '立断海寇接济，但重挫东南商民与豪强', style: 'danger' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'maritime_tax') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.34);
        if (tier === 'great') {
          state.treasury += 210000;
          adjustDaoCounties(state, 'qinglan', (c) => { c.morale = clamp(c.morale + 4, 5, 100); });
          adjustDaoCounties(state, 'xuanhe', (c) => { c.morale = clamp(c.morale + 4, 5, 100); });
          return { tier, note: `【上佳】市舶司开港大旺，收海税二十一万两，沿海商民安乐！`, chronicle: `东南开市舶司抽分，海税大丰。`, notable: true };
        }
        if (tier === 'bad') {
          chargeTreasury(state, 30000);
          adjustDaoCounties(state, 'xuanhe', (c) => { c.security = clamp(c.security - 9, 10, 100); c.morale = clamp(c.morale - 5, 5, 100); });
          return { tier, note: `【受挫】海寇混迹商舶突袭港口焚掠货栈，东南沿海震恐！` };
        }
        state.treasury += 76000;
        return { tier, note: `【平妥】市舶初开收税七万六千两，私舶走私仍未绝迹。` };
      }
      if (choiceId === 'navy_hunt') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.2, 0.34);
        if (tier === 'great') {
          state.treasury += 120000;
          state.daos.qinglan.armyMorale = clamp(state.daos.qinglan.armyMorale + 7, 10, 100);
          state.daos.xuanhe.armyMorale = clamp(state.daos.xuanhe.armyMorale + 7, 10, 100);
          return { tier, note: `【上佳】水师大破海寇船队，缴获番货折银六千两，东海肃清！` };
        }
        if (tier === 'bad') {
          state.daos.qinglan.troops = Math.max(12000, state.daos.qinglan.troops - 1800);
          state.daos.qinglan.armyMorale = clamp(state.daos.qinglan.armyMorale - 7, 10, 100);
          return { tier, note: `【受挫】水师遇飓风触礁折损战船千余人，海寇乘机遁逃！` };
        }
        state.daos.qinglan.fortification = clamp(state.daos.qinglan.fortification + 4, 15, 100);
        return { tier, note: `【平妥】驱逐近海贼船，耗费军资而未擒巨魁。` };
      }
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 8, 0, 100);
      adjustDaoCounties(state, 'qinglan', (c) => { c.morale = clamp(c.morale - 5, 5, 100); c.refugees += 30; });
      adjustDaoCounties(state, 'xuanhe', (c) => { c.morale = clamp(c.morale - 5, 5, 100); c.refugees += 30; });
      return { tier: 'bad', note: `【受挫】海禁虽阻外寇，却断渔商生计，东南流民渐增！` };
    },
  },
  {
    id: 'royal_land_dispute',
    category: '宗室',
    officeId: 'zongzheng_qing',
    fallbackSender: '宗正寺卿',
    fallbackOffice: '宗正寺',
    defaultFaction: 'imperial',
    build: (_state, _rng, sender) => ({
      title: '近支宗室与勋戚圈占京畿民田诉状',
      body: `臣${sender?.name ?? '宗正寺卿'}谨奏：京畿数县百姓击登闻鼓泣诉，称有宗室郡王庄头与外戚家奴仗势圈占民田数百顷。刑部与御史台皆请严惩，宗室诸老则乞念天家体面私下调处。`,
      choices: [
        { id: 'strict_law', label: '王子犯法与庶民同罪，勒令退田罚俸', costEnergy: 1, hint: '大得民心与清流赞誉，然宗室勋戚怨望', style: 'primary' },
        { id: 'compensate_silver', label: '内帑出银五万两代偿民户，私戒宗室', costEnergy: 1, costSilver: 50000, hint: '保全天家体面且安民心，破费国帑', style: 'secondary' },
        { id: 'protect_royal', label: '压下诉状，申饬百姓勿惊天威', costEnergy: 0, hint: '维护宗戚颜面，京畿民心与清流好感大跌', style: 'danger' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'strict_law') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.32);
        if (tier === 'great') {
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 8, 0, 100);
          adjustDaoCounties(state, 'jingji', (c) => {
            c.morale = clamp(c.morale + 6, 5, 100);
            if (!c.isFrontierFort) c.hiddenLandRate = clamp(c.hiddenLandRate - 0.025, 0.02, 0.55);
          });
          return { tier, note: `【上佳】宗室畏服退田，京畿百姓焚香颂圣，豪门庄田亦大为收敛！` };
        }
        if (tier === 'bad') {
          state.factions.shijia.favor = clamp(state.factions.shijia.favor - 6, 0, 100);
          state.factions.xungui.favor = clamp(state.factions.xungui.favor - 5, 0, 100);
          return { tier, note: `【受挫】庄头抗法推诿，宗室勋戚暗生龃龉，仅追回小半民田！` };
        }
        adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale + 3, 5, 100); });
        state.factions.xungui.favor = clamp(state.factions.xungui.favor - 3, 0, 100);
        return { tier, note: `【平妥】勒令退还民田并罚庄头，京畿民怨稍解。` };
      }
      if (choiceId === 'compensate_silver') {
        adjustDaoCounties(state, 'jingji', (c) => { c.morale = clamp(c.morale + 2, 5, 100); });
        return { tier: 'mixed', note: `【平妥】以国帑买平冤讼，宗室得保颜面，清流微讥姑息。` };
      }
      adjustDaoCounties(state, 'jingji', (c) => {
        c.morale = clamp(c.morale - 8, 5, 100);
        c.hiddenLandRate = clamp(c.hiddenLandRate + 0.02, 0.02, 0.55);
      });
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 8, 0, 100);
      state.rebellionPressure = clamp(state.rebellionPressure + 5, 0, 100);
      return { tier: 'bad', note: `【受挫】偏袒宗戚失信于民，京畿民心受挫、清流连章弹劾！` };
    },
  },
  {
    id: 'imperial_elixir',
    category: '宗室',
    officeId: 'suwei_taijian',
    fallbackSender: '太医院院判',
    fallbackOffice: '清宁殿太医院',
    defaultFaction: 'eunuch',
    build: (_state, _rng, sender) => ({
      title: '方士进献延年秘方与太医院审议折',
      body: `近有终南山方士经内侍引荐，献“紫芝回春丹”云可大补圣体元气。${sender?.name ?? '内廷近侍'}力言其灵验，太医院院判则疑其含金石燥烈之性，请陛下圣裁。`,
      choices: [
        { id: 'imperial_doctors', label: '斥退方士，循太医院温和汤药调养', costEnergy: 1, costSilver: 24000, hint: '稳健养身，或得良方补益圣体，绝无金石之祸', style: 'primary' },
        { id: 'try_elixir', label: '试服秘方以求延年益寿', costEnergy: 0, costSilver: 40000, hint: '或得奇效大增圣体，然多反受金石燥毒暗损圣寿！', style: 'danger' },
        { id: 'dismiss_all', label: '一概不用，专心政事', costEnergy: 0, hint: '省银省力，圣体照旧', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId) => {
      if (choiceId === 'imperial_doctors') {
        const tier = rng.chance(0.22) ? 'great' : 'mixed';
        if (tier === 'great') {
          state.emperor.health = clamp(state.emperor.health + 8, 10, 100);
              return { tier, note: `【上佳】太医院古方甚合圣脉，圣体气血大充！` };
        }
        state.emperor.health = clamp(state.emperor.health + 3, 10, 100);
        return { tier, note: `【平妥】太医温和调理，圣体略觉安泰。` };
      }
      if (choiceId === 'try_elixir') {
        if (rng.chance(0.18)) {
          state.emperor.health = clamp(state.emperor.health + 12, 10, 100);
              return { tier: 'great', note: `【上佳】奇方竟合圣体，一时精神焕发、圣体康健大增！` };
        }
        state.emperor.health = clamp(state.emperor.health - 10, 10, 100);
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
        return { tier: 'bad', note: `【受挫】丹药燥烈攻心，反致圣体元气大伤，太医连夜急救！`, chronicle: `帝误服方士丹药致圣体违和，清流力谏斥方士。`, notable: true };
      }
      return { tier: 'mixed', note: `【平妥】斥退方士不误朝政，圣躬如常。` };
    },
  },
  {
    id: 'arsenal_fire',
    category: '军务',
    urgent: true,
    officeId: 'gongbu',
    fallbackSender: '兵部军器监',
    fallbackOffice: '兵部 / 工部',
    defaultFaction: 'xungui',
    build: (_state, _rng, sender) => ({
      title: '京师军器监甲仗库失火急奏',
      body: `臣${sender?.name ?? '军器监'}惊惶急奏：昨夜京师军器监偏库失火，烧毁弓弩铁甲甚众，恐系监守自盗纵火灭迹。若不速补军械，北疆与禁军战备皆将受累！`,
      choices: [
        { id: 'rebuild_audit', label: '拨银七万六千两重造精械并严查纵火', costEnergy: 1, costSilver: 76000, hint: '若查实追赃可反增军备与士气，耗费国库', style: 'primary' },
        { id: 'punish_officers', label: '先拿问监守赔补，不额外拨款', costEnergy: 1, hint: '省国库，但恐赔补不足拖累边军装备', style: 'secondary' },
        { id: 'use_old', label: '暂调各地旧械凑用，缓议重造', costEnergy: 0, hint: '不动银两，但三军士气与城防下滑', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'rebuild_audit') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.32);
        if (tier === 'great') {
          state.treasury += 84000; // 追赃反超
          state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale + 6, 10, 100);
          state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification + 5, 15, 100);
          state.legacy.corruptionCasesHandled += 1;
          return { tier, note: `【上佳】查实盗卖官械巨贪并抄赃八万四千两，新造甲仗精良逾昔！` };
        }
        if (tier === 'bad') {
          state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale - 5, 10, 100);
          return { tier, note: `【受挫】主犯潜逃未获，重造军械偷工减料，白耗国库银两！` };
        }
        state.daos.jingji.fortification = clamp(state.daos.jingji.fortification + 3, 15, 100);
        return { tier, note: `【平妥】库房重修毕，甲仗勉强补齐旧额。` };
      }
      if (choiceId === 'punish_officers') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.18, 0.38);
        if (tier === 'great') {
          state.treasury += 44000;
          return { tier, note: `【上佳】追逼监守家产赔足军械，国库反余四万四千两！` };
        }
        state.daos.shuofang.armyMorale = clamp(state.daos.shuofang.armyMorale - 5, 10, 100);
        state.daos.hanning.armyMorale = clamp(state.daos.hanning.armyMorale - 5, 10, 100);
        return { tier: 'bad', note: `【受挫】监守家私有限无力赔补，边军换装迟滞、士气受损！` };
      }
      state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale - 6, 10, 100);
      state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification - 5, 15, 100);
      return { tier: 'bad', note: `【受挫】旧械朽钝难堪大用，禁军士气与北疆战备双双下滑。` };
    },
  },
  {
    id: 'border_defectors',
    category: '军务',
    officeId: 'shumishi',
    fallbackSender: '朔方经略使',
    fallbackOffice: '边疆急递',
    defaultFaction: 'xungui',
    build: (_state, _rng, sender) => ({
      title: '塞外离散部落千余户叩关归附折',
      body: `臣${sender?.name ?? '边镇主将'}奏闻：塞外雪灾内讧，有北狄小部千余户驱马牛叩关乞降。若收编充边军可增兵力，若散遣屯垦可增税户，然亦须防其诈降生变。`,
      choices: [
        { id: 'recruit_riders', label: '择其精壮编入边军，赐粮安家', costEnergy: 1, costSilver: 32000, hint: '若真降可大增边军战力，防诈降反噬城防', style: 'primary' },
        { id: 'settle_farms', label: '拆散部族，分迁内地州县编户屯垦', costEnergy: 1, hint: '稳妥化胡为农，需耗少许仓粮', style: 'secondary' },
        { id: 'reject_border', label: '疑其诈降，闭关驱离塞外', costEnergy: 0, hint: '绝无内患，然恐逼其复投强敌', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'recruit_riders') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.2, 0.34);
        if (tier === 'great') {
          state.daos.shuofang.troops += 3500;
          state.daos.shuofang.armyMorale = clamp(state.daos.shuofang.armyMorale + 7, 10, 100);
          state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - 14);
          return { tier, note: `【上佳】降部忠勇效死，朔方净增精骑三千五百，更探得狄军虚实！` };
        }
        if (tier === 'bad') {
          state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification - 9, 15, 100);
          state.frontiers.beidi.pressure = clamp(state.frontiers.beidi.pressure + 14, 0, 100);
          return { tier, note: `【受挫】降卒夜里哗变焚烧草料场遁回塞外，朔方城防受损！` };
        }
        state.daos.shuofang.troops += 1200;
        state.grain = Math.max(0, state.grain - 70000);
        return { tier, note: `【平妥】收编降卒千余，然养兵耗粮颇巨，暂未立功。` };
      }
      if (choiceId === 'settle_farms') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.3);
        state.grain = Math.max(0, state.grain - 80000);
        if (tier === 'great') {
          adjustDaoCounties(state, 'chengping', (c) => {
            if (!c.isFrontierFort) c.taxBase = Math.round(c.taxBase * 1.04);
          });
          state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - 10);
          return { tier, note: `【上佳】降户安居垦荒、归化顺服，内地田赋税基稳步扩充！` };
        }
        if (tier === 'bad') {
          adjustDaoCounties(state, 'chengping', (c) => { c.security = clamp(c.security - 6, 10, 100); });
          return { tier, note: `【受挫】降户与土著争地斗殴，州县治安受扰！` };
        }
        return { tier, note: `【平妥】降部已分置妥当，尚需数载方能起科纳税。` };
      }
      state.frontiers.beidi.pressure = clamp(state.frontiers.beidi.pressure + 9, 0, 100);
      return { tier: 'mixed', note: `【平妥】闭关拒降免生内变，然该部被迫复附北狄王庭。` };
    },
  },
  {
    id: 'imperial_review',
    category: '军务',
    officeId: 'dianqiansi',
    fallbackSender: '殿前司都指挥使',
    fallbackOffice: '京师禁军',
    defaultFaction: 'imperial',
    build: (_state, _rng, sender) => ({
      title: '岁季校阅京师禁军仪典请旨折',
      body: `臣${sender?.name ?? '殿前司'}谨奏：时维操演之期，请陛下亲临京郊校场大阅禁军，以振皇威、检阅将校武备；或命枢密使代阅以保圣躬，亦或停办省费。`,
      choices: [
        { id: 'personal_review', label: '圣驾亲临大阅，厚赏优胜将士', costEnergy: 1, costSilver: 52000, hint: '振奋禁军与皇威，略有劳顿圣体之虞', style: 'primary' },
        { id: 'delegate_review', label: '命枢密使代阅整训', costEnergy: 1, costSilver: 24000, hint: '稳妥省力，勋贵好感微升', style: 'secondary' },
        { id: 'skip_review', label: '国用维艰，本季停办大阅', costEnergy: 0, hint: '省银省力，禁军士气略懈', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      // 第5项②：亲阅/代阅向"重军纪"漂移，停阅向"尚游嬉"漂移
      if (choiceId === 'personal_review' || choiceId === 'delegate_review') noteBarrackDrill(state);
      else if (choiceId === 'skip_review') noteBarrackIdleness(state);
      if (choiceId === 'personal_review') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.22, 0.28);
        if (tier === 'great') {
          state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale + 10, 10, 100);
          if (state.imperialGuard) state.imperialGuard.morale = clamp(state.imperialGuard.morale + 10, 10, 100);
          state.daos.jingji.fortification = clamp(state.daos.jingji.fortification + 5, 15, 100);
          state.factions.xungui.favor = clamp(state.factions.xungui.favor + 6, 0, 100);
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 6);
          return { tier, note: `【上佳】御驾亲阅三军欢声雷动，禁军军容鼎盛，宵小为之胆寒！` };
        }
        if (tier === 'bad') {
          state.emperor.health = clamp(state.emperor.health - 5, 10, 100);
          state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale - 3, 10, 100);
          if (state.imperialGuard) state.imperialGuard.morale = clamp(state.imperialGuard.morale - 3, 10, 100);
          return { tier, note: `【受挫】校场骤雨惊马扰乱阵型，圣驾受寒微恙，大阅仓促收场！` };
        }
        state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale + 4, 10, 100);
        if (state.imperialGuard) state.imperialGuard.morale = clamp(state.imperialGuard.morale + 4, 10, 100);
        return { tier, note: `【平妥】大阅按仪毕事，禁军士气小有提振。` };
      }
      if (choiceId === 'delegate_review') {
        state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale + 3, 10, 100);
        if (state.imperialGuard) state.imperialGuard.morale = clamp(state.imperialGuard.morale + 3, 10, 100);
        state.factions.xungui.favor = clamp(state.factions.xungui.favor + 4, 0, 100);
        return { tier: 'mixed', note: `【平妥】枢密使代阅成礼，勋贵颇觉受重。` };
      }
      state.daos.jingji.armyMorale = clamp(state.daos.jingji.armyMorale - 5, 10, 100);
      if (state.imperialGuard) state.imperialGuard.morale = clamp(state.imperialGuard.morale - 5, 10, 100);
      return { tier: 'bad', note: `【受挫】久不校阅，禁军武备渐弛、士气微跌。` };
    },
  },
  {
    id: 'local_granary_rot',
    category: '灾异',
    officeId: 'dasinong_qing',
    fallbackSender: '司农寺卿',
    fallbackOffice: '司农寺',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}常平义仓陈粮霉变请处折`,
      body: `臣${sender?.name ?? '司农寺卿'}谨奏：核查${state.daos[daoId].name}诸县常平仓，发现多年陈粮潮湿霉变逾万石，疑有仓官以陈充新、盗卖好粮情事。请旨决断如何补仓究责。`,
      choices: [
        { id: 'audit_granary', label: '严查仓官追赔新粮，重整常平仓', costEnergy: 1, hint: '若追赔得力可反增粮储与清誉，防仓官畏罪逃匿', style: 'primary' },
        { id: 'central_refill', label: '由国库拨银四万八千两籴新粮补仓', costEnergy: 1, costSilver: 48000, hint: '立补道仓防备灾荒，耗国库银两', style: 'secondary' },
        { id: 'sell_cheap', label: '降价贱粜陈粮折银入库', costEnergy: 0, hint: '微增国库，然地方备荒能力大减', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      const dao = state.daos[daoId];
      if (choiceId === 'audit_granary') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.34);
        if (tier === 'great') {
          state.grain += 240000;
          dao.grainStock += 6000;
          state.legacy.corruptionCasesHandled += 1;
          return { tier, note: `【上佳】查出仓官盗卖巨案，抄产折补新粮一万二千石入仓！` };
        }
        if (tier === 'bad') {
          dao.grainStock = Math.max(0, dao.grainStock - 4500);
          adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 5, 5, 100); });
          return { tier, note: `【受挫】仓官勾结地方豪绅毁账遁逃，反致义仓空虚、百姓忧惶！` };
        }
        dao.grainStock += 2500;
        return { tier, note: `【平妥】仅追回少许赔粮五万石，勉强维持义仓运转。` };
      }
      if (choiceId === 'central_refill') {
        dao.grainStock += 7500;
        state.grain += 120000;
        return { tier: 'mixed', note: `【平妥】拨银购新粮补足${dao.name}义仓，未敢深究仓吏积弊。` };
      }
      state.treasury += 36000;
      dao.grainStock = Math.max(0, dao.grainStock - 4000);
      adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 4, 5, 100); });
      return { tier: 'bad', note: `【受挫】贱卖陈粮仅得三万六千两，道仓空虚且民怨微生。` };
    },
  },
  {
    id: 'commercial_customs',
    category: '政事',
    officeId: 'hubu',
    fallbackSender: '户部署官',
    fallbackOffice: '尚书省户部',
    defaultFaction: 'qingliu',
    build: (_state, _rng, sender) => ({
      title: '宣和道商埠加设钞关榷税议',
      body: `臣${sender?.name ?? '户部署官'}谨奏：宣和、青澜商贾辐辏，舟车络绎。若于水陆要津新设钞关征收商税，岁入可望大增；然世家与观风参议皆言“与民争利”，恐生商怨。`,
      choices: [
        { id: 'fair_customs', label: '立定则钞关，严禁关吏索贿', costEnergy: 1, costSilver: 30000, hint: '若法度清廉可持久增收，防关吏苛索激变商民', style: 'primary' },
        { id: 'merchant_farm', label: '招商包税，岁定额银稳入国库', costEnergy: 1, hint: '省官吏开销且豪强满意，然长期利归巨商', style: 'secondary' },
        { id: 'no_customs', label: '体恤商旅，罢设钞关之议', costEnergy: 0, hint: '商民与豪强悦服，国库失一财源', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'fair_customs') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.34);
        if (tier === 'great') {
          state.treasury += 176000;
          adjustDaoCounties(state, 'xuanhe', (c) => { if (!c.isFrontierFort) c.taxBase = Math.round(c.taxBase * 1.04); });
          return { tier, note: `【上佳】钞关税率清明、商旅乐从，当季即收商税十七万六千两且增税基！`, chronicle: `宣和立清廉钞关，商税充盈而不扰民。`, notable: true };
        }
        if (tier === 'bad') {
          state.treasury += 24000;
          state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 8, 0, 100);
          adjustDaoCounties(state, 'xuanhe', (c) => { c.morale = clamp(c.morale - 6, 5, 100); });
          return { tier, note: `【受挫】关吏勒索苛暴致商民罢市抗税，仅收微银而怨声四起！` };
        }
        state.treasury += 72000;
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 3, 0, 100);
        return { tier, note: `【平妥】钞关征得七万二千两，商界略有怨言。` };
      }
      if (choiceId === 'merchant_farm') {
        state.treasury += 84000;
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 6, 0, 100);
        state.factions.haoqiang.eventModifier += 5;
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 4, 0, 100);
        return { tier: 'mixed', note: `【平妥】巨商认缴包税银八万四千两，然豪强势力暗中扩张。` };
      }
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 4, 0, 100);
      adjustDaoCounties(state, 'xuanhe', (c) => { c.morale = clamp(c.morale + 3, 5, 100); });
      return { tier: 'mixed', note: `【平妥】罢设钞关惠及东南商旅，民心略安。` };
    },
  },
  {
    id: 'noble_land_annex',
    category: '政事',
    officeId: 'yushi_zhongcheng',
    fallbackSender: '御史台风闻',
    fallbackOffice: '御史台',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}大族兼并民田诡寄户籍案`,
      body: `臣${sender?.name ?? '御史'}奏闻：${state.daos[daoId].name}数家大族借荒年放债，逼迫自耕农投献田产、诡寄世家名下以逃避夏秋两税，致官册税户日减。`,
      choices: [
        { id: 'enforce_return', label: '严令清查诡寄，限期还田入正册', costEnergy: 1, hint: '若推行顺遂可大敛隐漏田赋，然必触怒世家与豪强', style: 'primary' },
        { id: 'cap_interest', label: '颁布限息令，只禁今后新兼并', costEnergy: 1, hint: '温和止损，阻力较小但旧隐田不减', style: 'secondary' },
        { id: 'appease_gentry', label: '顾全地方安定，暂缓查究', costEnergy: 0, hint: '世家豪强欢喜，然隐漏田赋日益蔓延', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'enforce_return') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.35);
        state.factions.shijia.favor = clamp(state.factions.shijia.favor - 6, 0, 100);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor - 6, 0, 100);
        if (tier === 'great') {
          state.legacy.landSurveySuccesses += 1;
          adjustDaoCounties(state, daoId, (c) => {
            if (!c.isFrontierFort) {
              c.hiddenLandRate = clamp(c.hiddenLandRate - 0.06, 0.02, 0.55);
              c.morale = clamp(c.morale + 5, 5, 100);
            }
          });
          return { tier, note: `【上佳】查出大批诡寄田产归入两税正册，${state.daos[daoId].name}隐田锐减、小民感恩！`, chronicle: `严惩${state.daos[daoId].name}诡寄逃税案，清复正册良田。`, notable: true };
        }
        if (tier === 'bad') {
          state.factions.shijia.eventModifier += 5;
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale - 4, 5, 100);
            c.refugees += 30;
          });
          return { tier, note: `【受挫】世家豪强联手抽贷逼租，反令乡间小民破产流离！` };
        }
        adjustDaoCounties(state, daoId, (c) => {
          if (!c.isFrontierFort) c.hiddenLandRate = clamp(c.hiddenLandRate - 0.02, 0.02, 0.55);
        });
        return { tier, note: `【平妥】清回小部分隐田，大族多以姻亲关系敷衍过关。` };
      }
      if (choiceId === 'cap_interest') {
        adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale + 2, 5, 100); });
        return { tier: 'mixed', note: `【平妥】限息令略遏放债恶风，既成隐田仍未能收回。` };
      }
      state.factions.shijia.favor = clamp(state.factions.shijia.favor + 5, 0, 100);
      state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 5, 0, 100);
      adjustDaoCounties(state, daoId, (c) => {
        if (!c.isFrontierFort) c.hiddenLandRate = clamp(c.hiddenLandRate + 0.03, 0.02, 0.55);
      });
      return { tier: 'bad', note: `【受挫】放任兼并致${state.daos[daoId].name}隐田蔓延，日后两税暗亏。` };
    },
  },
  {
    id: 'court_ritual_debate',
    category: '政事',
    officeId: 'libu_rites',
    fallbackSender: '礼部尚书',
    fallbackOffice: '尚书省礼部',
    defaultFaction: 'shijia',
    build: (_state, _rng, sender) => ({
      title: '大朝会文武班次与仪制简繁之争',
      body: `臣${sender?.name ?? '礼部'}谨奏：岁会仪制将近，世家与清流力主崇文抑武、严定品秩班次；勋贵诸将则言边功赫赫，岂可居儒臣之后。双方于朝房争执不下，伏请圣断。`,
      choices: [
        { id: 'balance_ritual', label: '亲定“文武分班并重”新仪，简仪省费', costEnergy: 1, hint: '若圣意服众可双收好感并省礼费，防两派俱觉失宠', style: 'primary' },
        { id: 'favor_civil_rite', label: '依礼部旧典，文班居先', costEnergy: 1, hint: '清流与世家满意，勋贵怨望', style: 'secondary' },
        { id: 'favor_mil_rite', label: '破格褒奖军功，边将列于前班', costEnergy: 1, hint: '勋贵与边军振奋，清流世家群起非议', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'balance_ritual') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.32);
        if (tier === 'great') {
          state.treasury += 56000;
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 5, 0, 100);
          state.factions.xungui.favor = clamp(state.factions.xungui.favor + 5, 0, 100);
          state.factions.shijia.favor = clamp(state.factions.shijia.favor + 4, 0, 100);
          return { tier, note: `【上佳】御定新仪公允得体，文武咸服，更省礼典银五万六千两！` };
        }
        if (tier === 'bad') {
          state.factions.shijia.favor = clamp(state.factions.shijia.favor - 5, 0, 100);
          state.factions.xungui.favor = clamp(state.factions.xungui.favor - 5, 0, 100);
          return { tier, note: `【受挫】折中仪制竟令文武两厢皆疑圣心偏颇，朝堂冷场！` };
        }
        state.treasury += 20000;
        return { tier, note: `【平妥】简仪成礼省银二万两，文武各自隐忍散朝。` };
      }
      if (choiceId === 'favor_civil_rite') {
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 6, 0, 100);
        state.factions.shijia.favor = clamp(state.factions.shijia.favor + 5, 0, 100);
        state.factions.xungui.favor = clamp(state.factions.xungui.favor - 8, 0, 100);
        return { tier: 'mixed', note: `【平妥】儒臣欢欣而边将郁郁，文武之隙略深。` };
      }
      state.factions.xungui.favor = clamp(state.factions.xungui.favor + 8, 0, 100);
      state.daos.shuofang.armyMorale = clamp(state.daos.shuofang.armyMorale + 4, 10, 100);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 7, 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor - 6, 0, 100);
      return { tier: 'mixed', note: `【平妥】勋贵扬眉、边军士气微振，文臣弹章满案。` };
    },
  },
  {
    id: 'river_fund_embezzle',
    category: '密奏',
    urgent: true,
    officeId: 'yushi_zhongcheng',
    fallbackSender: '御史中丞',
    fallbackOffice: '御史台急奏',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}河工岁修银两亏空悬案`,
      body: `臣${sender?.name ?? '御史中丞'}密奏：核验${state.daos[daoId].name}历年河工账册，实支不及拨银六成，余款疑为州府官吏与工部胥吏层层瓜分，今汛期将至堤防堪忧。`,
      choices: [
        { id: 'special_envoy', label: '遣御史与工部联审，严追赃银固堤', costEnergy: 1, hint: '若彻查到底可追回公帑并免水患，防地方官联手对抗', style: 'primary' },
        { id: 'eunuch_audit', label: '密派巡察中使突击封账查抄', costEnergy: 1, costSilver: 30000, hint: '直捣黄龙见效快，然地方停摆且宦官势涨', style: 'danger' },
        { id: 'limit_repay', label: '责令涉案官吏限期自行补齐堤工', costEnergy: 1, hint: '不兴大狱稳住官场，成效全凭自觉', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'special_envoy') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.35);
        if (tier === 'great') {
          state.treasury += 144000;
          state.legacy.corruptionCasesHandled += 1;
          adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale + 4, 5, 100); });
          return { tier, note: `【上佳】联审破获河工巨贪，追回赃银十四万四千两并修固大堤！` };
        }
        if (tier === 'bad') {
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
          state.daos[daoId].disaster = state.daos[daoId].disaster ?? '水患';
          return { tier, note: `【受挫】账册遭焚、官吏互相推诿，拖延误工反致汛期堤决生患！` };
        }
        state.treasury += 48000;
        return { tier, note: `【平妥】仅追回四万八千两勉强补堤，大鱼借词脱罪。` };
      }
      if (choiceId === 'eunuch_audit') {
        const tier = rollCourtOutcome(rng, minister, 'balanced', 0.22, 0.32);
        state.factions.eunuch.eventModifier += 8;
        state.daos[daoId].stallSeasons = Math.max(state.daos[daoId].stallSeasons, 1);
        if (tier === 'great') {
          state.treasury += 184000;
          state.legacy.corruptionCasesHandled += 1;
          return { tier, note: `【上佳】中使封账抄出私库十八万四千两，河工吏治震慑！` };
        }
        if (tier === 'bad') {
          state.treasury += 30000;
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 8, 0, 100);
          return { tier, note: `【受挫】中使受贿放纵真凶反诬良吏，地方官场惊恐停摆！` };
        }
        state.treasury += 84000;
        return { tier, note: `【平妥】追银八万四千两，外朝切齿中使弄权。` };
      }
      const tier = rollCourtOutcome(rng, minister, 'admin', 0.17, 0.4);
      if (tier === 'great') {
        state.treasury += 60000;
        return { tier, note: `【上佳】地方官吏慑于圣威如期补足堤工并退赃六万两！` };
      }
      adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 5, 5, 100); });
      return { tier: 'bad', note: `【受挫】官吏转嫁摊派给沿河百姓补工，民怨暗积！` };
    },
  },
  {
    id: 'refugee_migration',
    category: '灾异',
    officeId: 'shangshuling',
    fallbackSender: '尚书令',
    fallbackOffice: '尚书省',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}流民跨道迁徙安置折`,
      body: `臣${sender?.name ?? '尚书令'}谨奏：近岁流民结队涌入${state.daos[daoId].name}官道乞食，若发粮授牛安插屯垦可化流为农，若驱逐出境恐致沿途啸聚生变。`,
      choices: [
        { id: 'tuntian', label: '拨粮十四万石并赐农具，就地编户屯垦', costEnergy: 1, costSilver: 32000, hint: '若办得法可化流民为新税基，耗银耗粮', style: 'primary' },
        { id: 'public_work', label: '以工代赈，募流民修筑边墙官道', costEnergy: 1, costSilver: 24000, hint: '兼固城防与安民，谨防工头克扣生乱', style: 'secondary' },
        { id: 'drive_away', label: '饬州县设卡拦阻、遣返原籍', costEnergy: 0, hint: '省银省粮，然民心大损、民变压力陡升', style: 'danger' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'tuntian') {
        if (state.grain < 140000) {
          state.rebellionPressure = clamp(state.rebellionPressure + 6, 0, 100);
          return { tier: 'bad', note: `【受挫】仓粮不足七千石，安置屯垦中途夭折！` };
        }
        state.grain -= 140000;
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.3);
        if (tier === 'great') {
          adjustDaoCounties(state, daoId, (c) => {
            c.refugees = Math.max(0, Math.round(c.refugees * 0.4));
            c.morale = clamp(c.morale + 6, 5, 100);
            if (!c.isFrontierFort) c.taxBase = Math.round(c.taxBase * 1.04);
          });
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 8);
          return { tier, note: `【上佳】流民安土重迁、开垦荒田万亩，本道税基与民心齐涨！` };
        }
        if (tier === 'bad') {
          adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 3, 5, 100); });
          return { tier, note: `【受挫】地方豪强霸占好田仅给贫瘠沙地，流民复散大半！` };
        }
        adjustDaoCounties(state, daoId, (c) => {
          c.refugees = Math.max(0, Math.round(c.refugees * 0.72));
          c.morale = clamp(c.morale + 2, 5, 100);
        });
        return { tier, note: `【平妥】安置过半流民归农，暂保地方不乱。` };
      }
      if (choiceId === 'public_work') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.34);
        if (tier === 'great') {
          state.daos[daoId].fortification = clamp(state.daos[daoId].fortification + 8, 15, 100);
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 7);
          adjustDaoCounties(state, daoId, (c) => { c.refugees = Math.max(0, Math.round(c.refugees * 0.55)); });
          return { tier, note: `【上佳】以工代赈修固城防官道，流民得食而民变消弭！` };
        }
        if (tier === 'bad') {
          state.rebellionPressure = clamp(state.rebellionPressure + 7, 0, 100);
          return { tier, note: `【受挫】工头克扣工食引发工地哗变，流民聚众闹事！` };
        }
        state.daos[daoId].fortification = clamp(state.daos[daoId].fortification + 3, 15, 100);
        return { tier, note: `【平妥】略修官道城垣，流民暂得糊口。` };
      }
      state.rebellionPressure = clamp(state.rebellionPressure + 10, 0, 100);
      adjustDaoCounties(state, daoId, (c) => {
        c.morale = clamp(c.morale - 7, 5, 100);
        c.refugees += 50;
      });
      return { tier: 'bad', note: `【受挫】强行驱赶逼生盗匪，民心剧降、民变压力大涨！` };
    },
  },
  {
    id: 'mint_coinage',
    category: '政事',
    officeId: 'hubu',
    fallbackSender: '户部钱法堂',
    fallbackOffice: '尚书省户部',
    defaultFaction: 'qingliu',
    build: (_state, _rng, sender) => ({
      title: '钱法壅滞与私铸恶钱充斥市面折',
      body: `臣${sender?.name ?? '户部'}谨奏：近来市井多见薄小私铸铜钱，商旅拒收、物价波动。钱法堂议称：可开官炉精铸新钱收兑恶钱，或行减重改铸以充国库。`,
      choices: [
        { id: 'quality_mint', label: '拨银五万六千两精铸足重官钱收兑', costEnergy: 1, costSilver: 56000, hint: '若钱法得行可稳百业并增税效，前期耗铜银', style: 'primary' },
        { id: 'debase_coin', label: '铸轻钱行当十大钱充盈国库', costEnergy: 1, hint: '立得银钞救急，但必引发物价飞涨与民心重挫', style: 'danger' },
        { id: 'ban_private', label: '严申禁私铸律例，暂不开新炉', costEnergy: 0, hint: '不耗银两，成效缓慢', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'quality_mint') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.32);
        if (tier === 'great') {
          state.treasury += 128000;
          adjustAllCivilCounties(state, (c) => { c.morale = clamp(c.morale + 3, 5, 100); });
          return { tier, note: `【上佳】新官钱信誉昭著、市面一清，铸息净入国库十二万八千两！` };
        }
        if (tier === 'bad') {
          return { tier, note: `【受挫】铜料涨价且新钱甫出即遭奸商销熔套利，白耗铸本！` };
        }
        state.treasury += 52000;
        return { tier, note: `【平妥】新钱勉强流通，收回大半铸本，市价趋稳。` };
      }
      if (choiceId === 'debase_coin') {
        state.treasury += 180000;
        state.emperor.excessiveTaxCount += 1;
        adjustAllCivilCounties(state, (c) => { c.morale = clamp(c.morale - 6, 5, 100); });
        state.rebellionPressure = clamp(state.rebellionPressure + 8, 0, 100);
        return { tier: 'bad', note: `【受挫】行当十大钱虽急得十八万两，却致天下物价腾踊、民心大失！`, chronicle: `铸轻钱当十以济国用，物价腾踊、朝野非议。`, notable: true };
      }
      adjustAllCivilCounties(state, (c) => { c.morale = clamp(c.morale - 1, 5, 100); });
      return { tier: 'mixed', note: `【平妥】严禁私铸收效有限，市井钱法犹有滞涩。` };
    },
  },
  {
    id: 'frontier_spy_network',
    category: '密奏',
    officeId: 'jianjun_dugong',
    fallbackSender: '边疆细作司',
    fallbackOffice: '紫宸殿密探',
    defaultFaction: 'eunuch',
    build: (_state, _rng, sender) => ({
      title: '塞外商队密报异族内部部族内讧折',
      body: `密报呈御：${sender?.name ?? '内廷密探'}接塞外线报，北狄左右两部因草场分配生隙、西戎诸部亦传内斗。若拨密资行反间离间之计，或可不战而缓边患，然线报真伪难测。`,
      choices: [
        { id: 'fund_scheme', label: '拨密银五万两，行反间计离间二酋', costEnergy: 1, costSilver: 50000, hint: '或建奇功大幅削弱异族威胁，防细作反被敌用', style: 'primary' },
        { id: 'share_shumi', label: '将密报交枢密院核验，令边军备战', costEnergy: 1, hint: '稳健防诈，勋贵好感微增', style: 'secondary' },
        { id: 'dismiss_spy', label: '恐系敌军诱饵，置之不理', costEnergy: 0, hint: '省银省力，不冒风险', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'fund_scheme') {
        // 共用监军督公真相源：清正者反间更易建功、贪鄙者更易败事（不改 rng 次数）
        const tier = rollCourtOutcome(rng, minister, 'balanced', 0.21, 0.35, supervisorProfile(state).counterIntelAdj);
        if (tier === 'great') {
          state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - 28);
          state.frontiers.xirong.pressure = Math.max(0, state.frontiers.xirong.pressure - 20);
          if (state.frontiers.beidi.threatLevel > 1) {
            state.frontiers.beidi.threatLevel = (state.frontiers.beidi.threatLevel - 1) as 1 | 2 | 3 | 4 | 5;
          }
          return { tier, note: `【上佳】反间计大获全胜！塞外诸部火并内耗，北狄威胁降阶、西戎压力骤减！`, chronicle: `遣密探行反间之计，北狄诸部内讧，边患大缓。`, notable: true };
        }
        if (tier === 'bad') {
          state.frontiers.beidi.pressure = clamp(state.frontiers.beidi.pressure + 15, 0, 100);
          return { tier, note: `【受挫】细作竟系敌酋双面探子，密银尽失且泄我边防虚实！` };
        }
        state.frontiers.beidi.pressure = Math.max(0, state.frontiers.beidi.pressure - 10);
        return { tier, note: `【平妥】略生猜忌之效，暂缓北狄一季进逼。` };
      }
      if (choiceId === 'share_shumi') {
        state.factions.xungui.favor = clamp(state.factions.xungui.favor + 4, 0, 100);
        state.daos.shuofang.fortification = clamp(state.daos.shuofang.fortification + 4, 15, 100);
        return { tier: 'mixed', note: `【平妥】枢密院核验后加强边墙戒备，防患于未然。` };
      }
      return { tier: 'mixed', note: `【平妥】按兵不动，边疆情势照旧演化。` };
    },
  },
  {
    id: 'local_academy_books',
    category: '政事',
    officeId: 'hanlin_xueshi',
    fallbackSender: '崇文殿学士',
    fallbackOffice: '崇文殿',
    defaultFaction: 'shijia',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}州学书院请赐官田典籍折`,
      body: `臣${sender?.name ?? '翰林学士'}谨奏：${state.daos[daoId].name}大儒联名请旨，乞朝廷拨银修缮州学书院、颁行官刻经史，以兴教化、化民成俗。`,
      choices: [
        { id: 'fund_school', label: '拨银四万两兴学颁书，倡明教化', costEnergy: 1, costSilver: 40000, hint: '若学风纯正可升民心治安与士林声望', style: 'primary' },
        { id: 'praise_only', label: '御笔赐匾嘉勉，由地方乡绅自筹', costEnergy: 1, hint: '不耗国帑，世家豪强略悦，然书院易沦私门', style: 'secondary' },
        { id: 'decline_school', label: '军国多事，暂缓兴学之请', costEnergy: 0, hint: '省银省力，文臣微感失望', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'fund_school') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.28);
        if (tier === 'great') {
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 7, 0, 100);
          state.factions.shijia.favor = clamp(state.factions.shijia.favor + 5, 0, 100);
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale + 6, 5, 100);
            c.security = clamp(c.security + 5, 10, 100);
          });
          return { tier, note: `【上佳】官刻典籍广布、书院教化大兴，${state.daos[daoId].name}民风淳厚、治安民心俱升！` };
        }
        if (tier === 'bad') {
          state.factions.shijia.eventModifier += 6;
          return { tier, note: `【受挫】修学银两多入地方门阀私囊，书院反成世家结党讲席！` };
        }
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 3, 0, 100);
        adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale + 2, 5, 100); });
        return { tier, note: `【平妥】书院修葺落成，当地文风小振。` };
      }
      if (choiceId === 'praise_only') {
        state.factions.shijia.favor = clamp(state.factions.shijia.favor + 4, 0, 100);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 3, 0, 100);
        state.factions.shijia.eventModifier += 4;
        return { tier: 'mixed', note: `【平妥】赐匾不费国库，然乡绅把持书院渐成清议羽翼。` };
      }
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 3, 0, 100);
      return { tier: 'mixed', note: `【平妥】暂缓兴学以保军费，文臣略有微词。` };
    },
  },
  {
    id: 'border_supply_convoy',
    category: '军务',
    urgent: true,
    officeId: 'hubu',
    fallbackSender: '户部转运司急递',
    fallbackOffice: '边道转运司',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender) => {
      const targetDao = state.daos.shuofang.grainStock <= state.daos.hanning.grainStock ? 'shuofang' : 'hanning';
      return {
        title: `${state.daos[targetDao].name}边军粮草转运告急折`,
        body: `臣${sender?.name ?? '户部转运司'}急奏：${state.daos[targetDao].name}山路泥泞、脚夫逃散，今季运往边城之军粮滞留中途。若不速予加急补运，恐误边军口粮、激起文武互劾。`,
        choices: [
          { id: 'merchant_relay', label: '发“开中盐引”募商运粮直抵边仓', costEnergy: 1, costSilver: 36000, hint: '若商运顺遂可大充边仓并省国粮，防奸商掺沙克扣', style: 'primary' },
          { id: 'official_escort', label: '调国家仓廪十六万石官兵押运补边', costEnergy: 1, hint: '稳充边道粮仓，直耗中枢仓廪', style: 'secondary' },
          { id: 'force_local', label: '严令本道安抚使限期自筹补齐', costEnergy: 1, hint: '省中枢粮银，但易激化本道文武矛盾或苛派百姓', style: 'danger' },
        ],
      };
    },
    resolve: (state, rng, choiceId, _daoId, minister) => {
      const dao = state.daos.shuofang.grainStock <= state.daos.hanning.grainStock ? state.daos.shuofang : state.daos.hanning;
      if (choiceId === 'merchant_relay') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.34);
        if (tier === 'great') {
          dao.grainStock += 12000;
          dao.armyMorale = clamp(dao.armyMorale + 6, 10, 100);
          return { tier, note: `【上佳】开中盐引招来商队昼夜驰运，${dao.name}边仓骤增二十四万石，三军欢腾！` };
        }
        if (tier === 'bad') {
          dao.grainStock += 1500;
          dao.armyMorale = clamp(dao.armyMorale - 7, 10, 100);
          return { tier, note: `【受挫】奸商以秕谷掺沙充数，边军哗然、士气受挫！` };
        }
        dao.grainStock += 5500;
        return { tier, note: `【平妥】商队运到十一万石，勉强接济边军月粮。` };
      }
      if (choiceId === 'official_escort') {
        if (state.grain < 160000) {
          dao.armyMorale = clamp(dao.armyMorale - 6, 10, 100);
          return { tier: 'bad', note: `【受挫】中枢仓廪不足十六万石，无米可发，边军士气下滑！` };
        }
        state.grain -= 160000;
        dao.grainStock += 9000;
        dao.armyMorale = clamp(dao.armyMorale + 3, 10, 100);
        return { tier: 'mixed', note: `【平妥】官兵押运十六万石安抵${dao.name}，边仓无虞。` };
      }
      dao.grainStock += 4000;
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
      adjustDaoCounties(state, dao.id, (c) => { c.morale = clamp(c.morale - 6, 5, 100); });
      return { tier: 'bad', note: `【受挫】本道强行摊派筹粮，边仓略补却重伤当地民心！` };
    },
  },
  {
    id: 'tax_remission_plea',
    category: '灾异',
    officeId: 'zhongshuling',
    fallbackSender: '中书令',
    fallbackOffice: '中书省',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}薄收请蠲免今岁三成夏秋税折`,
      body: `臣${sender?.name ?? '中书令'}代拟旨意奏闻：${state.daos[daoId].name}今季晴雨失时，虽未成大灾而收成减薄。地方父老联名乞恩，愿减免本道三成赋税以休养生息。`,
      choices: [
        { id: 'grant_remission', label: '准免三成赋税，发榜晓谕休养民力', costEnergy: 1, costSilver: 52000, hint: '大得民心与清誉，直损当季国库进项', style: 'primary' },
        { id: 'defer_tax', label: '不免正额，改行分期缓征', costEnergy: 1, hint: '折中顾全国库与百姓，成败视吏治清浊', style: 'secondary' },
        { id: 'collect_full', label: '边用浩繁，仍须照额全征', costEnergy: 0, hint: '保全赋税，民心受挫且流民暗生', style: 'danger' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'grant_remission') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.28);
        if (tier === 'great') {
          adjustDaoCounties(state, daoId, (c) => {
            c.morale = clamp(c.morale + 9, 5, 100);
            c.refugees = Math.max(0, Math.round(c.refugees * 0.65));
            if (!c.isFrontierFort) c.taxBase = Math.round(c.taxBase * 1.03);
          });
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 6);
          return { tier, note: `【上佳】蠲免实惠直达农户，${state.daos[daoId].name}欢声如雷、来年耕作更盛！` };
        }
        if (tier === 'bad') {
          adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale + 1, 5, 100); });
          return { tier, note: `【受挫】蠲免恩旨竟被豪绅中饱截留，国库折银而百姓未沾实惠！` };
        }
        adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale + 5, 5, 100); });
        return { tier, note: `【平妥】减免三成税负，本道民心稳步回升。` };
      }
      if (choiceId === 'defer_tax') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.19, 0.34);
        if (tier === 'great') {
          state.treasury += 36000;
          adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale + 4, 5, 100); });
          return { tier, note: `【上佳】缓征有序、百姓感德，主动提前完纳者反超预期！` };
        }
        if (tier === 'bad') {
          adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 4, 5, 100); });
          return { tier, note: `【受挫】催科胥吏借缓征索贿加息，乡民苦不堪言！` };
        }
        return { tier, note: `【平妥】缓征施行平稳，官民相安无事。` };
      }
      adjustDaoCounties(state, daoId, (c) => {
        c.morale = clamp(c.morale - 7, 5, 100);
        c.refugees += 40;
      });
      state.rebellionPressure = clamp(state.rebellionPressure + 6, 0, 100);
      return { tier: 'bad', note: `【受挫】薄收仍强行全征，${state.daos[daoId].name}民心受损、逃户渐起！` };
    },
  },
  {
    id: 'imperial_court_bribe',
    category: '密奏',
    officeId: 'xuncha_zhongshi',
    fallbackSender: '巡察中使',
    fallbackOffice: '紫宸殿密奏',
    defaultFaction: 'eunuch',
    build: (_state, _rng, sender) => ({
      title: '密奏：外朝显宦暗纳地方孝敬冰敬炭敬',
      body: `密折直达御前：${sender?.name ?? '巡察中使'}探得京中多位堂官每逢岁节暗收州府“冰敬炭敬”，虽未见公开卖官，然官场风气日渐奢靡。陛下欲严办立威，抑或敲打警诫？`,
      choices: [
        { id: 'strict_purge', label: '敕三法司顺藤摸瓜严查追赃', costEnergy: 1, hint: '若办成可获巨额罚银并肃吏治，然易致百官人人自危', style: 'danger' },
        { id: 'warning_edict', label: '降密旨严加敲打，责令暗退陋规', costEnergy: 1, hint: '温和整顿，不伤朝堂和气', style: 'primary' },
        { id: 'tolerate_custom', label: '水至清则无鱼，姑且留中不发', costEnergy: 0, hint: '百官安枕，然贪腐与隐田风气暗涨', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'strict_purge') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.36);
        if (tier === 'great') {
          state.treasury += 192000;
          state.legacy.corruptionCasesHandled += 1;
          Object.values(state.officials).forEach((o) => {
            if (o.status === 'active') o.corruption = clamp(o.corruption - 6, 5, 100);
          });
          return { tier, note: `【上佳】雷霆肃贪追赃十九万二千两，百官悚然敛迹、吏治为之一清！`, chronicle: `肃清京朝冰炭陋规，追赃十九万二千两，官风一新。`, notable: true };
        }
        if (tier === 'bad') {
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 8, 0, 100);
          state.factions.shijia.favor = clamp(state.factions.shijia.favor - 8, 0, 100);
          Object.values(state.officials).forEach((o) => {
            if (o.status === 'active') o.loyalty = clamp(o.loyalty - 4, 0, 100);
          });
          return { tier, note: `【受挫】牵连过广引发外朝消极怠政，百官忠诚普跌！` };
        }
        state.treasury += 64000;
        state.factions.shijia.favor = clamp(state.factions.shijia.favor - 4, 0, 100);
        return { tier, note: `【平妥】仅惩数名小官罚银六万四千两，大员多托病避锋。` };
      }
      if (choiceId === 'warning_edict') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.3);
        if (tier === 'great') {
          state.treasury += 80000;
          Object.values(state.officials).forEach((o) => {
            if (o.status === 'active') o.corruption = clamp(o.corruption - 4, 5, 100);
          });
          return { tier, note: `【上佳】诸臣惶恐纷纷自陈缴银八万两充边饷，风纪悄然转肃！` };
        }
        return { tier: 'mixed', note: `【平妥】京官口头谢罪暂收敛半季，陋规根基未除。` };
      }
      Object.values(state.officials).forEach((o) => {
        if (o.status === 'active') o.corruption = clamp(o.corruption + 3, 5, 100);
      });
      return { tier: 'bad', note: `【受挫】姑息陋规助长奢风，朝臣贪腐暗值悄然抬升。` };
    },
  },
  {
    id: 'iron_mine_discovery',
    category: '政事',
    officeId: 'gongbu',
    fallbackSender: '工部虞衡司',
    fallbackOffice: '尚书省工部',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}深山勘得铁矿银苗请开折`,
      body: `臣${sender?.name ?? '工部'}喜奏：${state.daos[daoId].name}深山勘探得富铁矿脉兼夹银苗。若设官矿开采可助军械财源，然矿徒聚众素易滋事，亦须防矿监扰民。`,
      choices: [
        { id: 'state_mine', label: '拨银六万两设官矿，严律开冶', costEnergy: 1, costSilver: 60000, hint: '或致大丰得巨银精铁，防矿洞塌陷或矿徒哗变', style: 'primary' },
        { id: 'merchant_mine', label: '准民商领照合办，官收三成矿税', costEnergy: 1, hint: '稳妥省本，豪强获利而国库收常税', style: 'secondary' },
        { id: 'seal_mine', label: '恐聚矿徒生乱，敕令封山禁采', costEnergy: 0, hint: '杜绝治安隐患，错失矿利', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'state_mine') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.34);
        if (tier === 'great') {
          state.treasury += 240000;
          state.daos[daoId].fortification = clamp(state.daos[daoId].fortification + 6, 15, 100);
          return { tier, note: `【上佳】富矿大开日进斗金，得矿银二十四万两并铸精甲固边！`, chronicle: `${state.daos[daoId].name}官矿大兴，财源与甲仗俱丰。`, notable: true };
        }
        if (tier === 'bad') {
          state.rebellionPressure = clamp(state.rebellionPressure + 8, 0, 100);
          adjustDaoCounties(state, daoId, (c) => { c.security = clamp(c.security - 8, 10, 100); });
          return { tier, note: `【受挫】矿洞渗水塌陷又遭矿官盘剥，数千矿徒聚众闹事！` };
        }
        state.treasury += 72000;
        return { tier, note: `【平妥】矿脉产量平平，仅勉强收回开矿本钱略余微利。` };
      }
      if (choiceId === 'merchant_mine') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.19, 0.3);
        state.factions.haoqiang.favor = clamp(state.factions.haoqiang.favor + 5, 0, 100);
        if (tier === 'great') {
          state.treasury += 130000;
          return { tier, note: `【上佳】官督商办运转高效，岁收矿税十三万两！` };
        }
        state.treasury += 48000;
        state.factions.haoqiang.eventModifier += 4;
        return { tier: 'mixed', note: `【平妥】得矿税四万八千两，矿山实权多归地方豪强。` };
      }
      adjustDaoCounties(state, daoId, (c) => { c.security = clamp(c.security + 3, 10, 100); });
      return { tier: 'mixed', note: `【平妥】封山禁采保得一方清静，国库未得矿利。` };
    },
  },
  {
    id: 'border_skirmish_alert',
    category: '军务',
    urgent: true,
    officeId: 'bingbu',
    fallbackSender: '边镇游击急递',
    fallbackOffice: '枢密院急递',
    defaultFaction: 'xungui',
    build: (state, _rng, sender) => {
      const enemy = state.frontiers.beidi.pressure >= state.frontiers.xirong.pressure ? 'beidi' : 'xirong';
      const daoName = enemy === 'beidi' ? '朔方道' : '瀚宁道';
      const enemyName = enemy === 'beidi' ? '北狄轻骑' : '西戎游骑';
      return {
        title: `${daoName}边墙突遭${enemyName}叩关袭扰急折`,
        body: `臣${sender?.name ?? '兵部'}火速呈报：${enemyName}数千人趁夜袭扰${daoName}外堡，劫掠屯民牲畜。前线主将请示：是即刻出关反击扬威，抑或凭城坚壁清野？`,
        choices: [
          { id: 'counter_strike', label: '敕前线骑兵出关夜袭反击', costEnergy: 1, costSilver: 30000, hint: '或成大胜重创敌骑降威胁，亦恐中伏折兵损士气', style: 'primary' },
          { id: 'hold_walls', label: '严守边墙坚壁清野，待其粮尽自退', costEnergy: 1, hint: '稳保兵力无大失，外堡屯民微受惊扰', style: 'secondary' },
          { id: 'reinforce_gold', label: '急拨赏银六万两犒师固防', costEnergy: 1, costSilver: 60000, hint: '立提边军士气与城防，耗银颇巨', style: 'secondary' },
        ],
      };
    },
    resolve: (state, rng, choiceId, _daoId, minister) => {
      const enemy = state.frontiers.beidi.pressure >= state.frontiers.xirong.pressure ? 'beidi' : 'xirong';
      const dao = enemy === 'beidi' ? state.daos.shuofang : state.daos.hanning;
      const frontier = state.frontiers[enemy];
      if (choiceId === 'counter_strike') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.21, 0.35);
        if (tier === 'great') {
          frontier.pressure = Math.max(0, frontier.pressure - 24);
          dao.armyMorale = clamp(dao.armyMorale + 8, 10, 100);
          state.treasury += 64000;
          state.legacy.battlesWon += 1;
          return { tier, note: `【上佳】我军铁骑雪夜奇袭大破敌营，斩获甚众，${frontier.name}锐气受挫！`, chronicle: `${dao.name}边军夜袭破${frontier.name}游骑，大获全胜。`, notable: true };
        }
        if (tier === 'bad') {
          dao.troops = Math.max(15000, dao.troops - 2800);
          dao.armyMorale = clamp(dao.armyMorale - 10, 10, 100);
          frontier.pressure = clamp(frontier.pressure + 14, 0, 100);
          return { tier, note: `【受挫】追击过深误入敌军口袋阵，折损精锐二千八百，边患更炽！` };
        }
        frontier.pressure = Math.max(0, frontier.pressure - 8);
        dao.troops = Math.max(15000, dao.troops - 700);
        return { tier, note: `【平妥】击退袭扰敌骑，双方互有伤亡。` };
      }
      if (choiceId === 'hold_walls') {
        dao.fortification = clamp(dao.fortification - 2, 15, 100);
        frontier.pressure = clamp(frontier.pressure + 4, 0, 100);
        return { tier: 'mixed', note: `【平妥】凭城固守保全主力，敌骑掠边三日后自退。` };
      }
      dao.armyMorale = clamp(dao.armyMorale + 7, 10, 100);
      dao.fortification = clamp(dao.fortification + 6, 15, 100);
      frontier.pressure = Math.max(0, frontier.pressure - 10);
      return { tier: 'mixed', note: `【平妥】重赏之下三军用命，敌骑见我防备森严不敢久留。` };
    },
  },
  {
    id: 'shizhong_veto_reform',
    category: '政事',
    officeId: 'shizhong',
    fallbackSender: '门下侍中',
    fallbackOffice: '门下省',
    defaultFaction: 'shijia',
    build: (state, _rng, sender) => {
      const topic = pickShizhongVetoTopic(state);
      // 侍中为心腹近臣时拱卫圣意，不行封驳
      const protect = !sender?.confidant && (sender?.faction ?? 'shijia') === 'shijia';
      const name = sender?.name ?? '门下侍中';
      return {
        title: `${protect ? '门下省封驳' : '门下省请行'}${topic.dept}${topic.edict}诏书折`,
        body: protect
          ? `臣${name}谨奏：${topic.dept}拟议${topic.edict}，中书已草诏。${topic.protectReason}，谨依职掌涂归封驳，伏候圣裁。`
          : `臣${name}谨奏：${topic.dept}拟议${topic.edict}，中书已草诏。${topic.curtailReason}，谨依职掌请允所议，伏候圣裁。`,
        choices: [
          { id: 'negotiate_shizhong', label: `召侍中与${topic.dept}御前廷议，折中办理`, costEnergy: 1, hint: `若圣辩折服众臣可温和${topic.effectWord}且不违制`, style: 'primary' },
          { id: 'bypass_edict', label: '绕过门下省，径经入内内侍省发中旨施行', costEnergy: 1, hint: '成效更著，世家清流怨望、宦官扩权；事若受挫方留违制史笔', style: 'danger', requiresEdictBypass: true },
          protect
            ? { id: 'accept_veto', label: '准门下省封驳，收回成命', costEnergy: 0, hint: '维护三省礼法，世家感德而旧制照旧', style: 'secondary' }
            : { id: 'accept_veto', label: '准门下省所请，着即施行', costEnergy: 0, hint: `依门下所议${topic.effectWord}，清流称是而世家怨望`, style: 'secondary' },
        ],
      };
    },
    resolve: (state, rng, choiceId, _daoId, minister) => {
      const topic = pickShizhongVetoTopic(state);
      const protect = !minister?.confidant && (minister?.faction ?? 'shijia') === 'shijia';
      if (choiceId === 'negotiate_shizhong') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.21, 0.32);
        if (tier === 'great') {
          topic.apply(state, 0.8);
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 5, 0, 100);
          return { tier, note: `【上佳】御前折冲定下章程，合乎三省礼法又${topic.effectWord}！`, chronicle: `御前廷议定「${topic.edict}」，不违三省旧章而国计受益。`, notable: true };
        }
        if (tier === 'bad') {
          state.factions.shijia.favor = clamp(state.factions.shijia.favor - 6, 0, 100);
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
          return { tier, note: `【受挫】廷议演成党争互骂不欢而散，新法搁浅且两派俱怨！` };
        }
        topic.apply(state, 0.4);
        return { tier, note: `【平妥】勉强议定小幅更张，${topic.effectWord}成效甚微。` };
      }
      if (choiceId === 'bypass_edict') {
        topic.apply(state, 1.4);
        return { tier: 'mixed', note: `【平妥】中旨强推虽${topic.effectWord}成效更著，然绕过门下省留违制重笔、内侍势涨。` };
      }
      if (protect) {
        state.factions.shijia.favor = clamp(state.factions.shijia.favor + 6, 0, 100);
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
        return { tier: 'mixed', note: `【平妥】尊重门下封驳之权，朝堂礼法稳固，${topic.dept}叹息而退。` };
      }
      topic.apply(state, 1);
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 5, 0, 100);
      state.factions.shijia.favor = clamp(state.factions.shijia.favor - 5, 0, 100);
      return { tier: 'mixed', note: `【平妥】准门下所请施行，${topic.effectWord}，清流称是而世家怨望。` };
    },
  },
  {
    id: 'tax_transport_bandits',
    category: '政事',
    officeId: 'xingbu',
    fallbackSender: '户部转运司',
    fallbackOffice: '水陆转运司',
    defaultFaction: 'qingliu',
    build: (state, _rng, sender, daoId) => ({
      title: `${state.daos[daoId].name}官道响马劫掠解京税银案`,
      body: `臣${sender?.name ?? '户部转运司'}惶恐急奏：${state.daos[daoId].name}解京税银三千余两行至荒岭，突遭响马大盗劫夺，护送差役死伤十余人！请旨速派兵追剿抑或责地方赔补。`,
      choices: [
        { id: 'hunt_bandits', label: '严令本道兵马限期追剿赃银', costEnergy: 1, hint: '若剿匪得手可追回税银并大振治安，防劫匪流窜', style: 'primary' },
        { id: 'charge_prefect', label: '依律责成本道官吏分摊赔补', costEnergy: 1, hint: '稳追大半银两，然恐官吏转嫁百姓', style: 'secondary' },
        { id: 'write_off', label: '抚恤阵亡差役，核销损失以安人心', costEnergy: 0, costSilver: 16000, hint: '稳住官民，国库自承亏损', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, daoId, minister) => {
      if (choiceId === 'hunt_bandits') {
        const tier = rollCourtOutcome(rng, minister, 'military', 0.21, 0.35);
        if (tier === 'great') {
          state.treasury += 104000;
          adjustDaoCounties(state, daoId, (c) => { c.security = clamp(c.security + 9, 10, 100); });
          return { tier, note: `【上佳】官兵连锅端掉匪巢，不仅追回全额税银更缴匪赃，净入十万四千两！` };
        }
        if (tier === 'bad') {
          chargeTreasury(state, 52000);
          adjustDaoCounties(state, daoId, (c) => { c.security = clamp(c.security - 7, 10, 100); });
          state.rebellionPressure = clamp(state.rebellionPressure + 5, 0, 100);
          return { tier, note: `【受挫】匪徒深谙山径遁入他州，税银无踪且沿途盗风更炽！` };
        }
        chargeTreasury(state, 20000);
        return { tier, note: `【平妥】仅追回大半税银，尚亏二万两，余匪未绝。` };
      }
      if (choiceId === 'charge_prefect') {
        adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale - 5, 5, 100); });
        return { tier: 'mixed', note: `【平妥】官吏凑齐赔款免了国库亏空，暗中加派令百姓怨叹。` };
      }
      chargeTreasury(state, 48000);
      adjustDaoCounties(state, daoId, (c) => { c.morale = clamp(c.morale + 2, 5, 100); });
      return { tier: 'mixed', note: `【平妥】朝廷自承税损并厚恤差役，地方略感圣恩。` };
    },
  },
  {
    id: 'bumper_or_drought_omen',
    category: '灾异',
    officeId: 'libu_rites',
    fallbackSender: '钦天监',
    fallbackOffice: '礼部钦天监',
    defaultFaction: 'qingliu',
    build: (_state, _rng, sender) => ({
      title: '钦天监奏报岁星异象与求言诏议',
      body: `臣${sender?.name ?? '钦天监'}谨奏：昨夜观天象见客星犯太微垣，清流御史多借机请陛下下“罪己求言诏”以通下情、宽狱讼；宦戚则谓天象偶合，宜行祈福大醮以安人心。`,
      choices: [
        { id: 'seek_advice', label: '下求言诏减刑省赋，广开言路', costEnergy: 1, costSilver: 30000, hint: '若诚意动天可升全国民心、降民变压力，清流势微涨', style: 'primary' },
        { id: 'grand_ritual', label: '于崇元庙行祈福法醮，安抚朝野', costEnergy: 1, costSilver: 44000, hint: '稳妥平息流言，耗费香火钱粮', style: 'secondary' },
        { id: 'dismiss_omen', label: '申明“天变不足畏”，斥去附会之谈', costEnergy: 0, hint: '省银省力，然言官颇有微词', style: 'secondary' },
      ],
    }),
    resolve: (state, rng, choiceId, _daoId, minister) => {
      if (choiceId === 'seek_advice') {
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.22, 0.3);
        if (tier === 'great') {
          adjustAllCivilCounties(state, (c) => { c.morale = clamp(c.morale + 4, 5, 100); });
          state.rebellionPressure = Math.max(0, state.rebellionPressure - 7);
          state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 6, 0, 100);
          return { tier, note: `【上佳】求言诏大得海内人心，冤狱平反、民变之气顿消！` };
        }
        if (tier === 'bad') {
          state.factions.qingliu.eventModifier += 9;
          state.factions.xungui.favor = clamp(state.factions.xungui.favor - 5, 0, 100);
          return { tier, note: `【受挫】言官借求言诏大举攻讦异己，朝堂党争陡然升温！` };
        }
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor + 4, 0, 100);
        return { tier, note: `【平妥】广开言路颇获虚名，然多为陈词滥调，实效平平。` };
      }
      if (choiceId === 'grand_ritual') {
        state.rebellionPressure = Math.max(0, state.rebellionPressure - 3);
        return { tier: 'mixed', note: `【平妥】法醮仪典庄严，京师谣言渐止。` };
      }
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 4, 0, 100);
      return { tier: 'mixed', note: `【平妥】不惑天变之语颇具胆识，清流略显不满。` };
    },
  },
  {
    // 监军督公定期密折：由 generateJianjunPeriodicReport 按季调度，不进随机池
    id: 'jianjun_periodic_report',
    category: '密奏',
    officeId: 'jianjun_dugong',
    fallbackSender: '监军督公',
    fallbackOffice: '监军督公行辕',
    defaultFaction: 'eunuch',
    periodicOnly: true,
    build: (state, _rng, sender) => {
      // 定性档：不出示精确数值
      const fs = Object.values(state.frontiers);
      const worst = [...fs].sort((a, b) => (b.threatLevel - a.threatLevel) || (b.pressure - a.pressure))[0];
      const threatWord = worst?.threatLabels?.[worst.threatLevel - 1] ?? '平静';
      const pressureWord = (worst?.pressure ?? 0) >= 60 ? '烽燧频传' : (worst?.pressure ?? 0) >= 35 ? '时有龃龉' : '边尘不惊';
      const war = (state.campaigns ?? []).length > 0;
      const xungui = state.factions.xungui?.favor ?? 50;
      const nobleWord = xungui >= 70 ? '势焰熏天、边将多出其门' : xungui >= 45 ? '稍敛锋芒、尚安本分' : '颇受裁抑、暗有怨言';
      const body =
        `臣${sender?.name ?? '监军督公'}密奏：臣奉敕监军，谨以边情与边镇勋贵之势密陈于陛下。\n` +
        `今${worst?.name ?? '北狄'}一带，边势${threatWord}，${pressureWord}${war ? '；我师见在彼处，军情胶着' : ''}。` +
        `各镇勋贵${nobleWord}。其间有无虚报军功、暗蓄私兵，臣继续察访，容后续报。`;
      return {
        title: `${worst?.name ?? '北狄'}边情与边镇勋贵密折`,
        body,
        choices: [
          { id: 'reward_frontier', label: '温旨慰勉边将，量加赏赉以固军心', costEnergy: 1, hint: '边军士气与勋贵好感小升，国库微耗；边患不因此缓', style: 'primary' },
          { id: 'probe_nobles', label: '命密探暗核边镇勋贵部曲与军功', costEnergy: 1, hint: '或查出隐情削弱勋贵，亦可能打草惊蛇', style: 'secondary' },
          { id: 'file_only', label: '留中不发，密折存档以观后效', costEnergy: 0, hint: '边情与勋贵势态照旧', style: 'secondary' },
        ],
      };
    },
    resolve: (state, rng, choiceId, _daoId, minister) => {
      const frontier = Object.values(state.frontiers).sort((a, b) => (b.threatLevel - a.threatLevel) || (b.pressure - a.pressure))[0];
      const profile = supervisorProfile(state);
      const crisis = hasBorderCrisis(state);
      // 成效贴合当前边情与督公操守：边情吃紧时慰勉更得军心、暗核更易得实；清正督公得实、贪鄙者克扣或走漏
      const contextAdj = profile.counterIntelAdj + (crisis ? 0.03 : -0.02);
      if (choiceId === 'reward_frontier') {
        const tier = rollCourtOutcome(rng, minister, 'balanced', 0.2, 0.3, contextAdj);
        if (profile.quality === 'corrupt') {
          state.factions.xungui.favor = clamp(state.factions.xungui.favor + (tier === 'great' ? 3 : 1), 0, 100);
          Object.values(state.daos).filter((d) => d.isFrontier).forEach((d) => { d.armyMorale = clamp(d.armyMorale + 1, 10, 100); });
          state.treasury = Math.max(0, state.treasury - (tier === 'bad' ? 1400 : 1000));
          return { tier, note: tier === 'bad'
            ? '【受挫】赏银经贪鄙督公之手多被克扣，边军怨望，勋贵虽受虚惠而军心不附，徒耗国库。'
            : '【平妥】温旨虽下，然经手者中饱，边军所得无几，士气仅略得安抚，国库虚耗。' };
        }
        state.factions.xungui.favor = clamp(state.factions.xungui.favor + (tier === 'great' ? 8 : 4), 0, 100);
        Object.values(state.daos).filter((d) => d.isFrontier).forEach((d) => {
          d.armyMorale = clamp(d.armyMorale + (tier === 'great' ? 5 : 2) + (crisis ? 1 : 0), 10, 100);
        });
        state.treasury = Math.max(0, state.treasury - (tier === 'bad' ? 1200 : 800));
        return { tier, note: tier === 'great'
          ? `【上佳】${crisis ? '边情正急，' : ''}温旨慰勉大得边军之心，勋贵感恩、士气振奋，虽耗银不啻万金之利。`
          : tier === 'bad'
          ? '【受挫】赏赉偏颇反惹边将争竞，勋贵未尽服，徒耗国库。'
          : crisis
          ? '【平妥】边情吃紧之际稍加慰勉，军心赖以粗安，士气与勋贵好感略有回升。'
          : '【平妥】边尘不惊，边军稍得慰勉，士气与勋贵好感略有回升。' };
      }
      if (choiceId === 'probe_nobles') {
        // 共用监军督公真相源：清正者核勋贵更易得实、贪鄙者更易走漏（不改 rng 次数）
        const tier = rollCourtOutcome(rng, minister, 'admin', 0.2, 0.34, contextAdj);
        if (tier === 'great' && frontier) {
          frontier.pressure = Math.max(0, frontier.pressure - 10);
          state.factions.xungui.favor = clamp(state.factions.xungui.favor - 6, 0, 100);
          return { tier, note: crisis
            ? '【上佳】边情正急，密探乘隙查实边镇勋贵虚报军功之情，朝廷按问数人，军心一振而勋贵敛迹。'
            : '【上佳】密探查实边镇勋贵冒功之情，朝廷按问数人，边患稍缓而勋贵敛迹。', chronicle: '遣监军密核边镇勋贵，冒功者见黜，边政一清。', notable: true };
        }
        if (tier === 'bad') {
          state.factions.xungui.favor = clamp(state.factions.xungui.favor - 8, 0, 100);
          return { tier, note: profile.quality === 'corrupt'
            ? '【受挫】督公贪鄙，密探行踪先为边镇耳目所得，勋贵汹汹质疑朝廷，反生龃龉。'
            : '【受挫】密探走漏风声，边镇勋贵汹汹质疑朝廷，反生龃龉。' };
        }
        return { tier, note: crisis
          ? '【平妥】边务倥偬，暗核未得实据，边镇勋贵略生戒心而止。'
          : profile.quality === 'clean'
          ? '【平妥】边镇安堵，暗核未见冒功实据，督公察访详实，勋贵益知敛戢。'
          : '【平妥】边镇安堵，暗核未有实据，勋贵略生戒心而止。' };
      }
      return { tier: 'mixed', note: '【留中】密折存档御前，边情与勋贵之势暂仍旧贯。' };
    },
  },
];

/**
 * 群体态度事件的延迟连锁：
 * 由 ④清流讲学结社 / ⑧豪强承包盐井 按概率预约，到期生成专项奏折。
 * 连锁事件仍按【朝臣 / 群体态度】规则结算：只动七维指标，不加减五派好感。
 */
export const GROUP_CHAIN_TEMPLATES: CourtEventTemplate[] = [
  {
    id: 'chain_faction_school',
    category: '人事',
    periodicOnly: true,
    groupAttitude: true,
    officeId: 'yushi_zhongcheng',
    fallbackSender: '御史中丞',
    fallbackOffice: '御史台',
    defaultFaction: 'imperial',
    build: (state, _rng, _sender, daoId) => {
      const daoName = state.daos[daoId]?.name ?? '本道';
      return {
        title: `${daoName}·讲学结社渐成朋党`,
        body: `前岁许${daoName}文官讲学结社，今闻其徒党相标榜、共评朝政，渐有把持清议之势。此乃群体态度之隐患，非预设派系之争，请陛下裁处。`,
        choices: [
          { id: 'disperse', label: '申禁结社，黜其倡首', hint: '朝局小升，文官群体隔阂', style: 'primary' },
          { id: 'watch', label: '存其讲学，密察朋党', hint: '耗银侦查，朝局略稳', style: 'secondary' },
          { id: 'ignore', label: '置之不问', hint: '朝局小跌，党势渐成', style: 'secondary' },
        ],
      };
    },
    resolve: (state, rng, choiceId) => {
      const idx = ({ disperse: 0, watch: 1, ignore: 2 } as Record<string, number>)[choiceId] ?? 0;
      // 消费原事件埋下的 lecturePermitted flag——曾许讲学者，结社连锁的分量略重。
      const lecturePermitted = state.legacy.groupFlags?.lecturePermitted === true;
      const extra = lecturePermitted ? 0.5 : 0;
      const effects = [
        { metrics: { court: 1 + extra } },
        { metrics: { court: 0.5 + extra }, treasury: -800 },
        { metrics: { court: -1 - extra } },
      ];
      const notes = [
        '申禁结社、黜其倡首：朋党之势稍戢，朝局小升，文官群体多怀隔阂。',
        '存讲学而密察之：差人探访耗银，朝局略稳而隐患未除。',
        '置之不问：结社者益相标榜，朝局暗受其累。',
      ];
      const flagNote = lecturePermitted ? '前许讲学结社之议，今果见朋党之渐。' : '';
      const applied = applyGroupEffect(state, effects[idx], rng);
      return { tier: 'mixed' as OutcomeTier, note: flagNote + notes[idx] + (applied.length ? `（${applied.join('；')}）` : '') };
    },
  },
  {
    id: 'chain_salt_smuggling',
    category: '密奏',
    periodicOnly: true,
    groupAttitude: true,
    officeId: 'hubu',
    fallbackSender: '户部署官',
    fallbackOffice: '尚书省户部',
    defaultFaction: 'imperial',
    build: (state, _rng, _sender, daoId) => {
      const daoName = state.daos[daoId]?.name ?? '本道';
      return {
        title: `${daoName}·盐井私售案发`,
        body: `前岁准豪强承包${daoName}官盐井，今查其私售偷税、账目不清，盐课隐漏。此系财用与吏治之隐患，非五派系之争，请陛下裁处。`,
        choices: [
          { id: 'investigate', label: '彻查追税，按律问罪', hint: '吏治小升、追回银两', style: 'primary' },
          { id: 'fine', label: '罚银了事，不追同党', hint: '财用小升、吏治下跌', style: 'secondary' },
          { id: 'revoke', label: '收回官营，永禁承包', hint: '吏治小升、财用小跌', style: 'secondary' },
        ],
      };
    },
    resolve: (state, rng, choiceId) => {
      const idx = ({ investigate: 0, fine: 1, revoke: 2 } as Record<string, number>)[choiceId] ?? 0;
      // 消费原事件埋下的 saltContracted flag——曾准豪强承包者，盐课连锁的分量略重。
      const saltContracted = state.legacy.groupFlags?.saltContracted === true;
      const extra = saltContracted ? 0.5 : 0;
      const effects = [
        { metrics: { lizhi: 1 + extra, caizheng: 0.5 }, treasury: 900 },
        { metrics: { caizheng: 0.5 + extra, lizhi: -1 }, treasury: 1200 },
        { metrics: { lizhi: 1 + extra, caizheng: -1 }, treasury: -500 },
      ];
      const notes = [
        '彻查追税：隐漏盐课追回入库，官吏玩法者伏罪，吏治稍肃。',
        '罚银了事：国库得银，然私售同党未究，吏治为之稍弛。',
        '收回官营：私盐乱象杜绝、吏治稍清，国库短少一笔。',
      ];
      const flagNote = saltContracted ? '前准豪强承包官盐之议，今果见私售偷税之弊。' : '';
      const applied = applyGroupEffect(state, effects[idx], rng);
      return { tier: 'mixed' as OutcomeTier, note: flagNote + notes[idx] + (applied.length ? `（${applied.join('；')}）` : '') };
    },
  },
];

/** 是否有边情：任一敌国威胁≥3、压力≥60，或本季有战事 */
function hasBorderCrisis(state: GameState): boolean {
  const threat = Object.values(state.frontiers).some((f) => f.threatLevel >= 3 || f.pressure >= 60);
  const atWar = (state.campaigns ?? []).length > 0;
  return threat || atWar;
}

/**
 * 监军督公定期密折（独立于随机事件池）：
 * 有边情：隔季一封（距上次至少两季）；无边情：距上次至少三季一封，冷却期内不连投。
 * 内容用定性档，不出示精确数值；陈边情与边境勋贵势力，成效贴合当前边情与督公操守。
 */
export function generateJianjunPeriodicReport(state: GameState, rng: SeededRng): Memorial | null {
  const tpl = COURT_EVENT_TEMPLATES.find((t) => t.id === 'jianjun_periodic_report');
  if (!tpl) return null;
  const crisis = hasBorderCrisis(state);
  const last = state.lastJianjunReportTurn ?? -99;
  const due = state.turn - last >= (crisis ? 2 : 3);
  if (!due) return null;
  // 已有未批的同模板密折则不重复投送
  if (state.memorials.some((m) => !m.resolved && m.eventTemplateId === tpl.id)) return null;

  const holderId = state.centralOffices[tpl.officeId]?.holderId;
  const sender = holderId ? state.officials[holderId] : undefined;
  const worstDao = Object.values(state.daos).find((d) => d.isFrontier)?.id ?? 'jingji';
  const built = tpl.build(state, rng, sender, worstDao);
  state.lastJianjunReportTurn = state.turn;

  let body = built.body;
  if (sender?.personality) {
    body += eventPersonalitySpeech(sender, built.title, built.body).line;
  }
  return {
    id: `mem_evt_${state.turn}_${tpl.id}`,
    turn: state.turn,
    kind: 'court_event',
    eventTemplateId: tpl.id,
    daoId: worstDao,
    title: built.title,
    senderName: sender?.name ?? tpl.fallbackSender,
    senderOffice: sender?.officeLabel ?? tpl.fallbackOffice,
    senderFaction: sender?.faction ?? tpl.defaultFaction,
    senderId: sender?.id,
    body,
    resolved: false,
    urgent: crisis,
    choices: built.choices,
  };
}

/**
 * 每季生成 1~2 份差异化朝政/边务/密奏议事折，避免空转回合，并自动避开近 12 季重复题材。
 */
/** 派系专属事件（60条）懒加载缓存，并入统一事件池 */
let _factionTemplates: CourtEventTemplate[] | null = null;
function allEventTemplates(): CourtEventTemplate[] {
  if (!_factionTemplates) _factionTemplates = buildFactionEventTemplates();
  return [...COURT_EVENT_TEMPLATES, ...GROUP_CHAIN_TEMPLATES, ..._factionTemplates, REBELLION_CRISIS_TEMPLATE, NANMAN_CRISIS_TEMPLATE];
}

export function generateSeasonalCourtEvents(
  state: GameState,
  rng: SeededRng,
  count: number
): Memorial[] {
  const recentIds = new Set(
    state.memorials
      .filter((m) => m.turn >= state.turn - 12 && m.eventTemplateId)
      .map((m) => m.eventTemplateId!)
  );
  const activeTemplateIds = new Set(
    state.memorials
      .filter((m) => !m.resolved && m.eventTemplateId)
      .map((m) => m.eventTemplateId!)
  );

  const fullPool = allEventTemplates();
  const candidates = fullPool.filter(
    (tpl) =>
      !tpl.periodicOnly &&
      !activeTemplateIds.has(tpl.id) &&
      !recentIds.has(tpl.id) &&
      (!tpl.condition || tpl.condition(state))
  );
  const pool =
    candidates.length >= count
      ? candidates
      : fullPool.filter((tpl) => !tpl.periodicOnly && !activeTemplateIds.has(tpl.id));

  const picked: CourtEventTemplate[] = [];
  const mutablePool = [...pool];
  for (let i = 0; i < count && mutablePool.length > 0; i++) {
    const idx = rng.int(0, mutablePool.length - 1);
    picked.push(mutablePool.splice(idx, 1)[0]);
  }

  const daoIds: DaoId[] = ['jingji', 'shuofang', 'hanning', 'qinglan', 'xuanhe', 'taining', 'chengping'];

  return picked.map((tpl, idx) => {
    const holderId = state.centralOffices[tpl.officeId]?.holderId;
    const sender = holderId ? state.officials[holderId] : undefined;
    const targetDaoId = rng.pick(daoIds);
    const built = tpl.build(state, rng, sender, targetDaoId);

    // 六性格差异化进言：每条事件模板都按上奏官性格追加进言（派系定立场、性格定表达）
    // 并把客观话术记入档案 conductLog（不写性格标签，供玩家自行判断）。
    let finalBody = built.body;
    if (sender && sender.personality) {
      const speech = eventPersonalitySpeech(sender, built.title, built.body);
      finalBody = built.body + speech.line;
      recordConduct(state, sender.id, '谏言', speech.conduct);
    }

    return {
      id: `mem_evt_${state.turn}_${tpl.id}_${idx}`,
      turn: state.turn,
      kind: 'court_event',
      eventTemplateId: tpl.id,
      daoId: targetDaoId,
      title: built.title,
      senderName: sender?.name ?? tpl.fallbackSender,
      senderOffice: sender?.officeLabel ?? tpl.fallbackOffice,
      senderFaction: tpl.groupAttitude ? 'imperial' : (sender?.faction ?? tpl.defaultFaction),
      senderId: sender?.id,
      body: finalBody,
      resolved: false,
      urgent: tpl.urgent,
      groupAttitude: tpl.groupAttitude,
      choices: built.choices,
    };
  });
}

/** 到季生成群体态度事件的延迟连锁奏折；生成后即从待触发队列移除 */
export function generateGroupChainMemorials(state: GameState, rng: SeededRng): Memorial[] {
  const due = (state.pendingGroupChains ?? []).filter((c) => c.dueTurn <= state.turn);
  if (due.length === 0) return [];
  state.pendingGroupChains = (state.pendingGroupChains ?? []).filter((c) => c.dueTurn > state.turn);

  return due.flatMap((chain, idx) => {
    const tpl = GROUP_CHAIN_TEMPLATES.find((t) => t.id === chain.templateId);
    if (!tpl) return [];
    const holderId = state.centralOffices[tpl.officeId]?.holderId;
    const sender = holderId ? state.officials[holderId] : undefined;
    const daoIds: DaoId[] = ['jingji', 'shuofang', 'hanning', 'qinglan', 'xuanhe', 'taining', 'chengping'];
    const daoId = rng.pick(daoIds);
    const built = tpl.build(state, rng, sender, daoId);
    let finalBody = built.body;
    if (sender?.personality) {
      const speech = eventPersonalitySpeech(sender, built.title, built.body);
      finalBody = built.body + speech.line;
      recordConduct(state, sender.id, '谏言', speech.conduct);
    }
    return [{
      id: `mem_chain_${state.turn}_${tpl.id}_${idx}`,
      turn: state.turn,
      kind: 'court_event' as const,
      eventTemplateId: tpl.id,
      daoId,
      title: built.title,
      senderName: sender?.name ?? tpl.fallbackSender,
      senderOffice: sender?.officeLabel ?? tpl.fallbackOffice,
      senderFaction: 'imperial' as const,
      senderId: sender?.id,
      body: finalBody,
      resolved: false,
      urgent: true,
      groupAttitude: true,
      choices: built.choices,
    }];
  });
}

export function resolveCourtEventMemorial(
  state: GameState,
  mem: Memorial,
  choiceId: string,
  rng: SeededRng
): { tier: OutcomeTier; chronicle?: string; notable?: boolean; category: CourtEventTemplate['category'] } | null {
  if (!mem.eventTemplateId) return null;
  const tpl = allEventTemplates().find((t) => t.id === mem.eventTemplateId);
  if (!tpl) return null;

  const holderId = state.centralOffices[tpl.officeId]?.holderId;
  const minister = holderId ? state.officials[holderId] : undefined;
  const daoId = mem.daoId ?? 'jingji';

  const result = tpl.resolve(state, rng, choiceId, daoId, minister);
  mem.resolutionNote = result.note;
  mem.resolved = true;

  return {
    tier: result.tier,
    chronicle: result.chronicle,
    notable: result.notable,
    category: tpl.category,
  };
}

export function getEventSenderLabel(faction: FactionId): string {
  return FACTION_META[faction].name;
}
