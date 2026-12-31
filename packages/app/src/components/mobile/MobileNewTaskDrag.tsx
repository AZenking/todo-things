import { useRef, type ReactNode, type RefObject } from "react"
import { useNewTaskDrag, type NewTaskDropGroups } from "@/hooks/useNewTaskDrag"
import { FloatingNewButton, InboxDropTarget } from "@/components/mobile/FloatingNewButton"
import {
  NewTaskDropGroupsProvider,
  NewTaskDropStateProvider,
} from "@/components/mobile/NewTaskDropContext"

/**
 * Wraps the shell: owns the draggable mobile "+" gesture, publishes its drop state to
 * the TaskLists (gap line) and renders the button plus the Inbox corner target.
 */
export function MobileNewTaskDrag({
  scroller,
  children,
}: {
  /** The shell's scroll container; a drag near its edges scrolls it. */
  scroller: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  const groups = useRef<NewTaskDropGroups>(new Map())
  const button = useRef<HTMLButtonElement>(null)
  const inboxTarget = useRef<HTMLDivElement>(null)
  const drag = useNewTaskDrag({ button, inboxTarget, scroller, groups: groups.current })
  return (
    <NewTaskDropGroupsProvider value={groups.current}>
      <NewTaskDropStateProvider value={drag.state}>
        {children}
        <FloatingNewButton
          ref={button}
          dragging={drag.state.dragging}
          onPointerDown={drag.onPointerDown}
          onClick={drag.handleClick}
        />
        {drag.state.dragging && <InboxDropTarget ref={inboxTarget} active={drag.state.overInbox} />}
      </NewTaskDropStateProvider>
    </NewTaskDropGroupsProvider>
  )
}
