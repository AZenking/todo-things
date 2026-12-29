import type { Theme } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

export function createPreferencesActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "setTheme" | "toggleTheme"> {
  const apply = (theme: Theme) => {
    ctx.deps.platform.setTheme(theme)
    ctx.deps.platform.applyTheme(theme)
    ctx.set({ theme })
  }
  return {
    setTheme: (theme) => apply(theme),
    toggleTheme: () => {
      const next: Theme = ctx.get().theme === "dark" ? "light" : "dark"
      apply(next)
    },
  }
}
