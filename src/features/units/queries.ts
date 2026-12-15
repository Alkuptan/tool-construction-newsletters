import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadBoard, type BoardUnit } from "./board";
import { pastStage } from "@/features/cycles/past";
import { nameKey } from "@/lib/merge/text";

export type { BoardUnit, Stage } from "./board";
export { STAGE_LABEL } from "./board";

type Cycle = { id: string; periodLabel: string };

export async function getBoard(cycle: Cycle): Promise<BoardUnit[]> {
  const supabase = await createClient();
  return loadBoard(supabase, cycle);
}

export type UnitPhotoView = BoardUnit["photos"][number] & { url: string | null };

/** One unit with short-lived links to its photos (the bucket is private). */
export async function getUnit(
  cycle: Cycle,
  unitId: string,
): Promise<
  | (Omit<BoardUnit, "photos"> & {
      photos: UnitPhotoView[];
      jpgUrl: string | null;
      pdfUrl: string | null;
    })
  | null
> {
  const supabase = await createClient();
  const [unit] = await loadBoard(supabase, cycle, { unitIds: [unitId] });
  if (!unit) return null;
  const paths = unit.photos.map((p) => p.storagePath);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data, error } = await supabase.storage.from("photos").createSignedUrls(paths, 3600);
    if (error) throw error;
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  const nl = unit.newsletter;
  let jpgUrl: string | null = null;
  let pdfUrl: string | null = null;
  if (nl?.jpgPath && nl.pdfPath) {
    const { data, error } = await supabase.storage
      .from("newsletters")
      .createSignedUrls([nl.jpgPath, nl.pdfPath], 3600);
    if (error) throw error;
    jpgUrl = data[0]?.signedUrl ?? null;
    pdfUrl = data[1]?.signedUrl ?? null;
  }
  return {
    ...unit,
    photos: unit.photos.map((p) => ({ ...p, url: urls.get(p.storagePath) ?? null })),
    jpgUrl,
    pdfUrl,
  };
}

export type IntakeData = {
  units: {
    id: string;
    unit_code: string;
    project: string;
    projectKeys: string[];
    /** the template's photo frames (Image N), in order */
    frames: number[];
    /** frames that already hold a photo */
    filled: number[];
    /** photos already on the unit */
    photoCount: number;
  }[];
  /** units that already have at least one photo */
  withPhotos: string[];
  /** source keys of photos already uploaded to this cycle (skipped) */
  uploaded: string[];
  settings: { maxEdge: number; quality: number; keepOriginals: boolean };
};

/** What the photo intake screen needs (admin, client relations). */
export async function getIntakeData(cycle: Cycle): Promise<IntakeData> {
  const supabase = await createClient();
  const board = await loadBoard(supabase, cycle);
  const uploaded: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("photos")
      .select("source_key")
      .eq("cycle_id", cycle.id)
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    uploaded.push(...data.map((d) => d.source_key));
    if (data.length < 1000) break;
  }
  const { data: s, error } = await supabase.rpc("photo_upload_settings").single();
  if (error) throw error;
  // a photo folder named like a project or one of its aliases picks its units first
  const { data: aliases, error: aError } = await supabase
    .from("project_aliases")
    .select("project_id, alias");
  if (aError) throw aError;
  const aliasesOf = new Map<string, string[]>();
  for (const a of aliases ?? []) {
    aliasesOf.set(a.project_id, [...(aliasesOf.get(a.project_id) ?? []), a.alias]);
  }
  return {
    units: board.map((u) => ({
      id: u.id,
      unit_code: u.unitCode,
      project: u.projectName,
      projectKeys: [u.projectName, ...(u.projectId ? (aliasesOf.get(u.projectId) ?? []) : [])]
        .map(nameKey)
        .filter(Boolean),
      frames: u.template
        ? [...new Set(u.template.frames.map((f) => f.n))].sort((a, b) => a - b)
        : [1, 2],
      filled: Object.keys(u.slots)
        .map(Number)
        .sort((a, b) => a - b),
      photoCount: u.photos.length,
    })),
    withPhotos: board.filter((u) => u.photos.length).map((u) => u.id),
    uploaded,
    settings: {
      maxEdge: s.max_edge,
      quality: Number(s.quality),
      keepOriginals: s.keep_originals,
    },
  };
}

/** Photo size/quality for uploads (admin, client relations — the function refuses others). */
export async function getUploadSettings(): Promise<IntakeData["settings"]> {
  const supabase = await createClient();
  const { data: s, error } = await supabase.rpc("photo_upload_settings").single();
  if (error) throw error;
  return { maxEdge: s.max_edge, quality: Number(s.quality), keepOriginals: s.keep_originals };
}

export type PastUnitRow = {
  id: string;
  unitCode: string;
  projectName: string;
  stageLabel: string;
  stage: BoardUnit["stage"] | null;
  sentAt: string | null;
  pdf: { url: string; fileName: string } | null;
};

/** A closed or archived cycle's units, read only, with links to their PDFs. */
export async function getPastUnits(cycle: Cycle): Promise<PastUnitRow[]> {
  const supabase = await createClient();
  const board = await loadBoard(supabase, cycle);
  const pdfPaths = board.flatMap((u) => (u.newsletter?.pdfPath ? [u.newsletter.pdfPath] : []));
  const urls = new Map<string, string>();
  for (let i = 0; i < pdfPaths.length; i += 500) {
    const { data, error } = await supabase.storage
      .from("newsletters")
      .createSignedUrls(pdfPaths.slice(i, i + 500), 3600);
    if (error) throw error;
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  return board.map((u) => {
    const s = pastStage(u);
    const pdfPath = u.newsletter?.pdfPath;
    const url = pdfPath ? urls.get(pdfPath) : undefined;
    return {
      id: u.id,
      unitCode: u.unitCode,
      projectName: u.projectName,
      stage: s.stage,
      stageLabel: s.label,
      sentAt: u.newsletter?.sentAt ?? null,
      pdf: url ? { url, fileName: `${u.unitCode} Newsletter.pdf` } : null,
    };
  });
}

/** A signed link to a newsletter's PowerPoint (past cycles: when it was kept). */
export async function pptxLink(storagePath: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("newsletters")
    .createSignedUrl(storagePath, 3600);
  if (error) return null;
  return data.signedUrl;
}

/** The cycle's unit codes (offered when linking a photo to other units). */
export async function listUnitCodes(cycle: Cycle): Promise<string[]> {
  const supabase = await createClient();
  const codes: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("cycle_units")
      .select("unit_code")
      .eq("cycle_id", cycle.id)
      .eq("removed", false)
      .order("unit_code")
      .range(from, from + 999);
    if (error) throw error;
    codes.push(...data.map((d) => d.unit_code));
    if (data.length < 1000) return codes;
  }
}
