import { expect, test, type Page } from "@playwright/test"
import { createTask, gotoApp } from "./helpers"
import { center, hold, line, swipe, touchSequence, type Point } from "./touch"

/**
 * 手机手势（Things iPhone 官方手势文档 https://culturedcode.com/things/support/articles/2803582 ，
 * 文档依据，未真机实测）。视口 390×844 + 触控；手势走 CDP 真实触控序列（e2e/touch.ts）。
 */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

const plus = (page: Page) => page.locator("[data-floating-new-button]")
const rows = (page: Page) => page.locator("[data-task-row]")
const row = (page: Page, title: string) => rows(page).filter({ hasText: title }).first()
const searchBar = (page: Page) => page.getByTestId("selection-bar")
const searchInput = (page: Page) => page.getByPlaceholder("搜索任务、项目或标签…")
const titleInput = (page: Page) => page.getByLabel("任务标题")

type ViewKey = "inbox" | "today" | "upcoming" | "anytime" | "someday"

/** Phone navigation: 列表 → bottom sheet → view. */
async function openView(page: Page, key: ViewKey) {
	await page.getByRole("button", { name: "列表", exact: true }).tap()
	const dialog = page.locator("[role='dialog']")
	await expect(dialog).toBeVisible()
	await dialog.locator(`[data-view='${key}']`).tap()
	await expect(dialog).toBeHidden()
}

/** Tap the floating "+", type a title, Enter — the way a phone user creates a task. */
async function tapNewTask(page: Page, title: string) {
	await plus(page).tap()
	await expect(titleInput(page)).toBeVisible()
	await titleInput(page).fill(title)
	await titleInput(page).press("Enter")
	await expect(row(page, title)).toBeVisible()
	await expect(plus(page)).toBeVisible()
}

async function freshInbox(page: Page, ...titles: string[]) {
	await gotoApp(page)
	await openView(page, "inbox")
	for (const title of titles) await tapNewTask(page, title)
}

async function rowCenter(page: Page, title: string): Promise<Point> {
	return center(await row(page, title).boundingBox())
}

async function relativeOrder(page: Page, titles: string[]): Promise<string[]> {
	const all = (await rows(page).allTextContents()).join("\n")
	return titles
		.map((title) => ({ title, index: all.indexOf(title) }))
		.filter((item) => item.index >= 0)
		.sort((a, b) => a.index - b.index)
		.map((item) => item.title)
}

