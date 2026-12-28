/** 宗室封爵、食邑与储君禁任 */
import { PEERAGE_TITLES, PeerageTitle } from '../data/royalPeerage';
import { CENTRAL_OFFICES as OFFICE_DEFS } from '../data/staticData';
import { GameState, HistoricalRecord, Memorial, Official, RoyalMember } from '../types/game';
import { SeededRng } from './rng';
import { recordPersonageEvent } from './personageArchive';
import { notePrincelyHouse } from './princelyHouse';

/** 本地编年写入，避免与 simulation 形成循环依赖 */
function chronicle(state: GameState, summary: string, notable = false): void {
  const rec: HistoricalRecord = {
    turn: state.turn,
    year: state.year,
    season: state.season,
    category: '宗室',
    summary,
    notable,
  };
  state.chronicle = state.chronicle ?? [];
  state.chronicle.push(rec);
}

/** 全局已占用封号：玉牒、已授记录、未批奏章候选都算占用，保证永不重复 */
export function collectUsedPeerageTitles(state: GameState): Set<string> {
  const used = new Set<string>();
  for (const r of state.royals ?? []) if (r.title) used.add(r.title.replace(/(亲王|郡王)$/, ''));
  for (const t of state.grantedPeerageTitles ?? []) used.add(t);
  for (const m of state.memorials ?? []) for (const t of m.peerageCandidates ?? []) used.add(t);
  return used;
}

/** 取两个未用过的封号：留京亲王一个、出镇食邑亲王一个，附寓意说明 */
export function generatePeerageTitles(
  state: GameState,
  rng: SeededRng,
): { capital: PeerageTitle; fief: PeerageTitle } {
  const used = collectUsedPeerageTitles(state);
  const pool = PEERAGE_TITLES.filter((p) => !used.has(p.title));
  const picked: PeerageTitle[] = [];
  for (let i = 0; i < 2; i++) {
    const available = pool.filter((p) => !picked.some((x) => x.title === p.title));
    let chosen: PeerageTitle;
    if (available.length > 0) {
      chosen = rng.pick(available);
    } else {
      let n = 1;
      while (used.has(`承熙${n}`)) n++;
      chosen = { title: `承熙${n}`, meaning: '承继熙朝，安宁有福' };
    }
    picked.push(chosen);
    used.add(chosen.title);
  }
  return { capital: picked[0], fief: picked[1] };
}

/** 择一县为食邑：避军寨、避已设食邑、避失地，取税基较厚者 */
export function pickFiefCounty(state: GameState, rng: SeededRng) {
  const candidates = Object.values(state.counties).filter((c) =>
    !c.isFrontierFort && !c.fiefOwnerRoyalId && !state.prefectures[c.prefectureId]?.occupiedBy
  );
  if (candidates.length === 0) return undefined;
  const rich = candidates.filter((c) => c.taxBase >= 320);
  return rng.pick(rich.length > 0 ? rich : candidates);
}

