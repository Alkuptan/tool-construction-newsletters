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
