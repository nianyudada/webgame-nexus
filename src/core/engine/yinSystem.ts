/**
 * 荫叙固定制度引擎（恩荫＋难荫，用户确认）
 *
 * - 恩荫是按官位品级领名额、保荐子弟入仕的特权制度，不做宽/严国策（固定制度）。
 * - 名额定四档（正二品；从二品、正三品；正四品、从四品；正五品），世家/勋贵为基准、
 *   豪强减半（向下取整、最少 1），清流不开恩荫；殿前司、内廷四职、观风参议、州县无资格。
 * - 名额按年结算（游戏1年=4季，按年份推进），每官终身有定限，用尽再请须驳回。
 * - 恩荫/难荫子弟按治才与武略属性高低分流翰林院或武英院，补阙视同科举三甲，
 *   任官上限视同府佐/戎佐（常规仅任地方，正四品任上连续两考上等由吏部/兵部奏报特旨入中央）。
 * - 难荫：为国事殉国者不限派系、不受恩荫名额上限，特旨荫一名成年未仕子弟入翰林院或武英院。
 * - 恩荫/难荫子弟一律承袭父祖派系；恩荫出身写入履历只记事实，遭贬时父祖派系更易集体鸣冤。
 * - 玩家不能自选恩荫之人：臣下上表提出，玩家只能准/驳，或遣御史/中使查家风后再定。
 */

import {
  CentralOfficeId,
  FactionId,
  GameState,
  Memorial,
  Official,
  PendingNanyinRecord,
  RecommendedCandidate,
  YinQuotaRecord,
} from '../types/game';
import { SeededRng } from './rng';
import { deriveMeritScore, tierForNewEntrant } from './meritRanking';
import { takeAdultOffspringOf } from './kejuOffspringSystem';
import { extractSurname, patronSurname } from './clanSystem';
import { gradeOfOffice } from './promotionRules';
import { namedOfficeSender } from './officeLabel';

/** 官位层级 → 恩荫名额（年度 / 世家勋贵终身）。正一品三公虚职不入恩荫，殿前司祖制限亲王亦不入。 */
interface YinQuotaRule {
  annualQuota: number;
  lifetimeCap: number;
  rankLabel: string;
}

const YIN_RULES: Record<string, YinQuotaRule> = {
  rank2: { annualQuota: 1, lifetimeCap: 6, rankLabel: '正二品' },
  rank2h_rank3: { annualQuota: 1, lifetimeCap: 4, rankLabel: '从二品、正三品' },
  rank4_rank4h: { annualQuota: 1, lifetimeCap: 3, rankLabel: '正四品、从四品' },
  rank5: { annualQuota: 1, lifetimeCap: 2, rankLabel: '正五品' },
};

/** 无恩荫资格的官位（殿前司、内廷诸职、观风参议；州县正六品以下不建台账） */
const NO_YIN_OFFICES = new Set([
  'dianqiansi', 'guanfeng_1', 'guanfeng_2', 'guanfeng_3',
  'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi',
]);

/** 豪强恩荫终身上限减半（向下取整、最少 1）；世家/勋贵取基准；清流不开恩荫 */
export function yinLifetimeCapFor(rule: YinQuotaRule, faction: FactionId): number {
  if (faction === 'qingliu') return 0;
  if (faction === 'haoqiang') return Math.max(1, Math.floor(rule.lifetimeCap / 2));
  return rule.lifetimeCap;
}

/** 判定某官位的恩荫规则（基准终身，按派系折算在台账建置时完成）：返回 null 表示无资格 */
export function yinRuleForOffice(officeId: string, officeLabel: string): YinQuotaRule | null {
  if (NO_YIN_OFFICES.has(officeId)) return null;
  const central = officeId as CentralOfficeId;
  // 正二品：尚书令、中书令、侍中、枢密使
  if (['shangshuling', 'zhongshuling', 'shizhong', 'shumishi'].includes(central)) return YIN_RULES.rank2;
  // 从二品、正三品：同知枢密院事、六部尚书、御史中丞、宗正寺卿、大理寺卿、司农寺卿、翰林院学士、佥书枢密院事
  if (
    ['shumi_fushi', 'libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu',
      'yushi_zhongcheng', 'zongzheng_qing', 'dali_qing', 'dasinong_qing',
      'hanlin_xueshi', 'shumi_qianshu'].includes(central)
  ) return YIN_RULES.rank2h_rank3;
  // 道级：安抚使、经略使、观察使、防御使（正四品）、转运使（从四品）、监察御史（正四品）
  if (/^dao:[^:]+:(civil|defense|expedition|transport|censor)$/.test(officeId)) return YIN_RULES.rank4_rank4h;
  // 府州军级：知府、知州、知军、按察御史、兵马钤辖、兵马都监（正五品）
  if (/^pf:/.test(officeId)) return YIN_RULES.rank5;
  // 兜底：按标签判断
  if (/经略使|安抚使|观察使|防御使|转运使|监察御史/.test(officeLabel)) return YIN_RULES.rank4_rank4h;
  if (/知府|知州|知军|按察御史|钤辖|都监/.test(officeLabel)) return YIN_RULES.rank5;
  return null;
}

