import { describe, expect, it } from "vitest"
import { createSeedData } from "@todo-things/core"
import type { StorageSnapshot } from "@todo-things/storage"
import { planDesktopBoot, snapshotHasEntities } from "../src/legacy-migration"

function snapshotFromSeed(): StorageSnapshot {
  const seed = createSeedData(1)
  return {
    tasks: seed.tasks,
    projects: seed.projects,
    headings: seed.headings,
    tags: seed.tags,
    sortOrders: {},
    seeded: true,
  }
}

function emptySnapshot(): StorageSnapshot {
  return { tasks: [], projects: [], headings: [], tags: [], sortOrders: {}, seeded: false }
}

describe("desktop boot plan", () => {
  it("keeps Dexie when the user chose the old storage", () => {
    const plan = planDesktopBoot("dexie", snapshotFromSeed())
    expect(plan).toEqual({ storageKind: "dexie", shouldAutoSeed: true, migrationPrompt: null })
  })

  it("offers the migration instead of seeding when legacy Dexie data exists", () => {
    const plan = planDesktopBoot("sqlite", snapshotFromSeed())
    expect(plan.storageKind).toBe("sqlite")
    expect(plan.shouldAutoSeed).toBe(false)
    expect(plan.migrationPrompt).not.toBeNull()
    const prompt = plan.migrationPrompt!
    expect(prompt.taskCount).toBe(createSeedData(1).tasks.length)
    expect(prompt.projectCount).toBe(createSeedData(1).projects.length)
    expect(prompt.backup.data.sortOrders).toEqual({})
  })

  it("seeds SQLite when the legacy database is empty", () => {
    expect(planDesktopBoot("sqlite", emptySnapshot())).toEqual({
      storageKind: "sqlite",
      shouldAutoSeed: true,
      migrationPrompt: null,
    })
  })

  it("seeds SQLite when the legacy database cannot be read", () => {
    expect(planDesktopBoot("sqlite", null)).toEqual({
      storageKind: "sqlite",
      shouldAutoSeed: true,
      migrationPrompt: null,
    })
  })

  it("never re-offers the migration once SQLite holds data", () => {
    const plan = planDesktopBoot("sqlite", snapshotFromSeed(), snapshotFromSeed())
    expect(plan).toEqual({ storageKind: "sqlite", shouldAutoSeed: false, migrationPrompt: null })
  })

  it("seeds SQLite when both stores are empty", () => {
    expect(planDesktopBoot("sqlite", emptySnapshot(), emptySnapshot())).toEqual({
      storageKind: "sqlite",
      shouldAutoSeed: true,
      migrationPrompt: null,
    })
  })
})

describe("snapshotHasEntities", () => {
  it("treats a seeded flag as data even without entities", () => {
    expect(snapshotHasEntities({ ...emptySnapshot(), seeded: true })).toBe(true)
  })

  it("treats a bare task list as data", () => {
    const snapshot = snapshotFromSeed()
    expect(snapshotHasEntities({ ...snapshot, seeded: false, tasks: snapshot.tasks.slice(0, 1) })).toBe(
      true,
    )
    expect(snapshotHasEntities(emptySnapshot())).toBe(false)
  })
})
