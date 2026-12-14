"use client";

// The photo upload queue (M4): 3 at a time, each photo shrunk to the admin's
// size/quality, its camera date read, uploaded straight to the private
// "photos" bucket, then recorded for its unit(s). A photo already uploaded
// to this cycle (same name, size and date) is skipped, so choosing the same
// folder again continues where a stopped upload left off.
import { createClient } from "@/lib/supabase/client";
import { exifDate, fileDay } from "@/lib/photos/exif";
import { pool, resizeForUpload } from "@/lib/photos/browser";
import { photosUploaded, recordPhoto } from "../actions";

export type UploadItem = {
  file: File;
  /** path inside the chosen folder, e.g. "NB-064A-B/IMG_1.jpg" */
  sourcePath: string;
  unitIds: string[];
};

export type UploadSettings = { maxEdge: number; quality: number; keepOriginals: boolean };

export type UploadState = "waiting" | "uploading" | "done" | "skipped" | "failed";

export function sourceKey(item: { sourcePath: string; file: File }): string {
  return `${item.sourcePath}|${item.file.size}|${item.file.lastModified}`.slice(0, 700);
}

export const PHOTO_TYPES = /\.(jpe?g|png|webp)$/i;

async function uploadOne(
  item: UploadItem,
  cycleId: string,
  settings: UploadSettings,
): Promise<void> {
  const head = new Uint8Array(await item.file.slice(0, 196608).arrayBuffer());
  const taken = exifDate(head) ?? fileDay(item.file.lastModified);
  const resized = await resizeForUpload(item.file, settings);
  // always a JPEG: resizeForUpload re-encodes anything else
  const path = `${cycleId}/${crypto.randomUUID()}.jpg`;
  const supabase = createClient();
  const { error } = await supabase.storage.from("photos").upload(path, resized.blob, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) throw new Error("the upload failed");
  const saved = await recordPhoto({
    cycleId,
    storagePath: path,
    sourcePath: item.sourcePath.slice(0, 600),
    sourceKey: sourceKey(item),
    fileName: item.file.name.slice(0, 255),
    fileSize: resized.blob.size,
    width: resized.width,
    height: resized.height,
    takenAt: taken.toISOString(),
    unitIds: item.unitIds,
  });
  if (!saved.ok) {
    await supabase.storage.from("photos").remove([path]);
    throw new Error(saved.error);
  }
}

/**
 * Upload the items; `onItem` reports each one's state. Failed photos are
 * tried twice more before being reported, so a short network drop is not a
 * failure.
 */
export async function uploadPhotos(
  items: UploadItem[],
  cycleId: string,
  settings: UploadSettings,
  alreadyUploaded: Set<string>,
  onItem: (index: number, state: UploadState, error?: string) => void,
): Promise<{ done: number; failed: number; skipped: number }> {
  const counts = { done: 0, failed: 0, skipped: 0 };
  await pool(
    items.map((item, index) => ({ item, index })),
    3,
    async ({ item, index }) => {
      const key = sourceKey(item);
      if (alreadyUploaded.has(key)) {
        counts.skipped++;
        onItem(index, "skipped");
        return;
      }
      onItem(index, "uploading");
      let lastError = "";
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await uploadOne(item, cycleId, settings);
          alreadyUploaded.add(key);
          counts.done++;
          onItem(index, "done");
          return;
        } catch (err) {
          lastError = err instanceof Error ? err.message : "something went wrong";
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        }
      }
      counts.failed++;
      onItem(index, "failed", lastError);
    },
  );
  const unitIds = [...new Set(items.flatMap((i) => i.unitIds))];
  if (unitIds.length) await photosUploaded({ unitIds });
  return counts;
}
