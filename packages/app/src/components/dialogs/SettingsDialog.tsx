import { useState } from "react"
import { Bell, Download, Info, Keyboard, Moon, RotateCcw, Sun, Upload } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@todo-things/ui"
import { Button } from "@todo-things/ui"
import { mobileSheetClass } from "@/components/dialogs/sheet"
import { cn } from "@todo-things/ui"
import { useAppStore, usePlatform } from "@/store"

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "N", action: "新建任务" },
  { keys: "⌘K / ⌘F", action: "打开搜索" },
  { keys: "⌘A", action: "全选当前列表" },
  { keys: "⌘ 点击 / Shift 点击", action: "多选 / 连选" },
  { keys: "↑ / ↓", action: "在列表中移动选择" },
  { keys: "Enter", action: "展开编辑" },
  { keys: "Space", action: "切换完成" },
  { keys: "⌘C / ⌘V", action: "复制 / 粘贴任务" },
  { keys: "Delete", action: "移到废纸篓" },
  { keys: "⌘Z", action: "撤销" },
  { keys: "Esc", action: "关闭浮层 / 清空选择" },
]

const SECTION_LABEL = "px-1 pb-1 pt-3 text-[12px] font-medium uppercase tracking-wide text-hint first:pt-1"
const ROW_CLASS = "flex min-h-11 items-center justify-between gap-2 rounded-md px-2 md:min-h-9"

/** Settings dialog (phase 3): theme, sidebar sections, notifications, data, shortcuts. */
export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const uiPrefs = useAppStore((state) => state.uiPrefs)
  const setUiPrefs = useAppStore((state) => state.setUiPrefs)
  const exportBackup = useAppStore((state) => state.exportBackup)
  const importBackup = useAppStore((state) => state.importBackup)
  const confirmResetSample = useAppStore((state) => state.confirmResetSample)

  const buttonClass =
    "inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-[13px] text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("w-[min(420px,calc(100vw-32px))] gap-0 overflow-y-auto", mobileSheetClass)}>
        <DialogHeader className="pr-8">
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>外观、通知与数据</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col px-1 pb-2">
          <div className={SECTION_LABEL}>外观</div>
          <div className={ROW_CLASS}>
            <span className="text-[14px]">主题</span>
            <div className="flex gap-1">
              <Button
                type="button"
                size="sm"
                variant={theme === "light" ? "default" : "outline"}
                aria-pressed={theme === "light"}
                className="h-8 gap-1"
                onClick={() => setTheme("light")}
              >
                <Sun className="size-3.5" strokeWidth={1.8} />
                浅色
              </Button>
              <Button
                type="button"
                size="sm"
                variant={theme === "dark" ? "default" : "outline"}
                aria-pressed={theme === "dark"}
                className="h-8 gap-1"
                onClick={() => setTheme("dark")}
              >
                <Moon className="size-3.5" strokeWidth={1.8} />
                深色
              </Button>
            </div>
          </div>
          <div className="text-[12px] leading-4 text-hint">
            当前提供浅色/深色两态；跟随系统尚未支持。
          </div>

          <div className={SECTION_LABEL}>侧栏</div>
          <label className={cn(ROW_CLASS, "cursor-pointer")}>
            <span className="text-[14px]">显示领域</span>
            <input
              type="checkbox"
              aria-label="侧栏显示领域"
              checked={uiPrefs.showAreas}
              onChange={(event) => setUiPrefs({ showAreas: event.target.checked })}
              className="size-4 accent-[var(--accent)]"
            />
          </label>
          <label className={cn(ROW_CLASS, "cursor-pointer")}>
            <span className="text-[14px]">显示标签</span>
            <input
              type="checkbox"
              aria-label="侧栏显示标签"
              checked={uiPrefs.showTags}
              onChange={(event) => setUiPrefs({ showTags: event.target.checked })}
              className="size-4 accent-[var(--accent)]"
            />
          </label>

          <div className={SECTION_LABEL}>通知</div>
          <NotificationRow />
          <div className="text-[12px] leading-4 text-hint">
            提醒仅在应用运行期间送达；错过打开时补发一次。
          </div>

          <div className={SECTION_LABEL}>数据</div>
          <div className="flex flex-wrap gap-1.5 px-1 pb-1">
            <button type="button" className={buttonClass} onClick={() => void exportBackup()}>
              <Download className="size-4" strokeWidth={1.8} />
              导出备份
            </button>
            <button type="button" className={buttonClass} onClick={() => void importBackup()}>
              <Upload className="size-4" strokeWidth={1.8} />
              导入备份…
            </button>
            <button type="button" className={buttonClass} onClick={confirmResetSample}>
              <RotateCcw className="size-4" strokeWidth={1.8} />
              重置示例数据…
            </button>
          </div>

          <div className={SECTION_LABEL}>
            <Keyboard className="mr-1 inline size-3.5 align-[-2px]" strokeWidth={1.8} />
            键盘快捷键
          </div>
          <dl className="flex flex-col gap-0.5 px-1">
            {SHORTCUTS.map((shortcut) => (
              <div key={shortcut.keys} className="flex items-baseline justify-between gap-2 text-[13px]">
                <dt className="rounded bg-hover px-1.5 py-0.5 font-mono text-[12px] text-ink">{shortcut.keys}</dt>
                <dd className="text-muted">{shortcut.action}</dd>
              </div>
            ))}
          </dl>

          <div className={SECTION_LABEL}>
            <Info className="mr-1 inline size-3.5 align-[-2px]" strokeWidth={1.8} />
            关于
          </div>
          <div className="px-1 text-[13px] leading-5 text-muted">
            Things 3 风格任务管理 · 本地优先 · 数据存于本机
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function NotificationRow() {
  const platform = usePlatform()
  const scheduler = platform.reminders
  const permissionState = scheduler?.permission() ?? "unsupported"
  const [permission, setPermission] = useState(permissionState)

  const request = async () => {
    if (!scheduler) return
    const result = await scheduler.requestPermission()
    setPermission(result)
  }

  const text =
    permission === "granted"
      ? "已允许通知"
      : permission === "denied"
        ? "通知已拒绝（任务不受影响）"
        : permission === "prompt"
          ? "未请求通知权限"
          : "当前环境不支持通知"

  return (
    <div className={ROW_CLASS}>
      <span className="inline-flex items-center gap-1.5 text-[14px]">
        <Bell className="size-4 text-muted" strokeWidth={1.8} />
        {text}
      </span>
      {(permission === "prompt" || permission === "denied") && (
        <button type="button" className={cn("inline-flex min-h-9 items-center rounded-md border border-line px-2.5 text-[13px] text-ink")} onClick={() => void request()}>
          请求权限
        </button>
      )}
    </div>
  )
}

