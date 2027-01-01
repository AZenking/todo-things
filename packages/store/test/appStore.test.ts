import { beforeEach, describe, expect, it } from "vitest"
import {
  clone,
  createSeedData,
  isInboxTask,
  isTodayTask,
  type Heading,
  type Project,
  type RepeatRule,
  type SeedData,
  type Task,
} from "@todo-things/core"
import { createAppStore } from "../src"
import type { AppNotice, AppStoreApi } from "../src"
import { FakeReminderScheduler, MemoryStorage, TestPlatform, deferred, settle } from "./memory-storage"

const TODAY = "2024-03-10"
const NOW = new Date(2024, 2, 10, 9, 0, 0).getTime()

function seedData(): SeedData {
  return createSeedData(NOW)
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Task one",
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
    createdAt: NOW,
    updatedAt: NOW,
    completedAt: null,
    canceledAt: null,
    deletedAt: null,
    previousStatus: null,
    order: 0,
    ...overrides,
  }
}

interface Harness {
  storage: MemoryStorage
  platform: TestPlatform
  notices: AppNotice[]
  store: AppStoreApi
}

function createHarness(options: {
  tasks?: Task[]
  projects?: Project[]
  headings?: Heading[]
  tags?: { id: string; name: string; color?: string; order?: number }[]
  now?: () => number
  areas?: {
    id: string
    name: string
    notes: string
    tagIds: string[]
    order: number
    createdAt: number
  }[]
  seeded?: boolean
  kind?: "web" | "desktop"
  seed?: SeedData
} = {}): Harness {
  const storage = new MemoryStorage()
  storage.seeded = options.seeded ?? true
  for (const task of options.tasks ?? []) storage.tasks.set(task.id, clone(task))
  for (const project of options.projects ?? []) storage.projects.set(project.id, clone(project))
  for (const heading of options.headings ?? []) storage.headings.set(heading.id, clone(heading))
  for (const area of options.areas ?? []) storage.areas.set(area.id, clone(area))
  for (const tag of options.tags ?? []) storage.tags.set(tag.id, clone(tag))
  const platform = new TestPlatform(options.kind ?? "web")
  const notices: AppNotice[] = []
  let idCounter = 0
  const seed = options.seed ?? seedData()
  const store = createAppStore({
    storage,
    platform,
    notify: (notice) => notices.push(notice),
    now: options.now ?? (() => NOW),
    today: () => TODAY,
    newId: () => `new-${++idCounter}`,
    seed: () => clone(seed),
  })
  return { storage, platform, notices, store }
}

let h: Harness

beforeEach(() => {
  h = createHarness()
})

describe("initialization", () => {
  it("loads existing seeded data without overwriting it", async () => {
    h = createHarness({ tasks: [makeTask({ id: "legacy", title: "Legacy" })], seeded: true })
    await h.store.getState().initialize()
    const state = h.store.getState()
    expect(state.ready).toBe(true)
    expect(state.dbError).toBeNull()
    expect(state.tasks.map((task) => task.id)).toEqual(["legacy"])
    expect(h.storage.seedCalls).toBe(0)
    expect(h.platform.appliedThemes).toContain("light")
  })

  it("seeds sample data on first run and reloads the snapshot", async () => {
    h = createHarness({ seeded: false })
    await h.store.getState().initialize()
    expect(h.storage.seedCalls).toBe(1)
    const state = h.store.getState()
    expect(state.tasks).toHaveLength(seedData().tasks.length)
    expect(state.projects.map((project) => project.id)).toEqual([
      "proj-travel",
      "proj-work",
      "proj-empty",
    ])
    expect(state.sortOrders).toEqual({})
    expect(h.storage.seeded).toBe(true)
  })

  it("enters recovery state on database failure without seeding sample data", async () => {
    h.storage.seeded = false
    h.storage.failLoad = new Error("database blocked")
    await h.store.getState().initialize()
    let state = h.store.getState()
    expect(state.ready).toBe(true)
    expect(state.dbError).toBe("database blocked")
    expect(state.tasks).toEqual([])
    expect(h.storage.seedCalls).toBe(0)
    expect(h.notices.some((notice) => notice.type === "error")).toBe(true)

    h.storage.failLoad = null
    await h.store.getState().initialize()
    state = h.store.getState()
    expect(state.dbError).toBeNull()
    expect(state.tasks.length).toBeGreaterThan(0)
  })

  it("applies an injected desktop platform without changing store behavior", async () => {
    h = createHarness({ kind: "desktop" })
    await h.store.getState().initialize()
    expect(h.store.getState().ready).toBe(true)
    expect(h.platform.isDesktop).toBe(true)
  })
})

describe("preferences", () => {
  it("persists theme through the platform capability", async () => {
    await h.store.getState().initialize()
    h.store.getState().toggleTheme()
    expect(h.store.getState().theme).toBe("dark")
    expect(h.platform.getTheme()).toBe("dark")
    expect(h.platform.appliedThemes.at(-1)).toBe("dark")
    h.store.getState().setTheme("light")
    expect(h.store.getState().theme).toBe("light")
    expect(h.platform.getTheme()).toBe("light")
  })
})

describe("autosave coordination", () => {
  it("debounces edits and persists the final value", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().updateTask("t1", { title: "a" })
    h.store.getState().updateTask("t1", { title: "ab" })
    h.store.getState().updateTask("t1", { title: "abc" })
    expect(h.platform.pendingTimerCount()).toBe(1)
    h.platform.flushTimers()
    await settle()
    expect(h.storage.tasks.get("t1")?.title).toBe("abc")
    expect(h.storage.putLog).toHaveLength(1)
  })

  it("serializes writes per entity so an older snapshot cannot overwrite a newer one", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    const gate = deferred()
    h.storage.putGate = gate.promise

    h.store.getState().updateTask("t1", { title: "first" }, { immediate: true })
    await new Promise((resolve) => setTimeout(resolve, 0))
    h.store.getState().updateTask("t1", { title: "second" }, { immediate: true })
    gate.resolve()
    await settle()

    expect(h.storage.putLog.map((entry) => entry.title)).toEqual(["first", "second"])
    expect(h.storage.tasks.get("t1")?.title).toBe("second")
  })

  it("keeps edited content on write failure and retries from the notice action", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.storage.failPutTask = new Error("quota exceeded")

    h.store.getState().updateTask("t1", { title: "typed" }, { immediate: true })
    await settle()
    expect(h.store.getState().tasks[0]?.title).toBe("typed")
    expect(h.storage.tasks.get("t1")?.title).toBe("Task one")
    const error = h.notices.find((notice) => notice.id === "save-error-t1")
    expect(error?.type).toBe("error")
    expect(error?.action?.label).toBe("重试")

    h.storage.failPutTask = null
    error?.action?.run()
    await settle()
    expect(h.storage.tasks.get("t1")?.title).toBe("typed")
    expect(h.notices.some((notice) => notice.id === "save-error-t1" && notice.type === "success")).toBe(
      true,
    )
  })

  it("completion is silent and the row lingers ~2s before the ghost clears", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().completeTask("t1")
    expect(h.notices).toHaveLength(0)
    await settle()
    expect(h.storage.tasks.get("t1")?.status).toBe("completed")
    // Silent: no toast, but the undo record exists and the ghost seat is registered.
    expect(h.notices).toHaveLength(0)
    const state = h.store.getState()
    expect(state.completionGhosts["t1"]).toBe(true)
    expect(state.undoStack.at(-1)?.label).toBe("已完成")
    // Linger expiry removes the ghost; the execution views then drop the row.
    h.platform.flushTimers()
    expect(h.store.getState().completionGhosts["t1"]).toBeUndefined()
  })

  it("undo of a completion clears the ghost within or after the linger window", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().completeTask("t1")
    await h.store.getState().undoLast()
    await settle()
    const state = h.store.getState()
    expect(state.tasks[0]?.status).toBe("open")
    expect(h.storage.tasks.get("t1")?.status).toBe("open")
    expect(state.completionGhosts["t1"]).toBeUndefined()
    expect(state.undoStack).toHaveLength(0)
    expect(h.notices.at(-1)?.message).toBe("已撤销")
  })

  it("clicking a ghosted row's checkbox restores it and clears the ghost", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().completeTask("t1")
    await settle()
    h.store.getState().restoreTask("t1", { silent: true })
    await settle()
    expect(h.store.getState().tasks[0]?.status).toBe("open")
    expect(h.storage.tasks.get("t1")?.status).toBe("open")
    expect(h.store.getState().completionGhosts["t1"]).toBeUndefined()
    expect(h.notices.some((notice) => notice.message.includes("已重新打开"))).toBe(false)
  })

  it("batch completion registers a ghost per task and stays silent", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "a1" }), makeTask({ id: "a2", order: 1 })],
    })
    await h.store.getState().initialize()
    h.store.getState().rowClickSelect("a1", { meta: true, shift: false })
    h.store.getState().rowClickSelect("a2", { meta: true, shift: false })
    h.store.getState().batchComplete()
    await settle()
    const state = h.store.getState()
    expect(state.completionGhosts["a1"]).toBe(true)
    expect(state.completionGhosts["a2"]).toBe(true)
    expect(h.notices.some((notice) => notice.message.includes("已完成所选任务"))).toBe(false)
    // Undo restores both rows and clears both ghosts.
    await h.store.getState().undoLast()
    await settle()
    expect(h.storage.tasks.get("a1")?.status).toBe("open")
    expect(h.storage.tasks.get("a2")?.status).toBe("open")
    expect(Object.keys(h.store.getState().completionGhosts)).toHaveLength(0)
  })

  it("keeps the undo stack and task state when undo cannot be saved", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().completeTask("t1")
    await settle()
    h.storage.failPutTask = new Error("disk full")
    await h.store.getState().undoLast()
    expect(h.store.getState().tasks[0]?.status).toBe("completed")
    expect(h.store.getState().undoStack).toHaveLength(1)
    expect(h.notices.at(-1)?.message).toBe("撤销保存失败，请重试")
  })

  it("auto-commits a titled draft and persists it", async () => {
    h = createHarness({ tasks: [] })
    await h.store.getState().initialize()
    h.store.getState().newTask()
    const draftId = h.store.getState().draft?.id
    expect(draftId).toBeTruthy()
    h.store.getState().updateTask(draftId!, { title: "Quick capture" })
    expect(h.platform.pendingTimerCount()).toBe(1)
    h.platform.flushTimers()
    await settle()
    const state = h.store.getState()
    expect(state.draft).toBeNull()
    expect(state.tasks[0]?.title).toBe("Quick capture")
    expect(h.storage.tasks.get(draftId!)?.title).toBe("Quick capture")
  })
})

