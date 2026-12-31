import type { ReactElement } from "react"
import { Moon } from "lucide-react"
import { Calendar } from "@todo-things/ui"
import { ResponsiveOverlay } from "@/components/pickers/ResponsiveOverlay"
import { PickerOption } from "@/components/pickers/PickerOption"
import { addDaysKey, parseKey, toKey } from "@todo-things/core"
import type { Task } from "@todo-things/core"
import { useAppStore } from "@/store"

export function PlannedDatePicker({
  task,
  open,
  onOpenChange,
  trigger,
  applyIds,
  mobileTitle = "安排日期",
}: {
  task: Task
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Omitted when a gesture opens the sheet (row swipe); the sheet then has no anchor. */
  trigger?: ReactElement
  /** Multi-select (dock): apply the choice to every selected id via batchSchedule. */
  applyIds?: string[]
  /** Sheet title on phones; the right swipe calls it 何时 like Things. */
  mobileTitle?: string
}) {
  const today = useAppStore((state) => state.today)
  const scheduleTask = useAppStore((state) => state.scheduleTask)
  const batchSchedule = useAppStore((state) => state.batchSchedule)
  const tomorrow = addDaysKey(today, 1)

  const apply = (choice: Parameters<typeof scheduleTask>[1], date?: string) => {
    if (applyIds && applyIds.length > 1) batchSchedule(choice, date, applyIds)
    else scheduleTask(task.id, choice, date)
    onOpenChange(false)
  }

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      mobileTitle={mobileTitle}
    >
      <div className="grid grid-cols-1 gap-0.5 md:grid-cols-3">
        <p className="col-span-full hidden px-2 pb-1 pt-0.5 text-[12px] font-medium text-muted md:block">安排日期</p>
        <PickerOption
          label="今天"
          checked={!!task.plannedDate && task.plannedDate === today && !task.evening}
          onClick={() => apply("today")}
        />
        <PickerOption
          label="今晚"
          icon={<Moon className="size-3.5 text-evening" />}
          checked={task.plannedDate === today && task.evening}
          onClick={() => apply("tonight")}
        />
        <PickerOption
          label="明天"
          checked={task.plannedDate === tomorrow && !task.evening}
          onClick={() => apply("tomorrow")}
        />
        <PickerOption
          label="某天"
          checked={!task.plannedDate && task.someday}
          onClick={() => apply("someday")}
        />
        <PickerOption
          label="随时"
          checked={!task.plannedDate && !task.someday}
          onClick={() => apply("anytime")}
        />
      </div>
      <div className="my-2 h-px bg-line" />
      <Calendar
        selected={task.plannedDate ? parseKey(task.plannedDate) : undefined}
        defaultMonth={task.plannedDate ? parseKey(task.plannedDate) : undefined}
        onSelect={(date: Date | undefined) => {
          if (date) apply("date", toKey(date))
        }}
      />
    </ResponsiveOverlay>
  )
}
