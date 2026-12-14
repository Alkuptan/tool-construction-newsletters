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

test("viewer looks back at the archived cycle: units, PDF, JPEG, chosen photos", async ({
  page,
}) => {
  await login(page, "member@dev.local");
  await page.getByRole("link", { name: "Past cycles" }).click();
  await page.waitForURL(/\/cycles$/);
  const cycle = page.getByTestId("past-cycles").getByRole("listitem").first();
  await expect(cycle).toContainText("Archived");
  await expect(cycle).toContainText(/1 PDF/);
  await cycle.getByRole("link").click();
  await page.waitForURL(/\/cycles\/[0-9a-f-]{36}$/);
  const withPdf = page
    .getByTestId("past-units")
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: "Open" }) });
  await expect(withPdf).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Download 1 PDF (ZIP)" })).toBeEnabled();
  await withPdf.getByRole("link").first().click();
  await page.waitForURL(/\/cycles\/[0-9a-f-]{36}\/units\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("converted-jpg")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the PDF" })).toBeVisible();
  await expect(page.getByTestId("past-photos").getByRole("listitem")).not.toHaveCount(0);
  // read only: no buttons to change anything
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

test("client relations cannot archive", async ({ page }) => {
  await login(page, "relations@dev.local");
  await page.goto("/import");
  await expect(page).not.toHaveURL(/\/import$/);
});
