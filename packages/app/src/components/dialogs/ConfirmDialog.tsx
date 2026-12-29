import { useRef } from "react"
import { Button } from "@todo-things/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@todo-things/ui"
import { mobileSheetClass } from "@/components/dialogs/sheet"
import { cn } from "@todo-things/ui"
import { useAppStore } from "@/store"

export function ConfirmDialog() {
  const confirmDialog = useAppStore((state) => state.confirmDialog)
  const closeConfirm = useAppStore((state) => state.closeConfirm)
  const cancelRef = useRef<HTMLButtonElement>(null)

  return (
    <Dialog
      open={!!confirmDialog}
      onOpenChange={(open) => {
        if (!open) closeConfirm()
      }}
    >
      {confirmDialog && (
        <DialogContent
          showCloseButton={false}
          className={cn("w-[min(400px,calc(100vw-32px))]", mobileSheetClass)}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            cancelRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>{confirmDialog.title}</DialogTitle>
            <DialogDescription>{confirmDialog.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            <Button
              ref={cancelRef}
              type="button"
              variant="outline"
              className="h-9 px-3.5"
              onClick={closeConfirm}
            >
              {confirmDialog.cancelLabel ?? "取消"}
            </Button>
            <Button
              type="button"
              variant={confirmDialog.danger === false ? "default" : "danger"}
              className="h-9 px-3.5"
              onClick={() => {
                const config = confirmDialog
                closeConfirm()
                config.onConfirm()
              }}
            >
              {confirmDialog.confirmLabel ?? "确认"}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
