import {
  clone,
  type Area,
  type Heading,
  type Project,
  type SeedData,
  type SortOrders,
  type Tag,
  type Task,
} from "@todo-things/core"
import {
  META_SEEDED,
  META_SORT,
  type StorageSnapshot,
  type StorageTransaction,
  type TodoStorage,
} from "@todo-things/storage"
import { MIGRATION_COLUMNS, SCHEMA_STATEMENTS, type SqlDriver, type SqlValue } from "./driver"

export { MIGRATION_COLUMNS, SCHEMA_STATEMENTS, type SqlDriver, type SqlValue } from "./driver"

/** Keeps SQLite's default 999 host-parameter limit headroom. */
const DELETE_CHUNK = 500

interface TaskRow {
  id: string
  title: string
  notes: string
  checklist: string
  tag_ids: string
  project_id: string | null
  area_id: string | null
  heading_id: string | null
  repeat_rule: string | null
  repeat_origin_id: string | null
  spawned_from_id: string | null
  reminder_at: number | null
  reminder_tz: string | null
  planned_date: string | null
  deadline_date: string | null
  evening: number
  someday: number
  organized: number
  status: string
  created_at: number
  updated_at: number
  completed_at: number | null
  canceled_at: number | null
  deleted_at: number | null
  previous_status: string | null
  sort_order: number
}

type ProjectRow = {
  id: string
  name: string
  notes: string
  area_id: string | null
  tag_ids: string
  sort_order: number
  created_at: number
  completed_at: number | null
}
type HeadingRow = { id: string; project_id: string; name: string; sort_order: number }
type TagRow = { id: string; name: string; color: string | null; sort_order: number | null }
type AreaRow = {
  id: string
  name: string
  notes: string
  tag_ids: string
  sort_order: number
  created_at: number
}
type MetaRow = { key: string; value: string }

function parseJson<T>(raw: string | null, fallback: T, context: string): T {
  if (raw === null) return fallback
  try {
    return JSON.parse(raw) as T
  } catch (error) {
    throw new Error(`SQLite 数据损坏（${context}）：${error instanceof Error ? error.message : String(error)}`)
  }
}

function toTaskParams(task: Task): SqlValue[] {
  return [
    task.id,
    task.title,
    task.notes,
    JSON.stringify(task.checklist),
    JSON.stringify(task.tagIds),
    task.projectId,
    task.areaId,
    task.headingId,
    task.repeatRule === null ? null : JSON.stringify(task.repeatRule),
    task.repeatOriginId,
    task.spawnedFromId,
    task.reminder?.at ?? null,
    task.reminder?.timeZone ?? null,
    task.plannedDate,
    task.deadlineDate,
    task.evening ? 1 : 0,
    task.someday ? 1 : 0,
    task.organized ? 1 : 0,
    task.status,
    task.createdAt,
    task.updatedAt,
    task.completedAt,
    task.canceledAt,
    task.deletedAt,
    task.previousStatus,
    task.order,
  ]
}

function fromTaskRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    checklist: parseJson(row.checklist, [], `检查项 ${row.id}`),
    tagIds: parseJson(row.tag_ids, [], `标签 ${row.id}`),
    projectId: row.project_id,
    areaId: row.area_id,
    headingId: row.heading_id,
    repeatRule: parseJson<Task["repeatRule"]>(row.repeat_rule, null, `重复规则 ${row.id}`),
    repeatOriginId: row.repeat_origin_id,
    spawnedFromId: row.spawned_from_id,
    reminder:
      row.reminder_at !== null && row.reminder_tz !== null
        ? { at: row.reminder_at, timeZone: row.reminder_tz }
        : null,
    plannedDate: row.planned_date,
    deadlineDate: row.deadline_date,
    evening: row.evening === 1,
    someday: row.someday === 1,
    organized: row.organized === 1,
    status: row.status as Task["status"],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    canceledAt: row.canceled_at,
    deletedAt: row.deleted_at,
    previousStatus: row.previous_status as Task["previousStatus"],
    order: row.sort_order,
  }
}

const TASK_COLUMNS = [
  "id",
  "title",
  "notes",
  "checklist",
  "tag_ids",
  "project_id",
  "area_id",
  "heading_id",
  "repeat_rule",
  "repeat_origin_id",
  "spawned_from_id",
  "reminder_at",
  "reminder_tz",
  "planned_date",
  "deadline_date",
  "evening",
  "someday",
  "organized",
  "status",
  "created_at",
  "updated_at",
  "completed_at",
  "canceled_at",
  "deleted_at",
  "previous_status",
  "sort_order",
]
const TASK_UPSERT = `INSERT INTO tasks (${TASK_COLUMNS.join(", ")}) VALUES (${TASK_COLUMNS.map(() => "?").join(", ")})
  ON CONFLICT(id) DO UPDATE SET ${TASK_COLUMNS.filter((column) => column !== "id")
    .map((column) => `${column} = excluded.${column}`)
    .join(", ")}`
