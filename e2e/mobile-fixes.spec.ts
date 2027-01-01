import { expect, test, type Page } from "@playwright/test"
import { createTask, gotoApp } from "./helpers"
import {
	PHONE,
	freshInbox,
	openPhoneSettings,
	openPhoneView,
	phonePlus as plus,
	phoneRow as row,
	phoneRows as rows,
	rowCenter,
	titleInput,
} from "./phone"
import { center, hold, line, swipe, touchSequence, type Point } from "./touch"

/**
 * 手机端走查修复（MF）。判据只有三种：视口宽度（useIsMobile = Tailwind md 断点 48rem）、
 * 输入方式（pointerType）、悬停能力（CSS `(hover: none)`）。取舍依据见 E2E-CASES.md §14：
 * 五处交互取舍按「主人裁定 2027-01-01」保留原行为（触摸双击展开、多选时「+」常显、
 * 操作条保留快捷「取消」、手机顶栏保留主题按钮、Web 保留「提醒事项」说明）。
 */

const editor = (page: Page) => page.locator("[data-editor-root]")
const selectionBar = (page: Page) => page.getByTestId("selection-bar")
const sheet = (page: Page) => page.locator("[data-slot='dialog-content']")
const menu = (page: Page) => page.getByRole("menu")

/** Where the floating "+" normally sits; taps here must never create a task while it is hidden. */
async function plusSpot(page: Page): Promise<Point> {
	return center(await plus(page).boundingBox())
}

/** Two finger taps at one spot, well inside the 350ms / 40px double-tap window. */
async function doubleTap(page: Page, spot: Point) {
	await page.touchscreen.tap(spot.x, spot.y)
	await page.touchscreen.tap(spot.x, spot.y)
}

const left = (point: Point): Point => ({ x: point.x - 100, y: point.y })
const right = (point: Point): Point => ({ x: point.x + 100, y: point.y })

const highlightedRows = (page: Page) =>
	page.locator("[data-task-row].bg-hover, [data-task-row][data-selected]")

