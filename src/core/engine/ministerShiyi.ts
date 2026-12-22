// ===== 2026-11-21：辅臣录 / 佞臣录 与臣子谥法 =====
// 依据《逸周书·谥法解》与《明会典》文臣/武臣/通谥三类字表设计。
// 与皇帝单字谥不同：臣谥为双字，文武分途，第二字有高下排序；恶谥另入《佞臣录》。
import {
  FactionId,
  GameState,
  Memorial,
  MinisterDossier,
  MinisterShiyiEntry,
  MinisterShiyiTier,
  Official,
} from '../types/game';
import { SeededRng } from './rng';
import { formatEraYear } from '../utils/chrono';
import { gradeOfOffice } from './promotionRules';
import { isMartialOfficeHint } from '../data/portraits';

/** 文臣第二字，由高到低（依《明会典》，参宋制"正忠恭成端恪襄顺"） */
const WEN_TIERS: { char: string; meaning: string; minScore: number }[] = [
  { char: '正', meaning: '经纬天地、道德博闻，人臣极美之谥', minScore: 94 },
  { char: '贞', meaning: '清白守节、大虑克就', minScore: 90 },
  { char: '成', meaning: '安民立政，政以安定', minScore: 86 },
  { char: '忠', meaning: '危身奉上、险不辞难', minScore: 82 },
  { char: '端', meaning: '守礼执义、品行端方', minScore: 78 },
  { char: '定', meaning: '大虑静民、安民法古', minScore: 74 },
  { char: '简', meaning: '壹德不解、平易不疵', minScore: 70 },
  { char: '肃', meaning: '执心决断、刚德克就', minScore: 66 },
  { char: '毅', meaning: '致果为毅、强毅果敢', minScore: 62 },
  { char: '襄', meaning: '辟地有德、甲胄有劳', minScore: 58 },
  { char: '清', meaning: '清白守节、洁身自好', minScore: 54 },
  { char: '敏', meaning: '博闻多能、聪敏达理', minScore: 50 },
  { char: '靖', meaning: '安民靖难、绥静四方', minScore: 46 },
  { char: '穆', meaning: '布德执义、中情见貌', minScore: 42 },
  { char: '僖', meaning: '小心畏忌、恭慎过度', minScore: 38 },
  { char: '愍', meaning: '慈仁短折、忧民之意', minScore: 0 },
];

/** 武臣第二字，由高到低（依《明会典》武臣序） */
const WU_TIERS: { char: string; meaning: string; minScore: number }[] = [
  { char: '宁', meaning: '克定祸乱、武臣首谥', minScore: 94 },
  { char: '毅', meaning: '强毅果敢、致果为毅', minScore: 90 },
  { char: '敏', meaning: '师众以顺、克勤于事', minScore: 86 },
  { char: '襄', meaning: '辟地有德、甲胄有劳', minScore: 82 },
  { char: '肃', meaning: '执心决断、军纪严明', minScore: 78 },
  { char: '靖', meaning: '绥静四方、安民靖难', minScore: 74 },
  { char: '信', meaning: '守命共时、言出必行', minScore: 70 },
  { char: '康', meaning: '安乐抚民、武功告成', minScore: 66 },
  { char: '壮', meaning: '死于原野、武而不遂', minScore: 62 },
  { char: '恒', meaning: '恒久不息、持守坚毅', minScore: 58 },
  { char: '烈', meaning: '有功安民、秉德遵业', minScore: 54 },
  { char: '勇', meaning: '胜敌志强、临难不惧', minScore: 50 },
  { char: '愍', meaning: '慈仁短折、死事可悯', minScore: 0 },
];

