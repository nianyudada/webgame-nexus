/**
 * 家族系统（2026-11-21）
 * 按姓氏建立"郡望—成员"的家族框架，并按派系权重生成在朝亲属关系。
 * 设计原则：
 *  - 勋贵、世家累世簪缨，亲属同朝比例高；清流多为寒门科举，亲属同朝比例低；
 *  - 皇权/豪强居中，宦官无子嗣不建父子关系；
 *  - 恩荫入仕者（带 patronOfficialId）据实登记父祖链，不参与随机配对；
 *  - 族中若仅其一人在朝，卷宗显示"该官员家族无他人任官"；
 *  - 任免家族联动另见 simulation.ts applyClanReaction。
 */
import { Clan, FactionId, GameState, Official } from '../types/game';
import { SURNAMES } from '../data/staticData';
import { SeededRng } from './rng';

/**
 * 家族亲属权重：勋贵/世家累世簪缨，同族在朝比例高；清流寒门科举，比例低。
 * 取值为"该官员与同族另一在朝官员建立父子/兄弟关系"的概率系数。
 */
const CLAN_KIN_CHANCE: Record<FactionId, number> = {
  xungui: 0.92,    // 勋贵：武勋世家，子弟遍布朝野
  shijia: 0.88,    // 世家：门阀冠缨，族亲相援
  haoqiang: 0.62,  // 豪强：地方大族，多数有亲
  imperial: 0.52,  // 皇权：亲信宗族，居中
  qingliu: 0.14,   // 清流：寒门进士居多，极少族亲同朝
  eunuch: 0,       // 宦官无子嗣，不建父子
};

/** 郡望雅称：给大姓一个门第感的名字，没有就统一“某氏” */
const CLAN_TITLES: Record<string, string> = {
  王: '太原王氏', 李: '陇西李氏', 崔: '清河崔氏', 卢: '范阳卢氏', 郑: '荥阳郑氏',
  谢: '陈郡谢氏', 萧: '兰陵萧氏', 裴: '河东裴氏', 韦: '京兆韦氏', 柳: '河东柳氏',
  袁: '汝南袁氏', 杜: '京兆杜氏', 沈: '吴兴沈氏', 温: '太原温氏', 房: '清河房氏',
  颜: '琅琊颜氏', 孔: '曲阜孔氏', 孟: '邹鲁孟氏', 钟: '颍川钟氏', 杨: '弘农杨氏',
  郭: '太原郭氏', 岳: '正定岳氏', 狄: '太原狄氏', 曹: '谯国曹氏', 赵: '天水赵氏',
  薛: '河东薛氏', 高: '渤海高氏', 徐: '东海徐氏', 张: '清河张氏', 刘: '彭城刘氏',
  陈: '颍川陈氏', 周: '汝南周氏', 吴: '延陵吴氏', 冯: '长乐冯氏', 褚: '河南褚氏',
  韩: '南阳韩氏', 叶: '南阳叶氏', 江: '济阳江氏', 秦: '天水秦氏', 魏: '巨鹿魏氏',
  范: '高平范氏', 陆: '吴郡陆氏', 顾: '吴郡顾氏', 苏: '武功苏氏', 林: '济南林氏',
  何: '庐江何氏', 孙: '太原孙氏', 胡: '安定胡氏', 朱: '沛国朱氏', 陶: '浔阳陶氏',
  欧阳: '欧阳氏', 司马: '司马氏', 宇文: '宇文氏', 独孤: '独孤氏', 长孙: '长孙氏',
  皇甫: '皇甫氏', 尉迟: '尉迟氏', 公孙: '公孙氏', 慕容: '慕容氏', 上官: '上官氏',
  夏侯: '夏侯氏', 诸葛: '诸葛氏', 澹台: '澹台氏', 端木: '端木氏', 百里: '百里氏',
  呼延: '呼延氏', 羊舌: '羊舌氏',
};

