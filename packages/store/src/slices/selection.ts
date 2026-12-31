import {
  addDaysKey,
  batchPatchFor,
  clone,
  dateText,
  duplicateTask,
  findSpawnedInstance,
  makeSpawnedTask,
  nextOccurrenceForTask,
  planTaskToProject,
  timestampToKey,
  type Task,
} from "@todo-things/core"
import { registerCompletionGhost } from "./tasks"
import type { StoreContext } from "../context"
import type { AppStoreActions, PlannedChoice, UiPrefs } from "../types"

const SCHEDULE_BASE: Record<Exclude<PlannedChoice, "date">, Partial<Task>> = {
  today: { evening: false, someday: false, organized: true },
  tonight: { evening: true, someday: false, organized: true },
  tomorrow: { evening: false, someday: false, organized: true },
  someday: { plannedDate: null, evening: false, someday: true, organized: true },
  anytime: { plannedDate: null, evening: false, someday: false, organized: true },
}

/**
 * Multi-selection and batch operations (PRD R04). Batch writes go through the
 * SaveCoordinator like every other write: first as one transaction, falling back to
 * per-item writes so one bad row cannot fail the whole batch — failed ids stay
 * selected and the retry notice reprocesses only those. Snapshots feed a single undo
 * entry, so one ⌘Z reverts the whole batch.
 */
export function createSelectionActions(
  ctx: StoreContext,
): Pick<
  AppStoreActions,
  | "updateVisibleOrder"
  | "rowClickSelect"
  | "swipeSelect"
  | "setMultiSelect"
  | "selectAllVisible"
  | "clearSelection"
  | "setActiveTask"
  | "batchComplete"
  | "batchCancel"
  | "batchDelete"
  | "batchMove"
  | "batchSchedule"
  | "batchAddTag"
  | "duplicateTasks"
  | "copySelected"
  | "pasteClipboard"
  | "convertTaskToProject"
  | "reorderChecklist"
  | "setUiPrefs"
  | "pushRecentSearch"
