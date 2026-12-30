import { useMemo } from "react"
import { EmptyState } from "@/components/EmptyState"
import { NewTaskGhost } from "@/components/NewTaskGhost"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { isInboxTask, sortTasks } from "@todo-things/core"
import { useAppStore } from "@/store"

export function InboxView() {
  const tasks = useAppStore((state) => state.tasks)
  const draft = useAppStore((state) => state.draft)
  const editingId = useAppStore((state) => state.editingId)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const newTask = useAppStore((state) => state.newTask)
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  const completionGhosts = useAppStore((state) => state.completionGhosts)

  const view = useMemo<View>(() => ({ type: "inbox" }), [])
  const inboxTasks = tasks.filter(
    (task) => isInboxTask(task) || completionGhosts[task.id] === true,
  )
  const sorted = sortTasks(inboxTasks, "inbox", sortOrders)
  const list = draft ? [...sorted, draft] : sorted

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="inbox" className="size-7 md:size-[22px]" />}
        title="收件箱"
      />

      {list.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="inbox" size={32} />}
          title="收件箱已清空"
          action={{ label: "新建任务", onClick: () => newTask() }}
        />
      ) : (
        <>
          <TaskList tasks={list} view={view} groupKey="inbox" />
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
