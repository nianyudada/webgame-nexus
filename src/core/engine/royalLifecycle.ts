/**
 * 皇子生命周期：二十岁择居、太子薨逝继储
 *
 * 设定：
 * - 十六岁必封亲王（居地二选一：留京参政 / 出镇食邑，皆亲王），此时**不**派生就藩折
 * - 二十岁统一上「就藩 / 留京 / 暂缓」折。选就藩派生县级钦点折；留京/暂缓后
 *   仍可由玩家在宗正寺随时下旨安排就藩（常设入口，不随折子消失）。
 * - 太子薨逝：清除其储君标记，宗正寺当季上继储折，优先嫡子（年长、资质）
 *   无嫡子取庶子；被钦点者若已就藩，则召回京师、食邑归还朝廷。
 *
 * 硬边界：
 * - 新增字段全部 optional，schemaVersion 不变；旧档按缺省走"未触发/未定居"。
 * - 折子生成不掷 rng（固定种子零漂移）；不直接改叛乱压力、边防阈值、兵额。
 * - 同一皇子二十岁择居折每人一次；继储折每次薨逝只上一次（新太子立成后清空）。
 */
import { GameState, Memorial, RoyalMember } from '../types/game';
import { addChronicle } from './simulation';
import { recordPersonageEvent } from './personageArchive';
import { SeededRng } from './rng';
import { buildResidenceMemorial } from './royalResidence';
import { GUARD_COMMANDER_OFFICE_ID, applyDynasticKinStats, isPrinceInCapital, isRoyalBloodOfficial } from './royalPeerageSystem';
import { eligibleGuardPrinces, installGuardCommander } from './guardCommanderRules';
import { createOfficial } from './initGame';
import { directAppointKinPool } from './dynasticKinExamSystem';
import { openCareer } from './nominationSystem';

const PLAN_PREFIX = 'residence_plan_';
const SUCCEED_PREFIX = 'succeed_';

function senderOf(state: GameState): { name: string; faction: Memorial['senderFaction']; id?: string } {
  const id = state.centralOffices.zongzheng_qing?.holderId;
  const off = id ? state.officials[id] : undefined;
  return { name: off?.name ?? '宗正寺卿', faction: off?.faction ?? 'shijia', id: id ?? undefined };
}

/** 二十岁择居折是否已上过（每人一次） */
function planPrompted(state: GameState, royalId: string): boolean {
  return (state.residencePlanPromptedIds ?? []).includes(royalId);
}

/**
 * 生成二十岁择居折：在世皇子年二十、已封王（亲王/郡王皆可）、尚未定居地
 * 且此前未上过本折、无在途同折。留京亲王也可选就藩（宗正寺常设入口兜底）。
 */
export function buildResidencePlanMemorial(state: GameState, royal: RoyalMember): Memorial | null {
  if (!royal.alive || royal.relation !== '皇子' || royal.age < 20) return null;
  if (!royal.peerage || royal.isCrownPrince) return null;
  if (royal.peerage.residenceCountyId || royal.peerage.residencePrefectureId) return null;
  if (planPrompted(state, royal.id)) return null;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'residence_plan' && m.targetRoyalId === royal.id)) return null;
  const sender = senderOf(state);
  const rankLabel = royal.peerage.rank === '亲王' ? '亲王' : '郡王';
  return {
    id: `residence_plan_${royal.id}_${state.turn}`,
    kind: 'residence_plan',
    turn: state.turn,
    title: `宗正奏请：${royal.name}年二十定就藩`,
    senderName: sender.name,
    senderOffice: '宗正寺',
    senderFaction: sender.faction,
    senderId: sender.id,
    targetRoyalId: royal.id,
    body:
      `宗正寺奏：皇子${royal.name}今已二十，爵为${rankLabel}。祖制王爵既受，居地宜定：` +
      `就藩则钦点内地一县为邸，田赋二成五归王府；留京则参闻朝政，日后仍可降旨出镇；` +
      `亦可视时事暂缓。伏候圣裁。`,
    urgent: false,
    resolved: false,
    choices: [
      { id: `${PLAN_PREFIX}go`, label: '就藩 · 钦点内地封地', hint: '下道宗正寺另呈县名单，由陛下钦点具体县', style: 'primary' },
      { id: `${PLAN_PREFIX}stay`, label: '留京 · 参闻朝政', hint: '日后仍可从宗正寺下旨安排就藩', style: 'secondary' },
      { id: `${PLAN_PREFIX}defer`, label: '暂缓 · 再议居地', hint: '爵位照旧，日后仍可下旨安排就藩', style: 'secondary' },
    ],
  };
}

