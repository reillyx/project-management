// SQLite 持久化层（Node 24 内置 node:sqlite，零额外依赖、无需原生编译）
//
// 设计要点：
// 1. 顶层实体各自落「数据库表」，以稳定 id/key 作为主键，天然去重、避免重复写入。
// 2. 复杂嵌套结构（项目的 stages/tasks/合同/文件/产品明细等）以 JSON 列承载，
//    前端仍以完整对象读写，迁移成本最低；独立的成员/模板/签名/工时/日志均独立成行。
// 3. 首次启动若存在旧 data/db.json 而无 app.db，则自动一次性迁移。
// 4. saveDB 采用「单事务全量对账」：按主键 UPSERT，删除本次快照中已不存在的行，
//    保证 DB 与内存一致（删除操作也能落库）且原子提交。
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

const dataDir = process.env.COZE_DATA_DIR
  ? path.resolve(process.env.COZE_DATA_DIR)
  : process.env.COZE_WORKSPACE_PATH
  ? path.join(process.env.COZE_WORKSPACE_PATH, 'data')
  : path.join(process.cwd(), 'data');

export const sqliteFile = path.join(dataDir, 'app.db');
const legacyJsonFile = path.join(dataDir, 'db.json');

/** 顶层实体表：主键 + JSON 快照 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  code TEXT,
  name TEXT,
  customer TEXT,
  updated_at TEXT,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  name TEXT,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  name TEXT,
  category TEXT,
  builtin INTEGER DEFAULT 0,
  updated_at TEXT,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS signatures (
  id TEXT PRIMARY KEY,
  name TEXT,
  is_default INTEGER DEFAULT 0,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS time_records (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  worker TEXT,
  date TEXT,
  hours REAL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS operation_logs (
  log_key TEXT PRIMARY KEY,
  time TEXT,
  target TEXT,
  project_id TEXT,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_tasks (
  project_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  name TEXT,
  status TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (project_id, item_id)
);
CREATE TABLE IF NOT EXISTS project_stages (
  project_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  name TEXT,
  status TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (project_id, item_id)
);
CREATE TABLE IF NOT EXISTS project_products (
  project_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  name TEXT,
  status TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (project_id, item_id)
);
CREATE TABLE IF NOT EXISTS project_systems (
  project_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  name TEXT,
  status TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (project_id, item_id)
);
CREATE TABLE IF NOT EXISTS project_integrates (
  project_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  name TEXT,
  status TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (project_id, item_id)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- 操作日志：按项目筛选、按时间倒序拉取的高频查询索引
CREATE INDEX IF NOT EXISTS idx_operation_logs_project ON operation_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_operation_logs_time ON operation_logs(time);
CREATE INDEX IF NOT EXISTS idx_operation_logs_target ON operation_logs(target);

-- 项目子表：按 project_id 聚合组装
CREATE INDEX IF NOT EXISTS idx_project_tasks_pid ON project_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_project_stages_pid ON project_stages(project_id);
CREATE INDEX IF NOT EXISTS idx_project_products_pid ON project_products(project_id);
CREATE INDEX IF NOT EXISTS idx_project_systems_pid ON project_systems(project_id);
CREATE INDEX IF NOT EXISTS idx_project_integrates_pid ON project_integrates(project_id);

-- 工时记录：按项目 / 人员 / 日期统计
CREATE INDEX IF NOT EXISTS idx_time_records_project ON time_records(project_id);
CREATE INDEX IF NOT EXISTS idx_time_records_worker ON time_records(worker);
CREATE INDEX IF NOT EXISTS idx_time_records_date ON time_records(date);
`;

let dbHandle: DatabaseSync | null = null;

function openDb(): DatabaseSync {
  if (dbHandle) return dbHandle;
  fs.mkdirSync(dataDir, { recursive: true });
  const handle = new DatabaseSync(sqliteFile);
  handle.exec('PRAGMA journal_mode = WAL;');
  handle.exec('PRAGMA foreign_keys = ON;');
  handle.exec(SCHEMA);
  dbHandle = handle;
  return handle;
}

function tableEmpty(handle: DatabaseSync, table: string): boolean {
  const row = handle.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
  return row.n === 0;
}

/** 首次启动：若 SQLite 为空且存在旧 db.json，则迁移其内容 */
function migrateFromLegacy(handle: DatabaseSync): void {
  const migrated = handle.prepare("SELECT value FROM meta WHERE key = 'legacy_migrated'").get() as
    | { value: string }
    | undefined;
  if (migrated) return;
  if (!fs.existsSync(legacyJsonFile)) {
    handle.prepare("INSERT OR REPLACE INTO meta(key, value) VALUES('legacy_migrated', '1')").run();
    return;
  }
  let legacy: Record<string, unknown> = {};
  try {
    legacy = JSON.parse(fs.readFileSync(legacyJsonFile, 'utf8')) as Record<string, unknown>;
  } catch {
    legacy = {};
  }
  writeAll(handle, legacy);
  handle.prepare("INSERT OR REPLACE INTO meta(key, value) VALUES('legacy_migrated', '1')").run();
}