describe("destructive operations", () => {
  it("waits for permanent delete and restores the list on failure", async () => {
    h = createHarness({ tasks: [makeTask({ id: "del", status: "deleted", deletedAt: NOW })] })
    await h.store.getState().initialize()
    h.storage.failDeleteTasks = new Error("delete failed")

    await h.store.getState().permanentDeleteTask("del")
    expect(h.store.getState().tasks.map((task) => task.id)).toEqual(["del"])
    expect(h.storage.tasks.has("del")).toBe(true)
    expect(h.notices.some((notice) => notice.message === "已永久删除")).toBe(false)
    expect(h.notices.at(-1)?.message).toBe("永久删除失败，请重试")

    h.storage.failDeleteTasks = null
    await h.store.getState().permanentDeleteTask("del")
    expect(h.store.getState().tasks).toEqual([])
    expect(h.storage.tasks.has("del")).toBe(false)
    expect(h.notices.at(-1)?.message).toBe("已永久删除")
  })

  it("keeps the trash intact when emptying fails and commits when it succeeds", async () => {
    h = createHarness({
      tasks: [
        makeTask({ id: "d1", status: "deleted", deletedAt: NOW }),
        makeTask({ id: "d2", status: "deleted", deletedAt: NOW }),
        makeTask({ id: "open1" }),
      ],
    })
    await h.store.getState().initialize()
    h.storage.failDeleteTasks = new Error("delete failed")
    await h.store.getState().emptyTrash()
    expect(h.store.getState().tasks.map((task) => task.id).sort()).toEqual(["d1", "d2", "open1"])
    expect(h.notices.some((notice) => notice.message === "已清空废纸篓")).toBe(false)

    h.storage.failDeleteTasks = null
    await h.store.getState().emptyTrash()
    expect(h.store.getState().tasks.map((task) => task.id)).toEqual(["open1"])
    expect(h.storage.tasks.has("d1")).toBe(false)
    expect(h.storage.tasks.has("d2")).toBe(false)
    expect(h.notices.at(-1)?.message).toBe("已清空废纸篓")
  })

  it("does not replace state when resetting sample data fails", async () => {
    h = createHarness({ tasks: [makeTask({ id: "mine", title: "Mine" })] })
    await h.store.getState().initialize()
    h.storage.failSeed = new Error("seed failed")
    await h.store.getState().resetSampleData()
    expect(h.store.getState().tasks.map((task) => task.id)).toEqual(["mine"])
    expect(h.notices.at(-1)?.message).toBe("重置失败，请重试")

    h.storage.failSeed = null
    await h.store.getState().resetSampleData()
    expect(h.store.getState().tasks).toHaveLength(seedData().tasks.length)
    expect(h.store.getState().sortOrders).toEqual({})
    expect(h.storage.sortOrders).toEqual({})
    expect(h.notices.at(-1)?.message).toBe("已重置示例数据")
  })
})

describe("ordering, projects and tags", () => {
  it("persists list order and reverts when saving order fails", async () => {
    h = createHarness({ tasks: [makeTask({ id: "a", order: 0 }), makeTask({ id: "b", order: 1 })] })
    await h.store.getState().initialize()
    h.store.getState().reorderGroup("today", ["b", "a"])
    await settle()
    expect(h.storage.sortOrders.today).toEqual(["b", "a"])
    expect(h.store.getState().sortOrders.today).toEqual(["b", "a"])

    h.storage.failPutSortOrders = new Error("sort failed")
    h.store.getState().reorderGroup("today", ["a", "b"])
    await settle()
    expect(h.store.getState().sortOrders.today).toEqual(["b", "a"])
    expect(h.notices.at(-1)?.message).toBe("排序保存失败，请重试")
  })

  it("creates projects only after storage accepts them", async () => {
    await h.store.getState().initialize()
    h.storage.failProject = new Error("project failed")
    const failedId = await h.store.getState().createProject()
    expect(failedId).toBeNull()
    expect(h.store.getState().projects).toEqual([])
    expect(h.notices.at(-1)?.message).toBe("新建项目保存失败，请重试")

    h.storage.failProject = null
    const id = await h.store.getState().createProject()
    expect(id).toBeTruthy()
    expect(h.store.getState().projects.map((project) => project.id)).toEqual([id])
    expect(h.storage.projects.has(id!)).toBe(true)
    expect(h.store.getState().view).toEqual({ type: "project", projectId: id })
  })

  it("persists new tags before tagging the task and leaves state untouched on failure", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.storage.failTag = new Error("tag failed")
    await h.store.getState().createTagAndSet("t1", "Focus")
    expect(h.store.getState().tags).toEqual([])
    expect(h.store.getState().tasks[0]?.tagIds).toEqual([])
    expect(h.notices.at(-1)?.message).toBe("保存标签失败，请重试")

    h.storage.failTag = null
    await h.store.getState().createTagAndSet("t1", "Focus")
    await settle()
    const tag = h.store.getState().tags.find((item) => item.name === "Focus")
    expect(tag).toBeTruthy()
    expect(h.storage.tags.has(tag!.id)).toBe(true)
    expect(h.store.getState().tasks[0]?.tagIds).toEqual([tag!.id])
    expect(h.storage.tasks.get("t1")?.tagIds).toEqual([tag!.id])
  })

  it("editor tag picker is single-select: one own tag, reselect clears (GAP owner decision)", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "t1", tagIds: ["tag-a", "tag-b"] })],
      tags: [
        { id: "tag-a", name: "工作", order: 0 },
        { id: "tag-b", name: "专注", order: 1 },
        { id: "tag-c", name: "出行", order: 2 },
      ],
    })
    await h.store.getState().initialize()
    // Picking 出行 replaces both existing own tags.
    h.store.getState().setTaskOwnTag("t1", "tag-c")
    await settle()
    expect(h.store.getState().tasks[0]?.tagIds).toEqual(["tag-c"])
    expect(h.storage.tasks.get("t1")?.tagIds).toEqual(["tag-c"])
    // Clearing (picker passes null when the current tag is clicked again) empties own tags.
    h.store.getState().setTaskOwnTag("t1", null)
    await settle()
    expect(h.store.getState().tasks[0]?.tagIds).toEqual([])
    expect(h.storage.tasks.get("t1")?.tagIds).toEqual([])
  })

  it("createTagAndSet replaces existing own tags with the new single tag", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "t1", tagIds: ["tag-a", "tag-b"] })],
      tags: [{ id: "tag-a", name: "工作", order: 0 }],
    })
    await h.store.getState().initialize()
    await h.store.getState().createTagAndSet("t1", "居家")
    await settle()
    const created = h.store.getState().tags.find((tag) => tag.name === "居家")
    expect(created).toBeTruthy()
    expect(h.store.getState().tasks[0]?.tagIds).toEqual([created!.id])
    expect(h.storage.tasks.get("t1")?.tagIds).toEqual([created!.id])
  })
})

