# Plan 004 — archiving a closed cycle

Spec: SPEC §3 cycle journey (`Open` → `Closed` → `Archived`: unused photos
removed; only chosen photos and final PDF/JPEG kept), M4 storage. Admin only
(role matrix: "open / close / archive a cycle").

## What it does

On **Import → Cycles**, a closed cycle gets **Archive…**. The dialog shows what
will go and what stays, then archives on confirm:

- **Removed:** photos that fill no frame of any unit, and the PowerPoint of
  every newsletter that has its converted PDF and JPEG.
- **Kept:** chosen photos (Image 1 / 2 …), the PDF and JPEG, the PowerPoint of
  newsletters never converted, the units, clients and Excel data.
- Then the cycle is **Archived**: it can no longer be re-opened.

Archiving runs in rounds of 100 files from the browser (each round one short
server call: the free Cloudflare plan allows few outgoing requests per call),
with a progress count. If it stops halfway (connection lost), Archive… again
continues where it stopped; the cycle stays Closed until the last round.

## Database (0010)

- `cycles.archived_at`, `archived_by`; `newsletters.pptx_removed_at`.
- `cycle_archive_summary(cycle)` — counts and sizes for the dialog.
- `cycle_archive_batch(cycle, limit)` — the next files to remove.
  Both security definer, admin only, sizes from storage.

## Tests

- RLS: only the admin can call the two functions.
- Unit: the dialog's wording.
- e2e: admin closes the cycle, archives it, unused photos and converted
  PowerPoints are gone, chosen photos and PDF/JPEG stay; it cannot be re-opened.

## Not now

Browsing an archived (or closed) cycle's units and files — the Units screen
shows the open cycle only.
