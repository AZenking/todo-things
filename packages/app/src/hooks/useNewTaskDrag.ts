import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react"
import type { NewTaskOptions } from "@todo-things/store"
import { useAppStoreApi } from "@/store"

/**
 * Draggable "+" (Things iPhone "Magic Plus", documented at
 * https://culturedcode.com/things/support/articles/2803582): drag it between two rows
 * to insert a new to-do there, or onto the Inbox target that appears bottom-left to
 * file a new to-do into the Inbox from any list. A plain tap keeps creating a task.
 * Documented behaviour, not device-verified.
 *
 * Touch only (the button is mobile-only). The button carries `touch-action: none` so
 * the browser never turns the drag into a scroll and the pointer stays ours. The
 * button follows the finger through its inline transform; React state changes only
 * when the drop target does, so the lists re-render per target change, not per pixel.
 */

/** Movement (px) that turns a press on "+" into a drag; below it the tap still clicks. */
export const DRAG_SLOP_PX = 8
/** Band along the scroller's top/bottom edges (px) where a drag auto-scrolls it. */
const AUTOSCROLL_EDGE_PX = 64
const AUTOSCROLL_MAX_SPEED = 14
/** Slack around the Inbox target so a near miss still lands on it. */
const TARGET_SLACK_PX = 12

export interface NewTaskDropTarget {
  groupKey: string
  /** Row the new task lands above; null = below the last row of the group. */
  beforeId: string | null
}

export interface NewTaskDragState {
  dragging: boolean
  /** Gap under the finger right now; null when off the lists or over Inbox. */
  target: NewTaskDropTarget | null
  overInbox: boolean
}

/** Groups that accept a drop: key = TaskList groupKey, value = its newTask options. */
export type NewTaskDropGroups = Map<string, NewTaskOptions | undefined>

const IDLE: NewTaskDragState = { dragging: false, target: null, overInbox: false }

interface Gesture {
  pointerId: number
  startX: number
  startY: number
  x: number
  y: number
  /** Became a drag (moved past the slop); a press that never moves stays a tap. */
  moved: boolean
  /** The finger has visited the scroller's middle band, clear of both edge bands. */
  enteredList: boolean
}