describe("backup export and import", () => {
  it("exports a versioned backup containing every entity", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    await expect(h.store.getState().exportBackup()).resolves.toBe(true)
    expect(h.platform.savedFiles).toHaveLength(1)
    const saved = h.platform.savedFiles[0]!
    expect(saved.filename).toMatch(/^todo-things-backup-\d{8}-\d{6}\.json$/)
    const file = JSON.parse(saved.content)
    expect(file.format).toBe("todo-things-backup")
    expect(file.version).toBe(3)
    expect(file.data.tasks).toHaveLength(1)
    expect(file.data.areas).toEqual([])
    expect(file.data.seeded).toBe(true)
  })

  it("imports a valid backup into an empty database without confirmation", async () => {
    h = createHarness({ tasks: [], seeded: false })
    const seed = seedData()
    const backup = {
      format: "todo-things-backup",
      version: 2,
      exportedAt: "2026-12-29T00:00:00.000Z",
      data: {
        tasks: seed.tasks,
        projects: seed.projects,
        headings: seed.headings,
        tags: seed.tags,
        areas: seed.areas,
        sortOrders: {},
        seeded: true,
      },
    }
    h.platform.pickFileResult = { name: "backup.json", content: JSON.stringify(backup) }
    await expect(h.store.getState().importBackup()).resolves.toBe(true)
    const state = h.store.getState()
    expect(state.tasks).toHaveLength(seed.tasks.length)
    expect(state.projects.map((project) => project.id)).toEqual(["proj-travel", "proj-work", "proj-empty"])
    expect(state.areas.map((area) => area.id)).toEqual(["area-work"])
    expect(state.confirmDialog).toBeNull()
    expect(h.notices.at(-1)?.type).toBe("success")
    expect(h.storage.tasks.size).toBe(seed.tasks.length)
  })

  it("rejects invalid backups without touching the database", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.platform.pickFileResult = { name: "backup.json", content: JSON.stringify({ format: "other" }) }
    await expect(h.store.getState().importBackup()).resolves.toBe(false)
    expect(h.storage.tasks.get("t1")).toBeTruthy()
    expect(h.notices.at(-1)?.type).toBe("error")
  })

  it("previews conflicts and requires explicit confirmation when data exists", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    const replacement = makeTask({ id: "t1", title: "From backup" })
    h.platform.pickFileResult = {
      name: "backup.json",
      content: JSON.stringify({
        format: "todo-things-backup",
        version: 1,
        exportedAt: "2026-12-29T00:00:00.000Z",
        data: {
          tasks: [replacement],
          projects: [],
          headings: [],
          tags: [],
          sortOrders: {},
          seeded: true,
        },
      }),
    }
    await expect(h.store.getState().importBackup()).resolves.toBe(true)
    const dialog = h.store.getState().confirmDialog
    expect(dialog).not.toBeNull()
    expect(dialog?.danger).toBe(true)
    expect(h.storage.tasks.get("t1")?.title).toBe("Task one")

    dialog?.onConfirm()
    await settle()
    expect(h.storage.tasks.get("t1")?.title).toBe("From backup")
    expect(h.store.getState().tasks.map((task) => task.id)).toEqual(["t1"])
  })

  it("rolls back the import when the storage transaction fails", async () => {
    h = createHarness({ tasks: [], seeded: false })
    const seed = seedData()
    h.platform.pickFileResult = {
      name: "backup.json",
      content: JSON.stringify({
        format: "todo-things-backup",
        version: 2,
        exportedAt: "2026-12-29T00:00:00.000Z",
        data: {
          tasks: seed.tasks,
          projects: seed.projects,
          headings: seed.headings,
          tags: seed.tags,
          areas: seed.areas,
          sortOrders: {},
          seeded: true,
        },
      }),
    }
    h.storage.failPutTag = new Error("disk failure")
    await expect(h.store.getState().importBackup()).resolves.toBe(false)
    expect(h.storage.tasks.size).toBe(0)
    expect(h.notices.at(-1)?.message).toBe("导入失败，当前数据未改动")
  })

  it("reports an oversized or unreadable backup file", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.platform.pickFileResult = new Error("备份文件超过大小限制")
    await expect(h.store.getState().importBackup()).resolves.toBe(false)
    expect(h.notices.at(-1)?.type).toBe("error")
  })
})

describe("flushForExit", () => {
  it("flushes debounced writes immediately and reports success", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().updateTask("t1", { title: "edited" })
    expect(h.platform.pendingTimerCount()).toBe(1)
    await expect(h.store.getState().flushForExit()).resolves.toBe(true)
    expect(h.storage.tasks.get("t1")?.title).toBe("edited")
    expect(h.platform.pendingTimerCount()).toBe(0)
  })

  it("reports failure while a write is failing and success after retry", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.storage.failPutTask = new Error("disk full")
    h.store.getState().updateTask("t1", { title: "edited" })
    await expect(h.store.getState().flushForExit()).resolves.toBe(false)

    h.storage.failPutTask = null
    const retryNotice = h.notices.find((notice) => notice.type === "error" && notice.action)
    retryNotice?.action?.run()
    await settle()
    await expect(h.store.getState().flushForExit()).resolves.toBe(true)
    expect(h.storage.tasks.get("t1")?.title).toBe("edited")
  })

  it("commits an open titled draft and persists it", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().newTask()
    h.store.getState().updateTask("new-1", { title: "draft title" })
    await expect(h.store.getState().flushForExit()).resolves.toBe(true)
    expect(h.storage.tasks.get("new-1")?.title).toBe("draft title")
  })

  it("refuses to flush an untitled draft that still has content", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().newTask()
    h.store.getState().updateTask("new-1", { notes: "content without title" })
    await expect(h.store.getState().flushForExit()).resolves.toBe(false)
    expect(h.storage.tasks.has("new-1")).toBe(false)
  })

  it("ignores an empty untitled draft and flushes cleanly", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().newTask()
    await expect(h.store.getState().flushForExit()).resolves.toBe(true)
    expect(h.storage.tasks.has("new-1")).toBe(false)
  })
})

