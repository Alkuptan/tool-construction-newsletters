// Photo intake (screen 5): admin and client relations.
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { getOpenCycle } from "@/features/cycles/queries";
import { getIntakeData } from "@/features/units/queries";
import { PhotoIntake } from "@/features/units/components/photo-intake";

export default async function PhotosPage() {
  await requireRolePage("admin", "client_relations");
  const cycle = await getOpenCycle();
  if (!cycle) {
    return (
      <PageHeader
        title="Photos"
        description="No cycle is open. It opens when the quarter's Excel is imported."
      />
    );
  }
  const data = await getIntakeData(cycle);
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Photos — ${cycle.periodLabel}`}
        description={`${data.units.length} units; ${data.withPhotos.length} already have photos.`}
      />
      <PhotoIntake cycleId={cycle.id} data={data} />
    </div>
  );
}
