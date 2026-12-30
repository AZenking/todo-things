import { invoke } from "@tauri-apps/api/core"
import { useCallback, useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { todayKey } from "@todo-things/core"
import type { Task } from "@todo-things/core"
import { type TodoStorage } from "@todo-things/storage"
import { createIndexedDbStorage } from "@todo-things/storage-indexeddb"
import { createDesktopSqliteStorage } from "./sqlite-driver"
import { createQuickEntryTask, quickEntryPlanToFields, type QuickEntryPlan } from "./quick-entry-task"
import "./index.css"

/**
 * Quick Entry window (phase 4): a lightweight always-on-top capture surface. It talks
 * to the same single-connection SQLite bridge as the main window, so a saved task is
 * durable immediately; the main window learns about it through the polled command
 * queue (`quick_entry_saved`) and merges the row. This window never runs migrations or
 * seeding — the main window owns the schema lifecycle.
 */

const root = document.getElementById("quick-entry-root")
if (!root) throw new Error("Quick Entry root missing")

type Plan = QuickEntryPlan

const PLAN_LABELS: { value: Plan; label: string }[] = [
  { value: "inbox", label: "收件箱" },
  { value: "today", label: "今天" },
  { value: "tonight", label: "今晚" },
]

function resolveStorage(): TodoStorage {
  try {
    return localStorage.getItem("todo-things-desktop-storage") === "dexie"
      ? createIndexedDbStorage()
      : createDesktopSqliteStorage()
  } catch {
    return createDesktopSqliteStorage()
  }
}

function QuickEntry() {
  const storageRef = useRef<TodoStorage | null>(null)
  const [title, setTitle] = useState("")
  const [notes, setNotes] = useState("")
  const [plan, setPlan] = useState<Plan>("inbox")
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  const hide = useCallback(() => {
    void invoke("hide_quick_entry").catch(() => {})
  }, [])

  const reset = useCallback(() => {
    setTitle("")
    setNotes("")
    setPlan("inbox")
    setError(null)
  }, [])

  const save = useCallback(async () => {
    const trimmed = title.trim()
    if (trimmed.length === 0) {
      setError("请输入任务标题")
      return
    }
    setError(null)
    try {
      storageRef.current ??= resolveStorage()
      const storage = storageRef.current
      const today = todayKey()
      const { plannedDate, evening } = quickEntryPlanToFields(plan, today)
      // Put the new row above nothing special: append by current max order.
      const snapshot = await storage.load()
      const maxOrder = snapshot.tasks.reduce((max, task) => Math.max(max, task.order), 0)
      const task = createQuickEntryTask(
        { title: trimmed, notes, plannedDate, evening },
        { id: crypto.randomUUID(), now: () => Date.now(), maxOrder: () => maxOrder },
      )
      if (!task) {
        setError("任务内容无效")
        return
      }
      await storage.transaction((tx) => tx.putTask(task))
      const persisted = await storage.load()
      if (!persisted.tasks.some((row) => row.id === task.id)) {
        throw new Error("写入核对失败")
      }
      await invoke("quick_entry_saved", { task: task satisfies Task })
      setSaved(true)
      reset()
      window.setTimeout(() => setSaved(false), 1600)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试")
    }
  }, [title, notes, plan, reset])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // 中文组词期间的 Enter 属于输入法，不触发保存。
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === "Escape") {
        event.preventDefault()
        reset()
        hide()
        return
      }
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        void save()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [save, reset, hide])

  const chipClass = (active: boolean) =>
    `rounded-full px-2.5 py-1 text-[13px] leading-5 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
      active ? "bg-button text-on-button" : "bg-hover text-muted hover:text-ink"
    }`

  return (
    <div className="flex h-dvh flex-col gap-2 bg-canvas p-3 font-sans text-ink antialiased">
      <input
        ref={titleRef}
        aria-label="快速入口标题"
        placeholder="要做什么？"
        autoFocus
        value={title}
        enterKeyHint="done"
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) {
            event.preventDefault()
            void save()
          }
        }}
        className="w-full border-0 bg-transparent text-[17px] font-medium leading-6 outline-none placeholder:text-hint"
      />
      <textarea
        aria-label="快速入口备注"
        placeholder="备注（可选）"
        rows={2}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        className="w-full resize-none border-0 bg-transparent text-[14px] leading-6 text-muted outline-none placeholder:text-hint"
      />
      <div className="mt-auto flex items-center gap-1.5">
        {PLAN_LABELS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={plan === value}
            className={chipClass(plan === value)}
            onClick={() => setPlan(value)}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-[12px] leading-4 text-hint">⌘↩ 保存 · Esc 关闭</span>
        <button
          type="button"
          onClick={() => void save()}
          className="min-h-8 rounded-md bg-button px-3 text-[13px] font-medium leading-5 text-on-button outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          保存
        </button>
      </div>
      {error && (
        <div role="alert" className="text-[13px] leading-5 text-danger">
          {error}
        </div>
      )}
      {saved && !error && (
        <div role="status" className="text-[13px] leading-5 text-accent">
          已保存到任务列表
        </div>
      )}
    </div>
  )
}

createRoot(root).render(<QuickEntry />)
