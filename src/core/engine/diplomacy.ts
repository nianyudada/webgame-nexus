// ===== 《御衡》V1.2 新增：异族事件与外交系统 =====
// 第十二章：盟约值、内部主战/主和派、记仇值三项状态
// 朝贡回赐、和亲、内讧、背盟、逃人、三族专属外交事件
import {
  DiplomacyState,
  FactionId,
  FactionRelationState,
  FrontierFactionId,
  GameState,
  Memorial,
  MemorialChoice,
  RoyalMember,
} from '../types/game';
import { SeededRng } from './rng';
import { recordPersonageEvent } from './personageArchive';
import { clampP2Modifier } from './p2Modifiers';
import { nationalPolicyModifierSource } from './nationalPolicy';
import { stanceTrendModifierSource } from './factionStanceTrend';
import {
  clampedBreachChance, clampedMarketThreshold, clampedTributeQuality,
  nudgeInclination, ensureInclination, inclinationWhisper,
} from './inclination';
import { noteHostageFromMarriage } from './diplomaticRumor';
import { getQualitativeCovenant } from '../data/staticData';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const FRONTIER_NAME: Record<FrontierFactionId, string> = {
  beidi: '北狄',
  xirong: '西戎',
  nanman: '南蛮',
};

/** 统一按主战派威望反推主和派威望与当权派系，避免直接改 dovePower 后被每季演化覆盖 */
function adjustHawkPower(d: DiplomacyState, delta: number): void {
  d.hawkPower = clamp(d.hawkPower + delta, 5, 95);
  d.dovePower = clamp(100 - d.hawkPower, 5, 95);
  d.rulingFaction = d.hawkPower > 62 ? 'hawk' : d.hawkPower < 38 ? 'dove' : 'contested';
}

/** 可远嫁的未婚公主（皇女/皇妹）：已赐婚或已与边藩联姻者不再入选 */
function isMarriageablePrincess(r: RoyalMember): boolean {
  return r.alive && (r.relation === '皇女' || r.relation === '皇妹')
    && r.age >= 14 && !r.marriedFaction && !r.marriedOfficialId && !r.marriedFrontier;
}

/** 可选作和亲的未婚宗室女（远支宗室） */
function isMarriageableClanLady(r: RoyalMember): boolean {
  return r.alive && r.relation === '远支宗室' && r.gender === '女'
    && r.age >= 14 && !r.marriedFaction && !r.marriedOfficialId && !r.marriedFrontier;
}

