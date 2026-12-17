/**
 * 异族敌情 · 玩家可见口径（v2.5）
 *
 * 异族不在我朝版籍之内，其兵力、丁口、攻守难易皆非可以精确尽知之物。
 * 引擎内部仍用精确值参与战力/围城/结算，玩家可见层一律改用中文模糊档：
 *   - 地图态势（大地图只读图、枢密院战守指挥图）给模糊档，可理解为边臣、密探的估算；
 *   - 皇城司密档给同口径档位，但加「据边臣密报」之类来源前缀，表明是探报而非实册。
 *
 * 本文件为纯函数，零 RNG、零 GameState 字段、零引擎数值改动。
 */

/** 据点守军规模的中文模糊短档（供地图标注与详情格拼接，不带精确数） */
export function enemyTroopsEstimate(troops: number | undefined): string {
  const n = Math.max(0, troops ?? 0);
  if (n === 0) return '未详';
  if (n < 8000) return '寡少';
  if (n < 15000) return '数千';
  if (n < 30000) return '万余';
  return '蕃盛';
}

/** 据点丁口的中文模糊短档 */
export function enemyPopulationEstimate(pop: number | undefined): string {
  const n = Math.max(0, pop ?? 0);
  if (n === 0) return '未详';
  if (n < 40000) return '寡少';
  if (n < 100000) return '数千';
  if (n < 300000) return '万余';
  return '蕃盛';
}

/** 攻略难度定性（替掉玩家可见的 N/10 精确分） */
export function difficultyLabelOf(d: number | undefined): string {
  const n = d ?? 0;
  if (n <= 2) return '易取';
  if (n <= 4) return '可图';
  if (n <= 6) return '难攻';
  if (n <= 8) return '坚壁';
  return '天险';
}

/** 族级部众规模的中文定性（按全族丁口，供皇城司边情带来源引用） */
export function factionStrengthBrief(population: number | undefined): string {
  const n = Math.max(0, population ?? 0);
  if (n <= 0) return '边臣未得其详';
  if (n >= 600000) return '部众蕃盛，控弦之众颇多';
  if (n >= 250000) return '部众稍蕃，可征有限';
  return '部众寡少，征发不易';
}
