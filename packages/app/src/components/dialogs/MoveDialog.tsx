import { Check, Circle } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@todo-things/ui"
import { mobileSheetClass } from "@/components/dialogs/sheet"
import { ProgressRing } from "@todo-things/ui"
import { cn } from "@todo-things/ui"
import { projectProgress } from "@todo-things/core"
import { useAppStore } from "@/store"

export function MoveDialog() {
  const taskId = useAppStore((state) => state.moveDialogTaskId)
  const closeMoveDialog = useAppStore((state) => state.closeMoveDialog)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const draft = useAppStore((state) => state.draft)
  const moveTask = useAppStore((state) => state.moveTask)

  const task = taskId
    ? (tasks.find((t) => t.id === taskId) ?? (draft?.id === taskId ? draft : null))
    : null

  return (
    <Dialog
      open={!!task}
      onOpenChange={(open) => {
        if (!open) closeMoveDialog()
      }}
    >
      {task && (
        <DialogContent
          className={cn("w-[min(400px,calc(100vw-32px))] gap-2", mobileSheetClass)}
        >
          <DialogHeader className="pr-8">
            <DialogTitle>移动到项目</DialogTitle>
            <DialogDescription className="truncate">
              {task.title.trim() || "未命名任务"}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-1 flex max-h-[50dvh] flex-col gap-0.5 overflow-y-auto">
            <button
              type="button"
              data-move-target="none"
              className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] leading-5 text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-9"
              onClick={() => {
                if (task.projectId) moveTask(task.id, null)
                closeMoveDialog()
              }}
            >
              <Circle className="size-4 shrink-0 text-muted" strokeWidth={1.8} />
              <span className="min-w-0 flex-1 truncate">无项目</span>
              {!task.projectId && <Check className="size-4 text-accent" strokeWidth={2.2} />}
            </button>

            {projects.map((project) => {
              const progress = projectProgress(tasks, project.id)
              const selected = task.projectId === project.id
              const name = project.name.trim()
              return (
                <button
                  key={project.id}
                  type="button"
                  data-move-target={project.id}
                  className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] leading-5 text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-9"
                  onClick={() => {
                    if (!selected) moveTask(task.id, project.id)
                    closeMoveDialog()
                  }}
                >
                  <ProgressRing
                    done={progress.done}
                    total={progress.total}
                    size={16}
                    className="text-accent"
                  />
                  <span className={cn("min-w-0 flex-1 truncate", !name && "text-hint")}>
                    {name || "新建项目"}
                  </span>
                  {selected && <Check className="size-4 text-accent" strokeWidth={2.2} />}
                </button>
              )
            })}
          </div>

          <p className="text-[12px] leading-4 text-muted">
            只更改任务归属，计划日期、截止日期和检查项保持不变。
          </p>
        </DialogContent>
      )}
    </Dialog>
  )
}
