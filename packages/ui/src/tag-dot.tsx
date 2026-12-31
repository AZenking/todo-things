import { cn } from "./utils"

/**
 * Small colored dot shown next to tag names. Presentation-only fallback matching
 * `DEFAULT_TAG_COLOR` in @todo-things/core (ui stays independent of core).
 */
const FALLBACK_TAG_COLOR = "#999fa9"

export function TagDot({ color, className }: { color?: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-[7px] shrink-0 rounded-full", className)}
      style={{ backgroundColor: color || FALLBACK_TAG_COLOR }}
    />
  )
}
