import { useCallback, useRef, useState } from "react"

/**
 * Horizontal touch swipe on a task row (Things iPhone, documented at
 * https://culturedcode.com/things/support/articles/2803582 — "swipe left to select",
 * "swipe right to bring up When"). Documented behaviour, not device-verified.
 *
 * Arbitration: the row carries `touch-action: pan-y`, so the browser keeps vertical
 * pans (scrolling) and hands horizontal movement to us. A touch that first moves
 * predominantly sideways becomes a swipe; one that moves up/down is left to the
 * native scroll and never re-examined. The row content tracks the finger 1:1 up to
 * the threshold and at a third of the speed beyond it; the action fires on release.
 */

export type RowSwipeDirection = "left" | "right"

/** Finger travel (px) before a touch is classified as swipe or scroll. */
export const SWIPE_SLOP_PX = 10
/** Travel past which lifting the finger commits the swipe's action. */
export const SWIPE_THRESHOLD_PX = 64
const RESISTANCE = 3

export interface RowSwipeState {
  /** Horizontal translation of the row content in px (negative = left); 0 when settled. */
  offset: number
  /** Direction being revealed. Kept after release so the hint outlives the spring-back. */
  direction: RowSwipeDirection | null
  /** Past the threshold: lifting the finger now commits the action. */
  armed: boolean
  /** Finger still down and owned by the swipe (content follows without transition). */
  tracking: boolean
}

/** The slice of a pointer event the gesture reads (React synthetic or native). */
export interface SwipePointerEvent {
  pointerId: number
  pointerType: string
  clientX: number
  clientY: number
}

interface Gesture {
  pointerId: number
  x: number
  y: number
  direction: RowSwipeDirection | null
  /** Travel along the chosen direction at the last move. */
  along: number
}

const IDLE: RowSwipeState = { offset: 0, direction: null, armed: false, tracking: false }

/**
 * @param canSwipe whether a swipe in that direction does anything on this row; a
 *   direction that does nothing never claims the touch (the scroll keeps it).
 */
export function useTaskRowSwipe(
  canSwipe: (direction: RowSwipeDirection) => boolean,
  onSwipe: (direction: RowSwipeDirection) => void,
) {
  const [state, setState] = useState<RowSwipeState>(IDLE)
  const gesture = useRef<Gesture | null>(null)
  const canSwipeRef = useRef(canSwipe)
  canSwipeRef.current = canSwipe
  const onSwipeRef = useRef(onSwipe)
  onSwipeRef.current = onSwipe

  const down = useCallback((event: SwipePointerEvent) => {
    if (event.pointerType !== "touch") return
    gesture.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      direction: null,
      along: 0,
    }
    setState((latest) => (latest.direction ? IDLE : latest))
  }, [])

  const move = useCallback((event: SwipePointerEvent) => {
    const current = gesture.current
    if (!current || event.pointerId !== current.pointerId) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (!current.direction) {
      if (Math.hypot(dx, dy) < SWIPE_SLOP_PX) return
      const direction: RowSwipeDirection | null =
        Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : null
      // Ties and vertical-dominant movement belong to the scroll; so does a direction
      // without an action.
      if (!direction || !canSwipeRef.current(direction)) {
        gesture.current = null
        return
      }
      current.direction = direction
    }
    const along = current.direction === "left" ? -dx : dx
    current.along = along
    const travel =
      along <= 0
        ? along / RESISTANCE
        : along <= SWIPE_THRESHOLD_PX
          ? along
          : SWIPE_THRESHOLD_PX + (along - SWIPE_THRESHOLD_PX) / RESISTANCE
    setState({
      offset: current.direction === "left" ? -travel : travel,
      direction: current.direction,
      armed: along >= SWIPE_THRESHOLD_PX,
      tracking: true,
    })
  }, [])

  const springBack = useCallback(() => {
    setState((latest) => (latest.offset === 0 && !latest.tracking ? latest : { ...latest, offset: 0, armed: false, tracking: false }))
  }, [])

  /** Finger lifted: springs back and commits when the threshold was passed. */
  const end = useCallback(() => {
    const current = gesture.current
    gesture.current = null
    springBack()
    if (current?.direction && current.along >= SWIPE_THRESHOLD_PX) {
      onSwipeRef.current(current.direction)
    }
  }, [springBack])

  /** The gesture is over without a release (pointercancel, or the long-press took it). */
  const cancel = useCallback(() => {
    gesture.current = null
    springBack()
  }, [springBack])

  /** After the spring-back transition: drops the hint layer. */
  const settle = useCallback(() => {
    setState((latest) => (latest.tracking || latest.offset !== 0 ? latest : { ...latest, direction: null }))
  }, [])

  return { state, down, move, end, cancel, settle }
}
