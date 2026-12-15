import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { test, expect, type Page } from "@playwright/test";
import { makeXlsx } from "../helpers/make-xlsx";

/**
 * Batch two: photo intake (shared NB-064A-B photos, Units check lists),
 * Image 1 / 2 slots, generating and downloading — as client relations — and
 * what a viewer may not do. Needs: pnpm db:reset && pnpm load-templates.
 */
const PASSWORD = "devpassword123";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password$/i).fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const unitRow = (page: Page, code: string) =>
  page
    .getByTestId("units")
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: code, exact: true }) });

test.describe.configure({ mode: "serial" });

// digits only: a shared name is "digits then letters" (NB-064A-B)
const id = String(Date.now()).slice(-6);
const A = `NB-${id}A`;
const B = `NB-${id}B`;
const ONE = `AI-${id}1`;
const NONE = `AI-${id}2`;

test("admin opens a cycle with four units", async ({ page }) => {
  await login(page, "admin@dev.local");
  page.on("dialog", (d) => void d.accept());
  await page.goto("/import");
  const close = page.getByRole("button", { name: "Close cycle" });
  if (await close.count()) {
    await close.first().click();
    await expect(page.getByRole("button", { name: "Close cycle" })).toHaveCount(0);
  }
  await page.getByTestId("excel-file").setInputFiles({
    name: "photos test.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(
      makeXlsx([
        {
          name: "Per Unit",
          rows: [
            ["Project", "Unit", "POC %", "Status", "Description"],
            ["Art Island", A, 0.5, "Finishing", "Tiles"],
            ["Art Island", B, 0.6, "Finishing", "Paint"],
            ["Art Island", ONE, 0.7, "MEP", "Pipes"],
            ["Art Island", NONE, 0.8, "MEP", "Cables"],
          ],
        },
      ]),
    ),
  });
  await page.getByLabel(/period/i).fill(`PH-${id}`);
  await page.getByRole("button", { name: "Check the changes" }).click();
  await page.waitForURL(/\/import\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Apply" }).click();
  await page.waitForURL((url) => url.pathname === "/");
});

