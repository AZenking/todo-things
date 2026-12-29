import { useEffect, useState } from "react"

/** True on narrow screens when an input is focused or the visual viewport shrinks (soft keyboard). */
export function useMobileKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  useEffect(() => {
    const viewport = window.visualViewport
    const update = () => {
      if (window.innerWidth >= 768) {
        setKeyboardOpen(false)
        return
      }
      const focused = document.activeElement
      const typing =
        focused instanceof HTMLElement &&
        (focused.tagName === "INPUT" || focused.tagName === "TEXTAREA" || focused.isContentEditable)
      const viewportShrunk = !!viewport && window.innerHeight - viewport.height > 120
      setKeyboardOpen(typing || viewportShrunk)
    }
    const onFocusOut = () => window.setTimeout(update, 0)
    viewport?.addEventListener("resize", update)
    document.addEventListener("focusin", update)
    document.addEventListener("focusout", onFocusOut)
    window.addEventListener("resize", update)
    update()
    return () => {
      viewport?.removeEventListener("resize", update)
      document.removeEventListener("focusin", update)
      document.removeEventListener("focusout", onFocusOut)
      window.removeEventListener("resize", update)
    }
  }, [])
  return keyboardOpen
}
