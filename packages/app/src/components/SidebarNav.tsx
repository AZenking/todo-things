import { useState } from "react"
import { ChevronRight, Moon, Plus, Settings, Sun, Trash2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@todo-things/ui"
import { Tooltip, TooltipContent, TooltipTrigger } from "@todo-things/ui"
import { NavIcon, ProgressRing, TagDot, type NavIconName } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { areaProgress, isInboxTask, projectProgress } from "@todo-things/core"
import { useAppStore, useAppStoreApi, usePlatform } from "@/store"

const NAV_ITEMS: { view: View; label: string; icon: NavIconName }[] = [
  { view: { type: "today" }, label: "今天", icon: "today" },
  { view: { type: "upcoming" }, label: "计划", icon: "upcoming" },
  { view: { type: "anytime" }, label: "随时", icon: "anytime" },
  { view: { type: "someday" }, label: "某天", icon: "someday" },
]

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const view = useAppStore((state) => state.view)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const tags = useAppStore((state) => state.tags)
  const theme = useAppStore((state) => state.theme)
  const navigate = useAppStore((state) => state.navigate)
  const toggleTheme = useAppStore((state) => state.toggleTheme)
  const createProject = useAppStore((state) => state.createProject)
  const createArea = useAppStore((state) => state.createArea)
  const confirmResetSample = useAppStore((state) => state.confirmResetSample)
  const platform = usePlatform()
  const storeApi = useAppStoreApi()

  // Collapsed areas stay a local preference; Things 3 keeps the same session behavior.
  const [collapsedAreas, setCollapsedAreas] = useState<Record<string, boolean>>({})

  const inboxCount = tasks.filter(isInboxTask).length
  const standaloneProjects = projects.filter((project) => !project.areaId)

  const go = (next: View) => {
    navigate(next)
    onNavigate?.()
  }

  const itemClass = (active: boolean) =>
    cn(
      "flex h-11 w-full min-w-0 items-center gap-1.5 rounded-lg px-2 text-left text-[17px] leading-6 text-ink outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:h-6 md:px-[7px] md:text-[14px] md:leading-5",
      active ? "bg-selected" : "hover:bg-line",
    )

  const renderNavItem = (
    key: string,
    label: string,
    icon: NavIconName,
    active: boolean,
    onClick: () => void,
    count?: number,
  ) => (
    <button
      key={key}
      type="button"
      data-view={key}
      aria-current={active ? "page" : undefined}
      className={cn(itemClass(active), "font-semibold")}
      onClick={onClick}
    >
      <NavIcon name={icon} size={18} className="md:size-4" />
      <span className="truncate">{label}</span>
      {count !== undefined && count > 0 && (
        <span className="ml-auto pr-1 text-[13px] leading-5 tabular-nums text-muted opacity-70">
          {count}
        </span>
      )}
    </button>
  )

  const renderProjectRow = (projectId: string, name: string, active: boolean, indented: boolean) => {
    const progress = projectProgress(tasks, projectId)
    return (
      <button
        key={projectId}
        type="button"
        data-project-id={projectId}
        aria-current={active ? "page" : undefined}
        title={name || "新建项目"}
        className={cn(itemClass(active), "font-normal", indented && "pl-[26px] md:pl-[22px]")}
        onClick={() => go({ type: "project", projectId })}
      >
        <ProgressRing done={progress.done} total={progress.total} size={16} className="text-accent md:size-4" />
        <span className={cn("truncate", !name && "text-hint")}>{name || "新建项目"}</span>
      </button>
    )
  }

  const renderAreaRow = (areaId: string, name: string, active: boolean, collapsed: boolean) => {
    const progress = areaProgress(tasks, areaId, projects)
    const childCount = projects.filter((project) => project.areaId === areaId).length
    return (
      <div key={areaId}>
        <div
          className={cn(itemClass(active), "group/area font-normal", name ? undefined : "text-hint")}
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
            {projects
              .filter((project) => project.areaId === areaId)
              .map((project) =>
                renderProjectRow(
                  project.id,
                  project.name.trim(),
                  view.type === "project" && view.projectId === project.id,
                  true,
                ),
              )}
          </div>
        )}
      </div>
    )
  }

  const settingsMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="设置"
          title="设置"
          className="inline-flex size-11 items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-8"
        >
          <Settings className="size-[15px]" strokeWidth={1.8} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="min-w-[176px]">
        <DropdownMenuItem onSelect={() => go({ type: "trash" })}>
          <Trash2 />
          打开废纸篓
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={toggleTheme}>
          {theme === "dark" ? <Sun /> : <Moon />}
          {theme === "dark" ? "切换为浅色" : "切换为深色"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
          onSelect={confirmResetSample}
        >
          重置示例数据…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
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
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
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
          {NAV_ITEMS.map((item) =>
            renderNavItem(
              item.view.type,
              item.label,
              item.icon,
              view.type === item.view.type,
              () => go(item.view),
            ),
          )}
        </div>

        <div className="mb-4">
          {renderNavItem("logbook", "日志簿", "logbook", view.type === "logbook", () =>
            go({ type: "logbook" }),
          )}
        </div>

        <div className="flex flex-col">
          {areas.map((area) =>
            renderAreaRow(
              area.id,
              area.name.trim(),
              view.type === "area" && view.areaId === area.id,
              collapsedAreas[area.id] ?? false,
            ),
          )}
          {standaloneProjects.map((project) =>
            renderProjectRow(
              project.id,
              project.name.trim(),
              view.type === "project" && view.projectId === project.id,
              false,
            ),
          )}
        </div>

        {tags.length > 0 && (
          <div className="mt-4 flex flex-col" data-testid="sidebar-tags">
            <div className="mb-1 px-2 text-[12px] font-semibold uppercase tracking-wide text-hint">
              标签
            </div>
            {tags.map((tag) => {
              const active = view.type === "tag" && view.tagId === tag.id
              return (
                <button
                  key={tag.id}
                  type="button"
                  data-tag-id={tag.id}
                  aria-current={active ? "page" : undefined}
                  title={tag.name}
                  className={cn(itemClass(active), "font-normal")}
                  onClick={() => go({ type: "tag", tagId: tag.id })}
                >
                  <TagDot color={tag.color} />
                  <span className="truncate">{tag.name}</span>
                </button>
              )
            })}
          </div>
        )}
      </nav>

      <div className="flex shrink-0 items-center border-t border-line px-[13px] pb-[calc(4px+env(safe-area-inset-bottom))] pt-1 text-muted md:h-[41px] md:pb-0 md:pt-0">
        {newListMenu}

        <div className="ml-auto flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="切换主题"
                className="inline-flex size-11 items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-8"
                onClick={toggleTheme}
              >
                {theme === "dark" ? (
                  <Sun className="size-[15px]" strokeWidth={1.8} />
                ) : (
                  <Moon className="size-[15px]" strokeWidth={1.8} />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>切换主题</TooltipContent>
          </Tooltip>
          {settingsMenu}
        </div>
      </div>
    </div>
  )
}
