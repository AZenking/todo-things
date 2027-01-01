import { Ellipsis, ListPlus, Pencil, Trash2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@todo-things/ui"

/**
 * Per-heading ⋯ menu on the project page (Things 3 截图, 主人裁定 2026-12-31):
 * 在此分组新建任务 / 重命名分组（inline）/ 删除分组（确认，可撤销）。
 */
export function HeadingMenu({
  onNewTask,
  onRename,
  onDelete,
}: {
  onNewTask: () => void
  onRename: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-heading-menu
          aria-label={`分组选项`}
          className="inline-flex size-7 items-center justify-center rounded-md text-muted opacity-0 outline-none transition-opacity hover:bg-hover hover:text-ink focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent group-hover/heading:opacity-100 no-hover:opacity-100"
        >
          <Ellipsis className="size-4" strokeWidth={1.9} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[172px]">
        <DropdownMenuItem onSelect={onNewTask}>
          <ListPlus />
          在此分组新建任务
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onRename}>
          <Pencil />
          重命名分组…
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
          onSelect={onDelete}
        >
          <Trash2 />
          删除分组…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
