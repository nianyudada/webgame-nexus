// ===== 官员上下级/同僚关系映射=====
// 供召见问答"问上官/同僚/下属"使用：按用户逐条确认的官制推导真实对象。
//
// 【内廷与特例——不走外廷映射】
// 宦官：属内廷，常驻紫宸殿，互不统属、皆为同级，无上下级；监军督公定期密折另见密折系统。
// 提举皇城司：独属皇权，不入官员序列，不朝会、不单独召见，常驻皇城司（存 intelligence.chiefId）。
// 观风参议：豪强列席廷议，仅具三级品级、无实权、无上下级；不入召见列表与上下级映射。
// 三公（太尉/司徒/司空）：一级荣誉虚衔，与二级无上下级，唯同列相见。
//
// 【外廷两系六级】同级同品；一至四级在京可廷议，五、六级为地方官、回京述职不廷议。
// 品级编号（含半级）：一级三公；二级 侍中/尚书令/中书令、枢密使；二级半 同知枢密院事、殿前司都指挥使
// 三级 六部尚书/翰林学士/御史中丞/宗正寺卿/司农寺卿/观风参议(标级)
// 四级 安抚/观察/监察御史(文)、经略/防御(武)、提举皇城司(秩同正三品不上外朝)；四级半 转运使
// 五级 知府/知州/按察御史(文)、钤辖/都监/知军(武)、宦官四职(标级不上外朝)
//        六级 知县(文)、县尉/寨主/堡监押(武)。
//  经略/防御/安抚/观察为例外：四级而驻地方，述职当季可廷议；京畿观察/防御常驻可廷议、不述职。
//  关系映射按语义层 level 为主，数字 rank 仅用于区分中央二/三级，避免编号平移后错乱。
// 文系：二级 侍中/尚书令/中书令（无上级）
// 三级 六部尚书(→尚书令)、翰林学士(→侍中)、御史中丞(→中书令)、宗正寺卿(无上级，直隶皇室)
// 四级 各道观察/安抚(→尚书令)、监察御史(行政直属中丞)
//        五级 知府/知州(→本道观察/安抚)；六级 知县(→本府知州/知府)。
// 武系：二级 枢密使；二级半 同知(文臣佐枢、无行政上级)
// 二级半 殿前司都指挥使(直属皇帝)；四级 各道经略/防御(双上级：枢密使主令+同知副署)
//        五级 钤辖/都监/知军(→本道经略/防御)；六级 县尉/寨主/堡监押(军下→知军，府州下→钤辖/都监)。
//  同僚：中央同品级互为同级；地方只在本辖区内文武互为同级，不跨辖区。
//  知军特例：军无同级文官，改报同道五级武官（钤辖/都监/知军）1-2 人。
import { FactionId, GameState, Official } from '../types/game';

export type RelationKind = 'superior' | 'peer' | 'subordinate';
export interface RelationTarget {
  officialId?: string;
  name: string;
  label: string;       // 对方官职名
  faction?: FactionId;
  /** 是否文官（用于措辞） */
  civil: boolean;
}

/** 供紫宸殿召见列表使用的层级判定（保留原 level 语义，新增特例层级供剔除） */
export type Level = 'central' | 'eunuch' | 'dao' | 'prefecture' | 'county' | 'observer' | 'sangong' | 'huangchengsi' | 'censor';
export type Line = 'civil' | 'military';
type Sphere = 'inner' | 'huangcheng' | 'observer' | 'sangong' | 'outer' | 'censor';
/** 一级~六级（半级以 rankOrder 表达，rank 取相邻整数） */
type Rank = 1 | 2 | 3 | 4 | 5 | 6;

interface OfficeInfo {
  sphere: Sphere;
  level: Level;
  rank: Rank;
  /** 同品内官序：同知 2.5、转运使 4.5 */
  rankOrder?: number;
  line: Line;
  daoId?: string;
  prefId?: string;
  countyId?: string;
  /** 该道/府/军专属标记：identifies 知军所在军（type=军，无同级文官） */
  isJun?: boolean;
  /** 户部差遣驻道办事的转运使 */
  isTransport?: boolean;
}

