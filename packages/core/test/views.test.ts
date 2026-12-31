import { describe, expect, it } from "vitest"
import type { Area, Heading, Project, SortOrders, Task, View } from "../src/types"
import {
  areaProgress,
  blockReorder,
  clearDeadlineOnlyOrganized,
  effectiveAreaId,
  effectiveTagIds,
  isAnytimeTask,
  isEveningTask,
  isInboxTask,
  isProjectLaterTask,
  isSomeday,
  logbookCompletedProjects,
  isTaskVisibleInView,
  isTodayTask,
  filterTasksByEffectiveTag,
  isUpcomingTask,
  placeDraft,
  projectPath,
  viewFilterTagIds,
  projectProgress,
  sortTasks,
  taskContext,
  taskHomeView,
  taskSearchPath,
  upcomingDates,
} from "../src/views"

const TODAY = "2024-03-10"

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Task",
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

const projects: Project[] = [
  { id: "p1", name: "行前准备", notes: "", areaId: null, tagIds: [], order: 0, createdAt: 1 },
  { id: "p2", name: "  ", notes: "", areaId: null, tagIds: [], order: 1, createdAt: 2 },
]
const headings: Heading[] = [{ id: "h1", projectId: "p1", name: "交通", order: 0 }]
const areas: Area[] = [
  { id: "a1", name: "工作", notes: "", tagIds: ["tag-area"], order: 0, createdAt: 1 },
]

