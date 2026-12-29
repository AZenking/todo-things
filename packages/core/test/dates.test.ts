import { describe, expect, it } from "vitest"
import {
  addDaysKey,
  dateText,
  deadlineInfo,
  diffDays,
  parseKey,
  plannedDateLabel,
  timestampToKey,
  toKey,
  todayKey,
} from "../src/dates"

describe("date keys", () => {
  it("formats local calendar dates and parses them at local noon", () => {
    expect(toKey(new Date(2024, 1, 29, 23, 59))).toBe("2024-02-29")
    expect(toKey(new Date(2025, 0, 1, 0, 0))).toBe("2025-01-01")
    const parsed = parseKey("2024-02-29")
    expect(parsed.getFullYear()).toBe(2024)
    expect(parsed.getMonth()).toBe(1)
    expect(parsed.getDate()).toBe(29)
    expect(parsed.getHours()).toBe(12)
  })

  it("uses the supplied clock for todayKey", () => {
    expect(todayKey(new Date(2024, 11, 31, 23, 30))).toBe("2024-12-31")
    expect(todayKey(new Date(2025, 0, 1, 0, 5))).toBe("2025-01-01")
  })

  it("crosses day, month, year and leap boundaries", () => {
    expect(addDaysKey("2024-02-28", 1)).toBe("2024-02-29")
    expect(addDaysKey("2024-02-29", 1)).toBe("2024-03-01")
    expect(addDaysKey("2023-02-28", 1)).toBe("2023-03-01")
    expect(addDaysKey("2024-12-31", 1)).toBe("2025-01-01")
    expect(addDaysKey("2025-01-01", -1)).toBe("2024-12-31")
    expect(addDaysKey("2024-01-31", 1)).toBe("2024-02-01")
    expect(addDaysKey("2024-04-30", 1)).toBe("2024-05-01")
  })

  it("keeps calendar-day arithmetic across daylight saving transitions", () => {
    // US DST starts 2024-03-10 and EU DST starts 2024-03-31; noon anchoring avoids 23/25h days.
    expect(addDaysKey("2024-03-09", 1)).toBe("2024-03-10")
    expect(addDaysKey("2024-03-09", 2)).toBe("2024-03-11")
    expect(addDaysKey("2024-03-30", 2)).toBe("2024-04-01")
    expect(addDaysKey("2024-11-02", 2)).toBe("2024-11-04")
    expect(diffDays("2024-03-09", "2024-03-11")).toBe(2)
    expect(diffDays("2024-11-03", "2024-11-04")).toBe(1)
    expect(diffDays("2024-02-28", "2024-03-01")).toBe(2)
  })

  it("renders relative date text", () => {
    const today = "2024-03-10"
    expect(dateText("2024-03-10", today)).toBe("今天")
    expect(dateText("2024-03-11", today)).toBe("明天")
    expect(dateText("2024-03-09", today)).toBe("昨天")
    expect(timestampToKey(new Date(2024, 2, 10, 12).getTime())).toBe("2024-03-10")
  })

  it("marks deadline day as today, not overdue, and counts overdue days from the next day", () => {
    expect(deadlineInfo("2024-03-10", "2024-03-10")).toEqual({ text: "今天截止", tone: "today" })
    expect(deadlineInfo("2024-03-11", "2024-03-10").text).toBe("明天截止")
    expect(deadlineInfo("2024-03-09", "2024-03-10")).toEqual({ text: "逾期 1 天", tone: "danger" })
    expect(deadlineInfo("2024-03-01", "2024-03-10")).toEqual({ text: "逾期 9 天", tone: "danger" })
  })

  it("labels planned dates and evening only for today", () => {
    const today = "2024-03-10"
    expect(plannedDateLabel({ plannedDate: today, evening: true, someday: false }, today)).toBe("今晚")
    expect(plannedDateLabel({ plannedDate: today, evening: false, someday: false }, today)).toBe("今天")
    expect(plannedDateLabel({ plannedDate: "2024-03-11", evening: true, someday: false }, today)).toBe("明天")
    expect(plannedDateLabel({ plannedDate: null, evening: false, someday: true }, today)).toBe("某天")
    expect(plannedDateLabel({ plannedDate: null, evening: false, someday: false }, today)).toBeNull()
  })
})