/** 内廷宦官官职：属内廷，不属于中央官，也不参与地方三级体系 */
const EUNUCH_OFFICE_IDS = new Set([
  'bingbi_taijian', 'jianjun_dugong', 'suwei_taijian', 'xuncha_zhongshi',
]);
/** 二级中央官 */
const RANK2_CIVIL = new Set(['shangshuling', 'zhongshuling', 'shizhong']);
const RANK2_MIL = new Set(['shumishi']);
/** 二级半：同知枢密院事（文臣佐枢，无行政上级） */
const RANK2_HALF = new Set(['shumi_fushi']);
/** 三级中央文官与其直属上级 */
const RANK3_CIVIL_SUPERIOR: Record<string, string> = {
  libu_personnel: 'shangshuling', hubu: 'shangshuling', libu_rites: 'shangshuling',
  bingbu: 'shangshuling', xingbu: 'shangshuling', gongbu: 'shangshuling',
  dali_qing: 'shangshuling', // 大理寺卿：三品文官，名义统于尚书令，刑名覆核与刑部尚书分司
  hanlin_xueshi: 'shizhong', yushi_zhongcheng: 'zhongshuling',
  dasinong_qing: 'shangshuling', // 司农寺卿名义统于尚书令，财赋事务咨户部尚书主议
  // 宗正寺卿无上级（直隶皇室），故不列入此表
};
const RANK3_CIVIL_IDS = new Set([...Object.keys(RANK3_CIVIL_SUPERIOR), 'zongzheng_qing']);
/** 一级虚衔 */
const SANGONG_TITLES = new Set(['太尉', '司徒', '司空']);

function toTarget(t: RelationTarget | undefined): RelationTarget[] { return t ? [t] : []; }

function holderName(state: GameState, officeId: string | null | undefined): RelationTarget | undefined {
  if (!officeId) return undefined;
  const holderId = state.localOffices[officeId]?.holderId ?? state.centralOffices[officeId as keyof typeof state.centralOffices]?.holderId;
  const off = holderId ? state.officials[holderId] : undefined;
  if (!off) return undefined;
  return { officialId: off.id, name: off.name, label: off.officeLabel, faction: off.faction, civil: !off.military || off.military < 55 };
}

function officialFromId(state: GameState, id: string | null | undefined): RelationTarget | undefined {
  if (!id) return undefined;
  const off = state.officials[id];
  if (!off) return undefined;
  return { officialId: off.id, name: off.name, label: off.officeLabel, faction: off.faction, civil: (off.military ?? 0) < 55 };
}

/** 县级官（知县/寨主/堡监押）不在 officials 字典，按姓名/存档 id 反查其 county */
function countyTarget(state: GameState, countyId: string): RelationTarget | undefined {
  const c = state.counties[countyId];
  if (!c) return undefined;
  const id = c.magistrateOfficialId || c.magistrateId;
  if (!id || !c.magistrateName) return undefined;
  const off = state.officials[id];
  const title = c.type === '寨' ? '寨主' : c.type === '堡' ? '堡监押' : '知县';
  return {
    officialId: off?.id,
    name: c.magistrateName,
    label: `${c.name}${title}`,
    faction: off?.faction ?? (c.type === '寨' || c.type === '堡' ? 'xungui' : c.magistrateFaction),
    civil: c.type === '县',
  };
}

/** 县尉（县级武官，平铺字段，不在 officials 字典）作为"被问及的同僚"目标 */
function marshalTarget(state: GameState, countyId: string): RelationTarget | undefined {
  const c = state.counties[countyId];
  if (!c || c.type !== '县' || !c.marshalName) return undefined;
  const off = c.marshalId ? state.officials[c.marshalId] : undefined;
  return {
    officialId: off?.id,
    name: c.marshalName,
    label: `${c.name}县尉`,
    faction: off?.faction ?? c.marshalFaction ?? undefined,
    civil: false,
  };
}

