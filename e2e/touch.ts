import type { Page } from "@playwright/test"

/**
 * Real Chromium touch sequences over CDP: the browser turns them into touch events,
 * pointer events with `pointerType: "touch"`, native scrolling and `pointercancel`
 * exactly as on a device, so `touch-action`, passive listeners and preventDefault
 * are all exercised. `page.touchscreen` only offers tap; this adds drags and holds.
 */

export interface Point {
	x: number
	y: number
}

export function line(from: Point, to: Point, steps: number): Point[] {
	const out: Point[] = []
	for (let index = 1; index <= steps; index += 1) {
		const t = index / steps
		out.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })
	}
	return out
}

export function center(box: { x: number; y: number; width: number; height: number }): Point {
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** One finger: press, move, release. Each move waits a frame so React keeps up. */
export async function touchSequence(page: Page) {
	const client = await page.context().newCDPSession(page)
	const stepDelayMs = 16
	const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", point?: Point) =>
		client.send("Input.dispatchTouchEvent", {
			type,
			touchPoints: point ? [{ x: point.x, y: point.y, id: 1 }] : [],
		})
	return {
		async start(point: Point) {
			await send("touchStart", point)
			await page.waitForTimeout(stepDelayMs)
		},
		async move(point: Point) {
			await send("touchMove", point)
			await page.waitForTimeout(stepDelayMs)
		},
		async moves(points: Point[]) {
			for (const point of points) await this.move(point)
		},
		async end() {
			await send("touchEnd")
			await page.waitForTimeout(stepDelayMs)
		},
		async close() {
			await client.detach()
		},
	}
}

/** Press at `from`, glide to `to`, release. */
export async function swipe(page: Page, from: Point, to: Point, steps = 10) {
	const touch = await touchSequence(page)
	try {
		await touch.start(from)
		await touch.moves(line(from, to, steps))
		await touch.end()
	} finally {
		await touch.close()
	}
}

/** Press and hold without moving (long-press), then release. */
export async function hold(page: Page, point: Point, holdMs: number) {
	const touch = await touchSequence(page)
	try {
		await touch.start(point)
		await page.waitForTimeout(holdMs)
		await touch.end()
	} finally {
		await touch.close()
	}
}
