/**
 * 第4项旧档兼容：县令地方依附度 + 地方积案全部为可选字段，不升 schemaVersion。
 * 只补缺失字段，不改写玩家已积累的慢变量；开发态由 migrationLog 记录补了哪些字段。
 */
import { GameState } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';
import { initialCountyAttachment } from './countyAttachment';
import { initialCaseBacklog } from './localCaseBacklog';

/** 旧档首次读取：按当前县况派生依附度；不伪造异地转任脉冲。 */
export function migrateCountyAttachment(state: GameState): void {
  if (!P2_FLAGS.countyAttachment || !state.counties) return;
  Object.values(state.counties).forEach((c) => {
    if (c.magistrateAttachment === undefined) {
      c.magistrateAttachment = initialCountyAttachment(c, state.officials?.[c.magistrateOfficialId ?? c.magistrateId ?? '']);
    }
    if (c.attachmentHolderId === undefined) {
      c.attachmentHolderId = c.magistrateOfficialId ?? c.magistrateId ?? null;
    }
  });
}

/** 旧档首次读取：按现有县况派生积案底数；不追加发酵事件。 */
export function migrateLocalCaseBacklog(state: GameState): void {
  if (!P2_FLAGS.localCaseBacklog || !state.counties) return;
  Object.values(state.counties).forEach((c) => {
    if (c.caseBacklog === undefined) c.caseBacklog = initialCaseBacklog(c);
  });
}
