import { defineConfig, devices } from "@playwright/test";

/**
 * Signed-in end-to-end tests against the real API and a seeded database
 * (`scripts/bash/e2e-app-setup.sh`). Needs DATABASE_URL; CI runs it as the e2e-app job.
 */
const API_PORT = 4100;
const WEB_PORT = 3006;
const apiUrl = `http://127.0.0.1:${API_PORT}`;
const webUrl = `http://127.0.0.1:${WEB_PORT}`;

export default defineConfig({
	testDir: "./e2e-app",
	// One seeded school, shared state: run in order.
	fullyParallel: false,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 15_000 },
	use: {
		baseURL: webUrl,
		trace: "on-first-retry",
		timezoneId: "Asia/Karachi",
	},
	webServer: [
		{
			command: "bun src/main.ts",
			cwd: "../nest-api",
			url: `${apiUrl}/api/v1/health`,
			reuseExistingServer: !process.env.CI,
			timeout: 120_000,
			env: {
				DATABASE_URL: process.env.DATABASE_URL ?? "",
				PORT: String(API_PORT),
				JWT_SECRET: "e2e-only-jwt-secret-0123456789abcdef",
				AUTH_TOKEN_SECRET: "e2e-only-token-secret-0123456789abcdef",
				AUTH_DEV_EXPOSE_CODES: "true",
				CORS_ORIGIN: webUrl,
				WEB_APP_URL: webUrl,
				ATTENDANCE_RULES_WORKER_ENABLED: "false",
				DELIVERY_WORKER_ENABLED: "false",
				NOTICE_SCHEDULER_ENABLED: "false",
			},
		},
		{
			command: `bunx next dev -p ${WEB_PORT}`,
			url: webUrl,
			reuseExistingServer: !process.env.CI,
			timeout: 180_000,
			env: { NEXT_PUBLIC_NEST_API_URL: apiUrl },
		},
	],
	projects: [
		{
			name: "chromium",
			use: {
				...devices["Desktop Chrome"],
				// Point at an already installed Chromium when the pinned Playwright has none of its own.
				launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
					? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
					: undefined,
			},
		},
	],
});