describe("view membership", () => {
  it("keeps unorganized open tasks in Inbox", () => {
    expect(isInboxTask(task())).toBe(true)
    expect(isInboxTask(task({ tagIds: ["x"], notes: "note" }))).toBe(true)
    expect(isInboxTask(task({ organized: true }))).toBe(false)
    expect(isInboxTask(task({ projectId: "p1" }))).toBe(false)
    // 仅有截止日期不移出收件箱（主人裁定 2026-12-31）。
    expect(isInboxTask(task({ deadlineDate: "2024-03-09" }))).toBe(true)
    expect(isInboxTask(task({ status: "completed" }))).toBe(false)
  })

  it("places planned, evening and due tasks in Today; unfinished tasks roll over", () => {
    expect(isTodayTask(task({ plannedDate: "2024-03-09" }), TODAY)).toBe(true)
    expect(isTodayTask(task({ plannedDate: "2024-03-11" }), TODAY)).toBe(false)
    expect(isTodayTask(task({ plannedDate: "2024-03-11", deadlineDate: TODAY }), TODAY)).toBe(true)
    expect(isTodayTask(task({ deadlineDate: "2024-03-09" }), TODAY)).toBe(true)
    expect(isTodayTask(task({ plannedDate: "2024-03-09", evening: true }), TODAY)).toBe(true)
    expect(isTodayTask(task({ plannedDate: TODAY, evening: true }), TODAY)).toBe(true)
    expect(isEveningTask(task({ plannedDate: TODAY, evening: true }), TODAY)).toBe(true)
    expect(isEveningTask(task({ plannedDate: "2024-03-09", evening: true }), TODAY)).toBe(false)
    expect(isTodayTask(task({ plannedDate: TODAY, status: "completed" }), TODAY)).toBe(false)
  })

  it("collects upcoming dates without duplicating a shared planned and deadline date", () => {
    const tasks = [
      task({ id: "a", plannedDate: "2024-03-12" }),
      task({ id: "b", deadlineDate: "2024-03-12" }),
      task({ id: "c", plannedDate: TODAY }),
      task({ id: "d", deadlineDate: "2024-03-15" }),
      task({ id: "e", plannedDate: "2024-03-11", status: "completed" }),
    ]
    expect(isUpcomingTask(tasks[0]!, TODAY)).toBe(true)
    expect(isUpcomingTask(task({ plannedDate: TODAY }), TODAY)).toBe(false)
    expect(upcomingDates(tasks, TODAY)).toEqual(["2024-03-12", "2024-03-15"])
  })

  it("keeps Someday separate until a deadline becomes active", () => {
    expect(isSomeday(task({ someday: true }), TODAY)).toBe(true)
    expect(isSomeday(task({ someday: true, plannedDate: "2024-03-12" }), TODAY)).toBe(true)
    expect(isSomeday(task({ someday: true, deadlineDate: TODAY }), TODAY)).toBe(false)
    expect(isAnytimeTask(task({ someday: true }), TODAY)).toBe(false)
    expect(isAnytimeTask(task({ someday: true, deadlineDate: TODAY }), TODAY)).toBe(true)
    expect(isAnytimeTask(task({ plannedDate: "2024-03-12" }), TODAY)).toBe(false)
    expect(isAnytimeTask(task({ plannedDate: "2024-03-12", deadlineDate: TODAY }), TODAY)).toBe(true)
    expect(isAnytimeTask(task({ projectId: "p1" }), TODAY)).toBe(true)
  })

  it("excludes finished tasks from execution views but shows them in Logbook and Trash", () => {
    const completed = task({ status: "completed", plannedDate: TODAY })
    const canceled = task({ status: "canceled", deadlineDate: TODAY })
    const deleted = task({ status: "deleted", plannedDate: TODAY })
    for (const statusTask of [completed, canceled, deleted]) {
      expect(isTodayTask(statusTask, TODAY)).toBe(false)
      expect(isAnytimeTask(statusTask, TODAY)).toBe(false)
      expect(isUpcomingTask(statusTask, TODAY)).toBe(false)
      expect(isSomeday(statusTask, TODAY)).toBe(false)
    }
    expect(isTaskVisibleInView(completed, { type: "logbook" }, TODAY)).toBe(true)
    expect(isTaskVisibleInView(canceled, { type: "logbook" }, TODAY)).toBe(true)
    expect(isTaskVisibleInView(deleted, { type: "logbook" }, TODAY)).toBe(false)
    expect(isTaskVisibleInView(deleted, { type: "trash" }, TODAY)).toBe(true)
    expect(isTaskVisibleInView(task({ projectId: "p1" }), { type: "project", projectId: "p1" }, TODAY)).toBe(true)
    expect(isTaskVisibleInView(task({ projectId: "p2" }), { type: "project", projectId: "p1" }, TODAY)).toBe(false)
    expect(
      isTaskVisibleInView(task({ areaId: "a1", organized: true }), { type: "area", areaId: "a1" }, TODAY),
    ).toBe(true)
    expect(isTaskVisibleInView(task({ projectId: "p1" }), { type: "area", areaId: "a1" }, TODAY)).toBe(
      false,
    )
  })

  it("computes project progress excluding canceled and deleted tasks", () => {
    const tasks = [
      task({ id: "a", projectId: "p1", status: "completed" }),
      task({ id: "b", projectId: "p1", status: "open" }),
      task({ id: "c", projectId: "p1", status: "canceled" }),
      task({ id: "d", projectId: "p1", status: "deleted" }),
      task({ id: "e", projectId: "p2", status: "open" }),
    ]
    expect(projectProgress(tasks, "p1")).toEqual({ done: 1, total: 2 })
    expect(projectProgress(tasks, "missing")).toEqual({ done: 0, total: 0 })
  })
})

