// ===== 2026-11-23：开局先帝顾命老臣（太尉虚衔）——谥号玩法引子 =====
// 开局预设一位年高德劭的先帝旧臣，居太尉荣养之列；约第三年末（第11~14季）寿终，
// 走标准病逝→谥议折流程，让玩家在开局阶段便能体验"钦定大臣谥号"。
import { FactionId, GameState, Official, SanshiTitle } from '../types/game';
import { SeededRng } from './rng';

export const PREDECESSOR_ELDER_ID = 'off_predecessor_elder';
export const PREDECESSOR_ELDER_TITLE: SanshiTitle = '太尉';

/** 美谥事迹池：分五类，开局随机抽 3~5 段写入生平档案（皆为可褒之迹，保证好谥） */
const DEED_POOL: string[] = [
  '先帝晚年倚为股肱，军国大计多所参决',
  '定册拥立之功，新政之初镇抚朝局，中外帖然',
  '典章多出其手，厘定仪制，一朝文献赖之不坠',
  '荐拔寒俊，不计出身，门下多成当世名臣',
  '持身清俭，禄俸散给亲族，家无余财',
  '奉诏平反冤狱，全活甚众，时称仁恕',
  '岁荒开仓赈济，发常平粟以苏民困',
  '出使四方，宣威布德，远人宾服',
  '屡谏先帝止奢省役，岁省糜费以巨万计',
  '总领修史，笔削谨严，先帝实录称良史',
  '教化大行，所至兴学，弦歌相闻',
  '临大事决大疑，一言而定，众莫能易',
  '镇抚边镇，恩威并施，烽燧久熄',
  '让功不伐，凡有嘉谋必归美于上',
];

/** 生成先帝老臣的随机生平事迹（3~5 段，去重） */
export function rollPredecessorDeeds(rng: SeededRng): string[] {
  const pool = DEED_POOL.slice();
  const count = rng.int(3, 5);
  const picked: string[] = [];
  while (picked.length < count && pool.length) {
    const i = rng.int(0, pool.length - 1);
    picked.push(pool.splice(i, 1)[0]);
  }
  return picked;
}

/** 生成定事件薨逝季：第 11~14 季（约第三年末），保证在 75 岁致仕线（74 岁）前 */
export function rollFatedDeathTurn(rng: SeededRng): number {
  return rng.int(11, 14);
}

/**
 * 在开局官员表与三公册中植入先帝顾命老臣。
 * - 太尉荣养虚衔（不占中央职槽、无实权）
 * - 71 岁、高治绩四维：吏治 92 / 声望 90 / 忠诚 94 / 贪腐 6 → 治绩分 ≈ 92，稳落"文正/文贞"
 * - 生平事迹随机 3~5 段，全部为褒迹
 */
export function installPredecessorElder(state: GameState, rng: SeededRng): void {
  if (state.officials[PREDECESSOR_ELDER_ID]) return;
  const faction: FactionId = 'qingliu';
  const elder: Official = {
    id: PREDECESSOR_ELDER_ID,
    name: '裴慎',
    faction,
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
    // 武官内地线逐级履历（任期皆三年一考整数倍、逐级递增；20 岁入仕 → 65 岁枢密使乞骸 → 太尉荣养至 71 岁薨）。
    // 占位 officeId 不落入奏折「高级任职履历季数」筛选；内地/京畿防御使以占位表达迁重，不占真实职槽。
    careerHistory: [
      { officeId: 'ladder:county', officeLabel: '县尉', startTurn: 1, seasons: 12 },
      { officeId: 'pf:ladder:mil', officeLabel: '兵马都监', startTurn: 13, seasons: 12 },
      { officeId: 'pf:ladder:mil', officeLabel: '兵马钤辖', startTurn: 25, seasons: 24 },
      { officeId: 'ladder:defense_inland', officeLabel: '内地道防御使', startTurn: 49, seasons: 24 },
      { officeId: 'ladder:defense_jingji', officeLabel: '京畿道防御使', startTurn: 73, seasons: 24 },
      { officeId: 'shumi_qianshu', officeLabel: '佥书枢密院事', startTurn: 97, seasons: 36 },
      { officeId: 'shumishi', officeLabel: '枢密使', startTurn: 133, seasons: 48 },
      { officeId: 'predecessor_sanshi', officeLabel: '太尉（荣养）', startTurn: 181, seasons: 0 },
    ],
    hasHeir: true,
    hometownDaoId: 'jingji',
    bio: '先帝顾命老臣，以枢密使拜相，年六十五乞骸骨，先帝挽留、擢太尉荣养。德望冠绝朝野，为当世士林所宗。',
    personality: 'upright',
    cliqueTag: '先帝旧臣',
    fatedDeathTurn: rollFatedDeathTurn(rng),
    presetDeeds: rollPredecessorDeeds(rng),
  };
  state.officials[elder.id] = elder;
  if (!state.sanshi) state.sanshi = [];
  // 已在册者不重复；本衔开局即被占用，玩家无法再授太尉，待其薨后销册腾出
  if (!state.sanshi.some((r) => r.title === PREDECESSOR_ELDER_TITLE)) {
    state.sanshi.unshift({
      officialId: elder.id,
      name: elder.name,
      title: PREDECESSOR_ELDER_TITLE,
      promotedTurn: 0,
      formerOfficeLabel: '枢密使',
      faction,
    });
  }
}
