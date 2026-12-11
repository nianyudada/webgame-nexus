/**
 * 藩王就藩居地（2026-12-05 改为县级钦点）
 *
 * 旧档：出镇就藩时派生三档折（京畿近地 / 内地州府 / 边镇），州府由宗正寺随机抽定。
 * 新档：折内列出全部合格**县**，玩家按道分组钦点具体县；所选县同时成为食邑。
 *
 * 硬边界：
 * - 独立开关 P2_FLAGS.royalResidence；关闭时候选生成、折子、修正、展示、校验全旁路。
 * - 概率修正经 clampP2Modifier('palaceIntrigueChance') 收口，与潜邸叠加后仍不越界。
 * - 只挑 type='县'：避寨堡、避 isFrontier=true 边境道（朔方/瀚宁）、避失守/军/羁縻州府、
 *   避他王食邑。泰宁道（南蛮）按用户口径视作可选内地。
 * - 新选择只派生 near / inland，不再产生 frontier；旧折的 residence_frontier 仍可裁决。
 * - 不改叛乱压力 / 边防阈值 / 兵额 / 食邑分成（仍为 25%）；不升 schemaVersion。
 */
import { CountyData, DaoId, GameState, Memorial, RoyalMember } from '../types/game';
import { SeededRng } from './rng';
import { distanceFromCapital } from './supplyTransfer';
import { clampP2Modifier, P2_FLAGS } from './p2Modifiers';

export type ResidenceKind = 'near' | 'inland' | 'frontier';

/** 各居地对宫变概率的微调（加性，经通道钳位） */
const INTRIGUE_EFFECT: Record<ResidenceKind, number> = {
  near: 0.015,
  inland: 0,
  frontier: -0.012,
};
/** 各居地对宗室怨望的微调（整数档，一次性） */
const RESENTMENT_EFFECT: Record<ResidenceKind, number> = {
  near: -4,
  inland: 0,
  frontier: 5,
};

export const RESIDENCE_TEXT: Record<ResidenceKind, string> = {
  near: '京畿近地',
  inland: '内地州府',
  frontier: '边镇',
};
export const RESIDENCE_HINT: Record<ResidenceKind, string> = {
  near: '去天子近，易于干政，宗室怨望稍解而宫闱牵连亦深。',
  inland: '适中之地，不即不离，怨望与干政皆平。',
  frontier: '旧折边镇档：远徙屏藩，易生怨望而难预宫闱；新局不再给出。',
};

const COUNTY_CHOICE_PREFIX = 'residence_county_';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** 旧档：某居地类型的候选州府：排除失守、军、羁縻，按距京分档。仅保留给旧折读档。 */
export function residenceCandidates(state: GameState, kind: ResidenceKind): string[] {
  const list = Object.values(state.prefectures ?? {}).filter((p) =>
    !p.occupiedBy && p.type !== '军' && p.type !== '羁縻州' && !p.isMilitaryZone
  );
  const inRange = (p: (typeof list)[number]): boolean => {
    const d = distanceFromCapital(p.daoId as any);
    if (kind === 'near') return d < 120;
    if (kind === 'frontier') return d >= 160;
    return d >= 120 && d < 160;
  };
  return list.filter(inRange).map((p) => p.id).sort();
}

/** 新档：某县是否可作就藩封地。边境道以 isFrontier 标记为准，泰宁（南蛮）可选。 */
export function isEligibleResidenceCounty(state: GameState, county: CountyData | undefined, royalId?: string): county is CountyData {
  if (!county || county.type !== '县' || county.isFrontierFort) return false;
  if (state.daos[county.daoId as DaoId]?.isFrontier) return false;
  const pf = state.prefectures[county.prefectureId];
  if (!pf || pf.occupiedBy || pf.type === '军' || pf.type === '羁縻州' || pf.isMilitaryZone) return false;
  if (county.fiefOwnerRoyalId && county.fiefOwnerRoyalId !== royalId) return false;
  return true;
}

