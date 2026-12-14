# Kickoff brief: Construction Update Newsletters

> Give this file to Claude at the start of `/kickoff`. It holds the owner's
> decisions, so the interview only needs to ask about what is still open.
> The `reference/` folder next to it holds the working offline version
> (Newsletter Studio v1.0) whose engine moves into this tool.
>
> Owner: Planning / PMO, El Gouna. Written 2026-12-14.

## 1. Purpose

Each quarter, El Gouna Real Estate sends every unit owner a **construction update
newsletter**: one page per unit with two site photos, the unit's construction
progress (POC %), a status line, a description of the current stage, and the
project's overall progress.

Today it is a chain of hand-offs:
- Planning prepares the *Units for Photography* Excel.
- Marketing's photographer delivers photos on Google Drive, in folders named Project / Unit.
- Designers keep one PowerPoint template per project.
- Planning merges everything with an offline tool.
- The client relations team sends the results by Outlook.

This tool puts those hand-offs in one place with sign-in, so that:
- **designers** upload their own PowerPoint designs, with no limits on the design;
- **client relations** upload photos, generate, check and send without asking Planning;
- **Planning** (admin) uploads the quarter's data and sees where every unit stands.

### The pains this must remove
1. Photos arrive as `DSC01810.JPG` inside folders whose names don't match the
   unit codes (`fs0-07`, `kamaran 5`, `north bay 1&2`). Today someone renames them by hand.
2. Templates live on one laptop. A designer cannot update one without
   sending it to Planning.
3. PDF/JPEG export depends on one laptop running Python, which colleagues
   cannot install.
4. Nobody can see which units are waiting for photos, generated, checked or sent.
5. Hand-typed numbers go stale in templates (Kamaran said "K4: 62%" for
   quarters after it changed).

## 2. The owner's firm decisions

These are settled. Do not re-open them in the interview.

1. **A separate tool.** It is not part of Extra Works Hub: a different repository,
   a different Supabase project and a different Cloudflare Worker. Code may be
   *copied* from the Hub (Section 9), but nothing is shared at runtime.
2. **The design is the designer's own PowerPoint, and the tool never limits it.**
   The tool has **no in-browser design editor** and never redraws a design. A
   designer uses any layout, fonts, shapes, number of slides or artwork. The
   only conventions are:
   - data fields are written as `{{Field Name}}` in any text box;
   - photo frames are pictures named `Image 1`, `Image 2`, … in PowerPoint's
     Selection Pane (any number, any size, any shape or crop).

   The tool *reads* the uploaded template, reports which fields and frames it found,
   and flags names it doesn't recognise. It never changes the design.
3. **PDF and JPEG are made by real PowerPoint**, so the output is exactly what the
   designer made. On the free hosting, that happens on a client relations laptop
   through the no-install converter (`reference/tools/convert.ps1`). Later, the
   Digital Transformation (DT) team replaces it with a server conversion.
4. **High-quality photos and a flexible uploader** (Section 6, M4).
5. **Built the DT team's way**, on `internal-tool-template` with its rules, so that
   `/handover` is an afternoon's work and DT can move it to a bigger host,
   connect live data and publish it.
6. **Live data later.** The quarter's data comes in as an Excel upload now. The
   import is written as a replaceable "adapter", so DT can switch it to a live
   feed without touching the screens.

## 3. Users and roles (4)

| Capability | Admin (Planning) | Designer | Client relations | Viewer |
|---|:-:|:-:|:-:|:-:|
| Upload the quarter's units Excel, open or close a cycle | yes | no | no | no |
| Manage projects (names, aliases, unit-code patterns, which template) | yes | no | no | no |
| Upload or replace a template, see its check report | yes | **yes** | no | no |
| Upload photos, choose Image 1/2 per unit | yes | no | **yes** | no |
| Generate newsletters, upload converted PDF/JPEG | yes | no | **yes** | no |
| Approve a newsletter | yes | no | **yes** | no |
| Manage client emails, make Outlook drafts, mark as sent | yes | no | **yes** | no |
| See everything, download files | yes | templates only | yes | yes |
| Users screen | yes | no | no | no |

Employees only. Invites are sign-in links the admin copies (Hub DECISIONS 0034).

## 4. The things (7)

1. **Project**: name, aliases (every name the Excel or photo folders use), an
   optional unit-code pattern (e.g. `^K6-` → Kamaran K6), its template, plus header,
   POC % and description from the "Per Project" sheet for each cycle.
   Seed it from `reference/config/projects.json`.
