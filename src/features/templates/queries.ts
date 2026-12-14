import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { TemplateReport } from "@/lib/merge/template-reader";

export type TemplateVersionRow = {
  id: string;
  versionNo: number;
  fileName: string;
  fileSize: number;
  report: TemplateReport;
  uploadedAt: string;
  uploadedBy: string | null;
};

export type TemplateRow = {
  id: string;
  name: string;
  isDefault: boolean;
  activeVersionId: string | null;
  versions: TemplateVersionRow[];
  /** names of the projects that use it */
  projects: string[];
};

const EMPTY_REPORT: TemplateReport = {
  slides: 0,
  fields: [],
  frames: [],
  unknownFields: [],
  problems: [],
};

function asReport(value: unknown): TemplateReport {
  return value && typeof value === "object"
    ? { ...EMPTY_REPORT, ...(value as Partial<TemplateReport>) }
    : EMPTY_REPORT;
}

const SELECT =
  "id, name, is_default, active_version_id, " +
  "template_versions!template_versions_template_id_fkey(id, version_no, file_name, file_size, report, uploaded_at, uploader:profiles!template_versions_uploaded_by_fkey(full_name)), " +
  "projects!projects_template_id_fkey(name, sort_order)";

type Raw = {
  id: string;
  name: string;
  is_default: boolean;
  active_version_id: string | null;
  template_versions: {
    id: string;
    version_no: number;
    file_name: string;
    file_size: number;
    report: unknown;
    uploaded_at: string;
    uploader: { full_name: string } | null;
  }[];
  projects: { name: string; sort_order: number }[];
};

function toRow(t: Raw): TemplateRow {
  return {
    id: t.id,
    name: t.name,
    isDefault: t.is_default,
    activeVersionId: t.active_version_id,
    versions: t.template_versions
      .map((v) => ({
        id: v.id,
        versionNo: v.version_no,
        fileName: v.file_name,
        fileSize: v.file_size,
        report: asReport(v.report),
        uploadedAt: v.uploaded_at,
        uploadedBy: v.uploader?.full_name ?? null,
      }))
      .sort((a, b) => b.versionNo - a.versionNo),
    projects: [...t.projects].sort((a, b) => a.sort_order - b.sort_order).map((p) => p.name),
  };
}

/** Every template with its versions (newest first) and the projects using it. */
export async function listTemplates(): Promise<TemplateRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("templates").select(SELECT).order("name");
  if (error) throw error;
  const rows = (data as unknown as Raw[]).map(toRow);
  // the default template first, then by name
  return rows.sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name),
  );
}

export async function getTemplate(id: string): Promise<TemplateRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("templates")
    .select(SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? toRow(data as unknown as Raw) : null;
}

/** Column headers of the open cycle's Excel: fields a designer may also use. */
export async function currentExcelHeaders(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("current_excel_headers");
  if (error) throw error;
  return data ?? [];
}
