// The import preview (stage → preview → apply, M5): what applying this Excel
// would change in the cycle. Pure — the server action feeds it rows.
import type { CycleUnitInput } from "@/lib/import/excel-adapter";

/** A unit as already stored in the cycle (the fields the Excel can change). */
export type StoredUnit = {
  unitKey: string;
  unitCode: string;
  projectId: string | null;
  poc: number | null;
  status: string;
  description: string;
  deliveryDate: string | null;
  deliveryText: string;
  exportThisQuarter: boolean;
  extra: Record<string, string>;
  removed: boolean;
};

export type IncomingUnit = CycleUnitInput & { projectId: string | null };

export type ImportSummary = {
  periodLabel: string;
  /** "new": applying opens this cycle; "update": the open cycle of this period is updated */
  cycleAction: "new" | "update";
  /** why it cannot be applied (another cycle open, or this one closed); null when it can */
  blockedReason: string | null;
  totalUnits: number;
  newUnits: string[];
  changed: { unitCode: string; fields: string[] }[];
  removed: string[];
  unchanged: number;
  notThisQuarter: string[];
  /** Excel project names that match no project, with how many units use each */
  unknownProjects: { name: string; units: number }[];
  duplicates: { unitCode: string; kept: string; dropped: string }[];
  sheets: { name: string; units: number }[];
  figures: number;
  unknownFigureProjects: string[];
  warnings: string[];
};

const FIELD_LABELS: [keyof StoredUnit & keyof IncomingUnit, string][] = [
  ["projectId", "project"],
  ["poc", "progress"],
  ["status", "status"],
  ["description", "description"],
  ["deliveryDate", "delivery date"],
  ["deliveryText", "delivery date"],
  ["exportThisQuarter", "export"],
];

function sameNumber(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b;
  return Math.abs(a - b) < 1e-9;
}

function sameExtra(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if ((a[k] ?? "") !== (b[k] ?? "")) return false;
  return true;
}

/** Which fields differ between the stored unit and the Excel's row. */
export function changedFields(stored: StoredUnit, incoming: IncomingUnit): string[] {
  const out: string[] = [];
  for (const [key, label] of FIELD_LABELS) {
    const a = stored[key];
    const b = incoming[key];
    const same = key === "poc" ? sameNumber(a as number | null, b as number | null) : a === b;
    if (!same && !out.includes(label)) out.push(label);
  }
  if (stored.unitCode !== incoming.unitCode) out.push("unit code spelling");
  if (!sameExtra(stored.extra, incoming.extra)) out.push("other columns");
  if (stored.removed) out.push("back in the Excel");
  return out;
}

export function summariseImport(args: {
  periodLabel: string;
  cycleAction: "new" | "update";
  blockedReason: string | null;
  stored: StoredUnit[];
  incoming: IncomingUnit[];
  figures: { projectName: string; projectId: string | null }[];
  duplicates: ImportSummary["duplicates"];
  sheets: ImportSummary["sheets"];
  warnings: string[];
}): ImportSummary {
  const storedByKey = new Map(args.stored.map((u) => [u.unitKey, u]));
  const incomingKeys = new Set(args.incoming.map((u) => u.unitKey));
  const newUnits: string[] = [];
  const changed: ImportSummary["changed"] = [];
  let unchanged = 0;
  for (const u of args.incoming) {
    const s = storedByKey.get(u.unitKey);
    if (!s) {
      newUnits.push(u.unitCode);
      continue;
    }
    const fields = changedFields(s, u);
    if (fields.length) changed.push({ unitCode: u.unitCode, fields });
    else unchanged++;
  }
  const removed = args.stored
    .filter((s) => !s.removed && !incomingKeys.has(s.unitKey))
    .map((s) => s.unitCode);

  const unknown = new Map<string, number>();
  for (const u of args.incoming) {
    if (u.projectId) continue;
    const name = u.projectName || "(no project)";
    unknown.set(name, (unknown.get(name) ?? 0) + 1);
  }

  return {
    periodLabel: args.periodLabel,
    cycleAction: args.cycleAction,
    blockedReason: args.blockedReason,
    totalUnits: args.incoming.length,
    newUnits,
    changed,
    removed,
    unchanged,
    notThisQuarter: args.incoming.filter((u) => !u.exportThisQuarter).map((u) => u.unitCode),
    unknownProjects: [...unknown]
      .map(([name, units]) => ({ name, units }))
      .sort((a, b) => b.units - a.units),
    duplicates: args.duplicates,
    sheets: args.sheets,
    figures: args.figures.length,
    unknownFigureProjects: args.figures.filter((f) => !f.projectId).map((f) => f.projectName),
    warnings: args.warnings,
  };
}
