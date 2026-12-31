import { clone, type Heading, type Project, type Task, type UndoEntry } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"
import { applyLoadedSnapshot } from "./backup"
import { clearDraftTimer } from "./editing"

export function createProjectActions(
  ctx: StoreContext,
): Pick<
  AppStoreActions,
  | "createProject"
  | "updateProject"
  | "createHeading"
  | "resetSampleData"
  | "deleteProject"
  | "updateHeading"
  | "deleteHeading"
  | "completeProject"
  | "reopenProject"
  | "duplicateProject"
> {
  return {
    createProject: async (options: { areaId?: string | null } = {}) => {
      if (!ctx.get().closeEditor()) return null
      const maxOrder = ctx.get().projects.reduce((max, project) => Math.max(max, project.order), -1)
      const project: Project = {
        id: ctx.deps.newId(),
        name: "",
        notes: "",
        areaId: options.areaId ?? null,
        tagIds: [],
        order: maxOrder + 1,
        createdAt: ctx.deps.now(),
      }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putProject(clone(project)))
      } catch {
        ctx.notify({ type: "error", message: "新建项目保存失败，请重试" })
        return null
      }
      ctx.coordinator.markProjectPersisted(project)
      ctx.set((state) => ({
        projects: [...state.projects, project],
        view: { type: "project", projectId: project.id },
        selectedId: null,
        activeTaskId: null,
        editingId: null,
        editorError: null,
        focusProjectTitleId: project.id,
        mobileNavOpen: false,
      }))
      return project.id
    },

    updateProject: (id, patch) => {
      const state = ctx.get()
      const project = state.projects.find((item) => item.id === id)
      if (!project) return
      const updated: Project = { ...project, ...patch }
      ctx.set({ projects: state.projects.map((item) => (item.id === id ? updated : item)) })
      ctx.coordinator.saveProjectSoon(id)
    },

    createHeading: async (projectId, name) => {
      const trimmed = name.trim()
      const state = ctx.get()
      const existing = state.headings.find(
        (heading) => heading.projectId === projectId && heading.name.trim() === trimmed,
      )
      if (existing) return existing.id
      const projectHeadings = state.headings.filter((heading) => heading.projectId === projectId)
      const maxOrder = projectHeadings.reduce((max, heading) => Math.max(max, heading.order), -1)
      const heading: Heading = { id: ctx.deps.newId(), projectId, name: trimmed, order: maxOrder + 1 }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putHeading(clone(heading)))
      } catch {
        ctx.notify({ type: "error", message: "保存分组失败，请重试" })
        return null
      }
      ctx.set((current) => ({ headings: [...current.headings, heading] }))
      return heading.id
    },

    updateHeading: async (id, name) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const state = ctx.get()
      const heading = state.headings.find((item) => item.id === id)
      if (!heading || heading.name === trimmed) return
      const updated: Heading = { ...heading, name: trimmed }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putHeading(clone(updated)))
      } catch {
        ctx.notify({ type: "error", message: "重命名分组失败，请重试" })
        return
      }
      ctx.set((current) => ({
        headings: current.headings.map((item) => (item.id === id ? updated : item)),
      }))
    },

    // 删除分组（主人裁定 2026-12-31）：组内任务保留在项目（清 headingId），可撤销。
    deleteHeading: async (id) => {
      const state = ctx.get()
      const heading = state.headings.find((item) => item.id === id)
      if (!heading) return
      const affectedTasks = state.tasks.filter((task) => task.headingId === id)
      const clearedTasks: Task[] = affectedTasks.map((task) => ({ ...task, headingId: null }))

      await ctx.coordinator.waitForIdle()
      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.deleteHeading(id)
          if (clearedTasks.length > 0) await tx.putTasks(clearedTasks)
        })
      } catch {
        ctx.notify({ type: "error", message: "删除分组保存失败，请重试" })
        return
      }
      for (const task of clearedTasks) ctx.coordinator.markTaskPersisted(task)

      const entry: UndoEntry = {
        label: "已删除分组",
        tasks: affectedTasks,
        headings: [heading],
      }
      ctx.set((current) => ({
        headings: current.headings.filter((item) => item.id !== id),
        tasks: current.tasks.map((task) => (task.headingId === id ? { ...task, headingId: null } : task)),
        undoStack: [...current.undoStack.slice(-19), entry],
        ...(current.editingId && affectedTasks.some((task) => task.id === current.editingId)
          ? { editingId: null, editorError: null }
          : {}),
      }))
      ctx.notify({
        type: "info",
        message: "已删除分组",
        description: affectedTasks.length > 0 ? `${affectedTasks.length} 个任务保留在项目中，可撤销恢复` : "可撤销恢复",
        duration: 5500,
        action: {
          label: "撤销",
          run: () => {
            void ctx.get().undoLast()
          },
        },
      })
    },

    // 完成项目（主人裁定 2026-12-31，GAP-08）：completedAt 落库，侧栏隐藏，可撤销/重开。
    completeProject: async (id) => {
      const state = ctx.get()
      const project = state.projects.find((item) => item.id === id)
      if (!project || project.completedAt) return
      const updated: Project = { ...project, completedAt: Date.now() }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putProject(clone(updated)))
      } catch {
        ctx.notify({ type: "error", message: "完成项目保存失败，请重试" })
        return
      }
      ctx.coordinator.markProjectPersisted(updated)
      const entry: UndoEntry = { label: "已完成项目", tasks: [], projects: [project] }
      ctx.set((current) => ({
        projects: current.projects.map((item) => (item.id === id ? updated : item)),
        undoStack: [...current.undoStack.slice(-19), entry],
        ...(current.view.type === "project" && current.view.projectId === id
          ? { view: { type: "today" as const } }
          : {}),
      }))
      ctx.notify({
        type: "info",
        message: "已完成项目",
        description: "可撤销恢复",
        duration: 5500,
        action: { label: "撤销", run: () => void ctx.get().undoLast() },
      })
    },

    reopenProject: async (id) => {
      const state = ctx.get()
      const project = state.projects.find((item) => item.id === id)
      if (!project || !project.completedAt) return
      const updated: Project = { ...project, completedAt: null }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putProject(clone(updated)))
      } catch {
        ctx.notify({ type: "error", message: "重新打开项目失败，请重试" })
        return
      }
      ctx.coordinator.markProjectPersisted(updated)
      ctx.set((current) => ({
        projects: current.projects.map((item) => (item.id === id ? updated : item)),
      }))
      ctx.notify({ type: "info", message: "已重新打开项目", duration: 2500 })
    },

    // 复制项目（主人裁定 2026-12-31，GAP-08，Things 同名副本规则）：新 id 复制标题/
    // 备注/标签/领域/headings/全部任务（开放状态），插入侧栏末尾，可撤销。
    duplicateProject: async (id) => {
      const state = ctx.get()
      const project = state.projects.find((item) => item.id === id)
      if (!project) return
      const now = Date.now()
      const newId = ctx.deps.newId()
      const headingIdMap = new Map<string, string>()
      const sourceHeadings = state.headings
        .filter((heading) => heading.projectId === id)
        .sort((a, b) => a.order - b.order)
      const copiedHeadings: Heading[] = sourceHeadings.map((heading) => {
        const headingId = ctx.deps.newId()
        headingIdMap.set(heading.id, headingId)
        return { ...heading, id: headingId, projectId: newId }
      })
      const copiedTasks: Task[] = state.tasks
        .filter((task) => task.projectId === id)
        .map((task) => ({
          ...clone(task),
          id: ctx.deps.newId(),
          projectId: newId,
          headingId: task.headingId ? (headingIdMap.get(task.headingId) ?? null) : null,
          status: "open" as const,
          completedAt: null,
          canceledAt: null,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        }))
      const maxOrder = state.projects.reduce((max, item) => Math.max(max, item.order), -1)
      const copy: Project = {
        ...clone(project),
        id: newId,
        order: maxOrder + 1,
        createdAt: now,
        completedAt: null,
      }

      await ctx.coordinator.waitForIdle()
      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.putProject(clone(copy))
          for (const heading of copiedHeadings) await tx.putHeading(clone(heading))
          if (copiedTasks.length > 0) await tx.putTasks(copiedTasks)
        })
      } catch {
        ctx.notify({ type: "error", message: "复制项目保存失败，请重试" })
        return
      }
      for (const task of copiedTasks) ctx.coordinator.markTaskPersisted(task)

      const entry: UndoEntry = {
        label: "已复制项目",
        projects: [copy],
        headings: copiedHeadings,
        tasks: copiedTasks,
        deleteProjectIds: [newId],
        deleteHeadingIds: copiedHeadings.map((heading) => heading.id),
        deleteTaskIds: copiedTasks.map((task) => task.id),
      }
      ctx.set((current) => ({
        projects: [...current.projects, copy],
        headings: [...current.headings, ...copiedHeadings],
        tasks: [...current.tasks, ...copiedTasks],
        undoStack: [...current.undoStack.slice(-19), entry],
      }))
      ctx.notify({
        type: "info",
        message: "已复制项目",
        description: "副本插入侧栏末尾，可撤销",
        duration: 5500,
        action: { label: "撤销", run: () => void ctx.get().undoLast() },
      })
    },

    // 删除项目（主人裁定 2026-12-31，R02 数据不丢失）：任务清 projectId/headingId
    // 保留本身；areaId 只标注领域直下任务，不受影响——原项目任务由此落收件箱。
    // headings 一并删除，撤销完整恢复。
    deleteProject: async (id) => {
      const state = ctx.get()
      const project = state.projects.find((item) => item.id === id)
      if (!project) return
      const affectedTasks: Task[] = state.tasks.filter((task) => task.projectId === id)
      const affectedHeadings = state.headings.filter((heading) => heading.projectId === id)
      const clearedTasks: Task[] = affectedTasks.map((task) => {
        const next = { ...task, projectId: null, headingId: null }
        // 项目曾是唯一的归属容器：清掉后若无领域/计划日/某天，组织化标志一并清除，
        // 任务落收件箱（有计划日/某天/领域的仍按原视图规则组织）。
        if (next.organized && !next.areaId && !next.plannedDate && !next.someday) {
          next.organized = false
        }
        return next
      })

      ctx.coordinator.cancelTaskTimers(affectedTasks.map((task) => task.id))
      await ctx.coordinator.waitForIdle()
      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.deleteProject(id)
          for (const heading of affectedHeadings) await tx.deleteHeading(heading.id)
          if (clearedTasks.length > 0) await tx.putTasks(clearedTasks)
        })
      } catch {
        ctx.notify({ type: "error", message: "删除项目保存失败，请重试" })
        return
      }
      for (const task of clearedTasks) ctx.coordinator.markTaskPersisted(task)

      const entry: UndoEntry = {
        label: "已删除项目",
        tasks: affectedTasks,
        projects: [project],
        headings: affectedHeadings,
      }
      ctx.set((current) => ({
        projects: current.projects.filter((item) => item.id !== id),
        tasks: current.tasks.map((task) => {
          if (task.projectId !== id) return task
          const next = { ...task, projectId: null, headingId: null }
          if (next.organized && !next.areaId && !next.plannedDate && !next.someday) {
            next.organized = false
          }
          return next
        }),
        headings: current.headings.filter((heading) => heading.projectId !== id),
        undoStack: [...current.undoStack.slice(-19), entry],
        ...(current.view.type === "project" && current.view.projectId === id
          ? { view: { type: "today" as const } }
          : {}),
        ...(current.editingId && affectedTasks.some((task) => task.id === current.editingId)
          ? { editingId: null, editorError: null }
          : {}),
      }))
      ctx.notify({
        type: "info",
        message: "已删除项目",
        description: affectedTasks.length > 0 ? `${affectedTasks.length} 个任务已保留，可撤销恢复` : "可撤销恢复",
        duration: 5500,
        action: {
          label: "撤销",
          run: () => {
            void ctx.get().undoLast()
          },
        },
      })
    },

    resetSampleData: async () => {
      clearDraftTimer(ctx)
      await ctx.coordinator.prepareReplace()
      const seed = ctx.deps.seed()
      try {
        await ctx.deps.storage.seed(seed)
      } catch {
        ctx.notify({ type: "error", message: "重置失败，请重试" })
        return
      }
      applyLoadedSnapshot(
        ctx,
        {
          tasks: seed.tasks,
          projects: seed.projects,
          headings: seed.headings,
          tags: seed.tags,
          areas: seed.areas,
          sortOrders: {},
          seeded: true,
        },
        "已重置示例数据",
      )
    },
  }
}