/** 建立初始恩荫台账（开局在任高官） */
export function buildInitialYinLedger(
  officials: Record<string, Official>,
  centralOffices: Record<CentralOfficeId, { holderId: string | null }>,
  localOffices: Record<string, { holderId: string | null }>
): YinQuotaRecord[] {
  const ledger: YinQuotaRecord[] = [];
  const addFor = (officeId: string) => {
    const holderId = officeId in centralOffices
      ? centralOffices[officeId as CentralOfficeId].holderId
      : localOffices[officeId]?.holderId;
    if (!holderId) return;
    const off = officials[holderId];
    if (!off) return;
    const rule = yinRuleForOffice(officeId, off.officeLabel);
    if (!rule) return;
    const cap = yinLifetimeCapFor(rule, off.faction);
    if (cap <= 0) return;
    ledger.push({
      officialId: off.id,
      officialName: off.name,
      officeId,
      officeLabel: off.officeLabel,
      annualQuota: rule.annualQuota,
      lifetimeUsed: 0,
      lifetimeCap: cap,
      usedThisYear: 0,
      lastSettlementYear: 1,
    });
  };
  Object.keys(centralOffices).forEach(addFor);
  Object.keys(localOffices).forEach(addFor);
  return ledger;
}

/** 刷新台账：补入新任高官，清除已去职者（保留其历史上限记录但不再请荫） */
export function refreshYinLedger(state: GameState): void {
  const ledger = state.yinLedger ?? [];
  const validSlots = new Map<string, string>();
  (Object.keys(state.centralOffices) as CentralOfficeId[]).forEach((oid) => {
    const h = state.centralOffices[oid].holderId;
    if (h) validSlots.set(oid, h);
  });
  Object.keys(state.localOffices).forEach((oid) => {
    const h = state.localOffices[oid].holderId;
    if (h) validSlots.set(oid, h);
  });
  // 移除不再在任的记录
  const kept = ledger.filter((r) => validSlots.get(r.officeId) === r.officialId);
  // 补入新任高官
  validSlots.forEach((holderId, officeId) => {
    if (kept.some((r) => r.officeId === officeId && r.officialId === holderId)) return;
    const off = state.officials[holderId];
    if (!off) return;
    const rule = yinRuleForOffice(officeId, off.officeLabel);
    if (!rule) return;
    const cap = yinLifetimeCapFor(rule, off.faction);
    if (cap <= 0) return;
    kept.push({
      officialId: holderId,
      officialName: off.name,
      officeId,
      officeLabel: off.officeLabel,
      annualQuota: rule.annualQuota,
      lifetimeUsed: 0,
      lifetimeCap: cap,
      usedThisYear: 0,
      lastSettlementYear: state.year,
    });
  });
  state.yinLedger = kept;
}

/** 每年重置"本年已荫"计数（按年份推进，非写死四季） */
export function resetYinAnnualQuota(state: GameState): void {
  if (!state.yinLedger) return;
  state.yinLedger.forEach((r) => { r.usedThisYear = 0; });
}

/** 荫叙子弟派系继承：一律承袭父祖派系。 */
export function yinCandidateFaction(
  patronFaction: FactionId,
): { faction: FactionId; note: string } {
  return {
    faction: patronFaction,
    note: patronFaction === 'haoqiang'
      ? '豪强之家所荫，承袭门风，归入本派。'
      : patronFaction === 'xungui'
      ? '勋贵之家所荫，承袭门风，归入本派。'
      : '世家所荫，承父祖之余泽，归属本派。',
  };
}

/** 荫叙子弟按治才（admin）与武略（military）属性高低分流：治才不低于武略入翰林院，武略更高入武英院。 */
export function yinAcademyForStats(admin: number, military: number): '翰林院' | '武英院' {
  return (military ?? 0) > (admin ?? 0) ? '武英院' : '翰林院';
}

