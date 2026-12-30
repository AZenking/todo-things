export type TaskStatus = "open" | "completed" | "canceled" | "deleted"

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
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

export type SortOrders = Record<string, string[]>

export interface UndoEntry {
  label: string
  tasks: Task[]
  /** Container snapshots to restore (deleted area, moved projects, deleted tag). */
  projects?: Project[]
  areas?: Area[]
  tags?: Tag[]
  sortOrders?: SortOrders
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
