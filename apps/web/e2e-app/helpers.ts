import { expect, type Page } from "@playwright/test";

/** From `seed-demo-logins.ts`; dev-only accounts in the seeded e2e database. */
export const PRINCIPAL = { email: "seed.principal@northwood.demo", password: "NorthwoodDemo1" };
/** Set on one guardian by `scripts/bash/e2e-app-setup.sh`. */
export const PARENT_PHONE = process.env.E2E_PARENT_PHONE ?? "0300 0000123";

export async function signInAsPrincipal(page: Page) {
	await page.goto("/login");
	await page.locator("#email").fill(PRINCIPAL.email);
	await page.locator('input[type="password"]').fill(PRINCIPAL.password);
	await page.keyboard.press("Enter");
	await page.waitForURL(/\/admin/);
}

/** Phone sign-in; the API runs with AUTH_DEV_EXPOSE_CODES, so the code shows on the page. */
export async function signInAsParent(page: Page) {
	await page.goto("/login");
	await page.getByRole("button", { name: "Sign in with your phone" }).click();
	await page.locator("#phone-number").fill(PARENT_PHONE);
	await page.getByRole("button", { name: "Send me a code" }).click();
	const code = page.locator(".font-mono").first();
	await expect(code).toHaveText(/^\d{6}$/);
	await page.locator("#phone-code").fill((await code.innerText()).trim());
	await page.getByRole("button", { name: "Sign in" }).click();
	await page.waitForURL(/\/admin/);
}
