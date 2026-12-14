import { describe, expect, it } from "vitest";
import { buildEml } from "@/lib/newsletter/eml";
import { buildDraft, greetingName } from "@/lib/newsletter/draft";
import { convertedStem, groupConverted } from "@/lib/import/converted-match";
import { readClientsSheet } from "@/lib/import/clients-sheet";
import { archiveSummaryLines } from "@/features/cycles/archive";
import { pastStage } from "@/features/cycles/past";

describe("Outlook draft wording", () => {
  const base = {
    unitCode: "GV-63",
    projectName: "Gouna Views",
    period: "Q3-2026",
    globalCc: ["pmo@example.com", "a@example.com"],
    subjectTemplate: "Construction update — {Unit} — {Period}",
    bodyTemplate: "Dear {Name},\n\n{Unit} in {Project}.\n\n{newsletter}\n\nRegards",
  };
  it("sends to the To clients, CCs the CC clients and the global list, once each", () => {
    const d = buildDraft({
      ...base,
      clients: [
        { name: "Mr. Gasser El Sayed", email: "A@example.com", role: "to" },
        { name: "Mona Ali", email: "mona@example.com", role: "to" },
        { name: "", email: "lawyer@example.com", role: "cc" },
      ],
    });
    expect(d.to).toEqual(["A@example.com", "mona@example.com"]);
    expect(d.cc).toEqual(["lawyer@example.com", "pmo@example.com"]);
    expect(d.subject).toBe("Construction update — GV-63 — Q3-2026");
    expect(d.body).toContain("Dear Mr. Gasser & Mona,");
    expect(d.body).toContain("GV-63 in Gouna Views.");
    expect(d.body).toContain("{newsletter}");
  });
  it("greets Sir/Madam when no names are known", () => {
    expect(greetingName([{ name: "", email: "x@y.com", role: "to" }])).toBe("Sir/Madam");
  });
  it("builds a draft .eml with the JPEG in the body and the PDF attached", () => {
    const eml = buildEml({
      to: ["a@example.com"],
      cc: ["b@example.com"],
      subject: "Construction update — GV-63",
      body: "Dear X,\n\n{newsletter}\n\nRegards",
      inline: { filename: "GV-63.jpg", mimeType: "image/jpeg", base64: "AAAA", contentId: "nl" },
      attachments: [{ filename: "GV-63.pdf", mimeType: "application/pdf", base64: "BBBB" }],
    });
    expect(eml).toContain("X-Unsent: 1");
    expect(eml).not.toMatch(/^From:/m);
    expect(eml).toContain('src="cid:nl"');
    expect(eml).toContain('Content-Disposition: attachment; filename="GV-63.pdf"');
    expect(eml).toContain("Subject: =?UTF-8?B?"); // the em dash is encoded
  });
});

describe("converted files", () => {
  const units = [
    { id: "g", unit_code: "GV-63" },
    { id: "n", unit_code: "NB-064A" },
  ];
  it("reads the unit from the converter's names", () => {
    expect(convertedStem("out/GV-63 Newsletter.pdf")).toBe("GV-63");
    expect(convertedStem("NB-064A Newsletter (2).jpg")).toBe("NB-064A");
    expect(convertedStem("GV63.jpeg")).toBe("GV63");
  });
  it("pairs PDF and JPEG per unit and lists the rest", () => {
    const f = (name: string) => ({ name });
    const { pairs, unmatched } = groupConverted(units, [
      f("GV-63 Newsletter.pdf"),
      f("GV-63 Newsletter.jpg"),
      f("NB064A Newsletter.pdf"),
      f("ZZ-1 Newsletter.pdf"),
      f("GV-63 Newsletter.pptx"),
    ]);
    expect(pairs).toEqual([
      { unitId: "g", pdf: f("GV-63 Newsletter.pdf"), jpg: f("GV-63 Newsletter.jpg") },
      { unitId: "n", pdf: f("NB064A Newsletter.pdf"), jpg: null },
    ]);
    expect(unmatched.map((u) => u.name)).toEqual(["ZZ-1 Newsletter.pdf", "GV-63 Newsletter.pptx"]);
  });
});

describe("clients sheet", () => {
  it("reads Unit / Name / Email / Type by header, several emails per cell", () => {
    const r = readClientsSheet([
      {
        name: "Owners",
        rows: [
          ["Clients list"],
          ["Unit No", "Client Name", "E-mail", "Type"],
          ["GV-63", "Mr. Gasser", "g@example.com; G@example.com, m@example.com", "To"],
          [null, "Lawyer", "law@example.com", "CC"],
          ["NB-1", "Someone", "not-an-email", ""],
        ],
      },
    ]);
    expect(r.rows).toEqual([
      {
        unitCode: "GV-63",
        unitKey: "GV63",
        name: "Mr. Gasser",
        email: "g@example.com",
        role: "to",
      },
      {
        unitCode: "GV-63",
        unitKey: "GV63",
        name: "Mr. Gasser",
        email: "m@example.com",
        role: "to",
      },
      { unitCode: "GV-63", unitKey: "GV63", name: "Lawyer", email: "law@example.com", role: "cc" },
    ]);
    expect(r.problems.join(" ")).toContain("not-an-email");
  });
  it("says so when no sheet has the right columns", () => {
    expect(readClientsSheet([{ name: "x", rows: [["a", "b"]] }]).problems).toHaveLength(1);
  });
});

describe("archive dialog wording", () => {
  it("lists what goes and what stays", () => {
    const lines = archiveSummaryLines({
      photosRemove: 3,
      photosRemoveBytes: 3 * 1024 * 1024,
      photosKeep: 1,
      pptxRemove: 1,
      pptxRemoveBytes: 2048,
      pptxKeep: 2,
    });
    expect(lines.removed[0]).toMatch(/^3 photos not chosen for any frame \(3(\.0)? MB\)$/);
    expect(lines.removed[1]).toMatch(/^1 PowerPoint file of converted newsletters/);
    expect(lines.kept).toContain("1 chosen photo");
    expect(lines.kept).toContain("2 PowerPoint files of newsletters never converted");
    const none = archiveSummaryLines({
      photosRemove: 0,
      photosRemoveBytes: 0,
      photosKeep: 0,
      pptxRemove: 0,
      pptxRemoveBytes: 0,
      pptxKeep: 0,
    });
    expect(none.removed).toEqual([]);
  });
});

describe("past cycles", () => {
  it("shows the newsletter's last stage, frozen", () => {
    expect(pastStage({ exportThisQuarter: true, newsletter: { stage: "sent" } })).toEqual({
      stage: "sent",
      label: "Sent",
    });
    expect(pastStage({ exportThisQuarter: true, newsletter: null })).toEqual({
      stage: null,
      label: "No newsletter",
    });
    expect(pastStage({ exportThisQuarter: false, newsletter: null }).label).toBe(
      "Not this quarter",
    );
  });
});
