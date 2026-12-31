import {
  addDaysKey,
  clone,
  createExternalTask,
  dateText,
  isValidTaskRow,
  timestampToKey,
  type ChecklistItem,
  type SortOrders,
  type Task,
} from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions, PlannedChoice } from "../types"
import { applyTaskUpdate } from "./editing"
import { removeUntouchedSpawned, spawnNextInstance } from "./repeat"

/**
 * Things 3 fade-out: a freshly completed row keeps its seat for ~2s (registerCompletionGhost),
 * then a platform timer drops it. Undo of the completion clears the ghost early.
 */
export function registerCompletionGhost(ctx: StoreContext, id: string): void {
  clearCompletionGhost(ctx, id)
  const handle = ctx.deps.platform.scheduleTimeout(() => clearCompletionGhost(ctx, id), 2000)
  ctx.ghostTimers.set(id, handle)
  ctx.set((current) => ({
    completionGhosts: { ...current.completionGhosts, [id]: true },
  }))
}

export function clearCompletionGhost(ctx: StoreContext, id: string): void {
  const handle = ctx.ghostTimers.get(id)
  if (handle !== undefined) {
    ctx.deps.platform.clearTimeout(handle)
    ctx.ghostTimers.delete(id)
  }
  if (ctx.get().completionGhosts[id] === undefined) return
  ctx.set((current) => {
    if (current.completionGhosts[id] === undefined) return current
    const ghosts = { ...current.completionGhosts }
    delete ghosts[id]
    return { completionGhosts: ghosts }
  })
}

function findTaskOrDraft(ctx: StoreContext, id: string): Task | null {
  const state = ctx.get()
  return (
    state.tasks.find((task) => task.id === id) ??
    (state.draft?.id === id ? state.draft : null)
  )
}

export function createTaskActions(
  ctx: StoreContext,
): Pick<
  AppStoreActions,
  | "completeTask"
  | "cancelTask"
  | "deleteTask"
  | "restoreTask"
  | "importExternalTasks"
  | "createExternalTask"
  | "permanentDeleteTask"
  | "emptyTrash"
  | "scheduleTask"
  | "setDeadline"
  | "moveTask"
  | "moveTaskToArea"
  | "setTaskHeading"
  | "setTaskOwnTag"
  | "createTagAndSet"
  | "addChecklistItem"
  | "updateChecklistItem"
  | "removeChecklistItem"
  | "reorderGroup"