test("client relations uploads the photographer's folder; shared photos go to both units", async ({
  page,
}) => {
  await login(page, "relations@dev.local");
  await page.goto("/photos");

  // real JPEGs, made by the browser
  const jpeg = async (hue: number) =>
    Buffer.from(
      await page.evaluate(async (h) => {
        const c = new OffscreenCanvas(640, 480);
        const g = c.getContext("2d")!;
        g.fillStyle = `hsl(${h} 70% 50%)`;
        g.fillRect(0, 0, 640, 480);
        const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.8 });
        return [...new Uint8Array(await blob.arrayBuffer())];
      }, hue),
    );
  const root = path.join(mkdtempSync(path.join(tmpdir(), "photos-")), "Site visit");
  for (const [dir, files] of [
    [`${A}-B`, ["1.jpg", "2.jpg"]],
    [ONE, ["a.jpg"]],
    ["Mystery-9", ["x.jpg"]],
  ] as const) {
    mkdirSync(path.join(root, dir), { recursive: true });
    for (const [i, f] of files.entries())
      writeFileSync(path.join(root, dir, f), await jpeg(i * 120));
  }
  await page.getByTestId("photo-folder").setInputFiles(root);

  await expect(page.getByTestId("intake-summary")).toContainText(
    "4 photos in 3 folders; 3 match a unit",
  );
  await expect(page.getByTestId("no-photos")).toContainText(NONE);
  await expect(page.getByTestId("no-photos")).not.toContainText(A);
  await expect(page.getByTestId("not-in-excel")).toContainText("Mystery-9");
  const shared = page
    .getByTestId("folders")
    .getByRole("row")
    .filter({ hasText: `${A}-B` });
  await expect(shared).toContainText(A);
  await expect(shared).toContainText(B);

  await page.getByRole("button", { name: "Upload 3 photos" }).click();
  await expect(page.getByTestId("upload-progress")).toContainText("3 of 3 done");

  // choosing the same folder again uploads nothing new
  await page.getByTestId("photo-folder").setInputFiles(root);
  await expect(page.getByTestId("intake-summary")).toContainText("(3 already uploaded)");
  await expect(page.getByTestId("no-photos-title")).toContainText("(1)");

  // a folder can be given to several units by hand (not uploaded here)
  const mystery = page.getByTestId("folders").getByRole("row").filter({ hasText: "Mystery-9" });
  // several codes typed at once (comma between them), added with Enter
  await mystery.getByLabel(/^Unit for /).fill(`${ONE}, ${NONE}`);
  await mystery.getByLabel(/^Unit for /).press("Enter");
  const chosen = mystery.getByTestId("folder-unit");
  await expect(chosen).toHaveText([ONE, NONE]);
  await expect(page.getByTestId("not-in-excel")).not.toContainText("Mystery-9");
  await mystery.getByRole("button", { name: `Remove ${ONE} from Site visit/Mystery-9` }).click();
  await expect(chosen).toHaveText([NONE]);
  await mystery.getByRole("button", { name: "undo" }).click();
  await expect(chosen).toHaveCount(0);

  // filters: only the folders with no unit yet; find a unit with no photos
  await page.getByLabel("Which folders").selectOption("none");
  await expect(page.getByTestId("folders").getByRole("row")).toHaveCount(2);
  await page.getByLabel("Find a unit with no photos").fill(NONE.toLowerCase());
  await expect(page.getByTestId("no-photos").getByRole("listitem")).toHaveCount(1);

  // a unit with no photos is given a folder from the check list
  await page.getByLabel(`Folder for ${NONE}`).fill("Site visit/Mystery-9");
  await page.getByLabel(`Folder for ${NONE}`).press("Enter");
  await expect(page.getByTestId("no-photos-title")).toContainText("(0)");
  await page.getByLabel("Which folders").selectOption("some");
  await expect(mystery.getByTestId("folder-unit")).toHaveText([NONE]);

  // a folder not in the Excel is given its unit from the check list
  await mystery.getByRole("button", { name: "undo" }).click();
  await page.getByLabel("Which folders").selectOption("all");
  await page
    .getByTestId("not-in-excel")
    .getByLabel(/^Unit for Site visit\/Mystery-9/)
    .fill(NONE);
  await page
    .getByTestId("not-in-excel")
    .getByLabel(/^Unit for /)
    .press("Enter");
  await expect(mystery.getByTestId("folder-unit")).toHaveText([NONE]);
  await expect(page.getByTestId("not-in-excel")).not.toContainText("Mystery-9");
});

test("units list shows frames and stages", async ({ page }) => {
  await login(page, "relations@dev.local");
  await page.goto("/units");
  await expect(unitRow(page, A)).toContainText("2/2");
  await expect(unitRow(page, A).getByTestId("stage")).toHaveText("Ready");
  await expect(unitRow(page, B).getByTestId("stage")).toHaveText("Ready");
  await expect(unitRow(page, ONE)).toContainText("1/2");
  await expect(unitRow(page, ONE).getByTestId("stage")).toHaveText("Waiting for photos");
  await expect(unitRow(page, NONE).getByTestId("stage")).toHaveText("Waiting for photos");
});

