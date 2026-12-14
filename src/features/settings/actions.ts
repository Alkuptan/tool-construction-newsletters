"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import {
  ForbiddenError,
  RateLimitedError,
  ValidationError,
  fromError,
  toResult,
  type Result,
} from "@/lib/errors";
import { log } from "@/lib/log";
import {
  toolSettingsSchema,
  updateMyNameSchema,
  type UpdateMyNameInput,
} from "@/features/settings/schema";
import { canManageToolSettings } from "@/features/settings/permissions";

export async function updateMyName(input: UpdateMyNameInput): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const parsed = updateMyNameSchema.safeParse(input);
    if (!parsed.success) throw new ValidationError(z.flattenError(parsed.error));

    const supabase = await createClient();
    const { data: allowed, error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "settings",
      p_max: 10,
      p_window_seconds: 60,
    });
    if (rateError) throw rateError;
    if (!allowed) throw new RateLimitedError();

    // Normal RLS client: profiles_self_update lets users edit their own row,
    // and the profiles_protect_privileged trigger blocks role/is_active
    // changes by non-admins — so this can never escalate even if the code
    // were wrong. Reaching for the admin client here would be the anti-pattern.
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", user.id);
    if (error) throw error;

    log.info("Profile name updated", { userId: user.id });
    // "layout" scope: the shell's user menu shows the name on every page.
    revalidatePath("/", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function updateToolSettings(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    const { data: allowed, error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "settings",
      p_max: 10,
      p_window_seconds: 60,
    });
    if (rateError) throw rateError;
    if (!allowed) throw new RateLimitedError();
    const parsed = toolSettingsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    // Mirrors RLS app_settings_update (migration 0006): admin only.
    if (!canManageToolSettings(user)) throw new ForbiddenError();

    const { error } = await supabase
      .from("app_settings")
      .update({
        photo_max_edge: parsed.data.photoMaxEdge,
        photo_quality: parsed.data.photoQuality,
        photo_keep_originals: parsed.data.photoKeepOriginals,
        cc_emails: [...new Set(parsed.data.ccEmails)],
        email_subject: parsed.data.emailSubject,
        email_body: parsed.data.emailBody,
      })
      .eq("id", true);
    if (error) throw error;

    log.info("Tool settings updated", { by: user.id });
    revalidatePath("/settings");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}
