import { useEffect, useState, type ReactElement } from "react"
import { Check } from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@todo-things/ui"
import { ResponsiveOverlay } from "@/components/pickers/ResponsiveOverlay"
import { Button } from "@todo-things/ui"
import { Input } from "@todo-things/ui"
import { cn } from "@todo-things/ui"
import {
  describeRepeatRule,
  isValidRepeatRule,
  nextOccurrence,
  type RepeatAnchor,
  type RepeatFrequency,
  type RepeatRule,
  type Task,
} from "@todo-things/core"
import { useAppStore } from "@/store"

const WEEKDAYS: { value: number; label: string }[] = [
  { value: 1, label: "一" },
  { value: 2, label: "二" },
  { value: 3, label: "三" },
  { value: 4, label: "四" },
  { value: 5, label: "五" },
  { value: 6, label: "六" },
  { value: 0, label: "日" },
]

/** Presets shown first, mirroring the Things 3 repeat list. */
function presetRules(task: Task): { label: string; rule: RepeatRule | null }[] {
  const anchorDay = task.plannedDate ? new Date(task.plannedDate + "T12:00:00") : new Date()
  return [
    { label: "不重复", rule: null },
    { label: "每天", rule: { anchor: "planned", frequency: "daily", interval: 1 } },
    {
      label: `每周${WEEKDAYS.find((d) => d.value === anchorDay.getDay())?.label ?? ""}`,
      rule: { anchor: "planned", frequency: "weekly", interval: 1, weekdays: [anchorDay.getDay()] },
    },
    {
      label: `每月 ${anchorDay.getDate()} 日`,
      rule: { anchor: "planned", frequency: "monthly", interval: 1, dayOfMonth: anchorDay.getDate() },
    },
    {
      label: `每年 ${anchorDay.getMonth() + 1} 月 ${anchorDay.getDate()} 日`,
      rule: {
        anchor: "planned",
        frequency: "yearly",
        interval: 1,
        month: anchorDay.getMonth() + 1,
        dayOfMonth: anchorDay.getDate(),
      },
    },
  ]
}

/**
 * Repeat picker modeled on the Things 3 selector: fixed cycles (daily/weekly/monthly/
 * yearly, weekday picks) plus completion-anchored intervals, with a live next-date hint.
 */