interface RowEntity {
  id?: string;
  [k: string]: unknown;
}

/** 把 unknown 参数收敛为 node:sqlite 可接受的 SQLInputValue（不改变原值含义） */
function buildParams(values: unknown[]): SQLInputValue[] {
  return values.map(v =>
    v == null || typeof v === 'number' || typeof v === 'bigint' || typeof v === 'string'
      ? (v as SQLInputValue)
      : Buffer.isBuffer(v)
      ? (v as SQLInputValue)
      : String(v),
  );
}

/** 把一张「id 主键 + JSON」表全量对账写入（单事务） */
function syncEntityTable(
  handle: DatabaseSync,
  table: string,
  rows: RowEntity[],
  columns: string[],
  extra: (row: RowEntity) => unknown[],
): void {
  const present = new Set<string>();
  const colList = ['id', ...columns, 'data'].join(', ');
  const ph = ['?', ...columns.map(() => '?'), '?'].join(', ');
  const upsert = handle.prepare(
    `INSERT INTO ${table} (${colList}) VALUES (${ph})
     ON CONFLICT(id) DO UPDATE SET ${columns
       .map(c => `${c} = excluded.${c}`)
       .join(', ')}, data = excluded.data`,
  );
  for (const row of rows) {
    const id = String(row.id ?? '');
    if (!id) continue;
    present.add(id);
    upsert.run(id, ...buildParams(extra(row)), JSON.stringify(row));
  }
  // 删除快照中已不存在的行（保证删除可落库）
  if (present.size === 0) {
    handle.prepare(`DELETE FROM ${table}`).run();
  } else {
    const existing = handle.prepare(`SELECT id FROM ${table}`).all() as { id: string }[];
    const del = handle.prepare(`DELETE FROM ${table} WHERE id = ?`);
    for (const r of existing) if (!present.has(r.id)) del.run(r.id);
  }
}

/** 操作日志：用确定性 key（time|target|projectId|detail 哈希）去重 */
function logKey(log: RowEntity): string {
  const basis = `${String(log.time ?? '')}|${String(log.target ?? '')}|${String(log.projectId ?? '')}|${String(
    log.detail ?? '',
  )}`;
  let h = 0;
  for (let i = 0; i < basis.length; i++) {
    h = (h * 31 + basis.charCodeAt(i)) | 0;
  }
  return `l_${(h >>> 0).toString(36)}_${String(log.time ?? '').replace(/[^0-9]/g, '')}`;
}

function syncLogs(handle: DatabaseSync, logs: RowEntity[]): void {
  const present = new Set<string>();
  const upsert = handle.prepare(
    `INSERT INTO operation_logs (log_key, time, target, project_id, data)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(log_key) DO UPDATE SET time = excluded.time, target = excluded.target,
       project_id = excluded.project_id, data = excluded.data`,
  );
  for (const log of logs) {
    const key = logKey(log);
    present.add(key);
    upsert.run(
      key,
      String(log.time ?? ''),
      String(log.target ?? ''),
      log.projectId == null ? null : String(log.projectId),
      JSON.stringify(log),
    );
  }
  if (present.size === 0) {
    handle.prepare('DELETE FROM operation_logs').run();
  } else {
    const existing = handle.prepare('SELECT log_key FROM operation_logs').all() as { log_key: string }[];
    const del = handle.prepare('DELETE FROM operation_logs WHERE log_key = ?');
    for (const r of existing) if (!present.has(r.log_key)) del.run(r.log_key);
  }
}

function syncSettings(handle: DatabaseSync, settings: Record<string, unknown>): void {
  const present = new Set<string>();
  const upsert = handle.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  );
  for (const [key, value] of Object.entries(settings)) {
    present.add(key);
    upsert.run(key, JSON.stringify(value ?? null));
  }
  const existing = handle.prepare('SELECT key FROM settings').all() as { key: string }[];
  const del = handle.prepare('DELETE FROM settings WHERE key = ?');
  for (const r of existing) if (!present.has(r.key)) del.run(r.key);
}

