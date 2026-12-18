/**
 * v2.5 宫变方向二：宗室夺位，禁军护驾（2026-12-17 用户拍板）
 *
 * 设计口径（用户确认）：
 * - 宫变不再硬编码「皇弟掌禁军 + 野心≥85」这一条通道——皇子掌禁军时旧逻辑直接关闭，是断链。
 * - 新判定看政治条件：皇权低落 + 在世怨望宗室；血亲掌禁军是「护驾」力量（降低宫变得逞概率），
 *   太监暂署禁军则護驾无力（提高概率）。禁军回归「守护皇权」设定，不再是风险点本身。
 * - 先上「宗藩异动」折给玩家一季处置窗口；窗口内有效处置（削藩/优礼/整饬禁军）则化解，
 *   未处置且条件仍在才可能触发 royal_coup 提前结局，不直接跳结局。
 * - 保留一次 rng.chance(effectiveCoupChance) 骨架、不新增主 RNG 消费；旧档无 royalCoupAlert 兜底。
 * - 玩家侧只给定性文案，不暴露皇权/怨望阈值、概率与内部 ID。
 *
 * 本模块为纯逻辑真相源：禁军护驾档位、怨望宗室筛选、宫变概率收口、预警折生成与裁决后果集中于此，
 * simulation 只负责在 STEP J 调用，勿在各处另写判定。
 */
import { GameState, Memorial, MemorialChoice, RoyalMember } from '../types/game';
import { GUARD_COMMANDER_OFFICE_ID } from './royalPeerageSystem';
import {
  applyPrincelyHouseToCoupChance,
  notePrincelyHouse,
  PRINCELY_HOUSE_STREAK_REQUIRED,
} from './princelyHouse';
import { royalResidenceIntrigueSource } from './royalResidence';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** 皇权低于此值视为「低落」，宗藩异动折才会酝酿。旧档缺省 50 不触发。 */
export const COUP_AUTHORITY_LOW = 40;
/** 宗室怨望达此值视为「怨望显著」，进入宫变候选。 */
export const COUP_RESENTMENT_HIGH = 70;
/** 宗藩异动折冷却季数：一季处置窗口内不重复上折。 */
export const COUP_WARNING_COOLDOWN = 4;
/**
 * v2.6：「姑置之」后的宽限季数。旧逻辑不清预警且每季都过窗口，条件持续即慢性必反；
 * 姑置后重记预警回合并进入宽限，宽限内不入宫变判定，隐患仍在但不退化成每季重掷。
 */
export const COUP_IGNORE_GRACE_TURNS = 2;

/** 禁军护驾档位：血亲掌军最稳，远支权署次之，空缺/太监暂署最弱。 */
export type GuardShieldTier = 'blood' | 'kin' | 'vacant' | 'eunuch';

/** 各档对宫变概率的乘数（护驾越强，乘数越小）。血亲护驾显著压低，太监暂署明显抬高。 */
export const GUARD_SHIELD_MULTIPLIER: Readonly<Record<GuardShieldTier, number>> = {
  blood: 0.55,
  kin: 0.8,
  vacant: 1.1,
  eunuch: 1.35,
};

/** 档位的玩家可读定性文案（不露数值）。 */
export const GUARD_SHIELD_TEXT: Readonly<Record<GuardShieldTier, string>> = {
  blood: '禁军由皇室血亲执掌，宿卫稳固',
  kin: '禁军由宗室权署，宿卫尚属可用',
  vacant: '禁军主帅久悬，宿卫无人统辖',
  eunuch: '禁军暂由内侍署理，宫禁屏障薄弱',
};

/**
 * v2.5 宫门稽核（宿卫太监）：只作正向护驾加成，绝不新增风险点。
 * 清廉忠诚则宫门出入有度、护驾更稳；缺员/贪鄙/忠诚低一律中性，仅失去加成。
 * 纯函数、零 RNG、不暴露数值与内部 ID。
 */
export function palaceGateShield(state: GameState): { factor: number; text: string } {
  const key = 'suwei_taijian' as keyof GameState['centralOffices'];
  const hid = state.centralOffices?.[key]?.holderId;
  const off = hid ? state.officials?.[hid] : undefined;
  if (!off || off.status !== 'active') return { factor: 1, text: '' };
  if (off.corruption < 40 && off.loyalty >= 60) {
    return { factor: 0.94, text: '；宫门稽核严整，内廷出入有度' };
  }
  return { factor: 1, text: '' };
}

function isBloodRelation(r: RoyalMember | undefined): boolean {
  return Boolean(r && r.alive && !r.isExternal && (r.relation === '皇弟' || r.relation === '皇子'));
}

/**
 * 读当前禁军护驾档位：以殿前司在任者的 royalMemberId 判定血亲/远支，
 * 太监暂署（officeLabel 含「太监」）与空缺归为弱档。零 RNG、只读 state。
 */
