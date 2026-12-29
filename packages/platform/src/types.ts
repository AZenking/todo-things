import type { Theme } from "@todo-things/core"

export const THEME_STORAGE_KEY = "todo-things-v3-theme"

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
}
