# CLAUDE.md

**Tool:** Construction Newsletters — makes El Gouna Real Estate's quarterly
construction-update newsletters (one page per unit: two site photos, unit and
project progress, status and stage description). Planning uploads the
quarter's units Excel; designers upload their own PowerPoint templates (no
design editor — the tool only mail-merges `{{fields}}` and `Image N` photo
frames); client relations upload photos, generate, convert (real PowerPoint on
a laptop), approve, and make Outlook drafts. Separate from Extra Works Hub.
The owner's brief is `Kickoff pack/KICKOFF-BRIEF.md`; the offline v1.0 to port
from is `Kickoff pack/reference/`.

This project was scaffolded from `internal-tool-template` (see
`TEMPLATE_VERSION`). It is an Orascom internal tool, driven day-to-day by a
non-developer through Claude Code, on the org-standard stack.

@AGENTS.md
@docs/template/RULES.md
@docs/PROJECT.md

## Current focus

Batch one is LIVE (2026-12-14) at
https://tool-construction-newsletters.mohamedalkuptan.workers.dev — Supabase
project `mbgnjdtcylodzadrufvu` (org "My Self", eu-central-1), Cloudflare
Worker deployed by Cloudflare Workers Builds from `main` (DECISIONS 0015).
Batches two (units, photos, generating) and three (converted files,
approval, clients, Outlook drafts — plan `docs/plans/003-convert-approve-send.md`)
are built. A new migration must be applied to the cloud database BEFORE its PR
is merged (Workers Builds does not run migrations; DECISIONS 0015).
Archiving a closed cycle is built (plan `docs/plans/004-archive.md`).
Past cycles screen is built (plan `docs/plans/005-past-cycles.md`).
Extra checks beyond `pnpm verify`: `pnpm test:rls` (role matrix in the
database) and `pnpm e2e` (screens as each role) — both need the local database.

## The five commands

| Skill          | When                                                                      |
| -------------- | ------------------------------------------------------------------------- |
| `/kickoff`     | START HERE — describe your idea; interview → spec → first working version |
| `/go-live`     | put it on the internet (sign-ins, cloud project, deploy) — and re-deploys |
| `/new-feature` | add a capability after kickoff                                            |
| `/fix-it`      | anything is broken, or a fresh machine where nothing runs yet             |
| `/handover`    | audit + package the project for the dev team                              |