/** 外交状态每季演化：记仇衰减、无回赐累积、派系内部消长 */
export function advanceDiplomacy(state: GameState, rng: SeededRng): void {
  (Object.keys(state.diplomacy) as FrontierFactionId[]).forEach((fid) => {
    const d = state.diplomacy[fid];
    const threat = state.frontiers[fid];
    if (!d || !threat) return;
    ensureInclination(d); // 第5项③：旧档补中性 50；关闭开关时不写字段

    // 记仇值：连续三年(12季)未受打击则逐年衰减，受挫则累积
    if (rng.chance(0.12)) d.grudge = Math.max(0, d.grudge - 1);
    if (threat.threatLevel >= 4) d.grudge = clamp(d.grudge + 2, 0, 100);

    // 盟约缓慢自然回落（无维护则逐年下滑）—— V1.2平衡：放缓，避免无解下滑
    if (rng.chance(0.09)) d.covenant = clamp(d.covenant - 1, 0, d.covenantCeiling);

    // V1.2平衡：邦交敦睦可实质慑止边患，邦交冷淡则推高压迫——外交成为有效治国工具
    if (d.covenant >= 70 && d.rulingFaction === 'dove') {
      threat.pressure = clamp(threat.pressure - 3, 0, 100);
    } else if (d.covenant < 25 && d.rulingFaction === 'hawk') {
      threat.pressure = clamp(threat.pressure + 2, 0, 100);
    }

    // 未回赐年数累积
    if (state.year % 4 === 0 && !d.yearlyTribute) {
      d.noTributeYears += 1;
      d.covenant = clamp(d.covenant - 3, 0, d.covenantCeiling);
    }
    d.yearlyTribute = false;

    // 内部派系消长：记仇高、盟约低则主战派抬头
    const hawkPressure = (100 - d.covenant) * 0.35 + d.grudge * 0.4 + (threat.threatLevel - 2) * 4;
    const delta = clamp((hawkPressure - 45) / 12, -2, 2);
    d.hawkPower = clamp(d.hawkPower + delta, 5, 95);
    d.dovePower = clamp(100 - d.hawkPower, 5, 95);
    d.rulingFaction = d.hawkPower > 62 ? 'hawk' : d.hawkPower < 38 ? 'dove' : 'contested';

    // 盟约上限永久下降的背盟判定（V1.2平衡：概率降低，且需邦交已冷）
    const shouldBreach =
      d.covenant < 25 || (d.rulingFaction === 'hawk' && d.covenant < 45) || d.noTributeYears >= 4;
    // 第5项③：亲我倾向只微调背盟基础概率，不碰威胁阈值/派系好感/皇权
    const breachChance = clamp(0.035 + clampedBreachChance(state, fid), 0.005, 0.2);
    if (shouldBreach && threat.threatLevel < 5 && rng.chance(breachChance)) {
      d.breachCount += 1;
      d.covenantCeiling = Math.max(40, d.covenantCeiling - 8); // 上限保底40，避免死亡螺旋
      // 背盟后重新定盟：盟约回升至中等、记仇转化为一次性边患而非永久崩坏
      d.covenant = Math.round(d.covenantCeiling * 0.5);
      d.noTributeYears = 0;
      d.hawkPower = clamp(d.hawkPower - 12, 5, 95); // 主战派打赢后威望部分释放
      threat.threatLevel = clamp(threat.threatLevel + 1, 1, 5) as 1 | 2 | 3 | 4 | 5;
      state.memorials.unshift({
        id: `mem_diplomacy_breach_${state.turn}_${fid}`,
        turn: state.turn,
        kind: 'court_event',
        eventTemplateId: 'diplomacy_breach_auto',
        title: `${FRONTIER_NAME[fid]}背盟边警`,
        senderName: '边关急递',
        senderOffice: '边镇急递',
        senderFaction: 'xungui',
        body:
          `${FRONTIER_NAME[fid]}盟约崩坏，边民被掠、堡寨告急。其盟约上限已永久下降十点，` +
          `此后纵使朝贡和亲，亦难回太平旧观。枢密院已呈战事入口，陛下可遣使求和、增兵反击，或放任边将自处。`,
        resolved: false,
        urgent: true,
        choices: [
          { id: 'appease', label: '遣使求和（耗银、盟约微升）', costSilver: 50000, costEnergy: 1, hint: '失体面，盟约仅回升少量' },
          { id: 'reinforce', label: '增兵反击', costEnergy: 1, hint: '边军进入攻势，胜败难料' },
          { id: 'delegate', label: '放任边将自行处置', hint: '边将野心上升，暂省事但埋隐患', style: 'danger' },
        ],
      });
      state.legacy.eunuchIsolatedCourt = state.legacy.eunuchIsolatedCourt; // no-op，维持结构稳定
      addDiplomacyChronicle(state, `${FRONTIER_NAME[fid]}背盟，边患升阶，盟约上限下降。`);
    }
  });
}

// ===== V1.3 胡虏相制：北狄西戎世仇机制 =====
export const RIVALRY_KEY = 'beidi_xirong';

/** 旧存档兼容：缺省时按初值 60 建立北狄↔西戎世仇关系 */
export function ensureFactionRelations(state: GameState): FactionRelationState {
  if (!state.factionRelations) state.factionRelations = {};
  let rel = state.factionRelations[RIVALRY_KEY];
  if (!rel) {
    rel = { a: 'beidi', b: 'xirong', rivalry: 60, cooldown: 0 };
    state.factionRelations[RIVALRY_KEY] = rel;
  }
  return rel;
}

/**
 * 每季结算族际相制：仅北狄↔西戎。
 * 一方强攻大靖（≥4阶且pressure≥65）而另一方尚安（≤3阶）时
 * 世仇方可能趁其虚出兵相攻——强攻方压力回落，双方都更忌惮大靖（防躺赢）。
 * 由 simulation 的边患演化段调用。
 */
