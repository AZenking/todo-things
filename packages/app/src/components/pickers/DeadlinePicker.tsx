import type { ReactElement } from "react"
import { X } from "lucide-react"
import { Calendar } from "@todo-things/ui"
import { ResponsiveOverlay } from "@/components/pickers/ResponsiveOverlay"
import { PickerOption } from "@/components/pickers/PickerOption"
import { addDaysKey, parseKey, toKey } from "@todo-things/core"
import type { Task } from "@todo-things/core"
import { useAppStore } from "@/store"

export function DeadlinePicker({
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
  const today = useAppStore((state) => state.today)
  const setDeadline = useAppStore((state) => state.setDeadline)
  const tomorrow = addDaysKey(today, 1)

  const apply = (date: string | null) => {
    setDeadline(task.id, date)
    onOpenChange(false)
  }

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      mobileTitle="截止日期"
    >
      <div className="flex flex-col gap-0.5">
        <p className="hidden px-2 pb-1 pt-0.5 text-[12px] font-medium text-muted md:block">截止日期</p>
        <PickerOption
          label="今天"
          checked={task.deadlineDate === today}
          onClick={() => apply(today)}
        />
        <PickerOption
          label="明天"
          checked={task.deadlineDate === tomorrow}
          onClick={() => apply(tomorrow)}
        />
        {task.deadlineDate && (
          <PickerOption
            label="清除截止日期"
            icon={<X className="size-3.5 text-muted" />}
            onClick={() => apply(null)}
          />
        )}
      </div>
      <div className="my-2 h-px bg-line" />
      <Calendar
        selected={task.deadlineDate ? parseKey(task.deadlineDate) : undefined}
        defaultMonth={task.deadlineDate ? parseKey(task.deadlineDate) : undefined}
        onSelect={(date: Date | undefined) => {
          if (date) apply(toKey(date))
        }}
      />
    </ResponsiveOverlay>
  )
}
