import type { Tag } from "@todo-things/core"
import type { StoreContext } from "../context"
import { applyInitialThemePreference } from "./preferences"
import type { AppStoreActions, UiPrefs } from "../types"

/** Tags without a saved order keep last position, ordered by name. */
function byTagOrder(a: Tag, b: Tag): number {
  const oa = a.order ?? Number.MAX_SAFE_INTEGER
  const ob = b.order ?? Number.MAX_SAFE_INTEGER
  return oa - ob || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
}

/** Device-local UI prefs (sidebar sections); corrupt values fall back to defaults. */
function loadUiPrefs(ctx: StoreContext): UiPrefs {
  try {
    const raw = ctx.deps.platform.getSetting?.("todo-things-ui-prefs") ?? null
    if (!raw) return { showTags: true, showAreas: true, showCalendarEvents: true }
    const parsed = JSON.parse(raw) as Partial<UiPrefs>
    return {
      showTags: parsed.showTags !== false,
      showAreas: parsed.showAreas !== false,
      showCalendarEvents: parsed.showCalendarEvents !== false,
    }
  } catch {
    return { showTags: true, showAreas: true, showCalendarEvents: true }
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
