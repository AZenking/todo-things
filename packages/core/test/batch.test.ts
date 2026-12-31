import { describe, expect, it } from "vitest"
import { batchPatchFor, duplicateTask, extractNoteLinks, planTaskToProject, splitNoteSegments } from "@todo-things/core"
import type { Task } from "@todo-things/core"

let idSeq = 0
const newId = () => `id-${++idSeq}`
const now = () => 1_700_000_000_000

describe("duplicateTask", () => {
  it("creates a new identity with content carried over", () => {
    const original = makeTask({
      id: "t1",
      title: "原始",
      notes: "备注",
      checklist: [
        { id: "c1", text: "第一项", done: true },
        { id: "c2", text: "第二项", done: false },
      ],
      tagIds: ["tag-1"],
      projectId: "p1",
      plannedDate: "2026-01-02",
      deadlineDate: "2026-01-05",
    })
    const copy = duplicateTask(original, { newId, now })
    expect(copy.id).not.toBe(original.id)
    expect(copy.title).toBe("原始")
    expect(copy.notes).toBe("备注")
    expect(copy.checklist).toHaveLength(2)
    expect(copy.checklist[0]).toEqual({ id: "c1", text: "第一项", done: true })
    expect(copy).not.toBe(original)
    expect(copy.checklist[0]).not.toBe(original.checklist[0])
    expect(copy.tagIds).toEqual(["tag-1"])
    expect(copy.projectId).toBe("p1")
    expect(copy.plannedDate).toBe("2026-01-02")
    expect(copy.deadlineDate).toBe("2026-01-05")
  })

  it("never copies completion state, reminder or spawn links; keeps the repeat rule", () => {
    const original = makeTask({
      id: "t2",
      status: "completed",
      completedAt: now(),
      reminder: { at: now() + 1000, timeZone: "Asia/Shanghai" },
      repeatRule: { anchor: "planned", frequency: "daily", interval: 1 },
      repeatOriginId: "t2",
      spawnedFromId: "t0",
    })
    const copy = duplicateTask(original, { newId, now })
    expect(copy.status).toBe("open")
    expect(copy.completedAt).toBeNull()
    expect(copy.reminder).toBeNull()
    // Documented rule: the repetition rule is copied, chain links are not.
    expect(copy.repeatRule).toEqual({ anchor: "planned", frequency: "daily", interval: 1 })
    expect(copy.repeatOriginId).toBe("t2")
    expect(copy.spawnedFromId).toBeNull()
    expect(copy.deletedAt).toBeNull()
    expect(copy.canceledAt).toBeNull()
  })
})

describe("planTaskToProject", () => {
  it("moves title/notes/tags into the project and checklist items into ordered tasks", () => {
    const task = makeTask({
      id: "t3",
      title: "装修公寓",
      notes: "预算说明",
      tagIds: ["tag-9"],
      areaId: "area-1",
      checklist: [
        { id: "c1", text: "量尺寸", done: false },
        { id: "c2", text: "", done: false },
        { id: "c3", text: "买灯具", done: true },
      ],
    })
    const plan = planTaskToProject(task, { newId, now })
    expect(plan.project.name).toBe("装修公寓")
    expect(plan.project.notes).toBe("预算说明")
    expect(plan.project.tagIds).toEqual(["tag-9"])
    // The task sat directly in an area; the project stays in the same area.
    expect(plan.project.areaId).toBe("area-1")
    expect(plan.tasks).toHaveLength(3)
    expect(plan.tasks[0].title).toBe("量尺寸")
    expect(plan.tasks[1].title).toBe("未命名任务")
    expect(plan.tasks[2].title).toBe("买灯具")
    for (const generated of plan.tasks) {
      expect(generated.projectId).toBe(plan.project.id)
      expect(generated.areaId).toBeNull()
      expect(generated.status).toBe("open")
      expect(generated.organized).toBe(true)
      expect(generated.reminder).toBeNull()
      expect(generated.repeatRule).toBeNull()
    }
    // Unique ids across the generated set.
    const ids = new Set([plan.project.id, ...plan.tasks.map((t) => t.id)])
    expect(ids.size).toBe(4)
  })

  it("falls back to the untitled project name", () => {
    const plan = planTaskToProject(makeTask({ id: "t4", title: "   " }), { newId, now })
    expect(plan.project.name).toBe("未命名项目")
  })
})

describe("batchPatchFor", () => {
  const base = makeTask({ id: "b1", status: "open" })

  it("keeps order untouched so batch move/reschedule preserve relative order", () => {
    const patch = batchPatchFor(base, { kind: "move", projectId: "p2", areaId: null, headingId: "h1", organized: true })
    expect(patch).toEqual({ projectId: "p2", areaId: null, headingId: "h1", organized: true })
    expect(patch && "order" in patch).toBe(false)
  })

  it("guards invalid state transitions", () => {
    expect(batchPatchFor(makeTask({ id: "b2", status: "completed" }), { kind: "complete", at: 1 })).toBeNull()
    expect(batchPatchFor(makeTask({ id: "b3", status: "deleted" }), { kind: "delete", at: 1 })).toBeNull()
    expect(batchPatchFor({ ...base, tagIds: ["x"] }, { kind: "addTag", tagId: "x" })).toBeNull()
  })

  it("delete keeps previousStatus and ends the reminder", () => {
    const patch = batchPatchFor(base, { kind: "delete", at: 123 })
    expect(patch).toMatchObject({ status: "deleted", deletedAt: 123, previousStatus: "open", reminder: null })
  })

  it("move into an area clears project/heading; uncategorized clears both", () => {
    expect(
      batchPatchFor(base, { kind: "move", projectId: null, areaId: "a1", headingId: null, organized: true }),
    ).toEqual({ projectId: null, areaId: "a1", headingId: null, organized: true })
    expect(
      batchPatchFor(base, { kind: "move", projectId: null, areaId: null, headingId: "h9", organized: false }),
    ).toEqual({ projectId: null, areaId: null, headingId: null, organized: false })
  })
})

describe("note links", () => {
  it("detects http(s) links with positions", () => {
    const note = "参考 https://example.com/a?b=1 与 http://foo.bar"
    const links = extractNoteLinks(note)
    expect(links.map((link) => link.url)).toEqual(["https://example.com/a?b=1", "http://foo.bar"])
    expect(note.slice(links[0].start, links[0].end)).toBe("https://example.com/a?b=1")
  })

  it("rejects non-web schemes and bare domains", () => {
    expect(extractNoteLinks("ftp://files.example.com x javascript:alert(1) example.com")).toEqual([])
  })

  it("strips trailing punctuation from the URL", () => {
    const links = extractNoteLinks("见 https://example.com/docs。")
    expect(links[0].url).toBe("https://example.com/docs")
    expect(extractNoteLinks("（https://example.com）")[0].url).toBe("https://example.com")
  })

  it("splits segments for rendering, keeping multi-line text intact", () => {
    const segments = splitNoteSegments("前缀\nhttps://example.com\n后缀")
    expect(segments).toEqual([
      { text: "前缀\n" },
      { text: "https://example.com", url: "https://example.com" },
      { text: "\n后缀" },
    ])
  })

  it("returns one plain segment without links", () => {
    expect(splitNoteSegments("纯文本")).toEqual([{ text: "纯文本" }])
  })
})

type MakeTaskInput = Partial<Task> & { id: string }

function makeTaskBody(input: MakeTaskInput): Task {
  return {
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
    order: 0,
    ...input,
  } as Task
}
const makeTask = makeTaskBody
