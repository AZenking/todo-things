import { getCurrentWindow } from "@tauri-apps/api/window"
import { createRoot } from "react-dom/client"
import { AppProviders, AppShell, useAppStore } from "@todo-things/app"
import { importBackupFile, type TodoStorage } from "@todo-things/storage"
import { createIndexedDbStorage } from "@todo-things/storage-indexeddb"
import { createAppStore, type AppStoreApi } from "@todo-things/store"
import { Toaster } from "@todo-things/ui"
import { showNotice } from "./notifications"
import { planDesktopBoot, readStoragePref, writeStoragePref, type MigrationPrompt } from "./legacy-migration"
import { createDesktopPlatform } from "./platform"
import { createDesktopSqliteStorage } from "./sqlite-driver"
import "./index.css"

function ThemeToaster() {
  const theme = useAppStore((state) => state.theme)
  return <Toaster theme={theme} />
}

const root = document.getElementById("root")
if (!root) throw new Error("Root element missing")

// Exit drain (ARCHITECTURE §4.3): wait for the pending-write queue on window close and
// let the user cancel when a write failed, so nothing is dropped silently.
function wireExitDrain(store: AppStoreApi): void {
  const tauriWindow = getCurrentWindow()
  let closing = false
  void tauriWindow.onCloseRequested((event) => {
    event.preventDefault()
    if (closing) return
    closing = true
    void store
      .getState()
      .flushForExit()
      .then((flushed) => {
        if (flushed) {
          void tauriWindow.destroy()
          return
        }
        closing = false
        store.getState().requestConfirm({
          title: "还有未保存的修改",
          description: "部分写入失败或存在未提交的内容，退出可能丢失这些修改。",
          confirmLabel: "仍要退出",
          cancelLabel: "取消退出",
          danger: true,
          onConfirm: () => {
            closing = true
            void tauriWindow.destroy()
          },
        })
      })
  })
}

/**
 * First-run migration (ARCHITECTURE §4.4): when SQLite has never been used but the old
 * Dexie database holds data, offer an explicit import. Nothing is merged automatically;
 * the Dexie database stays untouched so the user can fall back to it.
 */
async function offerLegacyMigration(
  store: AppStoreApi,
  sqlite: TodoStorage,
  prompt: MigrationPrompt,
): Promise<void> {
  store.getState().requestConfirm({
    title: "检测到旧版数据",
    description: `桌面已改用 SQLite 存储。检测到旧 Dexie 数据：任务 ${prompt.taskCount} 条、项目 ${prompt.projectCount} 个、标签 ${prompt.tagCount} 个。建议先在列表选项菜单“导出备份”。导入会替换 SQLite 中的内容，旧 Dexie 数据保留可回退，不会自动合并两个来源。`,
    confirmLabel: "导入旧数据",
    cancelLabel: "暂不，继续用旧库",
    onConfirm: () => {
      void importBackupFile(sqlite, prompt.backup)
        .then((result) => {
          if (!result.verified) {
            showNotice({
              type: "error",
              message: "导入已提交，但核对数量失败，请立即导出并检查数据",
              duration: null,
            })
            return
          }
          store.getState().applySnapshot(prompt.backup.data)
          showNotice({
            type: "success",
            message: `已导入 ${result.counts.tasks} 条任务、${result.counts.projects} 个项目`,
            description: "旧 Dexie 数据已保留，可随时导出备份或回退。",
          })
        })
        .catch(() => {
          showNotice({
            type: "error",
            message: "导入失败，SQLite 内容未改动",
            description: "可重试，或选择继续使用旧 Dexie 数据。",
            duration: null,
          })
        })
    },
    onCancel: () => {
      // Keep using the old Dexie database this session; the prompt reappears on next start.
      writeStoragePref("dexie")
      location.reload()
    },
  })
}

async function bootstrap(): Promise<void> {
  if (!root) throw new Error("Root element missing")
  const platform = createDesktopPlatform()
  const pref = readStoragePref()
  const sqlite: TodoStorage = createDesktopSqliteStorage()
  const storage: TodoStorage = pref === "sqlite" ? sqlite : createIndexedDbStorage()

  // One read-only look at the legacy Dexie database decides whether a migration prompt
  // replaces the sample-data seeding; the decision itself is unit-tested.
  let bootPlan = planDesktopBoot(pref, null)
  if (pref === "sqlite") {
    try {
      bootPlan = planDesktopBoot(pref, await createIndexedDbStorage().load())
    } catch {
      bootPlan = planDesktopBoot(pref, null)
    }
  }

  const store = createAppStore({
    storage,
    platform,
    notify: showNotice,
    shouldAutoSeed: async () => bootPlan.shouldAutoSeed,
  })

  let offeredMigration = false
  store.subscribe((state, previous) => {
    if (!state.ready || previous.ready) return
    if (bootPlan.migrationPrompt && !offeredMigration) {
      offeredMigration = true
      void offerLegacyMigration(store, sqlite, bootPlan.migrationPrompt)
    }
  })

  wireExitDrain(store)

  createRoot(root).render(
    <AppProviders store={store} platform={platform}>
      <AppShell />
      <ThemeToaster />
    </AppProviders>,
  )
}

void bootstrap()
