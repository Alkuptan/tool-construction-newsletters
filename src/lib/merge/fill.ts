// Filling a template for one unit (M2): the v1.0 merge engine
// (`replaceInParagraph`, `buildPptx`, `dropUnusedMedia`) without a DOM, so it
// runs in the browser today and on a server later (DECISIONS 0004).
//
// Only two things change in the designer's file: the text of {{fields}} and
// the picture inside each "Image N" frame. Fonts, colours, positions, slides,
// animations — everything else — is copied byte for byte.
import { zipSync, type Zippable } from "fflate";
import { attributes, decodeXml, elements, encodeXml } from "./xml";
import { entryBytes, entryText, unzip, type Zip } from "./zip";
import { slideNames } from "./template-reader";

const FIELD = /\{\{\s*([^{}]+?)\s*\}\}/g;
const FRAME_NAME = /^image\s*(\d+)$/i;
const REL_IMAGE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";
const encoder = new TextEncoder();

/**
 * Replace {{fields}} in one paragraph (`<a:p>…</a:p>` XML), even when
 * PowerPoint split a field across several runs. The value goes into the run
 * where the field starts; the run's formatting is kept.
 */
export function replaceInParagraph(
  paragraphXml: string,
  resolve: (field: string) => string,
): string {
  const runs = [...paragraphXml.matchAll(/(<a:t(?:\s[^>]*)?>)([\s\S]*?)(<\/a:t>)/g)];
  if (!runs.length) return paragraphXml;
  const texts = runs.map((m) => decodeXml(m[2]!));
  const full = texts.join("");
  if (!full.includes("{{")) return paragraphXml;

  const starts: number[] = [];
  let acc = 0;
  for (const t of texts) {
    starts.push(acc);
    acc += t.length;
  }
  const lens = texts.map((t) => t.length);
  const matches = [...full.matchAll(FIELD)].reverse();
  for (const m of matches) {
    const s = m.index!;
    const e = s + m[0].length;
    const value = resolve(m[1]!);
    for (let r = runs.length - 1; r >= 0; r--) {
      const rs = starts[r]!;
      const re = rs + lens[r]!;
      if (re <= s || rs >= e) continue;
      const a = Math.max(s, rs) - rs;
      const b = Math.min(e, re) - rs;
      texts[r] = texts[r]!.slice(0, a) + (rs <= s ? value : "") + texts[r]!.slice(b);
    }
  }

  // Rebuild the paragraph with the new run texts, back to front so earlier
  // offsets stay valid.
  let out = paragraphXml;
  for (let r = runs.length - 1; r >= 0; r--) {
    const m = runs[r]!;
    if (decodeXml(m[2]!) === texts[r]) continue;
    // a run that now starts or ends with a space needs xml:space="preserve"
    let open = m[1]!;
    if (!/xml:space=/.test(open) && /^\s|\s$/.test(texts[r]!)) {
      open = open.replace(/^<a:t/, '<a:t xml:space="preserve"');
    }
    const replacement = `${open}${encodeXml(texts[r]!)}${m[3]}`;
    out = out.slice(0, m.index!) + replacement + out.slice(m.index! + m[0].length);
  }
  return out;
}

/** Every {{field}} of a slide, filled. */
function fillText(slideXml: string, resolve: (field: string) => string): string {
  return slideXml.replace(/<a:p(?=[\s>])[^>]*>[\s\S]*?<\/a:p>/g, (p) =>
    replaceInParagraph(p, resolve),
  );
}

export type FillResult = {
  bytes: Uint8Array;
  /** fields the template has that no value was given for (they came out empty) */
  emptyFields: string[];
  /** frame numbers that kept the template's own picture (no photo given) */
  framesWithoutPhoto: number[];
};

/**
 * Make one unit's newsletter from a template.
 * - `values`: field values keyed by `nameKey(field)` (see values.ts).
 * - `images`: Image N → the JPEG to put in that frame, already cropped to the
 *   frame's shape (the browser does that; see src/lib/photos).
 */
