/**
 * 赐婚海选系统
 * 流程：宗正寺对适龄皇女/皇妹下诏 → 海选各派系适龄未婚官员各一名 →
 * 下季呈报名单奏折 → 皇帝钦点其一 / 令再选 / 指定任意官员。
 * 原则：无论钦点、再选还是改指定，都不扣宗正寺卿与任何被推荐者的忠诚或好感
 *       唯赐婚成立时，其家族忠诚与派系好感上涨。
 */
import {
  FactionId,
  GameState, LadyCandidate, MarriageCandidate, MarriageSearch, Memorial, MemorialChoice, Official,
} from '../types/game';
import { FACTION_META } from '../data/staticData';
import { SeededRng } from './rng';
import { addChronicle } from './simulation';
import { displayOfficialLabel } from './officeLabel';
import { recordPersonageEvent } from './personageArchive';
import { getClanName } from './clanSystem';
import { collectLadyCandidates, isPrinceEligible, solemnizePrinceWedding } from './lineage';

/** 赐婚可参与的派系：皇权/清流/勋贵/世家/豪强（排除宦官） */
const MARRIAGE_FACTIONS: FactionId[] = ['imperial', 'qingliu', 'xungui', 'shijia', 'haoqiang'];

/**
 * 适龄未婚官员判定：18~40岁、非宦官、在世未在刑、未赐婚给皇室。
 * 游戏无独立配偶字段，hasHeir 只代表有子、84%为真，不能当婚否门槛
 * 故仅以"是否已尚皇女"作为硬排除，保证各派系都有候选可推。
 */
function isEligibleBachelor(state: GameState, off: Official): boolean {
  // 皇族至亲不得为驸马。皇子/皇弟本身在官员册中（如皇弟兼殿前司都指挥使）
  // 若仅按"派系+年龄+未婚"筛选，会被宗正寺海选为皇妹驸马，酿成近亲婚姻。
  // royalMemberId 是权威映射；off_royal_brother 为旧档兜底（与 royalPeerageSystem 一致）。
  if (off.royalMemberId || off.id === 'off_royal_brother') return false;
  if (off.faction === 'eunuch') return false;
  if (off.age < 18 || off.age > 30) return false;
  if (off.status === 'dead' || off.status === 'dismissed' || off.status === 'imprisoned' || off.status === 'exiled') return false;
  if (state.royals.some((r) => r.marriedOfficialId === off.id)) return false;
  return true;
}

/** 把官员转成候选条目 */
function toCandidate(state: GameState, off: Official): MarriageCandidate {
  const clanName = getClanName(state, off);
  return {
    officialId: off.id,
    name: off.name,
    faction: off.faction,
    officeLabel: displayOfficialLabel(state, off),
    age: off.age,
    admin: off.admin,
    military: off.military,
    prestige: off.prestige,
    familyNote: off.familyNote ?? (clanName ? `${clanName}子弟` : '出身寒微，门第未显'),
    clanName,
  };
}

/** 宗正寺海选：每个可参与派系各取一名适龄未婚官员 */
export function collectMarriageCandidates(state: GameState, rng: SeededRng): MarriageCandidate[] {
  const result: MarriageCandidate[] = [];
  const officials = Object.values(state.officials);
  MARRIAGE_FACTIONS.forEach((fid) => {
    const pool = officials.filter((o) => o.faction === fid && isEligibleBachelor(state, o));
    if (pool.length === 0) return;
    // 优先才貌（prestige + admin）较高者，加入少量随机
    pool.sort((a, b) => (b.prestige + b.admin + rng.int(0, 8)) - (a.prestige + a.admin + rng.int(0, 8)));
    result.push(toCandidate(state, pool[0]));
    // 少数派系再附一名备选（若人数足够），让名单更充实
    if (pool.length > 3 && rng.chance(0.5)) {
      const alt = pool[rng.int(1, Math.min(2, pool.length - 1))];
      if (alt && !result.some((c) => c.officialId === alt.id)) result.push(toCandidate(state, alt));
    }
  });
  return result;
}

/** 生成"名字→姓氏"显示用的派系标签（直接从 FACTION_META 取，避免类型占位） */
export function factionLabel(fid: FactionId): string {
  return FACTION_META[fid]?.name ?? '该派';
}

/**
 * 下诏海选：由 performRoyalAction('request_marriage', princessId) 调用。
 * 创建跨季 Search；不扣任何忠诚好感（皇命海选本无过）。
 */
