import { addDaysKey, parseKey } from "./dates"
import type { RepeatFrequency, RepeatRule, Task } from "./types"

const pad = (n: number) => String(n).padStart(2, "0")

const WEEKDAY_TEXT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

/**
 * Structural validation of a persisted or imported repeat rule. Extra optional fields on
 * other frequencies are tolerated (they are ignored by computation).
 */
export function isValidRepeatRule(rule: unknown): rule is RepeatRule {
  if (typeof rule !== "object" || rule === null || Array.isArray(rule)) return false
  const r = rule as Record<string, unknown>
  if (r.anchor !== "planned" && r.anchor !== "completion") return false
  if (!["daily", "weekly", "monthly", "yearly"].includes(String(r.frequency))) return false
  if (typeof r.interval !== "number" || !Number.isInteger(r.interval) || r.interval < 1 || r.interval > 999) {
    return false
  }
  if (r.weekdays !== undefined) {
    if (
      !Array.isArray(r.weekdays) ||
      r.weekdays.length === 0 ||
      !r.weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) ||
      new Set(r.weekdays).size !== r.weekdays.length
    ) {
      return false
    }
  }
  if (r.dayOfMonth !== undefined && (typeof r.dayOfMonth !== "number" || !Number.isInteger(r.dayOfMonth) || r.dayOfMonth < 1 || r.dayOfMonth > 31)) {
    return false
  }
  if (r.month !== undefined && (typeof r.month !== "number" || !Number.isInteger(r.month) || r.month < 1 || r.month > 12)) {
    return false
  }
  return true
}

/**
 * Next occurrence strictly after `anchorKey` (local YYYY-MM-DD), following PRD R05:
 * month/year ends without the target day clamp to the period end and later periods keep
 * the original anchor (dayOfMonth/month stay in the rule), Feb 29 rolls to Feb 28 in
 * non-leap years and restores itself on the next leap year.
 */
export function nextOccurrence(rule: RepeatRule, anchorKey: string): string | null {
  if (!isValidRepeatRule(rule)) return null
  const step = Math.max(1, rule.interval)
  const anchor = parseKey(anchorKey)
  switch (rule.frequency) {
    case "daily":
      return addDaysKey(anchorKey, step)
    case "weekly": {
      const weekdays =
        rule.weekdays && rule.weekdays.length > 0
          ? [...rule.weekdays].sort((a, b) => a - b)
          : [anchor.getDay()]
      // Weeks are counted from the anchor's week (Sunday-based, like the weekday numbers),
      // so interval 2 matches only in every second week, not the nearest weekday.
      const anchorWeekStart = anchor.getTime() - anchor.getDay() * 86_400_000
      for (let offset = 1; offset <= 7 * step; offset += 1) {
        const candidate = addDaysKey(anchorKey, offset)
        const parsed = parseKey(candidate)
        const weekOffset = Math.round((parsed.getTime() - parsed.getDay() * 86_400_000 - anchorWeekStart) / (7 * 86_400_000))
        if (weekdays.includes(parsed.getDay()) && weekOffset % step === 0) return candidate
      }
      return null
    }
    case "monthly": {
      const monthIndex = anchor.getMonth() + step
      const year = anchor.getFullYear() + Math.floor(monthIndex / 12)
      const month = (monthIndex % 12) + 1
      const day = rule.dayOfMonth ?? anchor.getDate()
      const clamped = Math.min(day, daysInMonth(year, month))
      return `${year}-${pad(month)}-${pad(clamped)}`
    }
    case "yearly": {
      const year = anchor.getFullYear() + step
      const month = rule.month ?? anchor.getMonth() + 1
      const day = rule.dayOfMonth ?? anchor.getDate()
      const clamped = Math.min(day, daysInMonth(year, month))
      return `${year}-${pad(month)}-${pad(clamped)}`
    }
  }
}

/**
 * Occurrence date the next instance should carry when `task` (carrying `rule`) ends.
 * Planned-anchor rules repeat from the instance's planned date; completion-anchor rules
 * repeat from the actual completion date (PRD R05).
 */
export function nextOccurrenceForTask(rule: RepeatRule, task: Task, completedDateKey: string, today: string): string | null {
  const anchor = rule.anchor === "completion" ? completedDateKey : (task.plannedDate ?? today)
  return nextOccurrence(rule, anchor)
}

/**
 * The existing open instance of the same repetition chain already carrying `plannedDate`.
 * Used as the idempotency guard: completing the same occurrence twice (offline or after
 * undo/retry) must not create a second next instance (PRD A08).
 */
