import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react"
import { motion, useReducedMotion } from "motion/react"
import {
  AlarmClock,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  ExternalLink,
  Flag,
  Folder,
  GripVertical,
  ListChecks,
  Repeat as RepeatIcon,
  Tag as TagIcon,
  X,
} from "lucide-react"
import { Checkbox, TagDot } from "@todo-things/ui"
import { Textarea } from "@todo-things/ui"
import { TaskMoreMenu } from "@/components/TaskMoreMenu"
import { DeadlinePicker } from "@/components/pickers/DeadlinePicker"
import { PlannedDatePicker } from "@/components/pickers/PlannedDatePicker"
import { ReminderPicker } from "@/components/pickers/ReminderPicker"
import { RepeatPicker } from "@/components/pickers/RepeatPicker"
import { TagPicker } from "@/components/pickers/TagPicker"
import {
  deadlineInfo,
  describeRepeatRule,
  extractNoteLinks,
  formatReminderTime,
  plannedDateLabel,
  reminderDueState,
} from "@todo-things/core"
import type { ChecklistItem, Tag, Task } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { projectPath } from "@todo-things/core"
import { useAppStore, useAppStoreApi } from "@/store"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"

type OpenPicker = "planned" | "tag" | "deadline" | "repeat" | "reminder" | null

/** Rendered http(s) links from the notes; editing stays in the textarea (IME-safe). */
function NoteLinks({ notes }: { notes: string }) {
  const links = extractNoteLinks(notes)
  if (links.length === 0) return null
  return (
    <div className="mb-1 flex flex-col gap-0.5" data-testid="note-links">
      {links.map((link) => (
        <a
          key={link.url + link.start}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
          className="inline-flex w-fit min-h-6 items-center gap-1 break-all text-[13px] leading-5 text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ExternalLink className="size-3 shrink-0" strokeWidth={1.8} />
          {link.url}
        </a>
      ))}
    </div>
  )
}

interface SortableChecklistRowProps {
  item: ChecklistItem
  taskId: string
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (itemId: string, offset: -1 | 1) => void
  onEnter: (item: ChecklistItem) => void
}

/** One checklist row: drag handle + keyboard up/down, order persisted via the store. */
function SortableChecklistRow({
  item,
  taskId,
  canMoveUp,
  canMoveDown,
  onMove,
  onEnter,
}: SortableChecklistRowProps) {
  const updateChecklistItem = useAppStore((state) => state.updateChecklistItem)
  const removeChecklistItem = useAppStore((state) => state.removeChecklistItem)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id })
  const iconButton =
    "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-control outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-0 md:size-6"

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group flex items-center", isDragging && "opacity-40")}
      data-checklist-row={item.id}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center md:h-[22px] md:w-[18px]">
        <Checkbox
          checked={item.done}
          aria-label={`检查项：${item.text.trim() || "未命名"}`}
          onCheckedChange={(checked) => updateChecklistItem(taskId, item.id, { done: checked === true })}
        />
      </span>
      <input
        data-checklist-input={item.id}
        aria-label="检查项"
        placeholder="检查项"
        autoComplete="off"
        value={item.text}
        onChange={(event) => updateChecklistItem(taskId, item.id, { text: event.target.value })}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          if (event.key === "Enter") {
            event.preventDefault()
            onEnter(item)
          }
        }}
        className={cn(
          "min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] font-normal leading-6 text-ink outline-none placeholder:text-hint md:text-[14px] md:leading-[22px]",
          item.done && "text-muted line-through",
        )}
      />
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label="拖动检查项排序"
        title="拖动排序"
        onClick={(event) => event.stopPropagation()}
        className={cn(
          iconButton,
          "cursor-grab touch-none active:cursor-grabbing md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:no-hover:opacity-100",
        )}
      >
        <GripVertical className="size-4 md:size-[14px]" />
      </button>
      <button
        type="button"
        aria-label="上移检查项"
        title="上移"
        disabled={canMoveUp}
        onClick={() => onMove(item.id, -1)}
        className={cn(iconButton, "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:no-hover:opacity-100")}
      >
        <ArrowUp className="size-4 md:size-[14px]" strokeWidth={1.8} />
      </button>
        <button
          type="button"
          aria-label="下移检查项"
          title="下移"
          disabled={canMoveDown}
          onClick={() => onMove(item.id, 1)}
          className={cn(iconButton, "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:no-hover:opacity-100")}
        >
          <ArrowDown className="size-4 md:size-[14px]" strokeWidth={1.8} />
        </button>
      <button
        type="button"
        aria-label="移除检查项"
        title="移除检查项"
        onClick={() => removeChecklistItem(taskId, item.id)}
        className={cn(
          iconButton,
          "hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:no-hover:opacity-100",
        )}
      >
        <X className="size-[14px]" strokeWidth={1.8} />
      </button>
    </div>
  )
}