describe("areas and tag inheritance", () => {
  const tagProjects: Project[] = [
    { id: "p1", name: "行前准备", notes: "", areaId: "a1", tagIds: ["tag-project"], order: 0, createdAt: 1 },
    { id: "p2", name: "独立", notes: "", areaId: null, tagIds: [], order: 1, createdAt: 2 },
  ]

  it("inherits tags from the project and its area without copying them onto the task", () => {
    const inside = task({ projectId: "p1", tagIds: ["tag-own"] })
    expect(effectiveTagIds(inside, tagProjects, areas)).toEqual(["tag-own", "tag-project", "tag-area"])
    expect(inside.tagIds).toEqual(["tag-own"])
    const direct = task({ areaId: "a1", organized: true })
    expect(effectiveTagIds(direct, tagProjects, areas)).toEqual(["tag-area"])
  })

  it("drops inheritance once the task or project leaves the container", () => {
    const moved = task({ projectId: "p2", tagIds: [] })
    expect(effectiveTagIds(moved, tagProjects, areas)).toEqual([])
    expect(effectiveTagIds(task(), tagProjects, areas)).toEqual([])
  })

  it("computes effective area membership through the project", () => {
    expect(effectiveAreaId(task({ projectId: "p1" }), tagProjects)).toBe("a1")
    expect(effectiveAreaId(task({ areaId: "a1" }), tagProjects)).toBe("a1")
    expect(effectiveAreaId(task({ projectId: "p2" }), tagProjects)).toBeNull()
  })

  it("computes area progress across direct tasks and contained projects", () => {
    const tasks = [
      task({ id: "d", areaId: "a1", organized: true, status: "completed" }),
      task({ id: "e", projectId: "p1", status: "open" }),
      task({ id: "f", projectId: "p1", status: "canceled" }),
      task({ id: "g", projectId: "p2", status: "open" }),
    ]
    expect(areaProgress(tasks, "a1", tagProjects)).toEqual({ done: 1, total: 2 })
    expect(areaProgress(tasks, "missing", tagProjects)).toEqual({ done: 0, total: 0 })
  })

  it("collects view filter chips from the rows the caller passes, deduped in tag order", () => {
    // Project page rows: inherited area/project tags flow in via effectiveTagIds.
    const projectRows = [
      task({ id: "e", projectId: "p1", tagIds: ["tag-own"] }),
      task({ id: "done", projectId: "p1", tagIds: ["tag-done"], status: "completed" }),
    ]
    const ordered = [
      { id: "tag-area", order: 0 },
      { id: "tag-project", order: 1 },
      { id: "tag-own", order: 2 },
      { id: "tag-done", order: 3 },
      { id: "tag-x", order: 4 },
    ]
    expect(viewFilterTagIds(projectRows, tagProjects, areas, ordered)).toEqual([
      "tag-area",
      "tag-project",
      "tag-own",
      "tag-done",
    ])
    // Unknown tags (deleted mid-session) sort last instead of crashing.
    expect(viewFilterTagIds([task({ id: "u", tagIds: ["gone"] })], tagProjects, areas, [])).toEqual(["gone"])
  })

  it("filterTasksByEffectiveTag keeps inherited-tag rows and passes through null", () => {
    const rows = [
      task({ id: "own", tagIds: ["tag-own"] }),
      task({ id: "inherit", projectId: "p1" }),
      task({ id: "plain" }),
    ]
    expect(filterTasksByEffectiveTag(rows, null, tagProjects, areas)).toBe(rows)
    // tag-project comes only from p1's tags — inheritance must satisfy the filter.
    expect(
      filterTasksByEffectiveTag(rows, "tag-project", tagProjects, areas).map((t) => t.id),
    ).toEqual(["inherit"])
    expect(filterTasksByEffectiveTag(rows, "tag-own", tagProjects, areas).map((t) => t.id)).toEqual(["own"])
    expect(filterTasksByEffectiveTag(rows, "none", tagProjects, areas)).toEqual([])
  })

  it("shows open tasks carrying the tag (directly or inherited) in the tag view", () => {
    const lookup = { projects: tagProjects, areas }
    const tagged = task({ projectId: "p1" })
    expect(isTaskVisibleInView(tagged, { type: "tag", tagId: "tag-area" }, TODAY, lookup)).toBe(true)
    expect(isTaskVisibleInView(tagged, { type: "tag", tagId: "tag-project" }, TODAY, lookup)).toBe(true)
    expect(isTaskVisibleInView(task(), { type: "tag", tagId: "tag-area" }, TODAY, lookup)).toBe(false)
    expect(
      isTaskVisibleInView(
        task({ areaId: "a1", organized: true }),
        { type: "tag", tagId: "tag-area" },
        TODAY,
        lookup,
      ),
    ).toBe(true)
    const completed = task({ projectId: "p1", status: "completed" })
    expect(isTaskVisibleInView(completed, { type: "tag", tagId: "tag-area" }, TODAY, lookup)).toBe(
      false,
    )
  })

  it("routes direct area tasks to the area view and describes them in search", () => {
    const direct = task({ areaId: "a1", organized: true })
    expect(taskHomeView(direct, tagProjects, TODAY, areas)).toEqual({ type: "area", areaId: "a1" })
    expect(taskSearchPath(direct, tagProjects, headings, TODAY, areas)).toBe("工作")
    expect(taskHomeView(task({ projectId: "p1" }), tagProjects, TODAY, areas)).toEqual({
      type: "project",
      projectId: "p1",
    })
  })
})

