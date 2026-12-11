/**
 * 旧档迁移日志（2026-12-05）：开发排错工具，不是玩家可见功能。
 *
 * 边界（用户定稿）：
 * - 旧档读档时静默把旧字段补默认值，不改变任何业务结果；
 * - 开发态把"补了哪些字段"写进日志；正式版完全短路，不快照、不 diff、不打印；
 * - 只记录字段缺失（before 为 undefined 且 after 有值）；
 * - 业务矛盾交给 stateValidation.ts 告警，迁移本身不擅自修正业务结果；
 * - 不升 schemaVersion，不改玩家可见文案。
 */
export interface MigrationLogEntry {
  scope: string;
  field: string;
  from: unknown;
  to: unknown;
  at: string;
}

const MAX_ENTRIES = 500;
const entries: MigrationLogEntry[] = [];
let enabledOverride: boolean | undefined;

function isDevBuild(): boolean {
  try {
    const env = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
    return env ? Boolean(env.DEV) : false;
  } catch {
    return false;
  }
}

/** 诊断专用：显式覆盖开关。传 undefined 恢复按构建模式判定。 */
export function setMigrationLogEnabled(enabled: boolean | undefined): void {
  enabledOverride = enabled;
}

export function isMigrationLogEnabled(): boolean {
  return enabledOverride ?? isDevBuild();
}

export function getMigrationLog(): MigrationLogEntry[] {
  return entries.slice();
}

export function clearMigrationLog(): void {
  entries.length = 0;
}

function brief(value: unknown): unknown {
  if (Array.isArray(value)) return `[Array(${value.length})]`;
  if (value && typeof value === 'object') return `{${Object.keys(value as object).slice(0, 5).join(', ')}}`;
  return value;
}

/** 手动记录一次补默认。正式版直接短路。 */
export function recordMigration(scope: string, field: string, from: unknown, to: unknown): void {
  if (!isMigrationLogEnabled()) return;
  entries.push({ scope, field, from: brief(from), to: brief(to), at: new Date().toISOString() });
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  console.info(`[migration] ${scope}.${field}: ${String(from)} → ${String(brief(to))}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * 迁移前后快照对比：只记录"字段缺失被补齐"，不记录业务数值改写与字段删除。
 * 正式版短路，调用方甚至不需要构造 before 快照。
 */
export function diffAndLogMigration(before: unknown, after: unknown, path = 'state'): void {
  if (!isMigrationLogEnabled()) return;
  if (!isPlainObject(before) || !isPlainObject(after)) return;

  Object.entries(after).forEach(([key, afterValue]) => {
    const field = `${path}.${key}`;
    const beforeValue = before[key];
    if (beforeValue === undefined && afterValue !== undefined) {
      recordMigration(path, field, beforeValue, afterValue);
      return;
    }
    if (isPlainObject(beforeValue) && isPlainObject(afterValue)) {
      diffAndLogMigration(beforeValue, afterValue, field);
    }
  });
}

/** 供读档链路使用：正式版返回 null，避免无谓的深拷贝开销。 */
export function snapshotForMigration(value: unknown): unknown {
  if (!isMigrationLogEnabled()) return null;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
}
