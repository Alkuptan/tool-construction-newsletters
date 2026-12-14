"use server";

// Photos and newsletters (M2, M4). The browser resizes and uploads photos
// straight to the private "photos" bucket and generates each newsletter
// (src/lib/merge) into the "newsletters" bucket; these actions record them,
// set Image 1 / 2 / … slots, and hand out short-lived links.
// Admin and client relations write; admin, client relations and viewers read.

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import {
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  ValidationError,
  fromError,
  toResult,
  type Result,
} from "@/lib/errors";
import { log } from "@/lib/log";
import { naturalCompare } from "@/lib/merge/zip";
import type { PhotoFrame, TemplateReport } from "@/lib/merge";
import { canSeeCycleData } from "@/features/cycles/permissions";
import { canReopen, canWorkCycle } from "./permissions";
import { loadBoard, newsletterFileName } from "./board";
import { buildDraft } from "@/lib/newsletter/draft";
import { resolveUnitCodes } from "@/lib/import/photo-match";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import {
  approveSchema,
  markSentSchema,
  recordConvertedSchema,
  recordNewsletterSchema,
  reopenSchema,
  recordPhotoSchema,
  setSlotSchema,
  unitIdsSchema,
  unlinkPhotoSchema,
  linkPhotoSchema,
} from "./schema";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function rateLimit(supabase: Supabase, scope: string, max: number): Promise<void> {
  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_scope: scope,
    p_max: max,
    p_window_seconds: 300,
  });
  if (error) throw error;
  if (!allowed) throw new RateLimitedError();
}

function parse<T>(
  schema: {
    safeParse: (
      v: unknown,
    ) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } };
  },
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
  }
  return parsed.data;
}

async function openCycle(supabase: Supabase): Promise<{ id: string; periodLabel: string }> {
  const { data, error } = await supabase
    .from("cycles")
    .select("id, period_label")
    .eq("state", "open")
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw new ValidationError(
      null,
      "No cycle is open. Photos and newsletters belong to the open cycle.",
    );
  return { id: data.id, periodLabel: data.period_label };
}

function revalidateUnits(unitIds: string[] = []) {
  revalidatePath("/units");
  revalidatePath("/");
  for (const id of unitIds.slice(0, 20)) revalidatePath(`/units/${id}`);
}

/**
 * Fill each unit's empty photo frames with its unused photos, in name order
 * (v1.0: Image 1 = first photo, Image 2 = second). A frame someone chose by
 * hand is never changed.
 */
async function fillEmptySlots(supabase: Supabase, unitIds: string[]): Promise<void> {
  const { data: units, error } = await supabase
    .from("cycle_units")
    .select("id, project:projects(template_id)")
    .in("id", unitIds);
  if (error) throw error;
  const { data: templates, error: tError } = await supabase
    .from("templates")
    .select("id, is_default, active:template_versions!templates_active_version_fkey(report)");
  if (tError) throw tError;
  const framesOf = new Map<string, number[]>();
  let defaultFrames: number[] = [1, 2];
  for (const t of templates) {
    const report = ((t.active as { report: unknown } | null)?.report ??
      {}) as Partial<TemplateReport>;
    const ns = [...new Set((report.frames ?? []).map((f: PhotoFrame) => f.n))].sort(
      (a, b) => a - b,
    );
    framesOf.set(t.id, ns);
    if (t.is_default) defaultFrames = ns;
  }
  const { data: links, error: lError } = await supabase
    .from("unit_photos")
    .select("id, cycle_unit_id, slot, photo:photos!inner(source_path)")
    .in("cycle_unit_id", unitIds);
  if (lError) throw lError;

  for (const u of units) {
    const tid = (u.project as { template_id: string | null } | null)?.template_id;
    const frames = tid ? (framesOf.get(tid) ?? []) : defaultFrames;
    const mine = links.filter((l) => l.cycle_unit_id === u.id);
    const taken = new Set(mine.map((l) => l.slot).filter((s): s is number => s !== null));
    const free = mine
      .filter((l) => l.slot === null)
      .sort((a, b) => naturalCompare(a.photo.source_path, b.photo.source_path));
    for (const n of frames) {
      if (taken.has(n)) continue;
      const next = free.shift();
      if (!next) break;
      const { error: uError } = await supabase
        .from("unit_photos")
        .update({ slot: n })
        .eq("id", next.id)
        .is("slot", null);
      // 23505: another upload filled this frame a moment ago; leave it
      if (uError && uError.code !== "23505") throw uError;
    }
  }
}

