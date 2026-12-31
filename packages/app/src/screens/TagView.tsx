import { useMemo, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { TagFilterRow } from "@/components/TagFilterRow"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon, ProgressRing, TagDot } from "@todo-things/ui"
import type { Task, View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import {
  effectiveAreaId,
  effectiveTagIds,
  filterTasksByEffectiveTag,
  projectProgress,
  sortTasks,
  viewFilterTagIds,
} from "@todo-things/core"
import { useAppStore, useAppStoreApi } from "@/store"

interface TagGroup {
  key: string
  /** null renders the uncategorized group. */
  projectId: string | null
  areaId: string | null
  name: string
  tasks: Task[]
}

/**
 * Tag view: every open task carrying the tag directly or through its project/area,
 * grouped by container like Things 3. New tasks are not offered here (Things 3 parity).
 */
export function TagView({ tagId }: { tagId: string }) {
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const tags = useAppStore((state) => state.tags)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const openTagManager = useAppStore((state) => state.openTagManager)
  const storeApi = useAppStoreApi()

  const view = useMemo<View>(() => ({ type: "tag", tagId }), [tagId])
  const tag = tags.find((item) => item.id === tagId)
  const [filterTagId, setFilterTagId] = useState<string | null>(null)
  const filtered = filterTagId !== null

  const taggedBase = tasks.filter(
    (task) =>
      (task.status === "open" || completionGhosts[task.id] === true) &&
      effectiveTagIds(task, projects, areas).includes(tagId),
  )
  const chipIds = viewFilterTagIds(taggedBase, projects, areas, tags)
  const filterTags = tags.filter((item) => chipIds.includes(item.id))
  const tagged = filterTasksByEffectiveTag(taggedBase, filterTagId, projects, areas)

  const groups: TagGroup[] = []
  for (const area of areas) {
    const base = sortTasks(
      tagged.filter((task) => !task.projectId && effectiveAreaId(task, projects) === area.id),
      `tag:${tagId}:area:${area.id}`,
      sortOrders,
    )
    if (base.length === 0) continue
    groups.push({ key: `area:${area.id}`, projectId: null, areaId: area.id, name: area.name.trim() || "新建领域", tasks: base })
  }
  for (const project of projects) {
    const base = sortTasks(
      tagged.filter((task) => task.projectId === project.id),
      `tag:${tagId}:project:${project.id}`,
      sortOrders,
    )
    if (base.length === 0) continue
    groups.push({
      key: `project:${project.id}`,
      projectId: project.id,
      areaId: null,
      name: project.name.trim() || "新建项目",
      tasks: base,
    })
  }
  const loose = sortTasks(
    tagged.filter((task) => {
      if (task.projectId) return false
      const areaId = effectiveAreaId(task, projects)
      return !areaId || !areas.some((area) => area.id === areaId)
    }),
    `tag:${tagId}:none`,
    sortOrders,
  )
  if (loose.length > 0) {
    groups.push({ key: "none", projectId: null, areaId: null, name: "未归类", tasks: loose })
  }

  if (!tag) {
    return (
      <>
        <ViewHeader icon={<TagDot />} title="标签" />
        <EmptyState
          icon={<NavIcon name="anytime" size={32} />}
          title="标签不存在"
          action={{ label: "返回今天", onClick: () => storeApi.getState().navigate({ type: "today" }) }}
        />
      </>
    )
  }

  return (
    <>
      <header className="mb-6 flex min-h-9 items-center gap-2 md:min-h-[30px]">
        <h1 className="flex items-center gap-1.5 text-[28px] font-bold leading-9 tracking-normal text-ink md:text-[22px] md:leading-[30px]">
          <TagDot color={tag.color} className="size-6 md:size-[18px]" />
          <span>{tag.name}</span>
        </h1>
        <span className="mt-0.5 text-[14px] font-normal leading-5 text-muted md:text-[13px]">
          {tagged.length}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <ListOptionsMenu onManageTags={openTagManager} />
        </div>
      </header>

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {groups.length === 0 ? (
        <EmptyState
          icon={<TagDot color={tag.color} className="size-8" />}
          title={filtered ? "没有带该标签的任务" : "没有带此标签的开放任务"}
        />
      ) : (
        <div>
          {groups.map((group, index) => {
            const project = group.projectId
              ? projects.find((item) => item.id === group.projectId)
              : null
            const progress = project ? projectProgress(tasks, project.id) : null
            return (
              <section key={group.key} className={cn(index > 0 && "mt-8")}>
                <h2 className="mb-2 flex items-center border-b border-line pb-1.5 text-[16px] font-semibold leading-6 text-ink">
                  {project ? (
                    <button
                      type="button"
                      onClick={() => storeApi.getState().navigate({ type: "project", projectId: project.id })}
                      className="flex min-h-11 max-w-full items-center gap-2 rounded-md text-left text-[16px] font-bold leading-6 text-ink outline-none hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-[21px]"
                    >
                      <ProgressRing
                        done={progress?.done ?? 0}
                        total={progress?.total ?? 0}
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
                <TaskList
                  tasks={group.tasks}
                  view={view}
                  groupKey={`tag:${tagId}:${group.key}`}
                  dragDisabled={filtered}
                />
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
