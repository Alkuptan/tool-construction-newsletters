# PROGRESS.md — session log

> Append one short entry per working session: date, what changed (business
> terms), what's next. This is how a new session (or a new person) catches up.

## 2026-12-14 — scaffolded

Project created from internal-tool-template. Kickoff pack (owner's brief and
the offline Newsletter Studio v1.0) added.

## 2026-12-14 — kickoff interview and spec

- Spec written from the owner's brief and approved by the owner
  (`docs/SPEC.md`): 4 roles, 7 things, a 7-stage newsletter journey, 10 screens.
- Settled: units with `Export = No` show as "Not this quarter"; one global CC
  list; tool name "Construction Newsletters".
- Decisions 0002–0009, graduation triggers and the batch-one plan
  (`docs/plans/001-foundation.md`) written. Project renamed off the template
  name (database project, Worker, package).
- **Blocked:** nothing is built yet. This laptop has only Git (no Node.js,
  pnpm, Docker), so kickoff Phase 3 (local environment) and Phase 4 (build)
  could not run.

Next: in Claude Code on the web (or on a machine with Node.js 22 + Docker),
run `/kickoff` again — it resumes at Phase 3, then builds
`docs/plans/001-foundation.md`.

## 2026-12-14 — batch one built (Claude Code on the web)

- Local environment set up in the cloud (local database, fake dev users — one
  per role). Example feature removed.
- **People:** Admin, Designer, Client relations, Viewer; invites are one-time
  sign-in links to copy and send.
- **Templates:** designers drop a PowerPoint in; the tool reports the fields
  and photo frames it found and any mistakes, saves it as a new version and
  lets them choose the one in use. The 15 reference templates are version 1
  (`pnpm load-templates`).
- **Projects:** the 21 projects with their other names, unit patterns and
  templates; names in the Excel that match no project can be fixed in one click.
- **Import:** the admin uploads the quarter's Excel, sees new / changed /
  removed / not-this-quarter units and duplicates, then applies it; the cycle
  opens. Cycles can be closed and re-opened.
- **Home:** this cycle's units by project, things needing attention, storage use (admin).
- **Settings:** photo quality and the CC list (admin).
- Checked: 71 unit tests, 13 database role checks (`pnpm test:rls`), 8 screen
  tests signing in as each of the 4 roles (`pnpm e2e`). Cloudflare build: the
  Worker is 1.9 MiB gzipped (free limit 3 MiB).

