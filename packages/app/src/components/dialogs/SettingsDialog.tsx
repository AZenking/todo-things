import { useEffect, useState } from "react"
import { Bell, Download, Info, Keyboard, Link2, MonitorCog, Moon, RotateCcw, Sparkles, Sun, Upload } from "lucide-react"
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
import { RemindersImportRow } from "@/components/dialogs/RemindersImportDialog"

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "N", action: "新建任务" },
  { keys: "⌘⇧Space", action: "快速入口（桌面，可配置）" },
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
const BUTTON_CLASS =
  "inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-[13px] text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

/**
 * Settings dialog (phases 3+5): theme, sidebar, calendar/reminders, notifications, data.
 * Desktop-only content is gated two ways: by platform capability when the feature cannot
 * exist on the Web (system calendar and the URL scheme — hidden on desktop browsers too;
 * the 提醒事项 section stays with its "desktop only" note, 主人裁定 2027-01-01), and by
 * width when the content is merely unusable on a phone (keyboard shortcuts, the Quick
 * Entry shortcut row: hidden below `md`, kept on iPad and desktop).
 */
export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const platform = usePlatform()
  const calendarSupported = platform.kind === "desktop" && !!platform.listCalendarEvents
  const themePreference = useAppStore((state) => state.themePreference)
  const setThemePreference = useAppStore((state) => state.setThemePreference)
  const uiPrefs = useAppStore((state) => state.uiPrefs)
  const setUiPrefs = useAppStore((state) => state.setUiPrefs)
  const exportBackup = useAppStore((state) => state.exportBackup)
  const importBackup = useAppStore((state) => state.importBackup)
  const confirmResetSample = useAppStore((state) => state.confirmResetSample)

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
                variant={themePreference === "light" ? "default" : "outline"}
                aria-pressed={themePreference === "light"}
                className="h-8 gap-1"
                onClick={() => setThemePreference("light")}
              >
                <Sun className="size-3.5" strokeWidth={1.8} />
                浅色
              </Button>
              <Button
                type="button"
                size="sm"
                variant={themePreference === "dark" ? "default" : "outline"}
                aria-pressed={themePreference === "dark"}
                className="h-8 gap-1"
                onClick={() => setThemePreference("dark")}
              >
                <Moon className="size-3.5" strokeWidth={1.8} />
                深色
              </Button>
              <Button
                type="button"
                size="sm"
                variant={themePreference === "system" ? "default" : "outline"}
                aria-pressed={themePreference === "system"}
                className="h-8 gap-1"
                onClick={() => setThemePreference("system")}
              >
                <MonitorCog className="size-3.5" strokeWidth={1.8} />
                跟随系统
              </Button>
            </div>
          </div>
          <div className="text-[12px] leading-4 text-hint">
            「跟随系统」实时随系统深浅色切换。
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

          {calendarSupported && (
            <>
              <label className={cn(ROW_CLASS, "cursor-pointer")}>
                <span className="text-[14px]">显示系统日历事件</span>
                <input
                  type="checkbox"
                  aria-label="显示系统日历事件"
                  checked={uiPrefs.showCalendarEvents}
                  onChange={(event) => setUiPrefs({ showCalendarEvents: event.target.checked })}
                  className="size-4 accent-[var(--accent)]"
                />
              </label>
              <div className="text-[12px] leading-4 text-hint">
                在今天/计划视图只读展示系统日历事件（不参与任务计数）。
              </div>
            </>
          )}

          <div className="hidden md:block">
            <QuickEntryRow />
          </div>

          <div className={SECTION_LABEL}>提醒事项</div>
          <RemindersImportRow />

          <div className={SECTION_LABEL}>通知</div>
          <NotificationRow />
          <div className="text-[12px] leading-4 text-hint">
            提醒仅在应用运行期间送达；错过打开时补发一次。
          </div>

          <div className={SECTION_LABEL}>数据</div>
          <div className="flex flex-wrap gap-1.5 px-1 pb-1">
            <button type="button" className={BUTTON_CLASS} onClick={() => void exportBackup()}>
              <Download className="size-4" strokeWidth={1.8} />
              导出备份
            </button>
            <button type="button" className={BUTTON_CLASS} onClick={() => void importBackup()}>
              <Upload className="size-4" strokeWidth={1.8} />
              导入备份…
            </button>
            <button type="button" className={BUTTON_CLASS} onClick={confirmResetSample}>
              <RotateCcw className="size-4" strokeWidth={1.8} />
              重置示例数据…
            </button>
          </div>

          <div className="hidden md:block">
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
          </div>

          {platform.kind === "desktop" && (
            <>
              <div className={SECTION_LABEL}>
                <Link2 className="mr-1 inline size-3.5 align-[-2px]" strokeWidth={1.8} />
                URL scheme（桌面）
              </div>
              <div className="px-1 text-[13px] leading-5 text-muted">
                从其他应用调用：<code className="rounded bg-hover px-1 py-0.5 text-[12px]">todo-things://add?title=标题&notes=备注</code>
                {" "}写入收件箱；<code className="rounded bg-hover px-1 py-0.5 text-[12px]">todo-things://show?view=today</code>
                {" "}切换视图（today/inbox/upcoming/anytime/someday/logbook）。仅支持 http(s) 语义的安全参数解析，未知参数会被忽略。
              </div>
            </>
          )}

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

