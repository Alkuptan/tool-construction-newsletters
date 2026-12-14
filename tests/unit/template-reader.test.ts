import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readTemplate } from "@/lib/merge";

const DIR = path.join(process.cwd(), "Kickoff pack/reference/Templates");
const files = readdirSync(DIR).filter((f) => f.endsWith(".pptx"));

function load(name: string): Uint8Array {
  return new Uint8Array(readFileSync(path.join(DIR, name)));
}

/** A copy of a reference template with slide 1's XML changed. */
function withSlide(name: string, change: (xml: string) => string): Uint8Array {
  const parts = unzipSync(load(name));
  const slide = new TextDecoder().decode(parts["ppt/slides/slide1.xml"]);
  parts["ppt/slides/slide1.xml"] = strToU8(change(slide));
  return zipSync(parts);
}

describe("template reader — the 15 reference templates", () => {
  it("finds all 15", () => {
    expect(files).toHaveLength(15);
  });

  it.each(files)("%s: two photo frames, known fields only, no problems", (file) => {
    const report = readTemplate(load(file));
    expect(report.slides).toBe(1);
    expect(report.frames.map((f) => f.n)).toEqual([1, 2]);
    expect(report.fields).toEqual(
      expect.arrayContaining(["Date", "Progress %", "Top Description"]),
    );
    expect(report.unknownFields).toEqual([]);
    expect(report.problems).toEqual([]);
  });

  it("Default template uses {{Project}} and {{Unit Name}}", () => {
    const report = readTemplate(load("Default template.pptx"));
    expect(report.fields).toEqual(expect.arrayContaining(["Project", "Unit Name", "Photo date"]));
  });

  it("Kamaran has the project header field", () => {
    expect(readTemplate(load("Kamaran template.pptx")).fields).toContain("Project Header");
  });

  it("frames carry their size, so photos can be cropped to the frame's shape", () => {
    const [one] = readTemplate(load("Kamaran template.pptx")).frames;
    expect(one!.width).toBeGreaterThan(0);
    expect(one!.height).toBeGreaterThan(0);
    expect(one!.aspect).toBeCloseTo(one!.width / one!.height);
  });
});

describe("template reader — mistakes a designer can make", () => {
  it("flags an unknown {{Feild}} and still reads the rest", () => {
    const file = withSlide("Default template.pptx", (xml) => xml.replace("{{Date}}", "{{Feild}}"));
    const report = readTemplate(file);
    expect(report.unknownFields).toEqual(["Feild"]);
    expect(report.problems.some((p) => p.includes("{{Feild}}"))).toBe(true);
    expect(report.frames).toHaveLength(2);
  });

  it("accepts a field named after a column of the quarter's Excel", () => {
    const file = withSlide("Default template.pptx", (xml) =>
      xml.replace("{{Date}}", "{{Plot Area}}"),
    );
    expect(readTemplate(file, ["Plot Area"]).unknownFields).toEqual([]);
    expect(readTemplate(file).unknownFields).toEqual(["Plot Area"]);
  });

  it("reads a field PowerPoint split across several runs", () => {
    const file = withSlide("Default template.pptx", (xml) =>
      xml.replace("{{Date}}", '{{Da</a:t></a:r><a:r><a:rPr lang="en-US"/><a:t>te}}'),
    );
    const report = readTemplate(file);
    expect(report.fields).toContain("Date");
    expect(report.problems).toEqual([]);
  });

  it("says when a frame is missing (gap in the numbering)", () => {
    const file = withSlide("Default template.pptx", (xml) =>
      xml.replace(/name="Image 1"/, 'name="Image 3"'),
    );
    const report = readTemplate(file);
    expect(report.frames.map((f) => f.n)).toEqual([2, 3]);
    expect(report.problems.some((p) => p.includes("no Image 1"))).toBe(true);
  });

  it("says when there are no photo frames at all", () => {
    const file = withSlide("Default template.pptx", (xml) =>
      xml.replace(/name="Image (\d)"/g, 'name="Picture $1"'),
    );
    const report = readTemplate(file);
    expect(report.frames).toEqual([]);
    expect(report.problems.some((p) => p.startsWith("No photo frames"))).toBe(true);
  });

  it("flags braces that are not closed", () => {
    const file = withSlide("Default template.pptx", (xml) => xml.replace("{{Date}}", "{{Date}"));
    expect(readTemplate(file).problems.some((p) => p.includes("braces"))).toBe(true);
  });

  it("refuses a file that is not a PowerPoint", () => {
    expect(() => readTemplate(strToU8("hello"))).toThrow(/not an Office file/);
  });
});
