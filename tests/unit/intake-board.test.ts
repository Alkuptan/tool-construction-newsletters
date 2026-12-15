import { describe, expect, it } from "vitest";
import { foldersByUnit, framePlan, photosByUnit } from "@/lib/import/intake-board";
import { matchFolders } from "@/lib/import/photo-match";

const units = [
  { id: "a", unit_code: "NB-064A", project: "New Bay" },
  { id: "b", unit_code: "NB-064B", project: "New Bay" },
  { id: "g", unit_code: "GV-63", project: "Gouna Views" },
];
const f = (path: string) => ({ path });

describe("photos board", () => {
  const folders = matchFolders(units, [
    f("Q3/NB-064A-B/2.jpg"),
    f("Q3/NB-064A-B/1.jpg"),
    f("Q3/flat/GV-63_1.jpg"),
    f("Q3/flat/mystery.jpg"),
  ]);

  it("lists each unit's photos, shared folders for both, in path order", () => {
    const by = photosByUnit(folders);
    expect(by.get("a")!.map((p) => p.file.path)).toEqual([
      "Q3/NB-064A-B/1.jpg",
      "Q3/NB-064A-B/2.jpg",
    ]);
    expect(by.get("b")!.length).toBe(2);
    expect(by.get("g")!.map((p) => [p.file.path, p.byFolder])).toEqual([
      ["Q3/flat/GV-63_1.jpg", false],
    ]);
  });

  it("lists the folders given to a unit as a whole", () => {
    const by = foldersByUnit(folders);
    expect(by.get("a")).toEqual(["Q3/NB-064A-B"]);
    expect(by.get("g")).toBeUndefined();
  });

  it("a folder taken off its unit by hand goes to no unit", () => {
    const m = matchFolders(units, [f("Q3/GV-63/1.jpg")], { "Q3/GV-63": [] });
    expect(m[0]!.unitIds).toEqual([]);
    expect(m[0]!.looseFiles.length).toBe(1);
    // and undo (no entry) goes back to the name's match
    expect(matchFolders(units, [f("Q3/GV-63/1.jpg")])[0]!.unitIds).toEqual(["g"]);
  });
});

describe("frame plan", () => {
  it("fills the empty frames in order, the rest are spares", () => {
    expect(framePlan({ frames: [1, 2], filled: [], photoCount: 0 }, 3)).toEqual([1, 2, null]);
    expect(framePlan({ frames: [1, 2, 3], filled: [2], photoCount: 1 }, 2)).toEqual([1, 3]);
  });
  it("is unknown when the unit has photos in no frame", () => {
    expect(framePlan({ frames: [1, 2], filled: [], photoCount: 1 }, 2)).toEqual([null, null]);
  });
});
