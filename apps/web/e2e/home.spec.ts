import { expect, test } from "@playwright/test";

test("home opens the Rahl landing page and preserves registration and sign-in", async ({
	page,
}) => {
	await page.goto("/");
	await expect(page).toHaveURL(/\/landing$/);
	await expect(
		page.getByRole("heading", { level: 1, name: "One place to run the school day." }),
	).toBeVisible();
	await expect(page.getByText("Illustrative views with sample school records.")).toBeVisible();
	await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
	await page.getByRole("link", { name: "Set up your school" }).click();
	await expect(page).toHaveURL(/\/register$/);
	await page.goto("/landing");
	await page.getByRole("link", { name: "Sign in" }).click();
	await expect(page).toHaveURL(/\/login$/);
});

test("mobile visitors can explore attendance from gate to office with a keyboard", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/landing");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await page.getByRole("link", { name: "See how it works" }).click();
	await expect(page).toHaveURL(/#how$/);
	const panel = page.locator("#school-day-panel");
	const gate = page.getByRole("radio", { name: /Scan in at the gate/ });
	const classroom = page.getByRole("radio", { name: /Take roll in class/ });
	const office = page.getByRole("radio", { name: /Check attendance from the office/ });
	await expect(office).toBeChecked();
	await expect(panel.getByText("School attendance")).toBeVisible();
	await office.focus();
	await page.keyboard.press("ArrowRight");
	await expect(gate).toBeChecked();
	await expect(panel.getByText("Gate arrivals")).toBeVisible();
	await page.keyboard.press("ArrowRight");
	await expect(classroom).toBeChecked();
	await expect(panel.getByText("Class register")).toBeVisible();
});
