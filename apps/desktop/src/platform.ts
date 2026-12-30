import { invoke } from "@tauri-apps/api/core"
import { open, save } from "@tauri-apps/plugin-dialog"
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification"
import { createTimerReminderScheduler, createWebPlatform, type PlatformCapabilities } from "@todo-things/platform"

/**
 * Desktop shell platform adapter: WebView theme/foreground behaviour from the shared
 * web adapter, plus native file dialogs through tauri-plugin-dialog, system
 * notifications through tauri-plugin-notification and app-only file bridge commands.
 * Lives in the desktop entry so the Web bundle never pulls Tauri APIs.
 */
export function createDesktopPlatform(): PlatformCapabilities {
  const web = createWebPlatform({ kind: "desktop" })
  return {
    ...web,
    // System notifications through the plugin; timers stay in-page, so reminders fire
    // while the app runs. Exit behaviour needs on-device verification (see ROADMAP).
    reminders: createTimerReminderScheduler({
      storage: localWebStorage(),
      window: typeof window === "undefined" ? null : window,
      canPresent: () => true,
      present: async (item) => {
        let granted = await isPermissionGranted()
        if (!granted) {
          granted = (await requestPermission()) === "granted"
        }
        if (granted) sendNotification({ title: item.title, body: item.body })
      },
      permission: () => "prompt",
      requestPermission: async () => (await requestPermission()) === "granted" ? "granted" : "denied",
    }),
    async saveTextFile(filename, content, _mimeType = "application/json") {
      const path = await save({ defaultPath: filename })
      if (!path) return false
      await invoke("write_backup_file", { path, contents: content })
      return true
    },
    async pickTextFile(options) {
      const picked = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "Todo Things 备份", extensions: ["json"] }],
      })
      if (typeof picked !== "string") return null
      const content = await invoke<string>("read_backup_file", { path: picked })
      const maxBytes = options?.maxBytes
      if (maxBytes !== undefined && content.length > maxBytes) {
        throw new Error(`备份文件超过大小限制（${maxBytes} 字节）`)
      }
      const name = picked.split(/[\\/]/).pop() ?? picked
      return { name, content }
    },
  }
}

/** The WebView's localStorage; a missing window (tests) simply disables the fired log. */
function localWebStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}
