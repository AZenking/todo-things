import { describe, expect, it } from "vitest"
import { buildDeepLink, MAX_DEEP_LINK_NOTES, MAX_DEEP_LINK_TITLE, parseDeepLink } from "../src/deep-link"
import { createQuickEntryTask, quickEntryPlanToFields } from "../src/quick-entry-task"
import type { Task } from "@todo-things/core"

describe("parseDeepLink", () => {
  it("parses add with title and notes (UTF-8)", () => {
    const action = parseDeepLink("todo-things://add?title=%E4%B9%B0%E5%92%96%E5%95%A1&notes=%E5%8A%A0%E5%86%B0")
    expect(action).toEqual({ kind: "add", title: "买咖啡", notes: "加冰" })
  })

  it("treats + as space and trims whitespace-only titles to invalid", () => {
    expect(parseDeepLink("todo-things://add?title=buy+milk")).toEqual({ kind: "add", title: "buy milk", notes: "" })
    const empty = parseDeepLink("todo-things://add?title=%20%20")
    expect(empty).toMatchObject({ kind: "invalid" })
  })

  it("requires a title", () => {
    expect(parseDeepLink("todo-things://add")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink("todo-things://add?notes=x")).toMatchObject({ kind: "invalid" })
  })

  it("caps title and notes length", () => {
    const long = "x".repeat(MAX_DEEP_LINK_TITLE + 100)
    const action = parseDeepLink(`todo-things://add?title=${long}&notes=${"y".repeat(MAX_DEEP_LINK_NOTES + 100)}`)
    expect(action.kind).toBe("add")
    if (action.kind === "add") {
      expect(action.title).toHaveLength(MAX_DEEP_LINK_TITLE)
      expect(action.notes).toHaveLength(MAX_DEEP_LINK_NOTES)
    }
  })

  it("parses show for every supported view and rejects unknown ones", () => {
    for (const view of ["today", "inbox", "upcoming", "anytime", "someday", "logbook"]) {
      expect(parseDeepLink(`todo-things://show?view=${view}`)).toEqual({ kind: "show", view })
    }
    expect(parseDeepLink("todo-things://show?view=trash")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink("todo-things://show")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink("todo-things://show?view=TODAY")).toEqual({ kind: "show", view: "today" })
  })

  it("rejects foreign schemes, unknown routes and malformed input", () => {
    expect(parseDeepLink("https://example.com/add?title=x")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink("things://add?title=x")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink("todo-things://foo?x=1")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink("")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink("   ")).toMatchObject({ kind: "invalid" })
    expect(parseDeepLink(123 as unknown as string)).toMatchObject({ kind: "invalid" })
    // Percent-decoding failures degrade to the raw text, never throw.
    const bad = parseDeepLink("todo-things://add?title=%E4%B9%B0")
    expect(bad.kind).toBe("add")
  })

  it("round-trips through buildDeepLink", () => {
    const url = buildDeepLink({ kind: "add", title: "买 咖啡", notes: "加冰/去糖" })
    expect(parseDeepLink(url)).toEqual({ kind: "add", title: "买 咖啡", notes: "加冰/去糖" })
    const show = buildDeepLink({ kind: "show", view: "today" })
    expect(parseDeepLink(show)).toEqual({ kind: "show", view: "today" })
  })
})

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: "t1",
    title: "任务",
    notes: "",
    checklist: [],
    tagIds: [],
    projectId: null,
    areaId: null,
    headingId: null,
    repeatRule: null,
    repeatOriginId: null,
    spawnedFromId: null,
    reminder: null,
    plannedDate: null,
    deadlineDate: null,
    evening: false,
    someday: false,
    organized: false,
    status: "open",
    createdAt: 1,
    updatedAt: 1,
    completedAt: null,
    canceledAt: null,
    deletedAt: null,
    previousStatus: null,
    order: 1,
    ...overrides,
  } as Task
}

describe("quick entry task", () => {
  it("creates an open inbox task; bare notes stay unorganized", () => {
    const task = createQuickEntryTask(
      { title: "快速记录", notes: "细节", plannedDate: null, evening: false },
      { id: "qe-1", now: () => 1000, maxOrder: () => 5 },
    )
    expect(task).toMatchObject({
      id: "qe-1",
      title: "快速记录",
      notes: "细节",
      status: "open",
      organized: false,
      plannedDate: null,
      projectId: null,
      reminder: null,
      order: 6,
    })
  })

  it("today/tonight plans are organized with the planned date", () => {
    const task = createQuickEntryTask(
      { title: "今晚的事", notes: "", plannedDate: "2026-12-30", evening: true },
      { id: "qe-2", now: () => 1000, maxOrder: () => 0 },
    )
    expect(task).toMatchObject({ organized: true, plannedDate: "2026-12-30", evening: true })
  })

  it("rejects blank titles and null results", () => {
    expect(createQuickEntryTask({ title: "   ", notes: "", plannedDate: null, evening: false }, { id: "x", now: () => 0, maxOrder: () => 0 })).toBeNull()
  })

  it("maps plan chips to planned fields", () => {
    expect(quickEntryPlanToFields("inbox", "2026-12-30")).toEqual({ plannedDate: null, evening: false })
    expect(quickEntryPlanToFields("today", "2026-12-30")).toEqual({ plannedDate: "2026-12-30", evening: false })
    expect(quickEntryPlanToFields("tonight", "2026-12-30")).toEqual({ plannedDate: "2026-12-30", evening: true })
  })
})
