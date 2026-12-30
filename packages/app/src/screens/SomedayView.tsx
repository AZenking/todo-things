import { useMemo } from "react"
import { EmptyState } from "@/components/EmptyState"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { NewTaskGhost } from "@/components/NewTaskGhost"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { isSomeday, sortTasks } from "@todo-things/core"
import { useAppStore } from "@/store"

export function SomedayView() {
  const tasks = useAppStore((state) => state.tasks)
  const draft = useAppStore((state) => state.draft)
  const editingId = useAppStore((state) => state.editingId)
  const today = useAppStore((state) => state.today)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const newTask = useAppStore((state) => state.newTask)
  const navigate = useAppStore((state) => state.navigate)
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  const completionGhosts = useAppStore((state) => state.completionGhosts)

  const view = useMemo<View>(() => ({ type: "someday" }), [])
  const somedayTasks = sortTasks(
    tasks.filter((task) => isSomeday(task, today) || completionGhosts[task.id] === true),
    "someday",
    sortOrders,
  )
  const list = draft ? [...somedayTasks, draft] : somedayTasks

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="someday" className="size-7 md:size-[22px]" />}
        title="某天"
        right={<ListOptionsMenu variant="nav" />}
      />

      {list.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="someday" size={32} />}
          title="还没有搁置的任务"
          action={{ label: "返回今天", onClick: () => navigate({ type: "today" }) }}
        />
      ) : (
        <>
          <TaskList tasks={list} view={view} groupKey="someday" />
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
