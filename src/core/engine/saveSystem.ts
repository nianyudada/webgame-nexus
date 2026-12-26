import { GameState, SaveEnvelope, SaveSummary } from '../types/game';
import { formatYear } from '../utils/chrono';

export const CURRENT_SCHEMA_VERSION = 7;
const STORAGE_PREFIX = 'yuheng_save_slot_';
export const AUTO_SLOT_ID = 'auto';
export const MANUAL_SLOTS = ['slot_1', 'slot_2', 'slot_3', 'slot_4', 'slot_5'] as const;

// FNV-1a 32-bit checksum for save integrity validation
function computeChecksum(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function buildSaveSummary(state: GameState): SaveSummary {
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
    savedAt: new Date().toISOString(),
  };
}

export function createSaveEnvelope(state: GameState): SaveEnvelope {
  const cleanState: GameState = { ...state, toastMessage: null };
  const serializedState = JSON.stringify(cleanState);
  const checksum = computeChecksum(serializedState);
  return {
    app: 'yuheng',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    checksum,
    exportedAt: new Date().toISOString(),
    summary: buildSaveSummary(cleanState),
    state: cleanState,
  };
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
  const st = obj.state as Partial<GameState>;
  if (!st.emperor || !st.factions || !st.daos || !st.counties || !st.centralOffices || typeof st.turn !== 'number') {
    return { ok: false, error: '存档数据结构不完整，可能已损坏。' };
  }
  if (typeof obj.checksum === 'string') {
    const expected = computeChecksum(JSON.stringify(obj.state));
    if (expected !== obj.checksum) {
      return { ok: false, error: '存档校验码不匹配：文件可能被截断或手动篡改。' };
    }
  }
  const state = obj.state as GameState;
  const summary: SaveSummary = buildSaveSummary(state);
  return {
    ok: true,
    envelope: {
      app: 'yuheng',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      checksum: obj.checksum ?? computeChecksum(JSON.stringify(obj.state)),
      exportedAt: obj.exportedAt ?? new Date().toISOString(),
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
export function flushAutoSave(state: GameState): { ok: boolean; error?: string } {
  return saveToLocalSlot(AUTO_SLOT_ID, state);
}

export function saveToLocalSlot(slotId: string, state: GameState): { ok: boolean; error?: string } {
  // 东宫习政演练档：演练中的一切状态绝不落盘，避免污染正式存档槽。
  // 这是隔离总闸——App 层的防抖落盘、applyTransition、切后台 flush 全部经此函数。
  if (state.tutorial?.scenarioActive) return { ok: true };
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

export function exportSaveAsJsonFile(state: GameState): void {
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
export function encodeSaveCode(state: GameState): string {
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
