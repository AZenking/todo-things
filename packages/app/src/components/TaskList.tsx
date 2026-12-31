import { useEffect } from "react"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { TaskEditor } from "@/components/TaskEditor"
import { TaskRow } from "@/components/TaskRow"
import { useTaskDragGroupRegistry } from "@/components/TaskDragRoot"
import type { Task, View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

function SortableTaskRow({
  task,
  view,
  dragDisabled,
  planBadgeDate,
  showPlanDate,
}: {
  task: Task
  view: View
  dragDisabled: boolean
  planBadgeDate?: string
  showPlanDate?: boolean
}) {
  const selected = useAppStore((state) => state.selection.includes(task.id))
  // Whole-row drag: listeners bind to the row itself (no handle). Touch uses a move
  // threshold so scrolling still wins; the mouse keeps a 4px distance constraint.
  // Multi-selection drags as one group (Things 3): the shared DndContext moves every
  // selected row when the dragged row is part of the selection.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: dragDisabled || task.status !== "open",
  })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="relative"
    >
      {isDragging && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 rounded bg-accent"
        />
      )}
      <div className={cn(isDragging && "opacity-20")}>
          <TaskRow
          task={task}
          view={view}
          planBadgeDate={planBadgeDate}
          showPlanDate={showPlanDate}
          selected={selected}
          dragHandleProps={
            task.status === "open" ? { attributes, listeners, isDragging } : undefined
          }
        />
      </div>
    </div>
  )
}

export function TaskList({
  tasks,
  view,
  groupKey,
  planBadgeDate,
  dragDisabled = false,
  showPlanDate = false,
}: {
  tasks: Task[]
  view: View
  groupKey: string
  planBadgeDate?: string
  dragDisabled?: boolean
  /** 项目页任务行在标题前显示灰色计划日期胶囊（Things 3 截图, 主人裁定 2026-12-31）。 */
  showPlanDate?: boolean
}) {
  const editingId = useAppStore((state) => state.editingId)
  const draft = useAppStore((state) => state.draft)
  const updateVisibleOrder = useAppStore((state) => state.updateVisibleOrder)
  const dragGroups = useTaskDragGroupRegistry()

  // Registry for ⌘A / Shift-range / ↑↓ keyboard selection (PRD R04 §5). Per group,
  // so views with several TaskLists (Today 普通/今晚) union into one visible order.
  useEffect(() => {
    updateVisibleOrder(groupKey, tasks.map((task) => task.id))
  }, [groupKey, tasks, updateVisibleOrder])

  const draggingDisabled = dragDisabled || !!editingId || !!draft
  const sortableTasks = tasks.filter((task) => {
    if (editingId && task.id === editingId) return false
    if (draft && task.id === draft.id) return false
    return true
  })
  const ids = sortableTasks.map((task) => task.id)
  const idsKey = ids.join("\n")

  // The shared DndContext resolves a drag to this list's rows via this registration.
  useEffect(() => {
    if (!dragGroups) return
    const rows = idsKey.length > 0 ? idsKey.split("\n") : []
    dragGroups.set(groupKey, rows)
    return () => {
      if (dragGroups.get(groupKey) === rows) dragGroups.delete(groupKey)
    }
  }, [dragGroups, groupKey, idsKey])

  return (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      <div className="flex flex-col">
        {tasks.map((task) => {
          if (editingId && task.id === editingId) {
            return <TaskEditor key={task.id} task={task} />
          }
          if (draft && task.id === draft.id) {
            return <TaskEditor key={task.id} task={draft} />
          }
          return (
            <SortableTaskRow
              key={task.id}
              task={task}
              view={view}
              dragDisabled={draggingDisabled}
              planBadgeDate={planBadgeDate}
              showPlanDate={showPlanDate}
            />
          )
        })}
      </div>
    </SortableContext>
  )
}