describe("sorting", () => {
  const tasks = [
    task({ id: "c", order: 2, createdAt: 10 }),
    task({ id: "a", order: 0, createdAt: 10 }),
    task({ id: "b", order: 1, createdAt: 20 }),
    task({ id: "d", order: 1, createdAt: 10 }),
  ]

  it("sorts by order then createdAt then id", () => {
    expect(sortTasks(tasks, null, {}).map((t) => t.id)).toEqual(["a", "d", "b", "c"])
  })

  it("applies saved list order while keeping unsaved tasks in base order", () => {
    const sortOrders: SortOrders = { today: ["c", "a"] }
    expect(sortTasks(tasks, "today", sortOrders).map((t) => t.id)).toEqual(["c", "a", "d", "b"])
    expect(sortTasks(tasks, "today-evening", sortOrders).map((t) => t.id)).toEqual(["a", "d", "b", "c"])
  })
})

describe("placeDraft (mobile + dropped between rows)", () => {
  const ids = (list: { id: string }[]) => list.map((item) => item.id)

  it("moves a draft appended last above the row it was dropped on", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "new" }]
    expect(ids(placeDraft(items, "new", "b"))).toEqual(["a", "new", "b", "c"])
    expect(ids(placeDraft(items, "new", "a"))).toEqual(["new", "a", "b", "c"])
    // Already last (dropped below the final row): same array, nothing to move.
    expect(placeDraft(items, "new", null)).toBe(items)
  })

  it("falls back to the list end when the anchor row is gone or absent", () => {
    const items = [{ id: "new" }, { id: "a" }]
    expect(ids(placeDraft(items, "new", "gone"))).toEqual(["a", "new"])
    // No draft in this list (another group owns it): untouched.
    expect(placeDraft(items, "other", "a")).toBe(items)
    expect(placeDraft(items, undefined, "a")).toBe(items)
  })
})

describe("blockReorder (multi-select drag)", () => {
  it("moves a single row with the dnd-kit landing rule", () => {
    // Dragging down lands after the target (arrayMove semantics).
    expect(blockReorder(["a", "b", "c"], ["a"], "c")).toEqual(["b", "c", "a"])
    // Dragging up lands before the target.
    expect(blockReorder(["a", "b", "c"], ["c"], "a")).toEqual(["c", "a", "b"])
  })

  it("moves a contiguous selection as one block keeping its internal order", () => {
    // b+c dragged onto d (downward): block sits between a and d.
    expect(blockReorder(["a", "b", "c", "d"], ["b", "c"], "d")).toEqual(["a", "d", "b", "c"])
    // b+c dragged onto a (upward): block lands before a.
    expect(blockReorder(["a", "b", "c", "d"], ["b", "c"], "a")).toEqual(["b", "c", "a", "d"])
  })

  it("moves a non-contiguous selection keeping relative order", () => {
    // a and c selected, dragged onto d: block order a,c preserved.
    expect(blockReorder(["a", "b", "c", "d"], ["a", "c"], "d")).toEqual(["b", "d", "a", "c"])
    // Same block dragged onto b (below the group start) lands after b.
    expect(blockReorder(["a", "b", "c", "d"], ["a", "c"], "b")).toEqual(["b", "a", "c", "d"])
  })

  it("returns null for no-op or invalid drops", () => {
    expect(blockReorder(["a", "b", "c"], ["a"], "a")).toBeNull() // target inside the group
    expect(blockReorder(["a", "b", "c"], ["a"], "zzz")).toBeNull() // target not in list
    expect(blockReorder(["a", "b", "c"], [], "a")).toBeNull() // empty group
    expect(blockReorder(["a", "b", "c"], ["a", "zzz"], "b")).toBeNull() // group id missing
  })
})