Next: `/go-live` (needs the owner's own Supabase and Cloudflare accounts), then
batch 2 — units list and unit page, photo intake, generating newsletters.

## 2026-12-14 — Live

- Live at https://tool-construction-newsletters.mohamedalkuptan.workers.dev
  (Cloudflare Workers Builds from `main`; DECISIONS 0015).
- Cloud database created, migrations 0001–0007 applied, public sign-up off,
  15 reference templates loaded (`pnpm load-templates:cloud`), first admin
  created (the owner's work account).
- Review fixes merged with batch one: late project names kept on Apply,
  repeated Per Project rows, re-inviting an existing account.

## 2026-12-14 — Batch two: units, photos, generating

Plan: `docs/plans/002-photos-and-generating.md`. Migration 0008 (photos, unit
photos with Image N slots, newsletters; private `photos` and `newsletters`
buckets).

- **Units** (admin, client relations, viewer): every unit of the open cycle
  with its photos, frames filled (e.g. 2/2), stage (Waiting for photos /
  Ready / Generated / out of date / No template / Not this quarter) and
  problems; search and filters; select many → Generate or Download PPTX (ZIP).
- **Unit page:** the Excel data, the photos with Image 1 / Image 2 buttons
  (clicking a frame another photo holds swaps them), take a photo off, add
  photos, generate and download the newsletter, and which fields came out empty.
- **Photos** (admin, client relations): choose the photographer's folder;
  folders and photo names are matched to units (`GV63` = `GV-63`;
  `NB-064A-B` → NB-064A and NB-064B); the Units check lists (Excel units with
  no photos, photo names in no unit) can be downloaded; uploads run 3 at a
  time, shrunk to the admin's size and quality, with progress and retry, and a
  folder chosen again skips what is already uploaded. Image 1 / 2 are filled
  from the first photos by name until someone chooses.
- **Generating** runs in the browser with the v1.0 merge engine
  (`src/lib/merge/fill.ts`): fields filled even when PowerPoint split them,
  photos centre-cropped to each frame at 300 dpi, nothing else in the file
  changed. A newsletter goes out of date when the unit's data, its photos or
  the template version change.
- Checked: 101 unit tests, 18 database role checks, 15 screen tests (6 new:
  folder upload with shared photos and the check lists, slots, generate,
  download one and a ZIP, viewer limits). All 15 reference templates filled
  and opened with a PowerPoint reader; one rendered to check the photos.

## 2026-12-14 — Batch three: converted files, approval, clients, Outlook drafts

Plan: `docs/plans/003-convert-approve-send.md`. Migration 0009.

- **Converting:** the newsletters ZIP now carries `Convert to PDF and JPEG.bat`
  (the v1.0 converter, real PowerPoint on a laptop). **Converted files**
  (admin, client relations): drop the PDFs and JPEGs back; they are matched
  to units by file name and the unmatched ones are listed. A unit is
  Converted once both files are in.
- **Approval:** on the unit page, look at the JPEG and Approve (admin or
  client relations; the same person may generate and approve).
- **Clients** (admin, client relations; viewer reads): unit → owner names and
  emails (To / CC), added one by one or from a sheet (Unit, Name, Email, Type;
  a blank Unit continues the row above).
- **Outlook drafts:** one `.eml` per unit (or a ZIP): To the unit's owners, CC
  the CC rule, the subject and wording from Settings, the JPEG inside the
  email and the PDF attached. Then **Mark sent** (with the date). A Sent
  newsletter is locked; only the admin can re-open it (back to Approved).
- Regenerating clears the converted files and the approval.
- Fixed: Image 1 / 2 are now chosen once a whole upload has finished, so the
  first photo by name is always Image 1 however the uploads overlap.
- Checked: 112 unit tests, 22 database role checks, 21 screen tests (6 new:
  converted files, approve → draft → sent, admin-only re-open, clients sheet,
  viewer limits, email wording).

## 2026-12-14 — Archiving a closed cycle

Plan: `docs/plans/004-archive.md`. Migration 0010.

- **Import → Cycles** (admin): a closed cycle has **Archive…**. The dialog
  shows what goes (photos not chosen for any frame, the PowerPoint of every
  converted newsletter, with sizes) and what stays (chosen photos, PDFs and
  JPEGs, PowerPoints never converted, units, clients and Excel data).
- Archiving runs in rounds of 100 files with a running count; if it stops it
  continues where it left off. An archived cycle cannot be re-opened.
- Checked: 113 unit tests, 23 database role checks, 23 screen tests (2 new:
  close and archive, client relations has no Import screen); files on disk
  checked after archiving.

## 2026-12-14 — Past cycles

Plan: `docs/plans/005-past-cycles.md`. No database change.

- **Past cycles** (admin, client relations, viewer): closed and archived
  quarters with units / sent / PDF counts. Open one to see its units (search,
  stage, sent date, PDF), download the PDFs as a ZIP, and open a unit: its
  JPEG, PDF, dates, chosen photos and Excel data. Read only.
- Checked: 114 unit tests, 23 database role checks, 24 screen tests (new:
  viewer looks back at the archived cycle).

## 2026-12-14 — One photo for several units

Plan: `docs/plans/006-link-photo-to-units.md`. No database change.

- Unit page: each photo has **Also use for…** — type other unit codes and the
  photo is used there too (empty frames filled); unknown codes are named.
- Checked: 115 unit tests, 23 database role checks, 25 screen tests (new:
  link a photo to a unit with none; it fills Image 1 there).

## 2026-12-15 — A photo folder for several units

- **Photos → 3. Folders:** a folder can be given to several units by hand
  (tags with ×, "Add another unit…", undo), also when its name already
  matched one. Its photos upload once and are used for each unit.
- Checked: 116 unit tests, 23 database role checks, 25 screen tests.

## 2026-12-15 — Photo names: zeros at the front of a number do not count

- Photo folders and names, "Also use for…" and the Units check lists now
  match `fw-1a` to `FW-01A` and `nb-64a` to `NB-064A`; a number that is only
  0 still counts (`K5-0-1-2` is not `K5-1-2`). Exact and dash-free matches
  are tried first; a loose name two units share matches neither.
- Checked: 118 unit tests (new: the owner's examples), 25 screen tests.

## 2026-12-15 — Photo folders: the project folder helps

- A folder named like a project or alias (`Units/fanadir shores/fs-3`,
  `Units/FSF/…`) makes that project's units win; a code two projects share
  goes to the folder's project. If its project has no such unit, all units
  are tried (a "Kamaran" folder can hold K6 units). `FS0-…` and `FS-…` stay
  different units.
- Checked: 121 unit tests (new: the owner's examples), 25 screen tests.

Next: hand-over items (see PROJECT.md "Graduation triggers").

## 2026-12-15 — photos: assign from the check lists, with filters

- On Photos, a unit with no photos can be given a folder right from the
  "In the Excel, no photos" list, and an unmatched folder its unit(s) from
  "In the photos, not in the Excel". Unit choice is now a type-to-filter box
  (several codes at once). Filters on both lists (and by project) and on the
  Folders table (all / no unit yet / with a unit). No database change.

Next: owner's feedback.

## 2026-12-15 — Photos becomes a unit board (after Extra Works Hub)

- Photos rebuilt: connect the photographer's folder once (remembered), each
  unit is a card with its photos as thumbnails straight from the laptop, tick
  the ones to use (each shows the Image frame it fills), give folders to
  units or units to folders anywhere, five views with find and project
  filters, upload only what is ticked. All matching rules kept. Plan 007.

Next: owner tries it on the real quarter's folder.
