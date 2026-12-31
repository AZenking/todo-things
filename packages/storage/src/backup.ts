import { clone, isValidRepeatRule, type Area, type Heading, type Project, type SortOrders, type Tag, type Task } from "@todo-things/core"
import type { StorageSnapshot, TodoStorage } from "./types"

/** Bumped when the on-disk backup layout changes; importers reject unknown versions. */
export const BACKUP_FORMAT_VERSION = 3
export const BACKUP_FORMAT_ID = "todo-things-backup"
/**
 * Version 1 predates areas and container tags; version 2 predates repetition rules and
 * reminders. Both are upgraded on import.
 */
const MIN_IMPORT_VERSION = 1

export interface BackupData {
  tasks: Task[]
  projects: Project[]
  headings: Heading[]
  tags: Tag[]
  areas: Area[]
  sortOrders: SortOrders
  seeded: boolean
}

export interface BackupFile {
  format: string
  version: number
  /** ISO 8601 timestamp of the export. */
  exportedAt: string
  data: BackupData
}

export interface BackupCounts {
  tasks: number
  projects: number
  headings: number
  tags: number
  areas: number
}

export interface ImportPreview {
  incoming: BackupCounts
  /** Existing entities the import will overwrite (same id) or discard. */
  existing: BackupCounts
  overwriting: BackupCounts
}

export function exportBackup(snapshot: StorageSnapshot, exportedAt?: string): BackupFile {
  return {
    format: BACKUP_FORMAT_ID,
    version: BACKUP_FORMAT_VERSION,
    exportedAt: exportedAt ?? new Date().toISOString(),
    data: {
      tasks: clone(snapshot.tasks),
      projects: clone(snapshot.projects),
      headings: clone(snapshot.headings),
      tags: clone(snapshot.tags),
      areas: clone(snapshot.areas),
      sortOrders: clone(snapshot.sortOrders),
      seeded: snapshot.seeded,
    },
  }
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2)
}

export function backupFileName(exportedAt: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0")
  const stamp = `${exportedAt.getFullYear()}${pad(exportedAt.getMonth() + 1)}${pad(exportedAt.getDate())}-${pad(exportedAt.getHours())}${pad(exportedAt.getMinutes())}${pad(exportedAt.getSeconds())}`
  return `todo-things-backup-${stamp}.json`
}

function counts(snapshot: {
  tasks: unknown[]
  projects: unknown[]
  headings: unknown[]
  tags: unknown[]
  areas: unknown[]
}): BackupCounts {
  return {
    tasks: snapshot.tasks.length,
    projects: snapshot.projects.length,
    headings: snapshot.headings.length,
    tags: snapshot.tags.length,
    areas: snapshot.areas.length,
  }
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const VALID_STATUS: Record<string, true> = {
  open: true,
  completed: true,
  canceled: true,
  deleted: true,
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function validateId(value: unknown, label: string, errors: string[]): value is string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 128) {
    errors.push(`${label} ID 非法`)
    return false
  }
  return true
}

function validateOptionalDate(value: unknown, label: string, errors: string[]): value is string | null {
  if (value === null || value === undefined) return true
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    errors.push(`${label} 日期格式应为 YYYY-MM-DD`)
    return false
  }
  return true
}

/**
 * Pure structural/referential validation of a serialized backup. Checks IDs, uniqueness,
 * project/heading/tag references, checklist items, calendar dates, history status
 * fields and sort-order references. Returns every problem found so the UI can show
 * reasons instead of failing silently.
 */
