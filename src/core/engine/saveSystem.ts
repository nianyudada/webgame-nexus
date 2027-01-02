import { GameState, SaveEnvelope, SaveSummary } from '../types/game';
import { formatYear } from '../utils/chrono';
import { reconcileKinDeathOnLoad } from './kinDeathSync';

export const CURRENT_SCHEMA_VERSION = 7;
const STORAGE_PREFIX = 'yuheng_save_slot_';
export const AUTO_SLOT_ID = 'auto';
export const MANUAL_SLOTS = ['slot_1', 'slot_2', 'slot_3', 'slot_4', 'slot_5'] as const;

const SEASONS = ['春', '夏', '秋', '冬'] as const;
const FACTION_KEYS = ['qingliu', 'shijia', 'eunuch', 'xungui'] as const;

export interface SaveResult {
  ok: boolean;
  /** 东宫习政演练中按制不落盘（非失败） */
  skipped?: boolean;
  error?: string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

// FNV-1a 32-bit checksum for save integrity validation
function computeChecksum(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function buildSaveSummary(state: GameState, savedAt?: string): SaveSummary {
  return {
    dynastyName: state.emperor.dynastyName,
    eraName: state.emperor.eraName,
    emperorName: state.emperor.emperorName,
    year: state.year,
    season: state.season,
    turn: state.turn,
    emperorAge: state.emperor.age,
    treasury: state.treasury,
    phase: state.phase,
    savedAt: savedAt ?? new Date().toISOString(),
  };
}

export function createSaveEnvelope(state: GameState): SaveEnvelope {
  const cleanState: GameState = { ...state, toastMessage: null };
  const serializedState = JSON.stringify(cleanState);
  const checksum = computeChecksum(serializedState);
  const now = new Date().toISOString();
  return {
    app: 'yuheng',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    checksum,
    exportedAt: now,
    summary: buildSaveSummary(cleanState, now),
    state: cleanState,
  };
}

/**
 * 存档数据结构校验：除顶层字段外，逐项核对读档链路会直接访问的嵌套结构，
 * 避免缺字段的损坏档通过校验后在渲染或推演中崩溃。
 * 仅校验运行必需结构；带「旧档缺省」约定的可选集合在归一化中补齐，不在此拒绝。
 */
function validateStateShape(st: Record<string, unknown>): string | null {
  const emperor = st.emperor;
  if (!isPlainObject(emperor)
    || typeof emperor.dynastyName !== 'string'
    || typeof emperor.eraName !== 'string'
    || typeof emperor.emperorName !== 'string'
    || typeof emperor.age !== 'number') {
    return '存档缺失帝王档案（朝号、年号、帝讳或圣寿），可能已损坏。';
  }
  const factions = st.factions;
  if (!isPlainObject(factions)
    || !FACTION_KEYS.every((k) => {
      const f = factions[k];
      return isPlainObject(f) && typeof f.power === 'number' && typeof f.favor === 'number';
    })) {
    return '存档缺失派系朝局数据（四派势力与圣眷），可能已损坏。';
  }
  const requiredMaps: [string, string][] = [
    ['daos', '州道'],
    ['prefectures', '府州'],
    ['counties', '县邑'],
    ['centralOffices', '中央官署'],
    ['localOffices', '地方官署'],
    ['officials', '官员名册'],
    ['legacy', '治国实绩'],
    ['settings', '设置'],
  ];
  for (const [key, label] of requiredMaps) {
    if (!isPlainObject(st[key])) return `存档缺失${label}数据，可能已损坏。`;
  }
  for (const [key, label] of [['chronicle', '编年'], ['memorials', '奏章']] as const) {
    if (!Array.isArray(st[key])) return `存档缺失${label}记录，可能已损坏。`;
  }
  if (typeof st.turn !== 'number' || !Number.isFinite(st.turn)
    || typeof st.year !== 'number' || !Number.isFinite(st.year)) {
    return '存档缺失纪年数据（年份或季次），可能已损坏。';
  }
  if (typeof st.season !== 'string' || !(SEASONS as readonly string[]).includes(st.season)) {
    return '存档季次数据无效，可能已损坏。';
  }
  if (typeof st.treasury !== 'number' || !Number.isFinite(st.treasury)
    || typeof st.grain !== 'number' || !Number.isFinite(st.grain)) {
    return '存档缺失国库或仓廪数据，可能已损坏。';
  }
  if (typeof st.rngSeed !== 'number' || !Number.isFinite(st.rngSeed)) {
    return '存档缺失推演种子，可能已损坏。';
  }
  if (typeof st.phase !== 'string') {
    return '存档缺失对局阶段，可能已损坏。';
  }
  const settings = st.settings as Record<string, unknown>;
  if (settings.muted !== undefined && typeof settings.muted !== 'boolean') {
    return '存档设置数据格式无效，可能已损坏。';
  }
  return null;
}

/**
 * 读档归一化：为旧档或手工整理档补齐可选集合与设置缺省，不改动任何既有业务字段与主 RNG。
 */
function normalizeLoadedState(st: GameState): GameState {
  const state = st;
  if (!Array.isArray(state.chronicle)) state.chronicle = [];
  if (!Array.isArray(state.memorials)) state.memorials = [];
  if (!Array.isArray(state.royals)) state.royals = [];
  if (!Array.isArray(state.campaigns)) state.campaigns = [];
  if (!Array.isArray(state.seasonNotices)) state.seasonNotices = [];
  if (!isPlainObject(state.frontierZones)) state.frontierZones = {} as GameState['frontierZones'];
  if (!isPlainObject(state.counties)) state.counties = {} as GameState['counties'];
  if (!isPlainObject(state.officials)) state.officials = {} as GameState['officials'];
  if (!isPlainObject(state.daos)) state.daos = {} as GameState['daos'];
  if (!isPlainObject(state.localOffices)) state.localOffices = {} as GameState['localOffices'];
  if (!isPlainObject(state.centralOffices)) state.centralOffices = {} as GameState['centralOffices'];
  const rawSettings = (isPlainObject(state.settings) ? state.settings : {}) as {
    enablePredecessorTutorial?: unknown;
    muted?: unknown;
    softEnergyMode?: unknown;
    hideNoDoubtSummon?: unknown;
  };
  state.settings = {
    enablePredecessorTutorial: typeof rawSettings.enablePredecessorTutorial === 'boolean' ? rawSettings.enablePredecessorTutorial : false,
    muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : false,
    softEnergyMode: typeof rawSettings.softEnergyMode === 'boolean' ? rawSettings.softEnergyMode : true,
    hideNoDoubtSummon: typeof rawSettings.hideNoDoubtSummon === 'boolean' ? rawSettings.hideNoDoubtSummon : false,
  };
  // 旧档兼容：据已故官员实体回填玉牒/外戚名册的在世标记，杜绝死人经直任或宗支候选复活
  if (!Array.isArray(state.externalRelatives)) state.externalRelatives = [];
  reconcileKinDeathOnLoad(state);
  return state;
}

export function validateSaveEnvelope(raw: unknown): { ok: true; envelope: SaveEnvelope } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: '存档格式无效：文件内容不是有效的 JSON 对象。' };
  }
  const obj = raw as Partial<SaveEnvelope>;
  if (obj.app !== 'yuheng') {
    return { ok: false, error: '存档标识不匹配：该文件并非《御衡》存档。' };
  }
  if (obj.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    return { ok: false, error: `存档版本不受支持（版本 ${String(obj.schemaVersion)}）：请开始新朝。` };
  }
  if (!obj.state || typeof obj.state !== 'object') {
    return { ok: false, error: '存档缺少核心游戏状态数据。' };
  }
  const rawState = obj.state as unknown as Record<string, unknown>;
  const shapeError = validateStateShape(rawState);
  if (shapeError) return { ok: false, error: shapeError };
  if (isPlainObject(rawState.tutorial) && rawState.tutorial.scenarioActive === true) {
    return { ok: false, error: '该存档属于东宫习政演练，不可作为正式存档载入。' };
  }
  if (typeof obj.checksum === 'string') {
    const expected = computeChecksum(JSON.stringify(obj.state));
    if (expected !== obj.checksum) {
      return { ok: false, error: '存档校验码不匹配：文件可能被截断或手动篡改。' };
    }
  }
  const state = normalizeLoadedState(obj.state as GameState);
  // 摘要时间沿用存档内记录；旧档缺失时回退导出时间，绝不改写为当前时刻
  const savedAt = typeof obj.summary?.savedAt === 'string' && obj.summary.savedAt
    ? obj.summary.savedAt
    : typeof obj.exportedAt === 'string' && obj.exportedAt
      ? obj.exportedAt
      : undefined;
  const summary: SaveSummary = buildSaveSummary(state, savedAt);
  return {
    ok: true,
    envelope: {
      app: 'yuheng',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      checksum: obj.checksum ?? computeChecksum(JSON.stringify(obj.state)),
      exportedAt: obj.exportedAt ?? savedAt ?? new Date().toISOString(),
      summary,
      state,
    },
  };
}

