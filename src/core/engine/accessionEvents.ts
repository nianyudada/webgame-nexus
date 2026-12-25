/**
 * 登基首朝三事 + 后妃补选（2026-11-21 改版）
 * 1. 礼部尚书奏请先帝拟谥：按玩家终局拟谥规则随机生成一个"虚拟先帝结局"，给出3个候选谥号供皇帝批准。
 * 2. 吏部尚书奏请按祖制由皇弟暂领殿前司禁军，玩家批准。（取代原开局皇弟掌军 / 崇文殿拟谥界面；追尊改谥后移至崇文殿）
 * 3. 宗正寺卿奏请立后妃：分组候选由玩家逐档钦定；开局三人，三十岁广选至五人，缺位同号顶替。
 */
import {
  Consort,
  ConsortCandidate,
  FactionId,
  GameState,
  Memorial,
  RoyalMember,
} from '../types/game';
import { GIVEN_NAMES, POSTHUMOUS_TABLE, FACTION_META, getQualitativeLooks } from '../data/staticData';
import { SeededRng } from './rng';
import { buildPredecessorAnnals } from './templeSystem';
import { generateConsortName, collectAllUsedNames } from './namePool';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 随机生成"虚拟先帝结局"（非玩家本局），供拟谥与先帝本纪使用 */
export function generatePredecessorEnding(state: GameState, rng: SeededRng): {
  triggerLabel: string;
  totalScore: number;
  summary: string;
  notableDeeds: string[];
} {
  const triggers = [
    { label: '寿终正寝', score: rng.int(62, 88), summary: '先帝在位二十五年，勤政有功，晚年安养，寿终正寝。' },
    { label: '边功鼎盛而民生凋敝', score: rng.int(52, 74), summary: '先帝一生重在边功，拓土开疆，然民生财用为之疲敝，论者惜其偏科。' },
    { label: '承平守成', score: rng.int(60, 80), summary: '先帝守成有余、开创不足，四海粗安，史称平治。' },
    { label: '积劳成疾，中道崩殂', score: rng.int(60, 76), summary: '先帝宵衣旰食，积劳成疾，未及耳顺而崩，朝野哀之。' },
  ];
  const t = rng.pick(triggers);
  const deeds = [
    '即位初年整肃吏治，贬黜贪墨数人',
    '遣将平定边患，边境暂安',
    '开恩科取士，寒门多得进用',
    '大兴水利，赈济流民',
    '晚年颇事土木，民力稍疲',
    '宠信近臣，朝议有微词',
  ];
  const picked = [...deeds].sort(() => rng.next() - 0.5).slice(0, 3);
  return { triggerLabel: t.label, totalScore: t.score, summary: t.summary, notableDeeds: picked };
}

/**
 * 各先帝生平可用的谥字（v2.7 第十八批续补：生平与谥号相称）。
 * 仅取与 ending.summary 相合的字；「殇」短折、「炀」奢靡等不再出现在寿终正寝的一生。
 * 与 POSTHUMOUS_TABLE.trigger（玩家终局情境）不同源，此处按生成的虚拟先帝结局分档。
 */
const SHIYI_FIT_BY_ENDING: Record<string, string[]> = {
  '寿终正寝': ['文', '宣', '成', '康', '仁', '孝', '平', '简', '宪', '穆', '德'],
  '边功鼎盛而民生凋敝': ['武', '昭', '景', '成', '宪', '简', '缪', '炀', '荒', '厉', '灵'],
  '承平守成': ['文', '成', '康', '仁', '平', '简', '宪', '穆', '德'],
  '积劳成疾，中道崩殂': ['明', '成', '昭', '宪', '简', '悼', '哀', '怀', '愍'],
};

/**
 * 依分数与生平给3个候选谥号（按上下谥规则，供玩家选择）。
 * 洗牌调用次数与旧版完全一致（零主 RNG 漂移），只把不合生平的候选做确定性替换。
 */
