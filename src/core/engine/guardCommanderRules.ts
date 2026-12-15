/**
 * 皇城禁军祖制安置（2026-12-07）
 *
 * 用户拍板口径：
 * - 殿前司都指挥使只由皇室血亲掌；留京皇子（含暂缓不封、非储君）优先；
 *   皇子全就藩或无皇子时起复皇弟；连血亲都没有才由宿卫太监暂署。
 * - 皇子一旦入仕，只建殿前司这一处官员身份，不得被荐举/廷推/擢补为其他官职。
 * - 本模块只负责"安置"这一动作；候选资格判据在 royalPeerageSystem，避免循环依赖。
 */
import { CENTRAL_OFFICES } from '../data/staticData';
import { GameState, Official, RoyalMember } from '../types/game';
import { createOfficial } from './initGame';
import { SeededRng } from './rng';
import {
  canBloodRelativeCommandGuards,
  GUARD_COMMANDER_OFFICE_ID,
  isPrinceInCapital,
} from './royalPeerageSystem';

export interface GuardInstallation {
  kind: 'prince' | 'brother' | 'kin' | 'eunuch';
  name: string;
  note: string;
  officialId: string;
}

const GUARD_LABEL = CENTRAL_OFFICES[GUARD_COMMANDER_OFFICE_ID]?.name ?? '殿前司都指挥使';

/** 名字去重：官员与玉牒全算，避免宗室官员撞名 */
function usedNames(state: GameState): Set<string> {
  const set = new Set<string>();
  Object.values(state.officials ?? {}).forEach((o) => set.add(o.name));
  (state.royals ?? []).forEach((r) => set.add(r.name));
  return set;
}

/** 可接掌禁军的留京皇子（已成年、非储君、未圈禁、未就藩） */
export function eligibleGuardPrinces(state: GameState): RoyalMember[] {
  return (state.royals ?? []).filter(
    (r) => r.relation === '皇子' && r.age >= 16 && isPrinceInCapital(r) && canBloodRelativeCommandGuards(state, r),
  );
}

/** 皇子/皇弟对应的官员 ID（皇弟沿用旧档固定 ID，保证存档兼容） */
function guardOfficialIdFor(royalId: string): string {
  return royalId === 'royal_brother' ? 'off_royal_brother' : `off_royal_guard_${royalId}`;
}

/** 取或建立宗室官员身份：皇子只建这一处，且永不生成其他官职候选 */
function ensureRoyalOfficial(state: GameState, rng: SeededRng, royal: RoyalMember): Official {
  const id = guardOfficialIdFor(royal.id);
  if (state.officials[id]) return state.officials[id];
  const existing = Object.values(state.officials).find((o) => o.royalMemberId === royal.id);
  if (existing) return existing;
  const off = createOfficial(rng, id, 'imperial', usedNames(state), state.emperor.surname, {
    overrideName: royal.name,
    age: Math.max(16, royal.age),
    entryPath: '宗室授爵',
    officeId: GUARD_COMMANDER_OFFICE_ID,
    officeLabel: GUARD_LABEL,
    royalMemberId: royal.id,
    intelLevel: 2,
    minAdmin: 55,
    minMilitary: 72,
    hometownDaoId: 'jingji',
  });
  off.loyalty = 84;
  off.bio = `${royal.title || '皇子'}，奉旨掌皇城禁军。宗室世掌禁军，不预外朝铨选。`;
  state.officials[off.id] = off;
  return off;
}

/** 落座殿前司：清旧 holder、写履历、销空阙账、同步 commandsGuards */
function seatGuardCommander(
  state: GameState,
  off: Official,
  royal: RoyalMember | undefined,
  acting = false,
  actingLabel = '宿卫太监暂署',
): void {
  const currentId = state.centralOffices[GUARD_COMMANDER_OFFICE_ID]?.holderId;
  // 已在任者只同步旗标与空阙账，不重复写履历、不重置任期（如"无皇子时续掌"）
  const alreadySeated = currentId === off.id && off.officeId === GUARD_COMMANDER_OFFICE_ID;
  if (currentId && currentId !== off.id) {
    const prev = state.officials[currentId];
    if (prev) {
      // 宦官暂署被血亲接替：退回候补，不带走禁军身份
      const last = [...(prev.careerHistory ?? [])].reverse().find((r) => r.endTurn === undefined);
      if (last) {
        last.endTurn = state.turn;
        last.seasons = Math.max(1, state.turn - last.startTurn + 1);
      }
      prev.officeId = null;
      prev.officeLabel = prev.status === 'dead' ? `${prev.officeLabel || ''}（已故）`.trim() : '待缺候补';
      if (prev.status !== 'dead') prev.status = 'reserve';
    }
  }
  (state.royals ?? []).forEach((r) => {
    r.commandsGuards = Boolean(royal && r.id === royal.id);
  });
  state.centralOffices[GUARD_COMMANDER_OFFICE_ID] = {
    officeId: GUARD_COMMANDER_OFFICE_ID,
    holderId: off.id,
    vacantSeasons: 0,
  };
  off.officeId = GUARD_COMMANDER_OFFICE_ID;
  off.status = 'active';
  // 2026-12-15：称谓一律用玉牒封号（如「靖安亲王」），不再写「皇弟亲王/皇子亲王」这类身份泛称。
  off.officeLabel = acting
    ? `${GUARD_LABEL}（${actingLabel}）`
    : `${GUARD_LABEL}（${royal?.title || '皇子'}）`;
  if (!alreadySeated) {
    off.tenureSeasons = 0;
    off.careerHistory = [
      ...(off.careerHistory ?? []),
      {
        officeId: GUARD_COMMANDER_OFFICE_ID,
        officeLabel: off.officeLabel,
        startTurn: state.turn,
        seasons: 1,
        acting,
      },
    ];
  }
  if (state.pendingVacancies?.length) {
    state.pendingVacancies = state.pendingVacancies.filter((v) => v.officeId !== GUARD_COMMANDER_OFFICE_ID);
  }
  if (!state.appointedOfficesThisTurn) state.appointedOfficesThisTurn = [];
  if (!state.appointedOfficesThisTurn.includes(GUARD_COMMANDER_OFFICE_ID)) {
    state.appointedOfficesThisTurn.push(GUARD_COMMANDER_OFFICE_ID);
  }
}