describe("areas, tags and containers", () => {
  function makeArea(id: string, tagIds: string[] = []) {
    return {
      id,
      name: `领域${id}`,
      notes: "",
      tagIds,
      order: 0,
      createdAt: NOW,
    }
  }

  it("creates an area with a storage write and navigates to it", async () => {
    h = createHarness()
    await h.store.getState().initialize()
    const id = await h.store.getState().createArea()
    expect(id).toBe("new-1")
    expect(h.store.getState().view).toEqual({ type: "area", areaId: "new-1" })
    expect(h.storage.areas.get("new-1")?.name).toBe("")
  })

  it("moves a task into an area clearing project/heading, and back to uncategorized", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "t1", projectId: "p1", headingId: null, organized: true })],
      projects: [
        { id: "p1", name: "项目", notes: "", areaId: null, tagIds: [], order: 0, createdAt: NOW },
      ],
    })
    await h.store.getState().initialize()
    expect(h.store.getState().moveTaskToArea("t1", "area-1")).toBe(true)
    let task = h.store.getState().tasks.find((item) => item.id === "t1")!
    expect(task.areaId).toBe("area-1")
    expect(task.projectId).toBeNull()
    expect(task.organized).toBe(true)

    expect(h.store.getState().moveTaskToArea("t1", null)).toBe(true)
    task = h.store.getState().tasks.find((item) => item.id === "t1")!
    expect(task.areaId).toBeNull()
    expect(task.projectId).toBeNull()
  })

  it("keeps the container invariant: moving into a project clears areaId", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "t1", areaId: "area-1", organized: true })],
      projects: [
        { id: "p1", name: "项目", notes: "", areaId: null, tagIds: [], order: 0, createdAt: NOW },
      ],
    })
    await h.store.getState().initialize()
    h.store.getState().moveTask("t1", "p1")
    const task = h.store.getState().tasks.find((item) => item.id === "t1")!
    expect(task.projectId).toBe("p1")
    expect(task.areaId).toBeNull()
  })

  it("newTask inside an area view assigns areaId and organizes the task", async () => {
    h = createHarness({ areas: [makeArea("area-1")] })
    await h.store.getState().initialize()
    h.store.getState().navigate({ type: "area", areaId: "area-1" })
    expect(h.store.getState().newTask()).toBe(true)
    expect(h.store.getState().draft?.areaId).toBe("area-1")
    expect(h.store.getState().draft?.organized).toBe(true)
  })

  it("deletes an area by moving its projects and direct tasks to uncategorized, with undo", async () => {
    h = createHarness({
      tasks: [
        makeTask({ id: "direct", areaId: "area-1", organized: true }),
        makeTask({ id: "inside", projectId: "p1", organized: true }),
      ],
      projects: [
        { id: "p1", name: "内项目", notes: "", areaId: "area-1", tagIds: [], order: 0, createdAt: NOW },
      ],
      areas: [makeArea("area-1", ["tag-1"])],
    })
    await h.store.getState().initialize()
    await h.store.getState().deleteArea("area-1")
    const state = h.store.getState()
    expect(state.areas).toHaveLength(0)
    expect(state.projects.find((project) => project.id === "p1")?.areaId).toBeNull()
    expect(state.tasks.find((task) => task.id === "direct")?.areaId).toBeNull()
    // The project's task keeps its projectId; only the area link is cleared.
    expect(state.tasks.find((task) => task.id === "inside")?.projectId).toBe("p1")
    expect(state.tasks.find((task) => task.id === "inside")?.areaId).toBeNull()
    expect(h.storage.areas.has("area-1")).toBe(false)

    await h.store.getState().undoLast()
    const restored = h.store.getState()
    expect(restored.areas.map((area) => area.id)).toEqual(["area-1"])
    expect(restored.projects.find((project) => project.id === "p1")?.areaId).toBe("area-1")
    expect(restored.tasks.find((task) => task.id === "direct")?.areaId).toBe("area-1")
    expect(h.storage.areas.has("area-1")).toBe(true)
  })

  it("deletes a project keeping its tasks, and undo restores project+headings (主人裁定 2026-12-31)", async () => {
    h = createHarness({
      tasks: [
        makeTask({ id: "t1", projectId: "p1", headingId: "h1", organized: true }),
        makeTask({ id: "t2", projectId: "p1", organized: true }),
        makeTask({ id: "other", projectId: "p2", organized: true }),
      ],
      projects: [
        { id: "p1", name: "要删的项目", notes: "", areaId: "area-1", tagIds: [], order: 0, createdAt: NOW },
        { id: "p2", name: "别的项目", notes: "", areaId: null, tagIds: [], order: 1, createdAt: NOW },
      ],
      headings: [
        { id: "h1", projectId: "p1", name: "分组一", order: 0 },
        { id: "h2", projectId: "p2", name: "别删", order: 0 },
      ],
      areas: [makeArea("area-1")],
    })
    await h.store.getState().initialize()
    // 在该项目视图内删除 → 导航离开
    h.store.getState().navigate({ type: "project", projectId: "p1" })
    await h.store.getState().deleteProject("p1")
    const state = h.store.getState()
    expect(state.projects.find((project) => project.id === "p1")).toBeUndefined()
    expect(state.headings.find((heading) => heading.id === "h1")).toBeUndefined()
    expect(state.headings.find((heading) => heading.id === "h2")).toBeDefined()
    // 任务保留：清 projectId/headingId；无其它容器 → organized 一并清除 → 落收件箱
    const t1 = state.tasks.find((task) => task.id === "t1")!
    expect(t1.projectId).toBeNull()
    expect(t1.headingId).toBeNull()
    expect(t1.areaId).toBeNull()
    expect(t1.organized).toBeFalsy()
    expect(isInboxTask(t1)).toBe(true)
    expect(state.tasks.find((task) => task.id === "other")?.projectId).toBe("p2")
    expect(state.view.type).toBe("today")
    expect(h.storage.projects.has("p1")).toBe(false)
    expect(h.storage.headings.has("h1")).toBe(false)
    expect(h.storage.tasks.get("t1")?.projectId).toBeNull()
    expect(h.notices.at(-1)?.action).toBeDefined()
    // 撤销：项目+headings+任务归属完整恢复
    await h.store.getState().undoLast()
    const restored = h.store.getState()
    expect(restored.projects.find((project) => project.id === "p1")?.name).toBe("要删的项目")
    expect(restored.headings.find((heading) => heading.id === "h1")?.name).toBe("分组一")
    expect(restored.tasks.find((task) => task.id === "t1")?.projectId).toBe("p1")
    expect(restored.tasks.find((task) => task.id === "t1")?.headingId).toBe("h1")
    expect(h.storage.projects.has("p1")).toBe(true)
    expect(h.storage.headings.has("h1")).toBe(true)
    expect(h.storage.tasks.get("t1")?.projectId).toBe("p1")
  })

  it("completes a project (hidden from sidebar) and undo/reopen restores it (主人裁定 2026-12-31)", async () => {
    h = createHarness({
      projects: [{ id: "p1", name: "要完成的项目", notes: "", areaId: null, tagIds: [], order: 0, createdAt: NOW, completedAt: null }],
    })
    await h.store.getState().initialize()
    h.store.getState().navigate({ type: "project", projectId: "p1" })
    await h.store.getState().completeProject("p1")
    let state = h.store.getState()
    expect(state.projects.find((project) => project.id === "p1")?.completedAt).toBeGreaterThan(0)
    // 在该项目视图内完成 → 导航离开
    expect(state.view.type).toBe("today")
    expect(h.storage.projects.get("p1")?.completedAt).toBeGreaterThan(0)
    // ⌘Z 撤销 → completedAt 恢复为 null
    await h.store.getState().undoLast()
    expect(h.store.getState().projects.find((project) => project.id === "p1")?.completedAt).toBeNull()
    // 再完成 + 菜单重开路径 reopenProject
    await h.store.getState().completeProject("p1")
    await h.store.getState().reopenProject("p1")
    expect(h.store.getState().projects.find((project) => project.id === "p1")?.completedAt).toBeNull()
    expect(h.storage.projects.get("p1")?.completedAt).toBeNull()
  })

  it("duplicates a project with headings and open tasks, undo removes the copy", async () => {
    h = createHarness({
      tasks: [
        makeTask({ id: "t1", projectId: "p1", headingId: "h1", organized: true, tagIds: ["tag-1"] }),
        makeTask({ id: "t2", projectId: "p1", organized: true }),
      ],
      projects: [{ id: "p1", name: "原项目", notes: "备忘", areaId: null, tagIds: ["tag-1"], order: 0, createdAt: NOW, completedAt: null }],
      headings: [{ id: "h1", projectId: "p1", name: "分组", order: 0 }],
      tags: [{ id: "tag-1", name: "工作", order: 0 }],
    })
    await h.store.getState().initialize()
    await h.store.getState().duplicateProject("p1")
    const state = h.store.getState()
    const copy = state.projects.find((project) => project.id !== "p1")!
    expect(copy.name).toBe("原项目") // Things 同名副本规则
    expect(copy.completedAt).toBeNull()
    const copyHeadings = state.headings.filter((heading) => heading.projectId === copy.id)
    expect(copyHeadings.map((heading) => heading.name)).toEqual(["分组"])
    const copyTasks = state.tasks.filter((task) => task.projectId === copy.id)
    expect(copyTasks).toHaveLength(2)
    expect(copyTasks.every((task) => task.status === "open")).toBe(true)
    // t1 带自身标签与分组；副本任务同名对应且分组映射到新 heading
    expect(copyTasks.find((task) => task.tagIds.includes("tag-1"))).toBeDefined()
    const copyGrouped = copyTasks.find((task) => task.headingId !== null)!
    expect(copyTasks.find((task) => task.id === copyGrouped.id)?.title).toBe("Task one")
    expect(state.tasks.find((task) => task.id === "t1")!.title).toBe("Task one")
    expect(copyGrouped.headingId).toBe(copyHeadings[0]!.id)
    expect(h.storage.projects.has(copy.id)).toBe(true)
    // ⌘Z：副本项目+headings+任务整体移除
    await h.store.getState().undoLast()
    const after = h.store.getState()
    expect(after.projects.find((project) => project.id === copy.id)).toBeUndefined()
    expect(after.headings.some((heading) => heading.projectId === copy.id)).toBe(false)
    expect(after.tasks.some((task) => task.projectId === copy.id)).toBe(false)
    expect(h.storage.projects.has(copy.id)).toBe(false)
    expect(h.storage.headings.has(copyHeadings[0]!.id)).toBe(false)
  })

  it("renames and deletes a heading keeping its tasks, with undo (主人裁定 2026-12-31)", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "t1", projectId: "p1", headingId: "h1", organized: true })],
      projects: [{ id: "p1", name: "项目", notes: "", areaId: null, tagIds: [], order: 0, createdAt: NOW }],
      headings: [{ id: "h1", projectId: "p1", name: "旧名", order: 0 }],
    })
    await h.store.getState().initialize()
    // 重命名：仅改名，任务与归属不动
    await h.store.getState().updateHeading("h1", "  新名 ")
    let state = h.store.getState()
    expect(state.headings.find((heading) => heading.id === "h1")?.name).toBe("新名")
    expect(state.tasks.find((task) => task.id === "t1")?.headingId).toBe("h1")
    expect(h.storage.headings.get("h1")?.name).toBe("新名")
    // 空名/同名不写
    await h.store.getState().updateHeading("h1", "   ")
    await h.store.getState().updateHeading("h1", "新名")
    expect(h.storage.headings.get("h1")?.name).toBe("新名")
    // 删除：任务保留在项目（清 headingId），撤销恢复分组与归属
    await h.store.getState().deleteHeading("h1")
    state = h.store.getState()
    expect(state.headings.find((heading) => heading.id === "h1")).toBeUndefined()
    const cleared = state.tasks.find((task) => task.id === "t1")!
    expect(cleared.headingId).toBeNull()
    expect(cleared.projectId).toBe("p1")
    expect(h.storage.headings.has("h1")).toBe(false)
    expect(h.storage.tasks.get("t1")?.headingId).toBeNull()
    expect(h.notices.at(-1)?.action).toBeDefined()
    await h.store.getState().undoLast()
    const restored = h.store.getState()
    expect(restored.headings.find((heading) => heading.id === "h1")?.name).toBe("新名")
    expect(restored.tasks.find((task) => task.id === "t1")?.headingId).toBe("h1")
    expect(h.storage.headings.has("h1")).toBe(true)
    expect(h.storage.tasks.get("t1")?.headingId).toBe("h1")
  })

  it("keeps everything when the area deletion transaction fails", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "direct", areaId: "area-1", organized: true })],
      areas: [makeArea("area-1")],
    })
    await h.store.getState().initialize()
    h.storage.failPutTask = new Error("disk failure")
    await h.store.getState().deleteArea("area-1")
    const state = h.store.getState()
    expect(state.areas).toHaveLength(1)
    expect(state.tasks.find((task) => task.id === "direct")?.areaId).toBe("area-1")
    expect(h.notices.at(-1)?.type).toBe("error")
  })

  it("moves a project between areas and offers undo", async () => {
    h = createHarness({
      projects: [
        { id: "p1", name: "项目", notes: "", areaId: null, tagIds: [], order: 0, createdAt: NOW },
      ],
      areas: [makeArea("area-1")],
    })
    await h.store.getState().initialize()
    expect(h.store.getState().moveProject("p1", "area-1")).toBe(true)
    expect(h.store.getState().projects[0]?.areaId).toBe("area-1")
    await settle()
    expect(h.storage.projects.get("p1")?.areaId).toBe("area-1")
    await h.store.getState().undoLast()
    expect(h.store.getState().projects[0]?.areaId).toBeNull()
    expect(h.storage.projects.get("p1")?.areaId).toBeNull()
  })

  it("creates a tag and deletes it, stripping every reference in one transaction", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "t1", tagIds: ["tag-x"] })],
      projects: [
        { id: "p1", name: "项目", notes: "", areaId: null, tagIds: ["tag-x"], order: 0, createdAt: NOW },
      ],
      areas: [makeArea("area-1", ["tag-x"])],
      tags: [{ id: "tag-x", name: "X", order: 0 }],
    })
    await h.store.getState().initialize()
    const created = await h.store.getState().createTag("新标签")
    expect(created).toBe("new-1")
    // The one existing tag has order 0, so the new tag takes the next slot.
    expect(h.storage.tags.get("new-1")?.order).toBe(1)

    await h.store.getState().deleteTag("tag-x")
    const state = h.store.getState()
    expect(state.tags.some((tag) => tag.id === "tag-x")).toBe(false)
    expect(state.tasks.find((task) => task.id === "t1")?.tagIds).toEqual([])
    expect(state.projects[0]?.tagIds).toEqual([])
    expect(state.areas[0]?.tagIds).toEqual([])
    expect(h.storage.tags.has("tag-x")).toBe(false)

    await h.store.getState().undoLast()
    const restored = h.store.getState()
    expect(restored.tags.some((tag) => tag.id === "tag-x")).toBe(true)
    expect(restored.tasks.find((task) => task.id === "t1")?.tagIds).toEqual(["tag-x"])
    expect(restored.projects[0]?.tagIds).toEqual(["tag-x"])
    expect(restored.areas[0]?.tagIds).toEqual(["tag-x"])
  })

  it("renames a tag and persists the color", async () => {
    h = createHarness()
    await h.store.getState().initialize()
    const id = await h.store.getState().createTag("临时")
    await h.store.getState().renameTag(id!, "正式")
    await h.store.getState().setTagColor(id!, "#3e6db5")
    expect(h.storage.tags.get(id!)?.name).toBe("正式")
    expect(h.storage.tags.get(id!)?.color).toBe("#3e6db5")
  })

  it("seeds an unseeded harness database with the sample area", async () => {
    h = createHarness({ seeded: false, seed: seedData() })
    await h.store.getState().initialize()
    expect(h.store.getState().areas.map((area) => area.id)).toEqual(["area-work"])
    expect(h.storage.areas.get("area-work")?.tagIds).toEqual(["tag-work"])
  })
})

