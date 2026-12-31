import type { SeedData } from "@todo-things/core"
import type { SaveCoordinator } from "./save-coordinator"
import type { AppNotice, AppStore, StoreDeps } from "./types"

export interface ResolvedDeps
  extends Omit<
    StoreDeps,
    "now" | "today" | "newId" | "seed" | "timeZone" | "shouldAutoSeed" | "saveDelayMs" | "draftCommitDelayMs"
  > {
    now: () => number
    today: () => string
    newId: () => string
    seed: () => SeedData
    timeZone: () => string
    shouldAutoSeed: () => Promise<boolean>
  saveDelayMs: number
  draftCommitDelayMs: number
}

export interface DraftTimerState {
  handle: number | null
}

export interface StoreContext {
  get: () => AppStore
  set: (partial: Partial<AppStore> | ((state: AppStore) => Partial<AppStore>)) => void
  deps: ResolvedDeps
  coordinator: SaveCoordinator
  notify: (notice: AppNotice) => void
  draftTimer: DraftTimerState
  /** Timer handles for completion-ghost expiry (module-lifetime, not reactive). */
  ghostTimers: Map<string, number>
  initializing: { value: boolean }
}
