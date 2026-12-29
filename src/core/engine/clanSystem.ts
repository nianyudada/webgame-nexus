/**
 * 家族系统
 * 按姓氏建立「郡望—成员」的家族框架；恩荫入仕者据实登记父祖链，血缘关系随生育动态生长。
 * 任免家族联动见 applyClanReaction。
 */
import { Clan, FactionId, GameState, Official } from '../types/game';
import { SURNAMES } from '../data/staticData';
import { SeededRng } from './rng';

/**
 * 郡望雅称：给大姓一个门第感的名字，没有就统一“某氏”。
 * 地名前缀一律取自游戏内真实存在的州府/军（见 staticData.RAW_GEO_TABLE）
 * 不用现实历史郡望，避免出现在游戏地图上不存在的地点。
 * 按姓氏“主场派系”分档——世家京畿最多、各道皆有分布、边境最少
 * 勋贵多在边境（少量京畿）、清流多在内地、豪强各道兼有（内地为主）、宦官专属姓（刘）门第未显。
 * 主场取该姓出现的派系池首个命中（shijia>xungui>qingliu>haoqiang>eunuch）；跨池大姓
 * 的 clan 主体由 dominantFaction 决定，门第不随宦官抹去，仅纯宦官姓标“某氏”。
 * 郡望为祖居门第、与官员当前籍贯（hometownDaoId 随机）本就不必相同，纯展示、不涉机制。
 */
const CLAN_TITLES: Record<string, string> = {
  // 世家（主场 shijia）→ 京畿15、内地四道各4、边境两道共4（京畿最多、各道皆有、边境最少）
  // 京畿道（15）：京兆府/临州/昭州/元州/熙州
  王: '京兆王氏', 谢: '京兆谢氏', 袁: '京兆袁氏',
  李: '临州李氏', 萧: '临州萧氏', 杜: '临州杜氏',
  崔: '昭州崔氏', 裴: '昭州裴氏', 沈: '昭州沈氏',
  卢: '元州卢氏', 韦: '元州韦氏', 钟: '元州钟氏',
  郑: '熙州郑氏', 柳: '熙州柳氏', 温: '熙州温氏',
  // 内地（16）：青澜/宣和/泰宁/承平各4
  房: '明澜房氏', 颜: '望州颜氏', 孔: '云州孔氏', 孟: '淳州孟氏',
  司马: '怀川司马氏', 长孙: '怀川长孙氏', 宇文: '宁州宇文氏', 独孤: '泰州独孤氏',
  皇甫: '丰靖皇甫氏', 慕容: '丰靖慕容氏', 尉迟: '丰州尉迟氏', 公孙: '绥州公孙氏',
  上官: '熙和上官氏', 澹台: '熙和澹台氏', 夏侯: '良州夏侯氏', 诸葛: '嵩州诸葛氏',
  // 边境（4）：朔方两、瀚宁两
  端木: '定朔端木氏', 百里: '镇戎百里氏', 呼延: '靖瀚呼延氏', 羊舌: '威远羊舌氏',
  // 勋贵（主场 xungui）→ 边境道为主、少量京畿
  杨: '定朔杨氏', 郭: '镇戎郭氏', 岳: '安朔岳氏', 狄: '怀朔狄氏', 曹: '靖瀚曹氏',
  赵: '京兆赵氏', 薛: '宣威薛氏', 高: '威远高氏', 徐: '元州徐氏', 张: '定朔张氏',
  秦: '镇戎秦氏', 胡: '临州胡氏', 朱: '安朔朱氏',
  // 清流（主场 qingliu）→ 内地道
  陈: '明澜陈氏', 周: '望州周氏', 韩: '云州韩氏', 叶: '淳州叶氏', 江: '怀川江氏',
  魏: '宁州魏氏', 范: '泰州范氏', 陆: '丰靖陆氏', 顾: '丰州顾氏', 苏: '绥州苏氏',
  林: '熙和林氏', 陶: '良州陶氏', 欧阳: '嵩州欧阳氏',
  // 豪强（主场 haoqiang）→ 内地为主、京畿边地各一
  吴: '明澜吴氏', 冯: '望州冯氏', 褚: '云州褚氏', 何: '京兆何氏', 孙: '定朔孙氏',
  // 宦官专属姓 → 门第未显
  刘: '刘氏',
};

/** 从各派系姓氏池汇总出"已知姓氏"，按长度降序以便优先匹配复姓 */
const ALL_SURNAMES: string[] = (() => {
  const set = new Set<string>();
  (Object.values(SURNAMES) as string[][]).forEach((pool) => pool.forEach((s) => set.add(s)));
  return Array.from(set).sort((a, b) => b.length - a.length);
})();