/**
 * 立即落盘：切后台/离开页面时用同步 localStorage.setItem 保存
 * 避免防抖窗口内页面被回收而丢失当季操作。
 * 注意：不可在此函数内 pushToast（回调里可能已无 UI），失败提示由调用方节流处理。
 */
export function flushAutoSave(state: GameState): SaveResult {
  return saveToLocalSlot(AUTO_SLOT_ID, state);
}

export function saveToLocalSlot(slotId: string, state: GameState): SaveResult {
  // 东宫习政演练档：演练中的一切状态绝不落盘，避免污染正式存档槽。
  // 返回 skipped 而非失败，调用方据此区分「演练按制不存」与「真的写盘失败」。
  if (state.tutorial?.scenarioActive) {
    return { ok: true, skipped: true, error: '东宫习政演练中按制不写入正式存档。' };
  }
  try {
    const envelope = createSaveEnvelope(state);
    localStorage.setItem(`${STORAGE_PREFIX}${slotId}`, JSON.stringify(envelope));
    return { ok: true };
  } catch {
    return { ok: false, error: '浏览器本地存储空间不足，建议改用 JSON 文件导出备份。' };
  }
}

export function loadFromLocalSlot(slotId: string): SaveEnvelope | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const res = validateSaveEnvelope(parsed);
    return res.ok ? res.envelope : null;
  } catch {
    return null;
  }
}

