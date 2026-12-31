import { expect, test } from "@playwright/test"
import { createTask, gotoApp, openView } from "./helpers"

test.describe("WHEN 计划/截止/今晚/某天", () => {
	test("WHEN-02 计划明天后出现在计划视图", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-计划明天任务")
		await row.dblclick()
		await page.getByLabel("安排日期").click()
		await page.locator('[data-picker-option="明天"]').click()
		await page.keyboard.press("Escape")
		await openView(page, "upcoming")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-计划明天任务" }).first()).toBeVisible()
	})

	test("WHEN-03 今晚任务进今天视图", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-今晚任务")
		await row.dblclick()
		await page.getByLabel("安排日期").click()
		await page.locator('[data-picker-option="今晚"]').click()
		await page.keyboard.press("Escape")
		await openView(page, "today")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-今晚任务" }).first()).toBeVisible()
	})

	test("WHEN-05 某天任务进某天视图且保留项目", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-某天任务")
		await row.dblclick()
		await page.getByLabel("安排日期").click()
		await page.locator('[data-picker-option="某天"]').click()
		await page.keyboard.press("Escape")
		await openView(page, "someday")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-某天任务" }).first()).toBeVisible()
	})

	test("WHEN-06 收件箱任务设截止日期后仍在收件箱（主人裁定 2026-12-31）", async ({ page }) => {
		await gotoApp(page)
		await openView(page, "inbox")
		const row = await createTask(page, "E2E-截止收件箱任务")
		await row.dblclick()
		await page.getByRole("button", { name: "截止日期", exact: true }).click()
		await page.locator('[data-picker-option="明天"]').click()
		await page.keyboard.press("Escape")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-截止收件箱任务" })).toBeVisible()
		// 刷新后仍在（存量迁移同样生效）
		await page.reload()
		await openView(page, "inbox")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-截止收件箱任务" })).toBeVisible()
	})

	test.fixme("WHEN-04 截止逾期徽标", async () => {
		// 编辑器截止日期选择的日历交互依赖具体面板结构，当前以单元测试覆盖；Things 3 侧该路径也未自动化（见 E2E-CASES.md WHEN-04）
	})
})
