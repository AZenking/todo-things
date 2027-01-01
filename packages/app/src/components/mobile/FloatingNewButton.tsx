import type { MouseEvent, PointerEvent, RefObject } from "react"
import { Plus } from "lucide-react"
import { cn, NavIcon } from "@todo-things/ui"
import { useMobileKeyboardOpen } from "@/hooks/useMobileKeyboardOpen"
import { useModalLayerOpen } from "@/hooks/useModalLayerOpen"
import { useAppStore } from "@/store"

/**
 * Mobile "+" (Things "Magic Plus"). Hidden where new tasks make no sense, while an
 * editor is open, with the soft keyboard up, or under any modal layer (it sits beneath
 * the translucent overlay otherwise and reads as floating on top). A tap creates a task
 * in the current view; the drag gesture (`useNewTaskDrag`) inserts one between rows or
 * into the Inbox.
 */
export function FloatingNewButton({
  ref,
  dragging,
  onPointerDown,
  onClick,
}: {
  ref: RefObject<HTMLButtonElement | null>
  dragging: boolean
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void
  /** Returns true when the click was the trailing one of a drag and is swallowed. */
  onClick: (event: MouseEvent<HTMLButtonElement>) => boolean
}) {
  const view = useAppStore((state) => state.view)
  const editingId = useAppStore((state) => state.editingId)
  const newTask = useAppStore((state) => state.newTask)
  const keyboardOpen = useMobileKeyboardOpen()
  const modalLayerOpen = useModalLayerOpen()
  const hiddenView =
    view.type === "upcoming" ||
    view.type === "logbook" ||
    view.type === "trash" ||
    view.type === "tag"
  if (hiddenView || editingId || keyboardOpen || modalLayerOpen) return null
  return (
    <button
      ref={ref}
      type="button"
      aria-label="新建任务"
      data-floating-new-button
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onClick={(event) => {
        if (onClick(event)) return
        newTask()
      }}
      className={cn(
        "fixed bottom-[calc(16px+env(safe-area-inset-bottom))] right-5 z-30 inline-flex size-[52px] touch-none items-center justify-center rounded-full bg-button text-on-button shadow-[0_4px_16px_rgb(23_91_181_/_30%)] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95 md:hidden",
        dragging && "z-50 shadow-[0_12px_32px_rgb(23_91_181_/_45%)]",
      )}
    >
      <Plus className="size-[26px]" strokeWidth={1.8} />
    </button>
  )
}

/**
 * Corner target shown while the "+" is dragged; a drop here files the task into the
 * Inbox whatever the current list is (Things: "Inbox target in the bottom-left corner").
 */
export function InboxDropTarget({
  ref,
  active,
}: {
  ref: RefObject<HTMLDivElement | null>
  active: boolean
}) {
  return (
    <div
      ref={ref}
      data-inbox-drop-target
      data-active={active || undefined}
      aria-hidden="true"
      className="fixed bottom-[calc(12px+env(safe-area-inset-bottom))] left-4 z-50 flex flex-col items-center gap-1"
    >
      <span
        className={cn(
          "flex size-[56px] items-center justify-center rounded-full border border-line bg-surface shadow-[0_6px_24px_rgb(27_39_58_/_18%)] transition-colors dark:bg-sidebar",
          active && "border-accent bg-accent/10 ring-2 ring-accent",
        )}
      >
        <NavIcon name="inbox" size={28} />
      </span>
      <span className="text-[12px] font-medium leading-4 text-muted">收件箱</span>
    </div>
  )
}
