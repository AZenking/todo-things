import { useEffect, useRef, useState } from "react"
import { Search } from "lucide-react"
import type { View } from "@todo-things/core"
import { Button, TooltipProvider, cn } from "@todo-things/ui"
import { BottomDock } from "@/components/BottomDock"
import { MobileToolbar } from "@/components/mobile/MobileToolbar"
import { MobileNewTaskDrag } from "@/components/mobile/MobileNewTaskDrag"
import { SidebarNav } from "@/components/SidebarNav"
import { TaskDragRoot } from "@/components/TaskDragRoot"
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog"
import { ConvertDialog } from "@/components/dialogs/ConvertDialog"
import { SettingsDialog } from "@/components/dialogs/SettingsDialog"
import { SelectionBar } from "@/components/SelectionBar"
import { HeadingDialog } from "@/components/dialogs/HeadingDialog"
import { MobileNavDialog } from "@/components/mobile/MobileNavDialog"
import { MoveDialog } from "@/components/dialogs/MoveDialog"
import { SearchDialog } from "@/components/dialogs/SearchDialog"
import { TagManagerDialog } from "@/components/dialogs/TagManagerDialog"
import { useIsMobile } from "@/hooks/useMediaQuery"
import { usePullToSearch } from "@/hooks/usePullToSearch"
import { AreaView } from "@/screens/AreaView"
import { AnytimeView } from "@/screens/AnytimeView"
import { InboxView } from "@/screens/InboxView"
import { LogbookView } from "@/screens/LogbookView"
import { ProjectView } from "@/screens/ProjectView"
import { SomedayView } from "@/screens/SomedayView"
import { TagView } from "@/screens/TagView"
import { TodayView } from "@/screens/TodayView"
import { TrashView } from "@/screens/TrashView"
import { UpcomingView } from "@/screens/UpcomingView"
import { useAppStore, useAppStoreApi, usePlatform } from "@/store"

/**
 * macOS overlay titlebar (desktop only): the top 44px strip drags the window via
 * Tauri's drag region; native traffic lights render above the webview and keep
 * working. The strip only covers empty space — sidebar rows and content start
 * below it. Double-click toggles maximize (Tauri's region script).
 */
function WindowDragStrip() {
  const platform = usePlatform()
  if (!platform.isDesktop) return null
  return (
    <div
      data-tauri-drag-region
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-40 h-[44px]"
    />
  )
}

function CurrentView({ view }: { view: View }) {
  switch (view.type) {
    case "inbox":
      return <InboxView />
    case "today":
      return <TodayView />
    case "upcoming":
      return <UpcomingView />
    case "anytime":
      return <AnytimeView />
    case "someday":
      return <SomedayView />
    case "logbook":
      return <LogbookView />
    case "trash":
      return <TrashView />
    case "project":
      return <ProjectView projectId={view.projectId} />
    case "area":
      return <AreaView areaId={view.areaId} />
    case "tag":
      return <TagView tagId={view.tagId} />
  }
}

/** Local open state for the settings dialog, driven by the store flag. */
function SettingsDialogBridge() {
  const open = useAppStore((state) => state.settingsOpen)
  const closeSettings = useAppStore((state) => state.closeSettings)
  return <SettingsDialog open={open} onOpenChange={(next) => (next ? undefined : closeSettings())} />
}

function DatabaseRecovery({ message }: { message: string }) {
  const initialize = useAppStore((state) => state.initialize)
  return (
    <div
      data-testid="db-recovery"
      role="alert"
      className="flex h-dvh w-full items-center justify-center bg-canvas px-4 font-sans text-ink antialiased"
    >
      <div className="w-full max-w-[420px] rounded-[14px] border border-line bg-surface p-6 shadow-[0_4px_18px_rgb(27_39_58_/_9%)] dark:shadow-none">
        <h1 className="text-[20px] font-bold leading-7">本地数据库无法打开</h1>
        <p className="mt-2 text-[14px] leading-[22px] text-muted">
          现有数据没有被清空，也没有用示例数据覆盖。请检查浏览器存储权限或剩余空间后重试。
        </p>
        {message && (
          <p className="mt-2 break-words text-[13px] leading-5 text-danger">{message}</p>
        )}
        <Button type="button" className="mt-4 h-9 px-3.5" onClick={() => void initialize()}>
          重试
        </Button>
      </div>
    </div>
  )
}

