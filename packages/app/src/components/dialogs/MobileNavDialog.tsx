import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@todo-things/ui"
import { SidebarNav } from "@/components/SidebarNav"
import { useAppStore } from "@/store"

export function MobileNavDialog() {
  const open = useAppStore((state) => state.mobileNavOpen)
  const setMobileNavOpen = useAppStore((state) => state.setMobileNavOpen)

  return (
    <Dialog open={open} onOpenChange={setMobileNavOpen}>
      <DialogContent
        showCloseButton={false}
        className="bottom-0 left-0 top-0 z-[100] flex h-dvh max-h-none w-[min(300px,86vw)] max-w-none translate-x-0 translate-y-0 grid-cols-none flex-col gap-0 overflow-hidden rounded-none border-0 border-r border-line bg-sidebar p-0 shadow-none"
      >
        <DialogTitle className="sr-only">导航</DialogTitle>
        <div className="flex h-12 shrink-0 items-center px-4 text-[15px] font-semibold text-ink">
          列表
        </div>
        <div className="min-h-0 flex-1">
          <SidebarNav onNavigate={() => setMobileNavOpen(false)} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
