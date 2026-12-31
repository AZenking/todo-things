import { useMemo, useState } from "react"
import { CalendarDays } from "lucide-react"
import { EmptyState } from "@/components/EmptyState"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { TagFilterRow } from "@/components/TagFilterRow"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import { fullDateText } from "@todo-things/core"
import type { View } from "@todo-things/core"
import {
  filterTasksByEffectiveTag,
  isUpcomingTask,
  sortTasks,
  upcomingDates,
  viewFilterTagIds,
} from "@todo-things/core"
import { useAppStore } from "@/store"
import { CalendarEventSection } from "@/components/CalendarEventSection"

export function UpcomingView() {
  const tasks = useAppStore((state) => state.tasks)
  const today = useAppStore((state) => state.today)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const navigate = useAppStore((state) => state.navigate)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  // Completed rows linger ~2s in place (Things 3 fade-out); they still group by
  // their (future) date, so an expired-date ghost simply does not render.
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const [filterTagId, setFilterTagId] = useState<string | null>(null)
  const filtered = filterTagId !== null

  const view = useMemo<View>(() => ({ type: "upcoming" }), [])
  const upcomingTasks = tasks.filter(
    (task) => isUpcomingTask(task, today) || completionGhosts[task.id] === true,
  )
  const chipIds = viewFilterTagIds(upcomingTasks, projects, areas, tags)
  const filterTags = tags.filter((tag) => chipIds.includes(tag.id))
  const visibleUpcoming = filterTasksByEffectiveTag(upcomingTasks, filterTagId, projects, areas)
  const dates = upcomingDates(tasks, today)

  // One query covers today..last Upcoming day; Today shares the cache.
  const lastDay = dates.length > 0 ? dates[dates.length - 1]! : today
  const refreshCalendarEvents = useAppStore((state) => state.refreshCalendarEvents)
  const uiPrefs = useAppStore((state) => state.uiPrefs)
  const calendarRevision = useAppStore((state) => state.calendar.revision)
  void calendarRevision
  useMemo(() => {
    if (uiPrefs.showCalendarEvents) void refreshCalendarEvents(lastDay)
  }, [refreshCalendarEvents, lastDay, uiPrefs.showCalendarEvents])

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="upcoming" className="size-7 md:size-[22px]" />}
        title="计划"
        right={<ListOptionsMenu variant="nav" />}
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {dates.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="upcoming" size={32} />}
          title="暂无未来安排"
          action={{ label: "查看随时", onClick: () => navigate({ type: "anytime" }) }}
        />
      ) : (
        <div>
          {dates.map((date, index) => {
            const dayTasks = sortTasks(
              visibleUpcoming.filter(
                (task) => task.plannedDate === date || task.deadlineDate === date,
              ),
              `upcoming:${date}`,
              sortOrders,
            )
            if (dayTasks.length === 0 && filtered) return null
            return (
              <section key={date} className={index > 0 ? "mt-8" : undefined}>
                <h2 className="mb-2 flex items-center gap-2 border-b border-line pb-2 text-[18px] font-semibold leading-[26px] text-ink md:text-[16px] md:leading-6">
                  <CalendarDays className="size-4 text-muted" strokeWidth={1.8} />
                  <span className="tabular-nums">{fullDateText(date, today)}</span>
                </h2>
                {uiPrefs.showCalendarEvents && (
                  <CalendarEventSection dayKey={date} compact={index > 0} />
                )}
                <TaskList
                  tasks={dayTasks}
                  view={view}
                  groupKey={`upcoming:${date}`}
                  planBadgeDate={date}
                  dragDisabled={filtered}
                />
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
