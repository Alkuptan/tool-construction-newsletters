import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { makeXlsx } from "../helpers/make-xlsx";

/**
 * Batch three: converted PDF/JPEG back in, approve, client email, Outlook
 * draft, sent, admin re-open; the Clients sheet; viewer limits. Runs after
 * 3-batch-two.spec.ts (same open cycle, one worker), on a unit it generated.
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

let code = "";
const stamp = String(Date.now()).slice(-6);

test("client relations drops the converted PDF and JPEG back", async ({ page }) => {
  await login(page, "relations@dev.local");
  await page.goto("/units");
  await page.getByLabel("Stage").selectOption("generated");
  const first = page.getByTestId("units").getByRole("link").first();
  code = (await first.textContent())!.trim();
  test.skip(!code, "needs a generated newsletter from 3-batch-two.spec.ts");

  const jpeg = Buffer.from(
    await page.evaluate(async () => {
      const c = new OffscreenCanvas(400, 560);
      const g = c.getContext("2d")!;
      g.fillStyle = "#c63";
      g.fillRect(0, 0, 400, 560);
      const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.8 });
      return [...new Uint8Array(await blob.arrayBuffer())];
    }),
  );
  await page.goto("/converted");
  await page.getByTestId("converted-files").setInputFiles([
    {
      name: `${code} Newsletter.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
    },
    { name: `${code} Newsletter.jpg`, mimeType: "image/jpeg", buffer: jpeg },
    {
      name: "Someone else Newsletter.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n"),
    },
  ]);
  const row = page.getByTestId("converted-pairs").getByRole("row").filter({ hasText: code });
  await expect(row).toContainText("✓");
  await expect(page.getByTestId("converted-unmatched")).toContainText(
    "Someone else Newsletter.pdf",
  );
  await page.getByRole("button", { name: /Save files for 1 unit/ }).click();
  await expect(row).toContainText("Saved");
});

test("approve, add the owner's email, make the Outlook draft, mark sent", async ({ page }) => {
  test.skip(!code, "needs the unit from the previous test");
  await login(page, "relations@dev.local");
  await page.goto("/units");
  await page.getByRole("link", { name: code, exact: true }).click();
  await page.waitForURL(/\/units\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("stage")).toHaveText("Converted");
  await expect(page.getByTestId("converted-jpg")).toBeVisible();

  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByTestId("stage")).toHaveText("Approved");
  await expect(page.getByRole("button", { name: "Make Outlook draft" })).toBeDisabled();

  const form = page.getByTestId("add-client");
  await form.getByLabel("Client name").fill("Mr. Test Owner");
  await form.getByLabel("Client email").fill(`owner-${stamp}@example.com`);
  await form.getByRole("button", { name: "Add" }).click();
  await expect(page.getByTestId("clients")).toContainText(`owner-${stamp}@example.com`);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Make Outlook draft" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${code} Newsletter.eml`);
  const eml = readFileSync(await file.path(), "utf8");
  expect(eml).toContain("X-Unsent: 1");
  expect(eml).toContain(`To: owner-${stamp}@example.com`);
  expect(eml).toContain(`filename="${code} Newsletter.pdf"`);
  expect(eml).toContain('src="cid:newsletter"');
  await expect(page.getByTestId("stage")).toHaveText("Draft made");

  await page.getByRole("button", { name: "Mark sent" }).click();
  await expect(page.getByTestId("stage")).toHaveText("Sent");
  await expect(page.getByTestId("generate-one")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Re-open" })).toHaveCount(0);
});

test("only the admin can re-open a sent newsletter", async ({ page }) => {
  test.skip(!code, "needs the unit from the previous test");
  await login(page, "admin@dev.local");
  page.on("dialog", (d) => void d.accept());
  await page.goto("/units");
  await page.getByRole("link", { name: code, exact: true }).click();
  await page.waitForURL(/\/units\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("stage")).toHaveText("Sent");
  await page.getByRole("button", { name: "Re-open" }).click();
  await expect(page.getByTestId("stage")).toHaveText("Approved");
});

test("client relations uploads a clients sheet", async ({ page }) => {
  await login(page, "relations@dev.local");
  await page.goto("/clients");
  await page.getByTestId("clients-sheet").setInputFiles({
    name: "owners.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(
      makeXlsx([
        {
          name: "Owners",
          rows: [
            ["Unit", "Client Name", "Email", "Type"],
            [
              `SHEET-${stamp}`,
              "Mrs. Sheet Owner",
              `sheet-${stamp}@example.com; cc-${stamp}@example.com`,
              "To",
            ],
            [`SHEET-${stamp}`, "Agent", "not-an-email", "CC"],
          ],
        },
      ]),
    ),
  });
  const preview = page.getByTestId("sheet-preview");
  await expect(preview).toContainText("2 client email(s) for 1 unit(s)");
  await expect(preview).toContainText("not-an-email");
  await preview.getByRole("button", { name: "Add 2 client email(s)" }).click();
  await expect(page.getByTestId("clients")).toContainText(`sheet-${stamp}@example.com`);
});

test("viewer reads clients but cannot add, convert or approve", async ({ page }) => {
  await login(page, "member@dev.local");
  await page.goto("/clients");
  await expect(page.getByTestId("clients")).toContainText(`sheet-${stamp}@example.com`);
  await expect(page.getByTestId("add-client")).toHaveCount(0);
  await page.goto("/converted");
  await expect(page).toHaveURL(/\/$/);
  if (code) {
    await page.goto("/units");
    await page.getByRole("link", { name: code, exact: true }).click();
    await page.waitForURL(/\/units\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId("journey")).toHaveCount(0);
  }
});

test("admin sets the email wording", async ({ page }) => {
  await login(page, "admin@dev.local");
  await page.goto("/settings");
  await expect(page.getByLabel("Email subject")).toHaveValue(/\{Unit\}/);
  await expect(page.getByLabel("Email wording")).toHaveValue(/\{newsletter\}/);
});
