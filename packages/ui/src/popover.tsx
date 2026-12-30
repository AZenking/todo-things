import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { cn } from "./utils"

const Popover = PopoverPrimitive.Root
const PopoverTrigger = PopoverPrimitive.Trigger
const PopoverAnchor = PopoverPrimitive.Anchor

function PopoverContent({
  className,
  align = "center",
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(
          "z-[90] max-h-[var(--radix-popper-available-height)] w-[304px] max-w-[calc(100vw-16px)] origin-[var(--radix-popper-transform-origin)] overflow-y-auto overscroll-contain rounded-[10px] border border-line bg-surface p-2 text-ink shadow-[0_10px_36px_rgb(15_23_42_/_16%)] outline-none dark:shadow-[0_10px_36px_rgb(0_0_0_/_45%)]",
          // Enter: one-shot mount keyframe (scale(0.96)+opacity 0, never scale(0)),
          // origin at the trigger. Exit: transition along the same path, faster.
          "data-[state=open]:animate-[pop-in_150ms_var(--ease-out)]",
          "transition-[opacity,transform] duration-100 ease-[var(--ease-out)]",
          "data-[state=closed]:scale-[0.96] data-[state=closed]:opacity-0",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor }
