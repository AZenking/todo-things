import { createRoot } from "react-dom/client"
import { AppProviders, AppShell, useAppStore } from "@todo-things/app"
import { createWebPlatform } from "@todo-things/platform"
import { createAppStore } from "@todo-things/store"
import { createIndexedDbStorage } from "@todo-things/storage-indexeddb"
import { Toaster } from "@todo-things/ui"
import { showNotice } from "./notifications"
import "./index.css"

function ThemeToaster() {
  const theme = useAppStore((state) => state.theme)
  return <Toaster theme={theme} />
}

const root = document.getElementById("root")
if (!root) throw new Error("Root element missing")

// Transitional desktop persistence: Dexie in the Tauri WebView until the SQLite adapter lands.
const platform = createWebPlatform({ kind: "desktop" })
const storage = createIndexedDbStorage()
const store = createAppStore({ storage, platform, notify: showNotice })

createRoot(root).render(
  <AppProviders store={store} platform={platform}>
    <AppShell />
    <ThemeToaster />
  </AppProviders>,
)