test.describe("MG 手机手势 · 选择", () => {
	test("MG-01 左滑任务行进入多选并选中该行", async ({ page }) => {
		await freshInbox(page, "MG-甲", "MG-乙")
		const from = await rowCenter(page, "MG-甲")
		const to = { x: from.x - 96, y: from.y }
		const touch = await touchSequence(page)
		try {
			await touch.start(from)
			await touch.moves(line(from, { x: from.x - 30, y: from.y }, 4))
			// Pulling: the row slides and reveals the select hint, not yet armed.
			await expect(row(page, "MG-甲")).toHaveAttribute("data-swipe-direction", "left")
			await expect(row(page, "MG-甲")).not.toHaveAttribute("data-swipe-armed")
			await expect(searchBar(page)).toBeHidden()
			await touch.moves(line({ x: from.x - 30, y: from.y }, to, 6))
			await expect(row(page, "MG-甲")).toHaveAttribute("data-swipe-armed", "true")
			await expect(row(page, "MG-甲").locator("[data-swipe-hint]")).toContainText("选择")
			await touch.end()
		} finally {
			await touch.close()
		}
		await expect(searchBar(page)).toBeVisible()
		await expect(page.getByTestId("selection-count")).toHaveText("已选 1")
		await expect(row(page, "MG-甲")).toHaveAttribute("data-selected", "true")
		await expect(row(page, "MG-乙")).not.toHaveAttribute("data-selected")
		// Row springs back after the swipe.
		await expect(row(page, "MG-甲")).not.toHaveAttribute("data-swipe-direction", /.+/)
	})

	test("MG-02 再左滑其他行追加选中；点空白或 Esc 退出多选", async ({ page }) => {
		await freshInbox(page, "MG-丙", "MG-丁")
		const bing = await rowCenter(page, "MG-丙")
		const ding = await rowCenter(page, "MG-丁")
		const left = (point: Point): Point => ({ x: point.x - 100, y: point.y })
		await swipe(page, bing, left(bing), 10)
		await expect(searchBar(page)).toBeVisible()
		await swipe(page, ding, left(ding), 10)
		await expect(page.getByTestId("selection-count")).toHaveText("已选 2")
		await expect(row(page, "MG-丁")).toHaveAttribute("data-selected", "true")
		// Swiping a selected row again keeps it selected (append only, no toggle).
		await swipe(page, bing, left(bing), 10)
		await expect(page.getByTestId("selection-count")).toHaveText("已选 2")

		// Blank area below the last row ends multi-select.
		const last = await rows(page).last().boundingBox()
		await page.touchscreen.tap(195, Math.min(last!.y + last!.height + 40, 760))
		await expect(searchBar(page)).toBeHidden()
		await expect(row(page, "MG-丙")).not.toHaveAttribute("data-selected")

		await swipe(page, ding, left(ding), 10)
		await expect(searchBar(page)).toBeVisible()
		await page.keyboard.press("Escape")
		await expect(searchBar(page)).toBeHidden()
	})

	test("MG-03 纵向滚动优先：滚动列表不触发左滑", async ({ page }) => {
		await freshInbox(page, ...Array.from({ length: 10 }, (_, index) => `MG-滚${index}`))
		const scroller = page.locator("main")
		const scrollTop = () => scroller.evaluate((element) => element.scrollTop)
		await scroller.evaluate((element) => element.scrollTo(0, 0))
		expect(await scrollTop()).toBe(0)
		// Vertical scroll with sideways noise (±4px): the scroll owns it.
		await swipe(page, { x: 200, y: 640 }, { x: 204, y: 260 }, 14)
		expect(await scrollTop()).toBeGreaterThan(100)
		// A mostly-vertical drag from a row centre likewise.
		const from = await rowCenter(page, "MG-滚5")
		if (from.y < 700 && from.y > 120) {
			await swipe(page, from, { x: from.x - 20, y: from.y - 120 }, 10)
		}
		await expect(searchBar(page)).toBeHidden()
		await expect(rows(page).locator("[data-swipe-direction]")).toHaveCount(0)
		await expect(page.locator("[data-task-row][data-selected]")).toHaveCount(0)
	})

	test("MG-04 长按菜单保留（500ms 触发）", async ({ page }) => {
		await freshInbox(page, "MG-长按")
		const menu = page.getByRole("menu")
		await expect(menu).toBeHidden()
		await hold(page, await rowCenter(page, "MG-长按"), 650)
		await expect(menu).toBeVisible()
		await expect(menu.getByRole("menuitem", { name: "标记为已完成" })).toBeVisible()
		// Tapping elsewhere closes it; no selection, no drag happened.
		await page.touchscreen.tap(360, 300)
		await expect(menu).toBeHidden()
		await expect(searchBar(page)).toBeHidden()
	})
})

test.describe("MG 手机手势 · 何时", () => {
	test("MG-05 右滑任务行打开「何时」，选定后写入计划日期", async ({ page }) => {
		await freshInbox(page, "MG-何时")
		const from = await rowCenter(page, "MG-何时")
		const to = { x: from.x + 96, y: from.y }
		const touch = await touchSequence(page)
		try {
			await touch.start(from)
			await touch.moves(line(from, to, 10))
			await expect(row(page, "MG-何时")).toHaveAttribute("data-swipe-direction", "right")
			await expect(row(page, "MG-何时").locator("[data-swipe-hint]")).toContainText("何时")
			await touch.end()
		} finally {
			await touch.close()
		}
		const sheet = page.locator("[data-slot='dialog-content']")
		await expect(sheet).toBeVisible()
		await expect(sheet.getByText("何时")).toBeVisible()
		await expect(sheet.getByLabel("安排日期")).toBeHidden()
		await sheet.locator("[data-picker-option='明天']").tap()
		await expect(sheet).toBeHidden()
		// Scheduled → leaves the Inbox, shows up under 计划 (Upcoming).
		await expect(row(page, "MG-何时")).toBeHidden()
		await openView(page, "upcoming")
		await expect(row(page, "MG-何时")).toBeVisible()
	})

	test("MG-06 右滑未达阈值松手回弹，不打开面板", async ({ page }) => {
		await freshInbox(page, "MG-回弹")
		const from = await rowCenter(page, "MG-回弹")
		const touch = await touchSequence(page)
		try {
			await touch.start(from)
			await touch.moves(line(from, { x: from.x + 30, y: from.y }, 5))
			// Hint is visible but the action is not armed.
			await expect(row(page, "MG-回弹")).toHaveAttribute("data-swipe-direction", "right")
			await expect(row(page, "MG-回弹")).not.toHaveAttribute("data-swipe-armed")
			await touch.end()
		} finally {
			await touch.close()
		}
		await expect(row(page, "MG-回弹")).not.toHaveAttribute("data-swipe-direction", /.+/)
		await expect(page.locator("[data-slot='dialog-content']")).toBeHidden()
		// The row is still an Inbox task.
		await expect(row(page, "MG-回弹")).toBeVisible()
	})
})