function pickShiyiCandidates(rng: SeededRng, score: number, triggerLabel: string): { char: string; tier: '上谥' | '平谥' | '下谥'; meaning: string }[] {
  const tier: '上谥' | '平谥' | '下谥' = score >= 85 ? '上谥' : score >= 60 ? '平谥' : '下谥';
  const pool = POSTHUMOUS_TABLE.filter((p) => p.tier === tier);
  const fallback = POSTHUMOUS_TABLE.filter((p) => p.tier === '平谥');
  const source = pool.length >= 3 ? pool : [...pool, ...fallback];
  const picked = [...source].sort(() => rng.next() - 0.5).slice(0, 3);
  // 生平合宜字（与其本档对齐；不足3个则用该生平全组合宜字，保留档位梯度）
  const fitChars = SHIYI_FIT_BY_ENDING[triggerLabel] ?? SHIYI_FIT_BY_ENDING['承平守成'];
  const fitAll = fitChars
    .map((c) => POSTHUMOUS_TABLE.find((p) => p.char === c))
    .filter((p): p is (typeof POSTHUMOUS_TABLE)[number] => Boolean(p));
  const sameTier = fitAll.filter((p) => p.tier === tier);
  const usable = sameTier.length >= 3 ? sameTier : fitAll;
  const used = new Set<string>();
  return picked.map((p) => {
    if (!used.has(p.char) && usable.some((e) => e.char === p.char)) {
      used.add(p.char);
      return { char: p.char, tier: p.tier as '上谥' | '平谥' | '下谥', meaning: p.meaning };
    }
    const start = Math.max(0, POSTHUMOUS_TABLE.findIndex((e) => e.char === p.char));
    let k = start % usable.length;
    for (let g = 0; g < usable.length && used.has(usable[k].char); g++) k = (k + 1) % usable.length;
    const e = usable[k];
    used.add(e.char);
    return { char: e.char, tier: e.tier as '上谥' | '平谥' | '下谥', meaning: e.meaning };
  });
}

/** 合法后妃位号（2026-12-03 修复：旧版误用 consortTitles 封号强转 rank，导致立绘与位号加成失效） */
const CONSORT_RANKS: Consort['rank'][] = ['皇后', '贵妃', '淑妃', '德妃', '贤妃'];
const CONSORT_TRAITS = ['端静贞淑，善治宫事', '才学过人，通诗书', '性情温婉，善抚下人', '行事果决，颇有见识', '娴静少言，持身谨严'];
const CONSORT_FACTION_ORDER: FactionId[] = ['qingliu', 'xungui', 'shijia', 'haoqiang', 'imperial'];
// 后妃父族只取清流／勋贵／世家／豪强四派：皇权势力（宗室血亲、远支、外戚）不可纳为后妃。
// 保留上述五项的数组长度以维持既有洗牌随机数消耗次数（零主 RNG 漂移），取用时过滤 imperial。
const CONSORT_ELIGIBLE_FACTIONS: FactionId[] = CONSORT_FACTION_ORDER.filter((f) => f !== 'imperial');

function makeCandidate(
  rng: SeededRng, rank: Consort['rank'], faction: FactionId, tag: string, usedNames?: Set<string>,
  royalSurname?: string,
): ConsortCandidate {
  // 2026-12-04：真名化。姓按父族派系取、名取妃嫔池，全局去重；国姓派须避开皇帝国姓以免误标宗室。
  const pool = usedNames ?? new Set<string>();
  let name = generateConsortName(rng, faction, pool);
  if (royalSurname && name.startsWith(royalSurname)) {
    name = generateConsortName(rng, faction === 'imperial' ? 'shijia' : faction, pool);
  }
  return {
    id: `cand_consort_${tag}_${rng.int(10000, 99999)}`,
    name,
    rank,
    familyFaction: faction,
    age: rng.int(16, 18),
    talent: rng.int(58, 88),
    familyNote: `${FACTION_META[faction].name}门第，${rng.pick(['父为朝官', '兄镇边郡', '祖上曾拜相', '家世清显'])}`,
    trait: rng.pick(CONSORT_TRAITS),
  };
}

/**
 * 生成后妃候选名单（补选用）。
 * 2026-12-03：位号固定取合法五档，不再从封号池强转；
 * 同号顶替场景下由 rank 参数指定缺位位号。
 */
export function generateConsortCandidates(
  rng: SeededRng, count = 4, rank?: Consort['rank'], usedNames?: Set<string>, royalSurname?: string,
): ConsortCandidate[] {
  const result: ConsortCandidate[] = [];
  const pool = usedNames ?? new Set<string>();
  for (let i = 0; i < count; i++) {
    const familyFaction = CONSORT_ELIGIBLE_FACTIONS[i % CONSORT_ELIGIBLE_FACTIONS.length];
    const r = rank ?? (i === 0 ? '皇后' : CONSORT_RANKS[1 + (i % 4)]);
    result.push(makeCandidate(rng, r, familyFaction, `r${i}`, pool, royalSurname));
  }
  return result;
}

