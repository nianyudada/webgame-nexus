/**
 * 县级官员实体化
 *
 * 基线：
 * - 开局约 92 县县令原有真名与 mag_${countyId} 代号 ID，但不在 officials 字典
 * 导致升迁后卷宗无处可查。本模块按 county 既有平铺字段确定性补建 Official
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
import { originDetailLabel } from './officialOrigin';

/** FNV-1a 32-bit，按 id 派生确定性选择 */
function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const PERSONALITIES: PersonalityType[] = ['strong', 'steady', 'weak', 'adaptable', 'upright', 'greedy'];

/**
 * 按席位性质与派系分流出身，杜绝文举庶吉士任寨主／堡监押、清流荫补出身。
 * 纯 id 哈希派生，不消费主 RNG；旧档已有实体不改。
 */
function deriveEntryPath(
  countyType: CountyData['type'],
  faction: FactionId,
  h: number,
): Official['entryPath'] {
  const pick = (h >>> 8) % 4;
  if (countyType !== '县') {
    // 寨主／堡监押属武职：只从武荫补／军功／武吏派生（武略本就达标，开局已定勋贵派系），绝不取文科举。
    const milPaths: Official['entryPath'][] = ['荫补', '军功', '军功', '吏员迁转'];
    return milPaths[pick];
  }
  if (faction === 'qingliu' || faction === 'shijia') {
    // 清流以科举为正途、世家重科第，均不取荫补；文吏迁转作为唯一非科甲出身。
    const civilPaths: Official['entryPath'][] = ['科举', '科举', '科举', '吏员迁转'];
    return civilPaths[pick];
  }
  // 其余派系知县：沿原四选一配比（科举／荫补／荫补／吏员迁转）。
  const ENTRY_PATHS: Official['entryPath'][] = ['科举', '荫补', '荫补', '吏员迁转']; // v2.6：举荐不再作为入仕来源
  return ENTRY_PATHS[pick];
}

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
  const entryPath = deriveEntryPath(county.type, faction, h);
  const label = `${county.name}${county.type === '县' ? '知县' : county.type === '寨' ? '寨主' : '堡监押'}`;
  const off: Official = {
    id,
    name: county.magistrateName,
    faction,
    entryPath,
    age: 38 + ((h >>> 12) % 25),          // 38–62，确定性（久居原级者年岁可偏长，低于 65 必致线）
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
    bio: '',
    hometownDaoId: county.daoId,
    personality,
    isLoneOfficial: false,
  };
  // 吏员迁转按席位性质显式分轨，避免县域文吏因武略偏高被误判为武吏（或反之）。
  if (entryPath === '吏员迁转') off.clerkTrack = county.type === '县' ? '文' : '武';
  // 简介出身称谓与卷宗统一读出身真相源，保证与铨选同一口径。
  off.bio = `${originDetailLabel(off)}，${FACTION_META[faction]?.name ?? '各派'}脉络，见任${label}。`;
  off.counterIntel = deriveCounterIntelTrait(off.id, off.personality, off.corruption, off.faction);
  // 县级官同样派生黑箱档案，供澄闻殿逐级披露（纯 id hash，不消费 rng）。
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
