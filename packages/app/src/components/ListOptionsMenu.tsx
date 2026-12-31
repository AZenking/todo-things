import {
  CircleCheck,
  Copy,
  Download,
  Ellipsis,
  ListPlus,
  Moon,
  Palette,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  Upload,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@todo-things/ui"
import { cn } from "@todo-things/ui"
import { useAppStore, usePlatform } from "@/store"

export function ListOptionsMenu({
  onNewHeading,
  onDeleteArea,
  onDeleteProject,
  onCompleteProject,
  onDuplicateProject,
  onManageTags,
  variant = "page",
}: {
  onNewHeading?: () => void
  /** Present on area pages: confirm-then-delete flow for the current area. */
  onDeleteArea?: () => void
  /** Present on project pages: confirm-then-delete flow for the current project. */
  onDeleteProject?: () => void
  /** 项目完成/重新打开（GAP-08, 主人裁定 2026-12-31）。 */
  onCompleteProject?: () => void
  onDuplicateProject?: () => void
  /** Present on area pages: opens the container tag picker. */
  onManageTags?: () => void
  /**
   * "nav" hides the trigger on the desktop shell (native menu bar owns those actions,
   * matching Things 3); "page" (project/area/tag/trash) always shows.
   */
  variant?: "nav" | "page"
}) {
  const platform = usePlatform()
  if (variant === "nav" && platform.isDesktop) return null
  const completed = useAppStore((state) => {
    const view = state.view
    if (view.type !== "project") return false
    return !!state.projects.find((project) => project.id === view.projectId)?.completedAt
  })
  const theme = useAppStore((state) => state.theme)
  const toggleTheme = useAppStore((state) => state.toggleTheme)
  const navigate = useAppStore((state) => state.navigate)
  const openSearch = useAppStore((state) => state.openSearch)
  const confirmResetSample = useAppStore((state) => state.confirmResetSample)
  const exportBackup = useAppStore((state) => state.exportBackup)
  const importBackup = useAppStore((state) => state.importBackup)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="列表选项"
          className="inline-flex size-11 items-center justify-center rounded-md text-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:size-8"
        >
          <Ellipsis className="size-5 md:size-[19px]" strokeWidth={1.9} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[184px]">
        {onNewHeading && (
          <DropdownMenuItem onSelect={onNewHeading}>
            <ListPlus />
            新建分组…
          </DropdownMenuItem>
        )}
        {onManageTags && (
          <DropdownMenuItem onSelect={onManageTags}>
            <Palette />
            编辑标签…
          </DropdownMenuItem>
        )}
        {onCompleteProject && (
          <DropdownMenuItem onSelect={onCompleteProject}>
            <CircleCheck />
            {completed ? "重新打开项目" : "完成项目"}
          </DropdownMenuItem>
        )}
        {onDuplicateProject && (
          <DropdownMenuItem onSelect={onDuplicateProject}>
            <Copy />
            复制项目
          </DropdownMenuItem>
        )}
        {onDeleteProject && (
          <DropdownMenuItem
            className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
            onSelect={onDeleteProject}
          >
            <Trash2 />
            删除项目…
          </DropdownMenuItem>
        )}
        {onDeleteArea && (
          <DropdownMenuItem
            className="text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger"
            onSelect={onDeleteArea}
          >
            <Trash2 />
            删除领域…
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={openSearch}>
          <Search />
          搜索任务
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={toggleTheme}>
          {theme === "dark" ? <Sun /> : <Moon />}
          {theme === "dark" ? "切换为浅色" : "切换为深色"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate({ type: "trash" })}>
          <Trash2 />
          打开废纸篓
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void exportBackup()}>
          <Download />
          导出备份…
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void importBackup()}>
          <Upload />
          导入备份…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className={cn(
            "text-danger data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger [&_svg]:text-danger",
          )}
          onSelect={confirmResetSample}
        >
          <RotateCcw />
          重置示例数据…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