export function orderMarriageSearch(
  prevState: GameState,
  princessId: string,
  rng: SeededRng,
): GameState {
  const state = prevState;
  const subject = state.royals.find((r) => r.id === princessId && r.alive);
  // 皇子与皇弟同走选妃海选，与宗正寺按钮及年二十自动提醒保持一致。
  const prince = isPrinceEligible(subject);
  const princess = subject && (
    (subject.relation === '皇女' || subject.relation === '皇妹') && subject.age >= 14
    && !subject.marriedFaction && !subject.marriedOfficialId && !subject.marriedFrontier
  );
  if (!subject || (!prince && !princess)) {
    state.toastMessage = '须为年满十四及笄未嫁的皇女皇妹赐婚，或为年满十六未婚的皇子皇弟选妃。';
    return state;
  }
  if ((state.marriageSearches ?? []).some((s) => s.princessId === princessId && s.status !== 'closed')) {
    state.toastMessage = `${subject.name}的婚事海选已在进行中，静候宗正寺回报。`;
    return state;
  }
  if (!state.marriageSearches) state.marriageSearches = [];
  state.marriageSearches.push({
    id: `marriage_search_${state.turn}_${princessId}`,
    princessId,
    princessName: subject.name,
    startedTurn: state.turn,
    dueTurn: state.turn + 1,
    status: 'in_progress',
    candidates: [],
    subjectType: prince ? 'prince' : 'princess',
  });
  const actionText = prince ? `为${subject.name}选妃` : `为${subject.name}赐婚`;
  addChronicle(state, '宗室', `帝命宗正寺遍择天下适龄良士，${actionText}，下季具名以闻。`);
  state.toastMessage = `已命宗正寺海选，下季呈报${subject.name}${prince ? '选妃' : '赐婚'}名册。`;
  return state;
}

/** 下季到期：把 Search 标记为 reported，生成候选名单奏折（由 advanceSeason 调用） */
export function reportMarriageSearches(state: GameState, rng: SeededRng): void {
  if (!state.marriageSearches) return;
  state.marriageSearches.forEach((search) => {
    if (search.status !== 'in_progress' || search.dueTurn > state.turn) return;
    const isPrince = search.subjectType === 'prince';
    // 报册前复核当事宗室仍在世且仍未婚配；已故或已另行婚配者，此海选作罢，不再呈名册
    const subject = state.royals.find((r) => r.id === search.princessId);
    const subjectStillEligible = Boolean(subject && subject.alive &&
      (isPrince
        ? isPrinceEligible(subject)
        : subject.age >= 14 && !subject.marriedFaction && !subject.marriedOfficialId && !subject.marriedFrontier));
    if (!subjectStillEligible) {
      search.status = 'closed';
      return;
    }
    const ladies: LadyCandidate[] = isPrince ? collectLadyCandidates(state, rng) : [];
    search.ladyCandidates = ladies;
    search.candidates = isPrince ? [] : collectMarriageCandidates(state, rng);
    search.status = 'reported';

    const zzq = state.centralOffices.zongzheng_qing?.holderId
      ? state.officials[state.centralOffices.zongzheng_qing.holderId]
      : null;
    const senderName = zzq?.name ?? '宗正寺卿';
    const choices: MemorialChoice[] = isPrince
      ? ladies.map((c, i) => ({
          id: `wed_${i}`,
          label: `纳${c.name}为妃（${FACTION_META[c.faction].name}）`,
          hint: `${c.age}岁 · ${c.familyNote}`,
        }))
      : search.candidates.map((c) => ({
          id: `marry_${c.officialId}`,
          label: `赐婚${c.name}（${FACTION_META[c.faction].name}）`,
          hint: `${c.age}岁 · ${c.officeLabel} · ${c.familyNote}`,
        }));
    choices.push({ id: 'marriage_rechoose', label: '皆不满意，令宗正寺再选', hint: '下季重具名册，不损宗正寺卿与候选人' });
    if (!isPrince) choices.push({ id: 'marriage_nomination', label: '指定在册官员', hint: '从下方下拉中任选一名适龄未婚官员赐婚' });

    const lines = isPrince
      ? ladies.map((c, i) => `${i + 1}. ${c.name}（${FACTION_META[c.faction].name}），${c.age}岁，${c.familyNote}`).join('；')
      : search.candidates.map((c, i) => `${i + 1}. ${c.name}（${FACTION_META[c.faction].name}），${c.age}岁，${c.officeLabel}，${c.familyNote}`).join('；');
    const verb = isPrince ? '选妃名册' : '赐婚名册';
    const mem: Memorial = {
      id: `marriage_mem_${search.id}`,
      turn: state.turn,
      kind: 'marriage_shortlist',
      title: `宗正寺呈${search.princessName}${verb}`,
      senderName,
      senderOffice: '宗正寺卿',
      senderFaction: zzq?.faction ?? 'shijia',
      senderId: zzq?.id,
      body: `臣${senderName}奉诏遍择，谨具${search.princessName}${verb}：${lines}。伏乞陛下钦点其一，或令臣再选。`,
      resolved: false,
      choices,
      marriagePrincessId: search.princessId,
      marriagePrincessName: search.princessName,
      marriageCandidates: search.candidates,
      marriageSearchId: search.id,
      marriageSubjectType: isPrince ? 'prince' : 'princess',
      marriageLadyCandidates: ladies,
    };
    state.memorials.unshift(mem);
    addChronicle(state, '宗室', `宗正寺卿${senderName}呈上${search.princessName}赐婚名册，候御前钦定。`);
  });
}