describe("logbook completed projects (主人裁定 2026-12-31)", () => {
  it("lists only completed projects, newest first", () => {
    const open = { id: "a", name: "开启", notes: "", areaId: null, tagIds: [], order: 0, createdAt: 1, completedAt: null }
    const done1 = { id: "b", name: "先完成", notes: "", areaId: null, tagIds: [], order: 1, createdAt: 2, completedAt: 100 }
    const done2 = { id: "c", name: "后完成", notes: "", areaId: null, tagIds: [], order: 2, createdAt: 3, completedAt: 200 }
    const legacy = { id: "d", name: "旧数据", notes: "", areaId: null, tagIds: [], order: 3, createdAt: 4 }
    expect(logbookCompletedProjects([open, done1, done2, legacy])).toEqual([done2, done1])
    expect(logbookCompletedProjects([open, legacy])).toEqual([])
  })
})

describe("deadline does not organize the inbox (主人裁定 2026-12-31)", () => {
  it("a deadline-only task stays in the inbox and still reaches Today/Upcoming by date", () => {
    const inboxDeadline = task({ id: "a", deadlineDate: TODAY })
    expect(isInboxTask(inboxDeadline)).toBe(true)
    expect(isTodayTask(inboxDeadline, TODAY)).toBe(true)
    const future = task({ id: "b", deadlineDate: "2024-03-15" })
    expect(isInboxTask(future)).toBe(true)
    expect(isUpcomingTask(future, TODAY)).toBe(true)
    // 未来截止不进随时；到期后进 Today 与随时（repo 规则不变）。
    expect(isAnytimeTask(future, TODAY)).toBe(false)
    expect(isAnytimeTask(inboxDeadline, TODAY)).toBe(true)
  })

  it("clearDeadlineOnlyOrganized repairs legacy rows and preserves explicit containers", () => {
    const legacy = task({ id: "l", organized: true, deadlineDate: TODAY })
    const anytime = task({ id: "a", organized: true })
    const projected = task({ id: "p", projectId: "p1", organized: true, deadlineDate: TODAY })
    const parked = task({ id: "s", someday: true, organized: true, deadlineDate: TODAY })
    const done = task({ id: "d", status: "completed", organized: true, deadlineDate: TODAY })
    const { tasks, changedIds } = clearDeadlineOnlyOrganized([legacy, anytime, projected, parked, done])
    expect(changedIds).toEqual(["l"])
    expect(tasks.find((item) => item.id === "l")!.organized).toBe(false)
    // 其余原样返回（同一引用，避免无谓重写）。
    expect(tasks.find((item) => item.id === "a")).toBe(anytime)
    expect(tasks.find((item) => item.id === "p")).toBe(projected)
    expect(tasks.find((item) => item.id === "s")).toBe(parked)
    expect(tasks.find((item) => item.id === "d")).toBe(done)
    expect(clearDeadlineOnlyOrganized([anytime]).changedIds).toEqual([])
  })
})

