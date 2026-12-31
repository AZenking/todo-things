import { createStore } from "zustand"
import { createSeedData, newId as createNewId, todayKey } from "@todo-things/core"
import type { StoreContext, ResolvedDeps } from "./context"
import { SaveCoordinator } from "./save-coordinator"
import { createAreaActions } from "./slices/areas"
import { createBackupActions } from "./slices/backup"
import { createEditingActions } from "./slices/editing"
import { createInitializationActions } from "./slices/initialization"
import { createLifecycleActions } from "./slices/lifecycle"
import { createNavigationActions } from "./slices/navigation"
import { createPreferencesActions } from "./slices/preferences"
import { createCalendarActions } from "./slices/calendar"
import { createProjectActions } from "./slices/projects"
import { createRepeatActions } from "./slices/repeat"
import { createSelectionActions } from "./slices/selection"
import { createTagActions } from "./slices/tags"
import { createTaskActions } from "./slices/tasks"
import { createUndoActions } from "./slices/undo"
import type { AppNotice, AppStore, AppStoreApi, StoreDeps } from "./types"

function resolveDeps(deps: StoreDeps): ResolvedDeps {
  return {
    storage: deps.storage,
    platform: deps.platform,
    notify: deps.notify,
    now: deps.now ?? (() => Date.now()),
    today: deps.today ?? (() => todayKey()),
    newId: deps.newId ?? createNewId,
    seed: deps.seed ?? (() => createSeedData()),
    timeZone:
      deps.timeZone ??
      (() => {
        try {
          return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
        } catch {
          return "UTC"
        }
      }),
    shouldAutoSeed: deps.shouldAutoSeed ?? (async () => true),
    saveDelayMs: deps.saveDelayMs ?? 180,
    draftCommitDelayMs: deps.draftCommitDelayMs ?? 280,
  }
}

export function createAppStore(deps: StoreDeps): AppStoreApi {
  const resolved = resolveDeps(deps)
  let api!: AppStoreApi

  const notify = (notice: AppNotice) => resolved.notify(notice)

  const ctx: StoreContext = {
    get: () => api.getState(),
    set: (partial) => api.setState(partial),
    deps: resolved,
    coordinator: undefined as unknown as SaveCoordinator,
    notify,
    draftTimer: { handle: null },
    ghostTimers: new Map(),
    initializing: { value: false },
  }

  const retryTask = (taskId: string) => {
    void ctx.coordinator.saveTaskNow(taskId).then((ok) => {
      if (ok) {
        notify({ type: "success", id: `save-error-${taskId}`, message: "已保存", duration: 2000 })
      }
    })
  }

  const retryProject = (projectId: string) => {
    void ctx.coordinator.saveProjectNow(projectId).then((ok) => {
      if (ok) {
        notify({
          type: "success",
          id: `project-save-error-${projectId}`,
          message: "已保存",
          duration: 2000,
        })
      }
    })
  }

  const retryArea = (areaId: string) => {
    void ctx.coordinator.saveAreaNow(areaId).then((ok) => {
      if (ok) {
        notify({
          type: "success",
          id: `area-save-error-${areaId}`,
          message: "已保存",
          duration: 2000,
        })
      }
    })
  }

  ctx.coordinator = new SaveCoordinator({
    storage: resolved.storage,
    schedule: (fn, ms) => resolved.platform.scheduleTimeout(fn, ms),
    cancel: (handle) => resolved.platform.clearTimeout(handle),
    delayMs: resolved.saveDelayMs,
    getTask: (id) => ctx.get().tasks.find((task) => task.id === id),
    getProject: (id) => ctx.get().projects.find((project) => project.id === id),
    getArea: (id) => ctx.get().areas.find((area) => area.id === id),
    onTaskError: (taskId) => {
      notify({
        type: "error",
        id: `save-error-${taskId}`,
        message: "保存失败，内容仍在此处",
        description: "请检查浏览器存储权限后重试。",
        duration: null,
        action: { label: "重试", run: () => retryTask(taskId) },
      })
    },
    onProjectError: (projectId) => {
      notify({
        type: "error",
        id: `project-save-error-${projectId}`,
        message: "保存失败，当前内容仍显示在页面中",
        description: "请检查浏览器存储权限后重试。",
        duration: null,
        action: { label: "重试", run: () => retryProject(projectId) },
      })
    },
    onAreaError: (areaId) => {
      notify({
        type: "error",
        id: `area-save-error-${areaId}`,
        message: "保存失败，当前内容仍显示在页面中",
        description: "请检查浏览器存储权限后重试。",
        duration: null,
        action: { label: "重试", run: () => retryArea(areaId) },
      })
    },
  })

  const initialTheme = resolved.platform.getTheme()

  api = createStore<AppStore>()((set, get) => {
    ctx.get = get
    ctx.set = (partial) => {
      if (typeof partial === "function") set((state) => partial(state))
      else set(partial)
    }
    return {
      ready: false,
      dbError: null,
      today: resolved.today(),
      tasks: [],
      projects: [],
      headings: [],
      tags: [],
      areas: [],
      sortOrders: {},
      view: { type: "today" },
      editingId: null,
      draft: null,
      draftPlacement: null,
      selectedId: null,
      editorError: null,
      expandedAnytime: {},
      theme: initialTheme,
      themePreference: initialTheme === "dark" ? "dark" : "light",
      calendar: { availability: "unsupported", eventsByDay: {}, revision: 0 },
      remindersPreview: { availability: "unsupported", rows: [], loadedAt: 0 },
      undoStack: [],
      moveDialogTaskIds: [],
      completionGhosts: {},
      selection: [],
      selectionAnchorId: null,
      activeTaskId: null,
      multiSelect: false,
      visibleOrder: [],
      visibleOrderMap: {},
      clipboardTaskIds: [],
      uiPrefs: { showTags: false, showAreas: true, showCalendarEvents: true },
      recentSearches: [],
      convertDialogTaskId: null,
      settingsOpen: false,
      tagManagerOpen: false,
      headingDialog: null,
      confirmDialog: null,
      searchOpen: false,
      mobileNavOpen: false,
      focusProjectTitleId: null,
      ...createBackupActions(ctx),
      ...createInitializationActions(ctx),
      ...createLifecycleActions(ctx),
      ...createPreferencesActions(ctx),
      ...createCalendarActions(ctx),
      ...createNavigationActions(ctx),
      ...createEditingActions(ctx),
      ...createTaskActions(ctx),
      ...createProjectActions(ctx),
      ...createAreaActions(ctx),
      ...createTagActions(ctx),
      ...createRepeatActions(ctx),
      ...createSelectionActions(ctx),
      ...createUndoActions(ctx),
    }
  })

  return api
}
