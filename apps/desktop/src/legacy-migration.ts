import { exportBackup, type BackupFile } from "@todo-things/storage"
import type { StorageSnapshot } from "@todo-things/storage"

export const DESKTOP_STORAGE_PREF_KEY = "todo-things-desktop-storage"
export type DesktopStoragePref = "sqlite" | "dexie"

export interface MigrationPrompt {
  backup: BackupFile
  taskCount: number
  projectCount: number
  tagCount: number
}

export interface DesktopBootPlan {
  storageKind: DesktopStoragePref
  shouldAutoSeed: boolean
  /** Set when legacy Dexie data blocks auto-seeding; the shell must offer the import. */
  migrationPrompt: MigrationPrompt | null
}

export function readStoragePref(): DesktopStoragePref {
  try {
    return localStorage.getItem(DESKTOP_STORAGE_PREF_KEY) === "dexie" ? "dexie" : "sqlite"
  } catch {
    return "sqlite"
  }
}

export function writeStoragePref(pref: DesktopStoragePref): void {
  try {
    localStorage.setItem(DESKTOP_STORAGE_PREF_KEY, pref)
  } catch {
    // Preference is an optimization; the migration prompt re-evaluates on next start.
  }
}

export function snapshotHasEntities(snapshot: StorageSnapshot): boolean {
  return (
    snapshot.tasks.length > 0 ||
    snapshot.projects.length > 0 ||
    snapshot.headings.length > 0 ||
    snapshot.tags.length > 0 ||
    snapshot.seeded
  )
}

/**
 * First-run migration decision (ARCHITECTURE §4.4). SQLite is the desktop default; when
 * it has never been used but the old Dexie database holds data, auto-seeding is skipped
 * and an explicit import is offered. Nothing is merged automatically and the Dexie
 * database stays untouched so the user can fall back to it. Once SQLite holds data the
 * migration is never offered again — re-importing would overwrite newer SQLite edits
 * with stale Dexie data.
 */
export function planDesktopBoot(
  pref: DesktopStoragePref,
  dexieSnapshot: StorageSnapshot | null,
  sqliteSnapshot: StorageSnapshot | null = null,
): DesktopBootPlan {
  if (pref === "dexie") {
    return { storageKind: "dexie", shouldAutoSeed: true, migrationPrompt: null }
  }
  if (sqliteSnapshot && snapshotHasEntities(sqliteSnapshot)) {
    return { storageKind: "sqlite", shouldAutoSeed: false, migrationPrompt: null }
  }
  if (dexieSnapshot && snapshotHasEntities(dexieSnapshot)) {
    const backup = exportBackup(dexieSnapshot)
    return {
      storageKind: "sqlite",
      shouldAutoSeed: false,
      migrationPrompt: {
        backup,
        taskCount: backup.data.tasks.length,
        projectCount: backup.data.projects.length,
        tagCount: backup.data.tags.length,
      },
    }
  }
  return { storageKind: "sqlite", shouldAutoSeed: true, migrationPrompt: null }
}
