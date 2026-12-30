import { expect, test } from "@playwright/test"
import { createTask, gotoApp, openView } from "./helpers"

test.describe("COMPLETE 完成/撤销/日志簿/废纸篓", () => {
	test("COMPLETE-01 完成后 ghost 淡出并移出视图（2s）", async ({ page }) => {
		await gotoApp(page)
		const title = "E2E-完成淡出任务"
		const row = await createTask(page, title)
		await row.getByRole("checkbox").click()
		// ghost 阶段：行还在（当前 app 设计：2 秒延迟淡出，无 toast）
		await expect(row).toBeVisible()
		await expect(row.getByRole("checkbox")).toBeChecked()
		// 2.3 秒后行应已移出
		await expect(row).not.toBeVisible({ timeout: 3_500 })
	})

	test("COMPLETE-02 完成进入日志簿（带完成状态）", async ({ page }) => {
		await gotoApp(page)
		const title = "E2E-日志簿任务"
		const row = await createTask(page, title)
		await row.getByRole("checkbox").click()
		await page.waitForTimeout(2_400)
		await openView(page, "logbook")
		await expect(page.locator("[data-task-row]").filter({ hasText: title }).first()).toBeVisible()
	})

	test("COMPLETE-03 ⌘Z 撤销完成", async ({ page }) => {
		await gotoApp(page)
		const title = "E2E-撤销完成任务"
		const row = await createTask(page, title)
		await row.getByRole("checkbox").click()
		await page.waitForTimeout(2_400)
		await page.keyboard.press("Meta+z")
		// 回到当前视图应重新可见（或至少行存在）
		await expect(page.locator("[data-task-row]").filter({ hasText: title }).first()).toBeVisible()
	})

	test("COMPLETE-05 删除进废纸篓，废纸篓入口出现，可恢复", async ({ page }) => {
		await gotoApp(page)
		const title = "E2E-删除恢复任务"
		const row = await createTask(page, title)
		// 右键上下文菜单 → 移到废纸篓
		await page.waitForTimeout(300)
		await row.click({ button: "right" })
		await page.getByRole("menuitem", { name: /移到废纸篓|删除任务/ }).first().click()
		await expect(page.locator("[data-task-row]").filter({ hasText: title })).toHaveCount(0)
		await openView(page, "trash")
		await expect(page.locator("[data-task-row]").filter({ hasText: title }).first()).toBeVisible()
		// 恢复（行内恢复按钮 hover 才显示）
		const trashedRow = page.locator("[data-task-row]").filter({ hasText: title }).first()
		await trashedRow.hover()
		await trashedRow.getByRole("button", { name: "恢复任务" }).click({ force: true })
		await expect(page.locator("[data-task-row]").filter({ hasText: title })).toHaveCount(0)
	})
})