/**
 * 2026-12-03：开局分组册立候选。
 * 皇后三候选父族分别为清流/勋贵/世家；贵妃、淑妃各三候选从四派（清流/勋贵/世家/豪强）分散抽取，
 * 皇权势力不入后妃候选；允许与皇后同父族（选中时提示后族势力更集中）。
 */
export function generateConsortSelectionGroups(
  rng: SeededRng, usedNames?: Set<string>, royalSurname?: string,
): { title: string; rank: Consort['rank']; candidates: ConsortCandidate[] }[] {
  const empressFactions: FactionId[] = ['qingliu', 'xungui', 'shijia'];
  const pool = usedNames ?? new Set<string>();
  const buildGroup = (rank: Consort['rank'], factions: FactionId[]): { title: string; rank: Consort['rank']; candidates: ConsortCandidate[] } => ({
    title: rank,
    rank,
    candidates: factions.map((f, i) => makeCandidate(rng, rank, f, `${rank}_${i}`, pool, royalSurname)),
  });
  const pickFactions = (exclude: FactionId[]): FactionId[] => {
    // 洗牌仍在五项上完成（零主 RNG 漂移），取用时剔除皇权势力
    const pool = [...CONSORT_FACTION_ORDER].sort(() => rng.next() - 0.5).filter((f) => f !== 'imperial');
    const primary = pool.filter((f) => !exclude.includes(f)).slice(0, 3);
    return [...primary, ...pool.filter((f) => !primary.includes(f))].slice(0, 3);
  };
  return [
    buildGroup('皇后', empressFactions),
    buildGroup('贵妃', pickFactions([])),
    buildGroup('淑妃', pickFactions(empressFactions.slice(0, 1))),
  ];
}

/**
 * 2026-12-03：嫡长子成年（十六岁）时，宗正寺奏请立为皇太子。
 * 每局只奏一次；玩家可准奏或再观察。不立嫡的持续压力在季末单独结算。
 */
export function buildHeirPrimaryMemorial(state: GameState, rng: SeededRng): Memorial | null {
  const eligible = state.royals
    .filter((r) => r.alive && r.relation === '皇子' && r.age >= 16 && r.isLegitimate === true && !r.isCrownPrince)
    .sort((a, b) => b.age - a.age || b.talent - a.talent);
  const eldest = eligible[0];
  if (!eldest) return null;
  if (state.royals.some((r) => r.isCrownPrince)) return null;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'heir_primary')) return null;
  // 每位嫡长子只奏请一次（避免"再观察"后反复上奏）
  if ((state.emperor.heirProposedIds ?? []).includes(eldest.id)) return null;

  const zongzhengId = state.centralOffices.zongzheng_qing?.holderId;
  const zongzheng = zongzhengId ? state.officials[zongzhengId] : undefined;
  return {
    id: `mem_heir_primary_${state.turn}_${eldest.id}`,
    turn: state.turn,
    kind: 'heir_primary',
    title: '宗正寺奏请：立嫡长子为皇太子',
    senderName: zongzheng?.name ?? '宗正寺卿',
    senderOffice: '宗正寺卿',
    senderFaction: zongzheng?.faction ?? 'shijia',
    body: `臣${zongzheng?.name ?? '宗正寺卿'}谨奏：皇子${eldest.name}系中宫所出，嫡长之尊，今已年届${eldest.age}，资质${eldest.talent >= 75 ? '聪慧' : '中正'}。古者立嫡以长，所以定国本、安人心。伏请陛下早正东宫之位，以慰中外之望。`,
    targetRoyalId: eldest.id,
    resolved: false,
    urgent: true,
    choices: [
      { id: 'approve', label: `准奏，立${eldest.name}为皇太子`, hint: '立嫡以长，诸派称善；后族势力越盛，东宫根基越固', style: 'primary' },
      { id: 'observe', label: '再观察，暂不立储', hint: '保留余地；然嫡长未立，诸派渐有微词', style: 'secondary' },
    ],
  };
}

