// Import (admin): upload the quarter's Excel → preview → apply; and the
// cycles, with close / re-open / archive.
import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDayTime } from "@/lib/format";
import { listCycles, listImports } from "@/features/cycles/queries";
import { ExcelUpload } from "@/features/cycles/components/excel-upload";
import { CycleStateButton } from "@/features/cycles/components/import-buttons";
import { ArchiveCycleButton } from "@/features/cycles/components/archive-cycle";

const STATUS: Record<string, string> = {
  staged: "Waiting",
  applied: "Applied",
  discarded: "Discarded",
};
const STATE: Record<string, string> = { open: "Open", closed: "Closed", archived: "Archived" };

export default async function ImportPage() {
  await requireRolePage("admin");
  const [cycles, imports] = await Promise.all([listCycles(), listImports()]);
  const open = cycles.find((c) => c.state === "open");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import"
        description="Upload the quarter's Excel. You see what would change before anything is saved."
      />
      <Card>
        <CardHeader>
          <CardTitle>Upload the units Excel</CardTitle>
          <CardDescription>
            The Per Unit, 1Y Delivery and Per Project sheets are read by their column headers.
            {open ? ` Uploading for ${open.periodLabel} updates the open cycle.` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ExcelUpload suggestedPeriod={open?.periodLabel ?? null} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cycles</CardTitle>
          <CardDescription>
            Only one cycle is open at a time. Archiving a closed cycle removes the photos not chosen
            and the converted PowerPoints, to free storage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {cycles.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No cycle yet: applying an import opens one.
            </p>
          ) : (
            <ul className="divide-y" data-testid="cycles">
              {cycles.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <span className="w-24 font-medium">{c.periodLabel}</span>
                  <Badge variant={c.state === "open" ? "default" : "secondary"}>
                    {STATE[c.state]}
                  </Badge>
                  <span className="flex-1 text-muted-foreground">
                    {c.importFileName
                      ? `${c.importFileName}, applied ${formatDayTime(c.importAppliedAt)}`
                      : ""}
                  </span>
                  {c.state !== "archived" ? (
                    <CycleStateButton cycleId={c.id} state={c.state} label={c.periodLabel} />
                  ) : (
                    <span className="text-muted-foreground">
                      archived {formatDayTime(c.archivedAt)}
                    </span>
                  )}
                  {c.state === "closed" ? (
                    <ArchiveCycleButton cycleId={c.id} label={c.periodLabel} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {imports.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent uploads</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {imports.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-3 py-2">
                  <Link href={`/import/${i.id}`} className="font-medium hover:underline">
                    {i.fileName}
                  </Link>
                  <span>{i.periodLabel}</span>
                  <Badge variant={i.status === "staged" ? "default" : "secondary"}>
                    {STATUS[i.status]}
                  </Badge>
                  <span className="text-muted-foreground">
                    {formatDayTime(i.stagedAt)}
                    {i.stagedBy ? ` · ${i.stagedBy}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
