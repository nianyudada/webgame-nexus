/**
 * 宗室谱牒系统（2026-11-21）
 *  - 谱牒树：先帝（虚拟根，用议谥结果命名）→ 今上/皇弟/皇妹 → 各支子嗣；
 *  - 皇弟选妃：宗正寺按派系推举世家女眷，复用赐婚跨季奏章流程；
 *  - 皇弟/皇妹（赐婚非和亲）及公主所出：皇弟子嗣入玉牒（远支宗室），
 *    公主所出属外戚，随驸马姓另册，不入谱牒树；
 *  - 宗室力量：成年在世远支宗室计入终局"宗室"维度。
 * 用词提示：本游戏背景为唐宋，配偶称"驸马"（不用清代"额驸"）。
 */
import {
  FactionId, GameState, LadyCandidate, Memorial, RoyalMember,
} from '../types/game';
import { FACTION_META, GIVEN_NAMES } from '../data/staticData';
import { SeededRng } from './rng';
import { addChronicle } from './simulation';
import { recordPersonageEvent } from './personageArchive';
import { generateBranchRoyalName } from './royalNaming';
import { collectAllUsedNames, generateExternalName } from './namePool';
import { CLAN_KIN_PORTRAITS, CONSORT_KIN_PORTRAITS, pickPortraitDistinct } from '../data/portraits';

const WEDDING_FACTIONS: FactionId[] = ['imperial', 'qingliu', 'xungui', 'shijia', 'haoqiang'];

/** 男性宗支/外戚取专属立绘池并避开同组已用；女性不任官、无实际作用，不分配立绘。独立于主 RNG。 */
function kinBirthPortrait(state: GameState, relation: '远支宗室' | '外戚', gender: '男' | '女'): string | undefined {
  if (gender !== '男') return undefined;
  const pool = relation === '远支宗室' ? CLAN_KIN_PORTRAITS : CONSORT_KIN_PORTRAITS;
  const used = relation === '远支宗室'
    ? (state.royals ?? []).filter((r) => r.relation === '远支宗室' && r.portrait).map((r) => r.portrait as string)
    : (state.externalRelatives ?? []).filter((r) => r.portrait).map((r) => r.portrait as string);
  return pickPortraitDistinct(pool, used);
}

/** 先帝虚拟根标题：议谥后显示"先帝（庙号+谥号皇帝）"，未议谥显示占位 */
export function getPredecessorRootLabel(state: GameState): string {
  const temple = state.emperor.predecessorTemple;
  const posthumous = state.emperor.predecessorPosthumous;
  if (temple && posthumous) return `先帝（${temple}${posthumous}皇帝）`;
  if (posthumous) return `先帝（${posthumous}皇帝）`;
  return '先帝（谥议未定）';
}

/** 宗正寺按派系推举适龄世家女眷（每派系一名） */
export function collectLadyCandidates(state: GameState, rng: SeededRng): LadyCandidate[] {
  const surnames = GIVEN_NAMES.consortSurnames ?? ['崔', '王', '萧', '谢', '裴', '卢', '郑', '柳'];
  const given = GIVEN_NAMES.royalFemale;
  const result: LadyCandidate[] = [];
  WEDDING_FACTIONS.forEach((fid, i) => {
    const surname = surnames[(i + rng.int(0, surnames.length - 1)) % surnames.length];
    const nameChar = rng.pick(given);
    result.push({
      id: `lady_${state.turn}_${fid}_${rng.int(100, 999)}`,
      name: `${surname}${nameChar}`,
      surname,
      faction: fid,
      age: rng.int(16, 18),
      talent: rng.int(52, 88),
      familyNote: `${FACTION_META[fid].name}门第 · ${surname}氏`,
    });
  });
  return result;
}

