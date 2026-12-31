import type { Theme } from "@todo-things/core"
import { THEME_STORAGE_KEY, type PlatformCapabilities } from "./types"
import { createTimerReminderScheduler } from "./reminders"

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
    async saveTextFile(filename, content, mimeType = "application/json") {
      if (!doc || !win || typeof URL === "undefined" || typeof Blob === "undefined") return false
      const docWithApis = doc.documentElement.ownerDocument
      if (!docWithApis) return false
      const url = URL.createObjectURL(new Blob([content], { type: mimeType }))
      const anchor = docWithApis.createElement("a")
      anchor.href = url
      anchor.download = filename
      anchor.click()
      URL.revokeObjectURL(url)
      return true
    },
    async pickTextFile(options) {
      if (!doc || !doc.documentElement.ownerDocument) return null
      const docWithApis = doc.documentElement.ownerDocument
      const input = docWithApis.createElement("input")
      input.type = "file"
      input.accept = ".json,application/json"
      input.style.display = "none"
      const promise = new Promise<{ name: string; content: string } | null>((resolve, reject) => {
        let settled = false
        const finish = (settle: () => void) => {
          if (settled) return
          settled = true
          input.remove()
          settle()
        }
        input.addEventListener("change", () => {
          const file = input.files?.[0]
          if (!file) return finish(() => resolve(null))
          const maxBytes = options?.maxBytes
          if (maxBytes !== undefined && file.size > maxBytes) {
            return finish(() => reject(new Error(`备份文件超过大小限制（${maxBytes} 字节）`)))
          }
          file
            .text()
            .then((content) => finish(() => resolve({ name: file.name, content })))
            .catch(() => finish(() => resolve(null)))
        })
        // Cancel fires no change event; `cancel` covers browsers that emit it.
        input.addEventListener("cancel", () => finish(() => resolve(null)))
        docWithApis.body.appendChild(input)
        input.click()
      })
      return promise
    },
    scheduleTimeout(handler, timeout) {
      if (win) return win.setTimeout(handler, timeout)
      return Number(setTimeout(handler, timeout))
    },
    clearTimeout(handle) {
      if (win) win.clearTimeout(handle)
      else clearTimeout(handle)
    },
    getSetting(key) {
      try {
        return storage?.getItem(key) ?? null
      } catch {
        return null
      }
    },
    // Web/PWA has no system calendar/reminder access: report availability, not errors.
    async listCalendarEvents() {
      return { availability: "unsupported" as const }
    },
    async listReminders() {
      return { availability: "unsupported" as const }
    },
    setSetting(key, value) {
      try {
        storage?.setItem(key, value)
      } catch {
        // A failed pref write is cosmetic only.
      }
    },
    reminders: createTimerReminderScheduler({
      storage,
      window: win,
      // Browser notifications fire only while the page is open (R05 limitation).
      canPresent: () => typeof Notification !== "undefined",
      present: async (item) => {
        if (typeof Notification === "undefined") return
        new Notification(item.title, { body: item.body, tag: item.key })
      },
      permission() {
        if (typeof Notification === "undefined") return "unsupported"
        return Notification.permission === "granted"
          ? "granted"
          : Notification.permission === "denied"
            ? "denied"
            : "prompt"
      },
      async requestPermission() {
        if (typeof Notification === "undefined") return "unsupported"
        try {
          return (await Notification.requestPermission()) === "granted" ? "granted" : "denied"
        } catch {
          return "denied"
        }
      },
    }),
  }
}