/**
 * 荫叙子弟入仕安置：按治才/武略分流翰林院或武英院，写入 yinKind/yinTrack 与待诏标志，
 * 补阙视同科举三甲（教习两次），任官上限视同府佐/戎佐。纯写入、零 rng。
 */
export function settleYinEntrant(
  state: GameState,
  yinOff: Official,
  cand: Pick<RecommendedCandidate, 'admin' | 'military'>,
  kind: '恩荫' | '难荫',
  opts?: { familyNote?: string; patronOfficialId?: string },
): void {
  const academy = yinAcademyForStats(cand.admin, cand.military);
  const track = academy === '武英院' ? '武' : '文';
  yinOff.yinKind = kind;
  yinOff.yinTrack = track;
  const wukeWait = track === '武';
  if (wukeWait) {
    yinOff.wukeWaiting = true;
    yinOff.officeLabel = '荫叙入仕·武英院待诏';
  } else {
    yinOff.hanlinWaiting = true;
    yinOff.officeLabel = '荫叙入仕·翰林院待诏';
  }
  state.officials[yinOff.id] = yinOff;
  if (!state.talentPool) state.talentPool = [];
  state.talentPool.push({
    id: yinOff.id,
    name: yinOff.name,
    faction: yinOff.faction,
    source: '恩荫子弟',
    inHanlinWaiting: !wukeWait,
    inWukeWaiting: wukeWait,
    ...(opts?.patronOfficialId ? { patronOfficialId: opts.patronOfficialId } : {}),
    ...(opts?.familyNote ? { familyNote: opts.familyNote } : {}),
    personality: yinOff.personality,
    entryYear: state.year,
  });
}

/** 生成一份恩荫奏请折（每年至多一份，避免压垮节奏） */
export function generateYinPetition(state: GameState, rng: SeededRng): Memorial | null {
  if (!state.yinLedger || state.yinLedger.length === 0) return null;
  refreshYinLedger(state);
  // 请荫者优先品级高者，清流以科举为唯一入仕途径，不开恩荫；
  // 恩荫须为本家族子弟，无适龄成年未仕子者不触发荫叙折。
  const eligible = state.yinLedger.filter((r) =>
    r.usedThisYear < r.annualQuota
    && r.lifetimeUsed < r.lifetimeCap
    && state.officials[r.officialId]?.faction !== 'qingliu'
    && Boolean(takeAdultOffspringOf(state, r.officialId))
  );
  if (eligible.length === 0) return null;
  const record = eligible[0];
  const patron = state.officials[record.officialId];
  if (!patron) return null;
  const realOffspring = takeAdultOffspringOf(state, patron.id);
  if (!realOffspring) return null;

  const inherit = yinCandidateFaction(patron.faction);
  // 保留原造名掷骰次数，维持主随机序列零漂移；候选一律结转真实子嗣姓名/年龄/门第，不再从通用姓氏池抽姓。
  rng.next();
  rng.next();
  if (rng.chance(0.5)) rng.next();
  rng.next();
  rng.next();
  const rolledAdmin = rng.int(38, 68);
  const rolledMilitary = patron.faction === 'xungui' ? rng.int(52, 78) : rng.int(24, 52);
  const rolledCorruption = rng.int(24, 68);
  const rolledHiddenCrime = rng.chance(0.3);
  const rolledReputation = rng.pick(['门第子弟，未历吏事', '少不规则，好驰马射猎', '雅好文墨，然尚无实政']);
  const name = realOffspring.name;
  const familyNote = `${patron.name}之子，出自${patron.officeLabel}门第`;
  const candidate: RecommendedCandidate = {
    id: `yin_${state.turn}_${patron.id}`,
    name,
    faction: inherit.faction,
    entryPath: '荫补',
    age: realOffspring.age,
    admin: rolledAdmin,
    military: rolledMilitary,
    corruption: rolledCorruption,
    isNepotism: true, // 恩荫本质即门第请托，此处标记供核查叙事
    hasHiddenCrime: rolledHiddenCrime,
    hometownNote: familyNote,
    reputationNote: rolledReputation,
    yinOffspringId: realOffspring.id,
  };

  const quotaNote = `本品每年可荫 ${record.annualQuota} 人，已用 ${record.usedThisYear}；终身上限 ${record.lifetimeCap}，已荫 ${record.lifetimeUsed}。`;
  return {
    id: `mem_yin_${state.turn}_${patron.id}`,
    turn: state.turn,
    kind: 'yin_petition',
    title: `${patron.name}奏请恩荫子弟入仕疏`,
    senderName: patron.name,
    senderOffice: patron.officeLabel,
    senderFaction: patron.faction,
    senderId: patron.id,
    body: `臣${patron.name}谨奏：臣叨蒙国恩，忝列${patron.officeLabel}，按制得荫子弟一人。今有${familyNote}——${candidate.name}，${candidate.reputationNote}。臣愿量其才具，送入${yinAcademyForStats(candidate.admin, candidate.military)}，视同科举三甲教习，散馆后候缺补授，不敢使其躐等。${inherit.note} ${quotaNote}伏乞圣裁。`,
    resolved: false,
    choices: [
      { id: 'approve', label: '准奏，授以起家官', costEnergy: 1, hint: '酬老臣、厚本派；寒门之路稍窄，清流或有议', style: 'primary' },
      { id: 'reject', label: '驳回所请', costEnergy: 1, hint: '清议称快，被驳者及其同派记怨', style: 'secondary' },
      { id: 'yushi_check', label: '遣御史查其家风', costEnergy: 1, hint: '明文核查家风行止，下季回报再定', style: 'secondary' },
      { id: 'zhongshi_check', label: '遣中使密查家风（动内帑）', costEnergy: 1, costSilver: 20000, payFrom: 'imperial', hint: '耗内帑，密折速查，当季见真章', style: 'danger' },
    ],
    yinPatronId: patron.id,
    yinCandidate: candidate,
    yinFamilyNote: familyNote,
    yinQuotaNote: quotaNote,
    yinStanceFaction: inherit.faction,
  };
}