export function fillTemplate(
  template: ArrayBuffer | Uint8Array | Zip,
  values: Record<string, string>,
  images: Map<number, Uint8Array>,
  keyOf: (field: string) => string,
): FillResult {
  const zip = template instanceof Map ? template : unzip(template);
  const out = new Map<string, { data: Uint8Array; store?: boolean } | "copy">();
  for (const name of zip.keys()) out.set(name, "copy");

  const empty = new Set<string>();
  const without = new Set<number>();
  const resolve = (field: string) => {
    const k = keyOf(field);
    if (k in values) return values[k]!;
    empty.add(field);
    return "";
  };

  let mediaN = 0;
  for (const slideName of slideNames(zip)) {
    let xml = fillText(entryText(zip.get(slideName)!), resolve);
    const relsName = slideName.replace(/slides\/(slide\d+\.xml)$/, "slides/_rels/$1.rels");
    let rels: string | null = null;
    const slideNo = /slide(\d+)\.xml$/.exec(slideName)![1];

    xml = xml.replace(/<p:pic(?=[\s>])[^>]*>[\s\S]*?<\/p:pic>/g, (pic) => {
      const c = elements(pic, "p:cNvPr")[0];
      const m = FRAME_NAME.exec((c ? (attributes(c.open).name ?? "") : "").trim());
      if (!m) return pic;
      const n = Number(m[1]);
      const jpeg = images.get(n);
      if (!jpeg) {
        without.add(n);
        return pic;
      }
      if (rels === null) rels = zip.get(relsName) ? entryText(zip.get(relsName)!) : emptyRels();
      mediaN++;
      // named by frame: Image 2 on slide 1 → nl_1_2.jpeg (as v1.0)
      const media = `nl_${slideNo}_${n}.jpeg`;
      const rid = `rIdNL${n}`;
      if (rels.includes(`Id="${rid}"`)) return pic; // the same frame twice on one slide
      rels = rels.replace(
        /<\/Relationships>\s*$/,
        `<Relationship Id="${rid}" Type="${REL_IMAGE}" Target="../media/${media}"/></Relationships>`,
      );
      out.set(`ppt/media/${media}`, { data: jpeg, store: true });
      // Keep the <a:blip> (and its own settings) but point it at the photo;
      // the photo fills the frame exactly (it was cropped to its shape).
      return pic.replace(/<p:blipFill(?=[\s>])[^>]*>[\s\S]*?<\/p:blipFill>/, (bf) => {
        const open = /^<p:blipFill[^>]*>/.exec(bf)![0];
        const blip = /<a:blip(?=[\s/>])[^>]*?(?:\/>|>[\s\S]*?<\/a:blip>)/.exec(bf);
        const blipXml = blip
          ? blip[0].replace(/r:embed="[^"]*"/, `r:embed="${rid}"`)
          : `<a:blip r:embed="${rid}"/>`;
        const withEmbed = /r:embed=/.test(blipXml)
          ? blipXml
          : blipXml.replace(/^<a:blip/, `<a:blip r:embed="${rid}"`);
        return `${open}${withEmbed}<a:srcRect/><a:stretch><a:fillRect/></a:stretch></p:blipFill>`;
      });
    });

    out.set(slideName, { data: encoder.encode(xml) });
    if (rels !== null) {
      // drop image relationships nobody references any more (the grey placeholders)
      const relsXml = (rels as string).replace(/<Relationship\b[^>]*\/>/g, (r) => {
        const a = attributes(r);
        if (a.Type === REL_IMAGE && a.Id && !xml.includes(`"${a.Id}"`)) return "";
        return r;
      });
      out.set(relsName, { data: encoder.encode(relsXml) });
    }
  }

  if (mediaN) {
    let ct = entryText(zip.get("[Content_Types].xml")!);
    if (!/<Default\b[^>]*Extension="jpeg"/i.test(ct)) {
      ct = ct.replace(/(<Types\b[^>]*>)/, `$1<Default Extension="jpeg" ContentType="image/jpeg"/>`);
    }
    out.set("[Content_Types].xml", { data: encoder.encode(ct) });
    dropUnusedMedia(zip, out);
  }

  const files: Zippable = {};
  for (const [name, e] of out) {
    if (e === "copy") {
      const entry = zip.get(name)!;
      files[name] = [entryBytes(entry), { level: entry.method === 0 ? 0 : 6 }];
    } else {
      files[name] = [e.data, { level: e.store ? 0 : 6 }];
    }
  }
  return {
    bytes: zipSync(files),
    emptyFields: [...empty],
    framesWithoutPhoto: [...without].sort((a, b) => a - b),
  };
}

function emptyRels(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
}

/** Remove media files that no relationship points at any more. */
function dropUnusedMedia(
  zip: Zip,
  out: Map<string, { data: Uint8Array; store?: boolean } | "copy">,
): void {
  const used = new Set<string>();
  const decoder = new TextDecoder();
  for (const [name, e] of out) {
    if (!name.endsWith(".rels")) continue;
    const src = name.replace(/_rels\/[^/]+\.rels$/, "");
    const xml = e === "copy" ? entryText(zip.get(name)!) : decoder.decode(e.data);
    for (const r of elements(xml, "Relationship")) {
      const a = attributes(r.open);
      if (a.TargetMode === "External" || !a.Target) continue;
      const parts = a.Target.startsWith("/")
        ? a.Target.slice(1).split("/")
        : (src + a.Target).split("/");
      const resolved: string[] = [];
      for (const p of parts) {
        if (p === "..") resolved.pop();
        else if (p && p !== ".") resolved.push(p);
      }
      used.add(resolved.join("/"));
    }
  }
  for (const name of [...out.keys()]) {
    if (name.startsWith("ppt/media/") && !used.has(name)) out.delete(name);
  }
}
