/**
 * 中央官部务实绩台账（2026-12-08）
 *
 * 中央官无辖区，三载考课原只能回退到 admin/corruption 凭属性打分。
 * 本模块给六部/枢密等中央官补一条可观测的部务线：奏章办结、赈济到账、
 * 工程竣工、战事结果。每条 deed 只记客观事实与权重，不写定性评语。
 *
 * 设计约束：
 * - dutyDeeds 为 Official 上的可选字段，旧档缺省时证据函数返回 null，
 *   appraisalScore 的 delta 保持 0，旧档分数一分不动。
 * - 台账上限 120 条，超出丢最旧；三载考课窗口 12 季足够覆盖。
 * - 本模块只做纯数据与查询，不改 state（写入由调用方持有 state 引用时执行）。
 */
import { CentralOfficeId, DutyDeed, GameState, Official } from '../types/game';

const DUTY_DEED_LIMIT = 120;
/** 与三年一考周期对齐（simulation.ts 的 12 季） */
export const DUTY_WINDOW_SEASONS = 12;

/** 往某中央官职现任者记一笔部务实绩；无在任者则静默忽略 */
export function noteDutyDeed(
  state: GameState,
  officeId: CentralOfficeId,
  deed: Omit<DutyDeed, 'officeId'>,
): void {
  const holderId = state.centralOffices[officeId]?.holderId;
  if (!holderId) return;
  const off = state.officials[holderId];
  if (!off || off.status !== 'active') return;
  const list = off.dutyDeeds ?? (off.dutyDeeds = []);
  list.push({ ...deed, officeId });
  if (list.length > DUTY_DEED_LIMIT) list.splice(0, list.length - DUTY_DEED_LIMIT);
}

/** 枢密院口径：优先枢密使，缺员则由同知枢密院事代理 */
export function noteShumiDuty(state: GameState, deed: Omit<DutyDeed, 'officeId'>): void {
  const chiefId = state.centralOffices.shumishi?.holderId
    ?? state.centralOffices.shumi_fushi?.holderId;
  if (!chiefId) return;
  const off = state.officials[chiefId];
  if (!off || off.status !== 'active') return;
  const list = off.dutyDeeds ?? (off.dutyDeeds = []);
  list.push({ ...deed, officeId: off.officeId ?? 'shumishi' });
  if (list.length > DUTY_DEED_LIMIT) list.splice(0, list.length - DUTY_DEED_LIMIT);
}

export interface CentralDutyEvidence {
  score: number;
  officeId: string;
  memorials: number;
  reliefs: number;
  projects: number;
  battles: number;
  defeats: number;
  total: number;
}

/**
 * 近三年部务实绩分（0-100，以 50 为中位，与辖区实绩同构）。
 * 无台账或台账全在窗口外返回 null —— 调用方据此保持旧口径 delta=0。
 */
export function centralDutyEvidence(state: GameState, off: Official): CentralDutyEvidence | null {
  const deeds = off.dutyDeeds;
  if (!deeds || deeds.length === 0) return null;
  const since = state.turn - DUTY_WINDOW_SEASONS;
  const inWindow = deeds.filter((d) => d.turn >= since && d.turn <= state.turn);
  if (inWindow.length === 0) return null;

  const count = (kind: DutyDeed['kind']) => inWindow.filter((d) => d.kind === kind).length;
  const memorials = count('memorial');
  const reliefs = count('relief');
  const projects = count('project');
  const battles = count('battle');
  const defeats = count('defeat');
  const weightSum = inWindow.reduce((s, d) => s + d.weight, 0);

  // 中位 50：常规办结是职责本分不加分，超量与缺失按权重缩放；大功大过单笔权重更高。
  const score = Math.max(0, Math.min(100, Math.round(50 + weightSum)));
  return {
    score,
    officeId: off.officeId ?? '',
    memorials,
    reliefs,
    projects,
    battles,
    defeats,
    total: inWindow.length,
  };
}

/** 考课文案用的一句话部务依据 */
export function centralDutyEvidenceText(ev: CentralDutyEvidence | null): string | null {
  if (!ev) return null;
  const parts: string[] = [];
  if (ev.memorials) parts.push(`奏章办结${ev.memorials}`);
  if (ev.reliefs) parts.push(`赈济${ev.reliefs}道`);
  if (ev.projects) parts.push(`工程告成${ev.projects}`);
  if (ev.battles) parts.push(`克捷${ev.battles}`);
  if (ev.defeats) parts.push(`失利${ev.defeats}`);
  return parts.length ? `（近三年部务：${parts.join('、')}）` : null;
}
