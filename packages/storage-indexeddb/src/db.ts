import Dexie, { type Table } from "dexie"
import type { Heading, Project, Tag, Task } from "@todo-things/core"
import { META_SEEDED, META_SORT } from "@todo-things/storage"

export const DB_NAME = "todo-things-v3"

export { META_SEEDED, META_SORT }

export interface MetaRow {
  key: string
  value: unknown
}

/**
 * Dexie schema stays on version 1 with the original `todo-things-v3` database name so
 * existing Web data, including `seeded` and `sortOrders` metadata rows, upgrades in place.
 */
export class TodoThingsDB extends Dexie {
  tasks!: Table<Task, string>
  projects!: Table<Project, string>
  headings!: Table<Heading, string>
  tags!: Table<Tag, string>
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
  }
}
