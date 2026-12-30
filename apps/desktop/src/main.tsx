import { invoke } from "@tauri-apps/api/core"
import { createRoot } from "react-dom/client"
import { AppProviders, AppShell, useAppStore } from "@todo-things/app"
import type { View } from "@todo-things/core"
import { importBackupFile, type TodoStorage } from "@todo-things/storage"
import { createIndexedDbStorage } from "@todo-things/storage-indexeddb"
import { createAppStore, type AppStoreApi } from "@todo-things/store"
import { Toaster } from "@todo-things/ui"
import { showNotice } from "./notifications"
import {
  planDesktopBoot,
  readStoragePref,
  snapshotHasEntities,
  writeStoragePref,
  type MigrationPrompt,
} from "./legacy-migration"
import { parseDeepLink, type DeepLinkShowView } from "./deep-link"
import { createDesktopPlatform } from "./platform"
import { createDesktopSqliteStorage } from "./sqlite-driver"
import "./index.css"

function ThemeToaster() {
  const theme = useAppStore((state) => state.theme)
  return <Toaster theme={theme} />
}

const root = document.getElementById("root")
if (!root) throw new Error("Root element missing")

// TEMP DIAGNOSTIC: surface render crashes through the Rust stderr pipe.
window.addEventListener("error", (event) => {
  void import("@tauri-apps/api/core")
    .then(({ invoke }) => invoke("debug_log", { message: `window error: ${event.message} @ ${(event.filename || "").split("/").pop()}:${event.lineno}` }))
    .catch(() => {})
})
window.addEventListener("unhandledrejection", (event) => {
  void import("@tauri-apps/api/core")
    .then(({ invoke }) => invoke("debug_log", { message: `unhandled rejection: ${String(event.reason).slice(0, 200)}` }))
    .catch(() => {})
})

// Exit drain (ARCHITECTURE §4.3): wait for the pending-write queue before the app goes
// away — on the window close button and on quit gestures (Cmd+Q, Dock menu) alike — and
// let the user cancel when a write failed, so nothing is dropped silently.
function wireExitDrain(store: AppStoreApi): void {
  let closing = false

  const drainAndExit = (): void => {
    if (closing) return
    void invoke("debug_log", { message: "drainAndExit start" })
    closing = true
    store
      .getState()
      .flushForExit()
      .then((flushed) => {
        if (flushed) {
          requestAppExit()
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
            requestAppExit()
          },
        })
      })
      .catch(() => {
        closing = false
      })
  }

  // Rust→JS event delivery proved unreliable in this WebView, so close/quit gestures
  // set a flag in Rust and this poll consumes it. The runtime holds the window close,
  // and request_exit releases the process once the drain finished. The poll stays armed
  // for the whole session so a gesture after a cancelled exit drains again.
  window.setInterval(() => {
    void invoke<boolean>("poll_exit_request")
      .then((requested) => {
        if (requested) drainAndExit()
      })
      .catch(() => {})
  }, 400)
}

/** Finish a drain-initiated quit: releases the ExitRequested hold in Rust. */
function requestAppExit(): void {
  void invoke("request_exit")
}

const MENU_VIEWS: Record<DeepLinkShowView, View> = {
  inbox: { type: "inbox" },
  today: { type: "today" },
  upcoming: { type: "upcoming" },
  anytime: { type: "anytime" },
  someday: { type: "someday" },
  logbook: { type: "logbook" },
}

/**
 * Dispatches the polled native command queue (menu actions, the global Quick Entry
 * shortcut, deep links, Quick Entry saves). One dispatch per tick; commands arrive as
 * `{ kind, payload }` JSON from Rust.
 */
