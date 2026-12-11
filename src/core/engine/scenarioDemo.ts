/**
 * 《御衡》东宫习政 · 特制教学精简档（2026-12-10）
 *
 * 演练档在结构上复用 createInitialGameState（保证所有殿宇/奏折/官员引用完整、可真实操作），
 * 但对玩家可感知层面做教学化精简：
 *   - 固定教学种子，十季素材可复现；
 *   - 只留少量待批奏折（批复教学够用），避免新档开局信息过载；
 *   - 标记 tutorial.scenarioActive，令全局落盘一律跳过，绝不污染正式存档；
 *   - 不消费正式档 RNG（本函数用独立种子构造，正式档随后重新 createInitialGameState）。
 *
 * 零 RNG 漂移：演练档与正式档各自独立构造，演练中的一切推进只作用于演练档对象。
 */
import { GameState } from '../types/game';
import { createInitialGameState, NewDynastyConfig } from './initGame';
import { buildGrandCourt } from './courtCeremony';
import { SeededRng } from './rng';

/** 教学档固定种子：同一 config 每次演练开局一致，便于复盘 */
const SCENARIO_SEED = 20261210;

/**
 * 确保演练档存在可用大朝会。第 3 季静待真实推进会在春→夏时清空大朝会，
 * 而第 5/10 季仍要公问与裁决，故推进后补回。用派生种子构造，绝不消耗主 rngSeed。
 */
export function ensureScenarioGrandCourt(state: GameState): void {
  if (state.grandCourt) return;
  const courtRng = new SeededRng((state.rngSeed ^ 0x5a17c0de) >>> 0);
  state.grandCourt = buildGrandCourt(state, courtRng, { year: Math.max(1, state.year - 1) });
}

/**
 * 构造东宫习政演练档。
 * @param config 玩家在标题页选定的新朝配置
 */
export function createScenarioDemoState(config: NewDynastyConfig): GameState {
  const demoConfig: NewDynastyConfig = { ...config, seed: SCENARIO_SEED };
  const state = createInitialGameState(demoConfig);

  // 教学精简：待批奏折只留前三封（批复、陈情、边报各一即可），避免开局信息过载。
  // 保留原数组对象结构，不做深改，避免牵动引用。
  if (state.memorials.length > 3) {
    state.memorials = state.memorials.slice(0, 3);
  }

  // 预置一场大朝会：剧本第 5 季「六题公问」与第 10 季「综合裁决」都需真实大朝会，
  // 而正常大朝会要到次年春才生成。用演练档专属派生种子构造，绝不消费主 rngSeed。
  ensureScenarioGrandCourt(state);

  // 演练态标记：所有 saveToLocalSlot / flushAutoSave 见到此标记直接 no-op。
  state.tutorial = {
    ...(state.tutorial ?? {
      stage: 'done' as const,
      eunuchName: '王谨',
      letterReadIds: [],
      letterArchived: false,
      letterSkipped: false,
    }),
    stage: 'done',
    scenarioActive: true,
    scenarioDone: false,
  };

  // 教学档从宫城全景起步，导演浮条接管引导；不弹登基首朝三事、不弹遗诏。
  state.activeHall = 'home';
  state.accessionFirstCourtHandled = true;
  state.toastMessage = null;

  return state;
}
