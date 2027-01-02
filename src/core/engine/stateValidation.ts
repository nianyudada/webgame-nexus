/**
 * 状态树校验：开发排错工具，不是自动修复工具。
 *
 * 边界（用户定稿）：
 * - 开发态：每回合结算后跑一遍，发现非法值只告警、打日志，绝不修改 state
 * - 正式版：校验本身完全短路，不干预模拟流程、不产生额外开销
 * - 本模块只查值域、枚举与引用合法性
 * - 业务矛盾（例如国库为负、储君已死仍标记）只告警，不擅自修正，避免掩盖平衡 bug。
 *
 * 校验范围：官职占用、皇子年龄/储君、财政自洽、派系值域、县配置、密档引用
 * 以及 P2 / 情报线新增可选字段的枚举与值域（stanceTrend / princelyHouse /
 * recommendationCredit / gentryPattern / nationalPolicy / GouDangOfficer.reliability /
 * Official.clerkReliability / counterIntel / fabricated / contradictionFlags 等）。
 */
import type { GameState } from '../types/game';
import { P2_FLAGS } from './p2Modifiers';
import { RECOMMEND_CREDIT_MAX, RECOMMEND_CREDIT_MIN } from './recommendationCredit';
import { PRINCELY_HOUSE_STREAK_REQUIRED } from './princelyHouse';
import { EUNUCH_PRESSURE_THRESHOLD } from './eunuchSuppression';
import { FACTION_MEMORY_FLAGS, GRUDGE_MAX, APPEASE_STREAK_MAX } from './factionMemory';
import { MENTOR_LINK_LIMIT } from './mentorNetwork';
import { COUNTY_ATTACHMENT_MAX, COUNTY_ATTACHMENT_MIN } from './countyAttachment';
import { CASE_BACKLOG_MAX } from './localCaseBacklog';
import { EVENT_TAG_VALUES } from './eventTag';

export interface ValidationIssue {
  /** 分类码，便于诊断脚本精确断言 */
  code: string;
  /** 字段路径，例如 factions.qingliu.stanceTrend */
  field: string;
  message: string;
}

const RELIABILITY_VALUES = new Set(['unreliable', 'normal', 'reliable']);
const COUNTER_INTEL_VALUES = new Set(['evasive', 'careless', 'destroyer']);
const PRINCELY_VALUES = new Set(['quiet', 'active', 'resentful']);
const GENTRY_VALUES = new Set(['single', 'contested', 'weak']);
const NATIONAL_POLICY_VALUES = new Set(['strict_admin', 'rest', 'military', 'culture', 'clan']);
const CORROBORATION_VALUES = new Set(['孤证未足', '另有旁证', '互证相合', '互见抵牾']);
const IMPEACH_SEVERITY_VALUES = new Set(['轻', '中', '重']);
const FACTION_MEMORY_ACTION_VALUES = new Set(['suppress', 'appease']);
const MENTOR_RELATION_VALUES = new Set(['座师', '门生', '同年']);
const MENTOR_STANCE_VALUES = new Set(['protect', 'defect']);

/** 正式版由 import.meta.env.DEV 决定；tsx 诊断脚本下 env 不存在，默认关闭，由诊断显式开启。 */
function isDevBuild(): boolean {
  try {
    const env = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
    return env ? Boolean(env.DEV) : false;
  } catch {
    return false;
  }
}

let enabledOverride: boolean | undefined;

/** 诊断专用：显式覆盖开关。传 undefined 恢复按构建模式判定。 */
export function setValidationEnabled(enabled: boolean | undefined): void {
  enabledOverride = enabled;
}

export function isValidationEnabled(): boolean {
  return enabledOverride ?? isDevBuild();
}

function finiteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function push(issues: ValidationIssue[], code: string, field: string, message: string): void {
  issues.push({ code, field, message });
}

/**
 * 纯只读校验：不写 state、不改引用、不调用任何会推进模拟的函数。
 * 返回问题列表；空数组表示未发现非法值（不代表业务上一定合理）。
 */