/** Record one uploaded photo for its unit(s). Uploading the same file again is harmless. */
export async function recordPhoto(input: unknown): Promise<Result<{ photoId: string }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "photos", 3000);
    const data = parse(recordPhotoSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    const cycle = await openCycle(supabase);
    if (data.cycleId !== cycle.id) {
      throw new ValidationError(null, "The cycle changed while uploading. Open Photos again.");
    }
    if (
      !data.storagePath.startsWith(`${cycle.id}/`) ||
      !/^[\w-]+\/[\w-]+\.(jpe?g|png|webp)$/i.test(data.storagePath)
    ) {
      throw new ValidationError(
        { storagePath: data.storagePath },
        "That upload does not belong to this cycle.",
      );
    }

    const { data: units, error: uError } = await supabase
      .from("cycle_units")
      .select("id")
      .eq("cycle_id", cycle.id)
      .eq("removed", false)
      .in("id", data.unitIds);
    if (uError) throw uError;
    if (units.length !== new Set(data.unitIds).size) {
      throw new ValidationError(null, "One of the units is not in this cycle any more.");
    }

    let photoId: string;
    const { data: existing, error: eError } = await supabase
      .from("photos")
      .select("id, storage_path")
      .eq("cycle_id", cycle.id)
      .eq("source_key", data.sourceKey)
      .maybeSingle();
    if (eError) throw eError;
    if (existing) {
      photoId = existing.id;
      // this upload's copy is not needed
      if (existing.storage_path !== data.storagePath) {
        await supabase.storage.from("photos").remove([data.storagePath]);
      }
    } else {
      const { data: row, error } = await supabase
        .from("photos")
        .insert({
          cycle_id: cycle.id,
          storage_path: data.storagePath,
          source_path: data.sourcePath,
          source_key: data.sourceKey,
          file_name: data.fileName,
          file_size: data.fileSize,
          width: data.width,
          height: data.height,
          taken_at: data.takenAt,
          uploaded_by: user.id,
        })
        .select("id")
        .single();
      if (error) throw error;
      photoId = row.id;
    }

    const { error: linkError } = await supabase.from("unit_photos").upsert(
      data.unitIds.map((unitId) => ({
        cycle_id: cycle.id,
        photo_id: photoId,
        cycle_unit_id: unitId,
      })),
      { onConflict: "photo_id,cycle_unit_id", ignoreDuplicates: true },
    );
    if (linkError) throw linkError;
    // Image 1 / 2 are chosen once the whole upload is done (photosUploaded),
    // so the first photo by name is Image 1 however the uploads overlap.

    return toResult({ photoId });
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Called once after a batch of uploads: fills the units' empty frames in
 * name order (v1.0: Image 1 = first photo) and refreshes the screens.
 */
export async function photosUploaded(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "slots", 600);
    const { unitIds } = parse(unitIdsSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    for (let i = 0; i < unitIds.length; i += 100) {
      await fillEmptySlots(supabase, unitIds.slice(i, i + 100));
    }
    revalidateUnits(unitIds);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Put a photo in frame N of a unit (the photo that was there swaps places), or take it out. */
export async function setPhotoSlot(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "slots", 600);
    const { unitId, photoId, slot } = parse(setSlotSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    await openCycle(supabase);

    const { data: links, error } = await supabase
      .from("unit_photos")
      .select("id, photo_id, slot")
      .eq("cycle_unit_id", unitId);
    if (error) throw error;
    const mine = links.find((l) => l.photo_id === photoId);
    if (!mine) throw new NotFoundError("That photo is not on this unit any more.");
    if (mine.slot === slot) return toResult(null);
    const holder = slot === null ? undefined : links.find((l) => l.slot === slot);

    // free both frames first (one photo per frame per unit), then swap
    const ids = [mine.id, ...(holder ? [holder.id] : [])];
    const { error: clearError } = await supabase
      .from("unit_photos")
      .update({ slot: null })
      .in("id", ids);
    if (clearError) throw clearError;
    const { error: setError } = await supabase
      .from("unit_photos")
      .update({ slot })
      .eq("id", mine.id);
    if (setError) throw setError;
    if (holder && mine.slot !== null) {
      const { error: swapError } = await supabase
        .from("unit_photos")
        .update({ slot: mine.slot })
        .eq("id", holder.id);
      if (swapError) throw swapError;
    }

    revalidateUnits([unitId]);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Also use a photo for other units of the open cycle (typed unit codes,
 * matched like folder names). Their empty frames are filled as after an upload.
 */
export async function linkPhotoToUnits(
  input: unknown,
): Promise<Result<{ linked: string[]; unknown: string[] }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "slots", 600);
    const { photoId, codes } = parse(linkPhotoSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    const cycle = await openCycle(supabase);

    const { data: photo, error: pError } = await supabase
      .from("photos")
      .select("id")
      .eq("id", photoId)
      .eq("cycle_id", cycle.id)
      .maybeSingle();
    if (pError) throw pError;
    if (!photo) throw new NotFoundError("That photo is not in the open cycle.");

    const units: { id: string; unit_code: string; project: string }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("cycle_units")
        .select("id, unit_code")
        .eq("cycle_id", cycle.id)
        .eq("removed", false)
        .order("id")
        .range(from, from + 999);
      if (error) throw error;
      units.push(...data.map((u) => ({ ...u, project: "" })));
      if (data.length < 1000) break;
    }
    const { unitIds, unknown } = resolveUnitCodes(codes, units);
    if (unitIds.length) {
      const { error } = await supabase.from("unit_photos").upsert(
        unitIds.map((unitId) => ({
          cycle_id: cycle.id,
          photo_id: photoId,
          cycle_unit_id: unitId,
        })),
        { onConflict: "photo_id,cycle_unit_id", ignoreDuplicates: true },
      );
      if (error) throw error;
      await fillEmptySlots(supabase, unitIds);
    }
    const codeOf = new Map(units.map((u) => [u.id, u.unit_code]));
    revalidateUnits(unitIds);
    revalidatePath("/units/[id]", "page");
    return toResult({ linked: unitIds.map((i) => codeOf.get(i) ?? i).sort(), unknown });
  } catch (err) {
    return fromError(err);
  }
}

