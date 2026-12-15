/**
 * 枢密院「同派坐大」单一真相源（2026-12-15 · 佥书甲）
 *
 * 设定口径（用户确认）：枢密使 + 佥书 = 武官集团、天然同阵营；同知 = 文官监督者。
 * 所谓「枢密院同派坐大」，判定的是监督者（同知）有没有被武官集团同化——只看同知：
 *   同知与枢密使或佥书任一同派 → 监督失效 → 触发坐大惩罚；
 *   同知是别派 → 不触发。武官集团内部同派但同知别派，不算坐大。
 *
 * 两处边界（用户已确认）：
 *   1. 枢密使出缺、同知权署枢密使 → 不算：此时同知自己即主事者，不存在「监督武臣」关系；
 *   2. 同知空缺 → 不算：无人合流可谈，避免误伤开局配平。
 *
 * 任命软警告、军议惩罚、枢密院 UI 警告条三处共用本函数，杜绝口径分裂。
 * 纯查询、不写状态、不消费主 RNG；旧档缺 shumi_qianshu 槽或 holder 时按空缺处理。
 */
import { FactionId, GameState, Official } from '../types/game';

export interface ShumiCollusionResult {
  /** 是否构成「同知被武官集团同化」 */
  colluded: boolean;
  /** 坐大的派系（同知与同派武臣所属），未触发时为 undefined */
  faction?: FactionId;
  /** 监督者（同知）姓名，未触发时为 undefined */
  supervisorName?: string;
  /** 与之同派的武臣姓名（枢密使或佥书），未触发时为 undefined */
  colluderName?: string;
}

export function shumiFactionCollusion(state: GameState): ShumiCollusionResult {
  const fushiId = state.centralOffices.shumi_fushi?.holderId;
  const fushi: Official | undefined = fushiId ? state.officials[fushiId] : undefined;
  // 边界 2：同知空缺 → 无人监督亦无人合流
  if (!fushi) return { colluded: false };

  const shumishiId = state.centralOffices.shumishi?.holderId;
  const shumishi: Official | undefined = shumishiId ? state.officials[shumishiId] : undefined;
  // 边界 1：枢密使出缺（同知权署枢密使）→ 同知即主事者，不算坐大
  if (!shumishi) return { colluded: false };

  const qianshuId = state.centralOffices.shumi_qianshu?.holderId;
  const qianshu: Official | undefined = qianshuId ? state.officials[qianshuId] : undefined;

  // 监督者（同知）与武官集团（枢密使 / 佥书）任一同派 → 监督失效
  const colluder = [shumishi, qianshu].find((o) => o && o.faction === fushi.faction);
  if (!colluder) return { colluded: false };

  return {
    colluded: true,
    faction: fushi.faction,
    supervisorName: fushi.name,
    colluderName: colluder.name,
  };
}
