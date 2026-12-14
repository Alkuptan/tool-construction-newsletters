# Plan 005 — past cycles

Spec: screen 11 (added), role matrix "See everything and download files"
(admin, client relations, viewer). No database change: RLS already lets these
roles read every cycle's units, newsletters, photos and files.

## Screens

- **Past cycles** (`/cycles`, menu entry): closed and archived cycles, newest
  first, with units / sent / PDF counts and the closed or archived date.
- **A past cycle** (`/cycles/[id]`): its units, read only — search, stage
  filter, last stage (frozen: no "out of date"), sent date, PDF link; the shown
  units' PDFs as one ZIP.
- **A past unit** (`/cycles/[id]/units/[unitId]`): the JPEG, PDF link (or the
  PowerPoint when it was never converted), journey dates, the chosen photos,
  the Excel data. No buttons that change anything.

## Code

- `src/features/cycles/past.ts` — a past unit's stage (pure).
- `src/features/units/stages.ts` — stage words moved out of the server-only
  board so the browser and tests can use them.
- Board exposes `pptxRemoved`.

## Tests

- Unit: past stage; menus.
- e2e: the viewer opens the archived cycle, sees the PDF unit, its JPEG, PDF
  link and chosen photos, and no buttons.