/** 册立后妃时同步生成后族台账（轻量实体化） */
export function createConsortClan(c: Consort): { clan: import('../types/game').ConsortClan } {
  const power = Math.round(18 + (c.influence ?? 40) * 0.25);
  return {
    clan: {
      consortId: c.id,
      name: `${c.name.slice(0, 1)}氏`,
      faction: c.familyFaction,
      power: clamp(power, 10, 45),
      offices: 0,
      estates: 0,
    },
  };
}

/**
 * 立后三套方案（2026-11-23 用户设定）：每套=皇后1+贵妃1+淑妃1，父族派系搭配固定，人选每局随机。
 * 派系来源于父族；皇后位加成最高。三套搭配：
 * 一 皇后清流 / 贵妃勋贵 / 淑妃世家；二 皇后勋贵 / 贵妃豪强 / 淑妃世家；三 皇后世家 / 贵妃清流 / 淑妃勋贵。
 */
const CONSORT_PACKAGE_FACTIONS: { rank: Consort['rank']; faction: FactionId }[][] = [
  [{ rank: '皇后', faction: 'qingliu' }, { rank: '贵妃', faction: 'xungui' }, { rank: '淑妃', faction: 'shijia' }],
  [{ rank: '皇后', faction: 'xungui' }, { rank: '贵妃', faction: 'haoqiang' }, { rank: '淑妃', faction: 'shijia' }],
  [{ rank: '皇后', faction: 'shijia' }, { rank: '贵妃', faction: 'qingliu' }, { rank: '淑妃', faction: 'xungui' }],
];
export function generateConsortPackages(rng: SeededRng): ConsortCandidate[][] {
  const surnames = GIVEN_NAMES.consortSurnames;
  const traits = ['端静贞淑，善治宫事', '才学过人，通诗书', '性情温婉，善抚下人', '行事果决，颇有见识', '娴静少言，持身谨严'];
  return CONSORT_PACKAGE_FACTIONS.map((slots, pkgIdx) =>
    slots.map((slot, i) => ({
      id: `cand_consort_p${pkgIdx}_${i}_${rng.int(10000, 99999)}`,
      name: `${rng.pick(surnames)}氏`,
      rank: slot.rank,
      familyFaction: slot.faction,
      age: rng.int(16, 18),
      talent: rng.int(58, 88),
      familyNote: `${FACTION_META[slot.faction].name}门第，${rng.pick(['父为朝官', '兄镇边郡', '祖上曾拜相', '家世清显'])}`,
      trait: rng.pick(traits),
    }))
  );
}

/** 登基奏折缺员代署口径：与大朝会同例，六部尚书缺员用侍郎，宗正寺卿缺员用少卿。 */
const ACCESSION_ACTING = {
  libu_rites: { name: '礼部侍郎（代署）', office: '礼部侍郎（代署）' },
  libu_personnel: { name: '吏部侍郎（代署）', office: '吏部侍郎（代署）' },
  zongzheng_qing: { name: '宗正寺少卿（代署）', office: '宗正寺少卿（代署）' },
} as const;