/** 宗正寺封爵折：皇子成年必封亲王，二选一（留京参政／出镇食邑），不设暂缓不封 */
export function buildPeerageMemorial(state: GameState, royal: RoyalMember, rng: SeededRng): Memorial | null {
  if (royal.peerage || !royal.alive || royal.isCrownPrince) return null;
  const titles = generatePeerageTitles(state, rng);
  const fief = pickFiefCounty(state, rng);
  const holderId = state.centralOffices.zongzheng_qing?.holderId;
  const sender = holderId ? state.officials[holderId]?.name : undefined;
  return {
    id: `royal_peerage_${royal.id}_${state.turn}`,
    kind: 'royal_peerage',
    turn: state.turn,
    title: `宗正奏请：皇子${royal.name}成年请定亲王封号`,
    senderName: sender ?? '宗正寺卿',
    senderOffice: '宗正寺',
    senderFaction: 'imperial',
    targetRoyalId: royal.id,
    peerageCandidates: [titles.capital.title, titles.fief.title],
    countyId: fief?.id,
    countyName: fief?.name,
    body:
      `宗正寺奏：皇子${royal.name}年已十六，祖制成年例必封亲王，爵命不可暂悬。` +
      `留京则参闻朝政、入东宫辅臣之选；出镇则食邑一县，田赋杂课二成五归王府，国用稍减而藩屏以固，` +
      `日后仍可降旨调回京城参政。封号拟定，皆取古义，臣等不敢重袭旧封。伏候圣裁。`,
    urgent: false,
    resolved: false,
    choices: [
      {
        id: 'peerage_capital',
        label: `留京 · ${titles.capital.title}亲王`,
        hint: `宗室势焰稍长，皇权派称颂；岁禄稍增。寓意：${titles.capital.meaning}`,
        style: 'primary',
      },
      {
        id: 'peerage_fief',
        label: `出镇食邑 · ${titles.fief.title}亲王`,
        hint: fief
          ? `食邑${fief.name}：该县田赋与杂课二成五归王府，朝廷岁入减少、王府自给；日后可降旨调回京城参政。寓意：${titles.fief.meaning}`
          : `食邑未能指定，仍授亲王爵、留京参政，日后可安排出镇。寓意：${titles.fief.meaning}`,
        style: 'secondary',
      },
    ],
  };
}

/** 落实封爵裁定：写爵位、食邑、封号占用与政治效果 */
export function applyPeerageDecision(state: GameState, mem: Memorial, choiceId: string): string {
  const royal = (state.royals ?? []).find((r) => r.id === mem.targetRoyalId);
  if (!royal || royal.peerage) return '该宗室已定爵或玉牒无其人，封爵未施行。';
  if (royal.isCrownPrince) return '皇太子已正储位，不另封王，此折留中。';
  const titles = mem.peerageCandidates ?? [];
  const granted = state.grantedPeerageTitles ?? (state.grantedPeerageTitles = []);

  if (choiceId === 'peerage_capital' && titles[0]) {
    royal.title = `${titles[0]}亲王`;
    royal.peerage = { rank: '亲王', title: titles[0], grantedTurn: state.turn };
    // 封王成功、初开王邸为强冲击，直接破滞回
    notePrincelyHouse(state, royal.id, 'active', true);
    granted.push(titles[0]);
    state.factions.imperial.favor = Math.min(100, state.factions.imperial.favor + 3);
    state.factions.qingliu.favor = Math.min(100, state.factions.qingliu.favor + 1);
    if (royal.personality === 'strong') state.rebellionPressure = Math.min(100, state.rebellionPressure + 2);
    const note = `钦定${royal.name}为${titles[0]}亲王，留京参闻朝政。`;
    chronicle(state, note, true);
    recordPersonageEvent(state, royal.id, `帝封${titles[0]}亲王，留京参政，入东宫辅臣之选。`, '封爵');
    return note;
  }

  if (choiceId === 'peerage_fief' && titles[1]) {
    const county = mem.countyId ? state.counties[mem.countyId] : undefined;
    // 成年必封亲王：出镇食邑与留京参政同为亲王，仅居地与食邑之别。
    royal.title = `${titles[1]}亲王`;
    royal.peerage = {
      rank: '亲王',
      title: titles[1],
      ...(county ? { fiefCountyId: county.id, residenceCountyId: county.id } : { residencePlan: 'stay' }),
      grantedTurn: state.turn,
    };
    // 封王成功、初开王邸为强冲击，直接破滞回
    notePrincelyHouse(state, royal.id, 'active', true);
    granted.push(titles[1]);
    if (county) {
      county.fiefOwnerRoyalId = royal.id;
      county.fiefLeakRate = 0.25;
    }
    state.factions.imperial.favor = Math.min(100, state.factions.imperial.favor + 2);
    state.factions.shijia.favor = Math.min(100, state.factions.shijia.favor + 1);
    const note = county
      ? `钦定${royal.name}为${titles[1]}亲王，出镇食邑${county.name}。`
      : `钦定${royal.name}为${titles[1]}亲王，留京参政。`;
    chronicle(state, note, true);
    recordPersonageEvent(state, royal.id, `帝封${titles[1]}亲王${county ? `，出镇食邑${county.name}，田赋二成五归王府` : '，留京参政'}。`, '封爵');
    return note;
  }

  // 旧档在途封爵折或留中折的「暂缓」选项兼容：新制不再生成此选项，旧档点击仍按旧口径留京未封，不追溯改写既有履历。
  if (choiceId === 'peerage_defer') {
    royal.title = '皇子（未封）';
    const note = `皇子${royal.name}封爵暂缓，仍待异日论功定封。`;
    chronicle(state, note);
    recordPersonageEvent(state, royal.id, '宗正寺奏封，帝命暂缓，爵命未下。', '封爵');
    return note;
  }
  return '所拟封爵与奏章不合，未予施行。';
}

