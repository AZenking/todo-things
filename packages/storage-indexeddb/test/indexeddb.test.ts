import "fake-indexeddb/auto"
import Dexie, { type Table } from "dexie"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { defineStorageContract } from "@todo-things/storage/contract-tests"
import { DB_NAME, IndexedDbStorage, TodoThingsDB, META_SEEDED, META_SORT } from "../src"

let counter = 0
let activeDbs: TodoThingsDB[] = []

function uniqueName(): string {
  counter += 1
  return `todo-things-v3-test-${counter}`
}

beforeEach(() => {
  activeDbs = []
})

afterEach(async () => {
  for (const db of activeDbs) {
    try {
      await db.delete()
    } catch {
      // ignore cleanup failures
    }
  }
  activeDbs = []
})

function createTestStorage(): IndexedDbStorage {
  const db = new TodoThingsDB(uniqueName())
  activeDbs.push(db)
  return new IndexedDbStorage(db)
}

defineStorageContract({
  name: "IndexedDB (Dexie)",
  createStorage: () => createTestStorage(),
  cleanup: async (storage) => {
    const indexed = storage as IndexedDbStorage
    activeDbs = activeDbs.filter((db) => db !== indexed.db)
    await indexed.destroy()
  },
})

describe("IndexedDB storage specifics", () => {
  it("keeps the production database name and upgrades the v1 schema in place", async () => {
    expect(DB_NAME).toBe("todo-things-v3")
    const db = new TodoThingsDB()
    expect(db.name).toBe("todo-things-v3")
    expect(db.tables.map((table) => table.name).sort()).toEqual([
      "areas",
      "headings",
      "meta",
      "projects",
      "tags",
      "tasks",
    ])
    expect(db.verno).toBe(3)
  })

  it("reads existing v1 data including seeded and sortOrders metadata rows", async () => {
    const name = uniqueName()
    // Write legacy rows through a v1-only schema, then reopen with the current class so
    // the v2 upgrade pass actually runs over them.
    class LegacyV1DB extends Dexie {
      tasks!: Table<Record<string, unknown>, string>
      projects!: Table<Record<string, unknown>, string>
      headings!: Table<Record<string, unknown>, string>
      tags!: Table<Record<string, unknown>, string>
      meta!: Table<Record<string, unknown>, string>

      constructor() {
        super(name)
        this.version(1).stores({
          tasks: "id, status, projectId, headingId, plannedDate, deadlineDate",
          projects: "id, order",
          headings: "id, projectId, order",
          tags: "id",
          meta: "key",
        })
      }
    }
    const legacy = new LegacyV1DB()
    await legacy.open()
    await legacy.tasks.put({
      id: "legacy-task",
      title: "Existing task",
      notes: "kept",
      checklist: [{ id: "c", text: "check", done: true }],
      tagIds: ["legacy-tag"],
      projectId: "legacy-project",
      headingId: null,
      plannedDate: "2024-03-10",
      deadlineDate: null,
      evening: false,
      someday: false,
      organized: true,
      status: "open",
      createdAt: 1,
      updatedAt: 2,
      completedAt: null,
      canceledAt: null,
      deletedAt: null,
      previousStatus: null,
      order: 4,
    })
    await legacy.projects.put({ id: "legacy-project", name: "Legacy", notes: "", order: 0, createdAt: 1 })
    await legacy.tags.put({ id: "legacy-tag", name: "Legacy" })
    await legacy.meta.bulkPut([
      { key: META_SEEDED, value: true },
      { key: META_SORT, value: { today: ["legacy-task"] } },
    ])
    legacy.close()

    // Opening through the storage adapter runs the v2 upgrade pass, which fills the new
    // container fields so old rows match the current record shape.
    const db = new TodoThingsDB(name)
    activeDbs.push(db)
    const storage = new IndexedDbStorage(db)
    const snapshot = await storage.load()
    expect(snapshot.seeded).toBe(true)
    expect(snapshot.tasks.map((task) => task.id)).toEqual(["legacy-task"])
    expect(snapshot.tasks[0]?.checklist).toHaveLength(1)
    expect(snapshot.tasks[0]?.areaId).toBe(null)
    expect(snapshot.projects[0]?.name).toBe("Legacy")
    expect(snapshot.projects[0]?.areaId).toBe(null)
    expect(snapshot.projects[0]?.tagIds).toEqual([])
    expect(snapshot.tags[0]?.name).toBe("Legacy")
    expect(snapshot.areas).toEqual([])
    expect(snapshot.sortOrders).toEqual({ today: ["legacy-task"] })
    const upgraded = await db.tasks.get("legacy-task")
    expect(upgraded?.areaId).toBe(null)
    const upgradedProject = await db.projects.get("legacy-project")
    expect(upgradedProject?.tagIds).toEqual([])
  })

  it("rejects and propagates task write failure without committing other entities", async () => {
    const storage = createTestStorage()
    const putSpy = vi.spyOn(storage.db.tasks, "put").mockRejectedValueOnce(new Error("quota exceeded"))
    await expect(
      storage.transaction(async (tx) => {
        await tx.putProject({ id: "p", name: "Should not persist", notes: "", areaId: null, tagIds: [], order: 0, createdAt: 1 })
        await tx.putTask({
          id: "t",
          title: "Fails",
          notes: "",
          checklist: [],
          tagIds: [],
          projectId: null,
          areaId: null,
          headingId: null,
          repeatRule: null,
          repeatOriginId: null,
          spawnedFromId: null,
          reminder: null,
          plannedDate: null,
          deadlineDate: null,
          evening: false,
          someday: false,
          organized: false,
          status: "open",
          createdAt: 1,
          updatedAt: 1,
          completedAt: null,
          canceledAt: null,
          deletedAt: null,
          previousStatus: null,
          order: 0,
        })
      }),
    ).rejects.toThrow("quota exceeded")
    putSpy.mockRestore()
    const snapshot = await storage.load()
    expect(snapshot.tasks).toEqual([])
    expect(snapshot.projects).toEqual([])
  })

  it("rejects and propagates delete failure", async () => {
    const storage = createTestStorage()
    const deleteSpy = vi.spyOn(storage.db.tasks, "delete").mockRejectedValueOnce(new Error("delete failed"))
    await expect(
      storage.transaction(async (tx) => {
        await tx.deleteTask("anything")
      }),
    ).rejects.toThrow("delete failed")
    deleteSpy.mockRestore()
  })

  it("rejects load when the database cannot be opened", async () => {
    const storage = createTestStorage()
    const openSpy = vi.spyOn(storage.db, "open").mockRejectedValueOnce(new Error("database blocked"))
    await expect(storage.load()).rejects.toThrow("database blocked")
    openSpy.mockRestore()
  })
})