/** 通谥（忠字头），文武兼备或殉国者，由高到低（依《明会典》通谥序） */
const TONG_TIERS: { char: string; meaning: string; minScore: number }[] = [
  { char: '武', meaning: '克定祸乱、忠武为通谥之首', minScore: 94 },
  { char: '烈', meaning: '有功安民、秉德遵业', minScore: 88 },
  { char: '简', meaning: '壹德不解、平易不疵', minScore: 82 },
  { char: '肃', meaning: '执心决断、刚德克就', minScore: 76 },
  { char: '毅', meaning: '强毅果敢、致果为毅', minScore: 70 },
  { char: '定', meaning: '大虑静民、安民大虑', minScore: 64 },
  { char: '襄', meaning: '辟地有德、甲胄有劳', minScore: 58 },
  { char: '敏', meaning: '博闻多能、聪敏达理', minScore: 52 },
  { char: '节', meaning: '清白守节、秉节不屈', minScore: 46 },
  { char: '愍', meaning: '在国遭忧、死事可悯', minScore: 0 },
];

/** 恶谥字表（依《逸周书》下谥法），用于《佞臣录》 */
const E_TIERS: { char: string; meaning: string }[] = [
  { char: '谬', meaning: '误国之臣，言行相违、名实不副' },
  { char: '炀', meaning: '好内远礼、逆天虐民' },
  { char: '厉', meaning: '暴虐无亲、杀戮无辜' },
  { char: '幽', meaning: '壅遏不通、隐慝难明' },
  { char: '刺', meaning: '愎狠遂过、不念民生' },
  { char: '荒', meaning: '好乐怠政、淫溺失德' },
  { char: '灵', meaning: '乱而不损、不勤成名' },
  { char: '丑', meaning: '怙威肆行、恶德昭彰' },
];

/**
 * 是否曾任正三品及以上：按履历中已任最高品级（数字最小）判定，含从二品半级。
 * 旧档无履历时按当前职兜底，保证开局预设老臣与老档仍可入录。
 */
export function hasHighGradeService(state: GameState, off: Official): boolean {
  const history = off.careerHistory ?? [];
  if (!history.length) return off.officeId ? gradeOfOffice(off.officeId, state) <= 3 : false;
  return history.some((r) => gradeOfOffice(r.officeId, state) <= 3);
}

/** 取履历中最高品级官职的玩家可见标签，致仕后病逝不把「致仕荣休」写进谥册。 */
export function highestOfficeLabel(state: GameState, off: Official): string {
  const history = off.careerHistory ?? [];
  if (!history.length) return off.officeLabel;
  const best = history.reduce((a, b) => (
    gradeOfOffice(b.officeId, state) < gradeOfOffice(a.officeId, state) ? b : a
  ));
  return best.officeLabel || off.officeLabel;
}

/**
 * 卒年用词对应品级：在任死亡取现任官职品级，致仕/削职等无实任者取履历最后一条实职品级。
 * 与入录门槛（履历最高品级）不同——「薨/终/卒」按最终品级定，不是一生最高品。旧档缺省 undefined 由展示层兜底。
 */
export function finalOfficeGrade(state: GameState, off: Official): number | undefined {
  if (off.officeId) return gradeOfOffice(off.officeId, state);
  const history = off.careerHistory ?? [];
  if (!history.length) return undefined;
  const last = history[history.length - 1];
  return last?.officeId ? gradeOfOffice(last.officeId, state) : undefined;
}

/**
 * 文武归属取最后官职：在任取现任、致仕取履历最后一条实职，复用立绘层文武真源。
 * 游戏文武分治，不存在文臣转武官/武官转文臣，故最后官职即其一生文武归属。
 */
function finalOfficeMartial(off: Official): boolean {
  if (off.officeId) return isMartialOfficeHint(off.officeId, off.officeLabel);
  const history = off.careerHistory ?? [];
  if (history.length) {
    const last = history[history.length - 1];
    if (last?.officeId || last?.officeLabel) {
      return isMartialOfficeHint(last.officeId, last.officeLabel);
    }
  }
  return isMartialOfficeHint(off.officeId, off.officeLabel);
}

