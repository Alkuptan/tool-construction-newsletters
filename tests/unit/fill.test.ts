import { readFileSync } from "node:fs";
import path from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { fillTemplate, nameKey, readTemplate, replaceInParagraph } from "@/lib/merge";

const DIR = path.join(process.cwd(), "Kickoff pack/reference/Templates");
const load = (name: string) => new Uint8Array(readFileSync(path.join(DIR, name)));
const dec = new TextDecoder();
// smallest valid JPEG header bytes are enough: the merge never decodes them
const JPEG_A = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const JPEG_B = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6, 0xff, 0xd9]);

const values = {
  [nameKey("Date")]: "Q3-2026",
  [nameKey("Progress %")]: "62%",
  [nameKey("Top Description")]: "Finishing works <A & B>",
  [nameKey("Project")]: "Art Island",
  [nameKey("Unit Name")]: "AI-101",
  [nameKey("Photo date")]: "07-May-2026",
};

describe("replaceInParagraph", () => {
  const resolve = (f: string) => ({ Unit: "GV-63", Date: "Q3" })[f] ?? "";

  it("fills a field split across runs, keeping each run's formatting", () => {
    const p =
      '<a:p><a:r><a:rPr b="1"/><a:t>Unit {{Un</a:t></a:r><a:r><a:rPr i="1"/><a:t>it}} – {{Date}}</a:t></a:r></a:p>';
    const out = replaceInParagraph(p, resolve);
    expect(out).toBe(
      '<a:p><a:r><a:rPr b="1"/><a:t>Unit GV-63</a:t></a:r><a:r><a:rPr i="1"/><a:t> – Q3</a:t></a:r></a:p>'.replace(
        "<a:t> – Q3",
        '<a:t xml:space="preserve"> – Q3',
      ),
    );
  });

  it("escapes XML in values and leaves paragraphs without fields alone", () => {
    const p = "<a:p><a:r><a:t>{{X}}</a:t></a:r></a:p>";
    expect(replaceInParagraph(p, () => "A & <B>")).toContain("<a:t>A &amp; &lt;B&gt;</a:t>");
    const plain = "<a:p><a:r><a:t>Hello</a:t></a:r></a:p>";
    expect(replaceInParagraph(plain, resolve)).toBe(plain);
  });
});

describe("fillTemplate — on the reference templates", () => {
  const tpl = load("Default template.pptx");
  const images = new Map([
    [1, JPEG_A],
    [2, JPEG_B],
  ]);
  const result = fillTemplate(tpl, values, images, nameKey);
  const parts = unzipSync(result.bytes);
  const slide = dec.decode(parts["ppt/slides/slide1.xml"]);
  const rels = dec.decode(parts["ppt/slides/_rels/slide1.xml.rels"]);

  it("fills every field and leaves no {{…}} behind", () => {
    expect(slide).not.toMatch(/\{\{/);
    expect(slide).toContain("AI-101");
    expect(slide).toContain("Finishing works &lt;A &amp; B&gt;");
  });

  it("puts each photo in its frame and drops the placeholder pictures", () => {
    const media = Object.keys(parts).filter((n) => n.startsWith("ppt/media/"));
    expect(media.filter((n) => /nl_1_\d\.jpeg$/.test(n))).toHaveLength(2);
    expect(parts["ppt/media/nl_1_1.jpeg"]).toEqual(JPEG_A);
    expect(parts["ppt/media/nl_1_2.jpeg"]).toEqual(JPEG_B);
    expect(rels).toContain('Target="../media/nl_1_1.jpeg"');
    expect(slide).toContain('r:embed="rIdNL1"');
    expect(slide).toContain('r:embed="rIdNL2"');
    expect(dec.decode(parts["[Content_Types].xml"])).toMatch(/Extension="jpeg"/);
  });

  it("reports fields that came out empty and is still a readable template", () => {
    expect(result.framesWithoutPhoto).toEqual([]);
    // the output opens again with the same frames
    expect(readTemplate(result.bytes).frames.map((f) => f.n)).toEqual([1, 2]);
    const none = fillTemplate(tpl, {}, new Map(), nameKey);
    expect(none.emptyFields).toEqual(expect.arrayContaining(["Unit Name", "Date"]));
    expect(none.framesWithoutPhoto).toEqual([1, 2]);
  });

  it("copies everything else unchanged", () => {
    const before = unzipSync(tpl);
    for (const name of Object.keys(before)) {
      if (
        name.startsWith("ppt/slides/") ||
        name === "[Content_Types].xml" ||
        name.startsWith("ppt/media/")
      )
        continue;
      expect(parts[name], name).toEqual(before[name]);
    }
  });

  it("keeps the template's picture when a frame has no photo", () => {
    const one = unzipSync(fillTemplate(tpl, values, new Map([[1, JPEG_A]]), nameKey).bytes);
    const s = dec.decode(one["ppt/slides/slide1.xml"]);
    expect(s).toContain('r:embed="rIdNL1"');
    expect(Object.keys(one).some((n) => n.startsWith("ppt/media/") && !n.includes("nl_"))).toBe(
      true,
    );
  });

  it("works for a slide that had no relationships file", () => {
    const p = unzipSync(tpl);
    delete p["ppt/slides/_rels/slide1.xml.rels"];
    const out = unzipSync(fillTemplate(zipSync(p), values, images, nameKey).bytes);
    expect(dec.decode(out["ppt/slides/_rels/slide1.xml.rels"])).toContain("nl_1_1.jpeg");
    expect(strToU8("ok")).toBeTruthy();
  });
});