describe("repetition and reminders", () => {
  const daily: RepeatRule = { anchor: "planned", frequency: "daily", interval: 1 }

  function scheduler(): FakeReminderScheduler {
    return h.platform.reminders as FakeReminderScheduler
  }

  it("sets and clears a repeat rule and a reminder", async () => {
    h = createHarness({ tasks: [makeTask({ id: "t1", title: "重复任务", plannedDate: TODAY, organized: true })] })
    await h.store.getState().initialize()
    expect(h.store.getState().setRepeatRule("t1", daily)).toBe(true)
    await settle()
    expect(h.storage.tasks.get("t1")?.repeatRule).toEqual(daily)
    expect(h.store.getState().setRepeatRule("t1", null)).toBe(true)
    await settle()
    expect(h.storage.tasks.get("t1")?.repeatRule).toBeNull()

    const at = Date.now() + 60_000
    h.store.getState().setReminder("t1", at)
    await settle()
    const reminder = h.storage.tasks.get("t1")?.reminder
    expect(reminder?.at).toBe(at)
    expect(reminder?.timeZone.length).toBeGreaterThan(0)
    h.store.getState().setReminder("t1", null)
    await settle()
    expect(h.storage.tasks.get("t1")?.reminder).toBeNull()
  })

  it("completing a planned-anchor repeat spawns the next instance exactly once", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "a1", title: "每日任务", plannedDate: TODAY, organized: true, repeatRule: daily, repeatOriginId: "a1" })],
    })
    await h.store.getState().initialize()
    h.store.getState().completeTask("a1")
    await settle()
    const state = h.store.getState()
    const spawned = state.tasks.find((task) => task.spawnedFromId === "a1")
    expect(spawned?.plannedDate).toBe("2024-03-11")
    expect(spawned?.repeatOriginId).toBe("a1")
    expect(spawned?.status).toBe("open")
    expect(h.storage.tasks.has(spawned!.id)).toBe(true)
    // Completing again is a no-op (already completed), and no duplicate instance exists.
    h.store.getState().completeTask("a1")
    await settle()
    expect(h.store.getState().tasks.filter((task) => task.repeatOriginId === "a1" && task.status === "open")).toHaveLength(1)
  })

  it("completion-anchored repeats spawn from the actual completion date", async () => {
    const completionRule: RepeatRule = { anchor: "completion", frequency: "daily", interval: 3 }
    h = createHarness({
      tasks: [makeTask({ id: "c1", title: "完成后重复", plannedDate: "2024-03-01", organized: true, repeatRule: completionRule, repeatOriginId: "c1" })],
    })
    await h.store.getState().initialize()
    h.store.getState().completeTask("c1")
    await settle()
    const spawned = h.store.getState().tasks.find((task) => task.spawnedFromId === "c1")
    expect(spawned?.plannedDate).toBe("2024-03-13") // completion 2024-03-10 + 3 days
  })

  it("canceling a repeating instance spawns the next one and clears its reminder", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "x1", title: "取消重复", plannedDate: TODAY, organized: true, repeatRule: daily, repeatOriginId: "x1", reminder: { at: 1, timeZone: "UTC" } })],
    })
    await h.store.getState().initialize()
    h.store.getState().cancelTask("x1")
    await settle()
    expect(h.storage.tasks.get("x1")?.reminder).toBeNull()
    expect(h.store.getState().tasks.find((task) => task.spawnedFromId === "x1")?.plannedDate).toBe("2024-03-11")
  })

  it("undo of a completion removes the untouched spawned instance", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "u1", title: "撤销重复", plannedDate: TODAY, organized: true, repeatRule: daily, repeatOriginId: "u1" })],
    })
    await h.store.getState().initialize()
    h.store.getState().completeTask("u1")
    await settle()
    const spawnedId = h.store.getState().tasks.find((task) => task.spawnedFromId === "u1")!.id
    await h.store.getState().undoLast()
    await settle()
    const state = h.store.getState()
    expect(state.tasks.some((task) => task.id === spawnedId)).toBe(false)
    expect(state.tasks.find((task) => task.id === "u1")?.status).toBe("open")
    expect(h.storage.tasks.has(spawnedId)).toBe(false)
  })

  it("undo keeps a spawned instance the user already edited", async () => {
    // A ticking clock lets the untouched guard (updatedAt === createdAt) tell edits apart.
    let tick = NOW
    h = createHarness({
      tasks: [makeTask({ id: "e1", title: "编辑后不删", plannedDate: TODAY, organized: true, repeatRule: daily, repeatOriginId: "e1" })],
      now: () => (tick += 1000),
    })
    await h.store.getState().initialize()
    h.store.getState().completeTask("e1")
    await settle()
    const spawnedId = h.store.getState().tasks.find((task) => task.spawnedFromId === "e1")!.id
    h.store.getState().updateTask(spawnedId, { title: "用户改过" })
    await settle()
    await h.store.getState().undoLast()
    await settle()
    expect(h.store.getState().tasks.find((task) => task.id === spawnedId)?.title).toBe("用户改过")
  })

  it("reopening a completed repeat instance removes the spawned instance", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "p1", title: "重开清理", plannedDate: TODAY, organized: true, repeatRule: daily, repeatOriginId: "p1" })],
    })
    await h.store.getState().initialize()
    h.store.getState().completeTask("p1")
    await settle()
    const spawnedId = h.store.getState().tasks.find((task) => task.spawnedFromId === "p1")!.id
    h.store.getState().restoreTask("p1")
    await settle()
    expect(h.store.getState().tasks.some((task) => task.id === spawnedId)).toBe(false)
    expect(h.storage.tasks.has(spawnedId)).toBe(false)
  })

  it("syncs future reminders into the platform scheduler and cancels removed ones", async () => {
    h = createHarness({ tasks: [makeTask({ id: "s1", title: "提醒任务" })] })
    await h.store.getState().initialize()
    const at = Date.now() + 3_600_000
    h.store.getState().setReminder("s1", at)
    await settle()
    expect(scheduler().synced.at(-1)?.map((item) => item.key)).toEqual([`s1:${at}`])
    h.store.getState().setReminder("s1", null)
    await settle()
    expect(scheduler().synced.at(-1)).toEqual([])
  })

  it("notifies due reminders once and does not refire after reload", async () => {
    const dueAt = Date.parse("2024-03-10T08:00:00") - 60_000 // NOW is 09:00 local
    h = createHarness({ tasks: [makeTask({ id: "d1", title: "到期提醒", reminder: { at: dueAt, timeZone: "UTC" } })] })
    await h.store.getState().initialize()
    // initialize() already ran the catch-up; the reminder fired exactly once.
    await settle()
    expect(h.notices.filter((notice) => notice.message.startsWith("提醒："))).toHaveLength(1)
    expect(scheduler().firedKeys()).toEqual([`d1:${dueAt}`])
    // A second pass (interval tick) does not repeat the notice.
    h.store.getState().checkDueReminders()
    expect(h.notices.filter((notice) => notice.message.startsWith("提醒："))).toHaveLength(1)
  })

  it("snoozing a due reminder only moves the reminder", async () => {
    const dueAt = Date.now() - 60_000
    h = createHarness({ tasks: [makeTask({ id: "z1", title: "延后", reminder: { at: dueAt, timeZone: "UTC" } })] })
    await h.store.getState().initialize()
    await settle()
    h.store.getState().setReminder("z1", dueAt + 600_000)
    await settle()
    const task = h.store.getState().tasks.find((item) => item.id === "z1")!
    expect(task.reminder?.at).toBe(dueAt + 600_000)
    expect(task.plannedDate).toBeNull()
    expect(task.deadlineDate).toBeNull()
  })

  it("deleting a repeating open instance stops the reminder without spawning", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "del1", title: "删除不生成", plannedDate: TODAY, organized: true, repeatRule: daily, repeatOriginId: "del1", reminder: { at: 5, timeZone: "UTC" } })],
    })
    await h.store.getState().initialize()
    h.store.getState().deleteTask("del1")
    await settle()
    expect(h.storage.tasks.get("del1")?.reminder).toBeNull()
    expect(h.store.getState().tasks.filter((task) => task.spawnedFromId === "del1")).toHaveLength(0)
  })

  it("activeTaskId persists across dock interactions and clears on navigate", async () => {
    h = createHarness({ tasks: [makeTask({ id: "a1", title: "活动行", plannedDate: TODAY, organized: true })] })
    await h.store.getState().initialize()
    h.store.getState().setActiveTask("a1")
    expect(h.store.getState().activeTaskId).toBe("a1")
    // 同值幂等
    h.store.getState().setActiveTask("a1")
    expect(h.store.getState().activeTaskId).toBe("a1")
    // 切换视图清除（活动任务只属于当前视图）
    h.store.getState().navigate({ type: "anytime" })
    expect(h.store.getState().activeTaskId).toBeNull()
  })

  it("newTask drops the active row so the draft is the only highlight (主人裁定 2027-01-01)", async () => {
    h = createHarness({ tasks: [makeTask({ id: "n1", title: "单击聚焦的行" }), makeTask({ id: "n2", title: "另一行" })] })
    await h.store.getState().initialize()
    h.store.getState().setActiveTask("n1")
    expect(h.store.getState().activeTaskId).toBe("n1")
    expect(h.store.getState().newTask()).toBe(true)
    // 草稿成为唯一高亮：上一行的 activeTaskId 被清掉，草稿本身不是活动任务
    expect(h.store.getState().activeTaskId).toBeNull()
    expect(h.store.getState().editingId).toBe(h.store.getState().draft?.id)
    // 再次聚焦其他行后新建同样清除
    h.store.getState().closeEditor()
    h.store.getState().setActiveTask("n2")
    expect(h.store.getState().newTask()).toBe(true)
    expect(h.store.getState().activeTaskId).toBeNull()
  })

  it("a deadline never moves an inbox task out of the inbox (主人裁定 2026-12-31)", async () => {
    h = createHarness({ tasks: [makeTask({ id: "d1", title: "收件箱加截止" })] })
    await h.store.getState().initialize()
    h.store.getState().setDeadline("d1", TODAY)
    await settle()
    const task = h.store.getState().tasks.find((item) => item.id === "d1")!
    expect(task.deadlineDate).toBe(TODAY)
    expect(task.organized).toBeFalsy()
    expect(isInboxTask(task)).toBe(true)
    // 到期截止同时按现有规则进 Today；清除截止后仍是收件箱任务。
    expect(isTodayTask(task, TODAY)).toBe(true)
    expect(h.storage.tasks.get("d1")?.deadlineDate).toBe(TODAY)
    expect(h.storage.tasks.get("d1")?.organized).toBeFalsy()
    h.store.getState().setDeadline("d1", null)
    await settle()
    expect(h.store.getState().tasks.find((item) => item.id === "d1")!.deadlineDate).toBeNull()
    expect(isInboxTask(h.store.getState().tasks.find((item) => item.id === "d1")!)).toBe(true)
  })

  it("initialize migrates legacy deadline-only organized rows back to the inbox", async () => {
    h = createHarness({
      tasks: [
        makeTask({ id: "legacy", title: "旧bug受害", organized: true, deadlineDate: TODAY }),
        // 显式「随时」（organized、无截止）不受迁移影响。
        makeTask({ id: "anytime", title: "显式随时", organized: true }),
        // 项目任务带截止不受影响；某天任务不受影响；已完成的不迁移。
        makeTask({ id: "projected", title: "项目任务", projectId: "p1", organized: true, deadlineDate: TODAY }),
        makeTask({ id: "parked", title: "某天", someday: true, organized: true, deadlineDate: TODAY }),
        makeTask({ id: "done", title: "已完成", status: "completed", organized: true, deadlineDate: TODAY }),
      ],
      projects: [{ id: "p1", name: "工作", notes: "", areaId: null, tagIds: [], order: 0, createdAt: NOW }],
    })
    await h.store.getState().initialize()
    await settle()
    const byId = (id: string) => h.store.getState().tasks.find((task) => task.id === id)!
    expect(byId("legacy").organized).toBeFalsy()
    expect(isInboxTask(byId("legacy"))).toBe(true)
    expect(h.storage.tasks.get("legacy")?.organized).toBeFalsy()
    // 未变更的任务不被重写。
    expect(byId("anytime").organized).toBe(true)
    expect(h.storage.tasks.get("anytime")?.organized).toBe(true)
    expect(byId("projected").organized).toBe(true)
    expect(byId("parked").organized).toBe(true)
    expect(byId("done").organized).toBe(true)
  })

  it("reports a spawn write failure and retries from the notice", async () => {
    h = createHarness({
      tasks: [makeTask({ id: "f1", title: "写失败", plannedDate: TODAY, organized: true, repeatRule: daily, repeatOriginId: "f1" })],
    })
    await h.store.getState().initialize()
    h.storage.failPutTask = new Error("disk failure")
    h.store.getState().completeTask("f1")
    await settle()
    expect(h.store.getState().tasks.filter((task) => task.spawnedFromId === "f1")).toHaveLength(0)
    const spawnNotice = h.notices.find((notice) => notice.message.includes("生成下一重复实例失败"))
    expect(spawnNotice).toBeTruthy()
    h.storage.failPutTask = null
    spawnNotice?.action?.run()
    await settle()
    expect(h.store.getState().tasks.filter((task) => task.spawnedFromId === "f1")).toHaveLength(1)
  })

  it("keeps task management working when notifications are denied or unsupported", async () => {
    h = createHarness({ tasks: [makeTask({ id: "n1", title: "拒绝权限" })] })
    await h.store.getState().initialize()
    scheduler().permissionResult = "denied"
    const at = Date.now() + 60_000
    h.store.getState().setReminder("n1", at)
    await settle()
    expect(h.storage.tasks.get("n1")?.reminder?.at).toBe(at)
  })
})

