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
    area_id TEXT,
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
    sort_order REAL NOT NULL,
    repeat_rule TEXT,
    repeat_origin_id TEXT,
    spawned_from_id TEXT,
    reminder_at INTEGER,
    reminder_tz TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    notes TEXT NOT NULL,
    area_id TEXT,
    tag_ids TEXT NOT NULL,
    sort_order REAL NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS headings (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    sort_order REAL NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT,
    sort_order REAL
  )`,
  `CREATE TABLE IF NOT EXISTS areas (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    notes TEXT NOT NULL,
    tag_ids TEXT NOT NULL,
    sort_order REAL NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
]

/**
 * Columns added after the first release. Fresh databases get them from the CREATE
 * statements above; existing databases are extended idempotently by inspecting
 * `PRAGMA table_info`, so a v1 database keeps its rows and gains only the new columns.
 */
export const MIGRATION_COLUMNS: { table: string; column: string; definition: string }[] = [
  { table: "tasks", column: "area_id", definition: "TEXT" },
  { table: "projects", column: "area_id", definition: "TEXT" },
  { table: "projects", column: "tag_ids", definition: "TEXT NOT NULL DEFAULT '[]'" },
  { table: "tags", column: "color", definition: "TEXT" },
  { table: "tags", column: "sort_order", definition: "REAL" },
  { table: "tasks", column: "repeat_rule", definition: "TEXT" },
  { table: "tasks", column: "repeat_origin_id", definition: "TEXT" },
  { table: "tasks", column: "spawned_from_id", definition: "TEXT" },
  { table: "tasks", column: "reminder_at", definition: "INTEGER" },
  { table: "tasks", column: "reminder_tz", definition: "TEXT" },
  { table: "projects", column: "completed_at", definition: "INTEGER" },
]
