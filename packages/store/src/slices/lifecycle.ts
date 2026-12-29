import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

/**
 * Exit-time persistence (ARCHITECTURE §4.3): commits an open draft, drains every pending
 * save, and reports whether all writes succeeded. The desktop shell offers "cancel quit"
 * on failure; Web fires this as a best-effort background save.
 */
export function createLifecycleActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "flushForExit"> {
  return {
    flushForExit: async () => {
      const draft = ctx.get().draft
      if (draft) {
        if (draft.title.trim()) {
          if (!ctx.get().commitDraft()) return false
        } else {
          const hasContent =
            draft.notes.trim().length > 0 ||
            draft.tagIds.length > 0 ||
            draft.checklist.some((item) => item.text.trim().length > 0)
          // An untitled draft with content cannot pass validation, so it would be lost.
          if (hasContent) return false
        }
      }
      return ctx.coordinator.flushAll()
    },
  }
}
