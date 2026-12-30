import type { Theme } from "@todo-things/core"

export const THEME_STORAGE_KEY = "todo-things-v3-theme"

export interface ReminderScheduleItem {
  /** Stable identity (`taskId:reminderAt`) used for dedupe and the fired log. */
  key: string
  /** Absolute epoch ms. */
  at: number
  title: string
  body: string
}

export type ReminderPermission = "granted" | "denied" | "unsupported"

/**
 * Reminder scheduling capability. The store rebuilds the whole schedule on every
 * relevant change; implementations cancel anything not in the list, so rescheduling is
 * always idempotent and old timers never survive a schedule change.
 */
export interface ReminderScheduler {
  readonly kind: string
  /** Whether a notification channel exists at all. */
  canNotify(): boolean
  permission(): ReminderPermission | "prompt"
  requestPermission(): Promise<ReminderPermission>
  /** Replaces the schedule; items already fired or past due are ignored. */
  sync(items: ReminderScheduleItem[]): void
  /** Keys already presented, persisted so reloads do not re-notify. */
  firedKeys(): string[]
  markFired(key: string): void
}

/**
 * Capabilities that differ between Web and desktop shells. The store only talks to this
 * interface; entry points decide which adapter to construct.
 */
export interface PlatformCapabilities {
  readonly kind: "web" | "desktop"
  readonly isDesktop: boolean
  getTheme(): Theme
  setTheme(theme: Theme): void
  applyTheme(theme: Theme): void
  subscribeForeground(listener: () => void): () => void
  /** Persists a text file for the user. Web: browser download; desktop: native save dialog. */
  saveTextFile(filename: string, content: string, mimeType?: string): Promise<boolean>
  /**
   * Lets the user choose a local text file. Resolves null when the dialog is cancelled.
   * Content larger than `maxBytes` rejects so callers can report it.
   */
  pickTextFile(options?: { maxBytes?: number }): Promise<{ name: string; content: string } | null>
  scheduleTimeout(handler: () => void, timeout: number): number
  clearTimeout(handle: number): void
  /** Reminder scheduling; null when the shell has no capability. */
  reminders: ReminderScheduler | null
  /** Device-local key/value settings (theme, UI prefs). Returns null when unset. */
  getSetting(key: string): string | null
  setSetting(key: string, value: string): void
  /**
   * Desktop Quick Entry global shortcut: the current binding ("" = disabled) or null
   * when the platform has no Quick Entry support (Web/PWA). setQuickEntryShortcut
   * registers and persists the new binding; a rejected promise keeps the old one.
   */
  getQuickEntryShortcut?(): Promise<string>
  setQuickEntryShortcut?(shortcut: string): Promise<string>
}