export function findSpawnedInstance(
  tasks: Task[],
  originId: string,
  plannedDate: string,
  excludeId?: string,
): Task | undefined {
  return tasks.find(
    (task) =>
      task.id !== excludeId &&
      task.repeatOriginId === originId &&
      task.plannedDate === plannedDate &&
      task.status !== "deleted",
  )
}

/** Auto-generated instance inheriting the rule and chain identity, none of the one-off state. */
export function makeSpawnedTask(
  task: Task,
  plannedDate: string,
  ids: { id: string; originId: string },
  now: number,
): Task {
  return {
    ...task,
    id: ids.id,
    title: task.title,
    notes: "",
    checklist: [],
    plannedDate,
    repeatOriginId: ids.originId,
    spawnedFromId: task.id,
    // The next occurrence starts unorganized beyond its date and carries no reminder:
    // reminders are per instance and never inherited.
    deadlineDate: null,
    evening: false,
    someday: false,
    organized: !!(plannedDate || task.projectId || task.areaId),
    status: "open",
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    canceledAt: null,
    deletedAt: null,
    previousStatus: null,
    reminder: null,
    order: task.order,
  }
}

/** Human-readable rule text like 「每周一、周三」 or 「完成后 · 每 2 天」. */
export function describeRepeatRule(rule: RepeatRule): string {
  if (!isValidRepeatRule(rule)) return "重复"
  const step = Math.max(1, rule.interval)
  const prefix = rule.anchor === "completion" ? "完成后" : ""
  const count = step > 1 ? `每 ${step} ` : "每"
  switch (rule.frequency) {
    case "daily":
      return joinParts(prefix, step > 1 ? `每 ${step} 天` : "每天")
    case "weekly": {
      const weekdays =
        rule.weekdays && rule.weekdays.length > 0
          ? [...rule.weekdays].sort((a, b) => a - b).map((d) => WEEKDAY_TEXT[d] ?? "").join("、")
          : ""
      // 「每周一、三」 mirrors the Things 3 label style.
      if (step === 1) return joinParts(prefix, weekdays ? `每周${weekdays.replaceAll("周", "")}` : "每周")
      return joinParts(prefix, `每 ${step} 周${weekdays ? ` · ${weekdays}` : ""}`)
    }
    case "monthly": {
      const day = rule.dayOfMonth ? `${rule.dayOfMonth} 日` : ""
      return joinParts(prefix, step === 1 ? `每月 ${day}`.trim() : `${count}月 ${day}`.trim())
    }
    case "yearly": {
      if (rule.month === undefined && rule.dayOfMonth === undefined) {
        return joinParts(prefix, step === 1 ? "每年" : `${count}年`)
      }
      const month = rule.month ?? 1
      const day = rule.dayOfMonth ?? 1
      return joinParts(prefix, step === 1 ? `每年 ${month} 月 ${day} 日` : `${count}年 ${month} 月 ${day} 日`)
    }
  }
}

function joinParts(prefix: string, body: string): string {
  return prefix ? `${prefix} · ${body}` : body
}

export type ReminderDueState = "upcoming" | "due" | "overdue"

/** due: reached within the last day; overdue: reached more than a day ago. */
export function reminderDueState(at: number, now: number): ReminderDueState {
  if (at > now) return "upcoming"
  return now - at < 86_400_000 ? "due" : "overdue"
}

/** Local wall-clock date + minute-of-day → absolute epoch ms (the stored form). */
export function localReminderTimestamp(dateKey: string, minuteOfDay: number): number {
  const date = parseKey(dateKey)
  date.setHours(Math.floor(minuteOfDay / 60), minuteOfDay % 60, 0, 0)
  return date.getTime()
}

export function reminderKeyOf(task: Task): string | null {
  return task.reminder ? `${task.id}:${task.reminder.at}` : null
}

/** Short reminder text like 「今天 20:00」「明天 09:00」「1月2日 08:30」. */
export function formatReminderTime(at: number, now: number = Date.now()): string {
  const today = new Date(now)
  const target = new Date(at)
  const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const time = `${pad(target.getHours())}:${pad(target.getMinutes())}`
  const tKey = keyOf(target)
  if (tKey === keyOf(today)) return `今天 ${time}`
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  if (tKey === keyOf(tomorrow)) return `明天 ${time}`
  const sameYear = target.getFullYear() === today.getFullYear()
  const date = target.toLocaleDateString("zh-CN", {
    ...(sameYear ? {} : { year: "numeric" }),
    month: "short",
    day: "numeric",
  })
  return `${date} ${time}`
}

export type { RepeatFrequency }