export function useNewTaskDrag({
  button,
  inboxTarget,
  scroller,
  groups,
}: {
  button: RefObject<HTMLButtonElement | null>
  inboxTarget: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLElement | null>
  groups: NewTaskDropGroups
}) {
  const [state, setState] = useState<NewTaskDragState>(IDLE)
  const gesture = useRef<Gesture | null>(null)
  const frame = useRef<number | null>(null)
  const suppressClick = useRef(false)
  // The "+" acts on a click only when the press behind it began on the "+" itself. A tap
  // that ends multi-select or dismisses a modal un-hides the button under the finger
  // before the browser dispatches the click, and Chromium delivers that click to the
  // button: a ghost click that would otherwise create a task.
  const pressBeganOnButton = useRef(false)
  /** Latest hit, for code running outside the React render (the auto-scroll loop). */
  const hitRef = useRef<Pick<NewTaskDragState, "target" | "overInbox">>({ target: null, overInbox: false })
  const storeApi = useAppStoreApi()

  /** Where a release at (x, y) lands: the Inbox target, a list gap, or nowhere. */
  const hitTest = useCallback(
    (x: number, y: number): Pick<NewTaskDragState, "target" | "overInbox"> => {
      const rect = inboxTarget.current?.getBoundingClientRect()
      if (
        rect &&
        x >= rect.left - TARGET_SLACK_PX &&
        x <= rect.right + TARGET_SLACK_PX &&
        y >= rect.top - TARGET_SLACK_PX &&
        y <= rect.bottom + TARGET_SLACK_PX
      ) {
        return { target: null, overInbox: true }
      }
      // The whole stack under the finger: the list container is an ancestor of the row hit.
      const list = document
        .elementsFromPoint(x, y)
        .find(
          (node): node is HTMLElement =>
            node instanceof HTMLElement && node.dataset.taskListGroup !== undefined,
        )
      const groupKey = list?.dataset.taskListGroup
      if (!list || !groupKey || !groups.has(groupKey)) return { target: null, overInbox: false }
      let beforeId: string | null = null
      for (const row of list.querySelectorAll<HTMLElement>("[data-task-row]")) {
        const bounds = row.getBoundingClientRect()
        if (y < bounds.top + bounds.height / 2) {
          beforeId = row.dataset.taskId ?? beforeId
          break
        }
      }
      return { target: { groupKey, beforeId }, overInbox: false }
    },
    [groups, inboxTarget],
  )

  const stopAutoScroll = useCallback(() => {
    if (frame.current === null) return
    cancelAnimationFrame(frame.current)
    frame.current = null
  }, [])

  /** Moves the button under the finger and publishes the target when it changed. */
  const track = useCallback(
    (x: number, y: number) => {
      const current = gesture.current
      if (!current) return
      current.x = x
      current.y = y
      const node = button.current
      if (node) node.style.transform = `translate3d(${x - current.startX}px, ${y - current.startY}px, 0)`
      const hit = hitTest(x, y)
      hitRef.current = hit
      const scrollerNode = scroller.current
      if (scrollerNode) {
        const bounds = scrollerNode.getBoundingClientRect()
        if (
          y - bounds.top >= AUTOSCROLL_EDGE_PX &&
          bounds.bottom - y >= AUTOSCROLL_EDGE_PX
        ) {
          current.enteredList = true
        }
      }
      setState((latest) =>
        latest.overInbox === hit.overInbox && latest.target?.groupKey === hit.target?.groupKey &&
        latest.target?.beforeId === hit.target?.beforeId
          ? latest
          : { ...latest, ...hit },
      )
    },
    [button, hitTest, scroller],
  )

  const finish = useCallback(
    (event: PointerEvent | null) => {
      const current = gesture.current
      if (!current) return
      gesture.current = null
      stopAutoScroll()
      if (button.current) button.current.style.transform = ""
      setState(IDLE)
      if (!current.moved) return
      // The drag's trailing click must not create a task; the next tap is a fresh one.
      suppressClick.current = true
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)
      // pointercancel (no event) abandons the drag.
      if (!event) return
      const hit = hitTest(event.clientX, event.clientY)
      const store = storeApi.getState()
      if (hit.overInbox) {
        // The Inbox target files the to-do into the Inbox from any list, so show it there.
        if (store.navigate({ type: "inbox" })) store.newTask({ inbox: true })
        return
      }
      if (hit.target) {
        const { groupKey, beforeId } = hit.target
        store.newTask({ ...groups.get(groupKey), placement: { groupKey, beforeId } })
      }
    },
    [button, groups, hitTest, stopAutoScroll, storeApi],
  )

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const current = gesture.current
      if (!current || event.pointerId !== current.pointerId) return
      if (!current.moved) {
        if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < DRAG_SLOP_PX) {
          return
        }
        current.moved = true
        setState({ ...IDLE, dragging: true })
      }
      track(event.clientX, event.clientY)
    }
    const onUp = (event: PointerEvent) => {
      if (gesture.current?.pointerId === event.pointerId) finish(event)
    }
    const onCancel = (event: PointerEvent) => {
      if (gesture.current?.pointerId === event.pointerId) finish(null)
    }
    const onAnyPointerDown = (event: PointerEvent) => {
      const target = event.target
      pressBeganOnButton.current = target instanceof Node && button.current?.contains(target) === true
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onCancel)
    window.addEventListener("pointerdown", onAnyPointerDown, true)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onCancel)
      window.removeEventListener("pointerdown", onAnyPointerDown, true)
    }
  }, [button, finish, track])

  // Auto-scroll: runs while the finger rests in the edge band of the scroller, and
  // re-runs the hit test as rows slide under the pointer.
  useEffect(() => {
    if (!state.dragging) return
    const step = () => {
      const current = gesture.current
      const element = scroller.current
      if (!current || !element) return
      // The button rests in the bottom band and the Inbox target lives there too: only
      // a finger that has been over the list scrolls it, and never while on Inbox.
      if (!current.enteredList || hitRef.current.overInbox) {
        frame.current = requestAnimationFrame(step)
        return
      }
      const bounds = element.getBoundingClientRect()
      const fromBottom = bounds.bottom - current.y
      const fromTop = current.y - bounds.top
      let speed = 0
      if (fromBottom < AUTOSCROLL_EDGE_PX) {
        speed = ((AUTOSCROLL_EDGE_PX - fromBottom) / AUTOSCROLL_EDGE_PX) * AUTOSCROLL_MAX_SPEED
      } else if (fromTop < AUTOSCROLL_EDGE_PX) {
        speed = -((AUTOSCROLL_EDGE_PX - fromTop) / AUTOSCROLL_EDGE_PX) * AUTOSCROLL_MAX_SPEED
      }
      const before = element.scrollTop
      element.scrollTop = before + speed
      if (element.scrollTop !== before) track(current.x, current.y)
      frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
    return stopAutoScroll
  }, [scroller, state.dragging, stopAutoScroll, track])

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "touch" || !event.isPrimary || gesture.current) return
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      enteredList: false,
    }
  }

  /** True when the click must not create a task: a drag's trailing one, or a ghost. */
  const handleClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    // Keyboard activation (detail 0) has no pointer press behind it and stays allowed.
    if (event.detail !== 0 && !pressBeganOnButton.current) return true
    if (!suppressClick.current) return false
    suppressClick.current = false
    event.preventDefault()
    event.stopPropagation()
    return true
  }

  return { state, onPointerDown, handleClick }
}