export function RepeatPicker({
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
  const setRepeatRule = useAppStore((state) => state.setRepeatRule)
  const today = useAppStore((state) => state.today)
  const custom =
    open &&
    task.repeatRule !== null &&
    !presetRules(task).some((preset) => preset.rule && JSON.stringify(preset.rule) === JSON.stringify(task.repeatRule))
  const [draft, setDraft] = useState<RepeatRule>(
    () => task.repeatRule ?? { anchor: "planned", frequency: "weekly", interval: 1, weekdays: [1] },
  )

  useEffect(() => {
    if (open) setDraft(task.repeatRule ?? { anchor: "planned", frequency: "weekly", interval: 1, weekdays: [1] })
  }, [open, task.repeatRule])

  const apply = (rule: RepeatRule | null) => {
    setRepeatRule(task.id, rule)
    if (!rule || isValidRepeatRule(rule)) onOpenChange(false)
  }

  const patchDraft = (patch: Partial<RepeatRule>) => {
    setDraft((current) => {
      const next = { ...current, ...patch }
      if (next.frequency === "weekly" && (!next.weekdays || next.weekdays.length === 0)) {
        next.weekdays = [draft.weekdays?.[0] ?? 1]
      }
      if (next.frequency === "monthly" && !next.dayOfMonth && task.plannedDate) {
        next.dayOfMonth = Number(task.plannedDate.slice(8, 10))
      }
      return next
    })
  }

  const preview = (() => {
    if (!isValidRepeatRule(draft)) return null
    const base = draft.anchor === "completion" ? null : (task.plannedDate ?? today)
    if (!base) return "按实际完成日计算"
    return `下次：${nextOccurrence(draft, base)}`
  })()

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      mobileTitle="重复"
      contentClassName="p-0 overflow-hidden"
    >
      <Command shouldFilter={false}>
        <CommandInput placeholder="搜索重复方式…" className="h-9 text-[14px] md:h-9" />
        <CommandList className="max-h-[300px] p-1">
          <CommandEmpty>没有匹配的重复方式</CommandEmpty>
          <CommandGroup>
            {!custom &&
              presetRules(task).map((preset) => {
                const selected =
                  preset.rule === null
                    ? task.repeatRule === null
                    : JSON.stringify(task.repeatRule) === JSON.stringify(preset.rule)
                return (
                  <CommandItem
                    key={preset.label}
                    value={preset.label}
                    onSelect={() => apply(preset.rule)}
                    className="min-h-11 md:min-h-8"
                  >
                    <span className="truncate">{preset.label}</span>
                    {selected && <Check className="ml-auto size-4 text-accent" strokeWidth={2.2} />}
                  </CommandItem>
                )
              })}
            {!custom && (
              <CommandItem
                value="自定义…"
                onSelect={() => setDraft(task.repeatRule ?? draft)}
                className="min-h-11 md:min-h-8"
              >
                自定义…
              </CommandItem>
            )}
          </CommandGroup>
          {custom && (
            <CommandGroup>
              <div className="flex flex-col gap-2 p-1" data-testid="repeat-custom">
                <div className="flex gap-1" role="group" aria-label="重复依据">
                  {(["planned", "completion"] as RepeatAnchor[]).map((anchor) => (
                    <Button
                      key={anchor}
                      type="button"
                      size="sm"
                      variant={draft.anchor === anchor ? "default" : "outline"}
                      className="h-8 flex-1 text-[13px]"
                      onClick={() => patchDraft({ anchor })}
                    >
                      {anchor === "planned" ? "固定周期" : "完成后重复"}
                    </Button>
                  ))}
                </div>
                <div className="flex gap-1" role="group" aria-label="重复频率">
                  {(
                    [
                      ["daily", "每天"],
                      ["weekly", "每周"],
                      ["monthly", "每月"],
                      ["yearly", "每年"],
                    ] as [RepeatFrequency, string][]
                  ).map(([frequency, label]) => (
                    <Button
                      key={frequency}
                      type="button"
                      size="sm"
                      variant={draft.frequency === frequency ? "default" : "outline"}
                      className="h-8 flex-1 text-[13px]"
                      onClick={() => patchDraft({ frequency })}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                {draft.frequency === "weekly" && (
                  <div className="flex gap-1" role="group" aria-label="重复星期">
                    {WEEKDAYS.map((day) => {
                      const active = draft.weekdays?.includes(day.value) ?? false
                      return (
                        <Button
                          key={day.value}
                          type="button"
                          aria-label={`周${day.label}`}
                          aria-pressed={active}
                          size="sm"
                          variant={active ? "default" : "outline"}
                          className="h-8 w-8 px-0 text-[13px]"
                          onClick={() => {
                            const set = new Set(draft.weekdays ?? [])
                            if (set.has(day.value)) {
                              set.delete(day.value)
                            } else {
                              set.add(day.value)
                            }
                            patchDraft({ weekdays: set.size > 0 ? [...set].sort((a, b) => a - b) : undefined })
                          }}
                        >
                          {day.label}
                        </Button>
                      )
                    })}
                  </div>
                )}
                {(draft.frequency === "monthly" || draft.frequency === "yearly") && (
                  <label className="flex items-center gap-2 text-[13px] text-muted">
                    日期
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      value={draft.dayOfMonth ?? ""}
                      aria-label="几号"
                      onChange={(event) =>
                        patchDraft({ dayOfMonth: Math.max(1, Math.min(31, Number(event.target.value) || 1)) })
                      }
                      className="h-8 w-20 text-[13px]"
                    />
                    {draft.frequency === "yearly" && (
                      <>
                        月
                        <Input
                          type="number"
                          min={1}
                          max={12}
                          value={draft.month ?? ""}
                          aria-label="几月"
                          onChange={(event) =>
                            patchDraft({ month: Math.max(1, Math.min(12, Number(event.target.value) || 1)) })
                          }
                          className="h-8 w-16 text-[13px]"
                        />
                      </>
                    )}
                  </label>
                )}
                <label className="flex items-center gap-2 text-[13px] text-muted">
                  间隔
                  <Input
                    type="number"
                    min={1}
                    max={999}
                    value={draft.interval}
                    aria-label="间隔"
                    onChange={(event) =>
                      patchDraft({ interval: Math.max(1, Math.min(999, Math.floor(Number(event.target.value) || 1))) })
                    }
                    className="h-8 w-20 text-[13px]"
                  />
                  {preview && <span className="text-[12px] text-muted">{preview}</span>}
                </label>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    className="h-8 flex-1 text-[13px]"
                    onClick={() => apply(isValidRepeatRule(draft) ? draft : null)}
                  >
                    保存规则
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 flex-1 text-[13px]"
                    onClick={() => apply(null)}
                  >
                    清除
                  </Button>
                </div>
                {task.repeatRule && (
                  <p className={cn("text-[12px] text-muted")}>
                    当前：{describeRepeatRule(task.repeatRule)}
                  </p>
                )}
              </div>
            </CommandGroup>
          )}
          <CommandSeparator />
          <CommandGroup>
            <CommandItem
              value="清除重复"
              onSelect={() => apply(null)}
              className="min-h-11 text-muted md:min-h-8"
            >
              清除重复
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </ResponsiveOverlay>
  )
}