/** 季末扫描：为所有符合条件的皇子生成二十岁择居折；不掷 rng。 */
export function generateResidencePlanMemorials(state: GameState): void {
  for (const royal of state.royals ?? []) {
    const mem = buildResidencePlanMemorial(state, royal);
    if (mem) state.memorials.unshift(mem);
  }
}

/**
 * 裁决二十岁择居折：
 * - go：记 prompted、写 residencePlan，并返回需要派生的县级折（由 simulation 负责 unshift）
 * - stay/defer：只记 prompted 与 residencePlan，不派生居地折，常设入口仍可安排。
 */
export function applyResidencePlanDecision(
  state: GameState,
  mem: Memorial,
  choiceId: string,
): { note: string; residenceMem?: Memorial } {
  const royal = (state.royals ?? []).find((r) => r.id === mem.targetRoyalId);
  if (!royal || !royal.peerage) return { note: '玉牒无其人或其爵未定，择居未施行。' };
  const prompted = state.residencePlanPromptedIds ?? (state.residencePlanPromptedIds = []);
  if (!prompted.includes(royal.id)) prompted.push(royal.id);

  if (choiceId === `${PLAN_PREFIX}go`) {
    royal.peerage.residencePlan = 'go';
    const residenceMem = buildResidenceMemorial(state, royal);
    const note = residenceMem
      ? `钦定${royal.name}就藩，宗正寺续呈封地县名单，候陛下钦点。`
      : `钦定${royal.name}就藩，然无可封之县，宗正寺续议以闻。`;
    addChronicle(state, '宗室', note, true);
    recordPersonageEvent(state, royal.id, '年二十奉旨就藩，挈家出镇。', '封爵');
    return { note, residenceMem: residenceMem ?? undefined };
  }
  if (choiceId === `${PLAN_PREFIX}stay`) {
    royal.peerage.residencePlan = 'stay';
    const note = `钦定${royal.name}留京参政，日后仍可降旨出镇就藩。`;
    addChronicle(state, '宗室', note, true);
    recordPersonageEvent(state, royal.id, '年二十奉旨留京，参闻朝政。', '封爵');
    return { note };
  }
  if (choiceId === `${PLAN_PREFIX}defer`) {
    royal.peerage.residencePlan = 'defer';
    const note = `皇子${royal.name}居地暂缓，爵命照旧，日后仍可议就藩。`;
    addChronicle(state, '宗室', note);
    recordPersonageEvent(state, royal.id, '年二十居地暂缓，仍候朝议。', '封爵');
    return { note };
  }
  return { note: '所奏居地与题意不合，未予施行。' };
}

/** 常设入口：玩家在宗正寺主动为已封王、尚未定居的皇子安排就藩。 */
export function arrangeResidence(state: GameState, royalId: string): Memorial | null {
  const royal = (state.royals ?? []).find((r) => r.id === royalId);
  if (!royal || !royal.alive || royal.relation !== '皇子' || !royal.peerage || royal.isCrownPrince) return null;
  if (royal.peerage.residenceCountyId || royal.peerage.residencePrefectureId) return null;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'royal_residence' && m.targetRoyalId === royalId)) return null;
  return buildResidenceMemorial(state, royal);
}

/** 太子薨逝：清储君标记、记薨逝，置继储待办标记。 */
export function clearFallenCrownPrince(state: GameState, royal: RoyalMember): void {
  if (!royal.isCrownPrince) return;
  royal.isCrownPrince = false;
  if (royal.title === '皇太子') {
    royal.title = royal.peerage?.title ? `${royal.peerage.title}${royal.peerage.rank}` : '皇子（故太子）';
  }
  state.lastHeirLossTurn = state.turn;
  state.successionProposedTurn = undefined;
  addChronicle(state, '宗室', `皇太子${royal.name}薨逝，东宫空悬，宗正寺当奏请续立储君。`, true);
  recordPersonageEvent(state, royal.id, '薨逝，储位空悬，朝野震动。', '薨逝');
}

/**
 * 继储折：储位因薨逝空悬（lastHeirLossTurn 有效、无在世太子）、本季尚未上折、无在途折时生成。
 * 候选优先嫡子，按年长→资质排序；无嫡子则庶子同序。每候选一选项，附"再议"。
 */
