// Home — the 8am screen for admin, client relations and viewers: this
// cycle's units by project, things needing attention, and (admin) storage.
// Designers start on Templates instead.
import { redirect } from "next/navigation";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBytes, formatDayTime } from "@/lib/format";
import { getCycleOverview, getOpenCycle, getStorageUse } from "@/features/cycles/queries";
import { canManageCycles, canSeeCycleData, canSeeStorage } from "@/features/cycles/permissions";
import { listTemplates } from "@/features/templates/queries";

/** Supabase's free plan: 1 GB of files (DECISIONS / PROJECT.md graduation triggers). */
const FREE_STORAGE_BYTES = 1024 ** 3;

export default async function HomePage() {
  const user = await requireSessionPage();
  if (!canSeeCycleData(user)) redirect("/templates");
  const isAdmin = canManageCycles(user);

  const [cycle, templates, storage] = await Promise.all([
    getOpenCycle(),
    listTemplates(),
    canSeeStorage(user) ? getStorageUse() : Promise.resolve(null),
  ]);
  const overview = cycle ? await getCycleOverview(cycle.id) : null;

  const attention: { text: string; href?: string }[] = [];
  if (overview?.unknownProject) {
    attention.push({
      text: `${overview.unknownProject} unit${overview.unknownProject === 1 ? "" : "s"} with a project name the tool does not know.`,
      href: isAdmin ? "/projects" : undefined,
    });
  }
  for (const t of templates) {
    const active = t.versions.find((v) => v.id === t.activeVersionId);
    if (!active && (t.isDefault || t.projects.length)) {
      attention.push({
        text: `The ${t.name} template has no version yet.`,
        href: `/templates/${t.id}`,
      });
    } else if (active?.report.problems.length) {
      attention.push({
        text: `The ${t.name} template has ${active.report.problems.length} problem(s).`,
        href: `/templates/${t.id}`,
      });
    }
  }
  const usedBytes = storage?.reduce((sum, s) => sum + s.bytes, 0) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={cycle ? `Cycle ${cycle.periodLabel}` : "No cycle open"}
        description={
          cycle
            ? cycle.importFileName
              ? `From ${cycle.importFileName}, applied ${formatDayTime(cycle.importAppliedAt)}.`
              : undefined
            : "A cycle opens when the quarter's Excel is imported."
        }
      />

      {!cycle && isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle>Start the quarter</CardTitle>
            <CardDescription>
              <Link href="/import" className="underline">
                Upload the units Excel
              </Link>{" "}
              to open the cycle.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {overview ? (
        <div className="grid grid-cols-3 gap-3" data-testid="cycle-stats">
          {(
            [
              ["Units", overview.units - overview.notThisQuarter],
              ["Not this quarter", overview.notThisQuarter],
              ["Unknown project", overview.unknownProject],
            ] as const
          ).map(([label, n]) => (
            <Card key={label} className="py-4">
              <CardContent className="px-4">
                <p className="text-2xl font-semibold">{n}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {attention.length ? (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {attention.map((a) => (
                <li key={a.text}>
                  {a.href ? (
                    <Link href={a.href} className="underline underline-offset-2">
                      {a.text}
                    </Link>
                  ) : (
                    a.text
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {overview && overview.byProject.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Units by project</CardTitle>
          </CardHeader>
          <CardContent>
            <Table data-testid="units-by-project">
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">Units</TableHead>
                  <TableHead className="text-right">Not this quarter</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.byProject.map((p) => (
                  <TableRow key={p.projectId ?? p.projectName}>
                    <TableCell>
                      {p.projectName}
                      {p.projectId ? "" : " (unknown project)"}
                    </TableCell>
                    <TableCell className="text-right">{p.units - p.notThisQuarter}</TableCell>
                    <TableCell className="text-right">{p.notThisQuarter || ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {storage ? (
        <Card>
          <CardHeader>
            <CardTitle>Storage used</CardTitle>
            <CardDescription>
              {formatBytes(usedBytes)} of the free plan&apos;s 1 GB. Closing and archiving a cycle
              removes its unused photos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="h-2 overflow-hidden rounded bg-muted">
              <div
                className="h-full bg-primary"
                style={{ width: `${Math.min(100, (usedBytes / FREE_STORAGE_BYTES) * 100)}%` }}
              />
            </div>
            {storage.map((s) => (
              <p key={s.bucket} className="text-muted-foreground">
                {s.bucket}: {s.files} file{s.files === 1 ? "" : "s"}, {formatBytes(s.bytes)}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
