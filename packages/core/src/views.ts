import { dateText } from "./dates"
import type { Heading, Project, SortOrders, Task, View } from "./types"

export function isOpen(task: Task): boolean {
  return task.status === "open"
}

export function isDeadlineActive(task: Task, today: string): boolean {
  return !!task.deadlineDate && task.deadlineDate <= today
}

export function isSomeday(task: Task, today: string): boolean {
  return isOpen(task) && task.someday && !isDeadlineActive(task, today)
}

export function isTodayTask(task: Task, today: string): boolean {
  if (!isOpen(task)) return false
  return (
    isDeadlineActive(task, today) ||
    (!!task.plannedDate && task.plannedDate <= today) ||
    (task.evening && task.plannedDate === today)
  )
}

export function isEveningTask(task: Task, today: string): boolean {
  return isOpen(task) && task.evening && task.plannedDate === today
}

export function isOrganized(task: Task): boolean {
  return task.organized || !!task.projectId || !!task.plannedDate || !!task.deadlineDate || task.someday
}

export function isInboxTask(task: Task): boolean {
  return isOpen(task) && !isOrganized(task)
}

export function isAnytimeTask(task: Task, today: string): boolean {
  if (!isOpen(task)) return false
  if (isTodayTask(task, today)) return true
  if (task.someday) return false
  if (task.plannedDate && task.plannedDate > today) return false
  return isOrganized(task)
}

export function isUpcomingTask(task: Task, today: string): boolean {
  return (
    isOpen(task) &&
    ((!!task.plannedDate && task.plannedDate > today) ||
      (!!task.deadlineDate && task.deadlineDate > today))
  )
}

export function upcomingDates(tasks: Task[], today: string): string[] {
  const dates = new Set<string>()
  for (const task of tasks) {
    if (!isUpcomingTask(task, today)) continue
    if (task.plannedDate && task.plannedDate > today) dates.add(task.plannedDate)
    if (task.deadlineDate && task.deadlineDate > today) dates.add(task.deadlineDate)
  }
  return [...dates].sort()
}

export function projectProgress(tasks: Task[], projectId: string): { done: number; total: number } {
  let done = 0
  let total = 0
  for (const task of tasks) {
    if (task.projectId !== projectId) continue
    if (task.status === "canceled" || task.status === "deleted") continue
    total += 1
    if (task.status === "completed") done += 1
  }
  return { done, total }
}

export function isTaskVisibleInView(task: Task, view: View, today: string): boolean {
  switch (view.type) {
    case "inbox":
      return isInboxTask(task)
    case "today":
      return isTodayTask(task, today)
    case "upcoming":
      return isUpcomingTask(task, today)
    case "anytime":
      return isAnytimeTask(task, today)
    case "someday":
      return isSomeday(task, today)
    case "logbook":
      return task.status === "completed" || task.status === "canceled"
    case "trash":
      return task.status === "deleted"
    case "project":
      return isOpen(task) && task.projectId === view.projectId
  }
}

export function sortTasks(tasks: Task[], key: string | null, sortOrders: SortOrders): Task[] {
  const base = [...tasks].sort(
    (a, b) => a.order - b.order || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  )
  if (!key) return base
  const saved = sortOrders[key]
  if (!saved || saved.length === 0) return base
  const position = new Map(saved.map((id, index) => [id, index]))
  return base.sort((a, b) => {
    const pa = position.get(a.id)
    const pb = position.get(b.id)
    if (pa !== undefined && pb !== undefined) return pa - pb
    if (pa !== undefined) return -1
    if (pb !== undefined) return 1
    return 0
  })
}

export function taskContext(task: Task, view: View, projects: Project[]): string | null {
  if (task.status === "completed") return "已完成"
  if (task.status === "canceled") return "已取消"
  if (task.status === "deleted") return "已删除"
  if (!task.projectId) return null
  if (view.type === "project" && view.projectId === task.projectId) return null
  if (view.type === "anytime") return null
  const project = projects.find((p) => p.id === task.projectId)
  if (!project) return null
  return project.name.trim() || "新建项目"
}

export function projectPath(task: Task, projects: Project[], headings: Heading[]): string | null {
  if (!task.projectId) return null
  const project = projects.find((p) => p.id === task.projectId)
  if (!project) return null
  const heading = task.headingId ? headings.find((h) => h.id === task.headingId) : null
  return [project.name.trim() || "新建项目", ...(heading ? [heading.name] : [])].join(" / ")
}

export function taskSearchPath(
  task: Task,
  projects: Project[],
  headings: Heading[],
  today: string,
): string {
  if (task.projectId) return projectPath(task, projects, headings) ?? "项目"
  if (isInboxTask(task)) return "收件箱"
  if (isTodayTask(task, today)) return task.evening ? "今天 · 今晚" : "今天"
  if (isSomeday(task, today)) return "某天"
  if (task.plannedDate && task.plannedDate > today) {
    return `计划 · ${dateText(task.plannedDate, today)}`
  }
  if (task.deadlineDate && task.deadlineDate > today) {
    return `截止 · ${dateText(task.deadlineDate, today)}`
  }
  return "随时"
}

export function taskHomeView(task: Task, projects: Project[], today: string): View {
  if (task.projectId && projects.some((p) => p.id === task.projectId)) {
    return { type: "project", projectId: task.projectId }
  }
  if (isTodayTask(task, today)) return { type: "today" }
  if (isSomeday(task, today)) return { type: "someday" }
  if (task.plannedDate && task.plannedDate > today) return { type: "upcoming" }
  if (task.deadlineDate && task.deadlineDate > today) return { type: "upcoming" }
  if (isAnytimeTask(task, today)) return { type: "anytime" }
  return { type: "inbox" }
}