export function buildHeirSuccessionMemorial(state: GameState): Memorial | null {
  if (state.lastHeirLossTurn === undefined) return null;
  if (state.successionProposedTurn === state.turn) return null;
  if ((state.royals ?? []).some((r) => r.alive && r.isCrownPrince)) return null;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'heir_succession')) return null;
  const candidates = (state.royals ?? [])
    .filter((r) => r.alive && r.relation === '皇子' && r.age >= 16 && !r.isCrownPrince)
    .sort((a, b) => {
      const la = a.isLegitimate === true ? 1 : 0;
      const lb = b.isLegitimate === true ? 1 : 0;
      return lb - la || b.age - a.age || (b.talent ?? 0) - (a.talent ?? 0);
    });
  if (candidates.length === 0) return null;
  const sender = senderOf(state);
  const lines = candidates
    .map((r) => `${r.name}（${r.age}岁，${r.isLegitimate ? '嫡出' : '庶出'}，资质${r.talent >= 75 ? '聪慧' : r.talent >= 55 ? '中正' : '平庸'}）`)
    .join('；');
  const choices = candidates.map((r) => ({
    id: `${SUCCEED_PREFIX}${r.id}`,
    label: `立${r.name}为皇太子${r.isLegitimate ? '（嫡出）' : '（庶出）'}`,
    hint: `${r.age}岁 · ${r.talent >= 75 ? '聪慧' : r.talent >= 55 ? '中正' : '平庸'}${r.peerage?.residenceCountyId || r.peerage?.residencePrefectureId ? ' · 已就藩，须召回京师' : ''}`,
    style: (r.isLegitimate ? 'primary' : 'secondary') as 'primary' | 'secondary',
  }));
  choices.push({ id: 'succeed_defer', label: '再议 · 储位暂悬', hint: '本季不立，宗正寺仍可续奏；储位久悬有微词', style: 'secondary' });
  return {
    id: `heir_succession_${state.turn}`,
    kind: 'heir_succession',
    turn: state.turn,
    title: '宗正寺奏请：储位空悬，续立皇太子',
    senderName: sender.name,
    senderOffice: '宗正寺',
    senderFaction: sender.faction,
    senderId: sender.id,
    body: `臣${sender.name}谨奏：皇太子薨逝，国本不可久虚。今在世皇子可嗣者：${lines}。伏请陛下择其一正位东宫，以安中外。`,
    urgent: true,
    resolved: false,
    choices,
  };
}

/** 季末生成继储折（不掷 rng）。 */
export function maybeGenerateHeirSuccessionMemorial(state: GameState): void {
  const mem = buildHeirSuccessionMemorial(state);
  if (mem) {
    state.memorials.unshift(mem);
    state.successionProposedTurn = state.turn;
  }
}

/**
 * 召回就藩太子：清除居地字段、食邑归还朝廷、记编年与档案。
 * 由 designate_heir 调用；不改变爵位/封号本身。
 */
export function recallPrinceFromFief(state: GameState, prince: RoyalMember): string | null {
  const peerage = prince.peerage;
  if (!peerage) return null;
  const countyId = peerage.residenceCountyId ?? peerage.fiefCountyId;
  if (!peerage.residenceCountyId && !peerage.residencePrefectureId && !peerage.fiefCountyId) return null;
  const county = countyId ? state.counties[countyId] : undefined;
  if (county && county.fiefOwnerRoyalId === prince.id) {
    delete county.fiefOwnerRoyalId;
    delete county.fiefLeakRate;
  }
  const place = county?.name ?? '';
  delete peerage.residenceCountyId;
  delete peerage.residencePrefectureId;
  delete peerage.residenceKind;
  delete peerage.fiefCountyId;
  peerage.residencePlan = 'stay';
  const note = place
    ? `钦召回京：${prince.name}罢${place}就藩，原食邑归还朝廷，入东宫。`
    : `钦召回京：${prince.name}罢就藩，入东宫。`;
  addChronicle(state, '宗室', note, true);
  recordPersonageEvent(state, prince.id, '奉诏召回京师，原食邑归还朝廷，正位东宫。', '立储');
  return note;
}

const RECALL_PREFIX = 'royal_recall_to_';