test("client relations swaps Image 1 / 2, generates and downloads the newsletter", async ({
  page,
}) => {
  await login(page, "relations@dev.local");
  await page.goto("/units");
  await page.getByRole("link", { name: A, exact: true }).click();
  await expect(page.getByRole("heading", { name: A })).toBeVisible();
  const photos = page.getByTestId("photo");
  await expect(photos).toHaveCount(2);
  await expect(photos.first()).toContainText(`also ${B}`);

  // by default the first photo by name is Image 1, the second Image 2
  const first = photos.filter({ hasText: "1.jpg" });
  await expect(first.getByRole("button", { name: "Image 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // the second photo takes Image 1; the first moves to Image 2
  const second = photos.filter({ hasText: "2.jpg" });
  await second.getByRole("button", { name: "Image 1" }).click();
  await expect(second.getByRole("button", { name: "Image 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    photos.filter({ hasText: "1.jpg" }).getByRole("button", { name: "Image 2" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("generate-one").click();
  await expect(page.getByText("Newsletter generated.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("stage")).toHaveText("Generated");

  const download = page.waitForEvent("download");
  await page.getByTestId("download-one").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${A} Newsletter.pptx`);
  const parts = unzipSync(new Uint8Array(readFileSync(await file.path())));
  const slide = new TextDecoder().decode(parts["ppt/slides/slide1.xml"]);
  expect(slide).toContain(A);
  expect(slide).not.toMatch(/\{\{/);
  expect(Object.keys(parts).filter((n) => /ppt\/media\/nl_1_[12]\.jpeg$/.test(n))).toHaveLength(2);

  // a change after generating puts it back to Ready (out of date): swap back
  await photos.filter({ hasText: "1.jpg" }).getByRole("button", { name: "Image 1" }).click();
  await expect(page.getByText("out of date").first()).toBeVisible();
  await expect(page.getByTestId("stage")).toHaveText("Ready");
  // emptying a frame means waiting for photos again
  await photos.filter({ hasText: "2.jpg" }).getByRole("button", { name: "Image 2" }).click();
  await expect(page.getByTestId("stage")).toHaveText("Waiting for photos");
  await expect(page.getByTestId("missing-frames")).toContainText("Image 2");
});

test("client relations generates several from the list and downloads a ZIP", async ({ page }) => {
  await login(page, "relations@dev.local");
  await page.goto("/units");
  await page.getByLabel(`Select ${B}`).click();
  await page.getByLabel(`Select ${ONE}`).click();
  await page.getByTestId("generate").click();
  await expect(page.getByTestId("generate-progress")).toContainText("2 of 2 done", {
    timeout: 30_000,
  });
  await expect(unitRow(page, B).getByTestId("stage")).toHaveText("Generated");
  await expect(unitRow(page, ONE).getByTestId("stage")).toHaveText("Generated");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PPTX" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Newsletters PH-.*\.zip$/);
  const names = Object.keys(unzipSync(new Uint8Array(readFileSync(await file.path()))));
  expect(names.filter((n) => n.endsWith(".pptx")).sort()).toEqual(
    [`${ONE} Newsletter.pptx`, `${B} Newsletter.pptx`].sort(),
  );
  // the converter travels with the PPTX
  expect(names).toEqual(
    expect.arrayContaining(["Convert to PDF and JPEG.bat", "tools/convert.ps1"]),
  );
});

test("client relations also uses a photo for another unit", async ({ page }) => {
  await login(page, "relations@dev.local");
  await page.goto("/units");
  await page.getByRole("link", { name: A, exact: true }).click();
  await page.waitForURL(/\/units\/[0-9a-f-]{36}$/);
  const photo = page.getByTestId("photo").filter({ hasText: "1.jpg" });
  await photo.getByRole("button", { name: /Also use for/ }).click();
  // typed loosely, with a code that does not exist
  await photo.getByLabel("Other units for 1.jpg").fill(`AI${id}2, ZZ-999`);
  await photo.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText(`1.jpg is now also on ${NONE}.`)).toBeVisible();
  await expect(page.getByText("No unit in this cycle called ZZ-999.")).toBeVisible();
  await expect(photo).toContainText(NONE);

  await page.goto("/units");
  await page.getByRole("link", { name: NONE, exact: true }).click();
  await page.waitForURL(/\/units\/[0-9a-f-]{36}$/);
  const shared = page.getByTestId("photo");
  await expect(shared).toHaveCount(1);
  await expect(shared).toContainText(`also ${A}, ${B}`);
  // the unit had no photos: the shared one fills its first frame
  await expect(shared.getByRole("button", { name: "Image 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("viewer sees units and photos but cannot upload, choose or generate", async ({ page }) => {
  await login(page, "member@dev.local");
  await page.goto("/units");
  await expect(unitRow(page, B)).toBeVisible();
  await expect(page.getByTestId("generate")).toHaveCount(0);
  await page.getByRole("link", { name: B, exact: true }).click();
  await expect(page.getByTestId("photo")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Image 1" })).toHaveCount(0);
  await expect(page.getByTestId("generate-one")).toHaveCount(0);
  await expect(page.getByTestId("download-one")).toBeVisible();
  await page.goto("/photos");
  await expect(page).toHaveURL(/\/$/);
});
