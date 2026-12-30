import { useEffect, useState, type ReactElement } from "react"
import { Check } from "lucide-react"
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@todo-things/ui"
import { Button } from "@todo-things/ui"
import { Input } from "@todo-things/ui"
import { ResponsiveOverlay } from "@/components/pickers/ResponsiveOverlay"
import { cn } from "@todo-things/ui"
import {
  formatReminderTime,
  localReminderTimestamp,
  reminderDueState,
  type Task,
} from "@todo-things/core"
import { useAppStore, useAppStoreApi, usePlatform } from "@/store"

function addDaysKey(key: string, days: number): string {
  const date = new Date(key + "T12:00:00")
  date.setDate(date.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Reminder picker: Things 3-style quick slots plus a custom date/time, one-shot per
 * instance. Permission is requested on first set; denial keeps the reminder working
 * in-app (R05: 通知为可选项).
 */
export function ReminderPicker({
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
  const setReminder = useAppStore((state) => state.setReminder)
  const today = useAppStore((state) => state.today)
  const platform = usePlatform()
  const storeApi = useAppStoreApi()

  const [dateValue, setDateValue] = useState<string>(today)
  const [timeValue, setTimeValue] = useState<string>("20:00")

  useEffect(() => {
    if (!open) return
    const current = task.reminder ? new Date(task.reminder.at) : null
    const base = current ?? new Date(storeApi.getState().today + "T20:00:00")
    const pad = (n: number) => String(n).padStart(2, "0")
    setDateValue(`${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`)
    setTimeValue(`${pad(base.getHours())}:${pad(base.getMinutes())}`)
  }, [open, task.reminder, storeApi])

  const applyAt = (at: number | null) => {
    setReminder(task.id, at)
    // Ask once when a notification channel exists but has not decided; denial keeps the
    // reminder alive as an in-app notice (R05: 通知为可选项).
    if (at !== null && platform.reminders?.permission() === "prompt") {
      void platform.reminders.requestPermission()
    }
    onOpenChange(false)
  }

  const quickSlots = (() => {
    const tonight = localReminderTimestamp(today, 20 * 60)
    const tomorrowNine = localReminderTimestamp(addDaysKey(today, 1), 9 * 60)
    const inOneHour = Date.now() + 3_600_000
    return [
      { label: "今天 20:00", at: tonight },
      { label: "明天 09:00", at: tomorrowNine },
      { label: "1 小时后", at: inOneHour },
    ]
  })()

  const customAt =
    /^\d{4}-\d{2}-\d{2}$/.test(dateValue) && /^\d{2}:\d{2}$/.test(timeValue)
      ? localReminderTimestamp(dateValue, Number(timeValue.slice(0, 2)) * 60 + Number(timeValue.slice(3, 5)))
      : null

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      mobileTitle="提醒"
      contentClassName="p-0 overflow-hidden"
    >
      <Command shouldFilter={false}>
        <CommandInput placeholder="搜索…" className="h-9 text-[14px] md:h-9" />
        <CommandList className="max-h-[300px] p-1">
          <CommandGroup>
            {task.reminder && (
              <CommandItem
                value="当前提醒"
                className="min-h-11 md:min-h-8"
                disabled
              >
                <span className="text-muted">
                  当前：{formatReminderTime(task.reminder.at)} ·{" "}
                  {reminderDueState(task.reminder.at, Date.now()) === "upcoming" ? "未到" : "已到期"}
                </span>
              </CommandItem>
            )}
            {quickSlots.map((slot) => {
              const selected = task.reminder?.at === slot.at
              return (
                <CommandItem
                  key={slot.label}
                  value={slot.label}
                  onSelect={() => applyAt(slot.at)}
                  className="min-h-11 md:min-h-8"
                >
                  <span>{slot.label}</span>
                  {selected && <Check className="ml-auto size-4 text-accent" strokeWidth={2.2} />}
                </CommandItem>
              )
            })}
          </CommandGroup>
          <CommandGroup>
            <div className="flex flex-col gap-2 p-1" data-testid="reminder-custom">
              <div className="flex items-center gap-2 text-[13px] text-muted">
                自定义
                <Input
                  type="date"
                  aria-label="提醒日期"
                  value={dateValue}
                  onChange={(event) => setDateValue(event.target.value)}
                  className="h-8 flex-1 text-[13px]"
                />
                <Input
                  type="time"
                  aria-label="提醒时间"
                  value={timeValue}
                  onChange={(event) => setTimeValue(event.target.value)}
                  className="h-8 w-[92px] text-[13px]"
                />
              </div>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  className="h-8 flex-1 text-[13px]"
                  disabled={customAt === null}
                  onClick={() => applyAt(customAt)}
                >
                  {customAt === null ? "选择日期时间" : `设置 ${formatReminderTime(customAt)}`}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className={cn("h-8 flex-1 text-[13px]")}
                  onClick={() => applyAt(null)}
                >
                  清除提醒
                </Button>
              </div>
            </div>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup>
            <CommandItem
              value="清除提醒"
              onSelect={() => applyAt(null)}
              className="min-h-11 text-muted md:min-h-8"
            >
              清除提醒
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </ResponsiveOverlay>
  )
}
