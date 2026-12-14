# 003 — Converted files, approval, clients, Outlook drafts (batch three)

> From docs/SPEC.md (M3, M6; thing 7; screens 4, 8, 9) and the newsletter
> journey: Generated → Converted → Approved → Draft made → Sent.

## Database (migration 0009, RLS in the same file)

- Newsletter stages gain `converted`, `approved`, `draft_made`, `sent`.
- `newsletters` gains the converted `.pdf` and `.jpg` paths, and who/when for
  converted, approved, draft made and sent. A trigger fills every "who" from
  the signed-in person (nobody can record another person's step) and refuses
  to move a `Sent` newsletter unless the person is an admin (re-open).
- `clients` — a unit's owners: unit code, name, email, To or CC. Kept across
  cycles (matched by unit code, loosely like photos). Read: admin, client
  relations, viewer. Write: admin, client relations. Designers: nothing.
- `app_settings` gains the email subject and wording (admin); client relations
  read them through `email_settings()`.
- The `newsletters` bucket also takes PDF and JPEG.

## Pure code (unit-tested)

- `src/lib/newsletter/eml.ts`, `clients.ts` — copied from Extra Works Hub
  (brief §9): the `.eml` draft (`X-Unsent: 1`, no `From`, JPEG in the body,
  PDF attached) and name/email parsing.
- `src/lib/newsletter/draft.ts` — subject and body from the settings with
  `{Unit}`, `{Project}`, `{Period}`, `{Name}`; recipients = the unit's To
  clients, CC = its CC clients + the global CC list.
- `src/lib/import/converted-match.ts` — `GV-63 Newsletter.pdf` / `.jpg` →
  unit (same names the PPTX download uses).

## Screens

- **Converted files** (admin, CR): drop the converter's PDFs and JPEGs (or the
  folder); matched / not matched lists; upload; a unit with both moves to
  Converted. Downloaded PPTX ZIPs include `Convert to PDF and JPEG.bat`.
- **Unit page:** the JPEG preview, Approve, Make Outlook draft, Mark sent,
  Re-open (admin), and the unit's clients (add / remove).
- **Units list:** new stages and filters; select many → Make drafts (ZIP of
  `.eml`), Mark sent.
- **Clients** (admin, CR; viewer reads): every unit's owners; add by hand or
  upload a sheet (Unit, Name, Email, To/CC); duplicates skipped.
- **Settings:** email subject and wording.

Regenerating a newsletter clears its converted files and approval (back to
Generated). A `Sent` newsletter cannot be regenerated until an admin re-opens it.

## Tests

Unit: eml, draft wording, clients parsing, converted matching. Database:
viewer cannot add clients or approve; designer cannot read clients; only an
admin can re-open; "who" fields cannot be forged. Screens: convert → approve →
draft → sent as client relations; viewer read-only.

## Not now

Archive and photo trimming (batch four).
