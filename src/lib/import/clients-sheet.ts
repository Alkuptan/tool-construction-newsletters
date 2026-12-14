// A clients sheet (screen 8): one row per unit or person, read by header
// names — Unit, Name, Email, and optionally Type (To / CC). A cell may hold
// several emails ("a@x.com; b@y.com"). Pure.
import { nameKey, unitKeyLoose } from "@/lib/merge/text";
import { parseClientEmails } from "@/lib/newsletter/clients";
import type { Sheet } from "./xlsx";

export type ClientRow = {
  unitCode: string;
  unitKey: string;
  name: string;
  email: string;
  role: "to" | "cc";
};

export type ClientsSheetResult = { rows: ClientRow[]; problems: string[] };

const HEADERS = {
  unit: ["unit", "unitcode", "unitno", "unitnumber", "unitname"],
  name: ["name", "client", "clientname", "owner", "ownername", "customer", "customername"],
  email: ["email", "emails", "emailaddress", "clientemail", "owneremail", "mail"],
  role: ["type", "role", "toccc", "tocc", "send"],
};

/** The key clients are stored under: loose unit code (`GV63` = `GV-63`). */
export function clientUnitKey(code: string): string {
  return unitKeyLoose(code);
}

export function readClientsSheet(sheets: Sheet[]): ClientsSheetResult {
  const problems: string[] = [];
  for (const sheet of sheets) {
    const headerAt = sheet.rows.findIndex((r) => {
      const keys = r.map((c) => nameKey(c));
      return (
        keys.some((k) => HEADERS.unit.includes(k)) && keys.some((k) => HEADERS.email.includes(k))
      );
    });
    if (headerAt < 0) continue;
    const header = sheet.rows[headerAt]!.map((c) => nameKey(c));
    const col = (names: string[]) => header.findIndex((h) => names.includes(h));
    const cUnit = col(HEADERS.unit);
    const cName = col(HEADERS.name);
    const cEmail = col(HEADERS.email);
    const cRole = col(HEADERS.role);

    const rows: ClientRow[] = [];
    let lastUnit = "";
    sheet.rows.slice(headerAt + 1).forEach((r, i) => {
      const line = headerAt + i + 2;
      const cell = (c: number) => (c < 0 ? "" : String(r[c] ?? "").trim());
      // a unit written once with its people on the rows below
      const unit = cell(cUnit) || lastUnit;
      const emailsCell = cell(cEmail);
      if (!emailsCell && !cell(cUnit)) return;
      lastUnit = unit;
      if (!unit) {
        problems.push(`Row ${line}: no unit.`);
        return;
      }
      const { valid, rejected } = parseClientEmails(emailsCell);
      for (const bad of rejected) problems.push(`Row ${line} (${unit}): “${bad}” is not an email.`);
      if (!valid.length && !rejected.length) problems.push(`Row ${line} (${unit}): no email.`);
      const role = /^cc$/i.test(cell(cRole)) ? "cc" : "to";
      for (const email of valid) {
        rows.push({
          unitCode: unit,
          unitKey: clientUnitKey(unit),
          name: cell(cName).slice(0, 200),
          email: email.toLowerCase(),
          role,
        });
      }
    });
    // keep the first row for each unit + email
    const seen = new Set<string>();
    const unique = rows.filter((r) => {
      const k = `${r.unitKey}|${r.email}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { rows: unique, problems };
  }
  return {
    rows: [],
    problems: ["No sheet has a Unit column and an Email column in its header row."],
  };
}
