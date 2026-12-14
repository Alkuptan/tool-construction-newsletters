# 001 — Foundation (batch one)

> Written at `/kickoff` on 2026-12-14, from the approved `docs/SPEC.md`.
> **Built 2026-12-14** (Claude Code on the web). Choices made while building
> are DECISIONS 0010–0013. Beyond the plan: close / re-open a cycle on the
> Import screen, "names that match no project" with a one-click fix on
> Projects, and the role matrix checked in the database (`pnpm test:rls`).

## What batch one delivers (business terms)

- The four kinds of people can sign in: Admin (Planning), Designer, Client
  relations, Viewer — each seeing only what the role matrix allows.
- The 21 projects exist (seeded from `projects.json`) and the admin can edit
  their aliases, unit-code pattern and template.
- **Designers' 8am screen — Templates:** a designer drags a `.pptx` in, the
  tool saves it as a new version, shows the check report (fields found, photo
  frames, unknown fields) and lets them set the active version. The 15
  reference templates are loaded as version 1.
- **Admin's create flow — Import:** the admin uploads the quarterly Excel,
  sees new / changed / removed units, applies it, and a cycle (e.g.
  `Q3-2026`) is open with its units and project figures.
- **Home** shows the open cycle's units by project, and storage use.

## People (roles)

The template ships `admin` and `member`. Keep `member` as **Viewer** (it is
what every new sign-up gets, so the safe default is "read only") and add
`designer` and `client_relations` in a new migration
(`alter type app_role add value …`). Labels in the UI: Admin, Designer,
Client relations, Viewer. Seed one dev user per role:
`admin@dev.local`, `designer@dev.local`, `relations@dev.local`,
`member@dev.local` (Viewer) — password `devpassword123`.

## Tables + policies (each with RLS in the same migration)

| Table                                   | Read                            | Write                                                        |
| --------------------------------------- | ------------------------------- | ------------------------------------------------------------ |
| `projects`                              | everyone signed in              | admin                                                        |
| `project_aliases`                       | everyone signed in              | admin                                                        |
| `templates`                             | everyone signed in              | admin, designer                                              |
| `template_versions`                     | everyone signed in              | admin, designer (insert; set active) — never update the file |
| `cycles`                                | admin, client relations, viewer | admin                                                        |
| `imports` (staged Excel + preview)      | admin                           | admin                                                        |
| `cycle_units`                           | admin, client relations, viewer | admin (via import apply)                                     |
| `project_figures` (per cycle)           | admin, client relations, viewer | admin (via import apply)                                     |
| `app_settings` (photo quality, CC list) | admin                           | admin                                                        |

Storage buckets (private, served through a signed route): `templates`
(designer + admin write). Photo, newsletter and client tables arrive in later
batches.

## Code pieces

- `src/lib/merge/` — only the **template reader** part this batch (unzip,
  list `{{fields}}` and `Image N` frames, flag unknowns), ported from
  `Kickoff pack/reference/Newsletter Studio.html`, pure TypeScript, unit-tested
  against the 15 reference templates.
- `src/lib/import/excel-adapter.ts` — the Excel adapter (port of
  `analyseWorkbook`) producing `CycleUnitInput[]` and `ProjectFigureInput[]`.
  Rows with `Export = No` come through flagged as "Not this quarter".
  Needs an Excel-reading library → record it in `DECISIONS.md` (rule 8).
- Feature slices: `projects`, `templates`, `cycles` (import lives here).
- Screens: Home, Templates, Projects, Import, Users (template's admin-users).
- Copy from Extra Works Hub (see brief §9): `link.tsx` (no prefetch),
  `wait-turn`, `busy-screen`, `load-problem`, `screen-age`, the sign-in-link
  invite flow, `deploy.yml`.

## Tests that prove it

- Unit: template reader finds the right fields/frames in each reference
  template and flags an unknown `{{Feild}}`; Excel adapter reads headers by
  name, in any column order; percentages round down; dates as `07-May-2025`.
- Permissions (one yes + one no each): designer CAN upload a template version,
  CANNOT import Excel or see units; client relations CANNOT upload templates or
  import; viewer CANNOT write anything; only admin edits projects and settings.
- e2e smoke: admin signs in, imports a small fake workbook, sees the cycle on Home.

## Deferred to later batches

- **Batch 2:** units list + unit page, photo intake (bulk folder matching,
  resumable uploads, slots), generating newsletters (rest of `src/lib/merge/`).
- **Batch 3:** converted files drop, approval, clients + sheet upload, Outlook
  `.eml` drafts, mark as sent, re-open (admin).
- **Batch 4:** cycle close / archive (photo trimming), storage use detail.
