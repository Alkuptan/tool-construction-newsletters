import { describe, expect, it } from "vitest";
import {
  changedFields,
  summariseImport,
  type IncomingUnit,
  type StoredUnit,
} from "@/features/cycles/import-preview";

const stored = (over: Partial<StoredUnit> = {}): StoredUnit => ({
  unitKey: "K6-101",
  unitCode: "K6-101",
  projectId: "k6",
  poc: 0.5,
  status: "Finishing",
  description: "Painting",
  deliveryDate: "2025-05-07",
  deliveryText: "",
  exportThisQuarter: true,
  extra: { Unit: "K6-101" },
  removed: false,
  ...over,
});

const incoming = (over: Partial<IncomingUnit> = {}): IncomingUnit => ({
  unitCode: "K6-101",
  unitKey: "K6-101",
  projectName: "Kamaran K6",
  projectId: "k6",
  poc: 0.5,
  status: "Finishing",
  description: "Painting",
  deliveryDate: "2025-05-07",
  deliveryText: "",
  sourceSheet: "Per Unit",
  exportThisQuarter: true,
  extra: { Unit: "K6-101" },
  ...over,
});

describe("import preview", () => {
  it("sees no change when nothing changed", () => {
    expect(changedFields(stored(), incoming())).toEqual([]);
  });

  it("names the fields that changed", () => {
    expect(changedFields(stored(), incoming({ poc: 0.62, status: "MEP" }))).toEqual([
      "progress",
      "status",
    ]);
    expect(changedFields(stored(), incoming({ extra: { Unit: "K6-101", Area: "200" } }))).toEqual([
      "other columns",
    ]);
  });

  it("counts new, changed, removed, unchanged and not-this-quarter units", () => {
    const s = summariseImport({
      periodLabel: "Q3-2026",
      cycleAction: "update",
      blockedReason: null,
      stored: [
        stored(),
        stored({ unitKey: "GONE-1", unitCode: "GONE-1" }),
        stored({ unitKey: "OLD", unitCode: "OLD", removed: true }),
      ],
      incoming: [
        incoming({ poc: 0.7 }),
        incoming({
          unitKey: "NEW-1",
          unitCode: "NEW-1",
          projectId: null,
          projectName: "Mystery",
          exportThisQuarter: false,
        }),
      ],
      figures: [{ projectName: "Nowhere", projectId: null }],
      duplicates: [],
      sheets: [{ name: "Per Unit", units: 2 }],
      warnings: [],
    });
    expect(s.newUnits).toEqual(["NEW-1"]);
    expect(s.changed).toEqual([{ unitCode: "K6-101", fields: ["progress"] }]);
    expect(s.removed).toEqual(["GONE-1"]);
    expect(s.unchanged).toBe(0);
    expect(s.notThisQuarter).toEqual(["NEW-1"]);
    expect(s.unknownProjects).toEqual([{ name: "Mystery", units: 1 }]);
    expect(s.unknownFigureProjects).toEqual(["Nowhere"]);
  });
});
