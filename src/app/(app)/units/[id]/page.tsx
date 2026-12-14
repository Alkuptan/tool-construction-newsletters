// Unit page (screen 4): the unit's data, its photos with the Image 1 / 2 / …
// picker, and its newsletter. Admin, client relations, viewer.
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay, formatDayTime } from "@/lib/format";
import { formatIsoDay, formatPercent } from "@/lib/merge/text";
import { getOpenCycle } from "@/features/cycles/queries";
import { canSeeCycleData } from "@/features/cycles/permissions";
import { getUnit, getUploadSettings, listUnitCodes, STAGE_LABEL } from "@/features/units/queries";
import { canReopen, canWorkCycle } from "@/features/units/permissions";
import { UnitJourney } from "@/features/units/components/unit-journey";
import { ClientsManager } from "@/features/clients/components/clients-manager";
import { StageBadge } from "@/features/units/components/units-table";
import { UnitPhotos } from "@/features/units/components/unit-photos";
import { UnitNewsletterButtons } from "@/features/units/components/unit-newsletter";

export default async function UnitPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireSessionPage();
  if (!canSeeCycleData(user)) redirect("/templates");
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const cycle = await getOpenCycle();
  if (!cycle) notFound();
  const unit = await getUnit(cycle, id);
  if (!unit) notFound();
  const canWork = canWorkCycle(user);
  const [uploadSettings, unitCodes] = canWork
    ? await Promise.all([getUploadSettings(), listUnitCodes(cycle)])
    : [null, []];
  const frames = [...new Set((unit.template?.frames ?? []).map((f) => f.n))].sort((a, b) => a - b);
  const nl = unit.newsletter;

  const data: [string, string][] = [
    ["Project", unit.projectName + (unit.knownProject ? "" : " (unknown project)")],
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
        <StageBadge
          stage={unit.stage}
          label={STAGE_LABEL[unit.stage]}
          outOfDate={!!nl?.outOfDate}
        />
      </PageHeader>

      {unit.problems.length ? (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardContent>
            <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="unit-problems">
              {unit.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Photos</CardTitle>
          <CardDescription>
            {frames.length
              ? `The ${unit.template?.name} template has ${frames.length} photo frame${frames.length === 1 ? "" : "s"}. ${canWork ? "Choose which photo goes in each." : ""}`
              : "No template version to use yet."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UnitPhotos
            unitId={unit.id}
            unitCode={unit.unitCode}
            cycleId={cycle.id}
            photos={unit.photos.map((p) => ({
              id: p.id,
              url: p.url,
              fileName: p.fileName,
              sourcePath: p.sourcePath,
              takenAt: p.takenAt,
              slot: p.slot,
              sharedWith: p.sharedWith,
            }))}
            frames={frames}
            canWork={canWork}
            uploadSettings={uploadSettings}
            unitCodes={unitCodes}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Newsletter</CardTitle>
          <CardDescription>
            {nl
              ? `${nl.fileName}, generated ${formatDayTime(nl.generatedAt)}${nl.outOfDate ? " — out of date: generate it again." : "."}`
              : unit.template
                ? `Not generated yet. Uses the ${unit.template.name} template (version ${unit.template.versionNo}).`
                : "Not generated yet."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <UnitNewsletterButtons
            unitId={unit.id}
            canGenerate={
              canWork &&
              unit.exportThisQuarter &&
              unit.stage !== "sent" &&
              !!unit.template &&
              (unit.framesFilled > 0 || unit.framesNeeded === 0)
            }
            hasNewsletter={!!nl}
            generateLabel={nl ? "Generate again" : "Generate"}
          />
          {nl?.emptyFields.length ? (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              These fields came out empty: {nl.emptyFields.join(", ")}.
            </p>
          ) : null}
          {nl?.framesWithoutPhoto.length ? (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              These frames kept the template&apos;s picture:{" "}
              {nl.framesWithoutPhoto.map((n) => `Image ${n}`).join(", ")}.
            </p>
          ) : null}
          {nl ? (
            <ul className="space-y-0.5 text-sm text-muted-foreground" data-testid="journey-dates">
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
          ) : null}
          {unit.jpgUrl ? (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- private signed link */}
              <img
                src={unit.jpgUrl}
                alt={`${unit.unitCode} newsletter`}
                className="max-h-[36rem] rounded border"
                data-testid="converted-jpg"
              />
              {unit.pdfUrl ? (
                <a
                  href={unit.pdfUrl}
                  className="text-sm underline underline-offset-2"
                  target="_blank"
                  rel="noreferrer"
                >
                  Open the PDF
                </a>
              ) : null}
            </div>
          ) : nl && !nl.outOfDate && nl.stage === "generated" ? (
            <p className="text-sm text-muted-foreground">
              Next: download the PPTX, convert it with PowerPoint and{" "}
              <Link href="/converted" className="underline underline-offset-2">
                drop the PDF and JPEG back
              </Link>
              .
            </p>
          ) : null}
          <UnitJourney
            unitId={unit.id}
            unitCode={unit.unitCode}
            stage={unit.stage}
            canWork={canWork}
            canReopen={canReopen(user)}
            hasClientEmail={unit.clients.some((c) => c.role === "to")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Clients</CardTitle>
          <CardDescription>
            Who the Outlook draft goes to. Kept for the next quarters.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClientsManager
            clients={unit.clients.map((c) => ({ ...c, unitCode: unit.unitCode }))}
            canEdit={canWork}
            unitCode={unit.unitCode}
          />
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
        <Link href="/units" className="underline underline-offset-2">
          ← All units
        </Link>
      </p>
    </div>
  );
}
