import {
  addDaysKey,
  calendarQueryRange,
  clone,
  createExternalTask,
  groupCalendarEventsByDay,
  toKey,
  type CalendarEvent,
} from "@todo-things/core"
import type { Task } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

export interface RemindersPreviewRow {
  id: string
  title: string
  dueDate: number | null
  dueHasTime: boolean
  listTitle: string | null
}

export interface CalendarEventsResult {
  availability: "available"
  events: CalendarEvent[]
}

export interface RemindersResult {
  availability: "available"
  reminders: { id: string; title: string; dueDate: number | null; dueHasTime: boolean; listTitle: string | null }[]
}

const CALENDAR_MIN_INTERVAL_MS = 60_000

/** Platform settings key holding the ids of reminders already imported (dedupe). */
const IMPORTED_REMINDER_IDS_KEY = "todo-things-imported-reminder-ids"

/**
 * System calendar (read-only display) and reminders (read-only import) state (phase 5).
 * Calendar queries are rate-limited (one per minute per range); reminder imports dedupe
 * by an "imported external id" set persisted in platform settings so a repeated import
 * never creates duplicate tasks.
 */
export function createCalendarActions(
  ctx: StoreContext,
): Pick<
  AppStoreActions,
  | "calendarState"
  | "refreshCalendarEvents"
  | "remindersPreviewState"
  | "loadRemindersPreview"
  | "importReminders"
  | "externalImportedIds"
