import { describe, expect, it } from "vitest"
import type { Heading, Project, SortOrders, Task, View } from "../src/types"
import {
  isAnytimeTask,
  isEveningTask,
  isInboxTask,
  isSomeday,
  isTaskVisibleInView,
  isTodayTask,
  isUpcomingTask,
  projectPath,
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
    ...overrides,
  }
}

const projects: Project[] = [
  { id: "p1", name: "行前准备", notes: "", order: 0, createdAt: 1 },
  { id: "p2", name: "  ", notes: "", order: 1, createdAt: 2 },
]
const headings: Heading[] = [{ id: "h1", projectId: "p1", name: "交通", order: 0 }]

describe("view membership", () => {
  it("keeps unorganized open tasks in Inbox", () => {
    expect(isInboxTask(task())).toBe(true)
    expect(isInboxTask(task({ tagIds: ["x"], notes: "note" }))).toBe(true)
    expect(isInboxTask(task({ organized: true }))).toBe(false)
    expect(isInboxTask(task({ projectId: "p1" }))).toBe(false)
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
