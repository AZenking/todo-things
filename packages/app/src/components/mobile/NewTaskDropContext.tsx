import { createContext, useContext, useEffect } from "react"
import type { NewTaskOptions } from "@todo-things/store"
import type { NewTaskDragState, NewTaskDropGroups } from "@/hooks/useNewTaskDrag"

/**
 * Shared state of the draggable mobile "+" (see `useNewTaskDrag`): the drag publishes
 * the gap under the finger here, every TaskList reads it to draw its insertion line,
 * and each list registers the newTask options a drop into it must use.
 */

const DropStateContext = createContext<NewTaskDragState>({ dragging: false, target: null, overInbox: false })
const DropGroupsContext = createContext<NewTaskDropGroups | null>(null)

export const NewTaskDropStateProvider = DropStateContext.Provider
export const NewTaskDropGroupsProvider = DropGroupsContext.Provider

/** Current drop state of a "+" drag; TaskLists draw their gap line from it. */
export function useNewTaskDrop(): NewTaskDragState {
  return useContext(DropStateContext)
}

/** Marks a TaskList as a "+" drop destination carrying `options` for its new tasks. */
export function useRegisterNewTaskDropGroup(
  groupKey: string,
  options: NewTaskOptions | undefined,
  enabled: boolean,
): void {
  const groups = useContext(DropGroupsContext)
  useEffect(() => {
    if (!groups || !enabled) return
    groups.set(groupKey, options)
    return () => {
      if (groups.get(groupKey) === options) groups.delete(groupKey)
    }
  }, [groups, groupKey, options, enabled])
}

/** Insertion line drawn in the gap where a dragged "+" would create the task. */
export function NewTaskDropLine() {
  return (
    <div
      data-new-task-drop-line
      aria-hidden="true"
      className="relative z-10 -my-px h-0.5 rounded-full bg-accent"
    />
  )
}
