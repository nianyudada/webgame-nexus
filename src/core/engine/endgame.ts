import { POSTHUMOUS_TABLE, UPPER_POSTHUMOUS_SUBTIER, UpperPosthumousSubtier, getQualitativeMorale } from '../data/staticData';
import { isTreasuryDeficit } from './economyScale';
import {
  EndgameResult,
  EndingTrigger,
  GameState,
  GroupMetricKey,
  LegacyScores,
} from '../types/game';
import { getDifficulty, unlockHardMode } from './difficulty';
import { royalPowerScore } from './royalPeerageSystem';
import { scholarMoodScoreDelta } from './cultureSystem';
import { collectEventTagReview } from './eventTag';
import { isJuannaCapped } from './juannaEarmark';
import { isNanmanPacified } from './nanmanResponse';
import { imperialAuthorityLegacyDelta } from './powerSystem';
import { consortClanPressure } from './clanSystem';

const TRIGGER_LABELS: Record<EndingTrigger, string> = {
  foreign_conquest: '异族攻破京师，社稷倾覆（亡国结局）',
  rebellion_fall: '民变叛军攻破京师，江山易主（亡国结局）',
  royal_coup: '宗室亲王宫变篡位，逼宫易君（篡位结局）',
  sudden_death: '圣躬骤损，中道崩殂',
  // 善终门槛为 58 岁，旧文案「圣寿七秩」与实际年龄不符，改为不定龄表述
  // 具体寿数由下方本纪正文按 emperor.age 动态写出。
  natural_end: '天年善终，寿终归天',
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** 朝臣/群体态度事件的累计修正（单项最多 ±4 分，避免反复抽到同一事件压倒全局） */
function groupDelta(state: GameState, key: GroupMetricKey): number {
  return clamp(state.legacy.groupMetrics?.[key] ?? 0, -4, 4);
}

interface LegacyScoreContext {
  dimensions: LegacyScores;
  avgMorale: number;
  avgTaxRate: number;
  avgThreat: number;
  hasHeir: boolean;
  juannaStain: number;
  totalOverLine: number;
}

/**
 * 七维评分统一口径：终局定评与御览本纪的中途史评共用此函数
 * 避免两处各写一份算法导致中途看到的强弱与终局不一致。
 */
function computeLegacyScoreContext(state: GameState, trigger: EndingTrigger): LegacyScoreContext {
  const { legacy, emperor, factions, frontiers, royals } = state;

  // 1. 七维评分（总分100）
  const avgMorale =
    legacy.moraleSamples.length > 0
      ? legacy.moraleSamples.reduce((a, b) => a + b, 0) / legacy.moraleSamples.length
      : state.nationalMorale;
  // V1.2税制：苛敛值与鬻爵污点对民生/吏治的隐性侵蚀（不直接显示数字）
  const juannaStain = legacy.juannaOfficesSold ?? 0;
  const austerityMinus = Math.min(4, (state.austerityValue ?? 0) * 0.6);
  const minsheng = clamp(
    Math.round((avgMorale / 100) * 14 + (state.totalRefugees < 3000 ? 2 : state.totalRefugees > 12000 ? -3 : 0) - legacy.famineCount * 1.5 - austerityMinus + groupDelta(state, 'minsheng')),
    0,
    15
  );

  const avgTaxRate =
    legacy.taxCollectionRates.length > 0
      ? legacy.taxCollectionRates.reduce((a, b) => a + b, 0) / legacy.taxCollectionRates.length
      : 0.78;
  const caizheng = clamp(
    Math.round(avgTaxRate * 12 + (state.treasury >= 1200000 ? 4 : state.treasury >= 400000 ? 2 : isTreasuryDeficit(state) ? -3 : 0) - Math.min(6, legacy.deficitSeasons * 0.8) + groupDelta(state, 'caizheng')),
    0,
    15
  );

  const lizhi = clamp(
    Math.round(
      7 +
        Math.min(4, legacy.corruptionCasesHandled * 0.8) +
        Math.min(3, legacy.landSurveySuccesses * 1.2) +
        Math.min(2, legacy.impeachmentsHandled * 0.5) -
        Math.min(6, emperor.bypassedShizhongCount * 0.9) -
        Math.min(4, Math.floor(emperor.appraisalInterveneStreak / 2)) -
        Math.min(4, (state.austerityValue ?? 0) * 0.5 + juannaStain * 0.8) +
        imperialAuthorityLegacyDelta(state) +
        scholarMoodScoreDelta(state) +
        groupDelta(state, 'lizhi')
    ),
    0,
    15
  );

  const totalOverLine = Object.values(factions).reduce((acc, f) => acc + f.overLineSeasons, 0);
  const totalAtrophy = Object.values(factions).reduce((acc, f) => acc + f.atrophySeasons, 0);
  const paixi = clamp(
    Math.round(14 - totalOverLine * 0.8 - totalAtrophy * 0.7 + (legacy.maxNoCrisisStreak >= 20 ? 2 : 0) + groupDelta(state, 'court')),
    0,
    15
  );

  const hasHeir = royals.some((r) => r.alive && r.isCrownPrince);
  const livingPrinces = royals.filter((r) => r.alive && r.relation === '皇子').length;
  // 成年远支宗室（皇弟/封王皇子所出）计入宗室力量，最多 +3
  const branchStrength = royals.filter((r) => r.relation === '远支宗室' && r.alive && r.age >= 16).length;
  const peeragePower = royalPowerScore(state);
  const zongshi = clamp(
    Math.round(
      (hasHeir ? 11 : livingPrinces > 0 ? 7 : 3) +
        (livingPrinces >= 2 && livingPrinces <= 6 ? 3 : 1) +
        Math.min(3, branchStrength) +
        Math.min(2, peeragePower.princes + peeragePower.fiefs) -
        (legacy.royalStrifeOccurred ? 6 : 0) -
        (trigger === 'royal_coup' ? 8 : 0) -
        consortClanPressure(state) -
        Math.min(5, emperor.unjustExecutions * 1.5) +
        groupDelta(state, 'zongshi')
    ),
    0,
    15
  );

  const avgThreat = (frontiers.beidi.threatLevel + frontiers.xirong.threatLevel + frontiers.nanman.threatLevel) / 3;
  const junzheng = clamp(
    Math.round(
      (6 - avgThreat) * 2.4 +
        Math.min(4, legacy.battlesWon * 1.2) -
        Math.min(4, legacy.battlesLost * 1.2) -
        (legacy.guardsLostControl ? 4 : 0) -
        // 宫城安全纳入军政，禁军士气与宿卫三职缺位终于在终局可见
        Math.max(0, Math.round((65 - (state.palaceSecurity ?? 60)) / 15)) -
        // 平衡补丁 B5：foreign_conquest 军政修正由 -8 降为 -4，避免与 -15/-28 叠加成新天花板。
        (trigger === 'foreign_conquest' ? 4 : 0) +
        groupDelta(state, 'junzheng')
    ),
    0,
    15
  );

  const zaiyi = clamp(
    (legacy.disastersTotal === 0 ? 8 : Math.round((legacy.disastersRelieved / legacy.disastersTotal) * 10)) +
      groupDelta(state, 'zaiyi'),
    0,
    10
  );

  const dimensions: LegacyScores = {
    minsheng,
    caizheng,
    lizhi,
    paixi,
    zongshi,
    junzheng,
    zaiyi,
  };

  return { dimensions, avgMorale, avgTaxRate, avgThreat, hasHeir, juannaStain, totalOverLine };
}

/** 在位期间的中途史评：七维口径与终局完全一致，不含亡国/宫变等结局专属修正 */
export function getCurrentLegacyScores(state: GameState): LegacyScores {
  return computeLegacyScoreContext(state, 'natural_end').dimensions;
}

export function evaluateEndgame(
  state: GameState,
  trigger: EndingTrigger,
  opts?: { allowHardModeUnlock?: boolean },
): EndgameResult {
  const { legacy, emperor, factions } = state;
  const reignYears = Math.max(1, state.year);
  const { dimensions, avgMorale, avgTaxRate, avgThreat, hasHeir, juannaStain, totalOverLine } =
    computeLegacyScoreContext(state, trigger);
  const { minsheng, caizheng, lizhi, paixi, zongshi, junzheng, zaiyi } = dimensions;
  // 平衡补丁 B4/B6：七维合计（满分100）作为"治理尚可"判据
  // 供京师陷落扣分分档与「虽败犹荣」加分共用，避免在加减分段重复求和。
  const baseSum = minsheng + caizheng + lizhi + paixi + zongshi + junzheng + zaiyi;
  const wellGoverned = baseSum >= 70;

  // 2. 加减分项（无一票否决，可扣至负）
  const bonusPoints: { label: string; points: number }[] = [];
  const penaltyPoints: { label: string; points: number }[] = [];

  // 善终本身是历经党争边患而全身而退的难得成就：给一档正分，让苦心经营的善终局
  // 有机会入平谥/上谥；只活到 121 季而七维合计 <70 者不虚抬。
  // 不得白拿这 8 分，善终加分必须与最低治理质量挂钩；亡国重罚口径不变。
  if (trigger === 'natural_end' && baseSum >= 70) {
    bonusPoints.push({ label: '寿终正寝，崇元庙得安（善终·治理尚可）', points: 8 });
  }
  // 平衡（P2 守边贡献分）：胜仗在军政维度只占一席，亡国时又被 foreign_conquest -8 抵消
  // 导致"力战而败"的努力在终局完全不可见。此处单列御边战功加分，让胜仗/羁縻守边的贡献可被度量。
  // 上限 6 分，与开疆(12)/收复(10)错开，避免同一批战绩被重复计分压平区分度。
  if (legacy.battlesWon > 0) {
    bonusPoints.push({ label: `御边战功（对外胜仗 ${legacy.battlesWon} 次）`, points: Math.min(6, legacy.battlesWon * 1.5) });
  }
  // 「苟活高分」修正：羁縻只是册封，按每处 2 分；真正纳入版图的实土每处 4 分
  // 上限由 12 降为 8，避免反复册封刷分。旧档无 territoriesAnnexed 时全部按羁縻保守计分。
  const annexedTerritories = Math.min(legacy.territoriesExpanded ?? 0, Math.max(0, legacy.territoriesAnnexed ?? 0));
  const jimiTerritories = Math.max(0, (legacy.territoriesExpanded ?? 0) - annexedTerritories);
  if (legacy.territoriesExpanded > 0) {
    bonusPoints.push({
      label: `开疆拓土（实土 ${annexedTerritories} 处、羁縻 ${jimiTerritories} 处）`,
      points: Math.min(8, annexedTerritories * 4 + jimiTerritories * 2),
    });
  }
  // 「苟活高分」修正：收复按净额计，反复失而复得不再双向刷分
  // 与「州府失守」扣分形成同一本账，净额为负时不给分。
  const netRecovered = Math.max(0, (legacy.prefecturesRecoveredTimes ?? 0) - (legacy.prefecturesLostTimes ?? 0));
  if (netRecovered > 0) {
    bonusPoints.push({ label: `收复失地（净收复 ${netRecovered} 州府次）`, points: Math.min(10, netRecovered * 2) });
  }
  if (legacy.gaituguiliuSuccesses > 0) {
    bonusPoints.push({ label: `南疆改土归流成功（${legacy.gaituguiliuSuccesses} 峒编户入册）`, points: Math.min(8, legacy.gaituguiliuSuccesses * 3) });
  }
  // 南疆悉平：四峒全部编户，边患永绝，另给一条终局判词
  if (isNanmanPacified(state)) {
    bonusPoints.push({ label: '南疆悉平（四峒编户，边患永绝）', points: 6 });
  }
  if (legacy.rebellionsQuelled > 0) {
    bonusPoints.push({ label: `平定内乱（${legacy.rebellionsQuelled} 次）`, points: Math.min(6, legacy.rebellionsQuelled * 3) });
  }
  if (legacy.maxNoCrisisStreak >= 24) {
    bonusPoints.push({ label: `朝野安宁，连续 ${Math.floor(legacy.maxNoCrisisStreak / 4)} 年无党祸`, points: 5 });
  }
  // 平衡补丁 B6「虽败犹荣」：治理尚可（七维合计≥70）且有对外抵抗/开疆者
  // 亡国时仍给一条正分，让"力战而亡"有进入平谥的空间；摆烂亡国（七维<70）不触发。
  // 仅限外敌破京与民变破京两类亡国：宗室宫变属内乱篡位，不得以守土之功抵饰。
  if ((trigger === 'foreign_conquest' || trigger === 'rebellion_fall')
    && wellGoverned && (legacy.battlesWon >= 3 || legacy.territoriesExpanded >= 1)) {
    bonusPoints.push({ label: '虽败犹荣，力战守土而国倾', points: 12 });
  }

  if (emperor.unjustExecutions > 0) {
    penaltyPoints.push({ label: `诛戮朝臣宗室过苛（${emperor.unjustExecutions} 次）`, points: -emperor.unjustExecutions * 5 });
  }
  if (emperor.excessiveTaxCount > 0) {
    penaltyPoints.push({ label: `滥征杂税竭泽而渔（${emperor.excessiveTaxCount} 次）`, points: -emperor.excessiveTaxCount * 4 });
  }
  if (juannaStain > 0) {
    penaltyPoints.push({ label: `开捐纳鬻爵，污滥官场（${juannaStain} 次）`, points: -juannaStain * 3 });
  }
  if ((state.austerityValue ?? 0) >= 3) {
    penaltyPoints.push({ label: '苛敛累层，民力疲敝（杂税并征不息）', points: -Math.round((state.austerityValue ?? 0) * 2) });
  }
  if ((legacy.taxResistanceEvents ?? 0) > 0) {
    penaltyPoints.push({ label: `追征积欠激起抗税（${legacy.taxResistanceEvents} 起）`, points: -legacy.taxResistanceEvents! * 2 });
  }
  if (emperor.abandonedFrontierCount > 0) {
    penaltyPoints.push({ label: `弃守边镇损国威（${emperor.abandonedFrontierCount} 次）`, points: -emperor.abandonedFrontierCount * 6 });
  }
  if ((legacy.prefecturesLostTimes ?? 0) > 0) {
    // 平衡补丁 B5：上限由 -18 下调至 -10，州府失守仍是污点但不再叠满压垮亡国局分数。
    penaltyPoints.push({ label: `州府失守（累计 ${legacy.prefecturesLostTimes} 州府次）`, points: -Math.min(10, legacy.prefecturesLostTimes! * 3) });
  }
  if (trigger === 'sudden_death' && !hasHeir) {
    penaltyPoints.push({ label: '中道崩殂而未立储君，致诸王争位', points: -10 });
  }
  // 平衡补丁 B4：京师陷落扣分按治理质量分档。
  // 七维合计≥70（治理尚可）时 -15，否则维持原 -28；摆烂亡国依旧重罚。
  // 亡国/军政败局基础扣分与 foreign_conquest 修正口径。
  if (trigger === 'foreign_conquest' || trigger === 'rebellion_fall') {
    penaltyPoints.push({
      label: `京师陷落，崇元庙失守${wellGoverned ? '（治理尚可，从轻论）' : ''}`,
      points: wellGoverned ? -15 : -28,
    });
  }
  if (trigger === 'royal_coup') {
    penaltyPoints.push({ label: '宗室宫变易主，失御下之道', points: -25 });
  }

  const bonusSum = bonusPoints.reduce((a, b) => a + b.points, 0);
  const penaltySum = penaltyPoints.reduce((a, b) => a + b.points, 0);
  const totalScore = baseSum + bonusSum + penaltySum;

  // 3. 定档区间（85+上谥，60-84平谥，<60下谥；不跨档借用）
  // 鬻爵封顶：juannaStain ≥ 1 默认触发封顶
  // 仅当每一笔鬻爵都有定向用途（juannaEarmarked ≥ juannaStain）才豁免封顶硬锁。
  // 污点本身不取消：每次捐纳照旧扣吏治、留史评讥刺、计入 juannaStain。
  const juannaBlocksUpper = isJuannaCapped(state) && totalScore >= 85;
  // 「苟活高分」修正：朝局崩坏（paixi≤3）或七维合计<70 者，上谥封顶平谥。
  // 仿鬻爵封顶：只在够上谥线时压档，低分照旧下谥；分数照实显示，只是档位受限。
  const governanceBlocksUpper = (paixi <= 3 || baseSum < 70) && totalScore >= 85;
  // 用户拍板：亡国/失位结局（异族入主、民变破京、宗室宫变）最高平谥，不得上谥。
  // 只在够上谥线时压档，平谥区间照旧；总分不扣、B6「虽败犹荣」与无庙号规则不变。
  const lostDynasty = trigger === 'foreign_conquest' || trigger === 'rebellion_fall' || trigger === 'royal_coup';
  const lostBlocksUpper = lostDynasty && totalScore >= 85;
  const tier: '上谥' | '平谥' | '下谥' =
    juannaBlocksUpper || governanceBlocksUpper || lostBlocksUpper
      ? '平谥'
      : totalScore >= 85 ? '上谥' : totalScore >= 60 ? '平谥' : '下谥';

  // 4. 在对应档位内选最贴切单字谥
  // 上谥10字按难度分池：顶级(武明宣成)仅难制、中档(昭孝仁景)两制皆可、普通(康文)仅常制
  const difficulty = getDifficulty(state);
  let upperSubtier: UpperPosthumousSubtier | undefined;
  let chosenChar = tier === '上谥' ? '文' : tier === '平谥' ? '平' : '谬';
  if (tier === '上谥') {
    const allowed = difficulty === 'hard'
      ? new Set(['武', '明', '宣', '成', '昭', '孝', '仁', '景'])
      : new Set(['昭', '孝', '仁', '景', '康', '文']);
    // 条件合格且在本难度上谥池内者，按原优先级取第一个
    const candidates: { char: string; ok: boolean }[] = [
      { char: '武', ok: legacy.territoriesExpanded >= 2 || (junzheng >= 14 && legacy.battlesWon >= 3) },
      { char: '明', ok: paixi >= 14 && legacy.maxNoCrisisStreak >= 20 },
      { char: '宣', ok: lizhi >= 14 && avgMorale >= 78 },
      { char: '成', ok: caizheng >= 14 && state.treasury >= 1800000 },
      { char: '孝', ok: zongshi >= 14 && hasHeir },
      { char: '仁', ok: zaiyi >= 9 && minsheng >= 13 },
      { char: '景', ok: avgThreat <= 1.6 },
      { char: '康', ok: legacy.battlesWon === 0 && minsheng >= 13 },
      { char: '昭', ok: legacy.rebellionsQuelled >= 1 },
    ];
    const hit = candidates.find((c) => allowed.has(c.char) && c.ok);
    // 难制排除康、文后以"景"兜底；常制沿用"文"兜底
    chosenChar = hit?.char ?? (difficulty === 'hard' ? '景' : '文');
    upperSubtier = UPPER_POSTHUMOUS_SUBTIER[chosenChar];
  } else if (tier === '平谥') {
    if (trigger === 'sudden_death' && reignYears < 4) chosenChar = '殇';
    else if (trigger === 'sudden_death' && baseSum < 68) chosenChar = '哀';
    else if (trigger === 'sudden_death' && legacy.disastersTotal >= 3) chosenChar = '愍';
    else if (trigger === 'sudden_death' && minsheng >= 11) chosenChar = '怀';
    else if (trigger === 'sudden_death') chosenChar = '悼';
    else if (lizhi >= 11 && junzheng < 10) chosenChar = '宪';
    else if (factions.qingliu.overLineSeasons > 2 || factions.shijia.overLineSeasons > 2) chosenChar = '德';
    else if (avgTaxRate < 0.72) chosenChar = '简';
    else if (legacy.battlesWon === 0 && legacy.territoriesExpanded === 0) chosenChar = '穆';
    else chosenChar = '平';
  } else {
    if (emperor.unjustExecutions >= 3) chosenChar = '厉';
    else if (legacy.eunuchIsolatedCourt || factions.eunuch.overLineSeasons >= 4) chosenChar = '幽';
    else if (factions.eunuch.power >= factions.eunuch.warningThreshold) chosenChar = '灵';
    else if (legacy.famineCount >= 3 || state.totalRefugees > 12000) chosenChar = '荒';
    else if (emperor.unjustExecutions >= 2) chosenChar = '刺';
    else if (emperor.bypassedShizhongCount >= 6) chosenChar = '炀';
    else if (emperor.frontierRuleViolations >= 2) chosenChar = '丑';
    else chosenChar = '缪';
  }

  // 常制下取得上谥即永久解锁难制（独立于崇元庙录入开关）。
  // 仅正式终局落定（allowHardModeUnlock）才解锁，季末预览或调试评价不得提前解锁。
  if (opts?.allowHardModeUnlock && difficulty === 'normal' && tier === '上谥') unlockHardMode();

  const entry = POSTHUMOUS_TABLE.find((p) => p.char === chosenChar && p.tier === tier) ?? POSTHUMOUS_TABLE.find((p) => p.tier === tier)!;

  // 5. 庙号规则（lostDynasty 已在定档段定义，亡国一律无庙号）
  let templeName: string | null = null;
  if (!lostDynasty && tier !== '下谥') {
    if (trigger === 'natural_end' && hasHeir) {
      if (totalScore >= 92) templeName = legacy.territoriesExpanded >= 2 ? '世宗' : lizhi >= 14 ? '宣宗' : '孝宗';
      else if (totalScore >= 76) templeName = minsheng >= 12 ? '仁宗' : legacy.rebellionsQuelled > 0 ? '昭宗' : '宁宗';
      else templeName = paixi >= 11 ? '穆宗' : minsheng >= 10 ? '德宗' : '顺宗';
    } else if (trigger === 'sudden_death' && hasHeir) {
      templeName = totalScore >= 78 ? '昭宗' : '穆宗';
    }
  }

  const fullTitle = lostDynasty
    ? `${emperor.dynastyName}${entry.char}帝（无庙号）`
    : templeName
    ? `${emperor.dynastyName}${templeName}${entry.char}皇帝`
    : `${emperor.dynastyName}${entry.char}皇帝（无庙号）`;

  // 6. 崇文殿三步谥议（体现派系评价分歧）
  const libuHolder = state.centralOffices.libu_rites.holderId ? state.officials[state.centralOffices.libu_rites.holderId]?.name : '礼部署官';
  const hanlinHolder = state.centralOffices.hanlin_xueshi.holderId ? state.officials[state.centralOffices.hanlin_xueshi.holderId]?.name : '翰林署官';
  const shizhongHolder = state.centralOffices.shizhong.holderId ? state.officials[state.centralOffices.shizhong.holderId]?.name : '门下署官';

  const libuProposal = `【礼部拟谥 · ${libuHolder}】先帝御极${reignYears}载，吏治${lizhi >= 11 ? '尚称清明' : '多有疏失'}，民生${minsheng >= 11 ? '安泰' : '困顿'}。礼部循旧典核议七政，拟上“${entry.char}”字为谥，取“${entry.meaning}”之义${templeName ? `，并请上庙号“${templeName}”入祀崇元庙` : '，依制不请庙号'}。`;

  const hanlinDebate = `【翰林院驳议 · ${hanlinHolder}】臣等参酌士林清议与边将公论：勋贵诸将盛称先帝${junzheng >= 11 ? '御边有方、三军用命' : '边务未靖、将士劳苦'}；地方父老观赋税轻重，言${caizheng >= 11 ? '仓廪充实而民不甚扰' : '征调频仍、隐田未平'}；世家儒臣尤重礼法，${emperor.bypassedShizhongCount > 2 ? `颇讥先帝中旨偾事${emperor.bypassedShizhongCount}次，` : '称先帝尚守三省旧章，'}请门下省再审定谳。`;

  const menxiaReview = `【门下省复核 · ${shizhongHolder}】门下省核验起居注与司农寺、枢密院实录，合七维功过，确合${tier}之格，驳议所陈皆归入史评本纪。准礼部所拟，定谥为“${entry.char}”${templeName ? `，庙号“${templeName}”` : '，削不入庙'}，昭告天下。`;

  // 7. 四段式国史评价
  const dimMeta: { key: keyof LegacyScores; label: string; score: number; max: number; good: string; bad: string }[] = [
    {
      key: 'minsheng',
      label: '民生',
      score: minsheng,
      max: 15,
      good: `任内民心${getQualitativeMorale(avgMorale)}，州县安堵，流民可控`,
      bad: `任内饥荒频仍（${legacy.famineCount}次），流民积至 ${state.totalRefugees.toLocaleString()} 人`,
    },
    {
      key: 'caizheng',
      label: '财政',
      score: caizheng,
      max: 15,
      good: `两税实收稳健，驾崩之际国库尚存银 ${state.treasury.toLocaleString()} 两`,
      bad: `国库屡现赤字（累计 ${legacy.deficitSeasons} 季），两税流失隐田未靖`,
    },
    {
      key: 'lizhi',
      label: '吏治',
      score: lizhi,
      max: 15,
      good: `严核贪墨 ${legacy.corruptionCasesHandled} 案，清丈田亩 ${legacy.landSurveySuccesses} 次，风纪肃然`,
      bad: `中旨偾事 ${emperor.bypassedShizhongCount} 次，违制之议著于史册`,
    },
    {
      key: 'paixi',
      label: '朝局',
      score: paixi,
      max: 15,
      good: `御衡清流、勋贵、世家、豪强与宦官有度，最长连续 ${Math.floor(legacy.maxNoCrisisStreak / 4)} 年无党祸`,
      bad: `派系累计越警戒线 ${totalOverLine} 季，朝堂党争暗流涌动`,
    },
    {
      key: 'zongshi',
      label: '宗室稳定',
      score: zongshi,
      max: 15,
      good: `${hasHeir ? '早定储君、国本巩固，' : ''}宗室礼法秩序井然`,
      bad: `${hasHeir ? '宗室屡有风波' : '储位悬空未定'}，致皇统动荡`,
    },
    {
      key: 'junzheng',
      label: '军政边防',
      score: junzheng,
      max: 15,
      good: `对外胜仗 ${legacy.battlesWon} 次，开疆或改流 ${legacy.territoriesExpanded + legacy.gaituguiliuSuccesses} 处，边患得制`,
      bad: `边军屡挫（败绩 ${legacy.battlesLost} 次），三方边患高企难平`,
    },
    {
      key: 'zaiyi',
      label: '灾异应对',
      score: zaiyi,
      max: 10,
      good: `遇灾 ${legacy.disastersTotal} 次而及时开仓赈济 ${legacy.disastersRelieved} 次，民赖以活`,
      bad: `天灾 ${legacy.disastersTotal} 次仅赈济 ${legacy.disastersRelieved} 次，灾民失所`,
    },
  ];

  const sortedByRatio = [...dimMeta].sort((a, b) => b.score / b.max - a.score / a.max);
  const topTwo = sortedByRatio.slice(0, 2);
  const bottomTwo = sortedByRatio.slice(-2).reverse();

  const notableGoodText = legacy.notableAchievements.slice(-2).join('；');
  const notableBadText = legacy.notableFaults.slice(-2).join('；');

  const p1 = `${fullTitle}，讳${emperor.emperorName}，${emperor.surname}氏。二十岁承继大统，建元“${emperor.eraName}”，凡在位${reignYears}年（${state.turn}季），寿终${emperor.age}岁。${TRIGGER_LABELS[trigger]}。`;
  const p2 = `【功业】帝一生所长，尤在${topTwo[0].label}与${topTwo[1].label}：${topTwo[0].good}；又${topTwo[1].good}。${notableGoodText ? `史册著录：${notableGoodText}。` : ''}`;
  const p3 = `【过失】然观其缺失，则在${bottomTwo[0].label}与${bottomTwo[1].label}：${bottomTwo[0].bad}；且${bottomTwo[1].bad}。${notableBadText ? `朝野非议：${notableBadText}。` : ''}`;
  const p4 =
    tier === '上谥'
      ? `【史臣曰】${emperor.eraName}之治，可谓${entry.meaning}，持衡五派而不失其纲，足垂青史。`
      : tier === '平谥'
      ? `【史臣曰】虽有可称，然未尽善；守成御衡之际，功过相参，后世观之当知帝王持平之难。`
      : `【史臣曰】惜哉，其失在${bottomTwo[0].label}与御下失度，遂致${entry.meaning}，足为百代殷鉴。`;

  // 第7项②：后朝史官评价，仅亡国/宫变三类结局有；追加第五段，p4 本朝史臣曰不动。
  // 纯叙事：不改分数、谥字、庙号，亡国无庙号逻辑维持原样。
  const successorComment = ((): string | undefined => {
    if (trigger === 'foreign_conquest') {
      return `【后朝史臣曰】外族入主，前朝史册归于新主史馆。其论${emperor.eraName}之政，不以正统讳其失：边备积弱而庙堂争衡，财赋耗于党争，卒致社稷倾覆。然其御边诸臣死事者，亦为后朝所录。兴亡之迹，可为守边者戒。`;
    }
    if (trigger === 'rebellion_fall') {
      return `【后朝史臣曰】民军破京，新朝史官修前朝本纪，直书其失：赋敛不均、流民失辑、州县积案不决，民怨积而祸起萧墙。后之论者谓其祸非一日之寒，然亦惜其有善政之端而不得终。`;
    }
    if (trigger === 'royal_coup') {
      return `【后朝史臣曰】宗室逼宫易主，嗣君史臣秉笔记前朝之事：储位久悬、藩王失制、宫闱多隙，遂使强藩得窥神器。其辞虽为新主讳，然于失御之由，亦不能尽掩。`;
    }
    return undefined;
  })();

  // 第7项①：得失之鉴——纯叙事摘录，不参与计分
  const eventTagReview = collectEventTagReview(state);

  return {
    trigger,
    triggerLabel: TRIGGER_LABELS[trigger],
    difficulty,
    upperTier: upperSubtier,
    reignYears,
    finalAge: emperor.age,
    dimensions,
    bonusPoints,
    penaltyPoints,
    totalScore,
    tier,
    posthumousChar: entry.char,
    posthumousMeaning: entry.meaning,
    templeName,
    fullTitle,
    libuProposal,
    hanlinDebate,
    menxiaReview,
    historyParagraphs: [p1, p2, p3, p4],
    successorComment,
    eventTagReview,
  };
}
