// ===== 守城战殁累积风险 =====
// 异族围城期间，被围府州及其下辖县/寨/堡的在任文武官员逐季累积战殁风险：
// 武官高于文臣、低级（县/寨/堡）高于高级（府州）、攻势越猛累积越快；城破当季再作一次终判。
// 判定走独立派生散列（siegeId:官员:回合）；战死者清槽、置 dead、生成恤谥折入忠烈。
// 本模块不依赖 simulation.ts，避免与围城推进链路循环依赖。
import { GameState, Official } from '../types/game';
import { SeededRng } from './rng';
import { buildMinisterDossier, buildMinisterShiyiMemorial } from './ministerShiyi';
import { gradeOfOffice } from './promotionRules';
import { isMartialOfficeHint } from '../data/portraits';
import { vacateCountySeat } from './countySeatSync';
import { registerVacancy } from './nominationSystem';
import { registerNanyinForFallen } from './yinSystem';
import { syncKinDeathOnOfficialDeath } from './kinDeathSync';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

type SiegeTier = '猛攻' | '相持' | '挫退';

function stableHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 派生判定：同 siegeId/官员/回合重放一致，不消费主 rng */
function derivedChance(key: string, chance: number): boolean {
  if (chance <= 0) return false;
  return new SeededRng(stableHash(key) >>> 0).chance(chance);
}

interface BesiegedOfficial {
  off: Official;
  isMartial: boolean;
}

/**
 * 圈定被围府州及下辖县/寨/堡的在任文武官员：
 * 府州取 governor/military 两槽，县/寨/堡取知县(寨主/堡监押)与县尉两席。
 */
function besiegedOfficials(state: GameState, prefId: string): BesiegedOfficial[] {
  const out: BesiegedOfficial[] = [];
  const seen = new Set<string>();
  const add = (id: string | null | undefined, martialOverride?: boolean) => {
    if (!id || seen.has(id)) return;
    const off = state.officials[id];
    if (!off || off.status !== 'active' || !off.officeId) return;
    seen.add(id);
    const isMartial = martialOverride ?? isMartialOfficeHint(off.officeId, off.officeLabel);
    out.push({ off, isMartial });
  };
  const pf = state.prefectures[prefId];
  if (pf) {
    add(pf.governorOfficeId ? state.localOffices[pf.governorOfficeId]?.holderId : null, false);
    add(state.localOffices[pf.militaryOfficeId]?.holderId ?? null, true);
  }
  Object.values(state.counties).forEach((c) => {
    if (c.prefectureId !== prefId) return;
    // 寨/堡主官为武职；县知县为文，县尉为武。
    add(c.magistrateOfficialId ?? c.magistrateId, c.type !== '县');
    add(c.marshalOfficialId ?? c.marshalId, true);
  });
  return out;
}

/** 每季风险增量：武高于文、低品（县/寨/堡）高于高品（府州）、攻势越猛越高 */
function riskDelta(state: GameState, off: Official, isMartial: boolean, tier: SiegeTier): number {
  const base = isMartial ? 0.1 : 0.06;
  const tierMul = tier === '猛攻' ? 1.5 : tier === '相持' ? 1 : 0.5;
  const grade = gradeOfOffice(off.officeId ?? '', state);
  const gradeMul = grade >= 6 ? 1.3 : grade <= 5 ? 0.7 : 1;
  return base * tierMul * gradeMul;
}

/** 守城战殁清槽：中央/地方实职在容器清并登记战死空缺，县级清平铺字段，幂等 */
function clearCasualtySlot(state: GameState, off: Official): void {
  const oid = off.officeId;
  if (!oid) return;
  if (oid in state.centralOffices) {
    (state.centralOffices as Record<string, { holderId: string | null }>)[oid].holderId = null;
    registerVacancy(state, oid, 'battle_death');
  } else if (state.localOffices[oid]) {
    state.localOffices[oid].holderId = null;
    registerVacancy(state, oid, 'battle_death');
  } else if (oid.startsWith('county:')) {
    vacateCountySeat(state, off, 'battle_death');
  }
}

/** 生成守城殉国恤谥折：cause 含「阵亡殉国」→ 通谥/忠烈，战事名「守X之役」 */
function appendCasualtyShiyi(state: GameState, off: Official, label: string, campaign: string): void {
  const rng = new SeededRng(stableHash(`${off.id}:${state.turn}:siege_shiyi`) >>> 0);
  const dossier = buildMinisterDossier(state, { ...off, officeLabel: label }, '阵亡殉国', rng, {
    deathCampaignLabel: campaign,
  });
  if (!state.ministerDossiers) state.ministerDossiers = {};
  state.ministerDossiers[off.id] = dossier;
  const libu = Object.values(state.officials).find((o) => o.officeId === 'libu_shangshu' && o.status === 'active')?.name ?? '礼部尚书';
  const hanlin = Object.values(state.officials).find((o) => o.officeId === 'hanlin_xueshi' && o.status === 'active')?.name ?? '翰林学士';
  const menxia = state.officials[state.centralOffices.shizhong?.holderId ?? '']?.name ?? '侍中';
  state.memorials.push(buildMinisterShiyiMemorial(state, dossier, libu, hanlin, menxia));
}

export interface SiegeCasualtyArgs {
  prefId: string;
  prefName: string;
  tier: SiegeTier;
  /** 累积风险台账（围城对象或京兆专用），按官员ID记分 */
  ledger: Record<string, number>;
  /** 判定键前缀，区分各围城/京兆，避免撞序列 */
  siegeId: string;
  /** 城破终判：额外提高当季概率并封顶 0.8；逐季判定封顶 0.5 */
  final?: boolean;
}

/** 本季守城战殁名单（姓名），供围城推进摘要列明 */
export function applySiegeCasualty(state: GameState, args: SiegeCasualtyArgs): string[] {
  const deadNames: string[] = [];
  for (const { off, isMartial } of besiegedOfficials(state, args.prefId)) {
    const id = off.id;
    args.ledger[id] = (args.ledger[id] ?? 0) + riskDelta(state, off, isMartial, args.tier);
    const cap = args.final ? 0.8 : 0.5;
    const chance = clamp(args.ledger[id] + (args.final ? 0.3 : 0), 0, cap);
    const key = `siege_casualty:${args.siegeId}:${id}:${state.turn}:${args.final ? 'final' : 'season'}`;
    if (!derivedChance(key, chance)) continue;
    const fallenLabel = off.officeLabel;
    clearCasualtySlot(state, off);
    off.officeId = null;
    off.status = 'dead';
    off.officeLabel = '守城殉国';
    syncKinDeathOnOfficialDeath(state, off, '守城殉国');
    appendCasualtyShiyi(state, off, fallenLabel, `守${args.prefName}之役`);
    registerNanyinForFallen(state, off, '殉国', isMartial ? '武' : '文', fallenLabel);
    state.chronicle.unshift({
      turn: state.turn, year: state.year, season: state.season,
      category: '军务',
      summary: `${args.prefName}被围，${fallenLabel}${off.name}守城殉国，礼部将议恤谥。`,
      notable: true,
    });
    if (state.chronicle.length > 180) state.chronicle.length = 180;
    if (!state.seasonNotices) state.seasonNotices = [];
    state.seasonNotices.push(`【守城殉国】${fallenLabel}${off.name}殁于${args.prefName}之围。`);
    deadNames.push(off.name);
  }
  return deadNames;
}
