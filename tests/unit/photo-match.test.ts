import { describe, expect, it } from "vitest";
import {
  checkLists,
  checkListsCsv,
  matchFolders,
  photoStem,
  resolveUnitCodes,
} from "@/lib/import/photo-match";

const units = [
  { id: "a", unit_code: "NB-064A", project: "New Bay" },
  { id: "b", unit_code: "NB-064B", project: "New Bay" },
  { id: "g", unit_code: "GV-63", project: "Gouna Views" },
  { id: "x", unit_code: "AI 101", project: "Art Island" },
  { id: "z", unit_code: "K6-12", project: "Kamaran" },
];
const f = (path: string) => ({ path });

describe("photo matching", () => {
  it("matches a folder by unit, loosely, at any depth", () => {
    const m = matchFolders(units, [f("Q3/GV63/1.jpg"), f("Q3/AI.101/x.jpg")]);
    expect(m.map((g) => [g.dir, g.unitIds])).toEqual([
      ["Q3/AI.101", ["x"]],
      ["Q3/GV63", ["g"]],
    ]);
  });

  it.each(["NB-064A-B", "NB-064A&B", "NB-064 A,B", "nb_064a-b"])(
    "%s is both NB-064A and NB-064B",
    (name) => {
      const [g] = matchFolders(units, [f(`${name}/1.jpg`)]);
      expect(g!.unitIds).toEqual(["a", "b"]);
    },
  );

  it("matches photos by their own name in a flat folder", () => {
    const [g] = matchFolders(units, [
      f("all/GV-63_1.jpg"),
      f("all/GV-63 (2).jpg"),
      f("all/NB-064A-B.jpg"),
      f("all/ZZ-1.jpg"),
    ]);
    expect(g!.unitIds).toEqual([]);
    expect([...g!.byFile.values()]).toEqual([["g"], ["g"], ["a", "b"], []]);
    expect(g!.looseFiles.map((x) => x.path)).toEqual(["all/ZZ-1.jpg"]);
  });

  it("uses a folder chosen by hand", () => {
    const [g] = matchFolders(units, [f("odd/1.jpg")], { odd: "z" });
    expect(g!.unitIds).toEqual(["z"]);
  });

  it("gives a folder to several units chosen by hand, replacing its own match", () => {
    const [g] = matchFolders(units, [f("GV63/1.jpg")], { GV63: ["z", "x", "z", "nope"] });
    expect(g!.unitIds).toEqual(["z", "x"]);
    expect(g!.byFile.get(g!.files[0]!)).toEqual(["z", "x"]);
    // an empty choice falls back to the folder's name
    const [h] = matchFolders(units, [f("GV63/1.jpg")], { GV63: [] });
    expect(h!.unitIds).toEqual(["g"]);
  });

  it("photoStem strips extension and counters", () => {
    expect(photoStem("a/GV-63_12.jpeg")).toBe("GV-63");
    expect(photoStem("GV-63 (2).JPG")).toBe("GV-63");
  });
});

describe("units check", () => {
  const m = matchFolders(units, [
    f("NB-064A-B/1.jpg"),
    f("Mystery/1.jpg"),
    f("Mystery/2.jpg"),
    f("flat/GV-63_1.jpg"),
    f("flat/QQ-9_1.jpg"),
  ]);
  const lists = checkLists(units, m, new Set(["z"]));
  it("names Excel units without photos (earlier uploads count)", () => {
    expect(lists.noPhotos.map((u) => u.unit_code)).toEqual(["AI 101"]);
  });
  it("names folders and photos that match no unit", () => {
    expect(lists.notInExcel).toEqual([
      { name: "QQ-9", photos: 1, where: "flat" },
      { name: "Mystery", photos: 2, where: "Mystery" },
    ]);
  });
  it("downloads as a CSV with a BOM", () => {
    const csv = checkListsCsv(lists);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"In the photos, not in the Excel","Mystery","","2","Mystery"');
    expect(csv).toContain('"In the Excel, no photos","AI 101","Art Island","0",""');
  });
});

describe("unit codes typed by hand", () => {
  it("matches loosely, expands shared names and lists the unknown ones", () => {
    expect(resolveUnitCodes("GV63, NB-064A-B; nope\n ai101", units)).toEqual({
      unitIds: ["g", "a", "b", "x"],
      unknown: ["nope"],
    });
    expect(resolveUnitCodes("NB-064 A,B", units).unitIds).toEqual(["a", "b"]);
    expect(resolveUnitCodes("  ", units)).toEqual({ unitIds: [], unknown: [] });
  });
});
