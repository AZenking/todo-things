import { createExternalTask, type Task } from "@todo-things/core"

export type QuickEntryPlan = "inbox" | "today" | "tonight"

export function quickEntryPlanToFields(plan: QuickEntryPlan, today: string): { plannedDate: string | null; evening: boolean } {
  switch (plan) {
    case "today":
      return { plannedDate: today, evening: false }
    case "tonight":
      return { plannedDate: today, evening: true }
    case "inbox":
      return { plannedDate: null, evening: false }
  }
}

/** Thin wrapper over the core factory with the Quick Entry id/order contract. */
export function createQuickEntryTask(
  input: { title: string; notes: string; plannedDate: string | null; evening: boolean },
  ids: { id: string; now: () => number; maxOrder: () => number },
): Task | null {
  return createExternalTask(input, { id: ids.id, now: ids.now, order: ids.maxOrder() + 1 })
}
