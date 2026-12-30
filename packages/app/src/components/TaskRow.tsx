import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core"
import {
  AlarmClock,
  CalendarDays,
  FileText,
  Flag,
  GripVertical,
  ListChecks,
  Repeat as RepeatIcon,
  RotateCcw,
} from "lucide-react"
import { Checkbox, TagDot } from "@todo-things/ui"
import { TaskMoreMenu } from "@/components/TaskMoreMenu"
import { deadlineInfo, reminderDueState } from "@todo-things/core"
import type { Tag, Task, View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { taskContext } from "@todo-things/core"
import { useAppStore } from "@/store"

export interface DragHandleProps {
  attributes: DraggableAttributes
  listeners?: DraggableSyntheticListeners
  setActivatorNodeRef?: (node: HTMLElement | null) => void
  isDragging?: boolean
}

export function TaskRow({
  task,
  view,
  dragHandleProps,
  planBadgeDate,
  selected = false,
}: {
  task: Task
  view: View
  dragHandleProps?: DragHandleProps
  planBadgeDate?: string
  selected?: boolean
}) {
  const projects = useAppStore((state) => state.projects)
  const tags = useAppStore((state) => state.tags)
  const today = useAppStore((state) => state.today)
  const openEditor = useAppStore((state) => state.openEditor)
  const completeTask = useAppStore((state) => state.completeTask)
  const restoreTask = useAppStore((state) => state.restoreTask)
  const rowClickSelect = useAppStore((state) => state.rowClickSelect)
  const multiSelect = useAppStore((state) => state.multiSelect)

  const isOpenTask = task.status === "open"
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
  const showPlanBadge = !!planBadgeDate && task.plannedDate === planBadgeDate
  const reminderState = task.reminder ? reminderDueState(task.reminder.at, Date.now()) : null

  const meta = (
    <>
      {taskTags.map((tag) => (
        <span
          key={tag.id}
          className="inline-flex items-center gap-1.5 text-[13px] font-normal leading-[18px] text-muted"
        >
          <TagDot color={tag.color} />
          {tag.name}
        </span>
      ))}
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
      onClick={(event) => {
        const meta = event.metaKey || event.ctrlKey
        const shift = event.shiftKey
        if (multiSelect || meta || shift) {
          event.stopPropagation()
          rowClickSelect(task.id, { meta, shift })
          return
        }
        if (isOpenTask) openEditor(task.id)
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key === "Enter" || event.key === " ") {
          if (isOpenTask) {
            event.preventDefault()
            openEditor(task.id)
          }
        }
      }}
      className={cn(
        "group flex min-h-[52px] items-start rounded-md py-2.5 outline-none md:min-h-[28px] md:py-0",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        isOpenTask && "cursor-default hover:bg-hover",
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
          <span
            className={cn(
              "break-words text-[17px] font-medium leading-[26px] text-ink [overflow-wrap:anywhere] md:text-[15px] md:font-normal md:leading-[22px]",
              task.status === "canceled" && "text-muted line-through",
              task.status === "deleted" && "text-muted",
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
        </div>
        {context && (
          <div className="break-words text-[14px] font-normal leading-5 text-muted md:hidden">
            {context}
          </div>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 md:hidden">{meta}</div>
      </div>

      <div className="hidden shrink-0 items-center gap-1.5 self-start md:flex md:h-[21px]">
        {meta}
      </div>

      <div className="flex shrink-0 items-center self-start md:h-[21px]">
        {dragHandleProps && (
          <button
            type="button"
            ref={dragHandleProps.setActivatorNodeRef}
            {...dragHandleProps.attributes}
            {...dragHandleProps.listeners}
            aria-label="拖动排序"
            title="拖动排序"
            onClick={(event) => event.stopPropagation()}
            className={cn(
              "inline-flex size-11 cursor-grab touch-none items-center justify-center rounded-md text-control opacity-50 outline-none hover:bg-hover hover:text-ink focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:cursor-grabbing md:size-6 md:opacity-0 md:group-hover:opacity-100",
              dragHandleProps.isDragging && "opacity-100",
            )}
          >
            <GripVertical className="size-4 md:size-[14px]" />
          </button>
        )}
        <TaskMoreMenu
          task={task}
          align="end"
          triggerClassName={cn(
            "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100",
            !isOpenTask && "opacity-100 md:opacity-100",
          )}
        />
      </div>
    </div>
  )
}
