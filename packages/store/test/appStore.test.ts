import { beforeEach, describe, expect, it } from "vitest"
import {
  clone,
  createSeedData,
  type Project,
  type SeedData,
  type Task,
} from "@todo-things/core"
import { createAppStore } from "../src"
import type { AppNotice, AppStoreApi } from "../src"
import { MemoryStorage, TestPlatform, deferred, settle } from "./memory-storage"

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
    headingId: null,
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
  seeded?: boolean
  kind?: "web" | "desktop"
  seed?: SeedData
} = {}): Harness {
  const storage = new MemoryStorage()
  storage.seeded = options.seeded ?? true
  for (const task of options.tasks ?? []) storage.tasks.set(task.id, clone(task))
  for (const project of options.projects ?? []) storage.projects.set(project.id, clone(project))
  const platform = new TestPlatform(options.kind ?? "web")
  const notices: AppNotice[] = []
  let idCounter = 0
  const seed = options.seed ?? seedData()
  const store = createAppStore({
    storage,
    platform,
    notify: (notice) => notices.push(notice),
    now: () => NOW,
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

  it("confirms discrete updates only after storage commits and supports undo", async () => {
    h = createHarness({ tasks: [makeTask()] })
    await h.store.getState().initialize()
    h.store.getState().completeTask("t1")
    expect(h.notices).toHaveLength(0)
    await settle()
    expect(h.storage.tasks.get("t1")?.status).toBe("completed")
    expect(h.notices[0]?.action?.label).toBe("撤销")

    h.store.getState().completeTask("t1")
    await h.store.getState().undoLast()
    await settle()
    const state = h.store.getState()
    expect(state.tasks[0]?.status).toBe("open")
    expect(h.storage.tasks.get("t1")?.status).toBe("open")
    expect(state.undoStack).toHaveLength(0)
    expect(h.notices.at(-1)?.message).toBe("已撤销")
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
    await h.store.getState().createTagAndToggle("t1", "Focus")
    expect(h.store.getState().tags).toEqual([])
    expect(h.store.getState().tasks[0]?.tagIds).toEqual([])
    expect(h.notices.at(-1)?.message).toBe("保存标签失败，请重试")

    h.storage.failTag = null
    await h.store.getState().createTagAndToggle("t1", "Focus")
    await settle()
    const tag = h.store.getState().tags.find((item) => item.name === "Focus")
    expect(tag).toBeTruthy()
    expect(h.storage.tags.has(tag!.id)).toBe(true)
    expect(h.store.getState().tasks[0]?.tagIds).toEqual([tag!.id])
    expect(h.storage.tasks.get("t1")?.tagIds).toEqual([tag!.id])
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
    expect(file.version).toBe(1)
    expect(file.data.tasks).toHaveLength(1)
    expect(file.data.seeded).toBe(true)
  })

  it("imports a valid backup into an empty database without confirmation", async () => {
    h = createHarness({ tasks: [], seeded: false })
    const seed = seedData()
    const backup = {
      format: "todo-things-backup",
      version: 1,
      exportedAt: "2026-12-29T00:00:00.000Z",
      data: {
        tasks: seed.tasks,
        projects: seed.projects,
        headings: seed.headings,
        tags: seed.tags,
        sortOrders: {},
        seeded: true,
      },
    }
    h.platform.pickFileResult = { name: "backup.json", content: JSON.stringify(backup) }
    await expect(h.store.getState().importBackup()).resolves.toBe(true)
    const state = h.store.getState()
    expect(state.tasks).toHaveLength(seed.tasks.length)
    expect(state.projects.map((project) => project.id)).toEqual(["proj-travel", "proj-work", "proj-empty"])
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
        version: 1,
        exportedAt: "2026-12-29T00:00:00.000Z",
        data: {
          tasks: seed.tasks,
          projects: seed.projects,
          headings: seed.headings,
          tags: seed.tags,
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