/** Take a photo off a unit. A photo no unit uses any more is deleted. */
export async function removePhotoFromUnit(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "slots", 600);
    const { unitId, photoId } = parse(unlinkPhotoSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    await openCycle(supabase);

    const { error } = await supabase
      .from("unit_photos")
      .delete()
      .eq("cycle_unit_id", unitId)
      .eq("photo_id", photoId);
    if (error) throw error;
    const { count, error: cError } = await supabase
      .from("unit_photos")
      .select("id", { count: "exact", head: true })
      .eq("photo_id", photoId);
    if (cError) throw cError;
    if (!count) {
      const { data: photo, error: dError } = await supabase
        .from("photos")
        .delete()
        .eq("id", photoId)
        .select("storage_path")
        .maybeSingle();
      if (dError) throw dError;
      if (photo) await supabase.storage.from("photos").remove([photo.storage_path]);
    }

    revalidateUnits([unitId]);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export type GenerationJob = {
  unitId: string;
  unitCode: string;
  cycleId: string;
  fileName: string;
  templateVersionId: string;
  templateUrl: string;
  values: Record<string, string>;
  frames: { n: number; aspect: number; widthEmu: number }[];
  images: { n: number; url: string }[];
};

/** Everything the browser needs to generate these units' newsletters. */
export async function prepareGeneration(
  input: unknown,
): Promise<Result<{ jobs: GenerationJob[]; skipped: { unitCode: string; reason: string }[] }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "generate", 200);
    const { unitIds } = parse(unitIdsSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    const cycle = await openCycle(supabase);
    const board = await loadBoard(supabase, cycle, { unitIds });

    const jobs: GenerationJob[] = [];
    const skipped: { unitCode: string; reason: string }[] = [];
    const templateUrls = new Map<string, string>();
    for (const u of board) {
      if (!u.exportThisQuarter) {
        skipped.push({ unitCode: u.unitCode, reason: "not this quarter" });
        continue;
      }
      if (u.newsletter?.stage === "sent") {
        skipped.push({ unitCode: u.unitCode, reason: "already sent (an admin can re-open it)" });
        continue;
      }
      if (!u.template) {
        skipped.push({ unitCode: u.unitCode, reason: "no template version" });
        continue;
      }
      if (u.framesNeeded && !u.framesFilled) {
        skipped.push({ unitCode: u.unitCode, reason: "no photos chosen" });
        continue;
      }
      let templateUrl = templateUrls.get(u.template.versionId);
      if (!templateUrl) {
        const { data, error } = await supabase.storage
          .from("templates")
          .createSignedUrl(u.template.storagePath, 900);
        if (error) throw error;
        templateUrl = data.signedUrl;
        templateUrls.set(u.template.versionId, templateUrl);
      }
      const byId = new Map(u.photos.map((p) => [p.id, p]));
      const wanted = u.template.frames
        .map((f) => ({ n: f.n, photo: byId.get(u.slots[f.n] ?? "") }))
        .filter((x) => x.photo);
      const images: { n: number; url: string }[] = [];
      if (wanted.length) {
        const { data, error } = await supabase.storage.from("photos").createSignedUrls(
          wanted.map((w) => w.photo!.storagePath),
          900,
        );
        if (error) throw error;
        wanted.forEach((w, i) => {
          const url = data[i]?.signedUrl;
          if (url) images.push({ n: w.n, url });
        });
      }
      jobs.push({
        unitId: u.id,
        unitCode: u.unitCode,
        cycleId: cycle.id,
        fileName: newsletterFileName(u.unitCode),
        templateVersionId: u.template.versionId,
        templateUrl,
        values: u.values,
        frames: u.template.frames.map((f) => ({ n: f.n, aspect: f.aspect, widthEmu: f.width })),
        images,
      });
    }
    return toResult({ jobs, skipped });
  } catch (err) {
    return fromError(err);
  }
}

