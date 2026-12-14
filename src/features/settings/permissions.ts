// Tool settings (photo quality, CC list): admin only. Mirrors RLS
// app_settings_select / app_settings_update (migration 0006).
import type { Profile } from "@/lib/supabase/dal"; // type-only: safe anywhere

export function canManageToolSettings(user: Pick<Profile, "role" | "is_active">): boolean {
  return user.is_active && user.role === "admin";
}
