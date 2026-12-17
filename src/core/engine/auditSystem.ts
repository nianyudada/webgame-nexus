/**
 * 地方官回京述职系统（2026-11-21 改版）
 *
 * 规则（用户确认）：
 *  1) 七道按距京兆府远近排序，依次轮转，每季沿序列推进指针、取三道。
 *  2) 边境道（朔方/瀚宁/泰宁）至少半年（=2季）轮到一人，不限层级，道州县三级皆可。
 *  3) 每季必有 3 名在任地方官，绝不产生空缺条目；岗位空缺则顺延取该道下一在任官。
 *  4) 同一官员述职后记入历史，优先从从未述职者中挑选，尽量人人有机会。
 *  5) 在满足上述前提下，尽量维持道/府/县三级各一。
 *  6) 地方文武皆须述职；京畿道道级长官常驻上朝不述职；开战之道的武官留镇前线不述职。
 *  7) 述职名单每季重生成：当季未召见者季末即返任所，下季另换新人，不在京积压。
 *
 * 述职官员当季在澄闻殿「述职」栏可召见问询（复用 summonDialogue 对话机制）。
 */
import { AuditVisit, DaoId, GameState } from '../types/game';
import { SeededRng } from './rng';
import { displayOfficialLabel } from './officeLabel';

/** 七道按距京兆府（京畿道，地图坐标 430,255）的欧氏距离升序 */
export const DAO_AUDIT_ORDER: DaoId[] = [
  'jingji',    // 0   京兆府所在
  'shuofang',  // 111 北部边境（北狄）
  'taining',   // 140 南方（南蛮）
  'xuanhe',    // 190 东南
  'chengping', // 190 西南
  'qinglan',   // 195 东部沿海
  'hanning',   // 198 西北边境（西戎）
];

/** 边境道：半年保底覆盖朔方/瀚宁/泰宁（剧情三边：北狄/西戎/南蛮） */
const FRONTIER_DAOS: DaoId[] = ['shuofang', 'hanning', 'taining'];
/** 半年 = 2 季 */
const FRONTIER_GUARD_TURNS = 2;

const factionOfDao = (d: DaoId): string =>
  d === 'shuofang' ? '北狄' : d === 'hanning' ? '西戎' : d === 'taining' ? '南蛮' : '';

/** 一名可述职候选的地方官（道/府/县级，均为在任且有实职者） */
interface AuditCandidate {
  level: AuditVisit['level'];
  stableKey: string;   // 防重复用的稳定标识（县级仍用 mag_/mar_ 平铺 ID，保持历史连续）
  officialId: string;  // 真实 officials 字典 id；2026-12-09 起县级官也已实体化，故一律填真实 id（缺档兜底才留空）
  name: string;
  officeLabel: string;
  countyType?: '县' | '寨' | '堡';
  countySeat?: 'magistrate' | 'marshal'; // 2026-12-09：县级述职区分知县/县尉
  isMilitary?: boolean; // 是否武官：开战之道的武官不列入述职候选
}

