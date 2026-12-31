import { defineConfig, devices } from "@playwright/test"

// E2E tests run against the production web build (vite preview).
// `pnpm test:e2e` = build:web + playwright test.
// Every test gets a fresh browser context → fresh IndexedDB → seed data.
export default defineConfig({
	testDir: "./e2e",
	timeout: 30_000,
	expect: { timeout: 5_000 },
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	workers: process.env.CI ? 2 : 4,
	reporter: [["list"]],
	use: {
		baseURL: "http://localhost:4173",
		...devices["Desktop Chrome"],
		locale: "zh-CN",
		timezoneId: "Asia/Shanghai",
	},
	webServer: {
		command: "pnpm --filter @todo-things/web exec vite preview --port 4173 --strictPort",
		port: 4173,
		reuseExistingServer: !process.env.CI,
		timeout: 30_000,
	},
})