/** 在世留京亲王（已封亲王、留京参政，非储君） */
function capitalPrinces(state: GameState): RoyalMember[] {
  return (state.royals ?? []).filter(
    (r) => r.alive && r.relation === '皇子' && !r.isCrownPrince
      && r.peerage?.rank === '亲王' && isPrinceInCapital(r),
  );
}

/** 在世出镇食邑亲王（已封亲王、出镇就藩，非储君） */
function fiefPrinces(state: GameState): RoyalMember[] {
  return (state.royals ?? []).filter(
    (r) => r.alive && r.relation === '皇子' && !r.isCrownPrince
      && r.peerage?.rank === '亲王' && !isPrinceInCapital(r),
  );
}

/**
 * 回京补阙折：在世留京亲王为 0、无在册皇太子或无在任殿前司都指挥使，且存在出镇食邑亲王时生成。
 * 回京仅参政（食邑归还朝廷、保留亲王爵位），改立皇太子或仍掌禁军另行安排，不自动兼任。
 * 不掷 rng、零主 RNG 漂移；已在途同折不重复生成。
 */
export function buildRoyalRecallMemorial(state: GameState): Memorial | null {
  if (capitalPrinces(state).length > 0) return null;
  const hasHeir = (state.royals ?? []).some((r) => r.alive && r.isCrownPrince);
  const holderId = state.centralOffices.dianqiansi?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  const hasGuard = Boolean(holder && holder.status !== 'dead' && holder.officeId === 'dianqiansi');
  if (hasHeir && hasGuard) return null;
  const fiefs = fiefPrinces(state);
  if (fiefs.length === 0) return null;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'royal_recall')) return null;
  const sender = senderOf(state);
  const choices: Memorial['choices'] = fiefs.map((r) => {
    const county = r.peerage?.residenceCountyId ? state.counties[r.peerage.residenceCountyId] : undefined;
    return {
      id: `${RECALL_PREFIX}${r.id}`,
      label: `调${r.name}还京参政`,
      hint: county ? `罢${county.name}食邑、归还朝廷，保留${r.peerage?.title ?? ''}亲王爵位，回京参闻朝政` : '罢就藩、归还食邑，保留亲王爵位，回京参闻朝政',
      style: 'primary' as const,
    };
  });
  choices.push({ id: 'royal_recall_defer', label: '暂不调回', hint: '宗室仍镇食邑，储位与禁军另行安排', style: 'secondary' });
  const lines = fiefs.map((r) => {
    const county = r.peerage?.residenceCountyId ? state.counties[r.peerage.residenceCountyId] : undefined;
    return `${r.name}（${r.peerage?.title ?? ''}亲王${county ? `，食邑${county.name}` : ''}）`;
  }).join('；');
  const gap = [!hasHeir ? '东宫储位空悬' : '', !hasGuard ? '殿前司禁军无在任都指挥使' : ''].filter(Boolean).join('、');
  return {
    id: `royal_recall_${state.turn}`,
    kind: 'royal_recall',
    turn: state.turn,
    title: '宗正奏请：留京亲王尽殁，请调藩王还京补阙',
    senderName: sender.name,
    senderOffice: '宗正寺',
    senderFaction: sender.faction,
    senderId: sender.id,
    body: `宗正寺奏：今在世留京亲王已无人，${gap}。宗室出镇食邑者尚有：${lines}。` +
      `伏请陛下择一员调回京城参闻朝政，原食邑归还朝廷、亲王爵位如故；改立储君或承掌禁军，另行降旨。伏候圣裁。`,
    urgent: false,
    resolved: false,
    choices,
  };
}

/** 季末生成回京补阙折（不掷 rng）。 */
export function maybeGenerateRoyalRecallMemorial(state: GameState): void {
  const mem = buildRoyalRecallMemorial(state);
  if (mem) state.memorials.unshift(mem);
}

