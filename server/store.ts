// 数据存储层：以 SQLite（data/app.db）为权威持久化底座。
// 顶层实体各自落数据库表（稳定主键去重），复杂嵌套以 JSON 列承载。
// 首次启动自动从旧 data/db.json 迁移；对上层仍暴露 getDB/saveDB 的内存快照接口。
import type { Project, Signature, TeamMember, TemplateDoc, TimeRecord } from '../src/data/types';
import type { OperationLog } from '../src/store';
import { initSqlite, type SqliteDriver } from './sqlite';

export interface DB {
  projects: Project[];
  team: TeamMember[];
  templates: TemplateDoc[];
  signatures: Signature[];
  hours: TimeRecord[];
  logs: OperationLog[];
  settings: Record<string, string | number | boolean>;
}

function emptyDB(): DB {
  return { projects: [], team: [], templates: [], signatures: [], hours: [], logs: [], settings: {} };
}

let driver: SqliteDriver | null = null;
let db: DB | null = null;

function ensureDriver(): SqliteDriver {
  if (!driver) driver = initSqlite();
  return driver;
}

/** 读取当前内存快照（首次访问时从 SQLite 加载） */
export function getDB(): DB {
  if (db) return db;
  db = ensureDriver().read<DB>(emptyDB);
  return db;
}

/** 将内存快照全量对账写入 SQLite（单事务，含删除）。
 *  写库失败时丢弃被改脏的内存并重新从库加载，保证内存与库一致，
 *  避免「保存失败后 GET 读到未落库的脏数据」。 */
export function saveDB(): void {
  if (!db) {
    getDB();
  }
  const snapshot = (db ?? emptyDB()) as unknown as Record<string, unknown>;
  try {
    ensureDriver().write(snapshot);
  } catch (err) {
    db = ensureDriver().read<DB>(emptyDB);
    throw err;
  }
}

/** 强制丢弃内存缓存并重新从 SQLite 读取（外部直接改库后使用） */
export function reloadDB(): DB {
  db = ensureDriver().read<DB>(emptyDB);
  return db;
}

/** 生成短 ID：p_x1a2b / m_x3c4d / t_x5e6f 等 */
export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
}