/** 宿卫太监暂署：仅无皇室血亲可用时走这里 */
export function installEunuchActingGuard(state: GameState, rng: SeededRng, reason = '皇室血亲无可用者'): GuardInstallation {
  let off = state.officials['off_c_dianqiansi_temp'];
  if (!off) {
    off = createOfficial(rng, 'off_c_dianqiansi_temp', 'eunuch', usedNames(state), state.emperor.surname, {
      officeId: GUARD_COMMANDER_OFFICE_ID,
      officeLabel: `${GUARD_LABEL}（宿卫太监暂署）`,
      intelLevel: 1,
      minAdmin: 48,
      minMilitary: 58,
    });
    state.officials[off.id] = off;
  }
  seatGuardCommander(state, off, undefined, true);
  return {
    kind: 'eunuch',
    name: off.name,
    officialId: off.id,
    note: `${reason}，殿前司禁军暂由宿卫太监${off.name}署理。`,
  };
}

/**
 * 2026-12-15：远支宗室权署——皇子未成年/就藩且皇弟不可用时，先由在京成年远支宗室权署殿前司，
 * 避免直接落到太监掌兵。仅在无血亲（皇子/皇弟）可用时调用；不掷随机。
 */
function eligibleGuardKin(state: GameState): RoyalMember[] {
  return (state.royals ?? []).filter(
    (r) => r.relation === '远支宗室' && r.alive && !r.confined && r.age >= 16 && !r.isCrownPrince,
  );
}

function installKinActingGuard(state: GameState, rng: SeededRng): GuardInstallation | null {
  const kin = eligibleGuardKin(state)[0];
  if (!kin) return null;
  const off = ensureRoyalOfficial(state, rng, kin);
  const actingLabel = `${kin.title || '远支宗室'}权署`;
  seatGuardCommander(state, off, kin, true, actingLabel);
  return {
    kind: 'kin',
    name: kin.name,
    officialId: off.id,
    note: `皇子未及年、皇弟不可用，依祖制由远支宗室${kin.name}（${kin.title || '宗室'}）权署殿前司，待皇子成年交权，不使宦官典兵。`,
  };
}

/**
 * 按祖制优先级安置殿前司：指定皇子 → 任一留京皇子 → 起复皇弟 → 远支宗室权署 → 宦官暂署。
 * 由交权折与空阙兜底调用；不掷随机、不改派系好感，仅完成安置动作。
 */
export function installGuardCommander(
  state: GameState,
  rng: SeededRng,
  preferredRoyalId?: string,
  eunuchReason = '皇室血亲无可用者',
): GuardInstallation {
  const princes = eligibleGuardPrinces(state);
  const preferred = preferredRoyalId
    ? princes.find((r) => r.id === preferredRoyalId)
    : undefined;
  const prince = preferred ?? princes[0];
  if (prince) {
    const off = ensureRoyalOfficial(state, rng, prince);
    seatGuardCommander(state, off, prince);
    return {
      kind: 'prince',
      name: prince.name,
      officialId: off.id,
      note: `钦命留京皇子${prince.name}接掌殿前司禁军，皇弟交还虎符。`,
    };
  }
  const brother = (state.royals ?? []).find((r) => r.id === 'royal_brother' && canBloodRelativeCommandGuards(state, r));
  if (brother) {
    const off = ensureRoyalOfficial(state, rng, brother);
    seatGuardCommander(state, off, brother);
    return {
      kind: 'brother',
      name: brother.name,
      officialId: off.id,
      note: `皇子皆已就藩（或无皇子），依祖制起复皇弟${brother.name}仍掌殿前司禁军。`,
    };
  }
  // 2026-12-15：血亲皆不可用（皇子未成年/就藩、皇弟已罢或薨）时，先由远支宗室权署，
  // 太监仅作最后兜底——避免「皇子未成年就直接给太监掌禁军」。
  const kin = installKinActingGuard(state, rng);
  if (kin) return kin;
  return installEunuchActingGuard(state, rng, eunuchReason);
}