/** Record a newsletter the browser generated and uploaded. */
export async function recordNewsletter(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "generate", 2000);
    const data = parse(recordNewsletterSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    const cycle = await openCycle(supabase);

    const folder = `${cycle.id}/${data.unitId}/`;
    const objectName = data.storagePath.slice(folder.length);
    if (!data.storagePath.startsWith(folder) || !/^[\w-]+\.pptx$/.test(objectName)) {
      throw new ValidationError(
        { storagePath: data.storagePath },
        "That file does not belong to this unit.",
      );
    }
    const { data: found, error: listError } = await supabase.storage
      .from("newsletters")
      .list(`${cycle.id}/${data.unitId}`, { search: objectName, limit: 1 });
    if (listError) throw listError;
    if (!found?.some((o) => o.name === objectName)) {
      throw new ValidationError(
        null,
        "The newsletter did not finish uploading. Generate it again.",
      );
    }

    const [unit] = await loadBoard(supabase, cycle, { unitIds: [data.unitId] });
    if (!unit) throw new NotFoundError("That unit is not in this cycle any more.");
    if (unit.newsletter?.stage === "sent") {
      throw new ValidationError(
        null,
        `${unit.unitCode} was already sent. An admin can re-open it.`,
      );
    }
    if (unit.template?.versionId !== data.templateVersionId) {
      throw new ValidationError(
        null,
        `The template of ${unit.unitCode} changed while generating. Generate it again.`,
      );
    }

    const { error } = await supabase.from("newsletters").upsert(
      {
        cycle_id: cycle.id,
        cycle_unit_id: unit.id,
        template_version_id: data.templateVersionId,
        storage_path: data.storagePath,
        file_name: newsletterFileName(unit.unitCode),
        stage: "generated",
        fingerprint: unit.fingerprint,
        empty_fields: data.emptyFields,
        frames_without_photo: data.framesWithoutPhoto,
        generated_by: user.id,
        generated_at: new Date().toISOString(),
        // a new PPTX needs converting and approving again
        pdf_path: null,
        jpg_path: null,
        converted_at: null,
        approved_at: null,
        draft_at: null,
        sent_at: null,
      },
      { onConflict: "cycle_unit_id" },
    );
    if (error) throw error;
    const old = unit.newsletter;
    const stale = old
      ? [old.storagePath !== data.storagePath ? old.storagePath : null, old.pdfPath, old.jpgPath]
      : [];
    const toRemove = stale.filter((p): p is string => !!p);
    if (toRemove.length) await supabase.storage.from("newsletters").remove(toRemove);
    log.info("Newsletter generated", { unitId: unit.id, by: user.id });
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Called once after a batch of generating, so the screens show the new stage. */
export async function newslettersGenerated(): Promise<Result<null>> {
  try {
    const user = await requireUser();
    if (!canWorkCycle(user)) throw new ForbiddenError();
    revalidateUnits();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Short-lived download links for these units' newsletters (everyone who sees units). */
export async function newsletterLinks(
  input: unknown,
): Promise<Result<{ links: { unitId: string; fileName: string; url: string }[] }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "downloads", 300);
    const { unitIds } = parse(unitIdsSchema, input);
    if (!canSeeCycleData(user)) throw new ForbiddenError();

    const rows: { cycle_unit_id: string; file_name: string; storage_path: string }[] = [];
    for (let i = 0; i < unitIds.length; i += 200) {
      const { data, error } = await supabase
        .from("newsletters")
        .select("cycle_unit_id, file_name, storage_path")
        .in("cycle_unit_id", unitIds.slice(i, i + 200));
      if (error) throw error;
      rows.push(...data);
    }
    if (!rows.length) throw new NotFoundError("None of these units has a newsletter yet.");
    const { data, error } = await supabase.storage.from("newsletters").createSignedUrls(
      rows.map((r) => r.storage_path),
      600,
    );
    if (error) throw error;
    const links = rows.flatMap((r, i) => {
      const url = data[i]?.signedUrl;
      return url ? [{ unitId: r.cycle_unit_id, fileName: r.file_name, url }] : [];
    });
    return toResult({ links });
  } catch (err) {
    return fromError(err);
  }
}

