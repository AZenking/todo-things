import type { Theme } from "@todo-things/core"
import { THEME_STORAGE_KEY, type PlatformCapabilities } from "./types"

type ThemeStorage = Pick<Storage, "getItem" | "setItem">
type ThemeDocument = Pick<Document, "documentElement">

export interface PlatformOptions {
  kind?: "web" | "desktop"
  themeStorageKey?: string
  storage?: ThemeStorage | null
  document?: ThemeDocument | null
  window?: Window | null
}

function defaultWindow(): Window | null {
  return typeof window === "undefined" ? null : window
}

function defaultDocument(): ThemeDocument | null {
  return typeof document === "undefined" ? null : document
}

function resolveStorage(explicit: ThemeStorage | null | undefined, win: Window | null): ThemeStorage | null {
  if (explicit !== undefined) return explicit
  if (!win) return null
  try {
    return win.localStorage
  } catch {
    return null
  }
}

/** Browser/WebView platform adapter shared by the PWA and the desktop WebView shell. */
export function createWebPlatform(options: PlatformOptions = {}): PlatformCapabilities {
  const kind = options.kind ?? "web"
  const key = options.themeStorageKey ?? THEME_STORAGE_KEY
  const win = options.window !== undefined ? options.window : defaultWindow()
  const doc = options.document !== undefined ? options.document : defaultDocument()
  const storage = resolveStorage(options.storage, win)

  return {
    kind,
    isDesktop: kind === "desktop",
    getTheme(): Theme {
      try {
        return storage?.getItem(key) === "dark" ? "dark" : "light"
      } catch {
        return "light"
      }
    },
    setTheme(theme) {
      try {
        storage?.setItem(key, theme)
      } catch {
        // Storage can be unavailable (private mode / quota); the in-memory theme still applies.
      }
    },
    applyTheme(theme) {
      doc?.documentElement.classList.toggle("dark", theme === "dark")
    },
    subscribeForeground(listener) {
      if (!doc || !win) return () => {}
      const onVisibility = () => {
        if (doc.documentElement.ownerDocument?.visibilityState === "visible") listener()
      }
      const docWithVisibility = doc.documentElement.ownerDocument
      docWithVisibility?.addEventListener("visibilitychange", onVisibility)
      win.addEventListener("focus", listener)
      return () => {
        docWithVisibility?.removeEventListener("visibilitychange", onVisibility)
        win.removeEventListener("focus", listener)
      }
    },
    downloadFile(filename, content, mimeType = "application/json") {
      if (!doc || !win || typeof URL === "undefined" || typeof Blob === "undefined") return
      const docWithApis = doc.documentElement.ownerDocument
      if (!docWithApis) return
      const url = URL.createObjectURL(new Blob([content], { type: mimeType }))
      const anchor = docWithApis.createElement("a")
      anchor.href = url
      anchor.download = filename
      anchor.click()
      URL.revokeObjectURL(url)
    },
    scheduleTimeout(handler, timeout) {
      if (win) return win.setTimeout(handler, timeout)
      return Number(setTimeout(handler, timeout))
    },
    clearTimeout(handle) {
      if (win) win.clearTimeout(handle)
      else clearTimeout(handle)
    },
  }
}
