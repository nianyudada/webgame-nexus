// ===== 2026-11-21：三师（太尉/司徒/司空）荣养虚衔系统 =====
// 只拿俸禄、可议政、无实权；不听其言不影响派系；危难可起复。
import { GameState, Memorial, Official, SanshiRecord, SanshiTitle } from '../types/game';
import { SeededRng } from './rng';
import { FACTION_META, CENTRAL_OFFICES } from '../data/staticData';
import { ECONOMY_SCALE, formatSilver } from './economyScale';
import { namedOfficeSender } from './officeLabel';
import { registerVacancy } from './nominationSystem';

export const SANSHI_TITLES: SanshiTitle[] = ['太尉', '司徒', '司空'];

/**
 * 三师资格（单一真相源，界面不示）：仅二品官员——三省长官与枢密使。
 * 2026-12-15 三公甲：剔除同知枢密院事（2.5 品文臣，不合「仅二级」，且文臣不当授太尉）。
 * 文武对应：太尉限武（枢密使）、司徒/司空限文（尚书令/中书令/侍中）。
 */
const ELIGIBLE_OFFICES = ['shangshuling', 'zhongshuling', 'shizhong', 'shumishi'];
const CIVIL_OFFICES = ['shangshuling', 'zhongshuling', 'shizhong'];

export function isSanshiEligible(off: Official): boolean {
  return !!off.officeId && ELIGIBLE_OFFICES.includes(off.officeId);
}

/** 按官员文武资格选对应三公衔：枢密使→太尉（武），三省长官→司徒/司空（文）；不合则 null */
export function eligibleSanshiTitle(state: GameState, off: Official): SanshiTitle | null {
  if (!isSanshiEligible(off)) return null;
  const held = occupiedSanshiTitles(state);
  const pool: SanshiTitle[] = off.officeId === 'shumishi' ? ['太尉'] : ['司徒', '司空'];
  return pool.find((t) => !held.has(t)) ?? null;
}

/** 三公每衔只授一人；起复者以本衔代摄政事、衔仍不空，已有未决荣养奏章者亦视为不空 */
function occupiedSanshiTitles(state: GameState): Set<SanshiTitle> {
  // 起复记录（带 restoredTurn）依旧占衔：代摄期间本衔不授他人，事毕归老仍居原衔，杜绝同衔双人。
  const held = new Set<SanshiTitle>((state.sanshi ?? []).map((r) => r.title));
  (state.memorials ?? []).forEach((m) => {
    if (m.kind === 'sanshi_promotion' && !m.resolved && m.sanshiTitle) held.add(m.sanshiTitle);
  });
  return held;
}

/** 某三公职位是否空缺 */
export function vacantSanshiTitle(state: GameState): SanshiTitle | null {
  const held = occupiedSanshiTitles(state);
  return SANSHI_TITLES.find((t) => !held.has(t)) ?? null;
}

/** 全部空缺的三公职位（供致仕折"擢为三公"让玩家自选） */
export function vacantSanshiTitles(state: GameState): SanshiTitle[] {
  const held = occupiedSanshiTitles(state);
  return SANSHI_TITLES.filter((t) => !held.has(t));
}

/** 三师年俸（国库支出，每季） */
export const SANSHI_QUARTERLY_SALARY = 400 * ECONOMY_SCALE;

/** 危难判定：京畿/边道危机、国库枯竭、亡国边缘时才允许起复 */
export function isNationalCrisis(state: GameState): boolean {
  const frontierInCrisis = Object.values(state.frontiers).some((f) => (f.pressure ?? 0) >= 80);
  const treasuryLow = state.treasury < 60000;
  const rebellionHigh = state.rebellionPressure >= 75;
  const doomNear = (state.doomTurns ?? 0) >= 2;
  return frontierInCrisis || treasuryLow || rebellionHigh || doomNear;
}

