import { useMemo, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { TaskList } from "@/components/TaskList"
import { TagFilterRow } from "@/components/TagFilterRow"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import {
  dateText,
  filterTasksByEffectiveTag,
  logbookCompletedProjects,
  projectProgress,
  timestampToKey,
  viewFilterTagIds,
} from "@todo-things/core"
import { ProgressRing } from "@todo-things/ui"
import type { Project, Task, View } from "@todo-things/core"
import { useAppStore } from "@/store"

function finishedAt(task: Task): number {
  return task.completedAt ?? task.canceledAt ?? task.updatedAt
}

export function LogbookView() {
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  const today = useAppStore((state) => state.today)
  const navigate = useAppStore((state) => state.navigate)
  // Per-visit filter like the project page: entering the logbook starts unfiltered.
  const [filterTagId, setFilterTagId] = useState<string | null>(null)

  const view = useMemo<View>(() => ({ type: "logbook" }), [])
  const finishedAll = tasks
    .filter((task) => task.status === "completed" || task.status === "canceled")
    .sort((a, b) => finishedAt(b) - finishedAt(a))
  const chipIds = viewFilterTagIds(finishedAll, projects, areas, tags)
  const filterTags = filterTagId
    ? tags.filter((tag) => tag.id === filterTagId)
    : tags.filter((tag) => chipIds.includes(tag.id))
  const finished = filterTasksByEffectiveTag(finishedAll, filterTagId, projects, areas)
  // 已完成项目与任务同日期分组（主人裁定 2026-12-31）。
  const completedProjects = logbookCompletedProjects(projects)

  const groups = new Map<string, Task[]>()
  for (const task of finished) {
    const key = timestampToKey(finishedAt(task))
    const list = groups.get(key)
    if (list) list.push(task)
    else groups.set(key, [task])
  }
  const projectGroups = new Map<string, Project[]>()
  for (const project of completedProjects) {
    const key = timestampToKey(project.completedAt!)
    const list = projectGroups.get(key)
    if (list) list.push(project)
    else projectGroups.set(key, [project])
  }
  const dateKeys = [...new Set([...groups.keys(), ...projectGroups.keys()])].sort((a, b) =>
    b.localeCompare(a),
  )

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="logbook" className="size-7 md:size-[22px]" />}
        title="日志簿"
        right={<ListOptionsMenu variant="nav" />}
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {finished.length === 0 && completedProjects.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="logbook" size={32} />}
          title="暂无历史记录"
          action={{ label: "返回今天", onClick: () => navigate({ type: "today" }) }}
        />
      ) : (
        <div>
          {dateKeys.map((key, index) => (
            <section key={key} className={index > 0 ? "mt-8" : undefined}>
              <h2 className="mb-2 flex items-center gap-2 border-b border-line pb-2 text-[18px] font-semibold leading-[26px] text-ink md:text-[16px] md:leading-6">
                <span className="tabular-nums">{dateText(key, today)}</span>
              </h2>
              {(projectGroups.get(key) ?? []).map((project) => (
                <button
                  key={project.id}
                  type="button"
                  data-logbook-project={project.id}
                  onClick={() => navigate({ type: "project", projectId: project.id })}
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-md px-0.5 py-1.5 text-left outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-[30px]"
                >
                  <ProgressRing
                    done={projectProgress(tasks, project.id).done}
                    total={projectProgress(tasks, project.id).total}
                    size={20}
                    className="shrink-0 text-muted"
                  />
                  <span className="min-w-0 flex-1 truncate text-[16px] font-normal leading-[24px] text-muted md:text-[14px] md:leading-5">
                    {project.name.trim() || "未命名项目"}
                  </span>
                  <span className="shrink-0 text-[13px] leading-5 text-muted">
                    {dateText(timestampToKey(project.completedAt!), today)}
                  </span>
                </button>
              ))}
              <TaskList
                tasks={groups.get(key) ?? []}
                view={view}
                groupKey={`logbook:${key}`}
                dragDisabled
              />
            </section>
          ))}
        </div>
      )}
    </>
  )
}