/** 宗室势力：成年亲王、出镇食邑者、掌禁军者、东宫已择师者共同构成，圈禁者不计（旧档郡王按出镇食邑计） */
export function royalPowerScore(state: GameState): {
  total: number;
  princes: number;
  fiefs: number;
  guards: number;
  tutors: number;
  confined: number;
  fiefIncome: number;
} {
  let princes = 0;
  let fiefs = 0;
  let guards = 0;
  let tutors = 0;
  let confined = 0;
  for (const r of state.royals ?? []) {
    if (!r.alive || r.isExternal) continue;
    if (r.confined) { confined++; continue; }
    if (r.peerage?.rank === '亲王') princes++;
    // 出镇食邑者（新制亲王出镇、旧档郡王）计为藩屏，与留京亲王分列
    if (r.peerage?.rank === '郡王' || Boolean(r.peerage?.fiefCountyId) || r.peerage?.residencePlan === 'go') fiefs++;
    if (r.commandsGuards) guards++;
    if (r.tutorFaction) tutors++;
  }
  const fiefIncome = Object.values(state.royalFiefIncome ?? {}).reduce((a, b) => a + b, 0);
  return {
    total: princes * 2 + fiefs + guards + Math.min(2, tutors),
    princes, fiefs, guards, tutors, confined, fiefIncome,
  };
}

/**
 * 宗室岁禄计口：按亲疏分档（血亲 1.0、远支 0.5），留京亲王加支、食邑郡王半自给。
 * 外戚另册不入宗室禄米；宗室官员仍在玉牒计口内，故官俸与宗禄天然双领。
 */
export function royalStipendUnits(state: GameState): number {
  const base = (state.royals ?? []).reduce((sum, r) => {
    if (!r.alive) return sum;
    return sum + (r.relation === '远支宗室' ? 0.5 : 1);
  }, 0);
  const extra = (state.royals ?? []).reduce((sum, r) => {
    if (!r.alive || !r.peerage) return sum;
    return sum + (r.peerage.rank === '亲王' ? 1 : 0.5) - (r.peerage.fiefCountyId ? 0.5 : 0);
  }, 0);
  return Math.max(0, base + extra);
}

/**
 * 宗室属性口径（用户定）：宗室有额外禄米、自幼受教，故贪腐偏低、
 * 吏治与武略下限抬高、上限照常。仅作用于宗室（血亲/远支），外戚沿用常格
 * 纯函数、就地修正给定官员对象，旧档不追溯重判。
 */
export function applyDynasticKinStats(off: Official): void {
  const kin = off.kinClass;
  if (kin !== 'clan' && kin !== 'blood') return;
  off.corruption = Math.min(off.corruption, 28);
  off.admin = Math.max(off.admin, 58);
  off.military = Math.max(off.military, 55);
}

/** 储君禁任：皇太子超品、不参与考课，不兼任任何武职（殿前司/枢密使/兵部及地方一切武官） */
const HEIR_FORBIDDEN_CENTRAL = new Set(['dianqiansi', 'shumishi', 'bingbu']);

