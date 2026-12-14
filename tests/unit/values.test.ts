import { describe, expect, it } from "vitest";
import { nameKey, newsletterFingerprint, valuesFor, type ValuesInput } from "@/lib/merge";

const base: ValuesInput = {
  period: "Q3-2026",
  unit: {
    unit_code: "GV-63",
    project_name: "Gouna Views",
    poc: 0.996,
    status_text: "Finishing",
    description: "Tiles done",
    delivery_date: "2027-03-31",
    delivery_text: "",
    extra: { Date: "not this", Contractor: "ACME", Handover: "2027-01-05" },
  },
  projectName: "Gouna Views Phase 1",
  figures: { header: "Phase 1", poc: 0.5, description: "On track" },
  photoDate: new Date(Date.UTC(2026, 4, 7)),
  today: new Date(Date.UTC(2026, 11, 14, 12)),
};
const get = (v: Record<string, string>, f: string) => v[nameKey(f)];

describe("valuesFor", () => {
  const v = valuesFor(base);
  it("fills the fixed fields like v1.0", () => {
    expect(get(v, "Date")).toBe("Q3-2026");
    expect(get(v, "Unit Name")).toBe("GV-63");
    expect(get(v, "Project")).toBe("Gouna Views Phase 1");
    expect(get(v, "Progress %")).toBe("99%"); // rounded down
    expect(get(v, "Project Progress")).toBe("50%");
    expect(get(v, "Top Description")).toBe("Finishing");
    expect(get(v, "Bottom Description")).toBe("Tiles done");
    expect(get(v, "Delivery Date")).toBe("31-Mar-2027");
    expect(get(v, "Photo date")).toBe("07-May-2026");
    expect(get(v, "Newsletter Date")).toBe("December 14, 2026");
    expect(get(v, "Project Header")).toBe("Phase 1");
  });
  it("passes Excel columns through; the period wins over a column named Date", () => {
    expect(get(v, "Contractor")).toBe("ACME");
    expect(get(v, "Handover")).toBe("05-Jan-2027");
    expect(get(v, "Date")).toBe("Q3-2026");
  });
  it("copes with missing figures and photo date", () => {
    const w = valuesFor({ ...base, figures: null, photoDate: null, projectName: null });
    expect(get(w, "Project")).toBe("Gouna Views");
    expect(get(w, "Project Progress")).toBe("");
    expect(get(w, "Photo date")).toBe("");
  });
});

describe("newsletterFingerprint", () => {
  const v = valuesFor(base);
  const fp = newsletterFingerprint(v, { 1: "p1", 2: "p2" }, "tv1");
  it("ignores the day it was made", () => {
    const later = valuesFor({ ...base, today: new Date(Date.UTC(2027, 0, 2)) });
    expect(newsletterFingerprint(later, { 2: "p2", 1: "p1" }, "tv1")).toBe(fp);
  });
  it("changes with data, photos or template version", () => {
    const changed = valuesFor({ ...base, unit: { ...base.unit, poc: 0.7 } });
    expect(newsletterFingerprint(changed, { 1: "p1", 2: "p2" }, "tv1")).not.toBe(fp);
    expect(newsletterFingerprint(v, { 1: "p1", 2: "p3" }, "tv1")).not.toBe(fp);
    expect(newsletterFingerprint(v, { 1: "p1", 2: "p2" }, "tv2")).not.toBe(fp);
  });
});