2. **Template**: an uploaded `.pptx` for a project, with **versions** (each upload
   is a new version; one is active). It stores the check report (fields found,
   photo frames, unknown fields) and a preview image (from the converter or
   uploaded by the designer). There is a "Default" template for projects with none.
3. **Cycle**: a quarter (`Q3-2026`). It stores its period label, which import it used
   and its state (open / closed / archived).
4. **Cycle unit**: one row per unit in the cycle, from the Excel: code, project,
   delivery date, POC %, status, description, source sheet, plus any extra
   columns kept as data.
5. **Photo**: a photo uploaded for a cycle unit (storage path, size,
   pixel size, camera date from EXIF, original file name, original folder) and
   its slot (Image 1, Image 2, … or unused).
6. **Newsletter**: one per cycle unit. It stores which template version was used,
   the generated `.pptx`, the converted `.pdf` and `.jpg`, and its stage (below).
7. **Client**: the owner email(s) of a unit, with names and CC. Uploaded from a
   sheet or typed in. Kept across cycles.

## 5. Journey of a newsletter

`Waiting for photos` → `Ready` (template + photos chosen) → `Generated` (PPTX) →
`Converted` (PDF + JPEG uploaded back) → `Approved` → `Draft made` (Outlook
.eml) → `Sent` (marked on trust, with the date).

Rules:
- A newsletter goes back to `Ready` if its photos, data or template version change after it was generated.
- Only Admin can re-open a `Sent` one.

## 6. Method statements (how it works and why)

**M1: Templates.**
- Upload by drag and drop.
- The tool unzips the PPTX in the browser, lists `{{fields}}` and `Image N` frames, and flags unknown fields against the field list in Section 8.
- An upload is saved as a new version and is never edited by the tool.
- If a template has a mistake, it is still saved; the problems are shown to the designer.

**M2: Generating (mail merge).**
- Fills the designer's PPTX by editing its XML: text placeholders are replaced even when PowerPoint split them across runs, and each `Image N` picture is pointed at the unit's photo, center-cropped to that frame's shape.
- Nothing else in the file is touched.
- This is the engine in `reference/Newsletter Studio.html` (`replaceInParagraph`, `buildPptx`, `unzip`/`zipBuild`), tested and in use. Port it to TypeScript as **one pure module with no browser or server dependencies** (`src/lib/merge/`).
- On the free plan it runs in the browser, because the Worker allows about 10 ms of processing per request (Hub DECISIONS 0068). The same module runs on a server when DT moves the tool to a bigger host.
- The browser fills in data only; it does not draw or design anything.

**M3: PDF/JPEG conversion.**
- Client relations downloads a batch (ZIP of PPTX), runs `Convert to PDF and JPEG.bat` (PowerPoint, no install), and drags the results back onto the tool.
- The tool matches files to units by name and moves them to `Converted`.
- This step is behind one interface ("a converted file arrives for unit X"). The **graduation item** for DT is server conversion, e.g. Microsoft Graph convert-to-PDF via SharePoint/OneDrive, or a conversion service.

**M4: Photos (high quality, flexible).**
- **Two ways in:**
  - Per unit: pick files or drag them in.
  - Bulk: choose the photographer's whole delivery folder (File System Access API, Edge/Chrome). The tool matches folders to units and the user confirms.
- **Big folders:** like the Hub, keep the folder handle and only open a unit's subfolder when needed. Never read the whole tree up front. Matching rules are in `reference/Newsletter Studio.html` (`ukey`, `ukeyLoose`, ancestor folders, `Unit_1.jpg` file names, a suggested unit for close names).
- **Quality:** by default keep up to **4000 px on the long edge at JPEG 0.92** (about 2–3 MB, print quality for any frame). Admin can set "keep originals". Read EXIF orientation and the camera date.
- **Upload:** resumable/chunked (Supabase TUS), 3 at a time, per-file progress, automatic retry, safe to close and resume. Only photos a user *keeps* are uploaded; the rest stay on the laptop.
- **Storage:** about 600 photos × 2.5 MB ≈ 1.5 GB per quarter, above Supabase's free 1 GB.
  - Decision: the storage code sits behind one module (`src/lib/storage/`).
  - A per-cycle **archive** step removes unused photos and keeps only the chosen ones plus the final PDF/JPEG.
  - **Graduation item:** a bigger storage plan, or SharePoint/Azure Blob/R2.
  - Show storage use on the admin home screen (Hub `storage_usage()`).

**M5: Data import (the adapter).**
- Upload the quarterly Excel as it is. Read the "Per Unit", "1Y Delivery" and "Per Project" sheets by header names, not positions (reader: `analyseWorkbook` in the reference).
- **Stage → preview → apply** (Hub DECISIONS 0019): show new, changed and removed units before anything is written.
- The adapter outputs a fixed shape (`CycleUnitInput`, `ProjectFigureInput`).
- **Graduation item:** DT replaces the Excel adapter with a live feed (iGouna/ERP API). Screens and tables stay the same.