/** 从各派系姓氏池汇总出"已知姓氏"，按长度降序以便优先匹配复姓 */
const ALL_SURNAMES: string[] = (() => {
  const set = new Set<string>();
  (Object.values(SURNAMES) as string[][]).forEach((pool) => pool.forEach((s) => set.add(s)));
  return Array.from(set).sort((a, b) => b.length - a.length);
})();

/** 从姓名提取姓氏（优先匹配复姓） */
function extractSurname(name: string): string {
  for (const s of ALL_SURNAMES) {
    if (name.startsWith(s)) return s;
  }
  return name.slice(0, 1);
}

/** 家族显示名 */
function clanTitle(surname: string): string {
  return CLAN_TITLES[surname] ?? `${surname}氏`;
}

/** 取家族主派系（成员中最多数的派系，宦官不计） */
function dominantFaction(members: Official[]): FactionId {
  const count: Partial<Record<FactionId, number>> = {};
  members.forEach((m) => {
    if (m.faction === 'eunuch') return;
    count[m.faction] = (count[m.faction] ?? 0) + 1;
  });
  let best: FactionId = members[0]?.faction ?? 'qingliu';
  let bestN = 0;
  (Object.keys(count) as FactionId[]).forEach((f) => {
    if ((count[f] ?? 0) > bestN) { best = f; bestN = count[f] ?? 0; }
  });
  return best;
}

/**
 * 开局建族：给在册官员分配 clanId，按派系权重生成父子/兄弟关系。
 * 幂等：若 state.clans 已存在则不重建。
 */
export function buildClans(state: GameState, rng: SeededRng): void {
  const clans: Record<string, Clan> = {};

  // 1. 按姓氏分组，分配 clanId（家族系统的基础框架）
  const bySurname = new Map<string, Official[]>();
  Object.values(state.officials).forEach((off) => {
    const surname = extractSurname(off.name);
    if (!bySurname.has(surname)) bySurname.set(surname, []);
    bySurname.get(surname)!.push(off);
  });

  bySurname.forEach((members, surname) => {
    const cid = `clan_${surname}`;
    members.forEach((m) => { m.clanId = cid; });
    clans[cid] = {
      id: cid,
      name: clanTitle(surname),
      surname,
      faction: dominantFaction(members),
      memberIds: members.map((m) => m.id),
    };
  });

  // 2. 恩荫入仕者据实登记父祖链（不参与随机配对）
  Object.values(state.officials).forEach((off) => {
    if (off.faction === 'eunuch') return;
    const patron = off.patronOfficialId ? state.officials[off.patronOfficialId] : undefined;
    if (!patron) return;
    off.fatherId = patron.id;
    if (!patron.childrenIds) patron.childrenIds = [];
    if (!patron.childrenIds.includes(off.id)) patron.childrenIds.push(off.id);
  });

  // 3. 父子关系：其余官员按本派系权重，在同族年长者中认父
  Object.values(clans).forEach((clan) => {
    const members = clan.memberIds.map((id) => state.officials[id]).filter(Boolean) as Official[];
    const eligible = members.filter((m) => m.faction !== 'eunuch' && !m.fatherId);
    eligible.forEach((child) => {
      const chance = CLAN_KIN_CHANCE[child.faction] ?? 0.2;
      if (chance <= 0 || !rng.chance(chance)) return;
      const elders = eligible.filter(
        (e) => e.id !== child.id && e.age - child.age >= 14 && e.age <= 70
      );
      if (elders.length === 0) return;
      const father = rng.pick(elders);
      child.fatherId = father.id;
      if (!father.childrenIds) father.childrenIds = [];
      if (!father.childrenIds.includes(child.id)) father.childrenIds.push(child.id);
    });
  });

  // 4. 兄弟关系：按双方派系权重均值，同族年龄相近且非同父者结对
  Object.values(clans).forEach((clan) => {
    const members = clan.memberIds.map((id) => state.officials[id]).filter(Boolean) as Official[];
    const eligible = members.filter((m) => m.faction !== 'eunuch');
    for (let i = 0; i < eligible.length; i++) {
      for (let j = i + 1; j < eligible.length; j++) {
        const a = eligible[i], b = eligible[j];
        if (Math.abs(a.age - b.age) >= 12) continue;
        if (a.fatherId && a.fatherId === b.fatherId) continue;
        if (a.siblingIds?.includes(b.id) || b.siblingIds?.includes(a.id)) continue;
        const chance = ((CLAN_KIN_CHANCE[a.faction] ?? 0.2) + (CLAN_KIN_CHANCE[b.faction] ?? 0.2)) / 2;
        if (chance <= 0 || !rng.chance(chance)) continue;
        if (!a.siblingIds) a.siblingIds = [];
        if (!b.siblingIds) b.siblingIds = [];
        if (!a.siblingIds.includes(b.id)) a.siblingIds.push(b.id);
        if (!b.siblingIds.includes(a.id)) b.siblingIds.push(a.id);
      }
    }
  });

  state.clans = clans;
}