function findCountyByOfficial(state: GameState, off: Official) {
  return Object.values(state.counties).find((c) =>
    (c.magistrateOfficialId && c.magistrateOfficialId === off.id) ||
    (c.magistrateId && c.magistrateId === off.id) ||
    (c.magistrateName && c.magistrateName === off.name) ||
    // 县尉实体化：县尉按 id/姓名反查本县，供上下级与辖区判定
    (c.marshalOfficialId && c.marshalOfficialId === off.id) ||
    (c.marshalId && c.marshalId === off.id) ||
    (c.marshalName && c.marshalName === off.name)
  );
}

/** 判定官员所属体系、品级、文武线、辖区 */
function classify(off: Official, state: GameState): OfficeInfo {
  const oid = off.officeId ?? '';

  // 提举皇城司：秩同正三品、仍不上外朝（通常不在 officials 字典，此处兜底）
  if (oid === 'chenghuangsi') return { sphere: 'huangcheng', level: 'huangchengsi', rank: 3, line: 'military' };
  // 职位优先于个人出身：殿前司都指挥使为从二品武官、直属皇帝，不因暂署者宦官身份而降等
  if (oid === 'dianqiansi') return { sphere: 'outer', level: 'central', rank: 2, rankOrder: 2.5, line: 'military' };
  // 宦官四职：标五级、属内廷不上外朝
  if (EUNUCH_OFFICE_IDS.has(oid) || off.faction === 'eunuch') return { sphere: 'inner', level: 'eunuch', rank: 5, line: 'civil' };
  // 观风参议：标三级、列席廷议、无上下级
  if (oid.startsWith('guanfeng')) return { sphere: 'observer', level: 'observer', rank: 3, line: 'civil' };
  // 三公虚衔：荣誉一级
  const isSangong = !!off.honoraryTitle && SANGONG_TITLES.has(off.honoraryTitle)
    || (state.sangong ?? []).some((r) => r.officialId === off.id && !r.restoredTurn);
  if (isSangong) return { sphere: 'sangong', level: 'sangong', rank: 1, line: off.military >= 55 ? 'military' : 'civil' };

  // 道级：dao:<daoId>:civil | defense | expedition | censor | transport
  const daoMatch = oid.match(/^dao:([^:]+):(.+)$/);
  if (daoMatch) {
    const daoId = daoMatch[1];
    const role = daoMatch[2];
    const mil = /defense|expedition/.test(role);
    if (role === 'transport') {
      // 转运使隶属户部、驻道办事：四级半，低于观察/安抚(四级)、高于府州(五级)。
      return {
        sphere: 'outer', level: 'dao', rank: 4, rankOrder: 4.5, line: 'civil', daoId, isTransport: true,
      };
    }
    if (role === 'censor') {
      // 监察御史：四级文官，行政直属御史中丞；对本道官只有监察/弹劾权，非行政统属。
      return { sphere: 'censor', level: 'censor', rank: 4, line: 'civil', daoId };
    }
    return { sphere: 'outer', level: 'dao', rank: 4, line: mil ? 'military' : 'civil', daoId };
  }
  // 府/州/军级：pf:<pfId>:gov | mil | censor
  const pfMatch = oid.match(/^pf:([^:]+):(.+)$/);
  if (pfMatch) {
    const prefId = pfMatch[1];
    const mil = /mil/.test(pfMatch[2]);
    const pf = state.prefectures[prefId];
    if (pfMatch[2] === 'censor') {
      // 按察御史：正五品州府军级监察官，监察本府州军文武主官与下属县寨堡官；
      // 行政直属本道监察御史，对本辖区官只有监察/弹劾权，非行政统属。
      return { sphere: 'censor', level: 'prefecture', rank: 5, line: 'civil', prefId, daoId: pf?.daoId };
    }
    return {
      sphere: 'outer', level: 'prefecture', rank: 5, line: mil ? 'military' : 'civil',
      prefId, daoId: pf?.daoId, isJun: mil && pf?.type === '军',
    };
  }
  // 县级：county:<type> 代理对象，或按姓名反查真实 county
  if (oid.startsWith('county:')) {
    const c = findCountyByOfficial(state, off);
    const rawType = oid.split(':')[1];
    // 实体化后 officeId 为 county:${countyId}，split 所得是县ID而非"县/寨/堡"。
    // 用 countyRole/平铺字段判定文武线：县尉与寨堡主为武，知县为文。
    const isMarshal = off.countyRole === 'marshal'
      || !!c && ((c.marshalOfficialId && c.marshalOfficialId === off.id) || (c.marshalId && c.marshalId === off.id) || (c.marshalName && c.marshalName === off.name));
    const knownType = rawType === '县' || rawType === '寨' || rawType === '堡' ? rawType : c?.type || '县';
    const line: 'civil' | 'military' = isMarshal || knownType === '寨' || knownType === '堡' ? 'military' : 'civil';
    return {
      sphere: 'outer', level: 'county', rank: 6, line,
      daoId: c?.daoId, prefId: c?.prefectureId, countyId: c?.id,
    };
  }
  const county = findCountyByOfficial(state, off);
  if (county) {
    return {
      sphere: 'outer', level: 'county', rank: 6, line: county.type === '县' ? 'civil' : 'military',
      daoId: county.daoId, prefId: county.prefectureId, countyId: county.id,
    };
  }

  // 中央官：按 id 定品级与文武线
  if (RANK2_CIVIL.has(oid)) return { sphere: 'outer', level: 'central', rank: 2, line: 'civil' };
  if (RANK2_HALF.has(oid)) return { sphere: 'outer', level: 'central', rank: 2, rankOrder: 2.5, line: 'civil' };
  if (RANK2_MIL.has(oid)) return { sphere: 'outer', level: 'central', rank: 2, line: 'military' };
  if (RANK3_CIVIL_IDS.has(oid)) return { sphere: 'outer', level: 'central', rank: 3, line: 'civil' };
  // 兜底：未知中央官按武略分线、三级
  return { sphere: 'outer', level: 'central', rank: 3, line: off.military >= 55 ? 'military' : 'civil' };
}

