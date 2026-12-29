import { describe, expect, it } from "vitest"
import { clone, createSeedData, type Heading, type Project, type SortOrders, type Tag, type Task } from "@todo-things/core"
import {
  BACKUP_FORMAT_VERSION,
  backupFileName,
  exportBackup,
  importBackupFile,
  previewImport,
  serializeBackup,
  validateBackupFile,
} from "../src"
import type { StorageSnapshot, StorageTransaction, TodoStorage } from "../src"

/** Minimal in-memory TodoStorage with an injectable mid-transaction failure. */
class MemoryStorage implements TodoStorage {
  readonly kind = "memory"
  tasks = new Map<string, Task>()
  projects = new Map<string, Project>()
  headings = new Map<string, Heading>()
  tags = new Map<string, Tag>()
  sortOrders: SortOrders = {}
  seeded = false
  failPutTag: Error | null = null

  async load(): Promise<StorageSnapshot> {
    return {
      tasks: [...this.tasks.values()].map(clone),
      projects: [...this.projects.values()].map(clone),
      headings: [...this.headings.values()].map(clone),
      tags: [...this.tags.values()].map(clone),
      sortOrders: clone(this.sortOrders),
      seeded: this.seeded,
    }
  }

  async transaction<T>(work: (tx: StorageTransaction) => Promise<T> | T): Promise<T> {
    const snapshot = {
      tasks: [...this.tasks.entries()],
      projects: [...this.projects.entries()],
      headings: [...this.headings.entries()],
      tags: [...this.tags.entries()],
      sortOrders: this.sortOrders,
      seeded: this.seeded,
    }
    const tx: StorageTransaction = {
      putTask: async (task) => void this.tasks.set(task.id, clone(task)),
      putTasks: async (items) => {
        for (const task of items) this.tasks.set(task.id, clone(task))
      },
      deleteTask: async (id) => void this.tasks.delete(id),
      deleteTasks: async (ids) => {
        for (const id of ids) this.tasks.delete(id)
      },
      putProject: async (project) => void this.projects.set(project.id, clone(project)),
      putHeading: async (heading) => void this.headings.set(heading.id, clone(heading)),
      putTag: async (tag) => {
        if (this.failPutTag) throw this.failPutTag
        this.tags.set(tag.id, clone(tag))
      },
      deleteProject: async (id) => void this.projects.delete(id),
      deleteHeading: async (id) => void this.headings.delete(id),
      deleteTag: async (id) => void this.tags.delete(id),
      putSortOrders: async (sortOrders) => {
        this.sortOrders = clone(sortOrders)
      },
      setSeeded: async (seeded) => {
        this.seeded = seeded
      },
    }
    try {
      return await work(tx)
    } catch (error) {
      this.tasks = new Map(snapshot.tasks)
      this.projects = new Map(snapshot.projects)
      this.headings = new Map(snapshot.headings)
      this.tags = new Map(snapshot.tags)
      this.sortOrders = snapshot.sortOrders
      this.seeded = snapshot.seeded
      throw error
    }
  }

  async seed(sample: Parameters<TodoStorage["seed"]>[0]): Promise<void> {
    this.tasks.clear()
    this.projects.clear()
    this.headings.clear()
    this.tags.clear()
    for (const task of sample.tasks) this.tasks.set(task.id, clone(task))
    for (const project of sample.projects) this.projects.set(project.id, clone(project))
    for (const heading of sample.headings) this.headings.set(heading.id, clone(heading))
    for (const tag of sample.tags) this.tags.set(tag.id, clone(tag))
    this.sortOrders = {}
    this.seeded = true
  }
}

function validBackupFileJson(): string {
  const backup = exportBackup(
    {
      tasks: [
        {
          id: "task-1",
          title: "Pack luggage",
          notes: "",
          checklist: [{ id: "check-1", text: "passport", done: false }],
          tagIds: ["tag-1"],
          projectId: "proj-1",
          headingId: null,
          plannedDate: "2026-01-05",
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
          order: 0,
        },
      ],
      projects: [{ id: "proj-1", name: "Travel", notes: "", order: 0, createdAt: 1 }],
      headings: [],
      tags: [{ id: "tag-1", name: "Trip" }],
      sortOrders: { inbox: ["task-1"] },
      seeded: true,
    },
    "2026-12-29T10:00:00.000Z",
  )
  return serializeBackup(backup)
}

describe("backup export", () => {
  it("serializes with format id, version and full entity set", () => {
    const seed = createSeedData(1)
    const firstSeedTaskId = seed.tasks[0]!.id
    const file = exportBackup(
      {
        tasks: seed.tasks,
        projects: seed.projects,
        headings: seed.headings,
        tags: seed.tags,
        sortOrders: { today: [firstSeedTaskId] },
        seeded: true,
      },
      "2026-12-29T00:00:00.000Z",
    )
    expect(file.format).toBe("todo-things-backup")
    expect(file.version).toBe(BACKUP_FORMAT_VERSION)
    expect(file.exportedAt).toBe("2026-12-29T00:00:00.000Z")
    expect(file.data.tasks).toHaveLength(seed.tasks.length)
    expect(file.data.sortOrders).toEqual({ today: [firstSeedTaskId] })

    const roundTrip = validateBackupFile(serializeBackup(file))
    expect(roundTrip).toEqual({ ok: true, backup: file })
  })

  it("names the file with a sortable timestamp stamp", () => {
    expect(backupFileName(new Date(2026, 11, 29, 9, 5, 3))).toBe("todo-things-backup-20261229-090503.json")
  })
})

