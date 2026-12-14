// One past cycle's units (read only). Admin, client relations, viewer.
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { canSeeCycleData } from "@/features/cycles/permissions";
import { getPastCycle } from "@/features/cycles/queries";
import { getPastUnits } from "@/features/units/queries";
import { PastUnitsTable } from "@/features/cycles/components/past-units-table";

export default async function PastCyclePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireSessionPage();
  if (!canSeeCycleData(user)) redirect("/templates");
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const cycle = await getPastCycle(id);
  if (!cycle) notFound();
  const rows = await getPastUnits(cycle);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Units — ${cycle.periodLabel}`}
        description={`${cycle.state === "archived" ? "Archived" : "Closed"} cycle. Read only.`}
      />
      <PastUnitsTable cycleId={cycle.id} periodLabel={cycle.periodLabel} rows={rows} />
      <p className="text-sm">
        <Link href="/cycles" className="underline underline-offset-2">
          ← All past cycles
        </Link>
      </p>
    </div>
  );
}
