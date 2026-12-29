import { toast } from "sonner"
import type { AppNotice } from "@todo-things/store"

export function showNotice(notice: AppNotice) {
  const options = {
    id: notice.id,
    description: notice.description,
    duration: notice.duration === null ? Infinity : notice.duration,
    action: notice.action
      ? { label: notice.action.label, onClick: () => notice.action?.run() }
      : undefined,
  }
  if (notice.type === "error") toast.error(notice.message, options)
  else if (notice.type === "success") toast.success(notice.message, options)
  else toast(notice.message, options)
}
