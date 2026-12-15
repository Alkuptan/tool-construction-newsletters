# Plan 007 — the Photos unit board

Owner's ask (2026-12-15): learn from Extra Works Hub's newsletter photos and
overhaul the Photos screen, keeping every matching rule already agreed. The
owner chose the **unit board**.

Kept as they are: NB-064A-B → both units; `FW-1A` = `FW-01A` but
`K5-0-1-2` keeps its 0; a project folder above makes its units win
(`fs0-2-2` ≠ `FS-03`); a folder can go to several units; both Units check
lists (now views, still downloadable); resumable uploads that skip photos
already uploaded; empty Image frames filled after the upload.

Taken from the Hub (`newsletter-photos/folder-browser.tsx`,
`lib/newsletter/photo-folder.ts`):

- **Connect the folder once** (File System Access API, the folder handle kept
  in IndexedDB); after a browser restart one click ("Open … again"). Read
  again picks up new photos. A cap (5,000 photos) so a whole drive is never
  walked. The usual folder chooser stays as "just this once" (other
  browsers, and the automated tests).
- **Thumbnails from the laptop** before anything is uploaded, drawn small,
  a few at a time, only when scrolled into view.
- **Tick to use**: every matched photo starts ticked; untick to leave it out
  (per card: Tick all / Untick all). Ticked photos show which Image frame
  they will fill.

Screen: views All units / In the Excel, no photos / Photos to upload / All
folders / In the photos, not in the Excel; find and project filters; unit
cards (status, folders with ×, Give a folder…, thumbnails); folder cards
(units with ×, Give unit(s)…, undo, thumbnails); the Upload bar stays at the
bottom of the screen.

No database change. `matchFolders`: an empty hand-made choice now means "no
unit" (the folder was taken off), not "back to the name".

Tests: `intake-board.test.ts` (photos per unit, frames, taking a folder
off), `photo-folder.test.ts` (reading a connected folder), e2e rewritten for
the board (views, thumbnails, untick, upload, find, give units/folders,
take a folder off).