export function deleteLocalSlot(slotId: string): void {
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${slotId}`);
  } catch {
    // ignore
  }
}

export function listLocalSlots(): Record<string, SaveEnvelope | null> {
  const result: Record<string, SaveEnvelope | null> = {};
  result[AUTO_SLOT_ID] = loadFromLocalSlot(AUTO_SLOT_ID);
  for (const id of MANUAL_SLOTS) {
    result[id] = loadFromLocalSlot(id);
  }
  return result;
}

/** 导出 JSON 存档文件；东宫习政演练中按制不导出，返回 false。 */
export function exportSaveAsJsonFile(state: GameState): boolean {
  if (state.tutorial?.scenarioActive) return false;
  const envelope = createSaveEnvelope(state);
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = `${state.emperor.dynastyName}_${state.emperor.eraName}${formatYear(state.year)}${state.season}_第${state.turn}季`.replace(/[\\/:*?"<>|]/g, '_');
  a.href = url;
  a.download = `御衡存档_${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

export function parseSaveJsonText(text: string): { ok: true; envelope: SaveEnvelope } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text);
    return validateSaveEnvelope(parsed);
  } catch {
    return { ok: false, error: 'JSON 解析失败：请确认上传的是完整的《御衡》存档文件。' };
  }
}

// Base64 UTF-8 save code encoding/decoding for clipboard sharing
/** 生成文本存档码；东宫习政演练中按制不生成，返回 null。 */
export function encodeSaveCode(state: GameState): string | null {
  if (state.tutorial?.scenarioActive) return null;
  const envelope = createSaveEnvelope(state);
  const json = JSON.stringify(envelope);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `YH1:${btoa(binary)}`;
}

export function decodeSaveCode(code: string): { ok: true; envelope: SaveEnvelope } | { ok: false; error: string } {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith('YH1:')) {
      return { ok: false, error: '存档码前缀无效（应以 YH1: 开头）。' };
    }
    const base64 = trimmed.slice(4).replace(/\s+/g, '');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return parseSaveJsonText(json);
  } catch {
    return { ok: false, error: '存档码解码失败：请确认已完整复制全部字符。' };
  }
}