test.describe("MG 手机手势 · 下拉搜索", () => {
	test("MG-07 列表在顶部继续下拉超过阈值打开搜索", async ({ page }) => {
		await freshInbox(page, "MG-下拉")
		const indicator = page.locator("[data-pull-indicator]")
		expect(await indicator.evaluate((element) => getComputedStyle(element).opacity)).toBe("0")
		// The pull only exists at the very top of the list.
		const scroller = page.locator("main")
		await scroller.evaluate((element) => element.scrollTo(0, 0))
		expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0)
		const from = { x: 200, y: 420 }
		const touch = await touchSequence(page)
		try {
			await touch.start(from)
			await touch.moves(line(from, { x: from.x, y: from.y + 40 }, 5))
			// Visible pull hint while short of the threshold.
			await expect(indicator).toHaveText(/下拉搜索/)
			expect(Number(await indicator.evaluate((element) => getComputedStyle(element).opacity))).toBeGreaterThan(0.5)
			await touch.moves(line({ x: from.x, y: from.y + 40 }, { x: from.x, y: from.y + 170 }, 12))
			await expect(indicator).toHaveText(/松开搜索/)
			await touch.end()
		} finally {
			await touch.close()
		}
		await expect(searchInput(page)).toBeVisible()
	})

	test("MG-08 下拉未到阈值松手回弹，不打开搜索", async ({ page }) => {
		await freshInbox(page, "MG-回弹下拉")
		const indicator = page.locator("[data-pull-indicator]")
		const scroller = page.locator("main")
		await scroller.evaluate((element) => element.scrollTo(0, 0))
		const from = { x: 200, y: 420 }
		const touch = await touchSequence(page)
		try {
			await touch.start(from)
			await touch.moves(line(from, { x: from.x, y: from.y + 40 }, 5))
			// Pulling: the hint shows but stays short of "release to search".
			await expect(indicator).toHaveText(/下拉搜索/)
			expect(Number(await indicator.evaluate((element) => getComputedStyle(element).opacity))).toBeGreaterThan(0.5)
			expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0)
			await touch.end()
		} finally {
			await touch.close()
		}
		// Springs back; no search.
		await expect.poll(() => indicator.evaluate((element) => getComputedStyle(element).opacity)).toBe("0")
		await expect(searchInput(page)).toBeHidden()
	})
})

