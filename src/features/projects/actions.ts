"use server";

// Projects: names, other names (aliases), unit-code pattern, template.
// Admin only. Each action follows the canonical envelope (RULES.md rule 4):
// auth → rate limit → validate → permission → mutation → revalidate → Result.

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
import { relinkOpenCycle } from "@/lib/import/relink";
import { nameKey } from "@/lib/merge/text";
import { addAliasSchema, projectSchema, updateProjectSchema } from "./schema";
import { canManageProjects } from "./permissions";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function rateLimit(supabase: Supabase): Promise<void> {
  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_scope: "projects",
    p_max: 60,
    p_window_seconds: 60,
  });
  if (error) throw error;
  if (!allowed) throw new RateLimitedError();
}

function revalidateAll() {
  revalidatePath("/projects");
  revalidatePath("/templates");
  revalidatePath("/");
}

/** Replace a project's aliases with `aliases` (the project's own name is never stored as one). */
async function saveAliases(supabase: Supabase, projectId: string, name: string, aliases: string[]) {
  const wanted = aliases.filter((a) => nameKey(a) !== nameKey(name));
  const { data: current, error } = await supabase
    .from("project_aliases")
    .select("id, alias")
    .eq("project_id", projectId);
  if (error) throw error;
  const wantedKeys = new Set(wanted.map(nameKey));
  const currentKeys = new Set(current.map((a) => nameKey(a.alias)));
  const gone = current.filter((a) => !wantedKeys.has(nameKey(a.alias))).map((a) => a.id);
  if (gone.length) {
    const { error: delError } = await supabase.from("project_aliases").delete().in("id", gone);
    if (delError) throw delError;
  }
  const added = wanted.filter((a) => !currentKeys.has(nameKey(a)));
  if (added.length) {
    const { error: insError } = await supabase
      .from("project_aliases")
      .insert(added.map((alias) => ({ project_id: projectId, alias })));
    if (insError) throw insError;
  }
}

export async function createProject(input: unknown): Promise<Result<{ id: string }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageProjects(user)) throw new ForbiddenError();

    const { name, unitPattern, templateId, aliases } = parsed.data;
    const { data: last } = await supabase
      .from("projects")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data, error } = await supabase
      .from("projects")
      .insert({
        name,
        unit_pattern: unitPattern,
        template_id: templateId,
        sort_order: (last?.sort_order ?? 0) + 10,
      })
      .select("id")
      .single();
    if (error) throw error;
    await saveAliases(supabase, data.id, name, aliases);
    await relinkOpenCycle(supabase);

    revalidateAll();
    return toResult({ id: data.id });
  } catch (err) {
    return fromError(err);
  }
}

export async function updateProject(input: unknown): Promise<Result<{ linked: number }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = updateProjectSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageProjects(user)) throw new ForbiddenError();

    const { id, name, unitPattern, templateId, aliases } = parsed.data;
    const { data, error } = await supabase
      .from("projects")
      .update({ name, unit_pattern: unitPattern, template_id: templateId })
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (data.length === 0) throw new NotFoundError("That project no longer exists.");
    await saveAliases(supabase, id, name, aliases);
    const linked = await relinkOpenCycle(supabase);

    revalidateAll();
    return toResult({ linked });
  } catch (err) {
    return fromError(err);
  }
}

/** One Excel name that matched nothing → an alias of the chosen project. */
export async function addProjectAlias(input: unknown): Promise<Result<{ linked: number }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = addAliasSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageProjects(user)) throw new ForbiddenError();

    const { projectId, alias } = parsed.data;
    const { error } = await supabase
      .from("project_aliases")
      .insert({ project_id: projectId, alias });
    // 23505: the project already has this name — nothing to add, still re-match
    if (error && error.code !== "23505") throw error;
    const linked = await relinkOpenCycle(supabase);

    revalidateAll();
    return toResult({ linked });
  } catch (err) {
    return fromError(err);
  }
}
