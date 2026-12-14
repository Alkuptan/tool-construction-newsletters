"use client";

// Generating in the browser (free plan, DECISIONS 0004): for each unit, the
// template file and its photos are fetched with short-lived links, each
// photo is cropped to its frame, the merge engine fills the template, and
// the .pptx goes to the private "newsletters" bucket.
import { createClient } from "@/lib/supabase/client";
import { cropForFrame, pool } from "@/lib/photos/browser";
import { fillTemplate, nameKey, unzip, type Zip } from "@/lib/merge";
import {
  newslettersGenerated,
  prepareGeneration,
  recordNewsletter,
  type GenerationJob,
} from "../actions";
import { PPTX_MIME } from "../schema";

/** Print quality, as v1.0's default (300 dpi at the frame's size). */
const DPI = 300;

export type GenerateProgress = {
  total: number;
  done: number;
  failed: { unitCode: string; reason: string }[];
  skipped: { unitCode: string; reason: string }[];
};

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

async function generateOne(
  job: GenerationJob,
  templates: Map<string, Promise<Zip>>,
): Promise<void> {
  let tpl = templates.get(job.templateVersionId);
  if (!tpl) {
    tpl = fetchBytes(job.templateUrl).then((b) => unzip(b));
    templates.set(job.templateVersionId, tpl);
  }
  const images = new Map<number, Uint8Array>();
  for (const img of job.images) {
    const frame = job.frames.find((f) => f.n === img.n);
    if (!frame) continue;
    const photo = new Blob([(await fetchBytes(img.url)) as BlobPart]);
    const widthPx = (frame.widthEmu / 914400) * DPI || 1600;
    images.set(img.n, await cropForFrame(photo, frame.aspect || 4 / 3, widthPx));
  }
  const result = fillTemplate(await tpl, job.values, images, nameKey);

  const path = `${job.cycleId}/${job.unitId}/${crypto.randomUUID()}.pptx`;
  const supabase = createClient();
  const { error } = await supabase.storage
    .from("newsletters")
    .upload(path, new Blob([result.bytes as BlobPart], { type: PPTX_MIME }), {
      contentType: PPTX_MIME,
      upsert: false,
    });
  if (error) throw new Error("the upload failed");
  const saved = await recordNewsletter({
    unitId: job.unitId,
    templateVersionId: job.templateVersionId,
    storagePath: path,
    emptyFields: result.emptyFields,
    framesWithoutPhoto: result.framesWithoutPhoto,
  });
  if (!saved.ok) {
    await supabase.storage.from("newsletters").remove([path]);
    throw new Error(saved.error);
  }
}

/** Generate these units' newsletters, 2 at a time, reporting progress. */
export async function generateNewsletters(
  unitIds: string[],
  onProgress: (p: GenerateProgress) => void,
): Promise<GenerateProgress> {
  const progress: GenerateProgress = { total: unitIds.length, done: 0, failed: [], skipped: [] };
  const templates = new Map<string, Promise<Zip>>();
  // prepare in chunks: the photo links last 15 minutes
  for (let i = 0; i < unitIds.length; i += 40) {
    const prepared = await prepareGeneration({ unitIds: unitIds.slice(i, i + 40) });
    if (!prepared.ok) throw new Error(prepared.error);
    progress.skipped.push(...prepared.data.skipped);
    progress.done += prepared.data.skipped.length;
    onProgress({ ...progress });
    await pool(prepared.data.jobs, 2, async (job) => {
      try {
        await generateOne(job, templates);
      } catch (err) {
        progress.failed.push({
          unitCode: job.unitCode,
          reason: err instanceof Error ? err.message : "something went wrong",
        });
      }
      progress.done++;
      onProgress({ ...progress });
    });
  }
  await newslettersGenerated();
  return progress;
}
