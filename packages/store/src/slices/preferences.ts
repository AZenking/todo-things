import type { Theme, ThemePreference } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

const THEME_PREFERENCE_KEY = "todo-things-theme-preference"

/** Resolves "system" against the OS setting; explicit themes pass through. */
export function resolveTheme(preference: ThemePreference, systemDark: boolean): Theme {
  if (preference === "system") return systemDark ? "dark" : "light"
  return preference
}

export function readThemePreference(ctx: StoreContext): ThemePreference {
  try {
    const raw = ctx.deps.platform.getSetting?.(THEME_PREFERENCE_KEY)
    if (raw === "system" || raw === "light" || raw === "dark") return raw
  } catch {
    // Fall through to the legacy single-value theme storage.
  }
  // Compatibility: an existing dark theme from phases 1–4 maps to an explicit dark
  // preference so behaviour never silently changes for existing users.
  return ctx.deps.platform.getTheme() === "dark" ? "dark" : "light"
}

export function createPreferencesActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "setTheme" | "toggleTheme" | "setThemePreference"> {
  const apply = (theme: Theme) => {
    ctx.deps.platform.setTheme(theme)
    ctx.deps.platform.applyTheme(theme)
    ctx.set({ theme })
  }

  let stopSystemWatch: (() => void) | null = null

  const watchSystem = (preference: ThemePreference): void => {
    stopSystemWatch?.()
    stopSystemWatch = null
    if (preference !== "system") return
    if (typeof window === "undefined" || !window.matchMedia) return
    const mql = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => apply(resolveTheme("system", mql.matches))
    mql.addEventListener("change", onChange)
    stopSystemWatch = () => mql.removeEventListener("change", onChange)
  }

  return {
    setTheme: (theme) => {
      // Explicit light/dark buttons demote a "system" preference to a fixed theme.
      ctx.set({ themePreference: theme })
      try {
        ctx.deps.platform.setSetting?.(THEME_PREFERENCE_KEY, theme)
      } catch {
        // Preference write failure only affects the next launch.
      }
      stopSystemWatch?.()
      stopSystemWatch = null
      apply(theme)
    },
    toggleTheme: () => {
      const next: Theme = ctx.get().theme === "dark" ? "light" : "dark"
      ctx.get().setTheme(next)
    },
    setThemePreference: (preference) => {
      try {
        ctx.deps.platform.setSetting?.(THEME_PREFERENCE_KEY, preference)
      } catch {
        // Preference write failure only affects the next launch.
      }
      ctx.set({ themePreference: preference })
      watchSystem(preference)
      apply(resolveTheme(preference, readSystemDark()))
    },
  }
}

/** Called by initialization after boot: restores the stored preference + live watch. */
export function applyInitialThemePreference(ctx: StoreContext): void {
  const preference = readThemePreference(ctx)
  ctx.set({ themePreference: preference })
  const systemDark =
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false
  const resolved = resolveTheme(preference, systemDark)
  ctx.deps.platform.setTheme(resolved)
  ctx.deps.platform.applyTheme(resolved)
  ctx.set({ theme: resolved })
  // Arm the live "system" watch (setThemePreference persists the same value again,
  // which is idempotent, and starts the matchMedia listener when needed).
  ctx.get().setThemePreference(preference)
}

function readSystemDark(): boolean {
  try {
    return typeof window !== "undefined" && !!window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false
  } catch {
    return false
  }
}