/** Quick Entry shortcut row (desktop only): shows the binding, allows change/disable. */
function QuickEntryRow() {
  const platform = usePlatform()
  const desktop = platform.kind === "desktop"
  const [shortcut, setShortcut] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)

  useEffect(() => {
    if (!desktop || !platform.getQuickEntryShortcut) return
    void platform
      .getQuickEntryShortcut()
      .then(setShortcut)
      .catch(() => setShortcut(""))
  }, [desktop, platform])

  if (!desktop) {
    return (
      <div className="text-[12px] leading-4 text-hint">
        快速入口为桌面功能，Web/PWA 不提供。
      </div>
    )
  }

  const change = async (value: string) => {
    setError(null)
    try {
      const applied = await platform.setQuickEntryShortcut?.(value)
      setShortcut(applied ?? value)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "快捷键设置失败，已保留原设置")
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className={ROW_CLASS}>
        <span className="inline-flex items-center gap-1.5 text-[14px]">
          <Sparkles className="size-4 text-muted" strokeWidth={1.8} />
          快速入口全局快捷键
        </span>
        {recording ? (
          <input
            autoFocus
            aria-label="按下新的快捷键组合"
            placeholder="按下组合键…"
            className="w-[180px] rounded-md border border-line px-2 py-1 text-[13px] outline-none focus-visible:outline-2 focus-visible:outline-accent"
            onKeyDown={(event) => {
              event.preventDefault()
              const parts: string[] = []
              if (event.metaKey) parts.push("CmdOrCtrl")
              if (event.ctrlKey && !event.metaKey) parts.push("Ctrl")
              if (event.altKey) parts.push("Alt")
              if (event.shiftKey) parts.push("Shift")
              const key = event.key.length === 1 ? event.key.toUpperCase() : event.key
              if (event.key !== "Escape") {
                if (parts.length > 0 && key !== "SHIFT" && key !== "CONTROL" && key !== "ALT" && key !== "META") {
                  void change([...parts, key].join("+"))
                }
                setRecording(false)
              } else {
                setRecording(false)
              }
            }}
            onBlur={() => setRecording(false)}
          />
        ) : (
          <button
            type="button"
            className={BUTTON_CLASS}
            onClick={() => setRecording(true)}
          >
            {shortcut === "" ? "已禁用" : (shortcut ?? "…")}
          </button>
        )}
      </div>
      <div className="flex gap-1.5 px-1 pb-1">
        <button type="button" className={BUTTON_CLASS} onClick={() => setRecording(true)}>
          修改
        </button>
        <button type="button" className={BUTTON_CLASS} onClick={() => void change("")}>
          禁用
        </button>
        <button type="button" className={BUTTON_CLASS} onClick={() => void change("CmdOrCtrl+Shift+Space")}>
          恢复默认
        </button>
      </div>
      {error && (
        <div role="alert" className="text-[13px] leading-5 text-danger">
          {error}
        </div>
      )}
      <div className="text-[12px] leading-4 text-hint">
        从任何应用唤起快速入口小窗：标题 + 备注 + 今天/今晚，⌘↩ 保存到收件箱，Esc 关闭。
      </div>
    </div>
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

