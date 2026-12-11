/**
 * 地方近事定性快照（2026-11-22 新增）
 * - 召见地方官时只报定性、不报精确数值，但比界面多出因果、属吏与趋势。
 * - 每季末保存一次各道档位快照，供下一季召对时作真实“较前季”对比。
 * - 字段全部可选，旧存档首次读取时不会出现 trend（显示“尚无旧案可比”）。
 */
import { DaoId, GameState, LocalBriefSnapshot } from '../types/game';
import { daoGentryPatternSummary } from './gentryPattern';
import { countyReportedMorale, countyReportedRefugees, daoCountyAttachmentSummary } from './countyAttachment';
import { daoCaseBacklogSummary } from './localCaseBacklog';

export type LocalBriefLevel = LocalBriefSnapshot['tax'];
export type { LocalBriefSnapshot } from '../types/game';

export const LOCAL_TIER_TEXT = {
  tax: ['输将如额', '稍见拖欠', '积欠相仍', '赋额多悬'],
  morale: ['安堵', '粗安', '浮动', '怨望'],
  security: ['清靖', '尚安', '不靖', '盗匪滋蔓'],
  refugees: ['零星', '渐集', '充斥', '散亡在途'],
  defense: ['完固', '可用', '倾颓', '形同虚设'],
  commerce: ['辐辏', '如常', '寥落', '裹足'],
} as const;

