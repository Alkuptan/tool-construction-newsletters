// Reading an .xlsx workbook into plain rows. Ported from Newsletter Studio
// v1.0 `readXlsx`, using the merge module's zip and XML helpers. Pure
// TypeScript: runs in the browser (where the Excel is read, M5) and in tests.
import { attributes, decodeXml, elements } from "@/lib/merge/xml";
import { unzip, zipText } from "@/lib/merge/zip";

export type Cell = string | number | boolean | Date | null;
export type Sheet = { name: string; rows: Cell[][] };

/** "AB12" → 27 (0-based column). */
function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "").toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Is Excel number format `id` / `code` a date? (built-in date formats, or one with d/y/m in it) */
export function isDateFormat(id: number, code: string | undefined): boolean {
  if (
    (id >= 14 && id <= 22) ||
    (id >= 27 && id <= 36) ||
    (id >= 45 && id <= 47) ||
    (id >= 50 && id <= 58)
  ) {
    return true;
  }
  if (!code) return false;
  const c = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
  return /[dy]/i.test(c) || (/(^|[^a-z])m{1,5}([^a-z]|$)/i.test(c) && !/0/.test(c));
}

/** Excel's day number → a UTC date (no time zone shift). */
export function excelSerialToDate(serial: number): Date {
  return new Date(Math.round((serial - 25569) * 864e5));
}

function joinedText(xml: string): string {
  // phonetic hints (<rPh>) are not part of the visible text
  const visible = xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "");
  return elements(visible, "t")
    .map((t) => decodeXml(t.inner))
    .join("");
}

export function readXlsx(file: ArrayBuffer | Uint8Array): Sheet[] {
  const zip = unzip(file);
  const workbook = zipText(zip, "xl/workbook.xml");
  if (!workbook) throw new Error("This is not an Excel workbook (.xlsx).");

  const rels: Record<string, string> = {};
  for (const r of elements(zipText(zip, "xl/_rels/workbook.xml.rels") ?? "", "Relationship")) {
    const a = attributes(r.open);
    if (a.Id && a.Target) rels[a.Id] = a.Target;
  }

  const shared = elements(zipText(zip, "xl/sharedStrings.xml") ?? "", "si").map((si) =>
    joinedText(si.inner),
  );

  const dateStyles = new Set<number>();
  const styles = zipText(zip, "xl/styles.xml");
  if (styles) {
    const custom: Record<string, string> = {};
    for (const f of elements(styles, "numFmt")) {
      const a = attributes(f.open);
      if (a.numFmtId) custom[a.numFmtId] = a.formatCode ?? "";
    }
    const xfs = elements(styles, "cellXfs")[0];
    if (xfs) {
      [...xfs.inner.matchAll(/<xf\b[^>]*>/g)].forEach((m, i) => {
        const id = Number(attributes(m[0]).numFmtId ?? 0);
        if (isDateFormat(id, custom[String(id)])) dateStyles.add(i);
      });
    }
  }

  const sheets: Sheet[] = [];
  for (const s of elements(workbook, "sheet")) {
    const a = attributes(s.open);
    let target = rels[a["r:id"] ?? ""];
    if (!target) continue;
    target = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
    const xml = zipText(zip, target);
    if (!xml) continue;

    const rows: Cell[][] = [];
    let nextRow = 0;
    for (const row of elements(xml, "row")) {
      const r = Number(attributes(row.open).r ?? 0);
      const ri = r > 0 ? r - 1 : nextRow;
      nextRow = ri + 1;
      const cells: Cell[] = [];
      let nextCol = 0;
      for (const c of elements(row.inner, "c")) {
        const ca = attributes(c.open);
        const ci = ca.r ? columnIndex(ca.r) : nextCol;
        nextCol = ci + 1;
        const t = ca.t;
        const vEl = elements(c.inner, "v")[0];
        const raw = vEl ? decodeXml(vEl.inner) : null;
        let v: Cell = raw;
        if (t === "s") v = shared[Number(raw)] ?? "";
        else if (t === "inlineStr") v = joinedText(c.inner);
        else if (t === "b") v = raw === "1";
        else if (t === "str" || t === "e") v = raw ?? "";
        else if (raw !== null && raw !== "") {
          const n = Number(raw);
          v = Number.isNaN(n) ? raw : n;
          if (typeof v === "number" && dateStyles.has(Number(ca.s ?? 0)) && v > 0 && v < 2958466) {
            v = excelSerialToDate(v);
          }
        }
        // non-breaking spaces → plain spaces
        if (typeof v === "string") v = v.replace(/ /g, " ");
        cells[ci] = v;
      }
      rows[ri] = cells;
    }
    sheets.push({ name: a.name ?? "Sheet", rows });
  }
  return sheets;
}
