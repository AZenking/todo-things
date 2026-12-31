import {
  backupFileName,
  exportBackup,
  importBackupFile,
  previewImport,
  serializeBackup,
  validateBackupFile,
  type BackupFile,
  type StorageSnapshot,
} from "@todo-things/storage"
import { clearDraftTimer } from "./editing"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

const MAX_BACKUP_BYTES = 32 * 1024 * 1024

/** Shared entity/state replace used by sample reset, backup import and desktop migration. */
export function applySnapshot(ctx: StoreContext, snapshot: StorageSnapshot): void {
  clearDraftTimer(ctx)
  ctx.coordinator.prime(snapshot)
  ctx.set({
    tasks: snapshot.tasks,
    projects: snapshot.projects,
    headings: snapshot.headings,
    tags: snapshot.tags,
    areas: snapshot.areas,
    sortOrders: snapshot.sortOrders,
    view: { type: "today" },
    editingId: null,
    draft: null,
    draftPlacement: null,
    selectedId: null,
    activeTaskId: null,
    editorError: null,
    expandedAnytime: {},
    undoStack: [],
    moveDialogTaskIds: [],
    selection: [],
    selectionAnchorId: null,
    multiSelect: false,
    visibleOrder: [],
    visibleOrderMap: {},
    convertDialogTaskId: null,
    settingsOpen: false,
    tagManagerOpen: false,
    headingDialog: null,
    confirmDialog: null,
    focusProjectTitleId: null,
    today: ctx.deps.today(),
  })
}

/** Same replace with a success notice (sample reset / backup import). */
export function applyLoadedSnapshot(ctx: StoreContext, snapshot: StorageSnapshot, message: string): void {
  applySnapshot(ctx, snapshot)
  ctx.notify({ type: "success", message })
}

export function createBackupActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "applySnapshot" | "exportBackup" | "importBackup"> {
  const applyImported = async (backup: BackupFile): Promise<boolean> => {
    clearDraftTimer(ctx)
    await ctx.coordinator.prepareReplace()
    let result
    try {
      result = await importBackupFile(ctx.deps.storage, backup)
    } catch {
      ctx.notify({ type: "error", message: "导入失败，当前数据未改动", duration: null })
      return false
    }
    if (!result.verified) {
      ctx.notify({
        type: "error",
        message: "导入已提交，但核对数量失败，请立即导出并检查数据",
        duration: null,
      })
      return false
    }
    applyLoadedSnapshot(
      ctx,
      {
        tasks: backup.data.tasks,
        projects: backup.data.projects,
        headings: backup.data.headings,
        tags: backup.data.tags,
        areas: backup.data.areas,
        sortOrders: backup.data.sortOrders,
        seeded: backup.data.seeded,
      },
      `已导入 ${result.counts.tasks} 条任务、${result.counts.projects} 个项目、${result.counts.areas} 个领域`,
    )
    return true
  }

  return {
    applySnapshot: (snapshot) => applySnapshot(ctx, snapshot),
    exportBackup: async () => {
      await ctx.coordinator.flushAll()
      let snapshot: StorageSnapshot
      try {
        snapshot = await ctx.deps.storage.load()
      } catch {
        ctx.notify({ type: "error", message: "读取数据库失败，无法导出备份", duration: null })
        return false
      }
      const backup = exportBackup(snapshot)
      const saved = await ctx.deps.platform.saveTextFile(
        backupFileName(new Date(backup.exportedAt)),
        serializeBackup(backup),
      )
      if (!saved) {
        ctx.notify({ type: "error", message: "导出失败，请重试", duration: null })
        return false
      }
      ctx.notify({ type: "success", message: "备份已导出" })
      return true
    },

    importBackup: async () => {
      let picked: { name: string; content: string } | null
      try {
        picked = await ctx.deps.platform.pickTextFile({ maxBytes: MAX_BACKUP_BYTES })
      } catch (error) {
        ctx.notify({
          type: "error",
          message: error instanceof Error ? error.message : "读取备份文件失败",
          duration: null,
        })
        return false
      }
      if (!picked) return true
      const parsed = validateBackupFile(picked.content)
      if (!parsed.ok) {
        ctx.notify({
          type: "error",
          message: `备份校验失败：${parsed.error}`,
          description: "当前数据没有改动。",
          duration: null,
        })
        return false
      }
      let current: StorageSnapshot
      try {
        current = await ctx.deps.storage.load()
      } catch {
        ctx.notify({ type: "error", message: "读取数据库失败，无法导入", duration: null })
        return false
      }
      const preview = previewImport(current, parsed.backup)
      const hasExisting =
        current.tasks.length > 0 ||
        current.projects.length > 0 ||
        current.headings.length > 0 ||
        current.tags.length > 0 ||
        current.areas.length > 0 ||
        current.seeded
      if (!hasExisting) {
        return applyImported(parsed.backup)
      }
      ctx.get().requestConfirm({
        title: "确认导入备份",
        description: `导入将替换当前数据：任务 ${preview.existing.tasks} 条、项目 ${preview.existing.projects} 个、标签 ${preview.existing.tags} 个（与备份重叠的任务 ${preview.overwriting.tasks} 条）。导入不会合并两个来源；建议先“导出备份”。`,
        confirmLabel: "导入并替换",
        cancelLabel: "取消",
        danger: true,
        onConfirm: () => {
          void applyImported(parsed.backup)
        },
      })
      return true
    },
  }
}
