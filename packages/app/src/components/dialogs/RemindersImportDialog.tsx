import { useEffect, useState } from "react"
import { CalendarCheck, ListChecks } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@todo-things/ui"
import { Button } from "@todo-things/ui"
import { mobileSheetClass } from "@/components/dialogs/sheet"
import { cn } from "@todo-things/ui"
import { useAppStore, usePlatform } from "@/store"

const ROW_CLASS = "flex min-h-11 items-center justify-between gap-2 rounded-md px-2 md:min-h-9"
const BUTTON_CLASS =
  "inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-[13px] text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

function formatDue(dueDate: number | null, hasTime: boolean): string {
  if (dueDate === null) return "无日期"
  const date = new Date(dueDate)
  const day = `${date.getMonth() + 1}月${date.getDate()}日`
  if (!hasTime) return day
  return `${day} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
}

/**
 * 「导入提醒事项…（只读预览）」 row + dialog (phase 5). Reads INCOMPLETE system
 * reminders read-only, previews them, and imports the confirmed selection as Inbox
 * tasks (deduped by external id; the system list is never modified).
 */
export function RemindersImportRow() {
  const platform = usePlatform()
  const supported = platform.kind === "desktop" && !!platform.listReminders
  const [open, setOpen] = useState(false)
  const loadRemindersPreview = useAppStore((state) => state.loadRemindersPreview)

  useEffect(() => {
    if (open) void loadRemindersPreview()
  }, [open, loadRemindersPreview])

  if (!supported) {
    return (
      <div className="text-[12px] leading-4 text-hint">
        提醒事项导入为桌面功能（需要系统授权，只读）；Web/PWA 不提供。
      </div>
    )
  }

  const openDialog = () => {
    setOpen(true)
  }


  return (
    <>
      <div className={ROW_CLASS}>
        <span className="inline-flex items-center gap-1.5 text-[14px]">
          <CalendarCheck className="size-4 text-muted" strokeWidth={1.8} />
          导入提醒事项（只读预览）
        </span>
        <button type="button" className={BUTTON_CLASS} onClick={openDialog}>
          打开…
        </button>
      </div>
      <RemindersDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

function RemindersDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const remindersPreviewState = useAppStore((state) => state.remindersPreviewState)
  const loadRemindersPreview = useAppStore((state) => state.loadRemindersPreview)
  const importReminders = useAppStore((state) => state.importReminders)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [imported, setImported] = useState<number | null>(null)

  useEffect(() => {
    if (open) setSelected(new Set())
  }, [open])

  const preview = remindersPreviewState()

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const importSelected = () => {
    const count = importReminders([...selected])
    setImported(count)
    setSelected(new Set())
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("w-[min(440px,calc(100vw-32px))] gap-2", mobileSheetClass)}>
        <DialogHeader className="pr-8">
          <DialogTitle>导入提醒事项（只读）</DialogTitle>
          <DialogDescription>
            预览系统提醒事项的未完成项；确认后作为收件箱任务导入，系统数据不做任何修改。
          </DialogDescription>
        </DialogHeader>

        <div className="flex max-h-[46dvh] flex-col gap-1 overflow-y-auto" data-testid="reminders-preview">
          {preview.availability === "loading" && (
            <div className="px-2 py-3 text-[14px] text-muted">正在读取提醒事项…</div>
          )}
          {preview.availability === "unauthorized" && (
            <div className="px-2 py-3 text-[14px] text-muted">
              未获得提醒事项读取权限。请在系统设置 → 隐私与安全性 → 提醒事项中允许本应用后重试；任务功能不受影响。
            </div>
          )}
          {(preview.availability === "unsupported" || preview.availability === "error") && (
            <div className="px-2 py-3 text-[14px] text-muted">
              当前环境无法读取提醒事项（{preview.availability === "error" ? "读取失败" : "平台不支持"}）。
            </div>
          )}
          {preview.availability === "available" && preview.rows.length === 0 && (
            <div className="px-2 py-3 text-[14px] text-muted">
              没有可导入的未完成提醒事项（或此前已全部导入过）。
            </div>
          )}
          {preview.availability === "available" &&
            preview.rows.map((row) => (
              <label
                key={row.id}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-hover",
                  selected.has(row.id) && "bg-selected",
                )}
              >
                <input
                  type="checkbox"
                  aria-label={`导入提醒：${row.title}`}
                  checked={selected.has(row.id)}
                  onChange={() => toggle(row.id)}
                  className="size-4 accent-[var(--accent)]"
                />
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink">
                  {row.title.trim() || "未命名提醒"}
                </span>
                <span className="shrink-0 text-[12px] leading-4 text-hint tabular-nums">
                  {formatDue(row.dueDate, row.dueHasTime)}
                </span>
              </label>
            ))}
        </div>

        <DialogFooter>
          {imported !== null && imported > 0 && (
            <span className="mr-auto text-[13px] leading-5 text-accent">已导入 {imported} 条到收件箱</span>
          )}
          <Button type="button" variant="outline" onClick={() => void loadRemindersPreview()}>
            刷新
          </Button>
          <Button
            type="button"
            disabled={selected.size === 0}
            onClick={importSelected}
          >
            <ListChecks className="size-4" strokeWidth={1.9} />
            导入所选（{selected.size}）
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