/** 新档：可钦点就藩县ID，按道→州府→县名排序，供折内按道分组展示。 */
export function residenceCountyCandidates(state: GameState, royalId?: string): string[] {
  return Object.values(state.counties ?? {})
    .filter((c) => isEligibleResidenceCounty(state, c, royalId))
    .map((c) => c.id)
    .sort((a, b) => {
      const ca = state.counties[a];
      const cb = state.counties[b];
      return ca.daoId.localeCompare(cb.daoId)
        || ca.prefectureId.localeCompare(cb.prefectureId)
        || ca.name.localeCompare(cb.name, 'zh-Hans-CN');
    });
}

/** 是否可派生就藩折：已封王（亲王/郡王皆可）、尚未定居地。2026-12-05 放宽：留京亲王二十岁后可改就藩。 */
export function canChooseResidence(royal: RoyalMember | undefined): boolean {
  if (!P2_FLAGS.royalResidence) return false;
  if (!royal || !royal.alive || !royal.peerage || royal.isCrownPrince) return false;
  if (royal.peerage.rank !== '亲王' && royal.peerage.rank !== '郡王') return false;
  if (royal.peerage.residencePrefectureId || royal.peerage.residenceCountyId) return false;
  return true;
}

/** 宗正寺派生县级就藩折：候选县全量落折，不再掷随机数抽州府。 */
export function buildResidenceMemorial(state: GameState, royal: RoyalMember, rng: SeededRng): Memorial | null {
  if (!canChooseResidence(royal)) return null;
  const countyIds = residenceCountyCandidates(state, royal.id);
  if (countyIds.length === 0) return null;
  // rng 保留在签名中兼容旧调用点；新折不掷骰，固定种子不因本折产生漂移。
  void rng;
  const senderId = state.centralOffices.zongzheng_qing?.holderId;
  const sender = senderId ? state.officials[senderId]?.name : undefined;
  const sample = state.counties[countyIds[0]];
  const samplePf = sample ? state.prefectures[sample.prefectureId] : undefined;
  return {
    id: `royal_residence_${royal.id}_${state.turn}`,
    kind: 'royal_residence',
    turn: state.turn,
    title: `宗正奏请：${royal.name}出镇就藩`,
    senderName: sender ?? '宗正寺卿',
    senderOffice: '宗正寺',
    senderFaction: 'imperial',
    targetRoyalId: royal.id,
    residenceCountyIds: countyIds,
    body:
      `宗正寺奏：${royal.name}既受王爵，出镇就藩，例当定其封地。今取内地诸县（如${sample?.name ?? '某县'}` +
      `${samplePf ? `，隶${samplePf.name}` : ''}），自近畿至南服，皆听圣裁。所点之县即为食邑，王邸亦建于其地，` +
      `旧食邑归还朝廷；边境道不与焉。伏候钦点。`,
    urgent: false,
    resolved: false,
    // 具体选项由折内「按道钦点就藩县」面板给出，不走通用三档按钮。
    choices: [],
  };
}

/** 落实旧档三档裁决：写州府/档位、一次性调怨望；不迁食邑。 */
function applyLegacyResidenceDecision(state: GameState, mem: Memorial, choiceId: string, royal: RoyalMember): string {
  const kind = choiceId.replace('residence_', '') as ResidenceKind;
  if (!isValidResidenceKind(kind)) return '所拟居地与奏章不合，未予施行。';
  const choice = mem.choices?.find((c) => c.id === choiceId);
  const label = choice?.label ?? RESIDENCE_TEXT[kind];
  const pfId = mem.residencePrefectures?.[kind];
  royal.peerage!.residencePrefectureId = pfId;
  royal.peerage!.residenceKind = kind;
  royal.resentment = clamp((royal.resentment ?? 0) + RESENTMENT_EFFECT[kind], 0, 100);
  return `钦定${royal.name}居${label.replace(/ · .*$/, '')}，宗室怨望${RESENTMENT_EFFECT[kind] >= 0 ? '稍增' : '稍解'}。`;
}

