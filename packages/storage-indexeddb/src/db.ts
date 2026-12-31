import Dexie, { type Table, type Transaction } from "dexie"
import type { Area, Heading, Project, Tag, Task } from "@todo-things/core"
import { META_SEEDED, META_SORT } from "@todo-things/storage"

export const DB_NAME = "todo-things-v3"

export { META_SEEDED, META_SORT }

export interface MetaRow {
  key: string
  value: unknown
}

/**
 * Dexie schema stays on the original `todo-things-v3` database name so existing Web
 * data, including `seeded` and `sortOrders` metadata rows, upgrades in place. Version 2
 * adds the `areas` table; the upgrade pass fills the new `areaId`/`tagIds` container
 * fields with null/[] so old rows match the v2 record shape exactly. Task indexes are
 * unchanged, so no costly index rebuild is triggered.
 */
export class TodoThingsDB extends Dexie {
  tasks!: Table<Task, string>
  projects!: Table<Project, string>
  headings!: Table<Heading, string>
  tags!: Table<Tag, string>
  areas!: Table<Area, string>
  meta!: Table<MetaRow, string>

  constructor(name: string = DB_NAME) {
    super(name)
    this.version(1).stores({
      tasks: "id, status, projectId, headingId, plannedDate, deadlineDate",
      projects: "id, order",
      headings: "id, projectId, order",
      tags: "id",
      meta: "key",
    })
    this.version(2)
      .stores({
        tasks: "id, status, projectId, headingId, plannedDate, deadlineDate",
        projects: "id, order",
        headings: "id, projectId, order",
        tags: "id",
        areas: "id, order",
        meta: "key",
      })
      .upgrade(async (tx: Transaction) => {
        await tx.table("tasks").toCollection().modify((task: Record<string, unknown>) => {
          if (task.areaId === undefined) task.areaId = null
        })
        await tx.table("projects").toCollection().modify((project: Record<string, unknown>) => {
          if (project.areaId === undefined) project.areaId = null
          if (project.tagIds === undefined) project.tagIds = []
        })
      })
    // Version 3 adds repetition/reminder fields. They carry no indexes, so the upgrade
    // only normalizes rows written by older versions (schemaless in Dexie).
    this.version(3)
      .stores({
        tasks: "id, status, projectId, headingId, plannedDate, deadlineDate",
        projects: "id, order",
        headings: "id, projectId, order",
        tags: "id",
        areas: "id, order",
        meta: "key",
      })
      .upgrade(async (tx: Transaction) => {
        await tx.table("tasks").toCollection().modify((task: Record<string, unknown>) => {
          if (task.repeatRule === undefined) task.repeatRule = null
          if (task.repeatOriginId === undefined) task.repeatOriginId = null
          if (task.spawnedFromId === undefined) task.spawnedFromId = null
          if (task.reminder === undefined) task.reminder = null
        })
      })
    // Version 4 adds project completion (主人裁定 2026-12-31). No indexes; the upgrade
    // only normalizes rows written by older versions (schemaless in Dexie).
    this.version(4)
      .stores({
        tasks: "id, status, projectId, headingId, plannedDate, deadlineDate",
        projects: "id, order",
        headings: "id, projectId, order",
        tags: "id",
        areas: "id, order",
        meta: "key",
      })
      .upgrade(async (tx: Transaction) => {
        await tx.table("projects").toCollection().modify((project: Record<string, unknown>) => {
          if (project.completedAt === undefined) project.completedAt = null
        })
      })
  }
}
