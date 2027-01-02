/**
 * 权力运行层
 *
 * 设计要旨（用户第7条）：
 * - 除"奏折类"皇帝可直接批准外，其余政事通过向主管官员下命令实现，而非皇帝直接安排。
 * - 侍中（门下省）掌封驳——但【不能封驳军事命令】；枢密使可封驳军事命令。
 * - 命令被封驳后，方可由皇帝找内侍都知走"中旨"机制，直接越过主管官员下达。
 * - 中旨按结果奖惩：
 * 胜：皇权威权涨，枢密使威望降（过低触发请辞剧情），违制黑账不记。
 * 败：皇权威权降，枢密使日后封驳概率提高，前线将领收到中旨更谨慎；违制黑账记一次。
 *
 * 本模块只负责"逻辑与文本"，UI 交互在 App / 各 hall 组件中接线。
 */
import {
  DaoId,
  FactionId,
  GameState,
  Official,
  WarCouncil,
  WarOpinion,
  WarScaleOption,
  CourtDebate,
  DebateOpinion,
  HistoricalRecord,
  RumorItem,
  Memorial,
} from '../types/game';
import { SeededRng } from './rng';
import { clampP2Modifier } from './p2Modifiers';
import { tagRecentChronicle } from './eventTag';
import { nationalPolicyModifierSource } from './nationalPolicy';
import { stanceTrendModifierSource } from './factionStanceTrend';
import { shijiaVetoChanceSource, xunguiVetoChanceSource } from './factionEntrenchment';
import { P2_FLAGS } from './p2Modifiers';
import { ECONOMY_SCALE } from './economyScale';
import { FACTION_META } from '../data/staticData';
import { effectiveStats } from './officialCapacity';
import { flavorDebateLine, personalitySpeech, recordConduct, willSpeakUp } from './personalitySystem';
import { ensureImperialGuard } from './imperialGuardSystem';
import { neishiEdictDistortionFactor } from './officeDutySystem';
import { initializeDebateMeta, topicBehaviorTags } from './debateStanceResolver';
import {
  vetoChanceAuthorityAdj, shumiLowAuthorityBias, EDICT_FORCE_AUTHORITY_COST,
} from './imperialForceSystem';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * 皇权四档定性标签：只给玩家读档位，不暴露内部数值。
 * 枢密院、大朝会与底部政况共用，避免三处各写一套措辞。
 */
export function imperialAuthorityLabel(state: GameState): string {
  const authority = state.imperialAuthority ?? 50;
  if (authority < 30) return '威柄旁落';
  if (authority < 50) return '主威稍替';
  if (authority < 70) return '朝纲在握';
  return '圣断无疑';
}

/** 终局吏治评分的皇权钳位：低微扣分、强固微加，范围固定 −2~+2。 */
export function imperialAuthorityLegacyDelta(state: GameState): number {
  const authority = clamp(state.imperialAuthority ?? 50, 0, 100);
  if (authority < 35) return -2;
  if (authority < 50) return -1;
  if (authority > 85) return 2;
  if (authority > 70) return 1;
  return 0;
}

