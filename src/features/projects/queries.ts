import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ProjectForMatching } from "@/lib/import/project-match";

export type ProjectRow = {
  id: string;
  name: string;
  unitPattern: string | null;
  templateId: string | null;
  templateName: string | null;
  aliases: string[];
};

/** All projects in their usual order, with aliases and template name. Everyone signed in may read. */
export async function listProjects(): Promise<ProjectRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(
      "id, name, unit_pattern, template_id, sort_order, project_aliases(alias), template:templates!projects_template_id_fkey(name)",
    )
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return data.map((p) => ({
    id: p.id,
    name: p.name,
    unitPattern: p.unit_pattern,
    templateId: p.template_id,
    templateName: p.template?.name ?? null,
    aliases: p.project_aliases.map((a) => a.alias).sort((a, b) => a.localeCompare(b)),
  }));
}

export function forMatching(projects: ProjectRow[]): ProjectForMatching[] {
  return projects.map((p) => ({
    id: p.id,
    name: p.name,
    unitPattern: p.unitPattern,
    aliases: p.aliases,
  }));
}

export type UnmatchedName = { name: string; units: number };

/** Excel project names in the open cycle that match no project (admin screen). */
export async function listUnmatchedNames(cycleId: string): Promise<UnmatchedName[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cycle_units")
    .select("project_name")
    .eq("cycle_id", cycleId)
    .eq("removed", false)
    .is("project_id", null);
  if (error) throw error;
  const counts = new Map<string, number>();
  for (const u of data) {
    const name = u.project_name || "(no project)";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, units]) => ({ name, units })).sort((a, b) => b.units - a.units);
}

export type ProjectFigure = {
  projectId: string | null;
  projectName: string;
  header: string;
  poc: number | null;
  description: string;
};

export async function listProjectFigures(cycleId: string): Promise<ProjectFigure[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_figures")
    .select("project_id, project_name, header, poc, description")
    .eq("cycle_id", cycleId)
    .eq("removed", false)
    .order("project_name");
  if (error) throw error;
  return data.map((f) => ({
    projectId: f.project_id,
    projectName: f.project_name,
    header: f.header,
    poc: f.poc,
    description: f.description,
  }));
}
