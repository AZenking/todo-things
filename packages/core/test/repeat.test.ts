import { describe, expect, it } from "vitest"
import {
  describeRepeatRule,
  findSpawnedInstance,
  formatReminderTime,
  isValidRepeatRule,
  localReminderTimestamp,
  makeSpawnedTask,
  nextOccurrence,
  nextOccurrenceForTask,
  reminderDueState,
  reminderKeyOf,
} from "../src/repeat"
import type { RepeatRule, Task } from "../src/types"

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Task",
    notes: "",
    checklist: [],
    tagIds: [],
    projectId: null,
    areaId: null,
    headingId: null,
    repeatRule: null,
    repeatOriginId: null,
    spawnedFromId: null,
    reminder: null,
    plannedDate: "2024-03-10",
    deadlineDate: null,
    evening: false,
    someday: false,
    organized: true,
    status: "open",
    createdAt: 1,
    updatedAt: 1,
    completedAt: null,
    canceledAt: null,
    deletedAt: null,
    previousStatus: null,
    order: 0,
    ...overrides,
  }
}

describe("repeat rule validation", () => {
  const valid: RepeatRule = { anchor: "planned", frequency: "daily", interval: 1 }

  it("accepts well-formed rules", () => {
    expect(isValidRepeatRule(valid)).toBe(true)
    expect(isValidRepeatRule({ ...valid, frequency: "weekly", weekdays: [1, 3] })).toBe(true)
    expect(isValidRepeatRule({ ...valid, frequency: "monthly", dayOfMonth: 31 })).toBe(true)
    expect(isValidRepeatRule({ ...valid, frequency: "yearly", month: 2, dayOfMonth: 29 })).toBe(true)
    expect(isValidRepeatRule({ anchor: "completion", frequency: "weekly", interval: 2 })).toBe(true)
  })

  it("rejects broken rules", () => {
    expect(isValidRepeatRule(null)).toBe(false)
    expect(isValidRepeatRule({ ...valid, anchor: "other" })).toBe(false)
    expect(isValidRepeatRule({ ...valid, frequency: "hourly" })).toBe(false)
    expect(isValidRepeatRule({ ...valid, interval: 0 })).toBe(false)
    expect(isValidRepeatRule({ ...valid, interval: 1.5 })).toBe(false)
    expect(isValidRepeatRule({ ...valid, frequency: "weekly", weekdays: [] })).toBe(false)
    expect(isValidRepeatRule({ ...valid, frequency: "weekly", weekdays: [1, 1] })).toBe(false)
    expect(isValidRepeatRule({ ...valid, frequency: "weekly", weekdays: [7] })).toBe(false)
    expect(isValidRepeatRule({ ...valid, frequency: "monthly", dayOfMonth: 0 })).toBe(false)
    expect(isValidRepeatRule({ ...valid, frequency: "yearly", month: 13 })).toBe(false)
  })
})

