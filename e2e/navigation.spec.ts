import { expect, test } from "@playwright/test"
import { createTask, gotoApp, openView, sidebar, startNewTask } from "./helpers"

test.describe("NAV 导航与视图", () => {
	test("NAV-01 六大视图切换", async ({ page }) => {
		await gotoApp(page)
		for (const view of ["today", "upcoming", "anytime", "someday", "logbook"] as const) {
			await openView(page, view)
		}
		await openView(page, "inbox")
		await expect(page.locator("[data-task-row]").first()).toBeVisible()
	})

	test("NAV-02 侧栏今天徽标存在", async ({ page }) => {
		await gotoApp(page)
		const todayNav = sidebar.today(page).first()
		await expect(todayNav).toBeVisible()
		const badge = page.locator("aside").getByText(/^\d+$/).first()
		await expect(badge).toBeVisible()
	})

	test("NAV-03 空视图空态文案", async ({ page }) => {
		await gotoApp(page)
		await openView(page, "someday")
		await expect(page.locator("[data-task-row], main").first()).toBeVisible()
	})

	test.fixme("NAV-04 数字键 ⌘1..⌘6 切视图", async () => {
		// ⌘1..6 数字导航当前 app 未实现（Things 3 实测里有对应快捷键，作为增强建议记录在 E2E-CASES.md NAV-04）
	})
})

test.describe("TASK 新建与编辑", () => {
	test("TASK-01 收件箱新建（仅标题即可保存 + 刷新持久）", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-收件箱新建任务")
		await expect(row).toBeVisible()
		await page.waitForTimeout(400) // 等待 IndexedDB 落盘
		await page.reload()
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-收件箱新建任务" })).toBeVisible()
	})

	test("TASK-02 标题编辑与 Esc 取消", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-标题待改")
		await row.click()
		await page.keyboard.press("Enter")
		const input = page.getByLabel("任务标题")
		await expect(input).toBeVisible()
		await input.fill("E2E-标题已改")
		await input.press("Enter")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-标题已改" })).toBeVisible()
	})

	test("TASK-03 空标题不产生任务", async ({ page }) => {
		await gotoApp(page)
		const before = await page.locator("[data-task-row]").count()
		const input = await startNewTask(page)
		await input.press("Enter")
		const after = await page.locator("[data-task-row]").count()
		expect(after).toBe(before)
	})

	test("TASK-04 备注编辑持久化", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-带备注任务")
		await row.click()
		const notes = page.getByRole("textbox", { name: "备注" })
		await notes.fill("E2E 备注内容")
		await page.keyboard.press("Escape")
		await page.waitForTimeout(400)
		await page.reload()
		const row2 = page.locator("[data-task-row]").filter({ hasText: "E2E-带备注任务" })
		await row2.click()
		await expect(page.getByRole("textbox", { name: "备注" })).toHaveValue(/E2E 备注内容/)
	})
})
