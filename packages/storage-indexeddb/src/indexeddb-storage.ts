import type { SeedData, SortOrders } from "@todo-things/core"
import {
  META_SEEDED,
  META_SORT,
  type StorageSnapshot,
  type StorageTransaction,
  type TodoStorage,
} from "@todo-things/storage"
import { TodoThingsDB } from "./db"

function isSortOrders(value: unknown): value is SortOrders {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  return Object.values(value).every(
    (entry) => Array.isArray(entry) && entry.every((id) => typeof id === "string"),
  )
}

export class IndexedDbStorage implements TodoStorage {
  readonly kind = "indexeddb"
  readonly db: TodoThingsDB

  constructor(db: TodoThingsDB = new TodoThingsDB()) {
    this.db = db
  }

  private async ensureOpen(): Promise<void> {
    if (!this.db.isOpen()) await this.db.open()
  }

  async load(): Promise<StorageSnapshot> {
    await this.ensureOpen()
    const [tasks, projects, headings, tags, areas, seededRow, sortRow] = await Promise.all([
      this.db.tasks.toArray(),
      this.db.projects.toArray(),
      this.db.headings.toArray(),
      this.db.tags.toArray(),
      this.db.areas.toArray(),
      this.db.meta.get(META_SEEDED),
      this.db.meta.get(META_SORT),
    ])
    return {
      tasks,
      projects,
      headings,
      tags,
      areas,
      sortOrders: isSortOrders(sortRow?.value) ? sortRow.value : {},
      seeded: seededRow?.value === true,
    }
  }

  async transaction<T>(work: (tx: StorageTransaction) => Promise<T> | T): Promise<T> {
    await this.ensureOpen()
    return this.db.transaction(
      "rw",
      [this.db.tasks, this.db.projects, this.db.headings, this.db.tags, this.db.areas, this.db.meta],
      async () => {
        const { tasks, projects, headings, tags, areas, meta } = this.db
        const tx: StorageTransaction = {
          async putTask(task) {
            await tasks.put(task)
          },
          async putTasks(items) {
            if (items.length > 0) await tasks.bulkPut(items)
          },
          async deleteTask(id) {
            await tasks.delete(id)
          },
          async deleteTasks(ids) {
            if (ids.length > 0) await tasks.bulkDelete(ids)
          },
          async putProject(project) {
            await projects.put(project)
          },
          async putHeading(heading) {
            await headings.put(heading)
          },
          async putTag(tag) {
            await tags.put(tag)
          },
          async putArea(area) {
            await areas.put(area)
          },
          async deleteProject(id) {
            await projects.delete(id)
          },
          async deleteHeading(id) {
            await headings.delete(id)
          },
          async deleteTag(id) {
            await tags.delete(id)
          },
          async deleteArea(id) {
            await areas.delete(id)
          },
          async putSortOrders(sortOrders) {
            await meta.put({ key: META_SORT, value: sortOrders })
          },
          async setSeeded(seeded) {
            await meta.put({ key: META_SEEDED, value: seeded })
          },
        }
        return await work(tx)
      },
    )
  }

  async seed(sample: SeedData): Promise<void> {
    await this.ensureOpen()
    await this.db.transaction(
      "rw",
      [this.db.tasks, this.db.projects, this.db.headings, this.db.tags, this.db.areas, this.db.meta],
      async () => {
        await this.db.tasks.clear()
        await this.db.projects.clear()
        await this.db.headings.clear()
        await this.db.tags.clear()
        await this.db.areas.clear()
        await this.db.meta.clear()
        await this.db.tasks.bulkPut(sample.tasks)
        await this.db.projects.bulkPut(sample.projects)
        await this.db.headings.bulkPut(sample.headings)
        await this.db.tags.bulkPut(sample.tags)
        await this.db.areas.bulkPut(sample.areas)
        await this.db.meta.bulkPut([
          { key: META_SEEDED, value: true },
          { key: META_SORT, value: {} },
        ])
      },
    )
  }

  async close(): Promise<void> {
    this.db.close()
  }

  async destroy(): Promise<void> {
    await this.db.delete()
  }
}

export function createIndexedDbStorage(db?: TodoThingsDB): IndexedDbStorage {
  return new IndexedDbStorage(db)
}
