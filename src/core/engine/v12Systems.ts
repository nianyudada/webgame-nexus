// ===== 《御衡》V1.2 新增：档案探查 / 贪腐核查连锁链 / 后宫外戚事件 细化 =====
import {
  Consort,
  CorruptionChain,
  FactionId,
  GameState,
  HaremEvent,
  InvestigationResultType,
  Official,
} from '../types/game';
import { FACTION_META } from '../data/staticData';
import { SeededRng } from './rng';
import { namedOfficeSender } from './officeLabel';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// ============ 第六章：官员档案与情报探查细化 ============

/**
 * 被动解锁：连续三次同方向表态才稳定解锁派系标签。
 * 未解锁者标签留白；孤臣探查后显示"无派系"。
 */
export function recordStanceSignal(
  state: GameState,
  officialId: string,
  direction: FactionId | 'neutral',
  context: string
): void {
  const off = state.officials[officialId];
  if (!off) return;
  if (off.dossierUnlocked) return; // 已解锁则不再累积
  const signals = off.stanceSignals ?? [];
  signals.push({ turn: state.turn, direction, context });
  // 只看最近三次
  const recent = signals.slice(-3);
  off.stanceSignals = signals;
  if (recent.length >= 3 && recent.every((s) => s.direction === direction)) {
    off.dossierUnlocked = true;
    off.dossierNotes = off.dossierNotes ?? [];
    off.dossierNotes.push(`经三次言行印证，立场渐明（${direction === 'neutral' ? '无派系' : (FACTION_META[direction]?.name ?? '该派')}）。`);
  }
}

/**
 * 探查反作用：
 * - 御史连续三次查同一人：第三次起忠诚下降
 * - 中使被察觉：负面且比御史更重
 * - 高层连续两次探查：触发负面、派系警觉
 * - 被探查标记按年淡化（20回合后完全消失）
 */
export function applyProbeBacklash(
  state: GameState,
  officialId: string,
  method: 'yushi' | 'zhongshi',
  rng: SeededRng
): { note: string; detectable: boolean } {
  const off = state.officials[officialId];
  if (!off) return { note: '', detectable: false };

  // 标记淡化
  if (off.probeTurn !== undefined && state.turn - off.probeTurn >= 20) {
    off.probeTurn = undefined;
  }
  const priorProbe = off.probeTurn !== undefined;
  off.probeTurn = state.turn;
  off.dossierNotes = off.dossierNotes ?? [];
  let note = '';
  let detectable = false;

  if (method === 'zhongshi') {
    // 中使走暗线，多数不被察觉；一旦走漏则负面极重
    const leakChance = 0.12 + (off.ambition / 100) * 0.1;
    if (rng.chance(leakChance)) {
      detectable = true;
      off.loyalty = clamp(off.loyalty - 12, 0, 100);
      off.dossierNotes.push('察觉天子暗中派人盯梢，心生怨怼。');
      note = '【密折外泄】中使行踪走漏，被查者察觉，忠诚度骤降，清流或借题论列宦官干政。';
      state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 3, 0, 100);
      state.behaviorTags.重用宦官 += 1;
    } else {
      // 未被察觉的中使暗查属御前私藏，须经移交法司方为证据
      off.secretNotes = [...(off.secretNotes ?? []), '曾受密折暗查（未被察觉）。'].slice(-8);
      note = '中使密查未被引发觉察，底细尽入密档。';
    }
  } else {
    // 御史走明面，前两次不生怨，第三次起忠诚下降
    const probeCount = off.dossierNotes?.filter((n) => n.includes('御史明查')).length ?? 0;
    if (probeCount >= 2) {
      off.loyalty = clamp(off.loyalty - 6, 0, 100);
      note = '【屡遭明查】同一官员连续三次被御史探查，忠诚下降，开始留意言行。';
    } else {
      note = '御史明查属公务，被查者不致生怨。';
    }
    off.dossierNotes.push('御史明查（不耗银，回报较粗）。');
  }

  // 高层连续两次探查即触发负面
  const isHigh = off.officeId !== null && !off.officeId.includes(':');
  if (isHigh && priorProbe) {
    off.loyalty = clamp(off.loyalty - 8, 0, 100);
    state.factions[off.faction].favor = clamp(state.factions[off.faction].favor - 4, 0, 100);
    note += ' 高层连遭两次探查，其派系警觉，朝野有议论。';
  }

  return { note, detectable };
}

