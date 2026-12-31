import { clone, type Area, type Project, type SortOrders, type Task } from "@todo-things/core"
import type { StorageSnapshot, TodoStorage } from "@todo-things/storage"

export interface SaveCoordinatorOptions {
  storage: TodoStorage
  schedule: (fn: () => void, ms: number) => number
  cancel: (handle: number) => void
  delayMs: number
  getTask: (id: string) => Task | undefined
  getProject: (id: string) => Project | undefined
  getArea: (id: string) => Area | undefined
  onTaskError: (taskId: string, error: unknown) => void
  onProjectError: (projectId: string, error: unknown) => void
  onAreaError: (areaId: string, error: unknown) => void
}

/**
 * Serializes writes per entity so an older snapshot can never overwrite a newer one,
 * coalesces debounced edits, and tracks the last successfully persisted snapshot so
 * retries are truthful.
 */
export class SaveCoordinator {
  private readonly options: SaveCoordinatorOptions
  private readonly timers = new Map<string, number>()
  private readonly queues = new Map<string, Promise<unknown>>()
  private readonly lastTasks = new Map<string, string>()
  private readonly lastProjects = new Map<string, string>()
  private readonly failedKeys = new Set<string>()
  private readonly lastAreas = new Map<string, string>()
  private lastSortOrders: string | null = null

  constructor(options: SaveCoordinatorOptions) {
    this.options = options
  }

  prime(snapshot: StorageSnapshot): void {
    this.failedKeys.clear()
    this.lastTasks.clear()
    for (const task of snapshot.tasks) this.lastTasks.set(task.id, JSON.stringify(task))
    this.lastProjects.clear()
    for (const project of snapshot.projects) this.lastProjects.set(project.id, JSON.stringify(project))
    this.lastAreas.clear()
    for (const area of snapshot.areas) this.lastAreas.set(area.id, JSON.stringify(area))
    this.lastSortOrders = JSON.stringify(snapshot.sortOrders)
  }

  markTaskPersisted(task: Task): void {
    this.lastTasks.set(task.id, JSON.stringify(task))
  }

  markProjectPersisted(project: Project): void {
    this.lastProjects.set(project.id, JSON.stringify(project))
  }

  markAreaPersisted(area: Area): void {
    this.lastAreas.set(area.id, JSON.stringify(area))
  }

  markSortOrdersPersisted(sortOrders: SortOrders): void {
    this.lastSortOrders = JSON.stringify(sortOrders)
  }

  private timerKey(kind: "task" | "project" | "area", id: string): string {
    return `${kind}:${id}`
  }

  private clearTimer(key: string): void {
    const handle = this.timers.get(key)
    if (handle !== undefined) {
      this.options.cancel(handle)
      this.timers.delete(key)
    }
  }

  cancelTaskTimers(ids: string[]): void {
    for (const id of ids) this.clearTimer(this.timerKey("task", id))
  }

  cancelAllTimers(): void {
    for (const key of [...this.timers.keys()]) this.clearTimer(key)
  }

  private enqueue<T>(key: string, work: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(key) ?? Promise.resolve()
    const next = previous.catch(() => undefined).then(work)
    this.queues.set(key, next)
    void next.finally(() => {
      if (this.queues.get(key) === next) this.queues.delete(key)
    })
    return next
  }

  async waitForIdle(): Promise<void> {
    while (this.queues.size > 0) {
      await Promise.all([...this.queues.values()].map((pending) => pending.catch(() => undefined)))
    }
  }

  /**
   * Fires every pending debounced write immediately, waits for all queues to settle, and
   * reports whether every tracked write (including earlier failed retries) succeeded.
   * Used on desktop quit and Web background save so nothing pending is silently dropped.
   */
  async flushAll(): Promise<boolean> {
    const flushed: Promise<boolean>[] = []
    for (const key of [...this.timers.keys()]) {
      this.clearTimer(key)
      const separator = key.indexOf(":")
      const kind = key.slice(0, separator)
      const id = key.slice(separator + 1)
      if (kind === "task") flushed.push(this.saveTaskNow(id))
      else if (kind === "project") flushed.push(this.saveProjectNow(id))
      else if (kind === "area") flushed.push(this.saveAreaNow(id))
    }
    await this.waitForIdle()
    const results = await Promise.all(flushed.map((write) => write.catch(() => false)))
    await this.waitForIdle()
    return results.every((ok) => ok) && this.failedKeys.size === 0
  }

  private async writeTaskSnapshot(taskId: string, snapshot: Task): Promise<boolean> {
    const key = this.timerKey("task", taskId)
    return this.enqueue(key, async () => {
      const encoded = JSON.stringify(snapshot)
      if (this.lastTasks.get(taskId) === encoded) return true
      try {
        await this.options.storage.transaction((tx) => tx.putTask(clone(snapshot)))
        this.lastTasks.set(taskId, encoded)
        this.failedKeys.delete(key)
        return true
      } catch (error) {
        this.failedKeys.add(key)
        this.options.onTaskError(taskId, error)
        return false
      }
    })
  }

