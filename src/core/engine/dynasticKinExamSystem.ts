/**
 * 皇权势力宗支应试与后备链（用户定）。
 *
 * 设定：
 * - 皇权势力（血亲/远支/外戚）除皇帝直授的宗正寺卿、提举皇城司外
 *   任何人不得凭身份直接授官；远支宗室与外戚入仕唯一途径是科举。
 * - 每届文举（turn%12===9）全员参加文举、每届武举（turn%12===11）全员参加武举
 *   按当届那一科才具排名，每榜至多取 2 名，与民间进士同轨入仕（一甲入翰林/武英院候选、
 *   二三甲待诏散馆，再自县级正常升迁）；落第者留待下届自动再考，无惩罚。
 * - 宗正寺卿缺员且无成年远支时，寻访宗支确定性补入 1 名成年远支，保证永不断档。
 *
 * 铁律：全程派生 RNG（rngSeed + turn + 序号）；新字段 optional。
 */
import { FactionId, GameState, Official, RoyalMember, TalentPoolEntry } from '../types/game';
import { SeededRng } from './rng';
import { createOfficial } from './initGame';
import { applyDynasticKinStats } from './royalPeerageSystem';
import { kejuTierForRank } from './kejuRanking';
import { generateBranchRoyalName } from './royalNaming';
import { CLAN_KIN_PORTRAITS, pickPortraitDistinct } from '../data/portraits';
import { deriveExamCohortByYear } from './mentorNetwork';

/** 每榜宗支应试取士上限（用户定版：至多 2 名） */
export const DYNASTIC_EXAM_QUOTA = 2;

/** 宗支应试派生 RNG：只依赖 rngSeed + turn + 科目盐 */
export function dynasticExamRng(state: GameState, salt: number): SeededRng {
  return new SeededRng(state.rngSeed + state.turn * 7919 + salt);
}

/**
 * 某玉牒/外戚成员是否已有对应官员实体（按 royalMemberId 绑定，含候补/致仕/贬谪/已故）。
 * 已故实体也算「这位自然人已有档案」，绝不因「已故即无官」把死人放回候选池复活。
 */
function hasOfficialForKin(state: GameState, royalId: string): boolean {
  return Object.values(state.officials ?? {}).some(
    (o) => o.royalMemberId === royalId || (royalId === 'royal_brother' && o.id === 'off_royal_brother'),
  );
}

/** 取得所有「未任官、已成年、在世」的宗支应试者：远支宗室（玉牒）＋先帝/玩家阶段外戚（另册）；女性不任官，不入试 */
export function unappointedKinCandidates(state: GameState): RoyalMember[] {
  const clan = (state.royals ?? []).filter(
    (r) => r.relation === '远支宗室' && r.gender === '男' && r.alive && r.age >= 16 && !hasOfficialForKin(state, r.id),
  );
  const consort = (state.externalRelatives ?? []).filter(
    (r) => r.relation === '外戚' && r.gender === '男' && r.alive && r.age >= 16 && !hasOfficialForKin(state, r.id),
  );
  return [...clan, ...consort];
}

/** 本地编年写入，避免与 simulation 形成循环依赖 */
function chronicle(state: GameState, summary: string, notable = false): void {
  const rec = {
    turn: state.turn,
    year: state.year,
    season: state.season,
    category: '宗室' as const,
    summary,
    notable,
  };
  state.chronicle = state.chronicle ?? [];
  state.chronicle.unshift(rec);
  if (state.chronicle.length > 180) state.chronicle.length = 180;
}

/**
 * 宗支应试：文举届全员参加文举、武举届全员参加武举，按当届那一科才具排名，至多取 2 名。
 * 中举者用派生 RNG 造 Official 并与民间进士同轨；落第者留待下届再考。
 */