/** 汇总某一道某层级所有在任候选（岗位空缺自动跳过，不产生空条目） */
function candidatesFor(state: GameState, daoId: DaoId, level: AuditVisit['level']): AuditCandidate[] {
  const dao = state.daos[daoId];
  if (!dao) return [];
  const out: AuditCandidate[] = [];

  if (level === '道') {
    // 京畿道道级文武官（观察使/防御使）常驻京中上朝，不回京述职
    if (daoId === 'jingji') return [];
    // 道级文武皆可述职（观察/安抚使、防御使、经略使、转运使、监察御史）
    // 转运使为户部差遣、驻道办事，官序四级半；监察御史四级、直属中丞但仍列道级述职序列。
    // 京畿监察御史按京畿道长官惯例常驻上朝、不回京述职（上面 jingji 提前 return 已覆盖）。
    const milIds = [dao.militaryOfficeId, dao.expeditionOfficeId].filter((x): x is string => !!x);
    const officeIds = [dao.civilOfficeId, ...milIds, dao.transportOfficeId, dao.censorOfficeId].filter((x): x is string => !!x);
    for (const officeId of officeIds) {
      const holderId = state.localOffices[officeId]?.holderId;
      const off = holderId ? state.officials[holderId] : undefined;
      if (off && off.status === 'active') {
        out.push({ level, stableKey: off.id, officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(state, off) || `${dao.name}长官`, isMilitary: milIds.includes(officeId) });
      }
    }
  } else if (level === '府') {
    // 府/州/军文武皆可述职：知府/知州(gov) + 钤辖/都监/知军(mil)
    for (const p of Object.values(state.prefectures)) {
      if (p.daoId !== daoId) continue;
      const officeIds = [p.governorOfficeId, p.militaryOfficeId].filter((x): x is string => !!x);
      for (const officeId of officeIds) {
        const holderId = state.localOffices[officeId]?.holderId;
        const off = holderId ? state.officials[holderId] : undefined;
        if (off && off.status === 'active') {
          out.push({ level, stableKey: off.id, officialId: off.id, name: off.name, officeLabel: displayOfficialLabel(state, off) || `${p.name}长官`, isMilitary: officeId === p.militaryOfficeId });
        }
      }
    }
  } else {
    // 2026-12-09：知县与县尉均已实体化进 officials（officeId=county:<countyId>，id 即平铺 mag_/mar_ ID）。
    // 候选池同时纳入两席，officialId 填真实 id，使述职问对复用真实卷宗（黑箱字段/立场信号/召见次数生效）。
    // stableKey 仍用平铺 ID 以保持 auditHistory 历史连续；县尉仅在普通县（寨/堡为武职、无县尉）纳入。
    for (const c of Object.values(state.counties)) {
      if (c.daoId !== daoId) continue;
      if (c.magistrateId && c.magistrateName) {
        const magTitle = c.type === '寨' ? '寨主' : c.type === '堡' ? '堡监押' : '知县';
        const magId = c.magistrateOfficialId ?? c.magistrateId;
        out.push({
          level,
          stableKey: c.magistrateId,
          officialId: state.officials[magId]?.status === 'active' ? magId : '',
          name: c.magistrateName,
          officeLabel: `${c.name}${magTitle}`,
          countyType: c.type,
          countySeat: 'magistrate',
          isMilitary: c.type === '寨' || c.type === '堡',
        });
      }
      if (c.type === '县' && c.marshalId && c.marshalName) {
        const marId = c.marshalOfficialId ?? c.marshalId;
        out.push({
          level,
          stableKey: c.marshalId,
          officialId: state.officials[marId]?.status === 'active' ? marId : '',
          name: c.marshalName,
          officeLabel: `${c.name}县尉`,
          countyType: c.type,
          countySeat: 'marshal',
          isMilitary: true,
        });
      }
    }
  }
  return out;
}

/** 从候选里挑一人：优先从未述职者中挑；若都述职过，挑最久未述职的 */
function pickCandidate(
  candidates: AuditCandidate[],
  history: string[],
  rng: SeededRng,
): AuditCandidate | undefined {
  if (!candidates.length) return undefined;
  // 未述职者优先
  const fresh = candidates.filter((c) => !history.includes(c.stableKey));
  const pool = fresh.length ? fresh : candidates;
  return pool[Math.floor(rng.next() * pool.length)];
}

