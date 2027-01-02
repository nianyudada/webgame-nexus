/**
 * 全国官职一览表：铨政页签的数据源。
 * 汇总中央 / 道 / 府州 / 县四级空缺，按久缺分级，并给出「为何尚无举荐折」的诊断。
 * 纯函数，不修改 state，便于专项诊断与顶栏红点复用。
 */
import { CENTRAL_OFFICES } from '../data/staticData';
import type { CentralOfficeId, GameState } from '../types/game';
import { eligibleCandidatesForOffice } from './nominationSystem';
import { displayOfficeText, tuituiOfficeLabel } from './officeLabel';

export type VacancyTier = 'central' | 'dao' | 'prefecture' | 'county';
export type VacancySeverity = 'critical' | 'warning' | 'normal';
export type VacancyDiagnosis =
  | '在任'
  | '折在御案'
  | '荐举留中'
  | '待钦点'
  | '候选乏人'
  | '禁军祖制'
  | '县级荐举'
  | '铨选待季';

export interface VacancyRow {
  /** 中央/道/府州为官位 ID；县级为 county:<id> 形式 */
  officeId: string;
  /** 仅县级：县 ID，供卷宗入口 onInspectCounty 使用 */
  countyId?: string;
  name: string;
  placeName: string;
  tier: VacancyTier;
  tierLabel: string;
  /** true=在任（仅「全部官职」模式），false=空缺 */
  filled: boolean;
  holderName?: string;
  vacantSeasons: number;
  severity: VacancySeverity;
  diagnosis: VacancyDiagnosis;
  diagnosisDetail: string;
  candidateCount: number;
  reason?: string;
}

export interface VacancyOverview {
  rows: VacancyRow[];
  total: number;
  criticalCount: number;
  warningCount: number;
  byTier: Record<VacancyTier, number>;
}

/** 久缺阈值：与久缺兜底折（generateLongVacancyRecommendation 的 6 季）同口径 */
export const LONG_VACANCY_SEASONS = 6;
export const WARN_VACANCY_SEASONS = 3;

export function vacancySeverity(seasons: number): VacancySeverity {
  if (seasons >= LONG_VACANCY_SEASONS) return 'critical';
  if (seasons >= WARN_VACANCY_SEASONS) return 'warning';
  return 'normal';
}

/** 道/府州/中央官位的显示名（空缺时从履历或 ID 推断，与荐举折口径一致） */
function officeDisplayName(state: GameState, officeId: string): { name: string; place: string } {
  if (officeId in CENTRAL_OFFICES) {
    return { name: CENTRAL_OFFICES[officeId as CentralOfficeId].name, place: '京朝' };
  }
  const pfMatch = officeId.match(/^pf:([^:]+):(gov|mil)$/);
  if (pfMatch) {
    const pf = state.prefectures?.[pfMatch[1]];
    const title = pfMatch[2] === 'gov'
      ? (pf?.type === '府' ? '知府' : '知州')
      : (pf?.type === '军' ? '知军' : pf?.type === '府' ? '兵马钤辖' : '兵马都监');
    return { name: `${pf?.name ?? '该州府'}${title}`, place: pf?.name ?? '该州府' };
  }
  const daoMatch = officeId.match(/^dao:([^:]+):(civil|defense|expedition|transport|censor)$/);
  if (daoMatch) {
    const dao = state.daos[daoMatch[1] as keyof GameState['daos']];
    const role = daoMatch[2] === 'civil' ? (dao?.isFrontier ? '安抚使' : '观察使')
      : daoMatch[2] === 'defense' ? '防御使'
      : daoMatch[2] === 'expedition' ? '经略使'
      : daoMatch[2] === 'censor' ? '监察御史' : '转运使';
    return { name: `${dao?.name ?? '该道'}${role}`, place: dao?.name ?? '该道' };
  }
  // 兜底：从原任履历取官名（若履历也含内部 ID，则交由统一翻译）
  const label = Object.values(state.officials).find((o) =>
    (o.careerHistory ?? []).some((r) => r.officeId === officeId)
  )?.careerHistory?.find((r) => r.officeId === officeId)?.officeLabel;
  return { name: displayOfficeText(state, label, tuituiOfficeLabel(state, officeId)), place: '' };
}