function cloneState(state: GameState): GameState {
  return typeof structuredClone === 'function' ? structuredClone(state) : JSON.parse(JSON.stringify(state));
}
function addChronicle(state: GameState, category: HistoricalRecord['category'], summary: string, notable = false): void {
  if (!state.chronicle) state.chronicle = [];
  state.chronicle.unshift({
    turn: state.turn,
    year: state.year,
    season: state.season,
    category,
    summary,
    notable,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}
function addRumor(state: GameState, source: RumorItem['source'], text: string): void {
  let seq = state.rumors.length + 1;
  let id = `rm_${state.turn}_${seq}`;
  while (state.rumors.some((r) => r.id === id)) {
    seq += 1;
    id = `rm_${state.turn}_${seq}`;
  }
  state.rumors.unshift({
    id,
    turn: state.turn,
    source,
    text,
  });
  if (state.rumors.length > 40) state.rumors.length = 40;
}

// ==================== 枢密使封驳与中旨 ====================

export function getShumishi(state: GameState): Official | undefined {
  const id = state.centralOffices.shumishi?.holderId;
  return id ? state.officials[id] : undefined;
}

export interface ShumiChief {
  official: Official;
  /** true = 枢密使空缺，由同知枢密院事暂代枢密使职权 */
  acting: boolean;
  /** 对外文书署名用：枢密使 / 同知枢密院事（权枢密使） */
  label: string;
}

/**
 * 枢密院实际主事者：
 * - 枢密使在任 → 枢密使主事
 * - 枢密使空缺、同知在任 → 同知暂代枢密使，直至玩家新授枢密使
 * - 两职并缺 → 枢密院停摆，return undefined（宣政殿军国急递触发补授）。
 */
export function getShumiChief(state: GameState): ShumiChief | undefined {
  const shu = getShumishi(state);
  if (shu) return { official: shu, acting: false, label: '枢密使' };
  const fid = state.centralOffices.shumi_fushi?.holderId;
  const deputy = fid ? state.officials[fid] : undefined;
  if (deputy) return { official: deputy, acting: true, label: '同知枢密院事（权枢密使）' };
  return undefined;
}

export function getShizhong(state: GameState): Official | undefined {
  const id = state.centralOffices.shizhong?.holderId;
  return id ? state.officials[id] : undefined;
}

/**
 * 判断枢密使是否封驳一道军事命令。
 * 倾向 = 基础概率 + 枢密使封驳倾向偏置 + 威望越高越敢封驳 + 命令规模越大越易封驳
 * 枢密使对皇帝好感加成 - 勋贵派系好感加成。
 * 侍中不参与军事命令封驳（用户明确要求）。
 * 调用前须先确认便殿问策立场为持重：主战者不封驳，故本函数只在 cautious 分支调用。
 */
export function shumishiWillVeto(state: GameState, rng: SeededRng, scale: 'conservative' | 'normal' | 'allout' | 'custom', stance: 'cautious' | 'neutral' = 'cautious'): boolean {
  const bias = state.shumishiVetoBias ?? 12;
  // 机构威望（中旨克捷 -12、慰留 +8、请辞重置）仍走原字段，不被个人声望取代
  const prestige = state.shumishiPrestige ?? 55;
  const chief = getShumiChief(state);
  const favor = chief ? chief.official.loyalty : 50;
  // 叠加现任枢密使个人声望（50 为基准，±7.5 个百分点），才具高者更敢封驳
  const personalPrestige = chief ? (effectiveStats(chief.official).prestige - 50) * 0.15 : 0;
  const xunguiFavor = state.factions.xungui?.favor ?? 60;
  const scaleMod = scale === 'allout' ? 20 : scale === 'normal' ? 8 : scale === 'custom' ? 10 : -6;
  const raw = 18 + bias + (prestige - 50) * 0.35 + personalPrestige + scaleMod - (favor - 50) * 0.25 - (xunguiFavor - 60) * 0.2;
  // 中立立场封驳概率减半：让 bias/威望在更多战役参与，但不致封驳过频
  // 国是方针（整军经武）与 P2-④ 派系倾向（仅持重分支）线性叠加后统一钳位，不改写封驳硬边界
  const vetoMod = clampP2Modifier(
    'vetoChance',
    nationalPolicyModifierSource(state, 'vetoChance'),
    xunguiVetoChanceSource(state),
    shijiaVetoChanceSource(state),
    stance === 'cautious' ? stanceTrendModifierSource(state, 'vetoChance') : undefined,
  );
  // 皇权闭环：皇权越低枢密使越敢封驳（通用 ±15 百分点修正 + 低落 <30 再加 8）。
  const authorityAdjPct = vetoChanceAuthorityAdj(state) * 100 + shumiLowAuthorityBias(state);
  if (chief?.official.confidant) return false;
  const chance = clamp((stance === 'neutral' ? raw * 0.5 : raw) + vetoMod * 100 + authorityAdjPct, 3, 92);
  return rng.chance(chance / 100);
}

/** 枢密使拒绝出兵时的封驳说辞（与便殿问策立场一致：持重者才封驳） */
export function buildShumishiVetoReason(
  state: GameState,
  scale: WarScaleOption,
  stance: 'hawk' | 'cautious' | 'neutral' = 'cautious'
): string {
  const chief = getShumiChief(state);
  const name = chief?.official.name ?? '枢密院';
  const lines = [
    `臣${name}谨封还陛下军事之命：`,
    stance === 'cautious' ? '臣前承便殿问策，已明言时势未可轻进；今兹遽命出师，臣不敢曲从。' : '',
    scale.id === 'allout'
      ? '倾巢而出虽可速决，然国内空虚、他道必生觊觎，臣不敢奉诏。'
      : scale.id === 'conservative'
      ? '如此兵力不足制敌，徒耗粮饷而丧军心，臣窃以为不可。'
      : '目下粮饷未充、将士疲敝，仓促大举恐非万全，臣请缓议。',
    '伏愿陛下容臣等再议，慎重建节。',
  ];
  return lines.join('');
}

/**
 * 枢密使所属派系是否持重（stanceTrend <= -1）。
 * 用于中旨强推后的「恕不奉诏」强叙事分支——纯文案烈度，不改封驳判定与概率。
 */
function shumiChiefIsSteadfast(state: GameState): boolean {
  if (!P2_FLAGS.stanceTrend) return false;
  const chief = getShumiChief(state);
  const fid = chief?.official.faction;
  if (!fid) return false;
  const trend = state.factions[fid]?.stanceTrend ?? 0;
  return trend <= -1;
}

/**
 * 经内侍都知发中旨：越过枢密使，直接命前线将领出征。
 * 只在命令被封驳后调用（UI 保证）。
 */
export function issueWarEdict(prevState: GameState): GameState {
  const state = cloneState(prevState);
  // 皇权闭环：强推须付代价，发中旨即时扣 4 点皇权（此前 +1 等于免费强推）。
  // 胜负奖惩仍在 settleWarEdictOutcome 另计：胜净 +2、败净 −9。
  // 发令本身不记违制黑账；只有战败结算才累加违制黑账。
  state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - EDICT_FORCE_AUTHORITY_COST, 0, 100);
  state.factions.eunuch.eventModifier = (state.factions.eunuch.eventModifier ?? 0) + 4;
  state.factions.eunuch.favor = clamp(state.factions.eunuch.favor + 3, 0, 100);
  // 军议「恕不奉诏」强叙事——枢密使所属派系持重时措辞更尖锐；只改文案，不改封驳判定
  const chronicle = shumiChiefIsSteadfast(state)
    ? '枢密使封驳军令，明言「恕不奉诏」。帝不从，经入内内侍省都知径下中旨于前线将领，越枢密院而专军令；枢府士风持重，君臣相持之迹益著。'
    : '枢密使封驳军令，帝不从，经入内内侍省都知径下中旨于前线将领，越枢密院而专军令。';
  addChronicle(state, '军务', chronicle, true);
  return state;
}

/**
 * 枢密使请辞折：中旨屡越、威望跌破 28 时正式呈御案。
 * 两条处置：慰留（威望回补、不再请辞）/ 允准（解印归第，出缺走军国急递补授）。
 */
export function buildShumiResignMemorial(state: GameState, chief: Official, chiefLabel: string): Memorial | null {
  const existing = state.memorials.some((m) => !m.resolved && m.kind === 'shumi_resign');
  if (existing) return null;
  return {
    id: `mem_shumi_resign_${state.turn}_${chief.id}`,
    turn: state.turn,
    kind: 'shumi_resign',
    title: `${chiefLabel}${chief.name}自陈乞休折`,
    senderName: chief.name,
    senderOffice: chiefLabel,
    senderFaction: chief.faction,
    senderId: chief.id,
    urgent: true,
    body:
      `臣${chief.name}谨顿首：臣备位枢府，本当折冲樽俎、镇抚四夷。今陛下数下中旨，径命前线，臣之言不见用，军令不出于枢府。` +
      // 枢密使士风持重时，追述封驳用「恕不奉诏」强叙事（纯文案）
      (shumiChiefIsSteadfast(state) ? `臣前封还军令，已斗胆言「恕不奉诏」，陛下终不听。` : '') +
      `臣才薄位高，尸位素餐，无面目复对三司百僚。伏乞解印归第，别简贤能，以重军国。`,
    choices: [
      {
        id: 'retain_chief',
        label: '优诏慰留，仍掌枢府',
        hint: '威望稍复、封驳趋缓；然中旨之弊未除',
        style: 'primary',
      },
      {
        id: 'accept_resign',
        label: '允其所请，解印归第',
        hint: '枢府出缺，走军国急递补授；威望重整但军令暂悬',
        style: 'secondary',
      },
    ],
    resigningChiefId: chief.id,
    resigningChiefLabel: chiefLabel,
    resolved: false,
  };
}

/**
 * 中旨作战结算：由战役胜负触发（在 resolveSeasonBattle 的胜负档位后调用）。
 * 胜：皇权涨、枢密使威望降（过低触发请辞）；败：皇权降、封驳倾向升、将领谨慎度升。
 */
export function settleWarEdictOutcome(state: GameState, victory: boolean, zoneName: string, edictChiefId?: string, edictChiefLabel?: string): string[] {
  const notes: string[] = [];
  // 中旨奖惩须落在"当初被越过的主事者"身上，而非跨季换帅后的现任
  // 职衔也用当时存档的 label，不能按当前 holderId 反推（否则换帅后枢密使会被误标为权署同知）
  const recordedChief = edictChiefId && state.officials[edictChiefId]
    ? {
        official: state.officials[edictChiefId],
        acting: edictChiefLabel?.includes('权枢密使') ?? false,
        label: edictChiefLabel ?? '枢密使',
        recorded: true,
      }
    : undefined;
  const incumbent = getShumiChief(state);
  // 旧档或异常路径未留原签署人时，只能据现任追记，并在文案中注明追记来源，不冒充原签署者
  const chief = recordedChief ?? (incumbent ? { ...incumbent, recorded: false } : undefined);
  const chiefTag = chief && !chief.recorded ? `（原签署者失考，据现任${chief.label}追记）` : '';
  if (victory) {
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 6, 0, 100);
    state.shumishiPrestige = clamp((state.shumishiPrestige ?? 55) - 12, 0, 100);
    state.shumishiVetoBias = clamp((state.shumishiVetoBias ?? 12) - 4, 0, 100);
    notes.push(`中旨遣将克捷（${zoneName}），帝威大振，${chief?.label ?? '枢密院'}${chief?.official.name ?? ''}${chiefTag}威望折损。`);
    addChronicle(state, '军务', `中旨所遣之师克${zoneName}，帝乾纲独断之威益盛，枢密院拱手。`, true);
    // 第7项① compelled：矫诏救急成功（中旨克捷），纯定性史笔
    tagRecentChronicle(state, 'compelled', '中旨所遣之师克');
    // 威望过低 → 正式请辞折呈御案（慰留 / 允准二选一）；仅由仍在任者具名，不使已离任的旧官发折
    const chiefStillInOffice = !!chief && !!incumbent && incumbent.official.id === chief.official.id;
    if (chief && chiefStillInOffice && (state.shumishiPrestige ?? 55) < 28 && !state.shumishiResignTriggered) {
      state.shumishiResignTriggered = true;
      const resignMem = buildShumiResignMemorial(state, chief.official, chief.label);
      if (resignMem) state.memorials.unshift(resignMem);
      notes.push(`${chief.label}${chief.official.name}自陈才薄位高、军令不行，乞解印归第——请辞奏章已呈御案。`);
      addRumor(state, '宦官密报', `${chief.label}${chief.official.name}屡见中旨越过，威望扫地，已上疏乞休。陛下可慰留或允准。`);
    }
  } else {
    // 违制黑账只在败局记一次（胜局不记），与政事中旨的 bad 档口径一致
    state.emperor.bypassedShizhongCount = (state.emperor.bypassedShizhongCount ?? 0) + 1;
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) - 5, 0, 100);
    state.shumishiVetoBias = clamp((state.shumishiVetoBias ?? 12) + 14, 0, 100);
    state.frontierEdictCaution = clamp((state.frontierEdictCaution ?? 0) + 18, 0, 100);
    notes.push(`中旨遣将失利（${zoneName}），帝威受损，枢密使此后封驳愈坚，前线将领奉中旨愈谨慎。`);
    addChronicle(state, '军务', `中旨趣战败于${zoneName}，帝始知中枢封驳之设非无谓，边将自是奉中旨多所观望。`, true);
    // 第7项① indiscretion：中旨偾事（战败），与违制黑账同源、不叠分
    tagRecentChronicle(state, 'indiscretion', '中旨趣战败于');
  }
  return notes;
}

