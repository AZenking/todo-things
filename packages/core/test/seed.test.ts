import { describe, expect, it } from "vitest"
import { createSeedData } from "../src/seed"

describe("seed data", () => {
  it("is deterministic for a supplied clock and covers core states", () => {
    const fixed = new Date(2024, 2, 10, 9, 0, 0).getTime()
    const seed = createSeedData(fixed)
    expect(seed.projects.map((p) => p.id)).toEqual(["proj-travel", "proj-work", "proj-empty"])
    expect(seed.headings.map((h) => h.projectId)).toEqual(["proj-travel", "proj-travel"])
    expect(seed.tags.map((t) => t.name)).toEqual(["工作", "专注", "出行", "阅读"])
    expect(seed.tasks.some((t) => t.checklist.length > 0)).toBe(true)
    expect(seed.tasks.some((t) => t.status === "completed")).toBe(true)
    expect(seed.tasks.some((t) => t.someday)).toBe(true)
    expect(seed.tasks.some((t) => t.evening)).toBe(true)
    expect(seed.tasks.every((t) => t.order >= 0)).toBe(true)
    const travel = seed.tasks.find((t) => t.id === "seed-kyoto")
    expect(travel?.plannedDate).toBe("2024-03-17")
    expect(travel?.deadlineDate).toBe("2024-03-15")
    expect(seed).toEqual(createSeedData(fixed))
  })
})
