import type {
  Area,
  CalendarEvent,
  ThemePreference,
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
  /** Pre-fills the draft title (⌘V text fallback). */
  title?: string
  /**
   * Files the new task straight into the Inbox whatever the current view is (Things:
   * drop the Magic Plus button on the Inbox corner target): no container, no date,
   * unorganized.
   */
  inbox?: boolean
  /** Insert position for a task created by dropping the mobile "+" between two rows. */
  placement?: NewTaskPlacement
}

export interface NewTaskPlacement {
  /** Rendered task group (the TaskList `groupKey`) whose order receives the task. */
  groupKey: string
  /** Task the new row sits above; null appends to the end of the group. */
  beforeId: string | null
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
  /** Where the current draft sits in its list (mobile "+" drop); null = list end. */
  draftPlacement: NewTaskPlacement | null
  selectedId: string | null
  editorError: string | null
  expandedAnytime: Record<string, boolean>
  theme: Theme
  /** Light/dark/system; "system" follows the OS and updates `theme` live. */
  themePreference: ThemePreference
  /** READ-ONLY system calendar events grouped by local day (phase 5). */
  calendar: CalendarState
  /** Reminder-import preview (read-only source; phase 5). */
  remindersPreview: RemindersPreviewState
  undoStack: UndoEntry[]
  moveDialogTaskIds: string[]
  /** Tag manager dialog (rename/color/delete/create). */
  tagManagerOpen: boolean
  headingDialog: HeadingDialogState | null
  confirmDialog: ConfirmConfig | null
  searchOpen: boolean
  mobileNavOpen: boolean
  focusProjectTitleId: string | null
  /**
   * Completed rows still lingering in execution views (Things 3 ~2s fade-out).
   * Store-managed timers remove entries; undo of a completion clears them.
   */
  completionGhosts: Record<string, true>
  /** Multi-selection (PRD R04): ordered task ids currently selected. */
  selection: string[]
  /** First clicked row of the current selection; Shift extends from here. */
  selectionAnchorId: string | null
  /**
   * 活动任务（主人裁定 2026-12-31）：单击行设置，驱动行高亮与底部 dock 的日历/移动
   * 目标。显式持久，不随 DOM 焦点丢失；点空白/Esc/切视图清除，点其他行转移。
   */
  activeTaskId: string | null
  /** Mobile multi-select mode: row taps toggle selection instead of opening. */
  multiSelect: boolean
  /** Ordered visible task ids of the current view (registry for ⌘A and ↑/↓). */
  visibleOrder: string[]
  /** Per-group registry feeding `visibleOrder` (views render several TaskLists). */
  visibleOrderMap: Record<string, string[]>
  /** Internal copy buffer (⌘C duplicates selected tasks; ⌘V pastes them). */
  clipboardTaskIds: string[]
  /** Device-local UI prefs (sidebar sections), persisted via the platform. */
  uiPrefs: UiPrefs
  /** Session search history, most recent first. */
  recentSearches: string[]
  /** Task→project conversion preview dialog. */
  convertDialogTaskId: string | null
  /** Settings dialog. */
  settingsOpen: boolean
}

export interface UiPrefs {
  showTags: boolean
  showAreas: boolean
  /** Show read-only system calendar events in Today/Upcoming (phase 5, default on). */
  showCalendarEvents: boolean
}

export type CalendarAvailability = "available" | "unsupported" | "unauthorized" | "unavailable-error"

export interface CalendarState {
  availability: CalendarAvailability
  /** Local day key → events touching that day (sorted all-day first). */
  eventsByDay: Record<string, CalendarEvent[]>
  /** Last range end requested (rate-limit key). */
  lastRangeEnd?: string
  fetchedAt?: number
  revision: number
}

