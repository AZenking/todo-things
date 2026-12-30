import { useEffect, useRef, useState } from "react"
import { Check, Palette, Plus, Trash2, X } from "lucide-react"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
} from "@todo-things/ui"
import { TagDot } from "@todo-things/ui"
import { DEFAULT_TAG_COLOR, TAG_COLOR_PALETTE } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { effectiveTagIds } from "@todo-things/core"
import { useAppStore } from "@/store"

/**
 * Tag management: create, rename, recolor and delete. Deletion strips references from
 * tasks, projects and areas in one store transaction and offers undo.
 */
export function TagManagerDialog() {
  const open = useAppStore((state) => state.tagManagerOpen)
  const closeTagManager = useAppStore((state) => state.closeTagManager)
  const tags = useAppStore((state) => state.tags)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const createTag = useAppStore((state) => state.createTag)
  const renameTag = useAppStore((state) => state.renameTag)
  const setTagColor = useAppStore((state) => state.setTagColor)
  const deleteTag = useAppStore((state) => state.deleteTag)

  const [newName, setNewName] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState("")
  const [colorForId, setColorForId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) {
      setNewName("")
      setEditingId(null)
      setColorForId(null)
      return
    }
    inputRef.current?.focus()
  }, [open])

  const usageCount = (tagId: string) =>
    tasks.filter((task) => effectiveTagIds(task, projects, areas).includes(tagId)).length +
    projects.filter((project) => project.tagIds.includes(tagId)).length +
    areas.filter((area) => area.tagIds.includes(tagId)).length

  const submitNew = () => {
    if (!newName.trim()) return
    void createTag(newName).then((ok) => {
      if (ok) setNewName("")
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) closeTagManager()
      }}
    >
      <DialogContent className={cn("w-[min(400px,calc(100vw-32px))] gap-3")}>
        <DialogHeader className="pr-8">
          <DialogTitle>管理标签</DialogTitle>
          <DialogDescription>新建、重命名、改色或删除标签。</DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input
            ref={inputRef}
            aria-label="新标签名称"
            placeholder="新标签名称"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return
              if (event.key === "Enter") {
                event.preventDefault()
                submitNew()
              }
            }}
            className="h-9 flex-1 text-[14px]"
          />
          <Button
            type="button"
            aria-label="新建标签"
            className="h-9 px-3"
            disabled={!newName.trim()}
            onClick={submitNew}
          >
            <Plus className="size-4" />
            新建
          </Button>
        </div>

        <div className="flex max-h-[46dvh] flex-col gap-0.5 overflow-y-auto" data-testid="tag-manager-list">
          {tags.length === 0 && (
            <p className="px-1 py-3 text-[13px] leading-5 text-muted">还没有标签。</p>
          )}
          {tags.map((tag) => {
            const usage = usageCount(tag.id)
            const editing = editingId === tag.id
            return (
              <div
                key={tag.id}
                data-tag-row={tag.id}
                className="rounded-md px-1 py-0.5 hover:bg-hover"
              >
                <div className="flex min-h-9 items-center gap-2">
                  {editing ? (
                    <Input
                      aria-label="标签名称"
                      value={editingName}
                      autoFocus
                      onChange={(event) => setEditingName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing || event.keyCode === 229) return
                        if (event.key === "Enter") {
                          event.preventDefault()
                          void renameTag(tag.id, editingName)
                          setEditingId(null)
                        }
                        if (event.key === "Escape") setEditingId(null)
                      }}
                      className="h-8 flex-1 text-[14px]"
                    />
                  ) : (
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left text-[14px] leading-5 text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      onClick={() => {
                        setEditingId(tag.id)
                        setEditingName(tag.name)
                        setColorForId(null)
                      }}
                    >
                      <TagDot color={tag.color} />
                      <span className="truncate">{tag.name}</span>
                      <span className="ml-auto shrink-0 text-[12px] leading-4 text-muted">
                        {usage > 0 ? `${usage} 项` : ""}
                      </span>
                    </button>
                  )}
                  {editing ? (
                    <button
                      type="button"
                      aria-label="完成重命名"
                      className="inline-flex size-8 items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-ink"
                      onClick={() => {
                        void renameTag(tag.id, editingName)
                        setEditingId(null)
                      }}
                    >
                      <Check className="size-4" strokeWidth={2} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`设置 ${tag.name} 颜色`}
                      className={cn(
                        "inline-flex size-8 items-center justify-center rounded-md outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                        colorForId === tag.id ? "text-accent" : "text-muted",
                      )}
                      onClick={() => setColorForId(colorForId === tag.id ? null : tag.id)}
                    >
                      <Palette className="size-4" strokeWidth={1.8} />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`删除标签 ${tag.name}`}
                    className="inline-flex size-8 items-center justify-center rounded-md text-muted outline-none hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
                    onClick={() => void deleteTag(tag.id)}
                  >
                    <Trash2 className="size-4" strokeWidth={1.8} />
                  </button>
                </div>
                {colorForId === tag.id && (
                  <div className="flex flex-wrap items-center gap-1.5 px-1 pb-1.5" data-testid="tag-colors">
                    {TAG_COLOR_PALETTE.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`颜色 ${color}`}
                        aria-pressed={(tag.color ?? DEFAULT_TAG_COLOR) === color}
                        className={cn(
                          "inline-flex size-7 items-center justify-center rounded-full border outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                          (tag.color ?? DEFAULT_TAG_COLOR) === color
                            ? "border-accent"
                            : "border-transparent",
                        )}
                        onClick={() => {
                          void setTagColor(tag.id, color === DEFAULT_TAG_COLOR ? null : color)
                        }}
                      >
                        <span
                          className="inline-block size-4 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        {(tag.color ?? DEFAULT_TAG_COLOR) === color && (
                          <Check className="absolute size-3 text-white" strokeWidth={2.5} />
                        )}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="清除颜色"
                      className="inline-flex size-7 items-center justify-center rounded-full text-muted outline-none hover:bg-hover hover:text-ink"
                      onClick={() => void setTagColor(tag.id, null)}
                    >
                      <X className="size-4" strokeWidth={1.8} />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