/** 皇子/皇弟是否可再选妃（在世、未婚、16岁以上）。2026-12-05：皇子纳入，修宗正寺按钮断链。 */
export function isPrinceEligible(prince: RoyalMember | undefined): boolean {
  return Boolean(
    prince && prince.alive &&
      (prince.relation === '皇弟' || prince.relation === '皇子') &&
      prince.age >= 16 && !prince.spouseId && !prince.spouseName
  );
}

/**
 * 皇弟选妃成立：写配偶姓名/姓氏，涨女眷派系好感，记编年与档案。
 * 无负面（与赐婚钦点一致）。
 */
export function solemnizePrinceWedding(
  state: GameState,
  princeId: string,
  lady: LadyCandidate,
): boolean {
  const prince = state.royals.find((r) => r.id === princeId);
  if (!isPrinceEligible(prince)) return false;
  prince!.spouseName = lady.name;
  prince!.spouseSurname = lady.surname;
  if (!prince!.surname) prince!.surname = state.emperor.surname;
  state.factions[lady.faction].favor = Math.min(100, state.factions[lady.faction].favor + 10);
  addChronicle(state, '宗室', `帝为${prince!.name}赐婚${lady.name}（${FACTION_META[lady.faction].name}），宗室枝蔓再添一支。`, true);
  recordPersonageEvent(state, prince!.id, `奉诏娶妃${lady.name}（${FACTION_META[lady.faction].name}），宗支自立。`, '婚配');
  state.toastMessage = `已为${prince!.name}赐婚${lady.name}，${FACTION_META[lady.faction].name}好感上涨；来年或有子嗣入玉牒。`;
  return true;
}

/**
 * 年度婚事提醒：皇弟/皇子年满二十仍未婚，由宗正寺卿上奏请选妃；
 * 宗正寺卿缺额则由礼部尚书上奏。玩家准奏后走与主动选妃完全相同的海选流程。
 * 每人只上奏一次；未准不算逾期惩罚，仅记编年。
 */
export function generateWeddingRequests(state: GameState): void {
  const candidates = state.royals.filter(
    (r) => r.alive && (r.relation === '皇弟' || r.relation === '皇子')
      && r.age >= 20 && !r.spouseId && !r.spouseName
      && r.title !== '皇太子' && !r.isCrownPrince,
  );
  if (candidates.length === 0) return;
  const prompted = state.weddingPromptedIds ?? (state.weddingPromptedIds = []);
  // 与大朝会述职、登基折同口径：holderId 存在但人已非在任，一律按缺员交给副职代署。
  const activeHolder = (officeId: 'zongzheng_qing' | 'libu_rites') => {
    const id = state.centralOffices[officeId]?.holderId;
    const off = id ? state.officials[id] : undefined;
    return off && off.status === 'active' ? off : undefined;
  };
  const zzqHolder = activeHolder('zongzheng_qing');
  const libuHolder = activeHolder('libu_rites');
  const sender = zzqHolder ?? libuHolder;
  // 缺额兜底不再写「某堂官（署理）」：寺卿缺员用少卿，尚书缺员用侍郎，姓名与官衔同串以便渲染去重。
  const senderName = sender?.name ?? (zzqHolder ? '宗正寺少卿（代署）' : '礼部侍郎（代署）');
  const senderOffice = sender ? (zzqHolder ? '宗正寺卿' : '礼部尚书') : '礼部侍郎（代署）';

  candidates.forEach((r) => {
    if (prompted.includes(r.id)) return;
    // 已在进行选妃海选则不再提醒
    if ((state.marriageSearches ?? []).some((s) => s.princessId === r.id && s.status !== 'closed')) {
      prompted.push(r.id);
      return;
    }
    prompted.push(r.id);
    const mem: Memorial = {
      id: `wedding_request_${r.id}_${state.turn}`,
      turn: state.turn,
      kind: 'wedding_request',
      title: `${senderOffice}奏请为${r.name}选妃`,
      senderName,
      senderOffice,
      senderFaction: sender?.faction ?? 'shijia',
      senderId: sender?.id,
      body: `臣${senderName}奏：${r.name}年已二十，尚未婚配。宗室枝系宜早立家室，以固国本。伏乞陛下下诏，命臣遍择世家良女，择日纳妃。`,
      resolved: false,
      choices: [
        { id: 'wedding_approve', label: '准奏，命宗正寺海选', hint: '下季呈报名册，由陛下钦定' },
        { id: 'wedding_decline', label: '暂缓选妃', hint: '来年不再重复上奏' },
      ],
      marriagePrincessId: r.id,
      marriagePrincessName: r.name,
      marriageSubjectType: 'prince',
    };
    state.memorials.unshift(mem);
    addChronicle(state, '宗室', `${senderName}奏请为${r.name}选妃，候御前裁决。`);
  });
}

