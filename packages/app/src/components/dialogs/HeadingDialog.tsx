import { useEffect, useRef, useState } from "react"
import { Check } from "lucide-react"
import { Button } from "@todo-things/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@todo-things/ui"
import { Input } from "@todo-things/ui"
import { mobileSheetClass } from "@/components/dialogs/sheet"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

export function HeadingDialog() {
  const dialog = useAppStore((state) => state.headingDialog)
  const closeDialog = useAppStore((state) => state.closeHeadingDialog)
  const projects = useAppStore((state) => state.projects)
  const headings = useAppStore((state) => state.headings)
  const tasks = useAppStore((state) => state.tasks)
  const draft = useAppStore((state) => state.draft)
  const createHeading = useAppStore((state) => state.createHeading)
  const setTaskHeading = useAppStore((state) => state.setTaskHeading)

  const [name, setName] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setName("")
  }, [dialog])

  const project = dialog ? projects.find((p) => p.id === dialog.projectId) : null
  const task = dialog?.taskId
    ? (tasks.find((t) => t.id === dialog.taskId) ?? (draft?.id === dialog.taskId ? draft : null))
    : null
  const projectHeadings = dialog
    ? headings.filter((h) => h.projectId === dialog.projectId).sort((a, b) => a.order - b.order)
    : []

  const submitNew = async () => {
    if (!dialog || !project) return
    const trimmed = name.trim()
    if (!trimmed) return
    const headingId = await createHeading(project.id, trimmed)
    if (!headingId) return
    if (task) setTaskHeading(task.id, headingId)
    closeDialog()
  }

  return (
    <Dialog
      open={!!dialog && !!project}
      onOpenChange={(open) => {
        if (!open) closeDialog()
      }}
    >
      {dialog && project && (
        <DialogContent
          className={cn("w-[min(400px,calc(100vw-32px))] gap-2", mobileSheetClass)}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            inputRef.current?.focus()
          }}
        >
          <DialogHeader className="pr-8">
            <DialogTitle>{task ? "设置分组" : "新建分组"}</DialogTitle>
            <DialogDescription className="truncate">
              {task ? task.title.trim() || "未命名任务" : project.name.trim() || "新建项目"}
            </DialogDescription>
          </DialogHeader>

          {task && (
            <div className="mt-1 flex max-h-[40dvh] flex-col gap-0.5 overflow-y-auto">
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] leading-5 text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-9"
                onClick={() => {
                  if (task.headingId !== null) setTaskHeading(task.id, null)
                  closeDialog()
                }}
              >
                <span className="min-w-0 flex-1 truncate text-muted">无分组</span>
                {task.headingId === null && (
                  <Check className="size-4 text-accent" strokeWidth={2.2} />
                )}
              </button>
              {projectHeadings.map((heading) => (
                <button
                  key={heading.id}
                  type="button"
                  className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-[14px] leading-5 text-ink outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:min-h-9"
                  onClick={() => {
                    if (task.headingId !== heading.id) setTaskHeading(task.id, heading.id)
                    closeDialog()
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{heading.name}</span>
                  {task.headingId === heading.id && (
                    <Check className="size-4 text-accent" strokeWidth={2.2} />
                  )}
                </button>
              ))}
            </div>
          )}

          <form
            className="mt-1 flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void submitNew()
            }}
          >
            <Input
              ref={inputRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={task ? "或新建分组名称" : "分组名称"}
              aria-label="分组名称"
              autoComplete="off"
            />
            <Button type="submit" size="sm" className="h-9 shrink-0 px-3" disabled={!name.trim()}>
              新建分组
            </Button>
          </form>
        </DialogContent>
      )}
    </Dialog>
  )
}
