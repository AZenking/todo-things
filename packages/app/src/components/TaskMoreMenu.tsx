import { CalendarDays, Check, CheckSquare, Copy, CornerUpLeft, Ellipsis, Folder, Moon, RotateCcw, Sunset, Trash2, X } from "lucide-react"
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

/** Menu entries shared by the editor trigger menu and the row context menu. */
export function TaskMenuItems({ task }: { task: Task }) {
  const openMoveDialog = useAppStore((state) => state.openMoveDialog)
  const openConvertDialog = useAppStore((state) => state.openConvertDialog)
  const duplicateTasks = useAppStore((state) => state.duplicateTasks)
  const setMultiSelect = useAppStore((state) => state.setMultiSelect)
  const rowClickSelect = useAppStore((state) => state.rowClickSelect)
  const cancelTask = useAppStore((state) => state.cancelTask)
  const deleteTask = useAppStore((state) => state.deleteTask)
  const restoreTask = useAppStore((state) => state.restoreTask)
  const confirmPermanentDelete = useAppStore((state) => state.confirmPermanentDelete)
  const completeTask = useAppStore((state) => state.completeTask)
  const scheduleTask = useAppStore((state) => state.scheduleTask)

  return (
    <>
      {task.status === "open" && (
        <>
          {/* Things 3 row menu leads with 完成 and the quick When entries; the date
              pickers stay in the editor (INTERACTION: row menu is single-click ops). */}
          <DropdownMenuItem onSelect={() => completeTask(task.id)}>
            <Check />
            标记为已完成
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => scheduleTask(task.id, "today")}>
            <CalendarDays />
            计划到今天
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => scheduleTask(task.id, "tonight")}>
            <Sunset />
            计划到今晚
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => scheduleTask(task.id, "tomorrow")}>
            <Moon />
            计划到明天
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => scheduleTask(task.id, "someday")}>
            <CalendarDays />
            移到某天
          </DropdownMenuItem>
          <DropdownMenuSeparator />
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
          {/* Mobile multi-select entry (INTERACTION §5: 手机从任务菜单进入多选). */}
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
    </>
  )
}

/** Editor affordance: visible trigger button + dropdown (rows use the context menu instead). */
export function TaskMoreMenu({
  task,
  triggerClassName,
  align = "end",
}: {
  task: Task
  triggerClassName?: string
  align?: "start" | "center" | "end"
}) {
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
        <TaskMenuItems task={task} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Row context menu (INTERACTION: 右键/长按/键盘 ContextMenu 键). Portal'd to the body,
 * anchored at an invisible point so Radix flips it away from viewport edges; right-click
 * never completes or expands the row. Closes on Esc / outside click / selection.
 */
export function TaskContextMenu({
  task,
  anchor,
  onOpenChange,
}: {
  task: Task
  anchor: { x: number; y: number } | null
  onOpenChange: (open: boolean) => void
}) {
  const open = anchor !== null
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={true}>
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 h-0 w-0"
          style={anchor ? { transform: `translate(${anchor.x}px, ${anchor.y}px)` } : undefined}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={0}
        onClick={(event) => event.stopPropagation()}
      >
        <TaskMenuItems task={task} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