/** 是否被弹劾查实：外朝旧案与佞臣录共用同一真相源，隐案未发不算。 */
export function wasVerifiedConviction(state: GameState, off: Official): boolean {
  return (state.impeachments ?? []).some(
    (c) => c.targetOfficialId === off.id && c.result === 'substantiated',
  );
}

/** 终身无劣迹：未考下下、未贬官削职、无弹劾查实之罪；隐案未发者按无劣迹论。 */
export function hasCleanRecord(state: GameState, off: Official): boolean {
  if (off.everLowestAppraisal || off.lastAppraisal === '下下') return false;
  if (off.demotedFromGrade !== undefined || off.wasCommoner) return false;
  return !wasVerifiedConviction(state, off);
}

/** 根据生平档案定档，返回该档的谥字（首字 + 第二字） */
function chooseShiyi(d: MinisterDossier, tier: MinisterShiyiTier): { char: string; meaning: string } {
  const score = d.governanceScore;
  if (tier === '恶谥') {
    // 贪腐越高、忠诚越低，恶谥越重
    const severity = d.corruption - d.loyalty;
    const idx = severity > 30 ? 0 : severity > 10 ? 1 : severity > -10 ? 2 : 3;
    const e = E_TIERS[Math.min(idx, E_TIERS.length - 1)];
    return { char: e.char, meaning: e.meaning };
  }
  const table = tier === '文臣' ? WEN_TIERS : tier === '武臣' ? WU_TIERS : TONG_TIERS;
  const prefix = tier === '文臣' ? '文' : tier === '武臣' ? '武' : '忠';
  // 战死者封顶到"愍/烈/壮"的哀悯档，不授极高美谥（合古制"死事者予恤谥"）
  const effectiveScore = d.diedInBattle ? Math.min(score, 66) : score;
  const pick = table.find((t) => effectiveScore >= t.minScore) ?? table[table.length - 1];
  return { char: `${prefix}${pick.char}`, meaning: pick.meaning };
}

/** 判定该官员应入哪一谥类 */
export function resolveShiyiTier(d: MinisterDossier): MinisterShiyiTier {
  // 为国捐躯者一律从优恤谥，不看贪腐、忠诚，也不限品级。
  if (d.diedInBattle) return '通谥';
  // 恶谥只留给已弹劾查实、因罪伏法者；未按验的特旨刑死不生成谥折。
  // 犯罪削职者死后亦入恶谥：其死因由削职待谥链写成「削职后病逝」，仅该路径会带「削职」字样。
  if (d.deathCause.includes('赐死') || d.deathCause.includes('诛') || d.deathCause.includes('削职')) return '恶谥';
  // 其余善终者按文武分途。
  return d.isMartial ? '武臣' : '文臣';
}

