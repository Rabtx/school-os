import { expect, test } from "@playwright/test";

test("home redirects to the Rahl landing page and links to the existing auth routes", async ({
	page,
}) => {
	await page.goto("/");
	await expect(page).toHaveURL(/\/landing$/);
	await expect(
		page.getByRole("heading", { level: 1, name: "The school day, in focus." }),
	).toBeVisible();
	await expect(page.getByText("Illustrative data")).toBeVisible();
	await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();

	await page.getByRole("link", { name: "Create an account" }).first().click();
	await expect(page).toHaveURL(/\/register$/);

	await page.goto("/landing");
	await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
	await expect(page).toHaveURL(/\/login$/);
});

test("mobile visitors can explore each role and open the FAQ", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/landing");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

	await expect(page.getByRole("radio", { name: "School leaders" })).toBeChecked();
	await expect(page.getByText("Attendance report", { exact: true })).toBeVisible();

	await page.getByRole("radio", { name: "School leaders" }).focus();
	await page.keyboard.press("ArrowRight");
	await expect(page.getByRole("radio", { name: "Teachers" })).toBeChecked();
	await expect(page.getByText("Class 7A · Roll call", { exact: true })).toBeVisible();

	await page.getByText("Families", { exact: true }).click();
	await expect(page.getByRole("radio", { name: "Families" })).toBeChecked();
	await expect(page.getByText("My children · Areeba R.", { exact: true })).toBeVisible();

	await page.getByText("Are WhatsApp arrival alerts live?", { exact: true }).click();
	await expect(
		page.getByText("automatic WhatsApp arrival alerts are still being tested.", { exact: false }),
	).toBeVisible();
});
