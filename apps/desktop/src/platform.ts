import { invoke } from "@tauri-apps/api/core"
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification"
import { createTimerReminderScheduler, createWebPlatform, type PlatformCapabilities } from "@todo-things/platform"

/**
 * Desktop shell platform adapter: WebView theme/foreground behaviour from the shared
 * web adapter, system notifications through tauri-plugin-notification, native file
 * dialogs through Rust-side commands (M5: the JS-async plugin panel never displayed in
 * this environment), reminders and app-only file bridge commands. Lives in the desktop
 * entry so the Web bundle never pulls Tauri APIs.
 */
export function createDesktopPlatform(): PlatformCapabilities {
  const web = createWebPlatform({ kind: "desktop" })
  return {
    ...web,
    // System notifications through the plugin; timers stay in-page, so reminders fire
    // while the app runs.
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
    getQuickEntryShortcut() {
      return invoke<string>("get_quick_entry_shortcut")
    },
    async setQuickEntryShortcut(shortcut) {
      return await invoke<string>("set_global_shortcut", { shortcut })
    },
    async saveTextFile(filename, content, _mimeType = "application/json") {
      return await invoke<boolean>("save_text_file_dialog", { filename, contents: content })
    },
    async pickTextFile(options) {
      const content = await invoke<string | null>("pick_text_file_dialog")
      if (content === null) return null
      const maxBytes = options?.maxBytes
      if (maxBytes !== undefined && content.length > maxBytes) {
        throw new Error(`备份文件超过大小限制（${maxBytes} 字节）`)
      }
      // The panel reports no filename through this bridge; the importer does not use it.
      return { name: "backup.json", content }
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
