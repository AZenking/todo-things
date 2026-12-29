import { useEffect, useState } from "react"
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
import type { Project, Task } from "@todo-things/core"
import { taskHomeView, taskSearchPath } from "@todo-things/core"
import { useAppStore, useAppStoreApi } from "@/store"

export function SearchDialog() {
  const open = useAppStore((state) => state.searchOpen)
  const closeSearch = useAppStore((state) => state.closeSearch)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const headings = useAppStore((state) => state.headings)
  const tags = useAppStore((state) => state.tags)
  const today = useAppStore((state) => state.today)
  const storeApi = useAppStoreApi()
  const [query, setQuery] = useState("")

  useEffect(() => {
    if (!open) setQuery("")
  }, [open])

  const openTasks = tasks
    .filter((task) => task.status === "open")
    .sort((a, b) => a.order - b.order)

  const selectTask = (task: Task) => {
    const store = storeApi.getState()
    store.closeSearch()
    const view = taskHomeView(task, store.projects, store.today)
    if (!store.navigate(view)) return
    const after = storeApi.getState()
    if (!after.editingId) after.openEditor(task.id)
  }

  const selectProject = (project: Project) => {
    const store = storeApi.getState()
    store.closeSearch()
    store.navigate({ type: "project", projectId: project.id })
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
          <CommandList className="max-h-[min(58vh,420px)] overflow-y-auto p-2 max-md:max-h-none max-md:flex-1">
            <CommandEmpty>没有匹配的任务</CommandEmpty>
            <CommandGroup heading="任务">
              {openTasks.map((task) => {
                const path = taskSearchPath(task, projects, headings, today)
                const taskTags = task.tagIds
                  .map((id) => tags.find((tag) => tag.id === id)?.name)
                  .filter(Boolean)
                const projectName = task.projectId
                  ? projects.find((project) => project.id === task.projectId)?.name ?? ""
                  : ""
                return (
                  <CommandItem
                    key={task.id}
                    value={`${task.title} ${path} ${task.id}`}
                    keywords={[task.notes, projectName, ...taskTags].filter(Boolean) as string[]}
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