test.describe("MF 手机走查修复 · 触摸单击聚焦、双击展开", () => {
	test.use(PHONE)

	test("MF-01 触摸单击只聚焦高亮不展开；双击窗口内第二次轻点展开编辑器", async ({ page }) => {
		await freshInbox(page, "MF-甲", "MF-乙")
		const id = await row(page, "MF-甲").getAttribute("data-task-id")
		const spot = await rowCenter(page, "MF-甲")
		await page.touchscreen.tap(spot.x, spot.y)
		// Snapshot between the taps keeps them inside the window: focus + highlight, no editor.
		const afterFirstTap = await page.evaluate(() => ({
			editors: document.querySelectorAll("[data-editor-root]").length,
			highlighted: document.querySelectorAll("[data-task-row].bg-hover").length,
			rowFocused: document.activeElement?.hasAttribute("data-task-row") ?? false,
		}))
		await page.touchscreen.tap(spot.x, spot.y)
		expect(afterFirstTap).toEqual({ editors: 0, highlighted: 1, rowFocused: true })
		await expect(editor(page)).toBeVisible()
		await expect(editor(page)).toHaveAttribute("data-task-id", id!)
		await expect(titleInput(page)).toHaveValue("MF-甲")
		// The tapped row became the editor; its neighbour is untouched.
		await expect(row(page, "MF-甲")).toHaveCount(0)
		await expect(row(page, "MF-乙")).toBeVisible()
		await expect(selectionBar(page)).toBeHidden()
	})

	test("MF-02 已打开的编辑器再点标题不收起", async ({ page }) => {
		await freshInbox(page, "MF-丙")
		const spot = await rowCenter(page, "MF-丙")
		await doubleTap(page, spot)
		await expect(editor(page)).toBeVisible()
		// Same spot again: now the editor card. Still open, same task.
		await page.touchscreen.tap(spot.x, spot.y)
		await expect(editor(page)).toBeVisible()
		await expect(titleInput(page)).toHaveValue("MF-丙")
		// Inside the editor (notes): still open.
		await editor(page).getByLabel("备注").tap()
		await expect(editor(page)).toBeVisible()
		await expect(titleInput(page)).toHaveValue("MF-丙")
	})

	test("MF-03 间隔超过双击窗口的两次轻点不展开", async ({ page }) => {
		await freshInbox(page, "MF-丁")
		const spot = await rowCenter(page, "MF-丁")
		await page.touchscreen.tap(spot.x, spot.y)
		await expect(row(page, "MF-丁")).toHaveClass(/bg-hover/)
		await page.waitForTimeout(400)
		await page.touchscreen.tap(spot.x, spot.y)
		// The second tap only focuses again: still highlighted, nothing opened.
		await expect(editor(page)).toHaveCount(0)
		await expect(row(page, "MF-丁")).toBeVisible()
		await expect(row(page, "MF-丁")).toHaveClass(/bg-hover/)
		await expect(titleInput(page)).toBeHidden()
		await expect(menu(page)).toBeHidden()
		await expect(sheet(page)).toBeHidden()
		await expect(selectionBar(page)).toBeHidden()
	})

	test("MF-04 左滑、右滑、长按、长按拖动结束都不打开编辑器", async ({ page }) => {
		await freshInbox(page, "MF-拖甲", "MF-拖乙", "MF-拖丙")
		const a = await rowCenter(page, "MF-拖甲")
		const b = await rowCenter(page, "MF-拖乙")
		// 左滑 → 多选
		await swipe(page, a, left(a), 10)
		await expect(selectionBar(page)).toBeVisible()
		await expect(editor(page)).toHaveCount(0)
		await page.keyboard.press("Escape")
		await expect(selectionBar(page)).toBeHidden()
		// 右滑 → 「何时」底部面板
		await swipe(page, a, right(a), 10)
		await expect(sheet(page)).toContainText("何时")
		await expect(editor(page)).toHaveCount(0)
		await page.keyboard.press("Escape")
		await expect(sheet(page)).toBeHidden()
		// 长按 → 菜单
		await hold(page, a, 650)
		await expect(menu(page)).toBeVisible()
		await expect(editor(page)).toHaveCount(0)
		await page.keyboard.press("Escape")
		await expect(menu(page)).toBeHidden()
		await expect(editor(page)).toHaveCount(0)
		// 长按后拖动排序：菜单让位给拖拽，松手后只有顺序变化
		const touch = await touchSequence(page)
		try {
			await touch.start(a)
			await page.waitForTimeout(650)
			await expect(menu(page)).toBeVisible()
			await touch.moves(line(a, { x: a.x, y: b.y + 30 }, 12))
			await expect(menu(page)).toBeHidden()
			await touch.end()
		} finally {
			await touch.close()
		}
		await expect(editor(page)).toHaveCount(0)
		const all = (await rows(page).allTextContents()).join("\n")
		expect(all.indexOf("MF-拖乙")).toBeLessThan(all.indexOf("MF-拖甲"))
	})

	test("MF-05 多选下轻点切换选中，不打开编辑器", async ({ page }) => {
		await freshInbox(page, "MF-选甲", "MF-选乙")
		const a = await rowCenter(page, "MF-选甲")
		await swipe(page, a, left(a), 10)
		await expect(selectionBar(page)).toBeVisible()
		await row(page, "MF-选乙").tap()
		await expect(page.getByTestId("selection-count")).toHaveText("已选 2")
		await expect(row(page, "MF-选乙")).toHaveAttribute("data-selected", "true")
		await row(page, "MF-选甲").tap()
		await expect(page.getByTestId("selection-count")).toHaveText("已选 1")
		await expect(row(page, "MF-选甲")).not.toHaveAttribute("data-selected")
		await expect(editor(page)).toHaveCount(0)
	})

	test("MF-06 非开放任务轻点不展开（日志簿行只聚焦）", async ({ page }) => {
		await freshInbox(page, "MF-日志")
		await row(page, "MF-日志").getByRole("checkbox").tap()
		await expect(row(page, "MF-日志")).toBeHidden()
		await openPhoneView(page, "logbook")
		const done = row(page, "MF-日志")
		await done.tap()
		await expect(editor(page)).toHaveCount(0)
		await expect(done).toBeVisible()
		expect(await done.evaluate((element) => document.activeElement === element)).toBe(true)
	})

	test("MF-07 触摸单击任务行出现高亮，再点 + 新建：屏幕只有草稿一处高亮", async ({ page }) => {
		await freshInbox(page, "MF-亮甲", "MF-亮乙")
		await row(page, "MF-亮甲").tap()
		// 单击：该行高亮（activeTaskId），未展开
		await expect(row(page, "MF-亮甲")).toHaveClass(/bg-hover/)
		await expect(highlightedRows(page)).toHaveCount(1)
		await expect(editor(page)).toHaveCount(0)
		await plus(page).tap()
		await expect(titleInput(page)).toBeVisible()
		// newTask clears activeTaskId: the previous row's highlight is gone, the draft is the one highlight.
		await expect(highlightedRows(page)).toHaveCount(0)
		await expect(row(page, "MF-亮甲")).toBeVisible()
		await expect(row(page, "MF-亮乙")).toBeVisible()
	})
})