/** 生成每季述职名单 */
export function generateQuarterlyAudits(state: GameState, rng: SeededRng): AuditVisit[] {
  const turn = state.turn;
  const history = state.auditHistory ?? [];
  const cursor = ((state.auditRotationCursor ?? 0) % DAO_AUDIT_ORDER.length + DAO_AUDIT_ORDER.length) % DAO_AUDIT_ORDER.length;
  const frontierLast = state.auditFrontierLastTurn ?? {};

  // 开战之道：其武官须留镇前线，不参与回京述职（文官不受限）
  const warDaos = new Set((state.campaigns ?? []).map((c) => c.daoId).filter(Boolean));
  const poolFor = (daoId: DaoId, lv: AuditVisit['level'], used: Set<string>): AuditCandidate[] =>
    candidatesFor(state, daoId, lv).filter((c) => !used.has(c.stableKey) && !(c.isMilitary && warDaos.has(daoId)));

  // === 第 1 步：按距离序取本季三道（环形连续三位） ===
  const selectedDaos: DaoId[] = [];
  for (let i = 0; i < 3; i++) selectedDaos.push(DAO_AUDIT_ORDER[(cursor + i) % DAO_AUDIT_ORDER.length]);

  // === 第 2 步：边境半年保底——若近两季无边境述职，选一名边境道替入 ===
  const hasFrontierThisSeason = selectedDaos.some((d) => FRONTIER_DAOS.includes(d));
  const lastFrontierTurn = Math.max(...FRONTIER_DAOS.map((d) => frontierLast[d] ?? -Infinity));
  if (!hasFrontierThisSeason && turn - lastFrontierTurn >= FRONTIER_GUARD_TURNS) {
    // 挑最久没述职的边境道
    const overdue = [...FRONTIER_DAOS].sort((a, b) => (frontierLast[a] ?? -Infinity) - (frontierLast[b] ?? -Infinity));
    const frontierDao = overdue[0];
    // 替换掉本季三道中距京兆府最远的一道（保留近处道优先述职）
    const replaceIdx = selectedDaos
      .map((d, i) => ({ d, i }))
      .sort((a, b) => DAO_AUDIT_ORDER.indexOf(b.d) - DAO_AUDIT_ORDER.indexOf(a.d))[0].i;
    selectedDaos[replaceIdx] = frontierDao;
  }

  // === 第 3 步：为每个入选道挑人，尽量维持道/府/县各一，绝不空缺 ===
  const levelPlan: AuditVisit['level'][] = ['道', '府', '县'];
  const usedKeys = new Set<string>(history.slice(-12)); // 本季内避免两人同层级撞车外，也尽量避开近期述职者
  const picked: { daoId: DaoId; cand: AuditCandidate; level: AuditVisit['level'] }[] = [];

  // 先按 levelPlan 逐个道试；某道某级无候选则顺延其他级；同一级已被占则换级
  const assignedLevels = new Set<AuditVisit['level']>();
  const deferred: DaoId[] = [];
  selectedDaos.forEach((daoId, idx) => {
    const want = levelPlan[idx];
    const order: AuditVisit['level'][] = [want, ...levelPlan.filter((l) => l !== want)];
    let chosen: { cand: AuditCandidate; level: AuditVisit['level'] } | undefined;
    for (const lv of order) {
      if (assignedLevels.has(lv)) continue;
      const pool = poolFor(daoId, lv, usedKeys);
      const cand = pickCandidate(pool, history, rng);
      if (cand) { chosen = { cand, level: lv }; break; }
    }
    if (chosen) {
      picked.push({ daoId, ...chosen });
      assignedLevels.add(chosen.level);
      usedKeys.add(chosen.cand.stableKey);
    } else {
      deferred.push(daoId);
    }
  });

  // 兜底：若还有道没选到人（层级都被占或全空缺），放宽层级限制从该道任意在任官取
  for (const daoId of deferred) {
    for (const lv of levelPlan) {
      const pool = poolFor(daoId, lv, usedKeys);
      const cand = pickCandidate(pool, history, rng);
      if (cand) {
        picked.push({ daoId, cand, level: lv });
        usedKeys.add(cand.stableKey);
        break;
      }
    }
  }

  // 极端兜底：在任候选仍不足三人时，从全部七道所有在任官里补齐（绝不产生空条目）
  if (picked.length < 3) {
    for (const daoId of DAO_AUDIT_ORDER) {
      if (picked.length >= 3) break;
      for (const lv of levelPlan) {
        if (picked.length >= 3) break;
        const pool = poolFor(daoId, lv, usedKeys);
        const cand = pickCandidate(pool, history, rng);
        if (cand) {
          picked.push({ daoId, cand, level: lv });
          usedKeys.add(cand.stableKey);
        }
      }
    }
  }

  // === 第 4 步：组装 AuditVisit，写入述职历史与轮转游标 ===
  const newStableKeys: string[] = [];
  const frontierTurns: Partial<Record<DaoId, number>> = { ...frontierLast };
  const audits: AuditVisit[] = picked.slice(0, 3).map(({ daoId, cand, level }) => {
    const dao = state.daos[daoId];
    const isFrontier = FRONTIER_DAOS.includes(daoId) || !!dao?.isFrontier;
    newStableKeys.push(cand.stableKey);
    if (FRONTIER_DAOS.includes(daoId)) frontierTurns[daoId] = turn;
    return {
      id: `audit_${turn}_${daoId}_${level}`,
      level,
      officialId: cand.officialId,
      stableKey: cand.stableKey,
      officialName: cand.name,
      officeLabel: cand.officeLabel || `${dao?.name ?? ''}${level}长官`,
      daoId,
      daoName: dao?.name ?? '该道',
      isFrontier,
      borderNote: isFrontier
        ? `${dao?.name ?? '该道'}乃${factionOfDao(daoId)}前沿，陛下可于澄闻殿召见${cand.name}，问询边境兵事与备战情形。`
        : undefined,
      questioned: false,
      countyType: cand.countyType,
      countySeat: cand.countySeat,
      // 县级官卷宗：stableKey 即 county.mag_* / mar_* 平铺 ID，据此反查 countyId（知县/县尉均可）
      countyId: level === '县'
        ? Object.values(state.counties).find((c) =>
            (c.magistrateId && c.magistrateId === cand.stableKey) ||
            (c.marshalId && c.marshalId === cand.stableKey))?.id
        : undefined,
    };
  });

  state.auditRotationCursor = (cursor + 3) % DAO_AUDIT_ORDER.length;
  state.auditHistory = [...history, ...newStableKeys].slice(-80);
  state.auditHistoryDetail = [
    ...(state.auditHistoryDetail ?? []),
    ...newStableKeys.map((key) => ({ key, turn })),
  ].slice(-120);
  state.auditFrontierLastTurn = frontierTurns;

  return audits;
}

