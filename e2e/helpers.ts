import { expect, test, type Page } from "@playwright/test"

/**
 * Shared helpers. Selectors are semantic (roles / aria-labels / visible text)
 * so they survive visual refactors.
 */

export async function gotoApp(page: Page) {
	await page.goto("/")
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
}

/** Press N (no modifier) to start a new task in the current view. */
export async function startNewTask(page: Page) {
	await page.keyboard.press("n")
	const title = page.getByLabel("任务标题")
	await expect(title).toBeVisible()
	return title
}

/** Create a task with the given title in the current view and commit with Enter. */
export async function createTask(page: Page, title: string) {
	const input = await startNewTask(page)
	await input.fill(title)
	await input.press("Enter")
	const row = page.locator(`[data-task-row]`, { hasText: title }).first()
	await expect(row).toBeVisible()
	return row
}

export async function completeTask(page: Page, title: string) {
	await page.locator('[role="checkbox"]', { hasText: "" }).first()
	const row = page.locator(`[data-task-row]`).filter({ hasText: title }).first()
	await row.getByRole("checkbox").click()
}

export const sidebar = {
	inbox: (page: Page) => page.locator("aside").getByText("收件箱", { exact: true }),
	today: (page: Page) => page.locator("aside").getByText("今天", { exact: true }),
	upcoming: (page: Page) => page.locator("aside").getByText("计划", { exact: true }),
	anytime: (page: Page) => page.locator("aside").getByText("随时", { exact: true }),
	someday: (page: Page) => page.locator("aside").getByText("某天", { exact: true }),
	logbook: (page: Page) => page.locator("aside").getByText("日志簿", { exact: true }),
	trash: (page: Page) => page.locator("aside").getByText("废纸篓", { exact: true }),
}

export async function openView(page: Page, name: keyof typeof sidebar) {
	await sidebar[name](page).first().click()
	await page.waitForTimeout(150)
}