/** 密档字段展示：孤臣探查后显示"无派系"（永久黑箱，无透视模式） */
export function getFactionLabel(off: Official): string {
  if (off.isLoneOfficial && off.dossierUnlocked) return '无派系（孤臣）';
  if (!off.dossierUnlocked) return '底细不明';
  // 解锁后返回中文派系名
  return FACTION_META[off.faction]?.name ?? '该派';
}

/** 每季推进：探查标记淡化（已在 applyProbeBacklash 内按调用处理，这里兜底清理超期标记） */
export function decayProbeMarks(state: GameState): void {
  Object.values(state.officials).forEach((off) => {
    if (off.probeTurn !== undefined && state.turn - off.probeTurn >= 20) {
      off.probeTurn = undefined;
    }
  });
}

// ============ 第十四章：贪腐核查连锁链 ============

/** 触发一条贪腐核查链（御史风闻弹劾） */
export function startCorruptionChain(
  state: GameState,
  targetOfficialId: string,
  channel: 'yushi' | 'zhongshi',
  rng: SeededRng
): CorruptionChain | null {
  const target = state.officials[targetOfficialId];
  if (!target) return null;
  const accuser = Object.values(state.officials).find(
    (o) => o.officeId === 'yushi_zhongcheng' && o.status === 'active'
  );
  const chain: CorruptionChain = {
    id: `corrupt_${state.turn}_${targetIdShort(targetOfficialId)}`,
    targetOfficialId,
    targetName: target.name,
    accuserId: accuser?.id ?? 'yushi_incharge',
    startTurn: state.turn,
    dueTurn: state.turn + (channel === 'yushi' ? 1 : 0),
    channel,
  };
  state.corruptionChains.push(chain);
  state.legacy.corruptionCasesHandled += 1;
  return chain;
}

function targetIdShort(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, '').slice(-8);
}

/** 核查回报：查实/诬告/证据不足三结局，准确度七成(御史)/九成(中使) */
export function resolveCorruptionChain(
  state: GameState,
  chain: CorruptionChain,
  rng: SeededRng
): 'substantiated' | 'false_charge' | 'insufficient' {
  const target = state.officials[chain.targetOfficialId];
  const accuracy = chain.channel === 'zhongshi' ? 0.9 : 0.7;
  const roll = rng.next();
  let result: 'substantiated' | 'false_charge' | 'insufficient';
  if (roll > accuracy) {
    result = 'insufficient'; // 余者回报"证据不足，嫌疑难定"，不给颠倒黑白的结论
  } else if (target && target.corruption > 55) {
    result = 'substantiated';
  } else if (target && target.corruption < 22 && rng.chance(0.25)) {
    result = 'false_charge'; // 诬告：查无实据、系御史构陷
  } else {
    result = 'insufficient';
  }
  chain.result = result;
  return result;
}