/** 裁决回京补阙折：仅调回京城参政、归还食邑，不改爵位、不自动任殿前司或立储。 */
export function applyRoyalRecallDecision(state: GameState, mem: Memorial, choiceId: string): string {
  if (choiceId === 'royal_recall_defer') {
    const note = '宗正寺所奏调藩王还京，帝命暂缓，诸王仍镇食邑。';
    addChronicle(state, '宗室', note);
    return note;
  }
  if (!choiceId.startsWith(RECALL_PREFIX)) return '所奏与题意不合，未予施行。';
  const royalId = choiceId.slice(RECALL_PREFIX.length);
  const royal = (state.royals ?? []).find((r) => r.id === royalId && r.alive && r.peerage?.rank === '亲王' && !isPrinceInCapital(r));
  if (!royal || !royal.peerage) return '玉牒无其人或其已不在藩镇，调回未施行。';
  const peerage = royal.peerage;
  const countyId = peerage.residenceCountyId ?? peerage.fiefCountyId;
  const county = countyId ? state.counties[countyId] : undefined;
  if (county && county.fiefOwnerRoyalId === royal.id) {
    delete county.fiefOwnerRoyalId;
    delete county.fiefLeakRate;
  }
  delete peerage.residenceCountyId;
  delete peerage.residencePrefectureId;
  delete peerage.residenceKind;
  delete peerage.fiefCountyId;
  peerage.residencePlan = 'stay';
  const note = county
    ? `钦调${royal.name}还京参政，${county.name}食邑归还朝廷，亲王爵位如故。`
    : `钦调${royal.name}还京参政，食邑归还朝廷，亲王爵位如故。`;
  addChronicle(state, '宗室', note, true);
  recordPersonageEvent(state, royal.id, '奉诏还京参闻朝政，原食邑归还朝廷，亲王爵位如故。', '封爵');
  return note;
}

const GUARD_REPLACE_PREFIX = 'guard_replace_to_';

/**
 * 禁军血亲替换折：掌殿前司的血亲考课下下，且另有合格血亲可替换时才出折。
 * 玩家选「不替换」维持留任（沿用现行免削议）；选替换则新血亲接掌，被替换者保留亲王爵位、只解禁军职。
 * 仅随三年考课生成一次，不掷 rng、零主 RNG 漂移。
 */
export function maybeGenerateGuardReplacementMemorial(state: GameState): void {
  const holderId = state.centralOffices[GUARD_COMMANDER_OFFICE_ID]?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  if (!holder || holder.status !== 'active' || holder.officeId !== GUARD_COMMANDER_OFFICE_ID) return;
  if (!isRoyalBloodOfficial(holder) || holder.lastAppraisal !== '下下') return;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'guard_replacement')) return;
  const currentRoyal = (state.royals ?? []).find((r) => r.id === holder.royalMemberId || r.commandsGuards);
  const replacements = eligibleGuardPrinces(state).filter((r) => r.id !== currentRoyal?.id);
  if (replacements.length === 0) return;
  const sender = senderOf(state);
  const choices: Memorial['choices'] = replacements.map((r) => ({
    id: `${GUARD_REPLACE_PREFIX}${r.id}`,
    label: `以${r.name}接掌殿前司`,
    hint: `${r.title || '亲王'}，年${r.age}岁，留京在世、未圈禁；${holder.name}解禁军职、亲王爵位如故`,
    style: 'primary' as const,
  }));
  choices.push({ id: 'guard_replace_keep', label: '不替换，维持留任', hint: '沿用祖制免削议，留任申饬以观后效', style: 'secondary' });
  state.memorials.unshift({
    id: `guard_replacement_${state.turn}`,
    kind: 'guard_replacement',
    turn: state.turn,
    title: '宗正奏请：掌禁军血亲考课下下，请定去留',
    senderName: sender.name,
    senderOffice: '宗正寺',
    senderFaction: sender.faction,
    senderId: sender.id,
    body: `宗正寺奏：殿前司都指挥使${holder.name}本届考课列下下。按祖制宗室世掌禁军，不自动罢黜，` +
      `然另有合格血亲可承虎符：${replacements.map((r) => `${r.name}（${r.title || '亲王'}）`).join('、')}。` +
      `若改命接掌，${holder.name}仍保留亲王爵位、只解禁军职；若不开缺，则维持留任、申饬以观后效。伏候圣裁。`,
    urgent: false,
    resolved: false,
    choices,
  });
}