/** 生成三师荣养奏章（吏部奏请升任不听话的重臣） */
export function buildSanshiMemorial(state: GameState, off: Official, title: SanshiTitle): Memorial {
  const vacated = off.officeLabel;
  const factionName = FACTION_META[off.faction]?.name ?? '该派';
  return {
    id: `sanshi_${off.id}_${state.turn}`,
    kind: 'sanshi_promotion',
    turn: state.turn,
    title: `荣养重臣：升${off.name}为${title}`,
    ...namedOfficeSender(state, 'libu_personnel', {
      senderName: '吏部尚书', senderOffice: '吏部', senderFaction: 'qingliu',
    }),
    body:
      `吏部奏：${factionName}${vacated}${off.name}，久居要津，政见与圣意多违，去之则牵动朝局，留之则掣肘庶政。` +
      `臣等议：宜升为${title}，位极人臣而虚其权——优其禄秩，使得从容议政；军国实权，则归三省枢密。` +
      `如此则恩礼不失，朝纲无扰。伏请陛下裁断。`,
    resolved: false,
    urgent: false,
    targetOfficialId: off.id,
    sanshiTitle: title,
    formerOfficeLabel: vacated,
    choices: [
      { id: 'approve', label: `准奏，升${off.name}为${title}（荣养）`, style: 'primary', hint: '本人忠诚与派系好感提升；失去其行政效力；国库增一份年俸' },
      { id: 'reward', label: '准奏，并从内帑另加恩赏', style: 'primary', hint: '额外提升忠诚与派系好感；耗内帑' },
      { id: 'reject', label: '不准，仍留原任', style: 'secondary' },
    ],
  };
}

/** 执行升任三公：每衔只授一人，满员/同衔已授/本人已在册则拒绝。成功返回 true。 */
export function promoteToSanshi(state: GameState, officialId: string, title: SanshiTitle, withReward: boolean): boolean {
  const off = state.officials[officialId];
  if (!off) return false;
  // 同一官衔只能一人担任；起复代摄者本衔未空，归老仍归原衔，故一并不许再授；已在册者不得重复荣养
  if ((state.sanshi ?? []).some((r) => r.title === title || r.officialId === officialId)) return false;
  const record: SanshiRecord = {
    officialId,
    name: off.name,
    title,
    promotedTurn: state.turn,
    formerOfficeLabel: off.officeLabel,
    formerOfficeId: off.officeId ?? undefined,
    faction: off.faction,
  };
  if (!state.sanshi) state.sanshi = [];
  state.sanshi.push(record);

  // 清出原实职
  if (off.officeId && state.centralOffices[off.officeId as keyof typeof state.centralOffices]) {
    const slot = state.centralOffices[off.officeId as keyof typeof state.centralOffices];
    if (slot.holderId === officialId) {
      slot.holderId = '';
      slot.vacantSeasons = 0;
    }
  }
  off.officeId = null;
  off.officeLabel = `${title}（荣养虚衔）`;
  off.honoraryTitle = title;
  off.tenureSeasons = 0;

  // 基础提升：忠诚 +18，派系好感 +6
  off.loyalty = Math.min(100, off.loyalty + 18);
  if (state.factions[off.faction]) {
    state.factions[off.faction].favor = Math.min(100, state.factions[off.faction].favor + 6);
  }
  // 内帑额外恩赏：忠诚再 +12，派系好感再 +6，耗内帑 16,000两
  if (withReward && state.imperialPurser && state.imperialPurser.balance >= 16000) {
    state.imperialPurser.balance -= 16000;
    state.imperialPurser.totalBribes = (state.imperialPurser.totalBribes ?? 0) + 16000;
    off.loyalty = Math.min(100, off.loyalty + 12);
    if (state.factions[off.faction]) {
      state.factions[off.faction].favor = Math.min(100, state.factions[off.faction].favor + 6);
    }
  }
  return true;
}

