// The four kinds of people and how the screens name them (docs/SPEC.md).
// `member` is the read-only role, shown as "Viewer" (DECISIONS 0009).
import type { Enums } from "@/lib/supabase/database.types";

export type AppRole = Enums<"app_role">;

export const APP_ROLES = [
  "admin",
  "designer",
  "client_relations",
  "member",
] as const satisfies readonly AppRole[];

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  designer: "Designer",
  client_relations: "Client relations",
  member: "Viewer",
};
