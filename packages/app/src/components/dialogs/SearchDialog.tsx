import { useEffect, useState } from "react"
import { History, Trash2 } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@todo-things/ui"
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@todo-things/ui"
import type { Area, Project, Tag, Task } from "@todo-things/core"
import { taskHomeView, taskSearchPath } from "@todo-things/core"
import { useAppStore, useAppStoreApi } from "@/store"

export function SearchDialog() {
  const open = useAppStore((state) => state.searchOpen)
  const closeSearch = useAppStore((state) => state.closeSearch)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const headings = useAppStore((state) => state.headings)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  const today = useAppStore((state) => state.today)
  const recentSearches = useAppStore((state) => state.recentSearches)
  const pushRecentSearch = useAppStore((state) => state.pushRecentSearch)
  const storeApi = useAppStoreApi()
  const [query, setQuery] = useState("")
  const [includeNotes, setIncludeNotes] = useState(false)
  const [includeHistory, setIncludeHistory] = useState(false)
  const [includeTrash, setIncludeTrash] = useState(false)

  useEffect(() => {
    if (!open) setQuery("")
  }, [open])

  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const openTasks = tasks
    .filter((task) => task.status === "open" || completionGhosts[task.id] === true)
    .sort((a, b) => a.order - b.order)
  // Scopes (PRD R04): notes search is opt-in; history/trash render as extra groups.
  const historyTasks = includeHistory
    ? tasks
        .filter((task) => task.status === "completed" || task.status === "canceled")
        .sort((a, b) => (b.completedAt ?? b.canceledAt ?? 0) - (a.completedAt ?? a.canceledAt ?? 0))
    : []
  const trashTasks = includeTrash
    ? tasks.filter((task) => task.status === "deleted").sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0))
    : []

  const selectTask = (task: Task) => {
    const store = storeApi.getState()
    pushRecentSearch(query)
    store.closeSearch()
    const view = taskHomeView(task, store.projects, store.today, store.areas)
    if (!store.navigate(view)) return
    const after = storeApi.getState()
    if (!after.editingId) after.openEditor(task.id)
  }

  const selectProject = (project: Project) => {
    const store = storeApi.getState()
    store.closeSearch()
    store.navigate({ type: "project", projectId: project.id })
  }

  const selectArea = (area: Area) => {
    const store = storeApi.getState()
    store.closeSearch()
    store.navigate({ type: "area", areaId: area.id })
  }

  const selectTag = (tag: Tag) => {
    const store = storeApi.getState()
    store.closeSearch()
    store.navigate({ type: "tag", tagId: tag.id })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeSearch()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-[12%] max-h-none w-[min(560px,calc(100vw-32px))] translate-y-0 gap-0 overflow-hidden rounded-[14px] border border-line bg-surface p-0 max-md:left-0 max-md:top-0 max-md:h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:rounded-none max-md:border-0"
      >
        <DialogTitle className="sr-only">搜索任务</DialogTitle>
        <Command shouldFilter className="h-full">
          <CommandInput
            autoFocus
            placeholder="搜索任务、项目或标签…"
            value={query}
            onValueChange={setQuery}
            className="h-12 text-[15px] md:h-11"
          />
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 pb-2 pt-1 text-[13px]">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="checkbox"
                aria-label="包含备注"
                checked={includeNotes}
                onChange={(event) => setIncludeNotes(event.target.checked)}
                className="size-3.5 accent-[var(--accent)]"
              />
              包含备注
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="checkbox"
                aria-label="包含历史"
                checked={includeHistory}
                onChange={(event) => setIncludeHistory(event.target.checked)}
                className="size-3.5 accent-[var(--accent)]"
              />
              <History className="size-3" strokeWidth={1.8} />
              历史与已完成
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="checkbox"
                aria-label="包含废纸篓"
                checked={includeTrash}
                onChange={(event) => setIncludeTrash(event.target.checked)}
                className="size-3.5 accent-[var(--accent)]"
              />
              <Trash2 className="size-3" strokeWidth={1.8} />
              废纸篓
            </label>
          </div>
          <CommandList className="max-h-[min(58vh,420px)] overflow-y-auto p-2 max-md:max-h-none max-md:flex-1">
            <CommandEmpty>没有匹配的任务</CommandEmpty>
            <CommandGroup heading="任务">
              {openTasks.map((task) => {
                const path = taskSearchPath(task, projects, headings, today, areas)
                const taskTags = task.tagIds
                  .map((id) => tags.find((tag) => tag.id === id)?.name)
                  .filter(Boolean)
                const projectName = task.projectId
                  ? projects.find((project) => project.id === task.projectId)?.name ?? ""
                  : ""
                return (
                  <CommandItem
                    key={task.id}
                    value={includeNotes ? `${task.title} ${path} ${task.notes} ${task.id}` : `${task.title} ${path} ${task.id}`}
                    keywords={[projectName, ...taskTags].filter(Boolean) as string[]}
                    onSelect={() => selectTask(task)}
                    className="min-h-11 items-start gap-2 px-2 py-2 md:min-h-10"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium leading-5 text-ink">
                        {task.title.trim() || "未命名任务"}
                      </div>
                      <div className="truncate text-[13px] font-normal leading-5 text-muted">
                        {path}
                      </div>
                    </div>
                  </CommandItem>
                )
              })}
            </CommandGroup>
            {historyTasks.length > 0 && (
              <CommandGroup heading="历史">
                {historyTasks.map((task) => {
                  const path = taskSearchPath(task, projects, headings, today, areas)
                  return (
                    <CommandItem
                      key={task.id}
                      value={`${task.title} ${path} ${task.id}`}
                      keywords={(includeNotes ? [task.notes, path] : [path]).filter(Boolean) as string[]}
                      onSelect={() => selectTask(task)}
                      className="min-h-11 items-start gap-2 px-2 py-2 md:min-h-10"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium leading-5 text-ink">
                          {task.title.trim() || "未命名任务"}
                        </div>
                        <div className="truncate text-[13px] font-normal leading-5 text-muted">
                          {task.status === "completed" ? "已完成 · " : "已取消 · "}
                          {path}
                        </div>
                      </div>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )}
            {trashTasks.length > 0 && (
              <CommandGroup heading="废纸篓">
                {trashTasks.map((task) => {
                  const path = taskSearchPath(task, projects, headings, today, areas)
                  return (
                    <CommandItem
                      key={task.id}
                      value={`${task.title} ${path} ${task.id}`}
                      keywords={(includeNotes ? [task.notes, path] : [path]).filter(Boolean) as string[]}
                      onSelect={() => selectTask(task)}
                      className="min-h-11 items-start gap-2 px-2 py-2 md:min-h-10"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium leading-5 text-ink">
                          {task.title.trim() || "未命名任务"}
                        </div>
                        <div className="truncate text-[13px] font-normal leading-5 text-muted">
                          废纸篓 · {path}
                        </div>
                      </div>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )}
            {query.trim().length === 0 && recentSearches.length > 0 && (
              <CommandGroup heading="最近搜索">
                {recentSearches.map((recent) => (
                  <CommandItem
                    key={recent}
                    value={recent}
                    onSelect={() => setQuery(recent)}
                    className="min-h-11 items-start gap-2 px-2 py-2 md:min-h-10"
                  >
                    <div className="min-w-0 flex-1 truncate text-[14px] leading-5 text-ink">{recent}</div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            <CommandGroup heading="领域">
              {areas.map((area) => {
                const name = area.name.trim() || "新建领域"
                return (
                  <CommandItem
                    key={area.id}
                    value={`${name} ${area.notes} ${area.id}`}
                    onSelect={() => selectArea(area)}
                    className="min-h-11 items-start gap-2 px-2 py-2 md:min-h-10"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium leading-5 text-ink">
                        {name}
                      </div>
                      <div className="truncate text-[13px] font-normal leading-5 text-muted">
                        领域
                      </div>
                    </div>
                  </CommandItem>
                )
              })}
            </CommandGroup>
            <CommandGroup heading="标签">
              {tags.map((tag) => (
                <CommandItem
                  key={tag.id}
                  value={`${tag.name} ${tag.id}`}
                  keywords={["标签", "tag"]}
                  onSelect={() => selectTag(tag)}
                  className="min-h-11 items-start gap-2 px-2 py-2 md:min-h-10"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium leading-5 text-ink">
                      #{tag.name}
                    </div>
                    <div className="truncate text-[13px] font-normal leading-5 text-muted">标签</div>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="项目">
              {projects.map((project) => {
                const name = project.name.trim() || "新建项目"
                return (
                  <CommandItem
                    key={project.id}
                    value={`${name} ${project.notes} ${project.id}`}
                    onSelect={() => selectProject(project)}
                    className="min-h-11 items-start gap-2 px-2 py-2 md:min-h-10"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium leading-5 text-ink">
                        {name}
                      </div>
                      <div className="truncate text-[13px] font-normal leading-5 text-muted">
                        项目
                      </div>
                    </div>
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
