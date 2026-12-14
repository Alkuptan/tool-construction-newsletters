import "server-only";
import { createClient } from "@/lib/supabase/server";
import { naturalCompare } from "@/lib/merge/zip";

export type ClientRowView = {
  id: string;
  unitCode: string;
  unitKey: string;
  name: string;
  email: string;
  role: "to" | "cc";
};

/** Every unit owner (admin, client relations, viewer — RLS). */
export async function listClients(): Promise<ClientRowView[]> {
  const supabase = await createClient();
  const out: ClientRowView[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("clients")
      .select("id, unit_code, unit_key, name, email, role")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    out.push(
      ...data.map((c) => ({
        id: c.id,
        unitCode: c.unit_code,
        unitKey: c.unit_key,
        name: c.name,
        email: c.email,
        role: c.role,
      })),
    );
    if (data.length < 1000) break;
  }
  return out.sort(
    (a, b) =>
      naturalCompare(a.unitCode, b.unitCode) || (a.role === b.role ? 0 : a.role === "to" ? -1 : 1),
  );
}
