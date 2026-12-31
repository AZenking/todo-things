import { clone, isTaskVisibleInView } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"
import { clearCompletionGhost } from "./tasks"

function mergeById<T extends { id: string }>(current: T[], snapshots: T[]): T[] {
  const restored = new Map(snapshots.map((item) => [item.id, item]))
  const has = new Set(restored.keys())
  return [...current.filter((item) => !has.has(item.id)), ...snapshots]
}

export function createUndoActions(ctx: StoreContext): Pick<AppStoreActions, "undoLast"> {
  return {
    undoLast: async () => {
      const stack = ctx.get().undoStack
      if (stack.length === 0) return
      const entry = stack[stack.length - 1]!
      const state = ctx.get()
      const byId = new Map(state.tasks.map((task) => [task.id, task]))
      for (const task of entry.tasks) byId.set(task.id, clone(task))
      const nextTasks = [...byId.values()]
      const nextSortOrders = entry.sortOrders
        ? { ...state.sortOrders, ...entry.sortOrders }
        : state.sortOrders
      const entryTasks = entry.tasks.map(clone)
      const entryProjects = (entry.projects ?? []).map(clone)
      const entryHeadings = (entry.headings ?? []).map(clone)
      const entryAreas = (entry.areas ?? []).map(clone)
      const entryTags = (entry.tags ?? []).map(clone)
      const spawnedIds = (entry.spawned ?? []).map((task) => task.id)
      // Entities the operation created (task copies, converted project + tasks):
      // undo removes them while untouched. Copies are untouched while open with
      // createdAt === updatedAt; the converted project has no edit tracking, so the
      // contract is undo immediately after the conversion.
      const createdTaskIds = (entry.deleteTaskIds ?? []).filter((id) => {
        const task = state.tasks.find((candidate) => candidate.id === id)
        return !!task && task.status === "open" && task.updatedAt === task.createdAt
      })
      const createdProjectIds = entry.deleteProjectIds ?? []
      const createdHeadingIds = entry.deleteHeadingIds ?? []

      // Pending writes for these entities must settle before the undo snapshot is committed,
      // otherwise an older queued write could overwrite the restored values.
      ctx.coordinator.cancelTaskTimers(entryTasks.map((task) => task.id))
      await ctx.coordinator.waitForIdle()

      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.putTasks(entryTasks)
          for (const project of entryProjects) await tx.putProject(project)
          for (const heading of entryHeadings) await tx.putHeading(heading)
          for (const area of entryAreas) await tx.putArea(area)
          for (const tag of entryTags) await tx.putTag(tag)
          // Undoing a completion/cancel also reverts the auto-generated next instance,
          // but only while it is still an untouched open row.
          for (const id of spawnedIds) {
            const spawned = ctx.get().tasks.find((task) => task.id === id)
            if (spawned && spawned.status === "open" && spawned.updatedAt === spawned.createdAt) {
              await tx.deleteTask(id)
            }
          }
          for (const id of createdTaskIds) await tx.deleteTask(id)
          for (const id of createdProjectIds) await tx.deleteProject(id)
          for (const id of createdHeadingIds) await tx.deleteHeading(id)
          if (entry.sortOrders) await tx.putSortOrders(nextSortOrders)
        })
      } catch {
        ctx.notify({ type: "error", message: "撤销保存失败，请重试" })
        return
      }
      // Undoing a completion (before or after its 2s linger) restores the open row.
      for (const task of entryTasks) clearCompletionGhost(ctx, task.id)
      for (const task of entryTasks) ctx.coordinator.markTaskPersisted(task)
      for (const project of entryProjects) ctx.coordinator.markProjectPersisted(project)
      for (const area of entryAreas) ctx.coordinator.markAreaPersisted(area)
      if (entry.sortOrders) ctx.coordinator.markSortOrdersPersisted(nextSortOrders)

      const current = ctx.get()
      const visible = entryTasks.every((task) =>
        isTaskVisibleInView(task, current.view, current.today),
      )
      const mergedProjects = mergeById(current.projects, entryProjects)
      const mergedHeadings = mergeById(current.headings, entryHeadings)
      const mergedAreas = mergeById(current.areas, entryAreas)
      const mergedTags = mergeById(current.tags, entryTags)
      // Spawned instances removed above (untouched open rows) also leave the state.
      const removedSpawned = new Set<string>()
      for (const id of spawnedIds) {
        const spawned = current.tasks.find((task) => task.id === id)
        if (spawned && spawned.status === "open" && spawned.updatedAt === spawned.createdAt) {
          removedSpawned.add(id)
        }
      }
      ctx.set({
        tasks: nextTasks.filter(
          (task) =>
            !removedSpawned.has(task.id) &&
            !(createdTaskIds.includes(task.id) && task.status === "open" && task.updatedAt === task.createdAt),
        ),
        projects: mergedProjects.filter((project) => !createdProjectIds.includes(project.id)),
        headings: mergedHeadings.filter((heading) => !createdHeadingIds.includes(heading.id)),
        areas: mergedAreas,
        tags: mergedTags,
        sortOrders: nextSortOrders,
        undoStack: current.undoStack.slice(0, -1),
        ...(current.editingId && !visible ? { editingId: null, editorError: null } : {}),
      })
      ctx.notify({ type: "info", message: "已撤销", description: entry.label, duration: 2500 })
    },
  }
}
