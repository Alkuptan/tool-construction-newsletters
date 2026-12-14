# DECISIONS.md — ADR log

> One entry per non-obvious choice: every added dependency, every deviation
> from RULES.md, every "we picked A over B". Format: What / Why / Forecloses.

## 0001 — Scaffolded from internal-tool-template v1

- **What:** Project created from the org template (Next.js + Supabase RLS-first
  - Cloudflare Workers, feature-slice architecture).
- **Why:** Paved road — same stack and patterns as the org's flagship internal
  tools, so the dev team can take over without a rewrite.
- **Forecloses:** Swapping core stack pieces (ORM, deploy target, UI kit)
  without a dev-team decision.

## 0002 — A separate tool from Extra Works Hub

- **What:** Own repository, Supabase project and Cloudflare Worker. Code is
  copied from the Hub where useful (brief §9); nothing is shared at runtime.
- **Why:** Owner's firm decision (brief §2.1) — the newsletter cycle has
  different people, data and release timing from the Hub.
- **Forecloses:** Shared sign-in or shared tables with the Hub without a
  dev-team decision.

## 0003 — The design is the designer's own PowerPoint; no design editor

- **What:** Templates are uploaded `.pptx` files, stored unchanged and
  versioned. The only conventions are `{{Field Name}}` text and pictures named
  `Image N`. The tool reads and reports; it never edits or redraws a design.
- **Why:** Owner's firm decision (brief §2.2); designers keep full freedom.
- **Forecloses:** An in-browser layout editor (out of scope for v1).

## 0004 — Mail merge runs in the browser, as one pure module

- **What:** The v1.0 merge engine is ported to TypeScript in `src/lib/merge/`
  with no browser or server dependencies. On the free plan it runs in the
  browser; generated files are uploaded.
- **Why:** The free Worker allows ~10 ms of processing per request (Hub
  DECISIONS 0068). A pure module runs unchanged on a server later.
- **Forecloses:** Server-side generation on the free plan.

## 0005 — PDF/JPEG made by real PowerPoint on a laptop (for now)

- **What:** Client relations downloads a ZIP of PPTX, runs the no-install
  converter (`convert.ps1`), and drops the results back; files are matched to
  units by name. Behind one interface ("a converted file arrives for unit X").
- **Why:** Output must match the designer's file exactly (brief §2.3); there is
  no free server conversion that does that.
- **Forecloses:** Nothing — server conversion is a graduation item.

## 0006 — Quarterly data via an Excel adapter

- **What:** The Excel is uploaded as it is, read by header names, staged,
  previewed (new / changed / removed) and then applied. The adapter outputs a
  fixed shape (`CycleUnitInput`, `ProjectFigureInput`). Units marked
  `Export = No` are imported as "Not this quarter" with no newsletter (owner,
  2026-12-14).
- **Why:** Owner's firm decision (brief §2.6); a live feed can replace the
  adapter without touching screens or tables.
- **Forecloses:** Nothing.

## 0007 — Outlook drafts, not sending; one global CC list

- **What:** The tool makes `.eml` drafts (`X-Unsent: 1`, no `From`) that open in
  the sender's own Outlook; the user marks them `Sent` on trust. CC addresses
  come from one admin-set list for all projects (owner, 2026-12-14).
- **Why:** No email pipeline in a self-serve tool (scope guard); same approach
  as Hub DECISIONS 0017.
- **Forecloses:** Automatic or scheduled sending (Graph `sendMail` is a
  graduation item).

## 0008 — Storing unit owners' emails (customer contact details)

- **What:** The Clients thing stores unit owner names and emails. This is a
  recorded deviation from the scope guard's "customer PII" trigger.
- **Why:** Drafts need recipients; accepted on the same basis as Hub
  DECISIONS 0003. Listed as a graduation trigger in `docs/PROJECT.md`.
- **Forecloses:** Keeping it on the owner's personal free accounts long-term —
  it moves to company accounts at handover.

## 0009 — `member` is the Viewer role

- **What:** The template's default `member` role is used as Viewer (read
  only); `designer` and `client_relations` are added.
- **Why:** Every new sign-up is created as `member`, so the safe default is
  read-only; no change to the new-user trigger is needed.
- **Forecloses:** Nothing.

## 0010 — Office files are read with fflate and the v1.0 readers, not a spreadsheet library

- **What:** Added `fflate` (pure-JavaScript zip/deflate, ~30 KB). The template
  reader (`src/lib/merge/`) and the Excel reader (`src/lib/import/xlsx.ts`)
  are ports of Newsletter Studio v1.0's own `unzip`/`readXlsx`, with
  `DOMParser` replaced by a small tag matcher (`src/lib/merge/xml.ts`) and the
  browser's `DecompressionStream` replaced by fflate.