/**
 * "近一年述职"提示：口径为最近四季；开局不足四季时按实际已结算季数描述。
 * 返回 undefined 表示最近窗口内未曾轮番回京述职。
 */
export function recentAuditNote(state: GameState, stableKey?: string): string | undefined {
  if (!stableKey) return undefined;
  const windowStart = Math.max(1, state.turn - 3);
  const detail = state.auditHistoryDetail ?? [];
  const turns = [...new Set(detail.filter((d) => d.key === stableKey && d.turn >= windowStart && d.turn <= state.turn).map((d) => d.turn))];
  if (turns.length === 0) return undefined;
  const span = Math.min(4, state.turn);
  return `近${span}季内曾循例回京述职（第${turns.join('、')}季）`;
}

/** 太监季初述职提醒文案（有边境道时用边境口吻，否则常规口吻） */
export function buildAuditReminder(state: GameState, audits: AuditVisit[]): string {
  const eunuch = state.tutorial?.eunuchName ?? '王谨';
  const frontier = audits.find((a) => a.isFrontier);
  if (frontier) {
    const names = audits.map((a) => `${a.daoName}${a.level}官${a.officialName}`).join('、');
    return `${eunuch}躬身禀道：「启禀陛下：本季回京述职的是${names}。${frontier.borderNote ?? ''}」`;
  }
  const daoNames = audits.map((a) => a.daoName).join('、');
  return `${eunuch}躬身禀道：「启禀陛下：本季${daoNames}的地方官已循例回京述职，候于澄闻殿。陛下可召见问询地方民情、田赋与刑狱。」`;
}
