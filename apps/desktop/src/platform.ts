import { invoke } from "@tauri-apps/api/core"
import { open, save } from "@tauri-apps/plugin-dialog"
import { createWebPlatform, type PlatformCapabilities } from "@todo-things/platform"

/**
 * Desktop shell platform adapter: WebView theme/foreground behaviour from the shared
 * web adapter, plus native file dialogs through tauri-plugin-dialog and app-only file
 * bridge commands. Lives in the desktop entry so the Web bundle never pulls Tauri APIs.
 */
export function createDesktopPlatform(): PlatformCapabilities {
  const web = createWebPlatform({ kind: "desktop" })
  return {
    ...web,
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
