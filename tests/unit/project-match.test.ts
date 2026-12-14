import { describe, expect, it } from "vitest";
import { isValidPattern, matchProject, matchProjectByName } from "@/lib/import/project-match";

const projects = [
  { id: "k5", name: "Kamaran K5", unitPattern: "^K[1-5]-", aliases: ["Kamaran 5", "Kamaran"] },
  { id: "k6", name: "Kamaran K6", unitPattern: "^K6-", aliases: ["Kamaran 6"] },
  { id: "nb1", name: "North Bay 1", unitPattern: null, aliases: ["NorthBay 1", "North Bay"] },
  { id: "nb2", name: "North Bay 2", unitPattern: null, aliases: ["NorthBay 2"] },
];

describe("project matching", () => {
  it("matches the name or an alias, ignoring case, spaces and punctuation", () => {
    expect(matchProject(projects, "north bay 2", "X-1")).toBe("nb2");
    expect(matchProject(projects, "NORTHBAY-1", "X-1")).toBe("nb1");
    expect(matchProject(projects, "Kamaran 5", "K2-10")).toBe("k5");
  });

  it("lets the unit-code pattern send K6 units to Kamaran K6", () => {
    expect(matchProject(projects, "Kamaran", "K3-201")).toBe("k5");
    expect(matchProject(projects, "Kamaran", "K6-101")).toBe("k6");
    expect(matchProject(projects, "", "K6-7")).toBe("k6");
  });

  it("returns null when nothing matches", () => {
    expect(matchProject(projects, "Mystery Project", "MX-01")).toBeNull();
  });

  it("matches Per Project rows by name or alias only", () => {
    expect(matchProjectByName(projects, "North Bay")).toBe("nb1");
    expect(matchProjectByName(projects, "")).toBeNull();
  });

  it("checks patterns", () => {
    expect(isValidPattern("^K6-")).toBe(true);
    expect(isValidPattern("^K[6-")).toBe(false);
  });
});
