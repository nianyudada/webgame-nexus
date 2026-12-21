import { formatYear, formatEraYear } from '../utils/chrono';
import { GameState, SaveEnvelope, SaveSummary } from '../types/game';
import { migrateDeficitLedger, migrateEconomyScale } from './economyScale';
import { migratePopulationScale } from './populationScaleMigration';
import { migrateTransportOffices } from './transportMigration';
import { migrateCensorOffices } from './censorMigration';
import { migrateDaliOffice } from './daliOfficeMigration';
import { migrateCountyMarshals } from './countyMarshalMigration';
import { migratePredecessorElder } from './predecessorElderMigration';
import { migrateSanshiRestore } from './sanshiRestoreMigration';
import { migrateSanshiHonor } from './sanshiHonorMigration';
import { migrateRecommendationCredit } from './recommendationCreditMigration';
import { migrateConsortSelection } from './consortSelectionMigration';
import { migratePlaceholderNames } from './placeholderNameMigration';
import { migrateGentryPattern } from './gentryPatternMigration';
import { migrateNationalPolicy } from './nationalPolicyMigration';
import { migrateKejuPolicy } from './kejuPolicyMigration';
import { migrateFactionStanceTrend } from './factionStanceTrendMigration';
import { migratePrincelyHouse } from './princelyHouseMigration';
import { migrateCountyAttachment, migrateLocalCaseBacklog } from './countyLocalMigration';
import { migrateCountyOfficials } from './countyOfficialEntity';
import { migrateCountyMarshalsToOfficials } from './countyMarshalEntity';
import { migrateOfficeLabels } from './officeLabel';
import { migrateKinHometown } from './clanSystem';
import { diffAndLogMigration, snapshotForMigration } from './migrationLog';
import { ensureEunuchReserve } from './initGame';
import { ensureImperialGuard } from './imperialGuardSystem';
import { prepareMinistryAgenda } from './ministryAgendaSystem';
import { prepareSinongOutlineYear } from './sinongOutlineSystem';
import { migrateRefugeeCurrents } from './refugeeCurrents';

export const CURRENT_SCHEMA_VERSION = 7;
const MIN_SUPPORTED_SCHEMA_VERSION = 6; // v6 以上可迁移；v7 起经济尺度 ×20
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
  if (
    typeof obj.schemaVersion !== 'number' ||
    obj.schemaVersion < MIN_SUPPORTED_SCHEMA_VERSION ||
    obj.schemaVersion > CURRENT_SCHEMA_VERSION
  ) {
    return { ok: false, error: `存档版本不受支持（版本 ${String(obj.schemaVersion)}）：V1.2 版本结构已变更，旧存档无法读取，请开始新朝。` };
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
  // 先按旧档内容验校验码，再迁移经济尺度与转运使槽位，最后重算摘要。
  // 2026-12-05：开发态在迁移前留一份快照，迁移后只记录"补了哪些字段"；正式版不快照、不记日志。
  const migrationBefore = snapshotForMigration(obj.state);
  const migrated = migratePopulationScale(migrateTransportOffices(migrateEconomyScale(obj.state as GameState)));
  // v2.0：补建七道监察御史槽位（须在官员实体迁移前，避免被卷宗清洗覆盖 label）
  migrateCensorOffices(migrated);
  // v2.6：补建大理寺卿空槽，旧档亦可通过常规荐举补入；只补槽位、不造人、不掷骰。
  migrateDaliOffice(migrated);
  ensureImperialGuard(migrated);
  migrateCountyMarshals(migrated);
  migratePredecessorElder(migrated);
  migrateSanshiRestore(migrated);
  // 三公甲：旧「三公优礼」假致仕误操作者迁回三公册（纯字段修补，须在官员实体迁移前）
  migrateSanshiHonor(migrated);
  migrateDeficitLedger(migrated);
  migrateRecommendationCredit(migrated);
  migrateConsortSelection(migrated);
  migratePlaceholderNames(migrated);
  migrateGentryPattern(migrated);
  migrateNationalPolicy(migrated);
  migrateKejuPolicy(migrated);
  migrateFactionStanceTrend(migrated);
  migratePrincelyHouse(migrated);
  migrateCountyAttachment(migrated);
  migrateLocalCaseBacklog(migrated);
  migrateCountyOfficials(migrated);
  // 2026-12-09：县尉实体化须在 migrateCountyMarshals（补平铺字段）与 migrateCountyOfficials 之后
  migrateCountyMarshalsToOfficials(migrated);
  // 2026-12-09：存量脏 officeLabel（槽位内部 ID）清洗；须在官员实体迁移之后，纯字段值修补不消费 rng。
  migrateOfficeLabels(migrated);
  // v2.7：旧档父子/兄弟籍贯拉齐（子随父恩荫随祖、观风跳过），幂等零 RNG；须在官员实体迁移之后。
  migrateKinHometown(migrated);
  // v2.9 内廷选补：旧档首次读档补足宦官候补，派生 RNG 不碰主序列、无感兼容。
  const eunuchUsedNames = new Set(Object.values(migrated.officials).map((o) => o.name));
  ensureEunuchReserve(migrated, eunuchUsedNames, migrated.emperor.surname);
  // v2.9 武科举：旧档补武科回合锚点（设为当前回合，避免读档即放榜）；零字段造人、零 RNG。
  if (migrated.lastWukejuTurn === undefined) migrated.lastWukejuTurn = migrated.turn;
  // v2.9 流民流向账：旧档补空账；不追溯历史、不掷骰、不升 schemaVersion。
  migrateRefugeeCurrents(migrated);
  // v2.6：旧档补建当岁岁务提案；只读局势与在任主官，已有提案原样保留、不掷骰。
  prepareMinistryAgenda(migrated);
  // v2.6：旧档补建当岁司农岁计空槽；已有纲目原样保留、不掷骰。
  prepareSinongOutlineYear(migrated);
  diffAndLogMigration(migrationBefore, migrated);
  const summary: SaveSummary = buildSaveSummary(migrated);
  return {
    ok: true,
    envelope: {
      app: 'yuheng',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      checksum: obj.checksum ?? computeChecksum(JSON.stringify(obj.state)),
      exportedAt: obj.exportedAt ?? new Date().toISOString(),
      summary,
      state: migrated,
    },
  };
}

/**
 * 立即落盘：切后台/离开页面时用同步 localStorage.setItem 保存，
 * 避免防抖窗口内页面被回收而丢失当季操作。
 * 注意：不可在此函数内 pushToast（回调里可能已无 UI），失败提示由调用方节流处理。
 */
export function flushAutoSave(state: GameState): { ok: boolean; error?: string } {
  return saveToLocalSlot(AUTO_SLOT_ID, state);
}

export function saveToLocalSlot(slotId: string, state: GameState): { ok: boolean; error?: string } {
  // 2026-12-10 东宫习政演练档：演练中的一切状态绝不落盘，避免污染正式存档槽。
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