export function validateState(state: GameState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const turn = finiteNumber(state.turn) ? state.turn : 0;

  // === 基础数值 ===
  if (!finiteNumber(state.turn) || state.turn < 0) push(issues, 'core.turn', 'turn', '回合数非法');
  if (!finiteNumber(state.year) || state.year < 0) push(issues, 'core.year', 'year', '年数非法');
  if (!finiteNumber(state.treasury) || state.treasury < 0) push(issues, 'finance.treasury', 'treasury', '国库现银为负或非数值');
  if (!finiteNumber(state.grain) || state.grain < 0) push(issues, 'finance.grain', 'grain', '仓廪为非数值');
  if (state.deficit !== undefined && (!finiteNumber(state.deficit) || state.deficit < 0)) {
    push(issues, 'finance.deficit', 'deficit', '亏空台账为负或非数值');
  }
  if (state.stipendArrears !== undefined && (!finiteNumber(state.stipendArrears) || state.stipendArrears < 0)) {
    push(issues, 'finance.stipendArrears', 'stipendArrears', '欠禄台账为负或非数值');
  }
  if (!finiteNumber(state.rebellionPressure) || state.rebellionPressure < 0 || state.rebellionPressure > 100) {
    push(issues, 'finance.rebellionPressure', 'rebellionPressure', '叛乱压力越出 0-100');
  }

  // === 第5项③ 异族亲我倾向（只告警，不改业务值）===
  Object.entries(state.diplomacy ?? {}).forEach(([fid, d]) => {
    if (!d || typeof d !== 'object') return;
    if (d.proOurInclination !== undefined && (!finiteNumber(d.proOurInclination) || d.proOurInclination < 0 || d.proOurInclination > 100)) {
      push(issues, 'inclination.value', `diplomacy.${fid}.proOurInclination`, '亲我倾向越出 0-100');
    }
    if (P2_FLAGS.diplomaticRumor && d.hostage) {
      const h = d.hostage;
      if (h.source !== 'marriage' && h.source !== 'court_debate') {
        push(issues, 'p2.diplomaticRumor', `diplomacy.${fid}.hostage.source`, '质子风闻源枚举非法');
      }
      if (h.factionId !== fid) {
        push(issues, 'p2.diplomaticRumor', `diplomacy.${fid}.hostage.factionId`, '质子风闻源与所属异族不符');
      }
      if (typeof h.memberName !== 'string' || !h.memberName) {
        push(issues, 'p2.diplomaticRumor', `diplomacy.${fid}.hostage.memberName`, '质子风闻对象名为空');
      }
      if (!finiteNumber(h.startTurn) || h.startTurn < 0 || h.startTurn > turn) {
        push(issues, 'p2.diplomaticRumor', `diplomacy.${fid}.hostage.startTurn`, '质子入质回合越界');
      }
    }
  });

  // === 第5项② 禁军营伍风气（只告警，不改业务值）===
  const guard = state.imperialGuard;
  if (guard) {
    if (guard.barrackMood !== undefined && !['disciplined', 'idle', 'nobleCrowded'].includes(guard.barrackMood)) {
      push(issues, 'barrackMood.kind', 'imperialGuard.barrackMood', '营伍风气枚举非法');
    }
    if (guard.barrackDrift !== undefined && (!finiteNumber(guard.barrackDrift) || guard.barrackDrift < -6 || guard.barrackDrift > 6)) {
      push(issues, 'barrackMood.drift', 'imperialGuard.barrackDrift', '营伍漂移分越出 -6~6');
    }
  }

  // === 官职占用：同一官员不得在多个槽位挂名 ===
  const slotOwners = new Map<string, string>();
  const scanSlots = (slots: Record<string, { holderId?: string | null }> | undefined, scope: string) => {
    if (!slots || typeof slots !== 'object') return;
    Object.entries(slots).forEach(([oid, slot]) => {
      const holder = slot?.holderId;
      if (!holder) return;
      const prev = slotOwners.get(holder);
      if (prev && prev !== oid) {
        push(issues, 'office.duplicate', `${scope}.${oid}.holderId`, `官员 ${holder} 同时占用 ${prev} 与 ${oid}`);
      } else {
        slotOwners.set(holder, oid);
      }
    });
  };
  scanSlots(state.centralOffices as Record<string, { holderId?: string | null }> | undefined, 'centralOffices');
  scanSlots(state.localOffices as Record<string, { holderId?: string | null }> | undefined, 'localOffices');

  // === 派系值域 ===
  if (state.factions && typeof state.factions === 'object') {
    Object.entries(state.factions).forEach(([fid, f]) => {
      if (!f || typeof f !== 'object') return;
      if (!finiteNumber(f.favor) || f.favor < 0 || f.favor > 100) {
        push(issues, 'faction.favor', `factions.${fid}.favor`, '派系好感越出 0-100');
      }
      if (!finiteNumber(f.power)) push(issues, 'faction.power', `factions.${fid}.power`, '派系势力非数值');
      if (!finiteNumber(f.eventModifier)) push(issues, 'faction.eventModifier', `factions.${fid}.eventModifier`, '事件修正非数值');
      if (!finiteNumber(f.crisisStage) || f.crisisStage < 0 || f.crisisStage > 2) {
        push(issues, 'faction.crisisStage', `factions.${fid}.crisisStage`, '危机阶段越出 0-2');
      }
      if (P2_FLAGS.stanceTrend) {
        if (f.stanceTrend !== undefined && (!finiteNumber(f.stanceTrend) || f.stanceTrend < -2 || f.stanceTrend > 2)) {
          push(issues, 'p2.stanceTrend', `factions.${fid}.stanceTrend`, '派系倾向越出 [-2,2]');
        }
        // 季度内多笔埋点可累计至 ±2，季末结算时才以 ±0.5 限幅；此处校验的是待结算累计值
        if (f.stanceTrendQuarterDelta !== undefined && (!finiteNumber(f.stanceTrendQuarterDelta) || Math.abs(f.stanceTrendQuarterDelta) > 2)) {
          push(issues, 'p2.stanceTrendDelta', `factions.${fid}.stanceTrendQuarterDelta`, '单季累计倾向越出 ±2');
        }
      }
      if (FACTION_MEMORY_FLAGS.factionGrudge) {
        if (f.factionGrudge !== undefined && (!finiteNumber(f.factionGrudge) || f.factionGrudge < 0 || f.factionGrudge > GRUDGE_MAX)) {
          push(issues, 'faction.grudge', `factions.${fid}.factionGrudge`, `长期积怨越出 0-${GRUDGE_MAX}`);
        }
        if (f.appeaseStreak !== undefined && (!finiteNumber(f.appeaseStreak) || f.appeaseStreak < 0 || f.appeaseStreak > APPEASE_STREAK_MAX)) {
          push(issues, 'faction.appeaseStreak', `factions.${fid}.appeaseStreak`, `姑息惯性越出 0-${APPEASE_STREAK_MAX}`);
        }
        if (f.factionMemoryAction !== undefined && !FACTION_MEMORY_ACTION_VALUES.has(f.factionMemoryAction)) {
          push(issues, 'faction.memoryAction', `factions.${fid}.factionMemoryAction`, '危机处置类别枚举非法');
        }
        if (f.factionIdleSeasons !== undefined && (!finiteNumber(f.factionIdleSeasons) || f.factionIdleSeasons < 0)) {
          push(issues, 'faction.idleSeasons', `factions.${fid}.factionIdleSeasons`, '搁置季数为负或非数值');
        }
      }
    });
  }

  // === 皇子：年龄、储君唯一性 ===
  const checkRoyals = (list: typeof state.royals | undefined, scope: string) => {
    if (!Array.isArray(list)) return;
    let crownPrinceCount = 0;
    list.forEach((r, i) => {
      if (!r || typeof r !== 'object') return;
      const base = `${scope}[${i}]`;
      if (!finiteNumber(r.age) || r.age < 0 || r.age > 120) {
        push(issues, 'royal.age', `${base}.age`, '宗室年龄非法');
      }
      if (!finiteNumber(r.health) || r.health < 0 || r.health > 100) {
        push(issues, 'royal.health', `${base}.health`, '宗室健康越出 0-100');
      }
      if (r.isCrownPrince) {
        crownPrinceCount += 1;
        if (!r.alive) push(issues, 'royal.deadCrownPrince', `${base}.isCrownPrince`, '已故宗室仍标记储君');
        if (r.relation !== '皇子') push(issues, 'royal.nonPrinceHeir', `${base}.isCrownPrince`, '非皇子被标记为储君');
      }
      if (P2_FLAGS.princelyHouse && r.princelyHouse) {
        const house = r.princelyHouse;
        if (house.pattern !== undefined && !PRINCELY_VALUES.has(house.pattern)) {
          push(issues, 'p2.princelyHouse', `${base}.princelyHouse.pattern`, '潜邸标签枚举非法');
        }
        if (house.candidate !== undefined && !PRINCELY_VALUES.has(house.candidate)) {
          push(issues, 'p2.princelyHouse', `${base}.princelyHouse.candidate`, '潜邸候选枚举非法');
        }
        if (house.streak !== undefined && (!finiteNumber(house.streak) || house.streak < 0 || house.streak > PRINCELY_HOUSE_STREAK_REQUIRED)) {
          push(issues, 'p2.princelyHouse', `${base}.princelyHouse.streak`, '潜邸滞回计数越界');
        }
        if (house.sinceTurn !== undefined && (!finiteNumber(house.sinceTurn) || house.sinceTurn < 0 || house.sinceTurn > turn)) {
          push(issues, 'p2.princelyHouse', `${base}.princelyHouse.sinceTurn`, '潜邸起始回合越界');
        }
      }
      if (P2_FLAGS.royalResidence && r.peerage) {
        const kind = r.peerage.residenceKind;
        if (kind !== undefined && kind !== 'near' && kind !== 'inland' && kind !== 'frontier') {
          push(issues, 'p2.royalResidence', `${base}.peerage.residenceKind`, '藩王居地档位枚举非法');
        }
        if (r.peerage.residencePrefectureId !== undefined && typeof r.peerage.residencePrefectureId !== 'string') {
          push(issues, 'p2.royalResidence', `${base}.peerage.residencePrefectureId`, '藩王居地州府ID非字符串');
        }
        if (r.peerage.residenceCountyId !== undefined && typeof r.peerage.residenceCountyId !== 'string') {
          push(issues, 'p2.royalResidence', `${base}.peerage.residenceCountyId`, '藩王就藩县ID非字符串');
        }
        if (kind !== undefined && r.peerage.residencePrefectureId === undefined && r.peerage.residenceCountyId === undefined) {
          push(issues, 'p2.royalResidence', `${base}.peerage.residencePrefectureId`, '已定居地档位但缺州府或就藩县ID');
        }
      }
    });
    if (crownPrinceCount > 1) {
      push(issues, 'royal.multipleHeirs', scope, `同时存在 ${crownPrinceCount} 位储君`);
    }
  };
  checkRoyals(state.royals, 'royals');
  checkRoyals(state.externalRelatives, 'externalRelatives');

  // === 县配置 ===
  if (state.counties && typeof state.counties === 'object') {
    Object.entries(state.counties).forEach(([cid, c]) => {
      if (!c || typeof c !== 'object') return;
      const base = `counties.${cid}`;
      if (state.daos && c.daoId && !state.daos[c.daoId as keyof typeof state.daos]) {
        push(issues, 'county.daoRef', `${base}.daoId`, '所属道不存在');
      }
      if (state.prefectures && c.prefectureId && !state.prefectures[c.prefectureId]) {
        push(issues, 'county.prefectureRef', `${base}.prefectureId`, '所属州府不存在');
      }
      if (c.daoId !== state.daos?.[c.daoId as keyof typeof state.daos]?.id) {
        // 允许旧档 daoId 仅作字符串索引；此处只校验显式不一致（定义存在但 id 不同）
        const def = state.daos?.[c.daoId as keyof typeof state.daos];
        if (def && def.id !== c.daoId) push(issues, 'county.daoIdMismatch', `${base}.daoId`, '县的道索引与定义 id 不一致');
      }
      // 县令实体化一致性——有县令姓名则必须能在 officials 找到对应实体
      if (c.magistrateName && c.vacantSeasons === 0) {
        const magId = c.magistrateOfficialId ?? c.magistrateId;
        if (!magId || !state.officials?.[magId]) {
          push(issues, 'county.magistrateEntity', `${base}.magistrateOfficialId`, '在任县令缺少官员实体，卷宗不可查');
        } else {
          const magOff = state.officials[magId];
          // 知县席位为 county:<id>（不带 :marshal），与县尉分号，避免轮转跨文武轨道
          const magExpected = `county:${c.id}`;
          if (magOff.officeId && magOff.officeId !== magExpected) {
            push(issues, 'county.magistrateOfficeId', `${base}.magistrateOfficialId`,
              `县令 officeId 应为 ${magExpected}（与县尉分号），实为 ${magOff.officeId}`);
          }
        }
      }
      // 县尉实体化一致性——普通县在任县尉须能在 officials 找到对应实体
      if (c.type === '县' && c.marshalName) {
        const marId = c.marshalOfficialId ?? c.marshalId;
        if (!marId || !state.officials?.[marId]) {
          push(issues, 'county.marshalEntity', `${base}.marshalOfficialId`, '在任县尉缺少官员实体，卷宗不可查');
        } else {
          const marOff = state.officials[marId];
          // 县尉席位为 county:<id>:marshal，武职；与知县双向唯一
          const marExpected = `county:${c.id}:marshal`;
          if (marOff.officeId && marOff.officeId !== marExpected) {
            push(issues, 'county.marshalOfficeId', `${base}.marshalOfficialId`,
              `县尉 officeId 应为 ${marExpected}（与知县分号），实为 ${marOff.officeId}`);
          }
          const magId = c.magistrateOfficialId ?? c.magistrateId;
          if (magId && magId === marId) {
            push(issues, 'county.seatCollision', `${base}.marshalOfficialId`, '知县与县尉平铺字段指向同一官员实体');
          }
        }
      }
      if (!finiteNumber(c.morale) || c.morale < 0 || c.morale > 100) push(issues, 'county.morale', `${base}.morale`, '民心越出 0-100');
      if (!finiteNumber(c.security) || c.security < 0 || c.security > 100) push(issues, 'county.security', `${base}.security`, '治安越出 0-100');
      if (!finiteNumber(c.hiddenLandRate) || c.hiddenLandRate < 0 || c.hiddenLandRate > 0.55) {
        push(issues, 'county.hiddenLandRate', `${base}.hiddenLandRate`, '隐田率越出 0-0.55');
      }
      if (P2_FLAGS.gentryPattern) {
        if (c.gentryPattern !== undefined && !GENTRY_VALUES.has(c.gentryPattern)) {
          push(issues, 'p2.gentryPattern', `${base}.gentryPattern`, '乡绅格局枚举非法');
        }
        if (c.gentryPatternCandidate !== undefined && !GENTRY_VALUES.has(c.gentryPatternCandidate)) {
          push(issues, 'p2.gentryPattern', `${base}.gentryPatternCandidate`, '乡绅候选枚举非法');
        }
        if (c.gentryPatternStreak !== undefined && (!finiteNumber(c.gentryPatternStreak) || c.gentryPatternStreak < 0 || c.gentryPatternStreak > 2)) {
          push(issues, 'p2.gentryPattern', `${base}.gentryPatternStreak`, '乡绅滞回计数越出 0-2');
        }
      }
      if (P2_FLAGS.countyAttachment) {
        if (c.magistrateAttachment !== undefined && (
          !finiteNumber(c.magistrateAttachment) ||
          c.magistrateAttachment < COUNTY_ATTACHMENT_MIN ||
          c.magistrateAttachment > COUNTY_ATTACHMENT_MAX
        )) {
          push(issues, 'county.attachment', `${base}.magistrateAttachment`, '县令地方依附度越出 0-100');
        }
        if (c.attachmentHolderId !== undefined && c.attachmentHolderId !== null && typeof c.attachmentHolderId !== 'string') {
          push(issues, 'county.attachmentHolder', `${base}.attachmentHolderId`, '依附归属并非字符串或 null');
        }
        if (c.attachmentTransferShockTurn !== undefined && (
          !finiteNumber(c.attachmentTransferShockTurn) ||
          c.attachmentTransferShockTurn < 0 ||
          c.attachmentTransferShockTurn > turn
        )) {
          push(issues, 'county.transferShock', `${base}.attachmentTransferShockTurn`, '转任脉冲回合越界');
        }
      }
      if (P2_FLAGS.localCaseBacklog) {
        if (c.caseBacklog !== undefined && (!finiteNumber(c.caseBacklog) || c.caseBacklog < 0 || c.caseBacklog > CASE_BACKLOG_MAX)) {
          push(issues, 'county.caseBacklog', `${base}.caseBacklog`, `地方积案越出 0-${CASE_BACKLOG_MAX}`);
        }
        if (c.caseBacklogLastFlareTurn !== undefined && (
          !finiteNumber(c.caseBacklogLastFlareTurn) ||
          c.caseBacklogLastFlareTurn < 0 ||
          c.caseBacklogLastFlareTurn > turn
        )) {
          push(issues, 'county.caseBacklogFlare', `${base}.caseBacklogLastFlareTurn`, '积案发酵回合越界');
        }
      }
    });
  }

  // === 官员可选字段 ===
  if (state.officials && typeof state.officials === 'object') {
    Object.entries(state.officials).forEach(([oid, o]) => {
      if (!o || typeof o !== 'object') return;
      const base = `officials.${oid}`;
      if (!finiteNumber(o.age) || o.age < 0 || o.age > 120) push(issues, 'official.age', `${base}.age`, '官员年龄非法');
      if (!finiteNumber(o.loyalty) || o.loyalty < 0 || o.loyalty > 100) push(issues, 'official.loyalty', `${base}.loyalty`, '忠诚越出 0-100');
      if (!finiteNumber(o.corruption) || o.corruption < 0 || o.corruption > 100) push(issues, 'official.corruption', `${base}.corruption`, '贪腐越出 0-100');
      if (P2_FLAGS.recommendationCredit && o.recommendationCredit !== undefined) {
        if (!finiteNumber(o.recommendationCredit) || o.recommendationCredit < RECOMMEND_CREDIT_MIN || o.recommendationCredit > RECOMMEND_CREDIT_MAX) {
          push(issues, 'p2.recommendationCredit', `${base}.recommendationCredit`, '举荐信用越界');
        }
      }
      if (o.patronId !== undefined && o.patronId && !state.officials[o.patronId]) {
        push(issues, 'official.patronRef', `${base}.patronId`, '举荐人/座师指向不存在的官员');
      }
      if (o.clerkReliability !== undefined && !RELIABILITY_VALUES.has(o.clerkReliability)) {
        push(issues, 'intel.clerkReliability', `${base}.clerkReliability`, '承办官可靠度枚举非法');
      }
      if (o.counterIntel !== undefined && !COUNTER_INTEL_VALUES.has(o.counterIntel)) {
        push(issues, 'intel.counterIntel', `${base}.counterIntel`, '反侦察特质枚举非法');
      }
      if (FACTION_MEMORY_FLAGS.mentorNetwork && o.examCohort !== undefined) {
        if (!finiteNumber(o.examCohort) || o.examCohort < 0 || o.examCohort > 5) {
          push(issues, 'mentor.examCohort', `${base}.examCohort`, '科举同年批次越界');
        }
      }
    });
  }

  // === 国是方针 ===
  if (P2_FLAGS.nationalPolicy && state.nationalPolicy) {
    const np = state.nationalPolicy;
    if (!NATIONAL_POLICY_VALUES.has(np.id)) push(issues, 'p2.nationalPolicy', 'nationalPolicy.id', '国策枚举非法');
    if (!finiteNumber(np.changeCount) || np.changeCount < 0) push(issues, 'p2.nationalPolicy', 'nationalPolicy.changeCount', '改策次数为负或非数值');
    if (!finiteNumber(np.sinceTurn) || np.sinceTurn < 0 || np.sinceTurn > turn) {
      push(issues, 'p2.nationalPolicy', 'nationalPolicy.sinceTurn', '国策起始回合越界');
    }
  }

  // === 情报 / 密档 ===
  if (state.intelligence) {
    const intel = state.intelligence;
    if (!finiteNumber(intel.level) || intel.level < 0 || intel.level > 3) {
      push(issues, 'intel.level', 'intelligence.level', '皇城司等级越出 0-3');
    }
    (intel.gouDangOfficers ?? []).forEach((g, i) => {
      if (!g || typeof g !== 'object') return;
      if (g.reliability !== undefined && !RELIABILITY_VALUES.has(g.reliability)) {
        push(issues, 'intel.gouDangReliability', `intelligence.gouDangOfficers[${i}].reliability`, '勾当官可靠度枚举非法');
      }
    });
    const checkTurnMap = (map: Record<string, number> | undefined, field: string, code: string) => {
      if (!map || typeof map !== 'object') return;
      Object.entries(map).forEach(([key, value]) => {
        if (!finiteNumber(value) || value < 0 || value > turn) {
          push(issues, code, `${field}.${key}`, '回合标记越界或非数值');
        }
      });
    };
    checkTurnMap(intel.contradictionFlags, 'intelligence.contradictionFlags', 'intel.contradictionFlag');
    checkTurnMap(intel.evidenceBurns, 'intelligence.evidenceBurns', 'intel.evidenceBurn');
    // 第6项① 宫闱联络：开关关闭时字段存在也不校验（视为旧档静默忽略）
    if (P2_FLAGS.palaceLiaison) {
      if (intel.palaceLiaisonLastTurn !== undefined
        && (!finiteNumber(intel.palaceLiaisonLastTurn) || intel.palaceLiaisonLastTurn < 0 || intel.palaceLiaisonLastTurn > turn)) {
        push(issues, 'intel.palaceLiaison', 'intelligence.palaceLiaisonLastTurn', '宫闱风闻回合越界');
      }
      checkTurnMap(intel.palaceLiaisonLeakLastTurn, 'intelligence.palaceLiaisonLeakLastTurn', 'intel.palaceLiaison');
    }

    (intel.surveillanceLog ?? []).forEach((l, i) => {
      if (!l || typeof l !== 'object') return;
      const base = `intelligence.surveillanceLog[${i}]`;
      if (l.intelLevel !== undefined && ![1, 2, 3].includes(l.intelLevel)) {
        push(issues, 'intel.level', `${base}.intelLevel`, '密档等级枚举非法');
      }
      if (l.reliability !== undefined && (!finiteNumber(l.reliability) || l.reliability < 0 || l.reliability > 100)) {
        push(issues, 'intel.reliability', `${base}.reliability`, '密档可靠度越出 0-100');
      }
      if (l.fabricated !== undefined && typeof l.fabricated !== 'boolean') {
        push(issues, 'intel.fabricated', `${base}.fabricated`, '构陷标记非布尔值');
      }
      if (l.claimKey !== undefined && typeof l.claimKey !== 'string') {
        push(issues, 'intel.claimKey', `${base}.claimKey`, '线索键非字符串');
      }
      if (l.reportKind !== undefined && !['urgent', 'scout', 'merit'].includes(l.reportKind)) {
        push(issues, 'frontierReport.kind', `${base}.reportKind`, '边报三分类枚举非法');
      }
      if (l.reportInflation !== undefined && ![0, 1, 2, 3].includes(l.reportInflation)) {
        push(issues, 'frontierReport.inflation', `${base}.reportInflation`, '边报注水档越出 0-3');
      }
      (l.refKeys ?? []).forEach((k) => {
        if (typeof k !== 'string' || !k.startsWith('official:')) return;
        const oid = k.slice('official:'.length);
        if (oid && state.officials && !state.officials[oid]) {
          // 历史密档允许目标离任后从官员表移除，只告警不修正
          push(issues, 'intel.ref', `${base}.refKeys`, `密档引用了不存在的官员 ${oid}`);
        }
      });
    });
  }

  // 宦官连续打压计数
  if (state.eunuchPressureStreak !== undefined && (!finiteNumber(state.eunuchPressureStreak) || state.eunuchPressureStreak < 0 || state.eunuchPressureStreak > 20)) {
    push(issues, 'eunuch.pressureStreak', 'eunuchPressureStreak', `连续打压计数越界（阈值 ${EUNUCH_PRESSURE_THRESHOLD}）`);
  }

  // === 三法司案 ===
  (state.impeachments ?? []).forEach((c, i) => {
    if (!c || typeof c !== 'object') return;
    const base = `impeachments[${i}]`;
    if (c.targetOfficialId && state.officials && !state.officials[c.targetOfficialId]) {
      push(issues, 'impeach.targetRef', `${base}.targetOfficialId`, '弹劾目标指向不存在的官员');
    }
    if (c.corroborationNote !== undefined && !CORROBORATION_VALUES.has(c.corroborationNote)) {
      push(issues, 'intel.corroborationNote', `${base}.corroborationNote`, '互证定性枚举非法');
    }
    if (c.severity !== undefined && !IMPEACH_SEVERITY_VALUES.has(c.severity)) {
      push(issues, 'impeach.severity', `${base}.severity`, '罪名分档枚举非法');
    }
    if (c.frameSuspected !== undefined && typeof c.frameSuspected !== 'boolean') {
      push(issues, 'intel.frameSuspected', `${base}.frameSuspected`, '构陷嫌疑标记非布尔值');
    }
    if (FACTION_MEMORY_FLAGS.mentorNetwork && c.mentorLinks !== undefined) {
      if (!Array.isArray(c.mentorLinks) || c.mentorLinks.length > MENTOR_LINK_LIMIT) {
        push(issues, 'mentor.linkLimit', `${base}.mentorLinks`, `师门联动条数越界（上限 ${MENTOR_LINK_LIMIT}）`);
      } else {
        const seen = new Set<string>();
        c.mentorLinks.forEach((l, li) => {
          const lb = `${base}.mentorLinks[${li}]`;
          if (!l || typeof l !== 'object') return;
          if (!MENTOR_RELATION_VALUES.has(l.relation)) push(issues, 'mentor.relation', `${lb}.relation`, '师门关系枚举非法');
          if (!MENTOR_STANCE_VALUES.has(l.stance)) push(issues, 'mentor.stance', `${lb}.stance`, '师门立场枚举非法');
          if (seen.has(l.officialId)) push(issues, 'mentor.duplicate', lb, '同一官员重复参与联动');
          seen.add(l.officialId);
          if (state.officials && !state.officials[l.officialId]) {
            push(issues, 'mentor.ref', `${lb}.officialId`, '师门联动指向不存在的官员');
          }
        });
      }
    }
  });

  // === 第7项：终局史笔 ===
  if (P2_FLAGS.eventTag) {
    (state.chronicle ?? []).forEach((rec, i) => {
      if (rec?.eventTag !== undefined && !EVENT_TAG_VALUES.includes(rec.eventTag as typeof EVENT_TAG_VALUES[number])) {
        push(issues, 'eventTag.enum', `chronicle[${i}].eventTag`, '事件定性标签枚举非法');
      }
    });
  }
  if (P2_FLAGS.juannaEarmark && state.legacy?.juannaEarmarked !== undefined) {
    const earmarked = state.legacy.juannaEarmarked;
    const stain = state.legacy.juannaOfficesSold ?? 0;
    if (!finiteNumber(earmarked) || earmarked < 0 || earmarked > stain) {
      push(issues, 'juanna.earmark', 'legacy.juannaEarmarked', '鬻爵定向笔数越界（不得为负或超过捐纳笔数）');
    }
  }
  if (state.legacy?.territoriesAnnexed !== undefined) {
    const annexed = state.legacy.territoriesAnnexed;
    const expanded = state.legacy.territoriesExpanded ?? 0;
    if (!finiteNumber(annexed) || annexed < 0 || annexed > expanded) {
      push(issues, 'legacy.territoriesAnnexed', 'legacy.territoriesAnnexed', '实土处数越界（不得为负或超过累计拓地数）');
    }
  }

  return issues;
}

/**
 * 开发态季末校验入口。正式版直接短路，不构造问题列表、不打印日志。
 * 只告警、不修复：调用方拿到的 state 与传入时完全一致。
 */
export function runSeasonValidation(state: GameState): ValidationIssue[] {
  if (!isValidationEnabled()) return [];
  const issues = validateState(state);
  if (issues.length > 0) {
    const lines = issues.slice(0, 20).map((i) => `  - [${i.code}] ${i.field}: ${i.message}`);
    console.warn(`[validateState] 第 ${state.turn} 季发现 ${issues.length} 项状态异常（仅告警，不修改状态）：\n${lines.join('\n')}`);
    if (issues.length > 20) console.warn(`[validateState] ……另有 ${issues.length - 20} 项未展开`);
  }
  return issues;
}
