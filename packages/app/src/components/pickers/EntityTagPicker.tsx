import { useEffect, useState, type ReactElement } from "react"
import { Check, Plus } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@todo-things/ui"
import { TagDot } from "@todo-things/ui"
import { ResponsiveOverlay } from "@/components/pickers/ResponsiveOverlay"
import type { Area, Project } from "@todo-things/core"
import { useAppStore } from "@/store"

/**
 * Tag picker for containers (project/area). Selection writes the entity's own `tagIds`;
 * member tasks keep inheriting them, and moving out drops the inheritance (R04).
 */
export function EntityTagPicker({
  kind,
  entity,
  open,
  onOpenChange,
  trigger,
}: {
  kind: "project" | "area"
  entity: Project | Area
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
}) {
  const [query, setQuery] = useState("")
  const tags = useAppStore((state) => state.tags)
  const createTag = useAppStore((state) => state.createTag)
  const updateProject = useAppStore((state) => state.updateProject)
  const updateArea = useAppStore((state) => state.updateArea)

  useEffect(() => {
    if (!open) setQuery("")
  }, [open])

  const selected = entity.tagIds
  const toggle = (tagId: string) => {
    const next = selected.includes(tagId)
      ? selected.filter((id) => id !== tagId)
      : [...selected, tagId]
    if (kind === "project") updateProject(entity.id, { tagIds: next })
    else updateArea(entity.id, { tagIds: next })
  }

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
              const isSelected = selected.includes(tag.id)
              return (
                <CommandItem
                  key={tag.id}
                  value={tag.name}
                  onSelect={() => toggle(tag.id)}
                  className="min-h-11 md:min-h-8"
                >
                  <TagDot color={tag.color} />
                  <span className="truncate">{tag.name}</span>
                  {isSelected && <Check className="ml-auto size-4 text-accent" strokeWidth={2.2} />}
                </CommandItem>
              )
            })}
            {trimmed.length > 0 && !exactExists && (
              <CommandItem
                value={`创建 ${trimmed}`}
                onSelect={() => {
                  void createTag(trimmed).then((id) => {
                    if (id && !selected.includes(id)) toggle(id)
                  })
                  setQuery("")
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
        </CommandList>
      </Command>
    </ResponsiveOverlay>
  )
}