/**
 * 中旨执行折扣：前线将领谨慎度越高，实际投入兵力越少于中旨所命。
 * 返回 0.6–1.0 的执行系数。
 */
export function warEdictExecutionFactor(state: GameState): number {
  const caution = state.frontierEdictCaution ?? 0;
  // 入内内侍省都知：治才高中旨传递不走样、贪腐高则内廷采办虚耗致执行打折。
  const distortion = neishiEdictDistortionFactor(state).factor;
  return clamp((1 - caution / 250) * distortion, 0.6, 1);
}

// ==================== 作战议事生成 ====================

/**
 * 军议立场依官员真实性格/忠诚/派系推演，不再由难度硬编码。
 * 强硬/勋贵/高忠诚偏主战；持重/刚直/低忠诚偏慎重；机变/软弱随难度摇摆。
 */
function warStanceOf(off: Official | undefined, difficulty: number, fallback: 'hawk' | 'cautious' | 'neutral'): { stance: 'hawk' | 'cautious' | 'neutral'; why: string } {
  if (!off) return { stance: fallback, why: '（缺员，按旧例）' };
  // 心腹近臣随圣意所向、拱卫军议，不因性格持重而主和掣肘出师
  if (off.confidant) return { stance: 'hawk', why: '拱卫圣意' };
  const p = off.personality ?? 'steady';
  const loyalty = off.loyalty ?? 50;
  if (p === 'strong' || p === 'upright') return { stance: 'hawk', why: `性${p === 'strong' ? '刚烈' : '刚直'}` };
  if (p === 'steady') return { stance: 'cautious', why: '性持重' };
  if (p === 'greedy') return { stance: loyalty < 45 ? 'neutral' : 'cautious', why: loyalty < 45 ? '贪鄙且忠诚未洽' : '贪鄙恋位' };
  if (p === 'weak') return { stance: difficulty >= 7 ? 'cautious' : 'neutral', why: '性随众' };
  // adaptable 机变：看局势难易
  return { stance: difficulty >= 7 ? 'cautious' : 'neutral', why: '机变观望' };
}