export function isHeirForbiddenOffice(officeId: string): boolean {
  if (HEIR_FORBIDDEN_CENTRAL.has(officeId)) return true;
  if (OFFICE_DEFS[officeId as keyof typeof OFFICE_DEFS]?.forbiddenHeir) return true;
  if (officeId.startsWith('dao:') && /(defense|expedition)/.test(officeId)) return true;
  if (/^pf:.+:mil$/.test(officeId)) return true;
  // 县尉（:marshal）与寨主/堡监押（非县之 county 席）皆为武职，储君不任
  if (/^county:[^:]+:marshal$/.test(officeId)) return true;
  return false;
}

/** 候选官员是否为在册皇太子，且目标是否为实兵权职 */
export function isForbiddenHeirAppointment(state: GameState, officeId: string, candidate: Official | undefined): boolean {
  if (!candidate || !isHeirForbiddenOffice(officeId)) return false;
  const royalId = candidate.royalMemberId ?? (candidate.id === 'off_royal_brother' ? 'royal_brother' : undefined);
  if (!royalId) return false;
  return Boolean((state.royals ?? []).some((r) => r.id === royalId && r.alive && r.isCrownPrince));
}

// ===== 皇城禁军祖制——唯皇室血亲可掌，血亲入仕亦仅限此一职 =====
// 用户定版：①殿前司都指挥使不得由外臣担任，最多宿卫太监暂署
// ②留京皇子（含暂缓不封、非储君）成年交权后接掌；皇子皆就藩或无皇子才起复皇弟
// ③无皇室血亲可用时才由宿卫太监暂代
// ④血亲官员只能任殿前司，不得被荐举/廷推/擢补为其他官职
// ⑤考课下下的宗室血亲掌禁军者，按祖制硬性免削议（与战地免议同口径）。

/** 殿前司都指挥使职位 ID（禁军祖制的唯一适用槽位） */
export const GUARD_COMMANDER_OFFICE_ID = 'dianqiansi';

/** 官员是否在册皇室血亲（仅皇子/皇弟/皇妹/皇女；远支/外戚另立身份，不受禁军祖制牵连）
 *  显式 kinClass 为权威；旧档无 kinClass 者沿用 royalMemberId / 皇弟 id 兜底（旧档血亲不追溯重判）。 */
export function isRoyalBloodOfficial(off: Official | undefined): boolean {
  if (!off) return false;
  if (off.kinClass) return off.kinClass === 'blood';
  return Boolean(off.royalMemberId || off.id === 'off_royal_brother');
}

/** 官员是否为宗室远支（视同勋贵放行边镇武职、不加勋贵势力、中央仅宗正寺卿与提举皇城司） */
export function isClanKinOfficial(off: Official | undefined): boolean {
  return Boolean(off && off.kinClass === 'clan');
}

/** 官员是否为外戚（皇权势力，按正常选拔任地方官、可直授提举皇城司，禁中央官与宗正寺卿） */
export function isConsortKinOfficial(off: Official | undefined): boolean {
  return Boolean(off && off.kinClass === 'consort');
}

/**
 * 皇权势力身份（血亲/远支/外戚）任官权限总闸门（用户定）。
 * 候选池与任命链共用，返回拒绝理由，null 表示本闸门放行；纯函数。
 * 血亲的禁军祖制由 guardCommanderRestrictions 既有逻辑处理，此处不重复。
 */
