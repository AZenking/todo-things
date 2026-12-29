import { Moon, Plus, Settings, Sun, Trash2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@todo-things/ui"
import { Tooltip, TooltipContent, TooltipTrigger } from "@todo-things/ui"
import { NavIcon, ProgressRing, type NavIconName } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { cn } from "@todo-things/ui"
import { isInboxTask, projectProgress } from "@todo-things/core"
import { useAppStore, usePlatform } from "@/store"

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
  const theme = useAppStore((state) => state.theme)
  const navigate = useAppStore((state) => state.navigate)
  const toggleTheme = useAppStore((state) => state.toggleTheme)
  const createProject = useAppStore((state) => state.createProject)
  const confirmResetSample = useAppStore((state) => state.confirmResetSample)
  const platform = usePlatform()

  const inboxCount = tasks.filter(isInboxTask).length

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
          {projects.map((project) => {
            const active = view.type === "project" && view.projectId === project.id
            const progress = projectProgress(tasks, project.id)
            const name = project.name.trim()
            return (
              <button
                key={project.id}
                type="button"
                data-project-id={project.id}
                aria-current={active ? "page" : undefined}
                title={name || "新建项目"}
                className={cn(itemClass(active), "font-normal")}
                onClick={() => go({ type: "project", projectId: project.id })}
              >
                <ProgressRing
                  done={progress.done}
                  total={progress.total}
                  size={16}
                  className="text-accent md:size-4"
                />
                <span className={cn("truncate", !name && "text-hint")}>{name || "新建项目"}</span>
              </button>
            )
          })}
        </div>
      </nav>

      <div className="flex shrink-0 items-center border-t border-line px-[13px] pb-[calc(4px+env(safe-area-inset-bottom))] pt-1 text-muted md:h-[41px] md:pb-0 md:pt-0">
        <button
          type="button"
          className="inline-flex h-11 items-center gap-1.5 rounded-md px-1 text-[13px] leading-5 text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:h-8"
          onClick={() => {
            void createProject().then((id) => {
              if (id) onNavigate?.()
            })
          }}
        >
          <Plus className="size-4" strokeWidth={1.8} />
          <span>新建列表</span>
        </button>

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