> {
  const saveSortOrdersOrRevert = (next: SortOrders, previous: SortOrders | null) => {
    void ctx.coordinator.saveSortOrders(next).then((ok) => {
      if (ok) return
      const current = ctx.get().sortOrders
      if (previous && current === next) ctx.set({ sortOrders: previous })
      ctx.notify({
        type: "error",
        message: "排序保存失败，请重试",
        action: {
          label: "重试",
          run: () => saveSortOrdersOrRevert(ctx.get().sortOrders, null),
        },
      })
    })
  }

  return {
    completeTask: (id) => {
      const target = findTaskOrDraft(ctx, id)
      if (!target || target.status !== "open") return
      const completedAt = ctx.deps.now()
      applyTaskUpdate(
        ctx,
        id,
        // Ending an occurrence stops its reminder and spawns the next one (R05).
        {
          status: "completed",
          completedAt,
          previousStatus: null,
          reminder: null,
        },
        {
          undoLabel: "已完成",
          description: target.title.trim() || undefined,
          requireTitle: true,
          // Requirement: completion is silent; undo stays available via ⌘Z / menu.
          silent: true,
        },
      )
      registerCompletionGhost(ctx, id)
      const ended = ctx.get().tasks.find((item) => item.id === id)
      if (ended) {
        void spawnNextInstance(ctx, ended, timestampToKey(completedAt)).then(() => {
          void ctx.get().syncReminders()
        })
      }
    },

    cancelTask: (id) => {
      const target = findTaskOrDraft(ctx, id)
      if (!target || target.status !== "open") return
      const canceledAt = ctx.deps.now()
      applyTaskUpdate(
        ctx,
        id,
        { status: "canceled", canceledAt, previousStatus: null, reminder: null },
        { undoLabel: "已取消", description: target.title.trim() || undefined, requireTitle: true },
      )
      const ended = ctx.get().tasks.find((item) => item.id === id)
      if (ended) {
        void spawnNextInstance(ctx, ended, timestampToKey(canceledAt)).then(() => {
          void ctx.get().syncReminders()
        })
      }
    },

    deleteTask: (id) => {
      const target = findTaskOrDraft(ctx, id)
      if (!target || target.status === "deleted") return
      applyTaskUpdate(
        ctx,
        id,
        {
          status: "deleted",
          deletedAt: ctx.deps.now(),
          previousStatus: target.status,
          reminder: null,
        },
        {
          undoLabel: "已移到废纸篓",
          description: target.title.trim() || undefined,
          requireTitle: true,
        },
      )
    },

    restoreTask: (id, options) => {
      const task = ctx.get().tasks.find((item) => item.id === id)
      if (!task || task.status === "open") return
      clearCompletionGhost(ctx, id)
      const wasDeleted = task.status === "deleted"
      const nextStatus = wasDeleted ? (task.previousStatus ?? "open") : "open"
      const patch: Partial<Task> = wasDeleted
        ? { status: nextStatus, deletedAt: null, previousStatus: null }
        : { status: "open", completedAt: null, canceledAt: null, reminder: task.reminder }
      if (wasDeleted && nextStatus === "open") {
        patch.completedAt = null
        patch.canceledAt = null
      }
      // Reopening a repeating task reverses the completion: drop the spawned next
      // instance while it is still untouched (R05; PRD requires undo/reopen cleanup).
      const spawnedCleanup = task.repeatRule
        ? removeUntouchedSpawned(ctx, [task.id])
        : Promise.resolve()
      applyTaskUpdate(ctx, id, patch, {
        undoLabel: wasDeleted ? "已恢复" : "已重新打开",
        description: task.title.trim() || undefined,
        silent: options?.silent,
      })
      void spawnedCleanup.then(() => {
        void ctx.get().syncReminders()
      })
    },

    importExternalTasks: (external) => {
      // Rows written by the Quick Entry window through the same SQLite bridge. Only
      // structurally valid open rows are merged; anything else is ignored (the QE
      // window surfaces its own errors).
      const valid = external.filter((task) => isValidTaskRow(task))
      if (valid.length === 0) return
      const byId = new Map(valid.map((task) => [task.id, clone(task)] as const))
      ctx.set((current) => {
        const tasks = current.tasks.map((task) => byId.get(task.id) ?? task)
        for (const [id, task] of byId) {
          if (!tasks.some((existing) => existing.id === id)) tasks.push(task)
        }
        return { tasks }
      })
      for (const task of byId.values()) ctx.coordinator.markTaskPersisted(task)
      void ctx.get().syncReminders()
    },

    createExternalTask: (input) => {
      // External entry (deep link add / future integrations): a plain Inbox row unless
      // a planned date was provided. Persists through the coordinator like any task and
      // keeps a normal undo entry, but never opens the editor.
      const title = input.title.trim()
      if (title.length === 0) return false
      const state = ctx.get()
      const now = ctx.deps.now()
      const maxOrder = state.tasks.reduce((max, task) => Math.max(max, task.order), 0)
      const task = createExternalTask(
        {
          title,
          notes: input.notes ?? "",
          plannedDate: input.plannedDate ?? null,
          evening: input.evening ?? false,
        },
        { id: ctx.deps.newId(), now: () => now, order: maxOrder + 1 },
      )
      if (!task) return false
      ctx.set((current) => ({
        tasks: [...current.tasks, task],
        undoStack: [...current.undoStack.slice(-19), { label: "已添加", tasks: [clone(task)] }],
      }))
      void ctx.coordinator.saveTaskNow(task.id).then((ok) => {
        if (!ok) return
        ctx.notify({
          type: "info",
          message: "已添加",
          description: task.title,
          duration: 5500,
          action: { label: "撤销", run: () => void ctx.get().undoLast() },
        })
      })
      return true
    },

    permanentDeleteTask: async (id) => {
      const task = ctx.get().tasks.find((item) => item.id === id)
      if (!task) return
      try {
        await ctx.coordinator.deleteTasksForever([id])
      } catch {
        ctx.notify({ type: "error", message: "永久删除失败，请重试" })
        return
      }
      ctx.set((state) => ({
        tasks: state.tasks.filter((item) => item.id !== id),
        editingId: state.editingId === id ? null : state.editingId,
        selectedId: state.selectedId === id ? null : state.selectedId,
        draft: state.draft?.id === id ? null : state.draft,
        draftPlacement: state.draft?.id === id ? null : state.draftPlacement,
      }))
      ctx.notify({ type: "success", message: "已永久删除" })
    },

    emptyTrash: async () => {
      const ids = ctx
        .get()
        .tasks.filter((task) => task.status === "deleted")
        .map((task) => task.id)
      if (ids.length === 0) return
      try {
        await ctx.coordinator.deleteTasksForever(ids)
      } catch {
        ctx.notify({ type: "error", message: "清空废纸篓失败，请重试" })
        return
      }
      ctx.set((state) => ({
        tasks: state.tasks.filter((task) => !ids.includes(task.id)),
        editingId: state.editingId && ids.includes(state.editingId) ? null : state.editingId,
        selectedId: state.selectedId && ids.includes(state.selectedId) ? null : state.selectedId,
      }))
      ctx.notify({ type: "success", message: "已清空废纸篓" })
    },

    scheduleTask: (id, choice: PlannedChoice, date) => {
      const today = ctx.get().today
      let patch: Partial<Task>
      let label: string
      switch (choice) {
        case "today":
          patch = { plannedDate: today, evening: false, someday: false, organized: true }
          label = "已安排到今天"
          break
        case "tonight":
          patch = { plannedDate: today, evening: true, someday: false, organized: true }
          label = "已安排到今晚"
          break
        case "tomorrow":
          patch = {
            plannedDate: addDaysKey(today, 1),
            evening: false,
            someday: false,
            organized: true,
          }
          label = "已安排到明天"
          break
        case "someday":
          patch = { plannedDate: null, evening: false, someday: true, organized: true }
          label = "已移到某天"
          break
        case "anytime":
          patch = { plannedDate: null, evening: false, someday: false, organized: true }
          label = "已设为随时"
          break
        case "date":
          if (!date) return false
          patch = { plannedDate: date, evening: false, someday: false, organized: true }
          label = `已安排到${dateText(date, today)}`
          break
      }
      return applyTaskUpdate(ctx, id, patch, { undoLabel: label, requireTitle: true })
    },

    setDeadline: (id, date) => {
      const today = ctx.get().today
      const label = date ? `截止日期已设为${dateText(date, today)}` : "已清除截止日期"
      // 截止日期不改变收件箱归属（主人裁定 2026-12-31）：不动 organized。
      return applyTaskUpdate(ctx, id, { deadlineDate: date }, { undoLabel: label, requireTitle: true })
    },

    moveTask: (id, projectId) => {
      const project = projectId ? ctx.get().projects.find((item) => item.id === projectId) : null
      const label = projectId ? `已移动到${project?.name.trim() || "新建项目"}` : "已移出项目"
      // A task lives in exactly one container: entering a project clears the area link.
      return applyTaskUpdate(
        ctx,
        id,
        { projectId, areaId: null, headingId: null, organized: true },
        { undoLabel: label, requireTitle: true },
      )
    },

    moveTaskToArea: (id, areaId) => {
      const area = areaId ? ctx.get().areas.find((item) => item.id === areaId) : null
      const label = areaId ? `已移动到${area?.name.trim() || "领域"}` : "已移出领域"
      // Entering an area clears project/heading; both null means uncategorized.
      return applyTaskUpdate(
        ctx,
        id,
        { areaId, projectId: null, headingId: null, organized: areaId !== null },
        { undoLabel: label, requireTitle: true },
      )
    },

    setTaskHeading: (id, headingId) => {
      const heading = headingId ? ctx.get().headings.find((item) => item.id === headingId) : null
      const label = headingId ? `已分组到${heading?.name ?? "分组"}` : "已移出分组"
      return applyTaskUpdate(ctx, id, { headingId }, { undoLabel: label, requireTitle: true })
    },

    // Editor tag picker is single-select (owner decision): one own tag max, clicking
    // the current one clears. Inherited project/area tags are display-only.
    setTaskOwnTag: (id, tagId) => {
      const target = findTaskOrDraft(ctx, id)
      if (!target) return
      const tagIds = tagId ? [tagId] : []
      const same =
        target.tagIds.length === tagIds.length && target.tagIds.every((t, index) => t === tagIds[index])
      if (same) return
      ctx.get().updateTask(id, { tagIds }, { immediate: true })
    },

    createTagAndSet: async (id, name) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const state = ctx.get()
      const existing = state.tags.find((tag) => tag.name === trimmed)
      let tag = existing
      if (!tag) {
        const created = { id: ctx.deps.newId(), name: trimmed }
        try {
          await ctx.deps.storage.transaction((tx) => tx.putTag(clone(created)))
        } catch {
          ctx.notify({ type: "error", message: "保存标签失败，请重试" })
          return
        }
        ctx.set((current) => ({ tags: [...current.tags, created] }))
        tag = created
      }
      const target = findTaskOrDraft(ctx, id)
      if (!target) return
      ctx.get().updateTask(id, { tagIds: [tag.id] }, { immediate: true })
    },

    addChecklistItem: (taskId, afterItemId) => {
      const item: ChecklistItem = { id: ctx.deps.newId(), text: "", done: false }
      const target = findTaskOrDraft(ctx, taskId)
      if (!target) return item.id
      const list = target.checklist
      const index = afterItemId ? list.findIndex((entry) => entry.id === afterItemId) : -1
      const checklist =
        index >= 0 ? [...list.slice(0, index + 1), item, ...list.slice(index + 1)] : [...list, item]
      ctx.get().updateTask(taskId, { checklist }, { immediate: true })
      return item.id
    },

    updateChecklistItem: (taskId, itemId, patch) => {
      const target = findTaskOrDraft(ctx, taskId)
      if (!target) return
      const checklist = target.checklist.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      )
      ctx.get().updateTask(taskId, { checklist }, { immediate: true })
    },

    removeChecklistItem: (taskId, itemId) => {
      const target = findTaskOrDraft(ctx, taskId)
      if (!target) return
      const checklist = target.checklist.filter((item) => item.id !== itemId)
      ctx.get().updateTask(taskId, { checklist }, { immediate: true })
    },

    reorderGroup: (key, ids, options) => {
      const state = ctx.get()
      const previous = state.sortOrders[key] ?? []
      const rest = previous.filter((id) => !ids.includes(id))
      const order = [...ids, ...rest]
      const changed =
        previous.length !== order.length || previous.some((id, index) => id !== order[index])
      const nextOrders: SortOrders = { ...state.sortOrders, [key]: order }
      ctx.set((current) => ({
        sortOrders: nextOrders,
        // One ⌘Z reverts a drag reorder (Things 3: undo restores the pre-drag order).
        // Placing a freshly created task keeps the order out of the undo stack: undoing
        // it would only shove the new row to the list end.
        undoStack:
          changed && options?.recordUndo !== false
            ? [
                ...current.undoStack.slice(-19),
                { label: "已调整顺序", tasks: [], sortOrders: { [key]: previous } },
              ]
            : current.undoStack,
      }))
      saveSortOrdersOrRevert(nextOrders, state.sortOrders)
    },
  }
}
