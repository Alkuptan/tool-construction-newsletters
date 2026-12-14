// Past cycles (screen 11): closed and archived cycles, read only. Admin,
// client relations, viewer. The open cycle is on Units.
import { redirect } from "next/navigation";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDay } from "@/lib/format";
import { canSeeCycleData } from "@/features/cycles/permissions";
import { listPastCycles } from "@/features/cycles/queries";

export default async function PastCyclesPage() {
  const user = await requireSessionPage();
  if (!canSeeCycleData(user)) redirect("/templates");
  const cycles = await listPastCycles();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Past cycles"
        description="Closed and archived quarters: their units, newsletters and PDFs. Nothing here can be changed."
      />
      <Card>
        <CardContent>
          {cycles.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No past cycle yet. A cycle shows here once the admin closes it.
            </p>
          ) : (
            <ul className="divide-y" data-testid="past-cycles">
              {cycles.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <Link href={`/cycles/${c.id}`} className="w-28 font-medium hover:underline">
                    {c.periodLabel}
                  </Link>
                  <Badge variant="secondary">
                    {c.state === "archived" ? "Archived" : "Closed"}
                  </Badge>
                  <span className="flex-1 text-muted-foreground">
                    {c.units} unit{c.units === 1 ? "" : "s"} · {c.sent} sent · {c.withPdf} PDF
                    {c.withPdf === 1 ? "" : "s"}
                    {c.state === "archived"
                      ? ` · archived ${formatDay(c.archivedAt)}`
                      : c.closedAt
                        ? ` · closed ${formatDay(c.closedAt)}`
                        : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
