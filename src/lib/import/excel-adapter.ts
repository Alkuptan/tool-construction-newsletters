// The Excel adapter (M5, DECISIONS 0006): the quarter's "Units for
// Photography" workbook → the fixed shapes the rest of the tool uses. Sheets
// and columns are found by their HEADER NAMES, never their positions. A live
// feed (iGouna/ERP) can replace this file later: anything that produces
// `AdapterResult` works, and the screens and tables stay as they are.
// Ported from Newsletter Studio v1.0 `analyseWorkbook`. Pure TypeScript.
import { formatDate, formatPercent, nameKey, toFraction, unitKey } from "@/lib/merge/text";
import { readXlsx, type Cell, type Sheet } from "./xlsx";

/** One unit of the quarter, as the import stores it. */
export type CycleUnitInput = {
  unitCode: string;
  unitKey: string;
  /** the project name as the Excel wrote it */
  projectName: string;
  /** progress as a fraction 0–1, or null */
  poc: number | null;
  /** {{Top Description}} */
  status: string;
  /** {{Bottom Description}} */
  description: string;
  /** ISO day (2025-05-07) when the cell is a date */
  deliveryDate: string | null;
  /** the delivery cell's text when it is not a date */
  deliveryText: string;
  sourceSheet: string;
  /** false when the Excel says Export = No: shown as "Not this quarter" */
  exportThisQuarter: boolean;
  /** every column of the row by header, formatted as templates show it */
  extra: Record<string, string>;
};

/** One row of the "Per Project" sheet. */
export type ProjectFigureInput = {
  projectName: string;
  header: string;
  poc: number | null;
  description: string;
};

export type AdapterResult = {
  units: CycleUnitInput[];
  figures: ProjectFigureInput[];
  /** unit sheets found, with how many units each gave */
  sheets: { name: string; units: number }[];
  /** units found on more than one sheet: the first (Per Unit) row is kept */
  duplicates: { unitCode: string; kept: string; dropped: string }[];
  /** e.g. "Q3-2026" when the file name says so */
  periodGuess: string | null;
  warnings: string[];
};

function text(value: Cell | undefined): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return formatDate(value);
  return String(value).trim();
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** A cell as a template would show it (v1.0 `fmtValue`). */
export function displayValue(value: Cell | undefined, header: string): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (/poc|progress|%/i.test(header)) return formatPercent(value);
    if (/value|amount/i.test(header)) return `${Math.round(value).toLocaleString("en-US")} L.E`;
    return Number.isInteger(value) ? String(value) : String(+value.toFixed(4));
  }
  return String(value).trim();
}

/** "Units for Photography Q3 2026.xlsx" → "Q3-2026". */
export function periodFromFileName(fileName: string): string | null {
  const m = /Q\s*([1-4])[\s_-]*(20\d\d)/i.exec(fileName);
  return m ? `Q${m[1]}-${m[2]}` : null;
}

/** Export / Include column: only an explicit "No" (or N, False, 0) means not this quarter. */
function exportFlag(value: Cell | undefined): boolean {
  if (value === false || value === 0) return false;
  return !/^(no?|false|0)$/i.test(text(value));
}

type Columns = {
  project: number;
  unit: number;
  delivery: number;
  poc: number;
  status: number;
  description: number;
  header: number;
  export: number;
};

function findColumns(header: string[]): Columns {
  const find = (...patterns: RegExp[]) => {
    for (const re of patterns) {
      const i = header.findIndex((h) => h && re.test(h));
      if (i >= 0) return i;
    }
    return -1;
  };
  return {
    project: find(/^projects?$/i),
    // an exact "Unit" / "Unit Code" first, then anything with unit or building in it
    unit: find(/^unit(\s*(code|no\.?|number|name))?$/i, /unit|building/i),
    delivery: find(/delivery/i),
    poc: find(/^poc/i, /progress\s*%/i, /^progress/i),
    status: find(/^status$/i),
    description: find(/^description$/i),
    header: find(/^header$/i),
    export: find(/^(export|include)$/i),
  };
}

/** Units on "Per Unit" sheets win over "1Y Delivery" and others when a unit is on both. */
function sheetRank(name: string): number {
  return /per\s*unit/i.test(name) ? 0 : 1;
}

