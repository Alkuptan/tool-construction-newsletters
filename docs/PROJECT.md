# PROJECT.md — project-specific knowledge

> The counterpart to `docs/template/RULES.md` (which is overwritten on
> template updates). Everything THIS project learned the hard way goes here.
> Claude: when you hit a gotcha that cost more than 30 minutes and isn't
> project-specific, ALSO open an issue on the template repo quoting it.

## Background

- The owner's brief is `Kickoff pack/KICKOFF-BRIEF.md`; its Section 2 holds
  firm decisions that are not re-opened. The working offline v1.0 (merge
  engine, Excel reader, folder matching, converter, 15 templates) is in
  `Kickoff pack/reference/` — port from it, don't reinvent.
- This tool is separate from Extra Works Hub. Copy code from the Hub where the
  brief says so; never link the two at runtime.
- The `member` role is shown as **Viewer** (see `docs/plans/001-foundation.md`).

## Gotchas

- **The owner's work laptop cannot build this tool.** It is Windows with no
  admin rights and only Git installed: no Node.js, pnpm, Docker, gh or
  Supabase CLI, and they cannot be installed by the owner. Build work needs
  either Claude Code on the web (claude.ai/code) or IT installing Node.js 22
  and Docker Desktop. Releases are built by GitHub Actions on Linux anyway
  (Hub DECISIONS 0010), so the laptop never needs to build a release.
- Do not put the owner's work email or real client (unit owner) data in any
  file in this repo — it is public on GitHub. Seed data uses fake units and
  `@dev.local` users only.
- On Windows, `python` may be the Microsoft Store stub and hang a command
  waiting for input — don't call it.

## Graduation triggers

Known at kickoff (brief §10). Each is a hand-over item for the DT team.

- **Customer contact details:** the Clients thing stores unit owners' emails
  (customer PII — a scope-guard item). Accepted for v1 on the same basis as
  Extra Works Hub DECISIONS 0003; move to company accounts at handover.
- **Server-side PPTX → PDF/JPEG conversion** (M3), e.g. Microsoft Graph
  convert-to-PDF via SharePoint/OneDrive, or a conversion service. v1 uses
  real PowerPoint on a client relations laptop.
- **Sending through Microsoft Graph `sendMail`** (M6). v1 makes Outlook `.eml`
  drafts and the user marks them sent.
- **A live data feed** from iGouna/ERP instead of the Excel upload (M5) — swap
  the Excel adapter; screens and tables stay.
- **Storage above the free tier** (M4): ~1.5 GB of photos per quarter vs the
  free 1 GB. v1 trims with the per-cycle archive step.
- Custom domain, single sign-on with company accounts, custom SMTP.