const META_UPSERT = "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"

/**
 * TodoStorage over a SQL driver. All business SQL lives here so the Node contract tests
 * and the Tauri desktop runtime execute the exact same logic — nothing is duplicated on
 * the Rust side.
 */
export class SqliteStorage implements TodoStorage {
  readonly kind = "sqlite"
  private schemaReady = false

  constructor(private readonly driver: SqlDriver) {}

  private async ensureSchema(): Promise<void> {
    if (this.schemaReady) return
    for (const statement of SCHEMA_STATEMENTS) await this.driver.run(statement)
    // Extend databases created by the v1 schema: only add columns that are missing so
    // repeated opens stay idempotent and old rows keep their values.
    for (const { table, column, definition } of MIGRATION_COLUMNS) {
      const rows = await this.driver.all<{ name: string }>(`PRAGMA table_info(${table})`)
      if (rows.some((row) => row.name === column)) continue
      await this.driver.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    }
    this.schemaReady = true
  }

  async load(): Promise<StorageSnapshot> {
    await this.ensureSchema()
    const [taskRows, projectRows, headingRows, tagRows, areaRows, metaRows] = await Promise.all([
      this.driver.all<TaskRow>(`SELECT ${TASK_COLUMNS.join(", ")} FROM tasks`),
      this.driver.all<ProjectRow>(
        "SELECT id, name, notes, area_id, tag_ids, sort_order, created_at, completed_at FROM projects",
      ),
      this.driver.all<HeadingRow>("SELECT id, project_id, name, sort_order FROM headings"),
      this.driver.all<TagRow>("SELECT id, name, color, sort_order FROM tags"),
      this.driver.all<AreaRow>(
        "SELECT id, name, notes, tag_ids, sort_order, created_at FROM areas",
      ),
      this.driver.all<MetaRow>("SELECT key, value FROM meta"),
    ])
    const meta = new Map(metaRows.map((row) => [row.key, row.value]))
    const projects: Project[] = projectRows.map((row) => ({
      id: row.id,
      name: row.name,
      notes: row.notes,
      areaId: row.area_id,
      tagIds: parseJson<string[]>(row.tag_ids, [], `项目标签 ${row.id}`),
      order: row.sort_order,
      createdAt: row.created_at,
      completedAt: row.completed_at ?? null,
    }))
    const headings: Heading[] = headingRows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      name: row.name,
      order: row.sort_order,
    }))
    const tags: Tag[] = tagRows.map((row) => ({
      id: row.id,
      name: row.name,
      ...(row.color !== null ? { color: row.color } : {}),
      ...(row.sort_order !== null ? { order: row.sort_order } : {}),
    }))
    const areas: Area[] = areaRows.map((row) => ({
      id: row.id,
      name: row.name,
      notes: row.notes,
      tagIds: parseJson<string[]>(row.tag_ids, [], `领域标签 ${row.id}`),
      order: row.sort_order,
      createdAt: row.created_at,
    }))
    return {
      tasks: taskRows.map(fromTaskRow),
      projects,
      headings,
      tags,
      areas,
      sortOrders: parseJson<SortOrders>(meta.get(META_SORT) ?? null, {}, "视图排序"),
      seeded: parseJson<unknown>(meta.get(META_SEEDED) ?? null, false, "seeded") === true,
    }
  }

  async transaction<T>(work: (tx: StorageTransaction) => Promise<T> | T): Promise<T> {
    await this.ensureSchema()
    await this.driver.run("BEGIN IMMEDIATE")
    try {
      const result = await work(this.createTx())
      await this.driver.run("COMMIT")
      return result
    } catch (error) {
      try {
        await this.driver.run("ROLLBACK")
      } catch {
        // The original failure is what matters; a broken rollback surfaces on next use.
      }
      throw error
    }
  }

  async seed(sample: SeedData): Promise<void> {
    await this.transaction(async () => {
      // Direct statements on the same connection participate in the open transaction.
      await this.driver.run("DELETE FROM tasks")
      await this.driver.run("DELETE FROM projects")
      await this.driver.run("DELETE FROM headings")
      await this.driver.run("DELETE FROM tags")
      await this.driver.run("DELETE FROM areas")
      await this.driver.run("DELETE FROM meta")
      const tx = this.createTx()
      for (const task of sample.tasks) await tx.putTask(clone(task))
      for (const project of sample.projects) await tx.putProject(project)
      for (const heading of sample.headings) await tx.putHeading(heading)
      for (const tag of sample.tags) await tx.putTag(tag)
      for (const area of sample.areas) await tx.putArea(area)
      await tx.putSortOrders({})
      await tx.setSeeded(true)
    })
  }

  private createTx(): StorageTransaction {
    const driver = this.driver
    return {
      putTask: async (task) => {
        if (typeof task?.id !== "string") throw new Error("putTask 需要 string id")
        await driver.run(TASK_UPSERT, toTaskParams(task))
      },
      putTasks: async (items) => {
        for (const task of items) {
          if (typeof task?.id !== "string") throw new Error("putTasks 需要 string id")
          await driver.run(TASK_UPSERT, toTaskParams(task))
        }
      },
      deleteTask: async (id) => {
        if (typeof id !== "string") throw new Error("deleteTask 需要 string id")
        await driver.run("DELETE FROM tasks WHERE id = ?", [id])
      },
      deleteTasks: async (ids) => {
        for (const id of ids) {
          if (typeof id !== "string") throw new Error("deleteTasks 需要 string id")
        }
        for (let index = 0; index < ids.length; index += DELETE_CHUNK) {
          const chunk = ids.slice(index, index + DELETE_CHUNK)
          const placeholders = chunk.map(() => "?").join(", ")
          await driver.run(`DELETE FROM tasks WHERE id IN (${placeholders})`, chunk)
        }
      },
      putProject: async (project) => {
        if (typeof project?.id !== "string") throw new Error("putProject 需要 string id")
        await driver.run(
          `INSERT INTO projects (id, name, notes, area_id, tag_ids, sort_order, created_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, notes = excluded.notes,
             area_id = excluded.area_id, tag_ids = excluded.tag_ids,
             sort_order = excluded.sort_order, created_at = excluded.created_at,
             completed_at = excluded.completed_at`,
          [
            project.id,
            project.name,
            project.notes,
            project.areaId,
            JSON.stringify(project.tagIds),
            project.order,
            project.createdAt,
            project.completedAt ?? null,
          ],
        )
      },
      putHeading: async (heading) => {
        if (typeof heading?.id !== "string") throw new Error("putHeading 需要 string id")
        await driver.run(
          `INSERT INTO headings (id, project_id, name, sort_order) VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET project_id = excluded.project_id, name = excluded.name,
             sort_order = excluded.sort_order`,
          [heading.id, heading.projectId, heading.name, heading.order],
        )
      },
      putTag: async (tag) => {
        if (typeof tag?.id !== "string") throw new Error("putTag 需要 string id")
        await driver.run(
          `INSERT INTO tags (id, name, color, sort_order) VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, color = excluded.color,
             sort_order = excluded.sort_order`,
          [tag.id, tag.name, tag.color ?? null, tag.order ?? null],
        )
      },
      putArea: async (area) => {
        if (typeof area?.id !== "string") throw new Error("putArea 需要 string id")
        await driver.run(
          `INSERT INTO areas (id, name, notes, tag_ids, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, notes = excluded.notes,
             tag_ids = excluded.tag_ids, sort_order = excluded.sort_order,
             created_at = excluded.created_at`,
          [area.id, area.name, area.notes, JSON.stringify(area.tagIds), area.order, area.createdAt],
        )
      },
      deleteProject: async (id) => {
        if (typeof id !== "string") throw new Error("deleteProject 需要 string id")
        await driver.run("DELETE FROM projects WHERE id = ?", [id])
      },
      deleteHeading: async (id) => {
        if (typeof id !== "string") throw new Error("deleteHeading 需要 string id")
        await driver.run("DELETE FROM headings WHERE id = ?", [id])
      },
      deleteTag: async (id) => {
        if (typeof id !== "string") throw new Error("deleteTag 需要 string id")
        await driver.run("DELETE FROM tags WHERE id = ?", [id])
      },
      deleteArea: async (id) => {
        if (typeof id !== "string") throw new Error("deleteArea 需要 string id")
        await driver.run("DELETE FROM areas WHERE id = ?", [id])
      },
      putSortOrders: async (sortOrders) => {
        if (typeof sortOrders !== "object" || sortOrders === null || Array.isArray(sortOrders)) {
          throw new Error("putSortOrders 需要对象")
        }
        await driver.run(META_UPSERT, [META_SORT, JSON.stringify(sortOrders)])
      },
      setSeeded: async (seeded) => {
        await driver.run(META_UPSERT, [META_SEEDED, JSON.stringify(seeded)])
      },
    }
  }
}

export function createSqliteStorage(driver: SqlDriver): SqliteStorage {
  return new SqliteStorage(driver)
}
