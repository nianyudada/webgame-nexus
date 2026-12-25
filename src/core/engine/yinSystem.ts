/**
 * 恩荫固定制度引擎（2026-11-21，用户确认版）
 *
 * - 恩荫是按品级领名额、保荐子弟直接入仕的入仕途径；不做宽/严国策（固定制度）。
 * - 名额定序：三省长官最厚，枢密使/同知次之，道主官又次之，府军主官少量；州县无资格。
 * - 名额按年结算（游戏1年=4季，按年份推进），每官终身有定限，用尽再请须驳回。
 * - 文职恩荫出身止于道级文主官，不得径升中央；连两考列上上者由吏部另奏特旨拔擢。武职恩荫出身止于府州军武职，立有战功者可特旨升道级；不合常格暂署者加“权”字。
 * - 恩荫子弟派系继承父祖：一律承袭父祖派系（原「小概率崇儒变清流」特例已废止）；清流以科举为唯一入仕途径，不开恩荫。
 * - 玩家不能自选恩荫之人：臣下上表提出，玩家只能准/驳，或遣御史/中使查家风后再定。
 * - 恩荫出身写入履历只记事实"以恩荫入仕"；遭贬时父祖派系更易集体鸣冤。
 */

import {
  CentralOfficeId,
  FactionId,
  GameState,
  Memorial,
  Official,
  RecommendedCandidate,
  YinQuotaRecord,
} from '../types/game';
import { SeededRng } from './rng';
import { deriveMeritScore, tierForNewEntrant } from './meritRanking';
import { takeAdultOffspringOf } from './kejuOffspringSystem';

/** 官位层级 → 恩荫名额（年度 / 终身）。按游戏实际官位数量配平，非写死文档示例。 */
interface YinQuotaRule {
  annualQuota: number;
  lifetimeCap: number;
  rankLabel: string;
}

const YIN_RULES: Record<string, YinQuotaRule> = {
  san_sheng: { annualQuota: 1, lifetimeCap: 6, rankLabel: '三省长官' },
  shumishi: { annualQuota: 1, lifetimeCap: 5, rankLabel: '枢密院' },
  liubu: { annualQuota: 1, lifetimeCap: 4, rankLabel: '六部尚书/台阁' },
  dao: { annualQuota: 1, lifetimeCap: 3, rankLabel: '道主官' },
  pref: { annualQuota: 1, lifetimeCap: 2, rankLabel: '府军主官' },
};

/** 无恩荫资格的官位（州县、内廷诸职、观风参议） */
const NO_YIN_OFFICES = new Set([
  'guanfeng_1', 'guanfeng_2', 'guanfeng_3',
  'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi',
]);

