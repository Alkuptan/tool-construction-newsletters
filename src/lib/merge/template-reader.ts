// The template check (M1): open a designer's .pptx, list the {{fields}} and
// the photo frames (pictures named "Image 1", "Image 2", … in PowerPoint's
// Selection Pane) and say, in plain words, what will not work. It only reads:
// the design file is never changed. Ported from Newsletter Studio v1.0
// `inspectTemplate` / `picFrame`. Pure TypeScript (DECISIONS 0004).
import { isKnownField } from "./fields";
import { nameKey } from "./text";
import { attributes, elements, texts } from "./xml";
import { naturalCompare, unzip, zipText, type Zip } from "./zip";

export type PhotoFrame = {
  /** N in "Image N" */
  n: number;
  /** 1-based slide number */
  slide: number;
  /** position and size in EMU (914400 per inch) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** width / height; 4:3 when the size is not written */
  aspect: number;
};

export type TemplateReport = {
  slides: number;
  /** every {{field}} found, as written, once each */
  fields: string[];
  frames: PhotoFrame[];
  /** fields the tool does not know: they would come out empty */
  unknownFields: string[];
  /** plain-English problems for the designer; empty when the template is fine */
  problems: string[];
};

const FIELD = /\{\{\s*([^{}]+?)\s*\}\}/g;
const FRAME_NAME = /^image\s*(\d+)$/i;

/** The slide parts of a presentation, in slide order (slide2 before slide10). */
export function slideNames(zip: Zip): string[] {
  return [...zip.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort(naturalCompare);
}

function shapeName(inner: string): string {
  const c = elements(inner, "p:cNvPr")[0];
  return c ? (attributes(c.open).name ?? "").trim() : "";
}

function frameOf(inner: string, slide: number): PhotoFrame | null {
  const m = FRAME_NAME.exec(shapeName(inner));
  if (!m) return null;
  const xfrm = elements(inner, "a:xfrm")[0];
  const off = xfrm ? elements(xfrm.inner, "a:off")[0] : undefined;
  const ext = xfrm ? elements(xfrm.inner, "a:ext")[0] : undefined;
  const o = off ? attributes(off.open) : {};
  const e = ext ? attributes(ext.open) : {};
  const width = Number(e.cx ?? 0) || 0;
  const height = Number(e.cy ?? 0) || 0;
  return {
    n: Number(m[1]),
    slide,
    x: Number(o.x ?? 0) || 0,
    y: Number(o.y ?? 0) || 0,
    width,
    height,
    aspect: width && height ? width / height : 4 / 3,
  };
}

/**
 * Check a template. `excelHeaders` are the column headers of the current
 * quarter's Excel: a field named after one of them is fine.
 */
export function readTemplate(
  file: ArrayBuffer | Uint8Array,
  excelHeaders: Iterable<string> = [],
): TemplateReport {
  const zip = unzip(file);
  const names = slideNames(zip);
  const headers = [...excelHeaders];
  const problems: string[] = [];
  const fields = new Map<string, string>();
  const frames: PhotoFrame[] = [];

  if (!zipText(zip, "ppt/presentation.xml")) {
    throw new Error("This is not a PowerPoint file (.pptx).");
  }
  if (names.length === 0) problems.push("The presentation has no slides.");

  names.forEach((name, index) => {
    const slide = index + 1;
    const xml = zipText(zip, name) ?? "";

    for (const p of elements(xml, "a:p")) {
      const text = texts(p.inner, "a:t").join("");
      if (!text.includes("{{") && !text.includes("}}")) continue;
      for (const m of text.matchAll(FIELD)) {
        const field = m[1]!;
        if (!fields.has(nameKey(field))) fields.set(nameKey(field), field);
      }
      const rest = text.replace(FIELD, "");
      if (rest.includes("{{") || rest.includes("}}")) {
        problems.push(
          `Slide ${slide}: “${text.trim().slice(0, 60)}” has a field with missing or extra braces. Write fields as {{Field Name}}.`,
        );
      }
    }

    for (const pic of elements(xml, "p:pic")) {
      const frame = frameOf(pic.inner, slide);
      if (frame) frames.push(frame);
    }
    for (const sp of elements(xml, "p:sp")) {
      const m = FRAME_NAME.exec(shapeName(sp.inner));
      if (m) {
        problems.push(
          `Slide ${slide}: “Image ${m[1]}” is a shape, not a picture, so no photo can go in it. Insert any picture there and name it Image ${m[1]}.`,
        );
      }
    }
  });

  frames.sort((a, b) => a.n - b.n || a.slide - b.slide);

  if (frames.length === 0 && names.length > 0) {
    problems.push(
      "No photo frames found. Name the pictures Image 1, Image 2, … in PowerPoint (Home → Arrange → Selection Pane).",
    );
  }
  const numbers = [...new Set(frames.map((f) => f.n))].sort((a, b) => a - b);
  for (const n of numbers) {
    const same = frames.filter((f) => f.n === n);
    if (same.length > 1) {
      problems.push(`Image ${n} appears ${same.length} times: each copy will show the same photo.`);
    }
  }
  const max = numbers.length ? numbers[numbers.length - 1]! : 0;
  const missing: number[] = [];
  for (let n = 1; n <= max; n++) if (!numbers.includes(n)) missing.push(n);
  if (missing.length) {
    problems.push(
      `There is no ${missing.map((n) => `Image ${n}`).join(", ")}: photo frames should be numbered from Image 1 without gaps.`,
    );
  }

  const unknownFields = [...fields.values()].filter((f) => !isKnownField(f, headers));
  for (const f of unknownFields) {
    problems.push(
      `{{${f}}} is not a field the tool knows, so it would come out empty. Check the spelling.`,
    );
  }

  return { slides: names.length, fields: [...fields.values()], frames, unknownFields, problems };
}
