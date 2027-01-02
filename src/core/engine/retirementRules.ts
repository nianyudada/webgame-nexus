/**
 * 致仕规则（用户定）
 *
 * 品级编号改为 1~6，致仕按「职能层」锚定，与旧 rank1~5 的实际分档等价：
 * - 从四品及以上（正四品、从四品、三级中央、二品……；含四级半转运使）：
 *   65 岁起每年递增概率，70 岁必致。
 *   ramp: 65→10%、66→20%、67→30%、68→40%、69→50%、70→100%（渐进档）
 * - 正五品、正六品（府州与县）：60 岁起每年递增概率，65 岁必致。
 *   ramp: 60→8%、61→16%、62→24%、63→32%、64→40%、65→100%（渐进档）
 * - 三公（荣誉虚衔 rank 1）：只有 75 岁仍未去世才触发致仕（75→100%）。
 * - 两院待制（在录候缺及自此起补者）：致仕年龄按原官品级计算（记于 retirementRefGrade），
 *   不随起补后的新职品级提前必致，以免非考课时期补阙后旋即致仕又添新阙。
 * - 观风参议（observer）：不触发致仕；离任仅"任上死亡 / 三年届满换届 / 玩家罢免"。
 * - 战争豁免：官员任职地（道/州府）正在战事或被占领、且事件未结束前，不触发致仕，不受年龄限制。
 *
 * 概率只在跨年（isNewYear）判定一次，非每季重复掷骰。
 */
import { GameState, Official } from '../types/game';
import { classifyForRetirement } from './officialRelations';
import { SANGONG_TITLES } from './sangongSystem';
import { gradeOfOffice } from './promotionRules';

export interface RetirementVerdict {
  shouldRequest: boolean;
  reason: 'rank3plus' | 'rank4minus' | 'sangong' | 'none';
  age: number;
  chance: number;
  mandatory: boolean;
}

export interface RetirementBand {
  /** 起请致仕年岁 */
  start: number;
  /** 强制致仕年岁 */
  mandatory: number;
  /** 每年递增的概率步长 */
  step: number;
  reason: 'rank3plus' | 'rank4minus';
}

/**
 * 品级 → 致仕档位（单一真相源，数字越小品级越高）：
 * - 从四品及以上（含四级半转运使）：65 起请、70 必致；
 * - 正五品及以下（五、六级）：60 起请、65 必致。
 */
export function retirementBandByGrade(grade: number): RetirementBand {
  return grade <= 4.5
    ? { start: 65, mandatory: 70, step: 0.1, reason: 'rank3plus' }
    : { start: 60, mandatory: 65, step: 0.08, reason: 'rank4minus' };
}

/**
 * 待制按原官品级致仕的计龄依据：
 * - 入录时已记 retirementRefGrade 者直接取用（在录候缺及起补后均沿用）；
 * - 旧档在录待制无此字段者，按其原任官职（displacedFromOfficeId）品级现取，兼容不改档。
 * 返回 undefined 表示非待制，按既有职能层判定。
 */
function retirementRefGradeOf(off: Official, state: GameState): number | undefined {
  if (typeof off.retirementRefGrade === 'number') return off.retirementRefGrade;
  if (off.status === 'reserve' && off.displacedFromOfficeId) {
    return gradeOfOffice(off.displacedFromOfficeId, state);
  }
  return undefined;
}

/** 该官员是否处于战争/占领中的任职地（事件结束前一律豁免致仕） */
export function isStationInWar(state: GameState, off: Official): boolean {
  const info = classifyForRetirement(off, state);
  const daoId = info.daoId;
  const prefId = info.prefId;
  // 本道有进行中的跨季战事（战事结束前一律豁免）
  if (daoId && state.campaigns?.some((c) => c.daoId === daoId)) return true;
  // 任职州府正被异族占领（收复前一律豁免）
  if (prefId && state.prefectures[prefId]?.occupiedBy) return true;
  return false;
}

/** 是否三公出身（在册虚衔，或已起复但仍按三公致仕线计） */
export function isSangongHolder(state: GameState, off: Official): boolean {
  if (off.honoraryTitle && (SANGONG_TITLES as string[]).includes(off.honoraryTitle)) return true;
  if (off.restoredFromSangongTurn !== undefined) return true; // 起复老臣：仍走三公线
  return (state.sangong ?? []).some((r) => r.officialId === off.id && !r.restoredTurn);
}

/** 致仕年龄门槛：普通三公 75，起复后再延 2 年 → 77 */
export function sangongRetirementAge(off: Official): number {
  return off.restoredFromSangongTurn !== undefined ? 77 : 75;
}

/**
 * 是否已过本职能层「必致年龄」（纯判定、零 RNG）。
 * 供候补池与荐举／廷推筛选统一过滤：致仕折已决、年岁到线者不再起复补缺，
 * 杜绝「授任→次年又按年龄必致→再入池」的空转。
 * - 两院待制（及自待制起补者）：按原官品级（retirementRefGrade）档位判定，不因拟补职品级低而提前失效；
 * - 其余候选：officeId 给定时按拟补职位职能层判定（与任官后 evaluateRetirement 的口径一致）；
 *   未给定时按候选自身原职／最近实任履历推定，无履历者按三级兜底。
 * - 观风参议不触发致仕；三公按 75／77 岁线；三公起复、战争豁免等既有特例另行保留。
 */
