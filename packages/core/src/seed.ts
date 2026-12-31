import { addDaysKey, todayKey } from "./dates"
import type { Area, ChecklistItem, Heading, Project, Tag, Task } from "./types"

export interface SeedData {
  tasks: Task[]
  projects: Project[]
  headings: Heading[]
  tags: Tag[]
  areas: Area[]
}

export const PROJECT_TRAVEL = "proj-travel"
export const PROJECT_WORK = "proj-work"
export const PROJECT_EMPTY = "proj-empty"

export const HEADING_TRANSPORT = "heading-transport"
export const HEADING_LODGING = "heading-lodging"

export const TAG_WORK = "tag-work"
export const TAG_FOCUS = "tag-focus"
export const TAG_TRAVEL = "tag-travel"
export const TAG_READING = "tag-reading"

export const AREA_WORK = "area-work"

export function createSeedData(now = Date.now()): SeedData {
  const today = todayKey(new Date(now))
  const day = (offset: number) => addDaysKey(today, offset)

  const projects: Project[] = [
    {
      id: PROJECT_TRAVEL,
      name: "行前准备",
      notes: "京都之行 · 确认交通、住宿与随身物品。",
      areaId: null,
      tagIds: [],
      order: 0,
      createdAt: now,
      completedAt: null,
    },
    { id: PROJECT_WORK, name: "工作", notes: "", areaId: AREA_WORK, tagIds: [], order: 1, createdAt: now, completedAt: null },
    { id: PROJECT_EMPTY, name: "", notes: "", areaId: null, tagIds: [], order: 2, createdAt: now, completedAt: null },
  ]

  const headings: Heading[] = [
    { id: HEADING_TRANSPORT, projectId: PROJECT_TRAVEL, name: "交通", order: 0 },
    { id: HEADING_LODGING, projectId: PROJECT_TRAVEL, name: "住宿", order: 1 },
  ]

  const tags: Tag[] = [
    { id: TAG_WORK, name: "工作", color: "#3e6db5", order: 0 },
    { id: TAG_FOCUS, name: "专注", color: "#8f6ec9", order: 1 },
    { id: TAG_TRAVEL, name: "出行", color: "#46a83c", order: 2 },
    { id: TAG_READING, name: "阅读", color: "#a4715b", order: 3 },
  ]

  const areas: Area[] = [
    {
      id: AREA_WORK,
      name: "工作",
      notes: "",
      tagIds: [TAG_WORK],
      order: 0,
      createdAt: now,
    },
  ]

  const checklist = (items: [string, boolean][]): ChecklistItem[] =>
    items.map(([text, done], index) => ({ id: `seed-check-${index}-${text}`, text, done }))

  interface SeedInput {
    id: string
    title: string
    notes?: string
    checklist?: ChecklistItem[]
    tagIds?: string[]
    projectId?: string | null
    areaId?: string | null
    headingId?: string | null
    plannedDate?: string | null
    deadlineDate?: string | null
    evening?: boolean
    someday?: boolean
    status?: Task["status"]
    completedAt?: number | null
    order: number
  }

  const make = (input: SeedInput): Task => {
    const projectId = input.projectId ?? null
    const plannedDate = input.plannedDate ?? null
    const deadlineDate = input.deadlineDate ?? null
    const someday = input.someday ?? false
    return {
      id: input.id,
      title: input.title,
      notes: input.notes ?? "",
      checklist: input.checklist ?? [],
      tagIds: input.tagIds ?? [],
      projectId,
      areaId: input.areaId ?? null,
      headingId: input.headingId ?? null,
      repeatRule: null,
      repeatOriginId: null,
      spawnedFromId: null,
      reminder: null,
      plannedDate,
      deadlineDate,
      evening: input.evening ?? false,
      someday,
      organized: !!(projectId || plannedDate || deadlineDate || someday),
      status: input.status ?? "open",
      createdAt: now - (100 - input.order) * 1000,
      updatedAt: now - (100 - input.order) * 1000,
      completedAt: input.completedAt ?? null,
      canceledAt: null,
      deletedAt: null,
      previousStatus: null,
      order: input.order,
    }
  }

  const tasks: Task[] = [
    make({
      id: "seed-mail",
      title: "回复设计评审邮件",
      projectId: PROJECT_WORK,
      plannedDate: day(0),
      deadlineDate: day(0),
      tagIds: [TAG_WORK],
      order: 0,
    }),
    make({
      id: "seed-interviews",
      title: "整理本周用户访谈记录",
      projectId: PROJECT_WORK,
      plannedDate: day(0),
      tagIds: [TAG_FOCUS],
      order: 1,
    }),
    make({
      id: "seed-coat",
      title: "取回洗好的外套",
      plannedDate: day(0),
      order: 2,
    }),
    make({
      id: "seed-flight",
      title: "订去程机票",
      notes: "优先直飞，比较一下行李额度和落地时间。",
      checklist: checklist([
        ["确认出发机场", true],
        ["核对证件信息", false],
      ]),
      tagIds: [TAG_TRAVEL],
      projectId: PROJECT_TRAVEL,
      headingId: HEADING_TRANSPORT,
      plannedDate: day(0),
      evening: true,
      deadlineDate: day(3),
      order: 3,
    }),
    make({
      id: "seed-plants",
      title: "给阳台的植物浇水",
      projectId: PROJECT_WORK,
      plannedDate: day(0),
      order: 4,
    }),
    make({
      id: "seed-psychology",
      title: "读完《设计心理学》第三章",
      tagIds: [TAG_READING],
      plannedDate: day(0),
      evening: true,
      deadlineDate: day(0),
      order: 5,
    }),
    make({
      id: "seed-photos",
      title: "整理旅行照片",
      notes: "挑出 20 张，按日期分组整理。",
      checklist: checklist([
        ["选出 20 张", false],
        ["按日期分组", false],
      ]),
      tagIds: [TAG_TRAVEL],
      order: 6,
    }),
    make({ id: "seed-dentist", title: "预约牙齿检查", order: 7 }),
    make({ id: "seed-filter", title: "给咖啡机买滤纸", order: 8 }),
    make({
      id: "seed-kyoto",
      title: "预订京都的住宿",
      tagIds: [TAG_TRAVEL],
      projectId: PROJECT_TRAVEL,
      headingId: HEADING_LODGING,
      plannedDate: day(7),
      deadlineDate: day(5),
      order: 9,
    }),
    make({
      id: "seed-dates",
      title: "确认旅行日期",
      projectId: PROJECT_TRAVEL,
      headingId: HEADING_TRANSPORT,
      plannedDate: day(7),
      status: "completed",
      completedAt: now - 86_400_000,
      order: 10,
    }),
    make({
      id: "seed-books",
      title: "把旧书送去回收",
      projectId: PROJECT_WORK,
      plannedDate: day(1),
      order: 11,
    }),
    make({
      id: "seed-library",
      title: "整理组件库",
      projectId: PROJECT_WORK,
      plannedDate: day(4),
      order: 12,
    }),
    make({
      id: "seed-lamp",
      title: "挑选床头灯",
      projectId: PROJECT_WORK,
      someday: true,
      order: 13,
    }),
    make({
      id: "seed-little-prince",
      title: "重读《小王子》",
      someday: true,
      order: 14,
    }),
    make({
      id: "seed-agenda",
      title: "整理下周会议议程",
      projectId: PROJECT_WORK,
      order: 15,
    }),
    make({
      id: "seed-okr",
      title: "复盘本月 OKR 进展",
      projectId: PROJECT_WORK,
      order: 16,
    }),
  ]

  return { tasks, projects, headings, tags, areas }
}