/**
 * 屯田净额换算单一真相源（屯田折与廷议事件共用）。
 * 以已施加比例为锚点，先除旧乘数再乘新乘数，保留清丈/水利/自然垦辟等非屯田增益
 * 隐田、仓储、士气均按 applied→target 净差对称回退。
 */
export function applyTuntianDelta(
  state: GameState,
  dao: GameState['daos'][DaoId],
  targetRatio: number,
): { appliedRatio: number; nextRatio: number; deltaRatio: number } {
  const nextRatio = clamp(targetRatio, 0, 0.6);
  const appliedRatio = clamp(dao.tuntianAppliedRatio ?? dao.tuntianRatio ?? 0, 0, 0.6);
  const deltaRatio = nextRatio - appliedRatio;
  if (deltaRatio !== 0) {
    const oldFactor = 1 + appliedRatio * 0.55;
    const newFactor = 1 + nextRatio * 0.55;
    Object.values(state.counties).forEach((c) => {
      if (c.daoId !== dao.id) return;
      c.taxBase = Math.max(1, Math.round((c.taxBase / oldFactor) * newFactor));
      c.hiddenLandRate = clamp(c.hiddenLandRate + appliedRatio * 0.08 - nextRatio * 0.08, 0.02, 0.55);
    });
    const appliedGrain = dao.tuntianGrainApplied ?? Math.round(appliedRatio * dao.troops * 0.35 * 1.5);
    const nextGrain = Math.round(nextRatio * dao.troops * 0.35 * 1.5);
    dao.grainStock = Math.max(0, dao.grainStock + nextGrain - appliedGrain);
    dao.tuntianGrainApplied = nextGrain;
    const moraleDelta = Math.sign(deltaRatio) * Math.round(Math.abs(deltaRatio) * 26);
    dao.armyMorale = clamp(dao.armyMorale - moraleDelta, 12, 100);
  }
  dao.tuntianRatio = nextRatio;
  dao.tuntianAppliedRatio = nextRatio;
  dao.tuntianProposed = undefined;
  return { appliedRatio, nextRatio, deltaRatio };
}

