import { test, expect, type Page } from "@playwright/test";

/**
 * Archiving: runs last (one worker, files in name order). The admin closes
 * the cycle batch two and three worked in, archives it — the converted
 * newsletter's PowerPoint goes, chosen photos and the PDF/JPEG stay — and it
 * can no longer be re-opened. Client relations has no Archive.
 */
const PASSWORD = "devpassword123";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password$/i).fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test.describe.configure({ mode: "serial" });

test("admin closes and archives a cycle", async ({ page }) => {
  await login(page, "admin@dev.local");
  page.on("dialog", (d) => void d.accept());
  await page.goto("/import");
  const cycles = page.getByTestId("cycles");
  const openRow = cycles
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Close cycle" }) });
  await expect(openRow).toHaveCount(1);
  const label = (await openRow.locator("span").first().textContent())!.trim();
  await openRow.getByRole("button", { name: "Close cycle" }).click();

  const row = cycles.getByRole("listitem").filter({ hasText: label });
  await row.getByRole("button", { name: "Archive…" }).click();
  const summary = page.getByTestId("archive-summary");
  await expect(summary).toContainText(/1 PowerPoint file of converted newsletters/);
  await expect(summary).toContainText(/chosen photos?/);
  await expect(summary).toContainText("the converted PDFs and JPEGs");
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(
    page.getByText(new RegExp(`${label} archived\\. \\d+ files? removed\\.`)),
  ).toBeVisible();

  await expect(row).toContainText("Archived");
  await expect(row.getByRole("button")).toHaveCount(0);
});

test("client relations cannot archive", async ({ page }) => {
  await login(page, "relations@dev.local");
  await page.goto("/import");
  await expect(page).not.toHaveURL(/\/import$/);
});