export function AppShell() {
  const ready = useAppStore((state) => state.ready)
  const dbError = useAppStore((state) => state.dbError)
  const initialize = useAppStore((state) => state.initialize)
  const refreshToday = useAppStore((state) => state.refreshToday)
  const view = useAppStore((state) => state.view)
  const editingId = useAppStore((state) => state.editingId)
  const storeApi = useAppStoreApi()
  const mainRef = useRef<HTMLElement>(null)
  // The shell renders <main> only once ready; the pull hook needs the element, so track it.
  const [mainElement, setMainElement] = useState<HTMLElement | null>(null)
  const pullContentRef = useRef<HTMLDivElement>(null)
  const pullIndicatorRef = useRef<HTMLDivElement>(null)
  const openSearch = useAppStore((state) => state.openSearch)
  const isMobile = useIsMobile()
  // Pull down at the top of the list to search (Things iPhone, phone-width touch only).
  const pull = usePullToSearch({
    scroller: mainElement,
    content: pullContentRef,
    indicator: pullIndicatorRef,
    enabled: isMobile,
    onTrigger: openSearch,
  })

  useEffect(() => {
    void initialize()
  }, [initialize])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshToday()
    }
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("focus", refreshToday)
    const interval = window.setInterval(refreshToday, 60_000)
    return () => {
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("focus", refreshToday)
      window.clearInterval(interval)
    }
  }, [refreshToday])

  // Reminder watch: in-app catch-up for due reminders and schedule rebuilds every 30s
  // and whenever the app regains focus (platform timers only run while open).
  useEffect(() => {
    if (!ready || dbError) return
    const check = () => storeApi.getState().checkDueReminders()
    check()
    const interval = window.setInterval(check, 30_000)
    const onVisible = () => {
      if (document.visibilityState === "visible") check()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [ready, dbError, storeApi])

  // Best-effort persistence when the page goes away (refresh, tab close, background):
  // flush pending saves now; they usually finish before teardown but cannot be awaited.
  useEffect(() => {
    const flush = () => {
      void storeApi.getState().flushForExit()
    }
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush()
    }
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [storeApi])

  const viewKey =
    view.type === "project"
      ? `project:${view.projectId}`
      : view.type === "area"
        ? `area:${view.areaId}`
        : view.type === "tag"
          ? `tag:${view.tagId}`
          : view.type
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
  }, [viewKey])

  // 点空白（行/dock/弹层之外）清除活动任务与高亮（主人裁定 2026-12-31）。触控下点空白
  // 同时退出多选（Things iPhone：左滑进入多选后点空白退出）；桌面多选保持原行为。
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (
        target.closest(
          "[data-task-row], [data-bottom-dock], [data-editor-root], [data-selection-bar], [data-floating-new-button], [data-inbox-drop-target], [data-radix-popper-content-wrapper], [role='dialog'], [role='menu'], [cmdk-root], [data-sonner-toaster]",
        )
      ) {
        return
      }
      const state = storeApi.getState()
      state.setActiveTask(null)
      if (event.pointerType === "touch" && (state.selection.length > 0 || state.multiSelect)) {
        state.clearSelection()
      }
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    return () => document.removeEventListener("pointerdown", onPointerDown, true)
  }, [storeApi])

  useEffect(() => {
    if (!editingId) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest("[data-editor-root]")) return
      // Another task row handles the switch in its own click handler so the click is
      // not lost when the current editor collapses and shifts the list.
      if (target.closest("[data-task-row]")) return
      if (
        target.closest(
          '[data-radix-popper-content-wrapper], [role="dialog"], [role="menu"], [data-sonner-toaster]',
        )
      ) {
        return
      }
      if (
        document.querySelector('[role="dialog"][data-state="open"], [data-radix-popper-content-wrapper]')
      ) {
        return
      }
      if (target.closest("button, a, input, textarea, select, label, [role='button']")) return
      storeApi.getState().closeEditor()
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    return () => document.removeEventListener("pointerdown", onPointerDown, true)
  }, [editingId, storeApi])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return
      const state = storeApi.getState()
      const target = event.target
      const element = target instanceof HTMLElement ? target : null
      const isTyping =
        !!element &&
        (element.tagName === "INPUT" ||
          element.tagName === "TEXTAREA" ||
          element.isContentEditable)
      const layerOpen = !!document.querySelector(
        '[data-radix-popper-content-wrapper], [role="dialog"][data-state="open"], [role="menu"][data-state="open"]',
      )

      if (event.key === "Escape") {
        if (layerOpen) return
        // 应用层 Esc：清活动任务高亮（主人裁定 2026-12-31），再按既有优先级收编辑/清多选。
        state.setActiveTask(null)
        if (state.editingId) {
          event.preventDefault()
          state.closeEditor()
          return
        }
        if (state.selection.length > 0 || state.multiSelect) {
          event.preventDefault()
          state.clearSelection()
        }
        return
      }

      const modifier = event.metaKey || event.ctrlKey
      if (
        modifier &&
        !event.shiftKey &&
        !event.altKey &&
        (event.key.toLowerCase() === "k" || event.key.toLowerCase() === "f")
      ) {
        if (isTyping || layerOpen) return
        event.preventDefault()
        state.openSearch()
        return
      }

      // ⌘A selects every visible task of the current view (list context only).
      if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "a") {
        if (isTyping || layerOpen) return
        if (state.visibleOrder.length === 0) return
        event.preventDefault()
        state.selectAllVisible()
        return
      }

      // ⌘C/⌘V: internal task clipboard; ⌘V falls back to pasting text as a title.
      if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "c") {
        if (isTyping || layerOpen || state.selection.length === 0) return
        event.preventDefault()
        state.copySelected()
        return
      }
      if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "v") {
        if (isTyping || layerOpen) return
        event.preventDefault()
        if (state.clipboardTaskIds.length > 0) {
          state.pasteClipboard()
          return
        }
        void navigator.clipboard
          ?.readText()
          .then((text) => {
            storeApi.getState().pasteClipboard(text)
          })
          .catch(() => {
            // Clipboard read denied: nothing to paste.
          })
        return
      }

      // Selection-level keys: Enter opens, Space completes, ⌘Enter completes,
      // Delete/Backspace moves to trash (PRD R04 §5).
      if (state.selection.length > 0 && !isTyping && !layerOpen) {
        if (event.key === "Enter") {
          event.preventDefault()
          if (event.metaKey || event.ctrlKey) {
            state.batchComplete()
          } else {
            state.openEditor(state.selection[0]!)
          }
          return
        }
        if (event.key === " ") {
          event.preventDefault()
          state.batchComplete()
          return
        }
        if (event.key === "Delete" || event.key === "Backspace") {
          event.preventDefault()
          state.batchDelete()
          return
        }
      }

      if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z") {
        if (isTyping || layerOpen) return
        if (state.undoStack.length > 0) {
          event.preventDefault()
          void state.undoLast()
        }
        return
      }

      if (isTyping || layerOpen) return
      if (event.metaKey || event.ctrlKey || event.altKey) return

      if (event.key.toLowerCase() === "n") {
        event.preventDefault()
        state.newTask()
        return
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const active = document.activeElement
        if (!(active instanceof HTMLElement) || !active.matches("[data-task-row]")) return
        const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-task-row]"))
        const index = rows.indexOf(active)
        if (index < 0) return
        event.preventDefault()
        const nextIndex = Math.max(
          0,
          Math.min(rows.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)),
        )
        rows[nextIndex]?.focus()
        state.setActiveTask(rows[nextIndex]?.getAttribute("data-task-id") ?? null)
      }
    }
    // Capture phase so layer-level Escape handling (Radix uses capture) closes one layer at a time.
    document.addEventListener("keydown", onKeyDown, true)
    return () => document.removeEventListener("keydown", onKeyDown, true)
  }, [storeApi])

  if (!ready) {
    return <div className="h-dvh w-full bg-canvas" aria-busy="true" />
  }

  if (dbError) {
    return <DatabaseRecovery message={dbError} />
  }

  return (
    <TooltipProvider delayDuration={350}>
      <TaskDragRoot>
        <MobileNewTaskDrag scroller={mainRef}>
        <div className="flex h-dvh w-full overflow-hidden bg-canvas font-sans text-ink antialiased">
          <WindowDragStrip />
          <aside className="hidden shrink-0 border-r border-line bg-sidebar md:flex md:w-[clamp(204px,25.67vw,240px)] md:flex-col">
          <SidebarNav />
        </aside>

        <main
          ref={(node) => {
            mainRef.current = node
            setMainElement(node)
          }}
          className={cn(
            "relative min-w-0 flex-1 overflow-y-auto bg-canvas px-4 pb-[calc(88px+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] md:px-16 md:pb-[90px] md:pt-[68px]",
            editingId && "md:bg-[var(--editing-bg)]",
          )}
        >
          {/* Pull-to-search hint (phone-width touch): grows above the list as it is pulled. */}
          <div
            ref={pullIndicatorRef}
            data-pull-indicator
            aria-hidden="true"
            style={{ height: 0, opacity: 0 }}
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 flex items-end justify-center pb-2 text-[13px] font-medium text-muted transition-[height,opacity] duration-200 ease-out",
              pull.armed && "text-accent",
            )}
          >
            <Search className="mr-1.5 size-4" strokeWidth={1.8} />
            {pull.armed ? "松开搜索" : "下拉搜索"}
          </div>
          {/* Springs back on release: the hook only disables the transition while pulling. */}
          <div ref={pullContentRef} className="transition-transform duration-200 ease-out">
            <MobileToolbar />
            <article className="mx-auto w-full max-w-[800px]">
              <CurrentView view={view} />
            </article>
          </div>
        </main>

          <BottomDock />

          <ConfirmDialog />
          <MoveDialog />
          <HeadingDialog />
          <SearchDialog />
          <TagManagerDialog />
          <ConvertDialog />
          <SettingsDialogBridge />
          <MobileNavDialog />
          <SelectionBar />
        </div>
        </MobileNewTaskDrag>
      </TaskDragRoot>
    </TooltipProvider>
  )
}
