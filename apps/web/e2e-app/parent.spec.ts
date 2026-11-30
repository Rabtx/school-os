import { expect, test } from "@playwright/test";
import { signInAsParent } from "./helpers";

test.describe("parent", () => {
	test("signs in by phone and sees their child, with consent switches", async ({ page }) => {
		await signInAsParent(page);
		await page.goto("/admin/my-children");
		await expect(page.getByRole("heading", { name: "Messages from the school" })).toBeVisible();
		await expect(page.getByText("STUDENT ID").first()).toBeVisible();

		const whatsapp = page.getByRole("switch", { name: "Messages on WhatsApp" });
		await expect(whatsapp).not.toBeChecked();
		await whatsapp.click();
		await expect(whatsapp).toBeChecked();
		await page.reload();
		await expect(page.getByRole("switch", { name: "Messages on WhatsApp" })).toBeChecked();
	});
});