/** Read the workbook's sheets into units and project figures. */
export function analyseSheets(sheets: Sheet[], fileName = ""): AdapterResult {
  const warnings: string[] = [];
  const unitSheets: { name: string; units: CycleUnitInput[] }[] = [];
  const figures: ProjectFigureInput[] = [];

  for (const sheet of sheets) {
    let headerRow = -1;
    let header: string[] = [];
    for (let i = 0; i < Math.min(sheet.rows.length, 25); i++) {
      const row = sheet.rows[i];
      if (!row) continue;
      const cells = Array.from(row, (c) => (typeof c === "string" ? c.trim() : ""));
      // a title row above the table ("Units for Photography …") has one cell: skip it
      if (cells.filter(Boolean).length < 2) continue;
      if (cells.some((c) => /^projects?$/i.test(c)) || cells.some((c) => /unit/i.test(c))) {
        headerRow = i;
        header = cells;
        break;
      }
    }
    if (headerRow < 0) continue;

    const col = findColumns(header);
    const body = sheet.rows
      .slice(headerRow + 1)
      .filter((r): r is Cell[] => !!r && r.some((c) => c !== null && c !== undefined && c !== ""));
    const at = (r: Cell[], i: number) => (i >= 0 ? r[i] : undefined);

    if (col.unit >= 0) {
      const units: CycleUnitInput[] = [];
      for (const r of body) {
        const code = text(at(r, col.unit));
        if (!code) continue;
        const extra: Record<string, string> = {};
        header.forEach((h, i) => {
          if (h) extra[h] = displayValue(r[i], h);
        });
        const delivery = at(r, col.delivery);
        units.push({
          unitCode: code,
          unitKey: unitKey(code),
          projectName: text(at(r, col.project)),
          poc: toFraction(at(r, col.poc) ?? null),
          status: text(at(r, col.status)),
          description: text(at(r, col.description)),
          deliveryDate: delivery instanceof Date ? isoDay(delivery) : null,
          deliveryText: delivery instanceof Date ? "" : text(delivery),
          sourceSheet: sheet.name,
          exportThisQuarter: col.export >= 0 ? exportFlag(at(r, col.export)) : true,
          extra,
        });
      }
      unitSheets.push({ name: sheet.name, units });
    } else if (col.project >= 0 && (col.poc >= 0 || col.header >= 0)) {
      for (const r of body) {
        const name = text(at(r, col.project));
        if (!name) continue;
        figures.push({
          projectName: name,
          header: text(at(r, col.header)),
          poc: toFraction(at(r, col.poc) ?? null),
          description: text(at(r, col.description)),
        });
      }
    }
  }

  // One cycle unit per unit code: the Per Unit row is kept (docs/SPEC.md open question 2).
  const ordered = [...unitSheets].sort((a, b) => sheetRank(a.name) - sheetRank(b.name));
  const byKey = new Map<string, CycleUnitInput>();
  const duplicates: AdapterResult["duplicates"] = [];
  for (const sheet of ordered) {
    for (const u of sheet.units) {
      if (!u.unitKey) continue;
      const kept = byKey.get(u.unitKey);
      if (kept) {
        duplicates.push({ unitCode: u.unitCode, kept: kept.sourceSheet, dropped: u.sourceSheet });
        continue;
      }
      byKey.set(u.unitKey, u);
    }
  }

  // One "Per Project" row per project (names compared as the database does,
  // name_key): a repeated row would make applying the import fail. The first
  // row is kept and the repeats are named in a warning.
  const figureByKey = new Map<string, ProjectFigureInput>();
  const repeatedFigures: string[] = [];
  for (const f of figures) {
    const key = nameKey(f.projectName);
    if (figureByKey.has(key)) {
      repeatedFigures.push(f.projectName);
      continue;
    }
    figureByKey.set(key, f);
  }
  if (repeatedFigures.length) {
    const names = [...new Set(repeatedFigures)];
    const shown = names.slice(0, 10).join(", ") + (names.length > 10 ? ", …" : "");
    warnings.push(
      `The Per Project sheet lists ${names.length === 1 ? "a project" : "projects"} more than once: ${shown}. The first row is used.`.slice(
        0,
        500,
      ),
    );
  }

  if (unitSheets.length === 0) {
    warnings.push("No sheet with a “Unit” column was found, so there are no units.");
  }
  if (figureByKey.size === 0 && unitSheets.length > 0) {
    warnings.push(
      "No “Per Project” sheet was found, so project progress and headers will be blank.",
    );
  }

  return {
    units: [...byKey.values()],
    figures: [...figureByKey.values()],
    sheets: unitSheets.map((s) => ({ name: s.name, units: s.units.length })),
    duplicates,
    periodGuess: periodFromFileName(fileName),
    warnings,
  };
}

/** The whole adapter: an .xlsx file's bytes → units and project figures. */
export function readUnitsWorkbook(file: ArrayBuffer | Uint8Array, fileName = ""): AdapterResult {
  return analyseSheets(readXlsx(file), fileName);
}
