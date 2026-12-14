import { readFileSync } from "node:fs";
import path from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";
import { test, expect, type Page } from "@playwright/test";
import { fakeQuarterWorkbook } from "../helpers/make-xlsx";

/**
 * Batch one, as each of the four people (docs/SPEC.md role matrix).
 * Needs: pnpm db:reset && pnpm load-templates (local only, fake data).
 */
const PASSWORD = "devpassword123";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password$/i).fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const nav = (page: Page) => page.getByRole("complementary").getByRole("navigation");

test.describe.configure({ mode: "serial" });

test("admin imports the quarter's Excel, previews it, applies it and sees it on Home", async ({
  page,
}) => {
  await login(page, "admin@dev.local");
  await page.goto("/import");

  // One cycle open at a time: close whatever an earlier run left open.
  page.on("dialog", (d) => void d.accept());
  const close = page.getByRole("button", { name: "Close cycle" });
  if (await close.count()) {
    await close.first().click();
    await expect(page.getByRole("button", { name: "Close cycle" })).toHaveCount(0);
  }

  const period = `E2E-${Date.now().toString(36)}`;
  await page.getByTestId("excel-file").setInputFiles({
    name: "Units for Photography Q3 2026.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(fakeQuarterWorkbook()),
  });
  await expect(page.getByText("Per Unit: 4 units · 1Y Delivery: 2 units")).toBeVisible();
  await expect(page.getByLabel(/period/i)).toHaveValue("Q3-2026");
  await page.getByLabel(/period/i).fill(period);
  await page.getByRole("button", { name: "Check the changes" }).click();

  await page.waitForURL(/\/import\/[0-9a-f-]{36}$/);
  const stats = page.getByTestId("import-stats");
  await expect(stats.getByText("Units in the Excel")).toBeVisible();
  await expect(stats).toContainText("5");
  await expect(page.getByText(/K6 101.*is on both Per Unit and 1Y Delivery/)).toBeVisible();
  await expect(page.getByText(/Mystery Project/).first()).toBeVisible();

  await page.getByRole("button", { name: "Apply" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: `Cycle ${period}` })).toBeVisible();
  const byProject = page.getByTestId("units-by-project");
  await expect(byProject.getByText("Kamaran K6")).toBeVisible();
  await expect(byProject.getByText("Kamaran K5")).toBeVisible();
  await expect(page.getByTestId("cycle-stats")).toContainText("Not this quarter");
});

test("designer starts on Templates, uploads a version with a mistake and sees it flagged", async ({
  page,
}) => {
  await login(page, "designer@dev.local");
  await page.goto("/");
  await expect(page).toHaveURL(/\/templates$/);
  await expect(nav(page).getByRole("link")).toHaveText(["Templates", "Settings"]);

  await page.getByTestId("template-card").filter({ hasText: "Default" }).first().click();
  await expect(page.getByRole("heading", { name: "Default template" })).toBeVisible();

  const parts = unzipSync(
    new Uint8Array(
      readFileSync(path.join("Kickoff pack/reference/Templates/Default template.pptx")),
    ),
  );
  const slide = new TextDecoder().decode(parts["ppt/slides/slide1.xml"]);
  parts["ppt/slides/slide1.xml"] = strToU8(slide.replace("{{Date}}", "{{Feild}}"));
  await page.getByTestId("template-file").setInputFiles({
    name: "Default template v2.pptx",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    buffer: Buffer.from(zipSync(parts)),
  });
  await expect(page.getByText("{{Feild}} is not a field the tool knows")).toBeVisible();
  await page.getByLabel("Use this version for newsletters from now on").uncheck();
  await page.getByRole("button", { name: /Save as version/ }).click();
  await expect(page.getByText(/Saved as version \d+\./)).toBeVisible();
  await expect(page.getByTestId("template-version").first()).toContainText(
    "Default template v2.pptx",
  );

  // Not for designers: the quarter's data and the admin screens.
  for (const screen of ["/import", "/projects", "/admin/users"]) {
    await page.goto(screen);
    await expect(page).toHaveURL(/\/templates$/);
  }
});

test("client relations sees the cycle and templates but cannot upload or import", async ({
  page,
}) => {
  await login(page, "relations@dev.local");
  await expect(page.getByTestId("cycle-stats")).toBeVisible();
  await expect(nav(page).getByRole("link")).toHaveText(["Home", "Templates", "Settings"]);
  await page.goto("/templates");
  await expect(page.getByRole("button", { name: "New template" })).toHaveCount(0);
  await page.getByTestId("template-card").first().click();
  await expect(page.getByText("Upload a new version")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Download" }).first()).toBeVisible();
  for (const screen of ["/import", "/projects", "/admin/users"]) {
    await page.goto(screen);
    await expect(page).toHaveURL(/\/$/);
  }
});

test("viewer reads Home and Templates, changes nothing", async ({ page }) => {
  await login(page, "member@dev.local");
  await expect(page.getByTestId("units-by-project")).toBeVisible();
  await expect(page.getByText("Storage used")).toHaveCount(0);
  await page.goto("/templates");
  await expect(page.getByRole("button", { name: "New template" })).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByText("Tool settings")).toHaveCount(0);
  await page.goto("/import");
  await expect(page).toHaveURL(/\/$/);
});
