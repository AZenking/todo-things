import { clone, isTaskVisibleInView } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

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

      // Pending writes for these entities must settle before the undo snapshot is committed,
      // otherwise an older queued write could overwrite the restored values.
      ctx.coordinator.cancelTaskTimers(entryTasks.map((task) => task.id))
      await ctx.coordinator.waitForIdle()

      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.putTasks(entryTasks)
          if (entry.sortOrders) await tx.putSortOrders(nextSortOrders)
        })
      } catch {
        ctx.notify({ type: "error", message: "撤销保存失败，请重试" })
        return
      }
      for (const task of entryTasks) ctx.coordinator.markTaskPersisted(task)
      if (entry.sortOrders) ctx.coordinator.markSortOrdersPersisted(nextSortOrders)

      const current = ctx.get()
      const visible = entryTasks.every((task) =>
        isTaskVisibleInView(task, current.view, current.today),
      )
      ctx.set({
        tasks: nextTasks,
        sortOrders: nextSortOrders,
        undoStack: current.undoStack.slice(0, -1),
        ...(current.editingId && !visible ? { editingId: null, editorError: null } : {}),
      })
      ctx.notify({ type: "info", message: "已撤销", description: entry.label, duration: 2500 })
    },
  }
}
