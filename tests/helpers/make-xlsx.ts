// Builds a small .xlsx in memory for tests (fake data only — never real units).
import { strToU8, zipSync } from "fflate";

export type TestCell = string | number | boolean | Date | null;
export type TestSheet = { name: string; rows: TestCell[][] };

function col(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function cellXml(v: TestCell, ref: string): string {
  if (v === null) return "";
  if (v instanceof Date) {
    const serial = v.getTime() / 864e5 + 25569;
    return `<c r="${ref}" s="1"><v>${serial}</v></c>`;
  }
  if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
  if (typeof v === "boolean") return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

export function makeXlsx(sheets: TestSheet[]): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("")}</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
        .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join(
          "",
        )}<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yyyy"/></numFmts><cellXfs count="2"><xf numFmtId="0" fontId="0"/><xf numFmtId="164" fontId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ),
  };
  sheets.forEach((s, i) => {
    const rows = s.rows
      .map(
        (r, ri) =>
          `<row r="${ri + 1}">${r.map((v, ci) => cellXml(v, `${col(ci)}${ri + 1}`)).join("")}</row>`,
      )
      .join("");
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`,
    );
  });
  return zipSync(files);
}

/** A small fake quarter: two unit sheets (one unit on both) and a Per Project sheet. */
export function fakeQuarterWorkbook(): Uint8Array {
  return makeXlsx([
    {
      name: "Per Unit",
      rows: [
        ["Units for Photography — fake test data"],
        [],
        [
          "Project",
          "Unit",
          "POC %",
          "Status",
          "Description",
          "Delivery Date",
          "Export",
          "Plot Area",
        ],
        [
          "Kamaran",
          "K6-101",
          0.996,
          "Finishing works",
          "Painting in progress",
          new Date(Date.UTC(2025, 4, 7)),
          "Yes",
          250,
        ],
        [
          "Kamaran",
          "K3-201",
          0.5,
          "Structure",
          "Slabs cast",
          new Date(Date.UTC(2026, 0, 15)),
          "Yes",
          180.5,
        ],
        ["North Bay 1", "NB1-07", "62%", "MEP", "Pipes installed", "Q4 2026", "No", null],
        ["Mystery Project", "MX-01", 10, "Excavation", "Started", null, null, null],
      ],
    },
    {
      name: "1Y Delivery",
      rows: [
        ["Delivery", "Project", "Unit", "POC", "Status", "Description"],
        [new Date(Date.UTC(2026, 5, 1)), "Art Island", "AI-12", 0.81, "Landscape", "Garden works"],
        [
          new Date(Date.UTC(2026, 5, 1)),
          "Kamaran",
          "K6 101",
          0.2,
          "Duplicate",
          "Should be dropped",
        ],
      ],
    },
    {
      name: "Per Project",
      rows: [
        ["Project", "Header", "POC", "Description"],
        ["Kamaran K6", "Kamaran Phase 6", 0.744, "Phase 6 is on track"],
        ["North Bay", "North Bay", 0.3, "Works ongoing"],
      ],
    },
  ]);
}
