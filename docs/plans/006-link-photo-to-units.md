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