/** 从官员生成生平档案（在官员死亡/致仕时调用） */
export function buildMinisterDossier(
  state: GameState,
  off: Official,
  deathCause: string,
  rng: SeededRng,
  extra?: { deathCampaignLabel?: string; finalGrade?: number; finalMartial?: boolean },
): MinisterDossier {
  const diedInBattle = deathCause.includes('阵亡') || deathCause.includes('殉国');
  // 开局预设的先帝老臣：用随机生成的褒迹作生平，保证叙事与好谥相称
  const notableDeeds: string[] = off.presetDeeds ? [...off.presetDeeds] : [];
  if (!off.presetDeeds) {
  if (off.tenureSeasons >= 20) notableDeeds.push(`任职${Math.floor(off.tenureSeasons / 4)}载，久历事任`);
  if (off.admin >= 75) notableDeeds.push('治才精明，考课屡列上等');
  if (off.military >= 75) notableDeeds.push('熟谙兵略，边备修明');
  if (off.prestige >= 75) notableDeeds.push('声望卓著，朝野推重');
  // 为国捐躯者行状只记战功与才守，不以贪腐/忠诚属性添褒贬。
  if (off.loyalty >= 80 && !diedInBattle) notableDeeds.push('忠忱事主，始终不渝');
  if (off.corruption >= 65 && !diedInBattle) notableDeeds.push('颇涉贪墨，屡遭物议');
  if (diedInBattle) notableDeeds.push('临阵力战，死于封疆');
  }
  const governanceScore = Math.round(
    off.admin * 0.35 + off.prestige * 0.25 + off.loyalty * 0.25 + (100 - off.corruption) * 0.15,
  );
  const dossier: MinisterDossier = {
    officialId: off.id,
    name: off.name,
    peakOfficeLabel: off.officeLabel,
    faction: off.faction,
    // v3.0 续补十二：文武归属看最后官职（复用立绘真源），不再按武略属性/防御使标签粗判。
    isMartial: extra?.finalMartial ?? finalOfficeMartial(off),
    diedInBattle,
    deathTurn: state.turn,
    deathCause,
    battlesWon: 0,
    governanceScore,
    loyalty: off.loyalty,
    corruption: off.corruption,
    notableDeeds: notableDeeds.length ? notableDeeds : ['生平谨守职分，无甚显迹'],
    shiyiGrade: extra?.finalGrade ?? finalOfficeGrade(state, off),
    deathCampaignLabel: extra?.deathCampaignLabel,
  };
  const tier = resolveShiyiTier(dossier);
  // 行状须与谥类一致：恶谥者不列褒迹，只陈其真实败德，避免"恶谥配褒义行状"自相矛盾。
  // （生前属性如忠诚高者被赐死仍得恶谥，此时"忠忱事主"之类褒语不得入行状。）
  if (tier === '恶谥' && !off.presetDeeds) {
    const blame: string[] = [];
    if (off.corruption >= 50) blame.push('贪墨无厌，货赂公行');
    if (off.loyalty < 55) blame.push('事主不忠，阴怀异志');
    if (deathCause.includes('赐死') || deathCause.includes('诛')) blame.push('坐罪伏诛，身败名裂');
    if (deathCause.includes('削职')) blame.push('以罪削籍，名位俱夺');
    if (off.admin < 45) blame.push('行政昏聩，庶政废弛');
    if (off.military >= 75 && !blame.length) blame.push('恃功骄横，陵轹同列');
    dossier.notableDeeds = blame.length ? blame.slice(0, 3) : ['居官无状，声名狼藉'];
  }
  const main = chooseShiyi(dossier, tier);
  // 三候选：主谥 + 相邻两档（升一格/降一格），供玩家三选一
  const candidates: { char: string; meaning: string; tier: MinisterShiyiTier }[] = [
    { ...main, tier },
  ];
  const table = tier === '恶谥' ? E_TIERS : tier === '文臣' ? WEN_TIERS : tier === '武臣' ? WU_TIERS : TONG_TIERS;
  const prefix = tier === '文臣' ? '文' : tier === '武臣' ? '武' : tier === '通谥' ? '忠' : '';
  // 候选谥号须完整（带"文/武/忠"前缀），不可只显示单字
  const full = (c: string) => tier === '恶谥' ? c : `${prefix}${c}`;
  const mainIdx = table.findIndex((t) => main.char.endsWith(t.char));
  if (mainIdx > 0) {
    const up = table[mainIdx - 1];
    candidates.push({ char: full(up.char), meaning: up.meaning, tier });
  }
  if (mainIdx >= 0 && mainIdx < table.length - 1) {
    const down = table[mainIdx + 1];
    candidates.push({ char: full(down.char), meaning: down.meaning, tier });
  }
  while (candidates.length < 3) {
    const extra = table[rng.int(0, table.length - 1)];
    const extraChar = full(extra.char);
    if (!candidates.some((c) => c.char === extraChar)) {
      candidates.push({ char: extraChar, meaning: extra.meaning, tier });
    }
  }
  dossier.shiyiCandidates = candidates.slice(0, 3);
  return dossier;
}

