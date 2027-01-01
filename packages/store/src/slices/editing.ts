import { clone, isTaskVisibleInView, type Task, type View } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions, NewTaskOptions, NewTaskPlacement } from "../types"

export function clearDraftTimer(ctx: StoreContext): void {
  if (ctx.draftTimer.handle !== null) {
    ctx.deps.platform.clearTimeout(ctx.draftTimer.handle)
    ctx.draftTimer.handle = null
  }
}

export interface ApplyTaskUpdateOptions {
  undoLabel: string
  description?: string
  requireTitle?: boolean
  /** Skip the undo toast while keeping the undo record (e.g. silent completion). */
  silent?: boolean
}

/** Applies a discrete task update, queues the write, and only confirms with an undo toast after storage commits. */
export function applyTaskUpdate(
  ctx: StoreContext,
  id: string,
  patch: Partial<Task>,
  options: ApplyTaskUpdateOptions,
): boolean {
  const state = ctx.get()
  if (state.draft && state.draft.id === id) {
    if (!state.draft.title.trim()) {
      ctx.set({ editorError: "请先填写任务标题" })
      return false
    }
    if (!ctx.get().commitDraft()) return false
  }
  const task = ctx.get().tasks.find((item) => item.id === id)
  if (!task) return false
  if (options.requireTitle && !task.title.trim()) {
    ctx.set({ editorError: "请先填写任务标题" })
    return false
  }
  const before = clone(task)
  const updated: Task = { ...task, ...patch, updatedAt: ctx.deps.now() }
  ctx.set((current) => ({
    tasks: current.tasks.map((item) => (item.id === id ? updated : item)),
    undoStack: [
      ...current.undoStack.slice(-19),
      { label: options.undoLabel, tasks: [before] },
    ],
  }))
  const write = ctx.coordinator.saveTaskNow(id)
  const after = ctx.get()
  if (!isTaskVisibleInView(updated, after.view, after.today)) {
    if (after.editingId === id) ctx.set({ editingId: null, editorError: null })
    if (after.selectedId === id) ctx.set({ selectedId: null })
  }
  void write.then((ok) => {
    if (!ok || options.silent) return
    ctx.notify({
      type: "info",
      message: options.undoLabel,
      description: options.description ?? (updated.title.trim() || undefined),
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
}

export function createEditingActions(
  ctx: StoreContext,
): Pick<
  AppStoreActions,
  "openEditor" | "closeEditor" | "newTask" | "commitDraft" | "updateTask"
> {
  /**
   * A draft dropped between two rows (mobile "+" drag) keeps its place once it becomes a
   * task: the group's visible order, which already contains the draft id at that spot,
   * becomes the saved sort order. Without it the new task would fall to the list end.
   */
  const placeCommittedDraft = (taskId: string, placement: NewTaskPlacement | null) => {
    if (!placement) return
    const order = ctx.get().visibleOrderMap[placement.groupKey]
    if (!order?.includes(taskId)) return
    ctx.get().reorderGroup(placement.groupKey, order, { recordUndo: false })
  }

  const commitDraftInternal = (): boolean => {
    clearDraftTimer(ctx)
    const state = ctx.get()
    const draft = state.draft
    if (!draft) return true
    if (!draft.title.trim()) return false
    const task: Task = { ...draft, updatedAt: ctx.deps.now() }
    ctx.set({
      tasks: [...state.tasks, task],
      draft: null,
      draftPlacement: null,
      editingId: task.id,
      selectedId: task.id,
    })
    placeCommittedDraft(task.id, state.draftPlacement)
    void ctx.coordinator.saveTaskNow(task.id)
    return true
  }

  const closeEditorInternal = (): boolean => {
    const state = ctx.get()
    const id = state.editingId
    if (!id) return true
    clearDraftTimer(ctx)

    if (state.draft && state.draft.id === id) {
      const draft = state.draft
      if (!draft.title.trim()) {
        const hasContent =
          draft.notes.trim().length > 0 ||
          draft.tagIds.length > 0 ||
          draft.checklist.some((item) => item.text.trim().length > 0)
        if (!hasContent) {
          ctx.set({ draft: null, draftPlacement: null, editingId: null, editorError: null })
          return true
        }
        ctx.set({ editorError: "请先填写任务标题" })
        return false
      }
      const task: Task = { ...draft, updatedAt: ctx.deps.now() }
      ctx.set({
        tasks: [...state.tasks, task],
        draft: null,
        draftPlacement: null,
        editingId: id,
        selectedId: id,
      })
      placeCommittedDraft(id, state.draftPlacement)
      void ctx.coordinator.saveTaskNow(id)
    }

    const task = ctx.get().tasks.find((item) => item.id === id)
    if (!task) {
      ctx.set({ editingId: null, editorError: null })
      return true
    }
    if (!task.title.trim()) {
      ctx.set({ editorError: "请先填写任务标题" })
      return false
    }

    const patch: Partial<Task> = {}
    const trimmedTitle = task.title.trim()
    if (trimmedTitle !== task.title) patch.title = trimmedTitle
    const cleanedChecklist = task.checklist.filter((item) => item.text.trim().length > 0)
    if (cleanedChecklist.length !== task.checklist.length) patch.checklist = cleanedChecklist
    if (patch.title !== undefined || patch.checklist !== undefined) {
      const latest = { ...task, ...patch, updatedAt: ctx.deps.now() }
      ctx.set({
        tasks: ctx.get().tasks.map((item) => (item.id === id ? latest : item)),
      })
    }
    void ctx.coordinator.saveTaskNow(id)
    ctx.set({ editingId: null, editorError: null })
    return true
  }

  return {
    openEditor: (id) => {
      const state = ctx.get()
      if (state.editingId === id) return true
      const task = state.tasks.find((item) => item.id === id)
      if (!task || task.status !== "open") return false
      if (!state.closeEditor()) return false
      ctx.set({ editingId: id, selectedId: id, editorError: null })
      return true
    },

    closeEditor: () => closeEditorInternal(),

    newTask: (options: NewTaskOptions = {}) => {
      if (!ctx.get().closeEditor()) return false
      const state = ctx.get()
      const today = state.today
      let projectId: string | null = options.projectId ?? null
      let headingId: string | null = options.headingId ?? null
      let plannedDate: string | null = null
      let evening = false
      let someday = false
      let organized = false

      const view: View = state.view
      let areaId: string | null = options.areaId ?? null
      if (options.inbox) {
        // Inbox corner target (Things: drop the "+" on Inbox from any list): unorganized
        // and container-less whatever the current view is.
        projectId = headingId = areaId = null
      } else {
        switch (view.type) {
          case "today":
            plannedDate = today
            evening = !!options.evening
            organized = true
            break
          case "someday":
            someday = true
            organized = true
            break
          case "anytime":
            if (options.projectId !== undefined) projectId = options.projectId
            organized = true
            break
          case "project":
            projectId = view.projectId
            headingId = options.headingId ?? null
            organized = true
            break
          case "area":
            areaId = view.areaId
            organized = true
            break
          case "tag":
            break
          case "inbox":
            break
          case "upcoming":
          case "logbook":
          case "trash":
            return false
        }
      }

      const maxOrder = state.tasks.reduce((max, task) => Math.max(max, task.order), 0)
      const now = ctx.deps.now()
      const draft: Task = {
        id: ctx.deps.newId(),
        title: options.title ?? "",
        notes: "",
        checklist: [],
        tagIds: [],
        projectId,
        areaId,
        headingId,
        repeatRule: null,
        repeatOriginId: null,
        spawnedFromId: null,
        reminder: null,
        plannedDate,
        deadlineDate: null,
        evening,
        someday,
        organized,
        status: "open",
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        canceledAt: null,
        deletedAt: null,
        previousStatus: null,
        order: maxOrder + 1,
      }
      // The draft is the one highlighted row from now on: drop the previous active row
      // (主人裁定 2027-01-01, "+" after a single click must not leave two highlights).
      ctx.set({
        draft,
        draftPlacement: options.placement ?? null,
        editingId: draft.id,
        selectedId: draft.id,
        activeTaskId: null,
        editorError: null,
      })
      return true
    },

    commitDraft: () => commitDraftInternal(),

    updateTask: (id, patch, options) => {
      const state = ctx.get()
      if (state.draft && state.draft.id === id) {
        const draft: Task = { ...state.draft, ...patch, updatedAt: ctx.deps.now() }
        ctx.set({
          draft,
          ...(patch.title !== undefined && patch.title.trim() ? { editorError: null } : {}),
        })
        if (patch.title !== undefined) {
          clearDraftTimer(ctx)
          if (draft.title.trim()) {
            ctx.draftTimer.handle = ctx.deps.platform.scheduleTimeout(() => {
              ctx.draftTimer.handle = null
              const current = ctx.get()
              if (current.draft && current.draft.id === id && current.draft.title.trim()) {
                current.commitDraft()
              }
            }, ctx.deps.draftCommitDelayMs)
          }
        }
        return draft
      }
      const task = state.tasks.find((item) => item.id === id)
      if (!task) return null
      const updated: Task = { ...task, ...patch, updatedAt: ctx.deps.now() }
      const clearedTitle = patch.title !== undefined && patch.title.trim() === ""
      ctx.set({
        tasks: state.tasks.map((item) => (item.id === id ? updated : item)),
        ...(patch.title !== undefined && patch.title.trim() ? { editorError: null } : {}),
      })
      if (clearedTitle) {
        // Keep the last saved non-empty title in storage; the in-memory row can stay empty
        // until the user restores or types a title.
        ctx.coordinator.cancelTaskTimers([id])
        if (task.title.trim()) void ctx.coordinator.saveTaskSnapshot(task)
      } else if (options?.immediate) {
        void ctx.coordinator.saveTaskNow(id)
      } else {
        ctx.coordinator.saveTaskSoon(id)
      }
      return updated
    },
  }
}

