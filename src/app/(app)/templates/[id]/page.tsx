import { notFound } from "next/navigation";
import { z } from "zod";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TEMPLATE_FIELDS } from "@/lib/merge/fields";
import { formatBytes, formatDayTime } from "@/lib/format";
import { currentExcelHeaders, getTemplate } from "@/features/templates/queries";
import { canWriteTemplates } from "@/features/templates/permissions";
import { ReportView } from "@/features/templates/components/report-view";
import { UploadVersion } from "@/features/templates/components/upload-version";
import {
  DownloadVersionButton,
  SetActiveButton,
} from "@/features/templates/components/version-buttons";

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireSessionPage();
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const template = await getTemplate(id);
  if (!template) notFound();
  const canWrite = canWriteTemplates(user);
  const headers = canWrite ? await currentExcelHeaders() : [];
  const nextVersion = Math.max(0, ...template.versions.map((v) => v.versionNo)) + 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${template.name} template`}
        description={
          template.isDefault
            ? "The default: used by every project that has no template of its own."
            : template.projects.length
              ? `Used by ${template.projects.join(", ")}.`
              : "Not linked to a project yet (an admin links it on the Projects screen)."
        }
      />

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Upload a new version</CardTitle>
            <CardDescription>
              The tool checks it and shows what it found before saving. Older versions are kept.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UploadVersion
              templateId={template.id}
              nextVersion={nextVersion}
              excelHeaders={headers}
            />
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-4">
        <h2 className="font-heading text-lg font-semibold">Versions</h2>
        {template.versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No version uploaded yet.</p>
        ) : null}
        {template.versions.map((v) => {
          const active = v.id === template.activeVersionId;
          return (
            <Card key={v.id} data-testid="template-version">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  Version {v.versionNo}
                  {active ? <Badge>In use</Badge> : null}
                </CardTitle>
                <CardDescription>
                  {v.fileName} · {formatBytes(v.fileSize)} · uploaded {formatDayTime(v.uploadedAt)}
                  {v.uploadedBy ? ` by ${v.uploadedBy}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ReportView report={v.report} />
                <div className="flex flex-wrap gap-2">
                  <DownloadVersionButton versionId={v.id} />
                  {canWrite && !active ? (
                    <SetActiveButton templateId={template.id} versionId={v.id} />
                  ) : null}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Fields you can use</CardTitle>
          <CardDescription>
            Type them in any text box, with the braces. Any column of the quarter&apos;s Excel also
            works, by its header name.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {TEMPLATE_FIELDS.map((f) => (
              <li key={f.name}>
                <code className="font-mono">{`{{${f.name}}}`}</code>{" "}
                <span className="text-muted-foreground">— {f.meaning}</span>
              </li>
            ))}
          </ul>
          {headers.length ? (
            <p className="mt-3 text-sm text-muted-foreground">
              This quarter&apos;s Excel columns: {headers.map((h) => `{{${h}}}`).join(" · ")}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