/** 项目子实体数组：拆行写入指定子表（复合主键 project_id+item_id 天然去重） */
function syncProjectSub(
  handle: DatabaseSync,
  table: string,
  projectId: string,
  rows: RowEntity[],
): void {
  const present = new Set<string>();
  const upsert = handle.prepare(
    `INSERT INTO ${table} (project_id, item_id, name, status, data)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(project_id, item_id) DO UPDATE SET
       name = excluded.name, status = excluded.status, data = excluded.data`,
  );
  for (const row of rows) {
    const itemId = String(row.id ?? row.key ?? '');
    if (!itemId) continue;
    present.add(itemId);
    upsert.run(projectId, itemId, row.name == null ? null : String(row.name), row.status == null ? null : String(row.status), JSON.stringify(row));
  }
  const existing = handle.prepare(`SELECT item_id FROM ${table} WHERE project_id = ?`).all(projectId) as {
    item_id: string;
  }[];
  const del = handle.prepare(`DELETE FROM ${table} WHERE project_id = ? AND item_id = ?`);
  for (const r of existing) if (!present.has(r.item_id)) del.run(projectId, r.item_id);
}

/** 项目子实体的 data 字段来源与剔除字段名列表 */
const PROJECT_SUB_FIELDS: Record<string, string> = {
  project_tasks: 'tasks',
  project_stages: 'stages',
  project_products: 'products',
  project_systems: 'systems',
  project_integrates: 'integrates',
};

/** 把项目的嵌套数组从 data 中剔除（避免与子表重复存储），返回剔除后的副本 */
function stripProjectSubs(project: RowEntity): RowEntity {
  const clone: RowEntity = { ...project };
  for (const field of Object.values(PROJECT_SUB_FIELDS)) delete clone[field];
  if (clone.contract && typeof clone.contract === 'object') {
    clone.contract = { ...(clone.contract as object) };
  }
  return clone;
}

/** 全量写入（迁移与 saveDB 共用），整体包在一个事务里，保证原子性 */
function writeAll(handle: DatabaseSync, snapshot: Record<string, unknown>): void {
  const projects = Array.isArray(snapshot.projects) ? (snapshot.projects as RowEntity[]) : [];
  const team = Array.isArray(snapshot.team) ? (snapshot.team as RowEntity[]) : [];
  const templates = Array.isArray(snapshot.templates) ? (snapshot.templates as RowEntity[]) : [];
  const signatures = Array.isArray(snapshot.signatures) ? (snapshot.signatures as RowEntity[]) : [];
  const hours = Array.isArray(snapshot.hours) ? (snapshot.hours as RowEntity[]) : [];
  const logs = Array.isArray(snapshot.logs) ? (snapshot.logs as RowEntity[]) : [];
  const settings = (snapshot.settings ?? {}) as Record<string, unknown>;

  handle.exec('BEGIN');
  try {
    // 项目：projects 表只存去掉子数组后的基础信息；子实体拆行到各子表
    const projectsStripped = projects.map(stripProjectSubs);
    syncEntityTable(handle, 'projects', projectsStripped, ['code', 'name', 'customer', 'updated_at'], p => [
      String(p.code ?? ''),
      String(p.name ?? ''),
      String(p.customer ?? ''),
      new Date().toISOString(),
    ]);
    for (const p of projects) {
      const pid = String(p.id ?? '');
      if (!pid) continue;
      for (const [table, field] of Object.entries(PROJECT_SUB_FIELDS)) {
        const rows = Array.isArray(p[field]) ? (p[field] as RowEntity[]) : [];
        syncProjectSub(handle, table, pid, rows);
      }
    }
    syncEntityTable(handle, 'team_members', team, ['name'], m => [String(m.name ?? '')]);
    syncEntityTable(
      handle,
      'templates',
      templates,
      ['name', 'category', 'builtin', 'updated_at'],
      t => [
        String(t.name ?? ''),
        String(t.category ?? ''),
        t.builtin ? 1 : 0,
        String(t.updatedAt ?? ''),
      ],
    );
    syncEntityTable(handle, 'signatures', signatures, ['name', 'is_default'], s => [
      String(s.name ?? ''),
      s.isDefault ? 1 : 0,
    ]);
    syncEntityTable(handle, 'time_records', hours, ['project_id', 'worker', 'date', 'hours'], h => [
      h.projectId == null ? null : String(h.projectId),
      String(h.worker ?? ''),
      String(h.date ?? ''),
      typeof h.hours === 'number' ? h.hours : 0,
    ]);
    syncLogs(handle, logs);
    syncSettings(handle, settings);
    handle.exec('COMMIT');
  } catch (err) {
    handle.exec('ROLLBACK');
    throw err;
  }
}

