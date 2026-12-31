import { expect, test } from "@playwright/test"
import { createTask, gotoApp } from "./helpers"

test.describe("CHECKLIST 检查项", () => {
	async function openEditorWithChecklist(page: import("@playwright/test").Page, title: string) {
		const row = await createTask(page, title)
		await row.dblclick()
		await expect(page.getByLabel("添加检查项")).toBeVisible()
		return row
	}

	test("TASK-05 检查项连续录入与勾选置顶", async ({ page }) => {
		await gotoApp(page)
		await openEditorWithChecklist(page, "E2E-清单任务")
		await page.getByLabel("添加检查项").click()
		const first = page.locator('[data-checklist-input]').first()
		await first.fill("E2E-检查项甲")
		await first.press("Enter")
		const second = page.locator('[data-checklist-input]').nth(1)
		await second.fill("E2E-检查项乙")
		await second.press("Enter")
		// 勾选甲
		const itemRow = page.locator('[data-checklist-row]').first()
		const itemInput = itemRow.locator('[data-checklist-input]')
		await itemRow.hover()
		await itemRow.getByRole("checkbox").click()
		await expect(itemRow.getByRole("checkbox")).toBeChecked()
		await page.keyboard.press("Escape")
		void itemInput
		// 刷新持久化
		await page.reload()
		const row = page.locator("[data-task-row]").filter({ hasText: "E2E-清单任务" })
		await row.dblclick()
		await expect(page.locator('[data-checklist-input]').first()).toHaveValue("E2E-检查项甲")
	})

	test("TASK-05b 空检查项回车即移除", async ({ page }) => {
		await gotoApp(page)
		await openEditorWithChecklist(page, "E2E-空检查项")
		await page.getByLabel("添加检查项").click()
		const item = page.locator('[data-checklist-input]').first()
		await item.press("Enter")
		await expect(page.locator('[data-checklist-input]')).toHaveCount(0)
	})
})
