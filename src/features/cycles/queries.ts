import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/lib/supabase/database.types";
import type { ImportSummary } from "./import-preview";

export type CycleRow = {
  id: string;
  periodLabel: string;
  state: Enums<"cycle_state">;
  createdAt: string;
  closedAt: string | null;
  archivedAt: string | null;
  importFileName: string | null;
  importAppliedAt: string | null;
};

const CYCLE_SELECT =
  "id, period_label, state, created_at, closed_at, archived_at, import:imports!cycles_import_fkey(file_name, applied_at)";

type RawCycle = {
  id: string;
  period_label: string;
  state: Enums<"cycle_state">;
  created_at: string;
  closed_at: string | null;
  archived_at: string | null;
  import: { file_name: string; applied_at: string | null } | null;
};

function toCycle(c: RawCycle): CycleRow {
  return {
    id: c.id,
    periodLabel: c.period_label,
    state: c.state,
    createdAt: c.created_at,
    closedAt: c.closed_at,
    archivedAt: c.archived_at,
    importFileName: c.import?.file_name ?? null,
    importAppliedAt: c.import?.applied_at ?? null,
  };
}

/** The one open cycle, or null. Admin, client relations and viewers (RLS). */
export async function getOpenCycle(): Promise<CycleRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cycles")
    .select(CYCLE_SELECT)
    .eq("state", "open")
    .maybeSingle();
  if (error) throw error;
  return data ? toCycle(data as unknown as RawCycle) : null;
}

export async function listCycles(): Promise<CycleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cycles")
    .select(CYCLE_SELECT)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data as unknown as RawCycle[]).map(toCycle);
}

export type ProjectProgress = {
  projectId: string | null;
  projectName: string;
  units: number;
  notThisQuarter: number;
};

export type CycleOverview = {
  units: number;
  notThisQuarter: number;
  unknownProject: number;
  byProject: ProjectProgress[];
};

/** This cycle's units counted by project (the Home screen). */
export async function getCycleOverview(cycleId: string): Promise<CycleOverview> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cycle_units")
    .select("project_id, project_name, export_this_quarter, project:projects(name, sort_order)")
    .eq("cycle_id", cycleId)
    .eq("removed", false);
  if (error) throw error;
  const groups = new Map<string, ProjectProgress & { order: number }>();
  let notThisQuarter = 0;
  let unknownProject = 0;
  for (const u of data) {
    const key = u.project_id ?? `?${u.project_name}`;
    const name = u.project?.name ?? (u.project_name || "(no project)");
    const g = groups.get(key) ?? {
      projectId: u.project_id,
      projectName: name,
      units: 0,
      notThisQuarter: 0,
      order: u.project?.sort_order ?? 1e9,
    };
    g.units++;
    if (!u.export_this_quarter) {
      g.notThisQuarter++;
      notThisQuarter++;
    }
    if (!u.project_id) unknownProject++;
    groups.set(key, g);
  }
  const byProject = [...groups.values()]
    .sort((a, b) => a.order - b.order || a.projectName.localeCompare(b.projectName))
    .map((g) => ({
      projectId: g.projectId,
      projectName: g.projectName,
      units: g.units,
      notThisQuarter: g.notThisQuarter,
    }));
  return { units: data.length, notThisQuarter, unknownProject, byProject };
}

export type ImportRow = {
  id: string;
  periodLabel: string;
  fileName: string;
  status: Enums<"import_status">;
  stagedAt: string;
  stagedBy: string | null;
  appliedAt: string | null;
  summary: ImportSummary;
};

const IMPORT_SELECT =
  "id, period_label, file_name, status, staged_at, applied_at, summary, stager:profiles!imports_staged_by_fkey(full_name)";

type RawImport = {
  id: string;
  period_label: string;
  file_name: string;
  status: Enums<"import_status">;
  staged_at: string;
  applied_at: string | null;
  summary: unknown;
  stager: { full_name: string } | null;
};

function toImport(i: RawImport): ImportRow {
  return {
    id: i.id,
    periodLabel: i.period_label,
    fileName: i.file_name,
    status: i.status,
    stagedAt: i.staged_at,
    stagedBy: i.stager?.full_name ?? null,
    appliedAt: i.applied_at,
    summary: i.summary as ImportSummary,
  };
}

/** Admin only (RLS). */
export async function listImports(): Promise<ImportRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("imports")
    .select(IMPORT_SELECT)
    .order("staged_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data as unknown as RawImport[]).map(toImport);
}

export async function getImport(id: string): Promise<ImportRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("imports")
    .select(IMPORT_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? toImport(data as unknown as RawImport) : null;
}

export type StorageUse = { bucket: string; files: number; bytes: number };

/** Admin only (the function refuses anyone else). */
export async function getStorageUse(): Promise<StorageUse[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("storage_usage");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    bucket: r.bucket,
    files: Number(r.files),
    bytes: Number(r.bytes),
  }));
}

export type PastCycleRow = CycleRow & { units: number; sent: number; withPdf: number };

/** Closed and archived cycles, newest first, with counts. Admin, CR, viewer. */
export async function listPastCycles(): Promise<PastCycleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cycles")
    .select(CYCLE_SELECT)
    .in("state", ["closed", "archived"])
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  const cycles = (data as unknown as RawCycle[]).map(toCycle);
  return Promise.all(
    cycles.map(async (c) => {
      const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
        const { count: n, error: e } = await q;
        if (e) throw e;
        return n ?? 0;
      };
      const [units, sent, withPdf] = await Promise.all([
        count(
          supabase
            .from("cycle_units")
            .select("id", { count: "exact", head: true })
            .eq("cycle_id", c.id)
            .eq("removed", false),
        ),
        count(
          supabase
            .from("newsletters")
            .select("id", { count: "exact", head: true })
            .eq("cycle_id", c.id)
            .eq("stage", "sent"),
        ),
        count(
          supabase
            .from("newsletters")
            .select("id", { count: "exact", head: true })
            .eq("cycle_id", c.id)
            .not("pdf_path", "is", null),
        ),
      ]);
      return { ...c, units, sent, withPdf };
    }),
  );
}

/** One closed or archived cycle, or null (the open one lives on Units). */
export async function getPastCycle(id: string): Promise<CycleRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cycles")
    .select(CYCLE_SELECT)
    .eq("id", id)
    .in("state", ["closed", "archived"])
    .maybeSingle();
  if (error) throw error;
  return data ? toCycle(data as unknown as RawCycle) : null;
}
