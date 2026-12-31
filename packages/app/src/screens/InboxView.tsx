import { useMemo, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { NewTaskGhost } from "@/components/NewTaskGhost"
import { TagFilterRow } from "@/components/TagFilterRow"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { filterTasksByEffectiveTag, isInboxTask, sortTasks, viewFilterTagIds } from "@todo-things/core"
import { useAppStore } from "@/store"

export function InboxView() {
  const tasks = useAppStore((state) => state.tasks)
  const draft = useAppStore((state) => state.draft)
  const editingId = useAppStore((state) => state.editingId)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const newTask = useAppStore((state) => state.newTask)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  // Per-visit state: switching views starts a fresh 全部 filter (主人要求 #3).
  const [filterTagId, setFilterTagId] = useState<string | null>(null)

  const view = useMemo<View>(() => ({ type: "inbox" }), [])
  const inboxTasks = tasks.filter(
    (task) => isInboxTask(task) || completionGhosts[task.id] === true,
  )
  const sorted = sortTasks(inboxTasks, "inbox", sortOrders)
  const chipIds = viewFilterTagIds(inboxTasks, projects, areas, tags)
  const filterTags = tags.filter((tag) => chipIds.includes(tag.id))
  const filtered = filterTasksByEffectiveTag(sorted, filterTagId, projects, areas)
  const list = draft ? [...filtered, draft] : filtered

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="inbox" className="size-7 md:size-[22px]" />}
        title="收件箱"
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {list.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="inbox" size={32} />}
          title={filterTagId ? "没有带该标签的任务" : "收件箱已清空"}
          action={filterTagId ? undefined : { label: "新建任务", onClick: () => newTask() }}
        />
      ) : (
        <>
          <TaskList tasks={list} view={view} groupKey="inbox" dragDisabled={filterTagId !== null} />
          {!editingId && (
            <div className="mt-1 hidden md:block">
              <NewTaskGhost onClick={() => newTask()} />
            </div>
          )}
        </>
      )}
    </>
  )
}
