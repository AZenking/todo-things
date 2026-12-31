import { useState } from "react"
import { CornerDownLeft } from "lucide-react"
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
import { planTaskToProject } from "@todo-things/core"
import { useAppStore } from "@/store"

/**
 * Task→project conversion preview (PRD R04: 转换前预览变化). Lists the project that
 * will be created and the tasks generated from the checklist, then applies via
 * convertTaskToProject (one transaction, undoable).
 */
export function ConvertDialog() {
  const taskId = useAppStore((state) => state.convertDialogTaskId)
  const closeConvertDialog = useAppStore((state) => state.closeConvertDialog)
  const convertTaskToProject = useAppStore((state) => state.convertTaskToProject)
  const task = useAppStore((state) => state.tasks.find((item) => item.id === taskId) ?? null)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const [busy, setBusy] = useState(false)

  if (!task) return null
  const preview = planTaskToProject(task, { newId: () => "preview", now: () => 0 })
  const container = task.projectId
    ? (projects.find((project) => project.id === task.projectId)?.name.trim() || "新建项目")
    : task.areaId
      ? (areas.find((area) => area.id === task.areaId)?.name.trim() || "领域")
      : "未归类"

  const apply = async () => {
    setBusy(true)
    const ok = await convertTaskToProject(task.id)
    setBusy(false)
    if (ok) closeConvertDialog()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) closeConvertDialog()
      }}
    >
      <DialogContent className={mobileSheetClass}>
        <DialogHeader>
          <DialogTitle>转换为项目</DialogTitle>
          <DialogDescription>预览即将产生的变化</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[46dvh] flex-col gap-2 overflow-y-auto text-[14px] leading-5 text-ink">
          <div className="rounded-md bg-hover px-2.5 py-2">
            <div className="font-medium">新项目：{preview.project.name}</div>
            {preview.project.notes.trim().length > 0 && (
              <div className="mt-0.5 line-clamp-2 text-[13px] text-muted">{preview.project.notes}</div>
            )}
            <div className="mt-0.5 text-[13px] text-muted">
              归属：{task.areaId ? `领域 ${container}` : "独立项目（原任务所在项目不保留）"}
            </div>
          </div>
          {preview.tasks.length > 0 ? (
            <div>
              <div className="px-1 text-[13px] font-medium text-muted">
                将创建 {preview.tasks.length} 个任务（原检查项，按当前顺序）：
              </div>
              <ul className="mt-1 flex flex-col gap-0.5">
                {preview.tasks.map((generated, index) => (
                  <li
                    key={generated.id}
                    className="flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-hover"
                  >
                    <span className="w-5 text-right text-[12px] tabular-nums text-hint">{index + 1}.</span>
                    <span className={generated.title === "未命名任务" ? "text-hint" : undefined}>
                      {generated.title}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="px-1 text-[13px] text-muted">任务没有检查项，不会创建新任务。</div>
          )}
          <div className="px-1 text-[13px] text-muted">
            原任务「{task.title.trim() || "未命名任务"}」将移入废纸篓，可撤销恢复。
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeConvertDialog}>
            取消
          </Button>
          <Button type="button" disabled={busy} onClick={() => void apply()}>
            <CornerDownLeft className="size-4" strokeWidth={1.9} />
            {busy ? "转换中…" : "转换为项目"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
