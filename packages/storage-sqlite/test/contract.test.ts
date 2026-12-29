import { DatabaseSync } from "node:sqlite"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach } from "vitest"
import { defineStorageContract } from "@todo-things/storage/contract-tests"
import { createSqliteStorage, type SqlDriver, type SqlValue } from "../src"

/**
 * node:sqlite driver — the same SqlDriver interface the Tauri desktop runtime wraps,
 * so the contract suite proves the exact SQL logic shipped in the app.
 */
class NodeSqliteDriver implements SqlDriver {
  constructor(private readonly db: DatabaseSync) {}

  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    if (params.length === 0) {
      this.db.exec(sql)
      return
    }
    this.db.prepare(sql).run(...params)
  }

  async all<T extends Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[]
  }
}

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

defineStorageContract({
  name: "SQLite (node:sqlite)",
  createStorage: async () => {
    const dir = mkdtempSync(join(tmpdir(), "todo-things-sqlite-"))
    tempDirs.push(dir)
    const db = new DatabaseSync(join(dir, "todo-things.sqlite"))
    return createSqliteStorage(new NodeSqliteDriver(db))
  },
})