test.describe("MF 手机走查修复 · 无悬停设备常显悬停按钮（平板横屏）", () => {
	// Tablet landscape: desktop layout (md) on a device that cannot hover.
	test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

	test("MF-08 平板横屏触控：分组 ⋯ 与检查项按钮常显；设置页保留快捷键节", async ({ page }) => {
		await gotoApp(page)
		expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true)
		expect(await page.evaluate(() => matchMedia("(hover: hover)").matches)).toBe(false)
		await page.locator("aside").getByText("行前准备").tap()
		const headingMenu = page.locator("[data-heading-menu]").first()
		await expect(headingMenu).toHaveCSS("opacity", "1")
		await headingMenu.tap()
		await expect(menu(page).getByRole("menuitem", { name: "在此分组新建任务" })).toBeVisible()
		await page.keyboard.press("Escape")
		// Editor checklist row: the four hover-revealed buttons are always on.
		await page.locator("aside").getByText("收件箱", { exact: true }).tap()
		await createTask(page, "MF-平板检查项")
		await doubleTap(page, await rowCenter(page, "MF-平板检查项"))
		await expect(editor(page)).toBeVisible()
		await editor(page).getByRole("button", { name: "添加检查项" }).tap()
		const itemInput = editor(page).getByRole("textbox", { name: "检查项", exact: true })
		await itemInput.fill("第一项")
		await itemInput.press("Enter")
		await expect(editor(page).locator("[data-checklist-row]")).toHaveCount(2)
		// Enabled buttons are always on; a disabled one (上移 on the first item) stays hidden,
		// exactly as it does at phone width.
		const first = editor(page).locator("[data-checklist-row]").first()
		for (const name of ["拖动检查项排序", "下移检查项", "移除检查项"]) {
			await expect(first.getByRole("button", { name })).toHaveCSS("opacity", "1")
		}
		await expect(first.getByRole("button", { name: "上移检查项" })).toHaveCSS("opacity", "0")
		// iPad keeps the shortcut sections the phone hides (width, not hover).
		await page.keyboard.press("Escape")
		await page.getByTestId("settings-button").tap()
		const settings = page.getByRole("dialog")
		await expect(settings.getByText("键盘快捷键", { exact: true })).toBeVisible()
		await expect(settings.getByText(/快速入口为桌面功能/)).toBeVisible()
	})
})

test("MF-09 桌面鼠标：分组 ⋯ 与检查项按钮仍是悬停或键盘聚焦才显示", async ({ page }) => {
	await gotoApp(page)
	expect(await page.evaluate(() => matchMedia("(hover: hover)").matches)).toBe(true)
	await page.locator("aside").getByText("行前准备").click()
	const headingMenu = page.locator("[data-heading-menu]").first()
	await expect(headingMenu).toHaveCSS("opacity", "0")
	await page.getByRole("heading", { name: "交通" }).hover()
	await expect(headingMenu).toHaveCSS("opacity", "1")
	await page.mouse.move(4, 4)
	await expect(headingMenu).toHaveCSS("opacity", "0")
	// Keyboard focus (Shift+Tab from the first row lands on ⋯) reveals it too.
	await page.locator("[data-task-row]").first().focus()
	await page.keyboard.press("Shift+Tab")
	await expect(headingMenu).toBeFocused()
	await expect(headingMenu).toHaveCSS("opacity", "1")
	// Editor checklist row: hidden until the row is hovered.
	await page.locator("aside").getByText("收件箱", { exact: true }).click()
	const target = await createTask(page, "MF-桌面检查项")
	await target.dblclick()
	await editor(page).getByRole("button", { name: "添加检查项" }).click()
	const item = editor(page).getByRole("button", { name: "移除检查项" })
	await expect(item).toHaveCSS("opacity", "0")
	await editor(page).locator("[data-checklist-row]").first().hover()
	await expect(item).toHaveCSS("opacity", "1")
})

