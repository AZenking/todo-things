import type {
  Area,
  ChecklistItem,
  ConfirmConfig,
  Heading,
  HeadingDialogState,
  Project,
  RepeatRule,
  SeedData,
  SortOrders,
  Tag,
  Task,
  Theme,
  UndoEntry,
  View,
} from "@todo-things/core"
import type { PlatformCapabilities } from "@todo-things/platform"
import type { StorageSnapshot, TodoStorage } from "@todo-things/storage"
import type { StoreApi } from "zustand"

export type PlannedChoice = "today" | "tonight" | "tomorrow" | "someday" | "anytime" | "date"

export interface NewTaskOptions {
  projectId?: string | null
  areaId?: string | null
  headingId?: string | null
  evening?: boolean
}

export interface AppNotice {
  type: "info" | "success" | "error"
  message: string
  description?: string
  id?: string
  /** Milliseconds, or null to keep the notice until dismissed/replaced. */
  duration?: number | null
  action?: { label: string; run: () => void }
}

export interface StoreDeps {
  storage: TodoStorage
  platform: PlatformCapabilities
  notify: (notice: AppNotice) => void
  now?: () => number
  today?: () => string
  newId?: () => string
  seed?: () => SeedData
  /** IANA zone stored alongside reminder timestamps (informational). */
  timeZone?: () => string
  /**
   * Decides whether a fresh (unseeded) database should be filled with sample data.
   * Desktop uses this to offer a legacy-data migration instead of seeding first.
   */
  shouldAutoSeed?: () => Promise<boolean>
  saveDelayMs?: number
  draftCommitDelayMs?: number
}

export interface AppStoreState {
  ready: boolean
  dbError: string | null
  today: string
  tasks: Task[]
  projects: Project[]
  headings: Heading[]
  tags: Tag[]
  areas: Area[]
  sortOrders: SortOrders
  view: View
  editingId: string | null
  draft: Task | null
  selectedId: string | null
  editorError: string | null
  expandedAnytime: Record<string, boolean>
  theme: Theme
  undoStack: UndoEntry[]
  moveDialogTaskId: string | null
  /** Tag manager dialog (rename/color/delete/create). */
  tagManagerOpen: boolean
  headingDialog: HeadingDialogState | null
  confirmDialog: ConfirmConfig | null
  searchOpen: boolean
  mobileNavOpen: boolean
  focusProjectTitleId: string | null
}

export interface AppStoreActions {
  initialize: () => Promise<void>
  refreshToday: () => void
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  navigate: (view: View) => boolean
  openEditor: (id: string) => boolean
  closeEditor: () => boolean
  newTask: (options?: NewTaskOptions) => boolean
  commitDraft: () => boolean
  updateTask: (id: string, patch: Partial<Task>, options?: { immediate?: boolean }) => Task | null
  completeTask: (id: string) => void
  cancelTask: (id: string) => void
  deleteTask: (id: string) => void
  restoreTask: (id: string) => void
  permanentDeleteTask: (id: string) => Promise<void>
  emptyTrash: () => Promise<void>
  scheduleTask: (id: string, choice: PlannedChoice, date?: string) => boolean
  setDeadline: (id: string, date: string | null) => boolean
  moveTask: (id: string, projectId: string | null) => boolean
  /** Moves a task into an area (clears project/heading) or out to uncategorized (null). */
  moveTaskToArea: (id: string, areaId: string | null) => boolean
  setTaskHeading: (id: string, headingId: string | null) => boolean
  toggleTaskTag: (id: string, tagId: string) => void
  createTagAndToggle: (id: string, name: string) => Promise<void>
  addChecklistItem: (taskId: string, afterItemId?: string) => string
  updateChecklistItem: (
    taskId: string,
    itemId: string,
    patch: Partial<Pick<ChecklistItem, "text" | "done">>,
  ) => void
  removeChecklistItem: (taskId: string, itemId: string) => void
  reorderGroup: (key: string, ids: string[]) => void
  toggleAnytimeExpanded: (key: string) => void
  undoLast: () => Promise<void>
  updateProject: (id: string, patch: Partial<Pick<Project, "name" | "notes" | "tagIds">>) => void
  createHeading: (projectId: string, name: string) => Promise<string | null>
  clearFocusProjectTitle: () => void
  resetSampleData: () => Promise<void>
  /** Creates an empty area, navigates to it, and resolves its id (null on write failure). */
  createArea: () => Promise<string | null>
  /** Creates a project, optionally inside an area. */
  createProject: (options?: { areaId?: string | null }) => Promise<string | null>
  updateArea: (id: string, patch: Partial<Pick<Area, "name" | "notes" | "tagIds">>) => void
  /**
   * Deletes an area after confirmation: its projects and direct tasks move to
   * uncategorized in the same transaction. Undo restores everything.
   */
  deleteArea: (id: string) => Promise<void>
  /** Re-homes a project into an area (or out to standalone with null). */
  moveProject: (id: string, areaId: string | null) => boolean
  /** Sets or clears the repetition rule of an open task. */
  setRepeatRule: (id: string, rule: RepeatRule | null) => boolean
  /** Sets (absolute epoch ms) or clears the task's one-shot reminder. */
  setReminder: (id: string, at: number | null) => boolean
  /** Fires in-app catch-up notices for due, not-yet-fired reminders, then resyncs. */
  checkDueReminders: () => void
  /** Rebuilds the platform reminder schedule from open, unfired, future reminders. */
  syncReminders: () => void
  createTag: (name: string) => Promise<string | null>
  renameTag: (id: string, name: string) => Promise<void>
  setTagColor: (id: string, color: string | null) => Promise<void>
  /** Deletes a tag and strips every reference from tasks, projects and areas atomically. */
  deleteTag: (id: string) => Promise<void>
  openMoveDialog: (taskId: string) => void
  closeMoveDialog: () => void
  openTagManager: () => void
  closeTagManager: () => void
  openHeadingDialog: (state: HeadingDialogState) => void
  closeHeadingDialog: () => void
  openSearch: () => void
  closeSearch: () => void
  setMobileNavOpen: (open: boolean) => void
  /** Commits an open draft, flushes pending writes, and resolves true when all data is persisted. */
  flushForExit: () => Promise<boolean>
  /** Replaces in-memory state with a storage snapshot (used after backup import/migration). */
  applySnapshot: (snapshot: StorageSnapshot) => void
  /** Exports a versioned backup of everything in local storage. Resolves false on failure. */
  exportBackup: () => Promise<boolean>
  /** Runs the backup import flow: pick, validate, preview conflicts, confirm, commit. */
  importBackup: () => Promise<boolean>
  requestConfirm: (config: ConfirmConfig) => void
  closeConfirm: () => void
  confirmResetSample: () => void
  confirmPermanentDelete: (taskId: string) => void
  confirmEmptyTrash: () => void
}

export type AppStore = AppStoreState & AppStoreActions
export type AppStoreApi = StoreApi<AppStore>
