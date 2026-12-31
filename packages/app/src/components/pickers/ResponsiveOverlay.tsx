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
  /** Omitted for gesture-opened sheets (row swipe): mobile-only, nothing to anchor. */
  trigger?: ReactElement
  children: ReactNode
  align?: "start" | "center" | "end"
  side?: "top" | "bottom" | "left" | "right"
  mobileTitle: string
  contentClassName?: string
}) {
  const isMobile = useIsMobile()
  if (!isMobile && !trigger) return null

  if (isMobile) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
        <DialogContent
          showCloseButton={false}
          className="bottom-0 left-0 top-auto max-h-[80dvh] w-full max-w-none translate-x-0 translate-y-0 gap-2 rounded-t-[18px] rounded-b-none border-x-0 border-b-0 border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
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
