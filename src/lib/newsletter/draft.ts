// One unit's Outlook draft: who it goes to and what it says (M6). Pure.
// The wording comes from Settings (admin); `{newsletter}` marks where the
// JPEG sits in the body (eml.ts NEWSLETTER_MARKER).
import { clientLabel, firstNameOf, splitSheetTitle } from "./clients";

export type DraftClient = { name: string; email: string; role: "to" | "cc" };

export type DraftInput = {
  unitCode: string;
  projectName: string;
  period: string;
  clients: DraftClient[];
  /** the admin's CC list, for every draft */
  globalCc: string[];
  subjectTemplate: string;
  bodyTemplate: string;
};

export type Draft = { to: string[]; cc: string[]; subject: string; body: string };

function unique(emails: string[], skip: Set<string> = new Set()): string[] {
  const seen = new Set(skip);
  const out: string[] = [];
  for (const e of emails) {
    const k = e.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(e.trim());
  }
  return out;
}

/** "Mr. Gasser & Mrs. Mona" from the To clients' names; "Sir/Madam" when none. */
export function greetingName(clients: DraftClient[]): string {
  const names = clients
    .filter((c) => c.role === "to" && c.name.trim())
    .map((c) => {
      const { name, sheetTitle } = splitSheetTitle(c.name.trim());
      return clientLabel(firstNameOf(name), sheetTitle);
    });
  return names.length ? [...new Set(names)].join(" & ") : "Sir/Madam";
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(Unit|Project|Period|Name)\}/g, (_, k: string) => values[k] ?? "");
}

export function buildDraft(input: DraftInput): Draft {
  const to = unique(input.clients.filter((c) => c.role === "to").map((c) => c.email));
  const cc = unique(
    [...input.clients.filter((c) => c.role === "cc").map((c) => c.email), ...input.globalCc],
    new Set(to.map((e) => e.toLowerCase())),
  );
  const values = {
    Unit: input.unitCode,
    Project: input.projectName,
    Period: input.period,
    Name: greetingName(input.clients),
  };
  return {
    to,
    cc,
    subject: fill(input.subjectTemplate, values)
      .replace(/[\r\n]+/g, " ")
      .trim(),
    body: fill(input.bodyTemplate, values),
  };
}
