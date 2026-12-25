/**
 * v2.9：武科举真相源。三年一届、与文科举及考课错峰举行，武进士补入武英院候补名录。
 *
 * 设计要点（与文科举对齐、守项目铁律）：
 * - 周期 12 回合（一年四季、三载一科），放榜回合 turn % 12 === 11（第11季，第三年秋）；
 *   文举第9季（turn % 12 === 9）、考课第12季（turn % 12 === 0）、殿最第13季；
 *   取士（文9武11）在考课（12）之前，保证先有候选官员、再行黜陟，避免贬官无人可用；
 * - 名额：武正科 5、武恩科 3（武官总量少于文官，取额从减）；
 * - 派系配额按届确定性轮转、不掷骰：勋贵过半，世家/豪强一般，清流与远支宗室极少，宦官不取；
 * - 排名纯按武略（military）降序、零 rng，复用 kejuTierForRank 的三甲切分；
 * - 武一甲免教习直接入池，二三甲入武英院待诏、枢密使（缺则佥书）执教，成效随武略；
 * - 全程派生 RNG（rngSeed + turn*常量 + 序号），主 RNG 零消耗、旧档零迁移负担。
 */

import { FactionId, GameState, Official, TalentPoolEntry } from '../types/game';
import { kejuTierForRank } from './kejuRanking';
import { SeededRng } from './rng';

/** 武正科名额（文举正科 6/8/10，武举减半档） */
export const WUKE_ZHENG_QUOTA = 5;
/** 武恩科名额（文举恩科 3/4/6，武举取下限） */
export const WUKE_EN_QUOTA = 3;
/** 武科间隔回合：三载一科 */
export const WUKE_INTERVAL = 12;
/** 武科放榜回合相位：第11季（第三年秋），文举第9季之后、考课第12季之前 */
export const WUKE_PHASE = 11;

/** 武科是否本届开科：turn 对 12 取模为 11（第11季），且未在同回合开过（lastWukejuTurn 去重） */
export function isWukejuDue(state: GameState): boolean {
  if (state.turn % WUKE_INTERVAL !== WUKE_PHASE) return false;
  return (state.lastWukejuTurn ?? -1) !== state.turn;
}

/**
 * 派系配额：按届（turn）确定性轮转，零 RNG。
 * 每届名额分布——勋贵过半、世家与豪强一般、清流与远支宗室极少、宦官不取。
 * 轮转仅调"极少"两席在清流/宗室/世家/豪强间的落点，保证各派长期有机会而不失衡。
 */
export function wukejuFactionPlan(turn: number, count: number): FactionId[] {
  const plan: FactionId[] = [];
  const core = Math.max(1, Math.ceil(count * 0.6)); // 勋贵过半
  for (let i = 0; i < core; i++) plan.push('xungui');
  // 轮转池：2026-12-23 皇权势力改由宗支应试链按才录取，武科抽签池不再设 imperial 名额；
  // 保留原数组长度，主 RNG 零漂移（本函数本就零 RNG）。
  const rotation: FactionId[] = ['shijia', 'haoqiang', 'qingliu', 'shijia', 'haoqiang', 'haoqiang'];
  const round = Math.floor(turn / WUKE_INTERVAL);
  for (let i = 0; plan.length < count; i++) {
    plan.push(rotation[(round + i) % rotation.length]);
  }
  return plan.slice(0, count);
}

/** 武科当榜排名真相源：纯武略降序、零 rng；同分按入榜原序稳定排列。 */
export interface RankedWukeAdmitted {
  id: string;
  name: string;
  faction: string;
  rank: number;
  tier: '一甲' | '二甲' | '三甲';
}

export function rankWukeAdmitted<T extends { id: string; name: string; faction: string; military: number }>(
  candidates: T[]
): RankedWukeAdmitted[] {
  return candidates
    .map((c, index) => ({ c, index }))
    .sort((a, b) => b.c.military - a.c.military || a.index - b.index)
    .map(({ c }, rankIndex) => {
      const rank = rankIndex + 1;
      return {
        id: c.id,
        name: c.name,
        faction: c.faction,
        rank,
        tier: kejuTierForRank(rank, candidates.length),
      };
    });
}

/** 武科散馆所需教习次数：一甲免、二甲一次、三甲两次（对齐文举）。旧档无甲第按两次从严。 */
export function wukejuTeachingRequired(tier: '一甲' | '二甲' | '三甲' | undefined): 0 | 1 | 2 {
  if (tier === '一甲') return 0;
  if (tier === '二甲') return 1;
  return 2;
}

/** 武科是否已散馆（可直接入铨选） */
export function hasCompletedWukejuTeaching(off: Pick<Official, 'wukeTier' | 'wukeTeachCount'>): boolean {
  return (off.wukeTeachCount ?? 0) >= wukejuTeachingRequired(off.wukeTier);
}

/** 判某候选是否为武科待诏（在武英院待教习、尚未散馆） */
export function isWukejuWaiting(off: Pick<Official, 'wukeWaiting' | 'wukeTeachCount' | 'wukeTier'>): boolean {
  if (off.wukeWaiting === false) return false;
  return !hasCompletedWukejuTeaching(off);
}

/**
 * 武科教习成效：枢密使执教，缺则由佥书枢密院事执教。
 * 成效随执教者武略分档（50→3、25→2、75→5，空缺仅 1），对齐文举翰林学士口径。
 */
export function wukejuTeacherBonus(state: GameState): number {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const shumiId = state.centralOffices.shumishi?.holderId;
  const shumi = shumiId && state.officials[shumiId]?.status === 'active'
    ? state.officials[shumiId] : undefined;
  const qianshuId = state.centralOffices.shumi_qianshu?.holderId;
  const qianshu = qianshuId && state.officials[qianshuId]?.status === 'active'
    ? state.officials[qianshuId] : undefined;
  const teacher = shumi ?? qianshu;
  return teacher ? Math.round(clamp(3 + ((teacher.military ?? 50) - 50) * 0.06, 2, 5)) : 1;
}

/** 执教者称谓（供叙事与 toast，纯展示） */
export function wukejuTeacherName(state: GameState): string {
  const shumiId = state.centralOffices.shumishi?.holderId;
  const shumi = shumiId && state.officials[shumiId]?.status === 'active'
    ? state.officials[shumiId] : undefined;
  if (shumi) return `枢密使${shumi.name}`;
  const qianshuId = state.centralOffices.shumi_qianshu?.holderId;
  const qianshu = qianshuId && state.officials[qianshuId]?.status === 'active'
    ? state.officials[qianshuId] : undefined;
  return qianshu ? `佥书枢密院事${qianshu.name}` : '武英院教习';
}

/** 武科派生 RNG：全员走派生，主 RNG 零消耗 */
export function wukejuRng(state: GameState, salt: number): SeededRng {
  return new SeededRng(state.rngSeed + state.turn * 6151 + salt);
}

/** 生成人才库武科举人条目的辅助类型约束 */
export type WukejuPoolEntry = Pick<TalentPoolEntry, 'id' | 'name' | 'faction' | 'source' | 'entryYear'>;
