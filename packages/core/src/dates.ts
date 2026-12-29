const pad = (n: number) => String(n).padStart(2, "0")

export function toKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayKey(now: Date = new Date()): string {
  return toKey(now)
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0)
}

export function addDaysKey(key: string, days: number): string {
  const date = parseKey(key)
  date.setDate(date.getDate() + days)
  return toKey(date)
}

export function diffDays(fromKey: string, targetKey: string): number {
  const a = parseKey(fromKey)
  const b = parseKey(targetKey)
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      86_400_000,
  )
}

export function dateText(key: string, today = todayKey()): string {
  if (key === today) return "今天"
  if (key === addDaysKey(today, 1)) return "明天"
  if (key === addDaysKey(today, -1)) return "昨天"
  return parseKey(key).toLocaleDateString("zh-CN", { month: "short", day: "numeric" })
}

export function fullDateText(key: string, today = todayKey()): string {
  if (key === today) return "今天"
  if (key === addDaysKey(today, -1)) return "昨天"
  const date = parseKey(key)
  const sameYear = date.getFullYear() === parseKey(today).getFullYear()
  return date.toLocaleDateString(
    "zh-CN",
    sameYear
      ? { month: "short", day: "numeric", weekday: "short" }
      : { year: "numeric", month: "short", day: "numeric", weekday: "short" },
  )
}

export function headerDateText(key: string): string {
  return parseKey(key).toLocaleDateString("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  })
}

export interface DeadlineInfo {
  text: string
  tone: "danger" | "today" | "muted"
}

export function deadlineInfo(deadline: string, today = todayKey()): DeadlineInfo {
  if (deadline < today) {
    const days = Math.max(1, diffDays(deadline, today))
    return { text: `逾期 ${days} 天`, tone: "danger" }
  }
  if (deadline === today) return { text: "今天截止", tone: "today" }
  const label = deadline === addDaysKey(today, 1) ? "明天" : dateText(deadline, today)
  return { text: `${label}截止`, tone: "muted" }
}

export function plannedDateLabel(
  task: { plannedDate: string | null; evening: boolean; someday: boolean },
  today = todayKey(),
): string | null {
  if (task.plannedDate) {
    if (task.plannedDate === today && task.evening) return "今晚"
    if (task.plannedDate === today) return "今天"
    return dateText(task.plannedDate, today)
  }
  if (task.someday) return "某天"
  return null
}

export function timestampToKey(ts: number): string {
  return toKey(new Date(ts))
}