describe("nextOccurrence", () => {
  it("advances daily rules by the interval", () => {
    expect(nextOccurrence({ anchor: "planned", frequency: "daily", interval: 1 }, "2024-03-10")).toBe("2024-03-11")
    expect(nextOccurrence({ anchor: "planned", frequency: "daily", interval: 14 }, "2024-03-10")).toBe("2024-03-24")
  })

  it("finds the next selected weekday inside the interval window", () => {
    const monWed: RepeatRule = { anchor: "planned", frequency: "weekly", interval: 1, weekdays: [1, 3] }
    // 2024-03-10 is a Sunday: next is Monday the 11th, then Wednesday, then Monday again.
    expect(nextOccurrence(monWed, "2024-03-10")).toBe("2024-03-11")
    expect(nextOccurrence(monWed, "2024-03-11")).toBe("2024-03-13")
    expect(nextOccurrence(monWed, "2024-03-13")).toBe("2024-03-18")
    // Anchor weekday not in the set still finds the nearest match.
    expect(nextOccurrence({ ...monWed, weekdays: [5] }, "2024-03-11")).toBe("2024-03-15")
    // Without weekdays the anchor weekday repeats in interval weeks.
    expect(nextOccurrence({ anchor: "planned", frequency: "weekly", interval: 2 }, "2024-03-10")).toBe("2024-03-24")
    // The remainder of the anchor week still counts as the first week; spacing stays 2 weeks.
    expect(nextOccurrence({ anchor: "planned", frequency: "weekly", interval: 2, weekdays: [1] }, "2024-03-10")).toBe("2024-03-11")
    expect(nextOccurrence({ anchor: "planned", frequency: "weekly", interval: 2, weekdays: [1] }, "2024-03-11")).toBe("2024-03-25")
  })

  it("clamps month ends and restores the original anchor next month", () => {
    const rule: RepeatRule = { anchor: "planned", frequency: "monthly", interval: 1, dayOfMonth: 31 }
    expect(nextOccurrence(rule, "2024-01-31")).toBe("2024-02-29") // leap year
    expect(nextOccurrence(rule, "2024-02-29")).toBe("2024-03-31") // anchor restored
    expect(nextOccurrence(rule, "2023-01-31")).toBe("2023-02-28") // non-leap
    expect(nextOccurrence(rule, "2023-02-28")).toBe("2023-03-31")
    const midMonth: RepeatRule = { anchor: "planned", frequency: "monthly", interval: 1, dayOfMonth: 5 }
    expect(nextOccurrence(midMonth, "2024-01-20")).toBe("2024-02-05")
    expect(nextOccurrence({ ...midMonth, interval: 3 }, "2024-01-05")).toBe("2024-04-05")
  })

  it("handles yearly rules across year boundaries and leap days", () => {
    const feb29: RepeatRule = { anchor: "planned", frequency: "yearly", interval: 1, month: 2, dayOfMonth: 29 }
    expect(nextOccurrence(feb29, "2024-02-29")).toBe("2025-02-28")
    expect(nextOccurrence(feb29, "2025-02-28")).toBe("2026-02-28")
    expect(nextOccurrence(feb29, "2027-02-28")).toBe("2028-02-29") // leap restores the anchor
    const newYear: RepeatRule = { anchor: "planned", frequency: "yearly", interval: 1, month: 1, dayOfMonth: 1 }
    expect(nextOccurrence(newYear, "2024-12-31" as string)).toBe("2025-01-01")
  })

  it("rejects invalid rules by returning null", () => {
    expect(nextOccurrence({ anchor: "planned", frequency: "daily", interval: 0 }, "2024-03-10")).toBeNull()
  })
})

describe("nextOccurrenceForTask", () => {
  const daily: RepeatRule = { anchor: "planned", frequency: "daily", interval: 1 }
  const completion: RepeatRule = { anchor: "completion", frequency: "daily", interval: 1 }

  it("uses the planned date for fixed cycles", () => {
    const late = task({ plannedDate: "2024-03-01", repeatRule: daily })
    expect(nextOccurrenceForTask(daily, late, "2024-03-10", "2024-03-10")).toBe("2024-03-02")
  })

  it("uses the actual completion date for completion-anchored cycles", () => {
    const t = task({ plannedDate: "2024-03-01", repeatRule: completion })
    expect(nextOccurrenceForTask(completion, t, "2024-03-10", "2024-03-10")).toBe("2024-03-11")
    // Completion-anchored task without a planned date still spawns from completion day.
    const unplanned = task({ plannedDate: null, repeatRule: completion })
    expect(nextOccurrenceForTask(completion, unplanned, "2024-03-10", "2024-03-10")).toBe("2024-03-11")
  })
})

