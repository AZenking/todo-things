import { useMemo } from "react"
import { Button } from "@todo-things/ui"
import { EmptyState } from "@/components/EmptyState"
import { TaskList } from "@/components/TaskList"
import { ViewHeader } from "@/components/ViewHeader"
import { NavIcon } from "@todo-things/ui"
import type { View } from "@todo-things/core"
import { useAppStore } from "@/store"

export function TrashView() {
  const tasks = useAppStore((state) => state.tasks)
  const confirmEmptyTrash = useAppStore((state) => state.confirmEmptyTrash)

  const view = useMemo<View>(() => ({ type: "trash" }), [])
  const deleted = tasks
    .filter((task) => task.status === "deleted")
    .sort((a, b) => (b.deletedAt ?? b.updatedAt) - (a.deletedAt ?? a.updatedAt))

  return (
    <>
      <ViewHeader
        icon={<NavIcon name="trash" className="size-7 text-muted md:size-[22px]" />}
        title="废纸篓"
        right={
          deleted.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 rounded-md px-2.5 text-[13px] text-danger hover:bg-danger/10 hover:text-danger"
              onClick={confirmEmptyTrash}
            >
              清空废纸篓
            </Button>
          ) : undefined
        }
      />

      {deleted.length === 0 ? (
        <EmptyState icon={<NavIcon name="trash" size={32} />} title="废纸篓为空" />
      ) : (
        <TaskList tasks={deleted} view={view} groupKey="trash" dragDisabled />
      )}
    </>
  )
}
