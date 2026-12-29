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
  downloadFile(filename: string, content: string, mimeType?: string): void
  scheduleTimeout(handler: () => void, timeout: number): number
  clearTimeout(handle: number): void
}