/** 供卷宗展示：取某官员的家族名 */
export function getClanName(state: GameState, official: Official | null | undefined): string {
  if (!official?.clanId) return '';
  return state.clans?.[official.clanId]?.name ?? '';
}

/**
 * 任免家族联动：某人授任/贬黜时，其同族在朝官员所属派系好感小幅同向波动。
 * 叠加到现有派系好感（不新增独立"家族好感"字段），走 adjustFavor 语义。
 * positive=true 授任（喜），false 贬黜（戚）。返回受影响的派系描述供编年史使用。
 */
export function applyClanReaction(
  state: GameState,
  official: Official,
  positive: boolean,
  excludeFaction?: FactionId,
): string {
  if (!official.clanId) return '';
  const clan = state.clans?.[official.clanId];
  if (!clan) return '';
  const delta = positive ? 2 : -2;
  const touched = new Set<FactionId>();
  (clan.memberIds ?? []).forEach((mid) => {
    if (mid === official.id) return;
    const kin = state.officials[mid];
    if (!kin || kin.status === 'dead') return;
    // 同族官员个人忠诚同向微动（幅度小于派系）
    kin.loyalty = positive ? Math.min(100, kin.loyalty + 1) : Math.max(0, kin.loyalty - 1);
    if (kin.faction !== excludeFaction && kin.faction !== 'eunuch') touched.add(kin.faction);
  });
  touched.forEach((fid) => {
    const f = state.factions[fid];
    if (f) f.favor = positive ? Math.min(100, f.favor + delta) : Math.max(0, f.favor + delta);
  });
  return touched.size > 0 ? `${clan.name}同族` : '';
}

/**
 * 后族精确判定（替代旧「派系相同即后族」的过宽口径，2026-12-12）。
 * 后族 = 册立时选定的后妃之父（ConsortClan.fatherOfficialId）及其同族成员（clanId 相同）。
 * 不构成同族的同派系官员、仅泛同姓者一律不算后族。
 * 旧档无 fatherOfficialId 时回退为「在世后妃的同姓近亲」不再可用——为避免误伤，
 * 旧档一律视为无后族成员（禁任红线不触发），待读档后首次册立后妃写入父亲字段即恢复。
 */
