import { useEffect, useState, type ReactElement } from "react"
import { Check, Plus, Settings2 } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@todo-things/ui"
import { TagDot } from "@todo-things/ui"
import { ResponsiveOverlay } from "@/components/pickers/ResponsiveOverlay"
import type { Task } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

export function TagPicker({
  task,
  open,
  onOpenChange,
  trigger,
}: {
  task: Task
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
}) {
  const [query, setQuery] = useState("")
  const tags = useAppStore((state) => state.tags)
  const setTaskOwnTag = useAppStore((state) => state.setTaskOwnTag)
  const createTagAndSet = useAppStore((state) => state.createTagAndSet)
  const openTagManager = useAppStore((state) => state.openTagManager)

  useEffect(() => {
    if (!open) setQuery("")
  }, [open])

  const trimmed = query.trim()
  const exactExists = tags.some((tag) => tag.name === trimmed)

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      mobileTitle="标签"
      contentClassName="p-0 overflow-hidden"
    >
      <Command shouldFilter>
        <CommandInput
          placeholder="搜索或新建标签…"
          value={query}
          onValueChange={setQuery}
          className="h-9 text-[14px] md:h-9"
        />
        <CommandList className="max-h-[220px] p-1">
          <CommandEmpty>没有匹配的标签</CommandEmpty>
          <CommandGroup>
            {tags.map((tag) => {
              // Single-select (owner decision): one own tag; clicking it again clears.
              const selected = task.tagIds.includes(tag.id)
              return (
                <CommandItem
                  key={tag.id}
                  value={tag.name}
                  onSelect={() => {
                    setTaskOwnTag(task.id, selected ? null : tag.id)
                    // Single pick: close so the trigger swap never leaves a stuck popover.
                    onOpenChange(false)
                  }}
                  data-checked={selected || undefined}
                  aria-checked={selected}
                  className={cn("min-h-11 md:min-h-8", selected && "bg-selected")}
                >
                  <TagDot color={tag.color} />
                  <span className="truncate">{tag.name}</span>
                  {selected && <Check className="ml-auto size-4 text-accent" strokeWidth={2.2} />}
                </CommandItem>
              )
            })}
            {trimmed.length > 0 && !exactExists && (
              <CommandItem
                value={`创建 ${trimmed}`}
                onSelect={() => {
                  void createTagAndSet(task.id, trimmed)
                  setQuery("")
                  onOpenChange(false)
                }}
                className="min-h-11 md:min-h-8"
              >
                <Plus className="size-4 text-accent" />
                <span>
                  新建标签 <span className="text-accent">#{trimmed}</span>
                </span>
              </CommandItem>
            )}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup>
            <CommandItem
              value="管理标签"
              onSelect={() => {
                onOpenChange(false)
                openTagManager()
              }}
              className="min-h-11 text-muted md:min-h-8"
              data-testid="manage-tags-entry"
            >
              <Settings2 className="size-4" strokeWidth={1.8} />
              <span>管理标签…</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </ResponsiveOverlay>
  )
}
