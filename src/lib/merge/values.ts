// The field values for one unit's newsletter — Newsletter Studio v1.0
// `valuesFor`, without the screen. Keys are `nameKey(field)`; the first value
// set for a key wins, so the period beats an Excel column called "Date".
import { nameKey, formatDate, formatIsoDay, formatPercent } from "./text";

export type UnitForValues = {
  unit_code: string;
  project_name: string;
  poc: number | null;
  status_text: string;
  description: string;
  /** ISO day, e.g. 2026-09-30 */
  delivery_date: string | null;
  delivery_text: string;
  /** every other Excel column, by header, already formatted */
  extra: Record<string, unknown>;
};

export type ProjectFiguresForValues = {
  header: string;
  poc: number | null;
  description: string;
} | null;

export type ValuesInput = {
  period: string;
  unit: UnitForValues;
  /** the project's name in this tool (falls back to the Excel's) */
  projectName: string | null;
  figures: ProjectFiguresForValues;
  /** the Image 1 photo's camera date (or file date) */
  photoDate: Date | null;
  /** "today" for {{Newsletter Date}} */
  today: Date;
};

/** Changes every day, so it is left out of the "out of date" check. */
export const NEWSLETTER_DATE_KEY = nameKey("Newsletter Date");

export function valuesFor(input: ValuesInput): Record<string, string> {
  const v: Record<string, string> = {};
  const set = (field: string, value: unknown) => {
    const k = nameKey(field);
    if (k in v || value === undefined || value === null) return;
    v[k] = String(value);
  };
  const { period, unit, figures } = input;
  set("Date", period);
  set("Newsletter Period", period);
  set("Period", period);
  for (const [header, value] of Object.entries(unit.extra ?? {})) {
    set(header, typeof value === "string" ? formatIsoDay(value) : value);
  }
  set(
    "Newsletter Date",
    input.today.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "Africa/Cairo",
    }),
  );
  set("Unit Name", unit.unit_code);
  set("Unit", unit.unit_code);
  set("Project", input.projectName || unit.project_name);
  set("Photo date", input.photoDate ? formatDate(input.photoDate) : "");
  set("Progress %", formatPercent(unit.poc));
  set("Unit Progress", formatPercent(unit.poc));
  set("Project Progress", formatPercent(figures?.poc ?? null));
  set("Top Description", unit.status_text);
  set("Status", unit.status_text);
  set("Bottom Description", unit.description);
  set("Description", unit.description);
  set("Delivery Date", unit.delivery_date ? formatIsoDay(unit.delivery_date) : unit.delivery_text);
  set("Project Header", figures?.header ?? "");
  set("Project Description", figures?.description ?? "");
  return v;
}

/**
 * What a newsletter was made from, as a short code. When the unit's values,
 * its photos (by slot) or the template version change, the code changes and
 * the newsletter shows as out of date.
 */
export function newsletterFingerprint(
  values: Record<string, string>,
  photosBySlot: Record<number, string>,
  templateVersionId: string,
): string {
  const vals = Object.keys(values)
    .filter((k) => k !== NEWSLETTER_DATE_KEY)
    .sort()
    .map((k) => [k, values[k]]);
  const photos = Object.keys(photosBySlot)
    .map(Number)
    .sort((a, b) => a - b)
    .map((n) => [n, photosBySlot[n]]);
  const text = JSON.stringify([templateVersionId, vals, photos]);
  // FNV-1a, 2 × 32 bits with different seeds: enough to notice a change.
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x01000193) ^ (b >>> 13);
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}
