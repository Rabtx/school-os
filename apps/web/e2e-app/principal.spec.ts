import { expect, type Page, test } from "@playwright/test";
import { signInAsPrincipal } from "./helpers";

/** The list asks the API for one page, renders, and has nothing older to offer on a new school. */
async function expectPagedList(page: Page, path: string, title: string) {
	const list = page.waitForResponse(
		(response) => /\/(homework|assessments)\?limit=100/.test(response.url()) && response.ok(),
	);
	await page.goto(path);
	await list;
	await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: "Load older" })).toHaveCount(0);
}

// One sign-in for the file: signing in before every test runs into the login rate limit.
test.describe.configure({ mode: "serial" });

test.describe("principal", () => {
	let page: Page;

	test.beforeAll(async ({ browser }, testInfo) => {
		page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
		await signInAsPrincipal(page);
	});

	test.afterAll(async () => {
		await page.close();
	});

	test("lands on the dashboard", async () => {
		await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
		await expect(page.getByRole("heading", { name: "Needs you today" })).toBeVisible();
	});

	test("opens the alerts log for a day", async () => {
		await page.goto("/admin/messages/alerts");
		await expect(page.getByRole("link", { name: "Alerts log" })).toBeVisible();
		await expect(page.getByText("No absence alerts on this day")).toBeVisible();
	});

	test("opens the paged homework list", async () => {
		await expectPagedList(page, "/admin/homework", "Homework");
	});

	test("opens the paged tests list", async () => {
		await expectPagedList(page, "/admin/assessments", "Tests & exams");
	});

	test("opens Ask School OS, which says plainly when no AI key is set", async () => {
		await page.goto("/admin/ai");
		await expect(page.getByRole("heading", { name: "Ask School OS" })).toBeVisible();
		await expect(page.getByText("The assistant is not set up yet.")).toBeVisible();
	});

	test("adds a school document the assistant can quote", async () => {
		await page.goto("/admin/settings/ai");
		await expect(page.getByRole("heading", { name: "AI assistant" })).toBeVisible();
		await expect(page.getByText("Not set up yet")).toBeVisible();
		await page.getByLabel("Document title").fill("Parent handbook");
		await page
			.getByLabel("Document text")
			.fill("# Fees\n\nFees are due by the 10th. A late fee of Rs 500 is added after that.");
		await page.getByRole("button", { name: "Add document" }).click();
		await expect(page.getByText('Added "Parent handbook" in 1 passage.')).toBeVisible();
		await expect(page.getByText("Handbook · All staff · 1 passage")).toBeVisible();
	});

	test("sees consent and medical notes in privacy settings", async () => {
		await page.goto("/admin/settings/privacy");
		await expect(page.getByRole("heading", { name: "Privacy and consent" })).toBeVisible();
		await expect(page.getByText(/guardians opted in/)).toBeVisible();
		await expect(page.getByRole("switch", { name: "Ask before messaging" })).toBeChecked();
		await expect(page.getByRole("switch", { name: "Log every time" })).toBeDisabled();
	});

	test("posts an urgent banner that shows on every screen until hidden", async () => {
		await page.goto("/admin/notices");
		await page.getByRole("button", { name: "New notice" }).click();
		await page.getByRole("button", { name: "Everyone" }).click();
		await page.getByLabel("Title").fill("Gate 2 is closed today");
		await page.getByLabel("Message").fill("Please use the main gate on Jinnah Road.");
		await page.getByRole("checkbox", { name: "Also show as a banner on every screen" }).click();
		await page.getByLabel("Importance").selectOption("urgent");
		await page.getByRole("button", { name: "Send now" }).click();
		// Click inside the confirm dialog itself: `.last()` could still find the composer's button
		// if the dialog had not opened yet.
		await page
			.getByRole("dialog", { name: "Send Gate 2 is closed today?" })
			.getByRole("button", { name: "Send now" })
			.click();
		await expect(page.getByText("Gate 2 is closed today is sent")).toBeVisible();

		await page.goto("/admin/students");
		const banner = page.getByRole("alert").filter({ hasText: "Gate 2 is closed today" });
		await expect(banner).toBeVisible();
		await banner.getByRole("button", { name: "Hide Gate 2 is closed today" }).click();
		await expect(banner).toBeHidden();
	});
});