const pickFew = <T,>(arr: T[], max: number, seed: number): T[] => {
  if (arr.length <= max) return arr;
  const out: T[] = [];
  const used = new Set<number>();
  let s = seed || 1;
  while (out.length < max && used.size < arr.length) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const i = s % arr.length;
    if (!used.has(i)) { used.add(i); out.push(arr[i]); }
  }
  return out;
};

const uniq = (arr: RelationTarget[]) => arr.filter((t, i) => t.officialId && arr.findIndex((x) => x.officialId === t.officialId) === i);

/** 本道三级武官上级：枢密使主令 + 同知副署（双上级），枢密使列前 */
function daoMilitarySuperiors(state: GameState): RelationTarget[] {
  return uniq([
    holderName(state, 'shumishi'),
    holderName(state, 'shumi_fushi'),
  ].filter((t): t is RelationTarget => !!t));
}

/** 中央二级同僚：三省长官 + 枢密使 + 殿前司都指挥使（从二品），同品级互为同级 */
function rank2Peers(state: GameState, selfId?: string): RelationTarget[] {
  const ids = [...RANK2_CIVIL, ...RANK2_MIL, 'dianqiansi'];
  return uniq(ids.map((id) => holderName(state, id)).filter((t): t is RelationTarget => !!t && t.officialId !== selfId));
}