/** 裁决禁军血亲替换折：替换走派生 RNG、零主 RNG 漂移；被替换者保留亲王爵位、只解禁军职。 */
export function applyGuardReplacementDecision(state: GameState, choiceId: string): string {
  if (choiceId === 'guard_replace_keep') {
    const holderId = state.centralOffices[GUARD_COMMANDER_OFFICE_ID]?.holderId;
    const holder = holderId ? state.officials[holderId] : undefined;
    const note = `帝命${holder?.name ?? '掌禁军血亲'}维持留任，申饬以观后效，亲王爵位如故。`;
    addChronicle(state, '宗室', note, true);
    return note;
  }
  if (!choiceId.startsWith(GUARD_REPLACE_PREFIX)) return '所奏与题意不合，未予施行。';
  const royalId = choiceId.slice(GUARD_REPLACE_PREFIX.length);
  const replacement = (state.royals ?? []).find((r) => r.id === royalId && eligibleGuardPrinces(state).some((p) => p.id === r.id));
  if (!replacement) return '所拟血亲已不合承掌禁军之制，未予施行。';
  const previousId = state.centralOffices[GUARD_COMMANDER_OFFICE_ID]?.holderId;
  const previous = previousId ? state.officials[previousId] : undefined;
  const derivedRng = new SeededRng((state.rngSeed ^ 0x47555244 ^ state.turn) | 0);
  const inst = installGuardCommander(state, derivedRng, replacement.id);
  const note = `钦命${replacement.name}接掌殿前司禁军；${previous?.name ?? '原都指挥使'}解禁军职，仍保留亲王爵位。${inst.note}`;
  addChronicle(state, '宗室', note, true);
  if (previous?.royalMemberId) {
    recordPersonageEvent(state, previous.royalMemberId, '考课下下，奉旨解殿前司禁军职，亲王爵位如故。', '封爵');
  }
  recordPersonageEvent(state, replacement.id, '奉旨接掌殿前司禁军。', '封爵');
  return note;
}

const ZONGZHENG_REPLACE_PREFIX = 'zongzheng_replace_to_';

/** 宗正寺卿替换折上奏者：优先御史中丞，无则宗正寺卿代署 */
function zongzhengMemorialSender(state: GameState): { name: string; faction: Memorial['senderFaction']; id?: string; office: string } {
  const zcId = state.centralOffices.yushi_zhongcheng?.holderId;
  const zc = zcId ? state.officials[zcId] : undefined;
  if (zc && zc.status === 'active') return { name: zc.name, faction: zc.faction, id: zc.id, office: '御史台' };
  return { ...senderOf(state), office: '宗正寺' };
}

/**
 * 宗正寺卿替换折：宗正寺卿考课下下，且玉牒另有合格未任官成年远支宗室可替换时才出折。
 * 玩家选「不替换」维持留任（沿用免削议）；选替换则新远支接掌宗正寺卿，被替换者解任回宗室候选。
 * 仅随三年考课生成一次，不掷 rng、零主 RNG 漂移。
 */
export function maybeGenerateZongzhengReplacementMemorial(state: GameState): void {
  const holderId = state.centralOffices.zongzheng_qing?.holderId;
  const holder = holderId ? state.officials[holderId] : undefined;
  if (!holder || holder.status !== 'active' || holder.officeId !== 'zongzheng_qing') return;
  if (holder.lastAppraisal !== '下下') return;
  if (state.memorials.some((m) => !m.resolved && m.kind === 'zongzheng_replacement')) return;
  const replacements = directAppointKinPool(state, 'zongzheng_qing')
    .filter((r) => r.id !== holder.royalMemberId);
  if (replacements.length === 0) return;
  const sender = zongzhengMemorialSender(state);
  const choices: Memorial['choices'] = replacements.map((r) => ({
    id: `${ZONGZHENG_REPLACE_PREFIX}${r.id}`,
    label: `以${r.name}接任宗正寺卿`,
    hint: `玉牒远支宗室，年${r.age}岁，未任官成年；${holder.name}解任回宗室候选，仍听钦点`,
    style: 'primary' as const,
  }));
  choices.push({ id: 'zongzheng_replace_keep', label: '不替换，维持留任', hint: '沿用祖制免削议，留任申饬以观后效', style: 'secondary' });
  state.memorials.unshift({
    id: `zongzheng_replacement_${state.turn}`,
    kind: 'zongzheng_replacement',
    turn: state.turn,
    title: '有司奏请：宗正寺卿考课下下，请定去留',
    senderName: sender.name,
    senderOffice: sender.office,
    senderFaction: sender.faction,
    senderId: sender.id,
    body: `${sender.office}奏：宗正寺卿${holder.name}本届考课列下下。按祖制宗正寺卿限宗室远支专任，不自动罢黜，` +
      `然玉牒另有合格未仕成年远支宗室可代：${replacements.map((r) => `${r.name}（年${r.age}岁）`).join('、')}。` +
      `若改命接任，${holder.name}解任回宗室候选，仍听钦点；若不开缺，则维持留任、申饬以观后效。伏候圣裁。`,
    urgent: false,
    resolved: false,
    choices,
  });
}

