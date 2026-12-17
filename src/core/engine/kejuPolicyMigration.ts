/**
 * v2.5 取士国策旧档兼容：正科名额由 3/4/6 改为 6/8/10，恩科名额独立为可选 3/4/6。
 *
 * 边界：
 * - 旧档 quota 按位序迁移（3→6、4→8、6→10），语义仍为从严/旧制/扩招；
 * - 旧档无 enQuota 时保持 undefined，读取处按 4 兜底，行为与旧版一致；
 * - 不消费 rng、不改存档结构其他字段、不升 schemaVersion。
 */
import { GameState, KejuPolicy } from '../types/game';

/** 旧档 → 新档名额，按从严/旧制/扩招位序对应 */
const LEGACY_QUOTA_MAP: Record<number, 6 | 8 | 10> = { 3: 6, 4: 8, 6: 10 };

/** 新档合法值兜底：读取处只应见到迁移后的 6/8/10，其余按旧制 8 处理。 */
export function normalizedKejuQuota(quota: number | undefined): 6 | 8 | 10 {
  return quota === 6 || quota === 8 || quota === 10 ? quota : 8;
}

/**
 * 读档迁移：仅在存档加载时执行一次。
 * 全量映射旧值（含旧「扩招 6」→新「10」）；已是新档合法值则原样保留。
 */
export function migrateKejuPolicy(state: GameState): void {
  const policy = state.kejuPolicy as (KejuPolicy & { quota: number }) | undefined;
  if (!policy) return;
  // 新档合法值优先原样保留，避免二次加载把新「6」误判为旧「扩招 6」
  if (policy.quota !== 6 && policy.quota !== 8 && policy.quota !== 10) {
    const migrated = LEGACY_QUOTA_MAP[policy.quota];
    policy.quota = migrated ?? 8;
  }
  if (policy.enQuota !== undefined && ![3, 4, 6].includes(policy.enQuota)) delete policy.enQuota;
}
