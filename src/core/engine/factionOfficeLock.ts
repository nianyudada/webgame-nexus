/**
 * 派系锁职位判定（v2.2 单一真相源）。
 *
 * 设定（2026-12-14 用户确认）：凡锁定派系的官职，其任命不增加该派势力。
 * 理由：这类职位（边境武职锁勋贵、内廷职锁宦官、观风参议锁豪强、皇城司锁皇权）
 * 无论任谁都只能是那一派，罢免后也只能补同派的人——计入势力只会让警戒线
 * 变成玩家无法通过人事调整改变的死数，与「断然削夺」自救逻辑自相矛盾。
 * 与宦官「固定基数 + 行为修正、内廷职不计权重」的既有口径一致。
 *
 * 硬约束：
 * - 纯函数，不改 state、不消费 rng；
 * - 判定规则与 simulation.getOfficeMeta 完全一致，后者委托本函数，避免两套口径漂移；
 * - 只判「是否锁派」与「锁哪一派」，不判祖制红线/后族禁任（那是任免层职责）。
 */
import { CENTRAL_OFFICES } from '../data/staticData';
import { CentralOfficeId, DaoId, FactionId, GameState } from '../types/game';

/**
 * 返回该官职锁定的派系；未被派系锁定则返回 undefined。
 * 判定覆盖 getOfficeMeta 的全部锁派分支：皇城司、县席（县尉/边境知县）、
 * 中枢 lockedFaction、道级（经略/边境防御）、府州武职（边境钤辖/都监/知军）。
 */
export function lockedFactionOfOffice(officeId: string, state: GameState): FactionId | undefined {
  // 提举皇城司：皇权爪牙，锁皇权。
  if (officeId === 'chenghuangsi') return 'imperial';

  // 县席：县尉（marshal）锁勋贵；知县/寨主/堡监押仅边境堡寨锁勋贵。
  const cm = /^county:([^:]+)(?::(marshal))?$/.exec(officeId);
  if (cm) {
    if (cm[2] === 'marshal') return 'xungui';
    const county = state.counties[cm[1]];
    return county?.isFrontierFort ? 'xungui' : undefined;
  }

  // 中枢官职：读 staticData 的 lockedFaction。
  if (officeId in CENTRAL_OFFICES) {
    return CENTRAL_OFFICES[officeId as CentralOfficeId].lockedFaction;
  }

  const parts = officeId.split(':');
  // 道级：经略使锁勋贵；边境防御使锁勋贵；其余（观察/安抚/转运/监察）不锁。
  if (parts[0] === 'dao') {
    const dao = state.daos[parts[1] as DaoId];
    if (parts[2] === 'expedition') return 'xungui';
    if (parts[2] === 'defense') return dao?.isFrontier ? 'xungui' : undefined;
    return undefined;
  }
  // 府州：武职（钤辖/都监/知军）在边境道锁勋贵；知府/知州不锁。
  if (parts[0] === 'pf') {
    const pf = state.prefectures[parts[1]];
    const dao = pf ? state.daos[pf.daoId as DaoId] : undefined;
    if (parts[2] === 'gov') return undefined;
    return dao?.isFrontier ? 'xungui' : undefined;
  }
  return undefined;
}

/** 是否锁派职位（便捷封装）。 */
export function isFactionLockedOffice(officeId: string, state: GameState): boolean {
  return lockedFactionOfOffice(officeId, state) !== undefined;
}
