// Clients (screen 8): every unit's owner emails, kept across quarters.
// Admin and client relations edit; viewers read; designers never see them.
import { redirect } from "next/navigation";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { canSeeCycleData } from "@/features/cycles/permissions";
import { listClients } from "@/features/clients/queries";
import { canManageClients } from "@/features/clients/permissions";
import { ClientsManager } from "@/features/clients/components/clients-manager";

export default async function ClientsPage() {
  const user = await requireSessionPage();
  if (!canSeeCycleData(user)) redirect("/templates");
  const clients = await listClients();
  const units = new Set(clients.map((c) => c.unitKey)).size;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients"
        description={`${clients.length} email(s) for ${units} unit(s). The Outlook drafts go to the To addresses; CC addresses and the CC list in Settings are copied.`}
      />
      <ClientsManager clients={clients} canEdit={canManageClients(user)} />
    </div>
  );
}