/**
 * 旧未决恩荫折校正（纯写入、零 rng，幂等）：
 * - 折内候选若有真实适龄成年未仕子，改以真实子嗣姓名/年龄/门第/子嗣ID结转；
 * - 若无真实适龄子嗣，则将异姓候选姓名改为父祖本姓（支持复姓），并同步门第说明、正文与标题，
 *   使其与请荫者家族链自洽，准奏后不再造成异姓入谱。
 * 覆盖恩荫奏请、恩荫家风核查两类未决折。
 */
export function rectifyLegacyYinMemorials(state: GameState): void {
  const kinds = new Set(['yin_petition', 'yin_investigation']);
  const replace = (text: string, from: string, to: string): string =>
    text.split(from).join(to);
  for (const mem of state.memorials ?? []) {
    if (mem.resolved || !kinds.has(mem.kind)) continue;
    const cand = mem.yinCandidate;
    const patron = mem.yinPatronId ? state.officials[mem.yinPatronId] : undefined;
    if (!cand || !patron) continue;
    const oldName = cand.name;
    const oldFamilyNote = mem.yinFamilyNote ?? cand.hometownNote;
    const realOffspring = takeAdultOffspringOf(state, patron.id);
    let newName: string;
    let newFamilyNote: string;
    if (realOffspring) {
      newName = realOffspring.name;
      newFamilyNote = `${patron.name}之子，出自${patron.officeLabel}门第`;
      cand.age = realOffspring.age;
      cand.yinOffspringId = realOffspring.id;
    } else {
      const surname = patronSurname(state, patron);
      const curSurname = extractSurname(oldName);
      newName = surname + oldName.slice(curSurname.length);
      newFamilyNote = oldFamilyNote;
    }
    cand.name = newName;
    cand.hometownNote = newFamilyNote;
    mem.yinFamilyNote = newFamilyNote;
    if (oldFamilyNote && oldFamilyNote !== newFamilyNote) {
      mem.body = replace(mem.body, oldFamilyNote, newFamilyNote);
    }
    if (newName !== oldName) {
      mem.title = replace(mem.title, oldName, newName);
      mem.body = replace(mem.body, oldName, newName);
      if (mem.resolutionNote) mem.resolutionNote = replace(mem.resolutionNote, oldName, newName);
      mem.choices?.forEach((ch) => {
        ch.label = replace(ch.label, oldName, newName);
        if (ch.hint) ch.hint = replace(ch.hint, oldName, newName);
      });
    }
  }
}

/**
 * 登记难荫资格：国事殉国（战事攻守皆可，不限派系品级，文官殉难亦算）或任上正三品以上病故者。
 * - 致仕后病故不算、始终无子嗣自然不生成；有未成年男丁者待成年后生成。
 * - 不受恩荫名额上限约束，与台账无关。纯写入、零 rng。
 */
