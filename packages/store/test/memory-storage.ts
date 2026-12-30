import { clone, type Area, type Heading, type Project, type SeedData, type SortOrders, type Tag, type Task } from "@todo-things/core"
import type { StorageSnapshot, StorageTransaction, TodoStorage } from "@todo-things/storage"
import type { Theme } from "@todo-things/core"
import type { PlatformCapabilities, ReminderPermission, ReminderScheduleItem, ReminderScheduler } from "@todo-things/platform"

export class MemoryStorage implements TodoStorage {
  readonly kind = "memory"
  tasks = new Map<string, Task>()
  projects = new Map<string, Project>()
  headings = new Map<string, Heading>()
  tags = new Map<string, Tag>()
  areas = new Map<string, Area>()
  sortOrders: SortOrders = {}
  seeded = false

  failLoad: Error | null = null
  failPutTask: Error | null = null
  /** Per-id failure hook: return true to fail that task's put. */
  failPutTaskFor: ((task: { id: string }) => boolean) | null = null
  failDeleteTasks: Error | null = null
  failSeed: Error | null = null
  failProject: Error | null = null
  failHeading: Error | null = null
  failTag: Error | null = null
  failArea: Error | null = null
  failPutTag: Error | null = null
  failPutSortOrders: Error | null = null
  putGate: Promise<void> | null = null

  seedCalls = 0
  putLog: Array<{ id: string; title: string }> = []

  async load(): Promise<StorageSnapshot> {
    if (this.failLoad) throw this.failLoad
    return {
      tasks: [...this.tasks.values()].map(clone),
      projects: [...this.projects.values()].map(clone),
      headings: [...this.headings.values()].map(clone),
      tags: [...this.tags.values()].map(clone),
      areas: [...this.areas.values()].map(clone),
      sortOrders: clone(this.sortOrders),
      seeded: this.seeded,
    }
  }

  async transaction<T>(work: (tx: StorageTransaction) => Promise<T> | T): Promise<T> {
    const snapshot = {
      tasks: clone(this.tasks),
      projects: clone(this.projects),
      headings: clone(this.headings),
      tags: clone(this.tags),
      areas: clone(this.areas),
      sortOrders: clone(this.sortOrders),
      seeded: this.seeded,
    }
    const tx: StorageTransaction = {
      putTask: async (task) => {
        if (this.putGate) await this.putGate
        if (this.failPutTaskFor?.(task)) throw new Error(`injected failure for ${task.id}`)
        if (this.failPutTask) throw this.failPutTask
        this.putLog.push({ id: task.id, title: task.title })
        this.tasks.set(task.id, clone(task))
      },
      putTasks: async (items) => {
        if (this.failPutTask) throw this.failPutTask
        for (const task of items) this.tasks.set(task.id, clone(task))
      },
      deleteTask: async (id) => {
        if (this.failDeleteTasks) throw this.failDeleteTasks
        this.tasks.delete(id)
      },
      deleteTasks: async (ids) => {
        if (this.failDeleteTasks) throw this.failDeleteTasks
        for (const id of ids) this.tasks.delete(id)
      },
      putProject: async (project) => {
        if (this.failProject) throw this.failProject
        this.projects.set(project.id, clone(project))
      },
      putHeading: async (heading) => {
        if (this.failHeading) throw this.failHeading
        this.headings.set(heading.id, clone(heading))
      },
      putTag: async (tag) => {
        if (this.failTag || this.failPutTag) throw this.failTag ?? this.failPutTag
        this.tags.set(tag.id, clone(tag))
      },
      putArea: async (area) => {
        if (this.failArea) throw this.failArea
        this.areas.set(area.id, clone(area))
      },
      deleteProject: async (id) => {
        this.projects.delete(id)
      },
      deleteHeading: async (id) => {
        this.headings.delete(id)
      },
      deleteTag: async (id) => {
        this.tags.delete(id)
      },
      deleteArea: async (id) => {
        this.areas.delete(id)
      },
      putSortOrders: async (sortOrders) => {
        if (this.failPutSortOrders) throw this.failPutSortOrders
        this.sortOrders = clone(sortOrders)
      },
      setSeeded: async (seeded) => {
        this.seeded = seeded
      },
    }
    try {
      return await work(tx)
    } catch (error) {
      this.tasks = snapshot.tasks
      this.projects = snapshot.projects
      this.headings = snapshot.headings
      this.tags = snapshot.tags
      this.areas = snapshot.areas
      this.sortOrders = snapshot.sortOrders
      this.seeded = snapshot.seeded
      throw error
    }
  }