/** 中央三级同僚：三级文官，同品级互为同级 */
function rank3CentralPeers(state: GameState, selfId?: string): RelationTarget[] {
  return uniq([...RANK3_CIVIL_IDS].map((id) => holderName(state, id)).filter((t): t is RelationTarget => !!t && t.officialId !== selfId));
}

/** 某道下辖的府级武官（钤辖/都监/知军） */
function prefectureMilOfDao(state: GameState, daoId: string | undefined): RelationTarget[] {
  return Object.values(state.prefectures)
    .filter((p) => p.daoId === daoId && p.militaryOfficeId)
    .map((p) => holderName(state, state.localOffices[p.militaryOfficeId]?.holderId ? p.militaryOfficeId : undefined))
    .filter((t): t is RelationTarget => !!t);
}

/** 某道下辖的府级文官（知府/知州） */
function prefectureGovOfDao(state: GameState, daoId: string | undefined): RelationTarget[] {
  return Object.values(state.prefectures)
    .filter((p) => p.daoId === daoId && p.governorOfficeId)
    .map((p) => holderName(state, p.governorOfficeId))
    .filter((t): t is RelationTarget => !!t);
}

/** 某府下辖的县级官（按文武线取） */
function countiesOfPref(state: GameState, prefId: string | undefined, civil: boolean): RelationTarget[] {
  return Object.values(state.counties)
    .filter((c) => c.prefectureId === prefId && (civil ? c.type === '县' : c.type !== '县'))
    .map((c) => countyTarget(state, c.id))
    .filter((t): t is RelationTarget => !!t);
}

/**
 * 供致仕规则使用：暴露 classify 的 rank（为 1~6）/sphere/辖区，不改既有关系逻辑。
 * 三公 rank=1、观风参议 sphere='observer'，致仕规则据此做例外判定。
 */
export function classifyForRetirement(off: Official, state: GameState): {
  rank: number; sphere: string; daoId?: string; prefId?: string; countyId?: string;
} {
  const info = classify(off, state);
  return { rank: info.rank, sphere: info.sphere, daoId: info.daoId, prefId: info.prefId, countyId: info.countyId };
}

/**
 * 官员品级（1~6，半级取 2.5 / 4.5），供升迁、贬官、起授与卷宗展示共用。
 * 中下「降等留任」累降的个人品级在此叠加（数字越大品级越低，封顶六级）
 * 职事官本身不变，故 gradeOfOffice（按 officeId 取品级）不受影响、升迁线路照旧。
 * 俸禄（salarySystem）走本函数，因此降等同时体现为按低一等支俸。
 */
export function getOfficialGrade(off: Official, state: GameState): number {
  const info = classify(off, state);
  const base = info.rankOrder ?? info.rank;
  return Math.min(6, base + Math.max(0, Math.min(2, off.demeritGradePenalty ?? 0)));
}

const GRADE_LABELS: Record<string, string> = {
  '1': '一级', '2': '二级', '2.5': '二级半', '3': '三级',
  '4': '四级', '4.5': '四级半', '5': '五级', '6': '六级',
};

/** 内部品级中文标签（一级 / 二级半 / 四级半 …），仅用于内部比较与旧档兜底，不直接给玩家看。 */
export function getGradeLabel(grade: number): string {
  return GRADE_LABELS[String(grade)] ?? `${grade}级`;
}

/**
 * 玩家可见的传统品级：内部整数级→正X品、半级→从X品
 * （一级正一品、二级正二品、二级半从二品、三级正三品、四级正四品、四级半从四品、五级正五品、六级正六品）。
 * 降等留任叠加后可能出现 3.5/5.5，按同一规则取整+半级处理。零 rng。
 */
const PIN_CN: Record<number, string> = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六' };
export function gradeToPinLabel(grade: number): string {
  const base = Math.floor(grade);
  const cn = PIN_CN[base];
  if (!cn) return '未入品';
  return `${grade - base >= 0.5 ? '从' : '正'}${cn}品`;
}