/** 生成礼部/翰林/门下三步拟谥叙述 */
export function buildShiyiNarratives(
  state: GameState,
  d: MinisterDossier,
  libuName: string,
  hanlinName: string,
  menxiaName: string,
): { libu: string; hanlin: string; menxia: string } {
  const deeds = d.notableDeeds.join('；');
  const tierLabel = d.shiyiCandidates?.[0]?.tier ?? '文臣';
  const chars = d.shiyiCandidates?.map((c) => `「${c.char}」`).join('、') ?? '';
  return {
    libu: `【礼部拟谥 · ${libuName}】故${d.peakOfficeLabel}${d.name}，核其生前行状：${deeds}。谨按谥法${tierLabel}之例，拟${chars}三字，伏请圣裁。`,
    hanlin: `【翰林驳议 · ${hanlinName}】翰林院核其行状：${d.diedInBattle ? '死于王事，宜从优恤' : '生平事迹如上'}，所拟诸谥皆有依据${d.corruption >= 65 ? '；惟其贪墨之议，不可尽掩' : ''}。谨议。`,
    menxia: `【门下复核 · ${menxiaName}】门下省核验考课与实录，参酌众议，准礼部所拟，请陛下于三谥中钦定其一，以昭劝惩。`,
  };
}

/** 将选定的谥号写入档案并入录（善入辅臣录，恶入佞臣录） */
export function recordMinisterShiyi(
  state: GameState,
  officialId: string,
  chosenChar: string,
  playerComment?: string,
): void {
  const d = state.ministerDossiers?.[officialId];
  if (!d || d.finalShiyi) return;
  const cand = d.shiyiCandidates?.find((c) => c.char === chosenChar) ?? d.shiyiCandidates?.[0];
  d.finalShiyi = chosenChar;
  d.finalMeaning = cand?.meaning ?? '';
  d.finalTier = cand?.tier ?? resolveShiyiTier(d);
  const entry: MinisterShiyiEntry = {
    ...d,
    recordedTurn: state.turn,
    eraYearLabel: formatEraYear(state.emperor.eraName, state.year),
    playerComment,
  };
  if (!state.starchives) state.starchives = [];
  if (!state.shameArchives) state.shameArchives = [];
  if (d.finalTier === '恶谥') {
    state.shameArchives.unshift(entry);
  } else {
    state.starchives.unshift(entry);
  }
}

/** 生成辅臣谥议奏章（三选一，复用礼部拟谥流程） */
export function buildMinisterShiyiMemorial(
  state: GameState,
  d: MinisterDossier,
  libuName: string,
  hanlinName: string,
  menxiaName: string,
): Memorial {
  const narratives = buildShiyiNarratives(state, d, libuName, hanlinName, menxiaName);
  const candidates = d.shiyiCandidates ?? [];
  return {
    id: `minister_shiyi_${d.officialId}_${state.turn}`,
    kind: 'minister_shiyi',
    turn: state.turn,
    title: `${d.diedInBattle ? '恤谥' : '议谥'}：故${d.peakOfficeLabel}${d.name}`,
    senderName: libuName,
    senderOffice: '礼部尚书',
    senderFaction: 'qingliu',
    body: `${narratives.libu}\n\n${narratives.hanlin}\n\n${narratives.menxia}`,
    resolved: false,
    urgent: false,
    dossierOfficialId: d.officialId,
    ministerShiyiCandidates: candidates,
    choices: candidates.map((c) => ({
      id: c.char,
      label: `${c.char} · ${c.meaning}`,
      hint: c.tier === '恶谥' ? '此谥入《佞臣录》' : '此谥入《辅臣录》',
      style: c.tier === '恶谥' ? 'danger' : 'primary',
    })),
  };
}

/** 供《辅臣录》/《佞臣录》展示的派系名（安全兜底） */
export function factionLabelFor(f: FactionId | undefined): string {
  return f ?? '中立';
}
