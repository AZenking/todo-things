import { CalendarDays, Check, CheckCheck, Copy, FolderInput, MoreHorizontal, Tag as TagIcon, Trash2, X, XCircle } from "lucide-react"
import { Button } from "@todo-things/ui"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@todo-things/ui"
import type { Tag } from "@todo-things/core"
import { useAppStore } from "@/store"

/**
 * Batch action bar (PRD R04 / INTERACTION §5): shows the selected count with
 * 完成/取消/删除 quick actions and a more menu for move/reschedule/tag/duplicate.
 * Sits above the bottom dock on desktop; on the phone it floats above the "+" (whose
 * top is 68px from the bottom edge) with a 12px gap, so the two never overlap.
 */
export function SelectionBar() {
  const count = useAppStore((state) => state.selection.length)
  const multiSelect = useAppStore((state) => state.multiSelect)
  const clearSelection = useAppStore((state) => state.clearSelection)
  const batchComplete = useAppStore((state) => state.batchComplete)
  const batchCancel = useAppStore((state) => state.batchCancel)
  const batchDelete = useAppStore((state) => state.batchDelete)
  const batchSchedule = useAppStore((state) => state.batchSchedule)
  const batchAddTag = useAppStore((state) => state.batchAddTag)
  const duplicateTasks = useAppStore((state) => state.duplicateTasks)
  const copySelected = useAppStore((state) => state.copySelected)
  const openMoveDialog = useAppStore((state) => state.openMoveDialog)
  const selection = useAppStore((state) => state.selection)
  const tags = useAppStore((state) => state.tags)
  const today = useAppStore((state) => state.today)

  if (count === 0 && !multiSelect) return null

  const quick = [
    { key: "complete", label: "完成", icon: CheckCheck, run: batchComplete, show: true },
    { key: "cancel", label: "取消", icon: XCircle, run: batchCancel, show: true },
    { key: "delete", label: "删除", icon: Trash2, run: batchDelete, show: true },
  ] as const

  return (
    <div
      data-testid="selection-bar"
      data-selection-bar
      role="toolbar"
      aria-label="批量操作"
      className="fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 md:bottom-6"
    >
      <div className="flex max-w-full items-center gap-1 rounded-full border border-line bg-surface px-2 py-1.5 shadow-[0_6px_24px_rgb(27_39_58_/_18%)] dark:shadow-none">
        <span
          data-testid="selection-count"
          className="ml-1 whitespace-nowrap rounded-full bg-selected px-2.5 py-0.5 text-[13px] font-medium tabular-nums text-ink"
        >
          已选 {count}
        </span>
        {quick.map(({ key, label, icon: Icon, run }) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`${label}所选任务`}
            title={label}
            className="h-9 gap-1 px-2 md:h-8"
            onClick={() => run()}
          >
            <Icon className="size-4" strokeWidth={1.9} />
            <span className="md:hidden">{label}</span>
          </Button>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="更多批量操作"
              className="h-9 px-2 md:h-8"
            >
              <MoreHorizontal className="size-4" strokeWidth={1.9} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" side="top" className="min-w-[180px]">
            <DropdownMenuItem onSelect={() => openMoveDialog(selection)}>
              <FolderInput />
              移动到…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => duplicateTasks(selection)}>
              <Copy />
              创建副本
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={copySelected}>
              <Copy />
              复制 (⌘C)
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>改期</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => batchSchedule("today")}>
              <CalendarDays />
              今天
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => batchSchedule("tonight")}>
              <CalendarDays />
              今晚
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => batchSchedule("tomorrow")}>
              <CalendarDays />
              明天
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => batchSchedule("date", today)}>
              <CalendarDays />
              自定义…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>加标签</DropdownMenuLabel>
            {tags.slice(0, 8).map((tag: Tag) => (
              <DropdownMenuItem key={tag.id} onSelect={() => batchAddTag(tag.id)}>
                <TagIcon />
                {tag.name.trim() || "未命名标签"}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
              onSelect={clearSelection}
            >
              <X />
              退出多选
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label="完成所选"
          className="hidden h-8 gap-1 px-2 text-accent md:inline-flex"
          onClick={() => {
            batchComplete()
          }}
        >
          <Check className="size-4" strokeWidth={2} />
        </Button>
      </div>
    </div>
  )
}