export function isPastMandatoryRetirementAge(
  state: GameState,
  off: Official,
  officeId?: string,
): boolean {
  const refGrade = retirementRefGradeOf(off, state);
  const refId = refGrade !== undefined
    ? (off.displacedFromOfficeId ?? off.officeId ?? undefined)
    : (officeId ?? off.officeId ?? off.displacedFromOfficeId
      ?? off.careerHistory?.[off.careerHistory.length - 1]?.officeId);
  const probe: Official = refId && refId !== off.officeId ? { ...off, officeId: refId } : off;
  const info = classifyForRetirement(probe, state);
  if (info.sphere === 'observer') return false;
  // 战争豁免：任职地正在战事／被占领者不受年龄必致线约束，仍可照常任事。
  if (isStationInWar(state, off)) return false;
  if (isSangongHolder(state, off)) return off.age >= sangongRetirementAge(off);
  const mandatory = retirementBandByGrade(refGrade ?? info.rank).mandatory;
  return off.age >= mandatory;
}

/**
 * 计算某官员本年是否应上致仕折。
 * 只应在跨年（isNewYear）时调用，保证"逐年判定一次"。
 */
export function evaluateRetirement(state: GameState, off: Official): RetirementVerdict {
  const none: RetirementVerdict = { shouldRequest: false, reason: 'none', age: off.age, chance: 0, mandatory: false };
  if (off.status !== 'active') return none;

  const info = classifyForRetirement(off, state);

  // 观风参议：不入致仕序列（死亡/换届/罢免是唯一离任途径）
  if (info.sphere === 'observer') return none;

  // 战争豁免：不受年龄限制，事件结束前绝不触发
  if (isStationInWar(state, off)) return none;

  // 三公：75 岁触发；危难起复者再延 2 年（77 岁）
  if (isSangongHolder(state, off)) {
    const threshold = sangongRetirementAge(off);
    if (off.age < threshold) return none;
    return { shouldRequest: true, reason: 'sangong', age: off.age, chance: 1, mandatory: true };
  }

  // 待制起补者按原官品级档位；其余按现职职能层档位（同一档位表，单一真相源）
  const band = retirementBandByGrade(retirementRefGradeOf(off, state) ?? info.rank);
  if (off.age < band.start) return none;
  if (off.age >= band.mandatory) {
    return { shouldRequest: true, reason: band.reason, age: off.age, chance: 1, mandatory: true };
  }
  const chance = (off.age - band.start + 1) * band.step; // 一档 65 起 0.1…；二档 60 起 0.08…
  return { shouldRequest: true, reason: band.reason, age: off.age, chance, mandatory: false };
}

/**
 * 致仕折文案：按规则来源给不同称谓，二级官员附"擢为三公"自选选项。
 */
export function buildRetirementMemorial(
  state: GameState,
  off: Official,
  verdict: RetirementVerdict,
  turn: number,
  availableSangongTitles: string[],
): import('../types/game').Memorial {
  const isRank2 = classifyForRetirement(off, state).rank === 2;
  const styleNote =
    verdict.reason === 'sangong'
      ? `臣犬马之齿已及${sangongRetirementAge(off) === 77 ? '七十七' : '七十五'}，精神不逮，久忝荣养之列，恐负朝廷优礼，谨乞骸骨，归老林下。`
      : verdict.mandatory
      ? `臣年已${off.age}，受力就衰，依制当致仕归乡。犬马之力已竭，伏乞陛下恩准，赐半俸以终余年。`
      : `臣年已${off.age}，精力渐衰，恐误公事，依制恳请致仕归乡，伏乞陛下恩准。`;
  const choices: import('../types/game').MemorialChoice[] = [
    { id: 'allow_retire', label: '准请致仕，赐半俸终老', costEnergy: 1, hint: '体面离任并腾出岗位，派系好感上升', style: 'primary' },
  ];
  // 挽留封顶（《官制总叙》）：最多延缓两年，且最终年龄不得超出该品级强制致仕年岁。
  // 已到必致年龄或已延缓满两年者，不再提供挽留选项；纯读字段，零 RNG 消费。
  if (!verdict.mandatory && (off.retainedPastRetirement ?? 0) < 2) {
    choices.push(
      { id: 'retain', label: '下诏挽留继续任事', costEnergy: 1, hint: '留住熟手，然年高体衰、才干渐减且阻塞后进', style: 'secondary' },
    );
  }
  // 二级官员（rank 2）：挽留之外，另可擢为三公以备顾问，延缓其致仕；具体官名由玩家自选。
  if (isRank2 && availableSangongTitles.length > 0) {
    availableSangongTitles.forEach((title) => {
      choices.push({
        id: `promote_sangong:${title}`,
        label: `不准致仕。擢为${title}，侍朕论道，赞襄国猷，毋辞。`,
        costEnergy: 1,
        hint: '清其原职、虚其权而优其禄；保留顾问之益，阻塞后进之弊仍在',
        style: 'primary',
      });
    });
  }
  return {
    id: `mem_ret_${turn}_${off.id}`,
    turn,
    kind: 'retirement_request',
    title: `${off.officeLabel}${off.name}${verdict.reason === 'sangong' ? '乞休' : '乞骸骨请致仕'}折`,
    senderName: off.name,
    senderOffice: off.officeLabel,
    senderFaction: off.faction,
    targetOfficialId: off.id,
    body: `臣${off.name}谨奏：${styleNote}`,
    resolved: false,
    choices,
  };
}
