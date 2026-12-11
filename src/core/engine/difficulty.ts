// ===== 《御衡》常制 / 难制 双难度配置 =====
// 常制为默认平衡档；难制为解锁档（须于常制下得一上谥后开启）。
import { GameDifficulty, GameState } from '../types/game';

export interface DifficultyConfig {
  label: string;               // 显示名（入崇元庙本纪 difficultyLabel）
  initialTreasury: number;
  initialGrain: number;
  threatLevelBonus: number;    // 三族初始威胁阶加成（常制2阶，难制3阶，上限5）
  threatGrowth: number;        // 三族威胁自然增长倍率
  disasterChance: number;      // 每季灾异触发概率
  refugeeGrowth: number;       // 负面流民增长倍率（赈济/良吏消化不放大）
  refugeeDoom: number;         // 触发叛乱压力累积的流民门槛
  moraleDoom: number;          // 触发叛乱压力累积的民心门槛
  pressureDoom: number;        // 倾国之危的边患压力门槛（须>满阶回落值78，保留喘息窗口）
  doomTurnsRequired: number;   // 倾国之危须连续满足的季数
  rebellionDoom: number;       // 叛乱亡国压力门槛
}

export const DIFFICULTY_CONFIG: Record<GameDifficulty, DifficultyConfig> = {
  normal: {
    label: '常制',
    initialTreasury: 1360000,
    initialGrain: 2500000,
    threatLevelBonus: 0,
    threatGrowth: 1,
    disasterChance: 0.2,
    refugeeGrowth: 1,
    refugeeDoom: 30000,
    moraleDoom: 45,
    pressureDoom: 98,
    doomTurnsRequired: 6,
    rebellionDoom: 98,
  },
  hard: {
    label: '难制',
    initialTreasury: 1000000,
    initialGrain: 1900000,
    threatLevelBonus: 1,
    threatGrowth: 1.3,
    disasterChance: 0.28,
    refugeeGrowth: 1.25,
    refugeeDoom: 24000,
    moraleDoom: 50,
    pressureDoom: 85,
    doomTurnsRequired: 4,
    rebellionDoom: 90,
  },
};

/** 旧档（无 difficulty 字段）一律按常制读入 */
export function getDifficulty(state?: GameState | null): GameDifficulty {
  return (state?.difficulty ?? 'normal') as GameDifficulty;
}

export function getDifficultyConfig(state?: GameState | null): DifficultyConfig {
  return DIFFICULTY_CONFIG[getDifficulty(state)];
}

/** 难制解锁标记：独立于崇元庙本纪，玩家删本纪不会锁回 */
const HARD_UNLOCK_KEY = 'yuheng_hard_mode_unlocked';

export function isHardModeUnlocked(): boolean {
  try {
    return localStorage.getItem(HARD_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

/** 常制下取得上谥即解锁难制 */
export function unlockHardMode(): void {
  try {
    localStorage.setItem(HARD_UNLOCK_KEY, '1');
  } catch {
    /* localStorage 不可用时静默 */
  }
}
