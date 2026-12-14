// The camera date of a JPEG (EXIF DateTimeOriginal, else DateTimeDigitized,
// else DateTime) — Newsletter Studio v1.0 `exifDate`/`tiffDate`. Pure: works
// on the file's first bytes, in the browser or in tests.

/** The camera day as a UTC midnight Date, or null when the photo has none. */
export function exifDate(bytes: Uint8Array): Date | null {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint16(0) !== 0xffd8) return null;
    let o = 2;
    while (o + 4 < dv.byteLength) {
      const marker = dv.getUint16(o);
      const len = dv.getUint16(o + 2);
      if ((marker & 0xff00) !== 0xff00) break;
      if (marker === 0xffe1 && dv.getUint32(o + 4) === 0x45786966) return tiffDate(dv, o + 10);
      if (marker === 0xffda) break;
      o += 2 + len;
    }
  } catch {
    // unreadable EXIF: no date
  }
  return null;
}

function tiffDate(dv: DataView, t: number): Date | null {
  const le = dv.getUint16(t) === 0x4949;
  const g16 = (i: number) => dv.getUint16(i, le);
  const g32 = (i: number) => dv.getUint32(i, le);
  type Tag = { count: number; at: number };
  const ifd = (off: number) => {
    const n = g16(t + off);
    const tags: Record<number, Tag> = {};
    for (let i = 0; i < n; i++) {
      const e = t + off + 2 + i * 12;
      tags[g16(e)] = { count: g32(e + 4), at: e + 8 };
    }
    return tags;
  };
  const str = (tag: Tag | undefined) => {
    if (!tag) return null;
    const off = tag.count > 4 ? t + g32(tag.at) : tag.at;
    let s = "";
    for (let i = 0; i < tag.count - 1; i++) s += String.fromCharCode(dv.getUint8(off + i));
    return s;
  };
  const i0 = ifd(g32(t + 4));
  let s: string | null = null;
  if (i0[0x8769]) {
    const ex = ifd(g32(i0[0x8769].at));
    s = str(ex[0x9003]) || str(ex[0x9004]);
  }
  s = s || str(i0[0x0132]);
  const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(s || "");
  return m && +m[1]! > 1990 ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)) : null;
}

/** A file's own date (last modified) as the same kind of UTC-midnight day. */
export function fileDay(lastModified: number): Date {
  const d = new Date(lastModified);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