export function isConsortClanMember(state: GameState, official: Official | null | undefined): boolean {
  if (!official) return false;
  const clans = Object.values(state.consortClans ?? {});
  if (clans.length === 0) return false;
  const liveConsortIds = new Set(state.consorts.filter((c) => c.alive).map((c) => c.id));
  for (const clan of clans) {
    if (!liveConsortIds.has(clan.consortId)) continue;
    const fatherId = clan.fatherOfficialId;
    if (!fatherId) continue; // 旧档无父亲锚点：不判定，避免泛化误伤
    const father = state.officials[fatherId];
    // 父亲本人即后族
    if (fatherId === official.id) return true;
    if (father) {
      // 同族（clanId 相同）成员即后族：父 + 兄弟 + 子嗣等家族图谱内的人
      if (father.clanId && father.clanId === official.clanId) return true;
      // 亲属链兜底（旧档 clanId 可能缺失）：fatherId / siblingIds / childrenIds 直系与手足
      if (official.fatherId === fatherId) return true;
      if (father.fatherId && father.fatherId === official.id) return true;
      if (father.siblingIds?.includes(official.id)) return true;
      if (father.childrenIds?.includes(official.id)) return true;
    }
  }
  return false;
}

/**
 * 后族坐大压力（终局宗室维度专用，2026-12-17）：
 * 只计在世后妃且有 fatherOfficialId 锚点的后族，按后族势力折算 0~3 的隐性扣分。
 * 不改继承玩法、不消费 RNG、不给玩家展示数值；旧档无父亲锚点一律视为 0。
 */
export function consortClanPressure(state: GameState): number {
  const clans = Object.values(state.consortClans ?? {});
  if (clans.length === 0) return 0;
  const liveConsortIds = new Set(state.consorts.filter((c) => c.alive).map((c) => c.id));
  let pressure = 0;
  for (const clan of clans) {
    if (!liveConsortIds.has(clan.consortId)) continue;
    if (!clan.fatherOfficialId || !state.officials[clan.fatherOfficialId]) continue;
    const power = Math.max(0, Math.min(100, clan.power ?? 0));
    if (power <= 55) continue;
    pressure += Math.floor((power - 55) / 15) + 1;
  }
  return Math.max(0, Math.min(3, pressure));
}

/**
 * 为一位新册后妃确定父亲：从在册官员中取与该后妃同姓者，按确定性规则挑选（不消费 RNG）。
 * 优先同族派系且年长者；取其家族 clanId 供 isConsortClanMember 精确识别。
 * 返回 fatherOfficialId；无同姓在册官员时返回 undefined（该后族暂无父亲锚点，不触发禁任）。
 */
export function designateConsortFather(state: GameState, consortName: string, familyFaction: FactionId): string | undefined {
  const surname = extractSurname(consortName);
  const candidates = Object.values(state.officials).filter((o) => {
    if (o.status === 'dead') return false;
    return extractSurname(o.name) === surname;
  });
  if (candidates.length === 0) return undefined;
  // 确定性排序：同派系优先 → 年龄长者优先 → id 字典序；全程不消费 RNG
  candidates.sort((a, b) => {
    const fa = a.faction === familyFaction ? 1 : 0;
    const fb = b.faction === familyFaction ? 1 : 0;
    if (fa !== fb) return fb - fa;
    if (b.age !== a.age) return b.age - a.age;
    return a.id.localeCompare(b.id);
  });
  return candidates[0].id;
}

/**
 * 将一名新入仕官员挂到父祖家族：写父祖链、父ID、家族归属，并双向挂接父的childrenIds与家族成员表。
 * 用于恩荫奏请入池、荫子补入候补池等运行时新增官员的场景。
 */
export function attachToPatronFamily(
  state: GameState,
  official: Official,
  patronId: string | undefined,
  familyNote?: string,
): void {
  if (!patronId) return;
  official.patronOfficialId = patronId;
  official.fatherId = patronId;
  if (familyNote) official.familyNote = familyNote;
  const patron = state.officials[patronId];
  if (!patron) return;
  official.clanId = patron.clanId;
  if (!patron.childrenIds) patron.childrenIds = [];
  if (!patron.childrenIds.includes(official.id)) patron.childrenIds.push(official.id);
  if (patron.clanId && state.clans?.[patron.clanId] && !state.clans[patron.clanId].memberIds.includes(official.id)) {
    state.clans[patron.clanId].memberIds.push(official.id);
  }
}