describe("logbook and project later-item helpers (Things 3 实测 GAP)", () => {
  const projects: Project[] = [
    { id: "p1", name: "工作", notes: "", areaId: null, tagIds: [], order: 0, createdAt: 0 },
  ]
  const areas: Area[] = []
  const tags = [
    { id: "t1", order: 0 },
    { id: "t2", order: 1 },
  ]

  it("taskContext shows the owning project in the logbook, status label elsewhere", () => {
    const done = task({ id: "x", status: "completed", projectId: "p1" })
    expect(taskContext(done, { type: "logbook" }, projects)).toBe("工作")
    const noProject = task({ id: "y", status: "completed" })
    expect(taskContext(noProject, { type: "logbook" }, projects)).toBe("已完成")
    expect(taskContext(done, { type: "today" }, projects)).toBe("已完成")
    const canceled = task({ id: "z", status: "canceled", projectId: "p1" })
    expect(taskContext(canceled, { type: "logbook" }, projects)).toBe("工作")
  })

  it("isProjectLaterTask parks someday/future rows unless a deadline is active", () => {
    expect(isProjectLaterTask(task({ id: "a", someday: true }), TODAY)).toBe(true)
    expect(isProjectLaterTask(task({ id: "b", plannedDate: "2024-03-12" }), TODAY)).toBe(true)
    // Deadline today keeps the row in the active list despite parking.
    expect(
      isProjectLaterTask(task({ id: "c", someday: true, deadlineDate: TODAY }), TODAY),
    ).toBe(false)
    expect(isProjectLaterTask(task({ id: "d", plannedDate: TODAY }), TODAY)).toBe(false)
    expect(isProjectLaterTask(task({ id: "e", status: "completed", someday: true }), TODAY)).toBe(false)
  })

  it("viewFilterTagIds unions own and inherited tags of logbook rows in tag order", () => {
    const projectWithTags = { ...projects[0]!, tagIds: ["t1"] }
    const finished = [
      task({ id: "f1", status: "completed", tagIds: ["t2"] }),
      task({ id: "f2", status: "canceled", projectId: "p1" }),
    ]
    // f2 inherits t1 via p1; the caller passes only finished rows, so open rows
    // never contribute (the old logbook-specific behavior, now generalized).
    expect(viewFilterTagIds(finished, [projectWithTags], areas, tags)).toEqual(["t1", "t2"])
  })
})

describe("paths and home views", () => {
  it("builds project paths with headings and fallback names", () => {
    expect(projectPath(task({ projectId: "p1", headingId: "h1" }), projects, headings)).toBe("行前准备 / 交通")
    expect(projectPath(task({ projectId: "p2" }), projects, headings)).toBe("新建项目")
    expect(projectPath(task(), projects, headings)).toBeNull()
  })

  it("describes task context only outside its own project view", () => {
    const inProject = task({ projectId: "p1" })
    expect(taskContext(inProject, { type: "today" }, projects)).toBe("行前准备")
    expect(taskContext(inProject, { type: "anytime" }, projects)).toBeNull()
    expect(taskContext(inProject, { type: "project", projectId: "p1" }, projects)).toBeNull()
    expect(taskContext(task({ status: "completed" }), { type: "logbook" }, projects)).toBe("已完成")
    expect(taskContext(task({ status: "deleted" }), { type: "trash" }, projects)).toBe("已删除")
  })

  it("resolves search paths and home views consistently", () => {
    const inbox = task()
    const today = task({ plannedDate: TODAY })
    const future = task({ plannedDate: "2024-03-12" })
    const someday = task({ someday: true })
    const anytime = task({ organized: true })
    const projectTask = task({ projectId: "p1" })
    expect(taskSearchPath(inbox, projects, headings, TODAY)).toBe("收件箱")
    expect(taskSearchPath(today, projects, headings, TODAY)).toBe("今天")
    expect(taskSearchPath(task({ plannedDate: TODAY, evening: true }), projects, headings, TODAY)).toBe(
      "今天 · 今晚",
    )
    expect(taskSearchPath(someday, projects, headings, TODAY)).toBe("某天")
    expect(taskSearchPath(projectTask, projects, headings, TODAY)).toBe("行前准备")
    expect(taskSearchPath(future, projects, headings, TODAY)).toContain("计划")
    expect(taskSearchPath(anytime, projects, headings, TODAY)).toBe("随时")
    expect(taskHomeView(projectTask, projects, TODAY)).toEqual({ type: "project", projectId: "p1" })
    expect(taskHomeView(today, projects, TODAY)).toEqual({ type: "today" })
    expect(taskHomeView(someday, projects, TODAY)).toEqual({ type: "someday" })
    expect(taskHomeView(future, projects, TODAY)).toEqual({ type: "upcoming" })
    expect(taskHomeView(anytime, projects, TODAY)).toEqual({ type: "anytime" })
    expect(taskHomeView(inbox, projects, TODAY)).toEqual({ type: "inbox" })
    const view: View = { type: "inbox" }
    expect(view.type).toBe("inbox")
  })
})
