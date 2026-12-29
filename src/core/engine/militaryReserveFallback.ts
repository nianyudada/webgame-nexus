/**
 * 武备缺员恩荫兜底：长期和平、武将候补不足且近季有武职正常出缺时
 * 由恩荫台账里有余额的高官上折，请荫子弟一人入武英院教习、散馆后补武职候补，交玩家朱批。
 *
 * 边界：
 * - 只认死亡/致仕/丁忧三类正常出缺，贬官、罢免、迁转、秩满一律不触发
 * - 候选数口径与枢密院「武英院候补名录」一致（三军战功 + 已散馆武备兜底 + 武英院吏员），待诏散馆前不计入
 * - 折的生成与准奏造人均走派生 RNG，零主 RNG 消耗
 * - 玩家可见文案只写「武备久弛」等定性，不露阈值、名额表与内部 ID。
 */
import { FactionId, GameState, Memorial, RecommendedCandidate, YinQuotaRecord } from '../types/game';
import { SeededRng } from './rng';
import { deriveMeritScore } from './meritRanking';
import { takeAdultOffspringOf } from './kejuOffspringSystem';

export const MILITARY_RESERVE_THRESHOLD = 5;
const NORMAL_VACANCY_REASONS = new Set(['death', 'retirement', 'mourning']);

/** 与 nominationSystem.isMilitaryOfficeId 同口径，避免武职空缺误判为文职。 */
function isMilitaryOfficeId(officeId: string): boolean {
  if (/military|defense|expedition|shumishi|dianqiansi/.test(officeId)) return true;
  return /^dao:[^:]+:defense$/.test(officeId);
}

/**
 * 在册武职候补数，与枢密院「武英院候补名录」同一口径。
 * 除战功与恩荫兜底外，武英院武吏候补（吏员迁转·武轨）亦计入
 * 避免武吏已在册仍误触发恩荫兜底折。
 */
export function countMeritReserve(state: GameState): number {
  return (state.talentPool ?? []).filter((t) => {
    if (state.officials[t.id]?.status !== 'reserve') return false;
    // 武备兜底已纳入教习：待诏散馆前不算在册武职候补，散馆后方计入
    if (t.militaryReserve === true && t.inWukeWaiting) return false;
    if (t.source === '三军战功' || t.militaryReserve === true) return true;
    return t.source === '吏员迁转' && t.clerkTrack === '武';
  }).length;
}

/** 当季是否有武职因死亡/致仕/丁忧正常出缺。 */
export function hasNormalMilitaryVacancy(state: GameState): boolean {
  return (state.pendingVacancies ?? []).some(
    (v) => NORMAL_VACANCY_REASONS.has(v.reason) && isMilitaryOfficeId(v.officeId)
  );
}

/** 长期和平：边患不兴、无在征之役、近四季无军报。 */
export function isProlongedPeace(state: GameState): boolean {
  const pressure = (state.frontiers?.beidi?.pressure ?? 50) + (state.frontiers?.xirong?.pressure ?? 50);
  if (pressure / 2 >= 30) return false;
  if ((state.campaigns ?? []).length > 0) return false;
  return !(state.memorials ?? []).some(
    (m) => (m.kind === 'war_report' || m.kind === 'campaign_settlement') && state.turn - m.turn <= 4
  );
}