/** 生成登基首朝三事奏章（首次进入宣政殿上朝时调用） */
export function buildAccessionMemorials(state: GameState, rng: SeededRng): Memorial[] {
  // 与大朝会述职同口径：holderId 存在但人已非在任，一律按缺员交给副职代署。
  const activeHolder = (officeId: keyof typeof state.centralOffices) => {
    const id = state.centralOffices[officeId]?.holderId;
    const off = id ? state.officials[id] : undefined;
    return off && off.status === 'active' ? off : undefined;
  };
  const libu = activeHolder('libu_rites');
  const libuName = libu?.name ?? ACCESSION_ACTING.libu_rites.name;
  const libuOffice = libu ? '礼部尚书' : ACCESSION_ACTING.libu_rites.office;
  const libuFaction = libu?.faction ?? 'shijia';
  const libu2 = activeHolder('libu_personnel');
  const libu2Name = libu2?.name ?? ACCESSION_ACTING.libu_personnel.name;
  const libu2Office = libu2 ? '吏部尚书' : ACCESSION_ACTING.libu_personnel.office;
  const libu2Faction = libu2?.faction ?? 'qingliu';
  const zongzheng = activeHolder('zongzheng_qing');
  const zongzhengName = zongzheng?.name ?? ACCESSION_ACTING.zongzheng_qing.name;
  const zongzhengOffice = zongzheng ? '宗正寺卿' : ACCESSION_ACTING.zongzheng_qing.office;
  const zongzhengFaction = zongzheng?.faction ?? 'shijia';

  // 先帝虚拟结局 + 候选谥号
  const ending = generatePredecessorEnding(state, rng);
  const candidates = pickShiyiCandidates(rng, ending.totalScore, ending.triggerLabel);

  const brother = state.royals.find((r) => r.id === 'royal_brother');
  const usedNames = collectAllUsedNames(state);
  const consortSelectionGroups = generateConsortSelectionGroups(rng, usedNames, state.emperor.surname);

  const shiyi: Memorial = {
    id: `mem_accession_shiyi_${state.turn}`,
    turn: state.turn,
    kind: 'accession_shiyi',
    title: '礼部奏请：为先帝议定谥号',
    senderName: libuName,
    senderOffice: libuOffice,
    senderFaction: libuFaction,
    body: `臣${libuName}谨奏：大行先帝宾天，依祖制当由礼部拟谥、翰林驳议、门下复核，定先帝庙号谥号，以入崇元庙。\n\n据史馆所录，先帝一生「${ending.summary.replace(/。$/, '')}」。臣等谨拟以下三字为候选，伏请陛下钦定：`,
    shiyiCandidates: candidates,
    predecessorEnding: ending,
    predecessorEndingSummary: ending.summary + '\n' + ending.notableDeeds.map((d, i) => `· ${d}`).join('\n'),
    resolved: false,
    urgent: true,
    choices: candidates.map((c) => ({
      id: `shiyi_${c.char}`,
      label: `钦定「${c.char}」`,
      hint: `${c.tier} · ${c.meaning}`,
      style: 'primary' as const,
    })),
  };

  const guards: Memorial = {
    id: `mem_accession_guards_${state.turn}`,
    turn: state.turn,
    kind: 'accession_guards',
    title: '吏部奏请：追认册封皇弟掌殿前司禁军',
    senderName: libu2Name,
    senderOffice: libu2Office,
    senderFaction: libu2Faction,
    body: `臣${libu2Name}谨奏：皇室世掌皇城禁军。新君登基，靖安亲王（御弟，年十八）已依祖制暂领殿前司都指挥使、统皇城禁军，以安宸居。臣等谨请陛下降旨追认册封，以正其名。待皇子成年，再按制交还兵权。伏乞圣裁。`,
    targetOfficialId: brother?.id,
    resolved: false,
    urgent: true,
    choices: [
      { id: 'approve', label: '准奏，追认册封', hint: '降旨追认，名分正、皇室安稳；禁军仍归皇弟暂领', style: 'primary' },
      { id: 'reject', label: '驳回，改由宦官暂署', hint: '不认皇弟掌军，殿前司改由宿卫太监暂署；宗室或有微词', style: 'secondary' },
    ],
  };

  const consorts: Memorial = {
    id: `mem_accession_consorts_${state.turn}`,
    turn: state.turn,
    kind: 'accession_consorts',
    title: '宗正寺奏请：册立后妃',
    senderName: zongzhengName,
    senderOffice: zongzhengOffice,
    senderFaction: zongzhengFaction,
    body: `臣${zongzhengName}谨奏：陛下登基，中宫虚位，依祖制当册立后妃以安崇元庙、广皇嗣。臣等谨按门第才貌，于皇后、贵妃、淑妃三档各拟三人，父族分出清流、勋贵、世家、豪强诸派。伏请陛下逐档钦定，以定后族之恩。`,
    consortSelectionGroups,
    resolved: false,
    urgent: true,
    // 分组册立走 consortSelectionGroups 专用 UI；choices 留空占位避免旧逻辑误触
    choices: [],
  };

  return [shiyi, guards, consorts];
}

/**
 * 后妃死后补选奏章（同号顶替，后宫同时在位上限五人）。
 * 2026-12-03：旧版上限三人且位号用封号强转；现按缺位位号同号补选。
 */