/** 从姓名提取姓氏（优先匹配复姓） */
export function extractSurname(name: string): string {
  for (const s of ALL_SURNAMES) {
    if (name.startsWith(s)) return s;
  }
  return name.slice(0, 1);
}

/**
 * 取某官父祖本姓（供恩荫折候选承袭与旧折校正，杜绝通用姓氏池随机抽姓）。
 * 优先取家族登记姓氏，其次从姓名提取（复姓优先）；纯写入、零 rng。
 */
export function patronSurname(state: GameState, patron: Official | undefined): string {
  if (!patron) return '';
  const clan = patron.clanId ? state.clans?.[patron.clanId] : undefined;
  if (clan?.surname) return clan.surname;
  return extractSurname(patron.name);
}

/** 家族显示名 */
function clanTitle(surname: string): string {
  return CLAN_TITLES[surname] ?? `${surname}氏`;
}

/** 父子同籍：子随父籍贯。 */
function syncHometown(heir: Official, elder: Official): void {
  if (elder.hometownDaoId) heir.hometownDaoId = elder.hometownDaoId;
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
 * 开局建族：按姓氏分组分配 clanId 与郡望，并为恩荫入仕者据实登记父祖链。
 * 其余血缘关系由运行时生育动态生长，不再在开局随机认父子或结对兄弟。
 */
export function buildClans(state: GameState, _rng?: SeededRng): void {
  const clans: Record<string, Clan> = {};

  // 1. 按姓氏分组，分配 clanId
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

  // 2. 恩荫入仕者据实登记父祖链
  Object.values(state.officials).forEach((off) => {
    if (off.faction === 'eunuch') return;
    const patron = off.patronOfficialId ? state.officials[off.patronOfficialId] : undefined;
    if (!patron) return;
    off.fatherId = patron.id;
    if (!patron.childrenIds) patron.childrenIds = [];
    if (!patron.childrenIds.includes(off.id)) patron.childrenIds.push(off.id);
    syncHometown(off, patron);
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
  // 仅直系亲缘（父/子/兄弟，据实 fatherId/childrenIds/siblingIds 链）纳入任免好感联动
  // 不再按全 clan.memberIds 扩散，避免动态生育扩张后牵连面过大；旧档无亲缘链则空转。
  const directIds = new Set<string>();
  if (official.fatherId) directIds.add(official.fatherId);
  (official.childrenIds ?? []).forEach((id) => directIds.add(id));
  (official.siblingIds ?? []).forEach((id) => directIds.add(id));
  directIds.delete(official.id);
  if (directIds.size === 0) return '';
  const delta = positive ? 2 : -2;
  const touched = new Set<FactionId>();
  let anyAlive = false;
  directIds.forEach((mid) => {
    const kin = state.officials[mid];
    if (!kin || kin.status === 'dead') return;
    anyAlive = true;
    // 直系亲属个人忠诚同向微动（幅度小于派系）
    kin.loyalty = positive ? Math.min(100, kin.loyalty + 1) : Math.max(0, kin.loyalty - 1);
    if (kin.faction !== excludeFaction && kin.faction !== 'eunuch') touched.add(kin.faction);
  });
  touched.forEach((fid) => {
    const f = state.factions[fid];
    if (f) f.favor = positive ? Math.min(100, f.favor + delta) : Math.max(0, f.favor + delta);
  });
  const clanName = official.clanId ? state.clans?.[official.clanId]?.name : undefined;
  return anyAlive ? (clanName ? `${clanName}直系` : '直系亲族') : '';
}

/**
 * 后族精确判定（替代旧「派系相同即后族」的过宽口径）。
 * 后族 = 册立时选定的后妃之父（ConsortClan.fatherOfficialId）及其同族成员（clanId 相同）。
 * 不构成同族的同派系官员、仅泛同姓者一律不算后族。
 * 旧档无 fatherOfficialId 时回退为「在世后妃的同姓近亲」不再可用——为避免误伤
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
 * 后族坐大压力（终局宗室维度专用）：
 * 只计在世后妃且有 fatherOfficialId 锚点的后族，按后族势力折算 0~3 的隐性扣分。
 * 不改继承玩法、不给玩家展示数值；旧档无父亲锚点一律视为 0。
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
 * 用于恩荫奏请入池、荫子补入候补名录等运行时新增官员的场景。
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