export function resolveFactionRivalry(state: GameState, rng: SeededRng): void {
  const rel = ensureFactionRelations(state);
  if (rel.cooldown > 0) { rel.cooldown -= 1; return; }
  const bd = state.frontiers.beidi;
  const xr = state.frontiers.xirong;
  if (!bd || !xr) return;

  let strong: 'beidi' | 'xirong' | null = null;
  let weak: 'beidi' | 'xirong' | null = null;
  if (bd.threatLevel >= 4 && bd.pressure >= 65 && xr.threatLevel <= 3) {
    strong = 'beidi'; weak = 'xirong';
  } else if (xr.threatLevel >= 4 && xr.pressure >= 65 && bd.threatLevel <= 3) {
    strong = 'xirong'; weak = 'beidi';
  }
  if (!strong || !weak) return;

  const effectiveProb = Math.min(0.9, 0.4 + (rel.rivalry - 50) * 0.005);
  if (!rng.chance(effectiveProb)) return;

  // 强攻方压力回落，介入方坐大
  state.frontiers[strong].pressure = clamp(state.frontiers[strong].pressure - 28, 0, 100);
  state.frontiers[weak].pressure = clamp(state.frontiers[weak].pressure + 6, 0, 100);
  // 双方都更敌视大靖（防"坐收渔利"躺赢）
  for (const fid of [strong, weak]) {
    const d = state.diplomacy[fid];
    if (!d) continue;
    d.grudge = clamp(d.grudge + 5, 0, 100);
    d.covenant = Math.max(0, d.covenant - 3);
    d.hawkPower = clamp(d.hawkPower + 5, 5, 95);
    d.dovePower = clamp(100 - d.hawkPower, 5, 95);
    d.rulingFaction = d.hawkPower > 62 ? 'hawk' : d.hawkPower < 38 ? 'dove' : 'contested';
  }
  rel.cooldown = 6;
  rel.rivalry = Math.max(30, rel.rivalry - 10);
  addDiplomacyChronicle(
    state,
    `${FRONTIER_NAME[strong]}连年南侵势盛，${FRONTIER_NAME[weak]}忌其坐大，趁虚出兵相攻；${FRONTIER_NAME[strong]}攻势为之稍挫。`
  );
}

/**
 * 玩家离间：耗银抬升北狄↔西戎世仇，成本低成功率低、成本高成功率高。
 * 推荐值随国力与目标强度浮动、无封顶；玩家可在推荐值 50%~200% 间自定。
 */
export function getDiscordRecommendation(state: GameState): number {
  const strongest = Math.max(state.frontiers.beidi.threatLevel, state.frontiers.xirong.threatLevel);
  const base = Math.max(2000, Math.round(state.treasury * 0.1)); // 国力挂钩，下限2000，无封顶
  return Math.round(base * (1 + (strongest - 2) * 0.15)); // 目标越强越贵
}

export function sowDiscord(state: GameState, spendSilver: number, rng: SeededRng): string {
  const rel = ensureFactionRelations(state);
  if (rel.lastDiscordTurn !== undefined && state.turn - rel.lastDiscordTurn < 12) {
    const wait = rel.lastDiscordTurn + 12 - state.turn;
    return `离间之使方还，需再候 ${wait} 季方可复遣。`;
  }
  const rec = getDiscordRecommendation(state);
  const min = Math.round(rec * 0.5);
  const max = Math.round(rec * 2);
  if (spendSilver < min || spendSilver > max) {
    return `所拟银数须在推荐值五成至两倍之间（${min} ~ ${max} 两）。`;
  }
  if (state.treasury < spendSilver) {
    return `国库现银不足（现余 ${state.treasury} 两），无法如数拨付。`;
  }

  const ratio = spendSilver / rec; // 0.5 ~ 2
  const chance = clamp(0.4 + (ratio - 1) * 0.22 + (rel.rivalry - 50) * 0.005, 0.1, 0.9);
  state.treasury -= spendSilver;
  rel.lastDiscordTurn = state.turn;

  if (!rng.chance(chance)) {
    for (const fid of ['beidi', 'xirong'] as const) {
      const d = state.diplomacy[fid];
      if (d) d.grudge = clamp(d.grudge + 2, 0, 100);
    }
    addDiplomacyChronicle(state, `遣使离间北狄西戎，机事不密，二虏俱怨，宿怨稍增。`);
    return `离间未成，机事不密，事泄，二虏宿怨反增。`;
  }

  const gain = Math.round(8 + (ratio - 0.5) * (10 / 1.5)); // 投入越高世仇提升越多（+8~+18）
  rel.rivalry = clamp(rel.rivalry + gain, 0, 100);
  // 第5项③：离间成功使二虏俱怨，亲我倾向略降（失败分支不动，视为机事未泄）
  nudgeInclination(state, 'beidi', -4);
  nudgeInclination(state, 'xirong', -4);
  addDiplomacyChronicle(state, `遣使重金离间北狄西戎，二虏世仇愈深，相攻之机渐近。`);
  return `离间成功！二虏世仇愈深，相攻更易触发。`;
}

/**
 * V1.2 常设收入三：边境互市。
 * 需邦交不为敌意（盟约 >= 35）且威胁 <= 4 阶方可开设；开设后逐季抽税
 * 期间该族主和派得势、压力回落；背盟或威胁过 4 阶则自动中断。
 */