> {
  const selectedOpenTasks = (): Task[] => {
    const state = ctx.get()
    return state.selection
      .map((id) => state.tasks.find((task) => task.id === id))
      .filter((task): task is Task => !!task && task.status === "open")
  }

  /** One spawned instance per ended repeating task, guarded for idempotency (A08). */
  const spawnedForEnded = (ended: Task[]): Task[] => {
    const today = ctx.get().today
    const now = ctx.deps.now()
    const completedDateKey = timestampToKey(now)
    const spawned: Task[] = []
    for (const task of ended) {
      if (!task.repeatRule || !task.repeatOriginId) continue
      const plannedDate = nextOccurrenceForTask(task.repeatRule, task, completedDateKey, today)
      if (!plannedDate) continue
      if (findSpawnedInstance(ctx.get().tasks, task.repeatOriginId, plannedDate, task.id)) continue
      spawned.push(
        makeSpawnedTask(task, plannedDate, { id: ctx.deps.newId(), originId: task.repeatOriginId }, now),
      )
    }
    return spawned
  }

  const notifyBatchSuccess = (label: string, snapshots: Task[]) => {
    ctx.notify({
      type: "info",
      message: label,
      description: snapshots.length > 1 ? `${snapshots.length} 项` : (snapshots[0]?.title.trim() || undefined),
      duration: 5500,
      action: { label: "撤销", run: () => void ctx.get().undoLast() },
    })
    void ctx.get().syncReminders()
  }

  /**
   * Applies per-task patches with one undo entry. Storage write: one transaction for
   * the whole batch; on failure, per-item transactions isolate the broken rows. The
   * failed ids stay selected so 重试 only reprocesses them (PRD R04).
   */
  const applyBatch = (
    patches: Map<string, Partial<Task>>,
    undoLabel: string,
    spawned: Task[] = [],
    options: { ghost?: boolean; silentToast?: boolean } = {},
  ): boolean => {
    if (patches.size === 0) return false
    const state = ctx.get()
    const snapshots: Task[] = []
    const updatedById = new Map<string, Task>()
    const nextTasks = state.tasks.map((task) => {
      const patch = patches.get(task.id)
      if (!patch) return task
      const updated = { ...task, ...patch, updatedAt: ctx.deps.now() }
      snapshots.push(clone(task))
      updatedById.set(task.id, updated)
      return updated
    })

    ctx.set((current) => ({
      tasks: nextTasks,
      undoStack: [
        ...current.undoStack.slice(-19),
        { label: undoLabel, tasks: snapshots, spawned: spawned.length > 0 ? spawned : undefined },
      ],
    }))

    const writeAll = async (): Promise<string[]> => {
      try {
        await ctx.deps.storage.transaction(async (tx) => {
          for (const [, task] of updatedById) await tx.putTask(clone(task))
          for (const instance of spawned) await tx.putTask(clone(instance))
        })
        return []
      } catch {
        const failed: string[] = []
        for (const [id] of patches) {
          const task = updatedById.get(id)
          if (!task) continue
          try {
            await ctx.deps.storage.transaction(async (tx) => {
              await tx.putTask(clone(task))
            })
          } catch {
            failed.push(id)
          }
        }
        if (failed.length === 0 && spawned.length > 0) {
          // Task rows landed but the spawn tx failed: retry spawns per row.
          for (const instance of spawned) {
            try {
              await ctx.deps.storage.transaction((tx) => void tx.putTask(clone(instance)))
            } catch {
              ctx.notify({ type: "error", message: "生成下一重复实例失败，请重试" })
            }
          }
        }
        return failed
      }
    }

    void writeAll().then((failedIds) => {
      if (failedIds.length === 0) {
        ctx.set((current) => ({
          // Success clears the batch selection.
          selection: current.selection.filter((id) => !patches.has(id)),
        }))
        if (options.ghost) {
          for (const id of patches.keys()) registerCompletionGhost(ctx, id)
        }
        if (!options.silentToast) notifyBatchSuccess(undoLabel, snapshots)
        else void ctx.get().syncReminders()
        return
      }
      // Revert the in-memory rows that failed so state matches storage.
      const reverted = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot] as const))
      ctx.set((current) => ({
        tasks: current.tasks.map((task) => reverted.get(task.id) ?? task),
        selection: failedIds,
      }))
      ctx.notify({
        type: "error",
        message: `${undoLabel}失败 ${failedIds.length} 项，已保留选中`,
        action: {
          label: "重试",
          run: () => {
            const retry = new Map<string, Partial<Task>>()
            const current = ctx.get()
            for (const id of failedIds) {
              const task = current.tasks.find((candidate) => candidate.id === id)
              const patch = patches.get(id)
              if (task && patch) retry.set(id, patch)
            }
            applyBatch(retry, undoLabel, [], options)
          },
        },
      })
    })
    return true
  }

  const flattenVisible = (map: Record<string, string[]>): string[] => Object.values(map).flat()

  return {
    updateVisibleOrder: (groupKey, ids) => {
      const state = ctx.get()
      const previous = state.visibleOrderMap[groupKey] ?? []
      const same = previous.length === ids.length && previous.every((id, index) => ids[index] === id)
      if (same) return
      const nextMap = { ...state.visibleOrderMap }
      if (ids.length === 0) delete nextMap[groupKey]
      else nextMap[groupKey] = ids
      const visibleOrder = flattenVisible(nextMap)
      const visible = new Set(visibleOrder)
      ctx.set({
        visibleOrderMap: nextMap,
        visibleOrder,
        selection: state.selection.filter((id) => visible.has(id)),
        selectionAnchorId:
          state.selectionAnchorId && visible.has(state.selectionAnchorId) ? state.selectionAnchorId : null,
      })
    },

    rowClickSelect: (id, modifiers) => {
      const state = ctx.get()
      // Shift-range takes priority: it extends from the anchor even in multi-select.
      if (modifiers.shift) {
        const order = state.visibleOrder
        const anchorIndex = state.selectionAnchorId ? order.indexOf(state.selectionAnchorId) : -1
        const targetIndex = order.indexOf(id)
        if (anchorIndex >= 0 && targetIndex >= 0) {
          const [start, end] = anchorIndex < targetIndex ? [anchorIndex, targetIndex] : [targetIndex, anchorIndex]
          const range = order.slice(start, end + 1).filter((item) => !state.selection.includes(item))
          ctx.set({ selection: [...state.selection, ...range], selectionAnchorId: id })
          return
        }
        ctx.set({ selection: [id], selectionAnchorId: id })
        return
      }
      if (modifiers.meta || state.multiSelect) {
        const selection = state.selection.includes(id)
          ? state.selection.filter((item) => item !== id)
          : [...state.selection, id]
        ctx.set({
          selection,
          selectionAnchorId: id,
          multiSelect: state.multiSelect || selection.length > 0,
        })
        return
      }
      // Plain click on a row selects it as the single/anchor selection (the row's own
      // click handler still opens the editor; the store keeps the selection coherent).
      ctx.set({ selection: [id], selectionAnchorId: id, multiSelect: false })
    },

    swipeSelect: (id) => {
      const state = ctx.get()
      if (!state.multiSelect) {
        ctx.set({ selection: [id], selectionAnchorId: id, multiSelect: true })
        return
      }
      if (state.selection.includes(id)) return
      ctx.set({ selection: [...state.selection, id], selectionAnchorId: id })
    },

    setMultiSelect: (on) => {
      ctx.set(on ? { multiSelect: true } : { multiSelect: false, selection: [], selectionAnchorId: null })
    },

    selectAllVisible: () => {
      const ids = ctx.get().visibleOrder
      if (ids.length === 0) return
      ctx.set({ selection: ids, selectionAnchorId: ids[0], multiSelect: true })
    },

    clearSelection: () => {
      const state = ctx.get()
      if (state.selection.length === 0 && !state.multiSelect) return
      ctx.set({ selection: [], selectionAnchorId: null, multiSelect: false })
    },

    setActiveTask: (id) => {
      if (ctx.get().activeTaskId === id) return
      ctx.set({ activeTaskId: id })
    },

    batchComplete: () => {
      const tasks = selectedOpenTasks()
      const at = ctx.deps.now()
      const patches = new Map<string, Partial<Task>>()
      const ended: Task[] = []
      for (const task of tasks) {
        const patch = batchPatchFor(task, { kind: "complete", at })
        if (patch) {
          patches.set(task.id, patch)
          ended.push({ ...task, ...patch })
        }
      }
      return applyBatch(patches, "已完成所选任务", spawnedForEnded(ended), {
        ghost: true,
        // Completion is silent (requirement); undo stays on the stack.
        silentToast: true,
      })
    },

    batchCancel: () => {
      const tasks = selectedOpenTasks()
      const at = ctx.deps.now()
      const patches = new Map<string, Partial<Task>>()
      const ended: Task[] = []
      for (const task of tasks) {
        const patch = batchPatchFor(task, { kind: "cancel", at })
        if (patch) {
          patches.set(task.id, patch)
          ended.push({ ...task, ...patch })
        }
      }
      return applyBatch(patches, "已取消所选任务", spawnedForEnded(ended))
    },

    batchDelete: () => {
      const tasks = selectedOpenTasks()
      const at = ctx.deps.now()
      const patches = new Map<string, Partial<Task>>()
      for (const task of tasks) {
        const patch = batchPatchFor(task, { kind: "delete", at })
        if (patch) patches.set(task.id, patch)
      }
      if (patches.size === 0) return false
      if (patches.size >= 5) {
        // Destructive at scale: confirm first (INTERACTION §3 破坏性操作确认).
        ctx.get().requestConfirm({
          title: `将 ${patches.size} 个任务移到废纸篓？`,
          description: "移到废纸篓后可在废纸篓中恢复。",
          confirmLabel: "移到废纸篓",
          onConfirm: () => {
            applyBatch(patches, "已移到废纸篓")
          },
        })
        return true
      }
      return applyBatch(patches, "已移到废纸篓")
    },

    batchMove: (target, ids) => {
      const state = ctx.get()
      const targets = (ids ?? state.selection)
        .map((id) => state.tasks.find((task) => task.id === id))
        .filter((task): task is Task => !!task && task.status === "open")
      const project = target.projectId ? state.projects.find((item) => item.id === target.projectId) : null
      const area = target.areaId ? state.areas.find((item) => item.id === target.areaId) : null
      const heading = target.headingId ? state.headings.find((item) => item.id === target.headingId) : null
      const label = project
        ? `已移动到${project.name.trim() || "新建项目"}`
        : area
          ? `已移动到${area.name.trim() || "领域"}`
          : heading
            ? `已分组到${heading.name}`
            : "已移到未归类"
      const patches = new Map<string, Partial<Task>>()
      for (const task of targets) {
        const patch = batchPatchFor(task, {
          kind: "move",
          projectId: target.projectId,
          areaId: target.projectId ? null : target.areaId,
          headingId: target.projectId || target.areaId ? target.headingId : null,
          organized: !!(target.projectId || target.areaId) || task.organized,
        })
        if (patch) patches.set(task.id, patch)
      }
      return applyBatch(patches, label)
    },

    batchSchedule: (choice, date, ids) => {
      const today = ctx.get().today
      const base = SCHEDULE_BASE[choice as Exclude<PlannedChoice, "date">] ?? {}
      const template: Partial<Task> =
        choice === "date" && date
          ? { plannedDate: date, evening: false, someday: false, organized: true }
          : choice === "today" || choice === "tonight"
            ? { ...base, plannedDate: today }
            : choice === "tomorrow"
              ? { ...base, plannedDate: addDaysKey(today, 1) }
              : base
      const label =
        choice === "date" && date
          ? `已安排到${dateText(date, today)}`
          : choice === "today"
            ? "已安排到今天"
            : choice === "tonight"
              ? "已安排到今晚"
              : choice === "tomorrow"
                ? "已安排到明天"
                : choice === "someday"
                  ? "已移到某天"
                  : "已设为随时"
      const state = ctx.get()
      const targets = (ids ?? state.selection)
        .map((id) => state.tasks.find((task) => task.id === id))
        .filter((task): task is Task => !!task && task.status === "open")
      const patches = new Map<string, Partial<Task>>()
      for (const task of targets) {
        const patch = batchPatchFor(task, { kind: "schedule", patch: template })
        if (patch) patches.set(task.id, patch)
      }
      return applyBatch(patches, label)
    },

    batchAddTag: (tagId, ids) => {
      const tag = ctx.get().tags.find((item) => item.id === tagId)
      if (!tag) return false
      const state = ctx.get()
      const targets = (ids ?? state.selection)
        .map((id) => state.tasks.find((task) => task.id === id))
        .filter((task): task is Task => !!task && task.status === "open")
      const patches = new Map<string, Partial<Task>>()
      for (const task of targets) {
        const patch = batchPatchFor(task, { kind: "addTag", tagId })
        if (patch) patches.set(task.id, patch)
      }
      return applyBatch(patches, `已加标签「${tag.name}」`)
    },

    duplicateTasks: (ids) => {
      const state = ctx.get()
      const now = ctx.deps.now()
      const pairs: { original: Task; copy: Task }[] = []
      for (const id of ids) {
        const original = state.tasks.find((candidate) => candidate.id === id)
        if (!original) continue
        pairs.push({ original, copy: duplicateTask(original, { newId: ctx.deps.newId, now: () => now }) })
      }
      if (pairs.length === 0) return 0
      const writeAll = async () => {
        for (const { copy } of pairs) {
          await ctx.deps.storage.transaction(async (tx) => {
            await tx.putTask(clone(copy))
          })
        }
      }
      void writeAll()
        .then(() => {
          // Insert each copy directly after its original; other rows keep their order.
          const byOriginal = new Map(pairs.map(({ original, copy }) => [original.id, copy] as const))
          const nextTasks: Task[] = []
          for (const task of state.tasks) {
            nextTasks.push(task)
            const copy = byOriginal.get(task.id)
            if (copy) nextTasks.push(copy)
          }
          ctx.set((current) => ({
            tasks: nextTasks,
            undoStack: [
              ...current.undoStack.slice(-19),
              {
                label: "已创建副本",
                tasks: pairs.map(({ original }) => clone(original)),
                deleteTaskIds: pairs.map(({ copy }) => copy.id),
              },
            ],
            selection: pairs.map(({ copy }) => copy.id),
            selectionAnchorId: pairs[0]?.copy.id ?? null,
            clipboardTaskIds: [],
          }))
          ctx.notify({
            type: "info",
            message: `已创建 ${pairs.length} 个副本`,
            duration: 5500,
            action: { label: "撤销", run: () => void ctx.get().undoLast() },
          })
        })
        .catch(() => {
          ctx.notify({ type: "error", message: "创建副本失败，请重试" })
        })
      return pairs.length
    },

    copySelected: () => {
      const selection = ctx.get().selection
      if (selection.length === 0) return
      ctx.set({ clipboardTaskIds: [...selection] })
      ctx.notify({ type: "info", message: `已复制 ${selection.length} 个任务`, duration: 3000 })
    },

    pasteClipboard: (text) => {
      const state = ctx.get()
      if (state.clipboardTaskIds.length > 0) {
        ctx.get().duplicateTasks(state.clipboardTaskIds)
        return true
      }
      const firstLine = (text ?? "")
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.length > 0)
      if (!firstLine) return false
      // Text fallback: paste plain clipboard text as a new Inbox task.
      ctx.get().newTask({ title: firstLine })
      return true
    },

    convertTaskToProject: async (taskId) => {
      const state = ctx.get()
      const task = state.tasks.find((candidate) => candidate.id === taskId)
      if (!task || task.status !== "open") return false
      const plan = planTaskToProject(task, { newId: ctx.deps.newId, now: () => ctx.deps.now() })
      const original = clone(task)
      const converted: Task = {
        ...task,
        status: "deleted",
        deletedAt: ctx.deps.now(),
        previousStatus: "open",
        reminder: null,
        updatedAt: ctx.deps.now(),
      }
      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.putProject(clone(plan.project))
          for (const generated of plan.tasks) await tx.putTask(clone(generated))
          await tx.putTask(clone(converted))
        })
      } catch {
        ctx.notify({ type: "error", message: "转换失败，任务未改动，请重试" })
        return false
      }
      ctx.set((current) => ({
        projects: [...current.projects, plan.project],
        tasks: [...current.tasks.map((item) => (item.id === task.id ? converted : item)), ...plan.tasks],
        undoStack: [
          ...current.undoStack.slice(-19),
          {
            label: "已转换为项目",
            tasks: [original],
            deleteProjectIds: [plan.project.id],
            deleteTaskIds: plan.tasks.map((generated) => generated.id),
          },
        ],
        selection: [],
        editingId: current.editingId === task.id ? null : current.editingId,
        draft: current.draft?.id === task.id ? null : current.draft,
        draftPlacement: current.draft?.id === task.id ? null : current.draftPlacement,
      }))
      ctx.notify({
        type: "info",
        message: `已转换为项目「${plan.project.name}」`,
        description: `${plan.tasks.length} 个检查项已变为任务`,
        duration: 6500,
        action: { label: "撤销", run: () => void ctx.get().undoLast() },
      })
      return true
    },

    reorderChecklist: (taskId, itemIds) => {
      const target = ctx.get().tasks.find((candidate) => candidate.id === taskId)
      if (!target) return
      const byId = new Map(target.checklist.map((item) => [item.id, item] as const))
      const ordered = itemIds
        .map((id) => byId.get(id))
        .filter((item): item is NonNullable<typeof item> => !!item)
      if (ordered.length !== target.checklist.length) return
      ctx.get().updateTask(taskId, { checklist: ordered }, { immediate: true })
    },

    setUiPrefs: (patch) => {
      const next = { ...ctx.get().uiPrefs, ...patch }
      ctx.set({ uiPrefs: next })
      try {
        ctx.deps.platform.setSetting?.("todo-things-ui-prefs", JSON.stringify(next))
      } catch {
        // Prefs are cosmetic; a failed write never blocks the task workflow.
      }
    },

    pushRecentSearch: (query) => {
      const trimmed = query.trim()
      if (trimmed.length === 0) return
      ctx.set((current) => ({
        recentSearches: [trimmed, ...current.recentSearches.filter((item) => item !== trimmed)].slice(0, 6),
      }))
    },
  }
}

export type { UiPrefs }
