import { clone, type Tag, type UndoEntry } from "@todo-things/core"
import type { StoreContext } from "../context"
import type { AppStoreActions } from "../types"

/**
 * Tag management. Renames and color/order changes are single-row writes; deletion strips
 * every reference (tasks, projects, areas) inside the same transaction so no entity can
 * keep pointing at a removed tag. Deletion supports undo because the entry snapshots
 * every touched entity.
 */
export function createTagActions(
  ctx: StoreContext,
): Pick<AppStoreActions, "createTag" | "renameTag" | "setTagColor" | "deleteTag"> {
  const nextTagOrder = (): number => {
    const orders = ctx.get().tags.map((tag) => tag.order ?? Number.MAX_SAFE_INTEGER)
    return orders.length > 0 ? Math.max(...orders) + 1 : 0
  }

  return {
    createTag: async (name) => {
      const trimmed = name.trim()
      if (!trimmed) return null
      const existing = ctx.get().tags.find((tag) => tag.name === trimmed)
      if (existing) return existing.id
      const tag: Tag = { id: ctx.deps.newId(), name: trimmed, order: nextTagOrder() }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putTag(clone(tag)))
      } catch {
        ctx.notify({ type: "error", message: "保存标签失败，请重试" })
        return null
      }
      ctx.set((current) => ({ tags: [...current.tags, tag] }))
      return tag.id
    },

    renameTag: async (id, name) => {
      const trimmed = name.trim()
      const state = ctx.get()
      const tag = state.tags.find((item) => item.id === id)
      if (!tag || !trimmed || trimmed === tag.name) return
      if (state.tags.some((item) => item.id !== id && item.name === trimmed)) {
        ctx.notify({ type: "error", message: "已存在同名标签" })
        return
      }
      const updated: Tag = { ...tag, name: trimmed }
      try {
        await ctx.deps.storage.transaction((tx) => tx.putTag(clone(updated)))
      } catch {
        ctx.notify({ type: "error", message: "重命名标签保存失败，请重试" })
        return
      }
      ctx.set((current) => ({ tags: current.tags.map((item) => (item.id === id ? updated : item)) }))
    },

    setTagColor: async (id, color) => {
      const state = ctx.get()
      const tag = state.tags.find((item) => item.id === id)
      if (!tag) return
      const updated: Tag = { ...tag }
      if (color === null) delete updated.color
      else updated.color = color
      try {
        await ctx.deps.storage.transaction((tx) => tx.putTag(clone(updated)))
      } catch {
        ctx.notify({ type: "error", message: "标签颜色保存失败，请重试" })
        return
      }
      ctx.set((current) => ({ tags: current.tags.map((item) => (item.id === id ? updated : item)) }))
    },

    deleteTag: async (id) => {
      const state = ctx.get()
      const tag = state.tags.find((item) => item.id === id)
      if (!tag) return
      const taggedTasks = state.tasks.filter((task) => task.tagIds.includes(id))
      const taggedProjects = state.projects.filter((project) => project.tagIds.includes(id))
      const taggedAreas = state.areas.filter((area) => area.tagIds.includes(id))

      ctx.coordinator.cancelTaskTimers(taggedTasks.map((task) => task.id))
      await ctx.coordinator.waitForIdle()
      try {
        await ctx.deps.storage.transaction(async (tx) => {
          await tx.deleteTag(id)
          for (const task of taggedTasks) {
            await tx.putTask({ ...task, tagIds: task.tagIds.filter((tagId) => tagId !== id) })
          }
          for (const project of taggedProjects) {
            await tx.putProject({ ...project, tagIds: project.tagIds.filter((tagId) => tagId !== id) })
          }
          for (const area of taggedAreas) {
            await tx.putArea({ ...area, tagIds: area.tagIds.filter((tagId) => tagId !== id) })
          }
        })
      } catch {
        ctx.notify({ type: "error", message: "删除标签保存失败，请重试" })
        return
      }
      const cleanedTasks = taggedTasks.map((task) => ({
        ...task,
        tagIds: task.tagIds.filter((tagId) => tagId !== id),
      }))
      for (const task of cleanedTasks) ctx.coordinator.markTaskPersisted(task)
      for (const project of taggedProjects) {
        ctx.coordinator.markProjectPersisted({
          ...project,
          tagIds: project.tagIds.filter((tagId) => tagId !== id),
        })
      }
      for (const area of taggedAreas) {
        ctx.coordinator.markAreaPersisted({
          ...area,
          tagIds: area.tagIds.filter((tagId) => tagId !== id),
        })
      }

      ctx.set((current) => ({
        tags: current.tags.filter((item) => item.id !== id),
        tasks: current.tasks.map((task) =>
          task.tagIds.includes(id)
            ? { ...task, tagIds: task.tagIds.filter((tagId) => tagId !== id) }
            : task,
        ),
        projects: current.projects.map((project) =>
          project.tagIds.includes(id)
            ? { ...project, tagIds: project.tagIds.filter((tagId) => tagId !== id) }
            : project,
        ),
        areas: current.areas.map((area) =>
          area.tagIds.includes(id)
            ? { ...area, tagIds: area.tagIds.filter((tagId) => tagId !== id) }
            : area,
        ),
        undoStack: [
          ...current.undoStack.slice(-19),
          {
            label: "已删除标签",
            // Snapshots are the pre-clean originals so undo restores every reference.
            tasks: taggedTasks,
            projects: taggedProjects,
            areas: taggedAreas,
            tags: [tag],
          } satisfies UndoEntry,
        ],
        ...(current.view.type === "tag" && current.view.tagId === id
          ? { view: { type: "today" as const } }
          : {}),
      }))
      ctx.notify({
        type: "info",
        message: "已删除标签",
        description: `引用已从任务、项目和领域移除`,
        duration: 5500,
        action: {
          label: "撤销",
          run: () => {
            void ctx.get().undoLast()
          },
        },
      })
    },
  }
}
