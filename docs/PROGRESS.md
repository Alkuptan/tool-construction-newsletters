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