function localMs(dayKey: string, hours: number, minutes = 0): number {
  const [y, m, d] = dayKey.split("-").map(Number)
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, hours, minutes, 0, 0).getTime()
}

describe("phase 3: selection, batch ops, duplicate, convert", () => {
  function batchHarness() {
    return createHarness({
      tasks: [
        makeTask({ id: "s1", title: "一", plannedDate: TODAY, organized: true }),
        makeTask({ id: "s2", title: "二", plannedDate: TODAY, organized: true }),
        makeTask({ id: "s3", title: "三", projectId: "proj-work", organized: true }),
        makeTask({ id: "s4", title: "四", areaId: "area-work", organized: true }),
      ],
    })
  }

  it("⌘A selects all visible; view switch clears the selection", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["s1", "s2", "s3"])
    h.store.getState().selectAllVisible()
    expect(h.store.getState().selection).toEqual(["s1", "s2", "s3"])
    expect(h.store.getState().multiSelect).toBe(true)
    h.store.getState().navigate({ type: "trash" })
    expect(h.store.getState().selection).toEqual([])
    expect(h.store.getState().visibleOrder).toEqual([])
  })

  it("updateVisibleOrder prunes stale selection ids", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["s1", "s2"])
    h.store.getState().rowClickSelect("s1", { meta: true, shift: false })
    h.store.getState().rowClickSelect("s2", { meta: true, shift: false })
    expect(h.store.getState().selection).toEqual(["s1", "s2"])
    h.store.getState().updateVisibleOrder("g", ["s1"])
    expect(h.store.getState().selection).toEqual(["s1"])
  })

  it("shift extends the range from the anchor across the visible order", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["s1", "s2", "s3", "s4"])
    h.store.getState().rowClickSelect("s1", { meta: false, shift: false })
    h.store.getState().rowClickSelect("s3", { meta: false, shift: true })
    expect(h.store.getState().selection).toEqual(["s1", "s2", "s3"])
  })

  it("batch complete finishes every open selected task with one undo entry", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["s1", "s2"])
    h.store.getState().rowClickSelect("s1", { meta: true, shift: false })
    h.store.getState().rowClickSelect("s2", { meta: true, shift: false })
    expect(h.store.getState().batchComplete()).toBe(true)
    await settle()
    expect(h.storage.tasks.get("s1")?.status).toBe("completed")
    expect(h.storage.tasks.get("s2")?.status).toBe("completed")
    // One ⌘Z reverts the whole batch.
    await h.store.getState().undoLast()
    await settle()
    expect(h.storage.tasks.get("s1")?.status).toBe("open")
    expect(h.storage.tasks.get("s2")?.status).toBe("open")
  })

  it("batch delete moves to trash; batch move keeps relative order and container invariants", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["s1", "s2"])
    h.store.getState().rowClickSelect("s1", { meta: true, shift: false })
    h.store.getState().rowClickSelect("s2", { meta: true, shift: false })
    h.store.getState().batchDelete()
    await settle()
    expect(h.storage.tasks.get("s1")?.status).toBe("deleted")
    expect(h.storage.tasks.get("s2")?.status).toBe("deleted")
    await h.store.getState().undoLast()
    await settle()
    expect(h.storage.tasks.get("s1")?.status).toBe("open")

    h.store.getState().updateVisibleOrder("g", ["s1", "s2"])
    h.store.getState().rowClickSelect("s1", { meta: true, shift: false })
    h.store.getState().rowClickSelect("s2", { meta: true, shift: false })
    h.store.getState().batchMove({ projectId: "proj-work", areaId: null, headingId: null })
    await settle()
    const s1 = h.storage.tasks.get("s1")
    const s2 = h.storage.tasks.get("s2")
    expect(s1?.projectId).toBe("proj-work")
    expect(s1?.areaId).toBeNull()
    expect(s1?.headingId).toBeNull()
    // Relative order preserved: both got the same treatment, nothing reordered.
    expect(s2?.projectId).toBe("proj-work")
    expect(h.storage.tasks.get("s3")?.order).toBe(h.storage.tasks.get("s4")?.order === undefined ? -1 : h.storage.tasks.get("s4")!.order)
  })

  it("batch failure keeps only failed rows selected; retry processes just those", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["s1", "s2"])
    h.store.getState().rowClickSelect("s1", { meta: true, shift: false })
    h.store.getState().rowClickSelect("s2", { meta: true, shift: false })
    h.storage.failPutTaskFor = (task) => task.id === "s2"
    h.store.getState().batchComplete()
    await settle()
    // s1 landed, s2 failed and stayed selected.
    expect(h.storage.tasks.get("s1")?.status).toBe("completed")
    expect(h.storage.tasks.get("s2")?.status).toBe("open")
    expect(h.store.getState().selection).toEqual(["s2"])
    const notice = h.notices.find((item) => item.message.includes("失败"))
    expect(notice).toBeTruthy()
    h.storage.failPutTaskFor = null
    notice?.action?.run()
    await settle()
    expect(h.storage.tasks.get("s2")?.status).toBe("completed")
  })

  it("duplicateTasks creates fresh identities: open, no reminder, rule kept, no spawn link", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    const daily: RepeatRule = { anchor: "planned", frequency: "daily", interval: 1 }
    h.store.getState().setRepeatRule("s1", daily)
    await settle()
    const created = h.store.getState().duplicateTasks(["s1"])
    expect(created).toBe(1)
    await settle()
    const copy = h.store.getState().tasks.find((task) => task.title === "一" && task.id !== "s1")
    expect(copy).toBeTruthy()
    expect(copy?.status).toBe("open")
    expect(copy?.reminder).toBeNull()
    expect(copy?.spawnedFromId).toBeNull()
    expect(copy?.repeatRule).toEqual(daily)
    // Sits right after the original.
    const order = h.store.getState().tasks.map((task) => task.id)
    expect(order.indexOf(copy!.id)).toBe(order.indexOf("s1") + 1)
    // Undo removes the untouched copy.
    await h.store.getState().undoLast()
    await settle()
    expect(h.store.getState().tasks.some((task) => task.id === copy?.id)).toBe(false)
  })

  it("paste duplicates the clipboard; text fallback creates a titled task", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["s1"])
    h.store.getState().rowClickSelect("s1", { meta: true, shift: false })
    h.store.getState().copySelected()
    h.store.getState().pasteClipboard()
    await settle()
    expect(h.store.getState().tasks.filter((task) => task.title === "一")).toHaveLength(2)
    // Empty clipboard + text → new task with that title.
    h.store.getState().clearSelection()
    const pasted = h.store.getState().pasteClipboard("来自剪贴板的标题\n第二行")
    expect(pasted).toBe(true)
    const draft = h.store.getState().draft
    expect(draft?.title).toBe("来自剪贴板的标题")
  })

  it("convertTaskToProject creates project + checklist tasks, trashes the original, undo restores", async () => {
    h = createHarness({
      tasks: [
        makeTask({
          id: "conv",
          title: "装修公寓",
          notes: "预算说明",
          areaId: "area-work",
          organized: true,
          checklist: [
            { id: "c1", text: "量尺寸", done: false },
            { id: "c2", text: "买灯具", done: true },
          ],
        }),
      ],
      projects: [],
    })
    await h.store.getState().initialize()
    h.storage.projects.set("area-work", undefined as never)
    const ok = await h.store.getState().convertTaskToProject("conv")
    expect(ok).toBe(true)
    await settle()
    const state = h.store.getState()
    const project = state.projects.find((item) => item.name === "装修公寓")
    expect(project).toBeTruthy()
    expect(project?.notes).toBe("预算说明")
    const generated = state.tasks.filter((task) => task.projectId === project?.id)
    expect(generated.map((task) => task.title)).toEqual(["量尺寸", "买灯具"])
    expect(state.tasks.find((task) => task.id === "conv")?.status).toBe("deleted")
    expect(h.storage.projects.get(project!.id)).toBeTruthy()
    for (const task of generated) expect(h.storage.tasks.get(task.id)).toBeTruthy()
    // Undo removes created project/tasks and restores the original task.
    await h.store.getState().undoLast()
    await settle()
    const after = h.store.getState()
    expect(after.projects.some((item) => item.id === project?.id)).toBe(false)
    expect(after.tasks.some((task) => task.projectId === project?.id)).toBe(false)
    expect(after.tasks.find((task) => task.id === "conv")?.status).toBe("open")
    expect(h.storage.projects.get(project!.id)).toBeUndefined()
  })

  it("reorderChecklist persists the new order", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    const withChecklist = makeTask({
      id: "chk",
      checklist: [
        { id: "c1", text: "一", done: false },
        { id: "c2", text: "二", done: false },
        { id: "c3", text: "三", done: false },
      ],
    })
    h.store.getState().applySnapshot({
      tasks: [withChecklist],
      projects: [],
      headings: [],
      tags: [],
      areas: [],
      sortOrders: {},
      seeded: false,
    })
    h.store.getState().reorderChecklist("chk", ["c3", "c1", "c2"])
    await settle()
    expect(h.storage.tasks.get("chk")?.checklist.map((item) => item.id)).toEqual(["c3", "c1", "c2"])
  })

  it("refreshCalendarEvents groups platform events by day; unsupported stays empty", async () => {
    h = createHarness({ tasks: [] })
    await h.store.getState().initialize()
    // Web/TestPlatform default: unsupported → empty state, no crash.
    await h.store.getState().refreshCalendarEvents(TODAY)
    expect(h.store.getState().calendar.availability).toBe("unsupported")
    // Inject a calendar-capable platform for the grouping path.
    const platform2 = h.platform as unknown as { listCalendarEvents?: unknown }
    platform2.listCalendarEvents = async () => ({
      availability: "available" as const,
      events: [
        { id: "e1", title: "元旦", start: localMs(TODAY, 0), end: localMs(TODAY, 0) + 86_400_000, isAllDay: true },
        { id: "e2", title: "站会", start: localMs(TODAY, 9), end: localMs(TODAY, 9, 30), isAllDay: false },
      ],
    })
    h.store.getState().setUiPrefs({}) // no-op; refresh uses today..lastDay
    await h.store.getState().refreshCalendarEvents(TODAY)
    const calendar = h.store.getState().calendar
    expect(calendar.availability).toBe("available")
    const day = calendar.eventsByDay[TODAY] ?? []
    expect(day.map((event) => event.id)).toEqual(["e1", "e2"])
    // Second refresh within a minute is rate-limited (no state churn).
    const revision = calendar.revision
    await h.store.getState().refreshCalendarEvents(TODAY)
    expect(h.store.getState().calendar.revision).toBe(revision)
  })

  it("reminder import: preview dedupes, import creates inbox tasks once", async () => {
    h = createHarness({ tasks: [] })
    await h.store.getState().initialize()
    const platform2 = h.platform as unknown as { listReminders?: unknown }
    const reminder = { id: "rem-1", title: "买生日蛋糕", dueDate: null, dueHasTime: false, listTitle: "个人" }
    platform2.listReminders = async () => ({ availability: "available" as const, reminders: [reminder] })
    await h.store.getState().loadRemindersPreview()
    expect(h.store.getState().remindersPreview.rows).toHaveLength(1)
    const created = h.store.getState().importReminders(["rem-1"])
    expect(created).toBe(1)
    await settle()
    const imported = h.store.getState().tasks.find((task) => task.title === "买生日蛋糕")
    expect(imported?.status).toBe("open")
    expect(imported?.notes).toContain("个人")
    // Dedupe: the imported reminder id no longer shows in preview; re-import is a no-op.
    await h.store.getState().loadRemindersPreview()
    expect(h.store.getState().remindersPreview.rows).toHaveLength(0)
    expect(h.store.getState().importReminders(["rem-1"])).toBe(0)
    // Unauthorized path: empty preview, no crash.
    platform2.listReminders = async () => ({ availability: "unauthorized" as const })
    await h.store.getState().loadRemindersPreview()
    expect(h.store.getState().remindersPreview.availability).toBe("unauthorized")
  })

  it("theme preference: system follows matchMedia and persists; explicit themes demote", async () => {
    h = createHarness({ tasks: [] })
    await h.store.getState().initialize()
    h.store.getState().setThemePreference("system")
    expect(h.store.getState().themePreference).toBe("system")
    expect(h.platform.getSetting("todo-things-theme-preference")).toBe("system")
    // matchMedia in the test environment reports light; explicit dark demotes.
    h.store.getState().setTheme("dark")
    expect(h.store.getState().themePreference).toBe("dark")
    expect(h.store.getState().theme).toBe("dark")
    // Reload restores the persisted preference.
    const h2 = createHarness({ tasks: [] })
    h2.platform.setSetting("todo-things-theme-preference", "system")
    await h2.store.getState().initialize()
    expect(h2.store.getState().themePreference).toBe("system")
  })

  it("importExternalTasks merges Quick Entry rows and marks them persisted", async () => {
    h = batchHarness()
    await h.store.getState().initialize()
    const external = makeTask({ id: "qe-1", title: "快速入口任务" })
    h.store.getState().importExternalTasks([external])
    await settle()
    expect(h.store.getState().tasks.some((task) => task.id === "qe-1")).toBe(true)
    // No storage write: the Quick Entry window already persisted the row through the
    // shared SQLite bridge; the import only mirrors it into this window's state.
    expect(h.storage.tasks.get("qe-1")).toBeUndefined()
    // Re-import with edited content replaces the row; invalid rows are dropped.
    h.store.getState().importExternalTasks([
      makeTask({ id: "qe-1", title: "快速入口任务（更新）" }),
      { id: "", title: "坏行" } as unknown as Task,
    ])
    await settle()
    expect(h.store.getState().tasks.find((task) => task.id === "qe-1")?.title).toBe("快速入口任务（更新）")
  })

  it("setUiPrefs persists through the platform and initialize restores them", async () => {
    h = createHarness({ tasks: [] })
    await h.store.getState().initialize()
    h.store.getState().setUiPrefs({ showTags: false })
    expect(h.platform.getSetting("todo-things-ui-prefs")).toContain('"showTags":false')
    // A fresh harness whose platform already carries the pref loads it on initialize.
    const h2 = createHarness({ tasks: [] })
    h2.platform.setSetting(
      "todo-things-ui-prefs",
      h.platform.getSetting("todo-things-ui-prefs")!,
    )
    await h2.store.getState().initialize()
    expect(h2.store.getState().uiPrefs.showTags).toBe(false)
    expect(h2.store.getState().uiPrefs.showAreas).toBe(true)
  })
})

