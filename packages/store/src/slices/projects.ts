import { clone, type Heading, type Project } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"
import { clearDraftTimer } from "./editing"

export function createProjectActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "createProject" | "updateProject" | "createHeading" | "resetSampleData"> {
  return {
    createProject: async () => {
      if (!ctx.get().closeEditor()) return null
      const maxOrder = ctx.get().projects.reduce((max, project) => Math.max(max, project.order), -1)
      const project: Project = {
        id: ctx.deps.newId(),
        name: "",
        notes: "",
        order: maxOrder + 1,
        createdAt: ctx.deps.now(),
      }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putProject(clone(project)))
      } catch {
        ctx.notify({ type: "error", message: "新建项目保存失败，请重试" })
        return null
      }
      ctx.coordinator.markProjectPersisted(project)
      ctx.set((state) => ({
        projects: [...state.projects, project],
        view: { type: "project", projectId: project.id },
        selectedId: null,
        editingId: null,
        editorError: null,
        focusProjectTitleId: project.id,
        mobileNavOpen: false,
      }))
      return project.id
    },

    updateProject: (id, patch) => {
      const state = ctx.get()
      const project = state.projects.find((item) => item.id === id)
      if (!project) return
      const updated: Project = { ...project, ...patch }
      ctx.set({ projects: state.projects.map((item) => (item.id === id ? updated : item)) })
      ctx.coordinator.saveProjectSoon(id)
    },

    createHeading: async (projectId, name) => {
      const trimmed = name.trim()
      const state = ctx.get()
      const existing = state.headings.find(
        (heading) => heading.projectId === projectId && heading.name.trim() === trimmed,
      )
      if (existing) return existing.id
      const projectHeadings = state.headings.filter((heading) => heading.projectId === projectId)
      const maxOrder = projectHeadings.reduce((max, heading) => Math.max(max, heading.order), -1)
      const heading: Heading = { id: ctx.deps.newId(), projectId, name: trimmed, order: maxOrder + 1 }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putHeading(clone(heading)))
      } catch {
        ctx.notify({ type: "error", message: "保存分组失败，请重试" })
        return null
      }
      ctx.set((current) => ({ headings: [...current.headings, heading] }))
      return heading.id
    },

    resetSampleData: async () => {
      clearDraftTimer(ctx)
      await ctx.coordinator.prepareReplace()
      const seed = ctx.deps.seed()
      try {
        await ctx.deps.storage.seed(seed)
      } catch {
        ctx.notify({ type: "error", message: "重置失败，请重试" })
        return
      }
      ctx.coordinator.prime({
        tasks: seed.tasks,
        projects: seed.projects,
        headings: seed.headings,
        tags: seed.tags,
        sortOrders: {},
        seeded: true,
      })
      ctx.set({
        tasks: seed.tasks,
        projects: seed.projects,
        headings: seed.headings,
        tags: seed.tags,
        sortOrders: {},
        view: { type: "today" },
        editingId: null,
        draft: null,
        selectedId: null,
        editorError: null,
        expandedAnytime: {},
        undoStack: [],
        moveDialogTaskId: null,
        headingDialog: null,
        confirmDialog: null,
        focusProjectTitleId: null,
        today: ctx.deps.today(),
      })
      ctx.notify({ type: "success", message: "已重置示例数据" })
    },
  }
}
