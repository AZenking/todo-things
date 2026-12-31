import { TagDot } from "@todo-things/ui"
import type { Tag } from "@todo-things/core"
import { cn } from "@todo-things/ui"

/**
 * Things 3 style filter row: 「全部」 pill plus the tags relevant to the current list.
 * Selecting a tag only changes what the view shows; it never edits data. Dragging is
 * disabled while a filter is active (order under a filter is not the saved list order).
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
  if (tags.length === 0) return null
  return (
    // One horizontal, swipeable row on every viewport (主人要求: 移动端可横向滑动).
    <div
      role="group"
      aria-label="按标签筛选"
      data-testid="tag-filter-row"
      className="mb-5 mt-3 flex items-center gap-1 overflow-x-auto whitespace-nowrap"
    >
      <button
        type="button"
        data-filter-tag="all"
        aria-pressed={value === null}
        className={cn(
          "min-h-11 shrink-0 rounded-full px-3 text-[14px] font-medium leading-6 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-7 md:px-2.5",
          value === null ? "bg-hover text-ink" : "text-muted hover:bg-hover hover:text-ink",
        )}
        onClick={() => onChange(null)}
      >
        全部
      </button>
      {tags.map((tag) => (
        <button
          key={tag.id}
          type="button"
          data-filter-tag={tag.id}
          aria-pressed={value === tag.id}
          className={cn(
            "flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium leading-6 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-7 md:px-2.5",
            value === tag.id ? "bg-hover text-ink" : "text-muted hover:bg-hover hover:text-ink",
          )}
          onClick={() => onChange(value === tag.id ? null : tag.id)}
        >
          <TagDot color={tag.color} />
          <span>{tag.name}</span>
        </button>
      ))}
    </div>
  )
}