export function openFrontierMarket(state: GameState, fid: FrontierFactionId): string {
  const d = state.diplomacy[fid];
  const f = state.frontiers[fid];
  if (!d || !f) return '该族邦交卷宗不存在。';
  if (d.market) return '该族互市已在开设中，无须重复。';
  // 第5项③：亲我倾向只微调开市门槛，不碰威胁/好感/皇权
  const threshold = 35 + clampedMarketThreshold(state, fid);
  if (d.covenant < threshold) return `邦交未洽，对方不许开市——须先以朝贡、和亲或厚赐将盟约提至 ${threshold} 以上。`;
  if (f.threatLevel >= 5) return '对方正举国南侵，边市已闭，无从开设。';
  if (state.treasury < 36000) return '开设互市须拨本钱 36,000两置市易务与榷场。';
  state.treasury -= 36000;
  const revenue = Math.round(1900 + d.covenant * 22 + (f.threatLevel <= 2 ? 700 : 0));
  d.market = { openTurn: state.turn, duration: 16, revenuePerSeason: revenue };
  d.hawkPower = clamp(d.hawkPower - 6, 5, 95);
  f.pressure = clamp(f.pressure - 10, 0, 100);
  // 第5项③：互市开通略增亲我倾向；走私资敌则在结算里反向扰动
  nudgeInclination(state, fid, 5);
  addDiplomacyChronicle(state, `${FRONTIER_NAME[fid]}互市开设，榷场抽税每季约 ${revenue} 两；边民得茶帛之利，刀兵暂缓。`);
  return `已开${FRONTIER_NAME[fid]}互市：每季约收银 ${revenue} 两，存续 16 季（背盟或威胁达 5 阶即中断）。`;
}

/** 互市逐季结算：在正常财政之外形成第二收入曲线 */
export function settleFrontierMarkets(state: GameState, rng: SeededRng): void {
  (Object.keys(state.diplomacy) as FrontierFactionId[]).forEach((fid) => {
    const d = state.diplomacy[fid];
    if (!d?.market) return;
    const f = state.frontiers[fid];
    const expired = state.turn - d.market.openTurn >= d.market.duration;
    const broken = d.covenant < 25 || f.threatLevel >= 5;
    if (expired || broken) {
      d.market = undefined;
      addDiplomacyChronicle(state, `${FRONTIER_NAME[fid]}互市${broken ? '因邦交破裂' : '期满'}关闭，市易务撤罢。`);
      return;
    }
    // 每季抽税入库
    let gain = d.market.revenuePerSeason;
    // 主和派当政则商旅络绎；主战派抬头则市面萧条
    if (d.rulingFaction === 'dove') gain = Math.round(gain * 1.15);
    else if (d.rulingFaction === 'hawk') gain = Math.round(gain * 0.72);
    state.treasury += gain;
    state.legacy.marketRevenueTotal = (state.legacy.marketRevenueTotal ?? 0) + gain;
    // 互市持续 dampens 边患，但有走私资敌的小概率反噬
    f.pressure = clamp(f.pressure - 3, 0, 100);
    if (rng.chance(0.05)) {
      d.grudge = clamp(d.grudge + 6, 0, 100);
      f.pressure = clamp(f.pressure + 5, 0, 100);
      // 第5项③：走私资敌使亲我倾向略降
      nudgeInclination(state, fid, -3);
      addDiplomacyChronicle(state, `${FRONTIER_NAME[fid]}互市查出走私茶铁资敌，记仇值上升。`);
    }
  });
}

/** 外交事件模板的数据驱动定义（供 generateSeasonalCourtEvents 之外独立生成） */
export interface DiplomaticEventTemplate {
  id: string;
  faction: FrontierFactionId;
  title: string;
  body: (state: GameState, d: DiplomacyState) => string;
  choices: MemorialChoice[];
  weight: number;
}

