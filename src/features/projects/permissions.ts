// Who may manage projects (names, aliases, unit-code pattern, template).
// Mirrors RLS projects_* / project_aliases_* (migration 0006): admin only.
// Everyone signed in may READ projects (designers need the list).
import type { Profile } from "@/lib/supabase/dal"; // type-only: safe anywhere

type Actor = Pick<Profile, "role" | "is_active">;

export function canManageProjects(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}
