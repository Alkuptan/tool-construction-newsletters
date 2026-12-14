// The designer's field list (docs/SPEC.md "Template fields"). Any other Excel
// column can also be used, by its header name.
import { nameKey } from "./text";

/** The fields a designer can write in a template, as shown to them. */
export const TEMPLATE_FIELDS: { name: string; meaning: string }[] = [
  { name: "Date", meaning: "the cycle period, e.g. Q3-2026" },
  { name: "Unit Name", meaning: "the unit code" },
  { name: "Project", meaning: "the project name" },
  { name: "Photo date", meaning: "camera date of Image 1" },
  { name: "Progress %", meaning: "the unit's progress (rounded down)" },
  { name: "Project Progress", meaning: "the project's progress (rounded down)" },
  { name: "Project Header", meaning: "from the Per Project sheet" },
  { name: "Project Description", meaning: "from the Per Project sheet" },
  { name: "Top Description", meaning: "the unit's status" },
  { name: "Bottom Description", meaning: "the unit's description" },
  { name: "Delivery Date", meaning: "e.g. 07-May-2025" },
  { name: "Newsletter Date", meaning: "the day the newsletter is made" },
];

/** Older names v1.0 also accepted for the same fields (templates still use some). */
const ALSO_KNOWN = [
  "Newsletter Period",
  "Period",
  "Unit",
  "Unit Progress",
  "Status",
  "Description",
];

export const KNOWN_FIELD_KEYS: ReadonlySet<string> = new Set(
  [...TEMPLATE_FIELDS.map((f) => f.name), ...ALSO_KNOWN].map(nameKey),
);

/** Is this field one the tool fills in (a known field, or one of the given Excel headers)? */
export function isKnownField(field: string, excelHeaders: Iterable<string> = []): boolean {
  const key = nameKey(field);
  if (KNOWN_FIELD_KEYS.has(key)) return true;
  for (const h of excelHeaders) if (nameKey(h) === key) return true;
  return false;
}
