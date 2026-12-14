"use server";

// Clients (unit owners): kept across cycles, matched to a cycle's units by
// loose unit code. Admin and client relations write; viewers read.

import { revalidatePath } from "next/cache";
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
import { clientUnitKey } from "@/lib/import/clients-sheet";
import { canManageClients } from "./permissions";
import { clientInputSchema, deleteClientSchema, importClientsSchema } from "./schema";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function rateLimit(supabase: Supabase): Promise<void> {
  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_scope: "clients",
    p_max: 120,
    p_window_seconds: 60,
  });
  if (error) throw error;
  if (!allowed) throw new RateLimitedError();
}

function revalidateAll() {
  revalidatePath("/clients");
  revalidatePath("/units", "layout");
}

export async function addClient(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = clientInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageClients(user)) throw new ForbiddenError();
    const { unitCode, name, email, role } = parsed.data;
    const { error } = await supabase.from("clients").insert({
      unit_code: unitCode,
      unit_key: clientUnitKey(unitCode),
      name,
      email,
      role,
      created_by: user.id,
    });
    if (error?.code === "23505") {
      throw new ValidationError(null, `${email} is already a client of ${unitCode}.`);
    }
    if (error) throw error;
    revalidateAll();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function deleteClient(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = deleteClientSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageClients(user)) throw new ForbiddenError();
    const { error } = await supabase.from("clients").delete().eq("id", parsed.data.id);
    if (error) throw error;
    revalidateAll();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Add the sheet's clients; a unit + email already there is skipped. */
export async function importClients(
  input: unknown,
): Promise<Result<{ added: number; skipped: number }>> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    await rateLimit(supabase);
    const parsed = importClientsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    if (!canManageClients(user)) throw new ForbiddenError();
    const rows = parsed.data.rows.map((r) => ({
      unit_code: r.unitCode,
      unit_key: clientUnitKey(r.unitCode),
      name: r.name,
      email: r.email,
      role: r.role,
      created_by: user.id,
    }));
    let added = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const { data, error } = await supabase
        .from("clients")
        .upsert(rows.slice(i, i + 500), {
          onConflict: "unit_key,email",
          ignoreDuplicates: true,
        })
        .select("id");
      if (error) throw error;
      added += data.length;
    }
    log.info("Clients imported", { added, by: user.id });
    revalidateAll();
    return toResult({ added, skipped: rows.length - added });
  } catch (err) {
    return fromError(err);
  }
}
