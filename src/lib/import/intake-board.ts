// The Photos board (M4) seen per unit: which photos of the chosen folder go to
// each unit, through which folders, and which Image frames they would fill.
// Pure TypeScript.
import { naturalCompare } from "@/lib/merge";
import type { FolderMatch, PhotoFile } from "./photo-match";

export type UnitPhoto<F extends PhotoFile> = {
  file: F;
  /** the folder it is in */
  dir: string;
  /** true: the whole folder goes to the unit; false: matched by the photo's own name */
  byFolder: boolean;
};

/** Unit id → the photos going to it, in folder-path order. */
export function photosByUnit<F extends PhotoFile>(
  folders: FolderMatch<F>[],
): Map<string, UnitPhoto<F>[]> {
  const out = new Map<string, UnitPhoto<F>[]>();
  for (const g of folders) {
    for (const f of g.files) {
      for (const id of g.byFile.get(f) ?? []) {
        const list = out.get(id) ?? [];
        list.push({ file: f, dir: g.dir, byFolder: g.unitIds.includes(id) });
        out.set(id, list);
      }
    }
  }
  for (const list of out.values()) list.sort((a, b) => naturalCompare(a.file.path, b.file.path));
  return out;
}

/** Unit id → the folders given (by name or by hand) to it as a whole. */
export function foldersByUnit<F extends PhotoFile>(
  folders: FolderMatch<F>[],
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const g of folders) {
    for (const id of g.unitIds) out.set(id, [...(out.get(id) ?? []), g.dir]);
  }
  return out;
}

/**
 * The frame each new photo would fill after the upload, in order (null: no
 * empty frame left, the photo is kept as a spare). Empty frames are filled
 * in folder-path order, as the upload does. Unknown (all null) when the unit
 * already has photos that are in no frame, since those are placed first.
 */
export function framePlan(
  unit: { frames: number[]; filled: number[]; photoCount: number },
  count: number,
): (number | null)[] {
  const spare = unit.photoCount - unit.filled.length;
  const empty = spare > 0 ? [] : unit.frames.filter((n) => !unit.filled.includes(n));
  return Array.from({ length: count }, (_, i) => empty[i] ?? null);
}
