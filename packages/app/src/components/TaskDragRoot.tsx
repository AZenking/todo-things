import { createContext, useContext, useRef, useState, type ReactNode } from "react"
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
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable"
import { blockReorder } from "@todo-things/core"
import { useAppStore, useAppStoreApi } from "@/store"

/**
 * One DndContext for the whole shell so a row can be dragged onto sidebar
 * destinations (project/area/tag/今天/某天/随时) as well as reordered inside its
 * list — Things 3 offers both gestures. TaskLists register their row order here;
 * sidebar rows register droppable ids "sidebar:<kind>:<id>".
 */
const TaskDragGroupsContext = createContext<Map<string, string[]> | null>(null)

function DragRowChip({ task }: { task: { id: string; title: string } }) {
  return (
    <div className="flex max-w-[min(420px,80vw)] items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-[14px] font-medium leading-5 text-ink shadow-[0_10px_30px_rgb(15_23_42_/_18%)]">
      <span className="inline-flex size-[14px] shrink-0 rounded-[4px] border border-control" />
      <span className="truncate">{task.title.trim() || "未命名任务"}</span>
    </div>
  )
}

function DragPreview({ activeId }: { activeId: string | null }) {
  const tasks = useAppStore((state) => state.tasks)
  const selection = useAppStore((state) => state.selection)
  if (!activeId) return null
  const active = tasks.find((task) => task.id === activeId)
  if (!active) return null
  const group =
    selection.includes(activeId) && selection.length > 1
      ? selection.map((id) => tasks.find((task) => task.id === id)).filter(Boolean)
      : [active]
  const shown = group.slice(0, 3) as { id: string; title: string }[]
  // Things 3 shows a small stack of the dragged rows; three plus a count keeps it legible.
  return (
    <div className="relative">
      {shown.map((task, index) => (
        <div key={task.id} style={{ transform: `translate(${index * 3}px, ${index * 3}px)` }}>
          <DragRowChip task={task} />
        </div>
      ))}
      {group.length > shown.length && (
        <span className="absolute -right-2 -top-2 rounded-full bg-accent px-1.5 text-[12px] font-semibold leading-[18px] text-on-button">
          +{group.length - shown.length}
        </span>
      )}
    </div>
  )
}

export function TaskDragRoot({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(null)
  // Mutable registry: TaskLists write their row order each render; drag handling
  // reads it in the end/cancel handlers (never re-renders the tree).
  const groupsRef = useRef(new Map<string, string[]>())
  const storeApi = useAppStoreApi()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  /** Rows the gesture moves: the whole selection when the active row is part of it, else just that row. */
  const dragIds = (activeTaskId: string): string[] => {
    const state = storeApi.getState()
    return state.selection.includes(activeTaskId) && state.selection.length > 1
      ? state.selection
      : [activeTaskId]
  }

  const applySidebarDrop = (overId: string, activeTaskId: string) => {
    // "sidebar:<kind>:<id>" → kind "view"|"project"|"area"|"tag", id may contain colons.
    const [, kind, ...tail] = overId.split(":")
    const arg = tail.join(":")
    const state = storeApi.getState()
    const ids = dragIds(activeTaskId)
    // Dropping a row onto the place it already lives must not write an empty change
    // (or clear a heading by re-moving within the same container) — filter no-ops.
    const willChange = ids.filter((id) => {
      const task = state.tasks.find((candidate) => candidate.id === id)
      if (!task || task.status !== "open") return false
      switch (kind) {
        case "view":
          if (arg === "today") {
            return !(
              task.plannedDate === state.today &&
              !task.evening &&
              !task.someday &&
              task.organized
            )
          }
          if (arg === "someday") return !task.someday
          if (arg === "anytime") {
            return !(
              task.organized &&
              !task.plannedDate &&
              !task.evening &&
              !task.someday
            )
          }
          return false
        case "project":
          return task.projectId !== arg
        case "area":
          return task.areaId !== arg
        case "tag":
          return !task.tagIds.includes(arg)
        default:
          return false
      }
    })
    if (willChange.length === 0) return
    switch (kind) {
      case "view":
        if (arg === "today") state.batchSchedule("today", undefined, willChange)
        else if (arg === "someday") state.batchSchedule("someday", undefined, willChange)
        else if (arg === "anytime") state.batchSchedule("anytime", undefined, willChange)
        return
      case "project":
        state.batchMove({ projectId: arg, areaId: null, headingId: null }, willChange)
        return
      case "area":
        state.batchMove({ projectId: null, areaId: arg, headingId: null }, willChange)
        return
      case "tag":
        state.batchAddTag(arg, willChange)
        return
    }
  }

  const applyReorder = (overId: string, activeTaskId: string) => {
    const groups = groupsRef.current
    for (const [groupKey, ids] of groups) {
      if (!ids.includes(activeTaskId)) continue
      const groupIds = ids.filter((id) => dragIds(activeTaskId).includes(id))
      // null also covers a target from another list: cross-list moves stay unsupported.
      const next = blockReorder(ids, groupIds, overId)
      if (!next) return
      storeApi.getState().reorderGroup(groupKey, next)
      return
    }
  }

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id))
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = event
    if (!over) return
    const activeTaskId = String(active.id)
    const overId = String(over.id)
    if (activeTaskId === overId) return
    if (overId.startsWith("sidebar:")) applySidebarDrop(overId, activeTaskId)
    else applyReorder(overId, activeTaskId)
  }

  return (
    <TaskDragGroupsContext.Provider value={groupsRef.current}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        {children}
        <DragOverlay>
          <DragPreview activeId={activeId} />
        </DragOverlay>
      </DndContext>
    </TaskDragGroupsContext.Provider>
  )
}

/** TaskList-internal: registers its sortable rows with the shared drag root. */
export function useTaskDragGroupRegistry() {
  return useContext(TaskDragGroupsContext)
}
