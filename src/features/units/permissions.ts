// Who may upload photos, choose Image 1 / 2 / … and generate newsletters.
// Mirrors RLS can_work_cycle() (migration 0008): admin and client relations.
// Reading units, photos and newsletters is canSeeCycleData (cycles/permissions).
import type { Profile } from "@/lib/supabase/dal"; // type-only: safe anywhere

type Actor = Pick<Profile, "role" | "is_active">;

export function canWorkCycle(user: Actor): boolean {
  return user.is_active && (user.role === "admin" || user.role === "client_relations");
}

/** Re-open a Sent newsletter: admin only (trigger newsletters_guard, migration 0009). */
export function canReopen(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}