**M6: Sending.**
- Outlook drafts as `.eml` (`X-Unsent: 1`, no `From`), copied from Hub `src/lib/newsletter/eml.ts`. Outlook opens each one as a draft from the sender's own mailbox, with their signature.
- The JPEG is shown in the body and the PDF is attached. Recipients come from the unit's clients plus a CC rule.
- Batch: a ZIP of `.eml` files, or one at a time.
- Marked `Sent` by the user (on trust, as in Hub DECISIONS 0017).
- **Graduation item:** Microsoft Graph `sendMail`.

**M7: Lessons from Extra Works Hub to copy from day one.**
- **Sign-in:**
  - invites and resets are copied one-time links with a Continue step (0034);
  - a busy database is never treated as "signed out" (0061).
- **Free-plan limits:**
  - `@/components/link` with no prefetch (0061);
  - screens cached for 180 seconds, and every save clears the cache with `revalidatePath` (0072);
  - `WaitTurn`: when the host answers 503, the browser retries in turns instead of showing an error page (0070);
  - long lists are drawn a part at a time (0068);
  - Smart Placement and loading skeletons (0051).
- **Code and releases:**
  - browser-only libraries are kept out of the server bundle (0029);
  - releases are built by GitHub Actions on Linux, never from Windows (0010), and the release applies migrations (0035);
  - photos are served through a signed route, not public links (0022).

## 7. Screens (10)

1. **Home**: this cycle's progress by stage and by project, things needing attention, and storage use.
2. **Import**: upload the Excel → preview of the changes → apply (admin).
3. **Units**: the cycle's units with filters (stage, project, missing photos, problems), select many, then generate / download ZIP / make drafts.
4. **Unit page**: data, photo slots with a picker (swap, replace), the newsletter files and their stage, the clients and the send button.
5. **Photo intake**: bulk folder matching and the upload queue with progress.
6. **Templates**: per project, upload a new version, see the check report and preview, and set the active version (designer and admin).
7. **Projects**: aliases, unit pattern, template, and this cycle's project figures (admin).
8. **Clients**: unit → owner emails, with a sheet upload.
9. **Converted files**: drop the PDF/JPEGs here; shows what matched and what didn't.
10. **Users** (admin).

## 8. Template fields (the designer's list)

`{{Date}}` (the cycle period) · `{{Unit Name}}` · `{{Project}}` · `{{Photo date}}`
(camera date of Image 1) · `{{Progress %}}` (unit POC) · `{{Project Progress}}` ·
`{{Project Header}}` · `{{Project Description}}` · `{{Top Description}}` (unit
status) · `{{Bottom Description}}` (unit description) · `{{Delivery Date}}` ·
`{{Newsletter Date}}` (today).

Any other Excel column can also be used by its header name.

Number format: percentages are rounded down (never show 100% early); dates are written `07-May-2025`.

## 9. What to reuse

From `reference/` (Newsletter Studio v1.0, this owner's offline tool):
- the merge engine;
- the Excel reader for the quarterly workbook;
- folder → unit matching;
- EXIF date reading;
- `convert.ps1` (with retry when PowerPoint is busy);
- `projects.json`;
- the 15 templates, including `Default template.pptx` and the fixed Kamaran one.

From Extra Works Hub (copy the code; do not link the two tools):
- `src/lib/newsletter/eml.ts`, `outlook.ts`, `photo-folder.ts`, `match-folder.ts`, `shrink-photo.ts`, `clients.ts`;
- `src/components/wait-turn.tsx`, `src/lib/wait-turn.ts`, `src/components/link.tsx`, `busy-screen.tsx`, `load-problem.tsx`, `src/components/shell/screen-age.tsx`;
- the admin-users sign-in-link flow;
- `.github/workflows/deploy.yml`;
- `scripts/check-laptop.ps1`.

## 10. For the DT team (graduation triggers, known now)

- **Client emails are customer contact details.** This is accepted on the same basis as Hub DECISIONS 0003. Move to company accounts at handover.
- Server-side PPTX→PDF/JPEG conversion (M3).
- Sending through Microsoft Graph (M6).
- A live data feed instead of Excel (M5).
- Storage larger than the free tier (M4).
- Custom domain, SSO with company accounts, custom SMTP.

## 11. Not in version 1

- An in-browser design editor (ruled out by the owner).
- Clients reading newsletters online.
- An Arabic version.
- Scheduled sending.