/** 结案归档与次生事件 */
export function closeCorruptionChain(
  state: GameState,
  chain: CorruptionChain,
  disposition: string,
  rng: SeededRng
): string {
  chain.disposition = disposition;
  chain.closedTurn = state.turn;
  const target = state.officials[chain.targetOfficialId];
  let secondary = '';

  if (target) {
    target.dossierNotes = target.dossierNotes ?? [];
    target.dossierNotes.push(`曾遭弹劾，结局：${chain.result ?? '存疑'}；处置：${disposition}。`);
  }

  if (!chain.sequelaeTriggered) {
    chain.sequelaeTriggered = true;
    // 次生事件三类
    if (chain.result === 'substantiated' && target && target.corruption > 75 && rng.chance(0.45)) {
      secondary = '赃款数额巨大，其余党与效仿者此后数季接连出事，窝案渐成。';
      state.legacy.notableFaults.push('贪腐窝案蔓延');
    } else if (chain.result === 'false_charge' && rng.chance(0.4)) {
      secondary = '被斥责的御史出于清流，清流内部分裂为"主查"与"主稳"两派。';
      state.factions.qingliu.eventModifier -= 6;
    } else if (disposition.includes('维护') && target && target.corruption > 55 && rng.chance(0.4)) {
      secondary = '被维护之贪官数季后外逃、通敌或举兵，此时再查已晚。';
      state.rebellionPressure = clamp(state.rebellionPressure + 6, 0, 100);
    }
  }

  state.chronicle.unshift({
    turn: state.turn, year: state.year, season: state.season,
    category: '人事',
    summary: `弹劾${chain.targetName}案结：${chain.result ?? '存疑'}，${disposition}。${secondary}`,
    notable: !!secondary,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
  return secondary;
}

// ============ 第十五章：后宫与外戚事件 ============

/** 外戚任职红线：不得任枢密使、兵部尚书、殿前司都指挥使等核心军职 */
export const FORBIDDEN_EUNUCH_OFFICES = ['shumishi', 'bingbu', 'dianqiansi'];

/** 判定后妃影响力：位分+得宠+所出子女+外戚官位 */
export function computeConsortInfluence(state: GameState, consort: Consort): number {
  const rankBonus = consort.rank === '皇后' ? 30 : consort.rank === '贵妃' ? 18 : 8;
  const children = state.royals.filter(
    (r) => r.motherId === consort.id && r.alive
  ).length;
  // 外戚多为世家出身，以官员 faction 近似其家族背景
  const relativeOffice = Object.values(state.officials).filter(
    (o) => o.faction === consort.familyFaction && o.status === 'active' && o.officeId
  ).length;
  return clamp(
    rankBonus + consort.favor * 0.35 + children * 6 + relativeOffice * 2 - (consort.resentment ?? 0) * 0.2,
    0, 100
  );
}

/** 每季推进后宫影响力演化与怨望累积 */
export function advanceHarem(state: GameState, rng: SeededRng): void {
  state.consorts.forEach((c) => {
    if (!c.alive) return;
    c.influence = computeConsortInfluence(state, c);
    // 冷落：低好感逐季累积怨望
    if (c.favor < 35) c.resentment = clamp((c.resentment ?? 0) + 2, 0, 100);
    else c.resentment = clamp((c.resentment ?? 0) - 1, 0, 100);
    // 怨望过高者，有概率卷入宫闱阴谋
    if ((c.resentment ?? 0) > 75 && rng.chance(0.06)) {
      state.rebellionPressure = clamp(state.rebellionPressure + 3, 0, 100);
      state.factions.qingliu.eventModifier -= 2;
    }
  });
}

/** 后宫/外戚事件模板：五类后宫 + 五类外戚 */
const HAREM_TEMPLATES: {
  category: HaremEvent['category'];
  source: '后宫' | '外戚';
  title: string;
  choices: HaremEvent['choices'];
}[] = [
  {
    category: '请托', source: '后宫', title: '妃嫔为父族求官',
    choices: [
      { id: 'grant', label: '允授低阶官', hint: '影响力上升，屡允则外戚渐盛', style: 'primary' },
      { id: 'decline', label: '婉拒', hint: '好感略降，可立规矩' },
      { id: 'rebuke', label: '严诫', hint: '好感下降，然外戚不敢复请', style: 'danger' },
    ],
  },
  {
    category: '相构', source: '后宫', title: '两妃互告巫蛊',
    choices: [
      { id: 'mediate', label: '居中调停', hint: '息事宁人，真伪不论' },
      { id: 'investigate', label: '遣宦官彻查', hint: '查出实据则废妃、外戚连坐；虚言则告发者受损', style: 'primary' },
      { id: 'believe', label: '偏信一方', hint: '后宫失衡，怨望暗生' },
    ],
  },
  {
    category: '教养之争', source: '后宫', title: '皇子师傅上言学风不正',
    choices: [
      { id: 'change_tutor', label: '更换师傅', hint: '皇子远离外戚门客' },
      { id: 'ban_relative', label: '约束外戚不得入东宫', hint: '杜绝外戚染指储君', style: 'primary' },
      { id: 'ignore', label: '放任', hint: '皇子成年后更易被外戚裹挟', style: 'danger' },
    ],
  },
  {
    category: '皇后求情', source: '后宫', title: '皇后为获罪亲族乞恩',
    choices: [
      { id: 'pardon', label: '允其所请', hint: '伤法度、清流哗然，然全皇后之心' },
      { id: 'refuse', label: '拒其所请', hint: '法度得全，皇后心伤' },
    ],
  },
  {
    category: '灾异流言', source: '后宫', title: '灾异之后宫中传言后宫失德',
    choices: [
      { id: 'ritual', label: '命崇文殿禳灾', hint: '耗银消弭流言' },
      { id: 'comfort', label: '下诏安定宫闱', hint: '安抚人心' },
      { id: 'ignore', label: '置之不理', hint: '流言入外朝，成为御史题目', style: 'danger' },
    ],
  },
  {
    category: '求任', source: '外戚', title: '外戚托人求道府之职',
    choices: [
      { id: 'grant', label: '授职', hint: '外戚势力上涨，后妃好感升' },
      { id: 'refuse', label: '拒绝', hint: '后妃好感下降', style: 'primary' },
    ],
  },
  {
    category: '兼并', source: '外戚', title: '外戚庄田侵夺民田',
    choices: [
      { id: 'return_land', label: '勒令退田', hint: '外戚与后妃同时离心，民心清流称快', style: 'primary' },
      { id: 'warn', label: '私下告诫', hint: '留体面，见效慢' },
      { id: 'ignore', label: '佯作不知', hint: '隐田日增，赋税流失', style: 'danger' },
    ],
  },
  {
    category: '结交', source: '外戚', title: '外戚与朝臣往来密切',
    choices: [
      { id: 'monitor', label: '密令监视', hint: '紫宸殿占一条密报线' },
      { id: 'warn', label: '召见告诫', hint: '敲打外戚党' },
      { id: 'ignore', label: '放任', hint: '幼主即位必受外戚党制', style: 'danger' },
    ],
  },
  {
    category: '军功', source: '外戚', title: '外戚随军立功请爵',
    choices: [
      { id: 'grant', label: '准其请爵', hint: '勋贵支持、清流反对，日后更难约束' },
      { id: 'refuse', label: '驳回', hint: '寒了立功之人之心', style: 'primary' },
    ],
  },
  {
    category: '涉案', source: '外戚', title: '外戚卷入贪腐案',
    choices: [
      { id: 'strict', label: '从严处置', hint: '代价翻倍：后妃好感骤降、后宫不宁', style: 'danger' },
      { id: 'lenient', label: '从轻发落', hint: '法度受损、清流大哗' },
    ],
  },
];

/** 每季尝试生成一件后宫/外戚事件（节流 + 影响力门槛） */
export function maybeGenerateHaremEvent(state: GameState, rng: SeededRng): void {
  if (state.turn - state.lastHaremEventTurn < 8) return;
  const living = state.consorts.filter((c) => c.alive);
  if (!living.length) return;
  // 严格限流：待批议事或后宫事件已多则不叠加，保证玩家每季待办可控
  if (state.memorials.filter((m) => !m.resolved).length >= 4) return;
  if (state.pendingHaremEvents.filter((e) => !e.resolved).length >= 2) return;
  if (!rng.chance(0.45)) return;

  const tpl = rng.pick(HAREM_TEMPLATES);
  const consort = rng.pick(living);
  const event: HaremEvent = {
    id: `harem_${state.turn}_${tpl.category}`,
    turn: state.turn,
    category: tpl.category,
    source: tpl.source,
    consortId: consort.id,
    consortName: consort.name,
    relatedFaction: consort.familyFaction,
    title: `${consort.name}：${tpl.title}`,
    body: buildHaremEventBody(tpl.category, consort, state),
    choices: tpl.choices,
    resolved: false,
  };
  state.pendingHaremEvents.unshift(event);
  state.lastHaremEventTurn = state.turn;
}

function buildHaremEventBody(category: HaremEvent['category'], consort: Consort, state: GameState): string {
  const influence = Math.round(consort.influence ?? computeConsortInfluence(state, consort));
  const factionName: Record<FactionId, string> = {
    imperial: '皇权', qingliu: '清流', xungui: '勋贵', shijia: '世家', haoqiang: '豪强', eunuch: '宦官',
  };
  return `${consort.name}（影响力 ${influence}，父族${factionName[consort.familyFaction]}）遣人陈情：${CATEGORY_BODY[category]}此事不上朝议，陛下可于清宁殿裁处；若外泄，则转入宣政殿奏章，清流必以"宫闱干政"论列。`;
}

const CATEGORY_BODY: Record<HaremEvent['category'], string> = {
  请托: '为其父族求一官半职，言辞恳切。',
  相构: '与另一妃互告对方私行，兼有巫蛊之语，真假难辨。',
  教养之争: '皇子师傅上言，皇子亲近外戚门客、学风不正，请陛下裁断。',
  皇后求情: '为其获罪亲族乞恩，愿以身家担保。',
  灾异流言: '星变疫病之后，宫中传言灾异乃后宫失德所致。',
  求任: '外戚托人求取府、道之职。',
  兼并: '外戚庄田侵夺民田，地方官不敢过问。',
  结交: '外戚与朝臣往来密切，隐隐有结党之势。',
  军功: '外戚随军立功，请爵请赏。',
  涉案: '外戚卷入一桩贪腐案中，处置棘手。',
};

/**
 * 调整后族台账数值。
 * 让外戚事件裁决真正改变势力/官职/田产，而非只写文案。
 */
function adjustClan(
  state: GameState,
  consortId: string | undefined,
  delta: { power?: number; offices?: number; estates?: number }
): void {
  if (!consortId || !state.consortClans?.[consortId]) return;
  const clan = state.consortClans[consortId];
  clan.power = clamp(clan.power + (delta.power ?? 0), 0, 100);
  clan.offices = Math.max(0, clan.offices + (delta.offices ?? 0));
  clan.estates = Math.max(0, clan.estates + (delta.estates ?? 0));
}

/** 裁决后宫/外戚事件 */
export function resolveHaremEvent(
  state: GameState,
  eventId: string,
  choiceId: string,
  rng: SeededRng
): { note: string; leaked: boolean } {
  const ev = state.pendingHaremEvents.find((e) => e.id === eventId);
  if (!ev) return { note: '事件不存在。', leaked: false };
  const consort = ev.consortId ? state.consorts.find((c) => c.id === ev.consortId) : undefined;
  ev.resolved = true;
  let note = '';
  let favorDelta = 0;
  let leaked = false;

  switch (ev.category) {
    case '请托':
    case '求任':
      if (choiceId === 'grant') {
        favorDelta = 8;
        if (consort) consort.influence = clamp((consort.influence ?? 40) + 6, 0, 100);
        adjustClan(state, consort?.id, { power: 8, offices: 1 });
        state.legacy.notableFaults.push(`允${consort?.name ?? '后妃'}外戚请托`);
        note = '【允请】后妃好感上升、影响力渐长，后族势焰更盛、在朝多士。';
      } else if (choiceId === 'rebuke') {
        favorDelta = -10;
        adjustClan(state, consort?.id, { power: -5 });
        note = '【严诫】好感下降，后族敛迹。';
      } else {
        favorDelta = -3;
        note = '【婉拒】好感略降，后族未有增益。';
      }
      break;
    case '相构':
      if (choiceId === 'investigate') {
        // 怨望高的后妃更易被构陷坐实（宫闱积怨成祸）
        const frameChance = 0.5 + Math.min(0.25, (consort?.resentment ?? 0) / 400);
        if (rng.chance(frameChance) && consort) {
          consort.alive = false;
          consort.deathCause = '巫蛊废黜';
          note = '【彻查·得实】查出巫蛊实据，该妃被废、外戚连坐。';
        } else {
          note = '【彻查·虚言】所告为虚，告发者声望受损。';
        }
      } else if (choiceId === 'believe') {
        favorDelta = consort ? 6 : 0;
        note = '【偏信】后宫失衡，怨望暗生。';
      } else {
        note = '【调停】息事宁人，真伪不论。';
      }
      break;
    case '教养之争':
      if (choiceId === 'ignore') {
        state.royals.forEach((r) => { if (r.tutorFaction === ev.relatedFaction) r.tutorFaction = ev.relatedFaction; });
        note = '【放任】皇子成年后更易被外戚裹挟。';
      } else if (choiceId === 'ban_relative') {
        adjustClan(state, consort?.id, { power: -6 });
        note = '【约束】外戚不得入东宫，后族稍敛。';
      } else {
        note = '【换师】皇子师傅更易，学风端正。';
      }
      break;
    case '皇后求情':
      if (choiceId === 'pardon') {
        favorDelta = 12;
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 5, 0, 100);
        note = '【允恩】全皇后之心，然坏法度、清流哗然。';
      } else {
        favorDelta = -6;
        note = '【拒绝】法度得全，皇后心伤。';
      }
      break;
    case '灾异流言':
      if (choiceId === 'ignore') {
        leaked = true;
        state.memorials.unshift({
          id: `mem_harem_leak_${state.turn}`, turn: state.turn, kind: 'court_event',
          eventTemplateId: 'harem_leak', title: '宫闱流言入外朝',
          ...namedOfficeSender(state, 'yushi_zhongcheng', {
            senderName: '御史台', senderOffice: '御史台', senderFaction: 'qingliu',
          }),
          body: '宫中后宫失德之谣传入外朝，御史具本论列，请陛下正宫闱、禳灾异。',
          resolved: false, urgent: false,
          choices: [
            { id: 'ritual', label: '命崇文殿禳灾', costSilver: 40000, hint: '消弭流言' },
            { id: 'deny', label: '下诏辟谣', hint: '安定宫闱' },
          ],
        });
        note = '【置之不理】流言入外朝，转为宣政殿奏章，清流论列宫闱干政。';
      } else {
        note = choiceId === 'ritual' ? '【禳灾】流言渐息。' : '【安定】下诏安抚宫闱。';
      }
      break;
    case '兼并':
      if (choiceId === 'return_land') {
        favorDelta = -8;
        state.nationalMorale = clamp(state.nationalMorale + 3, 0, 100);
        adjustClan(state, consort?.id, { power: -10, estates: -2 });
        note = '【退田】后族田产稍削、势焰稍敛；民心与清流称快。';
      } else if (choiceId === 'ignore') {
        adjustClan(state, consort?.id, { power: 5, estates: 2 });
        note = '【佯作不知】后族田产颇广、势焰渐盛，隐田日增。';
      } else {
        adjustClan(state, consort?.id, { power: -2 });
        note = '【告诫】后族略敛。';
      }
      break;
    case '结交':
      if (choiceId === 'monitor') {
        state.behaviorTags.重用宦官 += 1;
        note = '【监视】紫宸殿密报线被占用一条。';
      } else if (choiceId === 'ignore') {
        state.rebellionPressure = clamp(state.rebellionPressure + 5, 0, 100);
        adjustClan(state, consort?.id, { power: 8 });
        note = '【放任】后族势焰更盛，外戚党成形，幼主即位必受其制。';
      } else {
        adjustClan(state, consort?.id, { power: -4 });
        note = '【告诫】外戚党收敛。';
      }
      break;
    case '军功':
      if (choiceId === 'grant') {
        state.factions.xungui.favor = clamp(state.factions.xungui.favor - 4, 0, 100);
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 3, 0, 100);
        adjustClan(state, consort?.id, { power: 12, estates: 1 });
        note = '【准爵】后族势焰大盛、田产稍广，日后更难约束。';
      } else {
        favorDelta = -5;
        adjustClan(state, consort?.id, { power: -3 });
        note = '【驳回】寒了立功之人之心，后族稍敛。';
      }
      break;
    case '涉案':
      if (choiceId === 'strict') {
        favorDelta = -15;
        state.rebellionPressure = clamp(state.rebellionPressure + 3, 0, 100);
        adjustClan(state, consort?.id, { power: -18, offices: -1 });
        note = '【从严】后族势焰大挫、去官一人，法度得伸。';
      } else {
        state.factions.qingliu.favor = clamp(state.factions.qingliu.favor - 6, 0, 100);
        adjustClan(state, consort?.id, { power: 3 });
        note = '【从轻】后族得保，势焰未挫，法度受损、清流大哗。';
      }
      break;
  }

  if (consort && favorDelta !== 0) {
    consort.favor = clamp(consort.favor + favorDelta, 0, 100);
  }
  ev.resolutionNote = note;
  state.chronicle.unshift({
    turn: state.turn, year: state.year, season: state.season,
    category: '宗室', summary: `${ev.title}：${note}`, notable: leaked,
  });
  if (state.chronicle.length > 180) state.chronicle.length = 180;
  return { note, leaked };
}