/** 旧档 rankLabel（一级/二级半…）兜底转品级；已是品级文案则原样返回。 */
const PIN_BY_LEGACY_LABEL: Record<string, string> = {
  '一级': '正一品', '二级': '正二品', '二级半': '从二品', '三级': '正三品',
  '四级': '正四品', '四级半': '从四品', '五级': '正五品', '六级': '正六品',
};
export function pinLabelForDisplay(label: string | undefined): string {
  if (!label) return '';
  return PIN_BY_LEGACY_LABEL[label.trim()] ?? label;
}

/**
 * 官员卷宗玩家可见品级：观风参议与提举皇城司（内廷缉察）写"秩同正三品"、宦官四职（标五级内廷）写"秩同正五品"
 * 其余按实际品级。殿前司都指挥使为从二品武官，不受暂署者宦官身份影响。
 */
export function getOfficialPinLabel(off: Official, state: GameState): string {
  const info = classify(off, state);
  if (info.sphere === 'observer' || info.sphere === 'huangcheng') return '秩同正三品';
  if (info.sphere === 'inner') return '秩同正五品';
  return gradeToPinLabel(getOfficialGrade(off, state));
}

/** 供 ZichenHall 判定召见范围：中央官(1-3级在京) + 京畿道长官；特例层级供剔除 */
export function resolveLevel(off: Official, state: GameState): { level: Level; line: Line; daoId?: string; prefId?: string; countyId?: string } {
  const info = classify(off, state);
  return { level: info.level, line: info.line, daoId: info.daoId, prefId: info.prefId, countyId: info.countyId };
}