/**
 * 镇军移屯实边的枢密院核议评估。
 * 兵源道有战事、或拟抽调后留守不足一万二千人时，持重之议显著加重。
 * 只返回内部概率与定性理由；玩家界面只显示定性警告，不暴露确切数值。
 */
export function tuntianDeployVetoAssessment(
  state: GameState,
  fromDao: GameState['daos'][DaoId],
  remainingTroops: number
): { risk: number; reasons: string[] } {
  const chief = getShumiChief(state);
  const stance = chief ? warStanceOf(chief.official, 5, 'cautious').stance : 'cautious';
  const reasons: string[] = [];
  let risk = stance === 'hawk' ? 0.05 : stance === 'neutral' ? 0.12 : 0.30;
  reasons.push(stance === 'hawk' ? '枢密使主战' : stance === 'neutral' ? '枢密使观望' : '枢密使持重');
  if (!chief) {
    risk += 0.20;
    reasons.push('枢密院权署无人镇议');
  }
  const atWar = state.campaigns.some((c) => c.daoId === fromDao.id);
  if (atWar) {
    risk += 0.45;
    reasons.push('兵源道正在兵事');
  }
  if (remainingTroops < 12000) {
    risk += 0.35;
    reasons.push('抽调后守备不足一万二千人');
  }
  // 只要触碰两条高风险线，即便枢密使本席主战也不得把封驳压成低概率
  // 两条同时命中则几乎必驳，迫玩家换兵源、减兵或待来季。
  if (atWar || remainingTroops < 12000) {
    risk = Math.max(risk, 0.65);
  }
  if (atWar && remainingTroops < 12000) {
    risk = Math.max(risk, 0.92);
  }
  return { risk: clamp(risk, 0, 0.92), reasons };
}

