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

test.describe("principal", () => {
	test.beforeEach(async ({ page }) => {
		await signInAsPrincipal(page);
	});

	test("lands on the dashboard", async ({ page }) => {
		await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
	});

	test("opens the alerts log for a day", async ({ page }) => {
		await page.goto("/admin/messages/alerts");
		await expect(page.getByRole("link", { name: "Alerts log" })).toBeVisible();
		await expect(page.getByText("No absence alerts on this day")).toBeVisible();
	});

	test("opens the paged homework list", async ({ page }) => {
		await expectPagedList(page, "/admin/homework", "Homework");
	});

	test("opens the paged tests list", async ({ page }) => {
		await expectPagedList(page, "/admin/assessments", "Tests & exams");
	});

	test("sees consent and medical notes in privacy settings", async ({ page }) => {
		await page.goto("/admin/settings/privacy");
		await expect(page.getByRole("heading", { name: "Privacy and consent" })).toBeVisible();
		await expect(page.getByText(/guardians opted in/)).toBeVisible();
		await expect(page.getByRole("switch", { name: "Ask before messaging" })).toBeChecked();
		await expect(page.getByRole("switch", { name: "Log every time" })).toBeDisabled();
	});

	test("posts an urgent banner that shows on every screen until hidden", async ({ page }) => {
		await page.goto("/admin/notices");
		await page.getByRole("button", { name: "New notice" }).click();
		await page.getByRole("button", { name: "Everyone" }).click();
		await page.getByLabel("Title").fill("Gate 2 is closed today");
		await page.getByLabel("Message").fill("Please use the main gate on Jinnah Road.");
		await page.getByRole("checkbox", { name: "Also show as a banner on every screen" }).click();
		await page.getByLabel("Importance").selectOption("urgent");
		await page.getByRole("button", { name: "Send now" }).click();
		// The confirm dialog.
		await page.getByRole("button", { name: "Send now" }).last().click();
		await expect(page.getByText("Gate 2 is closed today is sent")).toBeVisible();

		await page.goto("/admin/students");
		const banner = page.getByRole("alert").filter({ hasText: "Gate 2 is closed today" });
		await expect(banner).toBeVisible();
		await banner.getByRole("button", { name: "Hide Gate 2 is closed today" }).click();
		await expect(banner).toBeHidden();
	});
});
