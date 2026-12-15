// Photo folders and file names → the cycle's units (M4), as Newsletter Studio
// v1.0 matched them (`match`, `matchMany`, `checkLists`). Pure TypeScript.
//
// - A folder named like a unit (any level, deepest first) gives all its
//   photos to that unit. Loose: `GV63` = `GV-63`, and zeros at the front of
//   a number do not count: `FW-1A` = `FW-01A` (but `K5-0-1-2` keeps its 0).
// - A folder above named like a project (name or alias, e.g.
//   `Units/fanadir shores/fs-3`) makes that project's units win: they are
//   tried first, then all units (owner's rule, 2026-12-15).
// - A shared name — `NB-064A-B`, `NB-064A&B`, `NB-064 A,B`, `NB-064A-B-C` —
//   gives the photos to each of those units (owner's rule, 2026-12-14).
// - In a folder that matches nothing, each photo's own name is tried
//   (`GV-63_1.jpg`, `GV-63 (2).jpg`).
import { nameKey, naturalCompare, unitKey, unitKeyLoose, unitKeyNoZeros } from "@/lib/merge";

export type MatchUnit = {
  id: string;
  unit_code: string;
  project: string;
  /** nameKey of the project's name and aliases (default: of `project`) */
  projectKeys?: string[];
};

export type PhotoFile = {
  /** path inside the chosen folder, e.g. "Q3/NB-064A-B/IMG_1.jpg" */
  path: string;
};

export type FolderMatch<F extends PhotoFile> = {
  /** the folder's path ("" = the top folder) */
  dir: string;
  files: F[];
  /** units every photo of the folder goes to (empty: matched by file name, or not at all) */
  unitIds: string[];
  /** per photo, the units it goes to (folder match, else its own name) */
  byFile: Map<F, string[]>;
  /** photos that matched nothing */
  looseFiles: F[];
};

export type CheckLists = {
  /** units of the Excel with no photo */
  noPhotos: MatchUnit[];
  /** folder / photo names that match no unit of the Excel */
  notInExcel: {
    name: string;
    photos: number;
    where: string;
    /** set when the whole folder matched nothing: units can be chosen for it */
    dir?: string;
  }[];
};

export function makeMatcher(units: MatchUnit[]) {
  const byKey = new Map<string, string>();
  const byLoose = new Map<string, string | null>();
  const byNoZeros = new Map<string, string | null>();
  for (const u of units) {
    const k = unitKey(u.unit_code);
    if (!k || byKey.has(k)) continue;
    byKey.set(k, u.id);
    const l = unitKeyLoose(u.unit_code);
    byLoose.set(l, byLoose.has(l) ? null : u.id);
    const z = unitKeyNoZeros(u.unit_code);
    byNoZeros.set(z, byNoZeros.has(z) ? null : u.id);
  }
  // exact first, then without dashes, then without leading zeros; a looser
  // key two units share matches neither (null)
  const one = (name: string): string | null =>
    byKey.get(unitKey(name)) ??
    byLoose.get(unitKeyLoose(name)) ??
    byNoZeros.get(unitKeyNoZeros(name)) ??
    null;

  /** The units a folder or photo name stands for (none, one, or several). */
  function matchMany(name: string): string[] {
    const single = one(name);
    if (single) return [single];
    const m = /^(.*?\d)[\s_.-]*([a-z])((?:\s*[-&,+_]\s*[a-z])+)$/i.exec(String(name ?? "").trim());
    if (!m) return [];
    const letters = [m[2]!, ...(m[3]!.match(/[a-z]/gi) ?? [])];
    return [...new Set(letters.map((l) => one(m[1]! + l)).filter((x): x is string => !!x))];
  }
  return { matchMany };
}

/** A photo name without extension and "_1" / " (2)" counters. */
export function photoStem(fileName: string): string {
  const base = fileName.split("/").pop() ?? fileName;
  return base.replace(/\.[^.]+$/, "").replace(/[\s_-]*\(?\d{1,3}\)?$/, "") || base;
}

export function dirOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/**
 * Group the chosen photos by folder and match each folder (or photo) to
 * units. `manual` maps a folder path to the unit(s) chosen by hand, which
 * replace what the folder name matched; an empty list means "no unit" (the
 * folder was taken off the unit its name matched).
 */
