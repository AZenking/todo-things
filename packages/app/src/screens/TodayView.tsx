import { useMemo, useState } from "react"
import { Moon } from "lucide-react"
import { EmptyState } from "@/components/EmptyState"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { NewTaskGhost } from "@/components/NewTaskGhost"
import { TagFilterRow } from "@/components/TagFilterRow"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import type { NewTaskOptions } from "@todo-things/store"
import type { View } from "@todo-things/core"
import {
  filterTasksByEffectiveTag,
  isEveningTask,
  isTodayTask,
  sortTasks,
  viewFilterTagIds,
  type Task,
} from "@todo-things/core"
import { useAppStore } from "@/store"
import { CalendarEventSection } from "@/components/CalendarEventSection"

/** A "+" dropped into 今晚 creates an evening task, like the 添加到今晚 ghost below it. */
const EVENING_NEW_TASK: NewTaskOptions = { evening: true }

export function TodayView() {
  const tasks = useAppStore((state) => state.tasks)
  const draft = useAppStore((state) => state.draft)
  const editingId = useAppStore((state) => state.editingId)
  const today = useAppStore((state) => state.today)
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const newTask = useAppStore((state) => state.newTask)
  const navigate = useAppStore((state) => state.navigate)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  const [filterTagId, setFilterTagId] = useState<string | null>(null)

  const view = useMemo<View>(() => ({ type: "today" }), [])
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  // Ghost grouping mirrors the open predicates minus status so 今晚 stays 今晚.
  const ghosted = (task: Task) => task.status === "completed" && completionGhosts[task.id] === true
  const todayTasks = tasks.filter((task) => isTodayTask(task, today) || ghosted(task))
  const chipIds = viewFilterTagIds(todayTasks, projects, areas, tags)
  const filterTags = tags.filter((tag) => chipIds.includes(tag.id))
  const filteredToday = filterTasksByEffectiveTag(todayTasks, filterTagId, projects, areas)
  const inEvening = (task: Task) =>
    isEveningTask(task, today) || (ghosted(task) && task.evening && task.plannedDate === today)
  const normal = sortTasks(
    filteredToday.filter((task) => !inEvening(task)),
    "today",
    sortOrders,
  )
  const evening = sortTasks(
    filteredToday.filter(inEvening),
    "today-evening",
    sortOrders,
  )
  const normalWithDraft = draft && !isEveningTask(draft, today) ? [...normal, draft] : normal
  const eveningWithDraft = draft && isEveningTask(draft, today) ? [...evening, draft] : evening
  const total = normalWithDraft.length + eveningWithDraft.length
  const filtered = filterTagId !== null

  // Today's calendar events share the Upcoming query cache (phase 5).
  const uiPrefs = useAppStore((state) => state.uiPrefs)
  const refreshCalendarEvents = useAppStore((state) => state.refreshCalendarEvents)
  const showCalendar = uiPrefs.showCalendarEvents
  useMemo(() => {
    if (showCalendar) void refreshCalendarEvents(today)
  }, [showCalendar, refreshCalendarEvents, today])

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="today" className="size-7 md:size-[22px]" />}
        title="今天"
        right={<ListOptionsMenu variant="nav" />}
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {total === 0 ? (
        <EmptyState
          icon={<NavIcon name="today" size={32} />}
          title={filtered ? "没有带该标签的任务" : "今天还没有安排"}
          action={
            filtered ? undefined : { label: "从随时挑选", onClick: () => navigate({ type: "anytime" }) }
          }
        />
      ) : (
        <>
          {showCalendar && <CalendarEventSection dayKey={today} />}

          {normalWithDraft.length > 0 && (
            <TaskList tasks={normalWithDraft} view={view} groupKey="today" dragDisabled={filtered} />
          )}

          {eveningWithDraft.length > 0 && (
            <section className={normalWithDraft.length > 0 ? "mt-8" : undefined}>
              <h2 className="mb-2.5 flex items-center gap-2 border-b border-line pb-2 text-[18px] font-semibold leading-[26px] text-ink md:text-[16px] md:leading-6">
                <Moon className="size-[18px] text-evening md:size-4" strokeWidth={1.8} />
                <span>今晚</span>
              </h2>
              <TaskList
              tasks={eveningWithDraft}
              view={view}
              groupKey="today-evening"
              dragDisabled={filtered}
              newTaskOptions={EVENING_NEW_TASK}
            />
              {!editingId && (
                <NewTaskGhost label="添加到今晚" onClick={() => newTask({ evening: true })} />
              )}
            </section>
          )}

          {!editingId && (
            <div className="mt-1 hidden md:block">
              <NewTaskGhost onClick={() => newTask()} />
            </div>
          )}
        </>
      )}
    </>
  )
}