describe("spawned instance helpers", () => {
  const rule: RepeatRule = { anchor: "planned", frequency: "daily", interval: 1 }

  it("makes a spawned task carrying the chain identity but no one-off state", () => {
    const source = task({
      id: "a1",
      repeatRule: rule,
      repeatOriginId: "a1",
      checklist: [{ id: "c", text: "step", done: false }],
      deadlineDate: "2024-03-12",
      evening: true,
      reminder: { at: 5, timeZone: "Asia/Shanghai" },
    })
    const spawned = makeSpawnedTask(source, "2024-03-11", { id: "a2", originId: "a1" }, 99)
    expect(spawned.id).toBe("a2")
    expect(spawned.spawnedFromId).toBe("a1")
    expect(spawned.repeatOriginId).toBe("a1")
    expect(spawned.plannedDate).toBe("2024-03-11")
    expect(spawned.status).toBe("open")
    expect(spawned.checklist).toEqual([])
    expect(spawned.deadlineDate).toBeNull()
    expect(spawned.reminder).toBeNull()
    expect(spawned.completedAt).toBeNull()
    expect(spawned.repeatRule).toBe(rule)
  })

  it("finds the existing instance of the same chain and date (A08 idempotency guard)", () => {
    const spawned = makeSpawnedTask(task({ id: "a1", repeatRule: rule }), "2024-03-11", { id: "a2", originId: "a1" }, 1)
    const tasks = [task({ id: "a1", repeatRule: rule, status: "completed" }), spawned]
    expect(findSpawnedInstance(tasks, "a1", "2024-03-11", "a1")?.id).toBe("a2")
    expect(findSpawnedInstance(tasks, "a1", "2024-03-12", "a1")).toBeUndefined()
    expect(findSpawnedInstance(tasks, "other", "2024-03-11", "a1")).toBeUndefined()
    // A deleted spawned row does not block regeneration.
    expect(findSpawnedInstance([tasks[1]!, { ...spawned, status: "deleted" as const }], "a1", "2024-03-11", "a1")?.status).toBe("open")
  })
})

describe("describeRepeatRule", () => {
  it("renders fixed-cycle and completion texts", () => {
    expect(describeRepeatRule({ anchor: "planned", frequency: "daily", interval: 1 })).toBe("每天")
    expect(describeRepeatRule({ anchor: "planned", frequency: "daily", interval: 3 })).toBe("每 3 天")
    expect(describeRepeatRule({ anchor: "planned", frequency: "weekly", interval: 1, weekdays: [1, 3] })).toBe("每周一、三")
    expect(describeRepeatRule({ anchor: "planned", frequency: "weekly", interval: 1 })).toBe("每周")
    expect(describeRepeatRule({ anchor: "planned", frequency: "weekly", interval: 2, weekdays: [1] })).toBe("每 2 周 · 周一")
    expect(describeRepeatRule({ anchor: "planned", frequency: "monthly", interval: 1, dayOfMonth: 15 })).toBe("每月 15 日")
    expect(describeRepeatRule({ anchor: "planned", frequency: "monthly", interval: 2, dayOfMonth: 1 })).toBe("每 2 月 1 日")
    expect(describeRepeatRule({ anchor: "planned", frequency: "yearly", interval: 1, month: 3, dayOfMonth: 15 })).toBe("每年 3 月 15 日")
    expect(describeRepeatRule({ anchor: "completion", frequency: "daily", interval: 1 })).toBe("完成后 · 每天")
    expect(describeRepeatRule({ anchor: "completion", frequency: "weekly", interval: 1 })).toBe("完成后 · 每周")
  })
})

describe("reminder helpers", () => {
  it("builds absolute timestamps from local date and minute-of-day", () => {
    const at = localReminderTimestamp("2024-03-10", 20 * 60)
    const d = new Date(at)
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2024, 2, 10, 20, 0])
    expect(localReminderTimestamp("2024-03-10", 9 * 60 + 30)).toBe(localReminderTimestamp("2024-03-10", 570))
  })

  it("classifies upcoming, due and overdue states", () => {
    const now = localReminderTimestamp("2024-03-10", 12 * 60)
    expect(reminderDueState(now + 60_000, now)).toBe("upcoming")
    expect(reminderDueState(now - 60_000, now)).toBe("due")
    expect(reminderDueState(now - 25 * 3_600_000, now)).toBe("overdue")
  })

  it("formats reminder times relative to today", () => {
    const todayEight = localReminderTimestamp("2024-03-10", 20 * 60)
    const tomorrowNine = localReminderTimestamp("2024-03-11", 9 * 60)
    const later = localReminderTimestamp("2025-01-02", 8 * 60 + 30)
    expect(formatReminderTime(todayEight, todayEight - 1000)).toBe("今天 20:00")
    expect(formatReminderTime(tomorrowNine, todayEight)).toBe("明天 09:00")
    expect(formatReminderTime(later, todayEight)).toContain("2025")
    expect(formatReminderTime(later, todayEight)).toContain("08:30")
  })

  it("keys reminders per task and timestamp", () => {
    const t = task({ reminder: { at: 42, timeZone: "UTC" } })
    expect(reminderKeyOf(t)).toBe("t1:42")
    expect(reminderKeyOf(task())).toBeNull()
  })
})