export interface RemindersPreviewState {
  availability: CalendarAvailability | "loading" | "error"
  rows: { id: string; title: string; dueDate: number | null; dueHasTime: boolean; listTitle: string | null }[]
  loadedAt: number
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
  restoreTask: (id: string, options?: { silent?: boolean }) => void
  /**
   * Merges tasks created by another desktop window (Quick Entry) that wrote the same
   * SQLite database directly. No undo entry: the rows were persisted elsewhere; the
   * coordinator marks them clean and reminders re-sync.
   */
  importExternalTasks: (tasks: Task[]) => void
  /**
   * Creates an Inbox task from an external entry point (deep link `add`): persists
   * through the coordinator with a normal undo entry, never opens the editor, and
   * works from every view.
   */
  createExternalTask: (input: { title: string; notes?: string; plannedDate?: string | null; evening?: boolean }) => boolean
  permanentDeleteTask: (id: string) => Promise<void>
  emptyTrash: () => Promise<void>
  scheduleTask: (id: string, choice: PlannedChoice, date?: string) => boolean
  setDeadline: (id: string, date: string | null) => boolean
  moveTask: (id: string, projectId: string | null) => boolean
  /** Moves a task into an area (clears project/heading) or out to uncategorized (null). */
  moveTaskToArea: (id: string, areaId: string | null) => boolean
  setTaskHeading: (id: string, headingId: string | null) => boolean
  /**
   * Editor tag picker (single-select, owner decision 2026-12-30): sets the task's own
   * tags to exactly [tagId]; null clears them. Inherited project/area tags are
   * display-only and never written here.
   */
  setTaskOwnTag: (id: string, tagId: string | null) => void
  /** Creates the tag when missing, then sets it as the task's single own tag. */
  createTagAndSet: (id: string, name: string) => Promise<void>
  addChecklistItem: (taskId: string, afterItemId?: string) => string
  updateChecklistItem: (
    taskId: string,
    itemId: string,
    patch: Partial<Pick<ChecklistItem, "text" | "done">>,
  ) => void
  removeChecklistItem: (taskId: string, itemId: string) => void
  /** `recordUndo: false` writes the order without an undo entry (draft drop placement). */
  reorderGroup: (key: string, ids: string[], options?: { recordUndo?: boolean }) => void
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
  /** 确认删除项目（主人裁定 2026-12-31）：任务保留（清 projectId/headingId），可撤销。 */
  deleteProject: (id: string) => Promise<void>
  /** 重命名 heading 分组（项目页 ⋯ 菜单，主人裁定 2026-12-31）。 */
  updateHeading: (id: string, name: string) => Promise<void>
  /** 删除 heading 分组：组内任务保留在项目（清 headingId），可撤销。 */
  deleteHeading: (id: string) => Promise<void>
  /** 完成项目（GAP-08）：侧栏隐藏，可撤销/重新打开。 */
  completeProject: (id: string) => Promise<void>
  reopenProject: (id: string) => Promise<void>
  /** 复制项目为新 id 的完整副本（标题/备注/标签/headings/任务），可撤销。 */
  duplicateProject: (id: string) => Promise<void>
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
  closeMoveDialog: () => void
  openTagManager: () => void
  closeTagManager: () => void
  openHeadingDialog: (state: HeadingDialogState) => void
  closeHeadingDialog: () => void
  openSearch: () => void
  closeSearch: () => void
  pushRecentSearch: (query: string) => void
  /**
   * Registers one rendered task group's visible order (selection/keyboard anchor).
   * Groups unregister when they send an empty list.
   */
  updateVisibleOrder: (groupKey: string, ids: string[]) => void
  /**
   * Row click with modifiers: plain click opens (or, in multi-select mode, toggles);
   * meta toggles the row; shift selects the range from the anchor.
   */
  rowClickSelect: (id: string, modifiers: { meta: boolean; shift: boolean }) => void
  /**
   * Left swipe on a row (Things iPhone): enters multi-select and adds the row. Unlike a
   * meta click it never toggles a row off — swiping a selected row keeps it selected.
   */
  swipeSelect: (id: string) => void
  /** Enters/leaves mobile multi-select mode (leaving clears the selection). */
  setMultiSelect: (on: boolean) => void
  /** Selects every currently visible task. */
  selectAllVisible: () => void
  clearSelection: () => void
  setActiveTask: (id: string | null) => void
  batchComplete: () => boolean
  batchCancel: () => boolean
  batchDelete: () => boolean
  /**
   * Batch move: exactly one of projectId/areaId is the target, headingId optional.
   * Ids default to the current selection; the move dialog passes its captured ids so
   * the op is immune to selection changes made while the dialog is open.
   */
  batchMove: (target: { projectId: string | null; areaId: string | null; headingId: string | null }, ids?: string[]) => boolean
  /**
   * Batch reschedule; ids default to the current selection. Explicit ids let a
   * drag-drop onto a sidebar destination move exactly the dragged rows even when
   * the selection holds others.
   */
  batchSchedule: (choice: PlannedChoice, date?: string, ids?: string[]) => boolean
  /** Batch tag add; ids default to the current selection (see batchSchedule). */
  batchAddTag: (tagId: string, ids?: string[]) => boolean
  /** Duplicates the given tasks right after each original; resolves the count created. */
  duplicateTasks: (ids: string[]) => number
  /** ⌘C: remembers selected task ids in the internal clipboard. */
  copySelected: () => void
  /**
   * ⌘V: pastes internal clipboard tasks. Falls back to a new task titled with the
   * clipboard text's first line when the internal buffer is empty (documented
   * convenience; not a cross-app task format).
   */
  pasteClipboard: (text?: string) => boolean
  openMoveDialog: (taskIds: string | string[]) => void
  /** Opens the task→project conversion preview. */
  openConvertDialog: (taskId: string) => void
  closeConvertDialog: () => void
  openSettings: () => void
  closeSettings: () => void
  convertTaskToProject: (taskId: string) => Promise<boolean>
  /** Persists checklist order (drag or keyboard) in the checklist array. */
  reorderChecklist: (taskId: string, itemIds: string[]) => void
  setUiPrefs: (patch: Partial<UiPrefs>) => void
  /** Sets light/dark/system; "system" follows prefers-color-scheme live. */
  setThemePreference: (preference: ThemePreference) => void
  /** Snapshot of the current calendar state (for UI reads). */
  calendarState: () => CalendarState
  /**
   * Fetches system calendar events for today..lastDayKey (rate-limited, cached per
   * range). Web/unsupported stays empty; permission-denied surfaces the marker.
   */
  refreshCalendarEvents: (lastDayKey: string) => Promise<void>
  /** Snapshot of the reminder-import preview state. */
  remindersPreviewState: () => RemindersPreviewState
  /** Loads the read-only reminders preview (deduped against past imports). */
  loadRemindersPreview: () => Promise<void>
  /** Imports the given preview rows as Inbox tasks; returns the count created. */
  importReminders: (ids: string[]) => number
  /** Reminder external ids already imported (dedupe memory). */
  externalImportedIds: () => Set<string>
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