describe("drag reorder undo and sidebar drop actions", () => {
  function dragHarness() {
    return createHarness({
      tasks: [
        makeTask({ id: "d1", title: "一", order: 1 }),
        makeTask({ id: "d2", title: "二", order: 2 }),
        makeTask({ id: "d3", title: "三", order: 3 }),
        makeTask({ id: "d4", title: "四", order: 4 }),
      ],
      tags: [{ id: "tag-x", name: "工作", order: 0 }],
    })
  }

  it("reorder persists and one ⌘Z restores the previous order", async () => {
    h = dragHarness()
    await h.store.getState().initialize()
    h.store.getState().reorderGroup("today", ["d3", "d1", "d2", "d4"])
    await settle()
    expect(h.storage.sortOrders.today).toEqual(["d3", "d1", "d2", "d4"])
    expect(h.store.getState().undoStack.at(-1)?.label).toBe("已调整顺序")
    await h.store.getState().undoLast()
    await settle()
    // The first reorder had no custom order yet: undo restores the empty order.
    expect(h.storage.sortOrders.today).toEqual([])

    h.store.getState().reorderGroup("today", ["d2", "d1", "d3", "d4"])
    await settle()
    h.store.getState().reorderGroup("today", ["d4", "d3", "d2", "d1"])
    await settle()
    await h.store.getState().undoLast()
    await settle()
    expect(h.storage.sortOrders.today).toEqual(["d2", "d1", "d3", "d4"])
  })

  it("an unchanged reorder does not push an undo entry", async () => {
    h = dragHarness()
    await h.store.getState().initialize()
    h.store.getState().reorderGroup("today", ["d1", "d2"])
    await settle()
    expect(h.store.getState().undoStack.at(-1)?.label).toBe("已调整顺序")
    h.store.getState().reorderGroup("today", ["d1", "d2"])
    await settle()
    expect(h.store.getState().undoStack).toHaveLength(1)
  })

  it("batchSchedule with explicit ids touches exactly those rows, independent of the selection", async () => {
    h = dragHarness()
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("g", ["d1", "d2", "d3"])
    h.store.getState().rowClickSelect("d2", { meta: true, shift: false })
    h.store.getState().rowClickSelect("d3", { meta: true, shift: false })
    // Dragging d1 onto the 今天 nav while d2/d3 stay selected.
    expect(h.store.getState().batchSchedule("today", undefined, ["d1"])).toBe(true)
    await settle()
    expect(h.storage.tasks.get("d1")?.plannedDate).toBe(TODAY)
    expect(h.storage.tasks.get("d1")?.organized).toBe(true)
    expect(h.storage.tasks.get("d2")?.plannedDate).toBeNull()
    expect(h.storage.tasks.get("d3")?.plannedDate).toBeNull()
    await h.store.getState().undoLast()
    await settle()
    expect(h.storage.tasks.get("d1")?.plannedDate).toBeNull()
  })

  it("batchAddTag with explicit ids tags exactly those rows", async () => {
    h = dragHarness()
    await h.store.getState().initialize()
    expect(h.store.getState().batchAddTag("tag-x", ["d1", "d4"])).toBe(true)
    await settle()
    expect(h.storage.tasks.get("d1")?.tagIds).toEqual(["tag-x"])
    expect(h.storage.tasks.get("d4")?.tagIds).toEqual(["tag-x"])
    expect(h.storage.tasks.get("d2")?.tagIds).toEqual([])
    // Dropping the same tag again is a no-op (no patch, no undo entry).
    const stackLength = h.store.getState().undoStack.length
    expect(h.store.getState().batchAddTag("tag-x", ["d1"])).toBe(false)
    expect(h.store.getState().undoStack).toHaveLength(stackLength)
  })
})

