// One unit of a past cycle (read only): its newsletter (JPEG, PDF), the
// chosen photos, the dates, and the Excel data. Admin, client relations, viewer.
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay, formatDayTime } from "@/lib/format";
import { formatIsoDay, formatPercent } from "@/lib/merge/text";
import { canSeeCycleData } from "@/features/cycles/permissions";
import { getPastCycle } from "@/features/cycles/queries";
import { pastStage } from "@/features/cycles/past";
import { getUnit, pptxLink } from "@/features/units/queries";
import { StageBadge } from "@/features/units/components/units-table";

export default async function PastUnitPage({
  params,
}: {
  params: Promise<{ id: string; unitId: string }>;
}) {
  const user = await requireSessionPage();
  if (!canSeeCycleData(user)) redirect("/templates");
  const { id, unitId } = await params;
  if (!z.guid().safeParse(id).success || !z.guid().safeParse(unitId).success) notFound();
  const cycle = await getPastCycle(id);
  if (!cycle) notFound();
  const unit = await getUnit(cycle, unitId);
  if (!unit) notFound();
  const nl = unit.newsletter;
  const stage = pastStage(unit);
  const pptxUrl = nl && !nl.pptxRemoved && !unit.pdfUrl ? await pptxLink(nl.storagePath) : null;
  const chosen = unit.photos
    .filter((p) => p.slot !== null)
    .sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));

  const data: [string, string][] = [
    ["Project", unit.projectName],
    ["Progress", formatPercent(unit.poc)],
    ["Status (Top Description)", unit.statusText],
    ["Description (Bottom Description)", unit.description],
    ["Delivery date", unit.deliveryDate ? formatIsoDay(unit.deliveryDate) : unit.deliveryText],
    ["Sheet", unit.sourceSheet],
    ["Newsletter this quarter", unit.exportThisQuarter ? "Yes" : "No"],
    ...Object.entries(unit.extra).map(([k, v]) => [k, String(v ?? "")] as [string, string]),
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={unit.unitCode} description={`${unit.projectName} · ${cycle.periodLabel}`}>
        {stage.stage ? (
          <StageBadge stage={stage.stage} label={stage.label} />
        ) : (
          <Badge variant="outline">{stage.label}</Badge>
        )}
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>Newsletter</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {nl ? (
            <ul className="space-y-0.5 text-sm text-muted-foreground" data-testid="journey-dates">
              <li>Generated {formatDayTime(nl.generatedAt)}</li>
              {nl.convertedAt ? <li>Converted {formatDayTime(nl.convertedAt)}</li> : null}
              {nl.approvedAt ? (
                <li>
                  Approved {formatDayTime(nl.approvedAt)}
                  {nl.approvedBy ? ` by ${nl.approvedBy}` : ""}
                </li>
              ) : null}
              {nl.draftAt ? <li>Outlook draft made {formatDayTime(nl.draftAt)}</li> : null}
              {nl.sentAt ? <li>Sent {formatDay(nl.sentAt)}</li> : null}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No newsletter was made for this unit.</p>
          )}
          {unit.jpgUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element -- private signed link */
            <img
              src={unit.jpgUrl}
              alt={`${unit.unitCode} newsletter`}
              className="max-h-[36rem] rounded border"
              data-testid="converted-jpg"
            />
          ) : null}
          <div className="flex flex-wrap gap-4 text-sm">
            {unit.pdfUrl ? (
              <a
                href={unit.pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2"
              >
                Open the PDF
              </a>
            ) : null}
            {pptxUrl ? (
              <a href={pptxUrl} className="underline underline-offset-2">
                Download the PowerPoint
              </a>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Photos used</CardTitle>
        </CardHeader>
        <CardContent>
          {chosen.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="past-photos">
              {chosen.map((p) => (
                <li key={p.id} className="space-y-1 text-sm">
                  {p.url ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- private signed link */
                    <img
                      src={p.url}
                      alt={p.fileName}
                      className="aspect-[4/3] w-full rounded border object-cover"
                    />
                  ) : null}
                  <p>
                    Image {p.slot} · {p.fileName}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No photo was chosen for this unit.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data from the Excel</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[14rem_1fr]">
            {data.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="whitespace-pre-wrap">{v || "—"}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <p className="text-sm">
        <Link href={`/cycles/${cycle.id}`} className="underline underline-offset-2">
          ← All units of {cycle.periodLabel}
        </Link>
      </p>
    </div>
  );
}
