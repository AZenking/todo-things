import { CheckSquare, Copy, CornerUpLeft, Ellipsis, Folder, RotateCcw, Trash2, X } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@todo-things/ui"
import type { Task } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

export function TaskMoreMenu({
  task,
  triggerClassName,
  align = "end",
}: {
  task: Task
  triggerClassName?: string
  align?: "start" | "center" | "end"
}) {
  const openMoveDialog = useAppStore((state) => state.openMoveDialog)
  const openConvertDialog = useAppStore((state) => state.openConvertDialog)
  const duplicateTasks = useAppStore((state) => state.duplicateTasks)
  const setMultiSelect = useAppStore((state) => state.setMultiSelect)
  const rowClickSelect = useAppStore((state) => state.rowClickSelect)
  const cancelTask = useAppStore((state) => state.cancelTask)
  const deleteTask = useAppStore((state) => state.deleteTask)
  const restoreTask = useAppStore((state) => state.restoreTask)
  const confirmPermanentDelete = useAppStore((state) => state.confirmPermanentDelete)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="更多操作"
          className={cn(
            "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-7",
            triggerClassName,
          )}
          onClick={(event) => event.stopPropagation()}
        >
          <Ellipsis className="size-[18px]" strokeWidth={1.9} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} onClick={(event) => event.stopPropagation()}>
        {task.status === "open" && (
          <>
            <DropdownMenuItem onSelect={() => openMoveDialog(task.id)}>
              <Folder />
              移动到…
            </DropdownMenuItem>
            {task.checklist.length > 0 && (
              <DropdownMenuItem onSelect={() => openConvertDialog(task.id)}>
                <CornerUpLeft />
                转换为项目…
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => duplicateTasks([task.id])}>
              <Copy />
              创建副本
            </DropdownMenuItem>
            {/* Mobile multi-select entry (INTERACTION §5: 手机从更多菜单进入多选). */}
            <DropdownMenuItem
              onSelect={() => {
                setMultiSelect(true)
                rowClickSelect(task.id, { meta: true, shift: false })
              }}
            >
              <CheckSquare />
              多选
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => cancelTask(task.id)}>
              <X />
              标记为已取消
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
              onSelect={() => deleteTask(task.id)}
            >
              <Trash2 />
              移到废纸篓
            </DropdownMenuItem>
          </>
        )}
        {(task.status === "completed" || task.status === "canceled") && (
          <DropdownMenuItem onSelect={() => restoreTask(task.id)}>
            <RotateCcw />
            重新打开
          </DropdownMenuItem>
        )}
        {task.status === "deleted" && (
          <>
            <DropdownMenuItem onSelect={() => restoreTask(task.id)}>
              <RotateCcw />
              恢复
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
              onSelect={() => confirmPermanentDelete(task.id)}
            >
              <Trash2 />
              永久删除…
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
