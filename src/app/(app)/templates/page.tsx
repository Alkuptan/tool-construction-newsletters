// Templates — the designers' 8am screen. Everyone signed in may look;
// admins and designers upload versions and choose the one in use.
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay } from "@/lib/format";
import { listTemplates } from "@/features/templates/queries";
import { canWriteTemplates } from "@/features/templates/permissions";
import { NewTemplateDialog } from "@/features/templates/components/new-template-dialog";

export default async function TemplatesPage() {
  const user = await requireSessionPage();
  const templates = await listTemplates();
  const canWrite = canWriteTemplates(user);

  return (
    <>
      <PageHeader
        title="Templates"
        description="Each project's PowerPoint design. Upload a new version any time; the tool fills in the {{fields}} and Image 1, Image 2 … and never changes the design."
      >
        {canWrite ? <NewTemplateDialog /> : null}
      </PageHeader>
      <div className="grid gap-4 md:grid-cols-2">
        {templates.map((t) => {
          const active = t.versions.find((v) => v.id === t.activeVersionId) ?? null;
          const problems = active?.report.problems.length ?? 0;
          return (
            <Link
              key={t.id}
              href={`/templates/${t.id}`}
              className="block"
              data-testid="template-card"
            >
              <Card className="h-full transition-colors hover:bg-muted/40">
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    {t.name}
                    {t.isDefault ? <Badge variant="secondary">Default</Badge> : null}
                    {!active ? (
                      <Badge variant="destructive">No version yet</Badge>
                    ) : problems ? (
                      <Badge variant="destructive">
                        {problems} problem{problems === 1 ? "" : "s"}
                      </Badge>
                    ) : (
                      <Badge variant="outline">Checked</Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    {active
                      ? `In use: version ${active.versionNo}, uploaded ${formatDay(active.uploadedAt)}${active.uploadedBy ? ` by ${active.uploadedBy}` : ""}`
                      : "Upload the PowerPoint to start using it."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  {t.isDefault
                    ? "Used by every project that has no template of its own."
                    : t.projects.length
                      ? `Projects: ${t.projects.join(", ")}`
                      : "Not linked to a project yet."}
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </>
  );
}
