/**
 * 优等腾阙折
 *
 * 触发：某地方官连续两届考课皆为「上上」，且本届仍无合例空阙可擢。
 * 处置：不由系统自动顶人，而是由吏部另上一道「腾阙折」，列明其升迁路线上
 * 考等「中」及以下、任期最长的在任官，请圣裁降调腾位（满 55 岁可提前致仕）
 *       准奏后优等官补入该阙。保留「重大人事皆圣裁」的项目根基。
 *
 * 本模块只做候选筛选与折子构造，不修改 state。
 */
import { GameState, Memorial, Official } from '../types/game';
import { formatYear } from '../utils/chrono';
import { AppraisalEntry, appraisalRank } from './governanceAppraisal';
import { isMilitaryOffice, isNextCareerStepOffice } from './promotionRules';
import { requiresTwoAppraisalsForPromotion } from './careerRoutes';
import { isStationInWar } from './retirementRules';
import { isGuardBloodExemptFromDismissal } from './royalPeerageSystem';
import { displayOfficialLabel } from './officeLabel';

/** 提前致仕年龄门槛（与用户拍板一致：满 55 岁才加此选项） */
export const EARLY_RETIRE_AGE = 55;

/**
 * 接任预检回调：由调用方注入（simulation 侧用 appointToOffice 在克隆态试任命）。
 * 这样祖制红线（殿前司不可改授、同知禁转武职、后族典兵、边镇勋贵等）全部复用
 * 既有任免链，本模块不另写一套门槛，避免折子准奏后落不了地。
 */
export type DisplacementAppointCheck = (officeId: string, meritId: string) => boolean;

/**
 * 为优等官挑一位可腾位的在任官：须在其升迁路线的下一迁职上、同文/武轨、
 * 本届考等「中」及以下（appraisalRank ≤ 2）、非战地、非宗室世掌禁军
 * 同类以本任任期最长者优先。确定性排序，不掷骰。
 */
export function findDisplacementTarget(
  state: GameState,
  merit: Official,
  canAppoint?: DisplacementAppointCheck,
): Official | null {
  if (!merit.officeId || merit.status !== 'active') return null;
  const meritMilitary = isMilitaryOffice(merit.officeId, state, merit);
  const targets = Object.values(state.officials).filter((off) => {
    if (off.status !== 'active' || !off.officeId || off.id === merit.id) return false;
    if (!isNextCareerStepOffice(merit.officeId, off.officeId, state)) return false;
    if (requiresTwoAppraisalsForPromotion(merit.officeId, off.officeId, state)
        && (merit.tenureAppraisalCount ?? 0) < 2) return false;
    if (isMilitaryOffice(off.officeId, state, off) !== meritMilitary) return false;
    if (appraisalRank(off) > 2) return false; // 中（2）/中下（1）/下下（0）才可腾
    if (isStationInWar(state, off)) return false;
    if (isGuardBloodExemptFromDismissal(state, off)) return false;
    if (canAppoint && !canAppoint(off.officeId, merit.id)) return false;
    return true;
  }).sort((a, b) =>
    (b.tenureSeasons ?? 0) - (a.tenureSeasons ?? 0)
    || appraisalRank(a) - appraisalRank(b)
    || a.id.localeCompare(b.id));
  return targets[0] ?? null;
}

/** 构造一道优等腾阙折；无人可腾时返回 null，不制造空折。 */
export function buildDisplacementMemorial(
  state: GameState,
  candidates: AppraisalEntry[],
  senderName: string,
  canAppoint?: DisplacementAppointCheck,
): Memorial | null {
  const entries: NonNullable<Memorial['displacementEntries']> = [];
  const lines: string[] = [
    '吏部奏：有臣连考两届俱列上上，才守兼优，而朝无合例空阙可擢。若久抑其级，恐无以劝循吏。'
    + '谨按升迁线路，各择考等在中及以下、本任最久之在任官一员，请旨降调腾位；'
    + '其年及五十五岁者，并得请提前致仕。优等补入之后，腾位者仍候铨选。伏乞圣裁。',
    '',
  ];
  for (const c of candidates) {
    const merit = state.officials[c.officialId];
    if (!merit || merit.status !== 'active' || !merit.officeId) continue;
    const target = findDisplacementTarget(state, merit, canAppoint);
    if (!target || !target.officeId) continue;
    const canRetireEarly = target.age >= EARLY_RETIRE_AGE;
    entries.push({
      meritOfficialId: merit.id,
      meritName: merit.name,
      meritOfficeId: merit.officeId,
      meritOfficeLabel: displayOfficialLabel(state, merit) || '该职',
      targetOfficialId: target.id,
      targetName: target.name,
      targetOfficeId: target.officeId,
      targetOfficeLabel: displayOfficialLabel(state, target) || '该职',
      targetAge: target.age,
      targetTenure: target.tenureSeasons ?? 0,
      ...(target.lastAppraisal ? { targetGrade: target.lastAppraisal } : {}),
      canRetireEarly,
    });
    lines.push(
      `  · ${merit.name}（${displayOfficialLabel(state, merit) || '该职'}，连两考上上）`
      + ` → 拟腾${target.name}（${displayOfficialLabel(state, target) || '该职'}，`
      + `本任${target.tenureSeasons ?? 0}季，考${target.lastAppraisal ?? '未考'}，年${target.age}`
      + `${canRetireEarly ? '，可请致仕' : ''}）。`,
    );
  }
  if (!entries.length) return null;
  const retireCount = entries.filter((e) => e.canRetireEarly).length;
  return {
    id: `mem_displacement_${state.turn}`,
    turn: state.turn,
    kind: 'merit_displacement',
    title: `${state.emperor.eraName}${formatYear(state.year)}吏部优等腾阙奏报`,
    senderName,
    senderOffice: '尚书省吏部',
    senderFaction: 'qingliu',
    displacementEntries: entries,
    body: lines.join('\n'),
    resolved: false,
    choices: [
      {
        id: 'demote_fill',
        label: `准降调腾位，优等补入（${entries.length}员）`,
        costEnergy: 1,
        hint: '被腾者无过降调候补、入待制录，同级阙优先起补；优等者即补其职',
        style: 'primary',
      },
      ...(retireCount > 0 ? [{
        id: 'early_retire',
        label: `年及五十五者提前致仕，优等补入（${retireCount}员）`,
        costEnergy: 1,
        hint: '体面告老、赐半俸，即腾其阙；未满五十五者仍按降调候补办理',
        style: 'secondary' as const,
      }] : []),
      {
        id: 'hold_displacement',
        label: '本届不腾，优等仍记名待擢',
        costEnergy: 1,
        hint: '维持原任、不挤占同僚；连考优等继续记名，日后有阙仍优先',
        style: 'danger',
      },
    ],
  };
}