/** 落实新档县级裁决：写就藩县、迁食邑、派生近/内地档并调怨望。 */
function applyCountyResidenceDecision(state: GameState, mem: Memorial, choiceId: string, royal: RoyalMember): string {
  const countyId = choiceId.slice(COUNTY_CHOICE_PREFIX.length);
  if (!mem.residenceCountyIds?.includes(countyId)) return '此县不在宗正寺所奏名单，未予施行。';
  const county = state.counties[countyId];
  if (!isEligibleResidenceCounty(state, county, royal.id)) return '该县已失守、改隶边境或为他王食邑，未予施行。';

  const pf = state.prefectures[county.prefectureId];
  const kind: 'near' | 'inland' = distanceFromCapital(county.daoId as any) < 120 ? 'near' : 'inland';
  const previousFiefId = royal.peerage!.fiefCountyId;
  let previousName = '';
  if (previousFiefId && previousFiefId !== countyId) {
    const old = state.counties[previousFiefId];
    previousName = old?.name ?? '';
    if (old?.fiefOwnerRoyalId === royal.id) {
      delete old.fiefOwnerRoyalId;
      delete old.fiefLeakRate;
    }
  }
  county.fiefOwnerRoyalId = royal.id;
  county.fiefLeakRate = 0.25;
  royal.peerage!.fiefCountyId = countyId;
  royal.peerage!.residenceCountyId = countyId;
  // 兼容读档：所属州府仍写旧字段，但县级字段优先。
  royal.peerage!.residencePrefectureId = county.prefectureId;
  royal.peerage!.residenceKind = kind;
  royal.resentment = clamp((royal.resentment ?? 0) + RESENTMENT_EFFECT[kind], 0, 100);
  mem.countyId = countyId;
  mem.countyName = county.name;

  const fiefNote = previousName ? `原食邑${previousName}归还朝廷，` : '';
  const place = pf?.name ? `${pf.name}·${county.name}` : county.name;
  return `钦定${royal.name}就藩${place}（${RESIDENCE_TEXT[kind]}），${fiefNote}该县田赋杂课二成五归王府，宗室怨望${RESENTMENT_EFFECT[kind] >= 0 ? '稍增' : '稍解'}。`;
}

/** 落实居地选择：新档县级钦点 + 旧档三档兼容。 */
export function applyResidenceDecision(state: GameState, mem: Memorial, choiceId: string): string {
  if (!P2_FLAGS.royalResidence) return '藩王居地未启用，此折留中。';
  const royal = (state.royals ?? []).find((r) => r.id === mem.targetRoyalId);
  if (!royal || !royal.peerage || royal.peerage.residencePrefectureId || royal.peerage.residenceCountyId) {
    return '该宗室已定居地或玉牒无其人，居地未施行。';
  }
  if (choiceId.startsWith(COUNTY_CHOICE_PREFIX)) {
    return applyCountyResidenceDecision(state, mem, choiceId, royal);
  }
  return applyLegacyResidenceDecision(state, mem, choiceId, royal);
}

export function isValidResidenceKind(kind: unknown): kind is ResidenceKind {
  return kind === 'near' || kind === 'inland' || kind === 'frontier';
}

/** 宫变概率修正 source：所有已定居藩王的居地效应平均，经通道钳位。 */
export function royalResidenceIntrigueSource(state: GameState): number {
  if (!P2_FLAGS.royalResidence) return 0;
  const settled = (state.royals ?? []).filter(
    (r) => r.alive && (r.peerage?.residencePrefectureId || r.peerage?.residenceCountyId)
      && isValidResidenceKind(r.peerage?.residenceKind),
  );
  if (settled.length === 0) return 0;
  const raw = settled.reduce((sum, r) => sum + INTRIGUE_EFFECT[r.peerage!.residenceKind!], 0) / settled.length;
  return clampP2Modifier('palaceIntrigueChance', Math.round(raw * 10000) / 10000);
}

/** 定性展示（不露数值）：新档显示钦点县名，旧档沿用三档描述。 */
export function residenceDisplay(royal: RoyalMember | undefined, state?: GameState): string {
  if (!P2_FLAGS.royalResidence) return '';
  const kind = royal?.peerage?.residenceKind;
  if (!isValidResidenceKind(kind)) return '';
  const countyId = royal?.peerage?.residenceCountyId;
  if (countyId && state?.counties?.[countyId]) {
    return `就藩${state.counties[countyId].name}（${RESIDENCE_TEXT[kind]}）`;
  }
  return `就藩${RESIDENCE_TEXT[kind]}`;
}