/** 危难起复可选的实职：原职优先，其次三师资格职，再补空缺的道级要职（最多 6 项） */
export function sanshiRestoreOptions(state: GameState, officialId: string): Array<{ officeId: string; label: string; incumbentName?: string; note?: string }> {
  const rec = state.sanshi?.find((r) => r.officialId === officialId && !r.restoredTurn);
  const off = state.officials[officialId];
  if (!rec || !off) return [];
  const out: Array<{ officeId: string; label: string; incumbentName?: string; note?: string }> = [];
  const seen = new Set<string>();
  const holderOf = (oid: string): string | undefined => {
    if (oid in state.centralOffices) {
      const id = state.centralOffices[oid as keyof typeof state.centralOffices].holderId;
      return id ? state.officials[id]?.name ?? undefined : undefined;
    }
    const id = state.localOffices[oid]?.holderId;
    return id ? state.officials[id]?.name ?? undefined : undefined;
  };
  const add = (oid: string, note?: string) => {
    if (!oid || seen.has(oid) || out.length >= 6) return;
    const isCentral = oid in state.centralOffices;
    if (!isCentral && !state.localOffices[oid]) return;
    const def = isCentral ? CENTRAL_OFFICES[oid as keyof typeof CENTRAL_OFFICES] : undefined;
    if (def?.lockedFaction && def.lockedFaction !== off.faction) return; // 专属官职不合出身
    const localLabel = oid.startsWith('dao:')
      ? `${state.daos[oid.split(':')[1] as keyof typeof state.daos]?.name ?? ''}${oid.endsWith(':civil') ? '观察使' : '防御使'}`
      : oid;
    const label = def?.name ?? localLabel;
    seen.add(oid);
    out.push({ officeId: oid, label, incumbentName: holderOf(oid), note });
  };
  // 1. 荣养前的原实职
  const formerId = rec.formerOfficeId ?? (off.careerHistory ?? []).slice().reverse().find((r) => r.officeLabel === rec.formerOfficeLabel)?.officeId;
  if (formerId) add(formerId, '荣养前原职');
  // 2. 三师资格实职（三省长官 + 枢密院二使）
  ELIGIBLE_OFFICES.forEach((oid) => add(oid));
  // 3. 空缺的道级要职
  Object.values(state.daos).forEach((dao) => {
    if (out.length >= 6) return;
    add(`dao:${dao.id}:civil`, dao.name);
    if (out.length < 6) add(`dao:${dao.id}:defense`, dao.name);
  });
  return out;
}

/**
 * 危难起复：标记三师起复、清虚衔、扣起复资与好感回落。
 * 真正授职由调用方走 appointToOffice（含占任者入备选池），本函数只处理三师册与个人标记。
 * - 一生只起复一次：sanshiRestoredOnce 为真则拒绝
 */
export function restoreSanshi(state: GameState, officialId: string, officeId?: string): boolean {
  if (!isNationalCrisis(state)) return false;
  const rec = state.sanshi?.find((r) => r.officialId === officialId && !r.restoredTurn);
  const off = state.officials[officialId];
  if (!rec || !off || off.sanshiRestoredOnce) return false;
  // 起复代价：国库拨付起复仪从之资
  state.treasury = Math.max(0, state.treasury - 12000);
  // 忠诚好感部分回落（起复不是纯恩赏）
  off.loyalty = Math.max(0, off.loyalty - 12);
  if (state.factions[off.faction]) {
    state.factions[off.faction].favor = Math.max(0, state.factions[off.faction].favor - 5);
  }
  off.honoraryTitle = undefined;
  off.restoredFromSanshiTurn = state.turn;
  off.sanshiRestoredOnce = true;
  rec.restoredTurn = state.turn;
  rec.restoredToOfficeId = officeId;
  // 保留册中记录（带 restoredTurn），不再计入空阙；归老时可据此恢复原三师衔
  return true;
}

/** 国难平息后老臣请归：回三师荣养册、清实职、恢复虚衔；一生仅起复一次，归老后不可再起复 */
export function returnElderToSanshi(state: GameState, officialId: string): boolean {
  const off = state.officials[officialId];
  const rec = (state.sanshi ?? []).find((r) => r.officialId === officialId && r.restoredTurn);
  if (!off || !rec || off.status !== 'active') return false;
  if (off.officeId && off.officeId in state.centralOffices) {
    state.centralOffices[off.officeId as keyof typeof state.centralOffices].holderId = null;
    registerVacancy(state, off.officeId, 'retirement');
  } else if (off.officeId && state.localOffices[off.officeId]) {
    state.localOffices[off.officeId].holderId = null;
    registerVacancy(state, off.officeId, 'retirement');
  }
  off.officeId = null;
  off.officeLabel = `${rec.title}（荣养虚衔）`;
  off.honoraryTitle = rec.title;
  off.tenureSeasons = 0;
  rec.restoredTurn = undefined;
  rec.restoredToOfficeId = undefined;
  return true;
}

/** 每季结算三师俸禄（国库支出） */
export function settleSanshiSalaries(state: GameState): number {
  const count = state.sanshi?.length ?? 0;
  const cost = count * SANSHI_QUARTERLY_SALARY;
  if (cost > 0) {
    state.treasury = Math.max(0, state.treasury - cost);
    state.lastSeasonExpense = (state.lastSeasonExpense ?? 0) + cost;
  }
  return cost;
}
