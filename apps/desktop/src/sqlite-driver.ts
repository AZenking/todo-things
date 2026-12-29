import { invoke } from "@tauri-apps/api/core"
import { createSqliteStorage, type SqlDriver, type SqlValue } from "@todo-things/storage-sqlite"
import type { TodoStorage } from "@todo-things/storage"

/**
 * SqlDriver backed by the app's single-connection SQLite bridge. Transactions are the
 * same BEGIN IMMEDIATE / COMMIT / ROLLBACK statements the Node contract tests execute;
 * one dedicated connection keeps them atomic (a pool would split them across
 * connections, which is why tauri-plugin-sql is not used for storage).
 */
class TauriSqlDriver implements SqlDriver {
  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    await invoke("sqlite_execute", { sql, params })
  }

  async all<Row>(sql: string, params: SqlValue[] = []): Promise<Row[]> {
    return await invoke<Row[]>("sqlite_select", { sql, params })
  }
}

export function createDesktopSqliteStorage(): TodoStorage {
  return createSqliteStorage(new TauriSqlDriver())
}
