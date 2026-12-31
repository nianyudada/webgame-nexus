/**
 * 县尉实体化
 *
 * 基线：
 * - 开局 73 个「县」设县尉，平铺字段 mar_* 有真名与 ID，但不在 officials 字典
 * 导致卷宗无处可查、上下级关系缺一条线。本模块按 county 既有字段确定性补建 Official
 *   不额外消耗 rng（id hash 派生，固定种子由生命周期新增县尉而变，见专项诊断说明）。
 * - 以 mar_marshal_${countyId} 作为 Official.id（沿用原 marshalId，保历史连续性）。
 * - officeId 用 county:${countyId}:marshal 与知县（county:${countyId}）分号，
 *   命中全部县级别隔离（registerVacancy/applyVacancy 排除、考课擢升 EXCLUDED_PREFIXES、廷推排除）
 *   并使轮转分轨（rotationLine 的 :marshal 武职正则）、席位解析与实迁统计均按武职县尉口径运作。
 * - countyRole='marshal' 用于死亡/致仕回写时判断清哪组平铺字段（知县清 mag_*、县尉清 mar_*）。
 */
import { CountyData, FactionId, GameState, Official, PersonalityType } from '../types/game';
import { FACTION_META } from '../data/staticData';
import { openCareer } from './nominationSystem';
import { deriveCounterIntelTrait, deriveHiddenTrait, deriveHiddenSecrets } from './evidenceIntegrity';

/** FNV-1a 32-bit，按 id 派生确定性选择（与 countyOfficialEntity 同款） */
function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const PERSONALITIES: PersonalityType[] = ['strong', 'steady', 'weak', 'adaptable', 'upright', 'greedy'];
const ENTRY_PATHS: Official['entryPath'][] = ['荫补', '荫补', '吏员迁转', '科举']; // v2.6：举荐不再作为入仕来源

/**
 * 由 county 现有县尉字段构造 Official；纯函数，不改 state、不掷骰。
 * 姓名沿用 county.marshalName（开局已生成且全局去重），不重新起名。
 */
export function buildCountyMarshal(state: Pick<GameState, 'turn'>, county: CountyData): Official | null {
  if (county.type !== '县' || !county.marshalName) return null;
  const id = county.marshalOfficialId ?? county.marshalId;
  if (!id) return null;
  const h = hashId(id);
  const faction = (county.marshalFaction ?? 'xungui') as FactionId;
  const military = county.marshalMilitary ?? 70;
  const corruption = county.marshalCorruption ?? 25;
  const tenure = county.marshalTenure ?? 1;
  const personality = PERSONALITIES[(h >>> 2) % PERSONALITIES.length];
  const entryPath = ENTRY_PATHS[(h >>> 9) % ENTRY_PATHS.length];
  const label = `${county.name}县尉`;
  const off: Official = {
    id,
    name: county.marshalName,
    faction,
    entryPath,
    age: 36 + ((h >>> 13) % 27),          // 36–62，确定性（久居原级者年岁可偏长，低于 65 必致线）
    lifespan: 66 + ((h >>> 19) % 13),     // 66–78，确定性
    admin: 30 + ((h >>> 5) % 28),
    military,
    prestige: 22 + ((h >>> 7) % 22),
    ambition: 34 + ((h >>> 11) % 36),
    loyalty: 60 + ((h >>> 15) % 26),
    corruption,
    intelLevel: 0,
    status: 'active',
    officeId: `county:${county.id}:marshal`,
    officeLabel: label,
    tenureSeasons: tenure,
    careerHistory: [],
    lastAppraisal: undefined,
    hasHeir: ((h >>> 21) % 5) !== 0,
    bio: `${entryPath}出身，${FACTION_META[faction]?.name ?? '各派'}脉络，见任${label}。`,
    hometownDaoId: county.daoId,
    personality,
    isLoneOfficial: false,
    countyRole: 'marshal',
  };
  off.counterIntel = deriveCounterIntelTrait(off.id, off.personality, off.corruption, off.faction);
  const hiddenTrait = deriveHiddenTrait(off.id, off.corruption, off.admin, off.military, off.personality);
  if (hiddenTrait) off.hiddenTrait = hiddenTrait;
  const hiddenSecrets = deriveHiddenSecrets(off.id, off.corruption, off.scandalFlag, off.ambition);
  if (hiddenSecrets) off.hiddenSecrets = hiddenSecrets;
  // 履历：本任起始季 = 当前季 − 已历季数 + 1（clamp ≥1）
  openCareer(off, off.officeId!, label, Math.max(1, state.turn - tenure + 1), false, tenure);
  return off;
}

/** 若县尉实体缺失则补建并登记；返回是否补建 */
export function ensureCountyMarshal(
  state: Pick<GameState, 'turn' | 'officials'>,
  county: CountyData,
): boolean {
  if (county.type !== '县' || !county.marshalName) return false;
  const id = county.marshalOfficialId ?? county.marshalId;
  if (!id || state.officials[id]) return false;
  const off = buildCountyMarshal(state, county);
  if (!off) return false;
  state.officials[id] = off;
  county.marshalOfficialId = id;
  county.marshalId = id;
  return true;
}

/**
 * 旧档县尉职位编号归一化：历史存档中县尉实体 officeId 曾误写为 county:<id>（与知县撞号），
 * 致使轮转把县尉识别为文官、跨文武轨道抢知县席位。本函数据县内平铺 marshal 引用与
 * countyRole='marshal' 判定，仅把撞号旧值归位到 county:<id>:marshal，与知县分号。
 * 纯字段写回、零 RNG 消费、幂等；无法唯一判定者保持原状，交由 stateValidation 报出冲突。
 */
export function normalizeCountyMarshalOfficeIds(state: GameState): void {
  if (!state.counties || !state.officials) return;
  for (const county of Object.values(state.counties)) {
    if (county.type !== '县') continue;
    const marshalId = county.marshalOfficialId ?? county.marshalId;
    if (!marshalId) continue;
    const off = state.officials[marshalId];
    if (!off || off.status === 'dead') continue;
    if (off.countyRole === 'marshal' && off.officeId === `county:${county.id}`) {
      off.officeId = `county:${county.id}:marshal`;
    }
  }
}
