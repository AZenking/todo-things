import type { ReactElement, ReactNode } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "@todo-things/ui"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@todo-things/ui"
import { useIsMobile } from "@/hooks/useMediaQuery"
import { cn } from "@todo-things/ui"

export function ResponsiveOverlay({
  open,
  onOpenChange,
  trigger,
  children,
  align = "end",
  side = "bottom",
  mobileTitle,
  contentClassName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
  children: ReactNode
  align?: "start" | "center" | "end"
  side?: "top" | "bottom" | "left" | "right"
  mobileTitle: string
  contentClassName?: string
}) {
  const isMobile = useIsMobile()

  if (isMobile) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent
          showCloseButton={false}
          className={cn(
            // Bottom sheet enters along its own axis (slide up), not the centered
            // dialog scale (Apple §7 spatial consistency).
            "bottom-0 left-0 top-auto max-h-[80dvh] w-full max-w-none translate-x-0 translate-y-0 gap-2 rounded-t-[18px] rounded-b-none border-x-0 border-b-0 border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] data-[state=open]:animate-[sheet-in_200ms_var(--ease-out)]",
          )}
        >
          <DialogTitle className="px-1 text-[15px] font-semibold text-ink">{mobileTitle}</DialogTitle>
          {children}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align={align} side={side} className={cn("w-[304px] p-2", contentClassName)}>
        {children}
      </PopoverContent>
    </Popover>
  )
}
