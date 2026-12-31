import { Check, Circle } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@todo-things/ui"
import { mobileSheetClass } from "@/components/dialogs/sheet"
import { NavIcon, ProgressRing } from "@todo-things/ui"
import { cn } from "@todo-things/ui"
import { projectProgress } from "@todo-things/core"
import { useAppStore } from "@/store"

/**
 * Move targets mirror Things 3: uncategorized, areas, then projects (indented under
 * area). Also drives batch moves: opened with several ids it applies batchMove and the
 * target rows highlight only when every selected task already sits there.
 */
export function MoveDialog() {
  const taskIds = useAppStore((state) => state.moveDialogTaskIds)
  const closeMoveDialog = useAppStore((state) => state.closeMoveDialog)
  const tasks = useAppStore((state) => state.tasks)
  const projects = useAppStore((state) => state.projects)
  const areas = useAppStore((state) => state.areas)
  const draft = useAppStore((state) => state.draft)
  const moveTask = useAppStore((state) => state.moveTask)
  const moveTaskToArea = useAppStore((state) => state.moveTaskToArea)
  const batchMove = useAppStore((state) => state.batchMove)

  const batch = taskIds.length > 1
  const task = taskIds[0]
    ? (tasks.find((t) => t.id === taskIds[0]) ?? (draft?.id === taskIds[0] ? draft : null))
    : null
  const allInProject = (projectId: string | null) =>
    taskIds.every((id) => tasks.find((t) => t.id === id)?.projectId === projectId)
  const allInArea = (areaId: string | null) =>
    taskIds.every((id) => tasks.find((t) => t.id === id)?.areaId === areaId)

  const buttonClass =
    "flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] leading-5 text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-9"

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
            <DialogTitle>移动到</DialogTitle>
            <DialogDescription className="truncate">
              {batch ? `${taskIds.length} 个任务` : (task.title.trim() || "未命名任务")}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-1 flex max-h-[50dvh] flex-col gap-0.5 overflow-y-auto">
            <button
              type="button"
              data-move-target="none"
              className={buttonClass}
              onClick={() => {
                if (batch) {
                  if (task.projectId || task.areaId) batchMove({ projectId: null, areaId: null, headingId: null }, taskIds)
                } else if (task.projectId || task.areaId) {
                  moveTask(task.id, null)
                }
                closeMoveDialog()
              }}
            >
              <Circle className="size-4 shrink-0 text-muted" strokeWidth={1.8} />
              <span className="min-w-0 flex-1 truncate">未归类</span>
              {(batch ? allInProject(null) && allInArea(null) : !task.projectId && !task.areaId) && (
                <Check className="size-4 text-accent" strokeWidth={2.2} />
              )}
            </button>

            {areas.map((area) => {
              const selected = task.areaId === area.id
              const name = area.name.trim()
              return (
                <div key={area.id}>
                  <button
                    type="button"
                    data-move-target={area.id}
                    className={buttonClass}
                    onClick={() => {
                      if (batch) {
                        if (!allInArea(area.id)) batchMove({ projectId: null, areaId: area.id, headingId: null }, taskIds)
                      } else if (!selected) {
                        moveTaskToArea(task.id, area.id)
                      }
                      closeMoveDialog()
                    }}
                  >
                    <NavIcon name="area" size={16} />
                    <span className={cn("min-w-0 flex-1 truncate", !name && "text-hint")}>
                      {name || "新建领域"}
                    </span>
                    {selected && <Check className="size-4 text-accent" strokeWidth={2.2} />}
                  </button>
                  {projects
                    .filter((project) => project.areaId === area.id)
                    .map((project) => {
                      const projectSelected = task.projectId === project.id
                      const projectName = project.name.trim()
                      const projectProgressValue = projectProgress(tasks, project.id)
                      return (
                        <button
                          key={project.id}
                          type="button"
                          data-move-target={project.id}
                          className={cn(buttonClass, "pl-[26px]")}
                          onClick={() => {
                            if (batch) {
                              if (!allInProject(project.id)) batchMove({ projectId: project.id, areaId: null, headingId: null }, taskIds)
                            } else if (!projectSelected) {
                              moveTask(task.id, project.id)
                            }
                            closeMoveDialog()
                          }}
                        >
                          <ProgressRing
                            done={projectProgressValue.done}
                            total={projectProgressValue.total}
                            size={16}
                            className="text-accent"
                          />
                          <span
                            className={cn("min-w-0 flex-1 truncate", !projectName && "text-hint")}
                          >
                            {projectName || "新建项目"}
                          </span>
                          {projectSelected && (
                            <Check className="size-4 text-accent" strokeWidth={2.2} />
                          )}
                        </button>
                      )
                    })}
                </div>
              )
            })}

            {projects
              .filter((project) => !project.areaId)
              .map((project) => {
                const selected = task.projectId === project.id
                const name = project.name.trim()
                const progress = projectProgress(tasks, project.id)
                return (
                  <button
                    key={project.id}
                    type="button"
                    data-move-target={project.id}
                    className={buttonClass}
                  onClick={() => {
                    if (batch) {
                      if (!allInProject(project.id)) batchMove({ projectId: project.id, areaId: null, headingId: null }, taskIds)
                    } else if (!selected) {
                      moveTask(task.id, project.id)
                    }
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
