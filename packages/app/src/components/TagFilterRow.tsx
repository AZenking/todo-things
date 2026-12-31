import { useEffect, useRef, useState } from "react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@todo-things/ui"
import type { Tag } from "@todo-things/core"
import { cn } from "@todo-things/ui"

const chipClass = (pressed: boolean) =>
  cn(
    "min-h-11 shrink-0 rounded-full px-3 text-[14px] font-medium leading-6 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-7 md:px-2.5",
    pressed ? "bg-hover text-ink" : "text-muted hover:bg-hover hover:text-ink",
  )

/**
 * Things 3 style filter row (主人裁定 2026-12-31 截图对齐): pure-text chips —
 * 「全部」 plus the tags relevant to the current list, selected chip on a gray pill,
 * no color dots. Chips that do not fit the row collapse into a trailing 「…」 menu.
 * Selecting a tag only changes what the view shows; it never edits data.
 */
export function TagFilterRow({
  tags,
  value,
  onChange,
}: {
  tags: Tag[]
  value: string | null
  onChange: (tagId: string | null) => void
}) {
  const rowRef = useRef<HTMLDivElement>(null)
  const [overflowFrom, setOverflowFrom] = useState<number | null>(null)
  const tagKey = tags.map((tag) => tag.id).join(",")

  // Measure which chips fit; the rest collapse into the 「…」 menu (offsetLeft of the
  // hidden chips stays valid because they keep their layout inside the scroll row).
  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    const compute = () => {
      const chips = Array.from(row.querySelectorAll<HTMLElement>("[data-chip]"))
      const limit = row.clientWidth - 36 // reserve room for the 「…」 trigger
      let cut: number | null = null
      for (let index = 0; index < chips.length; index++) {
        const chip = chips[index]!
        if (chip.offsetLeft + chip.offsetWidth > limit) {
          cut = index
          break
        }
      }
      setOverflowFrom(cut)
    }
    compute()
    const observer = new ResizeObserver(compute)
    observer.observe(row)
    return () => observer.disconnect()
  }, [tagKey])

  if (tags.length === 0) return null
  const visibleTags = overflowFrom === null ? tags : tags.slice(0, overflowFrom)
  const overflowTags = overflowFrom === null ? [] : tags.slice(overflowFrom)
  // The active chip must stay reachable: if it overflowed, surface it via the menu.
  const activeOverflow = overflowTags.some((tag) => tag.id === value)

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label="按标签筛选"
      data-testid="tag-filter-row"
      className="relative mb-5 mt-3 flex items-center gap-1 overflow-x-auto whitespace-nowrap"
    >
      <button
        type="button"
        data-chip
        data-filter-tag="all"
        aria-pressed={value === null}
        className={chipClass(value === null)}
        onClick={() => onChange(null)}
      >
        全部
      </button>
      {visibleTags.map((tag) => (
        <button
          key={tag.id}
          type="button"
          data-chip
          data-filter-tag={tag.id}
          aria-pressed={value === tag.id}
          className={chipClass(value === tag.id)}
          onClick={() => onChange(value === tag.id ? null : tag.id)}
        >
          {tag.name}
        </button>
      ))}
      {overflowTags.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-filter-tag-more
              aria-label="更多标签"
              className={cn(
                "min-h-11 w-8 shrink-0 rounded-full text-[14px] font-medium leading-6 text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-7",
                activeOverflow && "bg-hover text-ink",
              )}
            >
              …
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[160px]">
            {value !== null && !tags.slice(0, overflowFrom ?? tags.length).some((tag) => tag.id === value) && (
              <DropdownMenuItem onSelect={() => onChange(null)}>全部</DropdownMenuItem>
            )}
            {overflowTags.map((tag) => (
              <DropdownMenuItem
                key={tag.id}
                onSelect={() => onChange(value === tag.id ? null : tag.id)}
              >
                {tag.name}
                {value === tag.id && <span className="text-accent">✓</span>}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
