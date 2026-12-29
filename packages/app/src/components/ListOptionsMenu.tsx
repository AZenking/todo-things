import { Download, Ellipsis, ListPlus, Moon, RotateCcw, Search, Sun, Trash2, Upload } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@todo-things/ui"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

export function ListOptionsMenu({ onNewHeading }: { onNewHeading?: () => void }) {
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
