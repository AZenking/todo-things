import { clone } from "./utils"
import type { Project, Task } from "./types"

/**
 * Task duplication (PRD R04「复制创建新身份」): the copy is a brand-new identity with
 * status open. Content — title, notes, checklist (deep-copied items keep ids so editor
 * focus keys stay stable), tags, dates, container and the repetition rule — is carried
 * over. Completion state and the one-shot reminder are never copied, and spawn/chain
 * links are dropped so the copy does not join the original's repetition chain.
 */
export function duplicateTask(task: Task, options: { newId: () => string; now: () => number }): Task {
  const now = options.now()
  const copy: Task = {
    ...clone(task),
    id: options.newId(),
    checklist: task.checklist.map((item) => ({ ...item })),
    status: "open",
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    canceledAt: null,
    deletedAt: null,
    previousStatus: null,
    reminder: null,
    // Spawn links stay with the original chain; a plain copy keeps its rule but is not
    // "the next instance" of anything.
    spawnedFromId: null,
  }
  return copy
}

export interface ConvertedProjectPlan {
  project: Project
  /** One open task per checklist item, in the checklist's current order. */
  tasks: Task[]
}

/**
 * Task → project conversion (PRD R04): the title and notes move into the new project,
 * every checklist item becomes an open task of that project in its current order. Tags
 * move to the project (container-level tags; the generated tasks carry none, matching
 * how checklist items never had independent tags). Dates, repeat rule and reminder are
 * not carried over: a project is not scheduled. The caller decides what happens to the
 * original task (phase 3 moves it to trash so the conversion stays undoable).
 */
export function planTaskToProject(
  task: Task,
  options: { newId: () => string; now: () => number },
): ConvertedProjectPlan {
  const now = options.now()
  const project: Project = {
    id: options.newId(),
    name: task.title.trim() || "未命名项目",
    notes: task.notes,
    tagIds: [...task.tagIds],
    areaId: task.areaId,
    order: task.order,
    createdAt: now,
  }
  const tasks = task.checklist.map((item) => ({
    id: options.newId(),
    title: item.text.trim() || "未命名任务",
    notes: "",
    checklist: [],
    tagIds: [],
    projectId: project.id,
    areaId: null,
    headingId: null,
    repeatRule: null,
    repeatOriginId: null,
    spawnedFromId: null,
    reminder: null,
    plannedDate: null,
    deadlineDate: null,
    evening: false,
    someday: false,
    // Checklist items under a project task were organized content; their tasks land in
    // the project, which is an organized home.
    organized: true,
    status: "open",
    createdAt: now,
    updatedAt: now,
    completedAt: item.done ? now : null,
    canceledAt: null,
    deletedAt: null,
    previousStatus: null,
    order: task.order,
  }) satisfies Task)
  return { project, tasks }
}

/**
 * Batch helpers keep the input order: patches never touch `order`, so batch move and
 * reschedule preserve the selection's relative order by construction (PRD R04).
 * Returns null for ids that cannot receive the patch (missing/invalid target state).
 */
export function batchPatchFor(
  task: Task,
  op:
    | { kind: "complete"; at: number }
    | { kind: "cancel"; at: number }
    | { kind: "delete"; at: number }
    | { kind: "move"; projectId: string | null; areaId: string | null; headingId: string | null; organized: boolean }
    | { kind: "schedule"; patch: Partial<Task> }
    | { kind: "addTag"; tagId: string },
): Partial<Task> | null {
  switch (op.kind) {
    case "complete":
      if (task.status !== "open") return null
      return { status: "completed", completedAt: op.at, canceledAt: null, previousStatus: null, reminder: null }
    case "cancel":
      if (task.status !== "open") return null
      return { status: "canceled", canceledAt: op.at, completedAt: null, previousStatus: null, reminder: null }
    case "delete":
      if (task.status === "deleted") return null
      return { status: "deleted", deletedAt: op.at, previousStatus: task.status, reminder: null }
    case "move":
      // A task lives in exactly one container (same invariants as the single-task moves).
      return {
        projectId: op.projectId,
        areaId: op.projectId ? null : op.areaId,
        headingId: op.projectId || op.areaId ? op.headingId : null,
        organized: op.organized,
      }
    case "schedule":
      return { ...op.patch }
    case "addTag":
      return task.tagIds.includes(op.tagId) ? null : { tagIds: [...task.tagIds, op.tagId] }
  }
}
