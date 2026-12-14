// The converter's output → units (M3). `Convert to PDF and JPEG.bat` writes
// `GV-63 Newsletter.pdf` and `GV-63 Newsletter.jpg` next to each PPTX the
// tool named; a name the person shortened to `GV-63.pdf` still matches. Pure.
import { unitKey, unitKeyLoose } from "@/lib/merge/text";

export type ConvertedKind = "pdf" | "jpg";

export function convertedKind(fileName: string): ConvertedKind | null {
  if (/\.pdf$/i.test(fileName)) return "pdf";
  if (/\.jpe?g$/i.test(fileName)) return "jpg";
  return null;
}

/** The unit-code part of a converted file name. */
export function convertedStem(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  return base
    .replace(/\.[^.]+$/, "")
    .replace(/[\s_-]*newsletter\s*(\(\d+\))?$/i, "")
    .trim();
}

export function makeConvertedMatcher(units: { id: string; unit_code: string }[]) {
  const byKey = new Map<string, string>();
  const byLoose = new Map<string, string | null>();
  for (const u of units) {
    byKey.set(unitKey(u.unit_code), u.id);
    const l = unitKeyLoose(u.unit_code);
    byLoose.set(l, byLoose.has(l) ? null : u.id);
  }
  return (fileName: string): string | null => {
    const stem = convertedStem(fileName);
    return byKey.get(unitKey(stem)) ?? byLoose.get(unitKeyLoose(stem)) ?? null;
  };
}

export type ConvertedPair<F> = { unitId: string; pdf: F | null; jpg: F | null };

/** Group dropped files by unit; the rest are listed as not matched. */
export function groupConverted<F extends { name: string }>(
  units: { id: string; unit_code: string }[],
  files: F[],
): { pairs: ConvertedPair<F>[]; unmatched: F[] } {
  const match = makeConvertedMatcher(units);
  const byUnit = new Map<string, ConvertedPair<F>>();
  const unmatched: F[] = [];
  for (const f of files) {
    const kind = convertedKind(f.name);
    const unitId = kind ? match(f.name) : null;
    if (!kind || !unitId) {
      unmatched.push(f);
      continue;
    }
    const pair = byUnit.get(unitId) ?? { unitId, pdf: null, jpg: null };
    pair[kind] = f;
    byUnit.set(unitId, pair);
  }
  return { pairs: [...byUnit.values()], unmatched };
}
