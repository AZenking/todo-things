import { useEffect, useState } from "react"

/**
 * True while any modal layer is open (every Dialog, bottom sheet and menu in the app is a
 * Radix modal layer). Radix's DismissableLayer locks pointer events on `<body>` for as long
 * as at least one such layer exists and restores them when the last closes; that lock is
 * the signal, so present and future overlays are covered without a per-dialog flag.
 */
export function useModalLayerOpen(): boolean {
  const [open, setOpen] = useState(() => document.body.style.pointerEvents === "none")
  useEffect(() => {
    const sync = () => setOpen(document.body.style.pointerEvents === "none")
    const observer = new MutationObserver(sync)
    observer.observe(document.body, { attributes: true, attributeFilter: ["style"] })
    sync()
    return () => observer.disconnect()
  }, [])
  return open
}
