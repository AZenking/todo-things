import { useEffect, useState } from "react"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { TaskEditor } from "@/components/TaskEditor"
import { TaskRow } from "@/components/TaskRow"
import type { Task, View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

function SortableTaskRow({
  task,
  view,
  dragDisabled,
  planBadgeDate,
}: {
  task: Task
  view: View
  dragDisabled: boolean
  planBadgeDate?: string
}) {
  const selected = useAppStore((state) => state.selection.includes(task.id))
  const selectionSize = useAppStore((state) => state.selection.length)
  // Whole-row drag: listeners bind to the row itself (no handle). Touch uses a move
  // threshold so scrolling still wins; the mouse keeps a 4px distance constraint.
  // Release-phase settle: 150ms strong ease-out (gestures: track phase stays 1:1 —
  // the DragOverlay has no transition; only sibling displacement animates).
  const { attributes, listeners, setNodeRef, transform, isDragging } = useSortable({
      id: task.id,
      transition: { duration: 150, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
      // Multi-selection (>1 rows) disables row drag: group drag needs group order
      // semantics we deliberately do not guess (documented in the phase 3 report).
      disabled: dragDisabled || task.status !== "open" || (selectionSize > 1 && selectionSize !== 0),
    })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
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
}: {
  tasks: Task[]
  view: View
  groupKey: string
  planBadgeDate?: string
  dragDisabled?: boolean
}) {
  const editingId = useAppStore((state) => state.editingId)
  const draft = useAppStore((state) => state.draft)
  const reorderGroup = useAppStore((state) => state.reorderGroup)
  const updateVisibleOrder = useAppStore((state) => state.updateVisibleOrder)
  const [activeId, setActiveId] = useState<string | null>(null)

  // Registry for ⌘A / Shift-range / ↑↓ keyboard selection (PRD R04 §5). Per group,
  // so views with several TaskLists (Today 普通/今晚) union into one visible order.
  useEffect(() => {
    updateVisibleOrder(groupKey, tasks.map((task) => task.id))
  }, [groupKey, tasks, updateVisibleOrder])
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const draggingDisabled = dragDisabled || !!editingId || !!draft
  const sortableTasks = tasks.filter((task) => {
    if (editingId && task.id === editingId) return false
    if (draft && task.id === draft.id) return false
    return true
  })
  const ids = sortableTasks.map((task) => task.id)
  const activeTask = activeId ? tasks.find((task) => task.id === activeId) : null

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id))
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = sortableTasks.findIndex((task) => task.id === active.id)
    const newIndex = sortableTasks.findIndex((task) => task.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const reordered = arrayMove(sortableTasks, oldIndex, newIndex).map((task) => task.id)
    reorderGroup(groupKey, reordered)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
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
              />
            )
          })}
        </div>
      </SortableContext>
      <DragOverlay>
        {activeTask ? (
          <div className="flex max-w-[min(420px,80vw)] items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] font-medium leading-5 text-ink shadow-[0_10px_30px_rgb(15_23_42_/_18%)]">
            <span className="inline-flex size-[14px] shrink-0 rounded-[4px] border border-control" />
            <span className="truncate">{activeTask.title.trim() || "未命名任务"}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