/**
 * 裁决宗正寺卿替换折：替换走派生 RNG、零主 RNG 漂移；被替换者解任回宗室候选（解除玉牒绑定，重入候选池）。
 */
export function applyZongzhengReplacementDecision(state: GameState, choiceId: string): string {
  if (choiceId === 'zongzheng_replace_keep') {
    const holderId = state.centralOffices.zongzheng_qing?.holderId;
    const holder = holderId ? state.officials[holderId] : undefined;
    const note = `帝命${holder?.name ?? '宗正寺卿'}维持留任，申饬以观后效。`;
    addChronicle(state, '宗室', note, true);
    return note;
  }
  if (!choiceId.startsWith(ZONGZHENG_REPLACE_PREFIX)) return '所奏与题意不合，未予施行。';
  const royalId = choiceId.slice(ZONGZHENG_REPLACE_PREFIX.length);
  const replacement = directAppointKinPool(state, 'zongzheng_qing').find((r) => r.id === royalId);
  if (!replacement) return '所拟宗室已不合接任宗正寺之制，未予施行。';
  const previousId = state.centralOffices.zongzheng_qing?.holderId;
  const previous = previousId ? state.officials[previousId] : undefined;
  const prevRoyalId = previous?.royalMemberId;
  if (previous) {
    const last = [...(previous.careerHistory ?? [])].reverse().find((r) => r.endTurn === undefined);
    if (last) {
      last.endTurn = state.turn;
      last.seasons = Math.max(1, state.turn - last.startTurn + 1);
    }
    previous.officeId = null;
    previous.officeLabel = '前宗正寺卿·回宗室候选';
    previous.status = 'dismissed';
    previous.lastAppraisal = undefined;
    previous.appraisalPending = undefined;
    // 解除玉牒成员绑定，使其重回宗室候选池、可再受钦点直任
    previous.royalMemberId = undefined;
  }
  const derivedRng = new SeededRng((state.rngSeed ^ 0x5A4F4E47 ^ state.turn) | 0);
  const used = new Set<string>();
  Object.values(state.officials).forEach((o) => used.add(o.name));
  state.royals.forEach((r) => used.add(r.name));
  // 编号按宗室固定会在同一宗室二次接任时覆盖旧档：顺延序号保证每人每任单独建档
  let id = `off_kin_zongzheng_qing_${replacement.id}`;
  if (state.officials[id]) {
    let seq = 2;
    while (state.officials[`off_kin_zongzheng_qing_${replacement.id}_${seq}`]) seq += 1;
    id = `off_kin_zongzheng_qing_${replacement.id}_${seq}`;
  }
  const off = createOfficial(derivedRng, id, 'imperial', used, state.emperor.surname, {
    entryPath: '宗室授爵',
    age: replacement.age,
    overrideName: replacement.name,
    royalMemberId: replacement.id,
  });
  off.kinClass = 'clan';
  applyDynasticKinStats(off);
  off.status = 'active';
  off.officeId = 'zongzheng_qing';
  off.officeLabel = '宗正寺卿';
  off.tenureSeasons = 0;
  openCareer(off, 'zongzheng_qing', '宗正寺卿', state.turn);
  state.officials[id] = off;
  state.centralOffices.zongzheng_qing = { officeId: 'zongzheng_qing', holderId: id, vacantSeasons: 0 };
  if (!state.appointedOfficesThisTurn) state.appointedOfficesThisTurn = [];
  if (!state.appointedOfficesThisTurn.includes('zongzheng_qing')) state.appointedOfficesThisTurn.push('zongzheng_qing');
  const note = `钦命${replacement.name}接任宗正寺卿；${previous?.name ?? '原宗正寺卿'}解任回宗室候选，仍听钦点。`;
  addChronicle(state, '宗室', note, true);
  if (prevRoyalId) recordPersonageEvent(state, prevRoyalId, '考课下下，奉旨解宗正寺卿之任，回宗室候选。', '封爵');
  recordPersonageEvent(state, replacement.id, '奉旨接任宗正寺卿。', '封爵');
  return note;
}

export const RESIDENCE_PLAN_CHOICES = { PLAN_PREFIX, SUCCEED_PREFIX };
