import type { Area, Heading, Project, SeedData, SortOrders, Tag, Task } from "@todo-things/core"

/** Metadata keys kept stable from the original V3 database. */
export const META_SEEDED = "seeded"
export const META_SORT = "sortOrders"

export interface StorageSnapshot {
  tasks: Task[]
  projects: Project[]
  headings: Heading[]
  tags: Tag[]
  areas: Area[]
  sortOrders: SortOrders
  seeded: boolean
}

/**
 * Unit-of-work write surface. Every method participates in the transaction opened by
 * `TodoStorage.transaction`, so multi-entity changes commit or roll back together.
 * Implementations must reject when the underlying write fails.
 */
export interface StorageTransaction {
  putTask(task: Task): Promise<void>
  putTasks(tasks: Task[]): Promise<void>
  deleteTask(id: string): Promise<void>
  deleteTasks(ids: string[]): Promise<void>
  putProject(project: Project): Promise<void>
  putHeading(heading: Heading): Promise<void>
  putTag(tag: Tag): Promise<void>
  putArea(area: Area): Promise<void>
  deleteProject(id: string): Promise<void>
  deleteHeading(id: string): Promise<void>
  deleteTag(id: string): Promise<void>
  deleteArea(id: string): Promise<void>
  putSortOrders(sortOrders: SortOrders): Promise<void>
  setSeeded(seeded: boolean): Promise<void>
}

export interface TodoStorage {
  readonly kind: string
  /** Reads all entities plus metadata. Must reject when the database cannot be opened. */
  load(): Promise<StorageSnapshot>
  /** Runs writes in one atomic unit of work. A thrown error must abort all writes. */
  transaction<T>(work: (tx: StorageTransaction) => Promise<T> | T): Promise<T>
  /**
   * Atomically replaces all entities with the supplied sample, records `seeded: true`
   * and clears saved list ordering. Used for first-run seed and explicit sample reset.
   */
  seed(sample: SeedData): Promise<void>
}
