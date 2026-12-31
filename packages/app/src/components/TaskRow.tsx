import { useRef, useState } from "react"
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core"
import {
  AlarmClock,
  CalendarDays,
  FileText,
  Flag,
  ListChecks,
  Repeat as RepeatIcon,
  RotateCcw,
} from "lucide-react"
import { Checkbox, TagDot } from "@todo-things/ui"
import { TaskContextMenu } from "@/components/TaskMoreMenu"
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
}: {
  task: Task
  view: View
  dragHandleProps?: DragHandleProps
  planBadgeDate?: string
  selected?: boolean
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

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    listeners?.onPointerDown?.(event)
    pressOrigin.current = { x: event.clientX, y: event.clientY }
    pressMoved.current = false
    isTouchPress.current = event.pointerType === "touch"
    if (event.pointerType !== "touch") return
    const { clientX, clientY } = event
    longPress.current = {
      timer: window.setTimeout(() => {
        longPress.current = null
        suppressClickRef.current = true
        openMenuAt(clientX, clientY)
      }, LONG_PRESS_MS),
      x: clientX,
      y: clientY,
    }
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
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
    clearLongPress()
    // Clear the suppression after the post-pointerup click has been dispatched.
    window.setTimeout(() => {
      suppressClickRef.current = false
      pressOrigin.current = null
      // pressMoved stays until the next press so the trailing click of a drag stays suppressed.
    }, 0)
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

  return (
    <div
      data-task-row
      data-task-id={task.id}
      data-task-status={task.status}
      data-selected={selected || undefined}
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
      onPointerCancel={handlePointerEnd}
      onContextMenu={handleContextMenu}
      onKeyDown={handleKeyDown}
      className={cn(
        "group flex min-h-[52px] items-start rounded-md py-2.5 outline-none md:min-h-[28px] md:py-0",
        // 高亮跟随活动任务（activeTaskId，显式持久），不随 DOM 焦点丢失；键盘聚焦
        // 另有 focus-visible 描边。多选选中仍是 bg-selected，两者可叠加。
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        isOpenTask && "cursor-default hover:bg-hover",
        !selected && active && "bg-hover",
        selected && "bg-selected",
      )}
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

      <TaskContextMenu
        task={task}
        anchor={menuAnchor}
        onOpenChange={(open) => {
          if (!open) setMenuAnchor(null)
        }}
      />
    </div>
  )
}
