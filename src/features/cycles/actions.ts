"use server";

// The quarter's data (M5): stage the Excel (read in the browser by the
// adapter) → preview → apply; and open / close / re-open a cycle. Admin only.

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
import { matchProject, matchProjectByName } from "@/lib/import/project-match";
import { relinkOpenCycle } from "@/lib/import/relink";
import { nameKey } from "@/lib/merge/text";
import type { Json } from "@/lib/supabase/database.types";
import { cycleIdSchema, importIdSchema, stageImportSchema } from "./schema";
import { canManageCycles } from "./permissions";
import { summariseImport, type IncomingUnit, type StoredUnit } from "./import-preview";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function rateLimit(supabase: Supabase, scope: string, max: number): Promise<void> {
  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_scope: scope,
    p_max: max,
    p_window_seconds: 60,
  });
  if (error) throw error;
  if (!allowed) throw new RateLimitedError();
}

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/import", "layout");
  revalidatePath("/projects");
  revalidatePath("/templates");
}

/** The database's own words for a rule it enforces (apply_import raises these). */
function ruleMessage(error: { code?: string; message?: string }): ValidationError | null {
  if ((error.code === "22023" || error.code === "P0002") && error.message) {
    return new ValidationError(null, error.message);
  }
  return null;
}

export async function stageImport(input: unknown): Promise<Result<{ id: string }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "import", 10);
    const parsed = stageImportSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageCycles(user)) throw new ForbiddenError();
    const data = parsed.data;

    const { data: projects, error: pError } = await supabase
      .from("projects")
      .select("id, name, unit_pattern, project_aliases(alias)")
      .order("sort_order")
      .order("name");
    if (pError) throw pError;
    const matching = projects.map((p) => ({
      id: p.id,
      name: p.name,
      unitPattern: p.unit_pattern,
      aliases: p.project_aliases.map((a) => a.alias),
    }));
    const incoming: IncomingUnit[] = data.units.map((u) => ({
      ...u,
      projectId: matchProject(matching, u.projectName, u.unitCode),
    }));
    const figures = data.figures.map((f) => ({
      ...f,
      projectId: matchProjectByName(matching, f.projectName),
    }));

    // Which cycle would this open or update?
    const { data: cycles, error: cError } = await supabase
      .from("cycles")
      .select("id, period_label, state");
    if (cError) throw cError;
    const same = cycles.find((c) => nameKey(c.period_label) === nameKey(data.periodLabel));
    const open = cycles.find((c) => c.state === "open");
    let blockedReason: string | null = null;
    if (same && same.state !== "open") {
      blockedReason = `Cycle ${same.period_label} is closed. Re-open it first, or check the period.`;
    } else if (!same && open) {
      blockedReason = `Cycle ${open.period_label} is still open. Close it before starting ${data.periodLabel}.`;
    }

    let stored: StoredUnit[] = [];
    if (same && same.state === "open") {
      const { data: rows, error: uError } = await supabase
        .from("cycle_units")
        .select(
          "unit_key, unit_code, project_id, poc, status_text, description, delivery_date, delivery_text, export_this_quarter, extra, removed",
        )
        .eq("cycle_id", same.id);
      if (uError) throw uError;
      stored = rows.map((r) => ({
        unitKey: r.unit_key,
        unitCode: r.unit_code,
        projectId: r.project_id,
        poc: r.poc,
        status: r.status_text,
        description: r.description,
        deliveryDate: r.delivery_date,
        deliveryText: r.delivery_text,
        exportThisQuarter: r.export_this_quarter,
        extra: (r.extra ?? {}) as Record<string, string>,
        removed: r.removed,
      }));
    }

    const summary = summariseImport({
      periodLabel: data.periodLabel,
      cycleAction: same ? "update" : "new",
      blockedReason,
      stored,
      incoming,
      figures,
      duplicates: data.duplicates,
      sheets: data.sheets,
      warnings: data.warnings,
    });

    // The rows apply_import() copies in (migration 0006), in its column names.
    const payload = {
      units: incoming.map((u) => ({
        unit_code: u.unitCode,
        unit_key: u.unitKey,
        project_id: u.projectId,
        project_name: u.projectName,
        poc: u.poc,
        status_text: u.status,
        description: u.description,
        delivery_date: u.deliveryDate,
        delivery_text: u.deliveryText,
        source_sheet: u.sourceSheet,
        export_this_quarter: u.exportThisQuarter,
        extra: u.extra,
      })),
      figures: figures.map((f) => ({
        project_id: f.projectId,
        project_name: f.projectName,
        header: f.header,
        poc: f.poc,
        description: f.description,
      })),
    };

    const { data: row, error } = await supabase
      .from("imports")
      .insert({
        period_label: data.periodLabel,
        file_name: data.fileName,
        payload: payload as unknown as Json,
        summary: summary as unknown as Json,
        staged_by: user.id,
      })
      .select("id")
      .single();
    if (error) throw error;

    log.info("Import staged", { importId: row.id, units: incoming.length, by: user.id });
    revalidatePath("/import", "layout");
    return toResult({ id: row.id });
  } catch (err) {
    return fromError(err);
  }
}

export async function applyImport(input: unknown): Promise<Result<{ cycleId: string }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "import", 10);
    const parsed = importIdSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageCycles(user)) throw new ForbiddenError();

    // One transaction in the database; RLS applies (security invoker).
    const { data, error } = await supabase.rpc("apply_import", {
      p_import_id: parsed.data.importId,
    });
    if (error) throw ruleMessage(error) ?? error;
    // The import's projects were matched when it was uploaded: match the
    // units that still have none with today's names (one added since then).
    const linked = await relinkOpenCycle(supabase);

    log.info("Import applied", {
      importId: parsed.data.importId,
      cycleId: data,
      relinked: linked,
      by: user.id,
    });
    revalidateAll();
    return toResult({ cycleId: data });
  } catch (err) {
    return fromError(err);
  }
}

export async function discardImport(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "import", 10);
    const parsed = importIdSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageCycles(user)) throw new ForbiddenError();

    const { data, error } = await supabase
      .from("imports")
      .update({ status: "discarded" })
      .eq("id", parsed.data.importId)
      .eq("status", "staged")
      .select("id");
    if (error) throw error;
    if (data.length === 0) throw new NotFoundError("That import was already applied or discarded.");

    revalidatePath("/import", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function closeCycle(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "cycles", 20);
    const parsed = cycleIdSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageCycles(user)) throw new ForbiddenError();

    const { data, error } = await supabase
      .from("cycles")
      .update({ state: "closed", closed_at: new Date().toISOString() })
      .eq("id", parsed.data.cycleId)
      .eq("state", "open")
      .select("id");
    if (error) throw error;
    if (data.length === 0) throw new NotFoundError("That cycle is not open.");

    log.info("Cycle closed", { cycleId: parsed.data.cycleId, by: user.id });
    revalidateAll();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function reopenCycle(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase, "cycles", 20);
    const parsed = cycleIdSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageCycles(user)) throw new ForbiddenError();

    const { data, error } = await supabase
      .from("cycles")
      .update({ state: "open", closed_at: null })
      .eq("id", parsed.data.cycleId)
      .eq("state", "closed")
      .select("id");
    // 23505: cycles_one_open — another cycle is open
    if (error?.code === "23505") {
      throw new ValidationError(
        null,
        "Another cycle is open. Close it before re-opening this one.",
      );
    }
    if (error) throw error;
    if (data.length === 0) throw new NotFoundError("Only a closed cycle can be re-opened.");

    log.info("Cycle re-opened", { cycleId: parsed.data.cycleId, by: user.id });
    revalidateAll();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}
