import { parseKey, toKey } from "./dates"

/**
 * A read-only system calendar event (macOS EventKit via the desktop shell; PRD R03).
 * Times are absolute epoch ms; the UI groups them by LOCAL calendar date. Only the
 * fields the views render are exposed — no event identifiers, attendees or locations.
 */
export interface CalendarEvent {
  /** EventKit stable identifier; never leaves the device and is not rendered. */
  id: string
  title: string
  /** Epoch ms. */
  start: number
  /** Epoch ms, >= start. */
  end: number
  /** All-day events have no wall-clock time and span whole local days. */
  isAllDay: boolean
}

export type CalendarAvailability =
  | "available"
  /** The user has not granted calendar access yet (or denied it). */
  | "unauthorized"
  /** The platform cannot read calendars (Web/PWA). */
  | "unsupported"

/**
 * Groups events by their LOCAL calendar date key. Multi-day events are expanded to
 * every day they touch (a Fri–Mon "元旦假期" appears on Fri, Sat, Sun and Mon) — the
 * Upcoming view shows per-day groups, so per-day presence matches what a user expects
 * to see when scanning each day. All-day and timed events mix freely; sorting within a
 * day puts all-day events first, then start time, then title.
 *
 * `dayKeys` filters and orders the output to the requested days; events starting
 * before the first day still appear on days they overlap.
 */
export function groupCalendarEventsByDay(
  events: CalendarEvent[],
  dayKeys: string[],
): Map<string, CalendarEvent[]> {
  const grouped = new Map<string, CalendarEvent[]>()
  for (const key of dayKeys) grouped.set(key, [])
  if (dayKeys.length === 0) return grouped
  // Local-midnight bounds of the requested window; events are compared per day key.
  const windowStart = parseKey(dayKeys[0]!).getTime() - 43_200_000 // parseKey is noon → back to midnight
  const windowEnd = parseKey(dayKeys[dayKeys.length - 1]!).getTime() + 43_200_000 + 86_400_000
  for (const event of events) {
    if (event.end < windowStart || event.start > windowEnd) continue
    const startDay = toKey(new Date(event.start))
    // EventKit reports all-day end as midnight AFTER the last day (exclusive); subtract
    // a millisecond so the final day itself is included in the expansion.
    const lastDay = toKey(new Date(event.isAllDay ? event.end - 1 : event.end))
    // Walk only across the REQUESTED keys: bounded by dayKeys length, so pathological
    // event spans cannot extend the loop.
    for (const key of dayKeys) {
      if (key >= startDay && key <= lastDay) grouped.get(key)?.push(event)
    }
  }
  const byTitle = (a: CalendarEvent, b: CalendarEvent): number =>
    a.title.localeCompare(b.title, "zh-Hans-CN")
  for (const key of dayKeys) {
    grouped.get(key)?.sort((a, b) => {
      if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1
      return a.start - b.start || byTitle(a, b)
    })
  }
  return grouped
}

/** The calendar day range the views need: today through the last Upcoming day. */
export function calendarQueryRange(today: string, lastDayKey: string): { startDate: number; endDate: number } {
  // parseKey is local noon (DST-safe); shift to local midnight of each boundary day.
  const start = parseKey(today).setHours(0, 0, 0, 0)
  const end = parseKey(lastDayKey).setHours(24, 0, 0, 0) - 1
  return { startDate: start, endDate: end }
}