export function buildConsortReplacementMemorial(state: GameState, rng: SeededRng, missingRank?: Consort['rank']): Memorial | null {
  const living = state.consorts.filter((c) => c.alive).length;
  if (living >= 5) return null;
  const zongzhengId = state.centralOffices.zongzheng_qing?.holderId;
  const zongzheng = zongzhengId ? state.officials[zongzhengId] : undefined;
  const rank = missingRank ?? '贵妃';
  const cands = generateConsortCandidates(rng, 3, rank, collectAllUsedNames(state), state.emperor.surname);
  return {
    id: `mem_consort_replace_${state.turn}_${rank}`,
    turn: state.turn,
    kind: 'accession_consorts',
    title: `宗正寺奏请：补选${rank}`,
    senderName: zongzheng?.name ?? '宗正寺卿',
    senderOffice: '宗正寺卿',
    senderFaction: zongzheng?.faction ?? 'shijia',
    body: `臣${zongzheng?.name ?? '宗正寺卿'}谨奏：今中宫并诸妃在位${living}人，${rank}之位悬缺。祖制后宫定额五人，缺位当以同阶良家女子顶替。臣等谨选三人，伏请陛下择一补入。`,
    consortCandidates: cands,
    resolved: false,
    urgent: true,
    choices: cands.map((c) => ({
      id: `consort_${c.id}`,
      label: `册${c.name}（${c.rank}）`,
      hint: `${c.familyNote} · ${c.trait} · ${getQualitativeLooks(c.talent)}`,
      style: 'secondary' as const,
    })),
  };
}

/** 三十岁广选奏章：补入德妃、贤妃，后宫由三人扩至五人（仅一次） */
export function buildHaremExpansionMemorial(state: GameState, rng: SeededRng): Memorial | null {
  if (state.emperor.age < 30 || state.emperor.haremExpanded) return null;
  const living = state.consorts.filter((c) => c.alive).length;
  if (living >= 5 || state.memorials.some((m) => !m.resolved && m.kind === 'harem_expansion')) return null;
  const zongzhengId = state.centralOffices.zongzheng_qing?.holderId;
  const zongzheng = zongzhengId ? state.officials[zongzhengId] : undefined;
  const usedNames = collectAllUsedNames(state);
  const groups = ['德妃', '贤妃'].map((rank) => ({
    title: rank,
    rank: rank as Consort['rank'],
    candidates: generateConsortCandidates(rng, 3, rank as Consort['rank'], usedNames, state.emperor.surname),
  }));
  return {
    id: `mem_harem_expansion_${state.turn}`,
    turn: state.turn,
    kind: 'harem_expansion',
    title: '宗正寺奏请：广选妃嫔以广皇嗣',
    senderName: zongzheng?.name ?? '宗正寺卿',
    senderOffice: '宗正寺卿',
    senderFaction: zongzheng?.faction ?? 'shijia',
    body: `臣${zongzheng?.name ?? '宗正寺卿'}谨奏：陛下春秋三十，后宫仅${living}人。依祖制当广选德妃、贤妃，以足五人之数、广皇嗣而安宗庙。伏请陛下于两档中各择一人。`,
    consortSelectionGroups: groups,
    resolved: false,
    urgent: false,
    choices: [],
  } as Memorial;
}

/** 由候选创建 Consort 实例 */
export function createConsortFromCandidate(c: ConsortCandidate): Consort {
  const isEmpress = c.rank === '皇后';
  return {
    id: `consort_${c.id}`,
    name: c.name,
    rank: c.rank,
    familyFaction: c.familyFaction,
    age: c.age,
    health: clamp(80 + (c.talent - 70) / 3, 60, 96),
    births: 0,
    maxBirths: isEmpress ? 5 : 4,
    cooldownSeasons: 0,
    alive: true,
    favor: Math.round(55 + (c.talent - 70) * 0.6),
    influence: isEmpress ? 70 : 40,
    resentment: 0,
  };
}

/** 生成先帝本纪（封装 templeSystem，填充拟谥结果），写入 GameState */
export function recordPredecessorAnnalsFromShiyi(
  state: GameState,
  ending: { triggerLabel: string; totalScore: number; summary: string; notableDeeds: string[] },
  char: string,
  tier: '上谥' | '平谥' | '下谥',
  meaning: string
): void {
  const temple = tier === '上谥' ? '仁宗' : tier === '平谥' ? '穆宗' : '悼宗';
  state.emperor.predecessorPosthumous = char;
  state.emperor.predecessorTemple = temple;
  state.predecessorAnnals = buildPredecessorAnnals(state, {
    endingTriggerLabel: ending.triggerLabel,
    totalScore: ending.totalScore,
    posthumousChar: char,
    posthumousTemple: temple,
    posthumousMeaning: meaning,
    summary: ending.summary,
    notableDeeds: ending.notableDeeds,
  });
}