export function buildWarCouncil(state: GameState, zoneId: string, sourceDaoId: DaoId, armySource: 'dao' | 'guard' = 'dao'): WarCouncil | null {
  const zone = state.frontierZones[zoneId];
  const dao = state.daos[sourceDaoId];
  if (!zone || !dao) return null;
  const chief = getShumiChief(state);
  const shumishiName = chief?.official.name ?? '（缺员）';
  const shumishiLabel = chief?.label ?? '枢密院';

  const opinions: WarOpinion[] = [];
  const shumiStance = warStanceOf(chief?.official, zone.difficulty, zone.difficulty >= 7 ? 'cautious' : 'hawk');
  const hawkText = `臣查${zone.name}守备有隙，正可乘时进兵，宜早发制人，勿使彼成气候。`;
  const cautiousText = `${zone.name}楼橹坚厚、部众凶悍，臣请先骚扰其粮道，待其疲敝再大举，未可轻言克期。`;
  const neutralText = `臣查${zone.name}守备有隙，然兵凶战危，愿先核实粮饷、量力而进。`;
  opinions.push({
    officialId: chief?.official.id ?? '',
    name: shumishiName,
    officeLabel: shumishiLabel,
    role: 'shumishi',
    stance: shumiStance.stance,
    text: shumiStance.stance === 'hawk' ? hawkText : shumiStance.stance === 'cautious' ? cautiousText : neutralText,
  });

  // 固定班底第二席：同知枢密院事（文官佐议，与枢密使相互制衡）
  // 枢密使空缺由同知权署时，同知已以主事者身份列第一席，此处不重复列出。
  const fushiId = state.centralOffices.shumi_fushi?.holderId;
  const fushi = fushiId ? state.officials[fushiId] : undefined;
  if (fushi && fushi.id !== chief?.official.id) {
    opinions.push({
      officialId: fushi.id,
      name: fushi.name,
      officeLabel: fushi.officeLabel || '同知枢密院事',
      role: 'shumi_fushi',
      stance: zone.difficulty >= 7 ? 'cautious' : 'neutral',
      text: zone.difficulty >= 7
        ? `枢密院既言持重，臣亦以为${zone.name}工事坚利，未可轻撄其锋。宜先觇虚实、储粮饷，徐图进取。`
        : `臣佐枢府，当以慎重为上。${zone.name}守备虽有隙，然兵凶战危，愿陛下先敕户部核实粮饷，再命将出师。`,
    });
  }

  // 固定班底第三席：佥书枢密院事（武官集团，佐议军务、核军实；无封驳权）
  // 佥书甲：数据层早已有佥书，此前问策名单漏列；今补齐，插在同知之后、殿前司之前。
  // 立场依边情研判：难则持重、易则主战、中等观望，口吻为「佐议、核军籍军械」。
  const qianshuId = state.centralOffices.shumi_qianshu?.holderId;
  const qianshu = qianshuId ? state.officials[qianshuId] : undefined;
  if (qianshu && qianshu.id !== chief?.official.id && qianshu.id !== fushiId) {
    const qsStance: 'hawk' | 'cautious' | 'neutral' = zone.difficulty >= 7 ? 'cautious' : zone.difficulty <= 3 ? 'hawk' : 'neutral';
    const qsTail = qsStance === 'cautious'
      ? `${zone.name}工事坚利、部众凶悍，臣核其军实，请先行骚扰、储粮练械，徐图进取。`
      : qsStance === 'hawk'
      ? `臣佐枢府，核${zone.name}军籍军械，见其守备有隙、军实未充，正可乘时进兵。`
      : `臣佐枢府，佐议军务、核军籍军械：${zone.name}守备虚实相半，愿先核实粮械、量力而进。`;
    opinions.push({
      officialId: qianshu.id,
      name: qianshu.name,
      officeLabel: qianshu.officeLabel || '佥书枢密院事',
      role: 'shumi_qianshu',
      stance: qsStance,
      text: `臣佐枢府，佐议军务、核军籍军械。${qsTail}`,
    });
  }

  // 固定班底第四席：殿前司都指挥使（禁军主战）
  const dianqianId = state.centralOffices.dianqiansi?.holderId;
  const dianqian = dianqianId ? state.officials[dianqianId] : undefined;
  if (dianqian) {
    opinions.push({
      officialId: dianqian.id,
      name: dianqian.name,
      officeLabel: dianqian.officeLabel || '殿前司都指挥使',
      role: 'general',
      stance: 'hawk',
      text: armySource === 'guard'
        ? `末将掌殿前司禁军，愿提本部为前锋。禁军近列宿卫，亦能奉诏出征，唯远行粮饷宜先筹足。`
        : `末将愿为前锋。禁军可厉兵秣马、听候调遣，请陛下假臣一节以立功名。`,
    });
  }

  // 固定班底第五席：在京武将一人。
  // 在京口径：京畿道防御使（常驻京中上朝）优先；无事则取本季回京述职或降旨宣召抵京的武官。
  // 县级寨主、堡监押不在 officials 字典中，不作为枢密院问策席。
  const militaryLabel = /防御使|经略使|钤辖|都监|知军|寨主|堡监押/;
  const jingjiMil = state.daos.jingji?.militaryOfficeId;
  const jingjiHolderId = jingjiMil ? state.localOffices[jingjiMil]?.holderId : undefined;
  const jingjiOff = jingjiHolderId ? state.officials[jingjiHolderId] : undefined;
  const auditMil = (state.currentAudits ?? []).find((a) => {
    if (!a.officialId || !militaryLabel.test(a.officeLabel)) return false;
    const off = state.officials[a.officialId];
    return off?.status === 'active' && off.id !== chief?.official.id && off.id !== fushiId && off.id !== qianshuId && off.id !== dianqianId;
  });
  const capitalGeneral = jingjiOff && jingjiOff.status === 'active' && jingjiOff.id !== chief?.official.id && jingjiOff.id !== fushiId && jingjiOff.id !== qianshuId && jingjiOff.id !== dianqianId
    ? jingjiOff
    : auditMil?.officialId
      ? state.officials[auditMil.officialId]
      : undefined;
  if (capitalGeneral) {
    opinions.push({
      officialId: capitalGeneral.id,
      name: capitalGeneral.name,
      officeLabel: capitalGeneral.officeLabel || '在京武将',
      role: 'general',
      stance: warStanceOf(capitalGeneral, zone.difficulty, 'cautious').stance,
      text: `臣以为边情叵测，${dao.name}镇军久戍，恐难久持。出兵固当，然须先足粮饷、明赏罚，方可言战。（${warStanceOf(capitalGeneral, zone.difficulty, 'cautious').why}）`,
    });
  }

  const baseTroops = armySource === 'guard' ? ensureImperialGuard(state).troops : dao.troops;
  // 出兵档只表投入规模与决心（label 已含偏师试探/克期进讨/倾巢一举）
  // 不再附会"胜算"定性，避免暗示系统算过敌我强弱、给玩家假信号。胜负另由提示定性说明。
  const scaleDefs: { id: string; label: string; ratio: number; costPerTroop: number; grainPerTroop: number }[] = [
    { id: 'conservative', label: '保守·偏师试探', ratio: 0.35, costPerTroop: 0.22, grainPerTroop: 0.3 },
    { id: 'normal', label: '常规·克期进讨', ratio: 0.6, costPerTroop: 0.26, grainPerTroop: 0.38 },
    { id: 'allout', label: '倾巢·一举荡平', ratio: 0.9, costPerTroop: 0.32, grainPerTroop: 0.45 },
  ];
  const scales: WarScaleOption[] = scaleDefs.map((d) => {
    const troops = Math.round((baseTroops * d.ratio) / 100) * 100;
    return {
      id: d.id,
      label: d.label,
      troops,
      silverCost: Math.round(troops * d.costPerTroop * ECONOMY_SCALE),
      grainCost: Math.round(troops * d.grainPerTroop * ECONOMY_SCALE),
      durationLabel: `约${zone.minSeasons}–${zone.maxSeasons}季`,
    };
  });
  // 自定义档：默认同常规，UI 允许玩家改人数
  scales.push({
    id: 'custom',
    label: '自定义·亲定人数',
    troops: scales[1].troops,
    silverCost: Math.round(scales[1].troops * 0.26 * ECONOMY_SCALE),
    grainCost: Math.round(scales[1].troops * 0.38 * ECONOMY_SCALE),
    durationLabel: `约${zone.minSeasons}–${zone.maxSeasons}季`,
    isCustom: true,
  });

  return {
    id: `war_council_${state.turn}_${zoneId}`,
    turn: state.turn,
    zoneId,
    zoneName: zone.name,
    sourceDaoId,
    armySource,
    authority: armySource === 'guard' ? 'palace' : 'shumi',
    shumishiName,
    shumishiOfficialId: chief?.official.id,
    shumishiLabel,
    shumishiNotice: `枢密院牒：据${dao.name}探报，${zone.name}近頗跳梁，扰我边鄙。${shumishiLabel}${shumishiName}谨请陛下裁示：何时发兵、发兵几何、粮饷安出、命谁统节。臣等谨陈愚见，伏候圣断。`,
    opinions,
    scales,
    status: 'consulting',
  };
}

