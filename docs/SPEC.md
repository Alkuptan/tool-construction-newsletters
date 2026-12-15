# SPEC.md — the business contract

> Written at `/kickoff` on 2026-12-14 from `Kickoff pack/KICKOFF-BRIEF.md`
> (the owner's brief) and the offline Newsletter Studio v1.0 in
> `Kickoff pack/reference/`. Nothing gets built that isn't in this file.
> Status: **approved by the owner on 2026-12-14.**

## Purpose

Each quarter, El Gouna Real Estate sends every unit owner a **construction
update newsletter**: one page per unit with two site photos, the unit's
progress (POC %), a status line, a description of the current stage, and the
project's overall progress.

**Construction Newsletters** brings the chain of hand-offs (Planning's Excel →
the photographer's photos → the designers' PowerPoint templates → the merge →
client relations' Outlook emails) into one signed-in web tool, so that:

- **designers** upload their own PowerPoint designs, with no limits on the design;
- **client relations** upload photos, generate, check and send without asking Planning;
- **Planning** (admin) uploads the quarter's data and sees where every unit stands.

It is a **separate tool** from Extra Works Hub: its own repository, database
project and Worker. Code may be copied from the Hub; nothing is shared at runtime.

### What success looks like (the pains v1 must remove)

1. Nobody renames photos by hand: the tool matches the photographer's folders
   (`fs0-07`, `kamaran 5`, `north bay 1&2`) to units, and a person only confirms.
2. Templates live in the tool, not on one laptop. A designer updates their own
   template without sending it to Planning.
3. PDF/JPEG export needs only PowerPoint and the no-install converter, on any
   client relations laptop — no Python.
4. Everyone can see which units are waiting for photos, generated, checked or sent.
5. Numbers come from the quarter's data, never hand-typed into templates.

### The design rule (firm)

The design is the designer's own PowerPoint, and **the tool never limits or
redraws it**. There is no in-browser design editor. The only conventions are:

- data fields are written as `{{Field Name}}` in any text box;
- photo frames are pictures named `Image 1`, `Image 2`, … in PowerPoint's
  Selection Pane (any number, any size, any shape or crop).

The tool reads an uploaded template, reports the fields and frames it found,
and flags names it doesn't recognise. It never changes the design file.

## Users & roles

Employees only. People join by a one-time sign-in link that the admin copies
and forwards (no invitation emails).

| Capability                                                         | Admin (Planning) |    Designer    | Client relations | Viewer |
| ------------------------------------------------------------------ | :--------------: | :------------: | :--------------: | :----: |
| Upload the quarter's units Excel, open / close / archive a cycle   |       yes        |       no       |        no        |   no   |
| Manage projects (names, aliases, unit-code pattern, template)      |       yes        |       no       |        no        |   no   |
| Upload or replace a template, see its check report, set active one |       yes        |    **yes**     |        no        |   no   |
| Upload photos, choose Image 1 / 2 / … per unit                     |       yes        |       no       |     **yes**      |   no   |
| Generate newsletters, upload converted PDF/JPEG                    |       yes        |       no       |     **yes**      |   no   |
| Approve a newsletter                                               |       yes        |       no       |     **yes**      |   no   |
| Manage client emails, make Outlook drafts, mark as sent            |       yes        |       no       |     **yes**      |   no   |
| Re-open a `Sent` newsletter                                        |       yes        |       no       |        no        |   no   |
| See everything and download files                                  |       yes        | templates only |       yes        |  yes   |
| Users screen, settings (photo quality, CC rule, email wording)     |       yes        |       no       |        no        |   no   |

Nobody is limited to "their own" area: everyone with access sees all projects.
A designer sees only the Templates and Projects-list information they need
(no unit data, no photos, no client emails).

## Things

Seven things. Field types in plain terms.

### 1. Project

| Field                                 | Type                            | Must fill | Notes                                            |
| ------------------------------------- | ------------------------------- | :-------: | ------------------------------------------------ |
| Name                                  | short text                      |    yes    | unique                                           |
| Aliases                               | list of short texts             |    no     | every name the Excel or photo folders use for it |
| Unit-code pattern                     | short text                      |    no     | e.g. `^K6-` sends K6 units to Kamaran K6         |
| Template                              | link to a Template              |    no     | none → the "Default" template is used            |
| Per cycle: header, POC %, description | short text / number / long text |    no     | from the "Per Project" sheet, one set per cycle  |

Admin-only. Seeded from `Kickoff pack/reference/config/projects.json` (21 projects).

### 2. Template (with versions)

| Field                   | Type          | Must fill | Notes                                            |
| ----------------------- | ------------- | :-------: | ------------------------------------------------ |
| Name                    | short text    |    yes    | e.g. "Kamaran", or "Default"                     |
| Versions                | list          |    yes    | each upload is a new version; one is **active**  |
| Version: `.pptx` file   | file          |    yes    | stored exactly as uploaded, never edited         |
| Version: check report   | data          |    yes    | fields found, photo frames found, unknown fields |
| Version: preview image  | picture       |    no     | from the converter or uploaded by the designer   |
| Version: uploaded by/at | person / date |    yes    |                                                  |

A template with mistakes is still saved; its problems are shown to the designer.
A template can serve several projects (Kamaran K5 and K6 share one). The 15
templates in `Kickoff pack/reference/Templates/` are loaded as version 1.

### 3. Cycle

| Field        | Type                             | Must fill | Notes                              |
| ------------ | -------------------------------- | :-------: | ---------------------------------- |
| Period label | short text                       |    yes    | e.g. `Q3-2026`; this is `{{Date}}` |
| Import used  | link to the applied Excel import |    no     | file name, who, when               |
| State        | choice: open / closed / archived |    yes    | see journey below                  |

Cycle journey: `Open` → `Closed` (no more changes) → `Archived` (unused photos
removed; only chosen photos and final PDF/JPEG kept). Admin moves it; admin
can re-open a closed cycle. Only one cycle is open at a time.

### 4. Cycle unit

One row per unit in the cycle, from the Excel: unit code, project, delivery
date, POC %, status (`{{Top Description}}`), description
(`{{Bottom Description}}`), source sheet, and **every other column kept as
data** (usable in templates by its header name).

### 5. Photo

Storage location, file size, pixel size, camera date (from EXIF), original
file name, original folder, who uploaded it, and its **slot**: Image 1,
Image 2, … or unused. Belongs to one cycle unit.

### 6. Newsletter

One per cycle unit: the template version used, the generated `.pptx`, the
converted `.pdf` and `.jpg`, its stage, and who moved it last / when (and the
sent date).

Journey:

```
Waiting for photos ──► Ready ──► Generated ──► Converted ──► Approved ──► Draft made ──► Sent
   (no photos)      (template   (PPTX made)  (PDF + JPEG   (checked    (Outlook .eml  (marked on
                    + photos                  uploaded      by a        downloaded)    trust, with
                    chosen)                   back)         person)                    the date)

Any change to photos, data or template version after Generated  ──► back to Ready
Sent ──► re-opened (back to Approved)  — Admin only
```

- `Waiting for photos` → `Ready`: automatic once the unit's project has a
  template and the frames have photos.
- `Ready` → `Generated` → `Converted`: client relations or admin, by
  generating and by dropping converted files back.
- `Converted` → `Approved`: client relations or admin, after looking at the JPEG.
- `Approved` → `Draft made` → `Sent`: client relations or admin. Needs at least
  one client email on the unit.

### 7. Client

A unit's owner contact(s): name, email, To or CC. Uploaded from a sheet or
typed in. Kept across cycles (linked to the unit code, not the cycle).

### Template fields (the designer's list)

`{{Date}}` (cycle period) · `{{Unit Name}}` · `{{Project}}` · `{{Photo date}}`
(camera date of Image 1) · `{{Progress %}}` (unit POC) · `{{Project Progress}}` ·
`{{Project Header}}` · `{{Project Description}}` · `{{Top Description}}` (unit
status) · `{{Bottom Description}}` (unit description) · `{{Delivery Date}}` ·
`{{Newsletter Date}}` (today). Any other Excel column can be used by its header.

Percentages are rounded **down** (never show 100% early). Dates are written
`07-May-2025`.

## How it works (method statements, summarised)

Full text: `Kickoff pack/KICKOFF-BRIEF.md` §6. The firm points:

- **M1 Templates** — drag-and-drop upload; the browser unzips the PPTX, lists
  `{{fields}}` and `Image N` frames, flags unknown fields; saved as a new version.
- **M2 Generating** — the v1.0 merge engine ported to TypeScript as one pure
  module (`src/lib/merge/`) with no browser or server dependencies. It fills
  text (even when PowerPoint split a placeholder across runs) and points each
  `Image N` at the unit's photo, centre-cropped to the frame. Nothing else in
  the file changes. On the free plan it runs in the browser.
- **M3 PDF/JPEG** — client relations downloads a ZIP of PPTX, runs
  `Convert to PDF and JPEG.bat` (real PowerPoint, no install), and drops the
  results back; the tool matches them by name. One interface, so the dev team
  can swap in server conversion later.
- **M4 Photos** — per-unit picking, or bulk: choose the photographer's whole
  folder (Edge/Chrome), the tool matches folders to units and the user
  confirms; subfolders are opened only when needed. Matching is loose:
  case, spaces and dashes do not count (`GV63` = `GV-63`), nor do zeros at the
  front of a number (`FW-1A` = `FW-01A`), but a number that is only 0 does
  (`K5-0-1-2` ≠ `K5-1-2`; owner's rule, 2026-12-15). A folder above named
  like a project or one of its aliases (`Units/fanadir shores/fs-3`) makes
  that project's units win; other units are tried only when none of them
  fits (owner's rule, 2026-12-15). One folder or photo can
  belong to several units: a name ending in letters joined by `-`, `&`, `,`
  or `+` names each of them (`NB-064A-B` → NB-064A and NB-064B; owner's rule,
  2026-12-14), and the photo is shown for every unit the Excel has. Photo
  intake always lists, by name, the Excel units with no photos and the photo
  folders / names that match no Excel unit, and both lists can be downloaded
  (owner's request, 2026-12-14). Everything can be assigned from where it is
  listed, with filters (owner's request, 2026-12-15): a unit with no photos
  is given a folder from its row; an unmatched folder is given its unit(s)
  from its row or from the Folders table, by typing (the list narrows as you
  type; several codes with commas) or picking. Each list can be searched; the
  no-photos list by project too; the Folders table shows all folders, only
  those with no unit yet, or only those with one. **Unit board** (owner's
  choice, 2026-12-15, after Extra Works Hub's photo picker): the folder is
  connected once and remembered by the browser (Edge/Chrome; "choose a folder
  just this once" stays for other browsers), up to 5,000 photos; every unit is
  a card with its photos as thumbnails drawn from the laptop (nothing is
  uploaded before Upload); untick a photo to leave it out; ticked photos show
  the Image frame they will fill; a folder can be taken off a unit (it then
  goes to no unit; undo goes back to the name's match). Views: all units, no
  photos, photos to upload, all folders, not in the Excel; find and project
  filters on every view. Default kept size up to
  4000 px long edge at JPEG 0.92; admin can choose "keep originals". EXIF
  orientation and camera date are read. Resumable uploads, 3 at a time, with
  progress and retry; only kept photos are uploaded. Storage sits behind one
  module; storage use is shown on the admin home; the cycle archive step trims it.
- **M5 Data import** — upload the Excel as it is; the "Per Unit",
  "1Y Delivery" and "Per Project" sheets are read by header names. Stage →
  preview (new / changed / removed units) → apply. The reader is a
  replaceable adapter with a fixed output shape.
- **M6 Sending** — Outlook drafts as `.eml` files (opened as a draft from the
  sender's own mailbox, with their signature); JPEG in the body, PDF attached;
  recipients from the unit's clients plus the CC rule. One at a time or a ZIP.
  Marked `Sent` by the user.
- **M7** — the Extra Works Hub free-plan and sign-in lessons are built in from day one.

## Screens (v1)

Eleven screens. All are laptop screens (Edge/Chrome); the bulk photo folder needs
a desktop browser. Phones can view but are not a target.

| #   | Screen              | Who                            | What it shows / does                                                                                                                                     |
| --- | ------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Home**            | everyone except designer       | this cycle's progress by stage and project, things needing attention, storage use (admin) — the **8am screen** for admin, client relations and viewer    |
| 2   | **Import**          | admin                          | upload the Excel → preview of changes → apply                                                                                                            |
| 3   | **Units**           | admin, CR, viewer              | the cycle's units, filters (stage, project, missing photos, problems), select many → generate / download ZIP / make drafts                               |
| 4   | **Unit page**       | admin, CR, viewer              | data, photo slots with a picker (swap, replace), use a photo for other units too, newsletter files and stage, clients, send button                       |
| 5   | **Photo intake**    | admin, CR                      | unit board: the folder connected once, each unit's photos as thumbnails from the laptop (tick the ones to use), folders ↔ units by hand, filters, upload |
| 6   | **Templates**       | admin, designer (viewer reads) | per project: upload a new version, check report, preview, set the active version — the **8am screen** for designers                                      |
| 7   | **Projects**        | admin                          | aliases, unit pattern, template, this cycle's project figures                                                                                            |
| 8   | **Clients**         | admin, CR (viewer reads)       | unit → owner emails, with a sheet upload                                                                                                                 |
| 9   | **Converted files** | admin, CR                      | drop the PDF/JPEGs here; shows what matched and what didn't                                                                                              |
| 10  | **Users**           | admin                          | invite links, roles, deactivate                                                                                                                          |
| 11  | **Past cycles**     | admin, CR, viewer              | closed and archived quarters, read only: units, last stage, sent date, PDF/JPEG, chosen photos, Excel data; PDFs as a ZIP                                |

## Explicitly OUT of scope for v1

- An in-browser design editor (ruled out by the owner).
- Clients (unit owners) reading newsletters online — no external users.
- An Arabic version.
- Scheduled sending, and the tool sending emails itself (drafts only; Microsoft
  Graph sending is a dev-team item).
- Server-side PDF/JPEG conversion (dev-team item; the laptop converter is used).
- A live data feed from iGouna/ERP (dev-team item; Excel upload is used).
- Storage beyond the free tier (dev-team item; the archive step keeps it trimmed).
- Custom domain, company single sign-on, custom email server.
- A monthly reports page beyond the Home screen's progress counts.

## Settled at kickoff (2026-12-14)

1. **Units marked "Export = No" in the Excel** are imported and shown as
   **"Not this quarter"**, with no newsletter. (Owner's choice.)
2. **CC rule:** one admin-set list of CC addresses for all projects, edited in
   settings. (Owner's choice.)
3. **Tool name:** "Construction Newsletters". (Owner's choice.)

4. **Approval by the same person who generated:** allowed (small team).
   (Confirmed by the owner, 2026-12-14.)
5. **A unit in both "Per Unit" and "1Y Delivery":** one cycle unit; the
   import preview flags the duplicate and keeps the "Per Unit" row. (Confirmed
   by the owner, 2026-12-14.)

## Open questions

None at the moment.
