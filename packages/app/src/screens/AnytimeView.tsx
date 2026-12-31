import { useMemo, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { NewTaskGhost } from "@/components/NewTaskGhost"
import { TagFilterRow } from "@/components/TagFilterRow"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon, ProgressRing } from "@todo-things/ui"
import type { Task, View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import {
  areaProgress,
  filterTasksByEffectiveTag,
  isAnytimeTask,
  projectProgress,
  sortTasks,
  viewFilterTagIds,
} from "@todo-things/core"
import { useAppStore } from "@/store"

interface AnyGroup {
  key: string
  projectId: string | null
  areaId: string | null
  name: string
  tasks: Task[]
  isProject: boolean
  totalOpenInProject: number
  progress?: { done: number; total: number }
}

export function AnytimeView() {
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const draft = useAppStore((state) => state.draft)
  const editingId = useAppStore((state) => state.editingId)
  const today = useAppStore((state) => state.today)
  const sortOrders = useAppStore((state) => state.sortOrders)
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const expandedAnytime = useAppStore((state) => state.expandedAnytime)
  const toggleAnytimeExpanded = useAppStore((state) => state.toggleAnytimeExpanded)
  const navigate = useAppStore((state) => state.navigate)
  const newTask = useAppStore((state) => state.newTask)
  const tags = useAppStore((state) => state.tags)
  const areas = useAppStore((state) => state.areas)
  const [filterTagId, setFilterTagId] = useState<string | null>(null)
  const filtered = filterTagId !== null

  const view = useMemo<View>(() => ({ type: "anytime" }), [])
  const actionableBase = tasks.filter(
    (task) => isAnytimeTask(task, today) || completionGhosts[task.id] === true,
  )
  const chipIds = viewFilterTagIds(actionableBase, projects, areas, tags)
  const filterTags = tags.filter((tag) => chipIds.includes(tag.id))
  // Filter before grouping so counts, progress and empty groups all follow the filter.
  const actionable = filterTasksByEffectiveTag(actionableBase, filterTagId, projects, areas)
  const draftProjectId = draft ? (draft.projectId ?? null) : undefined
  const draftAreaId = draft ? (draft.areaId ?? null) : undefined

  const groups: AnyGroup[] = []
  for (const area of areas) {
    const base = sortTasks(
      actionable.filter((task) => !task.projectId && task.areaId === area.id),
      `anytime:area:${area.id}`,
      sortOrders,
    )
    if (base.length === 0) continue
    groups.push({
      key: `area:${area.id}`,
      projectId: null,
      areaId: area.id,
      name: area.name.trim() || "新建领域",
      tasks: base,
      isProject: false,
      totalOpenInProject: base.length,
      progress: areaProgress(tasks, area.id, projects),
    })
  }
  for (const project of projects) {
    const base = sortTasks(
      actionable.filter((task) => task.projectId === project.id),
      `anytime:${project.id}`,
      sortOrders,
    )
    const draftHere = draft && draftProjectId === project.id ? draft : null
    const items = draftHere ? [...base, draftHere] : base
    const totalOpenInProject = tasks.filter(
      (task) => task.projectId === project.id && task.status === "open",
    ).length
    if (items.length === 0 && totalOpenInProject > 0) continue
    groups.push({
      key: project.id,
      projectId: project.id,
      areaId: null,
      name: project.name.trim() || "新建项目",
      tasks: items,
      isProject: true,
      totalOpenInProject,
      progress: projectProgress(tasks, project.id),
    })
  }

  const uncategorizedBase = sortTasks(
    actionable.filter((task) => !task.projectId && !task.areaId),
    "anytime:none",
    sortOrders,
  )
  const draftUncategorized = draft && !draftProjectId && !draftAreaId ? draft : null
  const uncategorized = draftUncategorized
    ? [...uncategorizedBase, draftUncategorized]
    : uncategorizedBase
  if (uncategorized.length > 0) {
    groups.push({
      key: "none",
      projectId: null,
      areaId: null,
      name: "未归类",
      tasks: uncategorized,
      isProject: false,
      totalOpenInProject: uncategorized.length,
    })
  }

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="anytime" className="size-7 md:size-[22px]" />}
        title="随时"
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {groups.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="anytime" size={32} />}
          title={filtered ? "没有带该标签的任务" : "暂时没有可执行的任务"}
          action={filtered ? undefined : { label: "新建任务", onClick: () => newTask() }}
        />
      ) : (
        <div>
          {groups.map((group, index) => {
            const full =
              expandedAnytime[group.key] ||
              group.tasks.slice(3).some((task) => task.id === editingId)
            const displayed = full ? group.tasks : group.tasks.slice(0, 3)
            const remaining = group.tasks.length - 3
            const empty = group.tasks.length === 0
            return (
              <section key={group.key} className={index > 0 ? "mt-8" : undefined}>
                <h2 className="mb-2 flex items-center border-b border-line pb-1.5 text-[16px] font-semibold leading-6 text-ink">
                  {group.isProject ? (
                    <button
                      type="button"
                      onClick={() => navigate({ type: "project", projectId: group.projectId! })}
                      className="flex min-h-11 max-w-full items-center gap-2 rounded-md text-left text-[16px] font-bold leading-6 text-ink outline-none hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-[21px]"
                    >
                      <ProgressRing
                        done={group.progress?.done ?? 0}
                        total={group.progress?.total ?? 0}
                        size={16}
                        className="text-accent"
                      />
                      <span
                        className={cn(
                          "break-words [overflow-wrap:anywhere]",
                          group.name === "新建项目" && "text-hint",
                        )}
                      >
                        {group.name}
                      </span>
                    </button>
                  ) : group.areaId ? (
                    <button
                      type="button"
                      onClick={() => navigate({ type: "area", areaId: group.areaId! })}
                      className="flex min-h-11 max-w-full items-center gap-2 rounded-md text-left text-[16px] font-bold leading-6 text-ink outline-none hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-[21px]"
                    >
                      <ProgressRing
                        done={group.progress?.done ?? 0}
                        total={group.progress?.total ?? 0}
                        size={16}
                        className="text-accent"
                      />
                      <span className="break-words [overflow-wrap:anywhere]">{group.name}</span>
                    </button>
                  ) : (
                    <span className="flex min-h-11 items-center text-[16px] font-bold leading-6 md:min-h-[21px]">
                      {group.name}
                    </span>
                  )}
                </h2>

                {empty ? (
                  <NewTaskGhost
                    label="新建待办事项"
                    onClick={() =>
                      group.projectId
                        ? newTask({ projectId: group.projectId })
                        : group.areaId
                          ? newTask({ areaId: group.areaId })
                          : newTask()
                    }
                  />
                ) : (
                  <>
                    <TaskList
                      tasks={displayed}
                      view={view}
                      groupKey={`anytime:${group.key}`}
                      dragDisabled={filtered}
                      // A "+" dropped into a group joins that project/area (see the ghost above).
                      newTaskOptions={
                        group.projectId
                          ? { projectId: group.projectId }
                          : group.areaId
                            ? { areaId: group.areaId }
                            : undefined
                      }
                    />
                    {group.tasks.length > 3 && (
                      <button
                        type="button"
                        onClick={() => toggleAnytimeExpanded(group.key)}
                        className="mt-1 inline-flex min-h-11 items-center rounded-md px-1.5 text-[13px] font-normal leading-5 text-muted outline-none hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-6"
                      >
                        {full ? "收起" : `还显示 ${remaining} 个`}
                      </button>
                    )}
                  </>
                )}
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