export function validateBackupFile(raw: string): { ok: true; backup: BackupFile } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: "文件不是有效的 JSON" }
  }
  const errors: string[] = []
  if (!isPlainObject(parsed)) return { ok: false, error: "备份结构不正确" }
  if (parsed.format !== BACKUP_FORMAT_ID) {
    return { ok: false, error: "不是 Todo Things 备份文件" }
  }
  const version = parsed.version
  if (typeof version !== "number" || version < MIN_IMPORT_VERSION || version > BACKUP_FORMAT_VERSION) {
    return { ok: false, error: `不支持的备份版本 ${String(parsed.version)}` }
  }
  if (typeof parsed.exportedAt !== "string") errors.push("缺少导出时间")
  if (!isPlainObject(parsed.data)) return { ok: false, error: "备份数据缺失" }
  const data = parsed.data

  if (!Array.isArray(data.tasks) || !Array.isArray(data.projects) || !Array.isArray(data.headings) || !Array.isArray(data.tags)) {
    return { ok: false, error: "备份数据缺少任务/项目/分组/标签列表" }
  }

  // Upgrade older layouts in place: v1 predates areas and container tags, v2 predates
  // repetition/reminder fields. The parsed JSON is detached from the caller, so filling
  // defaults here is safe.
  if (version < 2) {
    data.areas = []
    for (const project of data.projects) {
      if (isPlainObject(project)) {
        if (project.areaId === undefined) project.areaId = null
        if (project.tagIds === undefined) project.tagIds = []
      }
    }
  }
  if (version < 3) {
    for (const task of data.tasks) {
      if (isPlainObject(task)) {
        if (task.areaId === undefined) task.areaId = null
        if (task.repeatRule === undefined) task.repeatRule = null
        if (task.repeatOriginId === undefined) task.repeatOriginId = null
        if (task.spawnedFromId === undefined) task.spawnedFromId = null
        if (task.reminder === undefined) task.reminder = null
      }
    }
  }
  if (!Array.isArray(data.areas)) {
    errors.push("备份数据缺少领域列表")
    data.areas = []
  }
  if (typeof data.seeded !== "boolean") errors.push("缺少 seeded 元数据")
  if (!isPlainObject(data.sortOrders)) errors.push("缺少视图排序元数据")

  const taskIds = new Set<string>()
  const projectIds = new Set<string>()
  const headingIds = new Set<string>()
  const tagIds = new Set<string>()
  const areaIds = new Set<string>()
  const checklistIds = new Set<string>()

  for (const [index, rawProject] of (data.projects ?? []).entries()) {
    if (!isPlainObject(rawProject)) {
      errors.push(`项目 #${index} 结构不正确`)
      continue
    }
    if (!validateId(rawProject.id, `项目 #${index}`, errors)) continue
    if (projectIds.has(rawProject.id as string)) errors.push(`项目 ID 重复：${String(rawProject.id)}`)
    projectIds.add(rawProject.id as string)
    if (typeof rawProject.name !== "string") errors.push(`项目 ${String(rawProject.id)} 名称缺失`)
    if (rawProject.areaId !== null && typeof rawProject.areaId !== "string") {
      errors.push(`项目 ${String(rawProject.id)} 所属领域非法`)
    }
    if (!Array.isArray(rawProject.tagIds)) {
      errors.push(`项目 ${String(rawProject.id)} 标签列表非法`)
    }
    if (typeof rawProject.order !== "number" || typeof rawProject.createdAt !== "number") {
      errors.push(`项目 ${String(rawProject.id)} 排序或创建时间非法`)
    }
    // completedAt 是新字段：旧备份没有该键（undefined 视为未完成），有则必须是 number|null。
    const rawCompleted = rawProject.completedAt
    if (rawCompleted !== undefined && rawCompleted !== null && typeof rawCompleted !== "number") {
      errors.push(`项目 ${String(rawProject.id)} 完成时间非法`)
    }
  }

  for (const [index, rawHeading] of (data.headings ?? []).entries()) {
    if (!isPlainObject(rawHeading)) {
      errors.push(`分组 #${index} 结构不正确`)
      continue
    }
    if (!validateId(rawHeading.id, `分组 #${index}`, errors)) continue
    if (headingIds.has(rawHeading.id as string)) errors.push(`分组 ID 重复：${String(rawHeading.id)}`)
    headingIds.add(rawHeading.id as string)
    if (typeof rawHeading.name !== "string") errors.push(`分组 ${String(rawHeading.id)} 名称缺失`)
    if (!validateId(rawHeading.projectId, `分组 ${String(rawHeading.id)} 所属项目`, errors)) continue
    if (!projectIds.has(rawHeading.projectId as string)) {
      errors.push(`分组 ${String(rawHeading.id)} 引用了不存在的项目`)
    }
  }

  for (const [index, rawTag] of (data.tags ?? []).entries()) {
    if (!isPlainObject(rawTag)) {
      errors.push(`标签 #${index} 结构不正确`)
      continue
    }
    if (!validateId(rawTag.id, `标签 #${index}`, errors)) continue
    if (tagIds.has(rawTag.id as string)) errors.push(`标签 ID 重复：${String(rawTag.id)}`)
    tagIds.add(rawTag.id as string)
    if (typeof rawTag.name !== "string" || rawTag.name.length === 0) {
      errors.push(`标签 ${String(rawTag.id)} 名称缺失`)
    }
    if (rawTag.color !== undefined && typeof rawTag.color !== "string") {
      errors.push(`标签 ${String(rawTag.id)} 颜色非法`)
    }
    if (rawTag.order !== undefined && typeof rawTag.order !== "number") {
      errors.push(`标签 ${String(rawTag.id)} 排序非法`)
    }
  }

  const rawAreas: unknown[] = Array.isArray(data.areas) ? data.areas : []
  for (const [index, rawArea] of rawAreas.entries()) {
    if (!isPlainObject(rawArea)) {
      errors.push(`领域 #${index} 结构不正确`)
      continue
    }
    if (!validateId(rawArea.id, `领域 #${index}`, errors)) continue
    if (areaIds.has(rawArea.id as string)) errors.push(`领域 ID 重复：${String(rawArea.id)}`)
    areaIds.add(rawArea.id as string)
    if (typeof rawArea.name !== "string") errors.push(`领域 ${String(rawArea.id)} 名称缺失`)
    if (typeof rawArea.notes !== "string") errors.push(`领域 ${String(rawArea.id)} 备注缺失`)
    if (!Array.isArray(rawArea.tagIds)) {
      errors.push(`领域 ${String(rawArea.id)} 标签列表非法`)
    } else {
      for (const tagId of rawArea.tagIds) {
        if (typeof tagId !== "string" || !tagIds.has(tagId)) {
          errors.push(`领域 ${String(rawArea.id)} 引用了不存在的标签`)
        }
      }
    }
    if (typeof rawArea.order !== "number" || typeof rawArea.createdAt !== "number") {
      errors.push(`领域 ${String(rawArea.id)} 排序或创建时间非法`)
    }
  }

  // Cross-references that need the full id sets (projects may appear before their area).
  for (const rawProject of data.projects) {
    if (!isPlainObject(rawProject)) continue
    if (!Array.isArray(rawProject.tagIds)) continue
    for (const tagId of rawProject.tagIds) {
      if (typeof tagId !== "string" || !tagIds.has(tagId)) {
        errors.push(`项目 ${String(rawProject.id)} 引用了不存在的标签`)
      }
    }
    if (typeof rawProject.areaId === "string" && !areaIds.has(rawProject.areaId)) {
      errors.push(`项目 ${String(rawProject.id)} 引用了不存在的领域`)
    }
  }

  for (const [index, rawTask] of (data.tasks ?? []).entries()) {
    if (!isPlainObject(rawTask)) {
      errors.push(`任务 #${index} 结构不正确`)
      continue
    }
    if (!validateId(rawTask.id, `任务 #${index}`, errors)) continue
    const id = rawTask.id as string
    if (taskIds.has(id)) errors.push(`任务 ID 重复：${id}`)
    taskIds.add(id)
    if (typeof rawTask.title !== "string") errors.push(`任务 ${id} 标题缺失`)
    if (typeof rawTask.notes !== "string") errors.push(`任务 ${id} 备注缺失`)
    if (!VALID_STATUS[String(rawTask.status)]) errors.push(`任务 ${id} 状态非法`)
    for (const field of ["createdAt", "updatedAt"] as const) {
      if (typeof rawTask[field] !== "number") errors.push(`任务 ${id} ${field} 非法`)
    }
    for (const field of ["completedAt", "canceledAt", "deletedAt"] as const) {
      const value = rawTask[field]
      if (value !== null && typeof value !== "number") errors.push(`任务 ${id} ${field} 非法`)
    }
    if (rawTask.previousStatus !== null && !VALID_STATUS[String(rawTask.previousStatus)]) {
      errors.push(`任务 ${id} 历史状态非法`)
    }
    if (!validateOptionalDate(rawTask.plannedDate, `任务 ${id} 计划`, errors)) continue
    if (!validateOptionalDate(rawTask.deadlineDate, `任务 ${id} 截止`, errors)) continue
    if (typeof rawTask.evening !== "boolean" || typeof rawTask.someday !== "boolean" || typeof rawTask.organized !== "boolean") {
      errors.push(`任务 ${id} 布尔字段非法`)
    }
    if (typeof rawTask.order !== "number") errors.push(`任务 ${id} 排序非法`)

    if (rawTask.projectId !== null && rawTask.projectId !== undefined) {
      if (!validateId(rawTask.projectId, `任务 ${id} 所属项目`, errors)) continue
      if (!projectIds.has(rawTask.projectId as string)) {
        errors.push(`任务 ${id} 引用了不存在的项目`)
      }
    } else {
      // Normalize a v1 field omitted entirely.
      rawTask.projectId = rawTask.projectId ?? null
    }
    if (rawTask.areaId !== null && rawTask.areaId !== undefined) {
      if (typeof rawTask.areaId !== "string") {
        errors.push(`任务 ${id} 所属领域非法`)
      } else if (!areaIds.has(rawTask.areaId)) {
        errors.push(`任务 ${id} 引用了不存在的领域`)
      }
    } else {
      rawTask.areaId = rawTask.areaId ?? null
    }
    if (rawTask.projectId && rawTask.areaId) {
      errors.push(`任务 ${id} 不能同时属于项目和领域`)
    }
    if (rawTask.headingId !== null) {
      if (!validateId(rawTask.headingId, `任务 ${id} 所属分组`, errors)) continue
      if (!headingIds.has(rawTask.headingId as string)) {
        errors.push(`任务 ${id} 引用了不存在的分组`)
      }
    }
    if (!Array.isArray(rawTask.tagIds)) {
      errors.push(`任务 ${id} 标签列表非法`)
    } else {
      for (const tagId of rawTask.tagIds) {
        if (typeof tagId !== "string" || !tagIds.has(tagId)) {
          errors.push(`任务 ${id} 引用了不存在的标签`)
        }
      }
    }

    if (rawTask.repeatRule !== null && rawTask.repeatRule !== undefined) {
      if (!isValidRepeatRule(rawTask.repeatRule)) {
        errors.push(`任务 ${id} 重复规则非法`)
      } else if (rawTask.repeatOriginId !== null && rawTask.repeatOriginId !== undefined) {
        if (typeof rawTask.repeatOriginId !== "string") {
          errors.push(`任务 ${id} 重复链 ID 非法`)
        }
      } else {
        rawTask.repeatOriginId = rawTask.repeatOriginId ?? null
      }
    } else {
      rawTask.repeatRule = rawTask.repeatRule ?? null
      rawTask.repeatOriginId = rawTask.repeatOriginId ?? null
    }
    if (rawTask.spawnedFromId !== null && rawTask.spawnedFromId !== undefined) {
      if (typeof rawTask.spawnedFromId !== "string") {
        errors.push(`任务 ${id} 生成来源非法`)
      }
    } else {
      rawTask.spawnedFromId = rawTask.spawnedFromId ?? null
    }
    if (rawTask.reminder !== null && rawTask.reminder !== undefined) {
      const reminder = rawTask.reminder
      if (
        !isPlainObject(reminder) ||
        typeof reminder.at !== "number" ||
        !Number.isFinite(reminder.at) ||
        reminder.at <= 0 ||
        typeof reminder.timeZone !== "string" ||
        reminder.timeZone.length === 0
      ) {
        errors.push(`任务 ${id} 提醒时间非法`)
      }
    } else {
      rawTask.reminder = rawTask.reminder ?? null
    }
    if (!Array.isArray(rawTask.checklist)) {
      errors.push(`任务 ${id} 检查项列表非法`)
      continue
    }
    for (const [itemIndex, rawItem] of rawTask.checklist.entries()) {
      if (!isPlainObject(rawItem)) {
        errors.push(`任务 ${id} 检查项 #${itemIndex} 结构不正确`)
        continue
      }
      if (!validateId(rawItem.id, `任务 ${id} 检查项 #${itemIndex}`, errors)) continue
      if (checklistIds.has(rawItem.id as string)) errors.push(`检查项 ID 重复：${String(rawItem.id)}`)
      checklistIds.add(rawItem.id as string)
      if (typeof rawItem.text !== "string") errors.push(`任务 ${id} 检查项文本非法`)
      if (typeof rawItem.done !== "boolean") errors.push(`任务 ${id} 检查项勾选状态非法`)
    }
  }

  if (isPlainObject(data.sortOrders)) {
    for (const [key, ids] of Object.entries(data.sortOrders)) {
      if (!Array.isArray(ids) || ids.some((value) => typeof value !== "string")) {
        errors.push(`视图排序 ${key} 非法`)
        continue
      }
      for (const id of ids) {
        if (!taskIds.has(id)) errors.push(`视图排序 ${key} 引用了不存在的任务`)
      }
    }
  }

  if (errors.length > 0) return { ok: false, error: errors.slice(0, 5).join("；") }
  // 旧备份项目补默认 completedAt（未完成），统一新 schema。
  const normalized = parsed as unknown as BackupFile
  normalized.data = {
    ...normalized.data,
    projects: normalized.data.projects.map((project) => ({
      ...project,
      completedAt: project.completedAt ?? null,
    })),
  }
  return { ok: true, backup: normalized }
}