describe("backup validation", () => {
  it("rejects invalid JSON and foreign formats", () => {
    expect(validateBackupFile("{not json").ok).toBe(false)
    expect(validateBackupFile(JSON.stringify({ hello: 1 })).ok).toBe(false)
    expect(validateBackupFile(JSON.stringify({ format: "todo-things-backup", version: 99, data: {} })).ok).toBe(false)
  })

  it("rejects dangling project, heading and tag references", () => {
    const raw = validBackupFileJson()
    const parsed = JSON.parse(raw)
    parsed.data.tasks[0].projectId = "proj-missing"
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(false)
    parsed.data.tasks[0].projectId = "proj-1"
    parsed.data.tasks[0].headingId = "heading-missing"
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(false)
    parsed.data.tasks[0].headingId = null
    parsed.data.tasks[0].tagIds = ["tag-missing"]
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(false)
  })

  it("rejects duplicate ids and broken checklist items", () => {
    const parsed = JSON.parse(validBackupFileJson())
    parsed.data.tasks.push(clone(parsed.data.tasks[0]))
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(false)
    parsed.data.tasks.pop()
    parsed.data.tasks[0].checklist[0].done = "yes"
    const result = validateBackupFile(JSON.stringify(parsed))
    expect(result.ok).toBe(false)
  })

  it("rejects bad dates, statuses and sort-order references", () => {
    const parsed = JSON.parse(validBackupFileJson())
    parsed.data.tasks[0].plannedDate = "2026/01/05"
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(false)
    parsed.data.tasks[0].plannedDate = "2026-01-05"
    parsed.data.tasks[0].status = "archived"
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(false)
    parsed.data.tasks[0].status = "open"
    parsed.data.sortOrders = { inbox: ["ghost-id"] }
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(false)
    parsed.data.sortOrders = { inbox: ["task-1"] }
    expect(validateBackupFile(JSON.stringify(parsed)).ok).toBe(true)
  })
})

describe("import", () => {
  it("imports into an empty database and verifies counts", async () => {
    const storage = new MemoryStorage()
    const parsed = validateBackupFile(validBackupFileJson())
    if (!parsed.ok) throw new Error("fixture must validate")
    const result = await importBackupFile(storage, parsed.backup)
    expect(result.verified).toBe(true)
    const snapshot = await storage.load()
    expect(snapshot.tasks.map((task) => task.id)).toEqual(["task-1"])
    expect(snapshot.projects.map((project) => project.id)).toEqual(["proj-1"])
    expect(snapshot.tags.map((tag) => tag.id)).toEqual(["tag-1"])
    expect(snapshot.sortOrders).toEqual({ inbox: ["task-1"] })
    expect(snapshot.seeded).toBe(true)
  })

  it("replaces existing data after preview and rolls back on transaction failure", async () => {
    const storage = new MemoryStorage()
    await storage.seed(createSeedData(1))
    const before = await storage.load()
    const parsed = validateBackupFile(validBackupFileJson())
    if (!parsed.ok) throw new Error("fixture must validate")

    const preview = previewImport(before, parsed.backup)
    expect(preview.incoming.tasks).toBe(1)
    expect(preview.existing.tasks).toBe(before.tasks.length)
    expect(preview.overwriting.tasks).toBe(0)

    storage.failPutTag = new Error("disk failure")
    await expect(importBackupFile(storage, parsed.backup)).rejects.toThrow("disk failure")
    const afterFailure = await storage.load()
    expect(afterFailure.tasks).toEqual(before.tasks)
    expect(afterFailure.projects).toEqual(before.projects)
    expect(afterFailure.seeded).toBe(true)

    storage.failPutTag = null
    const result = await importBackupFile(storage, parsed.backup)
    expect(result.verified).toBe(true)
    const restored = await storage.load()
    expect(restored.tasks.map((task) => task.id)).toEqual(["task-1"])
    expect(restored.tasks[0]?.projectId).toBe("proj-1")
    expect(restored.headings).toEqual([])
  })

  it("reports overlapping ids in the conflict preview", async () => {
    const storage = new MemoryStorage()
    await storage.seed(createSeedData(1))
    const parsed = validateBackupFile(validBackupFileJson())
    if (!parsed.ok) throw new Error("fixture must validate")
    await storage.transaction(async (tx) => {
      await tx.putTask({
        id: "task-1",
        title: "Existing",
        notes: "",
        checklist: [],
        tagIds: [],
        projectId: null,
        headingId: null,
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
    })
    const preview = previewImport(await storage.load(), parsed.backup)
    expect(preview.overwriting.tasks).toBe(1)
    expect(preview.existing.tasks).toBe(1 + createSeedData(1).tasks.length)
  })
})
