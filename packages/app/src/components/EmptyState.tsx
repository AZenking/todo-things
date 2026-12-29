import type { ReactNode } from "react"
import { Button } from "@todo-things/ui"

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="flex flex-col items-center gap-3 pb-16 pt-[min(24vh,190px)] text-center">
      <span className="flex items-center justify-center opacity-85" aria-hidden="true">
        {icon}
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-[14px] leading-[22px] text-muted">{title}</p>
        {description && <p className="text-[13px] leading-5 text-muted/80">{description}</p>}
      </div>
      {action && (
        <Button
          variant="outline"
          size="sm"
          className="mt-1 h-8 rounded-md px-3 text-[13px]"
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      )}
    </div>
  )
}
