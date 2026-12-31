import { Fragment, useEffect, useMemo } from "react"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import type { NewTaskOptions } from "@todo-things/store"
import { TaskEditor } from "@/components/TaskEditor"
import { TaskRow } from "@/components/TaskRow"
import { useTaskDragGroupRegistry } from "@/components/TaskDragRoot"
import {
  NewTaskDropLine,
  useNewTaskDrop,
  useRegisterNewTaskDropGroup,
} from "@/components/mobile/NewTaskDropContext"
import { useIsMobile } from "@/hooks/useMediaQuery"
import { placeDraft } from "@todo-things/core"
import type { Task, View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

function SortableTaskRow({
  task,
  view,
  dragDisabled,
  planBadgeDate,
  showPlanDate,
  swipeEnabled,
}: {
  task: Task
  view: View
  dragDisabled: boolean
  planBadgeDate?: string
  showPlanDate?: boolean
  swipeEnabled: boolean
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
          swipeEnabled={swipeEnabled}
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
  newTaskOptions,
}: {
  tasks: Task[]
  view: View
  groupKey: string
  planBadgeDate?: string
  dragDisabled?: boolean
  /** 项目页任务行在标题前显示灰色计划日期胶囊（Things 3 截图, 主人裁定 2026-12-31）。 */
  showPlanDate?: boolean
  /** Options for a task created by dropping the mobile "+" into this list. */
  newTaskOptions?: NewTaskOptions
}) {
  const editingId = useAppStore((state) => state.editingId)
  const draft = useAppStore((state) => state.draft)
  const draftPlacement = useAppStore((state) => state.draftPlacement)
  const updateVisibleOrder = useAppStore((state) => state.updateVisibleOrder)
  const dragGroups = useTaskDragGroupRegistry()
  const isMobile = useIsMobile()
  const drop = useNewTaskDrop()
  // Only an unfiltered list takes the "+" drop: its registered order is what the new
  // task is saved into, so it must be the whole group.
  useRegisterNewTaskDropGroup(groupKey, newTaskOptions, isMobile && !dragDisabled)

  // A draft dropped between two rows (mobile "+") renders at that spot instead of the
  // list end; the store persists the position through visibleOrderMap when it commits.
  const draftId = draft?.id
  const orderedTasks = useMemo(
    () =>
      placeDraft(
        tasks,
        draftId,
        draftPlacement?.groupKey === groupKey ? draftPlacement.beforeId : null,
      ),
    [tasks, draftId, draftPlacement, groupKey],
  )
  const orderedIds = orderedTasks.map((task) => task.id)

  // Registry for ⌘A / Shift-range / ↑↓ keyboard selection (PRD R04 §5). Per group,
  // so views with several TaskLists (Today 普通/今晚) union into one visible order.
  useEffect(() => {
    updateVisibleOrder(groupKey, orderedIds)
  }, [groupKey, orderedIds, updateVisibleOrder])

  // Gap line for a "+" drag hovering this list: before `beforeId`, or after the last row.
  const dropLineBefore =
    drop.dragging && drop.target?.groupKey === groupKey ? drop.target.beforeId : undefined

  const draggingDisabled = dragDisabled || !!editingId || !!draft
  const sortableTasks = orderedTasks.filter((task) => {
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
      <div data-task-list-group={groupKey} className="flex flex-col">
        {orderedTasks.map((task) => (
          <Fragment key={task.id}>
            {dropLineBefore === task.id && <NewTaskDropLine />}
            {editingId && task.id === editingId ? (
              <TaskEditor task={task} />
            ) : draft && task.id === draft.id ? (
              <TaskEditor task={draft} />
            ) : (
              <SortableTaskRow
                task={task}
                view={view}
                dragDisabled={draggingDisabled}
                planBadgeDate={planBadgeDate}
                showPlanDate={showPlanDate}
                swipeEnabled={isMobile}
              />
            )}
          </Fragment>
        ))}
        {dropLineBefore === null && <NewTaskDropLine />}
      </div>
    </SortableContext>
  )
}
