import { expect, test } from "@playwright/test";
import { PRINCIPAL } from "./helpers";

test.describe("signed-out visitors", () => {
	test("go to the login page before an admin page renders, then back", async ({ page }) => {
		const response = await page.goto("/admin/students?tab=guardians");
		// The redirect happens on the server: the admin page never came down.
		expect(response?.request().redirectedFrom()?.url()).toContain("/admin/students");
		await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fstudents%3Ftab%3Dguardians$/);
		await expect(page.getByText("Welcome back")).toBeVisible();

		await page.locator("#email").fill(PRINCIPAL.email);
		await page.locator('input[type="password"]').fill(PRINCIPAL.password);
		await page.keyboard.press("Enter");
		await expect(page).toHaveURL(/\/admin\/students\?tab=guardians$/);
	});

	test("cannot be sent to another site after signing in", async ({ page }) => {
		await page.goto("/login?next=https%3A%2F%2Fevil.example%2F");
		await page.locator("#email").fill(PRINCIPAL.email);
		await page.locator('input[type="password"]').fill(PRINCIPAL.password);
		await page.keyboard.press("Enter");
		await expect(page).toHaveURL(/127\.0\.0\.1:3006\/admin$/);
	});
});