// ── converted files, approval, drafts, sent (batch three) ─────────────────

/**
 * Record a converted PDF and/or JPEG the browser uploaded next to the unit's
 * PPTX. With both, the newsletter moves to Converted (and needs approving
 * again if it had been approved).
 */
export async function recordConverted(input: unknown): Promise<Result<{ converted: boolean }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "convert", 2000);
    const data = parse(recordConvertedSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    const cycle = await openCycle(supabase);
    const [unit] = await loadBoard(supabase, cycle, { unitIds: [data.unitId] });
    const nl = unit?.newsletter;
    if (!unit || !nl) throw new NotFoundError("That unit has no newsletter to attach files to.");
    if (nl.stage === "sent") {
      throw new ValidationError(
        null,
        `${unit.unitCode} was already sent. An admin can re-open it.`,
      );
    }

    const folder = `${cycle.id}/${unit.id}`;
    const check = async (path: string | undefined, ext: RegExp) => {
      if (!path) return;
      const name = path.slice(folder.length + 1);
      if (!path.startsWith(`${folder}/`) || !ext.test(name)) {
        throw new ValidationError({ path }, "That file does not belong to this unit.");
      }
      const { data: found, error } = await supabase.storage
        .from("newsletters")
        .list(folder, { search: name, limit: 1 });
      if (error) throw error;
      if (!found?.some((o) => o.name === name)) {
        throw new ValidationError(null, "A file did not finish uploading. Try again.");
      }
    };
    await check(data.pdfPath, /^[\w-]+\.pdf$/);
    await check(data.jpgPath, /^[\w-]+\.jpg$/);

    const pdf = data.pdfPath ?? nl.pdfPath;
    const jpg = data.jpgPath ?? nl.jpgPath;
    const both = !!pdf && !!jpg;
    const { error } = await supabase
      .from("newsletters")
      .update({
        pdf_path: pdf,
        jpg_path: jpg,
        ...(both
          ? {
              stage: "converted" as const,
              converted_at: new Date().toISOString(),
              approved_at: null,
              draft_at: null,
            }
          : {}),
      })
      .eq("id", nl.id);
    if (error) throw error;
    const replaced = [
      data.pdfPath && nl.pdfPath !== data.pdfPath ? nl.pdfPath : null,
      data.jpgPath && nl.jpgPath !== data.jpgPath ? nl.jpgPath : null,
    ].filter((p): p is string => !!p);
    if (replaced.length) await supabase.storage.from("newsletters").remove(replaced);
    return toResult({ converted: both });
  } catch (err) {
    return fromError(err);
  }
}

/** Called once after a batch of converted files, so the screens show the new stage. */
export async function convertedUploaded(): Promise<Result<null>> {
  return newslettersGenerated();
}

type StageMove = {
  from: string[];
  why: string;
  update: TablesUpdate<"newsletters">;
};

/** Move these units' newsletters from one stage to the next; skipped units are named. */
async function moveStage(
  input: unknown,
  schema: typeof approveSchema,
  move: (unitStage: string) => StageMove,
): Promise<Result<{ moved: number; skipped: { unitCode: string; reason: string }[] }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "journey", 600);
    const { unitIds } = parse(schema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    const cycle = await openCycle(supabase);
    const board = await loadBoard(supabase, cycle, { unitIds });
    const skipped: { unitCode: string; reason: string }[] = [];
    let moved = 0;
    for (const u of board) {
      const m = move(u.stage);
      if (!u.newsletter || !m.from.includes(u.stage)) {
        skipped.push({ unitCode: u.unitCode, reason: m.why });
        continue;
      }
      const { error } = await supabase
        .from("newsletters")
        .update(m.update)
        .eq("id", u.newsletter.id);
      if (error) throw error;
      moved++;
    }
    revalidateUnits(unitIds);
    return toResult({ moved, skipped });
  } catch (err) {
    return fromError(err);
  }
}

