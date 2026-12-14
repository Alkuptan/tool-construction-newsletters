import { describe, expect, it } from "vitest";
import { readUnitsWorkbook, periodFromFileName } from "@/lib/import/excel-adapter";
import { formatIsoDay, formatPercent } from "@/lib/merge";
import { fakeQuarterWorkbook, makeXlsx } from "../helpers/make-xlsx";

describe("Excel adapter", () => {
  const result = readUnitsWorkbook(fakeQuarterWorkbook(), "Units for Photography Q3 2026.xlsx");
  const unit = (code: string) => result.units.find((u) => u.unitCode === code)!;

  it("finds the unit sheets and the Per Project sheet", () => {
    expect(result.sheets).toEqual([
      { name: "Per Unit", units: 4 },
      { name: "1Y Delivery", units: 2 },
    ]);
    expect(result.figures.map((f) => f.projectName)).toEqual(["Kamaran K6", "North Bay"]);
    expect(result.warnings).toEqual([]);
  });

  it("reads columns by header name, in any order (1Y Delivery has Delivery first)", () => {
    const ai = unit("AI-12");
    expect(ai.projectName).toBe("Art Island");
    expect(ai.poc).toBeCloseTo(0.81);
    expect(ai.status).toBe("Landscape");
    expect(ai.deliveryDate).toBe("2026-06-01");
    expect(ai.sourceSheet).toBe("1Y Delivery");
  });

  it("keeps the Per Unit row when a unit is also on 1Y Delivery, and reports it", () => {
    expect(unit("K6-101").sourceSheet).toBe("Per Unit");
    expect(unit("K6-101").status).toBe("Finishing works");
    expect(result.units.filter((u) => u.unitKey === "K6-101")).toHaveLength(1);
    expect(result.duplicates).toEqual([
      { unitCode: "K6 101", kept: "Per Unit", dropped: "1Y Delivery" },
    ]);
  });

  it("reads percentages as fractions, whatever way they are written", () => {
    expect(unit("K6-101").poc).toBeCloseTo(0.996);
    expect(unit("NB1-07").poc).toBeCloseTo(0.62); // "62%"
    expect(unit("MX-01").poc).toBeCloseTo(0.1); // 10 → 10%
  });

  it("rounds percentages DOWN, so 99.6% never shows as 100%", () => {
    expect(formatPercent(unit("K6-101").poc)).toBe("99%");
    expect(formatPercent(0.62)).toBe("62%");
    expect(formatPercent(1)).toBe("100%");
    expect(formatPercent("57.9%")).toBe("57%");
  });

  it("writes dates as 07-May-2025", () => {
    expect(unit("K6-101").deliveryDate).toBe("2025-05-07");
    expect(formatIsoDay(unit("K6-101").deliveryDate!)).toBe("07-May-2025");
    expect(unit("K6-101").extra["Delivery Date"]).toBe("07-May-2025");
  });

  it("keeps a delivery that is not a date as text", () => {
    expect(unit("NB1-07").deliveryDate).toBeNull();
    expect(unit("NB1-07").deliveryText).toBe("Q4 2026");
  });

  it("marks Export = No as not this quarter; blank means included", () => {
    expect(unit("NB1-07").exportThisQuarter).toBe(false);
    expect(unit("K6-101").exportThisQuarter).toBe(true);
    expect(unit("MX-01").exportThisQuarter).toBe(true);
  });

  it("keeps every other column, formatted for templates", () => {
    expect(unit("K6-101").extra["Plot Area"]).toBe("250");
    expect(unit("K3-201").extra["Plot Area"]).toBe("180.5");
    expect(unit("K6-101").extra["POC %"]).toBe("99%");
  });

  it("guesses the period from the file name", () => {
    expect(result.periodGuess).toBe("Q3-2026");
    expect(periodFromFileName("units q4_2026 final.xlsx")).toBe("Q4-2026");
    expect(periodFromFileName("units.xlsx")).toBeNull();
  });

  it("warns when there is no Per Project sheet", () => {
    const file = makeXlsx([
      {
        name: "Per Unit",
        rows: [
          ["Project", "Unit"],
          ["Art Island", "AI-1"],
        ],
      },
    ]);
    const r = readUnitsWorkbook(file);
    expect(r.units).toHaveLength(1);
    expect(r.warnings.join(" ")).toMatch(/Per Project/);
  });

  it("warns when no sheet has a Unit column", () => {
    const file = makeXlsx([{ name: "Notes", rows: [["Hello"], ["World"]] }]);
    expect(readUnitsWorkbook(file).warnings.join(" ")).toMatch(/Unit/);
  });

  it("uses a project's first Per Project row when the sheet repeats it, and warns", () => {
    const file = makeXlsx([
      {
        name: "Per Unit",
        rows: [
          ["Project", "Unit"],
          ["North Bay", "NB1-1"],
        ],
      },
      {
        name: "Per Project",
        rows: [
          ["Project", "Header", "POC"],
          ["North Bay 1", "First", 0.5],
          ["Art Island", "Island", 0.2],
          ["NorthBay 1", "Second", 0.9],
        ],
      },
    ]);
    const r = readUnitsWorkbook(file);
    expect(r.figures.map((f) => f.header)).toEqual(["First", "Island"]);
    expect(r.warnings.join(" ")).toMatch(/more than once: NorthBay 1/);
  });
});
