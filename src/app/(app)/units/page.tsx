// Units (screen 3): the open cycle's units, filters, select many → generate
// or download. Admin, client relations, viewer.
import { redirect } from "next/navigation";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { getOpenCycle } from "@/features/cycles/queries";
import { canSeeCycleData } from "@/features/cycles/permissions";
import { getBoard, STAGE_LABEL } from "@/features/units/queries";
import { canWorkCycle } from "@/features/units/permissions";
import { UnitsTable, type UnitListRow } from "@/features/units/components/units-table";

export default async function UnitsPage() {
  const user = await requireSessionPage();
  if (!canSeeCycleData(user)) redirect("/templates");
  const cycle = await getOpenCycle();
  if (!cycle) {
    return (
      <PageHeader
        title="Units"
        description="No cycle is open. It opens when the quarter's Excel is imported."
      />
    );
  }
  const board = await getBoard(cycle);
  const rows: UnitListRow[] = board.map((u) => ({
    id: u.id,
    unitCode: u.unitCode,
    projectName: u.projectName,
    stage: u.stage,
    stageLabel: STAGE_LABEL[u.stage],
    outOfDate: !!u.newsletter?.outOfDate,
    photos: u.photos.length,
    framesFilled: u.framesFilled,
    framesNeeded: u.framesNeeded,
    problems: u.problems,
    hasNewsletter: !!u.newsletter,
  }));
  const canWork = canWorkCycle(user);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Units — ${cycle.periodLabel}`}
        description="Every unit of the cycle, its photos and its newsletter."
      >
        {canWork ? (
          <Button variant="outline" asChild>
            <Link href="/photos">Upload photos</Link>
          </Button>
        ) : null}
      </PageHeader>
      <UnitsTable rows={rows} canWork={canWork} periodLabel={cycle.periodLabel} />
    </div>
  );
}
