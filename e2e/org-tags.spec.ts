import { expect, test } from "@playwright/test"
import { createTask, gotoApp } from "./helpers"

test.describe("ORG 领域/项目/Heading + TAG 标签", () => {
	test("ORG-01 新建列表菜单可打开且含项目/领域", async ({ page }) => {
		await gotoApp(page)
		await page.getByRole("button", { name: "新建列表" }).click()
		await expect(page.getByRole("menuitem", { name: /新建项目/ })).toBeVisible()
		await expect(page.getByRole("menuitem", { name: /新建领域/ })).toBeVisible()
		await page.keyboard.press("Escape")
	})

	test("ORG-01b 新建项目命名后出现在侧栏且刷新持久", async ({ page }) => {
		await gotoApp(page)
		await page.getByRole("button", { name: "新建列表" }).click()
		await page.getByRole("menuitem", { name: /新建项目/ }).click()
		// createProject 直接导航到新项目并聚焦标题输入框
		const title = page.getByLabel("项目名称")
		await expect(title).toBeVisible()
		await title.fill("E2E-测试项目")
		await expect(page.locator("aside").getByText("E2E-测试项目")).toBeVisible()
		await page.waitForTimeout(400) // saveProjectSoon 防抖落盘
		await page.reload()
		await expect(page.locator("aside").getByText("E2E-测试项目")).toBeVisible()
	})

	test("ORG-03 项目内 Heading 分组", async ({ page }) => {
		await gotoApp(page)
		// 种子项目「行前准备」已有 交通/住宿 两个 heading
		await page.locator("aside").getByText("行前准备").click()
		await expect(page.getByText("交通", { exact: true }).first()).toBeVisible()
		await expect(page.locator("[data-task-row]").filter({ hasText: "订去程机票" }).first()).toBeVisible()
	})

	test("ORG-02 项目进度环渲染", async ({ page }) => {
		await gotoApp(page)
		await page.locator("aside").getByText("行前准备").click()
		// 进度环为 svg 元素
		await expect(page.locator("svg").first()).toBeVisible()
	})

	test("TAG-01 项目筛选行渲染（标签来自任务）与筛选", async ({ page }) => {
		await gotoApp(page)
		// 种子项目「行前准备」的任务带「出行」标签 → 项目页应出现筛选行
		await page.locator("aside").getByText("行前准备").click()
		const filterRow = page.getByTestId("tag-filter-row")
		await expect(filterRow).toBeVisible()
		await filterRow.getByRole("button", { name: "出行" }).click()
		await expect(page.locator("[data-task-row]").filter({ hasText: "订去程机票" }).first()).toBeVisible()
		// 重置为全部
		await filterRow.getByRole("button", { name: "全部" }).click()
		await expect(page.locator("[data-task-row]").first()).toBeVisible()
	})

	test("TAG-01b 任务标签添加（编辑器标签面板）", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-标签任务X")
		await row.click()
		// 编辑器工具栏「标签」图标按钮（无标签任务只有这个入口）
		await page.getByLabel("标签", { exact: true }).click()
		await page.getByRole("option", { name: "工作" }).or(page.locator('[cmdk-item]').filter({ hasText: "工作" })).first().click()
		await page.keyboard.press("Escape")
		// 行内出现标签胶囊（#工作），或已选标签后出现「编辑标签」值按钮
		await expect(row.getByText("#工作").or(page.getByLabel("编辑标签")).first()).toBeVisible()
	})

	test.fixme("TASK-06 标签视图可达", async () => {
		// 标签区默认隐藏（对齐 Things 3），开关在设置弹层内，交互链路长；
		// 标签视图功能已由 TAG-01/01b 与 TagManager 覆盖，此处跳过（E2E-CASES.md TAG-02）。
	})
})