function dispatchAppCommand(store: AppStoreApi, notify: typeof showNotice, kind: string, payload: unknown): void {
  const state = store.getState()
  switch (kind) {
    case "quick-entry":
      void invoke("toggle_quick_entry").catch(() => {})
      break
    case "show-url-help":
      state.openSettings()
      notify({
        type: "info",
        message: "URL scheme：todo-things://add?title=… 或 todo-things://show?view=today",
        description: "详见设置面板的说明。",
      })
      break
    case "new-task":
      state.newTask()
      break
    case "new-project":
      void state.createProject()
      break
    case "new-area":
      void state.createArea()
      break
    case "search":
      state.openSearch()
      break
    case "settings":
      state.openSettings()
      break
    case "import-backup":
      void state.importBackup()
      break
    case "export-backup":
      void state.exportBackup()
      break
    case "navigate": {
      const view = payload as DeepLinkShowView
      if (view in MENU_VIEWS) state.navigate(MENU_VIEWS[view as DeepLinkShowView])
      break
    }
    case "deep-link": {
      if (typeof payload !== "string") return
      const action = parseDeepLink(payload)
      if (action.kind === "add") {
        if (state.newTask({ title: action.title })) {
          const draft = store.getState().draft
          if (draft && action.notes.length > 0) {
            store.getState().updateTask(draft.id, { notes: action.notes }, { immediate: true })
          }
        } else {
          notify({ type: "error", message: "深链创建任务失败（当前视图不支持新建）" })
        }
        break
      }
      if (action.kind === "show") {
        if (!state.navigate(MENU_VIEWS[action.view])) {
          notify({ type: "error", message: `深链切换视图失败：${action.view}` })
        }
        break
      }
      notify({ type: "error", message: `链接无效：${action.reason}`, duration: 6000 })
      break
    }
    case "import-external-task": {
      // Quick Entry saved through the shared SQLite bridge: merge the row.
      if (payload && typeof payload === "object") state.importExternalTasks([payload as never])
      break
    }
    default:
      break
  }
}

/** Polls the native command queue; same rationale as the exit-flag poll. */
function wireAppCommands(store: AppStoreApi): void {
  let firstTick = true
  // Commands that arrive before `initialize` finished (e.g. the cold-start deep link)
  // are buffered: applying them against the un-seeded state would be wiped by the
  // initial snapshot.
  let pending: { kind: string; payload: unknown }[] = []
  window.setInterval(() => {
    void invoke<Array<{ kind: string; payload: unknown }>>("poll_app_commands")
      .then((commands) => {
        if (pending.length > 0) commands = [...pending, ...commands]
        pending = []
        if (firstTick) {
          firstTick = false
          void invoke("debug_log", { message: "app-command poll alive" }).catch(() => {})
        }
        if (!store.getState().ready && commands.length > 0) {
          pending = commands
          return
        }
        for (const command of commands) {
          void invoke("debug_log", { message: `command ${command.kind}` }).catch(() => {})
          try {
            dispatchAppCommand(store, showNotice, command.kind, command.payload)
          } catch (cause) {
            void invoke("debug_log", { message: `dispatch failed: ${String(cause)}` }).catch(() => {})
          }
        }
      })
      .catch((cause) => {
        void invoke("debug_log", { message: `poll_app_commands failed: ${String(cause)}` }).catch(() => {})
      })
  }, 400)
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

  // Read-only looks at both databases decide whether a migration prompt replaces the
  // sample-data seeding; the decision itself is unit-tested (planDesktopBoot).
  let bootPlan = planDesktopBoot(pref, null, null)
  if (pref === "sqlite") {
    const sqliteSnapshot = await sqlite.load().catch(() => null)
    if (sqliteSnapshot && snapshotHasEntities(sqliteSnapshot)) {
      bootPlan = planDesktopBoot(pref, null, sqliteSnapshot)
    } else {
      const dexieSnapshot = await createIndexedDbStorage().load().catch(() => null)
      bootPlan = planDesktopBoot(pref, dexieSnapshot, sqliteSnapshot)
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
  wireAppCommands(store)

  createRoot(root).render(
    <AppProviders store={store} platform={platform}>
      <AppShell />
      <ThemeToaster />
    </AppProviders>,
  )
}

void bootstrap()
