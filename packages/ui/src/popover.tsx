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
          "z-[90] max-h-[var(--radix-popper-available-height)] w-[304px] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-[10px] border border-line bg-surface p-2 text-ink shadow-[0_10px_36px_rgb(15_23_42_/_16%)] outline-none data-[state=open]:animate-[pop-in_120ms_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none dark:shadow-[0_10px_36px_rgb(0_0_0_/_45%)]",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor }
