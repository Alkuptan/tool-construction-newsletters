// Reading Office files (they are zip archives). Pure TypeScript: no browser or
// server APIs, so the same code runs in the browser today and on a server
// later (DECISIONS 0004). Ported from Newsletter Studio v1.0 `unzip`; the
// decompression is fflate's (pure JavaScript) instead of the browser's
// DecompressionStream, so it also runs in Node and in tests.
import { inflateSync } from "fflate";

export type ZipEntry = {
  name: string;
  /** 0 = stored, 8 = deflated */
  method: number;
  /** the compressed bytes, as they sit in the file */
  raw: Uint8Array;
  crc: number;
  size: number;
};

export type Zip = Map<string, ZipEntry>;

const decoder = new TextDecoder();

/** Read a zip's directory. Data stays compressed until asked for. */
export function unzip(input: ArrayBuffer | Uint8Array): Zip {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This is not an Office file (it could not be opened as a zip).");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out: Zip = new Map();
  for (let i = 0; i < count; i++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) {
      throw new Error("The file is damaged (its zip directory could not be read).");
    }
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true);
    const size = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const loff = dv.getUint32(p + 42, true);
    const name = decoder.decode(u8.subarray(p + 46, p + 46 + nlen));
    const start = loff + 30 + dv.getUint16(loff + 26, true) + dv.getUint16(loff + 28, true);
    if (!name.endsWith("/")) {
      out.set(name, { name, method, raw: u8.subarray(start, start + csize), crc, size });
    }
    p += 46 + nlen + elen + clen;
  }
  return out;
}

export function entryBytes(entry: ZipEntry): Uint8Array {
  if (entry.method === 0) return entry.raw;
  if (entry.method === 8) return inflateSync(entry.raw, { out: new Uint8Array(entry.size) });
  throw new Error(`Unsupported zip compression method ${entry.method}.`);
}

export function entryText(entry: ZipEntry): string {
  return decoder.decode(entryBytes(entry));
}

/** The text of a file in the zip, or null when it is not there. */
export function zipText(zip: Zip, name: string): string | null {
  const entry = zip.get(name);
  return entry ? entryText(entry) : null;
}

/** Natural sort: slide2 before slide10. */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}