/** Approve, after looking at the JPEG (Converted → Approved). */
export async function approveNewsletters(input: unknown) {
  return moveStage(input, approveSchema, () => ({
    from: ["converted"],
    why: "not converted (or out of date)",
    update: { stage: "approved", approved_at: new Date().toISOString() },
  }));
}

/** The Outlook draft(s) were downloaded (Approved → Draft made). */
export async function markDraftMade(input: unknown) {
  return moveStage(input, approveSchema, () => ({
    from: ["approved", "draft_made"],
    why: "not approved",
    update: { stage: "draft_made", draft_at: new Date().toISOString() },
  }));
}

/** Sent from Outlook — marked on trust, with the date (Draft made → Sent). */
export async function markSent(input: unknown) {
  const parsed = markSentSchema.safeParse(input);
  const day =
    parsed.success && parsed.data.sentOn ? new Date(`${parsed.data.sentOn}T12:00:00Z`) : new Date();
  return moveStage(input, markSentSchema as unknown as typeof approveSchema, () => ({
    from: ["draft_made", "approved"],
    why: "no draft made yet",
    update: { stage: "sent", sent_at: day.toISOString() },
  }));
}

/** Admin only: a Sent newsletter goes back to Approved. */
export async function reopenNewsletter(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "journey", 600);
    const { unitId } = parse(reopenSchema, input);
    if (!canReopen(user)) throw new ForbiddenError("Only an admin can re-open a sent newsletter.");
    const cycle = await openCycle(supabase);
    const [u] = await loadBoard(supabase, cycle, { unitIds: [unitId] });
    if (!u?.newsletter || u.newsletter.stage !== "sent") {
      throw new ValidationError(null, "That newsletter is not marked sent.");
    }
    const { error } = await supabase
      .from("newsletters")
      .update({ stage: "approved", sent_at: null, draft_at: null })
      .eq("id", u.newsletter.id);
    if (error) throw error;
    log.info("Newsletter re-opened", { unitId, by: user.id });
    revalidateUnits([unitId]);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export type DraftJob = {
  unitId: string;
  unitCode: string;
  fileBase: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  pdfUrl: string;
  jpgUrl: string;
};

/** What the browser needs to build these units' Outlook drafts (.eml). */
export async function prepareDrafts(
  input: unknown,
): Promise<Result<{ jobs: DraftJob[]; skipped: { unitCode: string; reason: string }[] }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "journey", 600);
    const { unitIds } = parse(approveSchema, input);
    if (!canWorkCycle(user)) throw new ForbiddenError();
    const cycle = await openCycle(supabase);
    const board = await loadBoard(supabase, cycle, { unitIds });
    const { data: settings, error: sError } = await supabase.rpc("email_settings").single();
    if (sError) throw sError;

    const jobs: DraftJob[] = [];
    const skipped: { unitCode: string; reason: string }[] = [];
    for (const u of board) {
      const nl = u.newsletter;
      if (
        !nl ||
        !["approved", "draft_made", "sent"].includes(u.stage) ||
        !nl.pdfPath ||
        !nl.jpgPath
      ) {
        skipped.push({ unitCode: u.unitCode, reason: "not approved yet" });
        continue;
      }
      if (!u.clients.some((c) => c.role === "to")) {
        skipped.push({
          unitCode: u.unitCode,
          reason: "no client email (add one on the unit page)",
        });
        continue;
      }
      const { data: urls, error } = await supabase.storage
        .from("newsletters")
        .createSignedUrls([nl.pdfPath, nl.jpgPath], 900);
      if (error) throw error;
      const draft = buildDraft({
        unitCode: u.unitCode,
        projectName: u.projectName,
        period: cycle.periodLabel,
        clients: u.clients,
        globalCc: settings.cc_emails,
        subjectTemplate: settings.subject,
        bodyTemplate: settings.body,
      });
      jobs.push({
        unitId: u.id,
        unitCode: u.unitCode,
        fileBase: newsletterFileName(u.unitCode).replace(/\.pptx$/, ""),
        ...draft,
        pdfUrl: urls[0]?.signedUrl ?? "",
        jpgUrl: urls[1]?.signedUrl ?? "",
      });
    }
    return toResult({ jobs, skipped });
  } catch (err) {
    return fromError(err);
  }
}