export function isDynasticKinAllowed(
  state: GameState,
  officeId: string,
  candidate: Official | undefined,
): string | null {
  if (!candidate) return null;
  const kin = candidate.kinClass;
  if (!kin) return null;
  const isZongzheng = officeId === 'zongzheng_qing';
  const isChenghuangsi = officeId === 'chenghuangsi';
  const isCentral = officeId in OFFICE_DEFS;
  const isExpedition = officeId.startsWith('dao:') && officeId.split(':')[2] === 'expedition';

  if (kin === 'clan') {
    if (isZongzheng || isChenghuangsi) return null; // 中央仅此二职，皇帝直授
    if (isCentral) return '祖制所格，宗室远支不预外朝中央官。';
    if (isExpedition) return '祖制所格，宗室不得任经略使。';
    return null; // 地方道级及以下（含边镇锁勋贵岗，视同勋贵放行）
  }
  if (kin === 'consort') {
    if (isChenghuangsi) return null; // 外戚可直授提举皇城司
    if (isZongzheng) return '祖制所格，宗正寺卿限宗室远支担任。';
    if (isCentral) return '祖制所格，外戚不预中央官。';
    return null; // 地方按正常选拔；经略使与边镇锁勋贵岗由既有 xungui 锁拦
  }
  return null;
}

/** 官员对应的玉牒血亲成员 */
export function royalMemberOfOfficial(state: GameState, off: Official | undefined): RoyalMember | undefined {
  if (!off) return undefined;
  const id = off.royalMemberId ?? (off.id === 'off_royal_brother' ? 'royal_brother' : undefined);
  return id ? (state.royals ?? []).find((r) => r.id === id) : undefined;
}

/** 血亲当前是否可掌禁军：在世、未圈禁、非储君、皇子或皇弟 */
export function canBloodRelativeCommandGuards(state: GameState, royal: RoyalMember | undefined): boolean {
  return Boolean(
    royal && royal.alive && !royal.confined && !royal.isCrownPrince
    && (royal.relation === '皇子' || royal.relation === '皇弟'),
  );
}

/** 皇子是否留京（暂缓不封 / 未封算留京；就藩或已钦点封地不算） */
export function isPrinceInCapital(royal: RoyalMember): boolean {
  if (royal.relation !== '皇子') return false;
  const peerage = royal.peerage;
  if (!peerage) return true; // 暂缓不封、尚未定爵，仍在京
  if (peerage.residencePlan === 'go') return false;
  if (peerage.residenceCountyId || peerage.residencePrefectureId) return false;
  if (peerage.fiefCountyId) return false; // 出镇食邑即就藩（新制亲王出镇与旧档郡王同口径）
  return true; // 留京亲王 / 暂缓居地 / 未定爵
}

/** 祖制任官校验：返回拒绝原因，null 表示准任。四入口（亲授/荐举/廷推/考课擢升）共用。 */
export function guardCommanderRestrictions(
  state: GameState,
  officeId: string,
  candidate: Official | undefined,
): string | null {
  if (!candidate) return null;
  // 皇权身份任官权限总闸门（远支/外戚分流；血亲交下方禁军祖制处理）
  const kinGate = isDynasticKinAllowed(state, officeId, candidate);
  if (kinGate) return kinGate;
  const royal = isRoyalBloodOfficial(candidate);
  if (officeId === GUARD_COMMANDER_OFFICE_ID) {
    // 宿卫太监暂署是外臣唯一例外：仅当无血亲可用时由兜底路径直接安置，不走常规荐举。
    if (!royal) {
      return candidate.faction === 'eunuch'
        ? null
        : '祖制所格，不得授此职。';
    }
    if (!canBloodRelativeCommandGuards(state, royalMemberOfOfficial(state, candidate))) {
      return '祖制所格，不得授此职。';
    }
    return null;
  }
  if (royal) return '祖制所格，不得授此职。';
  return null;
}

/** 考课削职豁免：血亲掌殿前司者按祖制免议（与战地免议并列） */
export function isGuardBloodExemptFromDismissal(state: GameState, off: Official | undefined): boolean {
  return Boolean(
    off && off.officeId === GUARD_COMMANDER_OFFICE_ID
    && isRoyalBloodOfficial(off)
    && canBloodRelativeCommandGuards(state, royalMemberOfOfficial(state, off)),
  );
}
