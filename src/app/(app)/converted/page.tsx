// Converted files (screen 9): admin and client relations drop the PDFs and
// JPEGs PowerPoint made; each pair goes to its unit.
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { getOpenCycle } from "@/features/cycles/queries";
import { getBoard } from "@/features/units/queries";
import { ConvertedIntake, type ConvertUnit } from "@/features/units/components/converted-intake";

export default async function ConvertedPage() {
  await requireRolePage("admin", "client_relations");
  const cycle = await getOpenCycle();
  if (!cycle) {
    return (
      <PageHeader
        title="Converted files"
        description="No cycle is open. It opens when the quarter's Excel is imported."
      />
    );
  }
  const board = await getBoard(cycle);
  const units: ConvertUnit[] = board.map((u) => {
    const nl = u.newsletter;
    const why = !nl
      ? "No newsletter generated yet."
      : nl.stage === "sent"
        ? "Already sent."
        : nl.outOfDate
          ? "Out of date: generate it again first."
          : "";
    return { id: u.id, unit_code: u.unitCode, canReceive: !why, why };
  });
  const waiting = board.filter((u) => u.stage === "generated").length;
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Converted files — ${cycle.periodLabel}`}
        description={`${waiting} newsletter(s) generated and waiting for their PDF and JPEG.`}
      />
      <ConvertedIntake cycleId={cycle.id} units={units} />
    </div>
  );
}
