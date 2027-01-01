import { expect, type Page } from "@playwright/test"
import { gotoApp } from "./helpers"
import { center, type Point } from "./touch"

/**
 * Phone-width test kit (iPhone 14-ish, touch). Shared by the gesture spec and the
 * mobile-fixes spec: viewport preset, the common locators and the 列表 → drawer → view
 * navigation that replaces the desktop sidebar helpers.
 */

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } as const

export const phonePlus = (page: Page) => page.locator("[data-floating-new-button]")
export const phoneRows = (page: Page) => page.locator("[data-task-row]")
export const phoneRow = (page: Page, title: string) => phoneRows(page).filter({ hasText: title }).first()
export const titleInput = (page: Page) => page.getByLabel("任务标题")

export type PhoneViewKey = "inbox" | "today" | "upcoming" | "anytime" | "someday" | "logbook" | "trash"

/** Phone navigation: 列表 → drawer → view. */
export async function openPhoneView(page: Page, key: PhoneViewKey) {
	await page.getByRole("button", { name: "列表", exact: true }).tap()
	const dialog = page.locator("[role='dialog']")
	await expect(dialog).toBeVisible()
	await dialog.locator(`[data-view='${key}']`).tap()
	await expect(dialog).toBeHidden()
}

/** Phone settings: 列表 → drawer → ⚙ 设置. The drawer stays open underneath. */
export async function openPhoneSettings(page: Page) {
	await page.getByRole("button", { name: "列表", exact: true }).tap()
	const drawer = page.locator("[role='dialog']")
	await expect(drawer).toBeVisible()
	await drawer.getByRole("button", { name: "设置" }).tap()
	const settings = page.getByRole("dialog").filter({ hasText: "外观、通知与数据" })
	await expect(settings).toBeVisible()
	return settings
}

/** Tap the floating "+", type a title, Enter — the way a phone user creates a task. */
export async function tapNewTask(page: Page, title: string) {
	await phonePlus(page).tap()
	await expect(titleInput(page)).toBeVisible()
	await titleInput(page).fill(title)
	await titleInput(page).press("Enter")
	await expect(phoneRow(page, title)).toBeVisible()
	await expect(phonePlus(page)).toBeVisible()
}

export async function freshInbox(page: Page, ...titles: string[]) {
	await gotoApp(page)
	await openPhoneView(page, "inbox")
	for (const title of titles) await tapNewTask(page, title)
}

export async function rowCenter(page: Page, title: string): Promise<Point> {
	return center(await phoneRow(page, title).boundingBox())
}