test.describe("MF 手机走查修复 · 多选时的悬浮 + 与操作条", () => {
	test.use(PHONE)

	test("MF-10 多选时悬浮 + 仍显示且不被操作条遮挡；退出多选后仍在", async ({ page }) => {
		await freshInbox(page, "MF-加甲", "MF-加乙")
		const a = await rowCenter(page, "MF-加甲")
		await swipe(page, a, left(a), 10)
		const bar = selectionBar(page)
		await expect(bar).toBeVisible()
		await expect(plus(page)).toBeVisible()
		// Geometry: the bar floats above the "+" with at least 8px of clearance, and the "+"
		// is what a tap at its centre hits.
		const geometry = await page.evaluate(() => {
			const barBox = document.querySelector("[data-testid='selection-bar']")!.getBoundingClientRect()
			const plusButton = document.querySelector("[data-floating-new-button]")!
			const plusBox = plusButton.getBoundingClientRect()
			const hit = document.elementFromPoint(plusBox.x + plusBox.width / 2, plusBox.y + plusBox.height / 2)
			return { barBottom: barBox.bottom, plusTop: plusBox.top, plusHit: hit instanceof Node && plusButton.contains(hit) }
		})
		expect(geometry.barBottom).toBeLessThanOrEqual(geometry.plusTop - 8)
		expect(geometry.plusHit).toBe(true)
		await page.keyboard.press("Escape")
		await expect(bar).toBeHidden()
		await expect(plus(page)).toBeVisible()
	})

	test("MF-11 手机操作条：完成/取消/删除/更多，没有「退出」，「更多」里没有「取消任务」", async ({ page }) => {
		await freshInbox(page, "MF-条甲", "MF-条乙")
		const a = await rowCenter(page, "MF-条甲")
		await swipe(page, a, left(a), 10)
		const bar = selectionBar(page)
		await expect(bar).toBeVisible()
		for (const name of ["完成所选任务", "取消所选任务", "删除所选任务", "更多批量操作"]) {
			await expect(bar.getByRole("button", { name })).toBeVisible()
		}
		await expect(bar.getByText("取消", { exact: true })).toBeVisible()
		await expect(bar.getByText("退出", { exact: true })).toHaveCount(0)
		await expect(bar.getByRole("button", { name: "退出多选" })).toHaveCount(0)
		// 更多 keeps its items and has no 取消任务.
		await bar.getByRole("button", { name: "更多批量操作" }).tap()
		for (const name of ["移动到…", "创建副本", "复制 (⌘C)", "退出多选"]) {
			await expect(menu(page).getByRole("menuitem", { name })).toBeVisible()
		}
		await expect(menu(page).getByRole("menuitem", { name: "取消任务" })).toHaveCount(0)
		await page.keyboard.press("Escape")
		await expect(menu(page)).toBeHidden()
		// The quick 取消 still cancels the selected tasks into the Logbook with an undo notice.
		await bar.getByRole("button", { name: "取消所选任务" }).tap()
		await expect(page.getByText("已取消所选任务")).toBeVisible()
		await expect(page.getByRole("button", { name: "撤销" })).toBeVisible()
		await expect(row(page, "MF-条甲")).toBeHidden()
		await openPhoneView(page, "logbook")
		await expect(row(page, "MF-条甲")).toBeVisible()
	})
})

