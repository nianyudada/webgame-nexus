/**
 * 县级官员实体化（2026-12-05）
 *
 * 基线：
 * - 开局约 92 县县令原有真名与 mag_${countyId} 代号 ID，但不在 officials 字典，
 *   导致升迁后卷宗无处可查。本模块按 county 既有平铺字段确定性补建 Official，
 *   不额外消耗 rng（固定种子 AB 基线零漂移）。
 * - 以 mag_${countyId} 作为 Official.id（不改原 ID），保住编年/依附度的历史连续性。
 * - 性格、入仕途径、家族等隐藏字段由 id 稳定哈希派生，非随机、不展示数值。
 * - officeId 统一前缀 `county:${countyId}`（原 ct: 前缀在 territoryNamingSystem 收口）。
 */
import { CountyData, FactionId, GameState, Official, PersonalityType } from '../types/game';
import { FACTION_META } from '../data/staticData';
import { openCareer } from './nominationSystem';
import { deriveCounterIntelTrait, deriveHiddenTrait, deriveHiddenSecrets } from './evidenceIntegrity';
import { deriveExamCohort } from './mentorNetwork';

/** FNV-1a 32-bit，按 id 派生确定性选择（与 countyMarshalMigration 同款） */
function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const PERSONALITIES: PersonalityType[] = ['strong', 'steady', 'weak', 'adaptable', 'upright', 'greedy'];
const ENTRY_PATHS: Official['entryPath'][] = ['科举', '荫补', '荫补', '吏员迁转']; // v2.6：举荐不再作为入仕来源

/**
 * 由 county 现有字段构造县令 Official；纯函数，不改 state、不掷骰。
 * 姓名沿用 county.magistrateName（开局已生成且全局去重），不重新起名。
 */
export function buildCountyOfficial(state: Pick<GameState, 'turn'>, county: CountyData): Official | null {
  if (!county.magistrateName) return null;
  const id = county.magistrateOfficialId ?? county.magistrateId;
  if (!id) return null;
  const h = hashId(id);
  const faction = (county.magistrateFaction ?? 'qingliu') as FactionId;
  const admin = county.magistrateAdmin ?? 60;
  const corruption = county.magistrateCorruption ?? 30;
  const tenure = county.magistrateTenure ?? 1;
  const personality = PERSONALITIES[h % PERSONALITIES.length];
  const entryPath = ENTRY_PATHS[(h >>> 8) % ENTRY_PATHS.length];
  const label = `${county.name}${county.type === '县' ? '知县' : county.type === '寨' ? '寨主' : '堡监押'}`;
  const off: Official = {
    id,
    name: county.magistrateName,
    faction,
    entryPath,
    age: 38 + ((h >>> 12) % 25),          // 38–62，确定性（v0.34：久居原级者年岁可偏长，低于 65 必致线）
    lifespan: 68 + ((h >>> 18) % 12),     // 68–79，确定性
    admin,
    military: county.type === '县' ? 30 + ((h >>> 4) % 30) : 55 + ((h >>> 4) % 30),
    prestige: 28 + ((h >>> 6) % 24),
    ambition: 32 + ((h >>> 10) % 36),
    loyalty: 58 + ((h >>> 14) % 26),
    corruption,
    intelLevel: 0,
    status: 'active',
    officeId: `county:${county.id}`,
    officeLabel: label,
    tenureSeasons: tenure,
    careerHistory: [],
    lastAppraisal: undefined,
    hasHeir: ((h >>> 20) % 5) !== 0,
    bio: `${entryPath}出身，${FACTION_META[faction]?.name ?? '各派'}脉络，见任${label}。`,
    hometownDaoId: county.daoId,
    personality,
    isLoneOfficial: false,
  };
  off.counterIntel = deriveCounterIntelTrait(off.id, off.personality, off.corruption, off.faction);
  // 2026-12-09：县级官同样派生黑箱档案，供澄闻殿逐级披露（纯 id hash，不消费 rng）。
  const hiddenTrait = deriveHiddenTrait(off.id, off.corruption, off.admin, off.military, off.personality);
  if (hiddenTrait) off.hiddenTrait = hiddenTrait;
  const hiddenSecrets = deriveHiddenSecrets(off.id, off.corruption, off.scandalFlag, off.ambition);
  if (hiddenSecrets) off.hiddenSecrets = hiddenSecrets;
  const cohort = deriveExamCohort(off.id, off.entryPath);
  if (cohort !== undefined) off.examCohort = cohort;
  // 履历：本任起始季 = 当前季 − 已历季数 + 1（clamp ≥1）
  openCareer(off, off.officeId!, label, Math.max(1, state.turn - tenure + 1), false, tenure);
  return off;
}

/** 若县令实体缺失则补建并登记；返回是否补建 */
export function ensureCountyOfficial(
  state: Pick<GameState, 'turn' | 'officials'>,
  county: CountyData,
): boolean {
  if (!county.magistrateName) return false;
  const id = county.magistrateOfficialId ?? county.magistrateId;
  if (!id || state.officials[id]) return false;
  const off = buildCountyOfficial(state, county);
  if (!off) return false;
  state.officials[id] = off;
  county.magistrateOfficialId = id;
  county.magistrateId = id;
  county.magistratePersonality = off.personality;
  return true;
}

/** 旧档迁移入口：为有县令但无实体的县补建；跳过空缺县，不覆盖既有实体 */
export function migrateCountyOfficials(state: GameState): void {
  if (!state.counties || !state.officials) return;
  Object.values(state.counties).forEach((c) => ensureCountyOfficial(state, c));
}
