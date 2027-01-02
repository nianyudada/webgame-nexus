/**
 * 官员身故与玉牒/外戚名册在世标记的同步。
 *
 * 外戚、远支宗室在存档中有两条 representations：一条是玉牒/外戚另册里的名册成员
 * （带 alive 在世标记），另一条是官员名录里绑定 royalMemberId 的官员实体，本为同一自然人。
 * 若只把官员实体置为已故、不销名册在世标记，死人便会经「直任候选池」「宗支科举候选」
 * 重新列名并被钦点，造成同名复活。此模块收口全部「官员置死」出口，纯字段写回、幂等、零主 RNG。
 */
import type { GameState, Official, RoyalMember } from '../types/game';

/** 依官员实体反查其绑定的宗支名册成员编号（含皇弟旧档兜底） */
export function kinMemberIdOf(off: Official): string | undefined {
  return off.royalMemberId ?? (off.id === 'off_royal_brother' ? 'royal_brother' : undefined);
}

function markDeadInList(list: RoyalMember[] | undefined, kid: string, deathCause: string): void {
  if (!Array.isArray(list)) return;
  for (const m of list) {
    if (m.id === kid && m.alive) {
      m.alive = false;
      m.deathCause = deathCause;
    }
  }
}

/** 官员置为已故时，同步销去玉牒/外戚名册对应成员的在世标记并记死因 */
export function syncKinDeathOnOfficialDeath(state: GameState, off: Official, deathCause: string): void {
  const kid = kinMemberIdOf(off);
  if (!kid) return;
  markDeadInList(state.royals, kid, deathCause);
  markDeadInList(state.externalRelatives, kid, deathCause);
}

/** 旧档归一化：据已故官员实体回填名册在世标记，修复「名册在世、绑定官员已故」的历史档 */
export function reconcileKinDeathOnLoad(state: GameState): void {
  for (const off of Object.values(state.officials ?? {})) {
    if (off.status !== 'dead') continue;
    if (!kinMemberIdOf(off)) continue;
    const cause = off.officeLabel && /殉国|阵亡|伏诛|赐死/.test(off.officeLabel) ? off.officeLabel : '病逝';
    syncKinDeathOnOfficialDeath(state, off, cause);
  }
}