- **Why:** The brief says port the working engine, and the merge module must be
  pure TypeScript with no browser or server dependencies (DECISIONS 0004):
  fflate runs the same in the browser, Node, tests and a future server. A
  spreadsheet library (SheetJS, ExcelJS) would add ~0.5–1 MB for the one
  workbook shape v1.0 already reads.
- **Forecloses:** Reading `.xls` (old Excel) or formulas' cached values beyond
  what v1.0 reads. The adapter is replaceable (0006) if that is ever needed.

## 0011 — The browser does the heavy reading; the server records and checks who

- **What:** The template check report and the Excel's units are produced in
  the browser and sent to server actions, which validate their shape (Zod),
  check the role, and store them. Template files go straight from the browser
  to the private `templates` bucket (storage policy: admin, designer); the
  action confirms the file is there before recording the version. Applying an
  import is one database function (`apply_import`, SECURITY INVOKER, so RLS
  applies) in one transaction.
- **Why:** The free Worker allows ~10 ms of processing per request (Hub
  DECISIONS 0068). The report is advice to the designer; the stored file is the
  truth, and generating (batch 2) reads the file itself.
- **Forecloses:** Nothing — on a bigger host the same pure modules can run in
  the actions.

## 0012 — Import rules settled while building

- **What:** (1) A unit on both "Per Unit" and "1Y Delivery" keeps the Per Unit
  row; the preview lists it (confirmed by the owner, 2026-12-14).
  (2) Only an explicit `No` in the Export column means "Not this quarter"; a
  blank cell is included. (3) Units whose project name matches nothing are
  imported with no project and listed on Home and Projects; adding the name as
  another name of a project re-matches them at once. (4) Units missing from a
  later import of the same cycle are marked removed, not deleted (photos and
  newsletters will hang off them). (5) When the named project's unit-code
  pattern rejects a unit and another project's pattern accepts it, the pattern
  wins ("Kamaran" + `K6-101` → Kamaran K6); v1.0 sent it to Kamaran K5.
  (6) A one-cell title row above the table is skipped when finding headers.
- **Why:** Safe defaults that never lose data and never need a re-import to fix
  a name.
- **Forecloses:** Nothing.

## 0013 — Copied from Extra Works Hub (no runtime link)

- **What:** The one-time sign-in link flow (Users → link to copy; `/auth/confirm`
  with a Continue button; POST to `/auth/callback`), `@/components/link` (no
  prefetch — every screen must import it, not `next/link`), `WaitTurn`,
  `ScreenAge`, `BusyScreen` (error screens), `LoadProblem`, the "busy database
  is not signed out" check in `dal.ts`, 180-second screen cache
  (`staleTimes`), `.github/workflows/deploy.yml` and `scripts/check-laptop.ps1`.
- **Why:** Brief §6 M7 and §9: the Hub's free-plan and sign-in lessons from day one.
- **Forecloses:** Nothing. `deploy.yml` still names the Hub's database region
  (eu-central-1) for the pooler; `/go-live` sets it for this project.

## 0014 — The repository stays public

- **What:** The GitHub repository stays public. Real client data (unit owners'
  names, emails, unit lists from the real Excel) and the owner's work email
  never go into any file here; seed data uses fake units and `@dev.local`
  users only. Secrets stay in `.env.local` and Worker secrets.
- **Why:** The owner's choice (2026-12-14), made after being told what a public
  repository exposes: anyone can read the code, the docs and the history.
- **Forecloses:** Keeping business rules or project names private. Moving to a
  private repository later (e.g. at handover) stays possible.

## 0015 — Go-live without a laptop: Cloudflare builds from GitHub, migrations via the Supabase API

- **What:** The Worker is built and deployed by **Cloudflare Workers Builds**
  on every push to `main` (build `pnpm exec opennextjs-cloudflare build`,
  deploy `pnpm exec opennextjs-cloudflare deploy`; build variables
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `NEXT_PUBLIC_SITE_URL`; Worker secret `SUPABASE_SECRET_KEY`, set by the
  owner in the Cloudflare dashboard). Migrations 0001–0007 were applied through
  the Supabase Management API (`/database/query`) and recorded in
  `supabase_migrations.schema_migrations`, so a later `supabase db push` sees
  them as applied. `.github/workflows/deploy.yml` stays, unused until its
  repository secrets exist (a cloud session cannot set GitHub secrets).
- **Why:** The owner's laptop cannot run Node/Docker, and a cloud session has
  no browser for `supabase login` / `wrangler login` and cannot write GitHub
  Actions secrets. The Supabase project lives in the owner's "My Self" org
  because the free plan allows 2 active projects per person; the unused
  "newsletter-system" project was paused (not deleted) to make room.
- **Forecloses:** Workers Builds does NOT run `pnpm verify` or migrations.
  Before merging a change with a new migration, apply it to the cloud project
  first (Management API with the owner's Supabase token saved as a network
  secret, or `pnpm db:push` where a database connection is possible); the
  change is additive (migration-lint), so the old Worker keeps working.
