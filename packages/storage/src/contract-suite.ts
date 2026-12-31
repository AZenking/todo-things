import { afterEach, describe, expect, it } from "vitest"
import { createSeedData, type Area, type Project, type SeedData, type Tag, type Task } from "@todo-things/core"
import { META_SEEDED, META_SORT, type TodoStorage } from "./types"

export interface StorageContractOptions {
  name: string
  createStorage: () => TodoStorage | Promise<TodoStorage>
  cleanup?: (storage: TodoStorage) => void | Promise<void>
}

function fixedSeed(): SeedData {
  return createSeedData(new Date(2024, 2, 10, 9, 0, 0).getTime())
}

function sortedById<T extends { id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.id.localeCompare(b.id))
}

function sampleTask(id: string, title: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    title,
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
    ...overrides,
  }
}

/**
 * Shared behavioral contract. Every storage implementation runs this same suite so
 * Web (IndexedDB) and future desktop (SQLite) adapters cannot drift.
 */
export function defineStorageContract(options: StorageContractOptions): void {
  const opened: TodoStorage[] = []

  afterEach(async () => {
    while (opened.length > 0) {
      const storage = opened.pop()
      if (storage) await options.cleanup?.(storage)
    }
  })

  async function open(): Promise<TodoStorage> {
    const storage = await options.createStorage()
    opened.push(storage)
    return storage
  }

  describe(`${options.name} storage contract`, () => {
    it("exports the original metadata keys", () => {
      expect(META_SEEDED).toBe("seeded")
      expect(META_SORT).toBe("sortOrders")
    })

    it("starts unseeded and empty on a fresh database", async () => {
      const storage = await open()
      const snapshot = await storage.load()
      expect(snapshot).toEqual({
        tasks: [],
        projects: [],
        headings: [],
        tags: [],
        areas: [],
        sortOrders: {},
        seeded: false,
      })
    })

    it("seeds all entities and metadata atomically", async () => {
      const storage = await open()
      const seed = fixedSeed()
      await storage.seed(seed)
      const snapshot = await storage.load()
      expect(snapshot.seeded).toBe(true)
      expect(snapshot.sortOrders).toEqual({})
      expect(sortedById(snapshot.tasks)).toEqual(sortedById(seed.tasks))
      expect(sortedById(snapshot.projects)).toEqual(sortedById(seed.projects))
      expect(sortedById(snapshot.headings)).toEqual(sortedById(seed.headings))
      expect(sortedById(snapshot.tags)).toEqual(sortedById(seed.tags))
      expect(sortedById(snapshot.areas)).toEqual(sortedById(seed.areas))
    })

    it("round-trips tasks, projects, headings, tags and sort orders", async () => {
      const storage = await open()
      const task = sampleTask("task-1", "Write contract", {
        notes: "line one",
        checklist: [{ id: "c1", text: "step", done: true }],
        tagIds: ["tag-1"],
        plannedDate: "2024-03-11",
        deadlineDate: "2024-03-12",
        evening: true,
        organized: true,
        repeatRule: { anchor: "completion", frequency: "weekly", interval: 2, weekdays: [1] },
        repeatOriginId: "task-1",
        reminder: { at: 1_710_000_000_000, timeZone: "Asia/Shanghai" },
        order: 3,
      })
      const project: Project = { id: "proj-1", name: "Project", notes: "", areaId: "area-1", tagIds: ["tag-1"], order: 0, createdAt: 5, completedAt: null }
      const heading = { id: "head-1", projectId: "proj-1", name: "Heading", order: 0 }
      const tag: Tag = { id: "tag-1", name: "Focus", color: "#3e6db5", order: 2 }
      const area: Area = { id: "area-1", name: "Area", notes: "note", tagIds: ["tag-1"], order: 1, createdAt: 6 }
      const sortOrders = { inbox: ["task-1"], "project:proj-1": ["task-1"] }

      await storage.transaction(async (tx) => {
        await tx.putTask(task)
        await tx.putProject(project)
        await tx.putHeading(heading)
        await tx.putTag(tag)
        await tx.putArea(area)
        await tx.putSortOrders(sortOrders)
        await tx.setSeeded(true)
      })

      const snapshot = await storage.load()
      expect(snapshot.tasks).toEqual([task])
      expect(snapshot.projects).toEqual([project])
      expect(snapshot.headings).toEqual([heading])
      expect(snapshot.tags).toEqual([tag])
      expect(snapshot.areas).toEqual([area])
      expect(snapshot.sortOrders).toEqual(sortOrders)
      expect(snapshot.seeded).toBe(true)
    })

    it("keeps optional tag color and order when absent (v1 compatibility)", async () => {
      const storage = await open()
      await storage.transaction(async (tx) => {
        await tx.putTask(sampleTask("t-a", "A", { areaId: "area-x" }))
        await tx.putArea({ id: "area-x", name: "X", notes: "", tagIds: [], order: 0, createdAt: 1 })
        await tx.putTag({ id: "tag-bare", name: "Bare" })
      })
      const snapshot = await storage.load()
      expect(snapshot.tags).toEqual([{ id: "tag-bare", name: "Bare" }])
      expect(snapshot.tasks[0]?.areaId).toBe("area-x")
      expect(snapshot.tasks[0]?.repeatRule).toBeNull()
      expect(snapshot.tasks[0]?.repeatOriginId).toBeNull()
      expect(snapshot.tasks[0]?.spawnedFromId).toBeNull()
      expect(snapshot.tasks[0]?.reminder).toBeNull()
      expect(snapshot.areas).toEqual([{ id: "area-x", name: "X", notes: "", tagIds: [], order: 0, createdAt: 1 }])
    })

    it("round-trips repeat chain fields and reminders and clears them on rewrite", async () => {
      const storage = await open()
      await storage.transaction(async (tx) => {
        await tx.putTasks([
          sampleTask("r-1", "Every day", {
            plannedDate: "2024-03-10",
            organized: true,
            repeatRule: { anchor: "planned", frequency: "daily", interval: 1 },
            repeatOriginId: "r-1",
            reminder: { at: 42, timeZone: "UTC" },
          }),
          sampleTask("r-2", "Next instance", {
            plannedDate: "2024-03-11",
            organized: true,
            repeatRule: { anchor: "planned", frequency: "daily", interval: 1 },
            repeatOriginId: "r-1",
            spawnedFromId: "r-1",
          }),
        ])
      })
      const snapshot = await storage.load()
      const first = snapshot.tasks.find((task) => task.id === "r-1")
      const second = snapshot.tasks.find((task) => task.id === "r-2")
      expect(first?.repeatRule).toEqual({ anchor: "planned", frequency: "daily", interval: 1 })
      expect(first?.reminder).toEqual({ at: 42, timeZone: "UTC" })
      expect(second?.spawnedFromId).toBe("r-1")

      // Clearing repeats/reminders persists (e.g. completion clears the reminder).
      await storage.transaction(async (tx) => {
        await tx.putTask(sampleTask("r-1", "Every day", { plannedDate: "2024-03-10", organized: true }))
      })
      const cleared = await storage.load()
      expect(cleared.tasks.find((task) => task.id === "r-1")?.repeatRule).toBeNull()
      expect(cleared.tasks.find((task) => task.id === "r-1")?.reminder).toBeNull()
    })

    it("updates and deletes records by id", async () => {
      const storage = await open()
      const first = sampleTask("a", "First")
      const second = sampleTask("b", "Second")
      await storage.transaction(async (tx) => {
        await tx.putTasks([first, second])
      })
      await storage.transaction(async (tx) => {
        await tx.putTask({ ...first, title: "First edited", updatedAt: 9 })
      })
      let snapshot = await storage.load()
      expect(snapshot.tasks.find((task) => task.id === "a")?.title).toBe("First edited")

      await storage.transaction(async (tx) => {
        await tx.deleteTask("a")
      })
      snapshot = await storage.load()
      expect(snapshot.tasks.map((task) => task.id)).toEqual(["b"])

      await storage.transaction(async (tx) => {
        await tx.deleteTasks(["b"])
      })
      snapshot = await storage.load()
      expect(snapshot.tasks).toEqual([])
    })

    it("rolls back every entity when a unit of work fails", async () => {
      const storage = await open()
      const seed = fixedSeed()
      await storage.seed(seed)
      const original = await storage.load()

      await expect(
        storage.transaction(async (tx) => {
          await tx.putTask(sampleTask("new-task", "Should roll back"))
          await tx.putProject({ id: "new-project", name: "Rollback", notes: "", areaId: null, tagIds: [], order: 9, createdAt: 1 })
          await tx.putTag({ id: "new-tag", name: "Rollback" })
          await tx.putArea({ id: "new-area", name: "Rollback", notes: "", tagIds: [], order: 1, createdAt: 1 })
          await tx.putSortOrders({ inbox: ["new-task"] })
          await tx.setSeeded(false)
          throw new Error("simulated transaction failure")
        }),
      ).rejects.toThrow("simulated transaction failure")

      const after = await storage.load()
      expect(after.seeded).toBe(original.seeded)
      expect(after.tasks).toEqual(original.tasks)
      expect(after.projects).toEqual(original.projects)
      expect(after.tags).toEqual(original.tags)
      expect(after.areas).toEqual(original.areas)
      expect(after.sortOrders).toEqual(original.sortOrders)
    })

    it("propagates write and delete failures through transaction", async () => {
      const storage = await open()
      await expect(
        storage.transaction(async (tx) => {
          await tx.putTask({ ...sampleTask("bad", "bad"), id: undefined as unknown as string })
        }),
      ).rejects.toBeTruthy()
      await expect(
        storage.transaction(async (tx) => {
          await tx.deleteTask(undefined as unknown as string)
        }),
      ).rejects.toBeTruthy()
    })

    it("deletes projects, headings, tags and areas by id inside a transaction", async () => {
      const storage = await open()
      await storage.transaction(async (tx) => {
        await tx.putTask(sampleTask("t-1", "Task"))
        await tx.putProject({ id: "p-1", name: "Project", notes: "", areaId: null, tagIds: [], order: 0, createdAt: 1 })
        await tx.putHeading({ id: "h-1", projectId: "p-1", name: "Heading", order: 0 })
        await tx.putTag({ id: "tag-1", name: "Focus" })
        await tx.putArea({ id: "a-1", name: "Area", notes: "", tagIds: [], order: 0, createdAt: 1 })
        await tx.setSeeded(true)
      })
      await storage.transaction(async (tx) => {
        await tx.deleteProject("p-1")
        await tx.deleteHeading("h-1")
        await tx.deleteTag("tag-1")
        await tx.deleteArea("a-1")
        await tx.deleteTask("t-1")
      })
      const snapshot = await storage.load()
      expect(snapshot.tasks).toEqual([])
      expect(snapshot.projects).toEqual([])
      expect(snapshot.headings).toEqual([])
      expect(snapshot.tags).toEqual([])
      expect(snapshot.areas).toEqual([])
      expect(snapshot.seeded).toBe(true)
    })

    it("upserts areas and reflects edits on reload", async () => {
      const storage = await open()
      const area: Area = { id: "a-1", name: "Area", notes: "", tagIds: ["tag-1"], order: 0, createdAt: 1 }
      await storage.transaction(async (tx) => {
        await tx.putArea(area)
        await tx.putTag({ id: "tag-1", name: "Focus" })
      })
      await storage.transaction(async (tx) => {
        await tx.putArea({ ...area, name: "Renamed", tagIds: [] })
      })
      const snapshot = await storage.load()
      expect(snapshot.areas).toEqual([{ ...area, name: "Renamed", tagIds: [] }])
    })

    it("resets to sample data without leftovers and clears sort orders", async () => {
      const storage = await open()
      const seed = fixedSeed()
      await storage.seed(seed)
      await storage.transaction(async (tx) => {
        await tx.putTask(sampleTask("extra", "Extra"))
        await tx.putSortOrders({ today: ["extra"] })
      })
      const nextSeed = { ...seed, tags: [{ id: "t-new", name: "New" }], areas: [{ id: "a-new", name: "New area", notes: "", tagIds: [], order: 0, createdAt: 1 }] }
      await storage.seed(nextSeed)
      const snapshot = await storage.load()
      expect(snapshot.seeded).toBe(true)
      expect(snapshot.sortOrders).toEqual({})
      expect(sortedById(snapshot.tasks)).toEqual(sortedById(nextSeed.tasks))
      expect(sortedById(snapshot.tags)).toEqual(sortedById(nextSeed.tags))
      expect(sortedById(snapshot.areas)).toEqual(sortedById(nextSeed.areas))
      expect(sortedById(snapshot.projects)).toEqual(sortedById(nextSeed.projects))
    })
  })
}