test("MF-12 桌面操作条不变：完成/取消/删除图标按钮，退出多选留在更多里", async ({ page }) => {
	await gotoApp(page)
	await createTask(page, "MF-桌甲")
	await page.locator("[data-task-row]").first().focus()
	await page.keyboard.press("Meta+a")
	const bar = selectionBar(page)
	await expect(bar).toBeVisible()
	for (const name of ["完成所选任务", "取消所选任务", "删除所选任务"]) {
		await expect(bar.getByRole("button", { name })).toBeVisible()
	}
	await expect(bar.getByText("取消", { exact: true })).toBeHidden()
	await expect(bar.getByText("退出", { exact: true })).toBeHidden()
	await expect(bar.getByRole("button", { name: "退出多选" })).toHaveCount(0)
	await bar.getByRole("button", { name: "更多批量操作" }).click()
	await expect(menu(page).getByRole("menuitem", { name: "退出多选" })).toBeVisible()
	await expect(menu(page).getByRole("menuitem", { name: "取消任务" })).toHaveCount(0)
})

test.describe("MF 手机走查修复 · 模态遮罩打开时 + 不浮在其上", () => {
	test.use(PHONE)

	test("MF-13 抽屉打开时 + 不显示，点它原来的位置不新建，关闭后恢复", async ({ page }) => {
		await gotoApp(page)
		await expect(plus(page)).toBeVisible()
		const spot = await plusSpot(page)
		const drawer = page.locator("[role='dialog']")
		await page.getByRole("button", { name: "列表", exact: true }).tap()
		await expect(drawer).toBeVisible()
		await expect(plus(page)).toBeHidden()
		await page.touchscreen.tap(spot.x, spot.y)
		await expect(drawer).toBeHidden()
		await expect(plus(page)).toBeVisible()
		await page.waitForTimeout(300)
		await expect(titleInput(page)).toBeHidden()
		// Same through Escape.
		await page.getByRole("button", { name: "列表", exact: true }).tap()
		await expect(drawer).toBeVisible()
		await expect(plus(page)).toBeHidden()
		await page.keyboard.press("Escape")
		await expect(drawer).toBeHidden()
		await expect(plus(page)).toBeVisible()
	})

	test("MF-14 搜索、设置、「何时」面板、长按菜单打开时 + 同样不显示", async ({ page }) => {
		await freshInbox(page, "MF-遮甲")
		const search = page.getByPlaceholder("搜索任务、项目或标签…")
		await page.getByRole("button", { name: "搜索", exact: true }).tap()
		await expect(search).toBeVisible()
		await expect(plus(page)).toBeHidden()
		await page.keyboard.press("Escape")
		await expect(plus(page)).toBeVisible()

		const a = await rowCenter(page, "MF-遮甲")
		await swipe(page, a, right(a), 10)
		await expect(sheet(page)).toContainText("何时")
		await expect(plus(page)).toBeHidden()
		await page.keyboard.press("Escape")
		await expect(plus(page)).toBeVisible()

		await hold(page, a, 650)
		await expect(menu(page)).toBeVisible()
		await expect(plus(page)).toBeHidden()
		await page.keyboard.press("Escape")
		await expect(menu(page)).toBeHidden()
		await expect(plus(page)).toBeVisible()

		const settings = await openPhoneSettings(page)
		await expect(plus(page)).toBeHidden()
		await page.keyboard.press("Escape")
		await expect(settings).toBeHidden()
		// The drawer is still open underneath: still no "+".
		await expect(plus(page)).toBeHidden()
		await page.keyboard.press("Escape")
		await expect(page.locator("[role='dialog']")).toBeHidden()
		await expect(plus(page)).toBeVisible()
	})
})

