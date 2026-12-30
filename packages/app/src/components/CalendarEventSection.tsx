import { ListChecks, Sparkles } from "lucide-react"
import { useAppStore } from "@/store"
import type { CalendarEvent } from "@todo-things/core"

function formatTime(event: CalendarEvent): string {
  if (event.isAllDay) return "全天"
  const start = new Date(event.start)
  const end = new Date(event.end)
  const fmt = (date: Date) =>
    `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
  // Same-day timed events read "09:00–10:00"; multi-day ones carry the end date.
  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate()
  const endTime = sameDay ? fmt(end) : `${end.getMonth() + 1}/${end.getDate()} ${fmt(end)}`
  return `${fmt(start)}–${endTime}`
}

/**
 * Read-only system calendar events for one local day (phase 5). Visually quieter than
 * tasks (muted text, no checkbox, no sorting, excluded from counts/search). Hidden
 * entirely when unavailable, denied, or the day has no events.
 */
export function CalendarEventSection({ dayKey, compact = false }: { dayKey: string; compact?: boolean }) {
  const availability = useAppStore((state) => state.calendar.availability)
  const eventsByDay = useAppStore((state) => state.calendar.eventsByDay)
  const revision = useAppStore((state) => state.calendar.revision)
  void revision

  if (availability !== "available") return null
  const events = eventsByDay[dayKey]
  if (!events || events.length === 0) return null

  return (
    <div
      data-testid={`calendar-events-${dayKey}`}
      aria-label="日历事件"
      className={compact ? "mb-1 flex flex-col gap-0.5" : "mb-2 flex flex-col gap-1"}
    >
      {events.map((event) => (
        <div
          key={event.id}
          className="flex items-center gap-2 rounded-md px-2 py-1 text-[14px] leading-5 text-muted md:min-h-[26px] md:text-[13px]"
          title={`日历事件（只读）：${event.title}`}
        >
          {event.isAllDay ? (
            <Sparkles className="size-3 shrink-0 text-hint" strokeWidth={1.8} />
          ) : (
            <ListChecks className="size-3 shrink-0 text-hint" strokeWidth={1.8} />
          )}
          <span className="min-w-0 flex-1 truncate">{event.title}</span>
          <span className="shrink-0 text-[12px] leading-4 text-hint tabular-nums">{formatTime(event)}</span>
        </div>
      ))}
    </div>
  )
}
