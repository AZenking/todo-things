import { describe, expect, it, vi } from "vitest"
import { createTimerReminderScheduler } from "../src/reminders"

/** Minimal window stand-in with manually flushed timers, aligned to the real clock. */
function fakeWindow() {
  let seq = 0
  const timers = new Map<number, { at: number; handler: () => void }>()
  let now = Date.now()
  return {
    now: () => now,
    setTimeout(handler: () => void, timeout: number) {
      seq += 1
      timers.set(seq, { at: now + timeout, handler })
      return seq
    },
    clearTimeout(handle: number) {
      timers.delete(handle)
    },
    advance(ms: number) {
      now += ms
      const due = [...timers.entries()].filter(([, timer]) => timer.at <= now)
      due.sort((a, b) => a[1].at - b[1].at)
      for (const [handle, timer] of due) {
        timers.delete(handle)
        timer.handler()
      }
    },
    pending: () => timers.size,
  }
}

function fakeStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

const item = (key: string, at: number) => ({ key, at, title: `T ${key}`, body: "b" })
const future = (ms: number) => Date.now() + ms

describe("timer reminder scheduler", () => {
  it("syncs schedules, cancels removed items and survives repeated syncs", () => {
    const win = fakeWindow()
    const scheduler = createTimerReminderScheduler({ window: win as unknown as Window, present: vi.fn() })
    scheduler.sync([item("a", future(2_000_000)), item("b", future(3_000_000))])
    expect(win.pending()).toBe(2)
    scheduler.sync([item("a", future(2_000_000))])
    expect(win.pending()).toBe(1)
    // Re-sync with the same content does not duplicate timers.
    scheduler.sync([item("a", future(2_000_000))])
    expect(win.pending()).toBe(1)
  })

  it("presents on time and records the fired key so reloads do not re-notify", async () => {
    const win = fakeWindow()
    const present = vi.fn()
    const scheduler = createTimerReminderScheduler({
      storage: fakeStorage(),
      window: win as unknown as Window,
      present,
    })
    scheduler.sync([item("a", future(1_500_000))])
    win.advance(1_600_000)
    await Promise.resolve()
    await Promise.resolve()
    expect(present).toHaveBeenCalledTimes(1)
    expect(scheduler.firedKeys()).toEqual(["a"])
    // Syncing the same reminder again after firing does not reschedule it.
    scheduler.sync([item("a", future(1_500_000))])
    expect(win.pending()).toBe(0)
  })

  it("ignores past-due items (store catch-up owns them) and cleared timers", () => {
    const win = fakeWindow()
    const scheduler = createTimerReminderScheduler({
      storage: fakeStorage(),
      window: win as unknown as Window,
      present: vi.fn(),
    })
    scheduler.sync([item("past", Date.now() - 500_000)])
    expect(win.pending()).toBe(0)
    scheduler.sync([item("x", future(9_000_000))])
    scheduler.markFired("x")
    expect(win.pending()).toBe(0)
    expect(scheduler.firedKeys()).toEqual(["x"])
  })

  it("keeps the reminder unfired when presentation throws (catch-up still finds it)", async () => {
    const win = fakeWindow()
    const present = vi.fn().mockRejectedValue(new Error("no channel"))
    const scheduler = createTimerReminderScheduler({
      storage: fakeStorage(),
      window: win as unknown as Window,
      present,
    })
    scheduler.sync([item("f", future(1_100_000))])
    win.advance(1_200_000)
    await Promise.resolve()
    await Promise.resolve()
    expect(scheduler.firedKeys()).toEqual([])
  })

  it("defaults permission to unsupported without an injected channel", () => {
    const scheduler = createTimerReminderScheduler({ present: vi.fn() })
    expect(scheduler.permission()).toBe("unsupported")
    expect(scheduler.requestPermission()).resolves.toBe("unsupported")
    expect(scheduler.canNotify()).toBe(true)
  })
})
