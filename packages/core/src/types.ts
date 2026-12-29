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

export type Theme = "light" | "dark"

export type SortOrders = Record<string, string[]>

export interface UndoEntry {
  label: string
  tasks: Task[]
  sortOrders?: SortOrders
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