export function registerNanyinForFallen(
  state: GameState,
  fallen: Official,
  cause: '殉国' | '病故',
  track: '文' | '武',
  officeLabel: string,
  finalGrade?: number,
): void {
  if (fallen.faction === 'eunuch') return;
  if (cause === '病故' && (finalGrade === undefined || finalGrade > 3)) return; // 任上病故须正三品及以上
  const pending = state.pendingNanyin ?? (state.pendingNanyin = []);
  if (pending.some((r) => r.fallenId === fallen.id)) return;
  // 仅在难荫待办登记处收紧：有存活且从未入仕的男丁（含未成年在成长中）即可登记，
  // 待其成年后由 generateNanyinPetition 出折；已入仕（含待制、削职为民、贬官）者不算，
  // 去掉「已有子弟任官」那条，避免登记了却永远等不到成年未仕子弟的僵尸待办。
  const hasUnadmittedSon = (state.offspring ?? []).some(
    (o) => o.fatherId === fallen.id && o.alive && o.gender === '男' && !o.admittedOfficialId,
  );
  if (!hasUnadmittedSon) return;
  pending.push({
    fallenId: fallen.id,
    fallenName: fallen.name,
    faction: fallen.faction,
    cause,
    track,
    officeLabel,
    turn: state.turn,
  });
}

/** 难荫折：从待办中取一名已有成年未仕子弟的殉国/病故者，每季至多一份；纯派生 RNG、零主漂移。 */
export function generateNanyinPetition(state: GameState): Memorial | null {
  const pending = state.pendingNanyin;
  if (!pending || pending.length === 0) return null;
  if ((state.memorials ?? []).some((m) => !m.resolved && m.kind === 'nanyin_petition')) return null;
  const idx = pending.findIndex((r) => Boolean(takeAdultOffspringOf(state, r.fallenId)));
  if (idx < 0) return null; // 子弟尚未成年，继续待办
  const rec = pending[idx];
  const offspring = takeAdultOffspringOf(state, rec.fallenId);
  if (!offspring) return null;
  pending.splice(idx, 1);
  const rng = new SeededRng((state.rngSeed + state.turn * 4019 + rec.fallenId.length * 97) | 0);
  const admin = Math.max(30, Math.min(90, offspring.talent + rng.int(-6, 8)));
  const military = Math.max(30, Math.min(90, offspring.talent + rng.int(-6, 8)));
  const academy = yinAcademyForStats(admin, military);
  const candidate: RecommendedCandidate = {
    id: `nanyin_${state.turn}_${rec.fallenId}`,
    name: offspring.name,
    faction: rec.faction,
    entryPath: '荫补',
    age: offspring.age,
    admin,
    military,
    corruption: 20,
    isNepotism: false,
    hasHiddenCrime: false,
    hometownNote: `${rec.fallenName}之子，出自${rec.officeLabel}门第`,
    reputationNote: rec.cause === '殉国' ? '为国捐躯之后，门风忠烈' : '重臣之后，门风清谨',
    yinOffspringId: offspring.id,
  };
  // 难荫上奏者文武分轨：文官由吏部尚书、武官由兵部尚书具名；尚书有阙时本部门侍郎代署，
  // 绝不出现「尚书无人仍以尚书名义上奏」。沿用项目既有缺员代署范式，不新增实体官。
  const isMilitary = rec.track === '武';
  const sender = namedOfficeSender(
    state,
    isMilitary ? 'bingbu' : 'libu_personnel',
    isMilitary
      ? { senderName: '兵部侍郎（代署）', senderOffice: '兵部侍郎（代署）', senderFaction: 'xungui' }
      : { senderName: '吏部侍郎（代署）', senderOffice: '吏部侍郎（代署）', senderFaction: 'qingliu' },
  );
  const reason = rec.cause === '殉国'
    ? `故${rec.officeLabel}${rec.fallenName}于国事力战殉国，忠烈昭然，按制不限派系、特予难荫`
    : `故${rec.officeLabel}${rec.fallenName}任上薨逝，位及正三品以上，按制特予难荫`;
  return {
    id: `mem_nanyin_${state.turn}_${rec.fallenId}`,
    turn: state.turn,
    kind: 'nanyin_petition',
    title: `请难荫${rec.fallenName}子弟入仕疏`,
    senderName: sender.senderName,
    senderOffice: sender.senderOffice,
    senderFaction: sender.senderFaction,
    body: `臣${sender.senderName}谨奏：${reason}。今有其成年未仕子弟${candidate.name}，${candidate.reputationNote}，量其才具当送入${academy}，视同科举三甲教习，散馆后候缺补授。难荫非常之典，不受恩荫名额所限，伏乞圣裁。`,
    resolved: false,
    choices: [
      { id: 'approve', label: `准奏，特荫${candidate.name}入${academy}`, costEnergy: 1, hint: '酬忠烈、厚本派；不占恩荫名额', style: 'primary' },
      { id: 'reject', label: '驳回所请', costEnergy: 1, hint: '本派或生怨望', style: 'secondary' },
    ],
    yinPatronId: rec.fallenId,
    yinCandidate: candidate,
    yinFamilyNote: candidate.hometownNote,
    yinStanceFaction: rec.faction,
    nanyinFallenName: rec.fallenName,
    nanyinAcademy: academy,
  };
}