/**
 * 年度宗支生育：皇弟娶妃后诞育子女（远支宗室，国姓，入玉牒）；
 * 赐婚公主（非和亲）诞育子女（外戚，随驸马姓，入另册）。
 * 每年一胎上限，概率随年龄递减。
 */
export function advanceLineageBirths(state: GameState, rng: SeededRng): void {
  const emperorSurname = state.emperor.surname;

  // 皇弟/封王皇子一支：王妃在室、年满 18 岁，约 1/3 概率得子（入玉牒远支）
  state.royals.forEach((r) => {
    if ((r.relation !== '皇弟' && r.relation !== '皇子') || !r.alive || !r.spouseName) return;
    if (r.age < 18 || r.age > 45) return;
    if (!rng.chance(0.34)) return;
    const isBoy = rng.chance(0.5);
    // 远支宗室亦为国姓：宗正寺按字辈随机取名，对玉牒全局去重，不留"某/氏"占位
    const branchName = generateBranchRoyalName(state, rng, isBoy);
    const child: RoyalMember = {
      id: `royal_branch_${state.turn}_${rng.int(100, 999)}`,
      name: branchName,
      relation: '远支宗室',
      gender: isBoy ? '男' : '女',
      age: 0,
      health: rng.int(65, 92),
      talent: rng.int(45, 85),
      title: isBoy ? '宗室子' : '宗室女',
      isCrownPrince: false,
      childrenCount: 0,
      alive: true,
      parentId: r.id,
      surname: emperorSurname,
      spouseSurname: r.spouseSurname,
      birthTurn: state.turn,
      portrait: kinBirthPortrait(state, '远支宗室', isBoy ? '男' : '女'),
    };
    state.royals.push(child);
    r.childrenCount = (r.childrenCount ?? 0) + 1;
    addChronicle(state, '宗室', `${r.name}之妃${r.spouseName}诞育${isBoy ? '一子' : '一女'}，宗正寺命名${branchName}，入玉牒远支。`, true);
    recordPersonageEvent(state, r.id, `${r.spouseName}诞育${isBoy ? '子' : '女'}，名${branchName}，宗支绵延。`, '诞育');
    recordPersonageEvent(state, child.id, `宗正寺按字辈赐名${branchName}，为${r.name}所出远支宗室。`, '赐名');
    addChronicle(state, '宗室', `${r.name}得${isBoy ? '子' : '女'}，宗室枝系渐盛。`);
  });

  // 赐婚公主一支：仅 marriedOfficialId（赐婚驸马）有效，和亲（只记 marriedFaction）不生
  const marriedPrincesses = state.royals.filter(
    (r) => (r.relation === '皇女' || r.relation === '皇妹') && r.alive && r.marriedOfficialId && r.age >= 16 && r.age <= 40,
  );
  marriedPrincesses.forEach((p) => {
    if (!rng.chance(0.3)) return;
    const groom = state.officials[p.marriedOfficialId!];
    if (!groom) return;
    const isBoy = rng.chance(0.5);
    // 外戚随驸马姓；驸马姓氏从其姓名首字提取（单姓为主，复姓兜底取首字）
    const surname = p.spouseSurname ?? groom.name.slice(0, 1);
    // 2026-12-04：外戚出生即真名，随父姓、男女分池，全局去重。
    const externalName = generateExternalName(rng, surname, isBoy, collectAllUsedNames(state));
    const child: RoyalMember = {
      id: `external_${state.turn}_${rng.int(100, 999)}`,
      name: externalName,
      relation: '外戚',
      gender: isBoy ? '男' : '女',
      age: 0,
      health: rng.int(65, 92),
      talent: rng.int(45, 85),
      title: '外戚',
      isCrownPrince: false,
      childrenCount: 0,
      alive: true,
      parentId: p.id,
      parentName: p.name,
      spouseId: groom.id,
      spouseName: groom.name,
      surname,
      birthTurn: state.turn,
      isExternal: true,
      portrait: kinBirthPortrait(state, '外戚', isBoy ? '男' : '女'),
    };
    if (!state.externalRelatives) state.externalRelatives = [];
    state.externalRelatives.push(child);
    p.childrenCount = (p.childrenCount ?? 0) + 1;
    addChronicle(state, '宗室', `${p.name}与驸马${groom.name}诞育${isBoy ? '一子' : '一女'}，随${surname}姓，另入外戚册。`, true);
    recordPersonageEvent(state, p.id, `与驸马${groom.name}诞育${isBoy ? '子' : '女'}，随${surname}姓，属外戚。`, '诞育');
  });

  // v0.34：成年男性远支宗室后台添丁入玉牒（不设妻子、参照玩家生育窗口），
  // 天然接续 runDynasticKinExam 宗支应试链。独立派生 RNG，原有皇弟/皇子/公主段主 rng 调用零变动。
  const branchMen = state.royals
    .filter((r) => r.relation === '远支宗室' && r.gender === '男' && r.alive && r.age >= 22 && r.age <= 50)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (branchMen.length > 0 && (state.royals ?? []).filter((r) => r.relation === '远支宗室' && r.alive).length < 80) {
    const br = new SeededRng((state.rngSeed + state.turn * 7919 + 550123) | 0);
    branchMen.forEach((r) => {
      // 6 季冷却 + 概率随年龄递减 + 同一父至多 4 子
      const kids = state.royals.filter((c) => c.parentId === r.id);
      if (kids.length >= 4) return;
      const lastTurn = kids.reduce((m, c) => Math.max(m, c.birthTurn ?? -999), -999);
      if (state.turn - lastTurn < 6) return;
      const chance = r.age < 30 ? 0.34 : r.age < 38 ? 0.26 : r.age < 45 ? 0.16 : 0.06;
      if (!br.chance(chance)) return;
      const isBoy = br.chance(0.52);
      const branchName = generateBranchRoyalName(state, br, isBoy);
      const child: RoyalMember = {
        id: `royal_branch_${state.turn}_${r.id}_${br.int(100, 999)}`,
        name: branchName,
        relation: '远支宗室',
        gender: isBoy ? '男' : '女',
        age: 0,
        health: br.int(65, 92),
        talent: br.int(45, 85),
        title: isBoy ? '宗室子' : '宗室女',
        isCrownPrince: false,
        childrenCount: 0,
        alive: true,
        parentId: r.id,
        parentName: r.name,
        surname: emperorSurname,
        birthTurn: state.turn,
        portrait: kinBirthPortrait(state, '远支宗室', isBoy ? '男' : '女'),
      };
      state.royals.push(child);
      r.childrenCount = (r.childrenCount ?? 0) + 1;
      recordPersonageEvent(state, r.id, `添丁${isBoy ? '一子' : '一女'}，宗正寺命名${branchName}，入玉牒远支。`, '诞育');
      recordPersonageEvent(state, child.id, `宗正寺按字辈赐名${branchName}，为${r.name}所出远支宗室。`, '赐名');
    });
  }
}

/** 宗室力量：成年在世远支宗室人数（计入终局宗室维度） */
export function getRoyalClanStrength(state: GameState): number {
  return state.royals.filter((r) => r.relation === '远支宗室' && r.alive && r.age >= 16).length;
}
