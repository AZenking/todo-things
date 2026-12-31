import { describe, expect, it } from "vitest"
import { calendarQueryRange, groupCalendarEventsByDay, type CalendarEvent } from "@todo-things/core"

// Timezone-independent construction: build epoch ms from local Date parts.
function localMs(y: number, m: number, d: number, h = 0, min = 0): number {
  return new Date(y, m - 1, d, h, min, 0, 0).getTime()
}

function event(partial: Partial<CalendarEvent> & { id: string }): CalendarEvent {
  return {
    title: "事件",
    start: localMs(2026, 1, 1, 9),
    end: localMs(2026, 1, 1, 10),
    isAllDay: false,
    ...partial,
  }
}

describe("groupCalendarEventsByDay", () => {
  it("groups single-day events under their local date and sorts all-day first", () => {
    const events = [
      event({ id: "b", title: "上午会", start: localMs(2026, 1, 1, 9), end: localMs(2026, 1, 1, 10) }),
      event({ id: "a", title: "元旦", isAllDay: true, start: localMs(2026, 1, 1), end: localMs(2026, 1, 2) }),
      event({ id: "c", title: "下午会", start: localMs(2026, 1, 1, 14), end: localMs(2026, 1, 1, 15) }),
    ]
    const grouped = groupCalendarEventsByDay(events, ["2026-01-01", "2026-01-02"])
    expect(grouped.get("2026-01-01")?.map((e) => e.id)).toEqual(["a", "b", "c"])
    expect(grouped.get("2026-01-02")).toEqual([])
  })

  it("expands multi-day events to every requested day they touch", () => {
    const holiday = event({
      id: "h",
      title: "元旦（休）",
      isAllDay: true,
      start: localMs(2026, 1, 1),
      end: localMs(2026, 1, 4), // exclusive → covers Jan 1–3
    })
    const grouped = groupCalendarEventsByDay([holiday], ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"])
    expect(grouped.get("2026-01-01")?.map((e) => e.id)).toEqual(["h"])
    expect(grouped.get("2026-01-02")?.map((e) => e.id)).toEqual(["h"])
    expect(grouped.get("2026-01-03")?.map((e) => e.id)).toEqual(["h"])
    expect(grouped.get("2026-01-04")).toEqual([])
  })

  it("keeps an overnight timed event on both of its days", () => {
    const overnight = event({
      id: "n",
      title: "跨夜值班",
      start: localMs(2026, 1, 1, 23),
      end: localMs(2026, 1, 2, 6),
    })
    const grouped = groupCalendarEventsByDay([overnight], ["2026-01-01", "2026-01-02"])
    expect(grouped.get("2026-01-01")?.map((e) => e.id)).toEqual(["n"])
    expect(grouped.get("2026-01-02")?.map((e) => e.id)).toEqual(["n"])
  })

  it("ignores events outside the requested range and handles empty input", () => {
    const before = event({ id: "x", title: "去年", start: localMs(2025, 12, 31), end: localMs(2025, 12, 31, 23) })
    expect(groupCalendarEventsByDay([before], ["2026-01-01"]).get("2026-01-01")).toEqual([])
    expect(groupCalendarEventsByDay([], ["2026-01-01"]).get("2026-01-01")).toEqual([])
    expect(groupCalendarEventsByDay([], []).size).toBe(0)
  })

  it("bounds pathological spans instead of looping forever", () => {
    const absurd = event({
      id: "z",
      title: "十年事件",
      isAllDay: true,
      start: localMs(2020, 1, 1),
      end: localMs(2040, 1, 1),
    })
    const grouped = groupCalendarEventsByDay([absurd], ["2026-01-01"])
    expect(grouped.get("2026-01-01")?.map((e) => e.id)).toEqual(["z"])
  })
})

describe("calendarQueryRange", () => {
  it("covers from today midnight to the end of the last day", () => {
    const range = calendarQueryRange("2026-01-01", "2026-01-07")
    expect(range.startDate).toBe(localMs(2026, 1, 1))
    expect(range.endDate).toBe(localMs(2026, 1, 8) - 1)
  })
})
