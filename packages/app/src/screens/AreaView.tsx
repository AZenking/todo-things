import { useLayoutEffect, useMemo, useRef, useState } from "react"
import { Plus } from "lucide-react"
import { EmptyState } from "@/components/EmptyState"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { NewTaskGhost } from "@/components/NewTaskGhost"
import { TagFilterRow } from "@/components/TagFilterRow"
import { TaskList } from "@/components/TaskList"
import { EntityTagPicker } from "@/components/pickers/EntityTagPicker"
import { Textarea } from "@todo-things/ui"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon, ProgressRing, TagDot } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import {
  areaProgress,
  filterTasksByEffectiveTag,
  projectProgress,
  sortTasks,
  viewFilterTagIds,
} from "@todo-things/core"
import { useAppStore } from "@/store"

export function AreaView({ areaId }: { areaId: string }) {
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  const draft = useAppStore((state) => state.draft)
  const editingId = useAppStore((state) => state.editingId)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const updateArea = useAppStore((state) => state.updateArea)
  const createTask = useAppStore((state) => state.newTask)
  const createProject = useAppStore((state) => state.createProject)
  const navigate = useAppStore((state) => state.navigate)
  const requestConfirm = useAppStore((state) => state.requestConfirm)
  const deleteArea = useAppStore((state) => state.deleteArea)
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const [pickerOpen, setPickerOpen] = useState(false)

  const area = areas.find((a) => a.id === areaId)
  const titleRef = useRef<HTMLInputElement>(null)
  const memoRef = useRef<HTMLTextAreaElement>(null)

  const view = useMemo<View>(() => ({ type: "area", areaId }), [areaId])

  useLayoutEffect(() => {
    const element = memoRef.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${Math.max(element.scrollHeight, 22)}px`
  }, [area?.notes])

  if (!area) {
    return (
      <>
        <ViewHeader icon={<NavIcon name="area" size={24} />} title="领域" />
        <EmptyState
          icon={<NavIcon name="area" size={32} />}
          title="领域不存在"
          action={{ label: "返回今天", onClick: () => navigate({ type: "today" }) }}
        />
      </>
    )
  }

  const areaProjects = projects.filter((project) => project.areaId === area.id)
  const openTasks = tasks.filter(
    (task) =>
      (task.status === "open" || completionGhosts[task.id] === true) &&
      task.areaId === area.id,
  )
  const [filterTagId, setFilterTagId] = useState<string | null>(null)
  const filtered = filterTagId !== null
  const progress = areaProgress(tasks, area.id, projects)
  const directBase = sortTasks(openTasks, `area:${area.id}`, sortOrders)
  const draftHere = draft && draft.areaId === area.id && !draft.projectId ? draft : null
  // Unified view chips: the tags the area page's direct rows carry effectively.
  const chipIds = viewFilterTagIds(openTasks, projects, areas, tags)
  const filterTags = filterTagId
    ? tags.filter((tag) => tag.id === filterTagId)
    : tags.filter((tag) => chipIds.includes(tag.id))
  const visibleDirect = filterTasksByEffectiveTag(directBase, filterTagId, projects, areas)
  const directTasks = draftHere && !filterTagId ? [...visibleDirect, draftHere] : visibleDirect
  const areaTags = area.tagIds
    .map((id) => tags.find((tag) => tag.id === id))
    .filter((tag): tag is NonNullable<typeof tag> => !!tag)

  const confirmDelete = () => {
    const taskCount =
      tasks.filter((task) => task.areaId === area.id).length + areaProjects.length
    if (taskCount === 0) {
      void deleteArea(area.id)
      return
    }
    requestConfirm({
      title: `删除领域「${area.name.trim() || "新建领域"}」？`,
      description: `${areaProjects.length} 个项目及其任务将移到未归类，任务不会丢失。`,
      confirmLabel: "删除领域",
      cancelLabel: "取消",
      danger: true,
      onConfirm: () => {
        void deleteArea(area.id)
      },
    })
  }

  return (
    <>
      <header className="mb-0 flex min-w-0 items-center gap-1.5">
        <ProgressRing done={progress.done} total={progress.total} size={24} className="text-accent" />
        <input
          ref={titleRef}
          aria-label="领域名称"
          placeholder="新建领域"
          autoComplete="off"
          value={area.name}
          onChange={(event) => updateArea(area.id, { name: event.target.value })}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === "Enter") {
              event.preventDefault()
              memoRef.current?.focus()
            }
          }}
          className="field-sizing-content min-h-11 min-w-[4.2em] max-w-[calc(100%-64px)] border-0 bg-transparent py-1 text-[28px] font-bold leading-9 text-ink outline-none placeholder:text-hint md:min-h-0 md:py-0 md:text-[22px] md:leading-[30px]"
        />
        <ListOptionsMenu onDeleteArea={confirmDelete} onManageTags={() => setPickerOpen(true)} />
      </header>

      <div className="mt-1 flex flex-wrap items-center gap-1" data-testid="area-tag-chips">
        {areaTags.map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-hover px-[7px] py-px text-[13px] font-normal leading-[18px] text-muted"
          >
            <TagDot color={tag.color} />
            {tag.name}
          </span>
        ))}
        <EntityTagPicker
          kind="area"
          entity={area}
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          trigger={
            <button
              type="button"
              aria-label="编辑领域标签"
              title="标签"
              className="inline-flex min-h-11 items-center gap-1 rounded-[5px] px-[7px] py-px text-[13px] leading-[18px] text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-5"
            >
              <Plus className="size-3" strokeWidth={1.8} />
              标签
            </button>
          }
        />
      </div>

      <Textarea
        ref={memoRef}
        aria-label="领域备注"
        placeholder="备注"
        rows={1}
        value={area.notes}
        onChange={(event) => updateArea(area.id, { notes: event.target.value })}
        className="mb-9 mt-2 min-h-0 resize-none overflow-hidden border-0 bg-transparent p-0 text-[16px] font-normal leading-6 text-muted outline-none placeholder:text-hint focus-visible:border-0 focus-visible:ring-0 md:mb-[39px] md:mt-[7px] md:text-[14px] md:leading-[22px]"
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {directTasks.length > 0 ? (
        <TaskList tasks={directTasks} view={view} groupKey={`area:${area.id}`} dragDisabled={filtered} />
      ) : filtered ? (
        <EmptyState icon={<NavIcon name="area" size={32} />} title="没有带该标签的任务" />
      ) : (
        !editingId && <NewTaskGhost label="新建待办事项" desktop onClick={() => createTask()} />
      )}

      <section className="mt-8" data-testid="area-projects">
        <h2 className="mb-2 border-b border-line pb-2 text-[18px] font-semibold leading-[26px] text-ink md:text-[16px] md:leading-6">
          项目
        </h2>
        {areaProjects.length === 0 ? (
          <NewTaskGhost label="新建项目" onClick={() => void createProject({ areaId: area.id })} />
        ) : (
          <div className="flex flex-col">
            {areaProjects.map((project) => {
              const progressValue = projectProgress(tasks, project.id)
              const name = project.name.trim()
              return (
                <button
                  key={project.id}
                  type="button"
                  data-area-project={project.id}
                  className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[16px] font-bold leading-6 text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-7 md:text-[14px] md:leading-5"
                  onClick={() => navigate({ type: "project", projectId: project.id })}
                >
                  <ProgressRing
                    done={progressValue.done}
                    total={progressValue.total}
                    size={16}
                    className="text-accent"
                  />
                  <span className={cn("truncate", !name && "text-hint")}>{name || "新建项目"}</span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {!editingId && directTasks.length === 0 && (
        <div className="mt-1 hidden md:block">
          <NewTaskGhost onClick={() => createTask()} />
        </div>
      )}
    </>
  )
}
