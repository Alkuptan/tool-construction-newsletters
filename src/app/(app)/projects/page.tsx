// Projects (admin): other names, unit-code pattern, template, and this
// cycle's project figures from the "Per Project" sheet.
import { requireRolePage } from "@/lib/supabase/dal";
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
import { formatPercent } from "@/lib/merge/text";
import { listProjectFigures, listProjects, listUnmatchedNames } from "@/features/projects/queries";
import { listTemplates } from "@/features/templates/queries";
import { getOpenCycle } from "@/features/cycles/queries";
import { ProjectDialog } from "@/features/projects/components/project-dialog";
import { UnmatchedName } from "@/features/projects/components/unmatched-names";

export default async function ProjectsPage() {
  await requireRolePage("admin");
  const [projects, templates, cycle] = await Promise.all([
    listProjects(),
    listTemplates(),
    getOpenCycle(),
  ]);
  const [figures, unmatched] = cycle
    ? await Promise.all([listProjectFigures(cycle.id), listUnmatchedNames(cycle.id)])
    : [[], []];
  const figureFor = (id: string) => figures.find((f) => f.projectId === id);
  const templateOptions = templates.map((t) => ({
    id: t.id,
    name: t.name,
    isDefault: t.isDefault,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        description="Which names the Excel and photo folders use for each project, and which template it uses."
      >
        <ProjectDialog templates={templateOptions} />
      </PageHeader>

      {unmatched.length ? (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader>
            <CardTitle>Names in {cycle?.periodLabel} that match no project</CardTitle>
            <CardDescription>
              Add each as another name of the right project; its units are matched straight away.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2" data-testid="unmatched-names">
              {unmatched.map((u) => (
                <UnmatchedName
                  key={u.name}
                  name={u.name}
                  units={u.units}
                  projects={projects.map((p) => ({ id: p.id, name: p.name }))}
                />
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Project</TableHead>
            <TableHead>Other names</TableHead>
            <TableHead>Unit pattern</TableHead>
            <TableHead>Template</TableHead>
            <TableHead>{cycle ? `${cycle.periodLabel} progress` : "Progress"}</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((p) => {
            const f = figureFor(p.id);
            return (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell className="max-w-64 text-sm whitespace-normal text-muted-foreground">
                  {p.aliases.join(", ")}
                </TableCell>
                <TableCell className="font-mono text-xs">{p.unitPattern}</TableCell>
                <TableCell>
                  {p.templateName ?? (
                    <span className="text-muted-foreground">Default template</span>
                  )}
                </TableCell>
                <TableCell className="max-w-72 text-sm whitespace-normal">
                  {f ? (
                    <>
                      <span className="font-medium">{formatPercent(f.poc)}</span>
                      {f.header ? ` · ${f.header}` : ""}
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <ProjectDialog project={p} templates={templateOptions} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