/**
 * 执行赐婚成立：写 marriedOfficialId/marriedFaction，涨家族忠诚与派系好感，记档案/编年。
 * 被钦点者本人忠诚 +8；其余落选者、宗正寺卿均不扣（无负面）。
 */
export function solemnizeMarriage(
  state: GameState,
  princessId: string,
  officialId: string,
  rng: SeededRng,
): boolean {
  const princess = state.royals.find((r) => r.id === princessId && r.alive && (r.relation === '皇女' || r.relation === '皇妹'));
  const groom = state.officials[officialId];
  if (!princess || !groom || princess.marriedFaction || princess.marriedOfficialId || princess.marriedFrontier) return false;
  // 再校验新郎资格（指定通道可能选到不合资格者）
  if (!isEligibleBachelor(state, groom)) return false;

  princess.marriedOfficialId = groom.id;
  princess.marriedFaction = groom.faction;
  princess.spouseId = groom.id;
  princess.spouseName = groom.name;
  princess.spouseSurname = groom.name.slice(0, 1);
  groom.loyalty = Math.min(100, groom.loyalty + 8);
  // 家族忠诚：同族在朝官员忠诚小幅上涨
  if (groom.clanId) {
    (state.clans?.[groom.clanId]?.memberIds ?? []).forEach((mid) => {
      const m = state.officials[mid];
      if (m && m.id !== groom.id) m.loyalty = Math.min(100, m.loyalty + 2);
    });
  }
  // 派系好感上涨
  state.factions[groom.faction].favor = Math.min(100, state.factions[groom.faction].favor + 12);
  addChronicle(state, '宗室', `帝赐婚${princess.name}于${groom.name}（${FACTION_META[groom.faction].name}），两家同沐恩眷。`);
  recordPersonageEvent(state, princess.id, `奉诏赐婚，下嫁${groom.name}（${FACTION_META[groom.faction].name}），两家荣显。`, '婚配');
  state.toastMessage = `已赐婚${princess.name}于${groom.name}，其家族忠诚与${FACTION_META[groom.faction].name}好感上涨。`;
  return true;
}

/** 驳回再选：关闭当前 Search，下季重开一轮；不扣任何忠诚好感 */
export function rechooseMarriage(state: GameState, searchId: string | undefined): void {
  const search = state.marriageSearches?.find((s) => s.id === searchId);
  if (!search) return;
  search.status = 'closed';
  state.marriageSearches?.push({
    id: `marriage_search_re_${state.turn}_${search.princessId}`,
    princessId: search.princessId,
    princessName: search.princessName,
    startedTurn: state.turn,
    dueTurn: state.turn + 1,
    status: 'in_progress',
    candidates: [],
    subjectType: search.subjectType,
  });
  addChronicle(state, '宗室', `帝于${search.princessName}赐婚名册中皆不惬意，命宗正寺另择良士再奏。`);
  state.toastMessage = `已令宗正寺再选，下季重具${search.princessName}名册。`;
}

/** 指定通道可选名单：所有适龄未婚在册官员 */
export function getNominatableOfficials(state: GameState): { id: string; name: string; label: string }[] {
  return Object.values(state.officials)
    .filter((o) => isEligibleBachelor(state, o))
    .map((o) => ({ id: o.id, name: o.name, label: `${o.name}（${FACTION_META[o.faction].name}·${o.age}岁·${o.officeLabel}）` }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh'));
}

/** 关闭某赐婚 Search（钦点或指定成功后调用） */
export function closeMarriageSearch(state: GameState, searchId: string | undefined): void {
  const search = state.marriageSearches?.find((s) => s.id === searchId);
  if (search) search.status = 'closed';
}