const DIPLOMATIC_TEMPLATES: DiplomaticEventTemplate[] = [
  {
    id: 'tribute',
    faction: 'beidi',
    title: '北狄遣使朝贡',
    body: (state, d) =>
      `北狄单于遣使入朝，献良马百匹、皮毛若干，请回赐金银绢帛，并求开边市。` +
      `今邦交${getQualitativeCovenant(d.covenant)}，主${d.rulingFaction === 'hawk' ? '战' : '和'}派当权。陛下可厚赐、薄赐，或拒其请。`,
    weight: 3,
    choices: [
      { id: 'generous', label: '厚赐并开边市', costSilver: 60000, costEnergy: 1, hint: '盟约大涨、主和派得势，国库消耗明显；互市带来走私资敌隐患', style: 'primary' },
      { id: 'meager', label: '薄赐回礼', costSilver: 16000, hint: '盟约微升，主战派讥其轻慢' },
      { id: 'refuse', label: '拒绝回赐、拒绝开市', hint: '盟约下降，主战派威望大涨', style: 'danger' },
    ],
  },
  {
    id: 'marriage',
    faction: 'xirong',
    title: '西戎请婚',
    body: (_state, d) =>
      `西戎盟主遣使求娶公主，愿以此结百年之好。今邦交${getQualitativeCovenant(d.covenant)}。` +
      `许真公主则盟约大涨、边境太平三至五年，然公主远嫁之安危将成为朝堂议题；许宗室女成本低，一旦识破反受其辱；拒绝则主战派鼓噪。`,
    weight: 2,
    choices: [
      { id: 'real_princess', label: '许真公主', costEnergy: 1, hint: '盟约大涨、太平数年；公主安危成为长期议题', style: 'primary' },
      { id: 'clan_lady', label: '许宗室女', hint: '成本低，识破则盟约与体面双失' },
      { id: 'deny', label: '拒绝和亲', hint: '盟约下降，若边军新败则代价极重', style: 'danger' },
    ],
  },
  {
    id: 'feud',
    faction: 'beidi',
    title: '北狄内讧',
    body: (_state, _d) =>
      `塞外来报：北狄因继承之争，主战与主和两派兵戎相见。此乃千载难逢之窗口，` +
      `无论作何选择，其边境压力皆下降一至两级。可暗助主和派求长期太平，暗助主战派令其内耗后趁虚出击，或坐观成败。`,
    weight: 2,
    choices: [
      { id: 'help_dove', label: '暗助主和派', costSilver: 40000, costEnergy: 1, hint: '主和派胜则长期太平；败则资助之事有泄漏风险', style: 'primary' },
      { id: 'help_hawk', label: '暗助主战派', costSilver: 30000, hint: '高风险高收益：其胜后清洗内部，趁虚一战可定', style: 'danger' },
      { id: 'watch', label: '坐观成败', hint: '不耗资财，然新主必以对外用兵立威' },
    ],
  },
  {
    id: 'runaway',
    faction: 'nanman',
    title: '逃人事件',
    body: (_state, _d) =>
      `边地百姓逃入南蛮溪峒，亦有峒民投奔州县。可引渡送回以安盟约，可收留增屯田赋税，亦可划界协议各让一步。`,
    weight: 2,
    choices: [
      { id: 'extradite', label: '引渡逃人', hint: '盟约小升，边境民心小降' },
      { id: 'accept', label: '收留逃人', hint: '盟约下降，得人口增赋税；若为首领亲属恐触发冲突' },
      { id: 'negotiate', label: '划界协议', hint: '不增不减，最稳之法', style: 'primary' },
    ],
  },
  {
    id: 'city_defect',
    faction: 'xirong',
    title: '西戎城邦脱离联盟',
    body: (_state, _d) =>
      `西戎一小城邦不满盟主摊派，单独遣使求归附或求互市。收其一城可分裂其盟，然盟主必来争，一城之利或换一场边战。`,
    weight: 1,
    choices: [
      { id: 'accept_city', label: '纳其归附', costEnergy: 1, hint: '分裂其盟，但盟主来争，须先算清代价', style: 'primary' },
      { id: 'refuse_city', label: '拒而不纳', hint: '避免边战，错失分化良机' },
    ],
  },
  {
    id: 'new_chanyu',
    faction: 'beidi',
    title: '北狄新单于继位',
    body: (_state, _d) =>
      `北狄老王薨逝，继位者乃年轻悍主，旧盟约一概不认，须重新定盟。新主威望未固，此时示以兵威或厚赐最易定盟，错过窗口则坐大后必先南侵。`,
    weight: 1,
    choices: [
      { id: 'show_force', label: '示以兵威', costEnergy: 1, hint: '趁其初立立威，定新盟' },
      { id: 'gift', label: '厚赐定盟', costSilver: 50000, hint: '以财换盟，稳固关系' },
      { id: 'ignore', label: '置之不理', hint: '错过窗口，来日必悔', style: 'danger' },
    ],
  },
];