/** 判定某官位的恩荫规则：返回 null 表示无资格 */
export function yinRuleForOffice(officeId: string, officeLabel: string): YinQuotaRule | null {
  if (NO_YIN_OFFICES.has(officeId)) return null;
  const central = officeId as CentralOfficeId;
  if (['shangshuling', 'zhongshuling', 'shizhong'].includes(central)) return YIN_RULES.san_sheng;
  if (['shumishi', 'shumi_fushi'].includes(central)) return YIN_RULES.shumishi;
  if (
    ['libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu',
      'yushi_zhongcheng', 'hanlin_xueshi', 'zongzheng_qing', 'dasinong_qing'].includes(central)
  ) return YIN_RULES.liubu;
  if (officeId.startsWith('dao:')) return YIN_RULES.dao;
  if (officeId.startsWith('pref:')) return YIN_RULES.pref;
  // 兜底：按标签判断（如防御使、经略使）
  if (/经略使|安抚使|观察使|防御使/.test(officeLabel)) return YIN_RULES.dao;
  if (/知府|知州|知军|钤辖|都监/.test(officeLabel)) return YIN_RULES.pref;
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
    ledger.push({
      officialId: off.id,
      officialName: off.name,
      officeId,
      officeLabel: off.officeLabel,
      annualQuota: rule.annualQuota,
      lifetimeUsed: 0,
      lifetimeCap: rule.lifetimeCap,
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
    kept.push({
      officialId: holderId,
      officialName: off.name,
      officeId,
      officeLabel: off.officeLabel,
      annualQuota: rule.annualQuota,
      lifetimeUsed: 0,
      lifetimeCap: rule.lifetimeCap,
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

/** 恩荫子弟派系继承：一律承袭父祖（原「世家／勋贵崇儒入清流」特例已废止） */
export function yinCandidateFaction(
  patronFaction: FactionId,
  rng: SeededRng
): { faction: FactionId; isException: boolean; note: string } {
  // v0.35：删除「荫子自请应举、中第后入清流」特例——清流以科举为唯一入仕途径，荫子恒承父祖派系。
  // 仍保留原 8% 判定掷骰（仅用于对齐后续 repute 抽取次数），保主 RNG 零漂移。
  const oldExceptionRolled = (patronFaction === 'shijia' || patronFaction === 'xungui') && rng.chance(0.08);
  return {
    faction: patronFaction,
    isException: oldExceptionRolled,
    note: patronFaction === 'xungui'
      ? '勋贵之家所荫，承袭门风，归入本派。'
      : '世家所荫，承父祖之余泽，归属本派。',
  };
}

/** 生成一份恩荫奏请折（每年至多一份，避免压垮节奏） */
export function generateYinPetition(state: GameState, rng: SeededRng): Memorial | null {
  if (!state.yinLedger || state.yinLedger.length === 0) return null;
  refreshYinLedger(state);
  // 选一位本年仍有名额、终身未用尽的高官（优先品级高者：台账顺序即按层级排布）
  // v0.35：清流以科举为唯一入仕途径，不开恩荫；请荫者只取非清流派系
  const eligible = state.yinLedger.filter((r) =>
    r.usedThisYear < r.annualQuota
    && r.lifetimeUsed < r.lifetimeCap
    && state.officials[r.officialId]?.faction !== 'qingliu'
  );
  if (eligible.length === 0) return null;
  const record = eligible[0];
  const patron = state.officials[record.officialId];
  if (!patron) return null;

  const inherit = yinCandidateFaction(patron.faction, rng);
  const surnames = ['李', '萧', '崔', '卢', '王', '郑', '裴', '柳', '杨', '杜'];
  const given = ['彦', '德', '承', '绍', '允', '景', '怀', '思', '宗', '嗣', '延', '世'];
  const rolledName = `${rng.pick(surnames)}${rng.pick(given)}${rng.chance(0.5) ? rng.pick(given) : ''}`;
  const rolledRelation = rng.pick(['子', '侄', '孙', '从子']);
  const rolledFamilyNote = `${patron.name}之${rolledRelation}，出自${patron.officeLabel}门第`;
  const rolledAge = rng.int(20, 32);
  const rolledAdmin = rng.int(38, 68);
  const rolledMilitary = patron.faction === 'xungui' ? rng.int(52, 78) : rng.int(24, 52);
  const rolledCorruption = rng.int(24, 68);
  const rolledHiddenCrime = rng.chance(0.3);
  // 原「自请应举入清流」特例已废止：命中旧 8% 判定时仍跳过 repute 掷骰以保主 RNG 零漂移，只给中性门第评语
  const rolledReputation = inherit.isException
    ? '门第子弟，未历吏事'
    : rng.pick(['门第子弟，未历吏事', '少不规则，好驰马射猎', '雅好文墨，然尚无实政']);
  // v0.34：主 RNG 掷骰链原样烧除、数值零漂移；名册有适龄成年未仕子时，以真实子嗣顶替姓名/年龄/门第，
  // 并挂 yinOffspringId 供准奏结转 admittedOfficialId；无适龄子才回退旧造人（零漂移）。
  const realOffspring = takeAdultOffspringOf(state, patron.id);
  const name = realOffspring ? realOffspring.name : rolledName;
  const familyNote = realOffspring
    ? `${patron.name}之子，出自${patron.officeLabel}门第`
    : rolledFamilyNote;
  const candidate: RecommendedCandidate = {
    id: `yin_${state.turn}_${patron.id}`,
    name,
    faction: inherit.faction,
    entryPath: '荫补',
    age: realOffspring ? realOffspring.age : rolledAge,
    admin: rolledAdmin,
    military: rolledMilitary,
    corruption: rolledCorruption,
    isNepotism: true, // 恩荫本质即门第请托，此处标记供核查叙事
    hasHiddenCrime: rolledHiddenCrime,
    hometownNote: familyNote,
    reputationNote: rolledReputation,
    ...(realOffspring ? { yinOffspringId: realOffspring.id } : {}),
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
    body: `臣${patron.name}谨奏：臣叨蒙国恩，忝列${patron.officeLabel}，按制得荫子弟一人。今有${familyNote}——${candidate.name}，${candidate.reputationNote}。臣愿以其入仕，自府州属官或县尉起家，不敢使其躐等。${inherit.note} ${quotaNote}伏乞圣裁。`,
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
  // v2.6 第13批：除宦官外诸派皆可由军功入仕；按回合确定性轮转，不新增掷骰、不改主 RNG。
  // 边境道兵权仍由勋贵硬门槛另判，此处只决定行伍出身的派系归属。
  const meritFactions: FactionId[] = ['xungui', 'qingliu', 'xungui', 'shijia', 'xungui', 'haoqiang', 'xungui', 'imperial'];
  const meritFaction = meritFactions[state.turn % meritFactions.length];
  const soldier = createOfficialFn(rng, id, meritFaction, usedNames, state.emperor.surname, {
    entryPath: '军功', // v2.6 第13批：入仕途径独立为「军功」，不再借「举荐」枚举；source 标三军战功
    age: rng.int(26, 42),
    minMilitary: 70,
  });
  soldier.officeLabel = '积功擢升·候补武官';
  const meritScore = deriveMeritScore(soldier.military, frontierPressure);
  // v2.6 第13批：入池固化档位——与在册三军战功候补合榜取档，此后终身不随滚动榜重排。
  // 在册数据只读取已有 meritScore，不掷骰、不改主 RNG。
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
