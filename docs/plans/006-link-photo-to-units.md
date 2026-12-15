# Plan 006 — use one photo for several units

Owner's ask (2026-12-14): link one photo to more than one unit by hand. A
folder named for several units (`NB-064A-B`) already does it at upload.

- Unit page, each photo: **Also use for…** → type unit codes (comma or
  semicolon between them; matched like folder names: `GV63` = `GV-63`,
  `NB-064A-B` = both). The photo is linked to those units of the open cycle;
  their empty frames are filled as after an upload. Codes that match nothing
  are named. Taking the photo off one unit keeps it on the others (as before).
- Admin and client relations (same as choosing photos). No database change:
  `unit_photos` already links a photo to many units.
- Tests: `resolveUnitCodes` unit test; e2e links a photo to a unit with none
  and sees it fill Image 1 there.

## Follow-up (2026-12-15): a folder for several units

Owner's ask: on **Photos → 3. Folders**, choose more than one unit (building)
for the same folder. Each folder now lists its units as tags (× takes one
off) with an **Add another unit…** list, also on folders the name matched;
**undo** goes back to the name's match. Up to 26 units per folder (the upload
limit per photo). Its photos are uploaded once and used for each unit.
Tests: `matchFolders` with several hand-chosen units; e2e chooses two units
for an unknown folder, takes one off, then undo.

## Follow-up (2026-12-15): assign from the check lists, with filters

Owner's ask: units in "In the Excel, no photos" could not be assigned from
that list, and the long unit drop-down was hard to use. Now: each no-photos
unit has **Give a folder…** (type or pick a folder; the list shows folders
with no unit first); each unmatched folder in "In the photos, not in the
Excel" has **Give unit(s)…**; the Folders table's drop-down became a type-to-
filter box (several codes with commas, Enter or Add). Filters: find in each
list, project for the no-photos list, and All / No unit yet / With a unit for
the Folders table. No database change. Tests: e2e types two codes, filters,
gives a folder from the no-photos list and a unit from the not-in-Excel list.
