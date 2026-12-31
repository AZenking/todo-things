import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ChevronRight } from "lucide-react"
import { EmptyState } from "@/components/EmptyState"
import { HeadingMenu } from "@/components/HeadingMenu"
import { ListOptionsMenu } from "@/components/ListOptionsMenu"
import { NewTaskGhost } from "@/components/NewTaskGhost"
import { TaskList } from "@/components/TaskList"
import { TaskRow } from "@/components/TaskRow"
import { EntityTagPicker } from "@/components/pickers/EntityTagPicker"
import { TagFilterRow } from "@/components/TagFilterRow"
import { Textarea } from "@todo-things/ui"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon, ProgressRing } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import {
  filterTasksByEffectiveTag,
  isProjectLaterTask,
  projectProgress,
  sortTasks,
  viewFilterTagIds,
} from "@todo-things/core"
import { useAppStore } from "@/store"

export function ProjectView({ projectId }: { projectId: string }) {
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const headings = useAppStore((state) => state.headings)
  const draft = useAppStore((state) => state.draft)
  const editingId = useAppStore((state) => state.editingId)
  const sortOrders = useAppStore((state) => state.sortOrders)
  const focusProjectTitleId = useAppStore((state) => state.focusProjectTitleId)
  const updateProject = useAppStore((state) => state.updateProject)
  const createTask = useAppStore((state) => state.newTask)
  const navigate = useAppStore((state) => state.navigate)
  const openHeadingDialog = useAppStore((state) => state.openHeadingDialog)
  const requestConfirm = useAppStore((state) => state.requestConfirm)
  const deleteProject = useAppStore((state) => state.deleteProject)
  const updateHeading = useAppStore((state) => state.updateHeading)
  const deleteHeading = useAppStore((state) => state.deleteHeading)
  const completeProject = useAppStore((state) => state.completeProject)
  const reopenProject = useAppStore((state) => state.reopenProject)
  const duplicateProject = useAppStore((state) => state.duplicateProject)
  const clearFocusProjectTitle = useAppStore((state) => state.clearFocusProjectTitle)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  // Completed rows linger ~2s in place (Things 3 fade-out) before leaving the list.
  const completionGhosts = useAppStore((state) => state.completionGhosts)
  const today = useAppStore((state) => state.today)
  const [filterTagId, setFilterTagId] = useState<string | null>(null)
  const [renamingHeadingId, setRenamingHeadingId] = useState<string | null>(null)
  const [tagPickerOpen, setTagPickerOpen] = useState(false)
  // 隐藏稍后项 collapse is session-local (实测 GAP-02: 不入库).
  const [laterOpen, setLaterOpen] = useState(false)

  const project = projects.find((p) => p.id === projectId)
  const titleRef = useRef<HTMLInputElement>(null)
  const memoRef = useRef<HTMLTextAreaElement>(null)

  const view = useMemo<View>(
    () => ({ type: "project", projectId }),
    [projectId],
  )

  useEffect(() => {
    if (focusProjectTitleId === projectId) {
      titleRef.current?.focus()
      clearFocusProjectTitle()
    }
  }, [focusProjectTitleId, projectId, clearFocusProjectTitle])

  // A filter is a per-visit view state; entering another project starts unfiltered.
  useEffect(() => {
    setFilterTagId(null)
  }, [projectId])

  useLayoutEffect(() => {
    const element = memoRef.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${Math.max(element.scrollHeight, 22)}px`
  }, [project?.notes])

  if (!project) {
    return (
      <>
        <ViewHeader icon={<ProgressRing done={0} total={0} size={24} className="text-accent" />} title="项目" />
        <EmptyState
          icon={<NavIcon name="anytime" size={32} />}
          title="项目不存在"
          action={{ label: "返回今天", onClick: () => navigate({ type: "today" }) }}
        />
      </>
    )
  }

  const projectHeadings = headings
    .filter((heading) => heading.projectId === project.id)
    .sort((a, b) => a.order - b.order)
  const allProjectTasks = tasks.filter(
    (task) =>
      (task.status === "open" || completionGhosts[task.id] === true) &&
      task.projectId === project.id,
  )
  const tagFiltered = filterTasksByEffectiveTag(allProjectTasks, filterTagId, projects, areas)
  // Things 3 实测 GAP-02: Someday/future-planned rows gray out at the page bottom
  // under 隐藏稍后项 instead of sitting inline with the active list.
  const openTasks = tagFiltered.filter((task) => !isProjectLaterTask(task, today))
  const laterTasks = sortTasks(
    tagFiltered.filter((task) => isProjectLaterTask(task, today)),
    `project:${project.id}`,
    sortOrders,
  )
  const progress = projectProgress(tasks, project.id)
  // Unified view chips (主人要求 2026-12-31): tags the page's rows carry effectively.
  const chipIds = viewFilterTagIds(allProjectTasks, projects, areas, tags)
  const filterTags = filterTagId
    ? tags.filter((tag) => tag.id === filterTagId)
    : tags.filter((tag) => chipIds.includes(tag.id))

  const ungroupedBase = sortTasks(
    openTasks.filter((task) => !task.headingId),
    `project:${project.id}`,
    sortOrders,
  )
  const headingIds = new Set(projectHeadings.map((heading) => heading.id))
  const draftHeadingMatches =
    draft && draft.headingId && headingIds.has(draft.headingId) ? draft.headingId : null
  const draftInUngrouped = draft && !draftHeadingMatches ? draft : null
  const ungrouped = draftInUngrouped ? [...ungroupedBase, draftInUngrouped] : ungroupedBase

  const headingGroups = projectHeadings.map((heading) => {
    const base = sortTasks(
      openTasks.filter((task) => task.headingId === heading.id),
      `heading:${heading.id}`,
      sortOrders,
    )
    const draftHere = draft && draftHeadingMatches === heading.id ? draft : null
    return { heading, tasks: draftHere ? [...base, draftHere] : base }
  })

  return (
    <>
      <header className="mb-0 flex min-w-0 items-center gap-1.5">
        <ProgressRing
          done={progress.done}
          total={progress.total}
          size={24}
          className="text-accent"
        />
        <input
          ref={titleRef}
          aria-label="项目名称"
          placeholder="新建项目"
          autoComplete="off"
          value={project.name}
          onChange={(event) => updateProject(project.id, { name: event.target.value })}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === "Enter") {
              event.preventDefault()
              memoRef.current?.focus()
            }
          }}
          className="field-sizing-content min-h-11 min-w-[4.2em] max-w-[calc(100%-64px)] border-0 bg-transparent py-1 text-[28px] font-bold leading-9 text-ink outline-none placeholder:text-hint md:min-h-0 md:py-0 md:text-[22px] md:leading-[30px]"
        />
        <ListOptionsMenu
          onNewHeading={() => openHeadingDialog({ projectId: project.id })}
          onManageTags={() => setTagPickerOpen(true)}
          onCompleteProject={() => {
            if (project.completedAt) void reopenProject(project.id)
            else void completeProject(project.id)
          }}
          onDuplicateProject={() => void duplicateProject(project.id)}
          onDeleteProject={() =>
            requestConfirm({
              title: `删除项目「${project.name.trim() || "新建项目"}」？`,
              description: `${allProjectTasks.length} 个任务将保留并回到未归类（收件箱），可撤销恢复。`,
              confirmLabel: "删除项目",
              cancelLabel: "取消",
              danger: true,
              onConfirm: () => {
                void deleteProject(project.id)
              },
            })
          }
        />
        <EntityTagPicker
          kind="project"
          entity={project}
          open={tagPickerOpen}
          onOpenChange={setTagPickerOpen}
          trigger={<span aria-hidden="true" className="hidden" />}
        />
      </header>

      {/* 截图顺序（主人裁定 2026-12-31）：标题 → 备注 → 标签筛选条 → 任务列表 */}
      <Textarea
        ref={memoRef}
        aria-label="项目备注"
        placeholder="备注"
        rows={1}
        value={project.notes}
        onChange={(event) => updateProject(project.id, { notes: event.target.value })}
        className="mb-9 mt-2 min-h-0 resize-none overflow-hidden border-0 bg-transparent p-0 text-[16px] font-normal leading-6 text-muted outline-none placeholder:text-hint focus-visible:border-0 focus-visible:ring-0 md:mb-6 md:mt-[7px] md:text-[14px] md:leading-[22px]"
      />

      <TagFilterRow tags={filterTags} value={filterTagId} onChange={setFilterTagId} />

      {ungrouped.length > 0 && (
        <TaskList
          tasks={ungrouped}
          view={view}
          groupKey={`project:${project.id}`}
          dragDisabled={filterTagId !== null}
          showPlanDate
        />
      )}

      {headingGroups.map((group, index) => (
        <section
          key={group.heading.id}
          className={cn(index === 0 && ungrouped.length === 0 ? "mt-0" : "mt-8")}
        >
          {/* Things 3 截图（主人裁定 2026-12-31）：蓝色强调标题 + 右侧常显 ⋯ 菜单 */}
          {renamingHeadingId === group.heading.id ? (
            <input
              autoFocus
              aria-label="分组名称"
              defaultValue={group.heading.name}
              className="mb-1.5 w-full max-w-[320px] rounded-md border border-line bg-transparent px-1 py-0.5 text-[18px] font-semibold leading-[26px] text-accent outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:text-[16px] md:leading-6"
              onBlur={(event) => {
                void updateHeading(group.heading.id, event.target.value)
                setRenamingHeadingId(null)
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return
                if (event.key === "Enter") {
                  event.preventDefault()
                  void updateHeading(group.heading.id, event.currentTarget.value)
                  setRenamingHeadingId(null)
                }
                if (event.key === "Escape") setRenamingHeadingId(null)
              }}
            />
          ) : (
            <div className="group/heading flex items-baseline justify-between">
              <h2 className="mb-1.5 text-[18px] font-semibold leading-[26px] text-accent md:text-[16px] md:leading-6">
                {group.heading.name}
              </h2>
              <HeadingMenu
                onNewTask={() => createTask({ headingId: group.heading.id })}
                onRename={() => setRenamingHeadingId(group.heading.id)}
                onDelete={() =>
                  requestConfirm({
                    title: `删除分组「${group.heading.name}」？`,
                    description: `分组内的任务保留在项目中，可撤销恢复。`,
                    confirmLabel: "删除分组",
                    cancelLabel: "取消",
                    danger: true,
                    onConfirm: () => {
                      void deleteHeading(group.heading.id)
                    },
                  })
                }
              />
            </div>
          )}
          {group.tasks.length > 0 ? (
            <TaskList
              tasks={group.tasks}
              view={view}
              groupKey={`heading:${group.heading.id}`}
              dragDisabled={filterTagId !== null}
              showPlanDate
              // A "+" dropped into a heading group creates the task inside that heading.
              newTaskOptions={{ headingId: group.heading.id }}
            />
          ) : (
            <NewTaskGhost
              label="新建待办事项"
              onClick={() => createTask({ headingId: group.heading.id })}
            />
          )}
        </section>
      ))}

      {!editingId && ungroupedBase.length === 0 && headingGroups.length === 0 && (
        <div className="mt-1 hidden md:block">
          <NewTaskGhost
            desktop
            label="新建待办事项"
            onClick={() => createTask()}
          />
        </div>
      )}

      {laterTasks.length > 0 && (
        <section className="mt-8">
          <button
            type="button"
            aria-expanded={laterOpen}
            data-testid="later-toggle"
            onClick={() => setLaterOpen((open) => !open)}
            className="mb-2 flex min-h-11 w-full items-center gap-1.5 border-b border-line pb-2 text-left text-[15px] font-medium text-muted outline-none hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-6 md:text-[13px]"
          >
            <ChevronRight
              className={cn("size-4 transition-transform", laterOpen && "rotate-90")}
              strokeWidth={1.8}
            />
            <span>{laterOpen ? "隐藏稍后项" : `稍后项 (${laterTasks.length})`}</span>
          </button>
          {laterOpen && (
            <div className="flex flex-col">
              {laterTasks.map((task) => (
                <div key={task.id} className="opacity-80">
                  <TaskRow task={task} view={view} dim forcePlanBadge />
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  )
}
