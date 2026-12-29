import { createContext, useContext, type ReactNode } from "react"
import { useStore } from "zustand"
import type { PlatformCapabilities } from "@todo-things/platform"
import type { AppStore, AppStoreApi } from "@todo-things/store"

const StoreContext = createContext<AppStoreApi | null>(null)
const PlatformContext = createContext<PlatformCapabilities | null>(null)

export function AppProviders({
  store,
  platform,
  children,
}: {
  store: AppStoreApi
  platform: PlatformCapabilities
  children: ReactNode
}) {
  return (
    <StoreContext.Provider value={store}>
      <PlatformContext.Provider value={platform}>{children}</PlatformContext.Provider>
    </StoreContext.Provider>
  )
}

export function useAppStore<T>(selector: (state: AppStore) => T): T {
  const store = useContext(StoreContext)
  if (!store) throw new Error("useAppStore must be used inside AppProviders")
  return useStore(store, selector)
}

export function useAppStoreApi(): AppStoreApi {
  const store = useContext(StoreContext)
  if (!store) throw new Error("useAppStoreApi must be used inside AppProviders")
  return store
}

export function usePlatform(): PlatformCapabilities {
  const platform = useContext(PlatformContext)
  if (!platform) throw new Error("usePlatform must be used inside AppProviders")
  return platform
}
