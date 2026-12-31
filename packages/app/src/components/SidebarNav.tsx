import { useState, type ReactNode } from "react"
import { useDroppable } from "@dnd-kit/core"
import { ChevronRight, Plus, Settings } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@todo-things/ui"
import { NavIcon, ProgressRing, TagDot, type NavIconName } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { areaProgress, isDeadlineActive, isInboxTask, isTodayTask, projectProgress } from "@todo-things/core"
import { useAppStore, useAppStoreApi, usePlatform } from "@/store"

/**
 * Drop zone for drag-and-drop from the task list (Things 3: a row dropped on a
 * sidebar destination moves/schedules/tags it). The wrapper only supplies the
 * dnd-kit ref and the drop highlight; row markup and clicks stay unchanged.
 */
function SidebarDropTarget({
  id,
  children,
}: {
  id: string
  children: ReactNode | ((isOver: boolean) => ReactNode)
}) {
  const { isOver, setNodeRef } = useDroppable({ id })
  return (
    <div ref={setNodeRef}>
      {typeof children === "function" ? children(isOver) : children}
    </div>
  )
}

const NAV_ITEMS: { view: View; label: string; icon: NavIconName }[] = [
  { view: { type: "today" }, label: "今天", icon: "today" },
  { view: { type: "upcoming" }, label: "计划", icon: "upcoming" },
  { view: { type: "anytime" }, label: "随时", icon: "anytime" },
  { view: { type: "someday" }, label: "某天", icon: "someday" },
]

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const view = useAppStore((state) => state.view)
  const tasks = useAppStore((state) => state.tasks)
  const today = useAppStore((state) => state.today)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  const navigate = useAppStore((state) => state.navigate)
  const createProject = useAppStore((state) => state.createProject)
  const createArea = useAppStore((state) => state.createArea)
  const openSettings = useAppStore((state) => state.openSettings)
  const uiPrefs = useAppStore((state) => state.uiPrefs)
  const platform = usePlatform()
  const storeApi = useAppStoreApi()

  // Collapsed areas stay a local preference; Things 3 keeps the same session behavior.
  const [collapsedAreas, setCollapsedAreas] = useState<Record<string, boolean>>({})

  const inboxCount = tasks.filter(isInboxTask).length
  // Things 3 has no persistent "新建项目" placeholder row: hide unnamed seed/demo
  // projects in the sidebar; creation stays in the 新建列表 menu.
  const namedProjects = (list: typeof projects) =>
    list.filter((project) => project.name.trim().length > 0 && !project.completedAt)
  const standaloneProjects = namedProjects(projects.filter((project) => !project.areaId))

  const go = (next: View) => {
    navigate(next)
    onNavigate?.()
  }

  // 今天 badge (实测 #3): red = 到期/逾期, gray = total today count.
  const todayTasks = tasks.filter((task) => isTodayTask(task, today))
  const todayDangerCount = todayTasks.filter((task) => isDeadlineActive(task, today)).length
  // 废纸篓 appears in the sidebar only while it is non-empty (Things 3 实测 #4).
  const trashCount = tasks.reduce((n, task) => (task.status === "deleted" ? n + 1 : n), 0)

  const itemClass = (active: boolean) =>
    cn(
      "flex h-11 w-full min-w-0 items-center gap-1.5 rounded-lg px-2 text-left text-[17px] leading-6 text-ink outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:h-7 md:px-2 md:text-[14px] md:leading-5",
      active ? "bg-selected" : "hover:bg-line",
    )
  // A row lights up while a dragged task hovers it (Things 3 drop feedback).
  const dropClass = (isOver: boolean | undefined) =>
    isOver ? "bg-selected outline-2 -outline-offset-2 outline-accent" : undefined

  const renderNavItem = (
    key: string,
    label: string,
    icon: NavIconName,
    active: boolean,
    onClick: () => void,
    count?: number,
    isOver?: boolean,
    dangerCount?: number,
  ) => (
    <button
      key={key}
      type="button"
      data-view={key}
      aria-current={active ? "page" : undefined}
      className={cn(itemClass(active), "font-semibold", dropClass(isOver))}
      onClick={onClick}
    >
      <NavIcon name={icon} size={18} className="md:size-4" />
      <span className="truncate">{label}</span>
      <span className="ml-auto flex items-center gap-1.5 pr-1 text-[13px] leading-5 tabular-nums">
        {/* 今天 badge mirrors Things 3: red = 到期/逾期 deadlines, gray = day total. */}
        {dangerCount !== undefined && dangerCount > 0 && (
          <span className="font-semibold text-danger">{dangerCount}</span>
        )}
        {count !== undefined && count > 0 && (
          <span className="text-muted opacity-70">{count}</span>
        )}
      </span>
    </button>
  )

  const renderProjectRow = (projectId: string, name: string, active: boolean, indented: boolean, isOver?: boolean) => {
    const progress = projectProgress(tasks, projectId)
    return (
      <button
        key={projectId}
        type="button"
        data-project-id={projectId}
        aria-current={active ? "page" : undefined}
        title={name || "新建项目"}
        className={cn(itemClass(active), "font-normal", indented && "pl-[26px] md:pl-[22px]", dropClass(isOver))}
        onClick={() => go({ type: "project", projectId })}
      >
        <ProgressRing done={progress.done} total={progress.total} size={16} className="text-accent md:size-4" />
        <span className={cn("truncate", !name && "text-hint")}>{name || "新建项目"}</span>
      </button>
    )
  }

  const renderAreaRow = (areaId: string, name: string, active: boolean, collapsed: boolean, isOver?: boolean) => {
    const progress = areaProgress(tasks, areaId, projects)
    const childCount = projects.filter((project) => project.areaId === areaId).length
    return (
      <div key={areaId}>
        <div
          className={cn(itemClass(active), "group/area font-normal", name ? undefined : "text-hint", dropClass(isOver))}
        >
          <button
            type="button"
            data-area-id={areaId}
            aria-current={active ? "page" : undefined}
            aria-expanded={!collapsed}
            title={name || "新建领域"}
            className="flex min-w-0 flex-1 items-center gap-1.5 outline-none"
            onClick={() => go({ type: "area", areaId })}
          >
            <NavIcon name="area" size={18} className="md:size-4" />
            <span className="truncate">{name || "新建领域"}</span>
            {childCount > 0 && (
              <span className="pr-1 text-[13px] leading-5 tabular-nums text-muted opacity-0 transition-opacity group-hover/area:opacity-70 md:opacity-70">
                {childCount}
              </span>
            )}
          </button>
          <ProgressRing done={progress.done} total={progress.total} size={16} className="text-accent md:size-4" />
          <button
            type="button"
            aria-label={collapsed ? `展开领域 ${name || "新建领域"}` : `折叠领域 ${name || "新建领域"}`}
            className="-mr-1 ml-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted outline-none hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-6"
            onClick={() => setCollapsedAreas((state) => ({ ...state, [areaId]: !collapsed }))}
          >
            <ChevronRight
              className={cn("size-4 transition-transform", !collapsed && "rotate-90")}
              strokeWidth={1.8}
            />
          </button>
        </div>
        {!collapsed && (
          <div>
            {namedProjects(projects.filter((project) => project.areaId === areaId)).map((project) => (
              <SidebarDropTarget key={`drop-${project.id}`} id={`sidebar:project:${project.id}`}>
                {(isOver) =>
                  renderProjectRow(
                    project.id,
                    project.name.trim(),
                    view.type === "project" && view.projectId === project.id,
                    true,
                    isOver,
                  )
                }
              </SidebarDropTarget>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Phase 3: the gear opens the full settings dialog (theme/sections/notifications/data/shortcuts).
  const settingsMenu = (
    <button
      type="button"
      aria-label="设置"
      title="设置"
      data-testid="settings-button"
      onClick={() => openSettings()}
      className="inline-flex size-11 items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-8"
    >
      <Settings className="size-[15px]" strokeWidth={1.8} />
    </button>
  )

  const newListMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="new-list-menu"
          className="inline-flex h-11 items-center gap-1.5 rounded-md px-1 text-[13px] leading-5 text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:h-8"
        >
          <Plus className="size-4" strokeWidth={1.8} />
          <span>新建列表</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="min-w-[148px]">
        <DropdownMenuItem
          onSelect={() => {
            void createProject().then((id) => {
              if (id) onNavigate?.()
            })
          }}
        >
          <Plus />
          新建项目
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            void createArea().then((id) => {
              if (id) onNavigate?.()
            })
          }}
        >
          <NavIcon name="area" size={16} className="[&_rect]:fill-current" />
          新建领域
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            onNavigate?.()
            storeApi.getState().openTagManager()
          }}
        >
          <TagDot />
          管理标签…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      {platform.isDesktop && (
        // macOS overlay titlebar: reserve the traffic-light strip (web draws its own).
        <div className="h-[44px] shrink-0" aria-hidden="true" />
      )}
      <div className="flex h-full min-h-0 flex-1 flex-col bg-sidebar">
      {!platform.isDesktop && (
        <div
          className="hidden h-[60px] shrink-0 items-start gap-[9px] pl-[19px] pt-[19px] md:flex"
          aria-hidden="true"
        >
          <span className="size-[14px] rounded-full border border-[#f34f45] bg-gradient-to-b from-[#ff6058] to-[#ff9088]" />
          <span className="size-[14px] rounded-full border border-[#f1a31e] bg-gradient-to-b from-[#ffb82f] to-[#ffdb4c]" />
          <span className="size-[14px] rounded-full border border-[#51b927] bg-gradient-to-b from-[#51cc2a] to-[#9ce46f]" />
        </div>
      )}

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-2 pt-2 md:px-[13px] md:pb-3 md:pt-0">
        <div className="mb-4">
          {renderNavItem(
            "inbox",
            "收件箱",
            "inbox",
            view.type === "inbox",
            () => go({ type: "inbox" }),
            inboxCount,
          )}
        </div>

        <div className="mb-4 flex flex-col">
          {NAV_ITEMS.map((item) => {
            // 今天/随时/某天 accept dropped tasks (schedule); 计划 has no drop meaning.
            if (item.view.type === "upcoming") {
              return renderNavItem(
                item.view.type,
                item.label,
                item.icon,
                view.type === item.view.type,
                () => go(item.view),
              )
            }
            return (
              <SidebarDropTarget key={`drop-${item.view.type}`} id={`sidebar:view:${item.view.type}`}>
                {(isOver) =>
                  renderNavItem(
                    item.view.type,
                    item.label,
                    item.icon,
                    view.type === item.view.type,
                    () => go(item.view),
                    undefined,
                    isOver,
                    item.view.type === "today" ? todayDangerCount : undefined,
                  )
                }
              </SidebarDropTarget>
            )
          })}
        </div>

        <div className="mb-4">
          {renderNavItem("logbook", "日志簿", "logbook", view.type === "logbook", () =>
            go({ type: "logbook" }),
          )}
          {trashCount > 0 &&
            renderNavItem("trash", "废纸篓", "trash", view.type === "trash", () =>
              go({ type: "trash" }),
            )}
        </div>

        <div className="flex flex-col">
          {uiPrefs.showAreas &&
            areas.map((area) => (
              <SidebarDropTarget key={`drop-${area.id}`} id={`sidebar:area:${area.id}`}>
                {(isOver) =>
                  renderAreaRow(
                    area.id,
                    area.name.trim(),
                    view.type === "area" && view.areaId === area.id,
                    collapsedAreas[area.id] ?? false,
                    isOver,
                  )
                }
              </SidebarDropTarget>
            ))}
          {standaloneProjects.map((project) => (
            <SidebarDropTarget key={`drop-${project.id}`} id={`sidebar:project:${project.id}`}>
              {(isOver) =>
                renderProjectRow(
                  project.id,
                  project.name.trim(),
                  view.type === "project" && view.projectId === project.id,
                  false,
                  isOver,
                )
              }
            </SidebarDropTarget>
          ))}
        </div>

        {uiPrefs.showTags && tags.length > 0 && (
          <div className="mt-4 flex flex-col" data-testid="sidebar-tags">
            <div className="mb-1 px-2 text-[12px] font-semibold uppercase tracking-wide text-hint">
              标签
            </div>
            {tags.map((tag) => {
              const active = view.type === "tag" && view.tagId === tag.id
              return (
                <SidebarDropTarget key={`drop-${tag.id}`} id={`sidebar:tag:${tag.id}`}>
                  {(isOver) => (
                    <button
                      key={tag.id}
                      type="button"
                      data-tag-id={tag.id}
                      aria-current={active ? "page" : undefined}
                      title={tag.name}
                      className={cn(itemClass(active), "font-normal", dropClass(isOver))}
                      onClick={() => go({ type: "tag", tagId: tag.id })}
                    >
                      <TagDot color={tag.color} />
                      <span className="truncate">{tag.name}</span>
                    </button>
                  )}
                </SidebarDropTarget>
              )
            })}
          </div>
        )}
      </nav>

      <div className="flex shrink-0 items-center border-t border-line px-[13px] pb-[calc(4px+env(safe-area-inset-bottom))] pt-1 text-muted md:h-[41px] md:pb-0 md:pt-0">
        {newListMenu}

        <div className="ml-auto flex items-center gap-0.5">
          {settingsMenu}
        </div>
      </div>
    </div>
  </>
  )
}