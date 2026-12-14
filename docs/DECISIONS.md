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