/** 取某官员的上官/同僚/下属真实对象（严格按最终官制规则） */
export function resolveRelationTargets(off: Official, state: GameState, kind: RelationKind): RelationTarget[] {
  const info = classify(off, state);
  const seed = state.turn * 7 + off.id.length * 13 + (off.name?.length ?? 1);

  // — 内廷/特例 ——
  if (info.sphere === 'huangcheng' || info.sphere === 'observer') return []; // 不入序列、无上下级
  if (info.sphere === 'inner') {
    // 宦官互不统属，皆为同级；无上下级。召见列表已剔除，此处仅保留同级以防别处调用。
    if (kind === 'peer') {
      const pool = [...EUNUCH_OFFICE_IDS].map((oid) => holderName(state, oid)).filter((t): t is RelationTarget => !!t && t.officialId !== off.id);
      return pickFew(pool, 2, seed);
    }
    return [];
  }
  if (info.sphere === 'sangong') {
    // 三公荣誉虚衔，与二级无上下级；仅同列（其他三公）为同级
    if (kind === 'peer') {
      const pool = uniq((state.sangong ?? [])
        .filter((r) => r.officialId !== off.id)
        .map((r) => officialFromId(state, r.officialId))
        .filter((t): t is RelationTarget => !!t));
      return pickFew(pool, 2, seed);
    }
    return [];
  }
  if (info.sphere === 'censor') {
    // 按察御史（正五品，州府军级）：行政直属本道监察御史；本府州军文武主官为同僚；
    // 对本辖区官只有监察/弹劾权，无行政下属。
    if (info.level === 'prefecture') {
      const pf = info.prefId ? state.prefectures[info.prefId] : undefined;
      const dao = info.daoId ? state.daos[info.daoId as keyof typeof state.daos] : undefined;
      if (kind === 'superior') return toTarget(holderName(state, dao?.censorOfficeId));
      if (kind === 'peer') {
        const pool = [pf?.governorOfficeId, pf?.militaryOfficeId]
          .map((oid) => holderName(state, oid))
          .filter((t): t is RelationTarget => !!t && t.officialId !== off.id);
        return uniq(pool);
      }
      return [];
    }
    // 监察御史（正四品，道级）：行政直属御史中丞；本道文武长官+转运使为同僚；
    // 对本道官只有监察/弹劾权，无行政下属。
    const dao = info.daoId ? state.daos[info.daoId as keyof typeof state.daos] : undefined;
    if (kind === 'superior') return toTarget(holderName(state, 'yushi_zhongcheng'));
    if (kind === 'peer') {
      const pool = [dao?.civilOfficeId, dao?.expeditionOfficeId ?? dao?.militaryOfficeId, dao?.transportOfficeId]
        .map((oid) => holderName(state, oid))
        .filter((t): t is RelationTarget => !!t && t.officialId !== off.id);
      return uniq(pool);
    }
    return [];
  }

  // — 外廷 ——
  const { rank, line, daoId, prefId, isJun } = info;

  // 转运使：户部差遣、驻道办事，官序 3.5。无地方治权，不节制州县
  // 明确上官仅户部尚书；本道安抚/观察/经略/防御为同僚（低半级、非上下级）。
  if (info.isTransport) {
    if (kind === 'superior') return toTarget(holderName(state, 'hubu'));
    if (kind === 'peer') {
      const dao = daoId ? state.daos[daoId as keyof typeof state.daos] : undefined;
      const pool = [dao?.civilOfficeId, dao?.expeditionOfficeId, dao?.militaryOfficeId]
        .map((oid) => holderName(state, oid))
        .filter((t): t is RelationTarget => !!t && t.officialId !== off.id);
      return uniq(pool);
    }
    return [];
  }

  // 户部尚书为各道转运使的明确上官；司农寺卿在仓储赈济上可咨会转运使协办（双重节制）
  if (kind === 'subordinate' && (off.officeId === 'hubu' || off.officeId === 'dasinong_qing')) {
    const pool = Object.values(state.daos)
      .map((d) => holderName(state, d.transportOfficeId))
      .filter((t): t is RelationTarget => !!t);
    return pickFew(uniq(pool), 2, seed);
  }

  if (kind === 'superior') {
    // 一级三公：已被 sangong 分支处理
    if (rank === 2) {
      // 殿前司都指挥使（从二品）直属皇帝——非官员对象；其余二级无行政上级
      if (oidIs(off, 'dianqiansi')) return [{ name: '陛下', label: '皇帝', civil: false }];
      return [];
    }
    if (rank === 3) {
      // 三级在京：司农/六部翰林中丞各有直属
      if (info.level === 'central') {
        // 司农寺卿：名义上统于尚书令，钱粮主议又咨户部尚书（双线）
        if (off.officeId === 'dasinong_qing') {
          return [holderName(state, 'shangshuling'), holderName(state, 'hubu')]
            .filter((t): t is RelationTarget => !!t);
        }
        const sup = RANK3_CIVIL_SUPERIOR[off.officeId ?? ''];
        return toTarget(holderName(state, sup));
      }
      return [];
    }
    if (rank === 4 && info.level === 'dao') {
      // 道级四级：文→尚书令；武→枢密使+同知（双上级）
      if (line === 'military') return daoMilitarySuperiors(state);
      return toTarget(holderName(state, 'shangshuling'));
    }
    if (rank === 5) {
      // 五级府州→本道四级同线长官
      if (line === 'military') {
        const dao = daoId ? state.daos[daoId as keyof typeof state.daos] : undefined;
        const milId = dao?.expeditionOfficeId ?? dao?.militaryOfficeId;
        return toTarget(holderName(state, milId));
      }
      return toTarget(holderName(state, daoId ? state.daos[daoId as keyof typeof state.daos]?.civilOfficeId : undefined));
    }
    // 六级县→本府五级同线长官
    if (line === 'military') {
      return toTarget(holderName(state, prefId ? state.prefectures[prefId]?.militaryOfficeId : undefined));
    }
    return toTarget(holderName(state, prefId ? state.prefectures[prefId]?.governorOfficeId : undefined));
  }

  if (kind === 'peer') {
    if (info.level === 'central') {
      return rank === 2
        ? pickFew(rank2Peers(state, off.id), 2, seed)
        : pickFew(rank3CentralPeers(state, off.id), 2, seed);
    }
    // 地方：只在本辖区内文武互为同级
    if (info.level === 'dao') {
      // 道级同僚=本道另一条线的长官 + 本道转运使（四级半、同为户部差遣，非上下级）
      const dao = daoId ? state.daos[daoId as keyof typeof state.daos] : undefined;
      const counterpart = line === 'military' ? holderName(state, dao?.civilOfficeId) : holderName(state, dao?.expeditionOfficeId ?? dao?.militaryOfficeId);
      const pool = [...toTarget(counterpart), ...toTarget(holderName(state, dao?.transportOfficeId))];
      return pickFew(uniq(pool), 2, seed);
    }
    if (info.level === 'prefecture') {
      if (isJun) {
        // 知军特例：军无同级文官，报同道其他五级武官（钤辖/都监/知军）1-2 人
        const pool = prefectureMilOfDao(state, daoId).filter((t) => t.officialId !== off.id);
        return pickFew(pool, 2, seed);
      }
      // 府/州：同僚=本府对应文/武长官
      const pf = prefId ? state.prefectures[prefId] : undefined;
      const counterpart = line === 'military' ? holderName(state, pf?.governorOfficeId) : holderName(state, pf?.militaryOfficeId);
      return toTarget(counterpart);
    }
    // 县级：同僚=本县另一条线（知县↔县尉）；代理对象无辖区时为空
    if (info.countyId) {
      const c = state.counties[info.countyId];
      if (c) {
        const out: RelationTarget[] = [];
        const otherId = c.magistrateOfficialId || c.magistrateId;
        // 述职官为知县（文）时，同僚举县尉；为武职代理时，同僚举知县
        if (info.line === 'civil') {
          const m = marshalTarget(state, c.id);
          if (m && m.name !== off.name) out.push(m);
        } else if (otherId && otherId !== off.id) {
          const t = countyTarget(state, c.id);
          if (t) out.push(t);
        }
        return out;
      }
    }
    return [];
  }

  // kind === 'subordinate'
  if (rank === 1 || rank === 2) {
    // 二级的下级=三级直属。
    const out: RelationTarget[] = [];
    if (off.officeId === 'shangshuling') {
      ['libu_personnel', 'hubu', 'libu_rites', 'bingbu', 'xingbu', 'gongbu'].forEach((id) => out.push(...toTarget(holderName(state, id))));
      Object.values(state.daos).forEach((d) => out.push(...toTarget(holderName(state, d.civilOfficeId))));
    } else if (off.officeId === 'shizhong') {
      out.push(...toTarget(holderName(state, 'hanlin_xueshi')));
    } else if (off.officeId === 'zhongshuling') {
      out.push(...toTarget(holderName(state, 'yushi_zhongcheng')));
    } else if (RANK2_MIL.has(off.officeId ?? '')) {
      // 殿前司都指挥使今为从二品、直属皇帝，非枢密使下级
      Object.values(state.daos).forEach((d) => {
        out.push(...toTarget(holderName(state, d.expeditionOfficeId ?? d.militaryOfficeId)));
      });
    }
    return pickFew(uniq(out), 2, seed);
  }
  if (rank === 4 && info.level === 'dao') {
    // 道级四级→本辖区五级府州，举 1-2 人
    const pool = line === 'military' ? prefectureMilOfDao(state, daoId) : prefectureGovOfDao(state, daoId);
    return pickFew(pool, 2, seed);
  }
  if (rank === 5) {
    // 五级府州→本辖区六级县，举 1-2 人
    return pickFew(countiesOfPref(state, prefId, line === 'civil'), 2, seed);
  }
  return []; // 三级中央、六级县无行政下级
}

function oidIs(off: Official, id: string): boolean { return (off.officeId ?? '') === id; }