/** 县级可补人选：与卷宗遴选、候补名录完全同一口径（文武分轨、寨堡勋贵限定） */
function countyCandidateCount(state: GameState, officeId: string): number {
  return eligibleCandidatesForOffice(state, officeId).length;
}

/** 是否存在指向本阙的未决荐举折（中央/道/府州看 targetOfficeId，县级看 countyId） */
function hasPendingMemorial(state: GameState, officeId: string, countyId?: string): boolean {
  return state.memorials.some((m) => {
    if (m.resolved) return false;
    if (countyId && m.countyId === countyId) return true;
    if (m.targetOfficeId === officeId) {
      return m.kind === 'high_office_recommendation'
        || m.kind === 'prefecture_recommendation'
        || m.kind === 'long_vacancy_recommendation'
        || m.kind === 'paired_vacancy_emergency'
        || m.kind === 'guanfeng_recommendation'
        || m.kind === 'shumi_emergency';
    }
    return false;
  });
}

/**
 * 是否存在针对本阙、已裁决且朱批确为「留中」的荐举折。
 * nominatedVacancies 只表示「曾走过铨选流程」，其中含无候选跳过、祖制跳过等
 * 从未出折的情形，不能再据它直接宣称「吏部曾具折荐举」。必须反查折子留中朱批才算数。
 */
function hasRetainedMemorial(state: GameState, officeId: string): boolean {
  const kinds = new Set(['high_office_recommendation', 'prefecture_recommendation',
    'long_vacancy_recommendation', 'paired_vacancy_emergency', 'guanfeng_recommendation', 'shumi_emergency']);
  return state.memorials.some((m) => m.resolved && m.targetOfficeId === officeId
    && kinds.has(m.kind) && /留中/.test(m.resolutionNote ?? ''));
}

/** 诊断：「为何本阙尚无未决举荐折」——逐条给出可操作的解释 */
function diagnose(state: GameState, officeId: string, countyId: string | undefined, candidateCount: number): {
  diagnosis: VacancyDiagnosis;
  detail: string;
} {
  // 1. 禁军祖制位：外臣不可补，唯血亲/太监暂署，不走常规铨选折
  if (officeId === 'dianqiansi') {
    return {
      diagnosis: '禁军祖制',
      detail: '皇城禁军唯宗室血亲可掌；皇子皆就藩、起复皇弟亦不可用时由宿卫太监暂署。外臣不得简授，故无常规荐举折。',
    };
  }
  // 2. 折已在御案，待圣裁
  if (hasPendingMemorial(state, officeId, countyId)) {
    return {
      diagnosis: '折在御案',
      detail: countyId
        ? '本县荐举折已呈御案，钦点知县即可补位。'
        : '荐举折已呈御案待圣裁，钦点即可补位。',
    };
  }
  // 3. 候选池无人，荐举无从生成
  if (candidateCount <= 0) {
    return {
      diagnosis: '候选乏人',
      detail: '合例候补名录无人可荐；需待科场取士、恩荫起复或贬谪期满，方可重新具折。',
    };
  }
  // 4. 曾荐举且确已留中：必须有真实留中朱批的折子，不再仅凭 nominatedVacancies 就宣称曾出折
  if (!countyId && hasRetainedMemorial(state, officeId)) {
    return {
      diagnosis: '荐举留中',
      detail: '吏部曾具折荐举，前次留中未授；本阙暂不重复具折，可于卷宗先行钦点。',
    };
  }
  // 4b. 已走铨选流程（如祖制跳过、曾无合格候选）但并无留中折：不得谎称曾出折
  if (!countyId && (state.nominatedVacancies ?? []).includes(officeId)) {
    return {
      diagnosis: '待钦点',
      detail: '本阙已入铨选流程，当前无在途荐举折；可于卷宗自行拣选合例候选钦点补授。',
    };
  }
  // 5. 县级：皇权不下县，由府州按季荐举
  if (countyId) {
    return {
      diagnosis: '县级荐举',
      detail: '知县由本府州按季荐举，折上朱批；亦可于此直接遴选合例候补简授，两途皆由圣裁。',
    };
  }
  // 6. 其余：铨选每季节流，尚未轮到
  return {
    diagnosis: '铨选待季',
    detail: '铨选每季节流，尚未轮到本阙；可自选候选卷宗主动简授，或候荐举折呈上。',
  };
}

