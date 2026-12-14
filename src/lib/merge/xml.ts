// Just enough XML reading for PowerPoint and Excel parts, without a DOM.
// Office writes machine-generated XML (no comments in content, no CDATA in
// the parts read here), so matching tags by pattern is reliable for the few
// elements this tool needs. Pure TypeScript (DECISIONS 0004).

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** Turn `&amp;`, `&#38;`, `&#x26;` … back into characters. */
export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1] === "x" || code[1] === "X"
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Escape text for putting back inside an XML element or attribute. */
export function encodeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The attributes of one opening tag, e.g. `<p:cNvPr id="4" name="Image 1">`. */
export function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    out[m[1]!] = decodeXml(m[2] ?? m[3] ?? "");
  }
  return out;
}

function escapeName(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Every element called `name` (e.g. "a:p"), with its opening tag and inner XML.
 * Self-closing elements come back with an empty inner. Elements of this name
 * must not nest inside each other (true for every element used here).
 */
export function elements(
  xml: string,
  name: string,
): { open: string; inner: string; whole: string }[] {
  const n = escapeName(name);
  const re = new RegExp(`<${n}(?=[\\s/>])[^>]*?(?:/>|>([\\s\\S]*?)</${n}>)`, "g");
  const out: { open: string; inner: string; whole: string }[] = [];
  for (const m of xml.matchAll(re)) {
    const whole = m[0];
    const end = whole.indexOf(">");
    out.push({ open: whole.slice(0, end + 1), inner: m[1] ?? "", whole });
  }
  return out;
}

/** The text of every `<tag>` inside `xml`, decoded, in order. */
export function texts(xml: string, name: string): string[] {
  return elements(xml, name).map((e) => decodeXml(e.inner));
}