> {
  let lastCalendarFetch = 0

  const readImportedIds = (): Set<string> => {
    try {
      const raw = ctx.deps.platform.getSetting?.(IMPORTED_REMINDER_IDS_KEY) ?? "[]"
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((id): id is string => typeof id === "string"))
      }
    } catch {
      // Corrupt setting: start fresh (worst case a reminder imports twice once).
    }
    return new Set()
  }

  const writeImportedIds = (ids: Set<string>): void => {
    try {
      ctx.deps.platform.setSetting?.(IMPORTED_REMINDER_IDS_KEY, JSON.stringify([...ids].slice(-2000)))
    } catch {
      // Setting write failure loses dedupe memory only, never task data.
    }
  }

  return {
    calendarState: () => clone(ctx.get().calendar),

    refreshCalendarEvents: async (lastDayKey: string) => {
      const platform = ctx.deps.platform
      if (!platform.listCalendarEvents) {
        ctx.set({ calendar: { availability: "unsupported", eventsByDay: {}, revision: 0 } })
        return
      }
      const now = ctx.deps.now()
      const sameRange = ctx.get().calendar.lastRangeEnd === lastDayKey
      if (sameRange && now - lastCalendarFetch < CALENDAR_MIN_INTERVAL_MS) return
      const today = ctx.deps.today()
      const range = calendarQueryRange(today, lastDayKey)
      let result: CalendarEventsResult | { availability: "unsupported" | "unauthorized" }
      try {
        result = (await platform.listCalendarEvents(range)) as
          | CalendarEventsResult
          | { availability: "unsupported" | "unauthorized" }
      } catch {
        ctx.set((current) => ({
          calendar: { availability: "unavailable-error", eventsByDay: {}, revision: current.calendar.revision },
        }))
        return
      }
      lastCalendarFetch = ctx.deps.now()
      if (result.availability !== "available") {
        ctx.set((current) => ({
          calendar: {
            availability: result.availability,
            eventsByDay: {},
            revision: current.calendar.revision,
          },
        }))
        return
      }
      // Group over today..lastDay so Today and Upcoming share one query.
      const dayKeys: string[] = []
      let cursor = today
      while (cursor <= lastDayKey) {
        dayKeys.push(cursor)
        cursor = addDaysKey(cursor, 1)
      }
      const grouped = groupCalendarEventsByDay(result.events, dayKeys)
      const eventsByDay: Record<string, CalendarEvent[]> = {}
      for (const [key, events] of grouped) {
        if (events.length > 0) eventsByDay[key] = events
      }
      ctx.set((current) => ({
        calendar: {
          availability: "available",
          eventsByDay,
          lastRangeEnd: lastDayKey,
          fetchedAt: lastCalendarFetch,
          revision: current.calendar.revision + 1,
        },
      }))
    },

    remindersPreviewState: () => clone(ctx.get().remindersPreview),

    loadRemindersPreview: async () => {
      const platform = ctx.deps.platform
      if (!platform.listReminders) {
        ctx.set({ remindersPreview: { availability: "unsupported", rows: [], loadedAt: 0 } })
        return
      }
      ctx.set({ remindersPreview: { availability: "loading", rows: [], loadedAt: 0 } })
      let result: RemindersResult | { availability: "unsupported" | "unauthorized" }
      try {
        result = (await platform.listReminders({ limit: 200 })) as
          | RemindersResult
          | { availability: "unsupported" | "unauthorized" }
      } catch {
        ctx.set({ remindersPreview: { availability: "error", rows: [], loadedAt: ctx.deps.now() } })
        return
      }
      if (result.availability !== "available") {
        ctx.set({
          remindersPreview: { availability: result.availability, rows: [], loadedAt: ctx.deps.now() },
        })
        return
      }
      const importedIds = readImportedIds()
      const rows = result.reminders.filter((row) => !importedIds.has(row.id))
      ctx.set({
        remindersPreview: { availability: "available", rows, loadedAt: ctx.deps.now() },
      })
    },

    importReminders: (ids: string[]) => {
      if (ids.length === 0) return 0
      const state = ctx.get()
      const preview = state.remindersPreview
      if (preview.availability !== "available") return 0
      const importedIds = readImportedIds()
      const byId = new Map(preview.rows.map((row) => [row.id, row] as const))
      const now = ctx.deps.now()
      const maxOrder = state.tasks.reduce((max, task) => Math.max(max, task.order), 0)
      const created: { id: string; reminderId: string }[] = []
      const newTasks: Task[] = []
      let order = maxOrder
      for (const id of ids) {
        const row = byId.get(id)
        if (!row || importedIds.has(row.id)) continue
        order += 1
        const task = createExternalTask(
          {
            title: row.title.trim() || "未命名提醒",
            notes: row.listTitle ? `导入自提醒事项列表「${row.listTitle}」` : "导入自系统提醒事项",
            plannedDate: row.dueDate ? toKey(new Date(row.dueDate)) : null,
            evening: false,
          },
          { id: ctx.deps.newId(), now: () => now, order },
        )
        if (!task) continue
        created.push({ id: task.id, reminderId: row.id })
        newTasks.push(task)
      }
      if (newTasks.length === 0) return 0
      ctx.set((current) => ({
        tasks: [...current.tasks, ...newTasks],
        undoStack: [
          ...current.undoStack.slice(-19),
          { label: "已导入提醒事项", tasks: newTasks.map(clone) },
        ],
      }))
      // Persist through the coordinator; dedupe ids are remembered only after the
      // writes succeed, so a failed run can be retried without losing rows.
      void Promise.all(newTasks.map((task) => ctx.coordinator.saveTaskNow(task.id))).then((results) => {
        if (!results.every(Boolean)) {
          ctx.notify({ type: "error", message: "部分提醒事项写入失败，请重试" })
          return
        }
        for (const { reminderId } of created) importedIds.add(reminderId)
        writeImportedIds(importedIds)
        ctx.set((current) => ({
          remindersPreview: {
            ...current.remindersPreview,
            rows: current.remindersPreview.rows.filter((row) => !importedIds.has(row.id)),
          },
        }))
        ctx.notify({
          type: "info",
          message: `已导入 ${created.length} 条提醒事项到收件箱`,
          duration: 5500,
          action: { label: "撤销", run: () => void ctx.get().undoLast() },
        })
      })
      return created.length
    },

    externalImportedIds: readImportedIds,
  }
}