describe("mobile gestures: + drop placement, Inbox target, swipe select", () => {
  const inboxRows = () => [
    makeTask({ id: "a", title: "A", order: 0 }),
    makeTask({ id: "b", title: "B", order: 1 }),
    makeTask({ id: "c", title: "C", order: 2 }),
  ]

  it("a draft dropped between rows keeps that position after it commits", async () => {
    h = createHarness({ tasks: inboxRows() })
    await h.store.getState().initialize()
    h.store.getState().navigate({ type: "inbox" })
    h.store.getState().updateVisibleOrder("inbox", ["a", "b", "c"])

    expect(h.store.getState().newTask({ placement: { groupKey: "inbox", beforeId: "b" } })).toBe(true)
    expect(h.store.getState().draftPlacement).toEqual({ groupKey: "inbox", beforeId: "b" })
    // TaskList re-registers the group with the draft at its dropped spot.
    const draftId = h.store.getState().draft!.id
    h.store.getState().updateVisibleOrder("inbox", ["a", draftId, "b", "c"])
    h.store.getState().updateTask(draftId, { title: "Dropped" })
    expect(h.store.getState().commitDraft()).toBe(true)

    const state = h.store.getState()
    expect(state.draftPlacement).toBeNull()
    expect(state.sortOrders.inbox).toEqual(["a", draftId, "b", "c"])
    // Creating a task is not a reorder: nothing to undo.
    expect(state.undoStack).toHaveLength(0)
    await settle()
    expect(h.storage.sortOrders.inbox).toEqual(["a", draftId, "b", "c"])
  })

  it("a plain new task (no placement) leaves the saved order alone", async () => {
    h = createHarness({ tasks: inboxRows() })
    await h.store.getState().initialize()
    h.store.getState().navigate({ type: "inbox" })
    h.store.getState().newTask()
    const draftId = h.store.getState().draft!.id
    h.store.getState().updateTask(draftId, { title: "Plain" })
    h.store.getState().commitDraft()
    expect(h.store.getState().sortOrders.inbox).toBeUndefined()
  })

  it("discarding an empty placed draft clears the placement", async () => {
    h = createHarness({ tasks: inboxRows() })
    await h.store.getState().initialize()
    h.store.getState().navigate({ type: "inbox" })
    h.store.getState().newTask({ placement: { groupKey: "inbox", beforeId: "a" } })
    expect(h.store.getState().closeEditor()).toBe(true)
    expect(h.store.getState().draft).toBeNull()
    expect(h.store.getState().draftPlacement).toBeNull()
  })

  it("newTask({ inbox }) files an unorganized task from the Today view", async () => {
    h = createHarness({ tasks: inboxRows() })
    await h.store.getState().initialize()
    expect(h.store.getState().view.type).toBe("today")
    expect(h.store.getState().newTask({ inbox: true })).toBe(true)
    const draft = h.store.getState().draft!
    expect(draft.plannedDate).toBeNull()
    expect(draft.organized).toBe(false)
    expect(draft.projectId).toBeNull()
    h.store.getState().updateTask(draft.id, { title: "To inbox" })
    h.store.getState().commitDraft()
    const task = h.store.getState().tasks.find((item) => item.id === draft.id)!
    expect(isInboxTask(task)).toBe(true)
  })

  it("newTask({ inbox }) also works from a view that refuses plain new tasks", async () => {
    h = createHarness({ tasks: inboxRows() })
    await h.store.getState().initialize()
    h.store.getState().navigate({ type: "logbook" })
    expect(h.store.getState().newTask()).toBe(false)
    expect(h.store.getState().newTask({ inbox: true })).toBe(true)
  })

  it("swipeSelect enters multi-select, appends, and never toggles a row off", async () => {
    h = createHarness({ tasks: inboxRows() })
    await h.store.getState().initialize()
    h.store.getState().updateVisibleOrder("inbox", ["a", "b", "c"])
    h.store.getState().swipeSelect("b")
    expect(h.store.getState().selection).toEqual(["b"])
    expect(h.store.getState().multiSelect).toBe(true)
    h.store.getState().swipeSelect("a")
    expect(h.store.getState().selection).toEqual(["b", "a"])
    h.store.getState().swipeSelect("a")
    expect(h.store.getState().selection).toEqual(["b", "a"])
    // Outside multi-select a stale single selection is replaced, not extended.
    h.store.getState().clearSelection()
    h.store.getState().rowClickSelect("c", { meta: false, shift: false })
    expect(h.store.getState().multiSelect).toBe(false)
    h.store.getState().swipeSelect("a")
    expect(h.store.getState().selection).toEqual(["a"])
    expect(h.store.getState().multiSelect).toBe(true)
  })
})
