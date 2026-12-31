import type { ReminderScheduler, ReminderScheduleItem, ReminderPermission } from "./types"

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">
type TimeoutWindow = Pick<Window, "setTimeout" | "clearTimeout">

export interface TimerReminderSchedulerOptions {
  /** Persists fired keys so a reload does not re-notify. */
  storage?: KeyValueStorage | null
  window?: TimeoutWindow | null
  storageKey?: string
  /** Presents a system notification; the browser/WebView decides the actual channel. */
  present: (item: ReminderScheduleItem) => Promise<void> | void
  /** False when no notification channel exists (capability missing). */
  canPresent?: () => boolean
  permission?: () => ReminderPermission | "prompt"
  requestPermission?: () => Promise<ReminderPermission>
}

/**
 * Scheduler shared by Web and desktop: reminders are one-shot in-page timers that
 * present a system notification when they fire. Timers only run while the app is open;
 * the store surfaces due-but-unfired reminders as an in-app catch-up on the next start
 * (PRD R05: no guaranteed delivery while the page is closed).
 */
export function createTimerReminderScheduler(
  options: TimerReminderSchedulerOptions,
): ReminderScheduler {
  const storageKey = options.storageKey ?? "todo-things-v3-reminder-fired"
  const storage = options.storage ?? null
  const win = options.window ?? null
  const canPresent = options.canPresent ?? (() => true)
  const timers = new Map<string, number>()
  const items = new Map<string, ReminderScheduleItem>()

  const readFired = (): string[] => {
    if (!storage) return []
    try {
      const raw = storage.getItem(storageKey)
      if (!raw) return []
      const parsed = JSON.parse(raw) as unknown
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []
    } catch {
      return []
    }
  }

  const writeFired = (keys: string[]) => {
    if (!storage) return
    try {
      storage.setItem(storageKey, JSON.stringify(keys))
    } catch {
      // Losing the fired log only risks a duplicate notification, never data loss.
    }
  }

  const scheduleTimer = (item: ReminderScheduleItem) => {
    const delay = Math.max(0, item.at - Date.now())
    const handle = win
      ? win.setTimeout(() => void fire(item.key), delay)
      : Number(setTimeout(() => void fire(item.key), delay))
    timers.set(item.key, handle)
  }

  const fire = async (key: string) => {
    const item = items.get(key)
    timers.delete(key)
    items.delete(key)
    if (!item) return
    if (canPresent()) {
      try {
        await options.present(item)
      } catch {
        // Presentation failures never lose the reminder: the store's catch-up still
        // finds it unfired and surfaces it in-app.
        return
      }
    }
    markFiredKey(key)
  }

  function markFiredKey(key: string) {
    const fired = readFired()
    if (!fired.includes(key)) writeFired([...fired.slice(-499), key])
    const handle = timers.get(key)
    if (handle !== undefined) {
      if (win) win.clearTimeout(handle)
      else clearTimeout(handle)
      timers.delete(key)
      items.delete(key)
    }
  }

  return {
    kind: "timer",
    canNotify: canPresent,
    permission: options.permission ?? (() => "unsupported"),
    requestPermission:
      options.requestPermission ?? (async () => (options.permission ? (options.permission() as ReminderPermission) : "unsupported")),
    sync(next: ReminderScheduleItem[]) {
      const keep = new Set(next.map((item) => item.key))
      for (const [key, handle] of [...timers.entries()]) {
        if (keep.has(key)) continue
        if (win) win.clearTimeout(handle)
        else clearTimeout(handle)
        timers.delete(key)
        items.delete(key)
      }
      const fired = new Set(readFired())
      for (const item of next) {
        if (timers.has(item.key) || fired.has(item.key)) continue
        if (item.at <= Date.now()) continue // past-due items are handled by the store catch-up
        items.set(item.key, item)
        scheduleTimer(item)
      }
    },
    firedKeys: readFired,
    markFired: markFiredKey,
  }
}
