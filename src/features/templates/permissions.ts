// Who may upload template versions, create templates and set the active
// version. Mirrors RLS templates_insert/update, template_versions_insert and
// the templates bucket's insert policy (migration 0006): admin and designer.
// Everyone signed in may READ templates and download them.
import type { Profile } from "@/lib/supabase/dal"; // type-only: safe anywhere

type Actor = Pick<Profile, "role" | "is_active">;

export function canWriteTemplates(user: Actor): boolean {
  return user.is_active && (user.role === "admin" || user.role === "designer");
}
