import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

export function createNavigationActions(
  ctx: StoreContext,
): Pick<
  AppStoreActions,
  | "navigate"
  | "toggleAnytimeExpanded"
  | "clearFocusProjectTitle"
  | "openMoveDialog"
  | "openConvertDialog"
  | "closeConvertDialog"
  | "openSettings"
  | "closeSettings"
  | "closeMoveDialog"
  | "openTagManager"
  | "closeTagManager"
  | "openHeadingDialog"
  | "closeHeadingDialog"
  | "openSearch"
  | "closeSearch"
  | "setMobileNavOpen"
  | "requestConfirm"
  | "closeConfirm"
  | "confirmResetSample"
  | "confirmPermanentDelete"
  | "confirmEmptyTrash"
> {
  return {
    navigate: (view) => {
      if (!ctx.get().closeEditor()) return false
      ctx.set({
        view,
        selectedId: null,
        editingId: null,
        editorError: null,
        mobileNavOpen: false,
        // Selection is scoped to a view: navigating clears it (PRD R04).
        // 活动任务同样只属于当前视图（主人裁定 2026-12-31）。
        activeTaskId: null,
        selection: [],
        selectionAnchorId: null,
        multiSelect: false,
        visibleOrder: [],
        visibleOrderMap: {},
        convertDialogTaskId: null,
      })
      return true
    },

    toggleAnytimeExpanded: (key) => {
      ctx.set((state) => ({
        expandedAnytime: { ...state.expandedAnytime, [key]: !state.expandedAnytime[key] },
      }))
    },

    clearFocusProjectTitle: () => ctx.set({ focusProjectTitleId: null }),

    openMoveDialog: (taskIds) =>
      ctx.set({ moveDialogTaskIds: Array.isArray(taskIds) ? taskIds : [taskIds] }),
    closeMoveDialog: () => ctx.set({ moveDialogTaskIds: [] }),
    openConvertDialog: (taskId) => ctx.set({ convertDialogTaskId: taskId }),
    closeConvertDialog: () => ctx.set({ convertDialogTaskId: null }),
    openSettings: () => ctx.set({ settingsOpen: true }),
    closeSettings: () => ctx.set({ settingsOpen: false }),
    openTagManager: () => ctx.set({ tagManagerOpen: true }),
    closeTagManager: () => ctx.set({ tagManagerOpen: false }),
    openHeadingDialog: (state) => ctx.set({ headingDialog: state }),
    closeHeadingDialog: () => ctx.set({ headingDialog: null }),
    openSearch: () => ctx.set({ searchOpen: true }),
    closeSearch: () => ctx.set({ searchOpen: false }),
    setMobileNavOpen: (open) => ctx.set({ mobileNavOpen: open }),
    requestConfirm: (config) => ctx.set({ confirmDialog: config }),
    closeConfirm: () => ctx.set({ confirmDialog: null }),

    confirmResetSample: () =>
      ctx.set({
        confirmDialog: {
          title: "重置示例数据？",
          description: "当前浏览器中的任务、项目、标签和排序将被清除，并恢复为初始示例数据。",
          confirmLabel: "确认重置",
          danger: true,
          onConfirm: () => {
            void ctx.get().resetSampleData()
          },
        },
      }),

    confirmPermanentDelete: (taskId) => {
      const task = ctx.get().tasks.find((item) => item.id === taskId)
      if (!task) return
      ctx.set({
        confirmDialog: {
          title: `永久删除“${task.title.trim() || "未命名任务"}”？`,
          description: "此操作不可恢复，任务的备注、检查项和标签关联将被永久移除。",
          confirmLabel: "永久删除",
          danger: true,
          onConfirm: () => {
            void ctx.get().permanentDeleteTask(taskId)
          },
        },
      })
    },

    confirmEmptyTrash: () => {
      const count = ctx.get().tasks.filter((item) => item.status === "deleted").length
      if (count === 0) return
      ctx.set({
        confirmDialog: {
          title: "清空废纸篓？",
          description: `将永久删除废纸篓中的 ${count} 条任务，此操作不可恢复。`,
          confirmLabel: "清空废纸篓",
          danger: true,
          onConfirm: () => {
            void ctx.get().emptyTrash()
          },
        },
      })
    },
  }
}