export function matchFolders<F extends PhotoFile>(
  units: MatchUnit[],
  files: F[],
  manual: Record<string, string | string[]> = {},
): FolderMatch<F>[] {
  const all = makeMatcher(units);
  const known = new Set(units.map((u) => u.id));
  // project name / alias key → a matcher over that project's units only
  const byProject = new Map<string, MatchUnit[]>();
  for (const u of units) {
    for (const k of new Set(u.projectKeys ?? [nameKey(u.project)])) {
      if (!k) continue;
      const list = byProject.get(k) ?? [];
      list.push(u);
      byProject.set(k, list);
    }
  }
  const projectMatchers = new Map<string, ReturnType<typeof makeMatcher>>();
  /** The deepest folder named like a project makes its units win. */
  function matcherFor(dir: string): (name: string) => string[] {
    const segs = dir.split("/").filter(Boolean);
    for (let i = segs.length - 1; i >= 0; i--) {
      const k = nameKey(segs[i]);
      const list = byProject.get(k);
      if (!list) continue;
      if (!projectMatchers.has(k)) projectMatchers.set(k, makeMatcher(list));
      const inProject = projectMatchers.get(k)!;
      return (name) => {
        const ids = inProject.matchMany(name);
        return ids.length ? ids : all.matchMany(name);
      };
    }
    return all.matchMany;
  }
  const groups = new Map<string, F[]>();
  for (const f of files) {
    const d = dirOf(f.path);
    const list = groups.get(d) ?? [];
    list.push(f);
    groups.set(d, list);
  }
  const out: FolderMatch<F>[] = [];
  for (const dir of [...groups.keys()].sort(naturalCompare)) {
    const list = groups.get(dir)!.sort((a, b) => naturalCompare(a.path, b.path));
    const g: FolderMatch<F> = { dir, files: list, unitIds: [], byFile: new Map(), looseFiles: [] };
    const picked = manual[dir];
    const chosen = [...new Set(Array.isArray(picked) ? picked : picked ? [picked] : [])].filter(
      (id) => known.has(id),
    );
    // an empty list chosen by hand: the folder was taken off its unit(s)
    const none = Array.isArray(picked) && picked.length === 0;
    if (chosen.length) {
      g.unitIds = chosen;
    } else if (!none) {
      const matchMany = matcherFor(dir);
      const segs = dir.split("/").filter(Boolean);
      for (let i = segs.length - 1; i >= 0 && !g.unitIds.length; i--)
        g.unitIds = matchMany(segs[i]!);
    }
    for (const f of list) {
      const ids = g.unitIds.length ? g.unitIds : none ? [] : matcherFor(dir)(photoStem(f.path));
      g.byFile.set(f, ids);
      if (!ids.length) g.looseFiles.push(f);
    }
    out.push(g);
  }
  return out;
}

/**
 * The two "Units check" lists. `alreadyHasPhotos` = units that got photos in
 * an earlier upload, so they are not listed as missing.
 */
export function checkLists<F extends PhotoFile>(
  units: MatchUnit[],
  folders: FolderMatch<F>[],
  alreadyHasPhotos: Set<string> = new Set(),
): CheckLists {
  const got = new Set(alreadyHasPhotos);
  for (const g of folders) for (const ids of g.byFile.values()) for (const id of ids) got.add(id);
  const noPhotos = units
    .filter((u) => !got.has(u.id))
    .sort(
      (a, b) => naturalCompare(a.project, b.project) || naturalCompare(a.unit_code, b.unit_code),
    );
  const notInExcel: CheckLists["notInExcel"] = [];
  for (const g of folders) {
    const where = g.dir || "(top folder)";
    if (g.unitIds.length || !g.looseFiles.length) continue;
    if (g.looseFiles.length === g.files.length) {
      notInExcel.push({
        name: g.dir.split("/").filter(Boolean).pop() || "(top folder)",
        photos: g.files.length,
        where,
        dir: g.dir,
      });
      continue;
    }
    // a flat folder named by photo: list each photo name that matched nothing
    const byStem = new Map<string, number>();
    for (const f of g.looseFiles) {
      const s = photoStem(f.path);
      byStem.set(s, (byStem.get(s) ?? 0) + 1);
    }
    for (const [name, photos] of byStem) notInExcel.push({ name, photos, where });
  }
  return { noPhotos, notInExcel };
}

/** The check lists as a CSV that Excel opens with Arabic/accents intact. */
export function checkListsCsv(lists: CheckLists): string {
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows: unknown[][] = [["List", "Unit / name", "Project", "Photos", "Folder"]];
  for (const u of lists.noPhotos)
    rows.push(["In the Excel, no photos", u.unit_code, u.project, 0, ""]);
  for (const r of lists.notInExcel)
    rows.push(["In the photos, not in the Excel", r.name, "", r.photos, r.where]);
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/**
 * Unit codes typed by hand (comma, semicolon or new line between them) → the
 * cycle's units, matched like folder names: `GV63` = `GV-63`, `NB-064A-B` =
 * both units. Codes that match nothing are returned to show the user.
 */
export function resolveUnitCodes(
  text: string,
  units: MatchUnit[],
): { unitIds: string[]; unknown: string[] } {
  const { matchMany } = makeMatcher(units);
  const unitIds = new Set<string>();
  const unknown: string[] = [];
  for (const part of String(text ?? "").split(/[;\n]|,(?=\s*[a-z]{2,})/i)) {
    const code = part.trim();
    if (!code) continue;
    const ids = matchMany(code);
    if (ids.length) ids.forEach((i) => unitIds.add(i));
    else unknown.push(code);
  }
  return { unitIds: [...unitIds], unknown };
}