function avg(values: number[], fallback = 0): number {
  if (!values.length) return fallback;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function levelBy(v: number, t1: number, t2: number, t3: number): LocalBriefLevel {
  if (v >= t3) return 3;
  if (v >= t2) return 2;
  if (v >= t1) return 1;
  return 0;
}

/** 按真实字段计算某道当前的地方近事档位（不直接展示数值） */
export function computeLocalBrief(state: GameState, daoId: DaoId): LocalBriefSnapshot {
  const dao = state.daos[daoId];
  const allCounties = Object.values(state.counties).filter((c) => c.daoId === daoId);
  const counties = allCounties.filter((c) => !c.isFrontierFort);
  const sample = counties.length ? counties : allCounties;

  const avgMorale = avg(sample.map((c) => countyReportedMorale(c)), 60);
  const avgSecurity = avg(sample.map((c) => c.security ?? 60), 60);
  const avgCommerce = avg(sample.map((c) => c.commerce ?? 30), 30);
  const avgHidden = avg(sample.map((c) => c.hiddenLandRate ?? 0.12), 0.12);
  const avgArrears = avg(sample.map((c) => c.taxArrears ?? 0), 0);
  const totalRefugees = sample.reduce((sum, c) => sum + countyReportedRefugees(c), 0);
  const refugeesPerCounty = sample.length ? totalRefugees / sample.length : 0;
  const defenseScore = ((dao?.fortification ?? 60) + (dao?.armyMorale ?? 60)) / 2;

  // 2026-12-09 P2：旧版"积欠>0 则完全忽略隐田"，导致钱粮题永远问不出隐田之弊。
  // 新版取两档较高者——积欠与隐田各自能触发高警，玩家才可能从问答里察觉隐田漏赋。
  const tax = Math.max(
    levelBy(avgArrears, 120, 450, 1200),
    levelBy(avgHidden, 0.18, 0.28, 0.38),
  ) as LocalBriefLevel;
  const morale = levelBy(100 - avgMorale, 22, 38, 54);
  const security = levelBy(100 - avgSecurity, 20, 36, 54);
  const refugees = levelBy(refugeesPerCounty, 4, 15, 40);
  const defense = levelBy(100 - defenseScore, 18, 32, 48);
  const commerce = levelBy(100 - avgCommerce, 32, 50, 66);

  let goodOfficial: string | undefined;
  let badOfficial: string | undefined;
  let bestScore = -Infinity;
  let worstTrouble = -Infinity;
  sample.forEach((c) => {
    const name = c.magistrateName ?? undefined;
    if (!name) return;
    const admin = c.magistrateAdmin ?? 50;
    const corrupt = c.magistrateCorruption ?? 30;
    const score = admin * 0.5 - corrupt * 0.6 + c.morale * 0.25 - Math.min(30, (c.refugees ?? 0) * 0.05) - (c.vacantSeasons > 0 ? 40 : 0);
    if (c.vacantSeasons === 0 && corrupt < 50 && score > bestScore) {
      bestScore = score;
      goodOfficial = name;
    }
    const trouble = corrupt * 0.6 + (c.refugees ?? 0) * 0.08 + c.vacantSeasons * 25 + (100 - c.security) * 0.2;
    if ((c.vacantSeasons > 0 || corrupt >= 55 || (c.refugees ?? 0) >= 30) && trouble > worstTrouble) {
      worstTrouble = trouble;
      badOfficial = name;
    }
  });
  if (goodOfficial && goodOfficial === badOfficial) badOfficial = undefined;

  const disaster = dao?.disaster
    ? (dao.disasterRelieved ? `${dao.disaster}已赈，元气未复` : `${dao.disaster}未纾`)
    : '时和年丰';

  let mainIssue = '庶务可支，唯水利城防尚须留意';
  if (dao?.disaster && !dao.disasterRelieved) mainIssue = `${dao.disaster}未纾`;
  else if (refugees >= 3) mainIssue = '流民散亡在途';
  else if (tax >= 3) mainIssue = '赋额多悬、积欠相仍';
  else if (defense >= 3) mainIssue = '城防倾颓';
  else if (badOfficial) mainIssue = `${badOfficial}治下案牍积压`;
  else if (commerce >= 3) mainIssue = '商旅裹足';
  else if (dao?.disasterRelieved) mainIssue = `${dao.disaster}虽赈，元气未复`;

  // P2-②：乡绅格局作为地方潜因带出，只作定性补充，不改原有主因排序
  const gentry = daoGentryPatternSummary(state, daoId);
  if (gentry) mainIssue = `${mainIssue}；${gentry}`;
  // 第4项：依附度影响上报口径，积案只作定性补充；均不新增独立压力值。
  const attachment = daoCountyAttachmentSummary(state, daoId);
  if (attachment) mainIssue = `${mainIssue}；${attachment}`;
  const backlog = daoCaseBacklogSummary(state, daoId);
  if (backlog) mainIssue = `${mainIssue}；${backlog}`;

  return {
    turn: state.turn,
    tax, morale, security, refugees, defense, commerce,
    disaster, goodOfficial, badOfficial, mainIssue,
  };
}

/** 季末写入快照；只保留每道上一季一份，避免存档膨胀 */
export function recordLocalBriefSnapshots(state: GameState): void {
  const snapshots = state.localBriefSnapshots ?? (state.localBriefSnapshots = {});
  (Object.keys(state.daos) as DaoId[]).forEach((id) => {
    snapshots[id] = computeLocalBrief(state, id);
  });
}

/** 与上季快照比较，给出定性趋势；不出示任何数值 */
export function getLocalBriefTrend(current: LocalBriefSnapshot, previous?: LocalBriefSnapshot): string {
  if (!previous) return '尚无旧案可比';
  const keys: (keyof Pick<LocalBriefSnapshot, 'tax' | 'morale' | 'security' | 'refugees' | 'defense' | 'commerce'>)[] = [
    'tax', 'morale', 'security', 'refugees', 'defense', 'commerce',
  ];
  let delta = 0;
  keys.forEach((k) => {
    delta += (previous[k] as number) - (current[k] as number);
  });
  if (previous.disaster !== current.disaster) {
    if (current.disaster === '时和年丰') delta += 2;
    else if (previous.disaster === '时和年丰') delta -= 2;
    else if (current.disaster.includes('已赈') && previous.disaster.includes('未纾')) delta += 2;
    else if (current.disaster.includes('未纾') && previous.disaster.includes('已赈')) delta -= 2;
  }
  if (delta >= 3) return '较前季稍苏';
  if (delta >= 1) return '较前季略有起色';
  if (delta <= -3) return '较前季转坏';
  if (delta <= -1) return '较前季略有转坏';
  return '与前季相仿';
}
