// Photo work that needs a browser (canvas): shrinking a photo before upload
// and cropping it to a template frame. EXIF rotation is applied, so the
// stored photo is the right way up.

export type Resized = { blob: Blob; width: number; height: number };

/**
 * Keep up to `maxEdge` pixels on the long edge at JPEG `quality` (admin
 * settings). With `keepOriginals`, a JPEG is uploaded unchanged.
 */
export async function resizeForUpload(
  file: Blob,
  opts: { maxEdge: number; quality: number; keepOriginals: boolean },
): Promise<Resized> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = bmp;
    const isJpeg = file.type === "image/jpeg";
    if (isJpeg && (opts.keepOriginals || Math.max(width, height) <= opts.maxEdge)) {
      // Already small enough. (Rotation is in the EXIF; PowerPoint and the
      // crop below both honour it.)
      return { blob: file, width, height };
    }
    const scale = Math.min(1, opts.maxEdge / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const g = canvas.getContext("2d")!;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, w, h);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: opts.quality });
    return { blob, width: w, height: h };
  } finally {
    bmp.close();
  }
}

/**
 * Centre-crop a photo to a frame's shape (width / height) at up to
 * `targetWidth` pixels — v1.0 `renderPhoto`. Returns JPEG bytes.
 */
export async function cropForFrame(
  photo: Blob,
  aspect: number,
  targetWidth: number,
  quality = 0.86,
): Promise<Uint8Array> {
  const bmp = await createImageBitmap(photo, { imageOrientation: "from-image" });
  try {
    const iw = bmp.width;
    const ih = bmp.height;
    let sw = iw;
    let sh = iw / aspect;
    if (sh > ih) {
      sh = ih;
      sw = ih * aspect;
    }
    const sx = (iw - sw) / 2;
    const sy = (ih - sh) / 2;
    const tw = Math.max(1, Math.min(Math.round(targetWidth), Math.round(sw)));
    const th = Math.max(1, Math.round(tw / aspect));
    const canvas = new OffscreenCanvas(tw, th);
    const g = canvas.getContext("2d")!;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, sx, sy, sw, sh, 0, 0, tw, th);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bmp.close();
  }
}

/** Run `work` over `items`, `limit` at a time. */
export async function pool<T>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++]!;
      await work(item);
    }
  });
  await Promise.all(runners);
}

/** Save bytes as a download. */
export function saveFile(data: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