/**
 * 禁军为皇帝直属，殿前司都指挥使统兵，不受枢密院管辖。
 * 这里只沿用 buildWarCouncil 的兵额规模与战场信息，替换问策席与发文口径
 * 彻底移除枢密使/同知枢密院事席位，使 UI 与 decideWarCouncilAction 都不会走封驳路径。
 */
export function buildImperialGuardCouncil(state: GameState, zoneId: string, sourceDaoId: DaoId): WarCouncil | null {
  const base = buildWarCouncil(state, zoneId, sourceDaoId, 'guard');
  if (!base) return null;
  const dianqianId = state.centralOffices.dianqiansi?.holderId;
  const dianqian = dianqianId ? state.officials[dianqianId] : undefined;
  const dianqianOpinion = base.opinions.find((o) => o.officialId === dianqianId)
    ?? ({
      officialId: dianqianId ?? '',
      name: dianqian?.name ?? '殿前司都指挥使',
      officeLabel: '殿前司都指挥使',
      role: 'general' as const,
      stance: 'hawk' as const,
      text: '末将掌殿前司禁军，愿提本部为前锋。禁军近列宿卫，亦能奉诏出征，唯远行粮饷宜先筹足。',
    } satisfies WarOpinion);
  const otherGenerals = base.opinions.filter((o) => o.role === 'general' && o.officialId !== dianqianId);
  return {
    ...base,
    authority: 'palace',
    armySource: 'guard',
    shumishiName: dianqian?.name ?? '殿前司都指挥使',
    shumishiOfficialId: dianqian?.id,
    shumishiLabel: '殿前司都指挥使',
    shumishiNotice: `殿前司奏：据探报，${base.zoneName}近頗跳梁。禁军近列宿卫，臣愿提本部听陛下亲命出征；粮饷器械、将帅节制，皆由御前裁示，不关枢密院签判。`,
    opinions: [dianqianOpinion, ...otherGenerals],
  };
}

// ==================== 廷议生成 ====================

export type DebateTopic = 'water_works' | 'extra_tax' | 'fortify' | 'relieve' | 'general';

/** 依主题生成公开表态库（精简版，与紫宸殿私密问询区分） */
const PUBLIC_STANCE_LINES: Record<DebateTopic, Record<'support' | 'oppose' | 'neutral', string[]>> = {
  water_works: {
    support: [
      '臣以为水利乃百年之利，浚渠筑堤虽费一时之财，实增万世之粮，宜从工部所请。',
      '工程若成，沿渠数县皆得灌溉，秋赋可增，臣附议。',
    ],
    oppose: [
      '臣窃谓今国库未充，大役一动，民力先困。乞暂缓，待年丰再议。',
      '前番河工侵冒之弊犹在耳目，若不再严核，恐又虚耗。',
    ],
    neutral: [
      '臣以为利弊各半，要在核实工料、严督官吏，不可轻信所报。',
      '当令工部先呈图册预算，交户部复核再定。',
    ],
  },
  extra_tax: {
    support: ['国用不足，取之有道。加征一节既济军国，亦可稍抑豪右，臣以为可行。', '边患未平，粮饷为先，权宜增敛，事平即罢。'],
    oppose: ['臣闻财聚则民散。加税之名一开，民间骚然，恐生流离，臣不敢苟同。', '百姓凋敝久矣，此时加敛，是驱之为盗，乞陛下三思。'],
    neutral: ['增税救急固可，然须立期限、定蠲除，勿使苛敛成常。', '臣请下户部核议加征条目，权衡轻重再奏。'],
  },
  fortify: {
    support: ['边城乃国之屏藩，修筑不可缓。臣请从枢密院所议，早为之备。', '敌情叵测，有备无患，增筑堡寨正为安民。'],
    oppose: ['工程浩大，边民已疲，若再兴役，恐内生怨气。', '与其厚筑城池，不如足粮练兵，守在于人不在城。'],
    neutral: ['修城固是，然须度地势、量军民，不可一味求坚。', '臣请令边臣先估工料，再定拨付。'],
  },
  relieve: {
    support: ['灾民流离，亟宜赈济。此乃收拾人心之要，臣力主速发。', '国以民为本，散财安众，实为固本，臣附议。'],
    oppose: ['仓廪有限，若处处赈给，恐国用不继。宜先核灾情轻重。', '赈济固善，然须防冒领侵吞，不然徒饱胥吏。'],
    neutral: ['赈恤当行，惟须核实户口、分等施赈，务使实惠及民。', '臣请令司农寺查明灾分，再定赈额。'],
  },
  general: {
    support: ['此事关系国体，臣以为当从主管所奏，以重责成。', '所议切中时弊，臣附议，请即施行。'],
    oppose: ['臣意未敢苟同，此事牵涉甚广，仓卒更易恐生枝节。', '祖制不可轻变，臣请从长计议。'],
    neutral: ['臣以为当权衡利弊，博采众议而后定。', '此事宜交三省详议，不可一人独断。'],
  },
};

