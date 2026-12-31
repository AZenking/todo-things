import { dateText } from "./dates"
import type { Area, Heading, Project, SortOrders, Task, View } from "./types"

/** Lookup context for views that need inheritance (tag/area). Callers pass store arrays. */
export interface EntityLookup {
  projects: Project[]
  areas: Area[]
}

export function isOpen(task: Task): boolean {
  return task.status === "open"
}

/**
 * True while a row keeps its seat in an execution view right after completion:
 * Things 3 fades the finished row out after ~2s instead of removing it at once.
 * `ghosts` maps task ids currently in their linger window (store-managed timers);
 * only completed tasks are ever registered there, so presence implies completed.
 */
export function isOpenWithCompletionGhost(
  task: Task,
  ghosts: Record<string, true> | undefined,
): boolean {
  return isOpen(task) || (!!ghosts && ghosts[task.id] === true)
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

/**
 * 组织化只由归属决定（主人裁定 2026-12-31）：项目/领域、计划日、某天、显式「随时」。
 * 仅设截止日期不移出收件箱（Things 3 同：deadline 不改变归属，仅按日期规则进
 * Today/Upcoming 等视图）。
 */
export function isOrganized(task: Task): boolean {
  return task.organized || !!task.projectId || !!task.plannedDate || task.someday
}

/**
 * 一次性加载规范化（截止日期 bug 修复）：旧版 setDeadline 会把收件箱任务写成
 * organized=true，这里把「无项目/领域/计划日/某天、仅有截止日期」的存量任务清回
 * 未组织化。显式移到「随时」的任务没有截止日期，不受影响（有截止日期的显式随时
 * 与 bug 写入字段相同，按主人指示以截止日期为判定）。
 */
export function clearDeadlineOnlyOrganized(tasks: Task[]): { tasks: Task[]; changedIds: string[] } {
  const changedIds: string[] = []
  const next = tasks.map((task) => {
    if (
      task.status === "open" &&
      task.organized &&
      !task.projectId &&
      !task.areaId &&
      !task.plannedDate &&
      !task.someday &&
      !!task.deadlineDate
    ) {
      changedIds.push(task.id)
      return { ...task, organized: false }
    }
    return task
  })
  return { tasks: next, changedIds }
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

/** Area progress covers the area's own projects and its direct tasks (R02). */
export function areaProgress(tasks: Task[], areaId: string, projects: Project[]): { done: number; total: number } {
  let done = 0
  let total = 0
  const areaProjectIds = new Set(projects.filter((p) => p.areaId === areaId).map((p) => p.id))
  for (const task of tasks) {
    const inside =
      task.areaId === areaId || (!!task.projectId && areaProjectIds.has(task.projectId))
    if (!inside) continue
    if (task.status === "canceled" || task.status === "deleted") continue
    total += 1
    if (task.status === "completed") done += 1
  }
  return { done, total }
}

/**
 * Tags a task carries, including those inherited from its container: the project's own
 * tags plus the owning area's tags. The task's own tags always win their position.
 * The task itself never stores inherited tags (R04: moving out drops inheritance).
 */
export function effectiveTagIds(task: Task, projects: Project[], areas: Area[]): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  const push = (id: string) => {
    if (seen.has(id)) return
    seen.add(id)
    result.push(id)
  }
  for (const id of task.tagIds) push(id)
  if (task.projectId) {
    const project = projects.find((p) => p.id === task.projectId)
    if (project) {
      for (const id of project.tagIds) push(id)
      if (project.areaId) {
        const area = areas.find((a) => a.id === project.areaId)
        if (area) for (const id of area.tagIds) push(id)
      }
    }
  }
  if (task.areaId) {
    const area = areas.find((a) => a.id === task.areaId)
    if (area) for (const id of area.tagIds) push(id)
  }
  return result
}

/** Effective owning area of a task: direct membership first, otherwise via its project. */
export function effectiveAreaId(task: Task, projects: Project[]): string | null {
  if (task.areaId) return task.areaId
  if (task.projectId) return projects.find((p) => p.id === task.projectId)?.areaId ?? null
  return null
}

/**
 * 日志簿已完成项目（主人裁定 2026-12-31）：completedAt 非空，按完成时间倒序，
 * 与任务完成条目同日期分组展示。
 */
export function logbookCompletedProjects(projects: Project[]): Project[] {
  return projects
    .filter((project) => typeof project.completedAt === "number")
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
}

export function isTaskVisibleInView(
  task: Task,
  view: View,
  today: string,
  lookup?: EntityLookup,
): boolean {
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
    case "area":
      return isOpen(task) && task.areaId === view.areaId
    case "tag": {
      if (!isOpen(task)) return false
      if (!lookup) return task.tagIds.includes(view.tagId)
      return effectiveTagIds(task, lookup.projects, lookup.areas).includes(view.tagId)
    }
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

/**
 * Computes the new order for a drag that moves `groupIds` as one block onto `overId`
 * (Things 3 multi-select drag): the block keeps its internal order and lands after
 * the target when dragged downward, before it when dragged upward — the same landing
 * rule as a single-row drag. Returns null for no-op or invalid drops (target inside
 * the group, ids missing from the list).
 */
export function blockReorder(ids: string[], groupIds: string[], overId: string): string[] | null {
  if (groupIds.length === 0 || !ids.includes(overId) || groupIds.includes(overId)) return null
  if (!groupIds.every((id) => ids.includes(id))) return null
  const rest = ids.filter((id) => !groupIds.includes(id))
  const targetIndex = rest.indexOf(overId)
  if (targetIndex < 0) return null
  const insertAfter = ids.indexOf(groupIds[0]!) < ids.indexOf(overId)
  const insertAt = targetIndex + (insertAfter ? 1 : 0)
  const next = [...rest.slice(0, insertAt), ...groupIds, ...rest.slice(insertAt)]
  return next.length === ids.length ? next : null
}

/**
 * Position of a draft created by dropping the mobile "+" between two rows (Things: drag
 * the Magic Plus button where the new to-do should go). The draft — appended last by the
 * views — moves right above `beforeId`; `null` keeps it at the end. A missing anchor
 * (the row below vanished) also falls back to the end. The input is never mutated.
 */
export function placeDraft<T extends { id: string }>(
  items: T[],
  draftId: string | null | undefined,
  beforeId: string | null,
): T[] {
  if (!draftId) return items
  const draftIndex = items.findIndex((item) => item.id === draftId)
  if (draftIndex < 0) return items
  const rest = items.filter((_, index) => index !== draftIndex)
  const at = beforeId === null ? -1 : rest.findIndex((item) => item.id === beforeId)
  if (at < 0) {
    return draftIndex === items.length - 1 ? items : [...rest, items[draftIndex]!]
  }
  return [...rest.slice(0, at), items[draftIndex]!, ...rest.slice(at)]
}

export function taskContext(task: Task, view: View, projects: Project[]): string | null {
  // Things logbook rows show the owning project, not a status label (实测 #9).
  if (view.type === "logbook" && (task.status === "completed" || task.status === "canceled")) {
    const project = task.projectId ? projects.find((p) => p.id === task.projectId) : null
    return project ? project.name.trim() || "新建项目" : task.status === "completed" ? "已完成" : "已取消"
  }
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

/**
 * A project's 隐藏稍后项 (Things 3 实测 #2): open rows parked as Someday or planned in
 * the future render grayed at the bottom of the project page instead of inline. A
 * past/today deadline keeps the row in the active list (deadline beats parking).
 */
export function isProjectLaterTask(task: Task, today: string): boolean {
  if (!isOpen(task)) return false
  if (isDeadlineActive(task, today)) return false
  return task.someday || (!!task.plannedDate && task.plannedDate > today)
}

/**
 * Tag filter chips (主人要求 2026-12-31, all task views): the tags the view's rows
 * carry effectively (own + inherited from project/area), deduped, ordered by tag
 * list order. The caller passes the view's unfiltered task list; an empty list
 * yields no chips. Replaces the per-view logbook/project variants.
 */
export function viewFilterTagIds(
  tasks: Task[],
  projects: Project[],
  areas: Area[],
  tags: { id: string; order?: number }[],
): string[] {
  const ids = new Set<string>()
  for (const task of tasks) {
    for (const id of effectiveTagIds(task, projects, areas)) ids.add(id)
  }
  const rank = (id: string) => tags.find((tag) => tag.id === id)?.order ?? Number.MAX_SAFE_INTEGER
  return [...ids].sort((a, b) => rank(a) - rank(b))
}

/**
 * The view tag-filter semantics: keep rows whose effective tags include the picked
 * tag. `null` (the 全部 chip) is a pass-through, so filtering never touches data,
 * order or drag state of the underlying list.
 */
export function filterTasksByEffectiveTag(
  tasks: Task[],
  tagId: string | null,
  projects: Project[],
  areas: Area[],
): Task[] {
  if (!tagId) return tasks
  return tasks.filter((task) => effectiveTagIds(task, projects, areas).includes(tagId))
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
  areas: Area[] = [],
): string {
  if (task.areaId) return areas.find((area) => area.id === task.areaId)?.name || "领域"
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

export function taskHomeView(task: Task, projects: Project[], today: string, areas: Area[] = []): View {
  if (task.areaId && areas.some((area) => area.id === task.areaId)) {
    return { type: "area", areaId: task.areaId }
  }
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
