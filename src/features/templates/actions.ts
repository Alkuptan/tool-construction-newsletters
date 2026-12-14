"use server";

// Templates (M1). The browser checks the .pptx (src/lib/merge readTemplate)
// and uploads the file straight to the private "templates" bucket; these
// actions record the version, set the active one, and make download links.
// Admin and designer write; everyone signed in reads.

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
import {
  addVersionSchema,
  createTemplateSchema,
  downloadVersionSchema,
  setActiveVersionSchema,
} from "./schema";
import { canWriteTemplates } from "./permissions";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function rateLimit(supabase: Supabase): Promise<void> {
  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_scope: "templates",
    p_max: 30,
    p_window_seconds: 60,
  });
  if (error) throw error;
  if (!allowed) throw new RateLimitedError();
}

function revalidateAll(templateId?: string) {
  revalidatePath("/templates");
  if (templateId) revalidatePath(`/templates/${templateId}`);
  revalidatePath("/projects");
}

export async function createTemplate(input: unknown): Promise<Result<{ id: string }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = createTemplateSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canWriteTemplates(user)) throw new ForbiddenError();

    const { data, error } = await supabase
      .from("templates")
      .insert({ name: parsed.data.name, created_by: user.id })
      .select("id")
      .single();
    if (error) throw error;

    revalidateAll();
    return toResult({ id: data.id });
  } catch (err) {
    return fromError(err);
  }
}

/** Record an uploaded file as the template's next version. */
export async function addTemplateVersion(
  input: unknown,
): Promise<Result<{ id: string; versionNo: number; active: boolean }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = addVersionSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canWriteTemplates(user)) throw new ForbiddenError();
    const { templateId, storagePath, fileName, fileSize, report, makeActive } = parsed.data;

    // The file must be one this template's upload put in the bucket.
    const folder = `${templateId}/`;
    const objectName = storagePath.slice(folder.length);
    if (!storagePath.startsWith(folder) || !/^[\w-]+\.pptx$/.test(objectName)) {
      throw new ValidationError({ storagePath }, "That upload does not belong to this template.");
    }
    const { data: found, error: listError } = await supabase.storage
      .from("templates")
      .list(templateId, { search: objectName, limit: 1 });
    if (listError) throw listError;
    if (!found?.some((o) => o.name === objectName)) {
      throw new ValidationError(
        { storagePath },
        "The file did not finish uploading. Please try again.",
      );
    }

    const { data: template, error: tError } = await supabase
      .from("templates")
      .select(
        "id, active_version_id, template_versions!template_versions_template_id_fkey(version_no)",
      )
      .eq("id", templateId)
      .maybeSingle();
    if (tError) throw tError;
    if (!template) throw new NotFoundError("That template no longer exists.");
    const versionNo = Math.max(0, ...template.template_versions.map((v) => v.version_no)) + 1;

    const { data: version, error } = await supabase
      .from("template_versions")
      .insert({
        template_id: templateId,
        version_no: versionNo,
        storage_path: storagePath,
        file_name: fileName,
        file_size: fileSize,
        report,
        uploaded_by: user.id,
      })
      .select("id")
      .single();
    if (error) throw error;

    const active = makeActive || !template.active_version_id;
    if (active) {
      const { error: aError } = await supabase
        .from("templates")
        .update({ active_version_id: version.id })
        .eq("id", templateId);
      if (aError) throw aError;
    }

    log.info("Template version added", { templateId, versionNo, by: user.id, active });
    revalidateAll(templateId);
    return toResult({ id: version.id, versionNo, active });
  } catch (err) {
    return fromError(err);
  }
}

export async function setActiveVersion(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = setActiveVersionSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canWriteTemplates(user)) throw new ForbiddenError();
    const { templateId, versionId } = parsed.data;

    // The database also refuses a version of another template (templates_active_version_fkey).
    const { data, error } = await supabase
      .from("templates")
      .update({ active_version_id: versionId })
      .eq("id", templateId)
      .select("id");
    if (error) throw error;
    if (data.length === 0) throw new NotFoundError("That template no longer exists.");

    revalidateAll(templateId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** A short-lived link to download one version's file (the bucket is private). */
export async function templateDownloadLink(input: unknown): Promise<Result<{ url: string }>> {
  try {
    await requireUser();
    const parsed = downloadVersionSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data: version, error } = await supabase
      .from("template_versions")
      .select("storage_path, file_name")
      .eq("id", parsed.data.versionId)
      .maybeSingle();
    if (error) throw error;
    if (!version) throw new NotFoundError("That version no longer exists.");

    const { data, error: signError } = await supabase.storage
      .from("templates")
      .createSignedUrl(version.storage_path, 60, { download: version.file_name });
    if (signError) throw signError;
    return toResult({ url: data.signedUrl });
  } catch (err) {
    return fromError(err);
  }
}
