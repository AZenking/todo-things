/**
 * Minimal async SQL surface shared by every SQLite runtime (Node `node:sqlite` tests,
 * Tauri SQL plugin in the desktop shell). Implementations translate `?` placeholders
 * to their engine's syntax (the Tauri plugin driver rewrites them to `$n`).
 */
export type SqlValue = string | number | null

export interface SqlDriver {
  /** Executes a statement that returns no rows (INSERT/UPDATE/DELETE/DDL/BEGIN/COMMIT). */
  run(sql: string, params?: SqlValue[]): Promise<void>
  /** Executes a query and returns every row as a plain object keyed by column name. */
  all<Row>(sql: string, params?: SqlValue[]): Promise<Row[]>
}

/**
 * One statement per entry: engines differ on multi-statement execution (rusqlite
 * `prepare` rejects them; `node:sqlite` exec accepts them), so the shared layer keeps
 * the schema split.
 */
export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    notes TEXT NOT NULL,
    checklist TEXT NOT NULL,
    tag_ids TEXT NOT NULL,
    project_id TEXT,
    heading_id TEXT,
    planned_date TEXT,
    deadline_date TEXT,
    evening INTEGER NOT NULL,
    someday INTEGER NOT NULL,
    organized INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    completed_at INTEGER,
    canceled_at INTEGER,
    deleted_at INTEGER,
    previous_status TEXT,
    sort_order REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    notes TEXT NOT NULL,
    sort_order REAL NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS headings (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    sort_order REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
]