/** Compares a validated backup against the current database for the confirm dialog. */
export function previewImport(current: StorageSnapshot, backup: BackupFile): ImportPreview {
  const currentTaskIds = new Set(current.tasks.map((task) => task.id))
  const currentProjectIds = new Set(current.projects.map((project) => project.id))
  const currentHeadingIds = new Set(current.headings.map((heading) => heading.id))
  const currentTagIds = new Set(current.tags.map((tag) => tag.id))
  const currentAreaIds = new Set(current.areas.map((area) => area.id))
  const overwriting = (items: Array<{ id: string }>, existingIds: Set<string>) =>
    items.reduce((total, item) => (existingIds.has(item.id) ? total + 1 : total), 0)
  return {
    incoming: counts(backup.data),
    existing: counts(current),
    overwriting: {
      tasks: overwriting(backup.data.tasks, currentTaskIds),
      projects: overwriting(backup.data.projects, currentProjectIds),
      headings: overwriting(backup.data.headings, currentHeadingIds),
      tags: overwriting(backup.data.tags, currentTagIds),
      areas: overwriting(backup.data.areas, currentAreaIds),
    },
  }
}

export interface ImportResult {
  counts: BackupCounts
  /** True when a post-commit reload matches the imported counts. */
  verified: boolean
}

