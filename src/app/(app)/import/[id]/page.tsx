// The import preview: what applying this Excel would change. Nothing is
// written until Apply.
import { notFound } from "next/navigation";
import { z } from "zod";
import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDayTime } from "@/lib/format";
import { getImport } from "@/features/cycles/queries";
import { ApplyImportButtons } from "@/features/cycles/components/import-buttons";

function List({ title, items, testId }: { title: string; items: string[]; testId?: string }) {
  if (!items.length) return null;
  return (
    <details className="rounded-md border p-3" data-testid={testId}>
      <summary className="cursor-pointer font-medium">
        {title} ({items.length})
      </summary>
      <ul className="mt-2 columns-2 gap-6 text-sm sm:columns-3">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </details>
  );
}

export default async function ImportPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRolePage("admin");
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const row = await getImport(id);
  if (!row) notFound();
  const s = row.summary;
  const staged = row.status === "staged";

  const stats: [string, number][] = [
    ["Units in the Excel", s.totalUnits],
    ["New", s.newUnits.length],
    ["Changed", s.changed.length],
    ["Removed", s.removed.length],
    ["Unchanged", s.unchanged],
    ["Not this quarter", s.notThisQuarter.length],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${row.fileName}`}
        description={`${s.cycleAction === "new" ? `Opens cycle ${s.periodLabel}` : `Updates cycle ${s.periodLabel}`} · uploaded ${formatDayTime(row.stagedAt)}${row.stagedBy ? ` by ${row.stagedBy}` : ""}`}
      />

      {!staged ? (
        <p className="rounded-md border bg-muted/40 p-3 text-sm">
          This upload was{" "}
          {row.status === "applied" ? `applied ${formatDayTime(row.appliedAt)}` : "discarded"}.{" "}
          <Link href="/import" className="underline">
            Back to Import
          </Link>
        </p>
      ) : null}

      {staged && s.blockedReason ? (
        <p
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          data-testid="blocked"
        >
          {s.blockedReason}
        </p>
      ) : null}

      <div
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        data-testid="import-stats"
      >
        {stats.map(([label, n]) => (
          <Card key={label} className="py-4">
            <CardContent className="px-4">
              <p className="text-2xl font-semibold">{n}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {s.unknownProjects.length ||
      s.duplicates.length ||
      s.warnings.length ||
      s.unknownFigureProjects.length ? (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader>
            <CardTitle>Check these</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {s.unknownProjects.map((p) => (
              <p key={p.name}>
                <span className="font-medium">“{p.name}”</span> ({p.units} unit
                {p.units === 1 ? "" : "s"}) matches no project. You can apply anyway and add it as
                another name on the Projects screen.
              </p>
            ))}
            {s.unknownFigureProjects.length ? (
              <p>Per Project rows that match no project: {s.unknownFigureProjects.join(", ")}.</p>
            ) : null}
            {s.duplicates.map((d) => (
              <p key={`${d.unitCode}-${d.dropped}`}>
                <span className="font-medium">{d.unitCode}</span> is on both {d.kept} and{" "}
                {d.dropped}: the {d.kept} row is kept.
              </p>
            ))}
            {s.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-2">
        <List title="New units" items={s.newUnits} testId="new-units" />
        <List
          title="Changed units"
          items={s.changed.map((c) => `${c.unitCode}: ${c.fields.join(", ")}`)}
        />
        <List title="Removed (no longer in the Excel)" items={s.removed} />
        <List title="Not this quarter (Export = No)" items={s.notThisQuarter} />
      </div>

      {staged ? <ApplyImportButtons importId={row.id} canApply={!s.blockedReason} /> : null}
    </div>
  );
}
