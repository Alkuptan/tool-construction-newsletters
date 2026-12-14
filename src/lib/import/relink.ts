import "server-only";

// Units and project figures of the OPEN cycle that matched no project are
// matched again with the current names, aliases and unit-code patterns. Run
// after a project's names change (Projects screen) and after an import is
// applied: an import is matched when it is uploaded, so a name added between
// upload and Apply would otherwise be lost. Units already linked to a project
// are left as they are. RLS applies (the caller's own client; admin writes).
import type { createClient } from "@/lib/supabase/server";
import { matchProject, matchProjectByName } from "./project-match";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** How many units were linked to a project. */
export async function relinkOpenCycle(supabase: Supabase): Promise<number> {
  const { data: cycle, error: cycleError } = await supabase
    .from("cycles")
    .select("id")
    .eq("state", "open")
    .maybeSingle();
  if (cycleError) throw cycleError;
  if (!cycle) return 0;

  const { data: projects, error: projError } = await supabase
    .from("projects")
    .select("id, name, unit_pattern, project_aliases(alias)")
    .order("sort_order")
    .order("name");
  if (projError) throw projError;
  const matching = projects.map((p) => ({
    id: p.id,
    name: p.name,
    unitPattern: p.unit_pattern,
    aliases: p.project_aliases.map((a) => a.alias),
  }));

  const { data: units, error: unitError } = await supabase
    .from("cycle_units")
    .select("id, unit_code, project_name")
    .eq("cycle_id", cycle.id)
    .is("project_id", null);
  if (unitError) throw unitError;
  const byProject = new Map<string, string[]>();
  for (const u of units) {
    const id = matchProject(matching, u.project_name, u.unit_code);
    if (id) byProject.set(id, [...(byProject.get(id) ?? []), u.id]);
  }
  let linked = 0;
  for (const [projectId, ids] of byProject) {
    const { error } = await supabase
      .from("cycle_units")
      .update({ project_id: projectId })
      .in("id", ids);
    if (error) throw error;
    linked += ids.length;
  }

  const { data: figures, error: figError } = await supabase
    .from("project_figures")
    .select("id, project_name")
    .eq("cycle_id", cycle.id)
    .is("project_id", null);
  if (figError) throw figError;
  for (const f of figures) {
    const id = matchProjectByName(matching, f.project_name);
    if (!id) continue;
    const { error } = await supabase
      .from("project_figures")
      .update({ project_id: id })
      .eq("id", f.id);
    if (error) throw error;
  }
  return linked;
}