/**
 * Restores a validated backup as the whole database content. Everything runs in one
 * transaction: existing entities are removed and the backup written, so a failure keeps
 * the source database untouched. Never merges; callers must preview conflicts first.
 */
export async function importBackupFile(storage: TodoStorage, backup: BackupFile): Promise<ImportResult> {
  await storage.transaction(async (tx) => {
    const current = await storage.load()
    if (current.tasks.length > 0) await tx.deleteTasks(current.tasks.map((task) => task.id))
    if (current.projects.length > 0) {
      for (const project of current.projects) await tx.deleteProject(project.id)
    }
    if (current.headings.length > 0) {
      for (const heading of current.headings) await tx.deleteHeading(heading.id)
    }
    if (current.tags.length > 0) {
      for (const tag of current.tags) await tx.deleteTag(tag.id)
    }
    if (current.areas.length > 0) {
      for (const area of current.areas) await tx.deleteArea(area.id)
    }
    if (backup.data.tasks.length > 0) await tx.putTasks(backup.data.tasks)
    for (const project of backup.data.projects) await tx.putProject(project)
    for (const heading of backup.data.headings) await tx.putHeading(heading)
    for (const tag of backup.data.tags) await tx.putTag(tag)
    for (const area of backup.data.areas) await tx.putArea(area)
    await tx.putSortOrders(backup.data.sortOrders)
    await tx.setSeeded(backup.data.seeded)
  })
  const reloaded = await storage.load()
  return {
    counts: counts(backup.data),
    verified:
      reloaded.tasks.length === backup.data.tasks.length &&
      reloaded.projects.length === backup.data.projects.length &&
      reloaded.headings.length === backup.data.headings.length &&
      reloaded.tags.length === backup.data.tags.length &&
      reloaded.areas.length === backup.data.areas.length &&
      reloaded.seeded === backup.data.seeded &&
      JSON.stringify(reloaded.sortOrders) === JSON.stringify(backup.data.sortOrders),
  }
}
