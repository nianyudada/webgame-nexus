/**
 * P2 慢变量统一修正出口（2026-12-03 用户定稿）。
 *
 * 硬约束：
 * - 所有来自「举荐信用 / 派系 stanceTrend / 阶段国策 / 乡绅模式 / 皇子潜邸 /
 *   县令依附度 / 地方积案」的系数修正，一律经 clampP2Modifier 收口后再作用于判定，
 *   禁止散落在各分支里各写上限。
 * - 每个通道独立硬边界，多个 buff 叠加后仍不得越界（正反两端都钳）。
 * - 只输出概率 / 系数类偏移，禁止直接替换 rebellionThreshold、factionCrisisThreshold
 *   等危机阈值常量；阈值本身仍由原有规则控制。
 * - 玩家侧只给定性文案，不暴露通道数值。
 */

export type P2ModifierChannel =
  | 'recommendDoubt'      // 举荐名单自带疑点概率修正
  | 'impeachmentHeat'     // 御史主动关注度（自动弹劾目标打分修正）
  | 'vetoChance'          // 封驳概率修正（P2-④ 预留）
  | 'appeaseGain'         // 安抚接受系数修正（P2-④ 预留）
  | 'clearLandResistance' // 清丈阻力修正（P2-② 预留）
  | 'gentryTipChance'     // 乡绅互检线索概率修正（P2-② 预留）
  | 'localUnrest'         // 地方抗税/流民压力修正（P2-② 预留）
  | 'palaceIntrigueChance' // P2-⑤ 皇子潜邸对最终宫变概率的微调
  | 'guardDrill'          // 第5项② 营伍风气对校阅士气收益的修正（整数档）
  | 'guardCombat'         // 第5项② 营伍风气对禁军实战倍率的修正
  | 'guardSecurity'       // 第5项② 营伍风气对宫城安全分的修正（整数档）
  | 'tributeQuality'      // 第5项③ 亲我倾向对朝贡成色的修正
  | 'marketThreshold'     // 第5项③ 亲我倾向对开市门槛的修正（整数档）
  | 'breachChance';       // 第5项③ 亲我倾向对背盟基础概率的修正

/** 各通道硬边界：[下限, 上限]。P2-① 只启用前两项，其余为后续模块预留。 */
const CHANNEL_BOUNDS: Record<P2ModifierChannel, readonly [number, number]> = {
  recommendDoubt: [-0.10, 0.15],
  impeachmentHeat: [-2, 3],
  vetoChance: [-0.05, 0.05],
  appeaseGain: [-0.20, 0.20],
  clearLandResistance: [-0.08, 0.12],
  gentryTipChance: [-0.08, 0.12],
  localUnrest: [-2, 3],
  palaceIntrigueChance: [-0.04, 0.04],
  guardDrill: [-3, 2],
  guardCombat: [-0.06, 0.04],
  guardSecurity: [-4, 3],
  tributeQuality: [-0.15, 0.15],
  marketThreshold: [-6, 6],
  breachChance: [-0.012, 0.012],
};

/**
 * 统一钳位：多路修正源相加后收口到通道硬边界。
 * 传入 undefined / NaN 视为 0，兼容旧档与未启用模块。
 */
export function clampP2Modifier(channel: P2ModifierChannel, ...sources: (number | undefined)[]): number {
  const [min, max] = CHANNEL_BOUNDS[channel];
  const raw = sources.reduce<number>((sum, v) => sum + (typeof v === 'number' && Number.isFinite(v) ? v : 0), 0);
  return Math.min(max, Math.max(min, raw));
}

/** 模块开关：不存档，仅供基线对照组 / 实验组在诊断里切换。 */
export const P2_FLAGS = {
  recommendationCredit: true,
  gentryPattern: true,
  /** P2-③ 国是方针；用户口径 nationalPolicyEnabled。关闭时整套候选生成、修正、惩罚、迁移短路。 */
  nationalPolicy: true,
  /** P2-④ 派系倾向；用户口径 stanceTrendEnabled。关闭时埋点、结算、修正、展示、迁移全部短路。 */
  stanceTrend: true,
  /** P2-⑤ 皇子潜邸；关闭时埋点、结算、宫变修正、展示、迁移全部短路。 */
  princelyHouse: true,
  /** 2026-12-05 钱粮承办官可靠度（第二批）；关闭时生成、修正、展示全部短路。与勾当官可靠度独立。 */
  clerkReliability: true,
  /** 第4项 县令地方依附度；关闭时生成、慢变量、上报偏差、转任脉冲全部短路。 */
  countyAttachment: true,
  /** 第4项 地方积案；关闭时生成、推进、发酵事件与 localUnrest 修正全部短路。 */
  localCaseBacklog: true,
  /** 第5项② 禁军营伍风气；关闭时生成、漂移、三处修正、展示、校验全部短路。 */
  barrackMood: true,
  /** 第5项③ 异族亲我倾向；关闭时生成、扰动、三处修正、展示、校验全部短路，旧外交变量零偏移。 */
  proOurInclination: true,
  /** 第6项① 宫闱联络；关闭时周期风闻、高怨望追加、展示、校验全部短路。 */
  palaceLiaison: true,
  /** 第6项② 藩王居地三选一；关闭时候选生成、折子、宫变修正、展示、校验全部短路。 */
  royalResidence: true,
  /** 第6项③ 质子与和亲公主风闻；关闭时字段写入、季末产出、校验全部旁路。 */
  diplomaticRumor: true,
  /** 第7项① 事件定性标签；关闭时埋点、摘录、校验全部旁路，回到无标签旧行为。 */
  eventTag: true,
  /** 第7项③ 鬻爵定向封顶例外；关闭时记账与豁免短路，回到 stain>=1 即封顶的旧行为。 */
  juannaEarmark: true,
  /** v2.2 派系坐大硬后果；关闭时连续越线计数仍写，但所有实祸修正与质变折短路。 */
  factionEntrenchment: true,
} as const;

export type P2ModuleId = keyof typeof P2_FLAGS;

/** 诊断用：切换单个 P2 模块的生效状态。 */
export function setP2ModuleEnabled(module: P2ModuleId, enabled: boolean): void {
  (P2_FLAGS as Record<P2ModuleId, boolean>)[module] = enabled;
}
