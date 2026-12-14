// Who may add, change or remove unit owners (clients). Mirrors RLS
// clients_insert/update/delete (migration 0009): admin and client relations.
// Reading them is canSeeCycleData (admin, client relations, viewer).
export { canWorkCycle as canManageClients } from "@/features/units/permissions";
