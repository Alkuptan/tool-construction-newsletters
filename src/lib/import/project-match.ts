// Which project does an Excel row belong to? Ported from Newsletter Studio
// v1.0 `projectFor`: the project's name or one of its aliases (compared with
// nameKey), and when several match, none match, or the named project's
// pattern rejects the unit — the unit-code pattern decides
// (e.g. ^K6- sends K6 units to Kamaran K6). Pure TypeScript.
import { nameKey } from "@/lib/merge/text";

export type ProjectForMatching = {
  id: string;
  name: string;
  unitPattern: string | null;
  aliases: string[];
};

function patternMatches(p: ProjectForMatching, unitCode: string): boolean {
  if (!p.unitPattern) return false;
  try {
    return new RegExp(p.unitPattern, "i").test(unitCode);
  } catch {
    return false; // a broken pattern never matches (the Projects screen refuses new ones)
  }
}

/** Is this a pattern the tool can use? */
export function isValidPattern(pattern: string): boolean {
  try {
    new RegExp(pattern, "i");
    return true;
  } catch {
    return false;
  }
}

/** The project's id, or null when no name, alias or pattern matches. */
export function matchProject(
  projects: ProjectForMatching[],
  excelProject: string,
  unitCode: string,
): string | null {
  const key = nameKey(excelProject);
  const byName = key
    ? projects.filter((p) => [p.name, ...p.aliases].some((a) => nameKey(a) === key))
    : [];
  if (byName.length > 0) {
    const fits = byName.find((p) => patternMatches(p, unitCode));
    if (fits) return fits.id;
    // "Kamaran" names Kamaran K5, whose pattern (^K[1-5]-) rejects K6-101:
    // when every named project's pattern rejects the unit, a project whose
    // pattern accepts it wins (Kamaran K6, ^K6-).
    if (byName.every((p) => p.unitPattern)) {
      const other = projects.find((p) => patternMatches(p, unitCode));
      if (other) return other.id;
    }
    return byName[0]!.id;
  }
  const byPattern = projects.find((p) => patternMatches(p, unitCode));
  return byPattern ? byPattern.id : null;
}

/** The project for a "Per Project" row: by name or alias only. */
export function matchProjectByName(projects: ProjectForMatching[], name: string): string | null {
  const key = nameKey(name);
  if (!key) return null;
  return projects.find((p) => [p.name, ...p.aliases].some((a) => nameKey(a) === key))?.id ?? null;
}