/** 从在京官员中挑列席者（六部堂官 + 三省 + 枢密使），按派系给公开表态 */
function pickDebateOfficials(state: GameState, rng: SeededRng, excludeId?: string): Official[] {
  const preferred: string[] = ['shangshuling', 'zhongshuling', 'shizhong', 'shumishi', 'libu_personnel', 'hubu', 'gongbu', 'bingbu', 'xingbu', 'libu_rites'];
  const pool: Official[] = [];
  for (const oid of preferred) {
    const id = state.centralOffices[oid as keyof typeof state.centralOffices]?.holderId;
    const off = id ? state.officials[id] : undefined;
    if (off && off.id !== excludeId && off.status === 'active') pool.push(off);
  }
  if (pool.length <= 3) {
    for (const off of Object.values(state.officials)) {
      if (off.status === 'active' && off.id !== excludeId && !pool.includes(off) && off.officeId && state.centralOffices[off.officeId as keyof typeof state.centralOffices]) {
        pool.push(off);
      }
    }
  }
  // 取 4–6 人
  const shuffled = pool.slice().sort(() => rng.next() - 0.5);
  return shuffled.slice(0, Math.min(6, shuffled.length));
}

export function buildCourtDebate(
  state: GameState,
  topic: DebateTopic,
  topicTitle: string,
  proposal: string,
  requestedSilver: number,
  proposerOffice: string
): CourtDebate | null {
  const rng = new SeededRng(state.rngSeed + topicTitle.length * 131 + state.turn * 17);
  const proposerOff = Object.values(state.officials).find((o) => o.officeLabel?.includes(proposerOffice) && o.status === 'active');
  const officials = pickDebateOfficials(state, rng, proposerOff?.id);
  if (officials.length === 0) return null;

  const lines = PUBLIC_STANCE_LINES[topic];
  const debate: DebateOpinion[] = officials.map((off) => {
    // 立场：由派系与职责推定（公开立场，温和表达）
    let stance: 'support' | 'oppose' | 'neutral' = 'neutral';
    const isFinanceOffice = off.officeLabel?.includes('户部') || off.officeId === 'hubu';
    if (topic === 'extra_tax' && isFinanceOffice) stance = 'oppose';
    else if (topic === 'water_works' && off.officeLabel?.includes('工部')) stance = 'support';
    else if (topic === 'fortify' && (off.military || off.faction === 'xungui')) stance = 'support';
    else if (off.faction === 'qingliu' && (topic === 'extra_tax' || topic === 'water_works')) stance = 'oppose';
    else if (off.faction === 'haoqiang' && topic === 'extra_tax') stance = 'oppose';
    else if (off.faction === 'xungui' && topic === 'fortify') stance = 'support';
    else stance = rng.chance(0.5) ? 'support' : 'neutral';

    const pool = lines[stance];
    // 性格化改写：派系立场不变，表达方式随性格（强硬激烈、软弱附和、刚直守正……）
    const publicText = flavorDebateLine(off, rng.pick(pool), stance);
    const silverSuggestion =
      stance === 'oppose' && requestedSilver > 0 ? Math.round(requestedSilver * (0.4 + rng.next() * 0.3)) : undefined;
    return {
      officialId: off.id,
      officeId: off.officeId ?? undefined,
      name: off.name,
      officeLabel: off.officeLabel || '朝臣',
      faction: off.faction,
      stance,
      publicText,
      privateText: stance === 'oppose'
        ? `臣非谓事不可为，特经费当节。若陛下必行，臣请减半拨付，并责成所司立限奏效。`
        : `臣言尽于此，愿陛下裁之。`,
      silverSuggestion,
    };
  });

  const result: CourtDebate = {
    id: `court_debate_${state.turn}_${topic}`,
    turn: state.turn,
    topic: topicTitle,
    proposerName: proposerOff?.name ?? '主管堂官',
    proposerOffice,
    proposal,
    requestedSilver,
    debate,
    questionedIds: [],
    choices: [
      { id: 'approve_full', label: '照原议施行', hint: '从主管堂官所奏，全额拨付', style: 'primary' },
      { id: 'approve_reduced', label: '折中减半', hint: '听取异议，减额拨付、责成立限', style: 'secondary' },
      { id: 'reject', label: '暂缓不行', hint: '收回成命，留待后议', style: 'secondary' },
    ],
  };
  // 廷议甲：旧通用/大朝会回退题也接入同一动态立场与势头真相源
  const tags = topicBehaviorTags(topic);
  initializeDebateMeta(state, result, [tags, tags, tags]);
  return result;
}
