// Names, numbers and dates exactly as Newsletter Studio v1.0 wrote them
// (`norm`, `ukey`, `ukeyLoose`, `fmtPct`, `fmtDate`). Pure TypeScript.

/** How names are compared: lower case, only letters, digits and %. Same as SQL `name_key`. */
export function nameKey(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9%]/g, "");
}

/** A unit code for matching: upper case; spaces, dots, underscores → "-". */
export function unitKey(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s_.]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * The loosest unit key, for matching photo folders and names: no dashes, and
 * zeros at the front of a number dropped (`FW-1A` = `FW-01A`, `NB-64A` =
 * `NB-064A`). A number that is only 0 is kept (`K5-0-1-2` stays `K5012`, so
 * `K5-1-2` does not match it). Owner's rule, 2026-12-15.
 */
export function unitKeyNoZeros(value: unknown): string {
  return unitKey(value)
    .replace(/(^|\D)0+(?=\d)/g, "$1")
    .replace(/-/g, "");
}

/** A unit code with no dashes at all, for looser matching (`GV63` = `GV-63`). */
export function unitKeyLoose(value: unknown): string {
  return unitKey(value).replace(/-/g, "");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `07-May-2025`. Uses the date's UTC day, so it never shifts with the laptop's time zone. */
export function formatDate(date: Date): string {
  return `${String(date.getUTCDate()).padStart(2, "0")}-${MONTHS[date.getUTCMonth()]}-${date.getUTCFullYear()}`;
}

/** An ISO day (`2025-05-07`) as `07-May-2025`; anything else unchanged. */
export function formatIsoDay(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  return formatDate(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))));
}

/**
 * A progress figure as a fraction 0–1. Accepts 0.62, 62, "62%", "0.62".
 * Null when it is not a number.
 */
export function toFraction(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  let v: number;
  if (typeof value === "string") {
    const n = parseFloat(value.replace("%", "").trim());
    if (Number.isNaN(n)) return null;
    v = value.includes("%") ? n / 100 : n;
  } else if (typeof value === "number") {
    v = value;
  } else {
    return null;
  }
  if (v > 1.0000001) v = v / 100;
  if (v < 0) v = 0;
  if (v > 1) v = 1;
  return v;
}

/**
 * A percentage rounded DOWN, so a unit at 99.6% never shows 100% early.
 * Accepts the same inputs as toFraction; text that is not a number comes back as it was.
 */
export function formatPercent(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const f = toFraction(value);
  if (f === null) return String(value);
  return `${Math.floor(f * 100 + 1e-6)}%`;
}