  /** Persists the latest in-memory snapshot of a task immediately (serialized per id). */
  saveTaskNow(taskId: string): Promise<boolean> {
    this.clearTimer(this.timerKey("task", taskId))
    return this.enqueue(this.timerKey("task", taskId), async () => {
      const task = this.options.getTask(taskId)
      if (!task) return true
      const snapshot = clone(task)
      const encoded = JSON.stringify(snapshot)
      if (this.lastTasks.get(taskId) === encoded) return true
      try {
        await this.options.storage.transaction((tx) => tx.putTask(snapshot))
        this.lastTasks.set(taskId, encoded)
        this.failedKeys.delete(this.timerKey("task", taskId))
        return true
      } catch (error) {
        this.failedKeys.add(this.timerKey("task", taskId))
        this.options.onTaskError(taskId, error)
        return false
      }
    })
  }

  /** Persists a specific snapshot (used when the in-memory row shows an empty title). */
  saveTaskSnapshot(task: Task): Promise<boolean> {
    this.clearTimer(this.timerKey("task", task.id))
    return this.writeTaskSnapshot(task.id, clone(task))
  }

  saveTaskSoon(taskId: string): void {
    const key = this.timerKey("task", taskId)
    this.clearTimer(key)
    const handle = this.options.schedule(() => {
      this.timers.delete(key)
      void this.saveTaskNow(taskId)
    }, this.options.delayMs)
    this.timers.set(key, handle)
  }

  saveProjectNow(projectId: string): Promise<boolean> {
    this.clearTimer(this.timerKey("project", projectId))
    return this.enqueue(this.timerKey("project", projectId), async () => {
      const project = this.options.getProject(projectId)
      if (!project) return true
      const snapshot = clone(project)
      const encoded = JSON.stringify(snapshot)
      if (this.lastProjects.get(projectId) === encoded) return true
      try {
        await this.options.storage.transaction((tx) => tx.putProject(snapshot))
        this.lastProjects.set(projectId, encoded)
        this.failedKeys.delete(this.timerKey("project", projectId))
        return true
      } catch (error) {
        this.failedKeys.add(this.timerKey("project", projectId))
        this.options.onProjectError(projectId, error)
        return false
      }
    })
  }

  saveProjectSoon(projectId: string): void {
    const key = this.timerKey("project", projectId)
    this.clearTimer(key)
    const handle = this.options.schedule(() => {
      this.timers.delete(key)
      void this.saveProjectNow(projectId)
    }, this.options.delayMs)
    this.timers.set(key, handle)
  }

  /** Persists the latest in-memory snapshot of an area immediately (serialized per id). */
  saveAreaNow(areaId: string): Promise<boolean> {
    this.clearTimer(this.timerKey("area", areaId))
    return this.enqueue(this.timerKey("area", areaId), async () => {
      const area = this.options.getArea(areaId)
      if (!area) return true
      const snapshot = clone(area)
      const encoded = JSON.stringify(snapshot)
      if (this.lastAreas.get(areaId) === encoded) return true
      try {
        await this.options.storage.transaction((tx) => tx.putArea(snapshot))
        this.lastAreas.set(areaId, encoded)
        this.failedKeys.delete(this.timerKey("area", areaId))
        return true
      } catch (error) {
        this.failedKeys.add(this.timerKey("area", areaId))
        this.options.onAreaError(areaId, error)
        return false
      }
    })
  }

  saveAreaSoon(areaId: string): void {
    const key = this.timerKey("area", areaId)
    this.clearTimer(key)
    const handle = this.options.schedule(() => {
      this.timers.delete(key)
      void this.saveAreaNow(areaId)
    }, this.options.delayMs)
    this.timers.set(key, handle)
  }

  saveSortOrders(sortOrders: SortOrders): Promise<boolean> {
    return this.enqueue("meta:sort", async () => {
      const encoded = JSON.stringify(sortOrders)
      if (this.lastSortOrders === encoded) return true
      try {
        await this.options.storage.transaction((tx) => tx.putSortOrders(clone(sortOrders)))
        this.lastSortOrders = encoded
        this.failedKeys.delete("meta:sort")
        return true
      } catch {
        this.failedKeys.add("meta:sort")
        return false
      }
    })
  }

  /**
   * Permanently removes tasks after pending writes for those ids settle. Rejects when the
   * storage transaction fails so the caller can keep the rows and report the error.
   */
  async deleteTasksForever(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    this.cancelTaskTimers(ids)
    const pending = ids
      .map((id) => this.queues.get(this.timerKey("task", id)))
      .filter((queue): queue is Promise<unknown> => !!queue)
    if (pending.length > 0) await Promise.all(pending.map((queue) => queue.catch(() => undefined)))
    await this.options.storage.transaction((tx) => tx.deleteTasks(ids))
    for (const id of ids) {
      this.lastTasks.delete(id)
      this.failedKeys.delete(this.timerKey("task", id))
    }
  }

  /** Cancels debounced writes and waits for in-flight writes before a full replace (seed). */
  async prepareReplace(): Promise<void> {
    this.cancelAllTimers()
    await this.waitForIdle()
  }
}