/** 汇总全国官职一览表。includeFilled=true 时附带在任职位（默认只看空缺）。统计字段恒只计空缺。 */
export function buildVacancyOverview(state: GameState, includeFilled = false): VacancyOverview {
  const rows: VacancyRow[] = [];

  // 中央官
  for (const [oid, slot] of Object.entries(state.centralOffices)) {
    const holder = slot.holderId ? state.officials[slot.holderId] : null;
    if (holder && !includeFilled) continue;
    const { name, place } = officeDisplayName(state, oid);
    const seasons = slot.vacantSeasons ?? 0;
    if (holder) {
      rows.push({
        officeId: oid, name, placeName: place, tier: 'central', tierLabel: '京朝',
        filled: true, holderName: holder.name, vacantSeasons: 0, severity: 'normal',
        diagnosis: '在任', diagnosisDetail: '', candidateCount: 0, reason: slot.vacancyReason,
      });
      continue;
    }
    const candidateCount = eligibleCandidatesForOffice(state, oid).length;
    const diag = diagnose(state, oid, undefined, candidateCount);
    rows.push({
      officeId: oid, name, placeName: place, tier: 'central', tierLabel: '京朝',
      filled: false, vacantSeasons: seasons, severity: vacancySeverity(seasons),
      diagnosis: diag.diagnosis, diagnosisDetail: diag.detail, candidateCount,
      reason: slot.vacancyReason,
    });
  }

  // 道 / 府州官
  for (const [oid, slot] of Object.entries(state.localOffices)) {
    const holder = slot.holderId ? state.officials[slot.holderId] : null;
    if (holder && !includeFilled) continue;
    const { name, place } = officeDisplayName(state, oid);
    const seasons = slot.vacantSeasons ?? 0;
    const tier: VacancyTier = oid.startsWith('dao:') ? 'dao' : 'prefecture';
    if (holder) {
      rows.push({
        officeId: oid, name, placeName: place, tier, tierLabel: tier === 'dao' ? '道级' : '府州',
        filled: true, holderName: holder.name, vacantSeasons: 0, severity: 'normal',
        diagnosis: '在任', diagnosisDetail: '', candidateCount: 0, reason: slot.vacancyReason,
      });
      continue;
    }
    const candidateCount = eligibleCandidatesForOffice(state, oid).length;
    const diag = diagnose(state, oid, undefined, candidateCount);
    rows.push({
      officeId: oid, name, placeName: place, tier, tierLabel: tier === 'dao' ? '道级' : '府州',
      filled: false, vacantSeasons: seasons, severity: vacancySeverity(seasons),
      diagnosis: diag.diagnosis, diagnosisDetail: diag.detail, candidateCount,
      reason: slot.vacancyReason,
    });
  }

  // 县级知县 / 寨主 / 堡监押，与县尉分别独立判定：
  // 县尉空缺不受「知县是否在任」「仅看空缺/含在任」影响，只要县尉出缺即列出。
  for (const county of Object.values(state.counties)) {
    const officeId = `county:${county.id}`;
    const title = county.type === '寨' ? '寨主' : county.type === '堡' ? '堡监押' : '知县';
    if (county.magistrateId) {
      if (includeFilled) {
        // 县级姓名优先取平铺字段，缺失时从 officials 档案反查（旧档两处不同步时兜底）
        const holderName = county.magistrateName
          ?? (county.magistrateOfficialId ? state.officials[county.magistrateOfficialId]?.name : undefined)
          ?? state.officials[county.magistrateId]?.name
          ?? '未详';
        rows.push({
          officeId, countyId: county.id, name: `${county.name}${title}`, placeName: county.name,
          tier: 'county', tierLabel: '县级', filled: true,
          holderName, vacantSeasons: 0, severity: 'normal',
          diagnosis: '在任', diagnosisDetail: '', candidateCount: 0,
        });
      }
    } else {
      const seasons = county.vacantSeasons ?? 0;
      const candidateCount = countyCandidateCount(state, officeId);
      const diag = diagnose(state, officeId, county.id, candidateCount);
      rows.push({
        officeId, countyId: county.id, name: `${county.name}${title}`, placeName: county.name,
        tier: 'county', tierLabel: '县级', filled: false,
        vacantSeasons: seasons, severity: vacancySeverity(seasons),
        diagnosis: diag.diagnosis, diagnosisDetail: diag.detail, candidateCount,
      });
    }

    // 县尉空缺行独立成段（仅普通县设县尉）：只看县尉在任姓名，不看知县与视图模式。
    // 仅看空缺时只要县尉出缺就列出；不列在任县尉以免刷屏，includeFilled 时仍列在任行供一览。
    if (county.type === '县') {
      const marshalFilled = !!county.marshalName;
      if (marshalFilled) {
        if (includeFilled) {
          rows.push({
            officeId: `${officeId}:marshal`, countyId: county.id, name: `${county.name}县尉`, placeName: county.name,
            tier: 'county', tierLabel: '县级武职', filled: true,
            holderName: county.marshalName ?? '未详', vacantSeasons: 0, severity: 'normal',
            diagnosis: '在任', diagnosisDetail: '', candidateCount: 0,
          });
        }
      } else {
        const mDiag = hasPendingMemorial(state, `${officeId}:marshal`, county.id)
          ? { diagnosis: '折在御案' as VacancyDiagnosis, detail: '本县县尉荐举折已呈御案，钦点即可补位。' }
          : { diagnosis: '县级荐举' as VacancyDiagnosis, detail: '县尉由本道武官按季荐举勋贵，亦可于此遴选合例武官简授。' };
        rows.push({
          officeId: `${officeId}:marshal`, countyId: county.id, name: `${county.name}县尉`, placeName: county.name,
          tier: 'county', tierLabel: '县级武职', filled: false,
          vacantSeasons: 0, severity: 'normal',
          diagnosis: mDiag.diagnosis, diagnosisDetail: mDiag.detail, candidateCount: countyCandidateCount(state, `${officeId}:marshal`),
        });
      }
    }
  }

  // 空缺优先（久缺在前），在任排末尾
  rows.sort((a, b) =>
    Number(a.filled) - Number(b.filled) ||
    b.vacantSeasons - a.vacantSeasons || a.tier.localeCompare(b.tier) || a.name.localeCompare(b.name)
  );
  const vacancies = rows.filter((r) => !r.filled);
  const byTier: Record<VacancyTier, number> = { central: 0, dao: 0, prefecture: 0, county: 0 };
  for (const r of vacancies) byTier[r.tier] += 1;
  return {
    rows,
    total: vacancies.length,
    criticalCount: vacancies.filter((r) => r.severity === 'critical').length,
    warningCount: vacancies.filter((r) => r.severity === 'warning').length,
    byTier,
  };
}

/** 顶栏红点：久缺（≥6 季）官位数量 */
export function longVacancyCount(state: GameState): number {
  let n = 0;
  for (const slot of Object.values(state.centralOffices)) {
    if (!slot.holderId && (slot.vacantSeasons ?? 0) >= LONG_VACANCY_SEASONS) n++;
  }
  for (const slot of Object.values(state.localOffices)) {
    if (!slot.holderId && (slot.vacantSeasons ?? 0) >= LONG_VACANCY_SEASONS) n++;
  }
  for (const county of Object.values(state.counties)) {
    if (!county.magistrateId && (county.vacantSeasons ?? 0) >= LONG_VACANCY_SEASONS) n++;
  }
  return n;
}
