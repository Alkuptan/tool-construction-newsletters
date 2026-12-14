// Who may see a cycle's data and who may change it. Mirrors RLS (migration
// 0006): can_read_cycle_data() = admin, client relations, viewer — NOT the
// designer; imports, cycles, units and project figures are written by admin only.
import type { Profile } from "@/lib/supabase/dal"; // type-only: safe anywhere

type Actor = Pick<Profile, "role" | "is_active">;

export function canSeeCycleData(user: Actor): boolean {
  return user.is_active && ["admin", "client_relations", "member"].includes(user.role);
}

/** Upload the quarter's Excel, apply it, open / close / re-open a cycle. */
export function canManageCycles(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}

/** Storage use and settings on the home screen. */
export function canSeeStorage(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}
