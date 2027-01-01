import { useEffect, useRef, useState } from "react"
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core"
import {
  AlarmClock,
  CalendarDays,
  CircleCheck,
  FileText,
  Flag,
  ListChecks,
  Repeat as RepeatIcon,
  RotateCcw,
} from "lucide-react"
import { Checkbox, TagDot } from "@todo-things/ui"
import { PlannedDatePicker } from "@/components/pickers/PlannedDatePicker"
import { TaskContextMenu } from "@/components/TaskMoreMenu"
import { useTaskRowSwipe } from "@/hooks/useTaskRowSwipe"
import { dateText, deadlineInfo, reminderDueState } from "@todo-things/core"
import type { Tag, Task, View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { taskContext } from "@todo-things/core"
import { useAppStore } from "@/store"

export interface DragHandleProps {
  attributes: DraggableAttributes
  listeners?: DraggableSyntheticListeners
  isDragging?: boolean
}

/** Long-press duration before the row context menu opens on touch (drag wins on move). */
const LONG_PRESS_MS = 500
/** Movement (px) that cancels a pending long-press in favour of drag/scroll. */
const LONG_PRESS_MOVE_PX = 10

export function TaskRow({
  task,
  view,
  dragHandleProps,
  planBadgeDate,
  selected = false,
  dim = false,
  forcePlanBadge = false,
  showPlanDate = false,
  swipeEnabled = false,
}: {
  task: Task
  view: View
  dragHandleProps?: DragHandleProps
  planBadgeDate?: string
  selected?: boolean
  /**
   * Mobile gestures (Things iPhone, phone-width touch only): left swipe selects, right
   * swipe opens When, and the long-press arms the drag instead of the press doing so.
   */
  swipeEnabled?: boolean
  /** 项目页计划日期胶囊（主人裁定 2026-12-31）：checkbox 之后、标题之前。 */
  showPlanDate?: boolean
  /** 隐藏稍后项 rows: Things renders parked/future tasks grayed in place. */
  dim?: boolean
  /** Show the 📅 计划 badge for any planned date (later-items list). */
  forcePlanBadge?: boolean
}) {
  const projects = useAppStore((state) => state.projects)
  const tags = useAppStore((state) => state.tags)
  const today = useAppStore((state) => state.today)
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const openEditor = useAppStore((state) => state.openEditor)
  const closeEditor = useAppStore((state) => state.closeEditor)
  const editingId = useAppStore((state) => state.editingId)
  const active = useAppStore((state) => state.activeTaskId === task.id)
  const setActiveTask = useAppStore((state) => state.setActiveTask)
  const completeTask = useAppStore((state) => state.completeTask)
  const restoreTask = useAppStore((state) => state.restoreTask)
  const rowClickSelect = useAppStore((state) => state.rowClickSelect)
  const multiSelect = useAppStore((state) => state.multiSelect)
  const swipeSelect = useAppStore((state) => state.swipeSelect)

  const isOpenTask = task.status === "open"
  const ghosted = task.status === "completed" && completionGhosts[task.id] === true
  const context = taskContext(task, view, projects)
  const contextName = context?.trim()
  // Same-name tag vs project (e.g. project 工作 + tag 工作) renders once, prefer the
  // dotted tag: Things shows one visual token per name.
  const taskTags = task.tagIds
    .map((id) => tags.find((tag) => tag.id === id))
    .filter(
      (tag): tag is Tag =>
        !!tag && !(contextName && tag.name.trim() === contextName),
    )
  const checklistItems = task.checklist.filter((item) => item.text.trim().length > 0)
  const checklistDone = checklistItems.filter((item) => item.done).length
  const checklistTotal = checklistItems.length
  const hasNote = task.notes.trim().length > 0
  const due = task.deadlineDate ? deadlineInfo(task.deadlineDate, today) : null
  const showPlanBadge =
    (forcePlanBadge && !!task.plannedDate) || (!!planBadgeDate && task.plannedDate === planBadgeDate)
  const reminderState = task.reminder ? reminderDueState(task.reminder.at, Date.now()) : null

  const listeners = dragHandleProps?.listeners
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null)
  // A press that moved beyond the drag threshold is a drag, not a click.
  const pressMoved = useRef(false)
  const pressOrigin = useRef<{ x: number; y: number } | null>(null)
  // Long-press opens the menu; the gesture's synthetic click must not fire.
  const suppressClickRef = useRef(false)
  // Double-tap detection for touch (主人要求 2026-12-31: 双击/two quick taps expand).
  const isTouchPress = useRef(false)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(null)

  // Left swipe → multi-select (append); right swipe → the When sheet for open tasks.
  const [whenOpen, setWhenOpen] = useState(false)
  // The When sheet exists at phone width only (it is unrendered otherwise); leaving that
  // width closes it so it does not pop back on the next return.
  useEffect(() => {
    if (!swipeEnabled) setWhenOpen(false)
  }, [swipeEnabled])
  const swipe = useTaskRowSwipe(
    (direction) => !!swipeEnabled && (direction === "left" || isOpenTask),
    (direction) => {
      if (direction === "left") swipeSelect(task.id)
      else setWhenOpen(true)
    },
  )
  // Mobile touch drag is armed by the long-press (Things: "tap and hold a to-do until
  // it pops up under your finger"), not by the press, so swipes and scrolls never start
  // a reorder. `downEvent` feeds dnd-kit the original press when the long-press fires.
  const downEvent = useRef<React.PointerEvent<HTMLDivElement> | null>(null)
  const [touchDragArmed, setTouchDragArmed] = useState(false)
  // Once armed the finger must not scroll the list: cancelling touchmove keeps the
  // gesture ours (dnd-kit registers the window-level non-passive listener this needs).
  useEffect(() => {
    if (!touchDragArmed) return
    const preventScroll = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    document.addEventListener("touchmove", preventScroll, { passive: false })
    return () => document.removeEventListener("touchmove", preventScroll)
  }, [touchDragArmed])
  // The long-press menu yields to the drag it armed.
  const isDragging = dragHandleProps?.isDragging
  useEffect(() => {
    if (isDragging && menuAnchor) setMenuAnchor(null)
  }, [isDragging, menuAnchor])

  const clearLongPress = () => {
    if (longPress.current !== null) {
      window.clearTimeout(longPress.current.timer)
      longPress.current = null
    }
  }

  const openMenuAt = (x: number, y: number) => {
    clearLongPress()
    setMenuAnchor({ x, y })
  }

  /** Starts the long-press menu timer; `onFire` runs after it opened (drag arming). */
  const startLongPress = (x: number, y: number, onFire?: () => void) => {
    longPress.current = {
      timer: window.setTimeout(() => {
        longPress.current = null
        suppressClickRef.current = true
        openMenuAt(x, y)
        onFire?.()
      }, LONG_PRESS_MS),
      x,
      y,
    }
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pressOrigin.current = { x: event.clientX, y: event.clientY }
    pressMoved.current = false
    isTouchPress.current = event.pointerType === "touch"
    if (swipeEnabled && event.pointerType === "touch") {
      // Phone-width touch: the press claims nothing. The swipe hook tracks the gesture;
      // the long-press opens the menu and arms dnd-kit from here.
      downEvent.current = event
      swipe.down(event)
      startLongPress(event.clientX, event.clientY, () => {
        // The hold now belongs to the menu/drag: no swipe from this touch.
        swipe.cancel()
        const press = downEvent.current
        if (!press) return
        setTouchDragArmed(true)
        listeners?.onPointerDown?.(press)
      })
      return
    }
    listeners?.onPointerDown?.(event)
    if (event.pointerType !== "touch") return
    const { clientX, clientY } = event
    startLongPress(clientX, clientY)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    swipe.move(event)
    const pending = longPress.current
    if (pending && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > LONG_PRESS_MOVE_PX) {
      // Moving cancels the menu: drag wins (requirement: 长按弹菜单，移动则拖拽).
      clearLongPress()
    }
    const origin = pressOrigin.current
    if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 4) {
      pressMoved.current = true
    }
  }

  const handlePointerEnd = () => {
    swipe.end()
    clearLongPress()
    setTouchDragArmed(false)
    downEvent.current = null
    // Clear the suppression after the post-pointerup click has been dispatched.
    window.setTimeout(() => {
      suppressClickRef.current = false
      pressOrigin.current = null
      // pressMoved stays until the next press so the trailing click of a drag stays suppressed.
    }, 0)
  }

  const handlePointerCancel = () => {
    // The browser/system took the pointer: a swipe in progress must not commit.
    swipe.cancel()
    handlePointerEnd()
  }

  const handleClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current && !pressMoved.current) return
    event.preventDefault()
    event.stopPropagation()
    suppressClickRef.current = false
  }

  /** A plain click: 活动任务转移 + 焦点落行 — never selects, never expands. */
  const focusRow = (event: React.MouseEvent<HTMLDivElement>) => {
    event.currentTarget.focus()
    setActiveTask(task.id)
    // Clicking any row while an editor is open closes it (requirement #3).
    closeEditor()
  }

  const handleDoubleClick = () => {
    // A trailing double-click after drags must not open the editor; the next
    // pointerdown resets the flags, so leave them untouched here.
    if (suppressClickRef.current || pressMoved.current) return
    if (editingId === task.id || !isOpenTask) return
    openEditor(task.id)
  }

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    clearLongPress()
    setMenuAnchor({ x: event.clientX, y: event.clientY })
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(event)
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.target !== event.currentTarget) return
    if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      setMenuAnchor({ x: rect.left + 28, y: rect.bottom + 4 })
      return
    }
    if (event.key === "Enter") {
      if (isOpenTask) {
        event.preventDefault()
        openEditor(task.id)
      }
      return
    }
    if (event.key === " ") {
      // Space drives keyboard sorting while the row is draggable; otherwise it
      // keeps the previous open-editor behaviour.
      if (!listeners && isOpenTask) {
        event.preventDefault()
        openEditor(task.id)
      }
      return
    }
  }

  // 标签胶囊紧跟标题（主人追加 2026-12-31）：标题 + 备注/检查项小图标之后，多标签顺序紧邻。
  const titleTags = taskTags.map((tag) => (
    // 截图样式: outlined rounded pill, color kept as a small dot inside.
    <span
      key={tag.id}
      className="inline-flex items-center gap-1 rounded-full border border-line px-2 text-[12px] font-normal leading-[20px] text-muted"
    >
      <TagDot color={tag.color} className="size-1.5" />
      {tag.name}
    </span>
  ))

  const meta = (
    <>
      {task.repeatRule && (
        <span
          aria-label={task.repeatRule.anchor === "completion" ? "完成后重复" : "重复任务"}
          title={task.repeatRule.anchor === "completion" ? "完成后重复" : "重复"}
          className="inline-flex items-center text-muted"
        >
          <RepeatIcon className="size-3" strokeWidth={1.8} />
        </span>
      )}
      {task.reminder && reminderState && (
        <span
          className={cn(
            "inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-normal leading-5",
            reminderState === "upcoming" ? "text-muted" : "text-danger",
          )}
          title={`提醒 ${reminderState === "upcoming" ? "未到" : reminderState === "due" ? "已到" : "已逾期"}`}
        >
          <AlarmClock className="size-3" strokeWidth={1.8} />
        </span>
      )}
      {showPlanBadge && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-normal leading-5 text-muted">
          <CalendarDays className="size-3" strokeWidth={1.8} />
          计划
        </span>
      )}
      {due && (
        <span
          className={cn(
            "inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-normal leading-5",
            due.tone === "danger" && "text-danger",
            due.tone === "today" && "text-today",
            due.tone === "muted" && "text-muted",
          )}
        >
          <Flag className="size-3" strokeWidth={1.8} />
          {due.text}
        </span>
      )}
    </>
  )

  const { offset, direction: swipeDirection, armed: swipeArmed, tracking } = swipe.state

  return (
    <div
      data-task-row
      data-task-id={task.id}
      data-task-status={task.status}
      data-selected={selected || undefined}
      data-swipe-direction={swipeDirection ?? undefined}
      data-swipe-armed={swipeArmed || undefined}
      tabIndex={0}
      {...dragHandleProps?.attributes}
      onClick={(event) => {
        const meta = event.metaKey || event.ctrlKey
        const shift = event.shiftKey
        if (multiSelect || meta || shift) {
          event.stopPropagation()
          rowClickSelect(task.id, { meta, shift })
          return
        }
        if (isTouchPress.current) {
          // Touch: only a second tap inside the window expands; single tap focuses.
          const now = Date.now()
          const previous = lastTap.current
          lastTap.current = { t: now, x: event.clientX, y: event.clientY }
          if (
            previous &&
            now - previous.t < 350 &&
            Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 40
          ) {
            lastTap.current = null
            if (isOpenTask && editingId !== task.id) openEditor(task.id)
            return
          }
          focusRow(event)
          return
        }
        // Mouse plain click: focus only (主人补充: 不选中、不高亮、不展开).
        focusRow(event)
      }}
      onDoubleClick={handleDoubleClick}
      onClickCapture={handleClickCapture}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerCancel}
      onContextMenu={handleContextMenu}
      onKeyDown={handleKeyDown}
      className={cn(
        // touch-pan-y: the browser keeps vertical pans (scrolling), horizontal moves
        // stay with the swipe handlers (phone-width touch only, see useTaskRowSwipe).
        "group relative min-h-[52px] overflow-hidden rounded-md outline-none max-md:touch-pan-y md:min-h-[28px]",
        // 高亮跟随活动任务（activeTaskId，显式持久），不随 DOM 焦点丢失；键盘聚焦
        // 另有 focus-visible 描边。多选选中仍是 bg-selected，两者可叠加。
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        isOpenTask && "cursor-default hover:bg-hover",
        !selected && active && "bg-hover",
        selected && "bg-selected",
      )}
    >
      {swipeDirection && (
        // Action revealed in the strip the content slides away from (Things: left = select,
        // right = When); as wide as the travel, so it never shows through the content.
        // `aria-hidden`: the committed action announces itself.
        <div
          data-swipe-hint
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 flex items-center overflow-hidden text-[15px] font-semibold text-accent",
            swipeDirection === "left"
              ? "right-0 justify-end bg-selected px-3"
              : "left-0 justify-start bg-hover px-3",
          )}
          style={{ width: Math.abs(offset), opacity: Math.min(1, Math.abs(offset) / 24) }}
        >
          {swipeDirection === "left" ? (
            <>
              <CircleCheck className="size-6" strokeWidth={1.8} />
              {swipeArmed && <span className="ml-2">选择</span>}
            </>
          ) : (
            <>
              {swipeArmed && <span className="mr-2">何时</span>}
              <CalendarDays className="size-6" strokeWidth={1.8} />
            </>
          )}
        </div>
      )}
      <div
        data-row-content
        className="flex items-start py-2.5 md:py-0"
        style={{
          transform: offset ? `translate3d(${offset}px, 0, 0)` : undefined,
          transition: tracking ? undefined : "transform 220ms cubic-bezier(.2,.8,.2,1)",
        }}
        onTransitionEnd={swipe.settle}
      >
        <span
          className="flex h-11 w-11 -my-[9px] shrink-0 items-center justify-center md:my-0 md:h-[21px] md:w-[22px]"
          onClick={(event) => event.stopPropagation()}
        >
          {isOpenTask ? (
            <Checkbox
              checked={false}
              aria-label={`完成任务：${task.title.trim() || "未命名任务"}`}
              onCheckedChange={() => completeTask(task.id)}
            />
          ) : ghosted ? (
            // Fade-out seat: shows the finished state for ~2s before leaving the list.
            // Clicking again cancels the completion and keeps the row open.
            <Checkbox
              checked
              aria-label={`取消完成：${task.title.trim() || "未命名任务"}`}
              className="opacity-60"
              onCheckedChange={() => restoreTask(task.id, { silent: true })}
            />
          ) : (
            <button
              type="button"
              aria-label={task.status === "deleted" ? "恢复任务" : "重新打开任务"}
              title={task.status === "deleted" ? "恢复" : "重新打开"}
              className="inline-flex size-11 items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-7"
              onClick={(event) => {
                event.stopPropagation()
                restoreTask(task.id)
              }}
            >
              <RotateCcw className="size-[15px]" strokeWidth={1.8} />
            </button>
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {showPlanDate && task.plannedDate && (
              <span
                data-plan-pill
                className="shrink-0 rounded-full bg-hover px-2 text-[12px] font-normal leading-[20px] text-muted"
              >
                {dateText(task.plannedDate, today)}
              </span>
            )}
            <span
              className={cn(
                "break-words text-[17px] font-medium leading-[26px] text-ink [overflow-wrap:anywhere] transition-opacity duration-500 md:text-[15px] md:font-normal md:leading-[22px]",
                task.status === "canceled" && "text-muted line-through",
                task.status === "deleted" && "text-muted",
                ghosted && "text-muted line-through opacity-60",
                dim && "text-muted",
              )}
            >
              {task.title.trim() || "未命名任务"}
            </span>
            {hasNote && (
              <span
                title="有备注"
                aria-label="有备注"
                className="inline-flex items-center text-control"
              >
                <FileText className="size-3 md:size-[12px]" strokeWidth={1.8} />
              </span>
            )}
            {checklistTotal > 0 && (
              <span
                title={`检查项 ${checklistDone}/${checklistTotal}`}
                aria-label={`检查项 ${checklistDone}/${checklistTotal}`}
                className="inline-flex items-center gap-0.5 text-[13px] leading-4 text-control"
              >
                <ListChecks className="size-3 md:size-[12px]" strokeWidth={1.8} />
                {checklistDone > 0 && (
                  <span className="tabular-nums">
                    {checklistDone}/{checklistTotal}
                  </span>
                )}
              </span>
            )}
            {titleTags}
          </div>
          {context && (
            <div className="break-words text-[14px] font-normal leading-5 text-muted md:hidden">
              {context}
            </div>
          )}
          {(!!task.repeatRule || !!task.reminder || showPlanBadge || !!due) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 md:hidden">{meta}</div>
          )}
        </div>

        <div className="hidden shrink-0 items-center gap-1.5 self-start md:flex md:h-[21px]">
          {meta}
        </div>
      </div>

      <TaskContextMenu
        task={task}
        anchor={menuAnchor}
        onOpenChange={(open) => {
          if (!open) setMenuAnchor(null)
        }}
      />
      {isOpenTask && swipeEnabled && (
        // Opened by the right swipe; no trigger to anchor on a phone-width screen.
        <PlannedDatePicker task={task} open={whenOpen} onOpenChange={setWhenOpen} mobileTitle="何时" />
      )}
    </div>
  )
}
