/**
 * P2-③ 国是方针旧档兼容：只做可选字段的合法性收束，不升 schemaVersion。
 * 旧档缺字段时保持 undefined（"循旧制"，不提供任何修正）；
 * 开关关闭时整套迁移短路，读档行为与旧版本完全一致。
 */
import { GameState } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';
import { isNationalPolicyId } from './nationalPolicy';

export function migrateNationalPolicy(state: GameState): void {
  if (!P2_FLAGS.nationalPolicy) return;

  if (state.nationalPolicy && !isNationalPolicyId(state.nationalPolicy.id)) {
    delete state.nationalPolicy;
  }
  if (state.nationalPolicy && !Number.isFinite(state.nationalPolicy.changeCount)) {
    state.nationalPolicy.changeCount = 0;
  }
  if (
    typeof state.lastNationalDebateYear === 'number' &&
    !Number.isFinite(state.lastNationalDebateYear)
  ) {
    delete state.lastNationalDebateYear;
  }
}