/** 文职恩荫出身者的三省长官资历门槛：需12季高级经历（普通6季）；武职不受此限 */
export function yinSeniorityThreshold(entryPath: string, isMilitaryOffice: boolean): number {
  if (isMilitaryOffice) return 6; // 武职不受恩荫天花板限制
  if (entryPath === '荫补') return 12; // 文职恩荫极难至三省
  return 6;
}

/** 仕途天花板判定：恩荫文官任三省且资历不足 → 需权署 */
export function yinNeedsActing(entryPath: string, isSanSheng: boolean, isMilitaryOffice: boolean, seniorSeasons: number): boolean {
  if (!isSanSheng || isMilitaryOffice) return false;
  return seniorSeasons < yinSeniorityThreshold(entryPath, isMilitaryOffice);
}

/**
 * 基层武官来源于三军战功：每季小概率从积功士卒擢为候选武官，履历写明"积功擢升"，不凭空刷新。
 * 由 simulation 在季度推进中调用；返回新造官员ID或null。
 */
export function recruitMeritSoldier(
  state: GameState,
  rng: SeededRng,
  createOfficialFn: (
    rng: SeededRng, id: string, faction: FactionId, usedNames: Set<string>, royalSurname: string,
    opts?: { entryPath?: import('../types/game').EntryPath; age?: number; minMilitary?: number }
  ) => Official,
  usedNames: Set<string>
): string | null {
  // 每季约12%概率，边军战事频繁时略高——保持低频率，不 flooding 候选池
  const frontierPressure = (state.frontiers.beidi.pressure + state.frontiers.xirong.pressure) / 2;
  const chance = 0.1 + (frontierPressure / 100) * 0.1;
  if (!rng.chance(chance)) return null;
  const id = `off_merit_${state.turn}`;
  // 除宦官外诸派皆可由军功入仕；按回合确定性轮转，不新增掷骰。
  // 边境道兵权仍由勋贵硬门槛另判，此处只决定行伍出身的派系归属。
  const meritFactions: FactionId[] = ['xungui', 'qingliu', 'xungui', 'shijia', 'xungui', 'haoqiang', 'xungui', 'imperial'];
  const meritFaction = meritFactions[state.turn % meritFactions.length];
  const soldier = createOfficialFn(rng, id, meritFaction, usedNames, state.emperor.surname, {
    entryPath: '军功', // v2.6 第13批：入仕途径独立为「军功」，不再借「举荐」枚举；source 标三军战功
    age: rng.int(26, 42),
    minMilitary: 70,
  });
  soldier.officeLabel = '武英院积功候补·武官';
  const meritScore = deriveMeritScore(soldier.military, frontierPressure);
  // 入池固化档位——与在册三军战功候补合榜取档，此后终身不随滚动榜重排。
  // 在册数据只读取已有 meritScore，不掷骰。
  const incumbents = (state.talentPool ?? [])
    .filter((t) => t.source === '三军战功' && t.id !== id && state.officials[t.id]?.status === 'reserve')
    .map((t) => ({ id: t.id, military: state.officials[t.id]?.military ?? 50, meritScore: t.meritScore }));
  const fixedTier = tierForNewEntrant({ id, military: soldier.military, meritScore }, incumbents);
  soldier.meritTier = fixedTier;
  state.officials[id] = soldier;
  if (!state.talentPool) state.talentPool = [];
  state.talentPool.push({
    id, name: soldier.name, faction: meritFaction, source: '三军战功', inHanlinWaiting: false,
    familyNote: '行伍出身，积战功擢为候补武官', personality: soldier.personality, entryYear: state.year,
    meritScore,
    meritTier: fixedTier,
  });
  return id;
}
