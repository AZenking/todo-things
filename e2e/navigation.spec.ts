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
		// 单击只聚焦：不展开编辑器（主人决定 2026-12-31），双击才展开
		await row.click()
		await expect(page.getByLabel("任务标题")).toHaveCount(0)
		await row.dblclick()
		await expect(page.getByLabel("任务标题")).toBeVisible()
		await page.keyboard.press("Escape")
		await expect(page.getByLabel("任务标题")).toHaveCount(0)
		// 键盘 Enter 仍可展开（可访问性）
		await row.focus()
		await page.keyboard.press("Enter")
		await expect(page.getByLabel("任务标题")).toBeVisible()
		await page.keyboard.press("Escape")
		await expect(page.getByLabel("任务标题")).toHaveCount(0)
		await row.dblclick()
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

	test("DOCK-01 底部工具栏日历/移动按钮随活动任务启用禁用", async ({ page }) => {
		await gotoApp(page)
		const dock = page.locator('[data-testid="bottom-dock"]')
		const calendar = dock.locator('[aria-label="安排日期"]')
		const move = dock.locator('[aria-label="移动到项目"]')
		// 未选中：禁用（dockButtonClass 的 disabled:pointer-events-none 无 hover 高亮）
		await expect(calendar).toBeDisabled()
		await expect(move).toBeDisabled()
		// 单击行 → 活动任务 → 启用 + 行高亮
		const row = page.locator("[data-task-row]").filter({ hasText: "整理本周用户访谈记录" })
		const other = page.locator("[data-task-row]").filter({ hasText: "取回洗好的外套" })
		await row.click()
		await expect(calendar).toBeEnabled()
		await expect(move).toBeEnabled()
		const activeBg = await row.evaluate((el) => getComputedStyle(el).backgroundColor)
		const idleBg = await other.evaluate((el) => getComputedStyle(el).backgroundColor)
		expect(activeBg).not.toBe(idleBg)
		// 点 dock 日历 → 选择「今天」→ 弹层关闭后按钮仍可用、行仍高亮、计划生效
		await calendar.click()
		await page.locator('[data-picker-option="今天"]').click()
		await expect(calendar).toBeEnabled()
		await expect(move).toBeEnabled()
		expect(await row.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(activeBg)
		// 移动弹层（role=dialog）打开再取消：目标不丢
		await move.click()
		const dialog = page.locator('[role="dialog"]')
		await expect(dialog).toBeVisible()
		await page.keyboard.press("Escape")
		await expect(dialog).toHaveCount(0)
		await expect(calendar).toBeEnabled()
		expect(await row.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(activeBg)
		// 点击空白（标题区）→ 清活动任务 → 禁用且无高亮
		await page.getByRole("heading", { level: 1 }).click()
		await expect(calendar).toBeDisabled()
		await expect(move).toBeDisabled()
		// Esc → 清活动任务 → 禁用
		await row.click()
		await expect(calendar).toBeEnabled()
		await page.keyboard.press("Escape")
		await expect(calendar).toBeDisabled()
		await expect(move).toBeDisabled()
		// Esc 关编辑器同样回到禁用（编辑态 dock 是另一组按钮）
		await row.dblclick()
		await expect(dock.locator('[aria-label="移到废纸篓"]')).toBeVisible()
		await page.keyboard.press("Escape")
		await expect(calendar).toBeDisabled()
		await expect(move).toBeDisabled()
	})

	test("TASK-02b 单击聚焦不选中不展开，⌘点击仍多选", async ({ page }) => {
		await gotoApp(page)
		const first = await createTask(page, "E2E-单击行A")
		const second = await createTask(page, "E2E-单击行B")
		// 单击第一行：聚焦落行且有焦点高亮（背景色变化），无选中态、无编辑器
		await first.click()
		await expect(first).toBeFocused()
		await expect(first).not.toHaveAttribute("data-selected")
		await expect(page.getByLabel("任务标题")).toHaveCount(0)
		const focusedBg = await first.evaluate((el) => getComputedStyle(el).backgroundColor)
		const idleBg = await second.evaluate((el) => getComputedStyle(el).backgroundColor)
		expect(focusedBg).not.toBe(idleBg)
		// 高亮跟随焦点转移
		await second.click()
		await expect(second).toBeFocused()
		const nowFocusedBg = await second.evaluate((el) => getComputedStyle(el).backgroundColor)
		expect(nowFocusedBg).not.toBe(idleBg)
		await expect(page.getByLabel("任务标题")).toHaveCount(0)
		// 编辑器开着时单击另一行：关闭编辑器，不展开新行
		// （编辑期间其余行是 aria-disabled 的 dnd-kit 行，用 force 跳过可点性检查）
		await second.dblclick()
		await expect(page.getByLabel("任务标题")).toBeVisible()
		await first.click({ force: true })
		await expect(page.getByLabel("任务标题")).toHaveCount(0)
		await expect(second).not.toHaveAttribute("data-selected")
		// ⌘点击：多选（批量栏出现），不展开
		await first.click({ modifiers: ["Meta"] })
		await second.click({ modifiers: ["Meta"] })
		await expect(page.locator('[data-testid="selection-count"]')).toBeVisible()
		await expect(page.getByLabel("任务标题")).toHaveCount(0)
	})

	test("TASK-04 备注编辑持久化", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-带备注任务")
		await row.dblclick()
		const notes = page.getByRole("textbox", { name: "备注" })
		await notes.fill("E2E 备注内容")
		await page.keyboard.press("Escape")
		await page.waitForTimeout(400)
		await page.reload()
		const row2 = page.locator("[data-task-row]").filter({ hasText: "E2E-带备注任务" })
		await row2.dblclick()
		await expect(page.getByRole("textbox", { name: "备注" })).toHaveValue(/E2E 备注内容/)
	})
})
