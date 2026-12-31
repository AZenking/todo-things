import { clone, type Area, type Project, type Task, type UndoEntry } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

/**
 * Area lifecycle. Deletion never cascades into data loss (R02): the area row is removed
 * while its projects and direct tasks keep existing with their `areaId` cleared, all in
 * one transaction. The undo entry carries the original snapshots so Ctrl+Z restores the
 * whole subtree.
 */
export function createAreaActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "createArea" | "updateArea" | "deleteArea" | "moveProject"> {
  return {
    createArea: async () => {
      if (!ctx.get().closeEditor()) return null
      const maxOrder = ctx.get().areas.reduce((max, area) => Math.max(max, area.order), -1)
      const area: Area = {
        id: ctx.deps.newId(),
        name: "",
        notes: "",
        tagIds: [],
        order: maxOrder + 1,
        createdAt: ctx.deps.now(),
      }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putArea(clone(area)))
      } catch {
        ctx.notify({ type: "error", message: "新建领域保存失败，请重试" })
        return null
      }
      ctx.coordinator.markAreaPersisted(area)
      ctx.set((state) => ({
        areas: [...state.areas, area],
        view: { type: "area", areaId: area.id },
        selectedId: null,
        activeTaskId: null,
        editingId: null,
        editorError: null,
        mobileNavOpen: false,
      }))
      return area.id
    },

    updateArea: (id, patch) => {
      const state = ctx.get()
      const area = state.areas.find((item) => item.id === id)
      if (!area) return
      const updated: Area = { ...area, ...patch }
      ctx.set({ areas: state.areas.map((item) => (item.id === id ? updated : item)) })
      ctx.coordinator.saveAreaSoon(id)
    },

    deleteArea: async (id) => {
      const state = ctx.get()
      const area = state.areas.find((item) => item.id === id)
      if (!area) return
      const affectedProjects = state.projects.filter((project) => project.areaId === id)
      const projectIds = new Set(affectedProjects.map((project) => project.id))
      const affectedTasks = state.tasks.filter(
        (task) => task.areaId === id || (task.projectId !== null && projectIds.has(task.projectId)),
      )
      const clearedProjects: Project[] = affectedProjects.map((project) => ({ ...project, areaId: null }))
      const clearedTasks: Task[] = affectedTasks.map((task) => ({ ...task, areaId: null }))

      ctx.coordinator.cancelTaskTimers(affectedTasks.map((task) => task.id))
      await ctx.coordinator.waitForIdle()
      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.deleteArea(id)
          for (const project of clearedProjects) await tx.putProject(clone(project))
          if (clearedTasks.length > 0) await tx.putTasks(clearedTasks)
        })
      } catch {
        ctx.notify({ type: "error", message: "删除领域保存失败，请重试" })
        return
      }
      for (const project of clearedProjects) ctx.coordinator.markProjectPersisted(project)
      for (const task of clearedTasks) ctx.coordinator.markTaskPersisted(task)

      const entry: UndoEntry = {
        label: "已删除领域",
        tasks: affectedTasks,
        projects: affectedProjects,
        areas: [area],
      }
      ctx.set((current) => ({
        areas: current.areas.filter((item) => item.id !== id),
        projects: current.projects.map((project) =>
          project.areaId === id ? { ...project, areaId: null } : project,
        ),
        tasks: current.tasks.map((task) => (task.areaId === id ? { ...task, areaId: null } : task)),
        undoStack: [...current.undoStack.slice(-19), entry],
        ...(current.view.type === "area" && current.view.areaId === id
          ? { view: { type: "today" as const } }
          : {}),
        ...(current.editingId && affectedTasks.some((task) => task.id === current.editingId)
          ? { editingId: null, editorError: null }
          : {}),
      }))
      ctx.notify({
        type: "info",
        message: "已删除领域",
        description: `项目和任务已移到未归类`,
        duration: 5500,
        action: {
          label: "撤销",
          run: () => {
            void ctx.get().undoLast()
          },
        },
      })
    },

    moveProject: (id, areaId) => {
      const state = ctx.get()
      const project = state.projects.find((item) => item.id === id)
      if (!project) return false
      const area = areaId ? state.areas.find((item) => item.id === areaId) : null
      const label = areaId ? `已移动到${area?.name.trim() || "领域"}` : "已移出领域"
      const before = clone(project)
      const updated: Project = { ...project, areaId }
      ctx.set((current) => ({
        projects: current.projects.map((item) => (item.id === id ? updated : item)),
        undoStack: [
          ...current.undoStack.slice(-19),
          { label, tasks: [], projects: [before] },
        ],
      }))
      void ctx.coordinator.saveProjectNow(id).then((ok) => {
        if (!ok) return
        ctx.notify({
          type: "info",
          message: label,
          duration: 5500,
          action: {
            label: "撤销",
            run: () => {
              void ctx.get().undoLast()
            },
          },
        })
      })
      return true
    },
  }
}