export function guardShieldTier(state: GameState): GuardShieldTier {
  const holderId = state.centralOffices?.[GUARD_COMMANDER_OFFICE_ID]?.holderId;
  if (!holderId) return 'vacant';
  const off = state.officials?.[holderId];
  if (!off || off.status === 'dead') return 'vacant';
  const label = off.officeLabel ?? '';
  if (label.includes('太监')) return 'eunuch';
  const royal = off.royalMemberId ? state.royals?.find((r) => r.id === off.royalMemberId) : undefined;
  if (isBloodRelation(royal)) return 'blood';
  if (royal && royal.relation === '远支宗室') return 'kin';
  return 'vacant';
}

/**
 * 在世怨望宗室：非外戚、非储君、未圈禁，怨望或潜邸定性达显著档；取怨望最高者。
 */
export function findResentfulRoyal(state: GameState): RoyalMember | null {
  let best: RoyalMember | null = null;
  let bestScore = 0;
  for (const r of state.royals ?? []) {
    if (!r.alive || r.isExternal || r.isCrownPrince || r.confined) continue;
    const resentment = r.resentment ?? 0;
    const princelyResentful = r.princelyHouse?.pattern === 'resentful';
    if (resentment < COUP_RESENTMENT_HIGH && !princelyResentful) continue;
    const score = resentment + (princelyResentful ? 20 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best;
}

export interface CoupReadiness {
  ready: boolean;
  royal: RoyalMember | null;
  shield: GuardShieldTier;
}

/** 宫变是否具备酝酿条件：皇权低落 + 有怨望宗室。 */
export function coupReadiness(state: GameState): CoupReadiness {
  const royal = findResentfulRoyal(state);
  const authorityLow = (state.imperialAuthority ?? 50) < COUP_AUTHORITY_LOW;
  return { ready: Boolean(royal && authorityLow), royal, shield: guardShieldTier(state) };
}

/**
 * 宫变最终概率：沿用原基准（宫城安全 0.10~0.45）、储君贤能折半、
 * 潜邸+藩王居地经 palaceIntrigueChance 通道收口，再乘禁军护驾档位系数。
 * 一次乘法、零新增 RNG；调用方仍只掷一次 rng.chance。
 */
export function effectiveCoupChance(state: GameState): number {
  const base = clamp(0.25 + (70 - (state.palaceSecurity ?? 60)) / 100, 0.10, 0.45);
  const crownPrince = state.royals?.find((r) => r.alive && r.isCrownPrince);
  const crownPrinceWorthy = Boolean(crownPrince && (crownPrince.talent ?? 0) >= 70);
  const afterCourt = applyPrincelyHouseToCoupChance(
    state,
    crownPrinceWorthy ? base / 2 : base,
    royalResidenceIntrigueSource(state),
  );
  const shield = guardShieldTier(state);
  return clamp(afterCourt * GUARD_SHIELD_MULTIPLIER[shield] * palaceGateShield(state).factor, 0.01, 0.9);
}

/**
 * 是否应派生「宗藩异动」折：条件具备、无在途未决折、且过了冷却。
 * 不掷 RNG、不改 state。
 */
export function shouldRaiseCoupWarning(state: GameState): boolean {
  if (!coupReadiness(state).ready) return false;
  if (state.memorials?.some((m) => m.kind === 'royal_coup_warning' && !m.resolved)) return false;
  const last = state.royalCoupAlert;
  if (last && state.turn - last.turn < COUP_WARNING_COOLDOWN) return false;
  return true;
}

/** v2.6 宫变判定窗口：旧折过季即开；姑置之则另计宽限，宽限内不掷宫变骰。纯读 state、零 RNG。 */
export function isCoupWindowExpired(state: GameState): boolean {
  const alert = state.royalCoupAlert;
  if (!alert || alert.turn >= state.turn) return false;
  if (alert.ignoredTurn === undefined) return true;
  return state.turn > alert.ignoredTurn + COUP_IGNORE_GRACE_TURNS;
}

/** 生成「宗藩异动」折：给玩家一季处置窗口，正文只给定性，不露阈值/概率/ID。 */
export function buildCoupWarningMemorial(state: GameState): { memorial: Memorial; notice: string } | null {
  if (!shouldRaiseCoupWarning(state)) return null;
  const { royal, shield } = coupReadiness(state);
  if (!royal) return null;
  const senderId = state.centralOffices.zongzheng_qing?.holderId;
  const sender = senderId ? state.officials[senderId]?.name : undefined;
  const shieldText = GUARD_SHIELD_TEXT[shield] + palaceGateShield(state).text;
  const title = `${royal.title || '宗室'}${royal.name}异动预警`;
  const choices: MemorialChoice[] = [
    { id: 'coup_appease', label: '优礼慰抚，赐第留京，释其怨望', style: 'primary', hint: '厚恩释怨，暂解干戈；然宗室尾大之患未根除' },
    { id: 'coup_reduce', label: '裁抑藩礼，削其仪卫与食邑', style: 'danger', hint: '强硬削藩，怨望更深，或逼其铤而走险' },
    { id: 'coup_guard', label: '整饬禁军，以血亲宿卫宫禁', style: 'primary', hint: '巩固护驾屏障，压低生变之机；需有可用宗室血亲' },
    { id: 'coup_ignore', label: '姑置之，徐徐图之', style: 'secondary', hint: '暂不处置，宽限数季后仍可能再生事端' },
  ];
  const memorial: Memorial = {
    id: `royal_coup_warning_${state.turn}_${royal.id}`,
    turn: state.turn,
    kind: 'royal_coup_warning',
    title,
    senderName: sender ?? '宗正寺卿',
    senderOffice: '宗正寺',
    senderFaction: 'imperial',
    targetRoyalId: royal.id,
    urgent: true,
    body:
      `宗正寺密奏：${royal.title || '宗室'}${royal.name}近来怨望形于颜色，交结宾客，踪迹可疑。` +
      `今上威权稍替，宫禁之守——${shieldText}。臣恐日久生变，谨先奏闻，伏乞陛下早为之所，` +
      `以一季之期定策，庶几消弭于未形。`,
    choices,
    resolved: false,
  };
  return {
    memorial,
    notice: `宗正寺密奏${royal.name}异动，宫禁宿卫之况须及早定策。`,
  };
}

/**
 * 裁决「宗藩异动」折的后果，返回定性 resolutionNote。
 * 有效处置（优礼/削藩/整饬禁军）化解本轮危机并清预警；姑置之则保留隐患，来季仍可触发。
 * 只调既有状态字段与函数，不新增主 RNG、不暴露数值。
 */
export function applyCoupWarningDecision(
  state: GameState,
  mem: Memorial,
  choiceId: string,
  installGuard: (preferredRoyalId?: string) => { note: string } | null,
): string {
  const royal = mem.targetRoyalId ? state.royals?.find((r) => r.id === mem.targetRoyalId) : undefined;
  if (!royal) {
    return '该宗室已不在玉牒，异动之奏留中归档。';
  }
  if (choiceId === 'coup_appease') {
    royal.resentment = clamp((royal.resentment ?? 0) - 45, 0, 100);
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 3, 0, 100);
    // v2.6：只降怨望数值而不改潜邸标签时，findResentfulRoyal 仍会因 resentful 标签继续选中该宗室。
    // 走潜邸白名单唯一写入口强制转为安邸守礼，并按满滞回计数，避免下一季被候选标签重新抬回。
    if (royal.princelyHouse?.pattern === 'resentful') {
      notePrincelyHouse(state, royal.id, 'quiet', true);
      // 旧档或非「皇子」宗室不走潜邸白名单入口，直接清正式标签与候选，避免继续入怨望候选。
      if (royal.princelyHouse?.pattern === 'resentful') {
        royal.princelyHouse.pattern = 'quiet';
        royal.princelyHouse.candidate = 'quiet';
        royal.princelyHouse.streak = PRINCELY_HOUSE_STREAK_REQUIRED;
        royal.princelyHouse.sinceTurn = state.turn;
      }
    }
    return `优礼${royal.name}，赐第留京、厚加慰抚，怨望稍解，潜邸敛迹，宫中图谋暂息。`;
  }
  if (choiceId === 'coup_reduce') {
    royal.resentment = clamp((royal.resentment ?? 0) + 15, 0, 100);
    state.imperialAuthority = clamp((state.imperialAuthority ?? 50) + 2, 0, 100);
    return `裁抑${royal.name}藩礼、削其仪卫食邑；威权稍振，此番异动暂息，然结怨已深，来日仍须防闲。`;
  }
  if (choiceId === 'coup_guard') {
    const result = installGuard();
    if (!result) return '欲以血亲宿卫，然无可用宗室血亲，禁军未能改易，此策落空。';
    const tier = guardShieldTier(state);
    const followup = tier === 'blood' || tier === 'kin'
      ? '宫禁屏障既固，变起仓促之机大减。'
      : '然未得血亲宿卫，护驾仍薄，隐患未除。';
    return `整饬禁军，${result.note}${followup}`;
  }
  // coup_ignore：姑置之——保留隐患但重记预警回合并进入宽限，避免每季重掷宫变骰。
  state.royalCoupAlert = { turn: state.turn, royalId: royal.id, ignoredTurn: state.turn };
  return `姑置${royal.name}异动于不问，宫中图谋未息，宽限数季后仍须留意。`;
}