export function TaskEditor({ task }: { task: Task }) {
  const projects = useAppStore((state) => state.projects)
  const headings = useAppStore((state) => state.headings)
  const tags = useAppStore((state) => state.tags)
  const today = useAppStore((state) => state.today)
  const editorError = useAppStore((state) => state.editorError)
  const updateTask = useAppStore((state) => state.updateTask)
  const closeEditor = useAppStore((state) => state.closeEditor)
  const addChecklistItem = useAppStore((state) => state.addChecklistItem)
  const removeChecklistItem = useAppStore((state) => state.removeChecklistItem)
  const reorderChecklist = useAppStore((state) => state.reorderChecklist)
  const openMoveDialog = useAppStore((state) => state.openMoveDialog)
  const storeApi = useAppStoreApi()

  const checklistSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleChecklistDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = task.checklist.findIndex((item) => item.id === active.id)
    const newIndex = task.checklist.findIndex((item) => item.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    reorderChecklist(task.id, arrayMove(task.checklist, oldIndex, newIndex).map((item) => item.id))
  }

  const moveChecklistItem = (itemId: string, offset: -1 | 1) => {
    const index = task.checklist.findIndex((item) => item.id === itemId)
    const target = index + offset
    if (index < 0 || target < 0 || target >= task.checklist.length) return
    const ordered = arrayMove(task.checklist, index, target).map((item) => item.id)
    reorderChecklist(task.id, ordered)
    setPendingFocusId(itemId)
  }

  const reduceMotion = useReducedMotion()
  const [openPicker, setOpenPicker] = useState<OpenPicker>(null)
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null)

  const cardRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const lastValidTitleRef = useRef(task.title.trim())

  useEffect(() => {
    const element = titleRef.current
    if (!element) return
    const raf = window.requestAnimationFrame(() => {
      element.focus()
      const length = element.value.length
      try {
        element.setSelectionRange(length, length)
      } catch {
        // Some input types do not support selection range.
      }
    })
    return () => window.cancelAnimationFrame(raf)
  }, [])

  useLayoutEffect(() => {
    const element = notesRef.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${Math.max(element.scrollHeight, 24)}px`
  }, [task.notes])

  useEffect(() => {
    if (editorError) titleRef.current?.focus()
  }, [editorError])

  useEffect(() => {
    if (!pendingFocusId) return
    const element = cardRef.current?.querySelector<HTMLInputElement>(
      `[data-checklist-input="${pendingFocusId}"]`,
    )
    if (element) {
      element.focus()
      setPendingFocusId(null)
    }
  }, [pendingFocusId, task.checklist])

  const projectLabel = projectPath(task, projects, headings)
  const plannedLabel = plannedDateLabel(task, today)
  const due = task.deadlineDate ? deadlineInfo(task.deadlineDate, today) : null
  const taskTags = task.tagIds
    .map((id) => tags.find((tag) => tag.id === id))
    .filter((tag): tag is Tag => !!tag)
  const todayTimestamp = Date.now()
  const repeatText = task.repeatRule ? describeRepeatRule(task.repeatRule) : null
  const reminderText = task.reminder ? formatReminderTime(task.reminder.at) : null
  const reminderOverdue =
    task.reminder !== null && reminderDueState(task.reminder.at, todayTimestamp) !== "upcoming"
  const hasValues =
    !!projectLabel ||
    !!plannedLabel ||
    taskTags.length > 0 ||
    !!due ||
    !!repeatText ||
    !!reminderText

  const valueButtonClass =
    "inline-flex h-11 max-w-full items-center gap-1 rounded-md px-1.5 text-left text-[13px] font-normal leading-5 text-accent outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:h-8"
  const toolButtonClass = (active: boolean) =>
    cn(
      "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-[#939ba5] outline-none hover:text-accent focus-visible:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-8 dark:text-[#8b95a5]",
      active && "text-accent dark:text-accent",
    )

  const handleTitleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === "Enter") {
      event.preventDefault()
      closeEditor()
    }
  }

  const handleChecklistEnter = (item: ChecklistItem) => {
    if (item.text.trim().length > 0) {
      const id = addChecklistItem(task.id, item.id)
      setPendingFocusId(id)
    } else {
      removeChecklistItem(task.id, item.id)
      const active = document.activeElement
      if (active instanceof HTMLElement) active.blur()
    }
  }

  const plannedTrigger = (
    <button
      type="button"
      aria-label="安排日期"
      title="安排日期"
      className={toolButtonClass(!!plannedLabel)}
    >
      <CalendarDays className="size-[17px]" strokeWidth={1.5} />
    </button>
  )
  const tagTrigger = (
    <button
      type="button"
      aria-label="标签"
      title="标签"
      className={toolButtonClass(taskTags.length > 0)}
    >
      <TagIcon className="size-[17px]" strokeWidth={1.5} />
    </button>
  )
  const deadlineTrigger = (
    <button
      type="button"
      aria-label="截止日期"
      title="截止日期"
      className={toolButtonClass(!!due)}
    >
      <Flag className="size-[17px]" strokeWidth={1.5} />
    </button>
  )
  const repeatTrigger = (
    <button
      type="button"
      aria-label="重复"
      title="重复"
      data-testid="editor-repeat"
      className={toolButtonClass(!!task.repeatRule)}
    >
      <RepeatIcon className="size-[17px]" strokeWidth={1.5} />
    </button>
  )
  const reminderTrigger = (
    <button
      type="button"
      aria-label="提醒"
      title="提醒"
      data-testid="editor-reminder"
      className={cn(
        toolButtonClass(!!task.reminder),
        reminderOverdue && "text-danger",
      )}
    >
      <AlarmClock className="size-[17px]" strokeWidth={1.5} />
    </button>
  )
  const plannedValueClass = cn(valueButtonClass)
  const deadlineToneClass =
    due?.tone === "danger" ? "text-danger" : due?.tone === "today" ? "text-today" : "text-muted"

  return (
    <motion.section
      ref={cardRef}
      data-editor-root
      data-task-id={task.id}
      initial={reduceMotion ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
      className="-mx-1 my-[10px] mb-[14px] flex flex-col rounded-[14px] border border-line bg-surface px-1 pb-2 pt-2.5 shadow-[0_2px_10px_rgb(27_39_58_/_6%)] dark:shadow-none md:mx-[-14px] md:my-[30px] md:min-h-[146px] md:px-[14px] md:pb-[11px] md:pt-[13px] md:shadow-[0_4px_18px_rgb(27_39_58_/_9%)] dark:md:shadow-none"
    >
      <div className="flex items-center">
        <span className="flex h-[26px] w-11 shrink-0 items-center justify-center md:h-[21px] md:w-[22px]">
          <Checkbox
            checked={false}
            aria-label={`完成任务：${task.title.trim() || "未命名任务"}`}
            onCheckedChange={() => storeApi.getState().completeTask(task.id)}
          />
        </span>
        <input
          ref={titleRef}
          aria-label="任务标题"
          placeholder="新任务"
          autoComplete="off"
          enterKeyHint="done"
          value={task.title}
          onChange={(event) => {
            const value = event.target.value
            if (value.trim().length > 0) lastValidTitleRef.current = value.trim()
            updateTask(task.id, { title: value })
          }}
          onKeyDown={handleTitleKeyDown}
          className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[17px] font-medium leading-[26px] text-ink outline-none placeholder:text-hint md:text-[14px] md:leading-[21px]"
        />
        <div className="md:hidden">
          <TaskMoreMenu task={task} align="end" triggerClassName="-mr-1.5" />
        </div>
      </div>

      <div className="pl-3 pr-1 md:pl-[22px] md:pr-0">
        {editorError && (
          <div
            role="alert"
            className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] leading-5 text-danger"
          >
            <span>{editorError}</span>
            {!task.title.trim() && lastValidTitleRef.current && (
              <button
                type="button"
                className="rounded-md px-1.5 py-0.5 font-medium text-accent outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                onClick={() => {
                  updateTask(task.id, { title: lastValidTitleRef.current })
                  titleRef.current?.focus()
                }}
              >
                恢复原标题
              </button>
            )}
          </div>
        )}
        <Textarea
          ref={notesRef}
          aria-label="备注"
          placeholder="备注"
          rows={1}
          value={task.notes}
          onChange={(event) => updateTask(task.id, { notes: event.target.value })}
          className="mb-1 min-h-0 resize-none overflow-hidden border-0 bg-transparent p-0 text-[16px] font-normal leading-6 text-muted outline-none placeholder:text-hint focus-visible:border-0 focus-visible:ring-0 md:text-[14px] md:leading-[22px]"
        />
        <NoteLinks notes={task.notes} />
        <DndContext sensors={checklistSensors} collisionDetection={closestCenter} onDragEnd={handleChecklistDragEnd}>
          <SortableContext items={task.checklist.map((item) => item.id)} strategy={verticalListSortingStrategy}>
            {task.checklist.map((item) => (
              <SortableChecklistRow
                key={item.id}
                item={item}
                taskId={task.id}
                canMoveUp={task.checklist[0]?.id === item.id}
                canMoveDown={task.checklist[task.checklist.length - 1]?.id === item.id}
                onMove={moveChecklistItem}
                onEnter={handleChecklistEnter}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-0 md:mt-auto md:pt-1">
        {hasValues && (
          <div className="flex w-full flex-wrap items-center gap-x-1 gap-y-0.5 md:mr-auto md:w-auto md:max-w-[calc(100%-128px)]">
            {projectLabel && (
              <button
                type="button"
                aria-label="更改项目"
                title="移动到项目"
                className={cn(valueButtonClass, "text-muted hover:text-ink")}
                onClick={() => openMoveDialog(task.id)}
              >
                <Folder className="size-3.5 shrink-0" strokeWidth={1.7} />
                <span className="break-words text-left">{projectLabel}</span>
              </button>
            )}
            {plannedLabel && (
              <button
                type="button"
                aria-label="修改计划日期"
                title="安排日期"
                className={plannedValueClass}
                onClick={() => setOpenPicker("planned")}
              >
                <CalendarDays className="size-3.5 shrink-0" strokeWidth={1.7} />
                <span>{plannedLabel}</span>
              </button>
            )}
            {taskTags.length > 0 && (
              <button
                type="button"
                aria-label="编辑标签"
                title="标签"
                className={cn(valueButtonClass, "flex-wrap")}
                onClick={() => setOpenPicker("tag")}
              >
                {taskTags.map((tag) => (
                  <span key={tag.id} className="inline-flex items-center gap-1">
                    <TagDot color={tag.color} />#{tag.name}
                  </span>
                ))}
              </button>
            )}
            {due && (
              <button
                type="button"
                aria-label="修改截止日期"
                title="截止日期"
                className={cn(valueButtonClass, deadlineToneClass)}
                onClick={() => setOpenPicker("deadline")}
              >
                <Flag className="size-3.5 shrink-0" strokeWidth={1.7} />
                <span>{due.text}</span>
              </button>
            )}
            {repeatText && (
              <button
                type="button"
                aria-label="编辑重复"
                title="重复"
                data-testid="editor-repeat-value"
                className={valueButtonClass}
                onClick={() => setOpenPicker("repeat")}
              >
                <RepeatIcon className="size-3.5 shrink-0" strokeWidth={1.7} />
                <span>{repeatText}</span>
              </button>
            )}
            {reminderText && (
              <button
                type="button"
                aria-label="编辑提醒"
                title="提醒"
                data-testid="editor-reminder-value"
                className={cn(valueButtonClass, reminderOverdue && "text-danger")}
                onClick={() => setOpenPicker("reminder")}
              >
                <AlarmClock className="size-3.5 shrink-0" strokeWidth={1.7} />
                <span>{reminderText}</span>
              </button>
            )}
          </div>
        )}

        <div className="ml-auto flex items-center">
          <PlannedDatePicker
            task={task}
            open={openPicker === "planned"}
            onOpenChange={(open) => setOpenPicker(open ? "planned" : null)}
            trigger={plannedTrigger}
          />
          <TagPicker
            task={task}
            open={openPicker === "tag"}
            onOpenChange={(open) => setOpenPicker(open ? "tag" : null)}
            trigger={tagTrigger}
          />
          <button
            type="button"
            aria-label="添加检查项"
            title="添加检查项"
            className={toolButtonClass(false)}
            onClick={() => {
              const id = addChecklistItem(task.id)
              setPendingFocusId(id)
            }}
          >
            <ListChecks className="size-[17px]" strokeWidth={1.5} />
          </button>
          <DeadlinePicker
            task={task}
            open={openPicker === "deadline"}
            onOpenChange={(open) => setOpenPicker(open ? "deadline" : null)}
            trigger={deadlineTrigger}
          />
          <RepeatPicker
            task={task}
            open={openPicker === "repeat"}
            onOpenChange={(open) => setOpenPicker(open ? "repeat" : null)}
            trigger={repeatTrigger}
          />
          <ReminderPicker
            task={task}
            open={openPicker === "reminder"}
            onOpenChange={(open) => setOpenPicker(open ? "reminder" : null)}
            trigger={reminderTrigger}
          />
          <button
            type="button"
            className="ml-1 inline-flex h-11 items-center gap-1 rounded-md px-2 text-[13px] font-medium leading-5 text-accent outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:hidden"
            onClick={() => closeEditor()}
          >
            <Check className="size-4" strokeWidth={2} />
            收起
          </button>
        </div>
      </div>
    </motion.section>
  )
}