test.describe("MF 手机走查修复 · 设置页与顶栏", () => {
	test.use(PHONE)

	test("MF-15 手机设置页隐藏快捷键、快速入口、系统日历、URL scheme；「提醒事项」保留 Web 提示", async ({ page }) => {
		await gotoApp(page)
		const settings = await openPhoneSettings(page)
		await expect(settings.getByText("键盘快捷键", { exact: true })).toBeHidden()
		await expect(settings.getByText(/快速入口/).first()).toBeHidden()
		await expect(settings.getByText("显示系统日历事件", { exact: true })).toBeHidden()
		await expect(settings.getByText(/URL scheme/)).toBeHidden()
		// 提醒事项 stays on every platform, with its "desktop only" note (主人裁定 2027-01-01).
		await expect(settings.getByText("提醒事项", { exact: true })).toBeVisible()
		await expect(settings.getByText(/提醒事项导入为桌面功能/)).toBeVisible()
		// What a phone user can act on stays.
		await expect(settings.getByRole("button", { name: "浅色" })).toBeVisible()
		await expect(settings.getByText("通知", { exact: true })).toBeVisible()
		await expect(settings.getByText("提醒仅在应用运行期间送达；错过打开时补发一次。")).toBeVisible()
		await expect(settings.getByRole("button", { name: "导出备份" })).toBeVisible()
	})

	test("MF-16 日志簿「重新打开」触控目标不小于 44×44", async ({ page }) => {
		await freshInbox(page, "MF-重开")
		await row(page, "MF-重开").getByRole("checkbox").tap()
		await expect(row(page, "MF-重开")).toBeHidden()
		await openPhoneView(page, "logbook")
		const reopen = row(page, "MF-重开").getByRole("button", { name: "重新打开任务" })
		const box = await reopen.evaluate((element) => {
			const { width, height } = element.getBoundingClientRect()
			return { width, height }
		})
		expect(box.width).toBeGreaterThanOrEqual(44)
		expect(box.height).toBeGreaterThanOrEqual(44)
	})

	test("MF-17 手机顶栏有「切换主题」且点击能切换主题；设置页主题三选一仍可用", async ({ page }) => {
		await gotoApp(page)
		const toggle = page.getByRole("button", { name: "切换主题" })
		await expect(toggle).toBeVisible()
		await expect(page.locator("html")).not.toHaveClass(/dark/)
		await toggle.tap()
		await expect(page.locator("html")).toHaveClass(/dark/)
		await toggle.tap()
		await expect(page.locator("html")).not.toHaveClass(/dark/)
		const settings = await openPhoneSettings(page)
		await settings.getByRole("button", { name: "深色" }).tap()
		await expect(page.locator("html")).toHaveClass(/dark/)
		await expect(settings.getByRole("button", { name: "深色" })).toHaveAttribute("aria-pressed", "true")
		await settings.getByRole("button", { name: "浅色" }).tap()
		await expect(page.locator("html")).not.toHaveClass(/dark/)
		await expect(settings.getByRole("button", { name: "浅色" })).toHaveAttribute("aria-pressed", "true")
		await settings.getByRole("button", { name: "跟随系统" }).tap()
		await expect(settings.getByRole("button", { name: "跟随系统" })).toHaveAttribute("aria-pressed", "true")
	})
})

test("MF-18 桌面 Web 设置页：快捷键与快速入口说明保留，系统日历与 URL scheme 按平台隐藏，「提醒事项」保留 Web 提示", async ({ page }) => {
	await gotoApp(page)
	await page.getByTestId("settings-button").click()
	const settings = page.getByRole("dialog")
	await expect(settings.getByText("键盘快捷键", { exact: true })).toBeVisible()
	await expect(settings.getByText(/快速入口为桌面功能/)).toBeVisible()
	// No system calendar or URL scheme on the Web platform at any width.
	await expect(settings.getByText("显示系统日历事件", { exact: true })).toBeHidden()
	await expect(settings.getByText(/URL scheme/)).toBeHidden()
	await expect(settings.getByText("提醒事项", { exact: true })).toBeVisible()
	await expect(settings.getByText(/提醒事项导入为桌面功能/)).toBeVisible()
})

const DESKTOP = { width: 1280, height: 800 }
const PHONE_SIZE = { width: 390, height: 844 }
const overlays = (page: Page) =>
	page.locator("[data-slot='dialog-overlay'], [data-slot='popover-content'], [data-radix-popper-content-wrapper], [role='menu']")

/** No layer left behind and the page is not scroll- or pointer-locked by a closed one. */
async function expectNoLayerLock(page: Page) {
	await expect(overlays(page)).toHaveCount(0)
	const body = await page.evaluate(() => ({
		scrollLocked: document.body.hasAttribute("data-scroll-locked"),
		pointerEvents: document.body.style.pointerEvents,
	}))
	expect(body).toEqual({ scrollLocked: false, pointerEvents: "" })
}