export function runDynasticKinExam(state: GameState, usedNames: Set<string>, subject: '文' | '武'): void {
  const candidates = unappointedKinCandidates(state);
  if (candidates.length === 0) return;
  const pool = state.talentPool ?? (state.talentPool = []);

  const r = dynasticExamRng(state, subject === '文' ? 440011 : 440027);
  // 才具排名：以玉牒 talent 为底、派生微调排序；外戚与远支同榜按才竞争。
  const scored = candidates
    .map((c) => ({ c, score: c.talent + r.int(-6, 6) }))
    .sort((a, b) => b.score - a.score || a.c.id.localeCompare(b.c.id))
    .slice(0, DYNASTIC_EXAM_QUOTA);

  const admitted: { name: string; rank: number; tier: '一甲' | '二甲' | '三甲' }[] = [];
  scored.forEach(({ c }, idx) => {
    const kinClass: 'clan' | 'consort' = c.relation === '外戚' ? 'consort' : 'clan';
    const faction: FactionId = 'imperial';
    const id = `off_kx_${state.turn}_${subject === '文' ? 'w' : 'u'}_${idx}`;
    const derive = dynasticExamRng(state, (subject === '文' ? 440031 : 440047) + idx * 17);
    const off = createOfficial(derive, id, faction, usedNames, state.emperor.surname, {
      entryPath: '科举',
      age: c.age,
      overrideName: c.name,
      royalMemberId: c.id,
      minAdmin: subject === '文' ? 58 : 40,
      minMilitary: subject === '武' ? 58 : 40,
    });
    off.kinClass = kinClass;
    applyDynasticKinStats(off);
    const rank = idx + 1;
    const tier = kejuTierForRank(rank, scored.length);
    if (subject === '文') {
      off.kejuTier = tier;
      off.examCohort = deriveExamCohortByYear(state.year);
      if (tier === '一甲') {
        off.hanlinWaiting = false;
        off.officeLabel = '翰林院翰林·候选待缺';
      } else {
        off.hanlinWaiting = true;
        off.officeLabel = '翰林院庶吉士·待诏';
      }
      const entry: TalentPoolEntry = {
        id, name: off.name, faction, source: '科举进士', inHanlinWaiting: tier !== '一甲',
        personality: off.personality, entryYear: state.year, kejuRank: rank, kejuTier: tier,
      };
      pool.push(entry);
    } else {
      off.wukeTier = tier;
      off.examCohort = deriveExamCohortByYear(state.year);
      if (tier === '一甲') {
        off.wukeWaiting = false;
        off.officeLabel = '武英院翊威郎·候选待缺';
      } else {
        off.wukeWaiting = true;
        off.officeLabel = '武英院承节郎·待诏';
      }
      const entry: TalentPoolEntry = {
        id, name: off.name, faction, source: '武科举人', inHanlinWaiting: false,
        inWukeWaiting: tier !== '一甲', personality: off.personality, entryYear: state.year,
        wukeRank: rank, wukeTier: tier,
      };
      pool.push(entry);
    }
    state.officials[id] = off;
    admitted.push({ name: off.name, rank, tier });
  });

  const label = kinLabelOf(admitted.length);
  chronicle(
    state,
    `${subject === '文' ? '崇文殿文举' : '武英院武举'}宗支应试，${label}${admitted.map((a) => a.name).join('、')}中第，与民间进士同轨候缺；余者下届再试。`,
    true,
  );
}

function kinLabelOf(n: number): string {
  return n > 0 ? `录${n}人：` : '';
}

/**
 * 宗正寺卿后备兜底：缺员且无成年未任官远支时，寻访宗支确定性补入 1 名成年远支
 * 挂玉牒、不建官员实体（待钦点直任），保证宗正寺卿永不断档。派生 RNG。
 */
export function ensureZongzhengReserve(state: GameState): void {
  const holderId = state.centralOffices.zongzheng_qing?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  if (holder && holder.status === 'active') return;
  // 已有成年未任官远支男丁可供钦点，则无需补员
  const available = (state.royals ?? []).filter(
    (r) => r.relation === '远支宗室' && r.gender === '男' && r.alive && r.age >= 16 && !hasOfficialForKin(state, r.id),
  );
  if (available.length > 0) return;

  const r = dynasticExamRng(state, 440071);
  const isBoy = true; // 宗正寺卿祖制宗室专任，寻访成年宗支取男丁
  const name = generateBranchRoyalName(state, r, isBoy);
  const elder: RoyalMember = {
    id: `royal_clan_zongzheng_${state.turn}`,
    name,
    relation: '远支宗室',
    gender: '男',
    age: r.int(28, 52),
    health: r.int(70, 92),
    talent: r.int(50, 82),
    title: '宗室子',
    isCrownPrince: false,
    childrenCount: 0,
    alive: true,
    parentId: 'predecessor',
    surname: state.emperor.surname,
    birthTurn: state.turn,
    portrait: pickPortraitDistinct(CLAN_KIN_PORTRAITS),
  };
  state.royals = state.royals ?? [];
  state.royals.push(elder);
  chronicle(state, `宗正寺卿缺员而宗支暂乏，礼部奉诏寻访宗支，得${name}，入玉牒远支，候陛下钦点直任。`, true);
}

/**
 * 直任候选：宗正寺卿限未任官成年远支；提举皇城司外戚优先，有合格外戚时硬性拦宗室，无合格外戚方许成年远支递补。
 * 已任官者（含宗正寺卿/皇城司现任）不重复列出；纯查询。
 */
export function directAppointKinPool(state: GameState, officeId: 'zongzheng_qing' | 'chenghuangsi'): RoyalMember[] {
  const clan = (state.royals ?? []).filter(
    (r) => r.relation === '远支宗室' && r.gender === '男' && r.alive && r.age >= 16 && !hasOfficialForKin(state, r.id),
  );
  if (officeId === 'zongzheng_qing') return clan;
  const consort = (state.externalRelatives ?? []).filter(
    (r) => r.relation === '外戚' && r.gender === '男' && r.alive && r.age >= 16 && !hasOfficialForKin(state, r.id),
  );
  // 提举皇城司：外戚优先出任；有合格外戚时硬性拦宗室、不列名宗室，唯无合格外戚时方开放宗室递补（纯查询，零 RNG 消费）。
  return consort.length > 0 ? consort : clan;
}
