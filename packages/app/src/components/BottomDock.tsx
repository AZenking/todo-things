import { useState, type ReactNode } from "react"
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Ellipsis,
  ListPlus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@todo-things/ui"
import { Tooltip, TooltipContent, TooltipTrigger } from "@todo-things/ui"
import { PlannedDatePicker } from "@/components/pickers/PlannedDatePicker"
import { useAppStore } from "@/store"

const dockButtonClass =
  "inline-flex size-[38px] items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-[18px] [&_svg]:shrink-0"

function DockButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick?: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          className={dockButtonClass}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function BottomDock() {
  const view = useAppStore((state) => state.view)
  const tasks = useAppStore((state) => state.tasks)
  const editingId = useAppStore((state) => state.editingId)
  const selectedId = useAppStore((state) => state.selectedId)
  const newTask = useAppStore((state) => state.newTask)
  const openMoveDialog = useAppStore((state) => state.openMoveDialog)
  const openHeadingDialog = useAppStore((state) => state.openHeadingDialog)
  const openSearch = useAppStore((state) => state.openSearch)
  const cancelTask = useAppStore((state) => state.cancelTask)
  const deleteTask = useAppStore((state) => state.deleteTask)
  const closeEditor = useAppStore((state) => state.closeEditor)
  const [datePickerOpen, setDatePickerOpen] = useState(false)

  const editing = !!editingId
  const selectedTask = selectedId
    ? (tasks.find((task) => task.id === selectedId && task.status === "open") ?? null)
    : null
  const factor = editing ? 0.255 : view.type === "anytime" ? 0.125 : 0.1875
  const newDisabled =
    view.type === "upcoming" || view.type === "logbook" || view.type === "trash"

  return (
    <div
      className="fixed bottom-0 right-0 z-40 hidden h-[41px] items-center justify-around border-t border-line bg-canvas md:flex"
      style={{
        left: "clamp(204px, 25.67vw, 240px)",
        paddingInline: `calc((100vw - clamp(204px, 25.67vw, 240px)) * ${factor})`,
      }}
    >
      {editing ? (
        <>
          <DockButton
            label="移动到项目"
            onClick={() => editingId && openMoveDialog(editingId)}
          >
            <ArrowRight strokeWidth={1.8} />
          </DockButton>
          <DockButton label="移到废纸篓" onClick={() => editingId && deleteTask(editingId)}>
            <Trash2 strokeWidth={1.8} />
          </DockButton>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="更多操作"
                title="更多操作"
                className={dockButtonClass}
              >
                <Ellipsis strokeWidth={2.4} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="center" className="min-w-[176px]">
              <DropdownMenuItem
                onSelect={() => {
                  if (editingId) cancelTask(editingId)
                }}
              >
                <X />
                标记为已取消
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
                onSelect={() => {
                  if (editingId) deleteTask(editingId)
                }}
              >
                <Trash2 />
                移到废纸篓
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => closeEditor()}>
                <ChevronDown />
                收起编辑
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      ) : (
        <>
          <DockButton label="新建待办事项" disabled={newDisabled} onClick={() => newTask()}>
            <Plus strokeWidth={1.8} />
          </DockButton>

          {view.type === "project" && (
            <DockButton
              label="设置分组"
              disabled={!selectedTask}
              onClick={() => {
                if (view.type === "project" && selectedTask) {
                  openHeadingDialog({ projectId: view.projectId, taskId: selectedTask.id })
                }
              }}
            >
              <ListPlus strokeWidth={1.8} />
            </DockButton>
          )}

          {selectedTask ? (
            <PlannedDatePicker
              task={selectedTask}
              open={datePickerOpen}
              onOpenChange={setDatePickerOpen}
              trigger={
                <button
                  type="button"
                  aria-label="安排日期"
                  title="安排日期"
                  className={dockButtonClass}
                >
                  <CalendarDays strokeWidth={1.8} />
                </button>
              }
            />
          ) : (
            <DockButton label="安排日期" disabled>
              <CalendarDays strokeWidth={1.8} />
            </DockButton>
          )}

          <DockButton
            label="移动到项目"
            disabled={!selectedTask}
            onClick={() => selectedTask && openMoveDialog(selectedTask.id)}
          >
            <ArrowRight strokeWidth={1.8} />
          </DockButton>

          <DockButton label="搜索" onClick={openSearch}>
            <Search strokeWidth={1.8} />
          </DockButton>
        </>
      )}
    </div>
  )
}