/** Resize, then let the breakpoint change reach React before the next assertion. */
async function resize(page: Page, size: { width: number; height: number }) {
	await page.setViewportSize(size)
	await page.evaluate(async () => {
		await new Promise(requestAnimationFrame)
		await new Promise(requestAnimationFrame)
		// The media-query change event is a task of its own; give React's state update a turn.
		const { promise, resolve } = Promise.withResolvers<void>()
		setTimeout(resolve, 0)
		await promise
	})
}

test.describe("MF 手机走查修复 · 跨断点切换 390→1280（触控设备放宽到桌面宽度）", () => {
	test.use(PHONE)

	test("MF-19 390→1280 抽屉打开：可关闭、无残留、桌面侧栏可用；回到 390 顶栏可用", async ({ page }) => {
		await gotoApp(page)
		const open = page.getByRole("button", { name: "列表", exact: true })
		await open.tap()
		const drawer = page.locator("[role='dialog']")
		await expect(drawer).toBeVisible()
		await resize(page, DESKTOP)
		await expect(drawer).toBeVisible()
		await page.keyboard.press("Escape")
		await expect(drawer).toBeHidden()
		await expectNoLayerLock(page)
		await expect(page.locator("aside")).toBeVisible()
		await page.locator("aside").getByText("收件箱", { exact: true }).click()
		await expect(page.getByRole("heading", { level: 1 })).toHaveText("收件箱")
		// Back to phone width (the drawer cannot be opened from desktop width): the toolbar takes over.
		await resize(page, PHONE_SIZE)
		await expect(open).toBeVisible()
		await open.tap()
		await expect(drawer).toBeVisible()
		await page.keyboard.press("Escape")
		await expectNoLayerLock(page)
		await expect(plus(page)).toBeVisible()
	})

	test("MF-20 390→1280 「何时」底部面板打开：手势面板在桌面宽度关闭且不残留", async ({ page }) => {
		await freshInbox(page, "MF-断甲")
		const a = await rowCenter(page, "MF-断甲")
		await swipe(page, a, right(a), 10)
		await expect(sheet(page)).toContainText("何时")
		await resize(page, DESKTOP)
		// A swipe-opened sheet exists at phone width only: it closes instead of lingering.
		await expect(sheet(page)).toBeHidden()
		await expectNoLayerLock(page)
		await resize(page, PHONE_SIZE)
		// Phone-width JS behaviour is back (the "+" is live) and the sheet stays closed.
		await expect(plus(page)).toBeVisible()
		await expect(sheet(page)).toBeHidden()
		await expect(row(page, "MF-断甲")).toBeVisible()
	})

	test("MF-21 390→1280 多选激活：操作条换成桌面形态，仍可关闭", async ({ page }) => {
		await freshInbox(page, "MF-断乙", "MF-断丙")
		const b = await rowCenter(page, "MF-断乙")
		await swipe(page, b, left(b), 10)
		const bar = selectionBar(page)
		await expect(bar).toBeVisible()
		// Phone form: 完成/取消/删除/更多 with labels, no 退出 button.
		for (const name of ["完成所选任务", "取消所选任务", "删除所选任务", "更多批量操作"]) {
			await expect(bar.getByRole("button", { name })).toBeVisible()
		}
		await expect(bar.getByText("取消", { exact: true })).toBeVisible()
		await expect(bar.getByText("退出", { exact: true })).toHaveCount(0)
		await resize(page, DESKTOP)
		await expect(bar).toBeVisible()
		await expect(page.getByTestId("selection-count")).toHaveText("已选 1")
		// Desktop form: the same quick actions as icon-only buttons.
		await expect(bar.getByRole("button", { name: "取消所选任务" })).toBeVisible()
		await expect(bar.getByText("取消", { exact: true })).toBeHidden()
		await expect(bar.getByRole("button", { name: "退出多选" })).toHaveCount(0)
		await page.keyboard.press("Escape")
		await expect(bar).toBeHidden()
		await expectNoLayerLock(page)
		await resize(page, PHONE_SIZE)
		await expect(bar).toBeHidden()
		await expect(plus(page)).toBeVisible()
	})

	test("MF-22 390→1280 任务编辑器打开：换成桌面形态，仍可关闭", async ({ page }) => {
		await freshInbox(page, "MF-断丁")
		await doubleTap(page, await rowCenter(page, "MF-断丁"))
		await expect(editor(page)).toBeVisible()
		await expect(plus(page)).toBeHidden()
		await resize(page, DESKTOP)
		await expect(editor(page)).toBeVisible()
		await expect(titleInput(page)).toHaveValue("MF-断丁")
		await expect(page.getByRole("button", { name: "收起" })).toHaveCount(0)
		await expect(page.getByTestId("bottom-dock")).toBeVisible()
		await page.keyboard.press("Escape")
		await expect(editor(page)).toHaveCount(0)
		await expectNoLayerLock(page)
		await resize(page, PHONE_SIZE)
		await expect(row(page, "MF-断丁")).toBeVisible()
		await expect(plus(page)).toBeVisible()
	})
})