/** 从各表读取并还原为完整 DB 对象 */
function readAll<T extends object>(empty: () => T, handle: DatabaseSync): T {
  const load = (table: string): RowEntity[] =>
    (handle.prepare(`SELECT data FROM ${table} ORDER BY rowid`).all() as { data: string }[]).map(r =>
      JSON.parse(r.data),
    );

  const settingsRows = handle.prepare('SELECT key, value FROM settings').all() as {
    key: string;
    value: string;
  }[];
  const settings: Record<string, unknown> = {};
  for (const r of settingsRows) {
    try {
      settings[r.key] = JSON.parse(r.value);
    } catch {
      settings[r.key] = r.value;
    }
  }

  // 从子表按 project_id 组装回项目的嵌套数组
  const subs: Record<string, Record<string, unknown[]>> = {};
  for (const [table, field] of Object.entries(PROJECT_SUB_FIELDS)) {
    subs[field] = {};
    const rows = handle.prepare(`SELECT project_id, data FROM ${table} ORDER BY rowid`).all() as {
      project_id: string;
      data: string;
    }[];
    for (const r of rows) {
      (subs[field][r.project_id] ||= []).push(JSON.parse(r.data));
    }
  }
  const projects = (load('projects') as RowEntity[]).map(p => {
    const pid = String(p.id ?? '');
    const out: RowEntity = { ...p };
    for (const [table, field] of Object.entries(PROJECT_SUB_FIELDS)) {
      out[field] = subs[field][pid] ?? [];
    }
    return out;
  });

  return {
    ...empty(),
    projects,
    team: load('team_members'),
    templates: load('templates'),
    signatures: load('signatures'),
    hours: load('time_records'),
    logs: load('operation_logs'),
    settings,
  } as T;
}

export interface SqliteDriver {
  read: <T extends object>(empty: () => T) => T;
  write: (snapshot: Record<string, unknown>) => void;
  file: string;
}

/** 一次性升级：把历史 projects.data 里的嵌套数组拆行到子表（若子表尚无该项目的行） */
function upgradeProjectSubTables(handle: DatabaseSync): void {
  const projs = handle.prepare('SELECT id, data FROM projects').all() as {
    id: string;
    data: string;
  }[];
  for (const row of projs) {
    let p: RowEntity;
    try {
      p = JSON.parse(row.data) as RowEntity;
    } catch {
      continue;
    }
    if (p.id) {
      const rows = Array.isArray(p.tasks) ? (p.tasks as RowEntity[]) : [];
      syncProjectSub(handle, 'project_tasks', row.id, rows);
      if (Array.isArray(p.stages)) syncProjectSub(handle, 'project_stages', row.id, p.stages as RowEntity[]);
      if (Array.isArray(p.products)) syncProjectSub(handle, 'project_products', row.id, p.products as RowEntity[]);
      if (Array.isArray(p.systems)) syncProjectSub(handle, 'project_systems', row.id, p.systems as RowEntity[]);
      if (Array.isArray(p.integrates)) syncProjectSub(handle, 'project_integrates', row.id, p.integrates as RowEntity[]);
    }
  }
  // 统一去掉 projects.data 中已由子表承载的数组，避免双份冗余
  const upd = handle.prepare('UPDATE projects SET data = ? WHERE id = ?');
  for (const row of projs) {
    let p: RowEntity;
    try {
      p = JSON.parse(row.data) as RowEntity;
    } catch {
      continue;
    }
    upd.run(JSON.stringify(stripProjectSubs(p)), row.id);
  }
}

/** 初始化并返回驱动（首次调用时打开库、建表、迁移） */
export function initSqlite(): SqliteDriver {
  const handle = openDb();
  // 空库（全新安装）才尝试从 db.json 迁移；已有数据则以 SQLite 为唯一权威
  if (
    tableEmpty(handle, 'projects') &&
    tableEmpty(handle, 'team_members') &&
    tableEmpty(handle, 'templates') &&
    tableEmpty(handle, 'signatures') &&
    tableEmpty(handle, 'time_records') &&
    tableEmpty(handle, 'operation_logs')
  ) {
    migrateFromLegacy(handle);
  } else {
    // 已有库：补齐历史数据缺失的子表（升级旧版 JSON 列 -> 规范化子表）
    upgradeProjectSubTables(handle);
  }
  return {
    file: sqliteFile,
    read: <T extends object>(empty: () => T): T => readAll(empty, handle),
    write: (snapshot: Record<string, unknown>): void => writeAll(handle, snapshot),
  };
}