/** 满足条件才出折；折中预置候选由派生种子生成。 */
export function generateYinMilitaryFallback(state: GameState): Memorial | null {
  if (countMeritReserve(state) >= MILITARY_RESERVE_THRESHOLD) return null;
  if (!hasNormalMilitaryVacancy(state) || !isProlongedPeace(state)) return null;
  const pending = state.memorials.some(
    (m) => !m.resolved && (m.kind === 'yin_military_fallback' || m.kind === 'yin_petition' || m.kind === 'yin_investigation')
  );
  if (pending) return null;

  // 恩荫须为本家族子弟：无适龄成年未仕子者不触发荫叙折
  const ledger: YinQuotaRecord[] = (state.yinLedger ?? []).filter(
    (r) => r.usedThisYear < r.annualQuota && r.lifetimeUsed < r.lifetimeCap
      && state.officials[r.officialId]?.faction !== 'qingliu' // v0.35：清流以科举为唯一入仕途径，不开恩荫
      && Boolean(takeAdultOffspringOf(state, r.officialId))
  );
  // 优先武职高官，其次按台账既有层级顺序
  const record = [...ledger].sort((a, b) => {
    const wa = /经略|防御|钤辖|都监|殿前司|枢密/.test(a.officeLabel) ? 1 : 0;
    const wb = /经略|防御|钤辖|都监|殿前司|枢密/.test(b.officeLabel) ? 1 : 0;
    return wb - wa;
  })[0];
  const patron = record ? state.officials[record.officialId] : undefined;
  if (!record || !patron) return null;
  const realOffspring = takeAdultOffspringOf(state, patron.id);
  if (!realOffspring) return null;

  const rng = new SeededRng(state.rngSeed + state.turn * 31337 + 7);
  const faction: FactionId = patron.faction === 'eunuch' ? 'xungui' : patron.faction;
  // 保留原造名掷骰次数；候选一律结转真实子嗣姓名/年龄/门第，不再从通用姓氏池抽姓。
  rng.next();
  rng.next();
  if (rng.chance(0.5)) rng.next();
  rng.next();
  rng.next();
  const familyNote = `${patron.name}之子，出自${patron.officeLabel}门第`;
  const candidate: RecommendedCandidate = {
    id: `yin_mil_${state.turn}_${patron.id}`,
    name: realOffspring.name,
    faction,
    entryPath: '荫补',
    age: realOffspring.age,
    admin: rng.int(38, 62),
    military: rng.int(56, 78),
    corruption: rng.int(24, 66),
    isNepotism: true,
    hasHiddenCrime: rng.chance(0.3),
    hometownNote: familyNote,
    reputationNote: rng.pick(['少不规则，好驰马射猎', '门第子弟，未历吏事', '雅好文墨，然尚无实政']),
    yinOffspringId: realOffspring.id,
  };

  return {
    id: `mem_yin_mil_${state.turn}_${patron.id}`,
    turn: state.turn,
    kind: 'yin_military_fallback',
    title: `${patron.name}奏请荫补子弟入武备疏`,
    senderName: patron.name,
    senderOffice: patron.officeLabel,
    senderFaction: patron.faction,
    senderId: patron.id,
    body: `臣${patron.name}谨奏：比来武备久弛，行伍积功者寡，诸镇佐贰出缺多由老成物故或告老归第。臣按制得荫子弟一人，今有${familyNote}——${candidate.name}，${candidate.reputationNote}。愿令其入武英院，视同科举三甲教习，散馆后候补武职，听枢密院简授，不敢躐等。臣本品每岁可荫${record.annualQuota}人、终身不过${record.lifetimeCap}人，今岁已用${record.usedThisYear}、终身已荫${record.lifetimeUsed}。伏乞圣裁。`,
    resolved: false,
    choices: [
      { id: 'approve', label: '准奏，入武英院教习', costEnergy: 1, hint: '武备有补，勋贵势力稍长', style: 'primary' },
      { id: 'reject', label: '驳回所请', costEnergy: 1, hint: '寒门武途稍宽，请荫之家记怨', style: 'secondary' },
    ],
    yinPatronId: patron.id,
    yinCandidate: candidate,
    yinFamilyNote: familyNote,
    yinQuotaNote: `本品每岁可荫${record.annualQuota}人，已用${record.usedThisYear}；终身上限${record.lifetimeCap}，已荫${record.lifetimeUsed}。`,
    yinStanceFaction: faction,
  };
}

/** 准奏时以派生 RNG 造人，纯写入。 */
export function createFallbackMilitaryOfficial(state: GameState, cand: RecommendedCandidate) {
  const rng = new SeededRng(state.rngSeed + state.turn * 6151 + cand.name.length);
  return {
    rng,
    meritScore: deriveMeritScore(cand.military, 0),
  };
}
