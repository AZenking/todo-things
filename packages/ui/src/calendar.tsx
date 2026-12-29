import { DayPicker, type DayPickerProps } from "react-day-picker"
import { zhCN } from "react-day-picker/locale"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "./utils"

export interface CalendarProps {
  className?: string
  selected?: Date
  onSelect?: (date: Date | undefined) => void
  defaultMonth?: Date
  showOutsideDays?: boolean
  disabled?: DayPickerProps["disabled"]
}

export function Calendar({
  className,
  selected,
  onSelect,
  defaultMonth,
  showOutsideDays = true,
  disabled,
}: CalendarProps) {
  return (
    <DayPicker
      mode="single"
      locale={zhCN}
      selected={selected}
      onSelect={(date) => onSelect?.(date)}
      defaultMonth={defaultMonth}
      showOutsideDays={showOutsideDays}
      disabled={disabled}
      className={cn("w-full text-ink", className)}
      classNames={{
        months: "relative flex flex-col",
        month: "flex flex-col gap-2",
        month_caption: "flex h-11 items-center justify-center md:h-7",
        caption_label: "text-[13px] font-semibold text-ink",
        nav: "pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between",
        button_previous:
          "pointer-events-auto inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink disabled:opacity-30 md:size-7",
        button_next:
          "pointer-events-auto inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink disabled:opacity-30 md:size-7",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "flex-1 py-1 text-center text-[12px] font-normal text-muted md:py-0.5",
        weeks: "flex flex-col gap-0.5",
        week: "flex w-full",
        day: "flex-1 p-0 text-center",
        day_button:
          "mx-auto inline-flex size-11 items-center justify-center rounded-md text-[13px] tabular-nums text-ink hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40 md:size-7",
        selected: "rdp-selected",
        today: "rdp-today",
        outside: "rdp-outside",
        disabled: "opacity-40",
        hidden: "invisible",
      }}
      components={{
        Chevron: ({ orientation, className: iconClassName }) =>
          orientation === "left" ? (
            <ChevronLeft className={cn("size-4", iconClassName)} />
          ) : (
            <ChevronRight className={cn("size-4", iconClassName)} />
          ),
      }}
    />
  )
}
