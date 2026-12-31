import {
  clone,
  findSpawnedInstance,
  formatReminderTime,
  isValidRepeatRule,
  makeSpawnedTask,
  nextOccurrenceForTask,
  reminderKeyOf,
  type Task,
} from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"
import { applyTaskUpdate } from "./editing"

/**
 * Repetition lifecycle (PRD R05 / A08): completing or canceling a repeating instance
 * spawns exactly one next instance per (chain, plannedDate); undo and reopen remove the
 * spawned instance while it is still an untouched open row. Reminders are per instance:
 * ending a task clears its reminder, and the schedule is rebuilt from open tasks after
 * every relevant change.
 */
export function createRepeatActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "setRepeatRule" | "setReminder" | "checkDueReminders" | "syncReminders"> {
  return {
    setRepeatRule: (id, rule) => {
      if (rule !== null && !isValidRepeatRule(rule)) return false
      const target = ctx.get().tasks.find((task) => task.id === id)
      if (!target) return false
      const label = rule
        ? `已设置${rule.anchor === "completion" ? "完成后重复" : "重复"}`
        : "已清除重复"
      return applyTaskUpdate(
        ctx,
        id,
        {
          repeatRule: rule,
          repeatOriginId: rule ? (target.repeatOriginId ?? target.id) : target.repeatOriginId,
        },
        { undoLabel: label, requireTitle: true },
      )
    },

    setReminder: (id, at) => {
      const state = ctx.get()
      const task = state.tasks.find((item) => item.id === id) ?? (state.draft?.id === id ? state.draft : null)
      if (!task) return false
      const previousAt = task.reminder?.at
      const reminder = at === null ? null : { at, timeZone: ctx.deps.timeZone() }
      ctx.get().updateTask(id, { reminder }, { immediate: true })
      void ctx.get().syncReminders()
      const title = task.title.trim() || "未命名任务"
      if (at !== null) {
        ctx.notify({
          type: "info",
          message: `已设置提醒：${formatReminderTime(at, ctx.deps.now())}`,
          description: title,
          duration: 4000,
        })
      } else if (previousAt !== undefined) {
        ctx.notify({ type: "info", message: "已清除提醒", description: title, duration: 4000 })
      }
      return true
    },

    checkDueReminders: () => {
      const state = ctx.get()
      const scheduler = ctx.deps.platform.reminders
      const now = ctx.deps.now()
      for (const task of state.tasks) {
        const key = reminderKeyOf(task)
        if (!task.reminder || !key) continue
        if (task.reminder.at > now) continue
        if (scheduler?.firedKeys().includes(key)) continue
        scheduler?.markFired(key)
        const title = task.title.trim() || "未命名任务"
        ctx.notify({
          type: "info",
          id: `reminder-due-${key}`,
          message: `提醒：${title}`,
          description: `提醒时间 ${formatReminderTime(task.reminder.at, now)}`,
          duration: null,
          action: {
            label: "延后 1 小时",
            run: () => {
              const current = ctx.get().tasks.find((item) => item.id === task.id)
              if (current?.reminder) void ctx.get().setReminder(task.id, current.reminder.at + 3_600_000)
            },
          },
        })
      }
      void ctx.get().syncReminders()
    },

    syncReminders: () => {
      const state = ctx.get()
      const scheduler = ctx.deps.platform.reminders
      if (!scheduler) return
      const fired = new Set(scheduler.firedKeys())
      const now = ctx.deps.now()
      const items = state.tasks
        .filter((task) => task.status === "open" && task.reminder && task.reminder.at > now)
        .map((task) => ({
          key: reminderKeyOf(task)!,
          at: task.reminder!.at,
          title: task.title.trim() || "未命名任务",
          body: "到点的提醒",
        }))
        .filter((item) => !fired.has(item.key))
      try {
        scheduler.sync(items)
      } catch {
        ctx.notify({ type: "error", message: "提醒调度失败，到点时将在应用内提示", duration: 5000 })
      }
    },
  }
}

async function writeSpawned(ctx: StoreContext, spawned: Task): Promise<boolean> {
  // The completed task's own write is still in the coordinator queue; settle first so
  // storage never sees two overlapping transactions (single-connection SQLite).
  ctx.coordinator.cancelTaskTimers([spawned.id])
  await ctx.coordinator.waitForIdle()
  try {
    await ctx.deps.storage.transaction((tx) => tx.putTask(clone(spawned)))
  } catch {
    ctx.notify({
      type: "error",
      message: "生成下一重复实例失败，请重试",
      duration: null,
      action: {
        label: "重试",
        run: () => {
          void writeSpawned(ctx, spawned)
        },
      },
    })
    return false
  }
  ctx.coordinator.markTaskPersisted(spawned)
  ctx.set((current) => ({
    tasks: [...current.tasks, spawned],
    undoStack: current.undoStack.map((entry, index) =>
      index === current.undoStack.length - 1 ? { ...entry, spawned: [clone(spawned)] } : entry,
    ),
  }))
  return true
}

/** Computes and writes the next instance of a repeating task, guarded against duplicates. */
export async function spawnNextInstance(ctx: StoreContext, task: Task, endedDateKey: string): Promise<boolean> {
  const rule = task.repeatRule
  if (!rule || !isValidRepeatRule(rule)) return false
  const next = nextOccurrenceForTask(rule, task, endedDateKey, ctx.get().today)
  if (!next) return false
  const originId = task.repeatOriginId ?? task.id
  if (findSpawnedInstance(ctx.get().tasks, originId, next, task.id)) return false
  const spawned = makeSpawnedTask(task, next, { id: ctx.deps.newId(), originId }, ctx.deps.now())
  return writeSpawned(ctx, spawned)
}

/** Removes spawned instances after undo/reopen, but only while they are untouched open rows. */
export async function removeUntouchedSpawned(ctx: StoreContext, sourceIds: string[]): Promise<void> {
  const state = ctx.get()
  const spawned = state.tasks.filter(
    (task) =>
      task.spawnedFromId !== null &&
      sourceIds.includes(task.spawnedFromId) &&
      task.status === "open" &&
      task.updatedAt === task.createdAt,
  )
  if (spawned.length === 0) return
  const ids = spawned.map((task) => task.id)
  ctx.coordinator.cancelTaskTimers(ids)
  await ctx.coordinator.waitForIdle()
  try {
    await ctx.deps.storage.transaction(async (tx) => {
      for (const id of ids) await tx.deleteTask(id)
    })
  } catch {
    ctx.notify({ type: "error", message: "清理下一重复实例失败，请重试" })
    return
  }
  ctx.set((current) => ({
    tasks: current.tasks.filter((task) => !ids.includes(task.id)),
    editingId: current.editingId && ids.includes(current.editingId) ? null : current.editingId,
    selectedId: current.selectedId && ids.includes(current.selectedId) ? null : current.selectedId,
  }))
}