  async seed(sample: SeedData): Promise<void> {
    this.seedCalls += 1
    if (this.failSeed) throw this.failSeed
    this.tasks = new Map(sample.tasks.map((task) => [task.id, clone(task)]))
    this.projects = new Map(sample.projects.map((project) => [project.id, clone(project)]))
    this.headings = new Map(sample.headings.map((heading) => [heading.id, clone(heading)]))
    this.tags = new Map(sample.tags.map((tag) => [tag.id, clone(tag)]))
    this.areas = new Map(sample.areas.map((area) => [area.id, clone(area)]))
    this.sortOrders = {}
    this.seeded = true
  }
}

export class FakeReminderScheduler implements ReminderScheduler {
  readonly kind = "fake"
  presented: ReminderScheduleItem[] = []
  synced: ReminderScheduleItem[][] = []
  permissionResult: ReminderPermission | "prompt" = "granted"
  failSync: Error | null = null

  canNotify(): boolean {
    return true
  }

  permission(): ReminderPermission | "prompt" {
    return this.permissionResult
  }

  async requestPermission(): Promise<ReminderPermission> {
    return this.permissionResult === "prompt" ? "granted" : this.permissionResult
  }

  sync(items: ReminderScheduleItem[]): void {
    if (this.failSync) throw this.failSync
    this.synced.push(items)
  }

  private fired = new Set<string>()
  firedKeys(): string[] {
    return [...this.fired]
  }
  markFired(key: string): void {
    this.fired.add(key)
  }
}

export class TestPlatform implements PlatformCapabilities {
  readonly kind: "web" | "desktop"
  readonly isDesktop: boolean
  private theme: Theme = "light"
  appliedThemes: Theme[] = []
  private timers = new Map<number, () => void>()
  private nextTimerId = 1
  reminders: ReminderScheduler | null = new FakeReminderScheduler()
  private settings = new Map<string, string>()
  getSetting(key: string): string | null {
    return this.settings.get(key) ?? null
  }
  setSetting(key: string, value: string): void {
    this.settings.set(key, value)
  }

  constructor(kind: "web" | "desktop" = "web") {
    this.kind = kind
    this.isDesktop = kind === "desktop"
  }

  getTheme(): Theme {
    return this.theme
  }

  setTheme(theme: Theme): void {
    this.theme = theme
  }

  applyTheme(theme: Theme): void {
    this.appliedThemes.push(theme)
  }

  subscribeForeground(): () => void {
    return () => {}
  }

  savedFiles: Array<{ filename: string; content: string }> = []
  /** Set the next pick result; an Error instance makes pickTextFile reject. */
  pickFileResult: { name: string; content: string } | null | Error = null

  async saveTextFile(filename: string, content: string): Promise<boolean> {
    this.savedFiles.push({ filename, content })
    return true
  }

  async pickTextFile(): Promise<{ name: string; content: string } | null> {
    if (this.pickFileResult instanceof Error) throw this.pickFileResult
    return this.pickFileResult
  }

  scheduleTimeout(handler: () => void, _timeout: number): number {
    const id = this.nextTimerId
    this.nextTimerId += 1
    this.timers.set(id, handler)
    return id
  }

  clearTimeout(handle: number): void {
    this.timers.delete(handle)
  }

  pendingTimerCount(): number {
    return this.timers.size
  }

  flushTimers(): void {
    const pending = [...this.timers.entries()]
    this.timers.clear()
    for (const [, handler] of pending) handler()
  }
}

export function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void
  const promise = new Promise<void>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

export async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
}
