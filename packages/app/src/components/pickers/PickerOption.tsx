import type { ReactNode } from "react"
import { Check } from "lucide-react"

export function PickerOption({
  label,
  checked,
  onClick,
  icon,
}: {
  label: ReactNode
  checked?: boolean
  onClick: () => void
  icon?: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={checked}
      data-picker-option={typeof label === "string" ? label : undefined}
      className="flex h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] leading-5 text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:h-8"
    >
      {icon}
      <span>{label}</span>
      {checked && <Check className="ml-auto size-4 text-accent" strokeWidth={2.2} />}
    </button>
  )
}
