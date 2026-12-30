import type { ReactNode } from "react"
import { cn } from "@todo-things/ui"

export function ViewHeader({
  icon,
  title,
  meta,
  right,
  className,
}: {
  icon: ReactNode
  title: string
  meta?: ReactNode
  right?: ReactNode
  className?: string
}) {
  return (
    <header className={cn("mb-6 flex min-h-9 items-center gap-2 md:min-h-[30px]", className)}>
      {/* Apple §15: negative tracking scales with size; body stays near 0. */}
      <h1 className="flex items-center gap-1.5 text-[28px] font-bold leading-9 tracking-[-0.02em] text-ink md:gap-1.5 md:text-[24px] md:leading-[32px] md:tracking-[-0.01em]">
        {icon}
        <span>{title}</span>
      </h1>
      {meta && (
        <span className="mt-0.5 text-[14px] font-normal leading-5 text-muted md:text-[13px]">
          {meta}
        </span>
      )}
      {right && <div className="ml-auto flex items-center gap-0.5">{right}</div>}
    </header>
  )
}