test.describe("MG 手机手势 · 可拖动的 +", () => {
	test("MG-09 拖动 + 到两行之间松手，在该位置新建并展开编辑", async ({ page }) => {
		await freshInbox(page, "MG-壹", "MG-贰", "MG-叁")
		const a = await row(page, "MG-壹").boundingBox()
		const b = await row(page, "MG-贰").boundingBox()
		const start = center(await plus(page).boundingBox())
		const gap = { x: 200, y: a!.y + a!.height }
		const touch = await touchSequence(page)
		try {
			await touch.start(start)
			await touch.moves(line(start, gap, 16))
			// Drop targets on show: the Inbox corner target and the gap line under the finger.
			await expect(page.locator("[data-inbox-drop-target]")).toBeVisible()
			await expect(page.locator("[data-inbox-drop-target]")).not.toHaveAttribute("data-active")
			const lineEl = page.locator("[data-new-task-drop-line]")
			await expect(lineEl).toHaveCount(1)
			const lineBox = await lineEl.boundingBox()
			expect(Math.abs(lineBox!.y - gap.y)).toBeLessThan(4)
			await touch.end()
		} finally {
			await touch.close()
		}
		// The editor opens in place, between 壹 and 贰.
		await expect(titleInput(page)).toBeVisible()
		await expect(page.locator("[data-inbox-drop-target]")).toBeHidden()
		// The editor takes 贰's old slot (measured before the drop).
		const editor = await page.locator("[data-editor-root]").boundingBox()
		expect(editor!.y).toBeGreaterThanOrEqual(a!.y + a!.height - 2)
		expect(editor!.y).toBeLessThanOrEqual(b!.y + b!.height)
		await titleInput(page).fill("MG-插入")
		await titleInput(page).press("Enter")
		expect(await relativeOrder(page, ["MG-壹", "MG-插入", "MG-贰", "MG-叁"])).toEqual([
			"MG-壹",
			"MG-插入",
			"MG-贰",
			"MG-叁",
		])
		// Position survives a reload (saved with the group's sort order).
		await expect(plus(page)).toBeVisible()
		await page.waitForTimeout(400) // 等待 IndexedDB 落盘（同 TASK-01 约定）
		await page.reload()
		await openView(page, "inbox")
		expect(await relativeOrder(page, ["MG-壹", "MG-插入", "MG-贰", "MG-叁"])).toEqual([
			"MG-壹",
			"MG-插入",
			"MG-贰",
			"MG-叁",
		])
	})

	test("MG-10 拖动 + 到收件箱角落目标，不论当前在哪个列表都新建进收件箱", async ({ page }) => {
		await gotoApp(page)
		await expect(page.getByRole("heading", { level: 1 })).toHaveText("今天")
		const start = center(await plus(page).boundingBox())
		const touch = await touchSequence(page)
		try {
			await touch.start(start)
			await touch.moves(line(start, { x: start.x - 60, y: start.y - 60 }, 6))
			const target = page.locator("[data-inbox-drop-target]")
			await expect(target).toBeVisible()
			await expect(target).toHaveText(/收件箱/)
			await touch.moves(line({ x: start.x - 60, y: start.y - 60 }, center(await target.boundingBox()), 10))
			await expect(target).toHaveAttribute("data-active", "true")
			await touch.end()
		} finally {
			await touch.close()
		}
		// Lands in the Inbox with the new task open for editing.
		await expect(page.getByRole("heading", { level: 1 })).toHaveText("收件箱")
		await expect(titleInput(page)).toBeVisible()
		await titleInput(page).fill("MG-直达收件箱")
		await titleInput(page).press("Enter")
		await expect(row(page, "MG-直达收件箱")).toBeVisible()
		await openView(page, "today")
		await expect(row(page, "MG-直达收件箱")).toBeHidden()
		await openView(page, "inbox")
		await expect(row(page, "MG-直达收件箱")).toBeVisible()
	})

	test("MG-11 普通点击 + 仍是原来的新建行为", async ({ page }) => {
		await freshInbox(page)
		await plus(page).tap()
		await expect(titleInput(page)).toBeVisible()
		await expect(page.locator("[data-inbox-drop-target]")).toBeHidden()
		await titleInput(page).fill("MG-点击新建")
		await titleInput(page).press("Enter")
		await expect(row(page, "MG-点击新建")).toBeVisible()
		// A drag released off the lists creates nothing.
		const start = center(await plus(page).boundingBox())
		const before = await rows(page).count()
		await swipe(page, start, { x: 195, y: 120 }, 12)
		await expect(titleInput(page)).toBeHidden()
		await expect(rows(page)).toHaveCount(before)
		await expect(plus(page)).toBeVisible()
	})

	test("MG-13 长按后拖动排序：长按弹菜单并抬起行，移动即拖拽", async ({ page }) => {
		await freshInbox(page, "MG-拖甲", "MG-拖乙", "MG-拖丙")
		const from = await rowCenter(page, "MG-拖甲")
		const to = await rowCenter(page, "MG-拖乙")
		const touch = await touchSequence(page)
		try {
			await touch.start(from)
			await page.waitForTimeout(650)
			await expect(page.getByRole("menu")).toBeVisible()
			await touch.moves(line(from, { x: from.x, y: to.y + 30 }, 12))
			// The menu yields to the drag.
			await expect(page.getByRole("menu")).toBeHidden()
			await touch.end()
		} finally {
			await touch.close()
		}
		expect(await relativeOrder(page, ["MG-拖乙", "MG-拖甲", "MG-拖丙"])).toEqual(["MG-拖乙", "MG-拖甲", "MG-拖丙"])
		await expect(searchBar(page)).toBeHidden()
	})
})

test.describe("MG 手机手势 · 桌面不受影响", () => {
	// Desktop width with a touch screen: the gestures must stay off.
	test.use({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: false })

	test("MG-12 桌面宽度下触控左滑/右滑/下拉均不触发手势", async ({ page }) => {
		await gotoApp(page)
		await createTask(page, "MG-桌面")
		const target = page.locator("[data-task-row]").filter({ hasText: "MG-桌面" }).first()
		const c = center(await target.boundingBox())
		await swipe(page, c, { x: c.x - 120, y: c.y }, 10)
		await expect(searchBar(page)).toBeHidden()
		await expect(page.locator("[data-task-row][data-selected]")).toHaveCount(0)
		const c2 = center(await target.boundingBox())
		await swipe(page, c2, { x: c2.x + 120, y: c2.y }, 10)
		await expect(page.locator("[data-slot='dialog-content']")).toBeHidden()
		await swipe(page, { x: 640, y: 300 }, { x: 640, y: 500 }, 10)
		await expect(searchInput(page)).toBeHidden()
		await expect(plus(page)).toBeHidden()
	})
})
