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

<!-- Maintained across sessions. At session start, read docs/SPEC.md and
docs/PROGRESS.md. After completing work, update this section and append to
docs/PROGRESS.md. -->

Kickoff interview done and spec approved (2026-12-14). Nothing built yet:
the owner's laptop has only Git. Next: run `/kickoff` on a machine with
Node.js 22 + Docker (or Claude Code on the web) — skip the interview, resume
at Phase 3 (local environment), then build `docs/plans/001-foundation.md`.

## The five commands

| Skill          | When                                                                      |
| -------------- | ------------------------------------------------------------------------- |
| `/kickoff`     | START HERE — describe your idea; interview → spec → first working version |
| `/go-live`     | put it on the internet (sign-ins, cloud project, deploy) — and re-deploys |
| `/new-feature` | add a capability after kickoff                                            |
| `/fix-it`      | anything is broken, or a fresh machine where nothing runs yet             |
| `/handover`    | audit + package the project for the dev team                              |