/** 生成一份外交事件奏章（供每季调用） */
export function maybeGenerateDiplomaticEvent(state: GameState, rng: SeededRng): void {
  // 事件节流：每 5 季最多一次；待批议事已达4件即不再叠加，避免玩家应接不暇
  if (state.turn - (state.lastDiplomacyTurn ?? 0) < 5) return;
  if (state.memorials.filter((m) => !m.resolved).length >= 4) return;
  if (state.pendingHaremEvents.filter((e) => !e.resolved).length >= 2) return;
  if (!rng.chance(0.55)) {
    state.lastDiplomacyTurn = state.turn;
    return;
  }

  const pool = DIPLOMATIC_TEMPLATES.filter(
    (t) => !(t.id === 'marriage' && !(state.royals ?? []).some(isMarriageablePrincess))
      && !state.memorials.some((m) => !m.resolved && m.eventTemplateId === `diplomacy_${t.id}`)
  );
  if (!pool.length) return;
  const totalWeight = pool.reduce((s, t) => s + t.weight, 0);
  let roll = rng.next() * totalWeight;
  let chosen = pool[0];
  for (const t of pool) {
    roll -= t.weight;
    if (roll <= 0) { chosen = t; break; }
  }

  const d = state.diplomacy[chosen.faction];
  state.lastDiplomacyTurn = state.turn;
  state.memorials.unshift({
    id: `mem_diplomacy_${chosen.id}_${state.turn}`,
    turn: state.turn,
    kind: 'court_event',
    eventTemplateId: `diplomacy_${chosen.id}`,
    title: chosen.title,
    senderName: `${FRONTIER_NAME[chosen.faction]}使臣`,
    senderOffice: '礼部主客司',
    senderFaction: 'imperial',
    body: chosen.body(state, d),
    resolved: false,
    urgent: false,
    choices: chosen.choices,
  });
}

