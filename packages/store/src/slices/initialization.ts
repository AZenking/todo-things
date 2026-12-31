import { clearDeadlineOnlyOrganized, type Tag } from "@todo-things/core"
import type { StoreContext } from "../context"
import { applyInitialThemePreference } from "./preferences"
import type { AppStoreActions, UiPrefs } from "../types"

/** Tags without a saved order keep last position, ordered by name. */
function byTagOrder(a: Tag, b: Tag): number {
  const oa = a.order ?? Number.MAX_SAFE_INTEGER
  const ob = b.order ?? Number.MAX_SAFE_INTEGER
  return oa - ob || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
}

/**
 * Device-local UI prefs (sidebar sections); corrupt values fall back to defaults.
 * Phase 6 style parity: the sidebar hides the tags section and the 新建项目 placeholder
 * by default (Things 3 look). Prefs written before that phase contain the old default
 * `{showTags:true,showAreas:true}` with no showCalendarEvents key — migrate them to the
 * new default so an untouched install gets the Things-like sidebar. A user who flips
 * any toggle afterwards writes the new key shape and their explicit values stick.
 */
function loadUiPrefs(ctx: StoreContext): UiPrefs {
  const isNewShape = (raw: string): boolean => raw.includes("showCalendarEvents")
  try {
    const raw = ctx.deps.platform.getSetting?.("todo-things-ui-prefs") ?? null
    if (!raw) return { showTags: false, showAreas: true, showCalendarEvents: true }
    const parsed = JSON.parse(raw) as Partial<UiPrefs>
    if (!isNewShape(raw)) {
      // Legacy untouched default → new Things-like default.
      return { showTags: false, showAreas: parsed.showAreas !== false, showCalendarEvents: true }
    }
    return {
      showTags: parsed.showTags === true,
      showAreas: parsed.showAreas !== false,
      showCalendarEvents: parsed.showCalendarEvents !== false,
    }
  } catch {
    return { showTags: false, showAreas: true, showCalendarEvents: true }
  }
}

export function createInitializationActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "initialize" | "refreshToday"> {
  return {
    initialize: async () => {
      const state = ctx.get()
      if ((state.ready && !state.dbError) || ctx.initializing.value) return
      ctx.initializing.value = true
      const theme = ctx.deps.platform.getTheme()
      ctx.deps.platform.applyTheme(theme)
      try {
        let snapshot = await ctx.deps.storage.load()
        if (!snapshot.seeded && (await ctx.deps.shouldAutoSeed())) {
          await ctx.deps.storage.seed(ctx.deps.seed())
          snapshot = await ctx.deps.storage.load()
        }
        // 一次性迁移：旧版 setDeadline 误写的 deadline-only organized 任务回归收件箱。
        const normalized = clearDeadlineOnlyOrganized(snapshot.tasks)
        if (normalized.changedIds.length > 0) {
          const patched = new Map(normalized.tasks.map((task) => [task.id, task]))
          const changedTasks = normalized.changedIds.map((id) => patched.get(id)!)
          await ctx.deps.storage.transaction((tx) => tx.putTasks(changedTasks))
          snapshot = { ...snapshot, tasks: normalized.tasks }
        }
        ctx.coordinator.prime(snapshot)
        ctx.set({
          tasks: snapshot.tasks,
          projects: [...snapshot.projects].sort(
            (a, b) => a.order - b.order || a.createdAt - b.createdAt,
          ),
          headings: [...snapshot.headings].sort((a, b) => a.order - b.order),
          tags: [...snapshot.tags].sort(byTagOrder),
          areas: [...snapshot.areas].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
          sortOrders: snapshot.sortOrders,
          theme,
          today: ctx.deps.today(),
          ready: true,
          dbError: null,
          uiPrefs: loadUiPrefs(ctx),
        })
        // Restore the stored theme preference (light/dark/system) and catch up due
        // reminders + rebuild the reminder schedule for the loaded state.
        applyInitialThemePreference(ctx)
        ctx.get().checkDueReminders()
      } catch (error) {
        ctx.set({
          theme,
          today: ctx.deps.today(),
          ready: true,
          dbError: error instanceof Error ? error.message || "unknown error" : String(error),
        })
        ctx.notify({
          type: "error",
          message: "本地数据库不可用，当前更改不会被保存。",
          description: error instanceof Error ? error.message : undefined,
          duration: null,
        })
      } finally {
        ctx.initializing.value = false
      }
    },

    refreshToday: () => {
      const next = ctx.deps.today()
      if (next !== ctx.get().today) ctx.set({ today: next })
    },
  }
}
