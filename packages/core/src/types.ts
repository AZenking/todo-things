export type TaskStatus = "open" | "completed" | "canceled" | "deleted"

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

/** Occurrence repetition, stored per task instance (PRD R05). */
export type RepeatAnchor = "planned" | "completion"
export type RepeatFrequency = "daily" | "weekly" | "monthly" | "yearly"

export interface RepeatRule {
  /** planned: fixed cycle from the planned date; completion: from the actual completion date. */
  anchor: RepeatAnchor
  frequency: RepeatFrequency
  /** Interval in units of `frequency`, at least 1. */
  interval: number
  /** weekly only: JS weekdays 0=Sunday..6=Saturday, deduped; empty means the anchor weekday. */
  weekdays?: number[]
  /** monthly/yearly: day 1..31; missing means the anchor day (clamped to month end). */
  dayOfMonth?: number
  /** yearly only: month 1..12; missing means the anchor month. */
  month?: number
}

/** One-shot reminder stored as an absolute epoch-ms timestamp (timezone-proof). */
export interface TaskReminder {
  at: number
  /** IANA zone captured at set time, informational. */
  timeZone: string
}

export interface Task {
  id: string
  title: string
  notes: string
  checklist: ChecklistItem[]
  tagIds: string[]
  projectId: string | null
  /** Direct area membership; mutually exclusive with `projectId` (areas inherit via project). */
  areaId: string | null
  headingId: string | null
  /** Repetition rule; instances share `repeatOriginId` and reference their predecessor via `spawnedFromId`. */
  repeatRule: RepeatRule | null
  /** Id of the first task of the repetition chain; null for non-repeating tasks. */
  repeatOriginId: string | null
  /** Set on auto-generated next instances, pointing at the completed/canceled predecessor. */
  spawnedFromId: string | null
  reminder: TaskReminder | null
  /** Local calendar date, YYYY-MM-DD. */
  plannedDate: string | null
  /** Local calendar date, YYYY-MM-DD. */
  deadlineDate: string | null
  evening: boolean
  someday: boolean
  /** Explicitly organized (anytime / dates / project). Tags and notes do not organize a task. */
  organized: boolean
  status: TaskStatus
  createdAt: number
  updatedAt: number
  completedAt: number | null
  canceledAt: number | null
  deletedAt: number | null
  /** Status to restore when a soft-deleted task is restored. */
  previousStatus: Exclude<TaskStatus, "deleted"> | null
  order: number
}

export interface Project {
  id: string
  name: string
  notes: string
  /** Owning area, or null when the project stands alone. */
  areaId: string | null
  /** Tags inherited by every task inside the project. */
  tagIds: string[]
  order: number
  createdAt: number
  /**
   * 完成项目时间（主人裁定 2026-12-31）：非空即已完成——侧栏隐藏、可重新打开。
   * 可选字段：旧数据/旧备份无此键等同 null（未完成）。
   */
  completedAt?: number | null
}

export interface Heading {
  id: string
  projectId: string
  name: string
  order: number
}

export interface Tag {
  id: string
  name: string
  /** Hex color like "#3e6db5"; missing value renders the default gray. */
  color?: string
  /** Sidebar/management ordering; tags without it sort last by name. */
  order?: number
}

export interface Area {
  id: string
  name: string
  notes: string
  /** Tags inherited by contained projects and direct tasks. */
  tagIds: string[]
  order: number
  createdAt: number
}

export type View =
  | { type: "inbox" }
  | { type: "today" }
  | { type: "upcoming" }
  | { type: "anytime" }
  | { type: "someday" }
  | { type: "logbook" }
  | { type: "trash" }
  | { type: "project"; projectId: string }
  | { type: "area"; areaId: string }
  | { type: "tag"; tagId: string }

export type Theme = "light" | "dark"
/** Setting preference: explicit light/dark or follow the OS (phase 5). */
export type ThemePreference = Theme | "system"

export type SortOrders = Record<string, string[]>

export interface UndoEntry {
  label: string
  tasks: Task[]
  /** Container snapshots to restore (deleted area, moved projects, deleted tag). */
  projects?: Project[]
  /** Heading snapshots to restore (deleted project/heading carried them). */
  headings?: Heading[]
  areas?: Area[]
  tags?: Tag[]
  sortOrders?: SortOrders
  /**
   * Auto-generated next instances created by completing/canceling a repeating task.
   * Undo removes them while they are still untouched open rows.
   */
  spawned?: Task[]
  /**
   * Entities created by task→project conversion. Undo deletes them while they are
   * still untouched (tasks: untouched open rows; projects: always, they have no
   * edit-tracking yet, so conversion undo immediately after the op is the contract).
   */
  deleteTaskIds?: string[]
  deleteProjectIds?: string[]
  /** Entities created by 项目复制. Undo deletes them while untouched. */
  deleteHeadingIds?: string[]
}

/** Things 3-like tag palette; the first entry is the default when `Tag.color` is unset. */
export const DEFAULT_TAG_COLOR = "#999fa9"
export const TAG_COLOR_PALETTE = [
  DEFAULT_TAG_COLOR,
  "#3e6db5",
  "#a4715b",
  "#46a83c",
  "#ef8d37",
  "#8f6ec9",
  "#e03e2f",
  "#e8b93b",
] as const

export interface HeadingDialogState {
  projectId: string
  taskId?: string
}

export interface ConfirmConfig {
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  /** Runs when the dialog is cancelled or dismissed without confirming. */
  onCancel?: () => void
}

export interface HeadingDialogState {
  projectId: string
  taskId?: string
}
