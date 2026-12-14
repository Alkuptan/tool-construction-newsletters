// Display formats shared by every screen. Fixed locale and time zone, so the
// server and the browser always write the same thing.
import { formatDate } from "@/lib/merge/text";

/** A timestamp as 07-May-2025 (Cairo day). */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const cairo = new Date(d.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  return formatDate(new Date(Date.UTC(cairo.getFullYear(), cairo.getMonth(), cairo.getDate())));
}

/** A timestamp as 07-May-2025 14:05 (Cairo time). */
export function formatDayTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Cairo",
  }).format(new Date(iso));
  return `${formatDay(iso)} ${time}`;
}

/** 1536 → "1.5 KB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}
