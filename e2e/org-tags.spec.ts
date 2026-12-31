import { expect, test } from "@playwright/test"
import { createTask, gotoApp, openView } from "./helpers"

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

	test("PROJECT-DELETE 删除项目：任务保留、撤销恢复、刷新持久（主人裁定 2026-12-31）", async ({ page }) => {
		await gotoApp(page)
		// 新建项目 + 一个任务
		await page.getByRole("button", { name: "新建列表" }).click()
		await page.getByRole("menuitem", { name: /新建项目/ }).click()
		const title = page.getByLabel("项目名称")
		await title.fill("E2E-待删项目")
		await title.blur() // 退出标题聚焦，否则 "n" 快捷键被输入框吞掉
		await createTask(page, "E2E-项目内任务")
		await page.waitForTimeout(400)
		// 菜单 → 删除项目… → 确认对话框 → 删除项目
		await page.getByRole("button", { name: "列表选项" }).click()
		await page.getByRole("menuitem", { name: "删除项目…" }).click()
		const dialog = page.locator('[role="dialog"]')
		await expect(dialog).toBeVisible()
		await expect(dialog).toContainText("删除项目「E2E-待删项目」？")
		await dialog.getByRole("button", { name: "删除项目" }).click()
		// 项目消失（导航回今天），任务仍在（收件箱）
		await expect(page.locator("aside").getByText("E2E-待删项目")).toHaveCount(0)
		await openView(page, "inbox")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-项目内任务" })).toBeVisible()
		// 撤销（通知按钮）：项目与任务归属恢复
		await page.getByRole("button", { name: "撤销" }).click()
		await expect(page.locator("aside").getByText("E2E-待删项目")).toBeVisible()
		await page.locator("aside").getByText("E2E-待删项目").click()
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-项目内任务" })).toBeVisible()
		// 再次删除并刷新：持久
		await page.getByRole("button", { name: "列表选项" }).click()
		await page.getByRole("menuitem", { name: "删除项目…" }).click()
		await dialog.getByRole("button", { name: "删除项目" }).click()
		await expect(page.locator("aside").getByText("E2E-待删项目")).toHaveCount(0)
		await page.reload()
		await expect(page.locator("aside").getByText("E2E-待删项目")).toHaveCount(0)
		await openView(page, "inbox")
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-项目内任务" })).toBeVisible()
	})

	test("PROJECT-LAYOUT 项目页头部顺序：标题→备注→筛选条→列表；筛选条纯文字", async ({ page }) => {
		await gotoApp(page)
		await page.locator("aside").getByText("行前准备").click()
		const notes = page.getByLabel("项目备注")
		const filterRow = page.locator('[data-testid="tag-filter-row"]')
		// 顺序：备注在筛选条之前，二者都在任务行之前
		const notesBox = await notes.boundingBox()
		const rowBox = await filterRow.boundingBox()
		expect(notesBox!.y).toBeLessThan(rowBox!.y)
		// 筛选条为纯文字 chips：无彩色小圆点（TagDot）
		await expect(filterRow.locator("svg, [data-tag-dot]")).toHaveCount(0)
		// 全部选中态为灰底胶囊
		await expect(filterRow.locator('[data-filter-tag="all"]')).toHaveAttribute("aria-pressed", "true")
	})

	test("PROJECT-HEADING 蓝色标题+菜单：重命名/删除/撤销", async ({ page }) => {
		await gotoApp(page)
		await page.locator("aside").getByText("行前准备").click()
		// 蓝色强调标题（不再是黑色+下边框）
		const heading = page.getByRole("heading", { name: "交通" })
		await expect(heading).toBeVisible()
		const color = await heading.evaluate((el) => getComputedStyle(el).color)
		expect(color).not.toBe("rgb(0, 0, 0)")
		// hover 出现 ⋯ 菜单 → 重命名分组
		const section = page.locator("section").filter({ has: heading })
		await section.locator('[data-heading-menu]').click()
		await page.getByRole("menuitem", { name: "重命名分组…" }).click()
		const rename = page.getByLabel("分组名称")
		await expect(rename).toBeVisible()
		await rename.fill("交通与接驳")
		await rename.press("Enter")
		await expect(page.getByRole("heading", { name: "交通与接驳" })).toBeVisible()
		// 删除分组 → 确认 → 任务保留（订去程机票回项目无分组区），撤销恢复
		await section.locator('[data-heading-menu]').click()
		await page.getByRole("menuitem", { name: "删除分组…" }).click()
		const dialog = page.locator('[role="dialog"]')
		await expect(dialog).toContainText("删除分组「交通与接驳」？")
		await dialog.getByRole("button", { name: "删除分组" }).click()
		await expect(page.getByRole("heading", { name: "交通与接驳" })).toHaveCount(0)
		await expect(page.locator("[data-task-row]").filter({ hasText: "订去程机票" }).first()).toBeVisible()
		await page.getByRole("button", { name: "撤销" }).click()
		await expect(page.getByRole("heading", { name: "交通与接驳" })).toBeVisible()
		await expect(page.locator("[data-task-row]").filter({ hasText: "订去程机票" }).first()).toBeVisible()
		// 分组内计划日期胶囊（项目页任务行）
		const row = page.locator("[data-task-row]").filter({ hasText: "订去程机票" }).first()
		if (await row.locator("[data-plan-pill]").count()) {
			await expect(row.locator("[data-plan-pill]")).toBeVisible()
		}
	})

	test("PROJECT-DOCK 项目页底栏：新建标题按钮与完成/复制项目菜单（主人裁定 2026-12-31）", async ({ page }) => {
		await gotoApp(page)
		await page.locator("aside").getByText("行前准备").click()
		const dock = page.locator('[data-testid="bottom-dock"]')
		// 方框 +（新建标题）：无需选中任务即可新建分组 → dialog → 新分组出现
		await dock.locator('[aria-label="新建标题"]').click()
		const dialog = page.locator('[role="dialog"]')
		await expect(dialog).toBeVisible()
		await dialog.getByLabel("分组名称").fill("E2E-底栏新分组")
		await dialog.getByRole("button", { name: "新建分组" }).click()
		await expect(page.getByRole("heading", { name: "E2E-底栏新分组" })).toBeVisible()
		// 底栏固定 5 钮：新建待办事项/新建标题/安排日期/移动到项目/搜索（无第 6 个「设置分组」）
		await expect(dock.locator('[aria-label="新建待办事项"]')).toBeVisible()
		await expect(dock.locator('[aria-label="新建标题"]')).toBeVisible()
		await expect(dock.locator('[aria-label="安排日期"]')).toBeVisible()
		await expect(dock.locator('[aria-label="移动到项目"]')).toBeVisible()
		await expect(dock.locator('[aria-label="搜索"]')).toBeVisible()
		await expect(dock.locator('[aria-label="设置分组"]')).toHaveCount(0)
		// 新建待办事项在项目页归属当前项目（且带聚焦任务时进入同分组）
		const groupedRow = page.locator("[data-task-row]").filter({ hasText: "订去程机票" }).first()
		await groupedRow.click()
		await dock.locator('[aria-label="新建待办事项"]').click()
		const title = page.getByLabel("任务标题")
		await expect(title).toBeVisible()
		await title.fill("E2E-底栏同分组任务")
		await title.press("Enter")
		// 编辑器关闭后新任务行在项目内
		await expect(page.locator("[data-task-row]").filter({ hasText: "E2E-底栏同分组任务" })).toBeVisible()
		// ⋯ 菜单：完成项目 → 项目从侧栏消失；撤销恢复
		await page.getByRole("button", { name: "列表选项" }).click()
		await page.getByRole("menuitem", { name: "完成项目" }).click()
		await expect(page.locator("aside").getByText("行前准备")).toHaveCount(0)
		// 其它项目（领域「工作」）仍在侧栏
		await expect(page.locator("aside").getByRole("button", { name: "工作 1" })).toBeVisible()
		await page.getByRole("button", { name: "撤销" }).click()
		await expect(page.locator("aside").getByText("行前准备")).toBeVisible()
		// 刷新持久：完成后撤销的项目数据完整
		await page.reload()
		await expect(page.locator("aside").getByText("行前准备")).toBeVisible()
		// 撤销后视图停在今天，回项目页再测复制
		await page.locator("aside").getByText("行前准备").click()
		// 复制项目 → 同名副本插入侧栏（两行同名），撤销移除副本
		await page.getByRole("button", { name: "列表选项" }).click()
		await page.getByRole("menuitem", { name: "复制项目" }).click()
		await expect(page.locator("aside").getByText("行前准备")).toHaveCount(2)
		await page.getByRole("button", { name: "撤销" }).click()
		await expect(page.locator("aside").getByText("行前准备")).toHaveCount(1)
		// 日志簿已完成项目条目（主人裁定 2026-12-31）：完成 → 日志簿出现 → 点击打开 → 重新打开恢复
		await page.getByRole("button", { name: "列表选项" }).click()
		await page.getByRole("menuitem", { name: "完成项目" }).click()
		await openView(page, "logbook")
		const entry = page.locator("[data-logbook-project]").first()
		await expect(entry).toBeVisible()
		await expect(entry).toContainText("行前准备")
		await entry.click()
		await expect(page.getByLabel("项目名称")).toHaveValue("行前准备")
		// 菜单「重新打开项目」→ 恢复侧栏，日志簿条目消失
		await page.getByRole("button", { name: "列表选项" }).click()
		await page.getByRole("menuitem", { name: "重新打开项目" }).click()
		await expect(page.locator("aside").getByText("行前准备")).toBeVisible()
		await openView(page, "logbook")
		await expect(page.locator("[data-logbook-project]")).toHaveCount(0)
		// 再完成 → 日志簿出现 → 回项目页用 ⌘Z 撤销 → 恢复且日志簿条目消失
		await page.locator("aside").getByText("行前准备").click()
		await page.getByRole("button", { name: "列表选项" }).click()
		await page.getByRole("menuitem", { name: "完成项目" }).click()
		await openView(page, "logbook")
		await expect(page.locator("[data-logbook-project]").first()).toBeVisible()
		// sonner 会堆叠多条可撤销 toast，点最新一条即可
		await page.getByRole("button", { name: "撤销" }).first().click()
		await expect(page.locator("aside").getByText("行前准备")).toBeVisible()
		await openView(page, "logbook")
		await expect(page.locator("[data-logbook-project]")).toHaveCount(0)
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

	test("FILTER-01 顶栏标签筛选（今天视图）与任务行胶囊", async ({ page }) => {
		await gotoApp(page)
		await openView(page, "today")
		const bar = page.getByRole("group", { name: "按标签筛选" })
		await expect(bar).toBeVisible()
		// chips: 全部 + seed 的四个标签
		await expect(bar.locator('[data-filter-tag="all"]')).toBeVisible()
		await expect(bar.locator('[data-filter-tag]')).toHaveCount(5)
		// 任务行标签为描边胶囊样式（rounded-full + border）
		const focusRow = page.locator('[data-task-row]').filter({ hasText: "整理本周用户访谈记录" })
		// 标签胶囊在标题行内：与标题同一 flex 容器（紧邻标题与小图标），不在右侧元数据区
		const pill = focusRow.locator("span.rounded-full.border:visible", { hasText: "专注" }).first()
		await expect(pill).toBeVisible()
		const pillBox = await pill.boundingBox()
		const rowBox = await focusRow.boundingBox()
		expect(pillBox!.y).toBeLessThan(rowBox!.y + rowBox!.height / 2)
		// 点 出行 → 只剩机票行
		await bar.locator('[data-filter-tag="tag-travel"]').click()
		const rows = page.locator('[data-task-row]')
		await expect(rows.filter({ hasText: "订去程机票" })).toBeVisible()
		await expect(rows.filter({ hasText: "整理本周用户访谈记录" })).toHaveCount(0)
		await expect(bar.locator('[data-filter-tag="tag-travel"]')).toHaveAttribute("aria-pressed", "true")
		// 再点同一标签 → 取消筛选
		await bar.locator('[data-filter-tag="tag-travel"]').click()
		await expect(rows.filter({ hasText: "整理本周用户访谈记录" })).toBeVisible()
		// 全部 清除
		await bar.locator('[data-filter-tag="tag-focus"]').click()
		await expect(rows.filter({ hasText: "回复设计评审邮件" })).toHaveCount(0)
		await bar.locator('[data-filter-tag="all"]').click()
		await expect(rows.filter({ hasText: "回复设计评审邮件" })).toBeVisible()
		// 切换视图后筛选重置为全部
		await bar.locator('[data-filter-tag="tag-reading"]').click()
		await expect(rows.filter({ hasText: "读完《设计心理学》第三章" })).toBeVisible()
		await expect(rows.filter({ hasText: "整理本周用户访谈记录" })).toHaveCount(0)
		await openView(page, "inbox")
		await openView(page, "today")
		await expect(rows.filter({ hasText: "整理本周用户访谈记录" })).toBeVisible()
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

	test("TAG-01b 任务标签单选（编辑器标签面板）：点选替换、再点取消", async ({ page }) => {
		await gotoApp(page)
		const row = await createTask(page, "E2E-标签任务X")
		await row.dblclick()
		const openPanel = async () => {
			// 选过标签后入口变成「编辑标签」，未选时是「标签」
			await page.getByLabel("编辑标签").or(page.getByLabel("标签", { exact: true })).first().click()
			return page.locator('[cmdk-root]')
		}
		// 首次选择：点「工作」即设为唯一自身标签，面板关闭
		let panel = await openPanel()
		await panel.locator('[cmdk-item]').filter({ hasText: "工作" }).first().click()
		await expect(panel).toHaveCount(0)
		await expect(row.getByText("#工作").or(page.getByLabel("编辑标签")).first()).toBeVisible()
		// 重开：工作带选中态，且同一时刻仅一个选中
		panel = await openPanel()
		await expect(panel.locator('[cmdk-item][data-checked]').filter({ hasText: "工作" })).toHaveCount(1)
		await expect(panel.locator('[cmdk-item][data-checked]')).toHaveCount(1)
		// 选 专注 → 替换（不叠加），面板关闭
		await panel.locator('[cmdk-item]').filter({ hasText: "专注" }).first().click()
		await expect(panel).toHaveCount(0)
		await expect(row.getByText("#专注").or(page.getByLabel("编辑标签")).first()).toBeVisible()
		// 重开确认只有 专注 选中
		panel = await openPanel()
		await expect(panel.locator('[cmdk-item][data-checked]').filter({ hasText: "专注" })).toHaveCount(1)
		await expect(panel.locator('[cmdk-item][data-checked]')).toHaveCount(1)
		// 再点当前标签 → 清空自身标签
		await panel.locator('[cmdk-item]').filter({ hasText: "专注" }).first().click()
		await expect(panel).toHaveCount(0)
		await page.keyboard.press("Escape")
		await expect(row.getByText("#专注")).toHaveCount(0)
		await expect(row.getByText("#工作")).toHaveCount(0)
	})

	test.fixme("TASK-06 标签视图可达", async () => {
		// 标签区默认隐藏（对齐 Things 3），开关在设置弹层内，交互链路长；
		// 标签视图功能已由 TAG-01/01b 与 TagManager 覆盖，此处跳过（E2E-CASES.md TAG-02）。
	})
})
