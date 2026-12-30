import { useMemo, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { TaskList } from "@/components/TaskList"
import { TagFilterRow } from "@/components/TagFilterRow"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import { dateText, effectiveTagIds, logbookFilterTagIds, timestampToKey } from "@todo-things/core"
import type { Task, View } from "@todo-things/core"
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
  const filterTags = filterTagId
    ? tags.filter((tag) => tag.id === filterTagId)
    : tags.filter((tag) => logbookFilterTagIds(finishedAll, projects, areas, tags).includes(tag.id))
  const finished = filterTagId
    ? finishedAll.filter((task) => effectiveTagIds(task, projects, areas).includes(filterTagId))
    : finishedAll

  const groups = new Map<string, Task[]>()
  for (const task of finished) {
    const key = timestampToKey(finishedAt(task))
    const list = groups.get(key)
    if (list) list.push(task)
    else groups.set(key, [task])
  }
  const dateKeys = [...groups.keys()].sort((a, b) => b.localeCompare(a))

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="logbook" className="size-7 md:size-[22px]" />}
        title="日志簿"
        right={<ListOptionsMenu variant="nav" />}
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {finished.length === 0 ? (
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
