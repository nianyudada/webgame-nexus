// 旧档迁移：补齐「先帝顾命老臣」的身份字段与定薨季。
// 背景：裴慎（太尉虚衔）是后期加入的剧情角色，早期存档可能缺 fatedDeathTurn /
// honoraryTitle / sanshi 册记录，导致引擎把他当普通高官，先触发致仕折而非定事件薨逝。
// 独立成文件以避免 saveSystem ↔ initGame / predecessorElder 的循环依赖。
import { GameState, Official, SanshiTitle } from '../types/game';
import { SeededRng } from './rng';
import {
  PREDECESSOR_ELDER_ID,
  PREDECESSOR_ELDER_TITLE,
  rollFatedDeathTurn,
  rollPredecessorDeeds,
} from './predecessorElder';

/** 是否已进入不可逆的离任状态（已薨 / 已致仕 / 已起复出册） */
function isGone(off: Official | undefined, state: GameState): boolean {
  if (!off) return false;
  if (off.status === 'dead' || off.status === 'retired' || off.status === 'exiled') return true;
  // 起复出册：曾是三师但已被起复原职（册中记录带 restoredTurn，或已不在册且 officeLabel 是原职）
  if ((state.sanshi ?? []).some((r) => r.officialId === off.id && r.restoredTurn)) return true;
  return false;
}

/** 定薨季：迁移时按当前进度折算到未来 2~4 季，保证还能看到薨逝剧情 */
function futureDeathTurn(state: GameState, rng: SeededRng): number {
  return state.turn + rng.int(2, 4);
}

/**
 * 补齐先帝老臣：
 * - 已薨 / 已致仕 / 已起复：原样保留，不复活、不改档
 * - 在册但字段残缺：补太尉虚衔、sanshi 册、生平事迹、定薨季
 * - 完全没有此人（更老的档）：按开局规格补植，定薨季落在未来 2~4 季
 */
export function migratePredecessorElder(state: GameState): GameState {
  const rng = new SeededRng((state.rngSeed ?? 1) ^ 0x5eed01d);
  let elder = state.officials[PREDECESSOR_ELDER_ID];

  if (elder) {
    if (isGone(elder, state)) return state;
    // 在册：缺什么补什么，已有的玩家档案（姓名/年龄/事迹）不覆盖
    let changed = false;
    if (!elder.honoraryTitle) { elder.honoraryTitle = PREDECESSOR_ELDER_TITLE as SanshiTitle; changed = true; }
    if (!elder.fatedDeathTurn) { elder.fatedDeathTurn = futureDeathTurn(state, rng); changed = true; }
    if (!elder.presetDeeds || elder.presetDeeds.length === 0) { elder.presetDeeds = rollPredecessorDeeds(rng); changed = true; }
    if (!state.sanshi) { state.sanshi = []; changed = true; }
    if (!state.sanshi.some((r) => r.officialId === elder!.id)) {
      state.sanshi.unshift({
        officialId: elder.id,
        name: elder.name,
        title: PREDECESSOR_ELDER_TITLE,
        promotedTurn: state.turn,
        formerOfficeLabel: '枢密使',
        faction: elder.faction,
      });
      changed = true;
    }
    if (changed) state.rngSeed = rng.seed;
    return state;
  }

  // 更老的档：整条补植。取一个不与现有官员重名的名字（开局默认「裴慎」）。
  let name = '裴慎';
  if (Object.values(state.officials).some((o) => o.name === name)) {
    name = `裴慎${rng.int(10, 99)}`;
  }
  elder = {
    id: PREDECESSOR_ELDER_ID,
    name,
    faction: 'qingliu',
    entryPath: '科举',
    age: 71,
    lifespan: 76,
    admin: 92,
    military: 58,
    prestige: 90,
    ambition: 30,
    loyalty: 94,
    corruption: 6,
    intelLevel: 1,
    status: 'active',
    officeId: null,
    officeLabel: '太尉（先帝顾命·荣养虚衔）',
    honoraryTitle: PREDECESSOR_ELDER_TITLE,
    tenureSeasons: 0,
    careerHistory: [
      { officeId: 'ladder:county', officeLabel: '县尉', startTurn: 1, seasons: 12 },
      { officeId: 'pf:ladder:mil', officeLabel: '兵马都监', startTurn: 13, seasons: 12 },
      { officeId: 'pf:ladder:mil', officeLabel: '兵马钤辖', startTurn: 25, seasons: 24 },
      { officeId: 'ladder:defense_inland', officeLabel: '内地道防御使', startTurn: 49, seasons: 24 },
      { officeId: 'ladder:defense_jingji', officeLabel: '京畿道防御使', startTurn: 73, seasons: 24 },
      { officeId: 'shumi_qianshu', officeLabel: '佥书枢密院事', startTurn: 97, seasons: 36 },
      { officeId: 'shumishi', officeLabel: '枢密使', startTurn: 133, seasons: 48 },
      { officeId: 'predecessor_sanshi', officeLabel: '太尉（荣养）', startTurn: state.turn, seasons: 0 },
    ],
    hasHeir: true,
    hometownDaoId: 'jingji',
    bio: '先帝顾命老臣，以枢密使拜相，年六十五乞骸骨，先帝挽留、擢太尉荣养。德望冠绝朝野，为当世士林所宗。',
    personality: 'upright',
    cliqueTag: '先帝旧臣',
    fatedDeathTurn: futureDeathTurn(state, rng),
    presetDeeds: rollPredecessorDeeds(rng),
  };
  state.officials[elder.id] = elder;
  if (!state.sanshi) state.sanshi = [];
  if (!state.sanshi.some((r) => r.officialId === elder!.id)) {
    state.sanshi.unshift({
      officialId: elder.id,
      name: elder.name,
      title: PREDECESSOR_ELDER_TITLE,
      promotedTurn: state.turn,
      formerOfficeLabel: '枢密使',
      faction: elder.faction,
    });
  }
  state.rngSeed = rng.seed;
  return state;
}
