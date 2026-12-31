import { useEffect, useRef, useState, type RefObject } from "react"

/** Finger travel (px) that arms the search on release. */
export const PULL_THRESHOLD_PX = 80
/** Displayed travel asymptote: the list content never moves further than this. */
const PULL_MAX_PX = 120
/** Upward travel that hands the gesture to the native scroll for good. */
const UP_SLOP_PX = 8

export interface PullToSearchState {
  /** Past the threshold: releasing now opens the search. */
  armed: boolean
  /** Finger down while pulling (content follows without a settle transition). */
  pulling: boolean
}

/**
 * Pull down at the top of a list to search (Things iPhone "Quick Find": "Pull down in
 * any list to start a Search", https://culturedcode.com/things/support/articles/2803582;
 * documented behaviour, not device-verified).
 *
 * Touch events rather than pointer events: a cancelable `touchmove` is what keeps the
 * native scroll/overscroll from claiming the gesture once the list is pulled past its
 * top. Away from the top, or on an upward drag, nothing is claimed. The travel is
 * rubber-banded (`max·d/(max+d)`) and written straight to the DOM nodes so the shell
 * does not re-render per move; React state only flips with `pulling`/`armed`.
 */
export function usePullToSearch({
  scroller,
  content,
  indicator,
  enabled,
  onTrigger,
}: {
  /** The scroll container itself (state-backed ref): listeners attach once it exists. */
  scroller: HTMLElement | null
  /** Wraps the scrollable content; translated down by the pull distance. */
  content: RefObject<HTMLDivElement | null>
  /** Hint shown above the content; grows with the pull. */
  indicator: RefObject<HTMLDivElement | null>
  enabled: boolean
  onTrigger: () => void
}): PullToSearchState {
  const [state, setState] = useState<PullToSearchState>({ armed: false, pulling: false })
  const onTriggerRef = useRef(onTrigger)
  onTriggerRef.current = onTrigger

  useEffect(() => {
    if (!enabled || !scroller) return
    const element = scroller
    let startY = 0
    let atTop = false
    let pulling = false
    let armed = false
    let travel = 0

    const render = (pull: number, animate: boolean) => {
      const contentNode = content.current
      const indicatorNode = indicator.current
      if (contentNode) {
        contentNode.style.transform = pull > 0 ? `translate3d(0, ${pull}px, 0)` : ""
        contentNode.style.transition = animate ? "" : "none"
      }
      if (indicatorNode) {
        indicatorNode.style.height = `${pull}px`
        indicatorNode.style.opacity = `${Math.min(1, pull / 40)}`
      }
    }

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return
      atTop = element.scrollTop <= 0
      startY = event.touches[0]!.clientY
      pulling = false
      armed = false
      travel = 0
    }

    const onMove = (event: TouchEvent) => {
      if (!atTop) return
      const dy = event.touches[0]!.clientY - startY
      if (!pulling) {
        if (dy <= 0) {
          if (dy < -UP_SLOP_PX) atTop = false
          return
        }
        if (element.scrollTop > 0) {
          atTop = false
          return
        }
        pulling = true
        element.scrollTop = 0
        setState({ armed: false, pulling: true })
      }
      event.preventDefault()
      travel = dy
      render((PULL_MAX_PX * dy) / (PULL_MAX_PX + dy), false)
      if ((dy >= PULL_THRESHOLD_PX) !== armed) {
        armed = dy >= PULL_THRESHOLD_PX
        setState({ armed, pulling: true })
      }
    }

    const finish = () => {
      atTop = false
      if (!pulling) return
      pulling = false
      armed = false
      render(0, true)
      setState({ armed: false, pulling: false })
    }
    const onEnd = () => {
      const commit = pulling && travel >= PULL_THRESHOLD_PX
      finish()
      if (commit) onTriggerRef.current()
    }
    const onCancel = () => finish()

    element.addEventListener("touchstart", onStart, { passive: true })
    element.addEventListener("touchmove", onMove, { passive: false })
    element.addEventListener("touchend", onEnd)
    element.addEventListener("touchcancel", onCancel)
    return () => {
      element.removeEventListener("touchstart", onStart)
      element.removeEventListener("touchmove", onMove)
      element.removeEventListener("touchend", onEnd)
      element.removeEventListener("touchcancel", onCancel)
    }
  }, [scroller, content, indicator, enabled])

  return state
}