/** 裁决外交事件；返回叙述文本与是否改变战和格局 */
export function resolveDiplomaticEvent(
  state: GameState,
  mem: Memorial,
  choiceId: string,
  rng: SeededRng
): { note: string; chronicle?: string } {
  const templateId = mem.eventTemplateId ?? '';
  if (!templateId.startsWith('diplomacy_') && templateId !== 'diplomacy_breach_auto') {
    return { note: '' };
  }
  const fid = (Object.keys(state.diplomacy) as FrontierFactionId[]).find(
    (k) => templateId.includes(k) || FRONTIER_NAME[k] === (mem.senderName ?? '').replace('使臣', '')
  ) ?? inferFactionFromTitle(mem.title);
  const d = state.diplomacy[fid];
  const threat = state.frontiers[fid];
  if (!d || !threat) return { note: '邦交事务未明，暂缓处置。' };
  const name = FRONTIER_NAME[fid];
  const key = templateId.replace('diplomacy_', '');
  let note = '';
  let chronicle: string | undefined;

  const applyCovenant = (delta: number) => { d.covenant = clamp(d.covenant + delta, 0, d.covenantCeiling); };
  const adjustThreat = (delta: number) => {
    threat.threatLevel = clamp(threat.threatLevel + delta, 1, 5) as 1 | 2 | 3 | 4 | 5;
  };

  if (key === 'breach_auto') {
    if (choiceId === 'appease') {
      const appeaseMod = clampP2Modifier(
        'appeaseGain',
        nationalPolicyModifierSource(state, 'appeaseGain'),
        stanceTrendModifierSource(state, 'appeaseGain'),
      );
      applyCovenant(Math.max(1, Math.round(8 * (1 + appeaseMod))));
      d.grudge = Math.max(0, d.grudge - 4);
      note = '【苟安】遣使求和，盟约微升，然失体面，主战派未服。';
      chronicle = `遣使向${name}求和，暂缓边患。`;
    } else if (choiceId === 'reinforce') {
      d.grudge += 6; d.hawkPower = clamp(d.hawkPower + 3, 5, 95);
      note = '【备战】增兵反击，边军进入攻势，胜负系于枢密院调度。';
      chronicle = `命边军反击${name}入塞之敌。`;
    } else {
      const off = Object.values(state.officials).find(
        (o) => o.officeId?.includes(`${fid}:`) || o.officeId?.includes('junjing') || (o.officeId !== null && o.officeId.startsWith('dao:') && o.military > 60)
      );
      if (off) off.ambition = clamp(off.ambition + 6, 0, 100);
      // 第5项③：放任边将擅杀，对方亲我倾向下降
      nudgeInclination(state, fid, -6);
      note = '【放任】边将自行处置，野心上升，朝廷耳目不及。';
      chronicle = `放任边将自处${name}边患，将骄难制。`;
    }
    return { note, chronicle };
  }

  if (key === 'tribute') {
    if (choiceId === 'generous') {
      applyCovenant(22);
      adjustHawkPower(d, -12); // 主和派得势：压低主战派，按统一派生口径同步主和派/当权派系
      d.yearlyTribute = true;
      // 第5项③：亲我倾向只微调朝贡成色（回赐粮数），不碰盟约/好感/威胁
      state.grain += Math.round(60000 * (1 + clampedTributeQuality(state, fid)));
      nudgeInclination(state, fid, 3);
      // 厚赐并开边市：真调用开市，由其自扣开市本钱 36,000 两；已在市者不重复扣
      const marketMsg = openFrontierMarket(state, fid);
      if (d.market) {
        note = '【厚赐】盟约大涨、主和派得势，互市开通；走私资敌之隐患随之埋下。';
        chronicle = `厚赐${name}并开边市，邦交大洽。`;
      } else {
        note = `【厚赐】盟约大涨、主和派得势；然互市未开——${marketMsg}`;
        chronicle = `厚赐${name}，邦交大洽；互市未开（${marketMsg}）。`;
      }
    } else if (choiceId === 'meager') {
      applyCovenant(6); d.hawkPower = clamp(d.hawkPower + 4, 5, 95);
      note = '【薄赐】盟约微升，主战派讥其轻慢。';
    } else {
      applyCovenant(-15); d.hawkPower = clamp(d.hawkPower + 10, 5, 95); d.grudge += 5;
      note = '【拒绝】盟约下降，主战派威望大涨，来年多半有边警。';
      chronicle = `拒绝${name}朝贡回赐，边情转紧。`;
    }
  } else if (key === 'marriage') {
    if (choiceId === 'real_princess') {
      // 和亲选人扩至皇女+皇妹；只取未嫁且未与边藩联姻者，写 marriedFrontier 防止同一人反复和亲
      const princess = (state.royals ?? []).find(isMarriageablePrincess);
      if (!princess) {
        note = '【许真公主】宗室现无待嫁之公主，和亲之议只得作罢，盟约未改。';
        chronicle = `欲许真公主和亲${name}，然宗室无待嫁之女，事遂寝。`;
      } else {
        applyCovenant(28);
        princess.marriedFrontier = fid; // 已与边藩联姻标记：防重嫁
        d.marriageAlliance = { type: '真公主', memberName: princess.name, turn: state.turn, duration: 16 };
        adjustThreat(-1);
        nudgeInclination(state, fid, 12); // 第5项③：真公主和亲显著增亲我倾向
        noteHostageFromMarriage(state, fid, princess.name, '真公主'); // 第6项③：挂风闻源，不改外交数值
        note = '【许真公主】盟约大涨，边境得三至五年太平；公主远嫁之安危成为长期议题。';
        chronicle = `以${princess.name}和亲${name}，边境暂安。`;
        recordPersonageEvent(state, princess.id, `奉诏以真公主身份远嫁${name}和亲，边境暂安。`, '和亲');
      }
    } else if (choiceId === 'clan_lady') {
      applyCovenant(10);
      const clanLady = (state.royals ?? []).find(isMarriageableClanLady);
      if (clanLady) clanLady.marriedFrontier = fid; // 已与边藩联姻标记：防同一宗室女重嫁
      if (rng.chance(0.35)) {
        applyCovenant(-12);
        note = '【识破】宗室女身份被识破，盟约与体面双失，主战派借机鼓噪。';
        chronicle = `以宗室女伪作和亲${name}，被识破，辱国。`;
        if (clanLady) recordPersonageEvent(state, clanLady.id, `奉命以宗室女和亲${name}，身份被识破，有辱国体。`, '和亲');
      } else {
        nudgeInclination(state, fid, 5); // 第5项③：伪婚得成，亲我倾向小增
        noteHostageFromMarriage(state, fid, clanLady?.name ?? '宗室女', '宗室女'); // 第6项③：挂风闻源，不改外交数值
        note = '【伪婚】宗室女远嫁，盟约小涨，成本甚低。';
        if (clanLady) recordPersonageEvent(state, clanLady.id, `以宗室女身份远嫁${name}和亲，边境暂安。`, '和亲');
      }
    } else {
      applyCovenant(-14); d.hawkPower = clamp(d.hawkPower + 12, 5, 95);
      nudgeInclination(state, fid, -8); // 第5项③：拒绝和亲伤亲我倾向
      note = '【拒绝】盟约下降，主战派威望大涨。';
    }
  } else if (key === 'feud') {
    d.internalFeudTurn = state.turn;
    adjustThreat(-1);
    if (choiceId === 'help_dove') {
      applyCovenant(14); adjustHawkPower(d, -18); // 主和派得势：压低主战派并同步派生口径
      note = '【助主和】盟约长期高企，边患暂息；然资助之事有泄露风险。';
      chronicle = `暗助${name}主和派，边境压力稍缓。`;
    } else if (choiceId === 'help_hawk') {
      d.hawkPower = clamp(d.hawkPower + 20, 5, 95); d.grudge += 8;
      note = '【助主战】其上位后清洗主和派，内耗元气大伤；趁虚出击可一战而定，高风险高收益。';
      chronicle = `暗助${name}主战派，促其内耗。`;
    } else {
      note = '【坐观】不耗一钱，两派相争愈久其愈弱；然新主必以对外用兵立威。';
      chronicle = `坐观${name}内讧，不预其事。`;
    }
  } else if (key === 'runaway') {
    if (choiceId === 'extradite') {
      applyCovenant(6); state.nationalMorale = clamp(state.nationalMorale - 2, 0, 100);
      note = '【引渡】盟约小升，然边民寒心，边境民心小降。';
    } else if (choiceId === 'accept') {
      applyCovenant(-8);
      state.grain += 40000;
      if (rng.chance(0.25)) { adjustThreat(1); note = '【收留·生变】收留之人为首领亲属，直接触发小规模冲突。'; }
      else note = '【收留】得人口增屯田赋税，盟约下降。';
      chronicle = `收留${name}逃人，边情微紧。`;
    } else {
      note = '【划界】双方各让一步，不增不减，最稳之法。';
    }
  } else if (key === 'city_defect') {
    if (choiceId === 'accept_city') {
      applyCovenant(-5);
      state.legacy.territoriesExpanded += 1;
      state.legacy.territoriesAnnexed = (state.legacy.territoriesAnnexed ?? 0) + 1;
      if (rng.chance(0.5)) { adjustThreat(1); note = '【纳城】盟主来争，一城之利换来一场边战。'; }
      else note = '【纳城】成功分裂其盟，未起大战。';
      chronicle = `纳${name}叛城归附，其盟分裂。`;
    } else {
      note = '【不纳】避免边战，错失分化良机。';
    }
  } else if (key === 'new_chanyu') {
    if (choiceId === 'show_force') {
      applyCovenant(12); d.grudge += 3;
      note = '【兵威】趁新主初立示威，定下新盟。';
      chronicle = `以兵威迫${name}新单于定盟。`;
    } else if (choiceId === 'gift') {
      applyCovenant(18);
      note = '【厚赐】以财换盟，新主归附。';
    } else {
      applyCovenant(-10); d.hawkPower = clamp(d.hawkPower + 10, 5, 95);
      note = '【坐大】错过窗口，新主坐大后必先南侵。';
    }
  } else {
    applyCovenant(2);
    note = '【平】邦交事务按例处置，无大得失。';
  }

  return { note, chronicle };
}

