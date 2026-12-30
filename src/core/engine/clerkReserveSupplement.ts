/**
 * 府佐／戎佐岁首递补：每年岁首确定性各补一名府佐（文吏）、戎佐（武吏）入候补名录，
 * 作为县署与武职出缺时的兜底人选，交吏部／枢密院铨选，不直接授官。
 *
 * 边界：
 * - 只入候补名录（status=reserve、officeId=null），不占实缺、不支俸、不参与考课
 * - 文吏归清流、武吏归勋贵，与开局候补池吏员迁转口径一致，文武分轨由 forcedClerkTrack 固化
 * - 折与造人均走派生 RNG，零主 RNG 消耗；幂等，同一年重复调用不重复造人
 * - 玩家可见仅以「府佐」「戎佐」等中文定性呈现，不露名额、阈值与内部 ID
 */
import { FactionId, GameState, Official } from '../types/game';
import { SeededRng } from './rng';
import { createOfficial } from './initGame';

const CLERK_SUPPLEMENT_SPECS: ReadonlyArray<{
  key: 'fu' | 'rong';
  track: '文' | '武';
  faction: FactionId;
  salt: number;
}> = [
  { key: 'fu', track: '文', faction: 'qingliu', salt: 79 },
  { key: 'rong', track: '武', faction: 'xungui', salt: 83 },
];

/** 岁首确定性各补一名府佐、戎佐入候补名录；派生 RNG、零主漂移、幂等。 */
export function supplementClerkReserve(state: GameState): void {
  const usedNames = new Set(Object.values(state.officials).map((o) => o.name));
  if (!state.talentPool) state.talentPool = [];

  for (const spec of CLERK_SUPPLEMENT_SPECS) {
    const id = `off_res_clerk_${spec.key}_${state.year}`;
    if (state.officials[id]) continue;
    const rng = new SeededRng(state.rngSeed + state.turn * 10007 + spec.salt);
    const off: Official = createOfficial(rng, id, spec.faction, usedNames, state.emperor.surname, {
      officeId: null,
      officeLabel: '待缺候补',
      entryPath: '吏员迁转',
      forcedClerkTrack: spec.track,
      age: rng.int(24, 42),
    });
    state.officials[id] = off;
    usedNames.add(off.name);
    state.talentPool.push({
      id,
      name: off.name,
      faction: off.faction,
      source: '吏员迁转',
      inHanlinWaiting: false,
      clerkTrack: spec.track,
      personality: off.personality,
      entryYear: state.year,
    });
  }
}
