// Small thumbnails drawn from photos still on the laptop: a camera original
// is shrunk to ~240 px once, a few at a time, and kept for the visit. Nothing
// is uploaded. Browser only.

const cache = new WeakMap<File, Promise<string>>();
const urls: string[] = [];
let running = 0;
const waiting: (() => void)[] = [];

async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await work();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

async function draw(file: File): Promise<string> {
  const bmp = await createImageBitmap(file, {
    imageOrientation: "from-image",
    resizeWidth: 240,
    resizeQuality: "medium",
  });
  try {
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.7 });
    const url = URL.createObjectURL(blob);
    urls.push(url);
    return url;
  } finally {
    bmp.close();
  }
}

/** A thumbnail URL for the photo (the same promise for the same file). */
export function thumbnail(file: File): Promise<string> {
  let p = cache.get(file);
  if (!p) {
    p = slot(() => draw(file));
    cache.set(file, p);
  }
  return p;
}

/** Free the thumbnails (a new folder was chosen). */
export function clearThumbnails(): void {
  for (const url of urls.splice(0)) URL.revokeObjectURL(url);
}