function inferFactionFromTitle(title: string): FrontierFactionId {
  if (title.includes('西戎')) return 'xirong';
  if (title.includes('南蛮')) return 'nanman';
  if (title.includes('北狄')) return 'beidi';
  return 'beidi';
}

function addDiplomacyChronicle(state: GameState, text: string): void {
  // 与 addChronicle 同口径：新条目置顶、只留最近 180 条；外交常事不写入终局功业列表
  state.chronicle.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category: '外交',
    summary: text,
    notable: true,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/** 记录行为标签：外交相关 */
export function tagDiplomacyBehavior(state: GameState, choiceId: string): void {
  if (choiceId === 'help_hawk' || choiceId === 'reinforce') state.behaviorTags.从不兴兵 = Math.max(0, state.behaviorTags.从不兴兵 - 1);
  if (choiceId === 'watch' || choiceId === 'refuse_city' || choiceId === 'ignore') state.behaviorTags.怠于临朝 += 1;
}

/** 为枢密院界面提供外交状态摘要 */
export function getDiplomacySummary(state: GameState, fid: FrontierFactionId): {
  covenantLabel: string;
  rulingLabel: string;
  grudgeLabel: string;
} {
  const d = state.diplomacy[fid];
  const covenantLabel = d.covenant > 60 ? '敦睦' : d.covenant > 40 ? '平和' : d.covenant > 25 ? '冷淡' : '将裂';
  const rulingLabel = d.rulingFaction === 'hawk' ? '主战派得势' : d.rulingFaction === 'dove' ? '主和派当权' : '战和相持';
  const grudgeLabel = d.grudge > 60 ? '积怨深重' : d.grudge > 30 ? '颇有怨言' : '无甚宿怨';
  return { covenantLabel, rulingLabel, grudgeLabel };
}