test.describe("MF 手机走查修复 · 跨断点切换 1280→390（桌面窗口收窄）", () => {
	// A desktop window narrowed to phone width: mouse, no touch.
	test.use({ viewport: { width: 1280, height: 800 } })

	test("MF-23 1280→390 日期面板打开：桌面弹层变成底部面板，仍可关闭", async ({ page }) => {
		await gotoApp(page)
		const target = await createTask(page, "MF-窄甲")
		await target.dblclick()
		await editor(page).getByRole("button", { name: "安排日期" }).click()
		const popover = page.locator("[data-slot='popover-content']")
		await expect(popover).toBeVisible()
		await resize(page, PHONE_SIZE)
		await expect(popover).toHaveCount(0)
		await expect(sheet(page)).toContainText("安排日期")
		await page.keyboard.press("Escape")
		await expect(sheet(page)).toBeHidden()
		await expectNoLayerLock(page)
		await expect(editor(page)).toBeVisible()
		await expect(page.getByRole("button", { name: "列表", exact: true })).toBeVisible()
		await expect(page.locator("aside")).toBeHidden()
	})

	test("MF-24 1280→390 多选激活：操作条换成手机形态（完成/取消/删除），Esc 可关闭", async ({ page }) => {
		await gotoApp(page)
		await createTask(page, "MF-窄乙")
		await page.locator("[data-task-row]").first().focus()
		await page.keyboard.press("Meta+a")
		const bar = selectionBar(page)
		await expect(bar).toBeVisible()
		await resize(page, PHONE_SIZE)
		await expect(bar).toBeVisible()
		// Phone form: 完成/取消/删除/更多 with labels, no 退出 button.
		for (const name of ["完成所选任务", "取消所选任务", "删除所选任务", "更多批量操作"]) {
			await expect(bar.getByRole("button", { name })).toBeVisible()
		}
		await expect(bar.getByText("取消", { exact: true })).toBeVisible()
		await expect(bar.getByText("退出", { exact: true })).toHaveCount(0)
		// A mouse context has no touch blank-tap; Escape closes it.
		await page.keyboard.press("Escape")
		await expect(bar).toBeHidden()
		await expectNoLayerLock(page)
		await expect(plus(page)).toBeVisible()
		await expect(page.getByRole("button", { name: "列表", exact: true })).toBeVisible()
	})

	test("MF-25 1280→390 任务编辑器打开：换成手机形态，仍可关闭", async ({ page }) => {
		await gotoApp(page)
		const target = await createTask(page, "MF-窄丁")
		await target.dblclick()
		await expect(editor(page)).toBeVisible()
		await resize(page, PHONE_SIZE)
		await expect(editor(page)).toBeVisible()
		await expect(titleInput(page)).toHaveValue("MF-窄丁")
		await page.getByRole("button", { name: "收起" }).click()
		await expect(editor(page)).toHaveCount(0)
		await expectNoLayerLock(page)
		await expect(row(page, "MF-窄丁")).toBeVisible()
		await expect(plus(page)).toBeVisible()
		await expect(page.getByTestId("bottom-dock")).toBeHidden()
	})
})
